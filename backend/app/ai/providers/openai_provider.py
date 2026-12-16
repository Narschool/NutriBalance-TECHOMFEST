from __future__ import annotations

import base64
import json

import httpx

from app.ai.evaluators.vision_validator import (
    InvalidVisionPayloadError,
    validate_and_parse_vision_json,
)
from app.ai.prompts.food_recognition import FOOD_VISION_SYSTEM_PROMPT
from app.ai.prompts.nutrition_insight import NUTRITION_INSIGHT_SYSTEM_PROMPT
from app.ai.prompts.stress_support import STRESS_SUPPORT_SYSTEM_PROMPT
from app.ai.providers.base import AIProviderResponseError
from app.ai.providers.http_utils import post_json_with_retry
from app.ai.schemas.explanation import (
    NutritionInsightInput,
    NutritionInsightOutput,
    StressExplanationInput,
    StressExplanationOutput,
)
from app.ai.schemas.vision import RawVisionOutput


class OpenAIVisionProvider:
    provider_name = "openai"

    def __init__(self, api_key: str, model_name: str, timeout_seconds: int = 60) -> None:
        self.api_key = api_key
        self.model_version = model_name or "gpt-4o-mini"
        self.timeout_seconds = timeout_seconds

    def recognize_food(self, image_bytes: bytes, mime_type: str) -> RawVisionOutput:
        b64 = base64.b64encode(image_bytes).decode("ascii")
        payload = {
            "model": self.model_version,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": FOOD_VISION_SYSTEM_PROMPT},
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                "Identifikasi semua makanan yang terlihat per komponen terpisah "
                                "(jangan gabungkan satu piring campuran menjadi satu item), "
                                "estimasi gram per item, dan kembalikan HANYA JSON sesuai skema."
                            ),
                        },
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:{mime_type};base64,{b64}"},
                        },
                    ],
                },
            ],
            "max_tokens": 1500,
            "temperature": 0.2,
        }
        data = post_json_with_retry(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
            },
            payload=payload,
            timeout_seconds=float(self.timeout_seconds),
            provider_label="OpenAI",
        )
        try:
            content = data["choices"][0]["message"]["content"]
            return validate_and_parse_vision_json(str(content))
        except (KeyError, IndexError, TypeError, InvalidVisionPayloadError) as exc:
            raise AIProviderResponseError(str(exc)) from exc


class OpenAIExplanationProvider:
    provider_name = "openai"

    def __init__(self, api_key: str, model_name: str, timeout_seconds: int = 15) -> None:
        self.api_key = api_key
        self.model_version = model_name or "gpt-4o-mini"
        self.timeout_seconds = timeout_seconds

    def explain_stress_support(self, context: StressExplanationInput) -> StressExplanationOutput:
        user_msg = (
            f"Rule={context.rule_code}; Mood={context.mood_state}; "
            f"Stress={context.stress_level}/5; Workload={context.academic_workload}/5; "
            f"Approved guidance={context.base_validation_message}"
        )
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    json={
                        "model": self.model_version,
                        "messages": [
                            {"role": "system", "content": STRESS_SUPPORT_SYSTEM_PROMPT},
                            {"role": "user", "content": user_msg},
                        ],
                        "max_tokens": 220,
                    },
                )
            resp.raise_for_status()
            text = resp.json()["choices"][0]["message"]["content"].strip()
            return StressExplanationOutput(explanation_text=text[:800], used_llm=True)
        except Exception as exc:
            raise AIProviderResponseError("OpenAI explanation call failed.") from exc

    def explain_nutrition_insight(
        self, context: NutritionInsightInput
    ) -> NutritionInsightOutput:
        user_msg = (
            f"Date={context.summary_date}; Meals={context.recorded_meal_count}; "
            f"Focus={context.focus_nutrients}; Gaps={context.top_gaps_summary}; "
            f"Candidates={context.recommended_foods}; Synergy={context.synergy_notes}"
        )
        try:
            with httpx.Client(timeout=self.timeout_seconds) as client:
                resp = client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                    json={
                        "model": self.model_version,
                        "response_format": {"type": "json_object"},
                        "messages": [
                            {"role": "system", "content": NUTRITION_INSIGHT_SYSTEM_PROMPT},
                            {"role": "user", "content": user_msg},
                        ],
                        "max_tokens": 320,
                    },
                )
            resp.raise_for_status()
            raw = resp.json()["choices"][0]["message"]["content"]
            parsed = json.loads(raw)
            return NutritionInsightOutput(
                headline=str(parsed["headline"])[:160],
                insight_text=str(parsed["insight_text"])[:1000],
                practical_tips=[str(x)[:180] for x in list(parsed.get("practical_tips", []))[:3]],
                used_llm=True,
            )
        except Exception as exc:
            raise AIProviderResponseError("OpenAI nutrition insight call failed.") from exc
