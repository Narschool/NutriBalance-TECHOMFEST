from __future__ import annotations

import re
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, WithJsonSchema

_EMAIL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")


def normalize_and_validate_email(value: str) -> str:
    cleaned = value.strip().lower()
    if len(cleaned) > 254 or not _EMAIL_RE.match(cleaned):
        raise ValueError("Invalid email address format.")
    return cleaned


ValidatedEmail = Annotated[
    str,
    AfterValidator(normalize_and_validate_email),
    WithJsonSchema({"type": "string", "format": "email"}),
]


class StrictModel(BaseModel):
    """Base schema rejecting unknown fields to prevent mass assignment."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class PaginationParams(BaseModel):
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0, le=10000)
