from __future__ import annotations

from pydantic import BaseModel, Field


class StressMealIngredientItem(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    grams: float = Field(default=100.0, gt=0, le=2000)


class StressMealSuggestionItem(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    rationale: str = Field(min_length=8, max_length=320)
    match_tag: str = Field(default="Menu Nyaman", max_length=48)
    prep_minutes: int = Field(default=10, ge=1, le=90)
    ingredients: list[StressMealIngredientItem] = Field(default_factory=list, max_length=6)


class StressExplanationInput(BaseModel):
    rule_code: str
    mood_state: str
    stress_level: int = Field(ge=1, le=5)
    academic_workload: int = Field(ge=1, le=5)
    energy_level: int | None = Field(default=None, ge=1, le=5)
    time_of_day: str = "siang"
    suggested_meal_type: str = "lunch"
    daily_budget_idr: int | None = None
    remaining_energy_kcal: int | None = None
    meals_logged_today: list[str] = Field(default_factory=list)
    cooking_availability: str | None = None
    max_cooking_minutes: int | None = None
    allergies: list[str] = Field(default_factory=list)
    disliked_foods: list[str] = Field(default_factory=list)
    dietary_preferences: list[str] = Field(default_factory=list)
    candidate_foods: list[str] = Field(default_factory=list)
    base_validation_message: str
    supportive_actions: list[str]


class StressExplanationOutput(BaseModel):
    explanation_text: str = Field(min_length=10, max_length=800)
    meal_suggestions: list[StressMealSuggestionItem] = Field(default_factory=list, max_length=4)
    used_llm: bool = False


class NutritionInsightInput(BaseModel):
    summary_date: str
    recorded_meal_count: int
    focus_nutrients: list[str]
    top_gaps_summary: list[str]
    recommended_foods: list[str]
    synergy_notes: list[str]


class NutritionInsightOutput(BaseModel):
    headline: str = Field(min_length=5, max_length=160)
    insight_text: str = Field(min_length=10, max_length=1000)
    practical_tips: list[str] = Field(default_factory=list, max_length=5)
    used_llm: bool = False
