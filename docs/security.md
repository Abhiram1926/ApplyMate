# ApplyMate – Security Review

Status of each requirement, how it is implemented, and how it is verified.

| Area | Implementation | Verified by |
|---|---|---|
| Password storage | Argon2id hashes (`argon2-cffi`), random salt, automatic rehash on parameter upgrades. Plaintext never stored or logged | `test_auth.py::test_register_returns_token_and_user_without_password`, `test_password_hashing_roundtrip` |
| Authentication | JWT (HS256, explicit algorithm list, `exp`/`iat`/`sub` required, 60 min expiry) in the `Authorization: Bearer` header | `test_expired_and_tampered_tokens_are_rejected`, `test_protected_endpoint_requires_valid_token` |
| Protected endpoints | `CurrentUser` dependency on every non-public route | `test_security.py::test_every_non_public_route_requires_authentication` (sweeps **all** routes from the OpenAPI schema) |
| Authorization / ownership | `get_owned()` (id **and** user_id in one query, 404 if not yours), every list filtered by `user_id`, ids from the client re-checked (company, application, resume, session) | Cross-user tests in every module (`test_users_cannot_*`, `test_*_are_private`) |
| User enumeration | Same error and same timing (dummy hash) for "unknown email" and "wrong password" | `test_login_wrong_password_and_unknown_email_give_same_error` |
| Brute force / abuse | Sliding-window rate limits: 10/min per IP on login & register, 10/min per user on AI endpoints, `429` + `Retry-After` | `test_login_is_rate_limited`, `test_ai_endpoints_are_rate_limited_per_user` |
| Input validation | Pydantic on every body/query, string trimming, length limits, enums, `http(s)`-only URLs (blocks `javascript:`), email validation | `test_create_application_validation`, `test_schemas.py` |
| SQL injection | SQLAlchemy bound parameters; sort columns from a whitelist enum | `test_sql_injection_attempts_are_harmless`, `test_invalid_query_params_rejected` |
| File uploads | Chunked read with 5 MB cap, `%PDF-` magic bytes, real parse with PyMuPDF, no encrypted PDFs, ≤10 pages, sanitized display filename, SHA-256 duplicate check | `test_resumes.py` (fake/renamed/corrupt/encrypted/oversized files) |
| Private files | PDFs in PostgreSQL `bytea`, no public folder; download requires JWT + ownership, `Content-Disposition: attachment`, `Cache-Control: no-store` | `test_download_returns_original_bytes`, `test_resumes_are_private` |
| Request size | ASGI middleware: 6 MB limit, checks `Content-Length` **and** counts streamed bytes | `test_huge_request_body_rejected_before_processing` |
| Error handling | Uniform JSON errors; unexpected exceptions logged server-side, generic message to the client; AI provider messages never forwarded | `test_unexpected_errors_hide_internal_details`, `test_gemini_error_translation` |
| CORS | Exact origin allow-list from `CORS_ORIGINS`; no credentials mode; production refuses `localhost` origins | `test_cors_preflight_allows_frontend_only` |
| Security headers | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cross-Origin-Resource-Policy`; HSTS in production | `test_security_headers_on_real_app` |
| Secrets | Only in environment variables; `.env` git-ignored; production refuses the dev JWT secret | `test_production_refuses_insecure_settings` |
| AI privacy | API key server-side only; emails/phones/links redacted and text capped before sending; opt-in, minimal job context in chat; prompt-injection guard tags | `test_personal_info_is_redacted`, `test_chat_includes_only_own_job_context` |
| AI agent (Phase 15) | Tools are an allow-list; the user comes from the JWT, never from model arguments; every argument validated with Pydantic; ownership via `get_owned`; **changes are only proposed** and run after the user confirms (once, row-locked, within 24 h, re-validated at confirm time); max 6 model steps and 10 tool calls per message; tool results are size-capped and marked as data; every call logged in `agent_actions` | `test_agent.py` (cross-user ids, double confirm, expiry, bad arguments, unknown tools, bounded loop, rollback on failure) |
| Monitoring & logs (Phase 16) | Per-request id; one log line per request with the path but **no query string**; AI usage stores numbers only (no prompt/response text); incoming `X-Request-ID` accepted only if it matches `[A-Za-z0-9._-]{8,64}` (no log injection); daily AI token budget per user (`429 ai_budget_exceeded`); health check reveals no secrets and never calls Gemini | `test_monitoring.py` |
| XSS (frontend) | React escaping; no `dangerouslySetInnerHTML`; AI text rendered as React elements; external links `rel="noopener noreferrer"` | `FormattedText` test with `<script>` |
| Account deletion | `DELETE /auth/me` removes the user; `ON DELETE CASCADE` removes all owned data | `test_delete_account_invalidates_access`, `test_deleting_user_cascades_to_owned_rows` |
| Dependencies | `npm audit`: **0 vulnerabilities** (Dec 2026). Python: `pip-audit` **could not run** on the dev machine (TLS certificate verification to PyPI failed, likely local HTTPS interception). Run it in CI or on another network | manual |

## Token storage decision

The access token is kept in `sessionStorage` and sent in the `Authorization` header.

- **Pros:** not sent automatically by the browser, so CSRF doesn't apply. Simple to use with a frontend and API on different domains (Vercel + Render). Cleared when the tab closes.
- **Cons:** readable by JavaScript, so an XSS bug could steal it.
- **Mitigations:** React output escaping, no raw HTML rendering, short token lifetime (60 min), and a strict Content-Security-Policy on the frontend host (see `frontend/vercel.json`).
- **Stronger production option:** serve the frontend and API from the same site (e.g. `app.example.com` + `api.example.com`) and move the token into an `HttpOnly; Secure; SameSite=Lax` cookie with CSRF protection, plus refresh tokens. That's a deliberate future improvement, not needed for a portfolio deployment.

## Known limitations / future work
- The in-memory rate limiter is per process; with multiple instances, use Redis.
- Behind a proxy (Render), start uvicorn with `--proxy-headers --forwarded-allow-ips="*"` so rate limits use the real client IP (configured in `render.yaml`).
- No email verification or password-reset flow yet (they need an email provider).
- Agent: prompt injection inside a job description could make the model *propose* an unwanted change; the confirmation step is the defence, so never add auto-confirm for write tools.
- Before production AI use, review Google's data-retention terms for the chosen API tier.
