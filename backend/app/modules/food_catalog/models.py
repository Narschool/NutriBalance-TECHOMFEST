from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.database.types import GUID, JSONType


class DatasetVersion(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "dataset_versions"

    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    source_organization: Mapped[str] = mapped_column(String(160), nullable=False)
    license_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_official: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class FoodCompositionSource(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_composition_sources"

    dataset_version_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("dataset_versions.id", ondelete="CASCADE"), index=True, nullable=False
    )
    external_code: Mapped[str] = mapped_column(String(64), nullable=False)
    source_reference: Mapped[str] = mapped_column(String(255), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class FoodCategory(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_categories"

    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name_id: Mapped[str] = mapped_column(String(120), nullable=False)
    name_en: Mapped[str] = mapped_column(String(120), nullable=False)


class Food(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "foods"

    category_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("food_categories.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    source_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("food_composition_sources.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    dataset_version_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("dataset_versions.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    tkpi_code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name_id: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    name_en: Mapped[str | None] = mapped_column(String(160), nullable=True)
    edible_portion_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    allergen_tags_json: Mapped[list[str]] = mapped_column(JSONType(), default=list, nullable=False)
    dietary_tags_json: Mapped[list[str]] = mapped_column(JSONType(), default=list, nullable=False)
    ingredient_data_complete: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    estimated_price_idr_per_100g: Mapped[float | None] = mapped_column(Float, nullable=True)
    typical_prep_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class FoodAlias(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_aliases"

    food_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="CASCADE"), index=True, nullable=False
    )
    alias_name: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    language: Mapped[str] = mapped_column(String(16), default="id", nullable=False)


class NutrientDefinition(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "nutrient_definitions"

    code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    unit: Mapped[str] = mapped_column(String(24), nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class FoodNutrient(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Per-100g composition; amount_per_100g MUST remain NULL when unavailable (never 0)."""

    __tablename__ = "food_nutrients"
    __table_args__ = (UniqueConstraint("food_id", "nutrient_id", name="uq_food_nutrient"),)

    food_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="CASCADE"), index=True, nullable=False
    )
    nutrient_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("nutrient_definitions.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    amount_per_100g: Mapped[float | None] = mapped_column(Float, nullable=True)
    source_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("food_composition_sources.id", ondelete="RESTRICT"),
        nullable=False,
    )
    dataset_version_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("dataset_versions.id", ondelete="RESTRICT"), nullable=False
    )
    data_quality_flag: Mapped[str] = mapped_column(
        String(24), default="measured", nullable=False
    )


class ServingUnit(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "serving_units"

    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name_id: Mapped[str] = mapped_column(String(80), nullable=False)
    name_en: Mapped[str] = mapped_column(String(80), nullable=False)


class FoodUnitConversion(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "food_unit_conversions"
    __table_args__ = (
        UniqueConstraint("food_id", "serving_unit_id", name="uq_food_serving_unit"),
    )

    food_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="CASCADE"), index=True, nullable=False
    )
    serving_unit_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("serving_units.id", ondelete="RESTRICT"), nullable=False
    )
    grams_per_unit: Mapped[float] = mapped_column(Float, nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
