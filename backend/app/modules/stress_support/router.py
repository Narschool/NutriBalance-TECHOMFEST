from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.session import get_db
from app.modules.stress_support.schemas import (
    BreathingSessionCreateRequest,
    BreathingSessionResponse,
    MoodCheckinCreateRequest,
    MoodCheckinResponse,
    MoodCheckinUpdateRequest,
    NourishQuestSummaryResponse,
)
from app.modules.stress_support.service import StressSupportService
from app.modules.users.models import User

router = APIRouter(prefix="/stress", tags=["Stress Support"])


@router.post("/checkins", response_model=MoodCheckinResponse, status_code=201)
def create_mood_checkin(
    payload: MoodCheckinCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MoodCheckinResponse:
    return StressSupportService(db).create_checkin(current_user.id, payload)


@router.get("/checkins", response_model=list[MoodCheckinResponse])
def list_mood_checkins(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MoodCheckinResponse]:
    return StressSupportService(db).list_checkins(current_user.id, limit, offset)


@router.patch("/checkins/{checkin_id}", response_model=MoodCheckinResponse)
def update_mood_checkin(
    checkin_id: uuid.UUID,
    payload: MoodCheckinUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MoodCheckinResponse:
    return StressSupportService(db).update_checkin(current_user.id, checkin_id, payload)


@router.delete("/checkins/{checkin_id}")
def delete_mood_checkin(
    checkin_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    StressSupportService(db).delete_checkin(current_user.id, checkin_id)
    return {"message": "Mood check-in deleted."}


@router.get("/recommendations")
def get_stress_recommendations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return StressSupportService(db).get_latest_recommendations(current_user.id)


@router.post("/breathing-sessions", response_model=BreathingSessionResponse, status_code=201)
def create_breathing_session(
    payload: BreathingSessionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BreathingSessionResponse:
    return StressSupportService(db).log_breathing_session(current_user.id, payload)


@router.get("/quests", response_model=NourishQuestSummaryResponse)
def get_nourish_quests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NourishQuestSummaryResponse:
    return StressSupportService(db).get_quest_summary(current_user.id)


@router.post("/quests/{quest_code}/complete", response_model=NourishQuestSummaryResponse)
def complete_nourish_quest(
    quest_code: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NourishQuestSummaryResponse:
    return StressSupportService(db).complete_quest(current_user.id, quest_code)
