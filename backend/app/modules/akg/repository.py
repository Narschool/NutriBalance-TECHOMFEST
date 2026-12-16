from __future__ import annotations

import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.modules.akg.models import AKGTarget


class AKGRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_current(self, user_id: uuid.UUID) -> AKGTarget | None:
        stmt = (
            select(AKGTarget)
            .where(AKGTarget.user_id == user_id, AKGTarget.is_current.is_(True))
            .order_by(AKGTarget.calculated_at.desc())
            .limit(1)
        )
        return self.db.scalar(stmt)

    def create_current(
        self,
        user_id: uuid.UUID,
        akg_version: str,
        demographic_snapshot: dict,
        targets: dict[str, float],
    ) -> AKGTarget:
        self.db.execute(
            update(AKGTarget)
            .where(AKGTarget.user_id == user_id, AKGTarget.is_current.is_(True))
            .values(is_current=False)
        )
        record = AKGTarget(
            user_id=user_id,
            akg_version=akg_version,
            demographic_snapshot_json=demographic_snapshot,
            targets_json=targets,
            is_current=True,
        )
        self.db.add(record)
        self.db.flush()
        return record
