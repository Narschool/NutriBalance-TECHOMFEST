from __future__ import annotations

import uuid
from dataclasses import dataclass

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, AuthorizationError
from app.core.security import decode_access_token
from app.database.session import get_db
from app.modules.auth.repository import AuthRepository
from app.modules.users.models import User
from app.modules.users.repository import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class AuthContext:
    user: User
    session_id: uuid.UUID


def _ensure_aware(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt


def get_auth_context(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    x_csrf_token: str | None = Header(default=None, alias="X-CSRF-Token"),
    db: Session = Depends(get_db),
) -> AuthContext:
    settings = get_settings()
    token: str | None = credentials.credentials if credentials else None

    # Cookie auth fallback with CSRF double-submit check for mutating methods
    used_cookie = False
    if token is None and settings.USE_COOKIE_AUTH:
        token = request.cookies.get("nb_access_token")
        used_cookie = token is not None

    if not token:
        raise AuthenticationError("Authentication credentials were not provided.")

    if used_cookie and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        csrf_cookie = request.cookies.get("nb_csrf_token")
        if not csrf_cookie or not x_csrf_token or csrf_cookie != x_csrf_token:
            raise AuthorizationError("CSRF token validation failed.")

    payload = decode_access_token(token)
    try:
        user_id = uuid.UUID(str(payload["sub"]))
        session_id = uuid.UUID(str(payload["sid"]))
    except ValueError as exc:
        raise AuthenticationError("Malformed token subject or session identifier.") from exc

    auth_repo = AuthRepository(db)
    session = auth_repo.get_session(session_id, user_id)
    now = datetime.now(UTC)
    if (
        session is None
        or session.revoked_at is not None
        or _ensure_aware(session.expires_at) <= now
    ):
        raise AuthenticationError("Session is invalid or has been revoked.")

    user = UserRepository(db).get_by_id(user_id)
    if user is None or user.status in {"suspended", "deleted"} or user.deleted_at is not None:
        raise AuthenticationError("Account is unavailable.")

    return AuthContext(user=user, session_id=session_id)


def get_current_user(ctx: AuthContext = Depends(get_auth_context)) -> User:
    return ctx.user


def ensure_resource_owner(resource_user_id: uuid.UUID, current_user_id: uuid.UUID) -> None:
    """Enforces strict ownership isolation (BOLA/IDOR defense)."""
    if resource_user_id != current_user_id:
        raise AuthorizationError("You do not have permission to access this resource.")
