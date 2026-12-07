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
- [x] Argon2 hashing, register / login / me / profile / change password / delete account, JWT
- [x] `get_current_user` dependency (`CurrentUser`), protected routes
- [x] Frontend: AuthProvider, interceptors, login/register/settings pages, route guards, user menu
- [x] Login/register rate limiting; 17 backend auth tests, 13 new frontend tests

## Phase 6 – Applications & companies
- [x] CRUD + search, filter by status, sort (6 fields), pagination
- [x] Data table + Kanban board (optimistic status moves), detail view, status updates
- [x] Company CRUD, recruiter contacts, linked applications, get-or-create by name
- [x] Ownership tests (user A can't read/modify user B's data); URL validation hardening

## Phase 7 – Resumes
- [x] PDF upload (chunked size limit, magic bytes, PyMuPDF parse, no encryption, page limit, sanitized names)
- [x] Private storage in PostgreSQL bytea (deferred); authenticated download
- [x] Text extraction, versions, default resume (auto-promote), rename, delete, duplicate detection
- [x] 12 backend tests with generated PDFs; 6 frontend tests

## Phase 8 – AI resume analyzer & job match
- [x] AI provider layer (google-genai, structured JSON output, Pydantic validation, 1 retry)
- [x] Timeouts, 429/404/401 translation, per-user AI rate limit, token usage stored, result caching
- [x] PII redaction + input truncation; grounding/anti-injection prompts; transparent formula-based score
- [x] Results saved in `ai_analyses`; analyzer UI with score explanation, history and disclaimer
- [x] 18 backend tests with a fake provider; 5 frontend tests
- [ ] Live Gemini check (needs your GEMINI_API_KEY in backend/.env)

## Phase 9 – Interview prep & AI career assistant
- [x] Question generation by role / level / 8 categories (+ job or project context); answer evaluation (clamped score)
- [x] Chat sessions + messages (bounded history, opt-in minimal job context, rollback on AI failure), chat UI
- [x] XSS-safe formatting of AI text
- [x] 8 backend + 8 frontend tests with mocked AI

## Phase 10 – Calendar, reminders, analytics
- [x] Interviews and reminders CRUD (timezone-aware, offsets required), calendar feed (interviews + reminders + follow-ups)
- [x] Calendar month view, interview section on application page
- [x] Dashboard summary (7 metrics, upcoming, recent) + analytics (weekly, status, monthly) from SQL aggregates, user timezone
- [x] Recharts charts with validated palette + table view; 13 backend + 7 frontend tests

## Phase 11 – Testing, security review, bug fixing
- [x] Route-wide auth sweep (47 protected endpoints), injection/CORS/size/UUID attack tests
- [x] Security review written (`docs/security.md`); API docs toggle; proxy-aware rate limiting planned for deploy
- [x] npm audit: 0 vulnerabilities; ⚠️ pip-audit blocked by local TLS interception (run in CI)
- [x] Code splitting (46 chunks, no size warning, dev-only UI kit excluded), error boundary
- [x] Full pass: 170 backend + 94 frontend tests, production build clean

## Phase 12 – Deployment & docs
- [x] Production config (safety guard, DB URL normalization, docs toggle, proxy headers)
- [x] `render.yaml` (API + PostgreSQL), `frontend/vercel.json` (SPA rewrite, CSP, caching), GitHub Actions CI
- [x] Deployment guide, complete API docs, architecture update, final README
- [ ] Deploy (your decision; requires your Render/Vercel accounts, nothing was deployed)
- [ ] Screenshots for the README (take them from the running app)

## Phase 13 – Embeddings & pgvector
- [x] Neon cloud PostgreSQL (pgvector 0.8.7) as dev database; local Postgres kept as fallback
- [x] `document_chunks` table, `vector(768)`, HNSW cosine index; migration enables the extension
- [x] Chunking (sections, size, overlap), contextual headers, PII redaction, normalized Gemini embeddings
- [x] Best-effort indexing on save, hash-based skip, stale detection, reindex endpoint, deletes in same transaction
- [x] Semantic search (filtered HNSW iterative scan) + similar applications; Smart Search page
- [x] 12 backend + 5 frontend tests; live check with real embeddings; CI uses pgvector image

## Phase 14 – RAG pipeline
- [x] RAG service: retrieve (pgvector) → score floor → MMR → context budget → numbered sources → grounded answer
- [x] Citation validation (invented [S#] removed), honest "not found", no LLM call without sources
- [x] POST /ai/ask + Smart Search "Ask my documents"; Career Assistant RAG toggle with stored citations
- [x] Retrieval evaluation (Hit@1/Hit@3/MRR): baseline 0.50/0.80/0.683 vs Gemini 1.0/1.0/1.0; CI regression guard
- [x] 13 backend + 5 frontend tests; live check with real Gemini (grounded answer + honest refusal)
- [x] Decision documented: Job Match keeps full resume (short docs don't need retrieval)

## Phase 15 – Tool-calling agent
- [x] Tool registry: 3 read tools (applications, documents, dashboard) + 3 write tools (reminder, status, interview), schemas generated from Pydantic
- [x] Gemini function calling (manual execution, thought signatures preserved), bounded loop (6 steps / 10 calls)
- [x] Write tools only propose; confirm/cancel endpoints with row lock, re-validation and 24 h expiry
- [x] `agent_actions` table = tool-call log + confirmation queue; actions shown under each reply
- [x] Career Assistant agent mode (default on) with Confirm / Cancel cards; browser timezone sent
- [x] 19 backend + 6 frontend tests; live check with real Gemini (multi-step search → proposal → confirm, asks for missing info, refuses unsupported actions)

## Phase 16 – Cloud AI deployment
- [x] AI monitoring: every Gemini call recorded (`ai_usage_events`: operation, model, latency, tokens, errors), also failed ones
- [x] `GET /ai/usage` + "Your AI usage" card (totals, p95 latency, error rate, per feature, recent errors, budget meter)
- [x] Daily AI token budget per user (`429 ai_budget_exceeded`)
- [x] Request ids (`X-Request-ID`), one log line per request, JSON logs in production
- [x] Health check reports pgvector and AI configuration; System status shows them
- [x] `render.yaml` for Render (free, Singapore) + Neon; secrets via `sync: false`; CI on Python 3.13
- [x] `scripts/smoke_test.py` (12 read-only checks) verified against a local production-mode server
- [x] 13 backend + 4 frontend tests; deployment guide rewritten (secrets, Neon branch, monitoring, rollback)
- [x] Deployed (2 Dec 2026) on Vercel (frontend + FastAPI serverless backend) with Neon `production` branch:
  frontend https://apply-mate-n2da.vercel.app · API https://apply-mate-nu.vercel.app
- [x] Live smoke test: 12/12 passed (health, DB, pgvector, AI, production mode, headers, auth, hidden docs, CORS)
- [ ] Optional: set the backend project's production branch to `abhiram` (now: promote previews manually)


## Extra – Honesty layer (truthful resume help)
- [x] `truthfulness.py`: AI claims verified against resume text (found/missing both ways, suggestions, projects)
- [x] Score labelled "Keyword / skill coverage" with formula; missing skills = skills to learn
- [x] Optimize resume: rewrites existing bullets only; new tools/numbers/unsourced bullets removed and reported
- [x] Interview questions: job-description category, Beginner/Intermediate/Advanced, verified JD quote, "not on your resume" flag
- [x] Migration `a7c3e9d41b20` (resume_optimization type); backend + frontend tests; live check with real Gemini

## Extra – Interview prep from the resume analysis
- [x] `POST /ai/interview-prep`: 51 questions (17 per level) from a saved analysis: JD + strengths + gaps, no role form
- [x] Three level batches in parallel (ThreadPoolExecutor + copied ContextVar for monitoring); dedupe; JD-quote check; question ids
- [x] Question types (technical / scenario / behavioral / project); gaps flagged; progress + bookmarks saved on the server
- [x] Analyzer: "Prepare for this interview" card under every result → opens the new set
- [x] Interview Prep page redesigned: readiness ring, level cards, sticky level tabs, search, topic + gap/bookmark filters, random question, answer feedback; responsive
- [x] 4 backend + 6 frontend tests; live check with real Gemini: 51 questions in 13.5 s, ~11.7k tokens

## Extra – Premium UI/UX redesign
- [x] Design tokens: brand #5145CD / hover #4338B8, sidebar #171735, ink/muted/line colors, Plus Jakarta Sans headings, card/raised/overlay shadows, motion (fade, rise, pop, slide) with reduced-motion support, skeleton utility
- [x] Shell: collapsible sidebar (remembered, tooltips when collapsed, user card), breadcrumb top bar, Ctrl+K page palette, notifications menu with real upcoming items, refreshed account menu
- [x] Dashboard: greeting + date, 7 KPI cards (response-rate ring), area trend chart, application pipeline, recent applications table (job type), upcoming activities, quick actions, skeleton loading
- [x] Applications: company filter, ?status= and ?new=1 links, company avatars, view action; Companies: card grid; Analytics: conversion cards + company breakdown
- [x] Resumes, Calendar, Career Assistant, Settings (section nav), login layout, page header icons
- [x] 119 frontend tests, build clean; visual check with headless Edge at 1440px / 1280px / 390px
- [ ] Not built (no backend support): date-range filters, weekly calendar view, notification preferences, appearance settings

## Extra – Buddy, the animated assistant
- [x] Floating SVG character on every logged-in page (`components/buddy/`): bobs, blinks, eyes follow the mouse, waves hello once per session, hops now and then, thinks while the AI answers, smiles when done, dozes off after a minute idle
- [x] Click opens a compact chat using the Career Assistant API (applications, documents, agent tools; every proposed change still needs confirmation)
- [x] Suggestions change with the current page; the conversation is kept for the browser session; link to the full Career Assistant
- [x] Hidden on the Career Assistant page; Escape closes; respects reduced motion; tests in `Buddy.test.jsx`
- [x] Draggable anywhere (mouse, pen or touch; `useBuddyPosition.js`): stays on screen, remembered between visits, chat and greeting open on the side with room, Alt + arrow keys / Alt + Home for keyboard users, "move back to the corner" button
- [x] Voice (`hooks/useVoice.js`, browser Web Speech API, no API key): Buddy reads answers aloud with a moving mouth (mute toggle, remembered; "Listen" on each answer) and listens through the microphone, then sends what was said. Hidden where the browser lacks support; `Permissions-Policy` allows the microphone for this site only
- [x] Scrolling inside Buddy (and dropdowns, Ctrl+K) never scrolls the page behind it
- [x] Every icon is an SVG at 20 x 20 px: one global rule on `svg.lucide` in `index.css`

## Extra – Docker and Postman
- [x] `backend/Dockerfile` (python:3.13-slim, non-root user, cached dependency layer, healthcheck, migrations on start) and `frontend/Dockerfile` (multi-stage Node build → nginx with SPA fallback and security headers)
- [x] `docker-compose.yml`: PostgreSQL 17 + pgvector, API and web, healthcheck-ordered start, data volume; `docker compose up --build` runs everything (docs/docker.md)
- [x] Postman collection generated from OpenAPI (`backend/scripts/build_postman_collection.py`): 63 endpoints in 11 folders + a 14-step Quick start with tests that cleans up after itself (postman/README.md)
- [x] `tests/test_postman_collection.py`: collection up to date, every endpoint present, Quick start replayed end to end
- [x] CI `docker` job: builds the images, starts the stack, runs the Postman Quick start with Newman against the containers
- [x] Company page: add-recruiter / website / notes shortcuts, delete rules explained up front, industry and location, frontend tests

## Extra – Board drag and drop, mock interview, writing drafts
- [x] Applications board: drag cards between status columns (mouse anywhere, touch by the grip handle), column highlight, auto-scroll, Esc cancels; the status menu stays as the keyboard way; moves are announced to screen readers
- [x] Mock interview with Buddy (Interview Prep → "Mock interview"): 5/8/10 questions, level filter, unpractised first, Buddy reads questions aloud, answers by continuous voice or typing, per-answer AI feedback, summary with average score; answered questions are marked practised
- [x] Writing drafts (`POST /ai/writing-draft`, application page → "Write with AI"): cover letter, follow-up and thank-you emails from the resume only; a sentence-level honesty check removes invented skills and numbers and shows what it removed; edit, copy or open in the email app (recruiter email from the Company page)
