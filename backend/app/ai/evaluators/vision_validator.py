from __future__ import annotations

import json
import re

from pydantic import ValidationError

from app.ai.schemas.vision import RawVisionOutput

_INJECTION_PATTERNS = re.compile(
    r"(ignore\s+previous\s+instructions|<script|system\s+prompt|drop\s+table)",
    re.IGNORECASE,
)


class InvalidVisionPayloadError(ValueError):
    """Dijung kirim ketika output provider vision melanggar skema / invariant keamanan."""


def _extract_json_text(raw_text: str) -> str:
    """Ekstrak teks JSON dari respons model yang mungkin dibungkus markdown / preamble.

    Provider vision lokal (mis. Ollama/LLaVA) sering membalas dengan blok
    ```json ... ``` atau kalimat pembuka. Fungsi ini mengambil substring JSON
    objek {...} yang paling masuk akal tanpa mengubah angka/fakta di dalamnya.
    """
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.DOTALL).strip()
    try:
        json.loads(cleaned)
        return cleaned
    except json.JSONDecodeError:
        pass
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start >= 0 and end > start:
        return cleaned[start : end + 1]
    return cleaned


def _parse_float(value: object, default: float) -> float:
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        m = re.search(r"(\d+(?:\.\d+)?)", value.replace(",", "."))
        if m:
            return float(m.group(1))
    return default


def _normalize_confidence(value: object, default: float = 0.8) -> float:
    val = _parse_float(value, default)
    if val > 1.0:
        val = val / 100.0
    return max(0.0, min(1.0, round(val, 3)))


def _normalize_vision_payload(raw_payload: object) -> dict:
    """Normalisasi variasi minor JSON dari model VLM lokal/cloud tanpa mengubah fakta deteksi."""
    if isinstance(raw_payload, list):
        raw_payload = {"status": "completed", "detected_items": raw_payload}
    if not isinstance(raw_payload, dict):
        raise InvalidVisionPayloadError("Vision provider returned non-object JSON payload.")

    raw_items = (
        raw_payload.get("detected_items")
        or raw_payload.get("items")
        or raw_payload.get("foods")
        or raw_payload.get("food_items")
        or []
    )
    if not isinstance(raw_items, list):
        raw_items = []

    norm_items: list[dict] = []
    for entry in raw_items:
        if isinstance(entry, str) and entry.strip():
            norm_items.append(
                {
                    "food_name": entry.strip()[:160],
                    "confidence": 0.78,
                    "estimated_portion_grams": 100.0,
                    "portion_uncertainty": "medium",
                    "ingredients": [],
                }
            )
            continue
        if not isinstance(entry, dict):
            continue
        name = str(
            entry.get("food_name")
            or entry.get("name")
            or entry.get("item_name")
            or entry.get("food")
            or entry.get("label")
            or ""
        ).strip()
        if not name:
            continue
        conf = _normalize_confidence(entry.get("confidence"), 0.8)
        grams = _parse_float(
            entry.get("estimated_portion_grams")
            or entry.get("portion_grams")
            or entry.get("grams")
            or entry.get("weight_g"),
            100.0,
        )
        if grams <= 0:
            grams = 100.0
        grams = min(5000.0, round(grams, 1))
        unc = str(entry.get("portion_uncertainty") or "medium").strip().lower()
        if unc not in {"low", "medium", "high"}:
            unc = "medium"

        raw_ings = entry.get("ingredients") or []
        norm_ings: list[dict] = []
        if isinstance(raw_ings, list):
            for ing in raw_ings:
                if isinstance(ing, str) and ing.strip():
                    norm_ings.append(
                        {
                            "ingredient_name": ing.strip()[:120],
                            "confidence": conf,
                            "estimated_grams": max(5.0, round(grams / max(1, len(raw_ings)), 1)),
                        }
                    )
                elif isinstance(ing, dict):
                    ing_name = str(
                        ing.get("ingredient_name") or ing.get("name") or ""
                    ).strip()
                    if not ing_name:
                        continue
                    ing_grams = _parse_float(
                        ing.get("estimated_grams") or ing.get("grams"),
                        max(5.0, round(grams / max(1, len(raw_ings)), 1)),
                    )
                    if ing_grams <= 0:
                        ing_grams = 20.0
                    norm_ings.append(
                        {
                            "ingredient_name": ing_name[:120],
                            "confidence": _normalize_confidence(ing.get("confidence"), conf),
                            "estimated_grams": min(5000.0, round(ing_grams, 1)),
                        }
                    )

        norm_items.append(
            {
                "food_name": name[:160],
                "confidence": conf,
                "estimated_portion_grams": grams,
                "portion_uncertainty": unc,
                "ingredients": norm_ings,
            }
        )

    # Deduplikasi nama makanan yang berulang dari VLM (pertahankan confidence tertinggi)
    deduped_map: dict[str, dict] = {}
    for item in norm_items:
        key = item["food_name"].strip().lower()
        existing = deduped_map.get(key)
        if existing is None or item["confidence"] > existing["confidence"]:
            deduped_map[key] = item
    norm_items = list(deduped_map.values())

    has_food_flag = raw_payload.get("has_food")
    raw_status = str(raw_payload.get("status") or "").strip().lower()
    valid_statuses = {"completed", "image_too_blurry", "no_food_detected", "unsupported_food"}
    if has_food_flag is False:
        raw_status = "no_food_detected"
        norm_items = []
    elif raw_status not in valid_statuses:
        raw_status = "completed" if norm_items else "no_food_detected"
    elif raw_status == "completed" and not norm_items:
        raw_status = "no_food_detected"

    default_overall = (
        round(sum(i["confidence"] for i in norm_items) / len(norm_items), 3)
        if norm_items
        else 0.3
    )
    overall = _normalize_confidence(raw_payload.get("overall_confidence"), default_overall)

    raw_warnings = raw_payload.get("warnings")
    if isinstance(raw_warnings, str):
        warnings = [raw_warnings.strip()] if raw_warnings.strip() else []
    elif isinstance(raw_warnings, list):
        warnings = [str(w).strip() for w in raw_warnings if str(w).strip()]
    else:
        warnings = []

    return {
        "status": raw_status,
        "overall_confidence": overall,
        "detected_items": norm_items,
        "warnings": warnings,
    }


def validate_and_parse_vision_json(raw_text: str) -> RawVisionOutput:
    if not raw_text or not raw_text.strip():
        raise InvalidVisionPayloadError("Vision provider returned an empty response.")
    cleaned = _extract_json_text(raw_text)

    try:
        payload = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise InvalidVisionPayloadError(
            f"Vision provider returned malformed JSON (first 200 chars): {cleaned[:200]!r}"
        ) from exc

    normalized = _normalize_vision_payload(payload)

    try:
        parsed = RawVisionOutput.model_validate(normalized)
    except ValidationError as exc:
        raise InvalidVisionPayloadError(
            f"Vision provider output failed schema validation: {exc.error_count()} errors."
        ) from exc

    # Tolak prompt-injection / HTML mencurigakan pada label yang dikembalikan model.
    for item in parsed.detected_items:
        if _INJECTION_PATTERNS.search(item.food_name):
            raise InvalidVisionPayloadError("Suspicious instruction detected in food_name.")
        for ing in item.ingredients:
            if _INJECTION_PATTERNS.search(ing.ingredient_name):
                raise InvalidVisionPayloadError(
                    "Suspicious instruction detected in ingredient_name."
                )

    return parsed
