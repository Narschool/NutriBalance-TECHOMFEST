from __future__ import annotations

import hashlib
import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, BadRequestError, ConflictError, NotFoundError
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    mask_ip_address,
    validate_password_policy,
    verify_password,
)
from app.modules.auth.models import UserConsent, UserSession
from app.modules.auth.repository import AuthRepository
from app.modules.auth.schemas import (
    LoginRequest,
    PasswordResetRequest,
    RegisterRequest,
    TokenResponse,
)
from app.modules.profiles.models import UserProfile
from app.modules.users.models import User
from app.modules.users.repository import UserRepository
from app.modules.users.schemas import UserPublic


def _ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)
        self.auth = AuthRepository(db)
        self.settings = get_settings()

    def is_onboarding_completed(self, user_id: uuid.UUID) -> bool:
        completed = self.db.scalar(
            select(UserProfile.onboarding_completed).where(UserProfile.user_id == user_id)
        )
        return bool(completed)

    def _issue_session_and_tokens(
        self,
        user: User,
        ip_address: str | None,
        user_agent: str | None,
    ) -> TokenResponse:
        now = datetime.now(UTC)
        refresh_expires = now + timedelta(days=self.settings.REFRESH_TOKEN_EXPIRE_DAYS)
        ua_hash = (
            hashlib.sha256(user_agent.encode("utf-8")).hexdigest() if user_agent else None
        )
        masked_ip = mask_ip_address(ip_address)

        session = self.auth.create_session(
            user_id=user.id,
            expires_at=refresh_expires,
            user_agent_hash=ua_hash,
            ip_address_masked=masked_ip,
        )
        raw_refresh = generate_opaque_token()
        family_id = uuid.uuid4()
        self.auth.create_refresh_token(
            user_id=user.id,
            session_id=session.id,
            token_hash=hash_token(raw_refresh),
            token_family_id=family_id,
            expires_at=refresh_expires,
        )
        access_token, expires_in = create_access_token(str(user.id), str(session.id))
        return TokenResponse(
            access_token=access_token,
            refresh_token=raw_refresh,
            expires_in=expires_in,
            session_id=session.id,
            user=UserPublic.model_validate(user),
            onboarding_completed=self.is_onboarding_completed(user.id),
        )

    def register(
        self,
        payload: RegisterRequest,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenResponse:
        if not payload.privacy_consent_accepted:
            raise BadRequestError(
                "Explicit privacy policy consent is required before registration."
            )
        validate_password_policy(payload.password)

        existing = self.users.get_by_email(payload.email)
        if existing is not None:
            self.auth.add_audit_log(
                action="auth.register",
                resource_type="user",
                status="failure",
                ip_address_masked=mask_ip_address(ip_address),
                metadata_json={"reason": "duplicate_email"},
            )
            self.db.commit()
            raise ConflictError("An account with this email already exists.")

        pw_hash = hash_password(payload.password)
        user = self.users.create(
            email=payload.email,
            password_hash=pw_hash,
            full_name=payload.full_name,
        )
        self.auth.upsert_consent(
            user_id=user.id,
            consent_type="privacy_policy",
            policy_version=payload.policy_version,
            granted=True,
        )

        # Create hashed email verification token (dispatched via notification service/outbox)
        raw_verify = generate_opaque_token(32)
        verify_exp = datetime.now(UTC) + timedelta(
            hours=self.settings.EMAIL_VERIFICATION_EXPIRE_HOURS
        )
        self.auth.create_email_verification_token(
            user_id=user.id,
            token_hash=hash_token(raw_verify),
            expires_at=verify_exp,
        )

        tokens = self._issue_session_and_tokens(user, ip_address, user_agent)
        self.auth.add_audit_log(
            action="auth.register",
            resource_type="user",
            resource_id=str(user.id),
            user_id=user.id,
            status="success",
            ip_address_masked=mask_ip_address(ip_address),
        )
        self.db.commit()
        return tokens

    def login(
        self,
        payload: LoginRequest,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> TokenResponse:
        user = self.users.get_by_email(payload.email)
        if user is None or not verify_password(payload.password, user.password_hash):
            self.auth.add_audit_log(
                action="auth.login",
                resource_type="user",
                user_id=user.id if user else None,
                status="failure",
                ip_address_masked=mask_ip_address(ip_address),
            )
            self.db.commit()
            raise AuthenticationError("Invalid email or password.")

        if user.status in {"suspended", "deleted"}:
            self.auth.add_audit_log(
                action="auth.login",
                resource_type="user",
                user_id=user.id,
                status="denied",
                ip_address_masked=mask_ip_address(ip_address),
                metadata_json={"reason": f"status_{user.status}"},
            )
            self.db.commit()
            raise AuthenticationError("Invalid email or password.")

        tokens = self._issue_session_and_tokens(user, ip_address, user_agent)
        self.auth.add_audit_log(
            action="auth.login",
            resource_type="session",
            resource_id=str(tokens.session_id),
            user_id=user.id,
            status="success",
            ip_address_masked=mask_ip_address(ip_address),
        )
        self.db.commit()
        return tokens

    def refresh(
        self,
        raw_refresh_token: str,
        ip_address: str | None = None,
    ) -> TokenResponse:
        token_hash = hash_token(raw_refresh_token)
        stored = self.auth.get_refresh_token_by_hash(token_hash)
        if stored is None:
            raise AuthenticationError("Invalid refresh token.")

        now = datetime.now(UTC)
        # Reuse or revoked token detection -> revoke entire token family & session
        if stored.used_at is not None or stored.is_revoked:
            self.auth.revoke_token_family(stored.token_family_id, stored.session_id)
            self.auth.add_audit_log(
                action="auth.refresh_reuse_detected",
                resource_type="refresh_token",
                resource_id=str(stored.id),
                user_id=stored.user_id,
                status="denied",
                ip_address_masked=mask_ip_address(ip_address),
            )
            self.db.commit()
            raise AuthenticationError("Refresh token reuse detected. Session revoked.")

        if _ensure_aware(stored.expires_at) <= now:
            stored.is_revoked = True
            stored.revoked_at = now
            self.db.commit()
            raise AuthenticationError("Refresh token expired.")

        session = self.auth.get_session(stored.session_id, stored.user_id)
        if session is None or session.revoked_at is not None:
            raise AuthenticationError("Session has been revoked.")

        user = self.users.get_by_id(stored.user_id)
        if user is None or user.status in {"suspended", "deleted"}:
            raise AuthenticationError("Account is inactive.")

        # Rotate token
        stored.used_at = now
        session.last_seen_at = now
        new_raw_refresh = generate_opaque_token()
        new_expires = now + timedelta(days=self.settings.REFRESH_TOKEN_EXPIRE_DAYS)
        self.auth.create_refresh_token(
            user_id=user.id,
            session_id=session.id,
            token_hash=hash_token(new_raw_refresh),
            token_family_id=stored.token_family_id,
            parent_token_id=stored.id,
            expires_at=new_expires,
        )
        access_token, expires_in = create_access_token(str(user.id), str(session.id))
        self.auth.add_audit_log(
            action="auth.refresh",
            resource_type="session",
            resource_id=str(session.id),
            user_id=user.id,
            status="success",
            ip_address_masked=mask_ip_address(ip_address),
        )
        self.db.commit()
        return TokenResponse(
            access_token=access_token,
            refresh_token=new_raw_refresh,
            expires_in=expires_in,
            session_id=session.id,
            user=UserPublic.model_validate(user),
            onboarding_completed=self.is_onboarding_completed(user.id),
        )

    def logout(self, user_id: uuid.UUID, session_id: uuid.UUID, ip_address: str | None = None) -> None:
        self.auth.revoke_session(session_id, user_id)
        self.auth.add_audit_log(
            action="auth.logout",
            resource_type="session",
            resource_id=str(session_id),
            user_id=user_id,
            status="success",
            ip_address_masked=mask_ip_address(ip_address),
        )
        self.db.commit()

    def handle_password_reset(
        self, payload: PasswordResetRequest, ip_address: str | None = None
    ) -> str:
        if payload.token and payload.new_password:
            validate_password_policy(payload.new_password)
            record = self.auth.get_password_reset_by_hash(hash_token(payload.token))
            now = datetime.now(UTC)
            if (
                record is None
                or record.used_at is not None
                or _ensure_aware(record.expires_at) <= now
            ):
                raise BadRequestError("Invalid or expired password reset token.")
            user = self.users.get_by_id(record.user_id)
            if user is None:
                raise BadRequestError("Invalid or expired password reset token.")
            user.password_hash = hash_password(payload.new_password)
            record.used_at = now
            self.auth.revoke_all_user_sessions(user.id)
            self.auth.add_audit_log(
                action="auth.password_reset_confirm",
                resource_type="user",
                resource_id=str(user.id),
                user_id=user.id,
                status="success",
                ip_address_masked=mask_ip_address(ip_address),
            )
            self.db.commit()
            return "Password has been reset successfully. Please sign in again."

        if payload.email:
            user = self.users.get_by_email(payload.email)
            if user is not None:
                raw_token = generate_opaque_token(32)
                exp = datetime.now(UTC) + timedelta(
                    minutes=self.settings.PASSWORD_RESET_EXPIRE_MINUTES
                )
                self.auth.create_password_reset_token(
                    user_id=user.id,
                    token_hash=hash_token(raw_token),
                    expires_at=exp,
                )
                self.auth.add_audit_log(
                    action="auth.password_reset_request",
                    resource_type="user",
                    resource_id=str(user.id),
                    user_id=user.id,
                    status="success",
                    ip_address_masked=mask_ip_address(ip_address),
                )
                self.db.commit()
            # Generic response to prevent account enumeration
            return "If an account exists for that email, reset instructions have been queued."

        raise BadRequestError("Provide either email to request reset or token and new_password.")

    def verify_email(self, raw_token: str, ip_address: str | None = None) -> None:
        record = self.auth.get_email_verification_by_hash(hash_token(raw_token))
        now = datetime.now(UTC)
        if record is None or record.used_at is not None or _ensure_aware(record.expires_at) <= now:
            raise BadRequestError("Invalid or expired email verification token.")
        user = self.users.get_by_id(record.user_id)
        if user is None:
            raise BadRequestError("Invalid or expired email verification token.")
        record.used_at = now
        user.status = "active"
        user.email_verified_at = now
        self.auth.add_audit_log(
            action="auth.verify_email",
            resource_type="user",
            resource_id=str(user.id),
            user_id=user.id,
            status="success",
            ip_address_masked=mask_ip_address(ip_address),
        )
        self.db.commit()

    def list_sessions(self, user_id: uuid.UUID) -> list[UserSession]:
        return self.auth.list_user_sessions(user_id)

    def revoke_user_session(
        self, user_id: uuid.UUID, session_id: uuid.UUID, ip_address: str | None = None
    ) -> None:
        session = self.auth.get_session(session_id, user_id)
        if session is None:
            raise NotFoundError("Session not found.")
        self.auth.revoke_session(session_id, user_id)
        self.auth.add_audit_log(
            action="auth.session_revoke",
            resource_type="session",
            resource_id=str(session_id),
            user_id=user_id,
            status="success",
            ip_address_masked=mask_ip_address(ip_address),
        )
        self.db.commit()

    def list_consents(self, user_id: uuid.UUID) -> list[UserConsent]:
        return self.auth.list_consents(user_id)

    def update_consent(
        self, user_id: uuid.UUID, consent_type: str, policy_version: str, granted: bool
    ) -> UserConsent:
        consent = self.auth.upsert_consent(user_id, consent_type, policy_version, granted)
        self.auth.add_audit_log(
            action="auth.consent_update",
            resource_type="user_consent",
            resource_id=str(consent.id),
            user_id=user_id,
            status="success",
            metadata_json={"consent_type": consent_type, "granted": granted},
        )
        self.db.commit()
        return consent
