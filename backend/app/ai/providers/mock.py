from __future__ import annotations

import io

from PIL import Image, ImageStat

from app.ai.schemas.explanation import (
    NutritionInsightInput,
    NutritionInsightOutput,
    StressExplanationInput,
    StressExplanationOutput,
)
from app.ai.schemas.vision import RawDetectedFoodItem, RawDetectedIngredient, RawVisionOutput


class MockVisionProvider:
    """Deterministic offline vision adapter for development & testing without API keys."""

    provider_name = "mock_vision"
    model_version = "mock-v1.0"

    def recognize_food(self, image_bytes: bytes, mime_type: str) -> RawVisionOutput:
        # Basic deterministic variance check to simulate blurry/blank image detection
        with Image.open(io.BytesIO(image_bytes)) as img:
            gray = img.convert("L")
            stddev = ImageStat.Stat(gray).stddev[0]

        if stddev < 0.5:
            # Uniform/blank image check (note: tests can pass colorful or noisy images for positive recognition)
            return RawVisionOutput(
                status="image_too_blurry",
                overall_confidence=0.15,
                detected_items=[],
                warnings=[
                    "Image appears uniform or too blurry to identify foods reliably. "
                    "Please retake the photo or enter foods manually."
                ],
            )

        return RawVisionOutput(
            status="completed",
            overall_confidence=0.88,
            detected_items=[
                RawDetectedFoodItem(
                    food_name="Nasi Putih",
                    confidence=0.94,
                    estimated_portion_grams=150.0,
                    portion_uncertainty="medium",
                    ingredients=[
                        RawDetectedIngredient(
                            ingredient_name="Nasi Putih",
                            confidence=0.94,
                            estimated_grams=150.0,
                        )
                    ],
                ),
                RawDetectedFoodItem(
                    food_name="Tempe Kedelai Goreng",
                    confidence=0.89,
                    estimated_portion_grams=50.0,
                    portion_uncertainty="medium",
                    ingredients=[
                        RawDetectedIngredient(
                            ingredient_name="Tempe",
                            confidence=0.89,
                            estimated_grams=50.0,
                        )
                    ],
                ),
                RawDetectedFoodItem(
                    food_name="Bayam Rebus",
                    confidence=0.82,
                    estimated_portion_grams=80.0,
                    portion_uncertainty="high",
                    ingredients=[
                        RawDetectedIngredient(
                            ingredient_name="Bayam",
                            confidence=0.82,
                            estimated_grams=80.0,
                        )
                    ],
                ),
            ],
            warnings=[
                "Visual portion estimates are approximate. Please review and adjust grams before confirming."
            ],
        )


class TemplateExplanationProvider:
    """Deterministic non-LLM template explanation provider for stress support."""

    provider_name = "template_rules"
    model_version = "template-v1.0"

    def explain_stress_support(self, context: StressExplanationInput) -> StressExplanationOutput:
        actions = "; ".join(context.supportive_actions[:2])
        mood_id = {
            "happy": "senang",
            "calm": "tenang",
            "tired": "lelah",
            "stressed": "tertekan",
            "anxious": "cemas",
            "overwhelmed": "kewalahan",
            "low": "sedang turun",
        }.get(context.mood_state, context.mood_state)
        text = (
            f"Terima kasih sudah mengecek kondisimu di {context.time_of_day} hari ini. "
            f"Saat suasana hati terasa {mood_id} (stres {context.stress_level}/5, "
            f"beban kuliah {context.academic_workload}/5), langkah kecil yang lembut bisa membantu: "
            f"{actions}."
        )
        return StressExplanationOutput(
            explanation_text=text[:800],
            meal_suggestions=[],
            used_llm=False,
        )

    def explain_nutrition_insight(
        self, context: NutritionInsightInput
    ) -> NutritionInsightOutput:
        if context.recorded_meal_count == 0:
            return NutritionInsightOutput(
                headline="Mulai perlahan dari makanan pertamamu hari ini",
                insight_text=(
                    "Belum ada makanan yang dicatat pada tanggal ini. "
                    "Jadwal makan yang belum tercatat tidak dianggap sebagai kekurangan gizi. "
                    "Kamu bisa mulai mencatat sarapan atau makan siang dari bahan lokal TKPI 2020."
                ),
                practical_tips=[
                    "Catat satu waktu makan terlebih dahulu untuk melihat progres target AKG 2019.",
                    "Padukan sumber protein nabati (mis. tempe) dengan sayur dan buah kaya Vitamin C.",
                ],
                used_llm=False,
            )

        focus = ", ".join(context.focus_nutrients[:3]) or "keseimbangan makronutrien"
        foods = ", ".join(context.recommended_foods[:3]) or "tempe, bayam, dan jeruk manis"
        synergy = (
            context.synergy_notes[0]
            if context.synergy_notes
            else "Memadukan sumber zat besi nabati dengan Vitamin C membantu penyerapan lebih optimal."
        )
        return NutritionInsightOutput(
            headline=f"Fokus pelengkap hari ini: {focus}",
            insight_text=(
                f"Dari {context.recorded_meal_count} waktu makan yang sudah tercatat, "
                f"kamu dapat melengkapi sisa target {focus} melalui pilihan ekonomis seperti {foods}. "
                f"{synergy}"
            ),
            practical_tips=context.top_gaps_summary[:2]
            + [
                "Hindari minum teh atau kopi berdekatan dengan makan utama "
                "bila sedang mengejar asupan zat besi."
            ],
            used_llm=False,
        )
