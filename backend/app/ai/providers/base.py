from __future__ import annotations

from typing import Protocol

from app.ai.schemas.explanation import (
    NutritionInsightInput,
    NutritionInsightOutput,
    StressExplanationInput,
    StressExplanationOutput,
)
from app.ai.schemas.vision import RawVisionOutput


class AIProviderError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


class AIProviderTimeoutError(AIProviderError):
    def __init__(self, message: str = "AI provider request timed out.") -> None:
        super().__init__("AI_TIMEOUT", message)


class AIProviderRateLimitError(AIProviderError):
    def __init__(self, message: str = "AI provider rate limit reached.") -> None:
        super().__init__("AI_RATE_LIMITED", message)


class AIProviderResponseError(AIProviderError):
    def __init__(self, message: str = "Invalid AI provider response.") -> None:
        super().__init__("INVALID_AI_RESPONSE", message)


class VisionProvider(Protocol):
    provider_name: str
    model_version: str

    def recognize_food(self, image_bytes: bytes, mime_type: str) -> RawVisionOutput: ...


class LLMExplanationProvider(Protocol):
    provider_name: str
    model_version: str

    def explain_stress_support(
        self, context: StressExplanationInput
    ) -> StressExplanationOutput: ...

    def explain_nutrition_insight(
        self, context: NutritionInsightInput
    ) -> NutritionInsightOutput: ...
