from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modules.notifications.models import NotificationPreference, NotificationRecord


class NotificationRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_preferences(self, user_id: uuid.UUID) -> NotificationPreference | None:
        return self.db.scalar(
            select(NotificationPreference).where(NotificationPreference.user_id == user_id)
        )

    def get_or_create_preferences(self, user_id: uuid.UUID) -> NotificationPreference:
        pref = self.get_preferences(user_id)
        if pref is not None:
            return pref
        pref = NotificationPreference(user_id=user_id)
        try:
            with self.db.begin_nested():
                self.db.add(pref)
                self.db.flush()
            return pref
        except IntegrityError:
            existing = self.get_preferences(user_id)
            if existing is not None:
                return existing
            raise

    def get_existing_dedupe_keys(self, user_id: uuid.UUID, keys: list[str]) -> set[str]:
        if not keys:
            return set()
        rows = self.db.scalars(
            select(NotificationRecord.dedupe_key).where(
                NotificationRecord.user_id == user_id,
                NotificationRecord.dedupe_key.in_(keys),
            )
        ).all()
        return {k for k in rows if k is not None}

    def list_active(self, user_id: uuid.UUID, limit: int = 30) -> list[NotificationRecord]:
        return list(
            self.db.scalars(
                select(NotificationRecord)
                .where(
                    NotificationRecord.user_id == user_id,
                    NotificationRecord.is_dismissed.is_(False),
                )
                .order_by(NotificationRecord.created_at.desc())
                .limit(limit)
            ).all()
        )

    def count_unread(self, user_id: uuid.UUID) -> int:
        val = self.db.scalar(
            select(func.count(NotificationRecord.id)).where(
                NotificationRecord.user_id == user_id,
                NotificationRecord.is_dismissed.is_(False),
                NotificationRecord.read_at.is_(None),
            )
        )
        return int(val or 0)

    def get_active_by_id(
        self, user_id: uuid.UUID, notification_id: uuid.UUID
    ) -> NotificationRecord | None:
        return self.db.scalar(
            select(NotificationRecord).where(
                NotificationRecord.id == notification_id,
                NotificationRecord.user_id == user_id,
                NotificationRecord.is_dismissed.is_(False),
            )
        )

    def mark_all_read(self, user_id: uuid.UUID, now: datetime) -> int:
        result = self.db.execute(
            update(NotificationRecord)
            .where(
                NotificationRecord.user_id == user_id,
                NotificationRecord.is_dismissed.is_(False),
                NotificationRecord.read_at.is_(None),
            )
            .values(read_at=now, updated_at=now)
        )
        return int(result.rowcount or 0)
