# Docker setup

`docker compose up --build` runs the whole app on any machine with Docker Desktop: no Python, Node or
PostgreSQL to install. Production is unchanged (Vercel + Neon); Docker is for local development, demos and CI.

```
 your browser ──▶ web  (nginx, :8080)      static React build
      │
      └────────▶ api  (FastAPI, :8000) ──▶ db  (PostgreSQL 17 + pgvector, :5433 on your PC)
                    │                         data in the "db-data" volume
                    └──▶ Google Gemini (only if GEMINI_API_KEY is set)
```

## The three services (`docker-compose.yml`)

| Service | Image | What it does |
|---|---|---|
| `db` | `pgvector/pgvector:pg17` | PostgreSQL with the pgvector extension, the same image CI uses. A healthcheck (`pg_isready`) tells Compose when it accepts connections. Data lives in the named volume `db-data`. |
| `api` | built from `backend/Dockerfile` | Starts only once `db` is healthy, applies migrations (`alembic upgrade head`), then runs uvicorn. Reaches the database at host name `db`: Compose puts the services on one private network where each service name is a DNS name. |
| `web` | built from `frontend/Dockerfile` | nginx serving the built React app, with the SPA fallback (`/applications/123` → `index.html`) and the same security headers as Vercel. |

## The images

**`backend/Dockerfile`** (`python:3.13-slim`)
- `requirements.txt` is copied and installed **before** the code, so Docker reuses that layer until the dependencies change: code edits rebuild in seconds.
- Runs as an unprivileged user (`applymate`), never root.
- `HEALTHCHECK` calls `/api/v1/health`, which also checks the database.
- `docker-entrypoint.sh` runs the migrations (skip with `RUN_MIGRATIONS=0`) and then `exec uvicorn ...`, so uvicorn receives Docker's stop signal and shuts down cleanly.
- `.dockerignore` keeps `.env`, `.venv`, tests and caches out of the image: no secrets are baked in.

**`frontend/Dockerfile`**, a **multi-stage** build
1. `node:22-alpine` installs the packages and runs `npm run build`.
2. `nginx:1.27-alpine` receives only the `dist/` folder. The final image has no Node, source code or `node_modules`, so it is far smaller.

`VITE_API_BASE_URL` is a **build argument**: Vite writes it into the JavaScript at build time, and it is used by
the *browser*, so it must be `http://localhost:8000/api/v1` (your PC), not `http://api:8000` (only valid inside Docker).

## Configuration

| Variable | Where | Default |
|---|---|---|
| `GEMINI_API_KEY` | `.env` next to `docker-compose.yml` (git-ignored) | empty: AI pages say AI is not configured |
| `JWT_SECRET_KEY` | same `.env` | a local-only value; the API refuses dev secrets when `ENVIRONMENT=production` |
| `DATABASE_URL`, `CORS_ORIGINS` | set in `docker-compose.yml` | point at the `db` service and allow `localhost:8080` / `5173` |

## Everyday commands

```bash
docker compose up --build          # build (if needed) and start; Ctrl+C stops
docker compose up -d               # same, in the background
docker compose logs -f api         # follow the API logs
docker compose exec db psql -U applymate     # SQL shell inside the database container
docker compose down                # stop and remove containers (data is kept)
docker compose down -v             # ...and delete the database volume
```

## Proof it works

The `docker` job in `.github/workflows/ci.yml` runs `docker compose up --build --wait`, checks that the API
and the web app answer (including an SPA route), then runs the Postman Quick start (`postman/`) against the
containers with Newman, and prints the container logs if anything fails.

## Interview talking points
- **Image vs container:** an image is the read-only template (the Dockerfile's result); a container is a running instance of it.
- **Layer caching:** why `COPY requirements.txt` + `pip install` come before `COPY app`.
- **Multi-stage builds:** build tools stay in the first stage; the shipped image is small, with less to attack.
- **Service discovery:** the API connects to `db:5432` because Compose gives every service a DNS name.
- **Healthchecks + `depends_on: condition: service_healthy`:** the API never starts before PostgreSQL is ready.
- **Volumes:** containers are disposable, the named volume keeps the data.
- **Secrets:** never in the image (`.dockerignore`), passed at run time through environment variables.
