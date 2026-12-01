# ApplyMate – API Documentation

Base URL (local): `http://localhost:8000/api/v1`

Interactive docs, generated automatically by FastAPI from the code:
- Swagger UI: http://localhost:8000/docs (you can click "Try it out")
- ReDoc: http://localhost:8000/redoc

## Implemented

### `GET /health`
Checks that the API is running and can reach PostgreSQL. No authentication.

**200 OK**: everything is healthy
```json
{ "status": "ok", "api": "ok", "database": "ok", "environment": "development", "version": "v1" }
```

**503 Service Unavailable**: the API is up but the database is not reachable
```json
{ "status": "degraded", "api": "ok", "database": "unreachable", "environment": "development", "version": "v1" }
```

## Planned (added phase by phase)

| Module | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Applications | `GET/POST /applications`, `GET/PUT/DELETE /applications/{id}` |
| Companies | `GET/POST /companies`, `GET/PUT/DELETE /companies/{id}` |
| Resumes | `GET/POST /resumes`, `GET/DELETE /resumes/{id}`, `PUT /resumes/{id}/default` |
| Interviews | `GET/POST /interviews`, `PUT/DELETE /interviews/{id}` |
| Reminders | `GET/POST /reminders`, `PUT/DELETE /reminders/{id}` |
| Dashboard | `GET /dashboard/summary`, `GET /dashboard/analytics` |
| AI | `POST /ai/resume-analysis`, `/ai/job-match`, `/ai/interview-questions`, `/ai/evaluate-answer`, `/ai/chat` |
