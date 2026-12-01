"""ApplyMate API entry point.

This file only *assembles* the application: create FastAPI, add middleware,
mount routers. Business logic lives in services/, endpoints in api/v1/endpoints/.

Run locally:  uvicorn app.main:app --reload
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import get_settings


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.APP_NAME,
        description="Backend API for ApplyMate — your AI-powered job search companion.",
        version="0.1.0",
    )

    # CORS: the browser blocks JavaScript on http://localhost:5173 from reading
    # responses from http://localhost:8000 unless the API explicitly allows it.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {"message": "ApplyMate API is running. See /docs for documentation."}

    return app


app = create_app()
