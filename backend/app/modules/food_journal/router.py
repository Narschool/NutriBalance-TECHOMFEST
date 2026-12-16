from __future__ import annotations

import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.auth.schemas import MessageResponse
from app.modules.food_journal.schemas import (
    MealCreateRequest,
    MealItemInput,
    MealItemUpdateInput,
    MealListResponse,
    MealResponse,
    MealUpdateRequest,
)
from app.modules.food_journal.service import FoodJournalService
from app.modules.users.models import User

router = APIRouter(prefix="/meals", tags=["Food Journal"])


@router.post("", response_model=MealResponse, status_code=201)
def create_meal(
    payload: MealCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealResponse:
    return FoodJournalService(db).create_meal(current_user.id, payload)


@router.get("", response_model=MealListResponse)
def list_meals(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    meal_type: str | None = Query(default=None, pattern="^(breakfast|lunch|dinner|snack)$"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealListResponse:
    return FoodJournalService(db).list_meals(
        current_user.id, start_date, end_date, meal_type, limit, offset
    )


@router.get("/{meal_id}", response_model=MealResponse)
def get_meal(
    meal_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealResponse:
    return FoodJournalService(db).get_meal(current_user.id, meal_id)


@router.patch("/{meal_id}", response_model=MealResponse)
def update_meal(
    meal_id: uuid.UUID,
    payload: MealUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealResponse:
    return FoodJournalService(db).update_meal(current_user.id, meal_id, payload)


@router.delete("/{meal_id}", response_model=MessageResponse)
def delete_meal(
    meal_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    FoodJournalService(db).delete_meal(current_user.id, meal_id)
    return MessageResponse(message="Meal deleted and daily nutrition recalculated.")


@router.post("/{meal_id}/items", response_model=MealResponse, status_code=201)
def add_meal_item(
    meal_id: uuid.UUID,
    payload: MealItemInput,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealResponse:
    return FoodJournalService(db).add_item(current_user.id, meal_id, payload)


@router.patch("/{meal_id}/items/{item_id}", response_model=MealResponse)
def update_meal_item(
    meal_id: uuid.UUID,
    item_id: uuid.UUID,
    payload: MealItemUpdateInput,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealResponse:
    return FoodJournalService(db).update_item(current_user.id, meal_id, item_id, payload)


@router.delete("/{meal_id}/items/{item_id}", response_model=MealResponse)
def delete_meal_item(
    meal_id: uuid.UUID,
    item_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealResponse:
    return FoodJournalService(db).delete_item(current_user.id, meal_id, item_id)
