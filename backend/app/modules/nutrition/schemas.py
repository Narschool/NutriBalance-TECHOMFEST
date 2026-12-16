from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class NutrientIntakeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nutrient_code: str
    intake_amount: float | None
    unit: str
    target_amount: float | None
    remaining_amount: float | None
    percent_of_target: float | None
    has_missing_data: bool


class DailySummaryOut(BaseModel):
    summary_date: date
    timezone: str
    meal_count: int
    calculation_version: str
    totals: dict[str, float | None]
    missing_nutrients: list[str]
    completeness_ratio: float
    recalculated_at: datetime
    disclaimer: str = (
        "Calculated deterministically from logged meals and food composition tables. "
        "Missing nutrient values are explicitly omitted rather than treated as zero. "
        "Low recorded intake does not establish a clinical deficiency."
    )


class DailyNutritionDetailOut(BaseModel):
    summary: DailySummaryOut
    nutrients: list[NutrientIntakeOut]
    meal_ids: list[uuid.UUID]
