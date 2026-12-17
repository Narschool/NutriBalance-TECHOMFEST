from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.database.types import GUID


class NotificationRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "notifications"
    __table_args__ = (
        UniqueConstraint("user_id", "dedupe_key", name="uq_notifications_user_dedupe_key"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    channel: Mapped[str] = mapped_column(String(24), default="in_app", nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    dedupe_key: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    action_tab: Mapped[str] = mapped_column(String(32), default="beranda", nullable=False)
    action_label: Mapped[str | None] = mapped_column(String(80), nullable=True)
    is_dismissed: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class NotificationPreference(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_notification_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    meal_reminders: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    nutrition_tips: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    mood_reminders: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    quest_reminders: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    budget_reminders: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
