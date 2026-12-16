from __future__ import annotations

import uuid
from datetime import date

from pydantic import BaseModel, Field

from app.core.validators import StrictModel


class NutrientGapItemOut(BaseModel):
    nutrient_code: str
    unit: str
    recorded_intake: float | None
    daily_target: float
    remaining_target: float
    percent_achieved: float | None
    has_missing_data: bool


class NutrientGapsResponse(BaseModel):
    summary_date: date
    recorded_meal_count: int
    akg_version: str
    gaps: list[NutrientGapItemOut]
    synergy_opportunities: list[dict]
    inhibitor_warnings: list[dict]
    data_disclaimer: str


class RecommendedFoodOut(BaseModel):
    food_id: uuid.UUID
    tkpi_code: str
    name_id: str
    suggested_grams: float
    estimated_cost_idr: float | None
    typical_prep_minutes: int | None
    score: float
    target_contributions: dict[str, float]
    synergy_notes: list[str]
    requires_allergy_review: bool
    review_reason: str | None


class FoodRecommendationsResponse(BaseModel):
    recommendation_id: uuid.UUID
    summary_date: date
    focus_nutrients: list[str]
    filters_applied: dict
    items: list[RecommendedFoodOut]


class MealCombinationOut(BaseModel):
    title: str
    foods: list[RecommendedFoodOut]
    total_estimated_cost_idr: float
    synergy_explanation: str
    combined_contributions: dict[str, float]


class MealRecommendationsResponse(BaseModel):
    summary_date: date
    focus_nutrients: list[str]
    combinations: list[MealCombinationOut]


class SimulationItemInput(StrictModel):
    food_id: uuid.UUID
    portion_grams: float = Field(gt=0, le=5000)


class SimulationRequest(StrictModel):
    target_date: date | None = None
    items: list[SimulationItemInput] = Field(min_length=1, max_length=20)


class SimulatedNutrientDeltaOut(BaseModel):
    nutrient_code: str
    unit: str
    previous_intake: float | None
    added_amount: float | None
    projected_intake: float | None
    daily_target: float | None
    projected_percent_of_target: float | None


class SimulationResponse(BaseModel):
    target_date: date
    is_persisted: bool = False
    nutrients: list[SimulatedNutrientDeltaOut]
    synergy_notes: list[str]


class NutritionAiInsightResponse(BaseModel):
    summary_date: date
    headline: str
    insight_text: str
    practical_tips: list[str]
    provider_name: str
    model_version: str
    used_llm: bool
    disclaimer: str


class DislikeAlternativeRequest(StrictModel):
    food_id: uuid.UUID
    recommendation_id: uuid.UUID | None = None
    focus_nutrient: str | None = Field(default=None, max_length=64)
    exclude_food_ids: list[uuid.UUID] = Field(default_factory=list, max_length=30)
    persist_dislike: bool = True
    target_date: date | None = None
    limit: int = Field(default=4, ge=1, le=12)


class DislikeAlternativeResponse(BaseModel):
    disliked_food_id: uuid.UUID
    disliked_food_name: str
    persisted_to_profile: bool
    focus_nutrients: list[str]
    alternatives: list[RecommendedFoodOut]
