# ApplyMate – Database Schema

> **Status:** planned design. Tables are implemented as SQLAlchemy models + Alembic migrations in **Phase 3**. This file will be updated with final columns and indexes then.

## ER diagram (planned)

```
users ─┬─< companies ──────────────< job_applications >───┐
       │                                   │               │
       ├─< job_applications                ├─< interviews  │
       ├─< resumes ───────────< ai_analyses >──────────────┘ (optional link)
       ├─< interviews
       ├─< reminders >──── (optional) job_applications
       ├─< ai_analyses
       └─< chat_sessions ─< chat_messages

  A ─< B   means "one A has many B" (B holds a foreign key to A)
```

## Tables (planned)

| Table | Purpose | Key relationships |
|---|---|---|
| `users` | Account: email (unique), Argon2 password hash, name | owns everything below |
| `companies` | Company name, website, recruiter name/email/phone, notes | `user_id → users` |
| `job_applications` | Title, description, location, work mode, salary range, URL, applied date, status, notes, follow-up date | `user_id → users`, `company_id → companies` |
| `resumes` | Display name, stored file path (private), original filename, size, extracted text, `is_default` | `user_id → users` |
| `interviews` | Round, scheduled time (timestamptz), meeting link, interviewer, completed flag | `user_id`, `application_id` |
| `reminders` | Title, due time (timestamptz), done flag | `user_id`, optional `application_id` |
| `ai_analyses` | Type (resume_analysis / job_match / answer_feedback), match score, JSON result, model name, token counts | `user_id`, optional `resume_id`, `application_id` |
| `chat_sessions` | Title of a conversation with the AI assistant | `user_id → users` |
| `chat_messages` | Role (user / assistant), content, token counts | `session_id → chat_sessions` |

## Conventions
- **UUID primary keys:** IDs can't be guessed (`/applications/5` → `/applications/6`).
- Every table has `created_at` / `updated_at` (`timestamptz`, stored in UTC).
- Every user-owned table has an **indexed** `user_id` foreign key with `ON DELETE CASCADE`.
- Application status is a fixed set: Wishlist, Applied, Assessment, Interview, Offer, Rejected, Withdrawn.
