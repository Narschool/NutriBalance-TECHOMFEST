from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware, SecurityHeadersMiddleware
from app.database import models as _all_models  # noqa: F401
from app.database.base import Base
from app.database.session import SessionLocal, engine
from app.modules.food_catalog.seed_data import seed_food_catalog
from app.modules.nutrient_synergy.seed_data import seed_synergy_rules


def _sync_dev_sqlite_schema() -> None:
    """Ensure local dev/test SQLite DBs created before migrations include newer columns."""
    if engine.dialect.name != "sqlite":
        return
    expected_columns: dict[str, dict[str, str]] = {
        "user_profiles": {
            "onboarding_completed": "BOOLEAN NOT NULL DEFAULT 0",
        },
        "lifestyle_profiles": {
            "exercise_frequency": "VARCHAR(32)",
            "breakfast_habit": "VARCHAR(32)",
            "daily_routines_json": "JSON NOT NULL DEFAULT '[]'",
            "preferred_meal_times_json": "JSON NOT NULL DEFAULT '[]'",
            "food_sources_json": "JSON NOT NULL DEFAULT '[]'",
        },
        "notifications": {
            "dedupe_key": "VARCHAR(120)",
            "action_tab": "VARCHAR(32) NOT NULL DEFAULT 'beranda'",
            "action_label": "VARCHAR(80)",
            "is_dismissed": "BOOLEAN NOT NULL DEFAULT 0",
        },
    }
    with engine.begin() as conn:
        for table, columns in expected_columns.items():
            existing = {
                row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
            }
            if not existing:
                continue
            for col_name, col_def in columns.items():
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}"))


_DB_BOOTSTRAPPED = False
_PG_BOOTSTRAP_LOCK_KEY = 739182731


def _ensure_db_bootstrapped() -> None:
    global _DB_BOOTSTRAPPED
    if _DB_BOOTSTRAPPED:
        return
    settings = get_settings()
    if settings.APP_ENV in {"development", "test"} or settings.AUTO_BOOTSTRAP_DB:
        if engine.dialect.name == "postgresql":
            # Fast-path: single-round-trip check that schema & seed exist on shared Postgres
            try:
                with engine.connect() as conn:
                    row = conn.execute(
                        text(
                            "SELECT "
                            "EXISTS (SELECT 1 FROM foods LIMIT 1), "
                            "EXISTS (SELECT 1 FROM nutrient_synergy_rules LIMIT 1), "
                            "EXISTS ("
                            "  SELECT 1 FROM information_schema.columns "
                            "  WHERE table_schema = current_schema() "
                            "    AND table_name = 'notifications' "
                            "    AND column_name = 'is_dismissed'"
                            "), "
                            "to_regclass('user_notification_preferences') IS NOT NULL"
                        )
                    ).first()
                    if row and all(bool(col) for col in row):
                        _DB_BOOTSTRAPPED = True
                        return
            except Exception:
                pass
            # Serialize first-time / incremental Postgres bootstrap using PgBouncer-safe advisory lock
            with engine.begin() as lock_conn:
                lock_conn.execute(text(f"SELECT pg_advisory_xact_lock({_PG_BOOTSTRAP_LOCK_KEY})"))
                Base.metadata.create_all(bind=lock_conn)
                lock_conn.execute(
                    text(
                        "ALTER TABLE notifications "
                        "ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(120), "
                        "ADD COLUMN IF NOT EXISTS action_tab VARCHAR(32) NOT NULL DEFAULT 'beranda', "
                        "ADD COLUMN IF NOT EXISTS action_label VARCHAR(80), "
                        "ADD COLUMN IF NOT EXISTS is_dismissed BOOLEAN NOT NULL DEFAULT FALSE"
                    )
                )
                lock_conn.execute(
                    text(
                        "CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_user_dedupe "
                        "ON notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL"
                    )
                )
            with SessionLocal() as db:
                try:
                    seed_food_catalog(db)
                    seed_synergy_rules(db)
                except Exception:
                    db.rollback()
        else:
            Base.metadata.create_all(bind=engine)
            _sync_dev_sqlite_schema()
            with SessionLocal() as db:
                seed_food_catalog(db)
                seed_synergy_rules(db)
    _DB_BOOTSTRAPPED = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.validate_production_safety()
    _ensure_db_bootstrapped()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(debug=settings.DEBUG)

    app = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        description=(
            "NutriBalance Backend-First Modular Monolith API: Secure Auth, TKPI Nutrition Engine, "
            "AI Food Recognition Pipeline, Nutrient Gap Recommendations, Meal Planner, and Stress Support."
        ),
        openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
        docs_url=f"{settings.API_V1_PREFIX}/docs",
        redoc_url=f"{settings.API_V1_PREFIX}/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ALLOW_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-CSRF-Token", "X-Request-ID"],
    )
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestContextMiddleware)

    @app.middleware("http")
    async def ensure_bootstrap_middleware(request, call_next):
        if not _DB_BOOTSTRAPPED:
            _ensure_db_bootstrapped()
        return await call_next(request)

    register_exception_handlers(app)

    @app.get("/health", tags=["Health"])
    def health_liveness() -> dict[str, str]:
        _ensure_db_bootstrapped()
        return {"status": "ok", "service": "nutribalance-api"}

    @app.get("/health/ready", tags=["Health"])
    def health_readiness() -> dict:
        db_ok = False
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
                db_ok = True
        except Exception:
            db_ok = False
        return {
            "status": "ready" if db_ok else "degraded",
            "checks": {"database": "ok" if db_ok else "error"},
        }

    app.include_router(api_v1_router, prefix=settings.API_V1_PREFIX)
    return app


app = create_app()
