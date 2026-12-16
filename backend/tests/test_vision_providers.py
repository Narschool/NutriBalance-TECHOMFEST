"""Tes regresi provider Vision asli (bukan mock).

Memastikan:
- Provider non-mock yang dikonfigurasi tapi tidak tersedia GAGAL EKSPLISIT
  (AIProviderError), tidak pernah diam-diam jatuh ke MockVisionProvider.
- Anthropic provider mem-parsing blok teks meskipun ada blok non-teks.
- Validator tahan terhadap JSON dibungkus markdown / preamble.
- Ambang auto-match TKPI: skor lemah tidak dipaksa cocok.
"""

from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from app.ai.evaluators.vision_validator import validate_and_parse_vision_json
from app.ai.pipelines.food_recognition import AUTO_MATCH_MIN_SCORE, best_auto_match
from app.ai.providers.base import AIProviderError
from app.core.config import get_settings


class VisionProviderFactoryTests(unittest.TestCase):
    def setUp(self) -> None:
        get_settings.cache_clear()

    def tearDown(self) -> None:
        get_settings.cache_clear()
        for key in ("AI_VISION_PROVIDER", "VISION_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY"):
            os.environ.pop(key, None)

    def test_non_mock_without_key_fails_explicitly_not_mock(self) -> None:
        # Isolasi dari backend/.env lokal (yang kini berisi kunci): kosongkan
        # kedua sumber kunci, lalu provider non-mock wajib gagal eksplisit.
        os.environ["AI_VISION_PROVIDER"] = "anthropic"
        os.environ["VISION_API_KEY"] = ""
        os.environ.pop("ANTHROPIC_API_KEY", None)
        get_settings.cache_clear()
        from app.ai.providers.factory import get_vision_provider

        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": ""}, clear=False):
            get_settings.cache_clear()
            with self.assertRaises(AIProviderError):
                get_vision_provider()

    def test_ollama_provider_selected_without_api_key(self) -> None:
        os.environ["AI_VISION_PROVIDER"] = "ollama"
        get_settings.cache_clear()
        from app.ai.providers.factory import get_vision_provider
        from app.ai.providers.ollama_provider import OllamaVisionProvider

        provider = get_vision_provider()
        self.assertIsInstance(provider, OllamaVisionProvider)
        self.assertEqual(provider.provider_name, "ollama")


class VisionValidatorRobustnessTests(unittest.TestCase):
    def test_parses_markdown_wrapped_and_preamble_json(self) -> None:
        raw = (
            'Berikut hasil identifikasi fotonya:\n```json\n'
            '{"status":"completed","overall_confidence":0.9,'
            '"detected_items":[{"food_name":"Nasi Goreng","confidence":0.9,'
            '"estimated_portion_grams":180,"portion_uncertainty":"medium"}],'
            '"warnings":[]}\n```'
        )
        parsed = validate_and_parse_vision_json(raw)
        self.assertEqual(parsed.detected_items[0].food_name, "Nasi Goreng")

    def test_normalizes_local_vlm_quirks(self) -> None:
        raw = (
            '{"items":['
            '{"name":"Ayam Goreng Kremes","confidence":92,"grams":"110g"},'
            '{"food":"Nasi Putih","confidence":0.95,"estimated_portion_grams":150}'
            ']}'
        )
        parsed = validate_and_parse_vision_json(raw)
        self.assertEqual(parsed.status, "completed")
        self.assertEqual(len(parsed.detected_items), 2)
        self.assertEqual(parsed.detected_items[0].food_name, "Ayam Goreng Kremes")
        self.assertAlmostEqual(parsed.detected_items[0].confidence, 0.92)
        self.assertAlmostEqual(parsed.detected_items[0].estimated_portion_grams, 110.0)

    def test_anthropic_skips_non_text_blocks(self) -> None:
        from app.ai.providers.anthropic_provider import AnthropicVisionProvider

        fake = {
            "content": [
                {"type": "thinking", "thinking": "..."},
                {
                    "type": "text",
                    "text": (
                        '{"status":"completed","overall_confidence":0.9,'
                        '"detected_items":[{"food_name":"Telur Ceplok","confidence":0.95,'
                        '"estimated_portion_grams":55,"portion_uncertainty":"low"}],'
                        '"warnings":[]}'
                    ),
                },
            ]
        }
        provider = AnthropicVisionProvider(api_key="test-key", model_name="claude-sonnet-4-20250514")
        with patch(
            "app.ai.providers.anthropic_provider.post_json_with_retry", return_value=fake
        ):
            out = provider.recognize_food(b"fake-image-bytes", "image/jpeg")
        self.assertEqual(out.detected_items[0].food_name, "Telur Ceplok")


class AutoMatchThresholdTests(unittest.TestCase):
    def test_weak_match_not_auto_matched(self) -> None:
        weak = [{"food_id": "x", "name_id": "Nasi Putih", "match_score": 0.5}]
        self.assertIsNone(best_auto_match(weak))

    def test_strong_match_auto_matched(self) -> None:
        strong = [{"food_id": "x", "name_id": "Telur Ceplok", "match_score": max(AUTO_MATCH_MIN_SCORE, 0.9)}]
        self.assertIsNotNone(best_auto_match(strong))


if __name__ == "__main__":
    unittest.main()
