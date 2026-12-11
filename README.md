# ApplyMate

**Your AI-powered job search companion.** Track every application, manage resumes, compare your resume with job descriptions using Google Gemini, practice interviews, schedule follow-ups, and see your real progress, all in one app.

> Full stack portfolio project: React + FastAPI + PostgreSQL + Gemini. 352 backend and 201 frontend automated tests.

Two separate portals share one backend: the **user portal** for job seekers (`/login`) and the **admin portal**
for administrators (`/admin/login`), with roles enforced on every API call. See [docs/admin-portal.md](docs/admin-portal.md).

## Features

| Module | What you can do |
|---|---|
| **Accounts** | Register (with password confirmation) and login (Argon2 + JWT), remember me, forgot/reset password, logout on every device, change password, delete account and all data |
| **My Profile** | Headline, contact links, skills, education, experience and career preferences (roles, locations, work modes, salary, notice period) |
| **Dashboard & analytics** | Totals, this month, shortlisted, interviews, offers, rejections, response rate (with its formula). Weekly, status and monthly charts with table views, all computed from your data in your timezone |
| **Applications** | CRUD, search, status filter, sorting, pagination, Kanban board, detail page, quick status changes |
| **Companies** | Company records, recruiter contacts, linked applications (created automatically from applications) |
| **Resumes** | Secure PDF upload (validated by content, not name), multiple versions, default resume, text extraction, private download |
| **AI Resume Analyzer** | Matching/missing skills, keyword table, relevant experience, project relevance, suggestions, study topics, and an **explained** heuristic match score |
| **AI Job Match** | Requirement-by-requirement met/partial/missing with evidence, project ideas, interview topics |
| **Interview Prep** | Questions by role, level and 8 categories (optionally tailored to a saved job), model answers, AI feedback on your answers |
| **Career Assistant** | Chat with saved conversations and optional, minimal job-search context |
| **Calendar** | Interviews, reminders and follow-up dates in a month view, timezone-aware |
| **Admin portal** | Separate login and layout: platform dashboard, user management (activate, deactivate, reset link, delete), applications/resume/AI usage overviews, system status, API and database monitoring, error logs, reports with CSV export, platform settings |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, Axios, Recharts, Lucide icons |
| Backend | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PyJWT, Argon2 |
| Database | PostgreSQL 17 |
| AI | Google Gemini via the official `google-genai` SDK (structured JSON output) |
| PDF | PyMuPDF |
| Tests | Pytest (real PostgreSQL, isolated schema), Vitest + React Testing Library |
| Deploy | Vercel (frontend + API), Neon PostgreSQL with pgvector, GitHub Actions CI |
| Containers | Docker (multi-stage images), Docker Compose (PostgreSQL + API + web) |
| API testing | Postman collection (87 endpoints + scripted end-to-end flow), Newman in CI |

## Project structure

```
ApplyMate/
├── frontend/          React SPA
│   └── src/{components,pages,layouts,services,hooks,context,utils}
├── backend/           FastAPI app
│   ├── app/{api/v1/endpoints,core,database,models,schemas,services,utils}
│   ├── alembic/       database migrations
│   └── tests/         pytest suite
├── postman/           Postman collection + environment (generated from OpenAPI)
├── docs/              architecture, schema, API, security, deployment, learning notes
├── docker-compose.yml PostgreSQL + API + web in containers
├── render.yaml        backend + database blueprint
└── .github/workflows/ci.yml
```

## Run with Docker (quickest)

**Prerequisite:** [Docker Desktop](https://www.docker.com/products/docker-desktop/). No Python, Node or PostgreSQL needed.

```bash
docker compose up --build        # first run builds the images (a few minutes)
```

| | URL |
|---|---|
| Web app | http://localhost:8080 |
| API + interactive docs | http://localhost:8000/docs |
| PostgreSQL (pgvector) | `localhost:5433`, user / password / database `applymate` |

The API container applies the database migrations on start. For AI features, create a `.env` file next to
`docker-compose.yml` with `GEMINI_API_KEY=...` (it is git-ignored). Stop with `Ctrl+C`; `docker compose down -v`
also deletes the database volume. How it is built: [docs/docker.md](docs/docker.md).

## Run locally (without Docker)

**Prerequisites:** Node.js 20+, Python 3.12+, PostgreSQL 16+ on `localhost:5432`.

```sql
-- once, as the postgres superuser (psql or pgAdmin)
CREATE USER applymate WITH PASSWORD 'applymate';
CREATE DATABASE applymate OWNER applymate;
```

```bash
# Backend
cd backend
python -m venv .venv
.venv\Scripts\activate                 # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                 # add GEMINI_API_KEY to enable AI features
alembic upgrade head                   # create the tables
python -m app.scripts.create_admin --email admin@example.com --name "Admin"   # optional: an administrator
uvicorn app.main:app --reload          # http://localhost:8000/docs

# Frontend (second terminal)
cd frontend
npm install
copy .env.example .env
npm run dev                            # http://localhost:5173
```

## Tests

```bash
cd backend  && .venv\Scripts\python -m pytest -q     # 352 tests (uses TEST_DATABASE_URL, a separate pytest schema)
cd frontend && npm test                               # 201 tests
```

## API testing with Postman

Import [`postman/ApplyMate.postman_collection.json`](postman/) into Postman and run the **Quick start (run me)**
folder: it registers a throwaway account, logs in (the token is saved automatically), creates an application,
moves it to Interview, checks the company page and the dashboard, then deletes everything again, with a test on
every step. All 87 endpoints are in the other folders (the **Admin** folder uses its own admin token). Details: [postman/README.md](postman/README.md).

## Documentation
- [Admin and user portals](docs/admin-portal.md): first administrator, security model, password reset, admin pages
- [Docker setup](docs/docker.md): images, compose services, how they talk to each other
- [Architecture](docs/architecture.md): layers, request lifecycle, AI layer
- [Database schema](docs/database-schema.md): ER diagram, constraints, indexes
- [API documentation](docs/api-documentation.md): every endpoint (also live at `/docs`)
- [Security review](docs/security.md): each control and the test that proves it
- [Deployment guide](docs/deployment.md): Render + Vercel, step by step
- [Learning notes](docs/learning-notes.md): a lesson per phase, with interview questions and practice tasks
- [Progress checklist](docs/progress-checklist.md)

## Responsible AI
Match scores are **estimated heuristics** computed from AI classifications with a documented formula. They are not ATS scores or hiring decisions. Prompts forbid inventing experience. Contact details are removed before text is sent to the AI provider, and the API key never leaves the server.
