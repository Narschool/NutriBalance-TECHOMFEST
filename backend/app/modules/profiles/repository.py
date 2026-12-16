from __future__ import annotations

import uuid

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modules.profiles.models import (
    AnthropometricRecord,
    DietaryPreference,
    DietaryRestriction,
    DislikedFood,
    FoodAllergy,
    FoodIntolerance,
    LifestyleProfile,
    UserBudget,
    UserProfile,
)


class ProfileRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_or_create_profile(self, user_id: uuid.UUID) -> UserProfile:
        profile = self.db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
        if profile is None:
            try:
                with self.db.begin_nested():
                    profile = UserProfile(user_id=user_id)
                    self.db.add(profile)
                    self.db.flush()
            except IntegrityError:
                profile = self.db.scalar(
                    select(UserProfile).where(UserProfile.user_id == user_id)
                )
                if profile is None:
                    raise
        return profile

    def get_latest_anthropometric(self, user_id: uuid.UUID) -> AnthropometricRecord | None:
        stmt = (
            select(AnthropometricRecord)
            .where(AnthropometricRecord.user_id == user_id)
            .order_by(AnthropometricRecord.recorded_at.desc(), AnthropometricRecord.created_at.desc())
            .limit(1)
        )
        return self.db.scalar(stmt)

    def count_anthropometrics(self, user_id: uuid.UUID) -> int:
        stmt = select(func.count(AnthropometricRecord.id)).where(
            AnthropometricRecord.user_id == user_id
        )
        return int(self.db.scalar(stmt) or 0)

    def list_anthropometrics(self, user_id: uuid.UUID, limit: int = 30) -> list[AnthropometricRecord]:
        stmt = (
            select(AnthropometricRecord)
            .where(AnthropometricRecord.user_id == user_id)
            .order_by(AnthropometricRecord.recorded_at.desc())
            .limit(limit)
        )
        return list(self.db.scalars(stmt).all())

    def append_anthropometric(
        self, user_id: uuid.UUID, weight_kg: float, height_cm: float
    ) -> AnthropometricRecord:
        rec = AnthropometricRecord(user_id=user_id, weight_kg=weight_kg, height_cm=height_cm)
        self.db.add(rec)
        self.db.flush()
        return rec

    def get_lifestyle(self, user_id: uuid.UUID) -> LifestyleProfile | None:
        return self.db.scalar(select(LifestyleProfile).where(LifestyleProfile.user_id == user_id))

    def upsert_lifestyle(
        self,
        user_id: uuid.UUID,
        sleep_hours_avg: float | None,
        study_workload_level: int | None,
        meals_per_day_target: int,
        exercise_frequency: str | None = None,
        breakfast_habit: str | None = None,
        daily_routines: list[str] | None = None,
        preferred_meal_times: list[str] | None = None,
        food_sources: list[str] | None = None,
    ) -> LifestyleProfile:
        ls = self.get_lifestyle(user_id)
        if ls is None:
            ls = LifestyleProfile(
                user_id=user_id,
                sleep_hours_avg=sleep_hours_avg,
                study_workload_level=study_workload_level,
                meals_per_day_target=meals_per_day_target,
                exercise_frequency=exercise_frequency,
                breakfast_habit=breakfast_habit,
                daily_routines_json=daily_routines or [],
                preferred_meal_times_json=preferred_meal_times or [],
                food_sources_json=food_sources or [],
            )
            self.db.add(ls)
        else:
            if sleep_hours_avg is not None:
                ls.sleep_hours_avg = sleep_hours_avg
            if study_workload_level is not None:
                ls.study_workload_level = study_workload_level
            ls.meals_per_day_target = meals_per_day_target
            if exercise_frequency is not None:
                ls.exercise_frequency = exercise_frequency
            if breakfast_habit is not None:
                ls.breakfast_habit = breakfast_habit
            if daily_routines is not None:
                ls.daily_routines_json = daily_routines
            if preferred_meal_times is not None:
                ls.preferred_meal_times_json = preferred_meal_times
            if food_sources is not None:
                ls.food_sources_json = food_sources
        self.db.flush()
        return ls

    def list_preferences(self, user_id: uuid.UUID) -> list[DietaryPreference]:
        return list(
            self.db.scalars(
                select(DietaryPreference).where(DietaryPreference.user_id == user_id)
            ).all()
        )

    def replace_preferences(self, user_id: uuid.UUID, codes: list[str]) -> None:
        self.db.execute(delete(DietaryPreference).where(DietaryPreference.user_id == user_id))
        for code in sorted({c.strip().lower() for c in codes if c.strip()}):
            self.db.add(DietaryPreference(user_id=user_id, preference_code=code))
        self.db.flush()

    def list_allergies(self, user_id: uuid.UUID) -> list[FoodAllergy]:
        return list(
            self.db.scalars(select(FoodAllergy).where(FoodAllergy.user_id == user_id)).all()
        )

    def replace_allergies(self, user_id: uuid.UUID, items: list[dict]) -> None:
        self.db.execute(delete(FoodAllergy).where(FoodAllergy.user_id == user_id))
        for item in items:
            self.db.add(
                FoodAllergy(
                    user_id=user_id,
                    allergen_code=item["allergen_code"].strip().lower(),
                    allergen_name=item["allergen_name"].strip(),
                    severity=item["severity"],
                )
            )
        self.db.flush()

    def list_intolerances(self, user_id: uuid.UUID) -> list[FoodIntolerance]:
        return list(
            self.db.scalars(
                select(FoodIntolerance).where(FoodIntolerance.user_id == user_id)
            ).all()
        )

    def replace_intolerances(self, user_id: uuid.UUID, items: list[dict]) -> None:
        self.db.execute(delete(FoodIntolerance).where(FoodIntolerance.user_id == user_id))
        for item in items:
            self.db.add(
                FoodIntolerance(
                    user_id=user_id,
                    intolerance_code=item["intolerance_code"].strip().lower(),
                    intolerance_name=item["intolerance_name"].strip(),
                )
            )
        self.db.flush()

    def list_disliked_foods(self, user_id: uuid.UUID) -> list[DislikedFood]:
        return list(
            self.db.scalars(select(DislikedFood).where(DislikedFood.user_id == user_id)).all()
        )

    def add_disliked_food(
        self, user_id: uuid.UUID, food_id: uuid.UUID | None, keyword: str
    ) -> None:
        norm_kw = keyword.strip().lower()
        existing = self.list_disliked_foods(user_id)
        if any(
            (food_id is not None and d.food_id == food_id)
            or (norm_kw and d.keyword.lower() == norm_kw)
            for d in existing
        ):
            return
        self.db.add(
            DislikedFood(
                user_id=user_id,
                food_id=food_id,
                keyword=norm_kw or "disliked",
            )
        )
        self.db.flush()

    def replace_disliked_foods(self, user_id: uuid.UUID, items: list[dict]) -> None:
        self.db.execute(delete(DislikedFood).where(DislikedFood.user_id == user_id))
        for item in items:
            self.db.add(
                DislikedFood(
                    user_id=user_id,
                    food_id=item.get("food_id"),
                    keyword=item["keyword"].strip().lower(),
                )
            )
        self.db.flush()

    def list_restrictions(self, user_id: uuid.UUID) -> list[DietaryRestriction]:
        return list(
            self.db.scalars(
                select(DietaryRestriction).where(DietaryRestriction.user_id == user_id)
            ).all()
        )

    def replace_restrictions(self, user_id: uuid.UUID, items: list[dict]) -> None:
        self.db.execute(delete(DietaryRestriction).where(DietaryRestriction.user_id == user_id))
        for item in items:
            self.db.add(
                DietaryRestriction(
                    user_id=user_id,
                    restriction_code=item["restriction_code"].strip().lower(),
                    description=item.get("description"),
                )
            )
        self.db.flush()

    def get_active_budget(self, user_id: uuid.UUID) -> UserBudget | None:
        stmt = (
            select(UserBudget)
            .where(UserBudget.user_id == user_id, UserBudget.is_active.is_(True))
            .order_by(UserBudget.created_at.desc())
            .limit(1)
        )
        return self.db.scalar(stmt)

    def set_active_budget(
        self, user_id: uuid.UUID, currency: str, daily_budget: float | None, weekly_budget: float | None
    ) -> UserBudget:
        self.db.execute(
            update(UserBudget)
            .where(UserBudget.user_id == user_id, UserBudget.is_active.is_(True))
            .values(is_active=False)
        )
        budget = UserBudget(
            user_id=user_id,
            currency=currency,
            daily_budget=daily_budget,
            weekly_budget=weekly_budget,
            is_active=True,
        )
        self.db.add(budget)
        self.db.flush()
        return budget
