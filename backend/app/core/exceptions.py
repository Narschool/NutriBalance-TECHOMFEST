from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.logging import request_id_ctx

logger = logging.getLogger("nutribalance.exceptions")


class AppException(Exception):
    """Base application exception mapped to a safe HTTP error response."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Any = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details
        self.headers = headers or {}


class AuthenticationError(AppException):
    def __init__(self, message: str = "Invalid authentication credentials.") -> None:
        super().__init__(401, "AUTHENTICATION_FAILED", message)


class AuthorizationError(AppException):
    def __init__(self, message: str = "You do not have permission to access this resource.") -> None:
        super().__init__(403, "FORBIDDEN", message)


class NotFoundError(AppException):
    def __init__(self, message: str = "The requested resource was not found.") -> None:
        super().__init__(404, "RESOURCE_NOT_FOUND", message)


class ConflictError(AppException):
    def __init__(self, message: str = "Resource conflict detected.") -> None:
        super().__init__(409, "CONFLICT", message)


class BadRequestError(AppException):
    def __init__(self, message: str = "Invalid request.", details: Any = None) -> None:
        super().__init__(400, "BAD_REQUEST", message, details=details)


class UnprocessableError(AppException):
    def __init__(self, message: str = "Unprocessable entity.", details: Any = None) -> None:
        super().__init__(422, "UNPROCESSABLE_ENTITY", message, details=details)


class PayloadTooLargeError(AppException):
    def __init__(self, message: str = "Request payload exceeds maximum allowed size.") -> None:
        super().__init__(413, "PAYLOAD_TOO_LARGE", message)


class RateLimitError(AppException):
    def __init__(self, retry_after: int = 60) -> None:
        super().__init__(
            429,
            "RATE_LIMIT_EXCEEDED",
            "Too many requests. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )


class ExternalProviderError(AppException):
    def __init__(
        self,
        code: str = "AI_PROVIDER_UNAVAILABLE",
        message: str = "External inference provider is temporarily unavailable.",
        status_code: int = 502,
    ) -> None:
        super().__init__(status_code, code, message)


def _error_body(code: str, message: str, details: Any = None) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "request_id": request_id_ctx.get(),
            "details": details,
        }
    }


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppException)
    async def handle_app_exception(_request: Request, exc: AppException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_body(exc.code, exc.message, exc.details),
            headers=exc.headers,
        )

    @app.exception_handler(HTTPException)
    async def handle_http_exception(_request: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_body("HTTP_ERROR", str(exc.detail)),
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_exception(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        sanitized_errors = [
            {
                "loc": [str(part) for part in err.get("loc", [])],
                "msg": err.get("msg", "Invalid value"),
                "type": err.get("type", "value_error"),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content=_error_body(
                "VALIDATION_ERROR",
                "Request validation failed.",
                details=sanitized_errors,
            ),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_exception(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled server exception: %s", type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content=_error_body(
                "INTERNAL_SERVER_ERROR",
                "An unexpected internal error occurred.",
            ),
        )
