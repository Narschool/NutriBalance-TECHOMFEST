from __future__ import annotations

import logging
import uuid
from datetime import date

from app.database.session import SessionLocal
from app.tasks.celery_app import HAS_CELERY, celery_app

logger = logging.getLogger("nutribalance.tasks.jobs")


def _run_food_scan_pipeline(scan_id_str: str) -> dict:
    from app.modules.food_recognition.service import FoodRecognitionService

    scan_id = uuid.UUID(scan_id_str)
    with SessionLocal() as db:
        return FoodRecognitionService(db).execute_analysis_job(scan_id)


def _run_daily_recalculation(user_id_str: str, target_date_iso: str) -> dict:
    from app.modules.nutrition.service import NutritionService

    user_id = uuid.UUID(user_id_str)
    target_date = date.fromisoformat(target_date_iso)
    with SessionLocal() as db:
        summary = NutritionService(db).recalculate_daily_summary(user_id, target_date)
        db.commit()
        return {"summary_id": str(summary.id), "meal_count": summary.meal_count}


if HAS_CELERY and celery_app is not None:

    @celery_app.task(
        name="nutribalance.analyze_food_scan",
        bind=True,
        autoretry_for=(TimeoutError, ConnectionError),
        retry_backoff=True,
        retry_jitter=True,
        max_retries=3,
    )
    def analyze_food_scan_task(self, scan_id_str: str) -> dict:  # type: ignore[no-untyped-def]
        try:
            return _run_food_scan_pipeline(scan_id_str)
        except Exception as exc:
            logger.error("Food scan task failed for %s: %s", scan_id_str, type(exc).__name__)
            raise

    @celery_app.task(name="nutribalance.recalculate_daily_nutrition", bind=True, max_retries=3)
    def recalculate_daily_nutrition_task(  # type: ignore[no-untyped-def]
        self, user_id_str: str, target_date_iso: str
    ) -> dict:
        return _run_daily_recalculation(user_id_str, target_date_iso)

else:

    def analyze_food_scan_task(scan_id_str: str) -> dict:
        return _run_food_scan_pipeline(scan_id_str)

    def recalculate_daily_nutrition_task(user_id_str: str, target_date_iso: str) -> dict:
        return _run_daily_recalculation(user_id_str, target_date_iso)
