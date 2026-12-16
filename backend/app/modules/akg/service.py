from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime

from sqlalchemy.orm import Session

from app.modules.akg.models import AKGTarget
from app.modules.akg.repository import AKGRepository
from app.modules.akg.rules import compute_personalized_akg
from app.modules.profiles.repository import ProfileRepository


class AKGService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.akg_repo = AKGRepository(db)
        self.profile_repo = ProfileRepository(db)

    def recalculate(self, user_id: uuid.UUID, commit: bool = True) -> AKGTarget:
        profile = self.profile_repo.get_or_create_profile(user_id)
        anthro = self.profile_repo.get_latest_anthropometric(user_id)

        age_years = profile.age_years
        if age_years is None and profile.birth_year is not None:
            age_years = max(13, datetime.now(UTC).year - profile.birth_year)

        result = compute_personalized_akg(
            age_years=age_years,
            biological_sex=profile.biological_sex,
            activity_level=profile.activity_level,
            weight_kg=anthro.weight_kg if anthro else None,
            height_cm=anthro.height_cm if anthro else None,
            is_pregnant=profile.is_pregnant,
            is_lactating=profile.is_lactating,
        )
        record = self.akg_repo.create_current(
            user_id=user_id,
            akg_version=result.akg_version,
            demographic_snapshot=result.demographic_snapshot,
            targets=result.targets,
        )
        if commit:
            self.db.commit()
        return record

    def get_or_calculate_current(self, user_id: uuid.UUID) -> AKGTarget:
        current = self.akg_repo.get_current(user_id)
        if current is not None:
            return current
        return self.recalculate(user_id, commit=True)
