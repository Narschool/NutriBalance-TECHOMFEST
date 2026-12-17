from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.pipelines.stress_explanation import generate_stress_explanation
from app.ai.schemas.explanation import (
    StressExplanationInput,
    StressExplanationOutput,
    StressMealSuggestionItem,
)
from app.core.exceptions import NotFoundError
from app.database.base import utcnow
from app.modules.akg.models import AKGTarget
from app.modules.food_catalog.models import Food
from app.modules.food_catalog.repository import FoodCatalogRepository
from app.modules.food_journal.models import Meal, MealItem
from app.modules.nutrition.models import DailyNutritionSummary
from app.modules.profiles.models import (
    DietaryPreference,
    DislikedFood,
    FoodAllergy,
    UserBudget,
    UserProfile,
)
from app.modules.stress_support.models import (
    BreathingSession,
    MoodCheckin,
    StressSupportRecommendation,
    WellnessActivityRecord,
)
from app.modules.stress_support.rules import (
    BREATHING_PRESETS,
    evaluate_stress_support_rules,
)
from app.modules.stress_support.schemas import (
    BadgeItemOut,
    BreathingSessionCreateRequest,
    BreathingSessionResponse,
    MoodCheckinCreateRequest,
    MoodCheckinResponse,
    MoodCheckinUpdateRequest,
    NourishQuestSummaryResponse,
    QuestItemOut,
    StressSupportRecommendationOut,
)

DAILY_QUEST_DEFS = [
    {
        "code": "daily_veggie_lunch",
        "period": "daily",
        "title": "Tambah 1 porsi sayuran di makan siang",
        "description": "Contoh: tumis bayam, kangkung, atau lalapan.",
        "badge_code": "green_explorer",
        "badge_title": "Penjelajah Hijau",
        "points": 1,
    },
    {
        "code": "daily_iron_vitc",
        "period": "daily",
        "title": "Padukan zat besi + Vitamin C",
        "description": "Kombinasikan tempe/bayam dengan jeruk segar.",
        "badge_code": "iron_optimizer",
        "badge_title": "Pengoptimal Zat Besi",
        "points": 1,
    },
    {
        "code": "daily_breath_1min",
        "period": "daily",
        "title": "Latihan napas sadar 1 menit",
        "description": "Ambil jeda tenang sebelum makan atau belajar.",
        "badge_code": "mindful_breath",
        "badge_title": "Napas Sadar",
        "points": 1,
    },
]

WEEKLY_QUEST_DEFS = [
    {
        "code": "weekly_mindful_3x",
        "period": "weekly",
        "title": "3x Jeda Napas Sebelum Makan",
        "description": "Latih pernapasan tenang minimal 3 kali minggu ini.",
        "badge_code": "mindful_breath",
        "badge_title": "Napas Sadar",
        "points": 2,
    },
    {
        "code": "weekly_mood_checkin",
        "period": "weekly",
        "title": "Refleksi Mood & Beban Kuliah",
        "description": "Lakukan check-in stres untuk menyesuaikan menu nyaman.",
        "badge_code": "self_care_friend",
        "badge_title": "Sahabat Diri",
        "points": 2,
    },
    {
        "code": "weekly_budget_plan",
        "period": "weekly",
        "title": "Menu Seimbang Ramah Kantong",
        "description": "Susun 1 rencana makan hemat sesuai target AKG 2019.",
        "badge_code": "smart_planner",
        "badge_title": "Perencana Cermat",
        "points": 2,
    },
]

BADGE_DEFS = [
    {
        "code": "green_explorer",
        "title": "Penjelajah Hijau",
        "description": "Menambahkan sayuran segar ke menu harian.",
    },
    {
        "code": "iron_optimizer",
        "title": "Pengoptimal Zat Besi",
        "description": "Memadukan zat besi nabati dengan Vitamin C.",
    },
    {
        "code": "mindful_breath",
        "title": "Napas Sadar",
        "description": "Menyelesaikan sesi latihan napas sadar 1 menit.",
    },
    {
        "code": "self_care_friend",
        "title": "Sahabat Diri",
        "description": "Melakukan check-in kondisi emosional & stres.",
    },
    {
        "code": "smart_planner",
        "title": "Perencana Cermat",
        "description": "Menyusun rencana menu gizi ramah anggaran.",
    },
]


class StressSupportService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _resolve_local_time_context(
        self, tz_name: str | None, meals_count: int
    ) -> tuple[datetime, str, str]:
        fallback_tz = timezone(timedelta(hours=7))
        try:
            tz = ZoneInfo(tz_name) if tz_name else fallback_tz
        except Exception:
            tz = fallback_tz
        local_now = utcnow().astimezone(tz)
        hour = local_now.hour
        if 5 <= hour < 10:
            return local_now, "pagi", "breakfast"
        if 10 <= hour < 15:
            return local_now, "siang", "lunch"
        if 15 <= hour < 18:
            return local_now, "sore", "dinner" if meals_count == 0 else "snack"
        if 18 <= hour < 22:
            return local_now, "malam", "dinner"
        return local_now, "larut malam", "snack"

    def _load_safe_catalog_and_context(
        self,
        *,
        user_id: uuid.UUID,
        rule_out,
        mood_state: str,
        stress_level: int,
        academic_workload: int,
        energy_level: int | None,
    ) -> tuple[
        StressExplanationInput,
        list[Food],
        dict[uuid.UUID, float | None],
        set[str],
        set[str],
    ]:
        profile = self.db.scalar(select(UserProfile).where(UserProfile.user_id == user_id))
        allergies_rows = list(
            self.db.scalars(select(FoodAllergy).where(FoodAllergy.user_id == user_id)).all()
        )
        disliked_rows = list(
            self.db.scalars(select(DislikedFood).where(DislikedFood.user_id == user_id)).all()
        )
        pref_codes = list(
            self.db.scalars(
                select(DietaryPreference.preference_code).where(
                    DietaryPreference.user_id == user_id
                )
            ).all()
        )
        active_budget = self.db.scalar(
            select(UserBudget.daily_budget)
            .where(
                UserBudget.user_id == user_id,
                UserBudget.is_active.is_(True),
                UserBudget.daily_budget.is_not(None),
                UserBudget.daily_budget > 0,
            )
            .order_by(UserBudget.effective_from.desc(), UserBudget.created_at.desc())
            .limit(1)
        )

        # Resolve local date and today's logged meal names
        tz_name = profile.timezone if profile else "Asia/Jakarta"
        approx_now, _, _ = self._resolve_local_time_context(tz_name, 0)
        today = approx_now.date()

        today_meal_ids = list(
            self.db.scalars(
                select(Meal.id).where(
                    Meal.user_id == user_id,
                    Meal.consumed_date == today,
                    Meal.is_deleted.is_(False),
                )
            ).all()
        )
        meals_logged_names: list[str] = []
        if today_meal_ids:
            today_food_ids = list(
                self.db.scalars(
                    select(MealItem.food_id).where(MealItem.meal_id.in_(today_meal_ids))
                ).all()
            )
            if today_food_ids:
                meals_logged_names = list(
                    dict.fromkeys(
                        self.db.scalars(
                            select(Food.name_id).where(Food.id.in_(set(today_food_ids)))
                        ).all()
                    )
                )

        _, time_of_day, suggested_meal_type = self._resolve_local_time_context(
            tz_name, len(today_meal_ids)
        )

        # Remaining daily energy target
        remaining_kcal: int | None = None
        akg_targets = self.db.scalar(
            select(AKGTarget.targets_json)
            .where(AKGTarget.user_id == user_id, AKGTarget.is_current.is_(True))
            .order_by(AKGTarget.calculated_at.desc())
            .limit(1)
        )
        summary_totals = self.db.scalar(
            select(DailyNutritionSummary.totals_json).where(
                DailyNutritionSummary.user_id == user_id,
                DailyNutritionSummary.summary_date == today,
            )
        )
        if akg_targets and akg_targets.get("energy_kcal"):
            target_e = float(akg_targets["energy_kcal"])
            consumed_e = float((summary_totals or {}).get("energy_kcal") or 0.0)
            remaining_kcal = max(0, round(target_e - consumed_e))

        allergen_codes = {a.allergen_code.lower().strip() for a in allergies_rows if a.allergen_code}
        allergen_names = [a.allergen_name.strip() for a in allergies_rows if a.allergen_name]
        allergen_tokens = allergen_codes | {n.lower() for n in allergen_names}
        disliked_ids = {d.food_id for d in disliked_rows if d.food_id is not None}
        disliked_keywords = {d.keyword.lower().strip() for d in disliked_rows if d.keyword}

        catalog = FoodCatalogRepository(self.db)
        all_foods, _ = catalog.search_foods(None, None, limit=150, offset=0)
        safe_foods: list[Food] = []
        for f in all_foods:
            if f.id in disliked_ids:
                continue
            name_low = f.name_id.lower()
            tags_low = {str(t).lower().strip() for t in (f.allergen_tags_json or [])}
            if tags_low & allergen_tokens:
                continue
            if any(tok and tok in name_low for tok in allergen_tokens):
                continue
            if any(kw and kw in name_low for kw in disliked_keywords):
                continue
            safe_foods.append(f)

        kcal_map_raw = (
            catalog.get_bulk_nutrients_per_100g([f.id for f in safe_foods], ("energy_kcal",))
            if safe_foods
            else {}
        )
        kcal_by_id: dict[uuid.UUID, float | None] = {
            fid: vals.get("energy_kcal") for fid, vals in kcal_map_raw.items()
        }

        # Pick up to 40 diverse safe foods across categories for concise LLM prompt
        by_cat: dict[uuid.UUID, list[Food]] = {}
        for f in safe_foods:
            by_cat.setdefault(f.category_id, []).append(f)
        diverse: list[Food] = []
        cat_lists = list(by_cat.values())
        idx = 0
        while len(diverse) < 40 and cat_lists:
            progressed = False
            for cl in cat_lists:
                if idx < len(cl) and len(diverse) < 40:
                    diverse.append(cl[idx])
                    progressed = True
            if not progressed:
                break
            idx += 1

        candidate_lines = [
            f"{f.name_id} ({round(kcal_by_id[f.id])} kkal"
            + (f", Rp{round(f.estimated_price_idr_per_100g)}/100g" if f.estimated_price_idr_per_100g else "")
            + (f", {f.typical_prep_minutes} mnt" if f.typical_prep_minutes else "")
            + ")"
            if kcal_by_id.get(f.id) is not None
            else f"{f.name_id}"
            for f in diverse
        ]

        # Never send personal optional_note to external LLM (UU PDP privacy)
        llm_input = StressExplanationInput(
            rule_code=rule_out.rule_code,
            mood_state=mood_state,
            stress_level=stress_level,
            academic_workload=academic_workload,
            energy_level=energy_level,
            time_of_day=time_of_day,
            suggested_meal_type=suggested_meal_type,
            daily_budget_idr=round(float(active_budget)) if active_budget else None,
            remaining_energy_kcal=remaining_kcal,
            meals_logged_today=meals_logged_names[:8],
            cooking_availability=profile.cooking_availability if profile else None,
            max_cooking_minutes=profile.max_cooking_minutes if profile else None,
            allergies=allergen_names or list(allergen_codes),
            disliked_foods=list(disliked_keywords),
            dietary_preferences=pref_codes,
            candidate_foods=candidate_lines,
            base_validation_message=rule_out.validation_message,
            supportive_actions=rule_out.supportive_actions,
        )
        return llm_input, safe_foods, kcal_by_id, allergen_tokens, disliked_keywords

    def _match_safe_food(self, name: str, safe_foods: list[Food]) -> Food | None:
        needle = name.strip().lower()
        if not needle or not safe_foods:
            return None
        for f in safe_foods:
            if f.name_id.lower().strip() == needle:
                return f
        for f in safe_foods:
            low = f.name_id.lower()
            if needle in low or low in needle:
                return f
        needle_tokens = {t for t in needle.replace("+", " ").replace(",", " ").split() if len(t) >= 3}
        if not needle_tokens:
            return None
        best_food: Food | None = None
        best_score = 0.0
        for f in safe_foods:
            ftoks = {t for t in f.name_id.lower().split() if len(t) >= 3}
            if not ftoks:
                continue
            score = len(needle_tokens & ftoks) / max(len(needle_tokens), len(ftoks))
            if score > best_score:
                best_score = score
                best_food = f
        return best_food if best_score >= 0.4 else None

    def _ground_stress_meals(
        self,
        *,
        llm_output: StressExplanationOutput,
        rule_meals: list[dict],
        suggested_meal_type: str,
        safe_foods: list[Food],
        kcal_by_id: dict[uuid.UUID, float | None],
        allergen_tokens: set[str],
        disliked_keywords: set[str],
    ) -> list[dict]:
        def violates_safety(text: str) -> bool:
            low = text.lower()
            return any(tok and tok in low for tok in allergen_tokens) or any(
                kw and kw in low for kw in disliked_keywords
            )

        def ground_one(
            *,
            title: str,
            rationale: str,
            match_tag: str,
            prep_minutes: int,
            raw_ingredients: list[tuple[str, float]],
            from_llm: bool,
        ) -> dict | None:
            if violates_safety(title):
                return None
            matched_ings: list[dict] = []
            seen_ids: set[uuid.UUID] = set()
            total_kcal = 0.0
            total_cost = 0.0
            has_kcal = False
            for iname, grams in raw_ingredients:
                if violates_safety(iname):
                    continue
                food = self._match_safe_food(iname, safe_foods)
                if food is None or food.id in seen_ids:
                    continue
                seen_ids.add(food.id)
                g = max(10.0, min(1000.0, float(grams)))
                ratio = g / 100.0
                kcal_100 = kcal_by_id.get(food.id)
                if kcal_100 is not None:
                    total_kcal += float(kcal_100) * ratio
                    has_kcal = True
                price_100 = (
                    float(food.estimated_price_idr_per_100g)
                    if food.estimated_price_idr_per_100g is not None
                    else 3000.0
                )
                total_cost += price_100 * ratio
                matched_ings.append(
                    {
                        "food_id": str(food.id),
                        "name": food.name_id,
                        "grams": round(g),
                    }
                )
            if not matched_ings and from_llm:
                # Try matching the dish title itself if LLM wrote a single-item dish
                single = self._match_safe_food(title, safe_foods)
                if single is not None:
                    g = 150.0
                    kcal_100 = kcal_by_id.get(single.id)
                    if kcal_100 is not None:
                        total_kcal = float(kcal_100) * 1.5
                        has_kcal = True
                    price_100 = float(single.estimated_price_idr_per_100g or 3000.0)
                    total_cost = price_100 * 1.5
                    matched_ings.append({"food_id": str(single.id), "name": single.name_id, "grams": 150})
                else:
                    return None
            if not matched_ings:
                return None
            return {
                "suggestion": title,
                "rationale": rationale,
                "match_tag": match_tag,
                "prep_minutes": max(1, min(90, int(prep_minutes))),
                "estimated_kcal": round(total_kcal) if has_kcal else None,
                "estimated_cost_idr": round(total_cost),
                "meal_type": suggested_meal_type,
                "ingredients": matched_ings,
                "generated_by_llm": from_llm,
            }

        grounded: list[dict] = []
        seen_titles: set[str] = set()
        if llm_output.used_llm and llm_output.meal_suggestions:
            for item in llm_output.meal_suggestions:
                if not isinstance(item, StressMealSuggestionItem):
                    continue
                g = ground_one(
                    title=item.title,
                    rationale=item.rationale,
                    match_tag=item.match_tag,
                    prep_minutes=item.prep_minutes,
                    raw_ingredients=[(ing.name, ing.grams) for ing in item.ingredients],
                    from_llm=True,
                )
                if g and g["suggestion"].lower() not in seen_titles:
                    seen_titles.add(g["suggestion"].lower())
                    grounded.append(g)
                if len(grounded) >= 3:
                    return grounded

        # Deterministic safe fallback (fills remaining slots if LLM is offline or filtered out)
        for rm in rule_meals:
            raw_ings = [
                (str(x.get("name", "")), float(x.get("grams", 100)))
                for x in (rm.get("ingredients") or [])
                if isinstance(x, dict)
            ]
            g = ground_one(
                title=str(rm.get("suggestion", "Menu Nyaman")),
                rationale=str(rm.get("rationale", "Pilihan praktis dan ramah kantong.")),
                match_tag=str(rm.get("match_tag", "Menu Nyaman")),
                prep_minutes=int(rm.get("prep_minutes", 10)),
                raw_ingredients=raw_ings,
                from_llm=False,
            )
            if g and g["suggestion"].lower() not in seen_titles:
                seen_titles.add(g["suggestion"].lower())
                grounded.append(g)
            if len(grounded) >= 3:
                return grounded

        # Last-resort safe single pick from catalog if user excluded all rule foods
        if not grounded and safe_foods:
            pick = safe_foods[0]
            g = ground_one(
                title=pick.name_id,
                rationale="Pilihan aman dari katalog TKPI 2020 yang bebas alergen dan sesuai profilmu.",
                match_tag="Aman & Praktis",
                prep_minutes=int(pick.typical_prep_minutes or 10),
                raw_ingredients=[(pick.name_id, 150.0)],
                from_llm=False,
            )
            if g:
                grounded.append(g)
        return grounded

    def create_checkin(self, user_id: uuid.UUID, payload: MoodCheckinCreateRequest) -> MoodCheckinResponse:
        rule_out = evaluate_stress_support_rules(
            mood_state=payload.mood_state,
            stress_level=payload.stress_level,
            academic_workload=payload.academic_workload,
            energy_level=payload.energy_level,
            optional_note=payload.optional_note,
        )

        checkin = MoodCheckin(
            user_id=user_id,
            mood_state=payload.mood_state,
            stress_level=payload.stress_level,
            academic_workload=payload.academic_workload,
            energy_level=payload.energy_level,
            optional_note=payload.optional_note,
            safety_flag_triggered=rule_out.safety_flag_triggered,
        )
        self.db.add(checkin)
        self.db.flush()

        llm_input, safe_foods, kcal_by_id, allergen_tokens, disliked_keywords = (
            self._load_safe_catalog_and_context(
                user_id=user_id,
                rule_out=rule_out,
                mood_state=payload.mood_state,
                stress_level=payload.stress_level,
                academic_workload=payload.academic_workload,
                energy_level=payload.energy_level,
            )
        )
        exp = generate_stress_explanation(llm_input)
        grounded_meals = self._ground_stress_meals(
            llm_output=exp,
            rule_meals=rule_out.gentle_meal_suggestions,
            suggested_meal_type=llm_input.suggested_meal_type,
            safe_foods=safe_foods,
            kcal_by_id=kcal_by_id,
            allergen_tokens=allergen_tokens,
            disliked_keywords=disliked_keywords,
        )

        rec = StressSupportRecommendation(
            user_id=user_id,
            checkin_id=checkin.id,
            rule_code=rule_out.rule_code,
            rule_version=rule_out.rule_version,
            validation_message=exp.explanation_text,
            supportive_actions_json=rule_out.supportive_actions,
            gentle_meal_suggestions_json=grounded_meals,
            safety_escalation_json=rule_out.safety_escalation,
            llm_explanation_used=exp.used_llm,
        )
        self.db.add(rec)
        self.db.commit()

        return MoodCheckinResponse(
            id=checkin.id,
            mood_state=checkin.mood_state,
            stress_level=checkin.stress_level,
            academic_workload=checkin.academic_workload,
            energy_level=checkin.energy_level,
            optional_note=checkin.optional_note,
            safety_flag_triggered=checkin.safety_flag_triggered,
            created_at=checkin.created_at,
            support=StressSupportRecommendationOut(
                rule_code=rec.rule_code,
                rule_version=rec.rule_version,
                validation_message=rec.validation_message,
                supportive_actions=rec.supportive_actions_json,
                gentle_meal_suggestions=rec.gentle_meal_suggestions_json,
                safety_escalation=rec.safety_escalation_json,
                llm_explanation_used=rec.llm_explanation_used,
            ),
        )

    def update_checkin(
        self,
        user_id: uuid.UUID,
        checkin_id: uuid.UUID,
        payload: MoodCheckinUpdateRequest,
    ) -> MoodCheckinResponse:
        checkin = self.db.scalar(
            select(MoodCheckin).where(
                MoodCheckin.id == checkin_id,
                MoodCheckin.user_id == user_id,
            )
        )
        if checkin is None:
            raise NotFoundError("Mood check-in not found.")

        if payload.mood_state is not None:
            checkin.mood_state = payload.mood_state
        if payload.stress_level is not None:
            checkin.stress_level = payload.stress_level
        if payload.academic_workload is not None:
            checkin.academic_workload = payload.academic_workload
        if "energy_level" in payload.model_fields_set:
            checkin.energy_level = payload.energy_level
        if "optional_note" in payload.model_fields_set:
            checkin.optional_note = payload.optional_note

        rule_out = evaluate_stress_support_rules(
            mood_state=checkin.mood_state,
            stress_level=checkin.stress_level,
            academic_workload=checkin.academic_workload,
            energy_level=checkin.energy_level,
            optional_note=checkin.optional_note,
        )
        checkin.safety_flag_triggered = rule_out.safety_flag_triggered

        llm_input, safe_foods, kcal_by_id, allergen_tokens, disliked_keywords = (
            self._load_safe_catalog_and_context(
                user_id=user_id,
                rule_out=rule_out,
                mood_state=checkin.mood_state,
                stress_level=checkin.stress_level,
                academic_workload=checkin.academic_workload,
                energy_level=checkin.energy_level,
            )
        )
        exp = generate_stress_explanation(llm_input)
        grounded_meals = self._ground_stress_meals(
            llm_output=exp,
            rule_meals=rule_out.gentle_meal_suggestions,
            suggested_meal_type=llm_input.suggested_meal_type,
            safe_foods=safe_foods,
            kcal_by_id=kcal_by_id,
            allergen_tokens=allergen_tokens,
            disliked_keywords=disliked_keywords,
        )

        rec = self.db.scalar(
            select(StressSupportRecommendation).where(
                StressSupportRecommendation.checkin_id == checkin.id,
                StressSupportRecommendation.user_id == user_id,
            )
        )
        if rec is None:
            rec = StressSupportRecommendation(
                user_id=user_id,
                checkin_id=checkin.id,
                rule_code=rule_out.rule_code,
                rule_version=rule_out.rule_version,
                validation_message=exp.explanation_text,
                supportive_actions_json=rule_out.supportive_actions,
                gentle_meal_suggestions_json=grounded_meals,
                safety_escalation_json=rule_out.safety_escalation,
                llm_explanation_used=exp.used_llm,
            )
            self.db.add(rec)
        else:
            rec.rule_code = rule_out.rule_code
            rec.rule_version = rule_out.rule_version
            rec.validation_message = exp.explanation_text
            rec.supportive_actions_json = rule_out.supportive_actions
            rec.gentle_meal_suggestions_json = grounded_meals
            rec.safety_escalation_json = rule_out.safety_escalation
            rec.llm_explanation_used = exp.used_llm

        self.db.commit()
        return MoodCheckinResponse(
            id=checkin.id,
            mood_state=checkin.mood_state,
            stress_level=checkin.stress_level,
            academic_workload=checkin.academic_workload,
            energy_level=checkin.energy_level,
            optional_note=checkin.optional_note,
            safety_flag_triggered=checkin.safety_flag_triggered,
            created_at=checkin.created_at,
            support=StressSupportRecommendationOut(
                rule_code=rec.rule_code,
                rule_version=rec.rule_version,
                validation_message=rec.validation_message,
                supportive_actions=rec.supportive_actions_json,
                gentle_meal_suggestions=rec.gentle_meal_suggestions_json,
                safety_escalation=rec.safety_escalation_json,
                llm_explanation_used=rec.llm_explanation_used,
            ),
        )

    def delete_checkin(self, user_id: uuid.UUID, checkin_id: uuid.UUID) -> None:
        checkin = self.db.scalar(
            select(MoodCheckin).where(
                MoodCheckin.id == checkin_id,
                MoodCheckin.user_id == user_id,
            )
        )
        if checkin is None:
            raise NotFoundError("Mood check-in not found.")
        self.db.delete(checkin)
        self.db.commit()

    def list_checkins(self, user_id: uuid.UUID, limit: int = 20, offset: int = 0) -> list[MoodCheckinResponse]:
        rows = list(
            self.db.scalars(
                select(MoodCheckin)
                .where(MoodCheckin.user_id == user_id)
                .order_by(MoodCheckin.created_at.desc())
                .limit(limit)
                .offset(offset)
            ).all()
        )
        results: list[MoodCheckinResponse] = []
        for row in rows:
            rec = self.db.scalar(
                select(StressSupportRecommendation).where(StressSupportRecommendation.checkin_id == row.id)
            )
            results.append(
                MoodCheckinResponse(
                    id=row.id,
                    mood_state=row.mood_state,
                    stress_level=row.stress_level,
                    academic_workload=row.academic_workload,
                    energy_level=row.energy_level,
                    optional_note=row.optional_note,
                    safety_flag_triggered=row.safety_flag_triggered,
                    created_at=row.created_at,
                    support=(
                        StressSupportRecommendationOut(
                            rule_code=rec.rule_code,
                            rule_version=rec.rule_version,
                            validation_message=rec.validation_message,
                            supportive_actions=rec.supportive_actions_json,
                            gentle_meal_suggestions=rec.gentle_meal_suggestions_json,
                            safety_escalation=rec.safety_escalation_json,
                            llm_explanation_used=rec.llm_explanation_used,
                        )
                        if rec
                        else None
                    ),
                )
            )
        return results

    def get_latest_recommendations(self, user_id: uuid.UUID) -> dict:
        latest = self.db.scalar(
            select(StressSupportRecommendation)
            .where(StressSupportRecommendation.user_id == user_id)
            .order_by(StressSupportRecommendation.created_at.desc())
            .limit(1)
        )
        return {
            "latest_support": (
                StressSupportRecommendationOut(
                    rule_code=latest.rule_code,
                    rule_version=latest.rule_version,
                    validation_message=latest.validation_message,
                    supportive_actions=latest.supportive_actions_json,
                    gentle_meal_suggestions=latest.gentle_meal_suggestions_json,
                    safety_escalation=latest.safety_escalation_json,
                    llm_explanation_used=latest.llm_explanation_used,
                )
                if latest
                else None
            ),
            "breathing_presets": BREATHING_PRESETS,
        }

    def log_breathing_session(
        self, user_id: uuid.UUID, payload: BreathingSessionCreateRequest
    ) -> BreathingSessionResponse:
        now = datetime.now(UTC)
        session = BreathingSession(
            user_id=user_id,
            technique=payload.technique,
            planned_seconds=payload.planned_seconds,
            completed_seconds=payload.completed_seconds,
            completed=payload.completed,
            started_at=now,
            completed_at=now if payload.completed else None,
        )
        self.db.add(session)
        self.db.add(
            WellnessActivityRecord(
                user_id=user_id,
                activity_type=f"breathing:{payload.technique}",
                duration_minutes=max(1, payload.completed_seconds // 60),
                recorded_at=now,
            )
        )
        self.db.commit()
        return BreathingSessionResponse.model_validate(session)

    def get_quest_summary(self, user_id: uuid.UUID) -> NourishQuestSummaryResponse:
        now = datetime.now(UTC)
        today = now.date()

        activities = list(
            self.db.scalars(
                select(WellnessActivityRecord)
                .where(WellnessActivityRecord.user_id == user_id)
                .order_by(WellnessActivityRecord.recorded_at.desc())
            ).all()
        )
        completed_breaths = list(
            self.db.scalars(
                select(BreathingSession).where(
                    BreathingSession.user_id == user_id,
                    BreathingSession.completed.is_(True),
                )
            ).all()
        )
        checkins_count = len(list(self.db.scalars(select(MoodCheckin).where(MoodCheckin.user_id == user_id)).all()))

        quest_records = [a for a in activities if a.activity_type.startswith("quest:")]
        completed_today_map: dict[str, datetime] = {}
        completed_all_map: dict[str, datetime] = {}
        for rec in quest_records:
            q_code = rec.activity_type.split(":", 1)[1]
            if q_code not in completed_all_map:
                completed_all_map[q_code] = rec.recorded_at
            rec_date = rec.recorded_at.date() if rec.recorded_at else today
            if rec_date == today and q_code not in completed_today_map:
                completed_today_map[q_code] = rec.recorded_at

        # Breathing sessions today automatically satisfy 1-min breathing quest
        breath_today = next(
            (b.completed_at or b.started_at for b in completed_breaths if b.started_at.date() == today),
            None,
        )
        if breath_today and "daily_breath_1min" not in completed_today_map:
            completed_today_map["daily_breath_1min"] = breath_today
            completed_all_map.setdefault("daily_breath_1min", breath_today)

        daily_items: list[QuestItemOut] = []
        for qdef in DAILY_QUEST_DEFS:
            done_at = completed_today_map.get(qdef["code"])
            daily_items.append(
                QuestItemOut(
                    code=qdef["code"],
                    period=qdef["period"],
                    title=qdef["title"],
                    description=qdef["description"],
                    badge_title=qdef["badge_title"],
                    points=qdef["points"],
                    completed=done_at is not None,
                    completed_at=done_at,
                )
            )

        weekly_items: list[QuestItemOut] = []
        for qdef in WEEKLY_QUEST_DEFS:
            done_at = completed_all_map.get(qdef["code"])
            if qdef["code"] == "weekly_mindful_3x" and len(completed_breaths) >= 3 and not done_at:
                done_at = now
            if qdef["code"] == "weekly_mood_checkin" and checkins_count >= 1 and not done_at:
                done_at = now
            weekly_items.append(
                QuestItemOut(
                    code=qdef["code"],
                    period=qdef["period"],
                    title=qdef["title"],
                    description=qdef["description"],
                    badge_title=qdef["badge_title"],
                    points=qdef["points"],
                    completed=done_at is not None,
                    completed_at=done_at,
                )
            )

        # Sprout count combines completed quests + breathing sessions (starting base 1 leaf minimum or earned)
        earned_points = len(completed_breaths) + sum(q.points for q in [*daily_items, *weekly_items] if q.completed)
        sprout_points = max(1, earned_points)
        if sprout_points >= 6:
            stage_title = f"Taman: Rindang Seimbang ({sprout_points} Daun)"
        elif sprout_points >= 3:
            stage_title = f"Taman: Tunas Segar ({sprout_points} Daun)"
        else:
            stage_title = f"Taman: Benih Tumbuh ({sprout_points} Daun)"

        unlocked_badges: set[str] = set()
        for qdef in [*DAILY_QUEST_DEFS, *WEEKLY_QUEST_DEFS]:
            if qdef["code"] in completed_all_map:
                unlocked_badges.add(qdef["badge_code"])
        if len(completed_breaths) >= 1:
            unlocked_badges.add("mindful_breath")
        if checkins_count >= 1:
            unlocked_badges.add("self_care_friend")

        badges = [
            BadgeItemOut(
                code=b["code"],
                title=b["title"],
                description=b["description"],
                unlocked=b["code"] in unlocked_badges,
            )
            for b in BADGE_DEFS
        ]

        latest_rec = self.db.scalar(
            select(StressSupportRecommendation)
            .where(StressSupportRecommendation.user_id == user_id)
            .order_by(StressSupportRecommendation.created_at.desc())
            .limit(1)
        )
        if latest_rec and latest_rec.gentle_meal_suggestions_json:
            first_meal = latest_rec.gentle_meal_suggestions_json[0]
            recommended_meal = {
                "title": first_meal.get("suggestion", "Oat Pisang Hangat & Teh Jahe"),
                "subtitle": first_meal.get("rationale", "Lembut di perut, kaya triptofan & magnesium."),
                "rule_code": latest_rec.rule_code,
            }
        else:
            recommended_meal = {
                "title": "Oat Pisang Hangat & Teh Jahe",
                "subtitle": "Lembut di perut, kaya triptofan & magnesium.",
                "rule_code": "COMFORT_DEFAULT",
            }

        return NourishQuestSummaryResponse(
            sprout_points=sprout_points,
            garden_stage_title=stage_title,
            breathing_sessions_count=len(completed_breaths),
            daily_quests=daily_items,
            weekly_quests=weekly_items,
            badges=badges,
            recommended_stress_meal=recommended_meal,
        )

    def complete_quest(self, user_id: uuid.UUID, quest_code: str) -> NourishQuestSummaryResponse:
        valid_codes = {q["code"] for q in [*DAILY_QUEST_DEFS, *WEEKLY_QUEST_DEFS]}
        if quest_code not in valid_codes:
            raise NotFoundError(f"Quest '{quest_code}' not found.")

        now = datetime.now(UTC)
        today = now.date()
        existing = list(
            self.db.scalars(
                select(WellnessActivityRecord).where(
                    WellnessActivityRecord.user_id == user_id,
                    WellnessActivityRecord.activity_type == f"quest:{quest_code}",
                )
            ).all()
        )
        already_today = any(rec.recorded_at and rec.recorded_at.date() == today for rec in existing)
        if not already_today:
            self.db.add(
                WellnessActivityRecord(
                    user_id=user_id,
                    activity_type=f"quest:{quest_code}",
                    duration_minutes=2,
                    notes_redacted="Nourish Quest completed",
                    recorded_at=now,
                )
            )
            self.db.commit()
        return self.get_quest_summary(user_id)
