from __future__ import annotations

from pydantic import BaseModel, Field


class StressExplanationInput(BaseModel):
    rule_code: str
    mood_state: str
    stress_level: int = Field(ge=1, le=5)
    academic_workload: int = Field(ge=1, le=5)
    base_validation_message: str
    supportive_actions: list[str]


class StressExplanationOutput(BaseModel):
    explanation_text: str = Field(min_length=10, max_length=800)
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
