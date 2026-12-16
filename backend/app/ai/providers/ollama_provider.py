"""Provider Vision lokal via Ollama (mis. qwen2.5vl:3b, llava, gemma3).

Model ini menganalisis piksel gambar asli secara lokal — bukan mock/statis.
Tidak memerlukan API key. Dipakai ketika AI_VISION_PROVIDER=ollama.
"""

from __future__ import annotations

import base64
import io
import logging

from PIL import Image, ImageStat

from app.ai.evaluators.vision_validator import (
    InvalidVisionPayloadError,
    validate_and_parse_vision_json,
)
from app.ai.providers.base import AIProviderResponseError
from app.ai.providers.http_utils import post_json_with_retry
from app.ai.schemas.vision import RawVisionOutput

logger = logging.getLogger("nutribalance.ai.ollama")

OLLAMA_VISION_JSON_SCHEMA = {
    "type": "object",
    "properties": {
        "has_food": {"type": "boolean"},
        "detected_items": {
            "type": "array",
            "maxItems": 6,
            "items": {
                "type": "object",
                "properties": {
                    "food_name": {"type": "string"},
                    "confidence": {"type": "number"},
                    "estimated_portion_grams": {"type": "number"},
                },
                "required": [
                    "food_name",
                    "confidence",
                    "estimated_portion_grams",
                ],
            },
        },
    },
    "required": ["has_food", "detected_items"],
}

OLLAMA_USER_PROMPT = (
    "Inspect this photo carefully and list EVERY distinct visible food, side dish, "
    "vegetable, sauce, fruit, snack, or drink on the plate or table separately. "
    "Look closely at actual color and cooking style (for example distinguish plain white rice "
    "from fried rice, fried chicken from grilled chicken, chili sauce or sambal in small bowls, "
    "and separate sliced vegetables like cucumber, tomato, and lettuce). "
    "List each distinct visible item ONCE (max 6 items, NO duplicates, NEVER invent unseen items). "
    "Use a concise specific food name in English or Indonesian without slashes. "
    "Provide realistic single-plate estimated_portion_grams (e.g. rice/noodles ~100-180g, "
    "meat/egg ~55-140g, side vegetables/garnish ~15-60g, sambal/sauce ~15-30g) "
    "and confidence between 0.6 and 0.98. "
    "If no food or drink is visible at all, set has_food to false and detected_items to []."
)


class OllamaVisionProvider:
    provider_name = "ollama"

    def __init__(self, host: str, model_name: str, timeout_seconds: int = 180) -> None:
        self.host = (host or "http://localhost:11434").rstrip("/")
        self.model_version = model_name or "qwen2.5vl:3b"
        self.timeout_seconds = timeout_seconds

    def _is_uniform_or_blank(self, image_bytes: bytes) -> bool:
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                gray = img.convert("L")
                stddev = ImageStat.Stat(gray).stddev[0]
                return stddev < 1.0
        except Exception:
            return False

    def _downscale_for_local_vision(self, image_bytes: bytes, mime_type: str) -> bytes:
        """Perkecil gambar ke maks 448px agar inferensi Metal/CPU lokal cepat & tajam."""
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                img = img.convert("RGB")
                img.thumbnail((448, 448), Image.LANCZOS)
                out = io.BytesIO()
                img.save(out, format="JPEG", quality=88)
                return out.getvalue()
        except Exception:
            logger.warning("Gagal menurunkan resolusi gambar untuk Ollama; memakai bytes asli.")
            return image_bytes

    def recognize_food(self, image_bytes: bytes, mime_type: str) -> RawVisionOutput:
        if self._is_uniform_or_blank(image_bytes):
            return RawVisionOutput(
                status="image_too_blurry",
                overall_confidence=0.15,
                detected_items=[],
                warnings=[
                    "Foto tampak kosong atau terlalu buram untuk mengenali makanan. "
                    "Silakan ambil ulang foto atau catat secara manual."
                ],
            )

        image_bytes = self._downscale_for_local_vision(image_bytes, mime_type)
        b64 = base64.b64encode(image_bytes).decode("ascii")
        payload = {
            "model": self.model_version,
            "stream": False,
            "keep_alive": "15m",
            "format": OLLAMA_VISION_JSON_SCHEMA,
            "options": {
                "temperature": 0.15,
                "repeat_penalty": 1.12,
                "num_ctx": 2048,
                "num_predict": 320,
            },
            "messages": [
                {
                    "role": "user",
                    "content": OLLAMA_USER_PROMPT,
                    "images": [b64],
                },
            ],
        }
        data = post_json_with_retry(
            f"{self.host}/api/chat",
            headers={"Content-Type": "application/json"},
            payload=payload,
            timeout_seconds=float(self.timeout_seconds),
            provider_label="Ollama",
        )
        try:
            content = str(data.get("message", {}).get("content", "") or "")
            return validate_and_parse_vision_json(content)
        except InvalidVisionPayloadError as exc:
            raise AIProviderResponseError(f"Ollama mengembalikan output tidak valid: {exc}") from exc
