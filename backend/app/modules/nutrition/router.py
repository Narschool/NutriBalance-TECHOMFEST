from __future__ import annotations

from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.nutrition.schemas import (
    DailyNutritionDetailOut,
    DailySummaryOut,
    NutrientIntakeOut,
)
from app.modules.nutrition.service import NutritionService
from app.modules.profiles.repository import ProfileRepository
from app.modules.users.models import User

router = APIRouter(prefix="/nutrition", tags=["Daily Nutrition"])


def _user_today(db: Session, user: User) -> date:
    profile = ProfileRepository(db).get_or_create_profile(user.id)
    try:
        tz = ZoneInfo(profile.timezone or "Asia/Jakarta")
    except Exception:
        tz = ZoneInfo("Asia/Jakarta")
    return datetime.now(tz).date()


@router.get("/daily", response_model=DailyNutritionDetailOut)
def get_today_nutrition(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyNutritionDetailOut:
    today = _user_today(db, current_user)
    return NutritionService(db).get_daily_detail(current_user.id, today)


@router.get("/daily/{target_date}", response_model=DailyNutritionDetailOut)
def get_daily_nutrition(
    target_date: date,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyNutritionDetailOut:
    return NutritionService(db).get_daily_detail(current_user.id, target_date)


@router.get("/daily/{target_date}/summary", response_model=DailySummaryOut)
def get_daily_summary(
    target_date: date,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailySummaryOut:
    return NutritionService(db).get_daily_detail(current_user.id, target_date).summary


@router.get("/daily/{target_date}/nutrients", response_model=list[NutrientIntakeOut])
def get_daily_nutrients(
    target_date: date,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NutrientIntakeOut]:
    return NutritionService(db).get_daily_detail(current_user.id, target_date).nutrients
