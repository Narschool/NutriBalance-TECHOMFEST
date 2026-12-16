from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.food_catalog.schemas import (
    CustomFoodCreateRequest,
    FoodCategoryOut,
    FoodDetailOut,
    FoodNutrientsResponse,
    FoodSearchResponse,
)
from app.modules.food_catalog.service import FoodCatalogService
from app.modules.users.models import User

router = APIRouter(prefix="/foods", tags=["Food Catalog & TKPI"])


@router.get("/categories", response_model=list[FoodCategoryOut])
def list_food_categories(
    db: Session = Depends(get_db),
) -> list[FoodCategoryOut]:
    return FoodCatalogService(db).list_categories()


@router.post("", response_model=FoodDetailOut, status_code=201)
def create_custom_food(
    payload: CustomFoodCreateRequest,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoodDetailOut:
    return FoodCatalogService(db).create_custom_food(payload)


@router.get("/search", response_model=FoodSearchResponse)
def search_foods(
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=64),
    limit: int = Query(default=20, ge=1, le=200),
    offset: int = Query(default=0, ge=0, le=10000),
    db: Session = Depends(get_db),
) -> FoodSearchResponse:
    return FoodCatalogService(db).search_foods(q, category, limit, offset)


@router.get("/{food_id}", response_model=FoodDetailOut)
def get_food(
    food_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> FoodDetailOut:
    return FoodCatalogService(db).get_food_detail(food_id)


@router.get("/{food_id}/nutrients", response_model=FoodNutrientsResponse)
def get_food_nutrients(
    food_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> FoodNutrientsResponse:
    return FoodCatalogService(db).get_food_nutrients(food_id)
