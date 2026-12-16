from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.database.types import GUID, JSONType


class MealNutritionSnapshot(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "meal_nutrition_snapshots"

    meal_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("meals.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    calculation_version: Mapped[str] = mapped_column(String(32), nullable=False)
    dataset_version_code: Mapped[str] = mapped_column(String(64), nullable=False)
    nutrients_json: Mapped[dict] = mapped_column(JSONType(), nullable=False)
    missing_nutrients_json: Mapped[list[str]] = mapped_column(
        JSONType(), default=list, nullable=False
    )
    completeness_ratio: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class DailyNutritionSummary(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "daily_nutrition_summaries"
    __table_args__ = (UniqueConstraint("user_id", "summary_date", name="uq_user_summary_date"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    summary_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Jakarta", nullable=False)
    akg_target_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("akg_targets.id", ondelete="SET NULL"), nullable=True
    )
    calculation_version: Mapped[str] = mapped_column(String(32), nullable=False)
    meal_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    totals_json: Mapped[dict] = mapped_column(JSONType(), nullable=False)
    missing_nutrients_json: Mapped[list[str]] = mapped_column(
        JSONType(), default=list, nullable=False
    )
    completeness_ratio: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    recalculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )


class NutrientIntakeRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "nutrient_intake_records"
    __table_args__ = (
        UniqueConstraint(
            "daily_summary_id", "nutrient_code", name="uq_daily_summary_nutrient_code"
        ),
    )

    daily_summary_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("daily_nutrition_summaries.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    summary_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    nutrient_code: Mapped[str] = mapped_column(String(64), nullable=False)
    intake_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    target_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    remaining_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    percent_of_target: Mapped[float | None] = mapped_column(Float, nullable=True)
    has_missing_data: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
