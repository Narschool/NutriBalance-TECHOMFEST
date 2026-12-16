# NutriBalance — API Specification (`/api/v1`)

All endpoints are versioned under `/api/v1` and return consistent JSON envelopes.
Authentication uses `Authorization: Bearer <access_token>` (and optional `HttpOnly` cookie support with CSRF header validation).

## Standard Error Format
```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "The requested resource was not found.",
    "request_id": "req_...",
    "details": null
  }
}
```

## Endpoint Inventory

### Health & Metadata
- `GET /health` — Liveness probe
- `GET /health/ready` — Readiness probe (DB, Redis, Storage)

### Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Register user + initial consent capture
- `POST /api/v1/auth/login` — Authenticate and issue short-lived access + rotating refresh token
- `POST /api/v1/auth/refresh` — Rotate refresh token (with reuse detection)
- `POST /api/v1/auth/logout` — Revoke current session and refresh family
- `POST /api/v1/auth/password-reset` — Request or confirm password reset token
- `POST /api/v1/auth/verify-email` — Verify email verification token
- `GET /api/v1/auth/sessions` — List active sessions for current user
- `DELETE /api/v1/auth/sessions/{session_id}` — Revoke a specific session
- `GET /api/v1/auth/me` — Current authenticated user summary
- `GET /api/v1/auth/export` — Export user's personal data (UU PDP)
- `DELETE /api/v1/auth/account` — Delete account and purge user assets (UU PDP)

### Profile & AKG (`/api/v1/profile`)
- `GET /api/v1/profile` — Get profile, anthropometrics, allergies, intolerances, preferences, dislikes, budget
- `PUT /api/v1/profile` — Update profile, append anthropometric record if weight/height changed, update restrictions/budget
- `GET /api/v1/profile/akg` — Retrieve current personalized AKG targets
- `POST /api/v1/profile/akg/recalculate` — Recalculate versioned AKG targets from latest profile & anthropometrics

### Food Catalog (`/api/v1/foods`)
- `GET /api/v1/foods/search` — Search TKPI catalog by name/alias/category with pagination (`limit`, `offset`)
- `GET /api/v1/foods/{food_id}` — Food metadata, serving units, provenance, dataset version
- `GET /api/v1/foods/{food_id}/nutrients` — Detailed nutrients per 100g (`null` = unavailable)

### Food Recognition (`/api/v1/food-scans`)
- `POST /api/v1/food-scans` — Upload food image (`multipart/form-data`), validate bytes/dimensions, strip EXIF, store privately
- `GET /api/v1/food-scans/{scan_id}` — Poll scan status, detected items, confidence & portion uncertainty
- `GET /api/v1/food-scans/{scan_id}/image-url` — Issue short-lived signed download URL after verifying ownership
- `POST /api/v1/food-scans/{scan_id}/analyze` — Trigger or retry async recognition pipeline
- `PATCH /api/v1/food-scans/{scan_id}/items/{item_id}` — User correction of matched food or gram portion
- `POST /api/v1/food-scans/{scan_id}/confirm` — Confirm reviewed items into a single idempotent Food Journal `Meal`
- `DELETE /api/v1/food-scans/{scan_id}` — Delete scan and remove private image from object storage

### Daily Nutrition (`/api/v1/nutrition`)
- `GET /api/v1/nutrition/daily` — Daily nutrition summary for today (user timezone)
- `GET /api/v1/nutrition/daily/{date}` — Full daily breakdown (meals + totals + AKG comparison)
- `GET /api/v1/nutrition/daily/{date}/summary` — Aggregated daily totals & completeness metadata
- `GET /api/v1/nutrition/daily/{date}/nutrients` — Per-nutrient intake, target, remaining, percent

### Food Journal (`/api/v1/meals`)
- `POST /api/v1/meals` — Create manual meal entry with 1+ food items
- `GET /api/v1/meals` — List user's meals filtered by date range / meal_type with pagination
- `GET /api/v1/meals/{meal_id}` — Get meal details + deterministic nutrition snapshot
- `PATCH /api/v1/meals/{meal_id}` — Update meal metadata
- `DELETE /api/v1/meals/{meal_id}` — Soft/hard delete meal & recalculate daily summary
- `POST /api/v1/meals/{meal_id}/items` — Add item to meal & recalculate
- `PATCH /api/v1/meals/{meal_id}/items/{item_id}` — Update item portion/unit & recalculate
- `DELETE /api/v1/meals/{meal_id}/items/{item_id}` — Remove item & recalculate

### Recommendations (`/api/v1/recommendations`)
- `GET /api/v1/recommendations/nutrient-gaps` — Gap breakdown vs AKG for target date
- `GET /api/v1/recommendations/foods` — Filtered affordable/allergy-safe food recommendations with synergy info
- `GET /api/v1/recommendations/meals` — Suggested meal combinations addressing top nutrient gaps
- `POST /api/v1/recommendations/simulate` — Before-and-after intake simulation without mutating journal

### Meal Planner (`/api/v1/meal-plans` & `/api/v1/shopping-lists`)
- `POST /api/v1/meal-plans` — Create meal plan (kept separate from consumed meals)
- `GET /api/v1/meal-plans` — List user's meal plans
- `POST /api/v1/meal-plans/{plan_id}/items` — Add planned meal item
- `POST /api/v1/shopping-lists` — Generate or create shopping list with cost estimates

### Stress Support (`/api/v1/stress`)
- `POST /api/v1/stress/checkins` — Log mood/stress/workload/energy check-in and receive rule-based support
- `GET /api/v1/stress/checkins` — List user's check-in history
- `GET /api/v1/stress/recommendations` — Get supportive coping & gentle nutrition tips (non-diagnostic)
- `POST /api/v1/stress/breathing-sessions` — Log breathing exercise session (works offline from AI)

### Progress (`/api/v1/progress`)
- `GET /api/v1/progress/weekly` — 7-day rolling intake & adherence summary
- `GET /api/v1/progress/nutrition` — Nutrient trend series over date range
- `GET /api/v1/progress/history` — Combined meal + anthropometric progress history
