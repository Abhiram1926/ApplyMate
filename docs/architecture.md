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

## 6. AI layer

```
endpoint (ai.py) ──▶ analysis / interview / chat service ──▶ AIProvider (provider.py) ──▶ Gemini
                          │                                       ▲
                          ├─ privacy.prepare_text (redact + cap)   │  tests: FakeAIProvider
                          ├─ prompts.py (grounding, injection tags)│  via dependency_overrides
                          ├─ schemas.py (structured output + OUR scoring formula)
                          └─ ai_analyses / chat_* tables (results, tokens, cache hash)
```

- **One provider class** talks to Gemini: timeouts, error translation, token usage, and Pydantic validation of structured JSON (with one retry).
- **Scores are computed by our code** from the AI's classifications, so they're explainable and consistent.
- **Cost control:** input caching by hash, validation before any call, input caps, a per-user rate limit, and token tracking.

### Agent (Phase 15)

```
chat (use_tools) ──▶ agent_service.run_agent ──loop (≤6 steps)──▶ provider.generate_with_tools ──▶ Gemini
                          │   model asks for a tool
                          ▼
                     agent_tools.TOOLS (allow-list, Pydantic args, user from JWT)
                          ├─ READ  → run now (application / dashboard / RAG services) → result back to the model
                          └─ WRITE → describe + validate only → agent_actions (pending)
                                         user clicks Confirm ──▶ confirm_action: lock, re-validate, run service
```

The model **chooses**; our code **decides and executes**. Write tools reuse the same services as the normal API, so ownership rules can't drift.

### Monitoring (Phase 16)

```
request ─▶ RequestContextMiddleware (request id, timing, 1 log line)
             └─▶ route with track_ai_usage ─▶ endpoint ─▶ provider._guard ─▶ Gemini
                       │ collects (ContextVar)        └── monitoring.record(op, model, ms, tokens, ok/error) + log line
                       └── on exit (success or error) ─▶ ai_usage_events ─▶ GET /ai/usage, daily budget check
```

## 7. Request lifecycle (protected endpoint)

1. **SecurityHeaders → CORS → BodySizeLimit** middleware.
2. **Router** matches `/api/v1/...`.
3. **Dependencies:** `get_db` (session), `get_current_user` (JWT → user, else 401), optional rate limit, optional AI provider.
4. **Pydantic** validates the body and query (422 on failure).
5. **Service:** business rules, with every query scoped by `user_id` (`get_owned` → 404 for others).
6. **Response model** filters the output (no hashes or secrets).
7. **Exception handlers** turn any `AppError` into `{error: {code, message, details}}`.

## 8. Environments
| | Local | Production (planned) |
|---|---|---|
| Frontend | Vite dev server :5173 | Vercel (static build, `vercel.json` rewrites + CSP) |
| Backend | uvicorn :8000 | Render (`render.yaml`, migrations on start, proxy headers) |
| Database | local PostgreSQL 17 | Render managed PostgreSQL 17 |
| Config | `.env` files (git-ignored) | platform environment variables |
| CI | `pytest`, `npm test` locally | GitHub Actions (`.github/workflows/ci.yml`) |

See [deployment.md](deployment.md) and [security.md](security.md).
