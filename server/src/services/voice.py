"""Voice typing: short-lived OpenAI keys for live transcription, and the limits on them.

The audio goes from the app straight to OpenAI. This server only hands out a key that
works for a minute, so the real API key never leaves it.

The limits hold for the app as it is written. Someone who takes a key can use it for
other things than the app does, so the OpenAI account needs a spending limit too.
"""
import hashlib
import hmac
import json
import logging
import math
import secrets
import time
from datetime import datetime, timezone

import requests

from src.config import config
from src.services.database import redis as store

logger = logging.getLogger(__name__)

SECRETS_URL = "https://api.openai.com/v1/realtime/client_secrets"
SOCKET_URL = "wss://api.openai.com/v1/realtime?intent=transcription"
# the key only has to last until the app has connected
KEY_SECONDS = 60
SAMPLE_RATE = 24000

MAX_KEYS_PER_MINUTE = 6
MAX_KEYS_PER_DAY = 60
# every recording costs at least this much of the daily time
MIN_CHARGE = 3
# less than this is not worth starting a recording for
MIN_RECORDING = 5
TWO_DAYS = 2 * 24 * 60 * 60

DAILY_LIMIT = "You have used today's voice time. Typing still works."
# not 429, which means "wait a moment": the apps hide the microphone for the rest of the day
DAILY_STATUS = 403


class VoiceError(Exception):
    """Voice cannot start. The message is safe to show, with `status` as the HTTP status."""

    def __init__(self, message: str, status: int):
        super().__init__(message)
        self.status = status


def is_available() -> bool:
    return bool(config.OPENAI_API_KEY)


def start(user_id: int) -> dict:
    """A key for one recording, with the longest it may last."""
    if not is_available():
        raise VoiceError("Voice typing is not set up on the server.", 503)

    day = datetime.now(timezone.utc).strftime("%Y%m%d")
    _check_rate(user_id, day)
    seconds = _reserve(user_id, day)
    session_id = secrets.token_hex(16)
    record = json.dumps({"day": day, "seconds": seconds, "at": time.time()})
    if not store.put(_session_key(user_id, session_id), record, 15 * 60):
        _refund(user_id, day, seconds)
        raise _unavailable()

    try:
        secret = _client_secret(user_id)
    except VoiceError:
        store.take(_session_key(user_id, session_id))
        _refund(user_id, day, seconds)
        raise

    return {"client_secret": secret, "url": SOCKET_URL, "session_id": session_id, "max_seconds": seconds}


def finish(user_id: int, session_id: str) -> None:
    """Gives back the time a recording did not use. The server's own clock measures it."""
    record = store.take(_session_key(user_id, session_id))
    if record is None:
        return
    data = json.loads(record)
    used = min(data["seconds"], max(MIN_CHARGE, math.ceil(time.time() - data["at"])))
    _refund(user_id, data["day"], data["seconds"] - used)


def _session_key(user_id: int, session_id: str) -> str:
    return f"voice:session:{user_id}:{session_id}"


def _used_key(user_id: int, day: str) -> str:
    return f"voice:seconds:{user_id}:{day}"


def _unavailable() -> VoiceError:
    # without the counters there are no limits, and voice costs money
    return VoiceError("Voice typing is not available right now. Typing still works.", 503)


def _check_rate(user_id: int, day: str) -> None:
    recent = store.add(f"voice:rate:{user_id}", 1, 60)
    today = store.add(f"voice:keys:{user_id}:{day}", 1, TWO_DAYS)
    if recent is None or today is None:
        raise _unavailable()
    if recent > MAX_KEYS_PER_MINUTE:
        raise VoiceError("Voice was started too often. Wait a minute and try again.", 429)
    if today > MAX_KEYS_PER_DAY:
        raise VoiceError(DAILY_LIMIT, DAILY_STATUS)


def _reserve(user_id: int, day: str) -> int:
    """Takes the time for one recording from the day's total, before it starts."""
    wanted = config.VOICE_MAX_SECONDS
    total = store.add(_used_key(user_id, day), wanted, TWO_DAYS)
    if total is None:
        raise _unavailable()
    granted = wanted - max(0, total - config.VOICE_DAILY_SECONDS)
    if granted < min(MIN_RECORDING, wanted):
        _refund(user_id, day, wanted)
        raise VoiceError(DAILY_LIMIT, DAILY_STATUS)
    _refund(user_id, day, wanted - granted)
    return granted


def _refund(user_id: int, day: str, seconds: int) -> None:
    if seconds > 0:
        store.add(_used_key(user_id, day), -seconds, TWO_DAYS)


def _client_secret(user_id: int) -> str:
    # lets OpenAI tell users apart without knowing who they are
    safety_id = hmac.new((config.SECRET_KEY or "").encode(), str(user_id).encode(), hashlib.sha256).hexdigest()
    try:
        response = requests.post(
            SECRETS_URL,
            headers={"Authorization": f"Bearer {config.OPENAI_API_KEY}", "OpenAI-Safety-Identifier": safety_id},
            json={
                "expires_after": {"anchor": "created_at", "seconds": KEY_SECONDS},
                "session": {
                    "type": "transcription",
                    "audio": {
                        "input": {
                            "format": {"type": "audio/pcm", "rate": SAMPLE_RATE},
                            "transcription": {"model": config.OPENAI_TRANSCRIBE_MODEL},
                            # this model has no turn detection; the app says when speech ends
                            "turn_detection": None,
                        }
                    },
                },
            },
            timeout=10,
        )
    except requests.RequestException as error:
        logger.error(f"Could not reach OpenAI for a voice key: {error!r}")
        raise VoiceError("Voice could not start. Try again.", 502) from error

    if response.status_code == 401:
        raise VoiceError("OpenAI rejected the API key. Check OPENAI_API_KEY on the server.", 502)
    try:
        if response.ok:
            return response.json()["value"]
        logger.error(f"OpenAI refused a voice key ({response.status_code}): {response.json()['error']['message']}")
    except (ValueError, KeyError, TypeError):
        logger.error(f"OpenAI gave an unexpected answer for a voice key ({response.status_code})")
    raise VoiceError("Voice could not start. Try again.", 502)
