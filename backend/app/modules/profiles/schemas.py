from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.validators import StrictModel


class AllergyInput(StrictModel):
    allergen_code: str = Field(min_length=2, max_length=64)
    allergen_name: str = Field(min_length=2, max_length=120)
    severity: str = Field(default="moderate", pattern="^(mild|moderate|severe|anaphylactic)$")


class IntoleranceInput(StrictModel):
    intolerance_code: str = Field(min_length=2, max_length=64)
    intolerance_name: str = Field(min_length=2, max_length=120)


class DislikedFoodInput(StrictModel):
    food_id: uuid.UUID | None = None
    keyword: str = Field(min_length=2, max_length=120)


class RestrictionInput(StrictModel):
    restriction_code: str = Field(min_length=2, max_length=64)
    description: str | None = Field(default=None, max_length=255)


class BudgetInput(StrictModel):
    currency: str = Field(default="IDR", max_length=8)
    daily_budget: float | None = Field(default=None, ge=0, le=10_000_000)
    weekly_budget: float | None = Field(default=None, ge=0, le=70_000_000)


class LifestyleInput(StrictModel):
    sleep_hours_avg: float | None = Field(default=None, ge=1.0, le=18.0)
    study_workload_level: int | None = Field(default=None, ge=1, le=5)
    meals_per_day_target: int = Field(default=3, ge=1, le=8)
    exercise_frequency: str | None = Field(default=None, max_length=32)
    breakfast_habit: str | None = Field(default=None, max_length=32)
    daily_routines: list[str] | None = None
    preferred_meal_times: list[str] | None = None
    food_sources: list[str] | None = None


class ProfileUpdateRequest(StrictModel):
    full_name: str | None = Field(default=None, max_length=120)
    onboarding_completed: bool | None = None
    age_years: int | None = Field(default=None, ge=10, le=100)
    birth_year: int | None = Field(default=None, ge=1920, le=2020)
    biological_sex: str | None = Field(default=None, pattern="^(male|female)$")
    activity_level: str | None = Field(
        default=None, pattern="^(sedentary|light|moderate|active|very_active)$"
    )
    is_pregnant: bool | None = None
    is_lactating: bool | None = None
    cooking_availability: str | None = Field(
        default=None, pattern="^(none|minimal|moderate|full)$"
    )
    max_cooking_minutes: int | None = Field(default=None, ge=0, le=240)
    timezone: str | None = Field(default=None, max_length=64)
    weight_kg: float | None = Field(default=None, gt=20.0, le=350.0)
    height_cm: float | None = Field(default=None, gt=80.0, le=250.0)
    dietary_preferences: list[str] | None = None
    allergies: list[AllergyInput] | None = None
    intolerances: list[IntoleranceInput] | None = None
    disliked_foods: list[DislikedFoodInput] | None = None
    restrictions: list[RestrictionInput] | None = None
    budget: BudgetInput | None = None
    lifestyle: LifestyleInput | None = None


class AnthropometricResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    weight_kg: float
    height_cm: float
    recorded_at: datetime


class AllergyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    allergen_code: str
    allergen_name: str
    severity: str


class IntoleranceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    intolerance_code: str
    intolerance_name: str


class DislikedFoodResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    food_id: uuid.UUID | None
    keyword: str


class RestrictionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    restriction_code: str
    description: str | None


class BudgetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    currency: str
    daily_budget: float | None
    weekly_budget: float | None


class LifestyleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sleep_hours_avg: float | None
    study_workload_level: int | None
    meals_per_day_target: int
    exercise_frequency: str | None = None
    breakfast_habit: str | None = None
    daily_routines_json: list[str] = []
    preferred_meal_times_json: list[str] = []
    food_sources_json: list[str] = []


class ProfileResponse(BaseModel):
    user_id: uuid.UUID
    full_name: str | None = None
    onboarding_completed: bool = False
    age_years: int | None
    birth_year: int | None
    biological_sex: str | None
    activity_level: str
    is_pregnant: bool
    is_lactating: bool
    cooking_availability: str
    max_cooking_minutes: int | None
    timezone: str
    latest_anthropometric: AnthropometricResponse | None
    anthropometric_history_count: int
    dietary_preferences: list[str]
    allergies: list[AllergyResponse]
    intolerances: list[IntoleranceResponse]
    disliked_foods: list[DislikedFoodResponse]
    restrictions: list[RestrictionResponse]
    active_budget: BudgetResponse | None
    lifestyle: LifestyleResponse | None
