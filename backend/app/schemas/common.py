"""Schemas shared by many endpoints: pagination."""

import math
import re
from typing import Annotated, Generic, TypeVar
from urllib.parse import urlparse

from fastapi import Depends, Query
from pydantic import BaseModel, ConfigDict, field_validator

T = TypeVar("T")


class CleanInput(BaseModel):
    """Base for request bodies: trims every string and turns "" into None.

    HTML forms send "" for empty optional fields; storing None keeps the database clean
    ("no website" is NULL, not an empty string).
    """

    @field_validator("*", mode="before")
    @classmethod
    def strip_strings(cls, value):
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value


def validate_http_url(value: str | None) -> str | None:
    """Only allow http(s) links: blocks javascript:alert(1) style URLs that would run code when clicked."""
    if value is None:
        return None
    error = "Enter a valid web address, e.g. https://example.com"
    has_web_scheme = value.lower().startswith(("http://", "https://"))
    # Any other scheme ("javascript:", "data:", "file:") is rejected, but "site.com:8080" is fine.
    if not has_web_scheme and re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d)", value):
        raise ValueError(error)
    if not has_web_scheme:
        value = f"https://{value}"
    parsed = urlparse(value)
    try:
        parsed.port  # raises ValueError for nonsense like "host:abc"
    except ValueError as exc:
        raise ValueError(error) from exc
    hostname = parsed.hostname or ""
    if " " in value or not ("." in hostname or hostname == "localhost"):
        raise ValueError(error)
    return value


class ORMModel(BaseModel):
    """Base for response schemas built from SQLAlchemy objects.

    from_attributes=True lets Pydantic read `obj.job_title` instead of only `dict["job_title"]`.
    """

    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    """A page of results: {"items": [...], "total": 42, "page": 1, "page_size": 20, "pages": 3}"""

    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int

    @classmethod
    def build(cls, items: list, total: int, params: "PaginationParams") -> "Page":
        return cls(
            items=items,
            total=total,
            page=params.page,
            page_size=params.page_size,
            pages=math.ceil(total / params.page_size) if total else 0,
        )


class PaginationParams(BaseModel):
    page: int
    page_size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


def pagination_params(
    page: Annotated[int, Query(ge=1, description="Page number, starting at 1")] = 1,
    page_size: Annotated[int, Query(ge=1, le=100, description="Items per page (max 100)")] = 20,
) -> PaginationParams:
    return PaginationParams(page=page, page_size=page_size)


Pagination = Annotated[PaginationParams, Depends(pagination_params)]
