"""Reads and sends mail with the Gmail API, using plain dictionaries.

Nothing is written to disk. Inbox rows are kept in memory to save Gmail quota.
"""
import base64
import html
from collections import OrderedDict
from email import policy
from email.message import EmailMessage, Message
from threading import Lock

from googleapiclient.discovery import build

PAGE_SIZE = 20
# Gmail rejects too many requests at once for one user, so details are fetched in small groups.
BATCH_SIZE = 10

# Gmail gives each user 6,000 quota units a minute and one row of the inbox costs 40,
# so rows are reused until Gmail says the conversation changed (its historyId).
CACHE_SIZE = 1000
_cache: OrderedDict[tuple[int, str], tuple[str, dict]] = OrderedDict()
_cache_lock = Lock()


def build_service(credentials):
    return build("gmail", "v1", credentials=credentials, cache_discovery=False)


def list_inbox(service, user_id: int, page_token: str | None = None, query: str | None = None) -> dict:
    """One page of inbox conversations, newest first."""
    page = service.users().threads().list(
        userId="me",
        labelIds=["INBOX"],
        maxResults=PAGE_SIZE,
        pageToken=page_token,
        q=query,
    ).execute()

    # the list only holds IDs and snippets; sender, subject and date need a request per thread
    versions = {thread["id"]: thread["historyId"] for thread in page.get("threads", [])}
    rows = {}
    with _cache_lock:
        for thread_id, version in versions.items():
            cached = _cache.get((user_id, thread_id))
            if cached and cached[0] == version:
                rows[thread_id] = cached[1]
                _cache.move_to_end((user_id, thread_id))

    def remember(thread_id: str, thread: dict) -> None:
        rows[thread_id] = _summarise(thread)
        with _cache_lock:
            _cache[(user_id, thread_id)] = (versions[thread_id], rows[thread_id])
            _cache.move_to_end((user_id, thread_id))
            while len(_cache) > CACHE_SIZE:
                _cache.popitem(last=False)

    _fetch_metadata(service, [thread_id for thread_id in versions if thread_id not in rows], remember)

    return {
        "threads": [rows[thread_id] for thread_id in versions if thread_id in rows],
        "next_page_token": page.get("nextPageToken"),
    }


def _fetch_metadata(service, ids: list[str], on_thread) -> None:
    errors: list[Exception] = []

    # rows that did arrive are remembered even if others fail, so a retry costs less
    def collect(request_id, response, exception):
        if exception:
            errors.append(exception)
        else:
            on_thread(request_id, response)

    for start in range(0, len(ids), BATCH_SIZE):
        batch = service.new_batch_http_request(callback=collect)
        for thread_id in ids[start:start + BATCH_SIZE]:
            request = service.users().threads().get(
                userId="me",
                id=thread_id,
                format="metadata",
                metadataHeaders=["From", "Subject"],
            )
            batch.add(request, request_id=thread_id)
        batch.execute()
        # once Gmail starts refusing, further batches only waste quota
        if errors:
            raise errors[0]


def _summarise(thread: dict) -> dict:
    messages = thread["messages"]
    first, last = messages[0], messages[-1]
    return {
        "id": thread["id"],
        "subject": _header(first, "Subject"),
        "from": _header(last, "From"),
        "snippet": html.unescape(last.get("snippet", "")),
        "date": int(last["internalDate"]),
        "unread": any("UNREAD" in message.get("labelIds", []) for message in messages),
        "message_count": len(messages),
    }


def get_thread(service, thread_id: str) -> dict:
    """A whole conversation, oldest message first."""
    thread = service.users().threads().get(userId="me", id=thread_id, format="full").execute()
    messages = thread["messages"]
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
        "html": "".join(bodies["text/html"]) or None,
        "text": "\n".join(bodies["text/plain"]),
        "attachments": attachments,
    }


def _reply_recipient(message: dict) -> str:
    """Who an answer to this message goes to."""
    # answering your own message continues the conversation with the same people
    if "SENT" in message.get("labelIds", []):
        return _header(message, "To")
    return _header(message, "Reply-To") or _header(message, "From")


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
