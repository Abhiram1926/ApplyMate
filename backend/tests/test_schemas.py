"""Unit tests for shared input helpers."""

import pytest

from app.schemas.common import validate_http_url


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("https://acme.com/jobs/1", "https://acme.com/jobs/1"),
        ("acme.com/careers", "https://acme.com/careers"),
        ("http://localhost:3000/x", "http://localhost:3000/x"),
        ("jobs.acme.com:8443/apply", "https://jobs.acme.com:8443/apply"),
    ],
)
def test_valid_urls(raw, expected):
    assert validate_http_url(raw) == expected


@pytest.mark.parametrize(
    "raw",
    ["javascript:alert(1)", "data:text/html,<script>", "file:///etc/passwd", "not a url", "acme", "https://", "host:abc"],
)
def test_invalid_urls(raw):
    with pytest.raises(ValueError):
        validate_http_url(raw)
