"""Collects every v1 endpoint module into one router.

main.py mounts this router under /api/v1, so `health.router`'s "/health"
becomes "/api/v1/health". New modules get added here.
"""

from fastapi import APIRouter

from app.api.v1.endpoints import admin, ai, applications, auth, companies, dashboard, health, profile, resumes, scheduling, search

api_router = APIRouter()
api_router.include_router(health.router, tags=["Health"])
api_router.include_router(auth.router)
api_router.include_router(profile.router)
api_router.include_router(applications.router)
api_router.include_router(companies.router)
api_router.include_router(resumes.router)
api_router.include_router(ai.router)
api_router.include_router(scheduling.interviews)
api_router.include_router(scheduling.reminders)
api_router.include_router(scheduling.calendar)
api_router.include_router(dashboard.router)
api_router.include_router(search.router)
api_router.include_router(admin.router)  # administrators only (router-level check)
