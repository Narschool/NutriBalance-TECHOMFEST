from __future__ import annotations

from dataclasses import dataclass

AKG_RULES_VERSION = "Permenkes-RI-28-2019-v1"

ACTIVITY_FACTORS: dict[str, float] = {
    "sedentary": 1.2,
    "light": 1.375,
    "moderate": 1.55,
    "active": 1.725,
    "very_active": 1.9,
}

# Reference micronutrient & macronutrient baselines based on Permenkes RI No. 28 Tahun 2019
# Keyed by (sex, age_band) with energy, macros, fiber, and core micronutrients.
_AKG_TABLE: dict[tuple[str, str], dict[str, float]] = {
    ("male", "13-15"): {
        "energy_kcal": 2400.0,
        "protein_g": 70.0,
        "fat_g": 80.0,
        "carbs_g": 350.0,
        "fiber_g": 34.0,
        "iron_mg": 11.0,
        "vitamin_c_mg": 75.0,
        "calcium_mg": 1200.0,
        "zinc_mg": 11.0,
        "vitamin_a_mcg": 600.0,
        "sodium_mg": 1500.0,
        "potassium_mg": 4800.0,
    },
    ("male", "16-18"): {
        "energy_kcal": 2650.0,
        "protein_g": 75.0,
        "fat_g": 85.0,
        "carbs_g": 400.0,
        "fiber_g": 37.0,
        "iron_mg": 11.0,
        "vitamin_c_mg": 90.0,
        "calcium_mg": 1200.0,
        "zinc_mg": 11.0,
        "vitamin_a_mcg": 700.0,
        "sodium_mg": 1700.0,
        "potassium_mg": 5300.0,
    },
    ("male", "19-29"): {
        "energy_kcal": 2650.0,
        "protein_g": 65.0,
        "fat_g": 75.0,
        "carbs_g": 430.0,
        "fiber_g": 37.0,
        "iron_mg": 9.0,
        "vitamin_c_mg": 90.0,
        "calcium_mg": 1000.0,
        "zinc_mg": 11.0,
        "vitamin_a_mcg": 650.0,
        "sodium_mg": 1500.0,
        "potassium_mg": 4700.0,
    },
    ("male", "30-49"): {
        "energy_kcal": 2550.0,
        "protein_g": 65.0,
        "fat_g": 70.0,
        "carbs_g": 415.0,
        "fiber_g": 36.0,
        "iron_mg": 9.0,
        "vitamin_c_mg": 90.0,
        "calcium_mg": 1000.0,
        "zinc_mg": 11.0,
        "vitamin_a_mcg": 650.0,
        "sodium_mg": 1500.0,
        "potassium_mg": 4700.0,
    },
    ("male", "50+"): {
        "energy_kcal": 2150.0,
        "protein_g": 65.0,
        "fat_g": 60.0,
        "carbs_g": 340.0,
        "fiber_g": 30.0,
        "iron_mg": 9.0,
        "vitamin_c_mg": 90.0,
        "calcium_mg": 1200.0,
        "zinc_mg": 11.0,
        "vitamin_a_mcg": 650.0,
        "sodium_mg": 1300.0,
        "potassium_mg": 4700.0,
    },
    ("female", "13-15"): {
        "energy_kcal": 2050.0,
        "protein_g": 65.0,
        "fat_g": 70.0,
        "carbs_g": 300.0,
        "fiber_g": 29.0,
        "iron_mg": 15.0,
        "vitamin_c_mg": 65.0,
        "calcium_mg": 1200.0,
        "zinc_mg": 9.0,
        "vitamin_a_mcg": 600.0,
        "sodium_mg": 1500.0,
        "potassium_mg": 4800.0,
    },
    ("female", "16-18"): {
        "energy_kcal": 2100.0,
        "protein_g": 65.0,
        "fat_g": 70.0,
        "carbs_g": 300.0,
        "fiber_g": 29.0,
        "iron_mg": 15.0,
        "vitamin_c_mg": 75.0,
        "calcium_mg": 1200.0,
        "zinc_mg": 9.0,
        "vitamin_a_mcg": 600.0,
        "sodium_mg": 1600.0,
        "potassium_mg": 5000.0,
    },
    ("female", "19-29"): {
        "energy_kcal": 2250.0,
        "protein_g": 60.0,
        "fat_g": 65.0,
        "carbs_g": 360.0,
        "fiber_g": 32.0,
        "iron_mg": 18.0,
        "vitamin_c_mg": 75.0,
        "calcium_mg": 1000.0,
        "zinc_mg": 8.0,
        "vitamin_a_mcg": 600.0,
        "sodium_mg": 1500.0,
        "potassium_mg": 4700.0,
    },
    ("female", "30-49"): {
        "energy_kcal": 2150.0,
        "protein_g": 60.0,
        "fat_g": 60.0,
        "carbs_g": 340.0,
        "fiber_g": 30.0,
        "iron_mg": 18.0,
        "vitamin_c_mg": 75.0,
        "calcium_mg": 1000.0,
        "zinc_mg": 8.0,
        "vitamin_a_mcg": 600.0,
        "sodium_mg": 1500.0,
        "potassium_mg": 4700.0,
    },
    ("female", "50+"): {
        "energy_kcal": 1800.0,
        "protein_g": 58.0,
        "fat_g": 50.0,
        "carbs_g": 280.0,
        "fiber_g": 25.0,
        "iron_mg": 8.0,
        "vitamin_c_mg": 75.0,
        "calcium_mg": 1200.0,
        "zinc_mg": 8.0,
        "vitamin_a_mcg": 600.0,
        "sodium_mg": 1400.0,
        "potassium_mg": 4700.0,
    },
}


def resolve_age_band(age_years: int) -> str:
    if age_years <= 15:
        return "13-15"
    if age_years <= 18:
        return "16-18"
    if age_years <= 29:
        return "19-29"
    if age_years <= 49:
        return "30-49"
    return "50+"


@dataclass(frozen=True)
class AKGComputationResult:
    akg_version: str
    demographic_snapshot: dict
    targets: dict[str, float]


def compute_personalized_akg(
    age_years: int | None,
    biological_sex: str | None,
    activity_level: str,
    weight_kg: float | None,
    height_cm: float | None,
    is_pregnant: bool = False,
    is_lactating: bool = False,
) -> AKGComputationResult:
    """Deterministically compute personalized Indonesian AKG targets."""
    effective_age = age_years if age_years is not None else 21
    effective_sex = biological_sex if biological_sex in {"male", "female"} else "female"
    age_band = resolve_age_band(effective_age)
    base = dict(_AKG_TABLE[(effective_sex, age_band)])

    activity_factor = ACTIVITY_FACTORS.get(activity_level, 1.55)
    energy_method = "akg_band_reference"

    # Personalize energy using Mifflin-St Jeor when weight & height are available
    if weight_kg is not None and height_cm is not None:
        sex_offset = 5.0 if effective_sex == "male" else -161.0
        bmr = (10.0 * weight_kg) + (6.25 * height_cm) - (5.0 * effective_age) + sex_offset
        tdee = round(bmr * activity_factor, 1)
        ratio = tdee / base["energy_kcal"] if base["energy_kcal"] > 0 else 1.0
        # Clamp scaling ratio safely so micronutrients stay within physiological AKG bounds
        macro_scale = max(0.75, min(1.35, ratio))
        base["energy_kcal"] = tdee
        base["carbs_g"] = round(base["carbs_g"] * macro_scale, 1)
        base["fat_g"] = round(base["fat_g"] * macro_scale, 1)
        base["protein_g"] = round(max(base["protein_g"], weight_kg * 0.85), 1)
        energy_method = "mifflin_st_jeor_with_akg_2019"
    else:
        scale = activity_factor / 1.55
        base["energy_kcal"] = round(base["energy_kcal"] * scale, 1)

    if effective_sex == "female" and is_pregnant:
        base["energy_kcal"] = round(base["energy_kcal"] + 300.0, 1)
        base["protein_g"] = round(base["protein_g"] + 20.0, 1)
        base["iron_mg"] = round(base["iron_mg"] + 9.0, 1)
        base["calcium_mg"] = round(base["calcium_mg"] + 200.0, 1)
        base["vitamin_c_mg"] = round(base["vitamin_c_mg"] + 10.0, 1)
    elif effective_sex == "female" and is_lactating:
        base["energy_kcal"] = round(base["energy_kcal"] + 330.0, 1)
        base["protein_g"] = round(base["protein_g"] + 20.0, 1)
        base["vitamin_c_mg"] = round(base["vitamin_c_mg"] + 45.0, 1)
        base["vitamin_a_mcg"] = round(base["vitamin_a_mcg"] + 350.0, 1)

    snapshot = {
        "age_years": effective_age,
        "age_band": age_band,
        "biological_sex": effective_sex,
        "activity_level": activity_level,
        "activity_factor": activity_factor,
        "weight_kg": weight_kg,
        "height_cm": height_cm,
        "is_pregnant": is_pregnant,
        "is_lactating": is_lactating,
        "energy_method": energy_method,
        "used_defaults": age_years is None or biological_sex is None,
    }
    return AKGComputationResult(
        akg_version=AKG_RULES_VERSION,
        demographic_snapshot=snapshot,
        targets=base,
    )
