from __future__ import annotations

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.food_catalog.models import (
    DatasetVersion,
    Food,
    FoodAlias,
    FoodCategory,
    FoodCompositionSource,
    FoodNutrient,
    FoodUnitConversion,
    NutrientDefinition,
    ServingUnit,
)


class FoodCatalogRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def search_foods(
        self, query: str | None, category_code: str | None, limit: int, offset: int
    ) -> tuple[list[Food], int]:
        stmt = select(Food)
        if category_code:
            cat = self.db.scalar(
                select(FoodCategory).where(FoodCategory.code == category_code.strip().lower())
            )
            if cat is None:
                return [], 0
            stmt = stmt.where(Food.category_id == cat.id)

        if query and query.strip():
            pattern = f"%{query.strip().lower()}%"
            alias_food_ids = select(FoodAlias.food_id).where(
                func.lower(FoodAlias.alias_name).like(pattern)
            )
            stmt = stmt.where(
                or_(
                    func.lower(Food.name_id).like(pattern),
                    func.lower(func.coalesce(Food.name_en, "")).like(pattern),
                    func.lower(Food.tkpi_code).like(pattern),
                    Food.id.in_(alias_food_ids),
                )
            )

        total = int(self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        items = list(
            self.db.scalars(stmt.order_by(Food.name_id.asc()).limit(limit).offset(offset)).all()
        )
        return items, total

    def get_food_by_id(self, food_id: uuid.UUID) -> Food | None:
        return self.db.scalar(select(Food).where(Food.id == food_id))

    def get_food_by_tkpi_code(self, tkpi_code: str) -> Food | None:
        return self.db.scalar(select(Food).where(Food.tkpi_code == tkpi_code))

    def get_all_foods(self) -> list[Food]:
        return list(self.db.scalars(select(Food).order_by(Food.name_id.asc())).all())

    def get_category(self, category_id: uuid.UUID) -> FoodCategory | None:
        return self.db.scalar(select(FoodCategory).where(FoodCategory.id == category_id))

    def get_dataset_version(self, dataset_version_id: uuid.UUID) -> DatasetVersion | None:
        return self.db.scalar(
            select(DatasetVersion).where(DatasetVersion.id == dataset_version_id)
        )

    def get_source(self, source_id: uuid.UUID) -> FoodCompositionSource | None:
        return self.db.scalar(
            select(FoodCompositionSource).where(FoodCompositionSource.id == source_id)
        )

    def get_aliases(self, food_id: uuid.UUID) -> list[FoodAlias]:
        return list(self.db.scalars(select(FoodAlias).where(FoodAlias.food_id == food_id)).all())

    def get_serving_conversions(
        self, food_id: uuid.UUID
    ) -> list[tuple[FoodUnitConversion, ServingUnit]]:
        stmt = (
            select(FoodUnitConversion, ServingUnit)
            .join(ServingUnit, FoodUnitConversion.serving_unit_id == ServingUnit.id)
            .where(FoodUnitConversion.food_id == food_id)
            .order_by(FoodUnitConversion.is_default.desc(), ServingUnit.code.asc())
        )
        return list(self.db.execute(stmt).all())

    def get_conversion_for_unit(
        self, food_id: uuid.UUID, serving_unit_id: uuid.UUID
    ) -> FoodUnitConversion | None:
        return self.db.scalar(
            select(FoodUnitConversion).where(
                FoodUnitConversion.food_id == food_id,
                FoodUnitConversion.serving_unit_id == serving_unit_id,
            )
        )

    def get_serving_unit(self, serving_unit_id: uuid.UUID) -> ServingUnit | None:
        return self.db.scalar(select(ServingUnit).where(ServingUnit.id == serving_unit_id))

    def get_nutrients_for_food(
        self, food_id: uuid.UUID
    ) -> list[tuple[NutrientDefinition, FoodNutrient | None]]:
        defs = list(
            self.db.scalars(
                select(NutrientDefinition).order_by(NutrientDefinition.display_order.asc())
            ).all()
        )
        existing = {
            fn.nutrient_id: fn
            for fn in self.db.scalars(
                select(FoodNutrient).where(FoodNutrient.food_id == food_id)
            ).all()
        }
        return [(nd, existing.get(nd.id)) for nd in defs]

    def list_categories(self) -> list[FoodCategory]:
        return list(
            self.db.scalars(select(FoodCategory).order_by(FoodCategory.name_id.asc())).all()
        )

    def get_nutrient_map_for_food(
        self, food_id: uuid.UUID, codes: tuple[str, ...]
    ) -> dict[str, float | None]:
        rows = self.db.execute(
            select(NutrientDefinition.code, FoodNutrient.amount_per_100g)
            .join(FoodNutrient, FoodNutrient.nutrient_id == NutrientDefinition.id)
            .where(FoodNutrient.food_id == food_id, NutrientDefinition.code.in_(codes))
        ).all()
        return {code: amount for code, amount in rows}

    def list_nutrient_definitions(self) -> list[NutrientDefinition]:
        return list(
            self.db.scalars(
                select(NutrientDefinition).order_by(NutrientDefinition.display_order.asc())
            ).all()
        )

    def get_categories_map(
        self, category_ids: set[uuid.UUID]
    ) -> dict[uuid.UUID, FoodCategory]:
        if not category_ids:
            return {}
        rows = self.db.scalars(
            select(FoodCategory).where(FoodCategory.id.in_(category_ids))
        ).all()
        return {c.id: c for c in rows}

    def get_dataset_versions_map(
        self, dv_ids: set[uuid.UUID]
    ) -> dict[uuid.UUID, DatasetVersion]:
        if not dv_ids:
            return {}
        rows = self.db.scalars(
            select(DatasetVersion).where(DatasetVersion.id.in_(dv_ids))
        ).all()
        return {dv.id: dv for dv in rows}

    def get_bulk_nutrients_per_100g(
        self,
        food_ids: list[uuid.UUID],
        codes: tuple[str, ...] | None = None,
    ) -> dict[uuid.UUID, dict[str, float | None]]:
        if not food_ids:
            return {}
        stmt = (
            select(FoodNutrient.food_id, NutrientDefinition.code, FoodNutrient.amount_per_100g)
            .join(NutrientDefinition, FoodNutrient.nutrient_id == NutrientDefinition.id)
            .where(FoodNutrient.food_id.in_(food_ids))
        )
        if codes is not None:
            stmt = stmt.where(NutrientDefinition.code.in_(codes))
        result: dict[uuid.UUID, dict[str, float | None]] = {fid: {} for fid in food_ids}
        for fid, code, amount in self.db.execute(stmt).all():
            result.setdefault(fid, {})[code] = amount
        return result

    def get_bulk_serving_conversions(
        self, food_ids: list[uuid.UUID]
    ) -> dict[uuid.UUID, list[tuple[FoodUnitConversion, ServingUnit]]]:
        if not food_ids:
            return {}
        stmt = (
            select(FoodUnitConversion, ServingUnit)
            .join(ServingUnit, FoodUnitConversion.serving_unit_id == ServingUnit.id)
            .where(FoodUnitConversion.food_id.in_(food_ids))
            .order_by(FoodUnitConversion.is_default.desc(), ServingUnit.code.asc())
        )
        result: dict[uuid.UUID, list[tuple[FoodUnitConversion, ServingUnit]]] = {
            fid: [] for fid in food_ids
        }
        for conv, su in self.db.execute(stmt).all():
            result.setdefault(conv.food_id, []).append((conv, su))
        return result
