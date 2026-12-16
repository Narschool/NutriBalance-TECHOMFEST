from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class RawDetectedIngredient(BaseModel):
    ingredient_name: str = Field(min_length=1, max_length=120)
    confidence: float = Field(ge=0.0, le=1.0)
    estimated_grams: float = Field(gt=0.0, le=5000.0)


class RawDetectedFoodItem(BaseModel):
    food_name: str = Field(min_length=1, max_length=160)
    confidence: float = Field(ge=0.0, le=1.0)
    estimated_portion_grams: float = Field(gt=0.0, le=5000.0)
    portion_uncertainty: Literal["low", "medium", "high"] = "medium"
    ingredients: list[RawDetectedIngredient] = Field(default_factory=list)


class RawVisionOutput(BaseModel):
    status: Literal["completed", "image_too_blurry", "no_food_detected", "unsupported_food"] = (
        "completed"
    )
    overall_confidence: float = Field(ge=0.0, le=1.0)
    detected_items: list[RawDetectedFoodItem] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
