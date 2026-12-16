from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.validators import StrictModel


class MealItemInput(StrictModel):
    food_id: uuid.UUID
    serving_unit_id: uuid.UUID | None = None
    quantity: float = Field(default=1.0, gt=0, le=100)
    portion_grams: float | None = Field(default=None, gt=0, le=5000)
    portion_uncertainty: str = Field(default="low", pattern="^(low|medium|high)$")

    @model_validator(mode="after")
    def validate_portion_source(self) -> MealItemInput:
        if self.portion_grams is None and self.serving_unit_id is None:
            raise ValueError("Provide either portion_grams or serving_unit_id.")
        return self


class MealItemUpdateInput(StrictModel):
    food_id: uuid.UUID | None = None
    serving_unit_id: uuid.UUID | None = None
    quantity: float | None = Field(default=None, gt=0, le=100)
    portion_grams: float | None = Field(default=None, gt=0, le=5000)
    portion_uncertainty: str | None = Field(default=None, pattern="^(low|medium|high)$")


class MealCreateRequest(StrictModel):
    meal_type: str = Field(pattern="^(breakfast|lunch|dinner|snack)$")
    consumed_date: date | None = None
    consumed_at: datetime | None = None
    timezone: str = Field(default="Asia/Jakarta", max_length=64)
    title: str | None = Field(default=None, max_length=160)
    notes: str | None = Field(default=None, max_length=500)
    items: list[MealItemInput] = Field(min_length=1, max_length=50)


class MealUpdateRequest(StrictModel):
    meal_type: str | None = Field(default=None, pattern="^(breakfast|lunch|dinner|snack)$")
    consumed_date: date | None = None
    title: str | None = Field(default=None, max_length=160)
    notes: str | None = Field(default=None, max_length=500)


class MealItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    food_id: uuid.UUID
    food_name_id: str
    serving_unit_id: uuid.UUID | None
    quantity: float
    portion_grams: float
    portion_uncertainty: str
    entry_source: str


class MealNutritionOut(BaseModel):
    calculation_version: str
    dataset_version_code: str
    nutrients: dict[str, float | None]
    missing_nutrients: list[str]
    completeness_ratio: float


class MealResponse(BaseModel):
    id: uuid.UUID
    meal_type: str
    consumed_date: date
    consumed_at: datetime
    timezone: str
    entry_source: str
    source_scan_id: uuid.UUID | None
    title: str | None
    notes: str | None
    items: list[MealItemOut]
    nutrition: MealNutritionOut
    created_at: datetime
    updated_at: datetime


class MealListResponse(BaseModel):
    items: list[MealResponse]
    total: int
    limit: int
    offset: int
