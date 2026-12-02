"""Vercel entry point: Vercel's Python runtime looks for an ASGI app named `app` here.

All routes are sent to this function by vercel.json; FastAPI does the routing as usual.
Locally nothing changes: `uvicorn app.main:app` still works.
"""

from app.main import app  # noqa: F401
