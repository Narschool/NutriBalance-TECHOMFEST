from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.modules.akg.models import AKGTarget
from app.modules.auth.models import AuditLog, UserConsent
from app.modules.auth.repository import AuthRepository
from app.modules.food_journal.models import Meal
from app.modules.food_recognition.models import FoodScan, ScanImage
from app.modules.meal_planner.models import MealPlan
from app.modules.profiles.repository import ProfileRepository
from app.modules.stress_support.models import BreathingSession, MoodCheckin
from app.modules.users.models import User
from app.storage.s3 import get_storage_provider


def export_user_data(db: Session, user_id: uuid.UUID) -> dict:
    """UU PDP (UU No. 27/2022) data portability export scoped strictly to user_id."""
    user = db.scalar(select(User).where(User.id == user_id))
    if user is None:
        return {}

    profile_repo = ProfileRepository(db)
    profile = profile_repo.get_or_create_profile(user_id)
    anthros = profile_repo.list_anthropometrics(user_id, limit=200)
    allergies = profile_repo.list_allergies(user_id)
    prefs = profile_repo.list_preferences(user_id)
    consents = list(db.scalars(select(UserConsent).where(UserConsent.user_id == user_id)).all())
    akg = list(db.scalars(select(AKGTarget).where(AKGTarget.user_id == user_id)).all())
    meals = list(
        db.scalars(
            select(Meal).where(Meal.user_id == user_id, Meal.is_deleted.is_(False))
        ).all()
    )
    plans = list(db.scalars(select(MealPlan).where(MealPlan.user_id == user_id)).all())
    checkins = list(db.scalars(select(MoodCheckin).where(MoodCheckin.user_id == user_id)).all())
    breathing = list(
        db.scalars(select(BreathingSession).where(BreathingSession.user_id == user_id)).all()
    )

    return {
        "exported_at": datetime.now(UTC).isoformat(),
        "law_reference": "UU No. 27 Tahun 2022 (Pelindungan Data Pribadi)",
        "account": {
            "id": str(user.id),
            "email": user.email,
            "full_name": user.full_name,
            "status": user.status,
            "created_at": user.created_at.isoformat(),
        },
        "consents": [
            {
                "consent_type": c.consent_type,
                "policy_version": c.policy_version,
                "granted": c.granted,
                "granted_at": c.granted_at.isoformat(),
            }
            for c in consents
        ],
        "profile": {
            "age_years": profile.age_years,
            "biological_sex": profile.biological_sex,
            "activity_level": profile.activity_level,
            "timezone": profile.timezone,
            "allergies": [a.allergen_name for a in allergies],
            "dietary_preferences": [p.preference_code for p in prefs],
            "anthropometric_records": [
                {
                    "weight_kg": a.weight_kg,
                    "height_cm": a.height_cm,
                    "recorded_at": a.recorded_at.isoformat(),
                }
                for a in anthros
            ],
        },
        "akg_targets": [
            {
                "akg_version": t.akg_version,
                "targets": t.targets_json,
                "calculated_at": t.calculated_at.isoformat(),
            }
            for t in akg
        ],
        "meals": [
            {
                "id": str(m.id),
                "meal_type": m.meal_type,
                "consumed_date": m.consumed_date.isoformat(),
                "entry_source": m.entry_source,
                "title": m.title,
            }
            for m in meals
        ],
        "meal_plans": [
            {
                "id": str(p.id),
                "title": p.title,
                "start_date": p.start_date.isoformat(),
                "end_date": p.end_date.isoformat(),
            }
            for p in plans
        ],
        "wellness_checkins": [
            {
                "id": str(c.id),
                "mood_state": c.mood_state,
                "stress_level": c.stress_level,
                "academic_workload": c.academic_workload,
                "created_at": c.created_at.isoformat(),
            }
            for c in checkins
        ],
        "breathing_sessions": [
            {
                "id": str(b.id),
                "technique": b.technique,
                "completed_seconds": b.completed_seconds,
                "started_at": b.started_at.isoformat(),
            }
            for b in breathing
        ],
    }


def delete_user_account(db: Session, user_id: uuid.UUID) -> bool:
    """Delete private scan images, revoke sessions, and delete user personal records."""
    user = db.scalar(select(User).where(User.id == user_id, User.deleted_at.is_(None)))
    if user is None:
        return False

    storage = get_storage_provider()
    scan_images = list(db.scalars(select(ScanImage).where(ScanImage.user_id == user_id)).all())
    for img in scan_images:
        try:
            storage.delete_object(img.object_key)
        except Exception as exc:
            import logging

            logging.getLogger("nutribalance.users").warning(
                "Failed deleting scan image %s during account erasure: %s",
                img.object_key,
                type(exc).__name__,
            )

    AuthRepository(db).revoke_all_user_sessions(user_id)
    db.execute(delete(FoodScan).where(FoodScan.user_id == user_id))
    db.execute(delete(Meal).where(Meal.user_id == user_id))
    db.execute(delete(MealPlan).where(MealPlan.user_id == user_id))
    db.execute(delete(MoodCheckin).where(MoodCheckin.user_id == user_id))
    db.execute(delete(BreathingSession).where(BreathingSession.user_id == user_id))

    user.email = f"deleted-{user.id}@anonymized.invalid"
    user.full_name = None
    user.password_hash = "!DELETED_ACCOUNT!"  # noqa: S105
    user.status = "deleted"
    user.deleted_at = datetime.now(UTC)

    db.add(
        AuditLog(
            user_id=None,
            action="auth.account_deleted",
            resource_type="user",
            resource_id=str(user_id),
            status="success",
        )
    )
    db.commit()
    return True
