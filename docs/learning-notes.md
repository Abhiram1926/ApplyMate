# ApplyMate – Learning Notes

One section per phase. Each follows the same structure: **What → Why → Technologies → Files → Code → Flow → Testing → Interview questions → Practice task.**

---

## Phase 1 – Project setup and "walking skeleton"

### A. What are we building?
A **walking skeleton**: the thinnest possible version of the app where every layer exists and talks to the next one:

```
React page  →  FastAPI endpoint  →  PostgreSQL
```

It has no features yet, just one page that asks the backend "are you alive, and can you reach the database?" and shows the answer.

### B. Why build this first?
If you build 10 features and only then try to connect the frontend to the backend, you get 10 features' worth of problems at once (CORS, wrong URLs, DB passwords...). Wiring everything up first means each later feature only adds one new piece. Real teams do this too.

### C. Technologies and why

| Tool | What it is | Why we use it |
|---|---|---|
| **Vite** | Dev server + build tool | Starts instantly, reloads the page when you save a file, builds optimized files for production |
| **React** | UI library | Build the UI from reusable components |
| **Tailwind CSS v4** | Utility CSS classes (`px-4`, `rounded-lg`) | Consistent spacing/colors without writing CSS files; our colors become classes via `@theme` |
| **Axios** | HTTP client | Simpler than `fetch`: base URL, timeouts, JSON handling, and (later) interceptors for auth tokens |
| **FastAPI** | Python web framework | Fast, automatic validation with Pydantic, auto-generated `/docs` |
| **Uvicorn** | ASGI server | The program that actually listens on port 8000 and hands requests to FastAPI |
| **pydantic-settings** | Settings loader | Reads `.env` / environment variables into a typed Python object |
| **SQLAlchemy 2** | ORM + SQL toolkit | Talk to PostgreSQL with Python; parameterized queries prevent SQL injection |
| **psycopg 3** | PostgreSQL driver | The low-level library SQLAlchemy uses to actually send SQL over the network |
| **Pytest / Vitest** | Test runners | Prove the code works, and keep proving it after changes |

### D. Files created

**Root**
- `.gitignore`: tells Git which files *never* to commit (`.env` with secrets, `.venv`, `node_modules`, uploaded resumes).
- `README.md`: how to install, run, and test the project.

**Backend**
- `requirements.txt`: the list of Python libraries. `pip install -r requirements.txt` installs them all.
- `.env.example`: a template of the environment variables (no real secrets). You copy it to `.env`.
- `pytest.ini`: tells pytest where tests live and to treat `backend/` as the import root (so `import app...` works).
- `app/__init__.py` (and the others): an empty file that tells Python "this folder is a package you can import from".
- `app/core/config.py`: all settings in one place.
- `app/database/session.py`: the database connection (engine) and per-request sessions.
- `app/database/base.py`: the parent class for future table models.
- `app/api/v1/endpoints/health.py`: the `/health` endpoint.
- `app/api/v1/router.py`: collects all v1 endpoints.
- `app/main.py`: builds the FastAPI app (middleware and routers).
- `tests/test_health.py`: 4 tests.

**Frontend**
- `package.json`: project name, scripts (`npm run dev`), and the dependency list.
- `vite.config.js`: Vite plugins (React, Tailwind), dev port, test settings.
- `index.html`: the single HTML page; React fills `<div id="root">`.
- `src/main.jsx`: the entry point; mounts `<App />` into `#root`.
- `src/App.jsx`: the route table.
- `src/index.css`: imports Tailwind and defines our color/font **design tokens**.
- `src/services/apiClient.js`: one configured Axios instance.
- `src/services/healthService.js`: calls `/health` and normalizes success/failure.
- `src/pages/SystemStatusPage.jsx`: the status page.
- `src/pages/SystemStatusPage.test.jsx` and `src/test/setup.js`: component tests.
- `.env.example`: `VITE_API_BASE_URL`.

**Folders with `.gitkeep`:** Git doesn't store empty folders, so an empty `.gitkeep` file keeps them in the repo until real files arrive.

### E. Code explanation

#### 1. `config.py`: settings from the environment
```python
class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", ...)
    DATABASE_URL: str = "postgresql+psycopg://applymate:applymate@localhost:5432/applymate"
    CORS_ORIGINS: str = "http://localhost:5173"
```
- `BaseSettings` works like a Pydantic model, but each field is filled **automatically** from an environment variable of the same name. If none is set, it uses the default.
- So in production we don't change code: we set `DATABASE_URL=...` on Render.
- `DATABASE_URL` format: `driver://user:password@host:port/database`. The `+psycopg` part tells SQLAlchemy which driver to use.
- `@lru_cache` on `get_settings()` means "run this once, then return the same object". It avoids re-reading `.env` on every request.

**A real bug we hit:** at first `CORS_ORIGINS` was typed `list[str]`. pydantic-settings tries to parse list values from `.env` as **JSON**, and `http://localhost:5173` is not valid JSON, so the app crashed on start. Fix: store it as a plain `str` and add a `cors_origins_list` property that splits on commas. Lesson: **types matter at boundaries**, where text from outside becomes Python data.

#### 2. `session.py`: connecting to PostgreSQL
```python
engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True, connect_args={"connect_timeout": 3})
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
```
- The **engine** doesn't connect immediately. It keeps a *pool* of connections and opens them only when needed. Opening a new DB connection is slow, so reusing them is a big speed win.
- `pool_pre_ping=True`: before reusing a pooled connection, check that it's still alive.
- `connect_timeout: 3`: if PostgreSQL doesn't answer within 3 seconds, give up (instead of hanging).
- A **Session** is like a shopping cart for database work: you add/change objects, then `commit()` saves them all together.

```python
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
```
This is a **generator dependency**. FastAPI runs it like this:
1. Run the code up to `yield` and create a session.
2. Pass `db` into your endpoint, and the endpoint runs.
3. After the response, continue after `yield`. `finally` guarantees `close()` runs, *even if the endpoint crashed*. No leaked connections.

#### 3. `health.py`: the endpoint
```python
@router.get("/health")
def health_check(response: Response, db: Session = Depends(get_db)) -> dict:
```
- `@router.get("/health")` is a **decorator**: it registers this function to handle `GET /health`.
- `Depends(get_db)` is **dependency injection**: "FastAPI, before calling me, call `get_db` and give me the result." In tests we can swap `get_db` for a fake, which is the whole point.
- `response.status_code = 503` when the DB is down. We still return JSON, so the frontend can show *which* layer failed.
- `check_database_connection` runs `SELECT 1`, the cheapest possible query, and returns `True`/`False` instead of raising.

#### 4. `router.py` and `main.py`: assembling the app
- `router.py` groups endpoint modules. `main.py` mounts the group at `/api/v1`, so `/health` becomes `/api/v1/health`. When v2 arrives, v1 keeps working for old clients. That's **API versioning**.
- `create_app()` is an **app factory**: a function that builds the app. That makes it easy to build differently-configured apps (e.g. for tests).
- **CORS middleware**: browsers block a page from `localhost:5173` reading responses from `localhost:8000` (a different *origin* = scheme + host + port) unless the server says it's allowed, via the `Access-Control-Allow-Origin` header. We allow only our frontend's origin, not `*`.

#### 5. Frontend: `apiClient.js` → `healthService.js` → page
```js
const apiClient = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1', timeout: 10000 })
```
- `import.meta.env.VITE_...` reads Vite environment variables. **Everything prefixed `VITE_` ends up in the browser bundle, so it's public.** That's why the Gemini key will *never* be on the frontend.

```js
export async function getSystemHealth() {
  try {
    const response = await apiClient.get('/health')
    return { reachable: true, ...response.data }
  } catch (error) {
    if (error.response) return { reachable: true, ...error.response.data }
    return { reachable: false, api: 'unreachable', database: 'unknown', status: 'down' }
  }
}
```
JavaScript fundamentals here:
- `async` / `await`: network calls take time. `await` pauses *this function* (not the whole page) until the answer arrives.
- `try / catch`: Axios **throws** for any non-2xx status. A 503 lands in `catch`, but `error.response` exists (the server *did* answer). If the server is completely down, there is no `error.response`.
- `...response.data` is **spread syntax**: it copies all properties of `response.data` into the new object. `{ reachable: true, ...{status:'ok'} }` gives `{ reachable: true, status: 'ok' }`.

`SystemStatusPage.jsx`:
- `useState(null)`: a state variable. `null` means "still loading". When `setHealth(result)` runs, React re-renders the component with the new value.
- `useEffect(() => { loadHealth() }, [])`: run once after the first render. The empty `[]` means "no dependencies, so don't re-run".
- `StatusRow` is a small reusable component, and its **props** (`icon`, `label`, `state`, `detail`) are like function arguments. `icon: Icon` renames the prop, because React components must start with a capital letter.
- The ternary chain `loading ? <Spinner/> : ok ? <Connected/> : <Unreachable/>` picks what to render.

### F. Execution flow (what happens when you open the page)
1. Browser requests `http://localhost:5173/` and Vite serves `index.html`.
2. `index.html` loads `/src/main.jsx` → React mounts `<App />`.
3. Router sees `/` → no match → `<Navigate to="/status">` → renders `SystemStatusPage`.
4. First render: `health` is `null` → spinners. `useEffect` fires → `getSystemHealth()`.
5. Axios sends `GET http://localhost:8000/api/v1/health` with header `Origin: http://localhost:5173`.
6. Uvicorn receives it → CORS middleware notes the origin → router finds `health_check`.
7. FastAPI calls `get_db()` → session → passes it in → `SELECT 1` → PostgreSQL answers (or times out after 3s).
8. FastAPI turns the dict into JSON; CORS middleware adds `Access-Control-Allow-Origin: http://localhost:5173`.
9. `get_db` resumes after `yield` → session closed.
10. Browser checks the CORS header → lets Axios read the response → `setHealth(...)` → React re-renders the badges.

### G. Testing it yourself
1. Backend tests: `cd backend` → `.venv\Scripts\python -m pytest -v` → 4 passed.
2. Frontend tests: `cd frontend` → `npm test` → 3 passed.
3. Run both servers (see README) and open http://localhost:5173.
4. Open http://localhost:8000/docs → expand `GET /api/v1/health` → **Try it out** → **Execute**.
5. **Break things on purpose** (this is how you learn):
   - Stop the backend → refresh → "Backend API: Unreachable".
   - Change `CORS_ORIGINS` in `backend/.env` to `http://localhost:3000`, restart the backend → the page says unreachable, and the browser console (F12) shows a **CORS error**. Change it back.
   - Stop PostgreSQL → the API stays up but Database shows Unreachable (status 503 in the Network tab).

**How the tests work:**
- Backend: `app.dependency_overrides[get_db] = fake_get_db` swaps the real DB for a fake. `monkeypatch.setattr(...)` temporarily replaces `check_database_connection` with a lambda returning `True`/`False`. So we test *our* logic without needing PostgreSQL.
- Frontend: `vi.mock('../services/healthService')` replaces the real network call. `mockResolvedValue(...)` decides what it returns. `waitFor` keeps checking until the async update has rendered.

### H. Interview questions

1. **What is CORS and why did you need to configure it?**
   CORS (Cross-Origin Resource Sharing) is a browser security rule: a page from one origin (scheme + host + port) can't read responses from another origin unless that server allows it with `Access-Control-Allow-Origin`. My React app runs on `localhost:5173` and the API on `localhost:8000`, which are different origins. So FastAPI's `CORSMiddleware` allows exactly the frontend's origin, not `*`.

2. **What is dependency injection in FastAPI?**
   Instead of an endpoint creating its own database session, it declares `db: Session = Depends(get_db)` and FastAPI provides it. Benefits: shared setup/cleanup logic (sessions are always closed), and in tests I can replace `get_db` with a fake through `dependency_overrides`.

3. **Why keep configuration in environment variables?**
   Secrets like DB passwords and API keys must not be in Git, and each environment (laptop, test, production) needs different values. The same code reads `DATABASE_URL` from the environment. Locally it comes from a git-ignored `.env` file; on Render it's set in the dashboard.

4. **Why does the health endpoint return 503 instead of 500 when the DB is down?**
   500 means "my code crashed unexpectedly". 503 means "I'm running, but a dependency I need is unavailable, try later". The response still describes which part failed, which helps monitoring tools and the frontend.

5. **What is an ORM and why use SQLAlchemy?**
   An ORM (Object-Relational Mapper) lets you work with database rows as Python objects. SQLAlchemy builds **parameterized** SQL, which prevents SQL injection. It also manages connection pooling and transactions, and works with Alembic for schema migrations.

### I. Practice tasks
1. **Easy:** add `"server_time"` (current UTC time as an ISO string) to the `/health` response. Hint: `from datetime import datetime, UTC` and `datetime.now(UTC).isoformat()`. Then show it on the status page under the card, and add one assertion to a backend test.
2. **Medium:** make the status page show how long the health check took (in ms). Hint: `performance.now()` before and after the `await`.
