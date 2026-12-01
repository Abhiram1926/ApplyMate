# ApplyMate

**Your AI-powered job search companion.** Track every application, manage resumes, compare your resume with job descriptions using Google Gemini, practice interviews, schedule follow-ups, and see your real progress, all in one app.

> Full stack portfolio project: React + FastAPI + PostgreSQL + Gemini. 172 backend and 94 frontend automated tests.

## Features

| Module | What you can do |
|---|---|
| **Accounts** | Register/login (Argon2 + JWT), profile with target role, change password, delete account and all data |
| **Dashboard & analytics** | Totals, this month, shortlisted, interviews, offers, rejections, response rate (with its formula). Weekly, status and monthly charts with table views, all computed from your data in your timezone |
| **Applications** | CRUD, search, status filter, sorting, pagination, Kanban board, detail page, quick status changes |
| **Companies** | Company records, recruiter contacts, linked applications (created automatically from applications) |
| **Resumes** | Secure PDF upload (validated by content, not name), multiple versions, default resume, text extraction, private download |
| **AI Resume Analyzer** | Matching/missing skills, keyword table, relevant experience, project relevance, suggestions, study topics, and an **explained** heuristic match score |
| **AI Job Match** | Requirement-by-requirement met/partial/missing with evidence, project ideas, interview topics |
| **Interview Prep** | Questions by role, level and 8 categories (optionally tailored to a saved job), model answers, AI feedback on your answers |
| **Career Assistant** | Chat with saved conversations and optional, minimal job-search context |
| **Calendar** | Interviews, reminders and follow-up dates in a month view, timezone-aware |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, Axios, Recharts, Lucide icons |
| Backend | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PyJWT, Argon2 |
| Database | PostgreSQL 17 |
| AI | Google Gemini via the official `google-genai` SDK (structured JSON output) |
| PDF | PyMuPDF |
| Tests | Pytest (real PostgreSQL, isolated schema), Vitest + React Testing Library |
| Deploy (prepared) | Render (API + DB, `render.yaml`), Vercel (frontend, `vercel.json`), GitHub Actions CI |

## Project structure

```
ApplyMate/
├── frontend/          React SPA
│   └── src/{components,pages,layouts,services,hooks,context,utils}
├── backend/           FastAPI app
│   ├── app/{api/v1/endpoints,core,database,models,schemas,services,utils}
│   ├── alembic/       database migrations
│   └── tests/         pytest suite
├── docs/              architecture, schema, API, security, deployment, learning notes
├── render.yaml        backend + database blueprint
└── .github/workflows/ci.yml
```

## Run locally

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
uvicorn app.main:app --reload          # http://localhost:8000/docs

# Frontend (second terminal)
cd frontend
npm install
copy .env.example .env
npm run dev                            # http://localhost:5173
```

## Tests

```bash
cd backend  && .venv\Scripts\python -m pytest -q     # 172 tests (uses a separate pytest schema)
cd frontend && npm test                               # 94 tests
```

## Documentation
- [Architecture](docs/architecture.md): layers, request lifecycle, AI layer
- [Database schema](docs/database-schema.md): ER diagram, constraints, indexes
- [API documentation](docs/api-documentation.md): every endpoint (also live at `/docs`)
- [Security review](docs/security.md): each control and the test that proves it
- [Deployment guide](docs/deployment.md): Render + Vercel, step by step
- [Learning notes](docs/learning-notes.md): a lesson per phase, with interview questions and practice tasks
- [Progress checklist](docs/progress-checklist.md)

## Responsible AI
Match scores are **estimated heuristics** computed from AI classifications with a documented formula. They are not ATS scores or hiring decisions. Prompts forbid inventing experience. Contact details are removed before text is sent to the AI provider, and the API key never leaves the server.
