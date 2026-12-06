"""What is stored about each conversation: its category, whether it matters, and its key facts."""
import json
import logging

from cryptography.fernet import InvalidToken
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert

from src.extension import db_session
from src.libs.crypto import decrypt, encrypt
from src.services.categories import Catalog
from src.services.database.models import ThreadLabel

logger = logging.getLogger(__name__)


def find(user_id: int, thread_ids: list[str]) -> dict[str, ThreadLabel]:
    """The saved labels of these conversations, by thread ID."""
    rows = db_session.scalars(
        select(ThreadLabel).where(ThreadLabel.user_id == user_id, ThreadLabel.thread_id.in_(thread_ids))
    )
    return {row.thread_id: row for row in rows}


def is_current(label: ThreadLabel | None, last_message_id: str | None, catalog: Catalog) -> bool:
    """False once a newer message has arrived, or when the category is no longer in use."""
    return label is not None and label.last_message_id == last_message_id and label.category in catalog.slugs


def public(category: str, is_important: bool, catalog: Catalog) -> dict:
    name, color = catalog.display(category)
    return {"category": category, "category_name": name, "category_color": color, "is_important": is_important}


def attach(rows: list[dict], saved: dict[str, ThreadLabel], catalog: Catalog) -> list[dict]:
    """Copies of the inbox rows, each with its label or None. The cached rows stay as they are."""
    result = []
    for row in rows:
        label = saved.get(row["id"])
        current = is_current(label, row.get("last_message_id"), catalog)
        result.append({**row, "label": public(label.category, label.is_important, catalog) if current else None})
    return result


def save(user_id: int, thread_id: str, last_message_id: str, category: str, is_important: bool, provider: str):
    values = {
        "last_message_id": last_message_id,
        "category": category,
        "is_important": is_important,
        "provider": provider,
    }
    statement = insert(ThreadLabel).values(user_id=user_id, thread_id=thread_id, **values)
    db_session.execute(statement.on_conflict_do_update(
        index_elements=[ThreadLabel.user_id, ThreadLabel.thread_id],
        set_={**values, "updated_at": func.now()},
    ))
    db_session.commit()


def wants_key_info(label: ThreadLabel) -> bool:
    return label.is_important or label.category == "business"


def saved_key_info(label: ThreadLabel, last_message_id: str) -> dict | None:
    """The facts found earlier, unless a newer message has arrived since."""
    if not label.key_info_encrypted or label.key_info_message_id != last_message_id:
        return None
    try:
        return json.loads(decrypt(label.key_info_encrypted))
    except (InvalidToken, ValueError) as error:
        logger.warning(f"Saved key information cannot be read, so it is made again: {error!r}")
        return None


def save_key_info(user_id: int, thread_id: str, last_message_id: str, info: dict) -> None:
    db_session.execute(
        update(ThreadLabel)
        .where(ThreadLabel.user_id == user_id, ThreadLabel.thread_id == thread_id)
        .values(key_info_encrypted=encrypt(json.dumps(info)), key_info_message_id=last_message_id)
    )
    db_session.commit()
