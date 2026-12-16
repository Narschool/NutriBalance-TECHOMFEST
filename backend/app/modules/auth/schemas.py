from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.validators import StrictModel, ValidatedEmail
from app.modules.users.schemas import UserPublic


class RegisterRequest(StrictModel):
    email: ValidatedEmail
    password: str = Field(min_length=10, max_length=128)
    full_name: str | None = Field(default=None, max_length=120)
    privacy_consent_accepted: bool
    policy_version: str = Field(default="2026-v1", max_length=32)


class LoginRequest(StrictModel):
    email: ValidatedEmail
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(StrictModel):
    refresh_token: str | None = Field(default=None, min_length=16, max_length=512)


class LogoutRequest(StrictModel):
    refresh_token: str | None = Field(default=None, min_length=16, max_length=512)


class PasswordResetRequest(StrictModel):
    email: ValidatedEmail | None = None
    token: str | None = Field(default=None, min_length=16, max_length=512)
    new_password: str | None = Field(default=None, min_length=10, max_length=128)


class VerifyEmailRequest(StrictModel):
    token: str = Field(min_length=16, max_length=512)


class ConsentUpdateRequest(StrictModel):
    consent_type: str = Field(
        pattern="^(privacy_policy|ai_image_processing|wellness_checkin|data_export)$"
    )
    policy_version: str = Field(default="2026-v1", max_length=32)
    granted: bool


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    session_id: uuid.UUID
    user: UserPublic
    onboarding_completed: bool = False


class SessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    ip_address_masked: str | None
    revoked_at: datetime | None
    expires_at: datetime
    last_seen_at: datetime
    created_at: datetime


class ConsentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    consent_type: str
    policy_version: str
    granted: bool
    granted_at: datetime
    revoked_at: datetime | None


class AuthMeResponse(BaseModel):
    user: UserPublic
    session_id: uuid.UUID
    consents: list[ConsentResponse]
    onboarding_completed: bool = False


class MessageResponse(BaseModel):
    message: str
