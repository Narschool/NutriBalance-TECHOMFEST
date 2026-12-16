from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.ai.pipelines.food_recognition import best_auto_match, match_food_name_to_tkpi
from app.ai.providers.base import AIProviderError
from app.ai.providers.factory import get_vision_provider
from app.core.config import get_settings
from app.core.exceptions import (
    AuthorizationError,
    BadRequestError,
    ConflictError,
    NotFoundError,
)
from app.core.security import verify_signed_object_signature
from app.modules.auth.repository import AuthRepository
from app.modules.food_catalog.repository import FoodCatalogRepository
from app.modules.food_journal.repository import FoodJournalRepository
from app.modules.food_journal.schemas import MealCreateRequest, MealItemInput, MealResponse
from app.modules.food_journal.service import FoodJournalService
from app.modules.food_recognition.models import (
    DetectedFoodItem,
    DetectedIngredient,
    FoodScan,
    ScanImage,
    ScanResult,
)
from app.modules.food_recognition.repository import FoodRecognitionRepository
from app.modules.food_recognition.schemas import (
    DetectedFoodItemOut,
    DetectedIngredientOut,
    FoodScanResponse,
    ScanConfirmRequest,
    ScanItemAddRequest,
    ScanItemPatchRequest,
    SignedImageUrlResponse,
)
from app.modules.nutrition.engine import PortionNutrientInput, aggregate_nutrition_items
from app.storage.image_sanitizer import generate_private_object_key, sanitize_uploaded_image
from app.storage.malware import NoOpMalwareScanner
from app.storage.s3 import get_storage_provider
from app.tasks.celery_app import dispatch_task
from app.tasks.jobs import analyze_food_scan_task


class FoodRecognitionService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = FoodRecognitionRepository(db)
        self.catalog = FoodCatalogRepository(db)
        self.journal_repo = FoodJournalRepository(db)
        self.auth_repo = AuthRepository(db)
        self.settings = get_settings()
        self.storage = get_storage_provider()
        self.malware_scanner = NoOpMalwareScanner()

    def _compute_preliminary_nutrition(self, items: list[DetectedFoodItem]) -> dict | None:
        inputs: list[PortionNutrientInput] = []
        for item in items:
            if not item.is_selected:
                continue
            food_id = item.user_corrected_food_id or item.matched_food_id
            grams = item.user_corrected_grams or item.estimated_portion_grams
            if food_id is None or grams <= 0:
                continue
            food = self.catalog.get_food_by_id(food_id)
            if food is None:
                continue
            rows = self.catalog.get_nutrients_for_food(food.id)
            per_100g = {nd.code: (fn.amount_per_100g if fn else None) for nd, fn in rows}
            inputs.append(
                PortionNutrientInput(
                    food_name=food.name_id,
                    portion_grams=grams,
                    nutrients_per_100g=per_100g,
                )
            )
        if not inputs:
            return None
        codes = [nd.code for nd in self.catalog.list_nutrient_definitions()]
        agg = aggregate_nutrition_items(inputs, codes)
        nutrient_sources: dict[str, list[str]] = {}
        for item_in in inputs:
            for code, amount in item_in.nutrients_per_100g.items():
                if amount is not None and amount > 0:
                    nutrient_sources.setdefault(code, []).append(item_in.food_name)
        return {
            "calculation_version": agg.calculation_version,
            "totals": agg.totals,
            "missing_nutrients": agg.missing_nutrients,
            "completeness_ratio": agg.completeness_ratio,
            "sources": nutrient_sources,
            "is_preliminary_estimate": True,
        }

    def _to_response(self, scan: FoodScan) -> FoodScanResponse:
        result = self.repo.get_scan_result(scan.id)
        items = self.repo.list_detected_items(scan.id)
        item_outs: list[DetectedFoodItemOut] = []
        for item in items:
            ings = self.repo.list_ingredients(item.id)
            effective_food_id = item.user_corrected_food_id or item.matched_food_id
            effective_grams = item.user_corrected_grams or item.estimated_portion_grams
            item_outs.append(
                DetectedFoodItemOut(
                    id=item.id,
                    detected_name=item.detected_name,
                    effective_food_id=effective_food_id,
                    matched_food_id=item.matched_food_id,
                    user_corrected_food_id=item.user_corrected_food_id,
                    candidate_matches=list(item.candidate_matches_json or []),
                    identification_confidence=item.identification_confidence,
                    estimated_portion_grams=item.estimated_portion_grams,
                    user_corrected_grams=item.user_corrected_grams,
                    effective_portion_grams=effective_grams,
                    portion_uncertainty=item.portion_uncertainty,
                    needs_user_confirmation=item.needs_user_confirmation,
                    is_selected=item.is_selected,
                    ingredients=[
                        DetectedIngredientOut(
                            id=ing.id,
                            ingredient_name=ing.ingredient_name,
                            matched_food_id=ing.matched_food_id,
                            confidence=ing.confidence,
                            estimated_grams=ing.estimated_grams,
                        )
                        for ing in ings
                    ],
                )
            )

        preliminary = self._compute_preliminary_nutrition(items) if items else None
        return FoodScanResponse(
            scan_id=scan.id,
            status=scan.status,
            meal_type=scan.meal_type,
            provider_name=scan.provider_name,
            model_version=scan.model_version,
            failure_reason=scan.failure_reason,
            requires_review=result.requires_review if result else True,
            overall_confidence=result.overall_confidence if result else None,
            warnings=list(result.warnings_json or []) if result else [],
            preliminary_nutrition=preliminary,
            detected_items=item_outs,
            confirmed_meal_id=scan.confirmed_meal_id,
            submitted_at=scan.submitted_at,
            completed_at=scan.completed_at,
            confirmed_at=scan.confirmed_at,
        )

    def create_scan_from_upload(
        self,
        user_id: uuid.UUID,
        raw_bytes: bytes,
        meal_type: str = "lunch",
        auto_analyze: bool = True,
        idempotency_key: str | None = None,
    ) -> FoodScanResponse:
        if meal_type not in {"breakfast", "lunch", "dinner", "snack"}:
            raise BadRequestError("Invalid meal_type. Allowed: breakfast, lunch, dinner, snack.")

        if idempotency_key:
            existing = self.repo.get_scan_by_idempotency(user_id, idempotency_key)
            if existing is not None:
                return self._to_response(existing)

        sanitized = sanitize_uploaded_image(raw_bytes)
        if not self.malware_scanner.scan_bytes(sanitized.clean_bytes):
            raise BadRequestError("Uploaded image failed security inspection.")

        object_key = generate_private_object_key(user_id, sanitized.extension)
        self.storage.put_bytes(object_key, sanitized.clean_bytes, sanitized.content_type)

        scan = FoodScan(
            user_id=user_id,
            status="queued" if auto_analyze else "uploaded",
            meal_type=meal_type,
            idempotency_key=idempotency_key,
        )
        self.db.add(scan)
        self.db.flush()

        retention_until = datetime.now(UTC) + timedelta(
            days=self.settings.IMAGE_RETENTION_DAYS
        )
        self.db.add(
            ScanImage(
                scan_id=scan.id,
                user_id=user_id,
                object_key=object_key,
                content_type=sanitized.content_type,
                size_bytes=len(sanitized.clean_bytes),
                width_px=sanitized.width,
                height_px=sanitized.height,
                sha256_hash=sanitized.sha256_hash,
                retention_until=retention_until,
            )
        )
        self.auth_repo.add_audit_log(
            action="food_scan.upload",
            resource_type="food_scan",
            resource_id=str(scan.id),
            user_id=user_id,
            status="success",
        )
        self.db.commit()

        if auto_analyze:
            self.trigger_analysis(user_id, scan.id)
            self.db.refresh(scan)

        return self._to_response(scan)

    def trigger_analysis(self, user_id: uuid.UUID, scan_id: uuid.UUID) -> FoodScanResponse:
        scan = self.repo.get_scan(scan_id, user_id)
        if scan is None:
            raise NotFoundError("Food scan not found.")
        if scan.status == "confirmed":
            raise ConflictError("Confirmed scan cannot be re-analyzed.")

        scan.status = "queued"
        scan.failure_reason = None
        self.db.commit()

        if self.settings.CELERY_TASK_ALWAYS_EAGER:
            self.execute_analysis_job(scan.id)
        else:
            dispatch_task(analyze_food_scan_task, str(scan.id))

        self.db.refresh(scan)
        return self._to_response(scan)

    def execute_analysis_job(self, scan_id: uuid.UUID) -> dict:
        scan = self.repo.get_scan_by_id_internal(scan_id)
        if scan is None:
            return {"status": "missing"}
        if scan.status == "confirmed":
            return {"status": "already_confirmed"}

        image_rec = self.repo.get_scan_image(scan.id)
        if image_rec is None or image_rec.is_deleted:
            scan.status = "failed"
            scan.failure_reason = "IMAGE_MISSING"
            self.db.commit()
            return {"status": "failed", "reason": "IMAGE_MISSING"}

        scan.status = "processing"
        provider = get_vision_provider()
        scan.provider_name = provider.provider_name
        scan.model_version = provider.model_version
        # Release DB write lock before long-running Vision AI network/inference call.
        self.db.commit()

        try:
            image_bytes = self.storage.get_bytes(image_rec.object_key)
            raw_output = provider.recognize_food(image_bytes, image_rec.content_type)
        except AIProviderError as exc:
            scan.status = "failed"
            scan.failure_reason = exc.code
            scan.completed_at = datetime.now(UTC)
            self.repo.clear_previous_results(scan.id)
            self.db.add(
                ScanResult(
                    scan_id=scan.id,
                    overall_confidence=0.0,
                    requires_review=True,
                    summary_json={"provider_error": exc.code},
                    warnings_json=[exc.message],
                )
            )
            self.db.commit()
            return {"status": "failed", "reason": exc.code}
        except Exception:
            scan.status = "failed"
            scan.failure_reason = "PROCESSING_ERROR"
            self.db.commit()
            return {"status": "failed", "reason": "PROCESSING_ERROR"}

        self.repo.clear_previous_results(scan.id)

        if raw_output.status in {"image_too_blurry", "no_food_detected", "unsupported_food"}:
            scan.status = "failed" if raw_output.status != "unsupported_food" else "needs_review"
            scan.failure_reason = raw_output.status.upper()
            scan.completed_at = datetime.now(UTC)
            self.db.add(
                ScanResult(
                    scan_id=scan.id,
                    overall_confidence=raw_output.overall_confidence,
                    requires_review=True,
                    summary_json={"provider_status": raw_output.status},
                    warnings_json=raw_output.warnings,
                )
            )
            self.db.commit()
            return {"status": scan.status, "reason": scan.failure_reason}

        warnings = list(raw_output.warnings)
        # Normalisasi peringatan provider ke Bahasa Indonesia bila masih berbahasa Inggris.
        warnings = [
            (
                "Foto tampak buram atau terlalu gelap untuk mengenali makanan dengan yakin. "
                "Silakan ambil foto ulang atau catat makanan secara manual."
                if "blurry" in w.lower() or "uniform" in w.lower()
                else "Estimasi porsi dari foto bersifat perkiraan. Periksa dan sesuaikan gram sebelum mengonfirmasi."
                if "portion" in w.lower() and "approximate" in w.lower()
                else w
            )
            for w in warnings
        ]
        unmatched_count = 0
        unmatched_names: list[str] = []
        for det in raw_output.detected_items:
            candidates = match_food_name_to_tkpi(self.db, det.food_name, top_k=3)
            auto = best_auto_match(candidates)
            matched_id = uuid.UUID(auto["food_id"]) if auto else None
            if matched_id is None:
                unmatched_count += 1
                unmatched_names.append(det.food_name)

            det_row = DetectedFoodItem(
                scan_id=scan.id,
                detected_name=det.food_name,
                matched_food_id=matched_id,
                candidate_matches_json=candidates,
                identification_confidence=det.confidence,
                estimated_portion_grams=det.estimated_portion_grams,
                portion_uncertainty=det.portion_uncertainty,
                needs_user_confirmation=True,
                is_selected=True,
            )
            self.db.add(det_row)
            self.db.flush()

            for ing in det.ingredients:
                ing_cands = match_food_name_to_tkpi(self.db, ing.ingredient_name, top_k=1)
                ing_auto = best_auto_match(ing_cands)
                ing_food_id = uuid.UUID(ing_auto["food_id"]) if ing_auto else None
                self.db.add(
                    DetectedIngredient(
                        detected_item_id=det_row.id,
                        ingredient_name=ing.ingredient_name,
                        matched_food_id=ing_food_id,
                        confidence=ing.confidence,
                        estimated_grams=ing.estimated_grams,
                    )
                )

        if unmatched_count > 0:
            detail = ", ".join(unmatched_names[:4])
            warnings.append(
                f"{unmatched_count} makanan terdeteksi ({detail}) belum memiliki padanan TKPI 2020 "
                "yang yakin. Nama deteksi asli tetap ditampilkan — silakan pilih padanan TKPI "
                "yang tepat melalui Edit atau Tambahkan Bahan."
            )

        scan.status = "needs_review" if unmatched_count > 0 else "completed"
        scan.completed_at = datetime.now(UTC)
        self.db.add(
            ScanResult(
                scan_id=scan.id,
                overall_confidence=raw_output.overall_confidence,
                requires_review=True,
                summary_json={"detected_count": len(raw_output.detected_items)},
                warnings_json=warnings,
            )
        )
        self.db.commit()
        return {"status": scan.status, "detected_count": len(raw_output.detected_items)}

    def get_scan(self, user_id: uuid.UUID, scan_id: uuid.UUID) -> FoodScanResponse:
        scan = self.repo.get_scan(scan_id, user_id)
        if scan is None:
            raise NotFoundError("Food scan not found.")
        return self._to_response(scan)

    def patch_detected_item(
        self,
        user_id: uuid.UUID,
        scan_id: uuid.UUID,
        item_id: uuid.UUID,
        payload: ScanItemPatchRequest,
    ) -> FoodScanResponse:
        scan = self.repo.get_scan(scan_id, user_id)
        if scan is None:
            raise NotFoundError("Food scan not found.")
        if scan.status == "confirmed":
            raise ConflictError("Confirmed scan items can no longer be edited here; edit the meal.")

        item = self.repo.get_detected_item(scan_id, item_id)
        if item is None:
            raise NotFoundError("Detected food item not found.")

        feedback_type = "accepted"
        if payload.matched_food_id is not None:
            food = self.catalog.get_food_by_id(payload.matched_food_id)
            if food is None:
                raise NotFoundError("Selected food_id does not exist in catalog.")
            item.user_corrected_food_id = payload.matched_food_id
            feedback_type = "corrected_food"
        if payload.corrected_grams is not None:
            item.user_corrected_grams = round(payload.corrected_grams, 2)
            feedback_type = "corrected_portion"
        if payload.is_selected is not None:
            item.is_selected = payload.is_selected
            if not payload.is_selected:
                feedback_type = "rejected"

        item.needs_user_confirmation = False
        self.repo.add_feedback(
            scan_id=scan.id,
            user_id=user_id,
            detected_item_id=item.id,
            feedback_type=feedback_type,
            notes=payload.notes,
        )
        self.db.commit()
        return self._to_response(scan)

    def add_detected_item(
        self,
        user_id: uuid.UUID,
        scan_id: uuid.UUID,
        payload: ScanItemAddRequest,
    ) -> FoodScanResponse:
        scan = self.repo.get_scan(scan_id, user_id)
        if scan is None:
            raise NotFoundError("Food scan not found.")
        if scan.status == "confirmed":
            raise ConflictError("Confirmed scan items can no longer be edited here; edit the meal.")

        food = self.catalog.get_food_by_id(payload.food_id)
        if food is None:
            raise NotFoundError("Selected food_id does not exist in catalog.")

        det_row = DetectedFoodItem(
            scan_id=scan.id,
            detected_name=food.name_id,
            matched_food_id=food.id,
            user_corrected_food_id=food.id,
            candidate_matches_json=[
                {
                    "food_id": str(food.id),
                    "tkpi_code": food.tkpi_code,
                    "name_id": food.name_id,
                    "match_score": 1.0,
                }
            ],
            identification_confidence=1.0,
            estimated_portion_grams=round(payload.portion_grams, 2),
            user_corrected_grams=round(payload.portion_grams, 2),
            portion_uncertainty="low",
            needs_user_confirmation=False,
            is_selected=True,
        )
        self.db.add(det_row)
        self.db.flush()
        self.repo.add_feedback(
            scan_id=scan.id,
            user_id=user_id,
            detected_item_id=det_row.id,
            feedback_type="added_item",
            notes=f"Added {food.name_id} ({round(payload.portion_grams, 2)} g)",
        )
        self.db.commit()
        return self._to_response(scan)

    def confirm_scan_to_meal(
        self,
        user_id: uuid.UUID,
        scan_id: uuid.UUID,
        payload: ScanConfirmRequest,
    ) -> MealResponse:
        scan = self.repo.get_scan(scan_id, user_id)
        if scan is None:
            raise NotFoundError("Food scan not found.")

        # Idempotent check: prevent duplicate entries from repeated scan confirmations
        existing_meal = self.journal_repo.get_meal_by_scan(scan.id, user_id)
        if existing_meal is not None:
            return FoodJournalService(self.db).get_meal(user_id, existing_meal.id)

        if scan.status == "confirmed" and scan.confirmed_meal_id is not None:
            return FoodJournalService(self.db).get_meal(user_id, scan.confirmed_meal_id)

        items = self.repo.list_detected_items(scan.id)
        selected_inputs: list[MealItemInput] = []
        for item in items:
            if not item.is_selected:
                continue
            food_id = item.user_corrected_food_id or item.matched_food_id
            grams = item.user_corrected_grams or item.estimated_portion_grams
            if food_id is None:
                raise BadRequestError(
                    f"Detected item '{item.detected_name}' requires a TKPI food match before confirming."
                )
            selected_inputs.append(
                MealItemInput(
                    food_id=food_id,
                    portion_grams=grams,
                    portion_uncertainty=item.portion_uncertainty,
                )
            )

        if not selected_inputs:
            raise BadRequestError("Select at least one matched food item to confirm.")

        meal_req = MealCreateRequest(
            meal_type=payload.meal_type or scan.meal_type,
            consumed_date=payload.consumed_date,
            consumed_at=payload.consumed_at,
            timezone=payload.timezone,
            title=payload.title or "AI-Assisted Meal Entry",
            notes=payload.notes,
            items=selected_inputs,
        )
        meal_resp = FoodJournalService(self.db).create_meal(
            user_id=user_id,
            payload=meal_req,
            entry_source="ai_scan",
            source_scan_id=scan.id,
        )
        scan.status = "confirmed"
        scan.confirmed_meal_id = meal_resp.id
        scan.confirmed_at = datetime.now(UTC)
        self.auth_repo.add_audit_log(
            action="food_scan.confirm",
            resource_type="meal",
            resource_id=str(meal_resp.id),
            user_id=user_id,
            status="success",
        )
        self.db.commit()
        return meal_resp

    def get_signed_image_url(
        self, user_id: uuid.UUID, scan_id: uuid.UUID
    ) -> SignedImageUrlResponse:
        scan = self.repo.get_scan(scan_id, user_id)
        if scan is None:
            raise NotFoundError("Food scan not found.")
        img = self.repo.get_scan_image(scan.id)
        if img is None or img.is_deleted:
            raise NotFoundError("Scan image not found.")
        ttl = self.settings.SIGNED_URL_EXPIRE_SECONDS
        signed = self.storage.generate_signed_url(
            img.object_key, str(scan.id), str(user_id), ttl
        )
        return SignedImageUrlResponse(
            scan_id=scan.id,
            signed_url=signed,
            expires_in_seconds=ttl,
        )

    def get_private_image_bytes(
        self,
        user_id: uuid.UUID,
        scan_id: uuid.UUID,
        expires: int,
        signature: str,
    ) -> tuple[bytes, str]:
        scan = self.repo.get_scan(scan_id, user_id)
        if scan is None:
            raise NotFoundError("Food scan not found.")
        img = self.repo.get_scan_image(scan.id)
        if img is None or img.is_deleted:
            raise NotFoundError("Scan image not found.")
        if not verify_signed_object_signature(
            img.object_key, str(user_id), str(scan.id), expires, signature
        ):
            raise AuthorizationError("Invalid or expired image access signature.")
        data = self.storage.get_bytes(img.object_key)
        return data, img.content_type

    def delete_scan(self, user_id: uuid.UUID, scan_id: uuid.UUID) -> None:
        scan = self.repo.get_scan(scan_id, user_id)
        if scan is None:
            raise NotFoundError("Food scan not found.")
        img = self.repo.get_scan_image(scan.id)
        if img is not None and not img.is_deleted:
            self.storage.delete_object(img.object_key)
            img.is_deleted = True
        self.db.delete(scan)
        self.auth_repo.add_audit_log(
            action="food_scan.delete",
            resource_type="food_scan",
            resource_id=str(scan_id),
            user_id=user_id,
            status="success",
        )
        self.db.commit()
