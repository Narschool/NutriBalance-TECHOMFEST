from __future__ import annotations

import uuid
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.pipelines.nutrition_insight import generate_nutrition_insight
from app.ai.schemas.explanation import NutritionInsightInput
from app.core.exceptions import NotFoundError
from app.modules.akg.service import AKGService
from app.modules.food_catalog.models import Food
from app.modules.food_catalog.repository import FoodCatalogRepository
from app.modules.nutrient_synergy.models import NutrientInhibitorRule, NutrientSynergyRule
from app.modules.nutrition.engine import PortionNutrientInput, aggregate_nutrition_items
from app.modules.nutrition.service import NutritionService
from app.modules.profiles.repository import ProfileRepository
from app.modules.recommendations.engine import evaluate_food_eligibility
from app.modules.recommendations.models import (
    FoodRecommendation,
    NutrientGapSnapshot,
    RecommendationFeedback,
    RecommendationItem,
)
from app.modules.recommendations.schemas import (
    DislikeAlternativeRequest,
    DislikeAlternativeResponse,
    FoodRecommendationsResponse,
    MealCombinationOut,
    MealRecommendationsResponse,
    NutrientGapItemOut,
    NutrientGapsResponse,
    NutritionAiInsightResponse,
    RecommendedFoodOut,
    SimulatedNutrientDeltaOut,
    SimulationRequest,
    SimulationResponse,
)

GAP_DISCLAIMER = (
    "Nutrient gaps compare recorded intake against your personalized AKG targets. "
    "Missing food logs or unavailable TKPI fields do not constitute a clinical diagnosis of deficiency."
)


class RecommendationService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.nutrition = NutritionService(db)
        self.catalog = FoodCatalogRepository(db)
        self.profile_repo = ProfileRepository(db)
        self.akg_service = AKGService(db)

    def _today_for_user(self, user_id: uuid.UUID) -> date:
        profile = self.profile_repo.get_or_create_profile(user_id)
        try:
            tz = ZoneInfo(profile.timezone or "Asia/Jakarta")
        except Exception:
            tz = ZoneInfo("Asia/Jakarta")
        return datetime.now(tz).date()

    def get_nutrient_gaps(
        self, user_id: uuid.UUID, target_date: date | None = None
    ) -> NutrientGapsResponse:
        day = target_date or self._today_for_user(user_id)
        detail = self.nutrition.get_daily_detail(user_id, day)
        akg = self.akg_service.get_or_calculate_current(user_id)

        gaps: list[NutrientGapItemOut] = []
        gap_codes_with_need: set[str] = set()
        for rec in detail.nutrients:
            if rec.target_amount is None or rec.target_amount <= 0:
                continue
            intake = rec.intake_amount
            remaining = (
                max(0.0, round(rec.target_amount - intake, 3))
                if intake is not None
                else round(rec.target_amount, 3)
            )
            pct = (
                round((intake / rec.target_amount) * 100.0, 2) if intake is not None else None
            )
            if remaining > 0:
                gap_codes_with_need.add(rec.nutrient_code)
            gaps.append(
                NutrientGapItemOut(
                    nutrient_code=rec.nutrient_code,
                    unit=rec.unit,
                    recorded_intake=intake,
                    daily_target=rec.target_amount,
                    remaining_target=remaining,
                    percent_achieved=pct,
                    has_missing_data=rec.has_missing_data,
                )
            )

        # Prioritize largest percentage deficit first
        gaps.sort(
            key=lambda g: (g.remaining_target / g.daily_target) if g.daily_target > 0 else 0.0,
            reverse=True,
        )

        synergy_rules = list(
            self.db.scalars(
                select(NutrientSynergyRule).where(NutrientSynergyRule.is_active.is_(True))
            ).all()
        )
        inhibitor_rules = list(
            self.db.scalars(
                select(NutrientInhibitorRule).where(NutrientInhibitorRule.is_active.is_(True))
            ).all()
        )

        synergies = [
            {
                "rule_code": r.rule_code,
                "rule_version": r.rule_version,
                "primary_nutrient": r.primary_nutrient,
                "enhancer_nutrient": r.enhancer_nutrient,
                "explanation_id": r.explanation_id,
                "explanation_en": r.explanation_en,
                "examples": r.example_pairings_json,
            }
            for r in synergy_rules
            if r.primary_nutrient in gap_codes_with_need
        ]
        inhibitors = [
            {
                "rule_code": r.rule_code,
                "rule_version": r.rule_version,
                "target_nutrient": r.target_nutrient,
                "inhibitor_code": r.inhibitor_code,
                "explanation_id": r.explanation_id,
                "mitigation_tip": r.mitigation_tip,
            }
            for r in inhibitor_rules
            if r.target_nutrient in gap_codes_with_need
        ]

        self.db.add(
            NutrientGapSnapshot(
                user_id=user_id,
                summary_date=day,
                akg_target_id=akg.id,
                gaps_json=[g.model_dump() for g in gaps],
                recorded_meal_count=detail.summary.meal_count,
                data_disclaimer=GAP_DISCLAIMER,
            )
        )
        self.db.commit()

        return NutrientGapsResponse(
            summary_date=day,
            recorded_meal_count=detail.summary.meal_count,
            akg_version=akg.akg_version,
            gaps=gaps,
            synergy_opportunities=synergies,
            inhibitor_warnings=inhibitors,
            data_disclaimer=GAP_DISCLAIMER,
        )

    def _default_portion_grams(self, food: Food) -> float:
        conversions = self.catalog.get_serving_conversions(food.id)
        for conv, _su in conversions:
            if conv.is_default:
                return conv.grams_per_unit
        return 100.0

    def recommend_foods(
        self,
        user_id: uuid.UUID,
        target_date: date | None = None,
        limit: int = 8,
        focus_nutrient: str | None = None,
        max_cost_idr: float | None = None,
        max_prep_minutes: int | None = None,
        exclude_food_ids: set[str] | None = None,
    ) -> FoodRecommendationsResponse:
        gap_report = self.get_nutrient_gaps(user_id, target_date)
        # Exclude sodium_mg (upper limit, not a deficiency target) from automatic gap filling
        focus_gaps = [
            g
            for g in gap_report.gaps
            if g.remaining_target > 0 and g.nutrient_code != "sodium_mg"
        ][:4]
        focus_codes = [g.nutrient_code for g in focus_gaps] or ["protein_g", "iron_mg", "fiber_g"]
        if focus_nutrient and focus_nutrient.strip():
            norm_focus = focus_nutrient.strip()
            focus_codes = [norm_focus] + [c for c in focus_codes if c != norm_focus]

        profile = self.profile_repo.get_or_create_profile(user_id)
        allergies = {a.allergen_code.lower() for a in self.profile_repo.list_allergies(user_id)}
        intolerances = {
            i.intolerance_code.lower() for i in self.profile_repo.list_intolerances(user_id)
        }
        preferences = {
            p.preference_code.lower() for p in self.profile_repo.list_preferences(user_id)
        }
        disliked = self.profile_repo.list_disliked_foods(user_id)
        disliked_ids = {str(d.food_id) for d in disliked if d.food_id is not None}
        if exclude_food_ids:
            disliked_ids |= exclude_food_ids
        disliked_kw = {d.keyword.lower() for d in disliked}
        budget = self.profile_repo.get_active_budget(user_id)
        profile_max_budget = (
            (budget.daily_budget * 0.45) if (budget and budget.daily_budget) else None
        )
        effective_max_budget = (
            min(profile_max_budget, max_cost_idr)
            if (profile_max_budget is not None and max_cost_idr is not None)
            else (max_cost_idr if max_cost_idr is not None else profile_max_budget)
        )
        effective_max_prep = (
            min(profile.max_cooking_minutes, max_prep_minutes)
            if (profile.max_cooking_minutes is not None and max_prep_minutes is not None)
            else (
                max_prep_minutes
                if max_prep_minutes is not None
                else profile.max_cooking_minutes
            )
        )

        synergy_rules = list(
            self.db.scalars(
                select(NutrientSynergyRule).where(NutrientSynergyRule.is_active.is_(True))
            ).all()
        )

        rec_header = FoodRecommendation(
            user_id=user_id,
            recommendation_date=gap_report.summary_date,
            target_nutrients_json=focus_codes,
            filters_applied_json={
                "allergens_excluded": sorted(allergies),
                "intolerances_excluded": sorted(intolerances),
                "dietary_preferences": sorted(preferences),
                "max_cooking_minutes": effective_max_prep,
                "max_item_budget_idr": effective_max_budget,
            },
        )
        self.db.add(rec_header)
        self.db.flush()

        scored_items: list[tuple[float, RecommendedFoodOut, list[str]]] = []
        target_by_code = {g.nutrient_code: g.daily_target for g in gap_report.gaps}

        all_foods = self.catalog.get_all_foods()
        all_food_ids = [f.id for f in all_foods]
        bulk_convs = self.catalog.get_bulk_serving_conversions(all_food_ids)
        bulk_nutrients = self.catalog.get_bulk_nutrients_per_100g(all_food_ids)

        for food in all_foods:
            conversions = bulk_convs.get(food.id, [])
            grams = next(
                (conv.grams_per_unit for conv, _su in conversions if conv.is_default),
                100.0,
            )
            elig = evaluate_food_eligibility(
                food=food,
                user_allergens=allergies,
                user_intolerances=intolerances,
                user_preferences=preferences,
                disliked_food_ids=disliked_ids,
                disliked_keywords=disliked_kw,
                max_cooking_minutes=effective_max_prep,
                max_item_budget_idr=effective_max_budget,
                suggested_grams=grams,
            )
            if not elig.eligible:
                continue

            per_100g = bulk_nutrients.get(food.id, {})

            contributions: dict[str, float] = {}
            score = 0.0
            for code in focus_codes:
                val_100 = per_100g.get(code)
                if val_100 is not None and val_100 > 0:
                    amt = round((grams / 100.0) * val_100, 3)
                    contributions[code] = amt
                    tgt = target_by_code.get(code) or 1.0
                    score += min(1.0, amt / tgt)

            if score <= 0:
                continue

            # Reward budget efficiency mildly
            est_cost = (
                round((grams / 100.0) * food.estimated_price_idr_per_100g, 0)
                if food.estimated_price_idr_per_100g is not None
                else None
            )
            if est_cost is not None and est_cost <= 5000:
                score += 0.15

            syn_notes: list[str] = []
            syn_codes: list[str] = []
            for rule in synergy_rules:
                if (
                    rule.primary_nutrient in contributions
                    and contributions[rule.primary_nutrient] > 0
                ):
                    enh = per_100g.get(rule.enhancer_nutrient)
                    if enh is not None and enh > 0:
                        syn_codes.append(rule.rule_code)
                        syn_notes.append(rule.explanation_en)

            scored_items.append(
                (
                    round(score, 4),
                    RecommendedFoodOut(
                        food_id=food.id,
                        tkpi_code=food.tkpi_code,
                        name_id=food.name_id,
                        suggested_grams=grams,
                        estimated_cost_idr=est_cost,
                        typical_prep_minutes=food.typical_prep_minutes,
                        score=round(score, 4),
                        target_contributions=contributions,
                        synergy_notes=syn_notes,
                        requires_allergy_review=elig.requires_allergy_review,
                        review_reason=elig.review_reason,
                    ),
                    syn_codes,
                )
            )

        scored_items.sort(key=lambda x: x[0], reverse=True)
        top = scored_items[:limit]

        for score_val, item_out, syn_codes in top:
            self.db.add(
                RecommendationItem(
                    recommendation_id=rec_header.id,
                    food_id=item_out.food_id,
                    suggested_grams=item_out.suggested_grams,
                    estimated_cost_idr=item_out.estimated_cost_idr,
                    score=score_val,
                    reason_summary=f"Addresses {', '.join(item_out.target_contributions.keys())}",
                    synergy_rule_codes_json=syn_codes,
                    requires_allergy_review=item_out.requires_allergy_review,
                    review_reason=item_out.review_reason,
                )
            )
        self.db.commit()

        return FoodRecommendationsResponse(
            recommendation_id=rec_header.id,
            summary_date=gap_report.summary_date,
            focus_nutrients=focus_codes,
            filters_applied=rec_header.filters_applied_json,
            items=[item for _, item, _ in top],
        )

    def recommend_meals(
        self, user_id: uuid.UUID, target_date: date | None = None
    ) -> MealRecommendationsResponse:
        foods_resp = self.recommend_foods(user_id, target_date, limit=12)
        items = foods_resp.items
        combos: list[MealCombinationOut] = []

        # Build synergy-aware pairing if both iron-rich and vitamin-C-rich foods are eligible
        iron_food = next(
            (i for i in items if i.target_contributions.get("iron_mg", 0) >= 1.5), None
        )
        vitc_food = next(
            (
                i
                for i in items
                if i.target_contributions.get("vitamin_c_mg", 0) >= 15.0
                and (iron_food is None or i.food_id != iron_food.food_id)
            ),
            None,
        )
        staple = next(
            (i for i in items if i.target_contributions.get("energy_kcal", 0) >= 120.0), None
        )

        if iron_food and vitc_food:
            selected = [iron_food, vitc_food]
            if staple and staple.food_id not in {iron_food.food_id, vitc_food.food_id}:
                selected.insert(0, staple)
            combined: dict[str, float] = {}
            total_cost = 0.0
            for f in selected:
                total_cost += f.estimated_cost_idr or 0.0
                for k, v in f.target_contributions.items():
                    combined[k] = round(combined.get(k, 0.0) + v, 3)
            combos.append(
                MealCombinationOut(
                    title="Kombinasi Sinergi Zat Besi + Vitamin C",
                    foods=selected,
                    total_estimated_cost_idr=round(total_cost, 0),
                    synergy_explanation=(
                        f"Memadukan {iron_food.name_id} dengan {vitc_food.name_id} membantu "
                        "penyerapan zat besi nabati lebih optimal berkat Vitamin C."
                    ),
                    combined_contributions=combined,
                )
            )

        if len(items) >= 2:
            top_pair = items[:2]
            combined = {}
            total_cost = 0.0
            for f in top_pair:
                total_cost += f.estimated_cost_idr or 0.0
                for k, v in f.target_contributions.items():
                    combined[k] = round(combined.get(k, 0.0) + v, 3)
            combos.append(
                MealCombinationOut(
                    title="Kombinasi Seimbang Pelengkap Nutrisi",
                    foods=top_pair,
                    total_estimated_cost_idr=round(total_cost, 0),
                    synergy_explanation=(
                        "Dipilih untuk membantu melengkapi kebutuhan nutrisi prioritas harianmu "
                        "sesuai anggaran."
                    ),
                    combined_contributions=combined,
                )
            )

        return MealRecommendationsResponse(
            summary_date=foods_resp.summary_date,
            focus_nutrients=foods_resp.focus_nutrients,
            combinations=combos,
        )

    def simulate_intake(
        self, user_id: uuid.UUID, payload: SimulationRequest
    ) -> SimulationResponse:
        day = payload.target_date or self._today_for_user(user_id)
        detail = self.nutrition.get_daily_detail(user_id, day)
        defs = self.catalog.list_nutrient_definitions()
        codes = [nd.code for nd in defs]
        unit_map = {nd.code: nd.unit for nd in defs}

        sim_inputs: list[PortionNutrientInput] = []
        for sim_item in payload.items:
            food = self.catalog.get_food_by_id(sim_item.food_id)
            if food is None:
                raise NotFoundError(f"Food {sim_item.food_id} not found.")
            rows = self.catalog.get_nutrients_for_food(food.id)
            per_100g = {nd.code: (fn.amount_per_100g if fn else None) for nd, fn in rows}
            sim_inputs.append(
                PortionNutrientInput(
                    food_name=food.name_id,
                    portion_grams=sim_item.portion_grams,
                    nutrients_per_100g=per_100g,
                )
            )

        added_agg = aggregate_nutrition_items(sim_inputs, codes)
        current_by_code = {n.nutrient_code: n for n in detail.nutrients}

        out_rows: list[SimulatedNutrientDeltaOut] = []
        for code in codes:
            cur = current_by_code.get(code)
            prev = cur.intake_amount if cur else None
            target = cur.target_amount if cur else None
            added = added_agg.totals.get(code)
            if prev is not None and added is not None:
                proj = round(prev + added, 3)
            elif added is not None:
                proj = added
            else:
                proj = prev
            pct = (
                round((proj / target) * 100.0, 2)
                if (proj is not None and target is not None and target > 0)
                else None
            )
            out_rows.append(
                SimulatedNutrientDeltaOut(
                    nutrient_code=code,
                    unit=unit_map.get(code, ""),
                    previous_intake=prev,
                    added_amount=added,
                    projected_intake=proj,
                    daily_target=target,
                    projected_percent_of_target=pct,
                )
            )

        synergy_notes: list[str] = []
        if (added_agg.totals.get("iron_mg") or 0) > 0 and (
            (added_agg.totals.get("vitamin_c_mg") or 0) > 0
            or (detail.summary.totals.get("vitamin_c_mg") or 0) > 0
        ):
            synergy_notes.append(
                "Vitamin C present in this simulation supports non-heme iron absorption."
            )

        return SimulationResponse(
            target_date=day,
            is_persisted=False,
            nutrients=out_rows,
            synergy_notes=synergy_notes,
        )

    def get_ai_insight(
        self, user_id: uuid.UUID, target_date: date | None = None
    ) -> NutritionAiInsightResponse:
        day = target_date or self._today_for_user(user_id)
        gaps_res = self.get_nutrient_gaps(user_id, day)
        rec_res = self.recommend_foods(user_id, day, limit=5)

        label_map = {
            "energy_kcal": "Energi",
            "protein_g": "Protein",
            "carbs_g": "Karbohidrat",
            "fat_g": "Lemak",
            "fiber_g": "Serat",
            "iron_mg": "Zat Besi",
            "vitamin_c_mg": "Vitamin C",
            "calcium_mg": "Kalsium",
            "zinc_mg": "Zinc",
            "vitamin_a_mcg": "Vitamin A",
            "sodium_mg": "Natrium",
            "potassium_mg": "Kalium",
        }
        focus_labels = [
            label_map.get(code, code)
            for code in rec_res.focus_nutrients
            if code != "sodium_mg"
        ]
        top_gaps_summary = [
            f"Sisa target {label_map.get(g.nutrient_code, g.nutrient_code)}: "
            f"{g.remaining_target:g} {g.unit} ({round(g.percent_achieved or 0)}% tercapai)."
            for g in gaps_res.gaps
            if g.remaining_target > 0 and g.nutrient_code != "sodium_mg"
        ][:3]
        synergy_notes = [s["explanation_id"] for s in gaps_res.synergy_opportunities]

        context = NutritionInsightInput(
            summary_date=day.isoformat(),
            recorded_meal_count=gaps_res.recorded_meal_count,
            focus_nutrients=focus_labels,
            top_gaps_summary=top_gaps_summary,
            recommended_foods=[f.name_id for f in rec_res.items[:4]],
            synergy_notes=synergy_notes,
        )
        output, provider_name, model_version = generate_nutrition_insight(context)
        return NutritionAiInsightResponse(
            summary_date=day,
            headline=output.headline,
            insight_text=output.insight_text,
            practical_tips=output.practical_tips,
            provider_name=provider_name,
            model_version=model_version,
            used_llm=output.used_llm,
            disclaimer=GAP_DISCLAIMER,
        )

    def dislike_and_get_alternatives(
        self, user_id: uuid.UUID, payload: DislikeAlternativeRequest
    ) -> DislikeAlternativeResponse:
        food = self.catalog.get_food_by_id(payload.food_id)
        if food is None:
            raise NotFoundError("Recommended food not found.")

        if payload.persist_dislike:
            self.profile_repo.add_disliked_food(
                user_id=user_id,
                food_id=food.id,
                keyword=food.name_id,
            )

        if payload.recommendation_id is not None:
            rec = self.db.scalar(
                select(FoodRecommendation).where(
                    FoodRecommendation.id == payload.recommendation_id,
                    FoodRecommendation.user_id == user_id,
                )
            )
            if rec is not None:
                self.db.add(
                    RecommendationFeedback(
                        recommendation_id=rec.id,
                        user_id=user_id,
                        action="disliked",
                    )
                )

        self.db.commit()

        excluded = {str(food.id)} | {str(fid) for fid in payload.exclude_food_ids}
        alt_resp = self.recommend_foods(
            user_id=user_id,
            target_date=payload.target_date,
            limit=payload.limit,
            focus_nutrient=payload.focus_nutrient,
            exclude_food_ids=excluded,
        )
        return DislikeAlternativeResponse(
            disliked_food_id=food.id,
            disliked_food_name=food.name_id,
            persisted_to_profile=payload.persist_dislike,
            focus_nutrients=alt_resp.focus_nutrients,
            alternatives=alt_resp.items,
        )
