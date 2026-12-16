from __future__ import annotations

from app.ai.providers.factory import get_explanation_provider
from app.ai.providers.mock import TemplateExplanationProvider
from app.ai.schemas.explanation import NutritionInsightInput, NutritionInsightOutput


def generate_nutrition_insight(
    context: NutritionInsightInput,
) -> tuple[NutritionInsightOutput, str, str]:
    provider = get_explanation_provider()
    try:
        output = provider.explain_nutrition_insight(context)
        return output, provider.provider_name, provider.model_version
    except Exception:
        fallback = TemplateExplanationProvider()
        return (
            fallback.explain_nutrition_insight(context),
            fallback.provider_name,
            fallback.model_version,
        )
