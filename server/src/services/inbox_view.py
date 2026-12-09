"""What the inbox shows when it opens: all emails, or chosen categories and/or only important ones.

The choice is saved as category slugs. A category can be switched off or removed later, so the
saved choice is checked against the categories in use every time it is read.
"""
from sqlalchemy import select

from src.extension import db_session
from src.services import categories
from src.services.categories import CategoryError
from src.services.database.models import CustomCategory, User

MAX_CATEGORIES = 20


def _name_of(user_id: int, slug: str) -> str:
    """A name to show for a category that is not in use any more."""
    for item in categories.BUILT_IN:
        if item.slug == slug:
            return item.name
    row = db_session.scalars(
        select(CustomCategory).where(CustomCategory.user_id == user_id, CustomCategory.slug == slug)
    ).first()
    return row.name if row else slug.replace("-", " ").capitalize()


def read(user: User) -> dict:
    """The saved choice for the app. `categories` only holds those still in use, `unavailable` the names of the rest."""
    saved = user.inbox_view
    if not isinstance(saved, dict) or not saved.get("categories") and not saved.get("important"):
        return {"mode": "all", "categories": [], "important": False, "unavailable": []}

    usable = categories.catalog(user.id).slugs
    slugs = [slug for slug in saved.get("categories", []) if isinstance(slug, str)]
    return {
        "mode": "chosen",
        "categories": [slug for slug in slugs if slug in usable],
        "important": saved.get("important") is True,
        "unavailable": [_name_of(user.id, slug) for slug in slugs if slug not in usable],
    }


def save(user: User, payload) -> None:
    """Saves the choice from the app. Raises CategoryError if it cannot be used."""
    if not isinstance(payload, dict) or payload.get("mode") not in ("all", "chosen"):
        raise CategoryError("Choose all emails or chosen categories.")

    if payload["mode"] == "all":
        user.inbox_view = None
        db_session.commit()
        return

    if not user.ai_sorting_enabled:
        raise CategoryError("Turn on sorting your inbox with AI first.", 403)

    chosen, important = payload.get("categories"), payload.get("important", False)
    if not isinstance(chosen, list) or len(chosen) > MAX_CATEGORIES or not isinstance(important, bool):
        raise CategoryError("These categories cannot be used.")
    slugs = list(dict.fromkeys(chosen))
    usable = categories.catalog(user.id).slugs
    if any(not isinstance(slug, str) or slug not in usable for slug in slugs):
        raise CategoryError("One of these categories is not available. Reload and try again.", 409)
    if not slugs and not important:
        raise CategoryError("Tick at least one category or Only important emails.")

    user.inbox_view = {"categories": slugs, "important": important}
    db_session.commit()
