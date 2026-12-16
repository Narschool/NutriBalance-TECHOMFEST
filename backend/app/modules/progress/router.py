from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.progress.service import ProgressService
from app.modules.users.models import User

router = APIRouter(prefix="/progress", tags=["Progress & Analytics"])


@router.get("/weekly")
def get_weekly_progress(
    end_date: date | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return ProgressService(db).get_weekly_progress(current_user.id, end_date)


@router.get("/nutrition")
def get_nutrition_trends(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    nutrient_code: str = Query(default="energy_kcal", max_length=64),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return ProgressService(db).get_nutrition_trends(
        current_user.id, start_date, end_date, nutrient_code
    )


@router.get("/history")
def get_progress_history(
    limit: int = Query(default=30, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return ProgressService(db).get_history(current_user.id, limit)
