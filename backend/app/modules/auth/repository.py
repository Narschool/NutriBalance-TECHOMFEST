from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.modules.auth.models import (
    AuditLog,
    EmailVerificationToken,
    PasswordResetToken,
    RefreshToken,
    UserConsent,
    UserSession,
)


class AuthRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create_session(
        self,
        user_id: uuid.UUID,
        expires_at: datetime,
        user_agent_hash: str | None = None,
        ip_address_masked: str | None = None,
    ) -> UserSession:
        session = UserSession(
            user_id=user_id,
            expires_at=expires_at,
            user_agent_hash=user_agent_hash,
            ip_address_masked=ip_address_masked,
        )
        self.db.add(session)
        self.db.flush()
        return session

    def get_session(self, session_id: uuid.UUID, user_id: uuid.UUID) -> UserSession | None:
        stmt = select(UserSession).where(
            UserSession.id == session_id, UserSession.user_id == user_id
        )
        return self.db.scalar(stmt)

    def get_session_by_id(self, session_id: uuid.UUID) -> UserSession | None:
        return self.db.scalar(select(UserSession).where(UserSession.id == session_id))

    def list_user_sessions(self, user_id: uuid.UUID) -> list[UserSession]:
        stmt = (
            select(UserSession)
            .where(UserSession.user_id == user_id)
            .order_by(UserSession.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def revoke_session(self, session_id: uuid.UUID, user_id: uuid.UUID) -> None:
        now = datetime.now(UTC)
        self.db.execute(
            update(UserSession)
            .where(UserSession.id == session_id, UserSession.user_id == user_id)
            .values(revoked_at=now)
        )
        self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.session_id == session_id, RefreshToken.user_id == user_id)
            .values(is_revoked=True, revoked_at=now)
        )

    def revoke_all_user_sessions(self, user_id: uuid.UUID) -> None:
        now = datetime.now(UTC)
        self.db.execute(
            update(UserSession)
            .where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user_id, RefreshToken.is_revoked.is_(False))
            .values(is_revoked=True, revoked_at=now)
        )

    def create_refresh_token(
        self,
        user_id: uuid.UUID,
        session_id: uuid.UUID,
        token_hash: str,
        token_family_id: uuid.UUID,
        expires_at: datetime,
        parent_token_id: uuid.UUID | None = None,
    ) -> RefreshToken:
        rt = RefreshToken(
            user_id=user_id,
            session_id=session_id,
            token_hash=token_hash,
            token_family_id=token_family_id,
            parent_token_id=parent_token_id,
            expires_at=expires_at,
        )
        self.db.add(rt)
        self.db.flush()
        return rt

    def get_refresh_token_by_hash(self, token_hash: str) -> RefreshToken | None:
        stmt = select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        return self.db.scalar(stmt)

    def revoke_token_family(self, token_family_id: uuid.UUID, session_id: uuid.UUID) -> None:
        now = datetime.now(UTC)
        self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.token_family_id == token_family_id)
            .values(is_revoked=True, revoked_at=now)
        )
        self.db.execute(
            update(UserSession).where(UserSession.id == session_id).values(revoked_at=now)
        )

    def create_email_verification_token(
        self, user_id: uuid.UUID, token_hash: str, expires_at: datetime
    ) -> EmailVerificationToken:
        record = EmailVerificationToken(
            user_id=user_id, token_hash=token_hash, expires_at=expires_at
        )
        self.db.add(record)
        self.db.flush()
        return record

    def get_email_verification_by_hash(self, token_hash: str) -> EmailVerificationToken | None:
        return self.db.scalar(
            select(EmailVerificationToken).where(EmailVerificationToken.token_hash == token_hash)
        )

    def create_password_reset_token(
        self, user_id: uuid.UUID, token_hash: str, expires_at: datetime
    ) -> PasswordResetToken:
        record = PasswordResetToken(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
        self.db.add(record)
        self.db.flush()
        return record

    def get_password_reset_by_hash(self, token_hash: str) -> PasswordResetToken | None:
        return self.db.scalar(
            select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
        )

    def upsert_consent(
        self, user_id: uuid.UUID, consent_type: str, policy_version: str, granted: bool
    ) -> UserConsent:
        now = datetime.now(UTC)
        existing = self.db.scalar(
            select(UserConsent).where(
                UserConsent.user_id == user_id,
                UserConsent.consent_type == consent_type,
            )
        )
        if existing is None:
            consent = UserConsent(
                user_id=user_id,
                consent_type=consent_type,
                policy_version=policy_version,
                granted=granted,
                granted_at=now,
                revoked_at=None if granted else now,
            )
            self.db.add(consent)
            self.db.flush()
            return consent
        existing.policy_version = policy_version
        existing.granted = granted
        if granted:
            existing.granted_at = now
            existing.revoked_at = None
        else:
            existing.revoked_at = now
        self.db.flush()
        return existing

    def list_consents(self, user_id: uuid.UUID) -> list[UserConsent]:
        stmt = select(UserConsent).where(UserConsent.user_id == user_id)
        return list(self.db.scalars(stmt).all())

    def add_audit_log(
        self,
        action: str,
        resource_type: str,
        status: str,
        user_id: uuid.UUID | None = None,
        resource_id: str | None = None,
        ip_address_masked: str | None = None,
        metadata_json: dict | None = None,
    ) -> AuditLog:
        entry = AuditLog(
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            status=status,
            ip_address_masked=ip_address_masked,
            metadata_json=metadata_json,
        )
        self.db.add(entry)
        self.db.flush()
        return entry
