from __future__ import annotations

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.validators import StrictModel


class ExpenseCreateRequest(StrictModel):
    title: str = Field(min_length=1, max_length=140)
    amount_idr: float = Field(gt=0, le=50_000_000)
    category: str = Field(default="Makan Siang", min_length=1, max_length=64)
    source_place: str | None = Field(default="Kantin", max_length=80)
    expense_date: date | None = None
    meal_id: uuid.UUID | None = None


class ExpenseUpdateRequest(StrictModel):
    title: str | None = Field(default=None, min_length=1, max_length=140)
    amount_idr: float | None = Field(default=None, gt=0, le=50_000_000)
    category: str | None = Field(default=None, min_length=1, max_length=64)
    source_place: str | None = Field(default=None, max_length=80)
    expense_date: date | None = None


class ExpenseRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    amount_idr: float
    category: str
    source_place: str
    expense_date: date
    created_at: datetime


class ExpenseSummaryResponse(BaseModel):
    items: list[ExpenseRecordOut]
    spent_today_idr: float
    spent_week_idr: float
    daily_budget_idr: float
    weekly_target_idr: float
    remaining_today_idr: float
    estimated_monthly_savings_idr: float
