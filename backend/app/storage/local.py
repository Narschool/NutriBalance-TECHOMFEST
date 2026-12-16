from __future__ import annotations

from pathlib import Path

from app.core.config import get_settings
from app.core.exceptions import NotFoundError
from app.core.security import create_signed_object_signature


class LocalPrivateStorageProvider:
    """Private filesystem object store for local development and automated tests."""

    def __init__(self, base_dir: str | None = None) -> None:
        settings = get_settings()
        self.base_path = Path(base_dir or settings.LOCAL_STORAGE_PATH).resolve()
        self.base_path.mkdir(parents=True, exist_ok=True)

    def _resolve_safe_path(self, object_key: str) -> Path:
        candidate = (self.base_path / object_key).resolve()
        if not str(candidate).startswith(str(self.base_path)):
            raise ValueError("Invalid object key path traversal attempted.")
        return candidate

    def put_bytes(self, object_key: str, data: bytes, content_type: str) -> None:
        target = self._resolve_safe_path(object_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    def get_bytes(self, object_key: str) -> bytes:
        target = self._resolve_safe_path(object_key)
        if not target.exists():
            raise NotFoundError("Stored image object not found.")
        return target.read_bytes()

    def delete_object(self, object_key: str) -> None:
        target = self._resolve_safe_path(object_key)
        if target.exists():
            target.unlink()

    def generate_signed_url(
        self, object_key: str, scan_id: str, user_id: str, ttl_seconds: int
    ) -> str:
        settings = get_settings()
        expires_at, sig = create_signed_object_signature(object_key, user_id, scan_id, ttl_seconds)
        return (
            f"{settings.API_V1_PREFIX}/food-scans/{scan_id}/image"
            f"?expires={expires_at}&sig={sig}"
        )
