"""Low-level ASGI middleware.

Middleware wraps EVERY request/response, like layers of an onion:
    request -> SecurityHeaders -> BodySizeLimit -> CORS -> your endpoint
    response <-                <-               <-      <-

These are written as "pure ASGI" middleware (scope, receive, send) instead of
BaseHTTPMiddleware, because that can stream large bodies without buffering them.
"""

import json

from app.core.errors import error_body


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
