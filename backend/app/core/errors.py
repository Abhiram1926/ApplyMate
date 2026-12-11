"""One consistent error format for the whole API.

Every error response looks like:
    {"error": {"code": "not_found", "message": "Application not found", "details": null}}

The frontend can therefore always show `error.message`, and branch on `error.code`.

Services raise these exceptions (e.g. `raise NotFoundError("Application not found")`);
they never need to know about HTTP. The handlers below convert them into responses.
"""

import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError, InterfaceError, OperationalError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("applymate")


class AppError(Exception):
    status_code = status.HTTP_400_BAD_REQUEST
    code = "bad_request"

    def __init__(self, message: str, *, details=None, headers: dict | None = None):
        super().__init__(message)
        self.message = message
        self.details = details
        self.headers = headers


class NotFoundError(AppError):
    status_code = status.HTTP_404_NOT_FOUND
    code = "not_found"


class ConflictError(AppError):
    status_code = status.HTTP_409_CONFLICT
    code = "conflict"


class AuthenticationError(AppError):
    status_code = status.HTTP_401_UNAUTHORIZED
    code = "not_authenticated"

    def __init__(self, message: str = "Not authenticated", **kwargs):
        super().__init__(message, headers={"WWW-Authenticate": "Bearer"}, **kwargs)


class ForbiddenError(AppError):
    status_code = status.HTTP_403_FORBIDDEN
    code = "forbidden"


class ValidationAppError(AppError):
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    code = "validation_error"


class PayloadTooLargeError(AppError):
    status_code = status.HTTP_413_CONTENT_TOO_LARGE
    code = "payload_too_large"


class RateLimitError(AppError):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    code = "rate_limited"


class AIBudgetExceededError(AppError):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    code = "ai_budget_exceeded"


class ServiceUnavailableError(AppError):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    code = "service_unavailable"


class BadGatewayError(AppError):
    status_code = status.HTTP_502_BAD_GATEWAY
    code = "bad_gateway"


# OperationalError = the database is unreachable or went away (not a bug in a query).
_CONNECTION_ERRORS = (OperationalError, InterfaceError)


# What users see when something breaks on our side. Details go to the logs and the admin portal only.
TEMPORARY_PROBLEM = "We are experiencing temporary technical difficulties. Please try again shortly."

def error_body(code: str, message: str, details=None) -> dict:
    return {"error": {"code": code, "message": message, "details": details}}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code, content=error_body(exc.code, exc.message, exc.details), headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_: Request, exc: RequestValidationError):
        # Turn Pydantic's error list into {"field": "message"} pairs the frontend can show next to inputs.
        details = []
        for err in exc.errors():
            location = [str(part) for part in err.get("loc", []) if part not in ("body", "query", "path")]
            details.append({"field": ".".join(location) or None, "message": err.get("msg", "Invalid value")})
        first = details[0]["message"] if details else "Invalid request"
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content=error_body("validation_error", first.removeprefix("Value error, "), details),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(_: Request, exc: StarletteHTTPException):
        codes = {401: "not_authenticated", 403: "forbidden", 404: "not_found", 405: "method_not_allowed"}
        return JSONResponse(
            status_code=exc.status_code,
            content=error_body(codes.get(exc.status_code, "http_error"), str(exc.detail)),
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(DBAPIError)
    async def handle_database_error(_: Request, exc: DBAPIError):
        # The database could not be reached (network, DNS, it is restarting...): a clear 503 the
        # browser can read. (The catch-all below answers without CORS headers, which the browser
        # reports as "cannot reach the server" even though the API is running.)
        if exc.connection_invalidated or isinstance(exc, _CONNECTION_ERRORS):
            logger.error("Database unreachable: %s", str(exc.orig).splitlines()[0] if exc.orig else type(exc).__name__)
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content=error_body("service_unavailable", TEMPORARY_PROBLEM),
                headers={"Retry-After": "5"},
            )
        logger.exception("Database error", exc_info=exc)
        return JSONResponse(status_code=500, content=error_body("internal_error", TEMPORARY_PROBLEM))

    @app.exception_handler(Exception)
    async def handle_unexpected(request: Request, exc: Exception):
        # Log the full error for us; NEVER send stack traces or internals to the client.
        logger.exception("Unhandled error", exc_info=exc)
        from fastapi.concurrency import run_in_threadpool

        from app.services import request_log

        route = getattr(request.scope.get("route"), "path", request.url.path)
        await run_in_threadpool(request_log.save_unhandled_error, request.app, route=route, error_type=type(exc).__name__, user_id=getattr(request.state, "user_id", None))
        return JSONResponse(status_code=500, content=error_body("internal_error", TEMPORARY_PROBLEM))
