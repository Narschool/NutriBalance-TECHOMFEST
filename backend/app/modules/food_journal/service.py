from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, NotFoundError
from app.modules.food_catalog.repository import FoodCatalogRepository
from app.modules.food_journal.models import Meal, MealItem
from app.modules.food_journal.repository import FoodJournalRepository
from app.modules.food_journal.schemas import (
    MealCreateRequest,
    MealItemInput,
    MealItemOut,
    MealItemUpdateInput,
    MealListResponse,
    MealNutritionOut,
    MealResponse,
    MealUpdateRequest,
)
from app.modules.nutrition.service import NutritionService


class FoodJournalService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = FoodJournalRepository(db)
        self.catalog = FoodCatalogRepository(db)
        self.nutrition = NutritionService(db)

    def _resolve_grams(
        self,
        food_id: uuid.UUID,
        portion_grams: float | None,
        serving_unit_id: uuid.UUID | None,
        quantity: float,
    ) -> float:
        food = self.catalog.get_food_by_id(food_id)
        if food is None:
            raise NotFoundError(f"Food {food_id} not found in catalog.")
        if portion_grams is not None:
            return round(portion_grams, 2)
        if serving_unit_id is not None:
            conv = self.catalog.get_conversion_for_unit(food_id, serving_unit_id)
            if conv is None:
                raise BadRequestError(
                    "Unsupported serving_unit_id for this food item. Provide portion_grams instead."
                )
            return round(conv.grams_per_unit * quantity, 2)
        raise BadRequestError("Either portion_grams or serving_unit_id is required.")

    def _build_meal_response(self, meal: Meal) -> MealResponse:
        items = self.repo.list_meal_items(meal.id, meal.user_id)
        snapshot = self.repo.get_snapshot(meal.id)
        if snapshot is None:
            snapshot = self.nutrition.recalculate_meal_snapshot(meal.id)

        item_outs: list[MealItemOut] = []
        for item in items:
            food = self.catalog.get_food_by_id(item.food_id)
            item_outs.append(
                MealItemOut(
                    id=item.id,
                    food_id=item.food_id,
                    food_name_id=food.name_id if food else "Unknown",
                    serving_unit_id=item.serving_unit_id,
                    quantity=item.quantity,
                    portion_grams=item.portion_grams,
                    portion_uncertainty=item.portion_uncertainty,
                    entry_source=item.entry_source,
                )
            )
        return MealResponse(
            id=meal.id,
            meal_type=meal.meal_type,
            consumed_date=meal.consumed_date,
            consumed_at=meal.consumed_at,
            timezone=meal.timezone,
            entry_source=meal.entry_source,
            source_scan_id=meal.source_scan_id,
            title=meal.title,
            notes=meal.notes,
            items=item_outs,
            nutrition=MealNutritionOut(
                calculation_version=snapshot.calculation_version,
                dataset_version_code=snapshot.dataset_version_code,
                nutrients=snapshot.nutrients_json,
                missing_nutrients=snapshot.missing_nutrients_json,
                completeness_ratio=snapshot.completeness_ratio,
            ),
            created_at=meal.created_at,
            updated_at=meal.updated_at,
        )

    def create_meal(
        self,
        user_id: uuid.UUID,
        payload: MealCreateRequest,
        entry_source: str = "manual",
        source_scan_id: uuid.UUID | None = None,
    ) -> MealResponse:
        try:
            tz = ZoneInfo(payload.timezone)
        except Exception:
            tz = ZoneInfo("Asia/Jakarta")
        now_utc = payload.consumed_at or datetime.now(UTC)
        consumed_date = payload.consumed_date or now_utc.astimezone(tz).date()

        meal = Meal(
            user_id=user_id,
            meal_type=payload.meal_type,
            consumed_date=consumed_date,
            consumed_at=now_utc,
            timezone=payload.timezone,
            entry_source=entry_source,
            source_scan_id=source_scan_id,
            title=payload.title,
            notes=payload.notes,
        )
        self.db.add(meal)
        self.db.flush()

        for item in payload.items:
            grams = self._resolve_grams(
                item.food_id, item.portion_grams, item.serving_unit_id, item.quantity
            )
            self.db.add(
                MealItem(
                    meal_id=meal.id,
                    user_id=user_id,
                    food_id=item.food_id,
                    serving_unit_id=item.serving_unit_id,
                    quantity=item.quantity,
                    portion_grams=grams,
                    portion_uncertainty=item.portion_uncertainty,
                    entry_source=entry_source,
                )
            )
        self.db.flush()

        self.nutrition.recalculate_meal_snapshot(meal.id)
        self.nutrition.recalculate_daily_summary(user_id, consumed_date)
        self.db.commit()
        return self._build_meal_response(meal)

    def list_meals(
        self,
        user_id: uuid.UUID,
        start_date: date | None,
        end_date: date | None,
        meal_type: str | None,
        limit: int,
        offset: int,
    ) -> MealListResponse:
        meals, total = self.repo.list_meals(user_id, start_date, end_date, meal_type, limit, offset)
        return MealListResponse(
            items=[self._build_meal_response(m) for m in meals],
            total=total,
            limit=limit,
            offset=offset,
        )

    def get_meal(self, user_id: uuid.UUID, meal_id: uuid.UUID) -> MealResponse:
        meal = self.repo.get_meal_by_id(meal_id, user_id)
        if meal is None:
            raise NotFoundError("Meal not found.")
        return self._build_meal_response(meal)

    def update_meal(
        self, user_id: uuid.UUID, meal_id: uuid.UUID, payload: MealUpdateRequest
    ) -> MealResponse:
        meal = self.repo.get_meal_by_id(meal_id, user_id)
        if meal is None:
            raise NotFoundError("Meal not found.")
        old_date = meal.consumed_date
        if payload.meal_type is not None:
            meal.meal_type = payload.meal_type
        if payload.consumed_date is not None:
            meal.consumed_date = payload.consumed_date
        if payload.title is not None:
            meal.title = payload.title
        if payload.notes is not None:
            meal.notes = payload.notes
        self.db.flush()

        self.nutrition.recalculate_daily_summary(user_id, meal.consumed_date)
        if old_date != meal.consumed_date:
            self.nutrition.recalculate_daily_summary(user_id, old_date)
        self.db.commit()
        return self._build_meal_response(meal)

    def delete_meal(self, user_id: uuid.UUID, meal_id: uuid.UUID) -> None:
        meal = self.repo.get_meal_by_id(meal_id, user_id)
        if meal is None:
            raise NotFoundError("Meal not found.")
        meal.is_deleted = True
        self.db.flush()
        self.nutrition.recalculate_daily_summary(user_id, meal.consumed_date)
        self.db.commit()

    def add_item(
        self, user_id: uuid.UUID, meal_id: uuid.UUID, payload: MealItemInput
    ) -> MealResponse:
        meal = self.repo.get_meal_by_id(meal_id, user_id)
        if meal is None:
            raise NotFoundError("Meal not found.")
        grams = self._resolve_grams(
            payload.food_id, payload.portion_grams, payload.serving_unit_id, payload.quantity
        )
        self.db.add(
            MealItem(
                meal_id=meal.id,
                user_id=user_id,
                food_id=payload.food_id,
                serving_unit_id=payload.serving_unit_id,
                quantity=payload.quantity,
                portion_grams=grams,
                portion_uncertainty=payload.portion_uncertainty,
                entry_source="manual",
            )
        )
        self.db.flush()
        self.nutrition.recalculate_meal_snapshot(meal.id)
        self.nutrition.recalculate_daily_summary(user_id, meal.consumed_date)
        self.db.commit()
        return self._build_meal_response(meal)

    def update_item(
        self,
        user_id: uuid.UUID,
        meal_id: uuid.UUID,
        item_id: uuid.UUID,
        payload: MealItemUpdateInput,
    ) -> MealResponse:
        meal = self.repo.get_meal_by_id(meal_id, user_id)
        if meal is None:
            raise NotFoundError("Meal not found.")
        item = self.repo.get_meal_item(item_id, meal_id, user_id)
        if item is None:
            raise NotFoundError("Meal item not found.")

        new_food_id = payload.food_id or item.food_id
        new_qty = payload.quantity if payload.quantity is not None else item.quantity
        new_unit_id = (
            payload.serving_unit_id
            if payload.serving_unit_id is not None
            else item.serving_unit_id
        )

        if payload.portion_grams is not None:
            new_grams = round(payload.portion_grams, 2)
        elif payload.serving_unit_id is not None or payload.quantity is not None:
            if new_unit_id is not None:
                new_grams = self._resolve_grams(new_food_id, None, new_unit_id, new_qty)
            else:
                new_grams = item.portion_grams
        else:
            new_grams = item.portion_grams

        item.food_id = new_food_id
        item.serving_unit_id = new_unit_id
        item.quantity = new_qty
        item.portion_grams = new_grams
        if payload.portion_uncertainty is not None:
            item.portion_uncertainty = payload.portion_uncertainty
        self.db.flush()

        self.nutrition.recalculate_meal_snapshot(meal.id)
        self.nutrition.recalculate_daily_summary(user_id, meal.consumed_date)
        self.db.commit()
        return self._build_meal_response(meal)

    def delete_item(self, user_id: uuid.UUID, meal_id: uuid.UUID, item_id: uuid.UUID) -> MealResponse:
        meal = self.repo.get_meal_by_id(meal_id, user_id)
        if meal is None:
            raise NotFoundError("Meal not found.")
        item = self.repo.get_meal_item(item_id, meal_id, user_id)
        if item is None:
            raise NotFoundError("Meal item not found.")
        self.db.delete(item)
        self.db.flush()
        self.nutrition.recalculate_meal_snapshot(meal.id)
        self.nutrition.recalculate_daily_summary(user_id, meal.consumed_date)
        self.db.commit()
        return self._build_meal_response(meal)
