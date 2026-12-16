from __future__ import annotations

import io
import os
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.rate_limit import rate_limiter
from app.database import models as _all_models  # noqa: F401
from app.database.base import Base
from app.database.session import build_engine, get_db
from app.main import create_app
from app.modules.food_catalog.seed_data import seed_food_catalog
from app.modules.nutrient_synergy.seed_data import seed_synergy_rules


def create_test_client() -> tuple[TestClient, sessionmaker, tempfile.TemporaryDirectory]:
    tmp_dir = tempfile.TemporaryDirectory()
    db_path = Path(tmp_dir.name) / "test.db"
    storage_dir = Path(tmp_dir.name) / "storage"
    storage_dir.mkdir(parents=True, exist_ok=True)

    os.environ["APP_ENV"] = "test"
    os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"
    os.environ["STORAGE_BACKEND"] = "local"
    os.environ["LOCAL_STORAGE_PATH"] = str(storage_dir)
    os.environ["CELERY_TASK_ALWAYS_EAGER"] = "true"
    os.environ["AI_VISION_PROVIDER"] = "mock"
    os.environ["RATE_LIMIT_PER_MINUTE"] = "500"
    os.environ["AUTH_RATE_LIMIT_PER_MINUTE"] = "100"
    get_settings.cache_clear()
    rate_limiter.reset()

    engine = build_engine(f"sqlite:///{db_path}")
    TestingSessionLocal = sessionmaker(
        bind=engine, autocommit=False, autoflush=False, expire_on_commit=False
    )
    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as db:
        seed_food_catalog(db)
        seed_synergy_rules(db)

    app = create_app()

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    client.test_engine = engine  # type: ignore[attr-defined]
    return client, TestingSessionLocal, tmp_dir


def make_test_image_bytes(
    fmt: str = "JPEG",
    width: int = 160,
    height: int = 160,
    with_exif_gps: bool = False,
    uniform: bool = False,
) -> bytes:
    img = Image.new("RGB", (width, height), color=(240, 230, 200))
    if not uniform and width >= 60 and height >= 60:
        draw = ImageDraw.Draw(img)
        draw.rectangle([20, 20, width - 20, height - 20], fill=(180, 95, 45))
        draw.ellipse([40, 40, width - 40, height - 40], fill=(60, 145, 75))

    buf = io.BytesIO()
    if fmt.upper() == "JPEG" and with_exif_gps:
        exif = img.getexif()
        # 271 = Make, 34853 = GPSInfo IFD pointer mock tag
        exif[271] = "SecretCameraBrand"
        exif[305] = "GPS-106.8456E-6.2088S"
        img.save(buf, format="JPEG", exif=exif.tobytes())
    else:
        img.save(buf, format=fmt.upper())
    return buf.getvalue()
