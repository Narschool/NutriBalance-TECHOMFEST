from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field

from app.core.validators import StrictModel


class DetectedIngredientOut(BaseModel):
    id: uuid.UUID
    ingredient_name: str
    matched_food_id: uuid.UUID | None
    confidence: float
    estimated_grams: float


class DetectedFoodItemOut(BaseModel):
    id: uuid.UUID
    detected_name: str
    effective_food_id: uuid.UUID | None
    matched_food_id: uuid.UUID | None
    user_corrected_food_id: uuid.UUID | None
    candidate_matches: list[dict]
    identification_confidence: float
    estimated_portion_grams: float
    user_corrected_grams: float | None
    effective_portion_grams: float
    portion_uncertainty: str
    needs_user_confirmation: bool
    is_selected: bool
    ingredients: list[DetectedIngredientOut]


class ScanItemPatchRequest(StrictModel):
    matched_food_id: uuid.UUID | None = None
    corrected_grams: float | None = Field(default=None, gt=0, le=5000)
    is_selected: bool | None = None
    notes: str | None = Field(default=None, max_length=255)


class ScanItemAddRequest(StrictModel):
    food_id: uuid.UUID
    portion_grams: float = Field(gt=0, le=5000)


class ScanConfirmRequest(StrictModel):
    meal_type: str | None = Field(default=None, pattern="^(breakfast|lunch|dinner|snack)$")
    consumed_date: date | None = None
    consumed_at: datetime | None = None
    timezone: str = Field(default="Asia/Jakarta", max_length=64)
    title: str | None = Field(default=None, max_length=160)
    notes: str | None = Field(default=None, max_length=500)


class FoodScanResponse(BaseModel):
    scan_id: uuid.UUID
    status: str
    meal_type: str
    provider_name: str | None
    model_version: str | None
    failure_reason: str | None
    requires_review: bool
    overall_confidence: float | None
    warnings: list[str]
    preliminary_nutrition: dict | None
    detected_items: list[DetectedFoodItemOut]
    confirmed_meal_id: uuid.UUID | None
    submitted_at: datetime
    completed_at: datetime | None
    confirmed_at: datetime | None


class SignedImageUrlResponse(BaseModel):
    scan_id: uuid.UUID
    signed_url: str
    expires_in_seconds: int
