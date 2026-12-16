from __future__ import annotations

import logging
import time
import uuid

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from app.core.config import get_settings
from app.core.exceptions import AppException, PayloadTooLargeError
from app.core.logging import request_id_ctx
from app.core.rate_limit import rate_limiter

logger = logging.getLogger("nutribalance.http")


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Assigns request ID, checks rate limits & payload size, and emits sanitized access logs."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        req_id = request.headers.get("X-Request-ID") or f"req_{uuid.uuid4().hex[:16]}"
        token = request_id_ctx.set(req_id)
        start = time.perf_counter()
        settings = get_settings()

        try:
            # Payload size pre-check via Content-Length
            content_length = request.headers.get("content-length")
            if content_length is not None:
                try:
                    size = int(content_length)
                except ValueError:
                    size = 0
                is_upload = request.url.path.endswith("/food-scans") and request.method == "POST"
                max_bytes = (
                    settings.MAX_UPLOAD_BYTES if is_upload else settings.MAX_JSON_BODY_BYTES
                )
                if size > max_bytes:
                    raise PayloadTooLargeError(
                        f"Payload exceeds maximum allowed {max_bytes} bytes."
                    )

            # Global IP rate limit (excluding health checks)
            if not request.url.path.startswith("/health"):
                client_ip = request.client.host if request.client else "unknown"
                is_auth = request.url.path.startswith(f"{settings.API_V1_PREFIX}/auth/")
                limit = (
                    settings.AUTH_RATE_LIMIT_PER_MINUTE
                    if is_auth and request.method == "POST"
                    else settings.RATE_LIMIT_PER_MINUTE
                )
                scope = "auth" if is_auth else "api"
                rate_limiter.check(f"rl:{scope}:{client_ip}", limit=limit, window_seconds=60)

            response = await call_next(request)
        except AppException as exc:
            from fastapi.responses import JSONResponse

            response = JSONResponse(
                status_code=exc.status_code,
                content={
                    "error": {
                        "code": exc.code,
                        "message": exc.message,
                        "request_id": req_id,
                        "details": exc.details,
                    }
                },
                headers=exc.headers,
            )
        finally:
            elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
            request_id_ctx.reset(token)

        response.headers["X-Request-ID"] = req_id
        logger.info(
            "http_request",
            extra={
                "extra_data": {
                    "method": request.method,
                    "path": request.url.path,
                    "status_code": response.status_code,
                    "duration_ms": elapsed_ms,
                }
            },
        )
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Applies defensive HTTP security headers to every response."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        response = await call_next(request)
        settings = get_settings()

        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        response.headers["X-XSS-Protection"] = "0"

        if request.url.path.startswith(f"{settings.API_V1_PREFIX}/auth") or request.url.path.startswith(
            f"{settings.API_V1_PREFIX}/stress"
        ):
            response.headers["Cache-Control"] = "no-store"

        if settings.APP_ENV in {"production", "staging"}:
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        return response
