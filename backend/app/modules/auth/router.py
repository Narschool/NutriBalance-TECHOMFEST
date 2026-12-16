from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, NotFoundError
from app.core.permissions import AuthContext, get_auth_context
from app.core.security import generate_opaque_token
from app.database.session import get_db
from app.modules.auth.schemas import (
    AuthMeResponse,
    ConsentResponse,
    ConsentUpdateRequest,
    LoginRequest,
    LogoutRequest,
    MessageResponse,
    PasswordResetRequest,
    RefreshRequest,
    RegisterRequest,
    SessionResponse,
    TokenResponse,
    VerifyEmailRequest,
)
from app.modules.auth.service import AuthService
from app.modules.users.schemas import UserPublic

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _attach_auth_cookies(response: Response, tokens: TokenResponse) -> None:
    settings = get_settings()
    if not settings.USE_COOKIE_AUTH:
        return
    response.set_cookie(
        key="nb_access_token",
        value=tokens.access_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=tokens.expires_in,
        path="/",
    )
    response.set_cookie(
        key="nb_refresh_token",
        value=tokens.refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path=f"{settings.API_V1_PREFIX}/auth",
    )
    response.set_cookie(
        key="nb_csrf_token",
        value=generate_opaque_token(24),
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie("nb_access_token", path="/")
    response.delete_cookie("nb_refresh_token", path=f"{settings.API_V1_PREFIX}/auth")
    response.delete_cookie("nb_csrf_token", path="/")


@router.post("/register", response_model=TokenResponse, status_code=201)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> TokenResponse:
    service = AuthService(db)
    tokens = service.register(
        payload,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )
    _attach_auth_cookies(response, tokens)
    return tokens


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> TokenResponse:
    service = AuthService(db)
    tokens = service.login(
        payload,
        ip_address=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent"),
    )
    _attach_auth_cookies(response, tokens)
    return tokens


@router.post("/refresh", response_model=TokenResponse)
def refresh_tokens(
    payload: RefreshRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> TokenResponse:
    raw_token = payload.refresh_token or request.cookies.get("nb_refresh_token")
    if not raw_token:
        raise AuthenticationError("Refresh token is required.")
    service = AuthService(db)
    tokens = service.refresh(
        raw_token,
        ip_address=request.client.host if request.client else None,
    )
    _attach_auth_cookies(response, tokens)
    return tokens


@router.post("/logout", response_model=MessageResponse)
def logout(
    _payload: LogoutRequest | None = None,
    request: Request = None,  # type: ignore[assignment]
    response: Response = None,  # type: ignore[assignment]
    ctx: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> MessageResponse:
    service = AuthService(db)
    service.logout(
        user_id=ctx.user.id,
        session_id=ctx.session_id,
        ip_address=request.client.host if request and request.client else None,
    )
    if response is not None:
        _clear_auth_cookies(response)
    return MessageResponse(message="Logged out successfully.")


@router.post("/password-reset", response_model=MessageResponse)
def password_reset(
    payload: PasswordResetRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> MessageResponse:
    service = AuthService(db)
    msg = service.handle_password_reset(
        payload,
        ip_address=request.client.host if request.client else None,
    )
    return MessageResponse(message=msg)


@router.post("/verify-email", response_model=MessageResponse)
def verify_email(
    payload: VerifyEmailRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> MessageResponse:
    service = AuthService(db)
    service.verify_email(
        payload.token,
        ip_address=request.client.host if request.client else None,
    )
    return MessageResponse(message="Email verified successfully.")


@router.get("/sessions", response_model=list[SessionResponse])
def list_sessions(
    ctx: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> list[SessionResponse]:
    sessions = AuthService(db).list_sessions(ctx.user.id)
    return [SessionResponse.model_validate(s) for s in sessions]


@router.delete("/sessions/{session_id}", response_model=MessageResponse)
def revoke_session(
    session_id: uuid.UUID,
    request: Request,
    ctx: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> MessageResponse:
    AuthService(db).revoke_user_session(
        user_id=ctx.user.id,
        session_id=session_id,
        ip_address=request.client.host if request.client else None,
    )
    return MessageResponse(message="Session revoked.")


@router.get("/me", response_model=AuthMeResponse)
def get_me(
    ctx: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> AuthMeResponse:
    auth_svc = AuthService(db)
    consents = auth_svc.list_consents(ctx.user.id)
    return AuthMeResponse(
        user=UserPublic.model_validate(ctx.user),
        session_id=ctx.session_id,
        consents=[ConsentResponse.model_validate(c) for c in consents],
        onboarding_completed=auth_svc.is_onboarding_completed(ctx.user.id),
    )


@router.put("/consents", response_model=ConsentResponse)
def update_consent(
    payload: ConsentUpdateRequest,
    ctx: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> ConsentResponse:
    consent = AuthService(db).update_consent(
        user_id=ctx.user.id,
        consent_type=payload.consent_type,
        policy_version=payload.policy_version,
        granted=payload.granted,
    )
    return ConsentResponse.model_validate(consent)


@router.get("/export")
def export_my_data(
    ctx: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> dict:
    """UU PDP (UU No. 27 Tahun 2022) personal data export scoped strictly to current user."""
    from app.modules.users.export_service import export_user_data

    return export_user_data(db, ctx.user.id)


@router.delete("/account", response_model=MessageResponse)
def delete_my_account(
    response: Response,
    ctx: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """UU PDP account deletion: revokes sessions, deletes private images, and anonymizes account."""
    from app.modules.users.export_service import delete_user_account

    deleted = delete_user_account(db, ctx.user.id)
    if not deleted:
        raise NotFoundError("Account not found.")
    _clear_auth_cookies(response)
    return MessageResponse(
        message=f"Account deleted at {datetime.now(UTC).isoformat()}."
    )
