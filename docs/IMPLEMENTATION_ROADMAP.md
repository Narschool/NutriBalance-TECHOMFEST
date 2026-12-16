# NutriBalance — Implementation Roadmap

Strictly follows the 6-sprint backend-first sequence:

## Sprint 1 — Secure Foundation
- Repository audit & Phase 0 documentation
- Modular monolith scaffolding under `backend/app/`
- PostgreSQL + SQLAlchemy 2.x + Alembic initial migration
- Auth module (Argon2id, JWT + rotating refresh tokens, session revocation, consent, audit logging)
- Security middleware (CORS, rate limiting, headers, request ID, log redaction, exception handling)
- Docker & Docker Compose setup

## Sprint 2 — Nutrition Core
- User profiles, append-only anthropometrics, allergies, intolerances, preferences, dislikes, budgets
- Versioned Indonesian AKG calculation engine (Permenkes RI No. 28 Tahun 2019 rules)
- TKPI 2020 food catalog schema, provenance tables, `NULL` missing-nutrient semantics, importer & dev seed
- Manual food journal (`meals`, `meal_items`) & deterministic Nutrition Engine
- Transactional daily nutrition aggregation (`daily_nutrition_summaries`, `nutrient_intake_records`)

## Sprint 3 — AI Pipeline
- Image validation, decompression-bomb protection, EXIF stripping & re-encoding
- Private object storage abstraction (S3/MinIO + local private fallback)
- Replaceable `VisionProvider` interface (OpenAI, Anthropic, Gemini-compatible, Mock)
- Async Celery + Redis pipeline (`food_scans`, `detected_food_items`, TKPI fuzzy/alias matcher)
- User review, item correction, and idempotent scan-to-meal confirmation

## Sprint 4 — Nutrition Intelligence
- Deterministic Nutrient Gap detection (`max(0, target - recorded)`)
- Hard allergy exclusions & incomplete-data safety flags
- Versioned Nutrient Synergy & Inhibitor rules (e.g., Non-heme Iron + Vitamin C)
- Budget, cooking time, intolerance, and dislike filtering
- Before-and-after intake simulation (`POST /api/v1/recommendations/simulate`)
- Meal planner & shopping lists isolated from consumed intake

## Sprint 5 — Stress Support & Progress
- Sensitive mood check-ins (non-diagnostic, optional note isolation)
- Deterministic stress support rules engine + safe crisis escalation + constrained LLM explanation adapter
- AI-independent breathing exercise session logging
- Weekly progress, nutrient trend series, and combined history endpoints

## Sprint 6 — Hardening & Integration Preparation
- Unit, integration, and OWASP API Top 10 security test suite
- CI workflow (Ruff, MyPy, Pytest, Bandit/pip-audit/secret checks)
- OpenAPI JSON export (`docs/openapi.json`)
- Frontend integration guide & Security checklist
