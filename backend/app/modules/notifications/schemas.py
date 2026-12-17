from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

NotificationActionTab = Literal[
    "beranda",
    "profil",
    "scan",
    "planner",
    "jurnal",
    "tenang",
    "biaya",
    "progres",
]


class NotificationPreferencesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    enabled: bool = True
    meal_reminders: bool = True
    nutrition_tips: bool = True
    mood_reminders: bool = True
    quest_reminders: bool = True
    budget_reminders: bool = True


class NotificationPreferencesUpdateRequest(BaseModel):
    enabled: bool | None = None
    meal_reminders: bool | None = None
    nutrition_tips: bool | None = None
    mood_reminders: bool | None = None
    quest_reminders: bool | None = None
    budget_reminders: bool | None = None


class NotificationItemOut(BaseModel):
    id: uuid.UUID
    channel: str
    category: str
    title: str
    body: str
    action_tab: str
    action_label: str | None = None
    is_read: bool
    read_at: datetime | None = None
    created_at: datetime


class NotificationListResponse(BaseModel):
    items: list[NotificationItemOut]
    unread_count: int
    preferences: NotificationPreferencesOut


class NotificationReadAllResponse(BaseModel):
    updated_count: int
    unread_count: int
