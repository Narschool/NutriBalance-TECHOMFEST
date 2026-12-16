# NutriBalance — Project Audit (Phase 0)

## 1. Executive Summary

An exhaustive repository and environment audit was conducted on `/Users/nareswari/NutriBalance-TECHOMFEST` prior to writing any backend or AI code.

- **Repository State**: Green-field repository containing only a 0-byte `requirements.txt`.
- **Frontend Status**: No Next.js or frontend source directory exists in this workspace yet (Stitch UI designs are external and will be integrated in a later phase). No frontend files were created or modified.
- **Backend / Database / AI Status**: No existing backend, database schema, migrations, authentication code, API integrations, or TKPI 2020 dataset files were present in the repository.

---

## 2. Detailed Audit Findings (Items 1–10)

| # | Audit Area | Observed State | Action / Strategy |
|---|------------|----------------|-------------------|
| 1 | Existing Repository Structure | Single empty file: `requirements.txt` (0 bytes). No `.git` directory. | Scaffold clean modular monolith under `backend/` while keeping root `requirements.txt`, `docker-compose.yml`, `.env.example`, `.gitignore`, and `docs/`. |
| 2 | Existing Frontend & Backend Code | None present. | Preserve clean separation; do not create any frontend code. Expose versioned REST APIs under `/api/v1` and export `openapi.json` for future Next.js integration. |
| 3 | Database Configuration | No database config files; local PostgreSQL socket (`/tmp:5432`) inactive; Docker daemon socket inaccessible in sandbox. | Implement PostgreSQL + SQLAlchemy 2.x + Alembic migrations as primary source of truth (`docker-compose.yml` provisions Postgres 16). Support SQLite in-memory/file test engine for deterministic automated testing without external DB dependencies. |
| 4 | Environment Variables & Config | No `.env` or config files present. | Create `.env.example` with placeholders only, Pydantic `Settings` (`backend/app/core/config.py`), and `.gitignore` excluding `.env` and secret files. |
| 5 | Authentication Implementations | None present. | Implement full JWT access + rotating refresh token auth, Argon2id password hashing (with stdlib scrypt fallback only if `argon2-cffi` is absent locally), session tracking, revocation, email verification, and password reset tokens. |
| 6 | API Integrations | None present. | Implement versioned `/api/v1` REST modules with strict Pydantic v2 request/response schemas and ownership checks. |
| 7 | Reusable Utilities & Business Logic | None present. | Build pure, deterministic Python engines for Nutrition Calculation, AKG rules, Nutrient Gap detection, Synergy/Inhibitor rules, Recommendation filtering, and Stress Support rules. |
| 8 | Food-Related Datasets & Assets | None present in repository. | Create versioned dataset ingestion scripts and seed structure (`backend/app/modules/food_catalog/`). Explicitly label seeded starter records and document official TKPI 2020 import pipeline without fabricating missing nutrients. |
| 9 | TKPI 2020 Data Inspection | No TKPI 2020 CSV/JSON/XLSX file present in repository. | Implement `food_composition_sources` and `dataset_versions` provenance tables, `NULL` representation for unavailable nutrients (never `0`), and a documented TKPI 2020 CSV/JSON importer script plus a small clearly-labeled development seed (`tkpi-2020-dev-subset`) containing verified reference rows and explicit `NULL`s where unknown. |
| 10 | AI Integrations & API Credentials | No AI keys or provider wrappers present (`openai` and `anthropic` SDKs installed in host Python 3.14). | Implement replaceable `VisionProvider` and `LLMExplanationProvider` abstractions (`backend/app/ai/providers/`), supporting OpenAI, Anthropic, Gemini-compatible HTTP, and a deterministic `MockVisionProvider` / `TemplateExplanationProvider` when API keys are unset. |

---

## 3. Runtime & Toolchain Audit

Observed in the workspace environment:
- **Python**: `3.14.5` (`/opt/homebrew/bin/python3`) and `3.13.7` (`/opt/homebrew/bin/python3.13`).
- **Pre-installed Python 3.14 packages**: `fastapi==0.141.1`, `SQLAlchemy==2.0.52`, `alembic==1.19.1`, `pydantic==2.13.4`, `pydantic-settings==2.15.0`, `python-jose==3.5.0`, `bcrypt==5.0.0`, `cryptography==50.0.0`, `httpx==0.28.1`, `pillow==12.3.0`, `redis==8.1.0`, `uvicorn==0.52.3`, `psycopg2-binary==2.9.12`, `asyncpg==0.31.0`, `openai==3.61.0`, `anthropic==0.122.0`, `python-dotenv==1.2.3`.
- **Missing in offline local Python 3.14 (declared in `requirements.txt` & Docker)**: `argon2-cffi`, `celery`, `boto3`, `python-multipart`, `email-validator`, `pytest`.
- **Static analysis**: `ruff 0.1.11` available via `/Users/nareswari/.pyenv/shims/ruff`.

### Offline / Sandbox Compatibility Strategy
1. `requirements.txt` and `backend/Dockerfile` pin all production dependencies (`argon2-cffi`, `celery`, `boto3`, `python-multipart`, `email-validator`, `pytest`, `ruff`, `mypy`).
2. Runtime adapters cleanly degrade only when optional runtime drivers are absent in local offline environments:
   - **Hashing**: Uses `argon2-cffi` (Argon2id) whenever installed; falls back to `hashlib.scrypt` only in offline environments lacking `argon2-cffi` (startup logs warn clearly).
   - **Multipart upload**: Uses FastAPI `request.form()` when `python-multipart` is installed, with an RFC 7578 stdlib parser fallback when absent.
   - **Async Jobs**: Uses Celery + Redis broker in production/Docker; supports `CELERY_TASK_ALWAYS_EAGER=true` / in-process dispatcher when Celery/Redis are unavailable locally.
   - **Object Storage**: Uses S3/MinIO via `boto3` in production/Docker; provides `LocalPrivateStorageProvider` (private directory + HMAC-signed short-lived download tokens) for local dev/testing.
   - **AI Providers**: Uses provider adapters with explicit `MockVisionProvider` when `AI_PROVIDER=mock` or API credentials are unset.

---

## 4. Missing External Dependencies & Unresolved Items

1. **Official TKPI 2020 Full Dataset**: Not present in workspace. Must be sourced from Kementerian Kesehatan RI (Tabel Komposisi Pangan Indonesia 2020) and imported via `backend/scripts/import_tkpi.py` after verifying license/terms.
2. **Vision / LLM API Keys**: Not configured. Real inference requires `VISION_API_KEY` (and optionally `LLM_API_KEY`) in `.env`.
3. **PostgreSQL / Redis / MinIO Instances**: Provisioned via `docker-compose.yml` for local runtime; unit/integration/security tests run deterministically via SQLite + eager tasks + local private storage.
4. **Malware Scanner (ClamAV)**: Recommended for production upload scanning; abstracted behind a `MalwareScanner` hook (`NoOpMalwareScanner` in dev, `ClamAVScanner` socket hook ready for production).
