"""Sign-in for the mobile app, which cannot rely on the browser's session cookie.

Google sign-in happens in the phone's browser. The server then sends a short-lived
code back to the app, and the app swaps it for a token. The code is only worth
something together with the secret the app made before sign-in started (PKCE), so
another app that sees the link cannot use it.

Both are signed with SECRET_KEY, so nothing has to be stored.
"""
import base64
import hashlib
import re
import secrets

from flask import request, session
from itsdangerous import BadData, URLSafeTimedSerializer

from src.config import config

CODE_MAX_AGE = 2 * 60
# the same lifetime as the web session
TOKEN_MAX_AGE = 7 * 24 * 60 * 60


def is_allowed_redirect(uri: str) -> bool:
    # exact matches only: whoever receives the code can sign in
    return uri in config.MOBILE_REDIRECT_URIS


def is_challenge(value: str) -> bool:
    """A SHA-256 hash written as base64url without padding."""
    return re.fullmatch(r"[A-Za-z0-9_-]{43}", value) is not None


def _serializer(purpose: str) -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(config.SECRET_KEY, salt=f"mobile-{purpose}")


def _load(purpose: str, value: str, max_age: int):
    try:
        return _serializer(purpose).loads(value, max_age=max_age)
    except BadData:
        return None


def make_code(user_id: int, challenge: str) -> str:
    return _serializer("code").dumps({"user_id": user_id, "challenge": challenge})


def read_code(code: str, verifier: str) -> int | None:
    """The user the code was made for, or None if the code or verifier is wrong."""
    data = _load("code", code, CODE_MAX_AGE)
    if data is None:
        return None
    digest = hashlib.sha256(verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode()
    if not secrets.compare_digest(challenge, data["challenge"]):
        return None
    return data["user_id"]


def make_token(user_id: int) -> str:
    return _serializer("token").dumps({"user_id": user_id})


def current_user_id() -> int | None:
    """The signed-in user, from the app's token or the web session cookie."""
    header = request.headers.get("Authorization", "")
    if header.startswith("Bearer "):
        # a request that sends a token is judged by the token alone
        data = _load("token", header.removeprefix("Bearer "), TOKEN_MAX_AGE) if config.SECRET_KEY else None
        return data["user_id"] if data else None
    return session.get("user_id")
