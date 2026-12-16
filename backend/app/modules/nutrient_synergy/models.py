from __future__ import annotations

from sqlalchemy import Boolean, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.database.types import JSONType


class NutrientSynergyRule(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "nutrient_synergy_rules"

    rule_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    rule_version: Mapped[str] = mapped_column(String(32), nullable=False)
    primary_nutrient: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    enhancer_nutrient: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    explanation_id: Mapped[str] = mapped_column(Text, nullable=False)
    explanation_en: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_level: Mapped[str] = mapped_column(String(32), default="established", nullable=False)
    example_pairings_json: Mapped[list[dict]] = mapped_column(
        JSONType(), default=list, nullable=False
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class NutrientInhibitorRule(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "nutrient_inhibitor_rules"

    rule_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    rule_version: Mapped[str] = mapped_column(String(32), nullable=False)
    target_nutrient: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    inhibitor_code: Mapped[str] = mapped_column(String(64), nullable=False)
    explanation_id: Mapped[str] = mapped_column(Text, nullable=False)
    explanation_en: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_level: Mapped[str] = mapped_column(String(32), default="moderate", nullable=False)
    mitigation_tip: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
