from __future__ import annotations

import hashlib
import io
import uuid
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings
from app.core.exceptions import BadRequestError, PayloadTooLargeError

# Prevent decompression bomb attacks
Image.MAX_IMAGE_PIXELS = 40_000_000

ALLOWED_FORMATS: dict[str, tuple[str, str]] = {
    "JPEG": ("image/jpeg", "jpg"),
    "PNG": ("image/png", "png"),
    "WEBP": ("image/webp", "webp"),
}

MIN_DIMENSION = 64
MAX_DIMENSION = 8192


@dataclass(frozen=True)
class SanitizedImage:
    clean_bytes: bytes
    content_type: str
    extension: str
    width: int
    height: int
    sha256_hash: str


def sanitize_uploaded_image(raw_bytes: bytes) -> SanitizedImage:
    """Validate untrusted image bytes, enforce size/dimensions, strip EXIF, and re-encode."""
    settings = get_settings()
    if not raw_bytes:
        raise BadRequestError("Uploaded image file is empty.")
    if len(raw_bytes) > settings.MAX_UPLOAD_BYTES:
        raise PayloadTooLargeError(
            f"Image exceeds maximum allowed size of {settings.MAX_UPLOAD_BYTES} bytes."
        )

    # Reject obvious script/HTML polyglot prefixes before decoding
    head = raw_bytes[:64].lstrip().lower()
    if head.startswith((b"<html", b"<!doctype", b"<script", b"<svg", b"<?php", b"#!/", b"mz")):
        raise BadRequestError("Unsupported or potentially unsafe file content.")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img_check:
            fmt = (img_check.format or "").upper()
            img_check.verify()
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as exc:
        raise BadRequestError("File is not a valid supported image (JPEG, PNG, WEBP).") from exc

    if fmt not in ALLOWED_FORMATS:
        raise BadRequestError("Unsupported image format. Allowed formats: JPEG, PNG, WEBP.")

    content_type, ext = ALLOWED_FORMATS[fmt]

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            width, height = img.size
            if (
                width < MIN_DIMENSION
                or height < MIN_DIMENSION
                or width > MAX_DIMENSION
                or height > MAX_DIMENSION
            ):
                raise BadRequestError(
                    f"Image dimensions must be between {MIN_DIMENSION}px and {MAX_DIMENSION}px."
                )

            # Convert mode safely & re-encode cleanly without EXIF/metadata
            if fmt == "JPEG" and img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            elif fmt in ("PNG", "WEBP") and img.mode not in ("RGB", "RGBA", "L"):
                img = img.convert("RGBA")

            clean_img = Image.new(img.mode, img.size)
            clean_img.paste(img)

            out_buf = io.BytesIO()
            save_kwargs: dict = {}
            if fmt == "JPEG":
                save_kwargs = {"quality": 88, "optimize": True}
            elif fmt == "WEBP":
                save_kwargs = {"quality": 88}
            clean_img.save(out_buf, format=fmt, **save_kwargs)
            clean_bytes = out_buf.getvalue()
    except BadRequestError:
        raise
    except Exception as exc:
        raise BadRequestError("Unable to process uploaded image safely.") from exc

    sha256_hash = hashlib.sha256(clean_bytes).hexdigest()
    return SanitizedImage(
        clean_bytes=clean_bytes,
        content_type=content_type,
        extension=ext,
        width=width,
        height=height,
        sha256_hash=sha256_hash,
    )


def generate_private_object_key(user_id: uuid.UUID, extension: str) -> str:
    """Generate an unpredictable private storage key with zero user-controlled path parts."""
    safe_ext = extension.lower().strip(".")
    if safe_ext not in {"jpg", "png", "webp"}:
        safe_ext = "jpg"
    return f"scans/{user_id}/{uuid.uuid4().hex}.{safe_ext}"
