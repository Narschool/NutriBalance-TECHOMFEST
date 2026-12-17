from __future__ import annotations

from fastapi import APIRouter

from app.modules.auth.router import router as auth_router
from app.modules.budget.router import router as budget_router
from app.modules.food_catalog.router import router as foods_router
from app.modules.food_journal.router import router as meals_router
from app.modules.food_recognition.router import router as scans_router
from app.modules.meal_planner.router import router as meal_plans_router
from app.modules.meal_planner.router import shopping_router
from app.modules.notifications.router import router as notifications_router
from app.modules.nutrition.router import router as nutrition_router
from app.modules.profiles.router import router as profile_router
from app.modules.progress.router import router as progress_router
from app.modules.recommendations.router import router as recommendations_router
from app.modules.stress_support.router import router as stress_router

api_v1_router = APIRouter()
api_v1_router.include_router(auth_router)
api_v1_router.include_router(profile_router)
api_v1_router.include_router(foods_router)
api_v1_router.include_router(scans_router)
api_v1_router.include_router(nutrition_router)
api_v1_router.include_router(meals_router)
api_v1_router.include_router(recommendations_router)
api_v1_router.include_router(meal_plans_router)
api_v1_router.include_router(shopping_router)
api_v1_router.include_router(stress_router)
api_v1_router.include_router(budget_router)
api_v1_router.include_router(progress_router)
api_v1_router.include_router(notifications_router)
