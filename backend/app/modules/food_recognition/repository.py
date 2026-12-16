from __future__ import annotations

import uuid

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.modules.food_recognition.models import (
    DetectedFoodItem,
    DetectedIngredient,
    FoodScan,
    RecognitionFeedback,
    ScanImage,
    ScanResult,
)


class FoodRecognitionRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_scan(self, scan_id: uuid.UUID, user_id: uuid.UUID) -> FoodScan | None:
        return self.db.scalar(
            select(FoodScan).where(FoodScan.id == scan_id, FoodScan.user_id == user_id)
        )

    def get_scan_by_id_internal(self, scan_id: uuid.UUID) -> FoodScan | None:
        return self.db.scalar(select(FoodScan).where(FoodScan.id == scan_id))

    def get_scan_by_idempotency(
        self, user_id: uuid.UUID, idempotency_key: str
    ) -> FoodScan | None:
        return self.db.scalar(
            select(FoodScan).where(
                FoodScan.user_id == user_id,
                FoodScan.idempotency_key == idempotency_key,
            )
        )

    def get_scan_image(self, scan_id: uuid.UUID) -> ScanImage | None:
        return self.db.scalar(select(ScanImage).where(ScanImage.scan_id == scan_id))

    def get_scan_result(self, scan_id: uuid.UUID) -> ScanResult | None:
        return self.db.scalar(select(ScanResult).where(ScanResult.scan_id == scan_id))

    def list_detected_items(self, scan_id: uuid.UUID) -> list[DetectedFoodItem]:
        return list(
            self.db.scalars(
                select(DetectedFoodItem)
                .where(DetectedFoodItem.scan_id == scan_id)
                .order_by(DetectedFoodItem.created_at.asc())
            ).all()
        )

    def get_detected_item(
        self, scan_id: uuid.UUID, item_id: uuid.UUID
    ) -> DetectedFoodItem | None:
        return self.db.scalar(
            select(DetectedFoodItem).where(
                DetectedFoodItem.id == item_id,
                DetectedFoodItem.scan_id == scan_id,
            )
        )

    def list_ingredients(self, detected_item_id: uuid.UUID) -> list[DetectedIngredient]:
        return list(
            self.db.scalars(
                select(DetectedIngredient).where(
                    DetectedIngredient.detected_item_id == detected_item_id
                )
            ).all()
        )

    def clear_previous_results(self, scan_id: uuid.UUID) -> None:
        self.db.execute(delete(DetectedFoodItem).where(DetectedFoodItem.scan_id == scan_id))
        self.db.execute(delete(ScanResult).where(ScanResult.scan_id == scan_id))
        self.db.flush()

    def add_feedback(
        self,
        scan_id: uuid.UUID,
        user_id: uuid.UUID,
        detected_item_id: uuid.UUID | None,
        feedback_type: str,
        notes: str | None = None,
    ) -> RecognitionFeedback:
        fb = RecognitionFeedback(
            scan_id=scan_id,
            user_id=user_id,
            detected_item_id=detected_item_id,
            feedback_type=feedback_type,
            notes=notes,
        )
        self.db.add(fb)
        self.db.flush()
        return fb
