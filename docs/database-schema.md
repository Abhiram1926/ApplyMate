# ApplyMate – Database Schema

PostgreSQL 17 · SQLAlchemy 2 models in `backend/app/models/` · migrations in `backend/alembic/versions/`.

## ER diagram

(GitHub renders this Mermaid diagram automatically.)

```mermaid
erDiagram
    users ||--o{ companies : owns
    users ||--o{ job_applications : owns
    users ||--o{ resumes : owns
    users ||--o{ interviews : owns
    users ||--o{ reminders : owns
    users ||--o{ ai_analyses : owns
    users ||--o{ chat_sessions : owns
    companies ||--o{ job_applications : "has (RESTRICT)"
    job_applications ||--o{ interviews : "has (CASCADE)"
    job_applications |o--o{ reminders : "optional (SET NULL)"
    job_applications |o--o{ ai_analyses : "optional (SET NULL)"
    resumes |o--o{ ai_analyses : "optional (SET NULL)"
    chat_sessions ||--o{ chat_messages : "has (CASCADE)"
    users ||--o{ document_chunks : owns
    chat_sessions ||--o{ agent_actions : "tool calls (CASCADE)"
    chat_messages |o--o{ agent_actions : "made while writing (CASCADE)"

    users { uuid id PK
        string email UK
        string full_name
        string password_hash
        bool is_active
        string target_role
        string role
        int token_version
        timestamptz last_seen_at }
    companies { uuid id PK
        uuid user_id FK
        string name "unique per user, case-insensitive"
        string website
        string recruiter_name
        string recruiter_email
        string recruiter_phone }
    job_applications { uuid id PK
        uuid user_id FK
        uuid company_id FK
        string job_title
        text job_description
        string work_mode "onsite|remote|hybrid"
        int salary_min
        int salary_max
        date applied_on
        string status "7 allowed values"
        date follow_up_on }
    resumes { uuid id PK
        uuid user_id FK
        string title
        bytea file_data "deferred"
        text extracted_text "deferred"
        string sha256
        bool is_default "max one per user" }
    interviews { uuid id PK
        uuid user_id FK
        uuid application_id FK
        string round_name
        timestamptz scheduled_at
        string mode
        string status }
    reminders { uuid id PK
        uuid user_id FK
        uuid application_id FK "nullable"
        string title
        timestamptz due_at
        bool is_done }
    ai_analyses { uuid id PK
        uuid user_id FK
        string analysis_type
        uuid resume_id FK "nullable"
        uuid application_id FK "nullable"
        string input_hash
        int match_score
        jsonb result
        int total_tokens }
    chat_sessions { uuid id PK
        uuid user_id FK
        string title }
    chat_messages { uuid id PK
        uuid session_id FK
        string role "user|assistant"
        text content
        jsonb citations }
    agent_actions { uuid id PK
        uuid user_id FK
        uuid session_id FK
        uuid message_id FK
        string tool_name
        string kind "read|write"
        string status "completed|failed|pending|cancelled|expired"
        jsonb arguments
        string summary
        jsonb result }
```

Every table also has `created_at` and `updated_at` (`timestamptz`).

## Relationships explained

| Relationship | Type | On delete | Why |
|---|---|---|---|
| user → everything | one-to-many | **CASCADE** | Deleting an account removes all of that user's data (privacy) |
| company → job_applications | one-to-many | **RESTRICT** | You can't delete a company that still has applications, so you can't accidentally lose them |
| job_application → interviews | one-to-many | **CASCADE** | Interviews make no sense without their application |
| job_application → reminders | optional | **SET NULL** | A reminder ("email recruiter") can outlive the application |
| resume / application → ai_analyses | optional | **SET NULL** | Keep past analyses even if the resume is deleted |
| chat_session → chat_messages | one-to-many | **CASCADE** | Deleting a conversation deletes its messages |
| chat_session / chat_message → agent_actions | one-to-many | **CASCADE** | The tool-call log of a conversation goes with it. Pending proposals are stored here until confirmed |

## Vector search (Phase 13)

`document_chunks`: one row per chunk of a resume or job description.

| Column | Purpose |
|---|---|
| `user_id` | Owner (CASCADE on user delete); every search filters by it |
| `source_type`, `source_id` | `resume` or `application` + its id (polymorphic, so no FK; services delete chunks in the same transaction as the source) |
| `source_title`, `section`, `content` | Shown in results and citations (PII already redacted) |
| `embedding vector(768)` | Normalized Gemini embedding; **HNSW** index with `vector_cosine_ops` (m=16, ef_construction=64) |
| `content_hash`, `source_hash`, `embedding_model` | Skip unchanged chunks; detect stale sources; re-embed when the model changes |

Requires the `vector` extension (`CREATE EXTENSION vector`, done by the migration).

## Constraints & indexes

| Name | What it guarantees / speeds up |
|---|---|
| `users.email` UNIQUE | One account per email (emails are stored lower-cased) |
| `uq_companies_user_id_lower_name` | Unique `(user_id, lower(name))`: no "Acme" and "ACME" for the same user |
| `uq_resumes_one_default_per_user` | **Partial** unique index `WHERE is_default`: at most one default resume per user |
| Enum CHECK constraints | `status`, `work_mode`, `mode`, `role`... only accept known values, even from raw SQL |
| `ix_job_applications_user_status_applied` | Fast "my applications, filtered by status, sorted by date" |
| `ix_interviews_scheduled_at`, `ix_reminders_due_at` | Fast "upcoming events" queries |
| `ix_ai_analyses_user_type_hash` | Fast lookup of an identical earlier AI analysis (avoids paying twice) |
| Index on every `user_id` FK | Every query is filtered by owner, so this index is used constantly |

## Roles, profiles and the admin portal (migration `c5e8a1f2d7b4`)

Additive only: existing rows are kept, and every existing account becomes `role = 'user'`.

| Table / column | Purpose |
|---|---|
| `users.role` | `user` (job seeker) or `admin`; CHECK constraint `role_valid`, indexed |
| `users.token_version` | Increased on logout, password change/reset and deactivation; tokens with an older version are refused |
| `users.last_seen_at` | Last authenticated request (written at most once an hour) for the admin user list |
| `user_profiles` | One row per user (PK = FK, CASCADE): headline, contact links, summary, `skills`/`education`/`experience` (JSONB lists), `preferences` (JSONB) |
| `platform_settings` | Key → JSONB value set by admins (`registration_open`, `ai_features_enabled`, `ai_daily_token_limit_per_user`, `user_announcement`) |
| `request_logs` | One row per API request: method, route template, status, duration, user id. No bodies, queries or path ids. Pruned after `LOG_RETENTION_DAYS` |
| `system_logs` | Auth failures, unhandled errors and admin actions (category, level, event, message, JSONB details). Never secrets |
| `password_reset_tokens` | SHA-256 hash of the one-time secret (UNIQUE), expiry, used time, whether an admin created it; CASCADE with the user |

## Design decisions
- **UUID primary keys:** not guessable and don't reveal row counts.
- **Enums as VARCHAR + CHECK** instead of native PostgreSQL ENUM types: adding a value later is a simple migration.
- **Resume PDFs in `bytea`:** no public files, survives redeploys on platforms with ephemeral disks, included in backups. Max 5 MB each, loaded lazily (`deferred`).
- **AI results in `JSONB`:** the structure differs per analysis type. It's validated by Pydantic before storage and still queryable with SQL.
- **Timestamps as `timestamptz`:** PostgreSQL stores UTC and converts on output, so there's no timezone ambiguity.

## Migrations
```bash
cd backend
.venv\Scripts\alembic upgrade head                                 # apply all migrations
.venv\Scripts\alembic revision --autogenerate -m "add x to y"      # after changing a model
.venv\Scripts\alembic check                                        # verify models == database
.venv\Scripts\alembic downgrade -1                                 # undo the last migration
```
Always **read** an autogenerated migration before applying it.
