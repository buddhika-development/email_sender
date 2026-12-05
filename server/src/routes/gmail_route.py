import json
import logging
import re

from flask import Blueprint, Response, request
from google.auth.exceptions import RefreshError
from googleapiclient.errors import HttpError

from src.extension import db_session
from src.libs.mobile_auth import current_user_id
from src.libs.response.response_types import SUCCESS
from src.services.database import redis as inbox_cache
from src.services.database.models import User
from src.services.google import gmail
from src.services.google.credentials import ReauthRequired, load_credentials
from src.services.llms import registry, reply_writer
from src.services.llms.base import LLMError

logger = logging.getLogger(__name__)

gmail_bp = Blueprint('gmail', __name__)

MAX_INSTRUCTIONS = 2000
MAX_DRAFT = 20000


def _error(message: str, status: int):
    return {"status": "error", "message": message}, status


def _gmail_service():
    """The Gmail client of the signed-in user."""
    user_id = current_user_id()
    user = db_session.get(User, user_id) if user_id else None
    if user is None or user.google_account is None:
        raise ReauthRequired("Not signed in.")
    return gmail.build_service(load_credentials(user.google_account))


@gmail_bp.errorhandler(ReauthRequired)
@gmail_bp.errorhandler(RefreshError)
def reauth_required_handler(error):
    return _error("Please sign in again.", 401)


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

    refresh = request.args.get('refresh') == '1'

    data = None if refresh else inbox_cache.get_thread_list(user_id, query, page_token)
    if data is None:
        data = gmail.list_inbox(service, user_id=user_id, page_token=page_token, query=query)
        # only once Gmail has answered, so a failed refresh keeps the old list
        if refresh:
            inbox_cache.clear_thread_lists(user_id)
        inbox_cache.save_thread_list(user_id, query, page_token, data)
    return SUCCESS("Inbox loaded", [data])


@gmail_bp.route('/threads/<thread_id>', methods=['GET'])
def get_thread_route(thread_id: str):
    service = _gmail_service()
    if not re.fullmatch(r"[0-9a-fA-F]+", thread_id):
        return _error("This conversation was not found.", 404)
    return SUCCESS("Conversation loaded", [gmail.get_thread(service, thread_id)])


def _is_id(value) -> bool:
    return isinstance(value, str) and re.fullmatch(r"[0-9a-fA-F]+", value) is not None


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
        provider = registry.get_provider(registry.selected_id(user.ai_provider))
        if provider is None:
            if user.ai_provider:
                return _error("The AI service you chose is not available. Choose another one.", 503)
            return _error("The AI model is not set up on the server.", 503)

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
                yield f"data: {json.dumps({'content': text})}\n\n"
        except LLMError as error:
            yield f"data: {json.dumps({'error': str(error)})}\n\n"
        yield "data: [DONE]\n\n"

    return Response(
        generate(),
        mimetype='text/event-stream',
        # no-transform and no buffering, so proxies pass each piece on at once
        headers={"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"},
    )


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

    unconfirmed = "Gmail did not confirm the send. Check your Sent folder before trying again."
    try:
        sent_id = gmail.send_reply(service, thread_id, message_id, body)
    except gmail.CannotReply as error:
        return _error(str(error), 400)
    except HttpError as error:
        if error.resp.status >= 500:
            logger.error(f"Gmail API error while sending: {error.reason}")
            return _error(unconfirmed, 502)
        raise
    except OSError:
        logger.exception("Connection lost while sending")
        return _error(unconfirmed, 502)
    finally:
        # also after an unconfirmed send, which may have reached Gmail
        inbox_cache.clear_thread_lists(current_user_id())

    return SUCCESS("Reply sent", [{"id": sent_id}])
