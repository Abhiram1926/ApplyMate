# Administrator and User Portals

ApplyMate has two separate portals that share one backend and one database:

| | User portal (job seekers) | Admin portal (administrators) |
|---|---|---|
| Sign in | `/login` (remember me, forgot password) | `/admin/login` (no registration) |
| Accounts | Self-registration at `/register` | Created on the server with `create_admin` |
| Layout | `AppLayout`: job-search sidebar, Buddy | `AdminLayout`: dark admin sidebar, no job-search pages |
| Pages | Dashboard, applications, companies, resumes, AI tools, calendar, **My Profile**, settings | Dashboard, users, applications, resumes, AI usage, system status, API monitoring, database, logs, reports, platform settings, admin profile |
| Session | 60 min, or 30 days with remember me | 30 min, or 8 h with remember me |

System status and every other technical detail are only in the admin portal. When something breaks, job seekers
see one friendly message: *"We are experiencing temporary technical difficulties. Please try again shortly."*

## 1. Set up the first administrator

1. Apply the migrations (adds roles, profiles, settings and log tables; existing data is untouched and every
   existing account stays a job seeker):

   ```bash
   cd backend
   .venv\Scripts\alembic upgrade head          # macOS/Linux: .venv/bin/alembic upgrade head
   ```

2. Create an administrator. Use an e-mail that is **not** your job-seeker account: the two portals are separate,
   so an administrator cannot use the job-search pages.

   ```bash
   .venv\Scripts\python -m app.scripts.create_admin --email admin@yourdomain.com --name "Your Name"
   ```

   The password is typed in hidden, twice (at least 12 characters, letters and numbers). Nothing is stored in code
   or shell history. For automated setups, set `ADMIN_PASSWORD` in the environment for that one command.

   | Option | Meaning |
   |---|---|
   | `--promote` | Turn an existing job-seeker account into an administrator (it loses the user portal) |
   | run again with the same e-mail | Re-activates the admin and sets a new password |

3. Open `/admin/login` and sign in. The command runs against the database in `DATABASE_URL`; to create the admin
   in production, run it locally with the production `DATABASE_URL` set for that one command.

## 2. Security model

Everything is enforced by the backend. The React route guards only decide which page you see.

| Rule | How |
|---|---|
| Roles | `users.role` is `user` or `admin` (database check constraint). Registration always creates `user`; a `role` field in the request is ignored |
| Role source | Loaded from the database on every request, never trusted from the token |
| Portal-bound tokens | The JWT carries `scope` = `user` or `admin`. User APIs need `scope=user` **and** `role=user`; `/admin/*` needs both to be `admin`. Anything else is `403` |
| Admin login | `/auth/admin/login` answers job-seeker accounts with the same `401 Incorrect email or password` as a wrong password, so it never reveals which e-mails exist |
| User login with an admin account | `403 use_admin_login`; the login page links to `/admin/login` |
| Logout | `POST /auth/logout` increments `users.token_version`, so every token of that account (all devices) stops working |
| Password change / reset / deactivation | Also increment `token_version`: old sessions end immediately |
| Deactivated accounts | Can't sign in ("This account has been deactivated…") and their tokens are refused |
| Admin safeguards | An admin can't deactivate or delete themselves or another admin; deleting a user needs the user's e-mail typed exactly; the last active admin can't be deactivated |
| Privacy | Admin overviews are aggregates. No application notes, job descriptions or resume text are shown. User details show counts only |
| Secrets | No password hashes, tokens, reset secrets or API keys in any response or log. Public `/health` returns only `{"status":"ok"}` or `{"status":"degraded"}` |

## 3. Password reset

1. `/forgot-password` → `POST /auth/forgot-password`. The answer is always the same (`202`), whether or not the
   e-mail exists.
2. If SMTP is configured (`SMTP_HOST` etc.), the user receives a one-time link to `FRONTEND_URL/reset-password?token=…`.
   If not, an administrator opens the user in **User Management → Create reset link** and sends it privately.
3. Links expire after `PASSWORD_RESET_EXPIRE_MINUTES` (30) and work once. Only a SHA-256 hash of the secret is
   stored. A successful reset signs the account out everywhere.

## 4. Admin pages

All numbers are real database rows; nothing is estimated or invented.

| Page | Shows |
|---|---|
| Dashboard | Users (total/active/inactive), applications, submitted, interviews scheduled, offers, AI requests, platform errors (30 days); daily registrations, applications and AI requests; status chart; newest users; recent activity |
| User Management | Search, status/role/registration-date filters, pagination; detail (counts, AI usage); activate/deactivate; reset link; delete with typed-e-mail confirmation |
| Applications Overview | Totals by status, weekly trend, top job titles, work modes, engagement and interview/offer rates |
| Resume Overview | Uploads, storage, average pages, file types, weekly uploads, how many are indexed for AI search |
| AI Usage Analytics | Calls, tokens, error rate, latency, by feature/model, top users, recent failures (7/30/90 days) |
| System Status | Live checks for frontend, backend, database, pgvector, authentication, AI service and e-mail, with response times; last-hour traffic |
| API Monitoring | Requests, availability, 4xx/5xx, per-endpoint average and p95 time, status codes, hourly chart (1 h to 30 days) |
| Database Monitoring | Connection, query time, size, tables (rows, size), connections by state, connection pool, slowest queries when `pg_stat_statements` is enabled |
| Error Logs | Failed sign-ins, server errors, AI failures, application errors and admin actions; filter by category, level and text |
| Reports | This period vs the previous one; CSV exports (users, applications, AI usage) |
| Platform Settings | Allow registrations, AI features on/off, daily AI token limit per user, announcement banner for job seekers; read-only server configuration |
| Admin Profile | Display name and password |

Monitoring data comes from two tables written by the backend: `request_logs` (one row per API request: method,
route **template**, status, duration, user id; never bodies, query strings or ids in paths) and `system_logs`
(auth failures, unhandled errors, admin actions). Rows older than `LOG_RETENTION_DAYS` are pruned automatically.
Set `REQUEST_LOGGING_ENABLED=false` to stop request logging.

## 5. Platform settings (enforced by the server)

| Setting | Effect |
|---|---|
| `registration_open` | `false` → `POST /auth/register` answers `403` |
| `ai_features_enabled` | `false` → every AI endpoint answers `503` "AI features are paused for maintenance" |
| `ai_daily_token_limit_per_user` | Overrides `AI_DAILY_TOKEN_LIMIT_PER_USER`; empty = server default, `0` = no limit |
| `user_announcement` | Banner at the top of every job-seeker page (`GET /platform/notice`) |

## 6. Tests

```bash
cd backend  && .venv\Scripts\python -m pytest -q tests/test_roles_and_sessions.py tests/test_admin.py
cd frontend && npx vitest run src/App.test.jsx src/pages/admin src/pages/AccountPages.test.jsx
```

They cover: user and admin login, invalid credentials (logged without secrets), registration always creating job
seekers, user tokens refused by admin APIs and admin tokens refused by user APIs, forged admin scope, foreign
signing key, expired sessions, remember me, logout on all devices, deactivated accounts, forgot/reset password
(one time, expiry, no account enumeration), the admin safeguards, each admin page's data, platform settings
enforcement, the minimal public health response, route guards and redirects, and that the job-seeker menu has no
system or admin pages.
