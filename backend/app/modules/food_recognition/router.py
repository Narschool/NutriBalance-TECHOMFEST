from __future__ import annotations

import importlib.util
import uuid
from email.parser import BytesParser
from email.policy import default as email_default_policy

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError
from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.auth.schemas import MessageResponse
from app.modules.food_journal.schemas import MealResponse
from app.modules.food_recognition.schemas import (
    FoodScanResponse,
    ScanConfirmRequest,
    ScanItemAddRequest,
    ScanItemPatchRequest,
    SignedImageUrlResponse,
)
from app.modules.food_recognition.service import FoodRecognitionService
from app.modules.users.models import User

router = APIRouter(prefix="/food-scans", tags=["Food Recognition AI"])

_HAS_MULTIPART = (
    importlib.util.find_spec("multipart") is not None
    or importlib.util.find_spec("python_multipart") is not None
)


async def _parse_upload_request(request: Request) -> tuple[bytes, str, bool, str | None]:
    content_type = request.headers.get("content-type", "")
    if "multipart/form-data" not in content_type.lower():
        raise BadRequestError("Content-Type must be multipart/form-data.")

    if _HAS_MULTIPART:
        form = await request.form()
        upload = form.get("file") or form.get("image")
        if upload is None or not hasattr(upload, "read"):
            raise BadRequestError("Image file field ('file' or 'image') is required.")
        raw_bytes = await upload.read()
        meal_type = str(form.get("meal_type") or "lunch")
        auto_analyze = str(form.get("auto_analyze") or "true").lower() != "false"
        idempotency_key = form.get("idempotency_key")
        return raw_bytes, meal_type, auto_analyze, str(idempotency_key) if idempotency_key else None

    # Stdlib RFC 7578 multipart fallback when python-multipart is absent
    body = await request.body()
    raw_mime = (
        f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin-1") + body
    )
    msg = BytesParser(policy=email_default_policy).parsebytes(raw_mime)
    if not msg.is_multipart():
        raise BadRequestError("Malformed multipart/form-data payload.")

    file_bytes: bytes | None = None
    meal_type = "lunch"
    auto_analyze = True
    idempotency_key: str | None = None

    for part in msg.iter_parts():
        name = part.get_param("name", header="Content-Disposition")
        payload = part.get_payload(decode=True) or b""
        if name in {"file", "image"}:
            file_bytes = payload
        elif name == "meal_type":
            meal_type = payload.decode("utf-8", errors="ignore").strip() or "lunch"
        elif name == "auto_analyze":
            auto_analyze = payload.decode("utf-8", errors="ignore").strip().lower() != "false"
        elif name == "idempotency_key":
            val = payload.decode("utf-8", errors="ignore").strip()
            idempotency_key = val or None

    if file_bytes is None:
        raise BadRequestError("Image file field ('file' or 'image') is required.")
    return file_bytes, meal_type, auto_analyze, idempotency_key


@router.post(
    "",
    response_model=FoodScanResponse,
    status_code=201,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["file"],
                        "properties": {
                            "file": {"type": "string", "format": "binary"},
                            "meal_type": {
                                "type": "string",
                                "enum": ["breakfast", "lunch", "dinner", "snack"],
                                "default": "lunch",
                            },
                            "auto_analyze": {"type": "boolean", "default": True},
                            "idempotency_key": {"type": "string"},
                        },
                    }
                }
            },
        }
    },
)
async def upload_food_scan(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoodScanResponse:
    raw_bytes, meal_type, auto_analyze, idempotency_key = await _parse_upload_request(request)
    return FoodRecognitionService(db).create_scan_from_upload(
        user_id=current_user.id,
        raw_bytes=raw_bytes,
        meal_type=meal_type,
        auto_analyze=auto_analyze,
        idempotency_key=idempotency_key,
    )


@router.get("/{scan_id}", response_model=FoodScanResponse)
def get_food_scan(
    scan_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoodScanResponse:
    return FoodRecognitionService(db).get_scan(current_user.id, scan_id)


@router.get("/{scan_id}/image-url", response_model=SignedImageUrlResponse)
def get_scan_image_url(
    scan_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SignedImageUrlResponse:
    return FoodRecognitionService(db).get_signed_image_url(current_user.id, scan_id)


@router.get("/{scan_id}/image")
def download_private_scan_image(
    scan_id: uuid.UUID,
    expires: int = Query(...),
    sig: str = Query(..., min_length=16, max_length=128),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    data, content_type = FoodRecognitionService(db).get_private_image_bytes(
        current_user.id, scan_id, expires, sig
    )
    return Response(
        content=data,
        media_type=content_type,
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/{scan_id}/analyze", response_model=FoodScanResponse)
def analyze_food_scan(
    scan_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoodScanResponse:
    return FoodRecognitionService(db).trigger_analysis(current_user.id, scan_id)


@router.post("/{scan_id}/items", response_model=FoodScanResponse, status_code=201)
def add_detected_item(
    scan_id: uuid.UUID,
    payload: ScanItemAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoodScanResponse:
    return FoodRecognitionService(db).add_detected_item(current_user.id, scan_id, payload)


@router.patch("/{scan_id}/items/{item_id}", response_model=FoodScanResponse)
def update_detected_item(
    scan_id: uuid.UUID,
    item_id: uuid.UUID,
    payload: ScanItemPatchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoodScanResponse:
    return FoodRecognitionService(db).patch_detected_item(
        current_user.id, scan_id, item_id, payload
    )


@router.post("/{scan_id}/confirm", response_model=MealResponse, status_code=201)
def confirm_food_scan(
    scan_id: uuid.UUID,
    payload: ScanConfirmRequest = ScanConfirmRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MealResponse:
    return FoodRecognitionService(db).confirm_scan_to_meal(current_user.id, scan_id, payload)


@router.delete("/{scan_id}", response_model=MessageResponse)
def delete_food_scan(
    scan_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    FoodRecognitionService(db).delete_scan(current_user.id, scan_id)
    return MessageResponse(message="Food scan and private image deleted.")
