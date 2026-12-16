from __future__ import annotations

import logging
import os

from app.ai.providers.anthropic_provider import AnthropicVisionProvider
from app.ai.providers.base import AIProviderError, LLMExplanationProvider, VisionProvider
from app.ai.providers.gemini_provider import (
    DEFAULT_GEMINI_MODEL,
    GeminiExplanationProvider,
    GeminiVisionProvider,
)
from app.ai.providers.mock import MockVisionProvider, TemplateExplanationProvider
from app.ai.providers.ollama_provider import OllamaVisionProvider
from app.ai.providers.openai_provider import OpenAIExplanationProvider, OpenAIVisionProvider
from app.core.config import get_settings

logger = logging.getLogger("nutribalance.ai")


def _configured_key(settings, specific_attr: str, *env_names: str) -> str | None:
    value = getattr(settings, specific_attr, None)
    if value:
        return str(value)
    for name in env_names:
        env_value = os.environ.get(name)
        if env_value:
            return env_value
    return None


def get_vision_provider() -> VisionProvider:
    """Pilih provider vision berdasarkan konfigurasi.

    Aturan:
    - `mock` eksplisit -> MockVisionProvider (hanya untuk test/offline sengaja).
    - Provider non-mock yang Dikonfigurasikan tetapi kunci/host/model-nya
      tidak tersedia -> raise AIProviderError (gagal eksplisit), TIDAK PERNAH
      diam-diam jatuh ke mock yang mengarang Nasi Putih/Tempe/Bayam.
    - `ollama` tidak memerlukan API key (model vision lokal).
    """
    settings = get_settings()
    provider = (settings.AI_VISION_PROVIDER or "mock").strip().lower()

    if provider == "mock":
        return MockVisionProvider()

    timeout = int(settings.AI_REQUEST_TIMEOUT_SECONDS or 60)

    if provider == "ollama":
        return OllamaVisionProvider(
            host=settings.OLLAMA_HOST or "http://localhost:11434",
            model_name=settings.OLLAMA_VISION_MODEL or "qwen2.5vl:3b",
            timeout_seconds=max(timeout, 180),
        )

    if provider == "openai":
        api_key = _configured_key(settings, "VISION_API_KEY", "OPENAI_API_KEY")
        if not api_key:
            raise AIProviderError(
                "AI_PROVIDER_UNAVAILABLE",
                "AI_VISION_PROVIDER=openai tetapi VISION_API_KEY/OPENAI_API_KEY belum disetel. "
                "Isi backend/.env atau set env var, lalu restart backend.",
            )
        return OpenAIVisionProvider(
            api_key=api_key,
            model_name=settings.VISION_MODEL_NAME or "gpt-4o-mini",
            timeout_seconds=timeout,
        )

    if provider == "anthropic":
        api_key = _configured_key(settings, "VISION_API_KEY", "ANTHROPIC_API_KEY")
        if not api_key:
            raise AIProviderError(
                "AI_PROVIDER_UNAVAILABLE",
                "AI_VISION_PROVIDER=anthropic tetapi VISION_API_KEY/ANTHROPIC_API_KEY belum disetel. "
                "Isi backend/.env atau set env var, lalu restart backend.",
            )
        return AnthropicVisionProvider(
            api_key=api_key,
            model_name=settings.VISION_MODEL_NAME or "claude-sonnet-4-20250514",
            timeout_seconds=timeout,
        )

    if provider == "gemini":
        api_key = _configured_key(
            settings, "VISION_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"
        )
        if not api_key:
            raise AIProviderError(
                "AI_PROVIDER_UNAVAILABLE",
                "AI_VISION_PROVIDER=gemini tetapi VISION_API_KEY/GEMINI_API_KEY belum disetel. "
                "Isi backend/.env atau set env var, lalu restart backend.",
            )
        return GeminiVisionProvider(
            api_key=api_key,
            model_name=settings.VISION_MODEL_NAME or DEFAULT_GEMINI_MODEL,
            timeout_seconds=timeout,
        )

    raise AIProviderError(
        "AI_PROVIDER_UNAVAILABLE",
        f"AI_VISION_PROVIDER={provider!r} tidak dikenal. Gunakan mock|openai|anthropic|gemini|ollama.",
    )


def get_explanation_provider() -> LLMExplanationProvider:
    settings = get_settings()
    provider = (settings.AI_EXPLANATION_PROVIDER or "template").strip().lower()
    if provider == "gemini":
        api_key = _configured_key(
            settings, "LLM_API_KEY", "VISION_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"
        )
        if api_key:
            return GeminiExplanationProvider(
                api_key=api_key,
                model_name=settings.LLM_MODEL_NAME or DEFAULT_GEMINI_MODEL,
                timeout_seconds=int(settings.AI_REQUEST_TIMEOUT_SECONDS or 30),
            )
    if provider == "openai":
        api_key = _configured_key(settings, "LLM_API_KEY", "OPENAI_API_KEY")
        if api_key:
            return OpenAIExplanationProvider(
                api_key=api_key,
                model_name=settings.LLM_MODEL_NAME or "gpt-4o-mini",
                timeout_seconds=int(settings.AI_REQUEST_TIMEOUT_SECONDS or 60),
            )
    return TemplateExplanationProvider()
