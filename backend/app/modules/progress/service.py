from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.akg.service import AKGService
from app.modules.nutrition.models import DailyNutritionSummary
from app.modules.nutrition.service import NutritionService
from app.modules.profiles.repository import ProfileRepository
from app.modules.profiles.schemas import AnthropometricResponse


class ProgressService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.profile_repo = ProfileRepository(db)
        self.nutrition = NutritionService(db)
        self.akg_service = AKGService(db)

    def _user_today(self, user_id: uuid.UUID) -> date:
        profile = self.profile_repo.get_or_create_profile(user_id)
        try:
            tz = ZoneInfo(profile.timezone or "Asia/Jakarta")
        except Exception:
            tz = ZoneInfo("Asia/Jakarta")
        return datetime.now(tz).date()

    def get_weekly_progress(
        self, user_id: uuid.UUID, end_date: date | None = None
    ) -> dict:
        end_day = end_date or self._user_today(user_id)
        start_day = end_day - timedelta(days=6)
        akg = self.akg_service.get_or_calculate_current(user_id)

        summaries = {
            s.summary_date: s
            for s in self.db.scalars(
                select(DailyNutritionSummary).where(
                    DailyNutritionSummary.user_id == user_id,
                    DailyNutritionSummary.summary_date >= start_day,
                    DailyNutritionSummary.summary_date <= end_day,
                )
            ).all()
        }

        days: list[dict] = []
        logged_days = 0
        energy_values: list[float] = []
        protein_values: list[float] = []

        for offset in range(7):
            cur = start_day + timedelta(days=offset)
            s = summaries.get(cur)
            if s and s.meal_count > 0:
                logged_days += 1
                if s.totals_json.get("energy_kcal") is not None:
                    energy_values.append(float(s.totals_json["energy_kcal"]))
                if s.totals_json.get("protein_g") is not None:
                    protein_values.append(float(s.totals_json["protein_g"]))
            days.append(
                {
                    "date": cur.isoformat(),
                    "meal_count": s.meal_count if s else 0,
                    "totals": s.totals_json if s else {},
                    "completeness_ratio": s.completeness_ratio if s else 1.0,
                }
            )

        return {
            "start_date": start_day.isoformat(),
            "end_date": end_day.isoformat(),
            "logged_days": logged_days,
            "akg_targets": akg.targets_json,
            "averages": {
                "energy_kcal": (
                    round(sum(energy_values) / len(energy_values), 1) if energy_values else None
                ),
                "protein_g": (
                    round(sum(protein_values) / len(protein_values), 1) if protein_values else None
                ),
            },
            "days": days,
        }

    def get_nutrition_trends(
        self,
        user_id: uuid.UUID,
        start_date: date | None = None,
        end_date: date | None = None,
        nutrient_code: str = "energy_kcal",
    ) -> dict:
        end_day = end_date or self._user_today(user_id)
        start_day = start_date or (end_day - timedelta(days=13))
        summaries = list(
            self.db.scalars(
                select(DailyNutritionSummary)
                .where(
                    DailyNutritionSummary.user_id == user_id,
                    DailyNutritionSummary.summary_date >= start_day,
                    DailyNutritionSummary.summary_date <= end_day,
                )
                .order_by(DailyNutritionSummary.summary_date.asc())
            ).all()
        )
        akg = self.akg_service.get_or_calculate_current(user_id)
        target = akg.targets_json.get(nutrient_code)
        series = [
            {
                "date": s.summary_date.isoformat(),
                "value": s.totals_json.get(nutrient_code),
                "target": target,
                "meal_count": s.meal_count,
                "has_missing_data": nutrient_code in (s.missing_nutrients_json or []),
            }
            for s in summaries
        ]
        return {
            "nutrient_code": nutrient_code,
            "start_date": start_day.isoformat(),
            "end_date": end_day.isoformat(),
            "series": series,
        }

    def get_history(self, user_id: uuid.UUID, limit: int = 30) -> dict:
        summaries = list(
            self.db.scalars(
                select(DailyNutritionSummary)
                .where(DailyNutritionSummary.user_id == user_id)
                .order_by(DailyNutritionSummary.summary_date.desc())
                .limit(limit)
            ).all()
        )
        anthros = self.profile_repo.list_anthropometrics(user_id, limit=limit)
        return {
            "nutrition_history": [
                {
                    "date": s.summary_date.isoformat(),
                    "meal_count": s.meal_count,
                    "totals": s.totals_json,
                    "completeness_ratio": s.completeness_ratio,
                }
                for s in summaries
            ],
            "anthropometric_history": [
                AnthropometricResponse.model_validate(a).model_dump() for a in anthros
            ],
        }
