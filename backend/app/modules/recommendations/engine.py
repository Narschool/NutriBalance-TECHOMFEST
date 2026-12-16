from __future__ import annotations

from dataclasses import dataclass

from app.modules.food_catalog.models import Food


@dataclass(frozen=True)
class EligibilityResult:
    eligible: bool
    requires_allergy_review: bool = False
    review_reason: str | None = None
    exclusion_reason: str | None = None


def evaluate_food_eligibility(
    food: Food,
    user_allergens: set[str],
    user_intolerances: set[str],
    user_preferences: set[str],
    disliked_food_ids: set[str],
    disliked_keywords: set[str],
    max_cooking_minutes: int | None,
    max_item_budget_idr: float | None,
    suggested_grams: float,
) -> EligibilityResult:
    """Deterministic rule-based food safety and constraint filter."""
    food_allergens = {t.lower() for t in (food.allergen_tags_json or [])}
    food_diet_tags = {t.lower() for t in (food.dietary_tags_json or [])}
    name_lower = f"{food.name_id} {food.name_en or ''}".lower()

    # 1. Hard allergy exclusion when allergen matches
    matched_allergens = user_allergens.intersection(food_allergens)
    if matched_allergens:
        return EligibilityResult(
            eligible=False,
            exclusion_reason=f"Contains excluded allergen(s): {', '.join(sorted(matched_allergens))}",
        )

    # Also match user allergen names in food title as defense-in-depth
    for allergen in user_allergens:
        if allergen and allergen in name_lower:
            return EligibilityResult(
                eligible=False,
                exclusion_reason=f"Food name matches excluded allergen '{allergen}'",
            )

    # 2. Disliked foods check
    if str(food.id) in disliked_food_ids or any(kw in name_lower for kw in disliked_keywords if kw):
        return EligibilityResult(eligible=False, exclusion_reason="Matches user disliked foods.")

    # 3. Intolerance check (e.g., lactose/dairy)
    for intol in user_intolerances:
        if intol in food_allergens or intol in name_lower:
            return EligibilityResult(
                eligible=False,
                exclusion_reason=f"Conflicts with food intolerance '{intol}'.",
            )

    # 4. Dietary preferences (strict subset check for core rules)
    for pref in ("halal", "vegan", "vegetarian", "pescatarian"):
        if pref in user_preferences and pref not in food_diet_tags:
            return EligibilityResult(
                eligible=False,
                exclusion_reason=f"Does not match dietary preference '{pref}'.",
            )

    # 5. Cooking time filter
    if (
        max_cooking_minutes is not None
        and food.typical_prep_minutes is not None
        and food.typical_prep_minutes > max_cooking_minutes
    ):
        return EligibilityResult(
            eligible=False,
            exclusion_reason="Exceeds user's maximum cooking time.",
        )

    # 6. Budget filter
    if max_item_budget_idr is not None and food.estimated_price_idr_per_100g is not None:
        est_cost = (suggested_grams / 100.0) * food.estimated_price_idr_per_100g
        if est_cost > max_item_budget_idr:
            return EligibilityResult(
                eligible=False,
                exclusion_reason="Exceeds budget constraint per meal portion.",
            )

    # 7. Incomplete ingredient data + active user allergies -> flag for manual review
    if user_allergens and not food.ingredient_data_complete:
        return EligibilityResult(
            eligible=True,
            requires_allergy_review=True,
            review_reason=(
                "Mixed or composite dish with incomplete ingredient breakdown; "
                "verify absence of your allergens before consuming."
            ),
        )

    return EligibilityResult(eligible=True)
