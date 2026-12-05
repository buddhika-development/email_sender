from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text, false, func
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
