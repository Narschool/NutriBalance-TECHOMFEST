from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.akg.schemas import AKGTargetResponse
from app.modules.akg.service import AKGService
from app.modules.profiles.schemas import ProfileResponse, ProfileUpdateRequest
from app.modules.profiles.service import ProfileService
from app.modules.users.models import User

router = APIRouter(prefix="/profile", tags=["Profile & AKG"])


@router.get("", response_model=ProfileResponse)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileResponse:
    return ProfileService(db).get_full_profile(current_user.id)


@router.put("", response_model=ProfileResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProfileResponse:
    return ProfileService(db).update_profile(current_user.id, payload)


@router.get("/akg", response_model=AKGTargetResponse)
def get_akg_targets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AKGTargetResponse:
    target = AKGService(db).get_or_calculate_current(current_user.id)
    return AKGTargetResponse.model_validate(target)


@router.post("/akg/recalculate", response_model=AKGTargetResponse)
def recalculate_akg_targets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AKGTargetResponse:
    target = AKGService(db).recalculate(current_user.id)
    return AKGTargetResponse.model_validate(target)
