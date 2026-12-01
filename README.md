# ApplyMate

**Your AI-powered job search companion.** ApplyMate lets you track job applications, manage resumes, analyze a resume against a job description with Google Gemini, practice interviews, and see your job-search progress, all in one place.

> Status: **Phase 2 – design system & app shell complete** (see [docs/progress-checklist.md](docs/progress-checklist.md))

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, Axios, Recharts, Lucide icons |
| Backend | Python 3.12+, FastAPI, Pydantic, SQLAlchemy 2, Alembic, PyJWT, Argon2 |
| Database | PostgreSQL |
| AI | Google Gemini via the official `google-genai` SDK |
| PDF | PyMuPDF |
| Tests | Pytest (backend), Vitest + React Testing Library (frontend) |

## Project structure

```
ApplyMate/
├── frontend/   React single-page app (talks to the API over HTTP/JSON)
├── backend/    FastAPI REST API (/api/v1/...), SQLAlchemy models, AI service
└── docs/       Architecture, DB schema, API docs, learning notes, checklist
```

## Running locally

### Prerequisites
- Node.js 20+
- Python 3.12+
- PostgreSQL 16+ running on `localhost:5432`

### 1. Database (one time)
```sql
-- run in psql as the postgres superuser
CREATE USER applymate WITH PASSWORD 'applymate';
CREATE DATABASE applymate OWNER applymate;
```

### 2. Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env          # then edit values if needed
uvicorn app.main:app --reload   # http://localhost:8000  — docs at /docs
```

### 3. Frontend
```bash
cd frontend
npm install
copy .env.example .env
npm run dev                     # http://localhost:5173
```

Open http://localhost:5173. The **System status** page shows whether the frontend, the API, and the database are connected. In development, **UI kit** (`/ui-kit`) showcases every design-system component.

## Tests

```bash
cd backend  && .venv\Scripts\python -m pytest -v
cd frontend && npm test
```

## Documentation
- [Architecture](docs/architecture.md)
- [Database schema](docs/database-schema.md)
- [API documentation](docs/api-documentation.md)
- [Learning notes](docs/learning-notes.md)
- [Progress checklist](docs/progress-checklist.md)
