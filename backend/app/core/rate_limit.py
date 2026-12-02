"""Simple in-memory rate limiting (sliding window).

Example: allow 10 login attempts per IP per 60 seconds; the 11th gets HTTP 429.

Why in-memory? No extra service needed, which is fine for one server process.
Limitation: counts are per process and reset on restart. With several server instances
you'd store counts in Redis instead. This is documented in docs/security.md.
"""

import threading
import time
from collections import defaultdict, deque

from fastapi import Depends, Request

from app.core.config import get_settings
from app.core.errors import RateLimitError


class SlidingWindowRateLimiter:
    def __init__(self):
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()  # FastAPI runs sync endpoints in several threads

    def hit(self, key: str, limit: int, window_seconds: int) -> int | None:
        """Record a request. Returns None if allowed, or seconds to wait if the limit is exceeded."""
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and hits[0] <= now - window_seconds:
                hits.popleft()  # forget requests older than the window
            if len(hits) >= limit:
                return max(1, int(hits[0] + window_seconds - now) + 1)
            hits.append(now)
            return None

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = SlidingWindowRateLimiter()


def client_ip(request: Request) -> str:
    """The caller's IP, used as the rate-limit key for login/register.

    Behind a hosting proxy (Vercel), the TCP peer is the proxy, so every user would share
    one limit. Vercel puts the real client IP in `x-real-ip` (and overwrites any value the
    client sent). Only trust such a header when TRUSTED_CLIENT_IP_HEADER is set: anywhere
    else a client could simply send a fake one to dodge the limit.
    """
    header = get_settings().TRUSTED_CLIENT_IP_HEADER
    if header:
        value = request.headers.get(header, "").split(",")[0].strip()
        if value:
            return value
    return request.client.host if request.client else "unknown"


def enforce(key: str, limit: int, window_seconds: int = 60) -> None:
    if not get_settings().RATE_LIMIT_ENABLED:
        return
    retry_after = limiter.hit(key, limit, window_seconds)
    if retry_after is not None:
        raise RateLimitError(
            f"Too many requests. Please wait {retry_after} seconds and try again.",
            headers={"Retry-After": str(retry_after)},
        )


def auth_rate_limit(request: Request) -> None:
    """Dependency for login/register: limit per client IP and endpoint."""
    enforce(f"auth:{request.url.path}:{client_ip(request)}", get_settings().AUTH_RATE_LIMIT_PER_MINUTE)


AuthRateLimit = Depends(auth_rate_limit)
