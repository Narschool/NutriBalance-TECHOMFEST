from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.database.types import GUID, JSONType


class FoodScan(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_scans"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(32), default="uploaded", index=True, nullable=False)
    meal_type: Mapped[str] = mapped_column(String(24), default="lunch", nullable=False)
    provider_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    model_version: Mapped[str | None] = mapped_column(String(64), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    confirmed_meal_id: Mapped[uuid.UUID | None] = mapped_column(GUID(), nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ScanImage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Stores private object key only — never a public image URL."""

    __tablename__ = "scan_images"

    scan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("food_scans.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    object_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    content_type: Mapped[str] = mapped_column(String(64), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    width_px: Mapped[int] = mapped_column(Integer, nullable=False)
    height_px: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    retention_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class ScanResult(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "scan_results"

    scan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("food_scans.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    raw_schema_version: Mapped[str] = mapped_column(String(32), default="v1", nullable=False)
    overall_confidence: Mapped[float] = mapped_column(Float, nullable=False)
    requires_review: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    summary_json: Mapped[dict] = mapped_column(JSONType(), default=dict, nullable=False)
    warnings_json: Mapped[list[str]] = mapped_column(JSONType(), default=list, nullable=False)


class DetectedFoodItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "detected_food_items"

    scan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("food_scans.id", ondelete="CASCADE"), index=True, nullable=False
    )
    detected_name: Mapped[str] = mapped_column(String(160), nullable=False)
    matched_food_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="SET NULL"), nullable=True
    )
    candidate_matches_json: Mapped[list[dict]] = mapped_column(
        JSONType(), default=list, nullable=False
    )
    identification_confidence: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_portion_grams: Mapped[float] = mapped_column(Float, nullable=False)
    portion_uncertainty: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    needs_user_confirmation: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_selected: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    user_corrected_food_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="SET NULL"), nullable=True
    )
    user_corrected_grams: Mapped[float | None] = mapped_column(Float, nullable=True)


class DetectedIngredient(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "detected_ingredients"

    detected_item_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("detected_food_items.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    ingredient_name: Mapped[str] = mapped_column(String(160), nullable=False)
    matched_food_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="SET NULL"), nullable=True
    )
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_grams: Mapped[float] = mapped_column(Float, nullable=False)


class RecognitionFeedback(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "recognition_feedback"

    scan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("food_scans.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    detected_item_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("detected_food_items.id", ondelete="SET NULL"), nullable=True
    )
    feedback_type: Mapped[str] = mapped_column(String(32), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
