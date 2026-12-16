from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.recommendations.schemas import (
    DislikeAlternativeRequest,
    DislikeAlternativeResponse,
    FoodRecommendationsResponse,
    MealRecommendationsResponse,
    NutrientGapsResponse,
    NutritionAiInsightResponse,
    SimulationRequest,
    SimulationResponse,
)
from app.modules.recommendations.service import RecommendationService
from app.modules.users.models import User

router = APIRouter(prefix="/recommendations", tags=["Recommendations & Synergy"])


@router.get("/nutrient-gaps", response_model=NutrientGapsResponse)
def get_nutrient_gaps(
    target_date: date | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NutrientGapsResponse:
    return RecommendationService(db).get_nutrient_gaps(current_user.id, target_date)


@router.get("/foods", response_model=FoodRecommendationsResponse)
def get_food_recommendations(
    target_date: date | None = Query(default=None),
    limit: int = Query(default=8, ge=1, le=30),
    focus_nutrient: str | None = Query(default=None),
    max_cost_idr: float | None = Query(default=None, ge=0),
    max_prep_minutes: int | None = Query(default=None, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoodRecommendationsResponse:
    return RecommendationService(db).recommend_foods(
        current_user.id,
        target_date=target_date,
        limit=limit,
        focus_nutrient=focus_nutrient,
        max_cost_idr=max_cost_idr,
        max_prep_minutes=max_prep_minutes,
    )


@router.post("/dislike-alternative", response_model=DislikeAlternativeResponse)
def dislike_and_get_alternatives(
    payload: DislikeAlternativeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DislikeAlternativeResponse:
    return RecommendationService(db).dislike_and_get_alternatives(current_user.id, payload)


@router.get("/meals", response_model=MealRecommendationsResponse)
def get_meal_recommendations(
    target_date: date | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealRecommendationsResponse:
    return RecommendationService(db).recommend_meals(current_user.id, target_date)


@router.post("/simulate", response_model=SimulationResponse)
def simulate_intake(
    payload: SimulationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SimulationResponse:
    return RecommendationService(db).simulate_intake(current_user.id, payload)


@router.post("/ai-insight", response_model=NutritionAiInsightResponse)
def generate_ai_nutrition_insight(
    target_date: date | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NutritionAiInsightResponse:
    return RecommendationService(db).get_ai_insight(current_user.id, target_date)
