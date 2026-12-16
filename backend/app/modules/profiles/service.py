from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError
from app.modules.akg.service import AKGService
from app.modules.auth.repository import AuthRepository
from app.modules.profiles.repository import ProfileRepository
from app.modules.profiles.schemas import (
    AllergyResponse,
    AnthropometricResponse,
    BudgetResponse,
    DislikedFoodResponse,
    IntoleranceResponse,
    LifestyleResponse,
    ProfileResponse,
    ProfileUpdateRequest,
    RestrictionResponse,
)
from app.modules.users.repository import UserRepository


class ProfileService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = ProfileRepository(db)
        self.users = UserRepository(db)
        self.akg_service = AKGService(db)
        self.auth_repo = AuthRepository(db)

    def get_full_profile(self, user_id: uuid.UUID) -> ProfileResponse:
        user = self.users.get_by_id(user_id)
        profile = self.repo.get_or_create_profile(user_id)
        latest_anthro = self.repo.get_latest_anthropometric(user_id)
        anthro_count = self.repo.count_anthropometrics(user_id)
        prefs = self.repo.list_preferences(user_id)
        allergies = self.repo.list_allergies(user_id)
        intolerances = self.repo.list_intolerances(user_id)
        disliked = self.repo.list_disliked_foods(user_id)
        restrictions = self.repo.list_restrictions(user_id)
        budget = self.repo.get_active_budget(user_id)
        lifestyle = self.repo.get_lifestyle(user_id)
        self.db.commit()

        return ProfileResponse(
            user_id=user_id,
            full_name=user.full_name if user else None,
            onboarding_completed=profile.onboarding_completed,
            age_years=profile.age_years,
            birth_year=profile.birth_year,
            biological_sex=profile.biological_sex,
            activity_level=profile.activity_level,
            is_pregnant=profile.is_pregnant,
            is_lactating=profile.is_lactating,
            cooking_availability=profile.cooking_availability,
            max_cooking_minutes=profile.max_cooking_minutes,
            timezone=profile.timezone,
            latest_anthropometric=(
                AnthropometricResponse.model_validate(latest_anthro) if latest_anthro else None
            ),
            anthropometric_history_count=anthro_count,
            dietary_preferences=[p.preference_code for p in prefs],
            allergies=[AllergyResponse.model_validate(a) for a in allergies],
            intolerances=[IntoleranceResponse.model_validate(i) for i in intolerances],
            disliked_foods=[DislikedFoodResponse.model_validate(d) for d in disliked],
            restrictions=[RestrictionResponse.model_validate(r) for r in restrictions],
            active_budget=BudgetResponse.model_validate(budget) if budget else None,
            lifestyle=LifestyleResponse.model_validate(lifestyle) if lifestyle else None,
        )

    def update_profile(self, user_id: uuid.UUID, payload: ProfileUpdateRequest) -> ProfileResponse:
        profile = self.repo.get_or_create_profile(user_id)
        user = self.users.get_by_id(user_id)
        akg_inputs_changed = False

        if payload.full_name is not None and user is not None:
            user.full_name = payload.full_name.strip() or user.full_name

        simple_fields = [
            "age_years",
            "birth_year",
            "biological_sex",
            "activity_level",
            "is_pregnant",
            "is_lactating",
            "cooking_availability",
            "max_cooking_minutes",
            "timezone",
            "onboarding_completed",
        ]
        for field in simple_fields:
            val = getattr(payload, field)
            if val is not None:
                setattr(profile, field, val)
                if field in {
                    "age_years",
                    "birth_year",
                    "biological_sex",
                    "activity_level",
                    "is_pregnant",
                    "is_lactating",
                }:
                    akg_inputs_changed = True

        # Append-only anthropometric update
        if payload.weight_kg is not None or payload.height_cm is not None:
            latest = self.repo.get_latest_anthropometric(user_id)
            new_weight = payload.weight_kg if payload.weight_kg is not None else (
                latest.weight_kg if latest else None
            )
            new_height = payload.height_cm if payload.height_cm is not None else (
                latest.height_cm if latest else None
            )
            if new_weight is None or new_height is None:
                raise BadRequestError(
                    "Both weight_kg and height_cm are required for initial anthropometric entry."
                )
            if (
                latest is None
                or latest.weight_kg != new_weight
                or latest.height_cm != new_height
            ):
                self.repo.append_anthropometric(user_id, new_weight, new_height)
                akg_inputs_changed = True

        if payload.dietary_preferences is not None:
            self.repo.replace_preferences(user_id, payload.dietary_preferences)
        if payload.allergies is not None:
            self.repo.replace_allergies(user_id, [a.model_dump() for a in payload.allergies])
        if payload.intolerances is not None:
            self.repo.replace_intolerances(user_id, [i.model_dump() for i in payload.intolerances])
        if payload.disliked_foods is not None:
            self.repo.replace_disliked_foods(
                user_id, [d.model_dump() for d in payload.disliked_foods]
            )
        if payload.restrictions is not None:
            self.repo.replace_restrictions(user_id, [r.model_dump() for r in payload.restrictions])
        if payload.budget is not None:
            self.repo.set_active_budget(
                user_id=user_id,
                currency=payload.budget.currency,
                daily_budget=payload.budget.daily_budget,
                weekly_budget=payload.budget.weekly_budget,
            )
        if payload.lifestyle is not None:
            self.repo.upsert_lifestyle(
                user_id=user_id,
                sleep_hours_avg=payload.lifestyle.sleep_hours_avg,
                study_workload_level=payload.lifestyle.study_workload_level,
                meals_per_day_target=payload.lifestyle.meals_per_day_target,
                exercise_frequency=payload.lifestyle.exercise_frequency,
                breakfast_habit=payload.lifestyle.breakfast_habit,
                daily_routines=payload.lifestyle.daily_routines,
                preferred_meal_times=payload.lifestyle.preferred_meal_times,
                food_sources=payload.lifestyle.food_sources,
            )

        if (
            payload.onboarding_completed is None
            and profile.age_years is not None
            and profile.biological_sex is not None
            and self.repo.get_latest_anthropometric(user_id) is not None
        ):
            profile.onboarding_completed = True

        if akg_inputs_changed:
            self.akg_service.recalculate(user_id, commit=False)

        self.auth_repo.add_audit_log(
            action="profile.update",
            resource_type="user_profile",
            resource_id=str(profile.id),
            user_id=user_id,
            status="success",
        )
        self.db.commit()
        return self.get_full_profile(user_id)
