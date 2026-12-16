# NutriBalance — AI Pipeline Architecture

## 1. Core Design Principle

**AI identifies food; trusted food data + deterministic code calculate nutrients.**

External vision models and LLMs are **never** allowed to calculate nutrient totals, fabricate TKPI entries, or write directly to the user's Food Journal.

---

## 2. End-to-End Food Recognition Workflow

1. **Upload (`POST /api/v1/food-scans`)**: User uploads a food photograph via `multipart/form-data`.
2. **Untrusted File Validation**:
   - Inspect magic bytes / Pillow image verification (not filename extension).
   - Allow only `JPEG`, `PNG`, `WEBP`.
   - Enforce max upload size `10 MB` and pixel bounds (`64x64` up to `8192x8192`).
   - Decode and safely re-encode image to strip EXIF metadata (GPS, camera serial, embedded payloads).
   - Run `MalwareScanner` hook.
3. **Private Storage**: Store cleaned image under a random UUID key in private S3/MinIO (or private local store in dev). No public URLs.
4. **Scan Record**: Create `food_scans` (`status="queued"`) and `scan_images`.
5. **Async Job**: Enqueue Celery task `process_food_scan(scan_id)`.
6. **Vision Inference**: Call configured `VisionProvider` (`openai`, `anthropic`, `gemini_compatible`, or `mock`) using **only** the re-encoded image bytes and a strict system prompt (zero PII, zero user profile/mood data).
7. **Strict Output Validation**: Parse into `VisionPipelineOutput` Pydantic v2 schema, enforcing bounded confidence `[0.0, 1.0]`, bounded grams `(0, 5000]`, and prompt-injection resistance.
8. **TKPI Matching**: Match candidate food names and ingredients against `foods` and `food_aliases` in PostgreSQL, attaching candidate matches and `matched_food_id`.
9. **Deterministic Preview**: Estimate preliminary nutrients via the Nutrition Engine for preview only, explicitly surfacing `portion_uncertainty` and `completeness_ratio`.
10. **User Review & Correction (`PATCH /api/v1/food-scans/{scan_id}/items/{item_id}`)**: User confirms, adjusts grams, swaps matched TKPI food, or deselects items.
11. **Idempotent Confirmation (`POST /api/v1/food-scans/{scan_id}/confirm`)**: Creates a single `Meal` + `MealItem`s inside a DB transaction using `source_scan_id` uniqueness to prevent duplicate journal entries, then updates daily nutrition summary.

---

## 3. Provider Abstraction & Failure Modes

```python
class VisionProvider(Protocol):
    provider_name: str
    model_version: str
    async def recognize_food(self, image_bytes: bytes, mime_type: str) -> RawVisionResponse: ...
```

Supported failure classifications:
- `IMAGE_TOO_BLURRY`
- `NO_FOOD_DETECTED`
- `UNSUPPORTED_FOOD`
- `MISSING_TKPI_MAPPING`
- `AI_TIMEOUT`
- `AI_RATE_LIMITED`
- `INVALID_AI_RESPONSE`

If any AI provider fails, the scan transitions cleanly to `failed` or `needs_review` with actionable fallback guidance, while manual food logging (`POST /api/v1/meals`) continues working with zero AI dependency.

---

## 4. Stress Support AI Guardrails

- Deterministic rules engine (`StressSupportRulesEngine`) maps `(mood_state, stress_level, academic_workload, energy_level)` to validated supportive strategies.
- Optional `LLMExplanationProvider` only rephrases approved rule outputs using templated context—never raw mood notes containing identifiers.
- Self-harm / crisis keyword detection triggers immediate supportive escalation resources without attempting clinical diagnosis.
