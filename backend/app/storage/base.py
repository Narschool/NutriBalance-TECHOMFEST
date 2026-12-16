from __future__ import annotations

from typing import Protocol


class PrivateStorageProvider(Protocol):
    def put_bytes(self, object_key: str, data: bytes, content_type: str) -> None: ...

    def get_bytes(self, object_key: str) -> bytes: ...

    def delete_object(self, object_key: str) -> None: ...

    def generate_signed_url(
        self, object_key: str, scan_id: str, user_id: str, ttl_seconds: int
    ) -> str: ...
