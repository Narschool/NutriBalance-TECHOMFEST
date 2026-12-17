from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.meal_planner.schemas import (
    MealPlanCreateRequest,
    MealPlanResponse,
    PlannedItemCreateRequest,
    PlannedSlotSyncRequest,
    ShoppingItemAddRequest,
    ShoppingItemUpdateRequest,
    ShoppingListCreateRequest,
    ShoppingListResponse,
)
from app.modules.meal_planner.service import MealPlannerService
from app.modules.users.models import User

router = APIRouter(prefix="/meal-plans", tags=["Meal Planner & Budget"])
shopping_router = APIRouter(prefix="/shopping-lists", tags=["Meal Planner & Budget"])


@router.post("", response_model=MealPlanResponse, status_code=201)
def create_meal_plan(
    payload: MealPlanCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealPlanResponse:
    return MealPlannerService(db).create_plan(current_user.id, payload)


@router.get("", response_model=list[MealPlanResponse])
def list_meal_plans(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MealPlanResponse]:
    return MealPlannerService(db).list_plans(current_user.id, limit, offset)


@router.put("/slots", response_model=MealPlanResponse)
def sync_daily_meal_plan_slot(
    payload: PlannedSlotSyncRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealPlanResponse:
    return MealPlannerService(db).sync_daily_slot(current_user.id, payload)


@router.post("/{plan_id}/items", response_model=MealPlanResponse, status_code=201)
def add_planned_meal_item(
    plan_id: uuid.UUID,
    payload: PlannedItemCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealPlanResponse:
    return MealPlannerService(db).add_planned_item(current_user.id, plan_id, payload)


@shopping_router.get("", response_model=list[ShoppingListResponse])
def list_shopping_lists(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ShoppingListResponse]:
    return MealPlannerService(db).list_shopping_lists(current_user.id)


@shopping_router.post("", response_model=ShoppingListResponse, status_code=201)
def create_shopping_list(
    payload: ShoppingListCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ShoppingListResponse:
    return MealPlannerService(db).create_shopping_list(current_user.id, payload)


@shopping_router.post("/{list_id}/items", response_model=ShoppingListResponse, status_code=201)
def add_shopping_list_item(
    list_id: str,
    payload: ShoppingItemAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ShoppingListResponse:
    return MealPlannerService(db).add_shopping_item(current_user.id, list_id, payload)


@shopping_router.patch("/{list_id}/items/{item_id}", response_model=ShoppingListResponse)
def update_shopping_list_item(
    list_id: uuid.UUID,
    item_id: uuid.UUID,
    payload: ShoppingItemUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ShoppingListResponse:
    return MealPlannerService(db).update_shopping_item(current_user.id, list_id, item_id, payload)


@shopping_router.delete("/{list_id}/items/{item_id}", response_model=ShoppingListResponse)
def delete_shopping_list_item(
    list_id: uuid.UUID,
    item_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ShoppingListResponse:
    return MealPlannerService(db).delete_shopping_item(current_user.id, list_id, item_id)
