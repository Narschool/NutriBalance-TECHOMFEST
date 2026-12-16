from __future__ import annotations

import hashlib
import hmac
import importlib.util
import logging
import os
import secrets
import time

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime, timedelta
from typing import Any

from jose import JWTError, jwt

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, BadRequestError

logger = logging.getLogger("nutribalance.security")

_HAS_ARGON2 = importlib.util.find_spec("argon2") is not None

if _HAS_ARGON2:
    from argon2 import PasswordHasher
    from argon2.exceptions import VerifyMismatchError

    _argon2_hasher = PasswordHasher(
        time_cost=3,
        memory_cost=65536,
        parallelism=2,
        hash_len=32,
        salt_len=16,
    )
else:
    _argon2_hasher = None
    logger.warning(
        "argon2-cffi not installed; using stdlib scrypt fallback. "
        "Install argon2-cffi in production for Argon2id."
    )

COMMON_WEAK_PASSWORDS = {
    "password123",
    "password123!",
    "1234567890",
    "qwerty12345",
    "nutribalance123",
    "admin123456",
}


def validate_password_policy(password: str) -> None:
    if len(password) < 10 or len(password) > 128:
        raise BadRequestError("Password must be between 10 and 128 characters.")
    if password.lower() in COMMON_WEAK_PASSWORDS:
        raise BadRequestError("Password is too common. Please choose a stronger password.")
    has_upper = any(c.isupper() for c in password)
    has_lower = any(c.islower() for c in password)
    has_digit = any(c.isdigit() for c in password)
    if not (has_upper and has_lower and has_digit):
        raise BadRequestError(
            "Password must include uppercase, lowercase, and numeric characters."
        )


def hash_password(password: str) -> str:
    if _argon2_hasher is not None:
        return _argon2_hasher.hash(password)
    salt = os.urandom(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"$scrypt$n=16384,r=8,p=1${salt.hex()}${derived.hex()}"


def verify_password(password: str, password_hash: str) -> bool:
    if password_hash.startswith("$argon2") and _argon2_hasher is not None:
        try:
            return _argon2_hasher.verify(password_hash, password)
        except VerifyMismatchError:
            return False
        except Exception:
            return False
    if password_hash.startswith("$scrypt$"):
        try:
            parts = password_hash.split("$")
            if len(parts) != 5:
                return False
            _, _alg, _params, salt_hex, hash_hex = parts
            salt = bytes.fromhex(salt_hex)
            expected = bytes.fromhex(hash_hex)
            actual = hashlib.scrypt(
                password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32
            )
            return hmac.compare_digest(actual, expected)
        except Exception:
            return False
    return False


def generate_opaque_token(num_bytes: int = 48) -> str:
    return secrets.token_urlsafe(num_bytes)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(user_id: str, session_id: str) -> tuple[str, int]:
    settings = get_settings()
    now = datetime.now(UTC)
    expires_delta = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    exp = now + expires_delta
    payload: dict[str, Any] = {
        "sub": user_id,
        "sid": session_id,
        "jti": secrets.token_hex(16),
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    encoded = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return encoded, int(expires_delta.total_seconds())


def decode_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={"verify_aud": False},
        )
    except JWTError as exc:
        raise AuthenticationError("Invalid or expired access token.") from exc
    if payload.get("type") != "access" or not payload.get("sub") or not payload.get("sid"):
        raise AuthenticationError("Invalid access token claims.")
    return payload


def create_signed_object_signature(
    object_key: str, user_id: str, scan_id: str, ttl_seconds: int
) -> tuple[int, str]:
    """Buat tanda tangan HMAC untuk signed URL yang terikat pada scan_id, object_key, dan user_id."""
    settings = get_settings()
    expires_at = int(time.time()) + ttl_seconds
    msg = f"{object_key}:{user_id}:{scan_id}:{expires_at}".encode()
    sig = hmac.new(
        settings.SIGNED_URL_SECRET_KEY.encode("utf-8"),
        msg,
        hashlib.sha256,
    ).hexdigest()
    return expires_at, sig


def verify_signed_object_signature(
    object_key: str, user_id: str, scan_id: str, expires_at: int, signature: str
) -> bool:
    if int(time.time()) > expires_at:
        return False
    settings = get_settings()
    msg = f"{object_key}:{user_id}:{scan_id}:{expires_at}".encode()
    expected = hmac.new(
        settings.SIGNED_URL_SECRET_KEY.encode("utf-8"),
        msg,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


def mask_ip_address(ip: str | None) -> str | None:
    if not ip:
        return None
    if "." in ip:
        parts = ip.split(".")
        if len(parts) == 4:
            return f"{parts[0]}.{parts[1]}.{parts[2]}.0"
    if ":" in ip:
        parts = ip.split(":")
        return ":".join(parts[:3]) + "::"
    return "masked"
