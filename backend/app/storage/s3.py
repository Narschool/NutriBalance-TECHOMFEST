from __future__ import annotations

import importlib.util

from app.core.config import get_settings
from app.storage.base import PrivateStorageProvider
from app.storage.local import LocalPrivateStorageProvider


class S3StorageProvider:
    """Private S3 / MinIO object storage adapter using boto3."""

    def __init__(self) -> None:
        import boto3
        from botocore.config import Config

        settings = get_settings()
        self.bucket = settings.S3_BUCKET_NAME
        self.client = boto3.client(
            "s3",
            endpoint_url=settings.S3_ENDPOINT_URL,
            aws_access_key_id=settings.S3_ACCESS_KEY_ID,
            aws_secret_access_key=settings.S3_SECRET_ACCESS_KEY,
            region_name=settings.S3_REGION,
            config=Config(signature_version="s3v4"),
        )
        self._ensure_bucket()

    def _ensure_bucket(self) -> None:
        try:
            self.client.head_bucket(Bucket=self.bucket)
        except Exception:
            try:
                self.client.create_bucket(Bucket=self.bucket)
            except Exception as exc:
                import logging

                logging.getLogger("nutribalance.storage").warning(
                    "Unable to verify/create S3 bucket %s: %s", self.bucket, type(exc).__name__
                )

    def put_bytes(self, object_key: str, data: bytes, content_type: str) -> None:
        self.client.put_object(
            Bucket=self.bucket,
            Key=object_key,
            Body=data,
            ContentType=content_type,
            ACL="private",
        )

    def get_bytes(self, object_key: str) -> bytes:
        resp = self.client.get_object(Bucket=self.bucket, Key=object_key)
        return resp["Body"].read()

    def delete_object(self, object_key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=object_key)

    def generate_signed_url(
        self, object_key: str, scan_id: str, user_id: str, ttl_seconds: int
    ) -> str:
        return self.client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": object_key},
            ExpiresIn=ttl_seconds,
        )


def get_storage_provider() -> PrivateStorageProvider:
    settings = get_settings()
    if settings.STORAGE_BACKEND == "s3" and importlib.util.find_spec("boto3") is not None:
        return S3StorageProvider()
    return LocalPrivateStorageProvider()
