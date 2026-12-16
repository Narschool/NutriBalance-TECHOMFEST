from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import date, datetime

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modules.akg.service import AKGService
from app.modules.food_catalog.repository import FoodCatalogRepository
from app.modules.food_journal.models import Meal, MealItem
from app.modules.nutrition.engine import (
    CALCULATION_ENGINE_VERSION,
    PortionNutrientInput,
    aggregate_nutrition_items,
)
from app.modules.nutrition.models import (
    DailyNutritionSummary,
    MealNutritionSnapshot,
    NutrientIntakeRecord,
)
from app.modules.nutrition.schemas import (
    DailyNutritionDetailOut,
    DailySummaryOut,
    NutrientIntakeOut,
)
from app.modules.profiles.repository import ProfileRepository


class NutritionService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.catalog_repo = FoodCatalogRepository(db)
        self.akg_service = AKGService(db)
        self.profile_repo = ProfileRepository(db)

    def _build_item_inputs(self, items: list[MealItem]) -> tuple[list[PortionNutrientInput], str]:
        inputs: list[PortionNutrientInput] = []
        dataset_codes: set[str] = set()
        for mi in items:
            food = self.catalog_repo.get_food_by_id(mi.food_id)
            if food is None:
                continue
            dv = self.catalog_repo.get_dataset_version(food.dataset_version_id)
            if dv:
                dataset_codes.add(dv.code)
            rows = self.catalog_repo.get_nutrients_for_food(food.id)
            per_100g = {
                nd.code: (fn.amount_per_100g if fn is not None else None) for nd, fn in rows
            }
            inputs.append(
                PortionNutrientInput(
                    food_name=food.name_id,
                    portion_grams=mi.portion_grams,
                    nutrients_per_100g=per_100g,
                )
            )
        dv_label = ",".join(sorted(dataset_codes)) if dataset_codes else "TKPI-2020"
        return inputs, dv_label

    def recalculate_meal_snapshot(self, meal_id: uuid.UUID) -> MealNutritionSnapshot:
        items = list(
            self.db.scalars(select(MealItem).where(MealItem.meal_id == meal_id)).all()
        )
        nutrient_defs = self.catalog_repo.list_nutrient_definitions()
        codes = [nd.code for nd in nutrient_defs]
        inputs, dv_label = self._build_item_inputs(items)
        agg = aggregate_nutrition_items(inputs, codes)

        snapshot = self.db.scalar(
            select(MealNutritionSnapshot).where(MealNutritionSnapshot.meal_id == meal_id)
        )
        now = datetime.now(UTC)
        if snapshot is None:
            snapshot = MealNutritionSnapshot(
                meal_id=meal_id,
                calculation_version=agg.calculation_version,
                dataset_version_code=dv_label,
                nutrients_json=agg.totals,
                missing_nutrients_json=agg.missing_nutrients,
                completeness_ratio=agg.completeness_ratio,
                calculated_at=now,
            )
            self.db.add(snapshot)
        else:
            snapshot.calculation_version = agg.calculation_version
            snapshot.dataset_version_code = dv_label
            snapshot.nutrients_json = agg.totals
            snapshot.missing_nutrients_json = agg.missing_nutrients
            snapshot.completeness_ratio = agg.completeness_ratio
            snapshot.calculated_at = now
        self.db.flush()
        return snapshot

    def recalculate_daily_summary(
        self, user_id: uuid.UUID, summary_date: date
    ) -> DailyNutritionSummary:
        profile = self.profile_repo.get_or_create_profile(user_id)
        akg_target = self.akg_service.get_or_calculate_current(user_id)

        meals = list(
            self.db.scalars(
                select(Meal).where(
                    Meal.user_id == user_id,
                    Meal.consumed_date == summary_date,
                    Meal.is_deleted.is_(False),
                )
            ).all()
        )
        meal_ids = [m.id for m in meals]
        items: list[MealItem] = []
        if meal_ids:
            items = list(
                self.db.scalars(select(MealItem).where(MealItem.meal_id.in_(meal_ids))).all()
            )

        nutrient_defs = self.catalog_repo.list_nutrient_definitions()
        codes = [nd.code for nd in nutrient_defs]
        unit_by_code = {nd.code: nd.unit for nd in nutrient_defs}

        inputs, _ = self._build_item_inputs(items)
        agg = aggregate_nutrition_items(inputs, codes)
        now = datetime.now(UTC)

        summary = self.db.scalar(
            select(DailyNutritionSummary).where(
                DailyNutritionSummary.user_id == user_id,
                DailyNutritionSummary.summary_date == summary_date,
            )
        )
        if summary is None:
            try:
                with self.db.begin_nested():
                    summary = DailyNutritionSummary(
                        user_id=user_id,
                        summary_date=summary_date,
                        timezone=profile.timezone,
                        akg_target_id=akg_target.id,
                        calculation_version=CALCULATION_ENGINE_VERSION,
                        meal_count=len(meals),
                        totals_json=agg.totals,
                        missing_nutrients_json=agg.missing_nutrients,
                        completeness_ratio=agg.completeness_ratio,
                        recalculated_at=now,
                    )
                    self.db.add(summary)
                    self.db.flush()
            except IntegrityError:
                summary = self.db.scalar(
                    select(DailyNutritionSummary).where(
                        DailyNutritionSummary.user_id == user_id,
                        DailyNutritionSummary.summary_date == summary_date,
                    )
                )
                if summary is None:
                    raise
                summary.timezone = profile.timezone
                summary.akg_target_id = akg_target.id
                summary.calculation_version = CALCULATION_ENGINE_VERSION
                summary.meal_count = len(meals)
                summary.totals_json = agg.totals
                summary.missing_nutrients_json = agg.missing_nutrients
                summary.completeness_ratio = agg.completeness_ratio
                summary.recalculated_at = now
                self.db.flush()
        else:
            summary.timezone = profile.timezone
            summary.akg_target_id = akg_target.id
            summary.calculation_version = CALCULATION_ENGINE_VERSION
            summary.meal_count = len(meals)
            summary.totals_json = agg.totals
            summary.missing_nutrients_json = agg.missing_nutrients
            summary.completeness_ratio = agg.completeness_ratio
            summary.recalculated_at = now
            self.db.flush()

        # Upsert nutrient intake breakdown rows cleanly in the same transaction
        existing_rows = {
            row.nutrient_code: row
            for row in self.db.scalars(
                select(NutrientIntakeRecord).where(
                    NutrientIntakeRecord.daily_summary_id == summary.id
                )
            ).all()
        }
        targets = akg_target.targets_json or {}
        missing_set = set(agg.missing_nutrients)

        for code in codes:
            intake = agg.totals.get(code)
            target = targets.get(code)
            remaining = None
            pct = None
            if intake is not None and target is not None and target > 0:
                remaining = round(max(0.0, target - intake), 3)
                pct = round((intake / target) * 100.0, 2)
            elif intake is None and target is not None:
                remaining = round(target, 3)

            unit = unit_by_code.get(code, "")
            has_missing = code in missing_set
            existing = existing_rows.get(code)
            if existing is not None:
                existing.intake_amount = intake
                existing.unit = unit
                existing.target_amount = target
                existing.remaining_amount = remaining
                existing.percent_of_target = pct
                existing.has_missing_data = has_missing
            else:
                try:
                    with self.db.begin_nested():
                        self.db.add(
                            NutrientIntakeRecord(
                                daily_summary_id=summary.id,
                                user_id=user_id,
                                summary_date=summary_date,
                                nutrient_code=code,
                                intake_amount=intake,
                                unit=unit,
                                target_amount=target,
                                remaining_amount=remaining,
                                percent_of_target=pct,
                                has_missing_data=has_missing,
                            )
                        )
                        self.db.flush()
                except IntegrityError:
                    existing = self.db.scalar(
                        select(NutrientIntakeRecord).where(
                            NutrientIntakeRecord.daily_summary_id == summary.id,
                            NutrientIntakeRecord.nutrient_code == code,
                        )
                    )
                    if existing is not None:
                        existing.intake_amount = intake
                        existing.unit = unit
                        existing.target_amount = target
                        existing.remaining_amount = remaining
                        existing.percent_of_target = pct
                        existing.has_missing_data = has_missing
        self.db.flush()
        return summary

    def get_daily_detail(
        self, user_id: uuid.UUID, target_date: date
    ) -> DailyNutritionDetailOut:
        summary = self.recalculate_daily_summary(user_id, target_date)
        self.db.commit()
        records = list(
            self.db.scalars(
                select(NutrientIntakeRecord).where(
                    NutrientIntakeRecord.daily_summary_id == summary.id
                )
            ).all()
        )
        meals = list(
            self.db.scalars(
                select(Meal.id).where(
                    Meal.user_id == user_id,
                    Meal.consumed_date == target_date,
                    Meal.is_deleted.is_(False),
                )
            ).all()
        )
        return DailyNutritionDetailOut(
            summary=DailySummaryOut(
                summary_date=summary.summary_date,
                timezone=summary.timezone,
                meal_count=summary.meal_count,
                calculation_version=summary.calculation_version,
                totals=summary.totals_json,
                missing_nutrients=summary.missing_nutrients_json,
                completeness_ratio=summary.completeness_ratio,
                recalculated_at=summary.recalculated_at,
            ),
            nutrients=[NutrientIntakeOut.model_validate(r) for r in records],
            meal_ids=meals,
        )
