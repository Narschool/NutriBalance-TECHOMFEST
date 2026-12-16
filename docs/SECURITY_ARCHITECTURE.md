# NutriBalance — Security Architecture

## 1. Security Controls by Layer

### Authentication & Session Security
- **Password Hashing**: Argon2id via `argon2-cffi` (configured memory/time/parallelism parameters). Password policy enforces minimum 10 chars, upper/lower/digit/symbol diversity, and common password rejection.
- **Access Tokens**: Short-lived JWT (default 15 min) signed with HS256 (or RS256 in prod) with `jti`, `sub`, `sid`, `type="access"`, `iat`, `exp`.
- **Refresh Tokens**: Cryptographically random opaque tokens; only `SHA-256` hash persisted in `refresh_tokens`.
- **Rotation & Reuse Detection**: Every refresh rotates the token within a `token_family_id`. Presenting a previously used/rotated refresh token immediately revokes the entire token family and session, preventing silent token theft.
- **Anti-Enumeration**: Login and password-reset endpoints return generic messages regardless of whether an email exists.
- **Brute-Force Protection**: Sliding-window rate limiting on login/register/refresh/password-reset.

### Authorization (BOLA / IDOR Prevention)
- Every protected endpoint resolves `current_user` via `get_current_active_user` dependency (validating user status and active session).
- Every repository read/write filters strictly by `user_id == current_user.id`.
- Cross-user object IDs return `404` or `403` consistently without leaking record existence or contents.

### Image Upload & Storage Security
- Magic-byte inspection + Pillow `Image.verify()` + full decode/re-encode.
- Extension & MIME allowlist (`image/jpeg`, `image/png`, `image/webp` only).
- Hard 10 MB byte limit and dimension bounds (`64x64` to `8192x8192`, decompression-bomb guard).
- EXIF metadata stripping (removes GPS coordinates, device metadata).
- Random UUID object keys (`scans/<user_uuid>/<random_uuid>.<ext>`), zero user-supplied paths.
- Private bucket storage + HMAC-signed short-lived download URLs gated by ownership checks.

### API & Transport Hardening
- Explicit CORS allowlist (no wildcard `*` with credentials).
- Security headers middleware (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cache-Control: no-store` on sensitive endpoints).
- Mass-assignment prevention via strict Pydantic v2 `extra="forbid"` schemas on mutating endpoints.
- Safe exception handlers: internal tracebacks logged server-side with `request_id`, never returned to clients.

### Privacy & Indonesian UU PDP (UU No. 27 Tahun 2022) Alignment
- Explicit consent tracking (`user_consents`) with policy version and revocation timestamps.
- Data minimization: only birth year / age, sex (when required for AKG), height, weight, and food logs.
- Mood check-in `optional_note` is treated as sensitive personal data, excluded from food AI calls and redacted in logs.
- Right to access/export (`GET /api/v1/auth/export`) and right to erasure (`DELETE /api/v1/auth/account`).
- Sensitive-data log redaction filter strips `Authorization`, `Cookie`, passwords, tokens, and PII fields.
