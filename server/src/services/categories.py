"""The categories of one user: the built-in ones they can switch off, and the ones they made.

Saved labels hold the slug of a category. When a category stops being what it was (its rule
changed, it was switched off or removed), the labels it gave are deleted, so those emails are
sorted again the next time the inbox is shown.
"""
import re
from dataclasses import dataclass

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from src.extension import db_session
from src.services.database.models import CustomCategory, DisabledCategory, ThreadLabel
from src.services.llms.email_classifier import Rule

MAX_CUSTOM = 10
MAX_NAME = 24
MAX_SLUG = 24
MIN_CRITERIA = 20
MAX_CRITERIA = 500
# given in turn, so neighbours in the list look different
COLORS = ("teal", "blue", "violet")

SLUG_PATTERN = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


@dataclass(frozen=True)
class BuiltIn:
    slug: str
    name: str
    # what the AI is told
    description: str
    # what the person reads in the app
    summary: str


# the order is the order of the list the person sees
BUILT_IN = (
    BuiltIn("business", "Business", "clients, customers, sales, orders, invoices, contracts, deals",
            "Clients, customers, sales, orders, invoices, contracts, deals"),
    BuiltIn("professional", "Professional", "colleagues, meetings, work tasks, jobs, career",
            "Colleagues, meetings, work tasks, jobs, career"),
    BuiltIn("personal", "Personal", "friends, family, the person's private life",
            "Friends, family and your private life"),
    BuiltIn("marketing", "Marketing", "promotions, offers, newsletters, advertising",
            "Promotions, offers, newsletters, advertising"),
)
# always on, so every email has somewhere to go
OTHER = BuiltIn("other", "Other", "receipts, security alerts, automatic notifications, anything else",
                "Receipts, security alerts, automatic notifications, anything else")

# a slug of an own category can never be one of these, or a label would mean two things
RESERVED_SLUGS = {item.slug for item in BUILT_IN} | {OTHER.slug, "important"}


class CategoryError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


@dataclass(frozen=True)
class Own:
    """A category the user made. Plain data, so it can be used after the session is closed."""

    slug: str
    name: str
    criteria: str
    color: str
    enabled: bool


@dataclass(frozen=True)
class Catalog:
    """The categories the AI may use for one user right now."""

    built_in: tuple[BuiltIn, ...]  # the ones that are on, "other" last
    own: tuple[Own, ...]  # the ones that are on

    @property
    def slugs(self) -> set[str]:
        return {item.slug for item in self.built_in} | {item.slug for item in self.own}

    def rules(self) -> list[Rule]:
        """What the AI is told. The user's own categories come first."""
        return [Rule(o.slug, o.criteria, own=True) for o in self.own] + [
            Rule(b.slug, b.description, own=False) for b in self.built_in
        ]

    def display(self, slug: str) -> tuple[str, str | None]:
        """(name, colour) to show for a label. Built-in categories have no colour."""
        for o in self.own:
            if o.slug == slug:
                return o.name, o.color
        for b in self.built_in:
            if b.slug == slug:
                return b.name, None
        return slug, None


def _own(row: CustomCategory) -> Own:
    return Own(row.slug, row.name, row.criteria, row.color, row.enabled)


def catalog(user_id: int) -> Catalog:
    off = set(db_session.scalars(select(DisabledCategory.slug).where(DisabledCategory.user_id == user_id)))
    own = db_session.scalars(
        select(CustomCategory)
        .where(CustomCategory.user_id == user_id, CustomCategory.enabled.is_(True))
        .order_by(CustomCategory.id)
    )
    built_in = tuple(item for item in BUILT_IN if item.slug not in off) + (OTHER,)
    return Catalog(built_in=built_in, own=tuple(_own(row) for row in own))


def _counts(user_id: int) -> dict[str, int]:
    rows = db_session.execute(
        select(ThreadLabel.category, func.count()).where(ThreadLabel.user_id == user_id).group_by(ThreadLabel.category)
    )
    return {category: count for category, count in rows}


def _public_own(row: CustomCategory, counts: dict[str, int]) -> dict:
    return {
        "slug": row.slug,
        "name": row.name,
        "criteria": row.criteria,
        "color": row.color,
        "enabled": row.enabled,
        "emails": counts.get(row.slug, 0),
    }


def overview(user_id: int) -> dict:
    """Everything the Categories screen shows."""
    counts = _counts(user_id)
    off = set(db_session.scalars(select(DisabledCategory.slug).where(DisabledCategory.user_id == user_id)))
    rows = db_session.scalars(
        select(CustomCategory).where(CustomCategory.user_id == user_id).order_by(CustomCategory.id)
    ).all()
    return {
        "built_in": [
            {
                "slug": item.slug,
                "name": item.name,
                "description": item.summary,
                "enabled": item.slug not in off,
                "emails": counts.get(item.slug, 0),
            }
            for item in BUILT_IN
        ],
        "other": {"slug": OTHER.slug, "name": OTHER.name, "description": OTHER.summary,
                  "emails": counts.get(OTHER.slug, 0)},
        "own": [_public_own(row, counts) for row in rows],
        "limits": {
            "max_custom": MAX_CUSTOM,
            "max_name": MAX_NAME,
            "max_slug": MAX_SLUG,
            "min_criteria": MIN_CRITERIA,
            "max_criteria": MAX_CRITERIA,
        },
    }


def _clear_labels(user_id: int, slug: str) -> int:
    """Deletes the labels this category gave. Returns how many emails will be sorted again."""
    result = db_session.execute(
        delete(ThreadLabel).where(ThreadLabel.user_id == user_id, ThreadLabel.category == slug)
    )
    return result.rowcount or 0


def set_built_in(user_id: int, slug: str, enabled: bool) -> int:
    """Switches a built-in category. Returns how many emails will be sorted again."""
    if slug == OTHER.slug:
        raise CategoryError("The Other category is always on.", 400)
    if slug not in {item.slug for item in BUILT_IN}:
        raise CategoryError("This category was not found.", 404)
    exists = db_session.get(DisabledCategory, (user_id, slug)) is not None
    cleared = 0
    if enabled and exists:
        db_session.execute(
            delete(DisabledCategory).where(DisabledCategory.user_id == user_id, DisabledCategory.slug == slug)
        )
    elif not enabled and not exists:
        db_session.add(DisabledCategory(user_id=user_id, slug=slug))
        cleared = _clear_labels(user_id, slug)
    db_session.commit()
    return cleared


def _clean_name(value) -> str:
    name = " ".join(value.split()) if isinstance(value, str) else ""
    if not 1 <= len(name) <= MAX_NAME:
        raise CategoryError(f"Give the category a name of 1 to {MAX_NAME} characters.")
    return name


def _clean_criteria(value) -> str:
    criteria = value.strip() if isinstance(value, str) else ""
    if not MIN_CRITERIA <= len(criteria) <= MAX_CRITERIA:
        raise CategoryError(f"Describe the category in {MIN_CRITERIA} to {MAX_CRITERIA} characters.")
    return criteria


def _clean_slug(value) -> str:
    slug = value.strip() if isinstance(value, str) else ""
    if not 1 <= len(slug) <= MAX_SLUG or not SLUG_PATTERN.fullmatch(slug):
        raise CategoryError(
            f"The slug can use lowercase letters, numbers and single dashes, up to {MAX_SLUG} characters."
        )
    if slug in RESERVED_SLUGS:
        raise CategoryError("This slug is used by a built-in category.", 409)
    return slug


def _check_name_is_free(user_id: int, name: str, except_slug: str | None = None) -> None:
    taken = {item.name.lower() for item in BUILT_IN} | {OTHER.name.lower()}
    rows = db_session.execute(select(CustomCategory.slug, CustomCategory.name).where(CustomCategory.user_id == user_id))
    taken |= {n.lower() for s, n in rows if s != except_slug}
    if name.lower() in taken:
        raise CategoryError("A category with this name already exists.", 409)


def _next_color(user_id: int) -> str:
    used = db_session.scalars(select(CustomCategory.color).where(CustomCategory.user_id == user_id)).all()
    return min(COLORS, key=lambda color: (used.count(color), COLORS.index(color)))


def _find(user_id: int, slug: str) -> CustomCategory:
    row = db_session.scalars(
        select(CustomCategory).where(CustomCategory.user_id == user_id, CustomCategory.slug == slug)
    ).first()
    if row is None:
        raise CategoryError("This category was not found.", 404)
    return row


def create(user_id: int, name, slug, criteria) -> dict:
    name, slug, criteria = _clean_name(name), _clean_slug(slug), _clean_criteria(criteria)
    count = db_session.scalar(select(func.count()).select_from(CustomCategory).where(CustomCategory.user_id == user_id))
    if count >= MAX_CUSTOM:
        raise CategoryError(f"You can have up to {MAX_CUSTOM} categories of your own.", 400)
    if db_session.scalars(
        select(CustomCategory.id).where(CustomCategory.user_id == user_id, CustomCategory.slug == slug)
    ).first():
        raise CategoryError("You already have a category with this slug.", 409)
    _check_name_is_free(user_id, name)

    row = CustomCategory(user_id=user_id, slug=slug, name=name, criteria=criteria, color=_next_color(user_id))
    db_session.add(row)
    try:
        db_session.commit()
    except IntegrityError:
        # two requests with the same slug at once
        db_session.rollback()
        raise CategoryError("You already have a category with this slug.", 409)
    return _public_own(row, {})


def update(user_id: int, slug: str, changes: dict) -> tuple[dict, int]:
    """Changes the name, the criteria or the switch. Returns the category and the emails to sort again."""
    row = _find(user_id, slug)
    cleared = 0
    if "name" in changes:
        name = _clean_name(changes["name"])
        _check_name_is_free(user_id, name, except_slug=slug)
        row.name = name
    if "criteria" in changes:
        criteria = _clean_criteria(changes["criteria"])
        if criteria != row.criteria:
            row.criteria = criteria
            cleared = _clear_labels(user_id, slug)
    if "enabled" in changes:
        if not isinstance(changes["enabled"], bool):
            raise CategoryError("Say whether the category is on or off.")
        if row.enabled and not changes["enabled"] and cleared == 0:
            cleared = _clear_labels(user_id, slug)
        row.enabled = changes["enabled"]
    db_session.commit()
    return _public_own(row, _counts(user_id)), cleared


def delete_own(user_id: int, slug: str) -> int:
    """Removes a category of the user's own. Returns how many emails will be sorted again."""
    row = _find(user_id, slug)
    cleared = _clear_labels(user_id, slug)
    db_session.delete(row)
    db_session.commit()
    return cleared
