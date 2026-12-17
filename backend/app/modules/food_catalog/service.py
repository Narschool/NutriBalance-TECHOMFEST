from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.modules.food_catalog.models import (
    DatasetVersion,
    Food,
    FoodCategory,
    FoodCompositionSource,
    FoodNutrient,
    FoodUnitConversion,
    ServingUnit,
)
from app.modules.food_catalog.repository import FoodCatalogRepository
from app.modules.food_catalog.schemas import (
    CustomFoodCreateRequest,
    FoodCategoryOut,
    FoodDetailOut,
    FoodNutrientsResponse,
    FoodSearchResponse,
    FoodSummaryOut,
    NutrientValueOut,
    ServingUnitConversionOut,
)


class FoodCatalogService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = FoodCatalogRepository(db)

    def _to_summary(self, food: Food) -> FoodSummaryOut:
        cat = self.repo.get_category(food.category_id)
        dv = self.repo.get_dataset_version(food.dataset_version_id)
        macros = self.repo.get_nutrient_map_for_food(
            food.id, ("energy_kcal", "protein_g", "carbs_g", "fat_g", "fiber_g")
        )
        conversions = self.repo.get_serving_conversions(food.id)
        return FoodSummaryOut(
            id=food.id,
            tkpi_code=food.tkpi_code,
            name_id=food.name_id,
            name_en=food.name_en,
            category_code=cat.code if cat else "unknown",
            category_name_id=cat.name_id if cat else "Lainnya",
            dataset_version_code=dv.code if dv else "unknown",
            allergen_tags=list(food.allergen_tags_json or []),
            dietary_tags=list(food.dietary_tags_json or []),
            ingredient_data_complete=food.ingredient_data_complete,
            estimated_price_idr_per_100g=food.estimated_price_idr_per_100g,
            typical_prep_minutes=food.typical_prep_minutes,
            energy_kcal_per_100g=macros.get("energy_kcal"),
            protein_g_per_100g=macros.get("protein_g"),
            carbs_g_per_100g=macros.get("carbs_g"),
            fat_g_per_100g=macros.get("fat_g"),
            fiber_g_per_100g=macros.get("fiber_g"),
            serving_units=[
                ServingUnitConversionOut(
                    serving_unit_id=su.id,
                    unit_code=su.code,
                    unit_name_id=su.name_id,
                    unit_name_en=su.name_en,
                    grams_per_unit=conv.grams_per_unit,
                    is_default=conv.is_default,
                )
                for conv, su in conversions
            ],
        )

    def list_categories(self) -> list[FoodCategoryOut]:
        return [
            FoodCategoryOut(code=c.code, name_id=c.name_id, name_en=c.name_en)
            for c in self.repo.list_categories()
        ]

    def search_foods(
        self, query: str | None, category_code: str | None, limit: int, offset: int
    ) -> FoodSearchResponse:
        foods, total = self.repo.search_foods(query, category_code, limit, offset)
        if not foods:
            return FoodSearchResponse(items=[], total=total, limit=limit, offset=offset)

        food_ids = [f.id for f in foods]
        cats_map = self.repo.get_categories_map({f.category_id for f in foods})
        dvs_map = self.repo.get_dataset_versions_map({f.dataset_version_id for f in foods})
        macros_map = self.repo.get_bulk_nutrients_per_100g(
            food_ids, ("energy_kcal", "protein_g", "carbs_g", "fat_g", "fiber_g")
        )
        convs_map = self.repo.get_bulk_serving_conversions(food_ids)

        items: list[FoodSummaryOut] = []
        for food in foods:
            cat = cats_map.get(food.category_id)
            dv = dvs_map.get(food.dataset_version_id)
            macros = macros_map.get(food.id, {})
            conversions = convs_map.get(food.id, [])
            items.append(
                FoodSummaryOut(
                    id=food.id,
                    tkpi_code=food.tkpi_code,
                    name_id=food.name_id,
                    name_en=food.name_en,
                    category_code=cat.code if cat else "unknown",
                    category_name_id=cat.name_id if cat else "Lainnya",
                    dataset_version_code=dv.code if dv else "unknown",
                    allergen_tags=list(food.allergen_tags_json or []),
                    dietary_tags=list(food.dietary_tags_json or []),
                    ingredient_data_complete=food.ingredient_data_complete,
                    estimated_price_idr_per_100g=food.estimated_price_idr_per_100g,
                    typical_prep_minutes=food.typical_prep_minutes,
                    energy_kcal_per_100g=macros.get("energy_kcal"),
                    protein_g_per_100g=macros.get("protein_g"),
                    carbs_g_per_100g=macros.get("carbs_g"),
                    fat_g_per_100g=macros.get("fat_g"),
                    fiber_g_per_100g=macros.get("fiber_g"),
                    serving_units=[
                        ServingUnitConversionOut(
                            serving_unit_id=su.id,
                            unit_code=su.code,
                            unit_name_id=su.name_id,
                            unit_name_en=su.name_en,
                            grams_per_unit=conv.grams_per_unit,
                            is_default=conv.is_default,
                        )
                        for conv, su in conversions
                    ],
                )
            )
        return FoodSearchResponse(
            items=items,
            total=total,
            limit=limit,
            offset=offset,
        )

    def get_food_detail(self, food_id: uuid.UUID) -> FoodDetailOut:
        food = self.repo.get_food_by_id(food_id)
        if food is None:
            raise NotFoundError("Food item not found.")
        summary = self._to_summary(food)
        source = self.repo.get_source(food.source_id)
        aliases = self.repo.get_aliases(food.id)
        return FoodDetailOut(
            **summary.model_dump(),
            edible_portion_pct=food.edible_portion_pct,
            aliases=[a.alias_name for a in aliases],
            source_reference=source.source_reference if source else "TKPI",
            is_verified=food.is_verified,
        )

    def get_food_nutrients(self, food_id: uuid.UUID) -> FoodNutrientsResponse:
        food = self.repo.get_food_by_id(food_id)
        if food is None:
            raise NotFoundError("Food item not found.")
        dv = self.repo.get_dataset_version(food.dataset_version_id)
        source = self.repo.get_source(food.source_id)
        rows = self.repo.get_nutrients_for_food(food.id)
        nutrients = [
            NutrientValueOut(
                nutrient_code=nd.code,
                nutrient_name=nd.name,
                unit=nd.unit,
                amount_per_100g=fn.amount_per_100g if fn else None,
                data_quality_flag=fn.data_quality_flag if fn else "unavailable",
                is_available=(fn is not None and fn.amount_per_100g is not None),
            )
            for nd, fn in rows
        ]
        return FoodNutrientsResponse(
            food_id=food.id,
            tkpi_code=food.tkpi_code,
            food_name_id=food.name_id,
            dataset_version_code=dv.code if dv else "unknown",
            source_reference=source.source_reference if source else "TKPI",
            nutrients=nutrients,
        )

    def create_custom_food(self, payload: CustomFoodCreateRequest) -> FoodDetailOut:
        from sqlalchemy import select

        dv = self.db.scalar(select(DatasetVersion).where(DatasetVersion.code == "USER-CUSTOM"))
        if dv is None:
            dv = DatasetVersion(
                code="USER-CUSTOM",
                name="Input Manual Pengguna",
                source_organization="Pengguna NutriBalance",
                license_note="Nilai gizi berasal dari input manual pengguna (belum terverifikasi TKPI).",
                is_official=False,
            )
            self.db.add(dv)
            self.db.flush()

        source = self.db.scalar(
            select(FoodCompositionSource).where(
                FoodCompositionSource.dataset_version_id == dv.id,
                FoodCompositionSource.external_code == "USER-CUSTOM",
            )
        )
        if source is None:
            source = FoodCompositionSource(
                dataset_version_id=dv.id,
                external_code="USER-CUSTOM",
                source_reference="Input Manual Pengguna (gizi kosong disimpan NULL)",
            )
            self.db.add(source)
            self.db.flush()

        cat = self.db.scalar(
            select(FoodCategory).where(FoodCategory.code == payload.category_code.strip().lower())
        )
        if cat is None:
            cat = self.db.scalar(select(FoodCategory).where(FoodCategory.code == "mixed_dishes"))
        if cat is None:
            cat = self.repo.list_categories()[0]

        price_per_100g = (
            round((payload.estimated_price_idr_per_serving / payload.serving_grams) * 100.0, 2)
            if payload.estimated_price_idr_per_serving is not None
            else None
        )

        food = Food(
            category_id=cat.id,
            source_id=source.id,
            dataset_version_id=dv.id,
            tkpi_code=f"USER-{uuid.uuid4().hex[:8].upper()}",
            name_id=payload.name_id.strip(),
            name_en=None,
            edible_portion_pct=100.0,
            allergen_tags_json=payload.allergen_tags,
            dietary_tags_json=["halal"],
            ingredient_data_complete=False,
            estimated_price_idr_per_100g=price_per_100g,
            typical_prep_minutes=15,
            is_verified=False,
        )
        self.db.add(food)
        self.db.flush()

        gram_unit = self.db.scalar(select(ServingUnit).where(ServingUnit.code == "gram"))
        chosen_unit = self.db.scalar(
            select(ServingUnit).where(ServingUnit.code == payload.serving_unit_code.strip().lower())
        )
        if chosen_unit is None:
            chosen_unit = self.db.scalar(select(ServingUnit).where(ServingUnit.code == "porsi"))

        if gram_unit is not None:
            self.db.add(
                FoodUnitConversion(
                    food_id=food.id,
                    serving_unit_id=gram_unit.id,
                    grams_per_unit=1.0,
                    is_default=chosen_unit is None,
                )
            )
        if chosen_unit is not None and (gram_unit is None or chosen_unit.id != gram_unit.id):
            self.db.add(
                FoodUnitConversion(
                    food_id=food.id,
                    serving_unit_id=chosen_unit.id,
                    grams_per_unit=round(payload.serving_grams, 2),
                    is_default=True,
                )
            )

        nutrient_values: dict[str, float | None] = {
            "energy_kcal": payload.energy_kcal_per_100g,
            "protein_g": payload.protein_g_per_100g,
            "carbs_g": payload.carbs_g_per_100g,
            "fat_g": payload.fat_g_per_100g,
            "fiber_g": payload.fiber_g_per_100g,
            "iron_mg": payload.iron_mg_per_100g,
            "vitamin_c_mg": payload.vitamin_c_mg_per_100g,
        }
        for nd in self.repo.list_nutrient_definitions():
            val = nutrient_values.get(nd.code)
            self.db.add(
                FoodNutrient(
                    food_id=food.id,
                    nutrient_id=nd.id,
                    amount_per_100g=val,
                    source_id=source.id,
                    dataset_version_id=dv.id,
                    data_quality_flag="user_reported" if val is not None else "unavailable",
                )
            )

        self.db.commit()
        return self.get_food_detail(food.id)
