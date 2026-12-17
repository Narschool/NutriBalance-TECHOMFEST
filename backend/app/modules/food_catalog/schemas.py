from __future__ import annotations

import uuid

from pydantic import BaseModel, ConfigDict, Field

from app.core.validators import StrictModel


class FoodCategoryOut(BaseModel):
    code: str
    name_id: str
    name_en: str


class ServingUnitConversionOut(BaseModel):
    serving_unit_id: uuid.UUID
    unit_code: str
    unit_name_id: str
    unit_name_en: str
    grams_per_unit: float
    is_default: bool


class NutrientValueOut(BaseModel):
    nutrient_code: str
    nutrient_name: str
    unit: str
    amount_per_100g: float | None
    data_quality_flag: str
    is_available: bool


class FoodSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    tkpi_code: str
    name_id: str
    name_en: str | None
    category_code: str
    category_name_id: str
    dataset_version_code: str
    allergen_tags: list[str]
    dietary_tags: list[str]
    ingredient_data_complete: bool
    estimated_price_idr_per_100g: float | None
    typical_prep_minutes: int | None
    energy_kcal_per_100g: float | None = None
    protein_g_per_100g: float | None = None
    carbs_g_per_100g: float | None = None
    fat_g_per_100g: float | None = None
    fiber_g_per_100g: float | None = None
    serving_units: list[ServingUnitConversionOut] = Field(default_factory=list)


class FoodDetailOut(FoodSummaryOut):
    edible_portion_pct: float | None
    aliases: list[str]
    source_reference: str
    is_verified: bool


class FoodNutrientsResponse(BaseModel):
    food_id: uuid.UUID
    tkpi_code: str
    food_name_id: str
    dataset_version_code: str
    source_reference: str
    basis: str = "per_100g"
    nutrients: list[NutrientValueOut]


class FoodSearchResponse(BaseModel):
    items: list[FoodSummaryOut]
    total: int
    limit: int
    offset: int


class CustomFoodCreateRequest(StrictModel):
    name_id: str = Field(min_length=2, max_length=120)
    category_code: str = Field(default="mixed_dishes", max_length=64)
    serving_unit_code: str = Field(default="porsi", max_length=64)
    serving_grams: float = Field(default=100.0, gt=0, le=3000)
    energy_kcal_per_100g: float | None = Field(default=None, ge=0, le=950)
    protein_g_per_100g: float | None = Field(default=None, ge=0, le=100)
    carbs_g_per_100g: float | None = Field(default=None, ge=0, le=100)
    fat_g_per_100g: float | None = Field(default=None, ge=0, le=100)
    fiber_g_per_100g: float | None = Field(default=None, ge=0, le=100)
    iron_mg_per_100g: float | None = Field(default=None, ge=0, le=100)
    vitamin_c_mg_per_100g: float | None = Field(default=None, ge=0, le=1000)
    estimated_price_idr_per_serving: float | None = Field(default=None, ge=0, le=500000)
    allergen_tags: list[str] = Field(default_factory=list, max_length=10)
