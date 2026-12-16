from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.database.types import GUID, JSONType


class AKGTarget(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "akg_targets"

    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    akg_version: Mapped[str] = mapped_column(String(64), nullable=False)
    demographic_snapshot_json: Mapped[dict] = mapped_column(JSONType(), nullable=False)
    targets_json: Mapped[dict] = mapped_column(JSONType(), nullable=False)
    is_current: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
