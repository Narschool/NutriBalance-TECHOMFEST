from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.database.types import GUID, JSONType


class UserProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    age_years: Mapped[int | None] = mapped_column(Integer, nullable=True)
    birth_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    biological_sex: Mapped[str | None] = mapped_column(String(16), nullable=True)
    activity_level: Mapped[str] = mapped_column(String(32), default="moderate", nullable=False)
    is_pregnant: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_lactating: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    cooking_availability: Mapped[str] = mapped_column(
        String(32), default="moderate", nullable=False
    )
    max_cooking_minutes: Mapped[int | None] = mapped_column(Integer, default=30, nullable=True)
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Jakarta", nullable=False)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class AnthropometricRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Append-only historical anthropometric records to preserve progress history."""

    __tablename__ = "anthropometric_records"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    weight_kg: Mapped[float] = mapped_column(Float, nullable=False)
    height_cm: Mapped[float] = mapped_column(Float, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)


class LifestyleProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "lifestyle_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    sleep_hours_avg: Mapped[float | None] = mapped_column(Float, nullable=True)
    study_workload_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    meals_per_day_target: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    exercise_frequency: Mapped[str | None] = mapped_column(String(32), nullable=True)
    breakfast_habit: Mapped[str | None] = mapped_column(String(32), nullable=True)
    daily_routines_json: Mapped[list[str]] = mapped_column(JSONType(), default=list, nullable=False)
    preferred_meal_times_json: Mapped[list[str]] = mapped_column(
        JSONType(), default=list, nullable=False
    )
    food_sources_json: Mapped[list[str]] = mapped_column(JSONType(), default=list, nullable=False)


class DietaryPreference(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "dietary_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    preference_code: Mapped[str] = mapped_column(String(64), nullable=False)


class FoodAllergy(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_allergies"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    allergen_code: Mapped[str] = mapped_column(String(64), nullable=False)
    allergen_name: Mapped[str] = mapped_column(String(120), nullable=False)
    severity: Mapped[str] = mapped_column(String(24), default="moderate", nullable=False)


class FoodIntolerance(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_intolerances"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    intolerance_code: Mapped[str] = mapped_column(String(64), nullable=False)
    intolerance_name: Mapped[str] = mapped_column(String(120), nullable=False)


class DislikedFood(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "disliked_foods"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    food_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="SET NULL"), nullable=True
    )
    keyword: Mapped[str] = mapped_column(String(120), nullable=False)


class DietaryRestriction(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "dietary_restrictions"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    restriction_code: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)


class UserBudget(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_budgets"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    currency: Mapped[str] = mapped_column(String(8), default="IDR", nullable=False)
    daily_budget: Mapped[float | None] = mapped_column(Float, nullable=True)
    weekly_budget: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    effective_from: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)


class UserActivityRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "user_activity_records"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    activity_type: Mapped[str] = mapped_column(String(64), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    intensity: Mapped[str] = mapped_column(String(24), default="moderate", nullable=False)
    recorded_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
