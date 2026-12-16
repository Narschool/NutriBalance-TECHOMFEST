"""Official TKPI 2020 CSV Importer.

Usage:
    python scripts/import_tkpi.py --csv /path/to/tkpi_2020.csv --dataset-code TKPI-2020

Missing/blank cells or '-' / 'NA' values are stored strictly as SQL NULL (never coerced to 0).
"""

from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

from sqlalchemy import select

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import models as _all_models  # noqa: F401
from app.database.session import SessionLocal
from app.modules.food_catalog.models import (
    DatasetVersion,
    Food,
    FoodCategory,
    FoodCompositionSource,
    FoodNutrient,
    NutrientDefinition,
)

COLUMN_TO_NUTRIENT = {
    "energi_kcal": "energy_kcal",
    "protein_g": "protein_g",
    "lemak_g": "fat_g",
    "karbohidrat_g": "carbs_g",
    "serat_g": "fiber_g",
    "besi_mg": "iron_mg",
    "vit_c_mg": "vitamin_c_mg",
    "kalsium_mg": "calcium_mg",
    "seng_mg": "zinc_mg",
    "vit_a_mcg": "vitamin_a_mcg",
    "natrium_mg": "sodium_mg",
    "kalium_mg": "potassium_mg",
}


def _parse_nullable_float(raw: str | None) -> float | None:
    if raw is None:
        return None
    cleaned = raw.strip().replace(",", ".")
    if cleaned in {"", "-", "NA", "N/A", "null", "NULL", "Tr", "tr"}:
        return None
    return float(cleaned)


def import_tkpi_csv(csv_path: Path, dataset_code: str = "TKPI-2020") -> int:
    if not csv_path.exists():
        raise FileNotFoundError(f"TKPI CSV file not found: {csv_path}")

    with SessionLocal() as db:
        dv = db.scalar(select(DatasetVersion).where(DatasetVersion.code == dataset_code))
        if dv is None:
            dv = DatasetVersion(
                code=dataset_code,
                name="Tabel Komposisi Pangan Indonesia (TKPI) 2020",
                source_organization="Kementerian Kesehatan Republik Indonesia",
                is_official=True,
            )
            db.add(dv)
            db.flush()

        source = db.scalar(
            select(FoodCompositionSource).where(
                FoodCompositionSource.dataset_version_id == dv.id,
                FoodCompositionSource.external_code == dataset_code,
            )
        )
        if source is None:
            source = FoodCompositionSource(
                dataset_version_id=dv.id,
                external_code=dataset_code,
                source_reference=f"Official import from {csv_path.name}",
            )
            db.add(source)
            db.flush()

        nutrient_defs = {
            nd.code: nd for nd in db.scalars(select(NutrientDefinition)).all()
        }
        default_cat = db.scalar(select(FoodCategory).where(FoodCategory.code == "mixed_dishes"))
        if default_cat is None:
            default_cat = FoodCategory(
                code="mixed_dishes", name_id="Masakan Campuran", name_en="Mixed Dishes"
            )
            db.add(default_cat)
            db.flush()

        imported = 0
        with csv_path.open("r", encoding="utf-8-sig") as handle:
            reader = csv.DictReader(handle)
            for row in reader:
                code = (row.get("tkpi_code") or "").strip()
                name_id = (row.get("name_id") or "").strip()
                if not code or not name_id:
                    continue

                food = db.scalar(select(Food).where(Food.tkpi_code == code))
                if food is None:
                    food = Food(
                        category_id=default_cat.id,
                        source_id=source.id,
                        dataset_version_id=dv.id,
                        tkpi_code=code,
                        name_id=name_id,
                        name_en=(row.get("name_en") or "").strip() or None,
                        edible_portion_pct=_parse_nullable_float(row.get("bdd_pct")),
                        is_verified=True,
                    )
                    db.add(food)
                    db.flush()
                    imported += 1

                for csv_col, nut_code in COLUMN_TO_NUTRIENT.items():
                    nd = nutrient_defs.get(nut_code)
                    if nd is None or csv_col not in row:
                        continue
                    val = _parse_nullable_float(row.get(csv_col))
                    existing_fn = db.scalar(
                        select(FoodNutrient).where(
                            FoodNutrient.food_id == food.id,
                            FoodNutrient.nutrient_id == nd.id,
                        )
                    )
                    if existing_fn is None:
                        db.add(
                            FoodNutrient(
                                food_id=food.id,
                                nutrient_id=nd.id,
                                amount_per_100g=val,
                                source_id=source.id,
                                dataset_version_id=dv.id,
                                data_quality_flag="measured" if val is not None else "unavailable",
                            )
                        )
        db.commit()
        return imported


def main() -> None:
    parser = argparse.ArgumentParser(description="Import TKPI 2020 CSV into PostgreSQL.")
    parser.add_argument("--csv", required=True, type=Path, help="Path to TKPI 2020 CSV file")
    parser.add_argument("--dataset-code", default="TKPI-2020", help="Dataset version code")
    args = parser.parse_args()
    count = import_tkpi_csv(args.csv, args.dataset_code)
    print(f"Imported {count} foods into dataset {args.dataset_code}.")


if __name__ == "__main__":
    main()
