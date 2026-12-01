# ApplyMate – Development Progress Checklist

Legend: [x] done and tested · [ ] to do · ⚠️ blocked

## Phase 1 – Project setup & architecture
- [x] Inspect workspace (empty; Node 24, Python 3.13, Git found; PostgreSQL installed manually: winget download was blocked with 403)
- [x] Folder structure (frontend / backend / docs)
- [x] Git repository initialized, `.gitignore` (secrets, venv, node_modules, uploads)
- [x] Backend: virtualenv + `requirements.txt`
- [x] Backend: settings from environment (`core/config.py`), `.env.example`
- [x] Backend: SQLAlchemy engine/session (`database/session.py`), `Base`
- [x] Backend: FastAPI app factory, CORS, `/api/v1` router
- [x] Backend: `GET /api/v1/health` (API + DB check) and 4 passing pytest tests
- [x] Frontend: Vite + React + Tailwind v4 + Router + Axios, design tokens
- [x] Frontend: shared Axios client, health service, System Status page
- [x] Frontend: Vitest + Testing Library, 3 passing tests, production build OK
- [x] Connectivity test: browser origin → FastAPI (CORS ok)
- [x] Install PostgreSQL 17.12, create `applymate` user/database, verify `database: ok` (health → 200)
- [x] Docs: README, architecture, schema plan, API docs, learning notes

## Phase 2 – Design system & dashboard UI
- [x] Design tokens (colors, font, focus ring) in `index.css`
- [x] Common components: Button, Input, Select, Textarea, FormField, Card, Badge/StatusBadge, Modal, DataTable, Toast, EmptyState, Spinner, PageHeader
- [x] Utilities: `cn`, form validation, table sorting, application status metadata
- [x] App layout: responsive sidebar + sticky top bar + mobile drawer + skip link
- [x] Routes: Dashboard, System status, UI kit (dev only), 404; planned modules shown as disabled "Soon" items
- [x] Dashboard: honest empty state + live system card (no fake numbers)
- [x] 43 frontend tests passing (components, validation, layout, routing); production build OK

## Phase 3 – Database models
- [x] SQLAlchemy models for all 9 tables (UUID PKs, FKs, indexes, timestamps)
- [x] Alembic setup + first migration (applied; `alembic check` clean)
- [x] ER diagram finalized in `database-schema.md`
- [x] Isolated test schema + 9 model/constraint tests

## Phase 4 – Backend API foundations
- [x] Consistent error format, pagination helper, request size limit, security headers, rate limiter, production config guard (10 tests)
- [x] Shared schemas (ORMModel, Page[T]); per-resource schemas are added with each module

## Phase 5 – Authentication & authorization
- [ ] Argon2 hashing, register / login / me, JWT
- [ ] `get_current_user` dependency, protected routes
- [ ] Frontend: AuthContext, login/register pages, ProtectedRoute
- [ ] Login rate limiting; auth + authorization tests

## Phase 6 – Applications & companies
- [ ] CRUD + search, filter by status, sort by date, pagination
- [ ] Data table + Kanban board, detail view, status updates
- [ ] Company CRUD, recruiter contacts, linked applications
- [ ] Ownership tests (user A can't read user B's data)

## Phase 7 – Resumes
- [ ] PDF upload (size limit, magic-byte check, safe random filenames, private storage)
- [ ] PyMuPDF text extraction, versions, default resume, delete
- [ ] Tests with sample PDFs

## Phase 8 – AI resume analyzer & job match
- [ ] `ai_service.py` (google-genai, structured JSON output, Pydantic validation)
- [ ] Timeouts, rate-limit/429 handling, token usage stored
- [ ] Results saved in `ai_analyses`; analysis UI with score explanation and disclaimer
- [ ] Tests with mocked Gemini responses

## Phase 9 – Interview prep & AI career assistant
- [ ] Question generation by role / level / category; answer evaluation
- [ ] Chat sessions + messages, chat UI
- [ ] Mocked-AI tests

## Phase 10 – Calendar, reminders, analytics
- [ ] Interviews and reminders (timezone-aware), upcoming events
- [ ] Dashboard summary + charts from real data (Recharts)

## Phase 11 – Testing, security review, bug fixing
- [ ] Full test pass, security checklist, accessibility pass

## Phase 12 – Deployment & docs
- [ ] Production config, Vercel + Render instructions (no paid services without approval)
- [ ] Final README, screenshots
