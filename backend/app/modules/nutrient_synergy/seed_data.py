from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.nutrient_synergy.models import NutrientInhibitorRule, NutrientSynergyRule

SYNERGY_SEED = [
    {
        "rule_code": "SYN-IRON-VITC",
        "rule_version": "synergy-v1.0",
        "primary_nutrient": "iron_mg",
        "enhancer_nutrient": "vitamin_c_mg",
        "explanation_id": (
            "Vitamin C membantu meningkatkan penyerapan zat besi non-heme dari pangan nabati "
            "seperti bayam dan tempe dengan mengubah bentuk besi menjadi lebih mudah diserap."
        ),
        "explanation_en": (
            "Vitamin C can enhance the intestinal absorption of non-heme iron from plant foods "
            "such as spinach and tempeh."
        ),
        "evidence_level": "established",
        "example_pairings_json": [
            {"primary": "Bayam Rebus", "enhancer": "Jeruk Manis"},
            {"primary": "Tempe Kedelai Goreng", "enhancer": "Jeruk Manis"},
        ],
    },
    {
        "rule_code": "SYN-VITA-FAT",
        "rule_version": "synergy-v1.0",
        "primary_nutrient": "vitamin_a_mcg",
        "enhancer_nutrient": "fat_g",
        "explanation_id": (
            "Vitamin A dan karotenoid bersifat larut lemak; konsumsi bersama sumber lemak sehat "
            "membantu penyerapan di saluran cerna."
        ),
        "explanation_en": (
            "Vitamin A is fat-soluble; pairing carotenoid-rich vegetables with moderate dietary fat "
            "supports absorption."
        ),
        "evidence_level": "established",
        "example_pairings_json": [
            {"primary": "Bayam Rebus", "enhancer": "Tempe Kedelai Goreng"},
        ],
    },
]

INHIBITOR_SEED = [
    {
        "rule_code": "INH-IRON-POLYPHENOL",
        "rule_version": "inhibitor-v1.0",
        "target_nutrient": "iron_mg",
        "inhibitor_code": "tea_coffee_tannins",
        "explanation_id": (
            "Polifenol dan tanin pada teh atau kopi dapat mengurangi penyerapan zat besi non-heme "
            "bila dikonsumsi bersamaan dalam satu waktu makan."
        ),
        "explanation_en": (
            "Polyphenols and tannins in tea or coffee may reduce non-heme iron absorption when "
            "consumed immediately with plant-based iron meals."
        ),
        "evidence_level": "established",
        "mitigation_tip": "Beri jeda sekitar 1-2 jam antara makan sumber zat besi nabati dan minum teh/kopi.",
    },
    {
        "rule_code": "INH-ZINC-PHYTATE",
        "rule_version": "inhibitor-v1.0",
        "target_nutrient": "zinc_mg",
        "inhibitor_code": "unfermented_phytate",
        "explanation_id": (
            "Asam fitat pada biji-bijian/kacang yang tidak difermentasi dapat mengikat seng (zinc); "
            "fermentasi seperti pada tempe membantu mengurangi kadar fitat."
        ),
        "explanation_en": (
            "Phytates in unfermented grains/legumes can bind zinc; fermentation (such as tempeh) "
            "helps reduce phytate content."
        ),
        "evidence_level": "moderate",
        "mitigation_tip": (
            "Pilih olahan kacang terfermentasi seperti tempe atau kombinasikan dengan sumber protein hewani."
        ),
    },
]


def seed_synergy_rules(db: Session) -> None:
    for row in SYNERGY_SEED:
        existing = db.scalar(
            select(NutrientSynergyRule).where(NutrientSynergyRule.rule_code == row["rule_code"])
        )
        if existing is None:
            db.add(NutrientSynergyRule(**row))
    for row in INHIBITOR_SEED:
        existing = db.scalar(
            select(NutrientInhibitorRule).where(
                NutrientInhibitorRule.rule_code == row["rule_code"]
            )
        )
        if existing is None:
            db.add(NutrientInhibitorRule(**row))
    db.commit()
