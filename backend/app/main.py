"""ApplyMate API entry point.

This file only *assembles* the application: create FastAPI, add middleware,
register error handlers, mount routers. Business logic lives in services/,
endpoints in api/v1/endpoints/.

Run locally:  uvicorn app.main:app --reload
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.core.middleware import BodySizeLimitMiddleware, RequestContextMiddleware, SecurityHeadersMiddleware


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.LOG_LEVEL, settings.LOG_FORMAT)

    app = FastAPI(
        title=settings.APP_NAME,
        description="Backend API for ApplyMate: your AI-powered job search companion.",
        version="1.0.0",
        docs_url="/docs" if settings.ENABLE_API_DOCS else None,
        redoc_url="/redoc" if settings.ENABLE_API_DOCS else None,
        openapi_url="/openapi.json" if settings.ENABLE_API_DOCS else None,
    )

    # Middleware: the LAST one added is the OUTERMOST layer.
    # Resulting order for a request: RequestContext -> SecurityHeaders -> CORS -> BodySizeLimit -> endpoint.
    # RequestContext is outermost so its id and timing cover everything, even rejected requests.
    # CORS sits outside BodySizeLimit so even a 413 response carries CORS headers
    # (otherwise the browser would hide the real error from our frontend).
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=settings.MAX_REQUEST_BODY_BYTES)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=False,  # we send the JWT in the Authorization header, not cookies
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["Content-Disposition", "Retry-After", "X-Request-ID"],
    )
    app.add_middleware(SecurityHeadersMiddleware, hsts=settings.is_production)
    app.add_middleware(RequestContextMiddleware)

    register_exception_handlers(app)
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {"message": "ApplyMate API is running. See /docs for documentation."}

    return app


app = create_app()
