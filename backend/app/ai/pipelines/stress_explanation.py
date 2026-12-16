from __future__ import annotations

from app.ai.providers.factory import get_explanation_provider
from app.ai.providers.mock import TemplateExplanationProvider
from app.ai.schemas.explanation import StressExplanationInput, StressExplanationOutput


def generate_stress_explanation(context: StressExplanationInput) -> StressExplanationOutput:
    provider = get_explanation_provider()
    try:
        return provider.explain_stress_support(context)
    except Exception:
        return TemplateExplanationProvider().explain_stress_support(context)
