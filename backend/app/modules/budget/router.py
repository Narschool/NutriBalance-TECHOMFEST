from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.budget.schemas import (
    ExpenseCreateRequest,
    ExpenseRecordOut,
    ExpenseSummaryResponse,
    ExpenseUpdateRequest,
)
from app.modules.budget.service import BudgetService
from app.modules.users.models import User

router = APIRouter(prefix="/budget", tags=["Budget & Expenses"])


@router.get("/expenses", response_model=ExpenseSummaryResponse)
def list_expenses(
    period: str = Query(default="all", pattern="^(today|week|all)$"),
    category: str | None = Query(default=None, max_length=64),
    q: str | None = Query(default=None, max_length=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ExpenseSummaryResponse:
    return BudgetService(db).get_summary_and_expenses(current_user.id, period=period, category=category, q=q)


@router.post("/expenses", response_model=ExpenseRecordOut, status_code=201)
def create_expense(
    payload: ExpenseCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ExpenseRecordOut:
    return BudgetService(db).create_expense(current_user.id, payload)


@router.patch("/expenses/{expense_id}", response_model=ExpenseRecordOut)
def update_expense(
    expense_id: uuid.UUID,
    payload: ExpenseUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ExpenseRecordOut:
    return BudgetService(db).update_expense(current_user.id, expense_id, payload)


@router.delete("/expenses/{expense_id}")
def delete_expense(
    expense_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    BudgetService(db).delete_expense(current_user.id, expense_id)
    return {"message": "Expense record deleted."}
