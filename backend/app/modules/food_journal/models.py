from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.database.types import GUID


class Meal(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "meals"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    meal_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    consumed_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    consumed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Jakarta", nullable=False)
    entry_source: Mapped[str] = mapped_column(String(24), default="manual", nullable=False)
    # Unique source_scan_id prevents duplicate journal entries from repeated scan confirmations
    source_scan_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("food_scans.id", ondelete="SET NULL"), unique=True, nullable=True
    )
    title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)


class MealItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "meal_items"

    meal_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("meals.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    food_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    serving_unit_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("serving_units.id", ondelete="SET NULL"), nullable=True
    )
    quantity: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    portion_grams: Mapped[float] = mapped_column(Float, nullable=False)
    portion_uncertainty: Mapped[str] = mapped_column(String(16), default="low", nullable=False)
    entry_source: Mapped[str] = mapped_column(String(24), default="manual", nullable=False)
