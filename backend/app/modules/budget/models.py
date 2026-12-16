from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import Date, Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.database.types import GUID


class FoodPriceEstimate(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_price_estimates"

    food_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="CASCADE"), index=True, nullable=False
    )
    region_code: Mapped[str] = mapped_column(String(32), default="ID-JAVA", nullable=False)
    price_per_100g_idr: Mapped[float] = mapped_column(Float, nullable=False)
    source_note: Mapped[str | None] = mapped_column(String(255), nullable=True)
    effective_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)


class ExpenseRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "expense_records"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    expense_date: Mapped[date] = mapped_column(Date, default=date.today, index=True, nullable=False)
    amount_idr: Mapped[float] = mapped_column(Float, nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="food", nullable=False)
    meal_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("meals.id", ondelete="SET NULL"), nullable=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
