# NutriBalance — Backend & AI Infrastructure

Backend-first modular monolith for **NutriBalance**: secure authentication, Indonesian AKG personalization, TKPI 2020 deterministic nutrition calculation, AI-assisted food recognition, nutrient gap & synergy recommendations, budget-aware meal planning, and non-clinical stress support.

> **Core Principle:** *"AI identifies food; trusted food data + deterministic code calculate nutrients."*

---

## Prerequisites
- **Docker** & **Docker Compose** (recommended for full stack: PostgreSQL 16, Redis 7, MinIO, API, Celery worker)
- **Python 3.12+** (for local non-Docker development & tests)

## Environment Configuration
1. Copy the placeholder environment file:
   ```bash
   cp .env.example .env
   ```
2. Replace placeholder secrets (`JWT_SECRET_KEY`, `SIGNED_URL_SECRET_KEY`, database & MinIO passwords). Generate strong random secrets with:
   ```bash
   openssl rand -hex 32
   ```
3. To enable real Vision/LLM inference instead of the safe offline `mock` / `template` adapters, set `AI_VISION_PROVIDER` (`openai` | `anthropic` | `gemini`) and `VISION_API_KEY`.

## Running with Docker Compose
```bash
docker compose up --build
```
This starts:
- `postgres`: PostgreSQL 16 (`localhost:5432`)
- `redis`: Redis 7 (`localhost:6379`)
- `minio`: Private S3-compatible object storage (`localhost:9000`, console `localhost:9001`)
- `api`: Runs `alembic upgrade head`, seeds starter TKPI & synergy data, and serves FastAPI at `http://localhost:8000`
- `worker`: Celery background worker for asynchronous image recognition and recalculation

## Local Development (Without Docker)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Apply migrations & seed starter TKPI data
alembic upgrade head
python scripts/seed_dev_data.py

# Run API server
uvicorn app.main:app --reload --port 8000

# Run Celery worker (requires Redis)
celery -A app.tasks.celery_app:celery_app worker --loglevel=info
```

## Importing Official TKPI 2020 Data
The repository ships with a clearly labeled development starter subset (`TKPI-2020-DEV-SUBSET`). To import the full official Kemenkes TKPI 2020 dataset:
```bash
cd backend
python scripts/import_tkpi.py --csv /path/to/tkpi_2020.csv --dataset-code TKPI-2020
```
Missing or unmeasured cells (`-`, `NA`, blank) are stored explicitly as SQL `NULL`, never `0`.

## Running Tests & Quality Checks
```bash
cd backend
# With pytest:
pytest -v

# Or with Python standard unittest:
PYTHONPATH=. python3 -m unittest discover -s tests -v

# Lint & type-check:
ruff check app tests scripts
mypy app
```

## API Documentation
- **Swagger UI**: `http://localhost:8000/api/v1/docs`
- **ReDoc**: `http://localhost:8000/api/v1/redoc`
- **OpenAPI JSON**: `http://localhost:8000/api/v1/openapi.json` and exported in [docs/openapi.json](docs/openapi.json)
- **Integration Guide for Next.js**: [docs/FRONTEND_INTEGRATION_GUIDE.md](docs/FRONTEND_INTEGRATION_GUIDE.md)

## Troubleshooting
- **502 / AI_TIMEOUT on food scans**: Check `VISION_API_KEY` and outbound network, or set `AI_VISION_PROVIDER=mock` for offline development. Manual meal logging (`POST /api/v1/meals`) continues working independently of AI.
- **Database connection refused**: Ensure `postgres` container is healthy (`docker compose ps`) and `DATABASE_URL` matches `.env`.
- **Upload rejected with 400/413**: Ensure uploaded images are valid JPEG, PNG, or WEBP files under 10 MB with dimensions between 64x64 and 8192x8192.
