from __future__ import annotations

import logging

from app.ai.providers.factory import get_explanation_provider
from app.ai.providers.mock import TemplateExplanationProvider
from app.ai.schemas.explanation import StressExplanationInput, StressExplanationOutput

logger = logging.getLogger("nutribalance.ai.stress_explanation")


def generate_stress_explanation(context: StressExplanationInput) -> StressExplanationOutput:
    provider = get_explanation_provider()
    try:
        return provider.explain_stress_support(context)
    except Exception as exc:
        logger.warning(
            "Stress support LLM fallback triggered (%s): %s",
            type(exc).__name__,
            str(exc)[:200],
        )
        return TemplateExplanationProvider().explain_stress_support(context)
