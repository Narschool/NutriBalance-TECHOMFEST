from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.validators import StrictModel


class MoodCheckinCreateRequest(StrictModel):
    mood_state: str = Field(pattern="^(calm|happy|tired|stressed|anxious|overwhelmed|low)$")
    stress_level: int = Field(ge=1, le=5)
    academic_workload: int = Field(ge=1, le=5)
    energy_level: int | None = Field(default=None, ge=1, le=5)
    optional_note: str | None = Field(default=None, max_length=500)


class MoodCheckinUpdateRequest(StrictModel):
    mood_state: str | None = Field(
        default=None,
        pattern="^(calm|happy|tired|stressed|anxious|overwhelmed|low)$",
    )
    stress_level: int | None = Field(default=None, ge=1, le=5)
    academic_workload: int | None = Field(default=None, ge=1, le=5)
    energy_level: int | None = Field(default=None, ge=1, le=5)
    optional_note: str | None = Field(default=None, max_length=500)


class StressSupportRecommendationOut(BaseModel):
    rule_code: str
    rule_version: str
    validation_message: str
    supportive_actions: list[str]
    gentle_meal_suggestions: list[dict]
    safety_escalation: dict | None
    llm_explanation_used: bool
    non_clinical_disclaimer: str = (
        "Panduan kesejahteraan non-klinis. "
        "NutriBalance tidak mendiagnosis atau menggantikan konsultasi medis maupun psikologis profesional."
    )


class MoodCheckinResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    mood_state: str
    stress_level: int
    academic_workload: int
    energy_level: int | None
    optional_note: str | None = None
    safety_flag_triggered: bool
    created_at: datetime
    support: StressSupportRecommendationOut | None = None


class BreathingSessionCreateRequest(StrictModel):
    technique: str = Field(pattern="^(box_4_4_4_4|physiological_sigh|calm_4_7_8)$")
    planned_seconds: int = Field(ge=15, le=3600)
    completed_seconds: int = Field(ge=0, le=3600)
    completed: bool = True


class BreathingSessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    technique: str
    planned_seconds: int
    completed_seconds: int
    completed: bool
    started_at: datetime
    completed_at: datetime | None


class QuestItemOut(BaseModel):
    code: str
    period: str
    title: str
    description: str
    badge_title: str
    points: int
    completed: bool
    completed_at: datetime | None = None


class BadgeItemOut(BaseModel):
    code: str
    title: str
    description: str
    unlocked: bool


class NourishQuestSummaryResponse(BaseModel):
    sprout_points: int
    garden_stage_title: str
    breathing_sessions_count: int
    daily_quests: list[QuestItemOut]
    weekly_quests: list[QuestItemOut]
    badges: list[BadgeItemOut]
    recommended_stress_meal: dict
