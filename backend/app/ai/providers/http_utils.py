"""Helper HTTP bersama untuk provider Vision AI.

Menyediakan satu kali percobaan ulang (retry) dengan backoff singkat untuk
error transport sementara / 5xx / 429, dan pemetaan status HTTP ke exception
provider yang terstandarisasi agar tidak gagal secara diam-diam.
"""

from __future__ import annotations

import logging
import time

import httpx

from app.ai.providers.base import (
    AIProviderError,
    AIProviderRateLimitError,
    AIProviderResponseError,
    AIProviderTimeoutError,
)

logger = logging.getLogger("nutribalance.ai.http")

_RETRYABLE_STATUS = {429, 500, 502, 503, 504}


def post_json_with_retry(
    url: str,
    *,
    headers: dict[str, str],
    payload: dict,
    timeout_seconds: float,
    provider_label: str,
) -> dict:
    """POST JSON dengan 1x retry untuk kegagalan sementara. Selalu raise AIProviderError turunan, tidak pernah mock."""
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            with httpx.Client(timeout=timeout_seconds) as client:
                resp = client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            last_exc = exc
            if attempt == 0:
                logger.warning("%s timeout, mencoba ulang...", provider_label)
                time.sleep(1.0)
                continue
            raise AIProviderTimeoutError(
                f"{provider_label} tidak merespons dalam {int(timeout_seconds)} detik."
            ) from exc
        except httpx.HTTPError as exc:
            last_exc = exc
            if attempt == 0:
                logger.warning("%s error transport (%s), mencoba ulang...", provider_label, type(exc).__name__)
                time.sleep(1.0)
                continue
            raise AIProviderError(
                "AI_PROVIDER_UNAVAILABLE", f"{provider_label} tidak dapat dijangkau."
            ) from exc

        if resp.status_code in _RETRYABLE_STATUS and attempt == 0:
            logger.warning("%s HTTP %s, mencoba ulang...", provider_label, resp.status_code)
            time.sleep(1.0)
            continue
        if resp.status_code == 429:
            raise AIProviderRateLimitError()
        if resp.status_code == 401 or resp.status_code == 403:
            raise AIProviderResponseError(
                f"{provider_label} menolak kredensial (HTTP {resp.status_code}). Periksa API key."
            )
        if resp.status_code >= 400:
            raise AIProviderResponseError(
                f"{provider_label} API returned status {resp.status_code}."
            )
        try:
            data = resp.json()
        except ValueError as exc:
            raise AIProviderResponseError(f"{provider_label} mengembalikan body non-JSON.") from exc
        if not isinstance(data, dict):
            raise AIProviderResponseError(f"{provider_label} mengembalikan body JSON tidak terduga.")
        return data
    raise AIProviderError("AI_PROVIDER_UNAVAILABLE", f"{provider_label} tidak dapat dijangkau.") from last_exc
