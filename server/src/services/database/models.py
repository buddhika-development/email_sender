from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, String, Text, UniqueConstraint, false, func, true
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    """Parent class for all database tables.

    Define table models below (or import them here), so that
    migration autogeneration can see them.
    """


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Google's permanent ID for the account. The email address can change, this cannot.
    google_sub: Mapped[str] = mapped_column(String(255), unique=True)
    email: Mapped[str] = mapped_column(String(320))
    name: Mapped[str | None] = mapped_column(String(255))
    picture: Mapped[str | None] = mapped_column(Text)
    # the AI service the user chose; empty until they choose one
    ai_provider: Mapped[str | None] = mapped_column(String(32))
    # off until the user asks for it: sorting sends email text to the AI service
    ai_sorting_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    # what the inbox shows when it opens: {"categories": [slugs], "important": bool}; empty means all emails
    inbox_view: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    google_account: Mapped["GoogleAccount | None"] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class GoogleAccount(Base):
    """Google tokens of one user. Both tokens are stored encrypted."""

    __tablename__ = "google_accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    access_token_encrypted: Mapped[str] = mapped_column(Text)
    refresh_token_encrypted: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    scopes: Mapped[str] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    user: Mapped[User] = relationship(back_populates="google_account")


class CustomCategory(Base):
    """A category the user made, with the rule the AI follows to pick it."""

    __tablename__ = "custom_categories"
    __table_args__ = (UniqueConstraint("user_id", "slug"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # the short name used inside the app and in the AI's answer; it never changes
    slug: Mapped[str] = mapped_column(String(24))
    name: Mapped[str] = mapped_column(String(24))
    criteria: Mapped[str] = mapped_column(Text)
    # one of the colour names in services/categories.py
    color: Mapped[str] = mapped_column(String(16))
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class DisabledCategory(Base):
    """A built-in category the user switched off. Only the switched off ones are stored."""

    __tablename__ = "disabled_categories"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    slug: Mapped[str] = mapped_column(String(24), primary_key=True)


class ThreadLabel(Base):
    """What the AI said about one conversation of one user.

    Gmail thread IDs only mean something within one mailbox, so the user is part of the key.
    """

    __tablename__ = "thread_labels"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    thread_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    # the newest message when the thread was labelled; a newer one makes the label stale
    last_message_id: Mapped[str] = mapped_column(String(32))
    category: Mapped[str] = mapped_column(String(32))
    is_important: Mapped[bool] = mapped_column(Boolean)
    # the AI service that labelled it
    provider: Mapped[str] = mapped_column(String(32))
    # made when the user opens the thread. Encrypted, because it holds text of the email
    key_info_encrypted: Mapped[str | None] = mapped_column(Text)
    key_info_message_id: Mapped[str | None] = mapped_column(String(32))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
