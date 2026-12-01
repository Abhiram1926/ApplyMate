# ApplyMate – Architecture

## 1. Style: modular monolith

ApplyMate is **one backend application** (a monolith) that is internally split into **modules** (auth, applications, companies, resumes, AI, ...). We chose this over microservices because:

- One codebase, one deployment, one database: simple to run, debug, and explain.
- Clear internal boundaries (endpoints → services → models), so a module could be split out later if needed.

## 2. The big picture

```
┌──────────────────────┐   HTTPS + JSON    ┌──────────────────────────┐   SQL (psycopg)   ┌──────────────┐
│  React SPA (Vite)    │ ───────────────▶ │  FastAPI  /api/v1/...     │ ───────────────▶ │  PostgreSQL  │
│  browser, port 5173  │ ◀─────────────── │  port 8000                │ ◀─────────────── │  port 5432   │
└──────────────────────┘   JWT in header   │                          │                  └──────────────┘
                                           │  services/ai_service.py  │   HTTPS (SDK)    ┌──────────────┐
                                           │                          │ ───────────────▶ │ Google Gemini│
                                           └──────────────────────────┘                  └──────────────┘
```

Key rules:
- **The browser never talks to the database or to Gemini directly.** Everything goes through FastAPI, which checks who you are and what you're allowed to see.
- **Secrets (DB password, JWT secret, Gemini API key) exist only on the backend**, read from environment variables.

## 3. Backend layers

| Folder | Responsibility | Example |
|---|---|---|
| `api/v1/endpoints/` | HTTP: parse the request, call a service, return a response | `applications.py` |
| `schemas/` | Pydantic models: the *shape* of request/response JSON, plus validation | `ApplicationCreate` |
| `services/` | Business logic: rules, calculations, AI calls | `dashboard_service.py` |
| `models/` | SQLAlchemy classes = database tables | `JobApplication` |
| `database/` | Engine, sessions, `Base` | `session.py` |
| `core/` | Config, security (hashing, JWT), shared dependencies | `config.py` |
| `utils/` | Small, generic helpers | PDF validation |

A request flows **endpoint → service → model/database** and back. Endpoints stay thin, so the logic can be tested without HTTP.

## 4. Frontend layers

| Folder | Responsibility |
|---|---|
| `pages/` | One component per screen/route (DashboardPage, ApplicationsPage, ...) |
| `layouts/` | Page shells: sidebar + top bar wrapping the pages |
| `components/common/` | Design system: Button, Input, Card, Modal, Badge, Table, Toast |
| `components/<feature>/` | Feature-specific pieces (ApplicationForm, ResumeUploader, ...) |
| `services/` | All HTTP calls (one shared Axios client + one file per resource) |
| `context/` | App-wide state (logged-in user, toasts) |
| `hooks/` | Reusable logic (`useAuth`, `useDebounce`, ...) |
| `utils/` | Pure helper functions (date formatting, ...) |

Components never call Axios directly; they call a function in `services/`. This keeps UI code simple and makes testing easy, because we mock the service.

## 5. API conventions
- Versioned under `/api/v1`.
- REST: `GET` list/read, `POST` create, `PUT` update, `DELETE` delete.
- Correct status codes: 200, 201, 204, 400/422 (validation), 401 (not logged in), 403/404 (not yours / not found), 429 (rate-limited), 503 (dependency down).
- Every user-owned query is filtered by `user_id = current_user.id`.

## 6. Environments
| | Local | Production (planned) |
|---|---|---|
| Frontend | Vite dev server :5173 | Vercel (static build) |
| Backend | uvicorn :8000 | Render / Railway |
| Database | local PostgreSQL | managed PostgreSQL |
| Config | `.env` files (git-ignored) | platform environment variables |
