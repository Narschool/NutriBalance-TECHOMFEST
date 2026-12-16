from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import Boolean, Date, Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.database.types import GUID


class MealPlan(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Planned meals — NEVER automatically counted as consumed intake."""

    __tablename__ = "meal_plans"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    target_daily_budget: Mapped[float | None] = mapped_column(Float, nullable=True)
    currency: Mapped[str] = mapped_column(String(8), default="IDR", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)


class PlannedMeal(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "planned_meals"

    meal_plan_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("meal_plans.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    plan_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    meal_type: Mapped[str] = mapped_column(String(24), nullable=False)
    estimated_cost_idr: Mapped[float | None] = mapped_column(Float, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class PlannedMealItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "planned_meal_items"

    planned_meal_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("planned_meals.id", ondelete="CASCADE"), index=True, nullable=False
    )
    food_id: Mapped[uuid.UUID] = mapped_column(GUID(), ForeignKey("foods.id", ondelete="RESTRICT"), nullable=False)
    serving_unit_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("serving_units.id", ondelete="SET NULL"), nullable=True
    )
    quantity: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    portion_grams: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_cost_idr: Mapped[float | None] = mapped_column(Float, nullable=True)


class ShoppingList(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "shopping_lists"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    meal_plan_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("meal_plans.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="open", nullable=False)


class ShoppingListItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "shopping_list_items"

    shopping_list_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("shopping_lists.id", ondelete="CASCADE"), index=True, nullable=False
    )
    food_id: Mapped[uuid.UUID | None] = mapped_column(
        GUID(), ForeignKey("foods.id", ondelete="SET NULL"), nullable=True
    )
    item_name: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity_grams: Mapped[float] = mapped_column(Float, nullable=False)
    estimated_cost_idr: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_purchased: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
