# NutriBalance — Security Checklist (OWASP API Security Top 10)

> **Disclaimer:** Passing automated security tests verifies baseline controls in code and does **not** constitute formal production security certification or external penetration testing sign-off.

| OWASP API Risk | Control Implemented | Verification |
|---|---|---|
| **API1: Broken Object Level Authorization (BOLA)** | All user-owned tables filter by `user_id == current_user.id` in repositories & services. `ensure_resource_owner` enforced across meals, scans, private images, profiles, meal plans, check-ins. | `test_security_owasp.py` cross-user IDOR tests |
| **API2: Broken Authentication** | Argon2id password hashing (scrypt fallback only offline), short-lived JWT access tokens, SHA-256 hashed rotating refresh tokens with reuse-detection family revocation, login rate limiting, generic auth error messages. | `test_security_owasp.py` token reuse, expiry, invalid auth tests |
| **API3: Broken Object Property Level Authorization** | Strict Pydantic `StrictModel` (`extra="forbid"`) prevents mass assignment (e.g., rejecting client-supplied `calories`, `status`, `user_id`). Dedicated response schemas never leak `password_hash` or internal fields. | `test_security_owasp.py` mass-assignment & response leakage tests |
| **API4: Unrestricted Resource Consumption** | Sliding-window rate limiting (auth & API scopes), 10 MB upload cap, 1 MB JSON body cap, image pixel bounds (`64..8192`), `Image.MAX_IMAGE_PIXELS` decompression-bomb cap, pagination caps (`limit <= 100`). | `test_security_owasp.py` oversized upload, rate-limit tests |
| **API5: Broken Function Level Authorization** | Session/account deletion, revocation, and data export require active authenticated session context (`get_auth_context`). | `test_security_owasp.py` |
| **API6: Unrestricted Access to Sensitive Business Flows** | Idempotency keys on scan uploads & unique `source_scan_id` prevent duplicate meal insertion; AI never auto-commits meals without explicit user confirmation. | `test_api_integration.py` |
| **API7: Server-Side Request Forgery (SSRF)** | Backend does not fetch user-supplied image URLs; images are uploaded directly and stored under random UUID keys. | Code review |
| **API8: Security Misconfiguration** | Explicit CORS allowlist, security headers middleware, production startup check rejecting placeholder secrets, safe exception handler hiding stack traces. | `test_security_owasp.py` headers & error envelope tests |
| **API9: Improper Inventory Management** | All endpoints explicitly versioned under `/api/v1` and documented in `docs/openapi.json`. | `export_openapi.py` |
| **API10: Unsafe Consumption of APIs** | External Vision/LLM outputs parsed through strict Pydantic schemas + prompt-injection pattern check (`vision_validator.py`) with timeout & fallback. | `test_nutrition_unit.py` / validator checks |

## Unresolved Production Risks & Operational Requirements
1. **TLS Termination**: Production must place FastAPI behind HTTPS reverse proxy / ingress (Nginx, Caddy, Cloudflare, AWS ALB).
2. **Malware Scanning**: Wire `ClamAVMalwareScanner` in `app/storage/malware.py` before public launch.
3. **Database & Backup Encryption**: Enable PostgreSQL TLS (`sslmode=require`), encrypted volumes, automated daily backups, and periodic restore drills.
4. **Secret Rotation**: Store `JWT_SECRET_KEY`, `SIGNED_URL_SECRET_KEY`, and AI keys in a managed secrets vault (AWS Secrets Manager / GCP Secret Manager / Vault).
5. **External AI Data Retention**: Verify zero-retention / no-training API enterprise agreements before sending real user food photos to external vision providers.
