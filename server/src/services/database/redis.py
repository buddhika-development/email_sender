"""Short-lived cache of each user's email list, and locks shared by all server processes.

Cached values are encrypted, because they hold senders, subjects and snippets.
If Redis is unavailable the app carries on and asks Gmail directly.
"""
import hashlib
import json
import logging
import secrets
import time

import redis
from cryptography.fernet import InvalidToken
from redis.backoff import NoBackoff
from redis.retry import Retry

from src.config import config
from src.libs.crypto import decrypt, encrypt

THREAD_LIST_TTL = 5 * 60
# after a failure, leave the cache alone for a while
PAUSE_AFTER_FAILURE = 30

logger = logging.getLogger(__name__)

# short timeouts and no retries: a broken cache must not slow the inbox down
_client = redis.Redis.from_url(
    config.REDIS_URL,
    decode_responses=True,
    socket_connect_timeout=0.5,
    socket_timeout=0.5,
    retry=Retry(NoBackoff(), 0),
)
_paused_until = 0.0


def _paused() -> bool:
    return time.monotonic() < _paused_until


def _failed(action: str, error: Exception) -> None:
    global _paused_until
    # looking up a server that is down can take seconds, whatever the timeouts say
    if isinstance(error, (redis.ConnectionError, redis.TimeoutError)):
        _paused_until = time.monotonic() + PAUSE_AFTER_FAILURE
    logger.warning(f"Could not {action}: {error!r}")


def _key(user_id: int, folder: str, query: str | None, page_token: str | None) -> str:
    # one entry for every folder, search and page
    digest = hashlib.sha256(json.dumps([folder, query, page_token]).encode()).hexdigest()
    return f"inbox:{user_id}:{digest}"


def get_thread_list(user_id: int, folder: str, query: str | None, page_token: str | None) -> dict | None:
    if _paused():
        return None
    try:
        value = _client.get(_key(user_id, folder, query, page_token))
        return json.loads(decrypt(value)) if value else None
    except (redis.RedisError, InvalidToken, ValueError) as error:
        _failed("read the email list from the cache", error)
        return None


def save_thread_list(user_id: int, folder: str, query: str | None, page_token: str | None, data: dict) -> None:
    if _paused():
        return
    try:
        _client.set(_key(user_id, folder, query, page_token), encrypt(json.dumps(data)), ex=THREAD_LIST_TTL)
    except (redis.RedisError, ValueError) as error:
        _failed("cache the email list", error)


def clear_thread_lists(user_id: int) -> None:
    try:
        keys = list(_client.scan_iter(match=f"inbox:{user_id}:*"))
        if keys:
            _client.delete(*keys)
    except redis.RedisError as error:
        _failed("clear the cached email list", error)


def acquire_lock(name: str, ttl: int) -> str | None:
    """A token for release_lock(), or None if someone else holds the lock.

    Without Redis everyone gets a token: sorting mail matters more than the lock.
    """
    token = secrets.token_hex(8)
    if _paused():
        return token
    try:
        # expires on its own, in case the process dies while holding it
        return token if _client.set(f"lock:{name}", token, nx=True, ex=ttl) else None
    except redis.RedisError as error:
        _failed("take a lock", error)
        return token


def add(key: str, amount: int, ttl: int) -> int | None:
    """Adds to a counter that expires, and returns the new total. None if Redis cannot be used."""
    try:
        total = _client.incrby(key, amount)
        # only the first call sets the expiry, so a busy counter still runs out
        _client.expire(key, ttl, nx=True)
        return total
    except redis.RedisError as error:
        _failed("count usage", error)
        return None


def put(key: str, value: str, ttl: int) -> bool:
    try:
        _client.set(key, value, ex=ttl)
        return True
    except redis.RedisError as error:
        _failed("save a short-lived value", error)
        return False


def take(key: str) -> str | None:
    """Reads a value and removes it in one step, so only one caller gets it."""
    try:
        return _client.getdel(key)
    except redis.RedisError as error:
        _failed("take a short-lived value", error)
        return None


def release_lock(name: str, token: str) -> None:
    try:
        # only our own: it may have expired and been taken by someone else
        if _client.get(f"lock:{name}") == token:
            _client.delete(f"lock:{name}")
    except redis.RedisError as error:
        _failed("release a lock", error)
