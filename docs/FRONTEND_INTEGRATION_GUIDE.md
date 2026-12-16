# NutriBalance — Frontend Integration Guide (Next.js)

This guide defines the stable API contracts for integrating the existing NutriBalance Next.js / Stitch frontend designs with `/api/v1`.

## 1. Base URL & Versioning
- **Base Path**: `/api/v1`
- **OpenAPI Spec**: `docs/openapi.json` (can be fed directly to `openapi-typescript` to generate strict TypeScript types).

## 2. Authentication Flow
- **Tokens**: `POST /api/v1/auth/register` and `POST /api/v1/auth/login` return a short-lived `access_token` (15 min) and a rotating `refresh_token` (14 days).
- **Browser Storage Guidance**: Never store long-lived refresh tokens in `localStorage`. Either:
  1. Enable cookie mode (`USE_COOKIE_AUTH=true`) so `nb_access_token` and `nb_refresh_token` are delivered in `HttpOnly; SameSite=Lax; Secure` cookies (send `X-CSRF-Token` header read from `nb_csrf_token` cookie on `POST/PUT/PATCH/DELETE`), **or**
  2. Use a Next.js BFF (Route Handler / Server Action) to hold the refresh token in an encrypted `HttpOnly` session cookie.
- **Refresh Rotation**: On `401`, call `POST /api/v1/auth/refresh` once. Never replay a previously used refresh token—token reuse immediately revokes the session family.

## 3. Image Upload & AI Scan Polling Workflow
1. **Upload**: Send `multipart/form-data` with `file` (JPEG/PNG/WEBP, <= 10 MB) and optional `meal_type` + `idempotency_key` to `POST /api/v1/food-scans`.
2. **Poll Status**: Poll `GET /api/v1/food-scans/{scan_id}` every 1.5–2s while `status` is `queued` or `processing`.
3. **Review & Correct**: Render `detected_items` with `identification_confidence`, `portion_uncertainty`, and `candidate_matches`. Allow the user to adjust grams or pick an alternate TKPI food via `PATCH /api/v1/food-scans/{scan_id}/items/{item_id}`.
4. **Confirm to Journal**: Submit `POST /api/v1/food-scans/{scan_id}/confirm` once the user clicks confirm. Repeated confirms are idempotent and return the same `Meal`.
5. **Display Private Image**: Request a short-lived signed path via `GET /api/v1/food-scans/{scan_id}/image-url`, then fetch the image with the user's auth credentials.

## 4. Nutrition Data & Missing-Value Semantics
- Nutrients returned as `null` mean **unavailable in the composition table** (NOT `0`). Render `—` or `"Data tidak tersedia"` instead of `0`!
- `has_missing_data: true` on `NutrientIntakeOut` indicates at least one logged food lacked data for that nutrient.
- Always display `data_disclaimer` on gap reports and never present low recorded intake as a clinical deficiency diagnosis.

## 5. Error Handling Convention
All error responses follow:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "request_id": "req_...",
    "details": []
  }
}
```
Use `error.code` for UI localization and include `error.request_id` in support diagnostics.
