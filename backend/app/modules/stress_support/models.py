from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.database.types import GUID, JSONType


class MoodCheckin(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Sensitive emotional check-in record strictly scoped to the owning user."""

    __tablename__ = "mood_checkins"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    mood_state: Mapped[str] = mapped_column(String(32), nullable=False)
    stress_level: Mapped[int] = mapped_column(Integer, nullable=False)
    academic_workload: Mapped[int] = mapped_column(Integer, nullable=False)
    energy_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    optional_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    safety_flag_triggered: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class BreathingSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "breathing_sessions"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    technique: Mapped[str] = mapped_column(String(64), nullable=False)
    planned_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    completed_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class StressSupportRecommendation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "stress_support_recommendations"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    checkin_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("mood_checkins.id", ondelete="CASCADE"), index=True, nullable=False
    )
    rule_code: Mapped[str] = mapped_column(String(64), nullable=False)
    rule_version: Mapped[str] = mapped_column(String(32), nullable=False)
    validation_message: Mapped[str] = mapped_column(Text, nullable=False)
    supportive_actions_json: Mapped[list[str]] = mapped_column(JSONType(), default=list, nullable=False)
    gentle_meal_suggestions_json: Mapped[list[dict]] = mapped_column(JSONType(), default=list, nullable=False)
    safety_escalation_json: Mapped[dict | None] = mapped_column(JSONType(), nullable=True)
    llm_explanation_used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class WellnessActivityRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "wellness_activity_records"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    activity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    notes_redacted: Mapped[str | None] = mapped_column(String(255), nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
