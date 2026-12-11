"""Low-level ASGI middleware.

Middleware wraps EVERY request/response, like layers of an onion:
    request -> SecurityHeaders -> BodySizeLimit -> CORS -> your endpoint
    response <-                <-               <-      <-

These are written as "pure ASGI" middleware (scope, receive, send) instead of
BaseHTTPMiddleware, because that can stream large bodies without buffering them.
"""

import json
import logging
import re
import time
import uuid

from app.core.config import get_settings
from app.core.errors import error_body
from app.core.logging import request_id_var

_request_logger = logging.getLogger("applymate.request")
_SAFE_REQUEST_ID = re.compile(r"[A-Za-z0-9._-]{8,64}")


class BodySizeLimitMiddleware:
    """Reject request bodies larger than `max_bytes` with 413 Payload Too Large.

    Checks the Content-Length header first (cheap), and also counts the bytes as they
    actually arrive, because a client can lie about Content-Length or omit it.
    """

    def __init__(self, app, max_bytes: int):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        headers = dict(scope.get("headers") or [])
        declared = headers.get(b"content-length")
        if declared is not None and declared.isdigit() and int(declared) > self.max_bytes:
            return await self._reject(send)

        received = 0
        response_started = False

        async def limited_receive():
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    raise _BodyTooLarge()
            return message

        async def tracking_send(message):
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, tracking_send)
        except _BodyTooLarge:
            if not response_started:
                await self._reject(send)

    async def _reject(self, send):
        body = json.dumps(error_body("payload_too_large", "Request body is too large.")).encode()
        await send(
            {
                "type": "http.response.start",
                "status": 413,
                "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())],
            }
        )
        await send({"type": "http.response.body", "body": body})


class _BodyTooLarge(Exception):
    pass


SECURITY_HEADERS = [
    (b"x-content-type-options", b"nosniff"),  # browser must not guess file types
    (b"x-frame-options", b"DENY"),  # our API must never be shown inside an <iframe> (clickjacking)
    (b"referrer-policy", b"strict-origin-when-cross-origin"),
    (b"cross-origin-resource-policy", b"same-site"),
]


class SecurityHeadersMiddleware:
    """Adds standard defensive HTTP headers to every response."""

    def __init__(self, app, hsts: bool = False):
        self.app = app
        self.headers = list(SECURITY_HEADERS)
        if hsts:  # only over HTTPS (production): "always use HTTPS for this site for 1 year"
            self.headers.append((b"strict-transport-security", b"max-age=31536000; includeSubDomains"))

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                existing = {name.lower() for name, _ in message.get("headers", [])}
                message["headers"] = list(message.get("headers", [])) + [
                    header for header in self.headers if header[0] not in existing
                ]
            await send(message)

        await self.app(scope, receive, send_with_headers)


class RequestContextMiddleware:
    """Gives every request an id and writes ONE log line per request: method, path, status, duration.

    - Accepts a sane incoming X-Request-ID (e.g. from a proxy) or creates one.
    - Returns it in the X-Request-ID response header, so a user or the frontend can quote it.
    - Logs the path WITHOUT the query string: queries can contain personal search terms.
    - Health checks (Render pings them constantly) are logged at DEBUG to keep logs readable.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        incoming = dict(scope.get("headers") or []).get(b"x-request-id", b"").decode("latin-1")
        request_id = incoming if _SAFE_REQUEST_ID.fullmatch(incoming) else uuid.uuid4().hex
        token = request_id_var.set(request_id)
        started = time.perf_counter()
        status_code = 500  # if the app crashes before answering

        async def send_with_id(message):
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                message["headers"] = list(message.get("headers", [])) + [(b"x-request-id", request_id.encode())]
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        finally:
            path = scope.get("path", "")
            duration_ms = round((time.perf_counter() - started) * 1000)
            level = logging.DEBUG if path.endswith("/health") else (logging.WARNING if status_code >= 500 else logging.INFO)
            _request_logger.log(
                level,
                "%s %s -> %s in %sms",
                scope.get("method"), path, status_code, duration_ms,
                extra={"method": scope.get("method"), "path": path, "status": status_code, "duration_ms": duration_ms},
            )
            route = scope.get("route")
            if path.startswith("/api/") and scope.get("method") != "OPTIONS" and not path.endswith("/health"):
                # The route TEMPLATE (/applications/{application_id}), never the real path with ids.
                template = getattr(route, "path", None)
                route_name = f"{get_settings().API_V1_PREFIX}{template}" if template else "(unknown route)"
                user_id = (scope.get("state") or {}).get("user_id")
                try:
                    from fastapi.concurrency import run_in_threadpool

                    from app.services import request_log

                    await run_in_threadpool(
                        request_log.save_request, scope["app"],
                        method=scope.get("method", ""), route=route_name, status_code=status_code, duration_ms=duration_ms, user_id=user_id,
                    )
                except Exception:  # pragma: no cover - never break the response
                    _request_logger.warning("request log failed", exc_info=True)
            request_id_var.reset(token)

