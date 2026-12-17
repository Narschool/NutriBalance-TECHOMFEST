from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.validators import StrictModel


class MealPlanCreateRequest(StrictModel):
    title: str = Field(min_length=2, max_length=160)
    start_date: date
    end_date: date
    target_daily_budget: float | None = Field(default=None, ge=0, le=10_000_000)
    currency: str = Field(default="IDR", max_length=8)

    @model_validator(mode="after")
    def validate_dates(self) -> MealPlanCreateRequest:
        if self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class PlannedItemCreateRequest(StrictModel):
    plan_date: date
    meal_type: str = Field(pattern="^(breakfast|lunch|dinner|snack)$")
    food_id: uuid.UUID
    portion_grams: float = Field(gt=0, le=5000)
    notes: str | None = Field(default=None, max_length=255)


class PlannedSlotItemInput(StrictModel):
    food_id: uuid.UUID
    portion_grams: float = Field(default=100.0, gt=0, le=5000)


class PlannedSlotSyncRequest(StrictModel):
    plan_date: date
    meal_type: Literal["breakfast", "lunch", "dinner", "snack"]
    title: str | None = Field(default=None, min_length=2, max_length=160)
    daily_budget: float | None = Field(default=None, ge=0, le=10_000_000)
    items: list[PlannedSlotItemInput] = Field(default_factory=list, max_length=100)
    mode: Literal["replace", "append", "remove"] = "replace"


class PlannedMealItemOut(BaseModel):
    id: uuid.UUID
    food_id: uuid.UUID
    food_name_id: str
    portion_grams: float
    estimated_cost_idr: float | None


class PlannedMealOut(BaseModel):
    id: uuid.UUID
    plan_date: date
    meal_type: str
    estimated_cost_idr: float | None
    items: list[PlannedMealItemOut]


class MealPlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    start_date: date
    end_date: date
    target_daily_budget: float | None
    currency: str
    status: str
    planned_meals: list[PlannedMealOut]
    total_estimated_cost_idr: float
    counts_toward_consumed_intake: bool = False
    created_at: datetime


class ShoppingListCreateRequest(StrictModel):
    title: str = Field(default="Weekly Shopping List", min_length=2, max_length=160)
    meal_plan_id: uuid.UUID | None = None
    extra_items: list[dict] | None = None


class ShoppingListItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    food_id: uuid.UUID | None
    item_name: str
    quantity_grams: float
    estimated_cost_idr: float | None
    is_purchased: bool


class ShoppingListResponse(BaseModel):
    id: uuid.UUID
    title: str
    meal_plan_id: uuid.UUID | None
    status: str
    items: list[ShoppingListItemOut]
    total_estimated_cost_idr: float


class ShoppingItemAddRequest(StrictModel):
    item_name: str = Field(min_length=1, max_length=160)
    quantity_grams: float = Field(default=100.0, gt=0, le=50000)
    estimated_cost_idr: float | None = Field(default=None, ge=0, le=10_000_000)
    food_id: uuid.UUID | None = None


class ShoppingItemUpdateRequest(StrictModel):
    is_purchased: bool | None = None
    quantity_grams: float | None = Field(default=None, gt=0, le=50000)
    estimated_cost_idr: float | None = Field(default=None, ge=0, le=10_000_000)
