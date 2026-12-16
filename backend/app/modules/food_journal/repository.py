from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.food_journal.models import Meal, MealItem
from app.modules.nutrition.models import MealNutritionSnapshot


class FoodJournalRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_meal_by_id(self, meal_id: uuid.UUID, user_id: uuid.UUID) -> Meal | None:
        return self.db.scalar(
            select(Meal).where(
                Meal.id == meal_id,
                Meal.user_id == user_id,
                Meal.is_deleted.is_(False),
            )
        )

    def get_meal_by_scan(self, scan_id: uuid.UUID, user_id: uuid.UUID) -> Meal | None:
        return self.db.scalar(
            select(Meal).where(
                Meal.source_scan_id == scan_id,
                Meal.user_id == user_id,
                Meal.is_deleted.is_(False),
            )
        )

    def list_meals(
        self,
        user_id: uuid.UUID,
        start_date: date | None,
        end_date: date | None,
        meal_type: str | None,
        limit: int,
        offset: int,
    ) -> tuple[list[Meal], int]:
        stmt = select(Meal).where(Meal.user_id == user_id, Meal.is_deleted.is_(False))
        if start_date is not None:
            stmt = stmt.where(Meal.consumed_date >= start_date)
        if end_date is not None:
            stmt = stmt.where(Meal.consumed_date <= end_date)
        if meal_type is not None:
            stmt = stmt.where(Meal.meal_type == meal_type)

        total = int(self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        items = list(
            self.db.scalars(
                stmt.order_by(Meal.consumed_date.desc(), Meal.consumed_at.desc())
                .limit(limit)
                .offset(offset)
            ).all()
        )
        return items, total

    def list_meal_items(self, meal_id: uuid.UUID, user_id: uuid.UUID) -> list[MealItem]:
        return list(
            self.db.scalars(
                select(MealItem).where(MealItem.meal_id == meal_id, MealItem.user_id == user_id)
            ).all()
        )

    def get_meal_item(
        self, item_id: uuid.UUID, meal_id: uuid.UUID, user_id: uuid.UUID
    ) -> MealItem | None:
        return self.db.scalar(
            select(MealItem).where(
                MealItem.id == item_id,
                MealItem.meal_id == meal_id,
                MealItem.user_id == user_id,
            )
        )

    def get_snapshot(self, meal_id: uuid.UUID) -> MealNutritionSnapshot | None:
        return self.db.scalar(
            select(MealNutritionSnapshot).where(MealNutritionSnapshot.meal_id == meal_id)
        )
