from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import Date, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.database.types import GUID, JSONType


class NutrientGapSnapshot(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "nutrient_gap_snapshots"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    summary_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    akg_target_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("akg_targets.id", ondelete="SET NULL"), nullable=True
    )
    gaps_json: Mapped[list[dict]] = mapped_column(JSONType(), nullable=False)
    recorded_meal_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    data_disclaimer: Mapped[str] = mapped_column(Text, nullable=False)


class FoodRecommendation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_recommendations"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    recommendation_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    target_nutrients_json: Mapped[list[str]] = mapped_column(JSONType(), nullable=False)
    filters_applied_json: Mapped[dict] = mapped_column(JSONType(), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="generated", nullable=False)


class RecommendationItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "recommendation_items"

    recommendation_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("food_recommendations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    food_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="CASCADE"), nullable=False
    )
    suggested_grams: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_cost_idr: Mapped[float | None] = mapped_column(Float, nullable=True)
    score: Mapped[float] = mapped_column(Float, nullable=False)
    reason_summary: Mapped[str] = mapped_column(Text, nullable=False)
    synergy_rule_codes_json: Mapped[list[str]] = mapped_column(
        JSONType(), default=list, nullable=False
    )
    requires_allergy_review: Mapped[bool] = mapped_column(default=False, nullable=False)
    review_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)


class RecommendationFeedback(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "recommendation_feedback"

    recommendation_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("food_recommendations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    recommendation_item_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("recommendation_items.id", ondelete="SET NULL"), nullable=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    action: Mapped[str] = mapped_column(String(32), nullable=False)
