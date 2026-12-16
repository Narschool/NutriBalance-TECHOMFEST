from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class AKGTargetResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    akg_version: str
    demographic_snapshot_json: dict
    targets_json: dict[str, float]
    is_current: bool
    calculated_at: datetime
