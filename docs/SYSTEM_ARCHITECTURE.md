# NutriBalance — System Architecture

## 1. Architectural Style

NutriBalance follows a **backend-first Modular Monolith** architecture aligned with `nutribalance_backend_ai_architecture.png`:

> **Core Principle:** *"AI identifies food; trusted food data + deterministic code calculate nutrients."*

### Layer Overview

1. **Frontend Layer (Future / Untouched)**: Next.js web application (desktop & mobile) communicating exclusively over HTTPS via `/api/v1`.
2. **API Edge & Security Layer**:
   - TLS termination (reverse proxy / load balancer in production)
   - Explicit CORS allowlist
   - Rate limiting (sliding-window per IP and per user, Redis-backed with in-memory fallback)
   - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control`, `Strict-Transport-Security`, CSP)
   - Request size limits & strict Pydantic v2 validation
   - JWT authentication, session revocation checks, and ownership-based authorization
   - Structured audit logging & PII redaction
3. **Modular Domain Layer (`backend/app/modules/`)**:
   - **Identity & User**: `auth`, `users`, `profiles`, `akg`
   - **Nutrition Domain**: `food_catalog`, `food_journal`, `nutrition`, `progress`
   - **AI Orchestration**: `food_recognition` + `app/ai/`
   - **Recommendation & Planning**: `recommendations`, `nutrient_synergy`, `meal_planner`, `budget`
   - **Wellness & Notifications**: `stress_support`, `notifications`
4. **Deterministic Engines & Provider Adapters**:
   - **Nutrition Calculation Engine**: TKPI mapping, serving-unit to gram conversion, exact `(portion_grams / 100) * nutrient_per_100g` arithmetic, AKG target comparison, data completeness & provenance tracking.
   - **Recommendation & Synergy Engine**: Rule-based gap analysis, hard allergy exclusions, intolerance/dislike/dietary/budget/cooking-time filters, versioned synergy & inhibitor rules, before-and-after meal simulation.
   - **AI / ML Provider Adapters**: Swappable `VisionProvider` and `LLMExplanationProvider` interfaces with timeout, retry/backoff, strict Pydantic validation, and safe fallback.
   - **Background Processing**: Celery + Redis task queue for async image preprocessing, recognition, and daily aggregation/recalculation.
5. **Data & Infrastructure Layer**:
   - **PostgreSQL**: Primary relational store (UUID PKs, normalized tables, Alembic migrations).
   - **TKPI / Food Catalog**: Versioned Indonesian food composition tables with explicit `NULL`s for missing nutrients and source provenance.
   - **Private Object Storage (S3 / MinIO)**: Private buckets only, randomized object keys, stripped/re-encoded images, short-lived signed access URLs after ownership verification.
   - **Redis**: Celery broker/result backend, rate-limit counters, short-lived processing state, scoped non-sensitive caches.

---

## 2. Module Boundaries & Dependency Rules

```
API Endpoints (HTTP transport, schema I/O, auth dependency)
       │
       ▼
Services (use-case orchestration, ownership checks, transactions)
       │
       ├──► Repositories (SQLAlchemy ORM queries scoped to user_id)
       ├──► Deterministic Engines (nutrition math, AKG, gaps, synergy, stress rules)
       ├──► AI Pipelines (vision/LLM adapters; never mutates journal without user confirmation)
       └──► Storage / Task Queue (private S3/MinIO, Celery async jobs)
```

### Design Invariants
- Route handlers contain **no business logic** and **no raw SQL**.
- Every user-owned query enforces `user_id == current_user.id` at both service and repository layers.
- AI pipelines **never** write directly to `meals` or `daily_nutrition_summaries`; users must explicitly review and confirm (`POST /api/v1/food-scans/{scan_id}/confirm`).
- Planned meals (`meal_plans`) are strictly isolated from consumed meals (`meals`).
- Missing nutritional values are stored and returned as `null` (`None`), never coerced to `0`.
