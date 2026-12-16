from __future__ import annotations

import uuid
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.modules.budget.models import ExpenseRecord
from app.modules.budget.schemas import (
    ExpenseCreateRequest,
    ExpenseRecordOut,
    ExpenseSummaryResponse,
    ExpenseUpdateRequest,
)
from app.modules.profiles.models import UserBudget


def _encode_notes(title: str, source_place: str | None) -> str:
    place = (source_place or "Warung / Kampus").strip()
    return f"{title.strip()} | {place}"


def _decode_notes(notes: str | None) -> tuple[str, str]:
    raw = (notes or "").strip()
    if " | " in raw:
        left, right = raw.split(" | ", 1)
        return left.strip() or "Pengeluaran Makan", right.strip() or "Kantin"
    return raw or "Pengeluaran Makan", "Kantin"


class BudgetService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _to_out(self, row: ExpenseRecord) -> ExpenseRecordOut:
        title, source_place = _decode_notes(row.notes)
        return ExpenseRecordOut(
            id=row.id,
            title=title,
            amount_idr=round(row.amount_idr, 0),
            category=row.category,
            source_place=source_place,
            expense_date=row.expense_date,
            created_at=row.created_at,
        )

    def get_summary_and_expenses(
        self,
        user_id: uuid.UUID,
        period: str = "all",
        category: str | None = None,
        q: str | None = None,
    ) -> ExpenseSummaryResponse:
        today = date.today()
        week_start = today - timedelta(days=6)

        all_rows = list(
            self.db.scalars(
                select(ExpenseRecord)
                .where(ExpenseRecord.user_id == user_id)
                .order_by(ExpenseRecord.expense_date.desc(), ExpenseRecord.created_at.desc())
            ).all()
        )

        spent_today = sum(r.amount_idr for r in all_rows if r.expense_date == today)
        spent_week = sum(r.amount_idr for r in all_rows if r.expense_date >= week_start)

        active_budget = self.db.scalar(
            select(UserBudget)
            .where(UserBudget.user_id == user_id, UserBudget.is_active.is_(True))
            .order_by(UserBudget.created_at.desc())
            .limit(1)
        )
        daily_budget = float(active_budget.daily_budget) if active_budget else 25000.0
        weekly_target = (
            float(active_budget.weekly_budget) if active_budget and active_budget.weekly_budget else daily_budget * 7.0
        )
        remaining_today = max(0.0, daily_budget - spent_today)
        # Estimate monthly savings compared to online delivery baseline (~Rp38k/day above budget or Rp14.5k vs Rp38k)
        estimated_monthly_savings = max(0.0, round((38000.0 - daily_budget * 0.62) * 12.0, 0))

        filtered: list[ExpenseRecordOut] = []
        lower_q = (q or "").strip().lower()
        for row in all_rows:
            if period == "today" and row.expense_date != today:
                continue
            if period == "week" and row.expense_date < week_start:
                continue
            if category and row.category.lower() != category.lower():
                continue
            out = self._to_out(row)
            if lower_q:
                hay = f"{out.title} {out.source_place} {out.category}".lower()
                if lower_q not in hay:
                    continue
            filtered.append(out)

        return ExpenseSummaryResponse(
            items=filtered,
            spent_today_idr=round(spent_today, 0),
            spent_week_idr=round(spent_week, 0),
            daily_budget_idr=round(daily_budget, 0),
            weekly_target_idr=round(weekly_target, 0),
            remaining_today_idr=round(remaining_today, 0),
            estimated_monthly_savings_idr=round(estimated_monthly_savings, 0),
        )

    def create_expense(self, user_id: uuid.UUID, payload: ExpenseCreateRequest) -> ExpenseRecordOut:
        row = ExpenseRecord(
            user_id=user_id,
            expense_date=payload.expense_date or date.today(),
            amount_idr=float(payload.amount_idr),
            category=payload.category.strip(),
            meal_id=payload.meal_id,
            notes=_encode_notes(payload.title, payload.source_place),
        )
        self.db.add(row)
        self.db.commit()
        self.db.refresh(row)
        return self._to_out(row)

    def update_expense(
        self,
        user_id: uuid.UUID,
        expense_id: uuid.UUID,
        payload: ExpenseUpdateRequest,
    ) -> ExpenseRecordOut:
        row = self.db.scalar(
            select(ExpenseRecord).where(
                ExpenseRecord.id == expense_id,
                ExpenseRecord.user_id == user_id,
            )
        )
        if row is None:
            raise NotFoundError("Expense record not found.")

        cur_title, cur_place = _decode_notes(row.notes)
        next_title = payload.title if payload.title is not None else cur_title
        next_place = payload.source_place if payload.source_place is not None else cur_place
        row.notes = _encode_notes(next_title, next_place)

        if payload.amount_idr is not None:
            row.amount_idr = float(payload.amount_idr)
        if payload.category is not None:
            row.category = payload.category.strip()
        if payload.expense_date is not None:
            row.expense_date = payload.expense_date

        self.db.commit()
        self.db.refresh(row)
        return self._to_out(row)

    def delete_expense(self, user_id: uuid.UUID, expense_id: uuid.UUID) -> None:
        row = self.db.scalar(
            select(ExpenseRecord).where(
                ExpenseRecord.id == expense_id,
                ExpenseRecord.user_id == user_id,
            )
        )
        if row is None:
            raise NotFoundError("Expense record not found.")
        self.db.delete(row)
        self.db.commit()
