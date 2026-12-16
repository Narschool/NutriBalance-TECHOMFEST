from __future__ import annotations

import base64

from app.ai.evaluators.vision_validator import (
    InvalidVisionPayloadError,
    validate_and_parse_vision_json,
)
from app.ai.prompts.food_recognition import FOOD_VISION_SYSTEM_PROMPT
from app.ai.providers.base import AIProviderResponseError
from app.ai.providers.http_utils import post_json_with_retry
from app.ai.schemas.vision import RawVisionOutput


class AnthropicVisionProvider:
    provider_name = "anthropic"

    def __init__(self, api_key: str, model_name: str, timeout_seconds: int = 60) -> None:
        self.api_key = api_key
        self.model_version = model_name or "claude-sonnet-4-20250514"
        self.timeout_seconds = timeout_seconds

    def recognize_food(self, image_bytes: bytes, mime_type: str) -> RawVisionOutput:
        b64 = base64.b64encode(image_bytes).decode("ascii")
        payload = {
            "model": self.model_version,
            "max_tokens": 1500,
            "system": FOOD_VISION_SYSTEM_PROMPT,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": mime_type,
                                "data": b64,
                            },
                        },
                        {
                            "type": "text",
                            "text": (
                                "Identifikasi semua makanan yang terlihat per komponen terpisah "
                                "(jangan gabungkan satu piring campuran menjadi satu item) dan "
                                "kembalikan HANYA JSON valid sesuai skema."
                            ),
                        },
                    ],
                }
            ],
        }
        data = post_json_with_retry(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": self.api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            payload=payload,
            timeout_seconds=float(self.timeout_seconds),
            provider_label="Anthropic",
        )
        # Anthropic dapat mengembalikan blok non-teks (mis. thinking); ambil blok teks pertama yang ada.
        text_blocks = [
            str(b.get("text", ""))
            for b in data.get("content", [])
            if isinstance(b, dict) and b.get("type") == "text" and b.get("text")
        ]
        if not text_blocks:
            raise AIProviderResponseError("Anthropic tidak mengembalikan blok teks.")
        try:
            return validate_and_parse_vision_json(text_blocks[0])
        except InvalidVisionPayloadError as exc:
            raise AIProviderResponseError(str(exc)) from exc
