import json
import logging
import re
import threading

from flask import Blueprint, Response, request
from google.auth.exceptions import RefreshError
from googleapiclient.errors import HttpError

from src.extension import db_session
from src.libs.mobile_auth import current_user_id
from src.libs.response.response_types import SUCCESS
from src.services import categories, labels, recipients
from src.services.database import redis as inbox_cache
from src.services.database.models import User
from src.services.google import gmail
from src.services.google.credentials import ReauthRequired, load_credentials
from src.services.llms import email_classifier, email_writer, key_info, registry, reply_writer
from src.services.llms.base import LLMError, LLMProvider

logger = logging.getLogger(__name__)

gmail_bp = Blueprint('gmail', __name__)

MAX_INSTRUCTIONS = 2000
MAX_DRAFT = 20000
MAX_RECIPIENTS = 10
UNCONFIRMED = "Gmail did not confirm the send. Check your Sent folder before trying again."
# one request never sorts more than one page of the inbox
MAX_SORTED = gmail.PAGE_SIZE
# longer than a sorting request should ever take
SORTING_LOCK_SECONDS = 180

# sorting and key facts hold a server thread while the AI works. Each process lets only
# this many do so at once, which leaves threads free for the inbox
_ai_slots = threading.BoundedSemaphore(2)

BUSY = "The AI is busy. Try again in a moment."
# no-transform and no buffering, so proxies pass each piece of a stream on at once
STREAM_HEADERS = {"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"}


def _error(message: str, status: int):
    return {"status": "error", "message": message}, status


def _gmail_service():
    """The Gmail client of the signed-in user."""
    user_id = current_user_id()
    user = db_session.get(User, user_id) if user_id else None
    if user is None or user.google_account is None:
        raise ReauthRequired("Not signed in.")
    return gmail.build_service(load_credentials(user.google_account))


def _chosen_provider(user: User) -> tuple[LLMProvider | None, tuple | None]:
    """The user's AI service, or the error answer if it cannot be used."""
    provider = registry.get_provider(registry.selected_id(user.ai_provider))
    if provider:
        return provider, None
    if user.ai_provider:
        return None, _error("The AI service you chose is not available. Choose another one.", 503)
    return None, _error("The AI model is not set up on the server.", 503)


def _event(data: dict) -> str:
    return f"data: {json.dumps(data)}\n\n"


@gmail_bp.errorhandler(ReauthRequired)
@gmail_bp.errorhandler(RefreshError)
def reauth_required_handler(error):
    return _error("Please sign in again.", 401)


@gmail_bp.errorhandler(gmail.ThreadNotFound)
def thread_not_found_handler(error):
    return _error("This conversation was not found.", 404)


@gmail_bp.errorhandler(HttpError)
def gmail_error_handler(error: HttpError):
    status = error.resp.status
    # the log has Google's explanation; the browser only gets a short message
    logger.error(f"Gmail API error {status}: {error.reason}")

    # Gmail reports its rate limit as 403, the same status as a permission problem
    rate_limited = status == 429 or (
        status == 403 and re.search(rb"rateLimitExceeded|RATE_LIMIT_EXCEEDED", error.content or b"", re.IGNORECASE)
    )
    if rate_limited:
        return _error("Gmail's per-minute limit was reached. Wait a minute and try again.", 429)
    if status == 401:
        return _error("Please sign in again.", 401)
    if status == 403:
        return _error("Gmail refused the request. Check that the Gmail API is enabled.", 502)
    if status == 404:
        return _error("This conversation was not found.", 404)
    return _error("Gmail could not be reached.", 502)


@gmail_bp.after_request
def do_not_cache(response):
    # private mail must not be kept by the browser or a proxy
    response.headers.setdefault("Cache-Control", "no-store")
    return response


@gmail_bp.route('/threads', methods=['GET'])
def list_threads_route():
    service = _gmail_service()
    user_id = current_user_id()
    page_token = request.args.get('pageToken') or None
    query = request.args.get('q') or None
    folder = request.args.get('folder') or 'inbox'
    if folder not in gmail.FOLDERS:
        return _error("This folder was not found.", 404)

    refresh = request.args.get('refresh') == '1'

    data = None if refresh else inbox_cache.get_thread_list(user_id, folder, query, page_token)
    if data is None:
        data = gmail.list_threads(service, user_id=user_id, folder=folder, page_token=page_token, query=query)
        # only once Gmail has answered, so a failed refresh keeps the old list
        if refresh:
            inbox_cache.clear_thread_lists(user_id)
        inbox_cache.save_thread_list(user_id, folder, query, page_token, data)

    # labels are added after the cache, so they are never out of date there
    sorting = db_session.get(User, user_id).ai_sorting_enabled
    # only the inbox shows labels
    show = sorting and folder == "inbox"
    saved = labels.find(user_id, [row["id"] for row in data["threads"]]) if show else {}
    catalog = categories.catalog(user_id)
    data = {**data, "sorting_enabled": sorting, "threads": labels.attach(data["threads"], saved, catalog)}
    return SUCCESS("Emails loaded", [data])


@gmail_bp.route('/threads/labels', methods=['POST'])
def label_threads_route():
    """Sorts the listed conversations and streams each label as soon as it is known."""
    service = _gmail_service()
    user_id = current_user_id()
    user = db_session.get(User, user_id)

    ids = _json_body().get('thread_ids')
    if not isinstance(ids, list) or not 0 < len(ids) <= MAX_SORTED or not all(_is_id(i) for i in ids):
        return _error(f"Send between 1 and {MAX_SORTED} conversations.", 400)
    ids = list(dict.fromkeys(ids))
    if not user.ai_sorting_enabled:
        return _error("AI sorting is turned off.", 403)
    provider, problem = _chosen_provider(user)
    if problem:
        return problem

    if not _ai_slots.acquire(blocking=False):
        return _error(BUSY, 503)
    lock_name = f"sorting:{user_id}"
    lock = inbox_cache.acquire_lock(lock_name, SORTING_LOCK_SECONDS)
    if lock is None:
        _ai_slots.release()
        return _error("Your emails are already being sorted.", 429)

    def release():
        inbox_cache.release_lock(lock_name, lock)
        _ai_slots.release()

    try:
        # everything needing Gmail happens before the stream starts
        emails = gmail.get_email_texts(service, ids)
        saved = labels.find(user_id, ids)
        catalog = categories.catalog(user_id)
        known, unsorted = [], []
        for email in emails:
            label = saved.get(email["thread_id"])
            if labels.is_current(label, email["last_message_id"], catalog):
                known.append((email, label.category, label.is_important))
            else:
                unsorted.append(email)
        # the database connection must not be held while the AI works
        db_session.remove()
    except BaseException:
        release()
        raise

    rules = catalog.rules()

    def label_event(email: dict, category: str, important: bool) -> str:
        return _event({"label": {"thread_id": email["thread_id"], **labels.public(category, important, catalog)}})

    def generate():
        try:
            for email, category, important in known:
                yield label_event(email, category, important)
            if unsorted:
                for email, category, important in email_classifier.classify(provider, unsorted, rules):
                    labels.save(
                        user_id, email["thread_id"], email["last_message_id"], category, important, provider.id
                    )
                    db_session.remove()
                    yield label_event(email, category, important)
        except LLMError as error:
            yield _event({"error": str(error)})
        except Exception:
            logger.exception("Sorting emails failed")
            yield _event({"error": "Sorting failed. Try again."})
        finally:
            db_session.remove()
        yield "data: [DONE]\n\n"

    response = Response(generate(), mimetype='text/event-stream', headers=STREAM_HEADERS)
    # runs however the stream ends, also if the app goes away
    response.call_on_close(release)
    return response


@gmail_bp.route('/threads/<thread_id>/key-info', methods=['POST'])
def key_info_route(thread_id: str):
    """The facts that matter in an important or business conversation."""
    service = _gmail_service()
    user_id = current_user_id()
    user = db_session.get(User, user_id)

    # only real JSON requests are accepted, which other websites cannot send with the user's cookie
    if not request.is_json:
        return _error("Send a JSON request.", 400)
    if not _is_id(thread_id):
        return _error("This conversation was not found.", 404)
    if not user.ai_sorting_enabled:
        return _error("AI sorting is turned off.", 403)

    label = labels.find(user_id, [thread_id]).get(thread_id)
    if label is None:
        return SUCCESS("Not sorted yet", [{"status": "not_sorted"}])
    if not labels.wants_key_info(label):
        return SUCCESS("Nothing to pick out", [{"status": "not_needed"}])

    thread = gmail.get_thread(service, thread_id)
    last_message_id = thread["messages"][-1]["id"]
    # file names come from Gmail, not from the AI
    attachments = list(dict.fromkeys(name for message in thread["messages"] for name in message["attachments"]))

    def ready(info: dict):
        return SUCCESS("Key information", [{"status": "ready", "key_info": info, "attachments": attachments}])

    info = labels.saved_key_info(label, last_message_id)
    if info:
        return ready(info)

    provider, problem = _chosen_provider(user)
    if problem:
        return problem
    user_name = user.name or user.email
    # the database connection must not be held while the AI works
    db_session.remove()

    if not _ai_slots.acquire(blocking=False):
        return _error(BUSY, 503)
    try:
        info = key_info.extract(provider, thread, user_name)
    except LLMError as error:
        return _error(str(error), 502)
    finally:
        _ai_slots.release()

    labels.save_key_info(user_id, thread_id, last_message_id, info)
    return ready(info)


@gmail_bp.route('/threads/<thread_id>', methods=['GET'])
def get_thread_route(thread_id: str):
    service = _gmail_service()
    if not re.fullmatch(r"[0-9a-fA-F]+", thread_id):
        return _error("This conversation was not found.", 404)
    return SUCCESS("Conversation loaded", [gmail.get_thread(service, thread_id)])


def _is_id(value) -> bool:
    return isinstance(value, str) and re.fullmatch(r"[0-9a-fA-F]{1,32}", value) is not None


def _text_field(payload: dict, name: str, limit: int) -> str | None:
    """A trimmed string from the request, or None if it is not usable."""
    value = payload.get(name, "")
    if not isinstance(value, str) or len(value) > limit:
        return None
    return value.strip()


def _json_body() -> dict:
    # only real JSON requests are accepted, which other websites cannot send with the user's cookie
    payload = request.get_json(silent=True)
    return payload if isinstance(payload, dict) else {}


@gmail_bp.route('/threads/<thread_id>/draft', methods=['POST'])
def draft_reply_route(thread_id: str):
    """Streams an AI written reply. It only writes text; nothing is sent."""
    service = _gmail_service()
    payload = _json_body()
    message_id = payload.get('message_id')
    instructions = _text_field(payload, 'instructions', MAX_INSTRUCTIONS)
    current_draft = _text_field(payload, 'draft', MAX_DRAFT)
    tone = payload.get('tone', 'professional')

    if not _is_id(thread_id) or not _is_id(message_id):
        return _error("This conversation was not found.", 404)
    if not instructions:
        return _error("Say what the reply should contain (up to 2000 characters).", 400)
    if current_draft is None or tone not in reply_writer.TONES:
        return _error("The draft or tone is not valid.", 400)

    user = db_session.get(User, current_user_id())
    # the app may name the service it told the user about; otherwise the saved choice applies
    requested = payload.get('provider')
    if requested is not None:
        provider = registry.get_provider(requested) if isinstance(requested, str) else None
        if provider is None:
            return _error("This AI service is not available.", 400)
    else:
        provider, problem = _chosen_provider(user)
        if problem:
            return problem

    # everything needing the database or Gmail happens before the stream starts
    thread = gmail.get_thread(service, thread_id)
    if all(message["id"] != message_id for message in thread["messages"]):
        return _error("This email was not found.", 404)
    prompt = reply_writer.build_prompt(
        thread, message_id, instructions, tone, current_draft, user.name or user.email
    )

    def generate():
        try:
            for text in provider.stream(prompt):
                yield _event({'content': text})
        except LLMError as error:
            yield _event({'error': str(error)})
        yield "data: [DONE]\n\n"

    return Response(generate(), mimetype='text/event-stream', headers=STREAM_HEADERS)


@gmail_bp.route('/threads/<thread_id>/reply', methods=['POST'])
def send_reply_route(thread_id: str):
    service = _gmail_service()
    payload = _json_body()
    message_id = payload.get('message_id')
    body = _text_field(payload, 'body', MAX_DRAFT)

    if not _is_id(thread_id) or not _is_id(message_id):
        return _error("This conversation was not found.", 404)
    if not body:
        return _error("Write a reply first (up to 20,000 characters).", 400)

    return _send(lambda: gmail.send_reply(service, thread_id, message_id, body), "Reply sent")


def _send(send, message: str):
    """Runs a send and says honestly when it is not known whether the email left."""
    try:
        sent_id = send()
    except gmail.CannotReply as error:
        return _error(str(error), 400)
    except HttpError as error:
        if error.resp.status >= 500:
            logger.error(f"Gmail API error while sending: {error.reason}")
            return _error(UNCONFIRMED, 502)
        raise
    except OSError:
        logger.exception("Connection lost while sending")
        return _error(UNCONFIRMED, 502)
    finally:
        # also after an unconfirmed send, which may have reached Gmail
        inbox_cache.clear_thread_lists(current_user_id())

    return SUCCESS(message, [{"id": sent_id}])


@gmail_bp.route('/compose/draft', methods=['POST'])
def draft_email_route():
    """Streams an AI written new email: who it is for, then the subject, then the text.

    It only writes; nothing is sent.
    """
    service = _gmail_service()
    user_id = current_user_id()
    user = db_session.get(User, user_id)
    payload = _json_body()
    instructions = _text_field(payload, 'instructions', MAX_INSTRUCTIONS)
    subject = _text_field(payload, 'subject', email_writer.MAX_SUBJECT)
    current_draft = _text_field(payload, 'draft', MAX_DRAFT)
    tone = payload.get('tone', 'professional')

    if not instructions:
        return _error("Say what the email should contain (up to 2000 characters).", 400)
    if subject is None or current_draft is None or tone not in reply_writer.TONES:
        return _error("The draft or tone is not valid.", 400)

    # the app may name the service it told the user about; otherwise the saved choice applies
    requested = payload.get('provider')
    if requested is not None:
        provider = registry.get_provider(requested) if isinstance(requested, str) else None
        if provider is None:
            return _error("This AI service is not available.", 400)
    else:
        provider, problem = _chosen_provider(user)
        if problem:
            return problem

    # recipients the user already has are never replaced
    find_recipients = payload.get('has_recipient') is not True
    # words that were dictated may be misheard, so every address from them needs checking
    spoken = payload.get('spoken') is True
    own_address = user.email
    prompt = email_writer.build_prompt(instructions, tone, subject, current_draft, user.name or user.email)
    # the database connection must not be held while the AI works
    db_session.remove()

    def recipient_event(header: dict) -> dict | None:
        found = {}
        for address in header["to"]:
            source = recipients.is_address(address) and recipients.origin(address, instructions)
            if source:
                check = spoken or source == "spoken"
                found[address.casefold()] = {"address": address, "check": check}
        if found:
            return {"recipients": list(found.values())[:MAX_RECIPIENTS]}

        name = recipients.clean_name(header["name"])
        if not name:
            return None
        try:
            suggestions = gmail.find_contacts(service, name, own_address)
        except Exception:
            # the email can still be written; the user types the address
            logger.exception("Looking up a recipient failed")
            suggestions = []
        return {"recipients": [], "name": name, "suggestions": suggestions}

    def generate():
        try:
            for kind, value in email_writer.parse(provider.stream(prompt)):
                if kind == "content":
                    yield _event({"content": value})
                    continue
                if value["subject"]:
                    yield _event({"subject": value["subject"]})
                if find_recipients:
                    found = recipient_event(value)
                    if found:
                        yield _event(found)
        except LLMError as error:
            yield _event({"error": str(error)})
        yield "data: [DONE]\n\n"

    return Response(generate(), mimetype='text/event-stream', headers=STREAM_HEADERS)


@gmail_bp.route('/send', methods=['POST'])
def send_email_route():
    service = _gmail_service()
    payload = _json_body()
    to = payload.get('to')
    subject = _text_field(payload, 'subject', email_writer.MAX_SUBJECT)
    body = _text_field(payload, 'body', MAX_DRAFT)

    if not isinstance(to, list) or not 0 < len(to) <= MAX_RECIPIENTS or not all(recipients.is_address(a) for a in to):
        return _error(f"Add between 1 and {MAX_RECIPIENTS} valid email addresses.", 400)
    # a subject is one line
    if not subject or len(subject.splitlines()) > 1:
        return _error("Add a subject of one line (up to 250 characters).", 400)
    if not body:
        return _error("Write a message first (up to 20,000 characters).", 400)

    to = list(dict.fromkeys(to))
    return _send(lambda: gmail.send_email(service, to, subject, body), "Email sent")
