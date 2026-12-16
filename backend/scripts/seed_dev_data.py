"""Seed development TKPI subset and nutrient synergy rules."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import models as _all_models  # noqa: F401
from app.database.base import Base
from app.database.session import SessionLocal, engine
from app.modules.food_catalog.seed_data import seed_food_catalog
from app.modules.nutrient_synergy.seed_data import seed_synergy_rules


def main() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        result = seed_food_catalog(db)
        seed_synergy_rules(db)
        print(f"Seed complete: {result}")


if __name__ == "__main__":
    main()
