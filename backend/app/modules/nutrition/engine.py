from __future__ import annotations

from dataclasses import dataclass

CALCULATION_ENGINE_VERSION = "det-nutri-v1.0"


@dataclass(frozen=True)
class PortionNutrientInput:
    food_name: str
    portion_grams: float
    nutrients_per_100g: dict[str, float | None]


@dataclass(frozen=True)
class DeterministicNutritionResult:
    calculation_version: str
    totals: dict[str, float | None]
    missing_nutrients: list[str]
    completeness_ratio: float


def calculate_item_nutrients(
    portion_grams: float, nutrients_per_100g: dict[str, float | None]
) -> dict[str, float | None]:
    """Deterministic calculation: (portion_grams / 100.0) * nutrient_per_100g.

    Unavailable nutrients (None) remain None and are NEVER coerced to 0.0.
    """
    if portion_grams <= 0:
        raise ValueError("portion_grams must be positive.")
    factor = portion_grams / 100.0
    result: dict[str, float | None] = {}
    for code, per_100g in nutrients_per_100g.items():
        if per_100g is None:
            result[code] = None
        else:
            result[code] = round(factor * per_100g, 3)
    return result


def aggregate_nutrition_items(
    items: list[PortionNutrientInput], nutrient_codes: list[str]
) -> DeterministicNutritionResult:
    """Aggregate deterministic nutrient totals across multiple food items.

    Tracks any nutrient where one or more items lack composition data.
    If no item has data for a nutrient, the aggregated total remains None.
    """
    if not items:
        return DeterministicNutritionResult(
            calculation_version=CALCULATION_ENGINE_VERSION,
            totals={code: 0.0 for code in nutrient_codes},
            missing_nutrients=[],
            completeness_ratio=1.0,
        )

    totals: dict[str, float | None] = {}
    missing_nutrients: list[str] = []
    total_cells = len(items) * len(nutrient_codes)
    available_cells = 0

    for code in nutrient_codes:
        running = 0.0
        any_available = False
        any_missing = False
        for item in items:
            per_100g = item.nutrients_per_100g.get(code)
            if per_100g is None:
                any_missing = True
            else:
                any_available = True
                available_cells += 1
                running += (item.portion_grams / 100.0) * per_100g

        totals[code] = round(running, 3) if any_available else None
        if any_missing:
            missing_nutrients.append(code)

    completeness = round(available_cells / total_cells, 4) if total_cells > 0 else 1.0
    return DeterministicNutritionResult(
        calculation_version=CALCULATION_ENGINE_VERSION,
        totals=totals,
        missing_nutrients=missing_nutrients,
        completeness_ratio=completeness,
    )
