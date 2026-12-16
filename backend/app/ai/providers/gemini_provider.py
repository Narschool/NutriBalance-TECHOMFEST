from __future__ import annotations

import base64
import io
import json
import logging

from PIL import Image

from app.ai.evaluators.vision_validator import (
    InvalidVisionPayloadError,
    validate_and_parse_vision_json,
)
from app.ai.prompts.food_recognition import FOOD_VISION_SYSTEM_PROMPT
from app.ai.providers.base import (
    AIProviderError,
    AIProviderRateLimitError,
    AIProviderResponseError,
    AIProviderTimeoutError,
)
from app.ai.providers.http_utils import post_json_with_retry
from app.ai.schemas.explanation import (
    NutritionInsightInput,
    NutritionInsightOutput,
    StressExplanationInput,
    StressExplanationOutput,
)
from app.ai.schemas.vision import RawVisionOutput

logger = logging.getLogger("nutribalance.ai.gemini")

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
GEMINI_FALLBACK_MODELS: tuple[str, ...] = (
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite-preview",
    "gemini-3-flash-preview",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
)


def _candidate_models(primary: str) -> list[str]:
    ordered = [primary.strip() or DEFAULT_GEMINI_MODEL, *GEMINI_FALLBACK_MODELS]
    seen: set[str] = set()
    result: list[str] = []
    for m in ordered:
        if m and m not in seen:
            seen.add(m)
            result.append(m)
    return result


def _post_gemini_with_fallback(
    *,
    api_key: str,
    primary_model: str,
    payload: dict,
    timeout_seconds: float,
) -> tuple[dict, str]:
    """Call Gemini generateContent with automatic fallback across Gemini flash models on 503/429/404."""
    headers = {"x-goog-api-key": api_key, "Content-Type": "application/json"}
    last_exc: Exception | None = None
    candidates = _candidate_models(primary_model)
    for idx, model in enumerate(candidates):
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent"
        )
        try:
            data = post_json_with_retry(
                url,
                headers=headers,
                payload=payload,
                timeout_seconds=timeout_seconds,
                provider_label=f"Gemini({model})",
            )
            return data, model
        except AIProviderResponseError as exc:
            # Never retry other models if the API key itself is rejected (401/403).
            msg = str(exc)
            if "HTTP 401" in msg or "HTTP 403" in msg:
                raise
            last_exc = exc
            if idx + 1 < len(candidates):
                logger.warning(
                    "Gemini model %s gagal (%s), beralih ke fallback %s",
                    model,
                    msg,
                    candidates[idx + 1],
                )
        except (AIProviderRateLimitError, AIProviderTimeoutError, AIProviderError) as exc:
            last_exc = exc
            if idx + 1 < len(candidates):
                logger.warning(
                    "Gemini model %s tidak tersedia (%s), beralih ke fallback %s",
                    model,
                    exc,
                    candidates[idx + 1],
                )
    if last_exc is not None:
        raise last_exc
    raise AIProviderError("AI_PROVIDER_UNAVAILABLE", "Gemini tidak dapat dijangkau.")


def _extract_gemini_text(data: dict) -> str:
    parts = data["candidates"][0]["content"]["parts"]
    # Prefer non-thought text parts for Gemini 3.x thinking models
    for part in parts:
        if part.get("text") and not part.get("thought"):
            return str(part["text"])
    return next(str(p["text"]) for p in parts if p.get("text"))


class GeminiVisionProvider:
    provider_name = "gemini"

    def __init__(self, api_key: str, model_name: str, timeout_seconds: int = 60) -> None:
        self.api_key = api_key
        self.model_version = model_name or DEFAULT_GEMINI_MODEL
        self.timeout_seconds = timeout_seconds

    def _optimize_image(self, image_bytes: bytes, mime_type: str) -> tuple[bytes, str]:
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                img = img.convert("RGB")
                img.thumbnail((1024, 1024), Image.LANCZOS)
                out = io.BytesIO()
                img.save(out, format="JPEG", quality=88)
                return out.getvalue(), "image/jpeg"
        except Exception:
            return image_bytes, mime_type

    def recognize_food(self, image_bytes: bytes, mime_type: str) -> RawVisionOutput:
        opt_bytes, opt_mime = self._optimize_image(image_bytes, mime_type)
        b64 = base64.b64encode(opt_bytes).decode("ascii")
        payload = {
            "systemInstruction": {"parts": [{"text": FOOD_VISION_SYSTEM_PROMPT}]},
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"inlineData": {"mimeType": opt_mime, "data": b64}},
                        {
                            "text": (
                                "Identifikasi setiap makanan, lauk, sayur, sambal/saus, buah, "
                                "atau minuman yang terlihat secara terpisah per komponen "
                                "(jangan gabungkan satu piring campuran menjadi satu item) "
                                "dengan estimasi porsi gram yang realistis untuk satu porsi piring. "
                                "Kembalikan HANYA JSON valid sesuai skema system prompt."
                            )
                        },
                    ],
                }
            ],
            "generationConfig": {
                "responseMimeType": "application/json",
                "temperature": 0.2,
                "maxOutputTokens": 2048,
            },
        }
        data, used_model = _post_gemini_with_fallback(
            api_key=self.api_key,
            primary_model=self.model_version,
            payload=payload,
            timeout_seconds=float(self.timeout_seconds),
        )
        self.model_version = used_model
        try:
            text = _extract_gemini_text(data)
            return validate_and_parse_vision_json(text)
        except (KeyError, IndexError, StopIteration, InvalidVisionPayloadError) as exc:
            raise AIProviderResponseError(f"Gemini mengembalikan respons tidak valid: {exc}") from exc


class GeminiExplanationProvider:
    provider_name = "gemini"

    def __init__(self, api_key: str, model_name: str, timeout_seconds: int = 30) -> None:
        self.api_key = api_key
        self.model_version = model_name or DEFAULT_GEMINI_MODEL
        self.timeout_seconds = timeout_seconds

    def _call_json(self, system_prompt: str, user_prompt: str) -> dict:
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "temperature": 0.3,
                "maxOutputTokens": 700,
            },
        }
        data, used_model = _post_gemini_with_fallback(
            api_key=self.api_key,
            primary_model=self.model_version,
            payload=payload,
            timeout_seconds=float(self.timeout_seconds),
        )
        self.model_version = used_model
        text = _extract_gemini_text(data).strip()
        return json.loads(text)

    def explain_stress_support(self, context: StressExplanationInput) -> StressExplanationOutput:
        parsed = self._call_json(
            system_prompt=(
                "Kamu adalah asisten pendamping kesejahteraan mahasiswa NutriBalance (non-klinis). "
                "Jangan pernah mendiagnosis atau menyarankan obat. Kembalikan JSON: "
                '{"explanation_text": "<2-3 kalimat suportif hangat dalam bahasa Indonesia>"}.'
            ),
            user_prompt=(
                f"Mood: {context.mood_state}, stres: {context.stress_level}/5, "
                f"beban kuliah: {context.academic_workload}/5. "
                f"Pesan dasar: {context.base_validation_message}. "
                f"Langkah disarankan: {', '.join(context.supportive_actions[:3])}."
            ),
        )
        text = str(parsed.get("explanation_text", "")).strip() or context.base_validation_message
        return StressExplanationOutput(explanation_text=text, used_llm=True)

    def explain_nutrition_insight(
        self, context: NutritionInsightInput
    ) -> NutritionInsightOutput:
        parsed = self._call_json(
            system_prompt=(
                "Kamu adalah asisten edukasi gizi NutriBalance berbahasa Indonesia yang suportif "
                "dan non-klinis. Jangan mendiagnosis defisiensi dan jangan mengarang angka gizi baru. "
                "Kembalikan HANYA JSON dengan skema: "
                '{"headline": "<singkat maks 10 kata>", "insight_text": "<2 kalimat praktis>", '
                '"practical_tips": ["<tip 1>", "<tip 2>"]}.'
            ),
            user_prompt=(
                f"Tanggal: {context.summary_date}, catatan makan: {context.recorded_meal_count}, "
                f"fokus nutrisi: {', '.join(context.focus_nutrients[:3])}, "
                f"ringkasan celah: {' '.join(context.top_gaps_summary[:2])}, "
                f"rekomendasi pangan lokal: {', '.join(context.recommended_foods[:4])}, "
                f"catatan sinergi: {' '.join(context.synergy_notes[:1])}."
            ),
        )
        headline = str(parsed.get("headline", "")).strip() or "Lengkapi gizi harianmu bertahap"
        insight_text = str(parsed.get("insight_text", "")).strip()
        tips = [str(t).strip() for t in parsed.get("practical_tips", []) if str(t).strip()][:3]
        if not insight_text:
            raise ValueError("Empty insight_text from Gemini")
        return NutritionInsightOutput(
            headline=headline,
            insight_text=insight_text,
            practical_tips=tips,
            used_llm=True,
        )
