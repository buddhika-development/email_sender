import base64
import html
from collections import OrderedDict
from email import policy
from email.message import EmailMessage, Message
from email.utils import getaddresses
from threading import Lock

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from src.libs.email_html import clean_email_html
from src.libs.html_text import html_to_text
from src.services import recipients

PAGE_SIZE = 20
BATCH_SIZE = 10
CACHE_SIZE = 1000
# the lists the app shows, and the Gmail label behind each
FOLDERS = {"inbox": "INBOX", "sent": "SENT"}
# unsent and deleted messages are not part of a conversation
HIDDEN_LABELS = {"DRAFT", "TRASH"}
# how much past mail is searched for a name, and how many addresses are suggested
CONTACT_SEARCH = 10
MAX_CONTACTS = 4
_cache: OrderedDict[tuple[int, str, str], tuple[str, dict | None]] = OrderedDict()
_cache_lock = Lock()

def build_service(credentials):
    return build("gmail", "v1", credentials=credentials, cache_discovery=False)

def list_threads(
    service, user_id: int, folder: str = "inbox", page_token: str | None = None, query: str | None = None
) -> dict:
    """One page of the conversations in a folder, newest first."""
    page = service.users().threads().list(
        userId="me",
        labelIds=[FOLDERS[folder]],
        maxResults=PAGE_SIZE,
        pageToken=page_token,
        q=query,
    ).execute()

    # the list only holds IDs and snippets; sender, subject and date need a request per thread
    versions = {thread["id"]: thread["historyId"] for thread in page.get("threads", [])}
    rows = {}
    with _cache_lock:
        for thread_id, version in versions.items():
            cached = _cache.get((user_id, folder, thread_id))
            if cached and cached[0] == version:
                rows[thread_id] = cached[1]
                _cache.move_to_end((user_id, folder, thread_id))

    def remember(thread_id: str, thread: dict) -> None:
        rows[thread_id] = _summarise(thread, folder)
        with _cache_lock:
            _cache[(user_id, folder, thread_id)] = (versions[thread_id], rows[thread_id])
            _cache.move_to_end((user_id, folder, thread_id))
            while len(_cache) > CACHE_SIZE:
                _cache.popitem(last=False)

    _fetch_threads(
        service,
        [thread_id for thread_id in versions if thread_id not in rows],
        remember,
        format="metadata",
        metadataHeaders=["From", "Subject", "To", "Cc", "Bcc"],
    )

    threads = [rows[thread_id] for thread_id in versions if rows.get(thread_id)]
    # Gmail orders by the newest message, which may be an answer to what was sent
    if folder == "sent":
        threads.sort(key=lambda row: row["date"], reverse=True)

    return {
        "threads": threads,
        "next_page_token": page.get("nextPageToken"),
    }


def _fetch_threads(service, ids: list[str], on_thread, skip_missing: bool = False, **options) -> None:
    """Asks Gmail for many conversations at once. options go to threads().get()."""
    errors: list[Exception] = []

    # rows that did arrive are remembered even if others fail, so a retry costs less
    def collect(request_id, response, exception):
        if not exception:
            on_thread(request_id, response)
        # a conversation deleted a moment ago is not a failure for the others
        elif not (skip_missing and isinstance(exception, HttpError) and exception.resp.status == 404):
            errors.append(exception)

    for start in range(0, len(ids), BATCH_SIZE):
        batch = service.new_batch_http_request(callback=collect)
        for thread_id in ids[start:start + BATCH_SIZE]:
            batch.add(service.users().threads().get(userId="me", id=thread_id, **options), request_id=thread_id)
        batch.execute()
        # once Gmail starts refusing, further batches only waste quota
        if errors:
            raise errors[0]


def _visible(thread: dict) -> list[dict]:
    return [m for m in thread.get("messages", []) if not HIDDEN_LABELS & set(m.get("labelIds", []))]


def _summarise(thread: dict, folder: str) -> dict | None:
    """A list row, or None if there is nothing to show."""
    messages = _visible(thread)
    if not messages:
        return None
    last = messages[-1]
    # a sent row shows what was sent, even when someone has answered since
    if folder == "sent":
        sent = [m for m in messages if "SENT" in m.get("labelIds", [])]
        if not sent:
            return None
        shown = sent[-1]
    else:
        shown = last

    addressed = [_header(shown, name) for name in ("To", "Cc", "Bcc")]
    return {
        "id": thread["id"],
        "subject": _header(messages[0], "Subject"),
        "from": _header(shown, "From"),
        "to": [name or address for name, address in getaddresses([v for v in addressed if v]) if name or address],
        "snippet": html.unescape(shown.get("snippet", "")),
        "date": int(shown["internalDate"]),
        "unread": any("UNREAD" in message.get("labelIds", []) for message in messages),
        "message_count": len(messages),
        "last_message_id": last["id"],
    }


def get_email_texts(service, ids: list[str]) -> list[dict]:
    """The newest message of each conversation as plain text, in the order of ids.

    Conversations that no longer exist are left out.
    """
    threads: dict[str, dict] = {}
    _fetch_threads(service, ids, threads.__setitem__, skip_missing=True, format="full")

    emails = []
    for thread_id in ids:
        messages = _visible(threads.get(thread_id, {}))
        if not messages:
            continue
        last = messages[-1]
        bodies: dict[str, list[str]] = {"text/html": [], "text/plain": []}
        _walk(service, last["id"], last["payload"], bodies, [])
        emails.append({
            "thread_id": thread_id,
            "last_message_id": last["id"],
            "from": _header(last, "From"),
            "subject": _header(messages[0], "Subject"),
            "text": "\n".join(bodies["text/plain"]).strip() or html_to_text("".join(bodies["text/html"])),
        })
    return emails


class ThreadNotFound(Exception):
    pass


def get_thread(service, thread_id: str) -> dict:
    """A whole conversation, oldest message first. Drafts and deleted messages are left out."""
    thread = service.users().threads().get(userId="me", id=thread_id, format="full").execute()
    messages = _visible(thread)
    if not messages:
        raise ThreadNotFound()
    return {
        "id": thread["id"],
        "subject": _header(messages[0], "Subject"),
        "messages": [_read_message(service, message) for message in messages],
    }


def _read_message(service, message: dict) -> dict:
    bodies: dict[str, list[str]] = {"text/html": [], "text/plain": []}
    attachments: list[str] = []
    _walk(service, message["id"], message["payload"], bodies, attachments)

    return {
        "id": message["id"],
        "from": _header(message, "From"),
        "to": _header(message, "To"),
        "reply_to": _reply_recipient(message),
        "date": int(message["internalDate"]),
        # the HTML version when there is one, otherwise plain text
        "html": clean_email_html("".join(bodies["text/html"])) or None,
        "text": "\n".join(bodies["text/plain"]),
        "attachments": attachments,
    }


def _reply_recipient(message: dict) -> str:
    """Who an answer to this message goes to."""
    # answering your own message continues the conversation with the same people
    if "SENT" in message.get("labelIds", []):
        return _header(message, "To")
    return _header(message, "Reply-To") or _header(message, "From")


def send_email(service, to: list[str], subject: str, body: str) -> str:
    """Sends a new plain text email and returns its ID. The addresses must already be checked."""
    message = EmailMessage(policy=policy.default.clone(max_line_length=998))
    message["To"] = ", ".join(to)
    message["Subject"] = subject
    message.set_content(body)

    sent = service.users().messages().send(
        userId="me", body={"raw": base64.urlsafe_b64encode(message.as_bytes()).decode()}
    ).execute()
    return sent["id"]


def find_contacts(service, name: str, own_address: str) -> list[dict]:
    """Addresses from the user's own mail that match a name, at most MAX_CONTACTS.

    People the user has written to come first: anyone can send mail under any name.
    `name` must already be checked, because it goes into a Gmail search.
    """
    words = name.casefold().split()
    found: dict[str, dict] = {}
    for query, header, written_to in ((f'in:sent to:"{name}"', "To", True), (f'from:"{name}"', "From", False)):
        listed = service.users().messages().list(userId="me", q=query, maxResults=CONTACT_SEARCH).execute()
        for message in _fetch_headers(service, [item["id"] for item in listed.get("messages", [])]):
            for shown, address in getaddresses([_header(message, header)]):
                key = address.casefold()
                if key in found or key == own_address.casefold() or not recipients.is_address(address):
                    continue
                local = key.split("@")[0]
                if "noreply" in local.replace("-", "").replace("_", ""):
                    continue
                if all(word in f"{shown} {local}".casefold() for word in words):
                    found[key] = {
                        "name": shown or local,
                        "address": address,
                        "date": int(message["internalDate"]),
                        "written_to": written_to,
                    }
    return list(found.values())[:MAX_CONTACTS]


def _fetch_headers(service, ids: list[str]) -> list[dict]:
    """The From and To lines of many messages, in the order of ids."""
    messages: dict[str, dict] = {}

    def collect(request_id, response, exception):
        # one message that cannot be read only means one suggestion fewer
        if not exception:
            messages[request_id] = response

    for start in range(0, len(ids), BATCH_SIZE):
        batch = service.new_batch_http_request(callback=collect)
        for message_id in ids[start:start + BATCH_SIZE]:
            batch.add(
                service.users().messages().get(
                    userId="me", id=message_id, format="metadata", metadataHeaders=["From", "To"]
                ),
                request_id=message_id,
            )
        batch.execute()
    return [messages[message_id] for message_id in ids if message_id in messages]


class CannotReply(Exception):
    pass


def send_reply(service, thread_id: str, message_id: str, body: str) -> str:
    """Sends a plain text answer to one message and returns the new message's ID."""
    original = service.users().messages().get(
        userId="me",
        id=message_id,
        format="metadata",
        metadataHeaders=["From", "To", "Reply-To", "Subject", "Message-ID", "References"],
    ).execute()
    if original["threadId"] != thread_id:
        raise CannotReply("This email is not part of the conversation.")

    # header values must be a single line
    def header(name: str) -> str:
        return " ".join(_header(original, name).split())

    recipient = " ".join(_reply_recipient(original).split())
    if not recipient:
        raise CannotReply("This email has no address to reply to.")

    # long lines allowed: folding a long Message-ID would break threading
    reply = EmailMessage(policy=policy.default.clone(max_line_length=998))
    reply["To"] = recipient
    subject = header("Subject")
    reply["Subject"] = subject if subject.lower().startswith("re:") else f"Re: {subject}"
    parent_id = header("Message-ID")
    if parent_id:
        reply["In-Reply-To"] = parent_id
        reply["References"] = f"{header('References')} {parent_id}".strip()
    reply.set_content(body)

    sent = service.users().messages().send(
        userId="me",
        body={"raw": base64.urlsafe_b64encode(reply.as_bytes()).decode(), "threadId": thread_id},
    ).execute()
    return sent["id"]


def _walk(service, message_id: str, part: dict, bodies: dict, attachments: list) -> None:
    """Goes through the MIME tree of a message, collecting body text and attachment names."""
    if part.get("filename"):
        attachments.append(part["filename"])
        return

    mime_type = part.get("mimeType", "")
    if mime_type in bodies:
        body = part.get("body", {})
        data = body.get("data")
        # very large bodies are not included inline
        if not data and body.get("attachmentId"):
            data = service.users().messages().attachments().get(
                userId="me", messageId=message_id, id=body["attachmentId"]
            ).execute().get("data")
        if data:
            bodies[mime_type].append(_decode(data, _charset(part)))

    for child in part.get("parts", []):
        _walk(service, message_id, child, bodies, attachments)


def _decode(data: str, charset: str) -> str:
    raw = base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))
    try:
        return raw.decode(charset, errors="replace")
    except LookupError:  # a charset Python does not know
        return raw.decode("utf-8", errors="replace")


def _charset(part: dict) -> str:
    header = Message()
    header["Content-Type"] = _find_header(part, "Content-Type")
    return header.get_content_charset() or "utf-8"


def _header(message: dict, name: str) -> str:
    return _find_header(message["payload"], name)


def _find_header(part: dict, name: str) -> str:
    for header in part.get("headers", []):
        if header["name"].lower() == name.lower():
            return header["value"]
    return ""
