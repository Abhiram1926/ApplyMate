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

---

## Phase 2 – Design system and app shell

### A. What are we building?
1. A **design system**: a small library of reusable building blocks (Button, Input, Card, Modal, Table, Toast...) that every future page is assembled from.
2. The **app shell**: sidebar + top bar + page area, responsive from phone to desktop.
3. The first real pages: **Dashboard**, **System status**, a dev-only **UI kit**, and a **404** page.

### B. Why?
- **Consistency:** if every page builds its own buttons, you end up with 6 slightly different blues. With one `<Button>`, a style change happens in one file.
- **Speed later:** Phase 6's application form is just `<Input>`, `<Select>` and `<Button>` put together. The hard parts (accessibility, validation display, loading states) are already solved.
- **Honesty:** modules without a backend appear as disabled "Soon" items and the dashboard shows an empty state, so there are no fake buttons or invented numbers.

### C. Technologies
| Tool | Role in this phase |
|---|---|
| **Tailwind v4 `@theme`** | Our colors become classes (`bg-primary-800`). `@utility focus-ring` defines one reusable keyboard-focus style |
| **React Router** | Layout route + `<Outlet />`, `NavLink` active styling, `Navigate` redirects, catch-all `*` route |
| **React Context** | Toasts can be triggered from any component without passing props down |
| **`createPortal`** | Renders the modal at the end of `<body>` so parent CSS can't clip it |
| **Lucide** | Consistent icon set; every decorative icon has `aria-hidden="true"` |
| **Vitest + Testing Library** | Tests interact like a user: by role, label and keyboard |

### D. Files
| File | Purpose |
|---|---|
| `src/index.css` | Design tokens: full color scales, font, `focus-ring` utility |
| `utils/cn.js` | Joins class names, skipping `false`/`undefined` |
| `utils/validation.js` | `validate(values, schema)` + `rules.required/email/minLength/maxLength` |
| `utils/sorting.js` | `nextSort` (click logic) + `sortRows` (client-side sort) |
| `utils/applicationStatus.js` | The 7 statuses with labels and badge colors |
| `components/common/Button.jsx` | 5 variants, 3 sizes, loading state |
| `components/common/FormField.jsx` | Label + control + hint/error, wired for screen readers |
| `components/common/Input.jsx`, `Select.jsx`, `Textarea.jsx` | Form controls built on FormField |
| `components/common/Card.jsx` | `Card`, `CardHeader`, `CardBody` |
| `components/common/Badge.jsx` | `Badge` (7 tones) + `StatusBadge` |
| `components/common/Modal.jsx` | Accessible dialog (focus trap, Escape, backdrop) |
| `components/common/DataTable.jsx` | Config-driven table with sortable headers, loading and empty states |
| `components/common/ToastViewport.jsx` | Draws the toasts in the corner |
| `components/common/EmptyState.jsx`, `Spinner.jsx`, `PageHeader.jsx` | Small shared pieces |
| `context/ToastContext.js` + `ToastProvider.jsx` | Toast state, shared app-wide |
| `hooks/useToast.js` | `const { showToast } = useToast()` |
| `hooks/useSystemHealth.js` | Health loading logic, moved out of the status page |
| `layouts/navigation.js` | Sidebar items config (single source of truth) |
| `layouts/Sidebar.jsx`, `Topbar.jsx`, `AppLayout.jsx` | The shell |
| `pages/DashboardPage.jsx`, `SystemStatusPage.jsx`, `UiKitPage.jsx`, `NotFoundPage.jsx` | Pages |
| `*.test.jsx` / `*.test.js` | 43 tests |

**Folder decision:** Sidebar and Topbar live in `layouts/` rather than `components/`, because they only exist to build layouts.

### E. Key code explained

#### 1. Props, defaults and "rest" (Button)
```jsx
export default function Button({ variant = 'primary', loading = false, type = 'button', children, ...rest }) {
  return <button type={type} disabled={rest.disabled || loading} {...rest}>{children}</button>
}
```
- `{ variant = 'primary' }` is **destructuring with a default**: take `props.variant`, or use `'primary'` if it's missing.
- `...rest` collects *every other prop* (`onClick`, `aria-label`...). `{...rest}` then spreads them onto the real `<button>`. So `Button` supports everything a normal button does without listing each prop.
- `type="button"` by default: inside a `<form>`, a plain `<button>` is a **submit** button. Forgetting this is a classic bug where clicking "Cancel" submits the form.
- `loading` disables the button, which prevents double-submits (two identical applications saved).

#### 2. Render props and accessibility (FormField)
```jsx
<FormField label="Email" error={errors.email}>
  {(fieldProps) => <input {...fieldProps} />}
</FormField>
```
`children` here is a **function**. FormField generates a unique id (`useId()`), then calls the function with `{ id, 'aria-invalid', 'aria-describedby' }`. Result:
- `<label htmlFor={id}>` + `<input id={id}>`: clicking the label focuses the input, and screen readers say "Email, edit text".
- `aria-describedby` points to the error `<p>`, so a blind user hears "Email, invalid, Email is required".

#### 3. Controlled forms (UI kit form)
```jsx
const [values, setValues] = useState({ name: '', email: '' })
function handleChange(event) {
  const { name, value } = event.target
  setValues((current) => ({ ...current, [name]: value }))
}
```
- **Controlled input:** React state is the "source of truth", and the input just displays `value={values.email}`.
- `[name]: value` is a **computed property name**: if the input's `name` is `"email"`, this becomes `email: value`. One handler serves every field.
- `setValues((current) => ...)` is a **functional update**: it always starts from the latest state.
- `event.preventDefault()` in `handleSubmit` stops the browser from reloading the page (the default HTML form behavior).
- `noValidate` on `<form>` turns off the browser's own popups, so we show our consistent error messages instead.

#### 4. Context (Toasts)
```
<ToastProvider>          ← owns [toasts] state, provides { showToast, dismissToast }
  <App>
    ...deep inside...
      useToast().showToast({ title: 'Saved' })   ← no props passed down
```
- `createContext` makes the channel, `<ToastContext.Provider value={...}>` broadcasts, and `useContext(ToastContext)` reads.
- `useCallback` / `useMemo` keep the same function/object between renders, so components reading the context don't re-render for no reason.
- Timers are stored in a `useRef(new Map())` and cleared on dismiss and on unmount. A **ref** holds a value that survives re-renders *without* causing one.

#### 5. Modal internals
- **Portal:** `createPortal(jsx, document.body)`. The JSX is written inside the page component but appears in the DOM at the end of `<body>`.
- **Effects with cleanup:** `useEffect(() => { ...setup...; return () => { ...cleanup... } }, [open])`. Setup adds the keydown listener, locks scrolling and focuses the first field. Cleanup removes the listener, restores scrolling and returns focus to the button that opened the modal.
- **The bug we prevented:** if `onClose` were in the dependency list and a parent passed `onClose={() => setOpen(false)}`, that arrow function is a *new function every render*. Typing in the modal → parent re-renders → effect re-runs → focus jumps to the first field. We store `onClose` in a ref instead, and a test ("keeps focus in the field while typing") guards it.
- **Focus trap:** on Tab from the last element, focus goes to the first, and on Shift+Tab from the first, it goes to the last.

#### 6. Layout routes
```jsx
<Route element={<AppLayout />}>          // no path = layout route
  <Route path="dashboard" element={<DashboardPage />} />
</Route>
```
URL `/dashboard` → React Router renders `AppLayout`, and AppLayout's `<Outlet />` renders `DashboardPage`. Navigating swaps only the Outlet: the sidebar stays and there's no page reload. That's what makes it a **SPA** (single-page application).

`{import.meta.env.DEV && <Route path="ui-kit" ... />}`: in a production build `DEV` is `false`, so the route disappears and the bundler drops the UI kit code entirely (we verified it isn't in `dist/`).

#### 7. DataTable: "dumb" component, smart parent
The table reports clicks (`onSortChange({ key, direction })`) but doesn't sort the data. The UI kit sorts in the browser with `sortRows`. In Phase 6 the Applications page will instead call `GET /applications?sort=applied_on&direction=desc` and let PostgreSQL sort, which is required once data is paginated. The same table works for both. That's **separation of concerns**.

#### 8. Responsive design
Tailwind is **mobile-first**: classes without a prefix apply everywhere, and `lg:` applies at ≥1024px.
- `hidden lg:block` on the desktop sidebar: hidden on phones, shown on large screens.
- `lg:pl-64` on the page wrapper leaves room for the 16rem (256px) sidebar only on desktop.
- `lg:hidden` on the menu button: shown only on small screens.
- The table wrapper has `overflow-x-auto`, so wide tables scroll inside the card on phones instead of breaking the page.

### F. Execution flow: opening the modal in the UI kit
1. Click **Open modal** → `setOpen(true)` → React re-renders `ModalDemo`.
2. `<Modal open>` returns a portal → the dialog appears at the end of `<body>`.
3. After painting, the effect runs: it remembers the opener button, focuses "Company name", adds the keydown listener and locks page scroll.
4. You type → `setCompany` → re-render → the effect does **not** re-run (its only dependency, `open`, didn't change), so focus stays put.
5. Click **Save** with an empty field → `validate()` returns `{ company: 'Company name is required' }` → `setError` → the Input shows the red message, linked via `aria-describedby`.
6. Type a name, click Save → `showToast(...)` → the ToastProvider adds it to state → ToastViewport renders it and starts a 4s timer → `close()` → `open` becomes `false`.
7. The effect cleanup runs: the listener is removed, scrolling is restored, and focus returns to **Open modal**.

### G. Testing it yourself
1. `cd frontend` → `npm test` → **43 passed**.
2. Open http://localhost:5173 and check that:
   - `/` redirects to **/dashboard**, which shows an empty state and a "System" card saying "All systems connected".
   - the sidebar's Dashboard link is highlighted, and Applications/Resumes/... are greyed out with "Soon" (hover to see the phase).
   - **UI kit**: every button shows a toast; "Simulate save" shows a spinner for 1.5s; submitting the empty form shows 3 errors; table headers sort; "Show empty state" toggles.
3. **Keyboard only:** press Tab from the page top. The first stop is "Skip to content". Open the modal with Enter, Tab around (focus stays inside), press Escape (focus returns to the button).
4. **Responsive:** press F12 → toggle device toolbar (Ctrl+Shift+M) → choose a phone. The sidebar disappears, ☰ opens the drawer, and choosing a page closes it.
5. Visit http://localhost:5173/anything → 404 page → "Go to dashboard".

How the tests work:
- They query by **role and label** (`getByRole('button', { name: 'Save' })`, `getByLabelText('Email')`), the same way assistive technology sees the page. If a test can't find a button by its name, a screen-reader user can't either.
- `userEvent` simulates real typing, clicking, Tab and Escape.
- `vi.useFakeTimers()` + `vi.advanceTimersByTime(4000)` test the toast auto-dismiss instantly.
- `MemoryRouter` lets a test start at any URL.

### H. Interview questions

1. **What is a design system and why build one?**
   A shared set of tokens (colors, spacing, fonts) and reusable components with documented behavior. It keeps the UI consistent, makes new pages faster to build, and solves accessibility once in the base components instead of on every page.

2. **What's the difference between props, state and context?**
   Props are inputs passed from parent to child (read-only for the child). State is data a component owns and changes with `setState`, which triggers a re-render. Context shares a value with a whole subtree without passing props through every level. I use it for toasts, and will use it for the logged-in user.

3. **What does `useEffect`'s cleanup function do? Give an example.**
   It runs before the effect re-runs and when the component unmounts. It undoes the setup: in my Modal it removes the keydown listener, restores page scrolling and returns focus. Without it, listeners pile up and leak memory.

4. **How did you make the modal accessible?**
   `role="dialog"`, `aria-modal`, and `aria-labelledby` pointing at the title. Focus moves in on open and back to the opener on close, Tab is trapped inside, Escape closes, and it renders via a portal so it sits above everything. All of it is covered by tests.

5. **Why do your tests use `getByRole` and `getByLabelText` instead of CSS classes or test IDs?**
   They test what the user experiences, not implementation details. Changing a CSS class doesn't break them, but removing a button's accessible name does, and that's a real bug for screen-reader users.

### I. Practice tasks
1. **Easy:** add an `accent` variant to `Button` (teal: `bg-accent-600 text-white hover:bg-accent-700`), show it in the UI kit, and add a test that renders it.
2. **Medium:** add a `rules.url(message)` rule to `validation.js` (hint: `new URL(value)` throws for invalid URLs, so use `try/catch`). Add a "Job posting URL" input to the UI kit form, plus tests in `utils.test.js`. You'll reuse it in Phase 6.

---

## Phase 3 – Database models and migrations

### A. What are we building?
The 9 PostgreSQL tables ApplyMate needs, defined as Python classes (**models**), plus **migrations**: versioned scripts that create or change those tables.

### B. Why?
- Every feature (applications, resumes, AI history, chat) needs somewhere permanent to store data.
- Good constraints mean the **database itself** refuses bad data, even if our Python code has a bug.
- Migrations are like "Git for your database schema": every developer and every server (laptop, Render) gets exactly the same tables by running `alembic upgrade head`.

### C. Technologies
| Tool | Role |
|---|---|
| **SQLAlchemy 2 ORM** | `class User(Base)` ↔ table `users`. `Mapped[str]` type hints define columns |
| **Alembic** | Compares models to the database and generates migration scripts |
| **PostgreSQL features** | UUID, `timestamptz`, `JSONB`, `bytea`, CHECK constraints, partial and functional indexes |

### D. Files
| File | Purpose |
|---|---|
| `app/database/base.py` | `Base` (with constraint naming convention), `UUIDPrimaryKeyMixin`, `TimestampMixin` |
| `app/models/enums.py` | Allowed values (statuses, work modes...) + `enum_column()` helper |
| `app/models/user.py` … `chat.py` | One file per table (chat.py holds both chat tables) |
| `app/models/__init__.py` | Imports all models so Alembic and tests see every table |
| `alembic.ini`, `alembic/env.py` | Alembic config. The DB URL comes from our settings, not a committed file |
| `alembic/versions/2026…_initial_schema.py` | The first migration (creates all 9 tables) |
| `tests/conftest.py` | Test DB setup: isolated schema + rollback per test |
| `tests/factories.py` | `make_user()`, `make_company()`... helpers for tests |
| `tests/test_models.py` | 9 tests proving the constraints work |

### E. Code explained

#### 1. A model, line by line
```python
class Company(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "companies"
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    website: Mapped[str | None] = mapped_column(String(500))
    applications: Mapped[list["JobApplication"]] = relationship(back_populates="company")
```
- **Mixins** are small classes that add columns. Every model gets `id`, `created_at` and `updated_at` without repeating them. Python's multiple inheritance makes this possible.
- `Mapped[str]` → NOT NULL. `Mapped[str | None]` → nullable. The type hint *is* the nullability rule.
- `ForeignKey("users.id", ondelete="CASCADE")` is a real database constraint: `user_id` must point to an existing user, and deleting the user deletes this row.
- `relationship(...)` is Python-only (no column): it lets you write `company.applications` and get a list of objects. SQLAlchemy writes the JOIN for you.

#### 2. Why the database enforces rules, not just Python
Code has bugs, scripts run raw SQL, and two requests can race each other. Our tests use **raw SQL** to prove that PostgreSQL itself rejects:
- an invalid status (`CHECK` constraint),
- a duplicate company name for the same user (unique index on `lower(name)`),
- a second default resume (**partial** unique index: `UNIQUE (user_id) WHERE is_default`),
- deleting a company that still has applications (`ON DELETE RESTRICT`).

#### 3. Two bugs caught while building (read the generated code!)
1. `func.lower("name")` would lowercase the *string literal* "name", not the column, so every row would index the same value. The fix was `text("lower(name)")`, a raw SQL expression.
2. Wrapping a column in `deferred(...)` hid its `Mapped[bytes]` hint, so `file_data` became nullable. Switching to `mapped_column(..., deferred=True)` fixed it. We only noticed because we **read the autogenerated migration**.

#### 4. Alembic workflow
```
change a model ──► alembic revision --autogenerate -m "msg" ──► READ the file ──► alembic upgrade head
```
`alembic_version` (a tiny table) stores which migration the database is on. `upgrade head` runs every migration after that one. `alembic check` fails if models and database differ, which makes a useful CI check.

#### 5. Test isolation
```python
connect_args={"options": "-csearch_path=pytest_applymate"}
```
`search_path` tells PostgreSQL which schema to look in when SQL says just `users`. Tests therefore read and write `pytest_applymate.users`, never your real `public.users`. Each test runs inside a transaction that is **rolled back**, so tests don't affect each other and need no cleanup code.

### F. Execution flow: `make_application(db, user)` in a test
1. `JobApplication(...)` creates a Python object only, with no SQL yet.
2. `db.add(obj)` registers it with the session (the "shopping cart").
3. `db.flush()` sends `INSERT INTO job_applications (...) VALUES (...)` inside the open transaction. PostgreSQL checks the FKs, CHECKs and unique indexes now.
4. The test asserts things.
5. The fixture calls `transaction.rollback()`, and the INSERT disappears as if it never happened.

### G. Testing it yourself
1. `cd backend` → `.venv\Scripts\python -m pytest -v` → 13 passed.
2. In **pgAdmin**: Servers → PostgreSQL 17 → Databases → applymate → Schemas → public → Tables. You'll see the 9 tables plus `alembic_version`. Right-click `job_applications` → Properties → **Constraints** tab to see the foreign keys and checks.
3. Try breaking a constraint yourself in pgAdmin's Query Tool (right-click the *applymate* database → Query Tool):
   ```sql
   INSERT INTO users (id, email, full_name, password_hash, is_active, created_at, updated_at)
   VALUES (gen_random_uuid(), 'x@x.com', 'X', 'h', true, now(), now());
   INSERT INTO users (id, email, full_name, password_hash, is_active, created_at, updated_at)
   VALUES (gen_random_uuid(), 'x@x.com', 'Y', 'h', true, now(), now());   -- fails: duplicate email
   DELETE FROM users WHERE email = 'x@x.com';   -- clean up
   ```

### H. Interview questions
1. **What is a migration and why not just call `create_all()`?**
   A migration is a versioned script that changes the schema. `create_all()` only creates missing tables. It can't add a column to an existing table, rename anything, or migrate data. Migrations also give an ordered history that every environment replays identically.
2. **Explain CASCADE vs RESTRICT vs SET NULL.**
   They control what happens to child rows when the parent is deleted. CASCADE deletes them (a user's data), RESTRICT blocks the delete (a company that still has applications), and SET NULL keeps the child but clears the link (a reminder outliving its application).
3. **What is an index and what's the trade-off?**
   A sorted lookup structure (usually a B-tree) that lets PostgreSQL find rows without scanning the whole table. Reads get faster, but writes get slightly slower and use more disk space, so index the columns you filter, join and sort by, like `user_id`.
4. **Why UUIDs instead of auto-increment integers?**
   They can't be guessed or enumerated, don't reveal how many rows exist, and can be generated in application code. Trade-off: they're larger (16 bytes) and random, so the index is a bit less compact.
5. **What is a partial index? Give your example.**
   An index over only the rows matching a WHERE clause. `UNIQUE (user_id) WHERE is_default` lets a user have many resumes but at most one default, enforced by the database.

### I. Practice tasks
1. **Easy:** add a nullable `linkedin_url` column (`String(500)`) to `Company`. Generate a migration, read it, apply it, and confirm `alembic check` says nothing changed.
2. **Medium:** write a test proving `SET NULL` works: create a reminder linked to an application, delete the application with raw SQL, then assert the reminder still exists with `application_id` = None.

---

## Phase 4 – API foundations

### A. What are we building?
The "plumbing" every endpoint shares: one error format, pagination, a request-size limit, rate limiting, security headers, and complete settings (JWT, Gemini, limits).

### B. Why?
Without this, every endpoint would handle errors differently and the frontend would need special cases everywhere. Limits and headers protect the server from abuse (huge uploads, password-guessing bots).

### C. Technologies
FastAPI **exception handlers**, **ASGI middleware**, **Pydantic generics** (`Page[T]`), **dependencies** (`Depends`), Python `threading.Lock` and `collections.deque`.

### D. Files
| File | Purpose |
|---|---|
| `core/config.py` | All settings. Production refuses to start with the dev JWT secret or localhost CORS |
| `core/errors.py` | `AppError` family (`NotFoundError`, `ConflictError`...) + handlers producing `{"error": {code, message, details}}` |
| `core/middleware.py` | `BodySizeLimitMiddleware` (413), `SecurityHeadersMiddleware` |
| `core/rate_limit.py` | Sliding-window limiter + `auth_rate_limit` dependency |
| `schemas/common.py` | `ORMModel`, `Page[T]`, `Pagination` dependency (`?page=1&page_size=20`) |
| `tests/test_foundations.py` | 10 tests |

### E. Code explained
**1. Exceptions instead of HTTP inside services.** A service just does `raise NotFoundError("Application not found")`. A handler registered once with `@app.exception_handler(AppError)` turns any such exception into the JSON response. Services stay reusable (in tests, scripts) and know nothing about HTTP.

**2. The 500 handler hides internals.** Unexpected exceptions are logged in full on the server, but the client only sees "Something went wrong". Stack traces can leak file paths, SQL and secrets.

**3. Validation errors become field messages.** Pydantic reports `loc: ["body", "quantity"]`. We turn that into `{"field": "quantity", "message": "..."}`, so the frontend can show the message under the right input.

**4. Middleware as an onion.** `add_middleware` wraps the app, and the *last* one added is the *outermost* layer. CORS is placed outside the body-size limit so a 413 still carries CORS headers. Otherwise the browser would hide the real error and show a confusing "CORS error".

**5. Why count bytes, not just trust Content-Length?** The header is sent by the client, so it can lie. `limited_receive` counts the actual bytes as they stream in and aborts past the limit.

**6. Sliding-window rate limiter.** For each key (for example `auth:/login:1.2.3.4`) we keep a queue of request times, drop entries older than 60s, and if 10 remain we reject with **429** and a `Retry-After` header. The `Lock` stops two threads from corrupting the queue at the same moment.

**7. A real bug we hit:** `JSONResponse(404, {...})` crashed, because the first positional argument is `content`, not `status_code`. Lesson: for functions with several parameters, **use keyword arguments** (`status_code=..., content=...`). They're self-documenting and order-proof. The tests caught it immediately.

### F. Flow: a request that's too big
Browser → SecurityHeaders → CORS → BodySizeLimit sees `Content-Length: 50000000` → immediately sends 413 JSON → CORS adds `Access-Control-Allow-Origin` → SecurityHeaders adds `nosniff`... → the browser shows our message "Request body is too large."

### G. Testing
`pytest -v` → 23 passed. The foundation tests build a tiny FastAPI app with the real middleware, so each behavior is tested in isolation.

### H. Interview questions
1. **How do you return consistent errors in FastAPI?** Custom exception classes plus `app.exception_handler`, including overrides for `RequestValidationError` and `HTTPException`, so every error has the same JSON shape.
2. **What is middleware?** Code that runs around every request and response. Examples: CORS, security headers, body-size limits, logging.
3. **What is rate limiting and where did you apply it?** Capping requests per client per time window to stop brute-force and abuse. I use 10/min per IP on login/register and 10/min per user on AI endpoints, returning 429 with `Retry-After`.
4. **Limitation of an in-memory rate limiter?** Counts are per process and lost on restart. With several instances you'd use a shared store like Redis.
5. **Why paginate?** Returning 10,000 rows is slow for the database, the network and the browser. `LIMIT/OFFSET` with `total` and `pages` metadata lets the UI show "Page 2 of 5".

### I. Practice task
Add a `RequestIdMiddleware` that generates a UUID per request, adds an `X-Request-ID` response header, and includes the ID in the 500 error log. Test that the header is present.

---

## Phase 5 – Authentication and authorization

### A. What are we building?
Accounts. Users register and log in, receive a **JWT access token**, and every protected request carries it. The frontend gets login/register pages, protected routes, a user menu and a Settings page (profile, password, delete account).

### B. Why?
- **Authentication** = *who are you?* (login).
- **Authorization** = *what may you access?* (only your own data).

Without both, anyone could read anyone's resumes and applications.

### C. Technologies
| Tool | Why |
|---|---|
| **Argon2id** (`argon2-cffi`) | Modern password hashing: slow and memory-hard, with a random salt per hash |
| **JWT** (`PyJWT`) | A signed token the server can verify without a database lookup of sessions |
| **FastAPI `HTTPBearer` + `Depends`** | Reads `Authorization: Bearer …` and protects endpoints declaratively |
| **React Context** | Makes `user`/`login`/`logout` available everywhere |
| **Axios interceptors** | Attach the token to every request and react to 401 in one place |

### D. Files
Backend: `core/security.py` (hashing, tokens), `api/deps.py` (`CurrentUser`, `DbSession`, AI rate limit), `schemas/auth.py`, `services/auth_service.py`, `endpoints/auth.py`, `tests/test_auth.py` (17 tests).

Frontend: `services/tokenStorage.js`, `services/apiClient.js` (interceptors), `services/authService.js`, `utils/apiError.js`, `context/AuthContext.js` + `AuthProvider.jsx`, `hooks/useAuth.js`, `hooks/useForm.js`, `components/auth/RouteGuards.jsx`, `components/common/Alert.jsx` + `ConfirmDialog.jsx`, `layouts/AuthLayout.jsx` + `UserMenu.jsx`, `pages/LoginPage.jsx`, `RegisterPage.jsx`, `SettingsPage.jsx`, `test/testUtils.jsx`, plus tests.

### E. Code explained

**1. Hashing vs encryption.** Encryption can be reversed with a key, but hashing cannot. We store `hash(password)`. At login we compute `verify(attempt, stored_hash)`. Even we can't see users' passwords. Argon2 deliberately takes ~50 ms and lots of memory, so a stolen database can't be brute-forced quickly.

**2. Same error for "no such email" and "wrong password".**
```python
if user is None:
    verify_password(password, DUMMY_HASH)   # spend the same time
    raise AuthenticationError("Incorrect email or password")
```
Different messages, or a faster response for unknown emails, would let attackers discover which emails have accounts (**user enumeration**).

**3. The JWT.** `header.payload.signature`. Payload: `{"sub": "<user id>", "type": "access", "iat": ..., "exp": ...}`. The signature is `HMAC-SHA256(header.payload, JWT_SECRET_KEY)`. Change one character of the payload and the signature no longer matches, so `decode` fails. Anyone can *read* the payload (it's only base64), so we never put secrets in it. `algorithms=["HS256"]` is passed explicitly, which blocks the classic "alg: none" attack.

**4. `get_current_user`: authorization in one place.**
```python
def get_current_user(db: DbSession, credentials = Depends(bearer_scheme)) -> User:
    ...decode token → load user → 401 if anything is wrong
CurrentUser = Annotated[User, Depends(get_current_user)]

@router.get("/me")
def read_me(user: CurrentUser): return user
```
Adding `user: CurrentUser` to any endpoint protects it. From Phase 6 on, every query is filtered with `.where(Model.user_id == user.id)`.

**5. Frontend token flow.**
- Login succeeds → `setToken()` stores it in `sessionStorage` → `AuthProvider` sets `user` and `status='authenticated'`.
- The **request interceptor** adds `Authorization: Bearer <token>` to every call.
- The **response interceptor**: on a 401 (expired token), it clears the token and calls `logout()`, so React Router shows `/login`.
- On page refresh: a token exists → `status='loading'` → `GET /auth/me` → authenticated (or logged out if expired). The spinner prevents a "flash" of the login page.

**6. Route guards.** `ProtectedRoute` redirects anonymous users to `/login` and remembers `state.from`. `GuestRoute` sends logged-in users away from login/register. These are **UX only**: the real security is the backend checking every request.

**7. The bug the tests caught.** After a successful login, `status` changed, so `GuestRoute` re-rendered *before* the login page's own `navigate()` and sent everyone to `/dashboard`, ignoring the page they originally wanted. The fix: `GuestRoute` itself redirects to `state.from`. The test "logs in and returns to the page the user wanted" guards it.

**8. `useForm`: one hook for every form.** It holds values, errors, `submitting` and `formError`. `handleSubmit(onValid)` validates, runs the API call, and maps API validation errors to fields (`fieldMap` translates `full_name` → `fullName`).

### F. Execution flow: logging in
1. The user submits the form → `useForm` validates locally → `login({email, password})`.
2. Axios `POST /api/v1/auth/login` (no token yet).
3. FastAPI: the rate limiter checks the IP → Pydantic validates the body → `auth_service.authenticate` → `SELECT … WHERE lower(email)=…` → Argon2 verify.
4. `create_access_token(user.id)` → `{access_token, expires_in, user}`.
5. The browser stores the token → context updates → `GuestRoute` redirects to the remembered page.
6. The next request, e.g. `GET /auth/me`, carries `Authorization: Bearer …` → `get_current_user` decodes it → `db.get(User, id)` → endpoint runs.

### G. Testing
- Backend: `pytest tests/test_auth.py -v` (17 tests: hashing, validation, duplicates, enumeration-safe errors, forged/expired tokens, rate limit, password change, account deletion).
- Frontend: `npm test` (login redirect flow, server error display, register validation, interceptor behavior with a fake adapter).
- Manually:
  1. Open http://localhost:5173. You're redirected to login.
  2. Register an account (or use `demo@applymate.dev` / `demo12345`).
  3. Check the avatar menu, then Settings (change your name and password).
  4. Log out.
  5. Try http://localhost:8000/docs → **Authorize** → paste a token → `GET /auth/me`.

### H. Interview questions
1. **How do you store passwords?** Never in plain text. I store an Argon2id hash with a per-password random salt. Login verifies the attempt against the hash, and hashes are upgraded automatically if parameters change.
2. **What's in a JWT and can users modify it?** A header, a payload (user id, expiry) and an HMAC signature. Users can read it but not modify it: any change breaks the signature, and the server rejects it.
3. **Where do you store the token on the frontend, and what are the risks?** In `sessionStorage`. That avoids CSRF (it isn't sent automatically), but JavaScript can read it, so XSS is the main risk. React escapes output, tokens expire after 60 minutes, and the production alternative is an httpOnly cookie on the same site.
4. **What's the difference between authentication and authorization?** Authentication proves identity (login, token). Authorization decides access. Here every query is scoped to `user_id = current_user.id`, so users can only reach their own rows.
5. **Why rate-limit login?** To slow down brute-force and credential-stuffing attacks. After 10 attempts per minute per IP the API returns 429 with `Retry-After`.

### I. Practice tasks
1. **Easy:** add a "Show password" toggle (eye icon) to the login password input.
2. **Medium:** add `last_login_at` (timestamptz, nullable) to `User`: a migration, set it in `authenticate()`, return it in `UserRead`, and display it on the Settings page.

---

## Phase 6 – Job application tracker and company management

### A. What are we building?
Full CRUD (Create, Read, Update, Delete) for applications and companies: a searchable, filterable, sortable, paginated table; a Kanban board; detail pages; add/edit forms; and status changes.

### B. Why?
This is the core of ApplyMate. Every other module (AI analysis, interviews, analytics) builds on applications.

### C. Technologies
SQLAlchemy queries (`select`, `join`, `ilike`, `in_`, correlated subqueries), FastAPI query parameters (including lists like `?status=a&status=b`), React Router URL params (`useParams`), debounced search, optimistic UI updates.

### D. Files
Backend: `schemas/common.py` (`CleanInput`, `validate_http_url`), `schemas/company.py`, `schemas/application.py`, `services/ownership.py` (**`get_owned`**), `services/company_service.py`, `services/application_service.py`, `endpoints/companies.py`, `endpoints/applications.py`, `tests/test_applications.py`, `tests/test_schemas.py`.

Frontend: `services/applicationsService.js`, `companiesService.js`, `hooks/useApiQuery.js`, `useDebounce.js`, `utils/format.js`, `components/common/Pagination.jsx`, `components/applications/ApplicationFormModal.jsx`, `ApplicationsBoard.jsx`, `StatusSelect.jsx`, `components/companies/CompanyFormModal.jsx`, `pages/ApplicationsPage.jsx`, `ApplicationDetailPage.jsx`, `CompaniesPage.jsx`, `CompanyDetailPage.jsx`, plus tests.

New folder `components/companies/`: company-specific components, following the per-feature folder pattern.

### E. Code explained

**1. `get_owned`: authorization in one line.**
```python
select(model).where(model.id == object_id, model.user_id == user.id)
```
Both conditions go into the same SQL query. If the row belongs to someone else, it simply isn't found → **404**. We return 404 rather than 403 so we don't even confirm the id exists. Every get, update and delete uses it, and list queries always add `.where(X.user_id == user.id)`.

**2. Never trust ids from the client.** When creating an application with `company_id`, we load that company *through `get_owned`*. Otherwise Bob could attach his application to Alice's company. There's a test for exactly this.

**3. SQL injection protection.** `Company.name.ilike(f"%{search}%")`: SQLAlchemy sends the pattern as a **bound parameter** (`ILIKE %(param)s`), never pasted into the SQL text. Sort columns come from a fixed dictionary (`SORT_COLUMNS`) chosen by an enum, so a user can't sort by `password_hash`. The test `sort=password_hash` gets 422.

**4. Counting applications per company** with a correlated subquery:
```sql
SELECT companies.*, (SELECT count(*) FROM job_applications WHERE company_id = companies.id) AS application_count ...
```
One query instead of N+1 queries (one per company).

**5. `CleanInput`.** It trims every string and turns `""` into `None` before validation, so `"   "` as a job title fails `min_length=1`, and empty optional fields are stored as NULL.

**6. URL validation, a security catch.** At first, `javascript:alert(1)` passed: we prefixed `https://` and the result looked like a valid URL. Since `job_url` is rendered as a clickable link, the validator now rejects every non-web scheme and requires a real hostname. On the frontend, external links also use `rel="noopener noreferrer"`.

**7. Get-or-create company.** Typing "acme" when "Acme" exists reuses the existing company (case-insensitive lookup). The unique index backs this up.

**8. Frontend data loading with `useApiQuery`.** It ignores stale responses (fast typing), supports `reload({silent: true})`, and exposes `setData` for instant updates.

**9. Optimistic UI on the Kanban board.** The card moves *immediately*, then the PATCH request is sent. If it fails, the card moves back and an error toast appears. The UI feels instant without lying about failures (tested).

**10. Debounced search.** `useDebounce(search, 300)` waits until typing pauses, so one request goes out instead of one per keystroke.

**11. One form for create and edit.** `ApplicationFormModal` converts between API shape (snake_case, nulls) and form shape (camelCase, empty strings) with `toFormValues` / `toPayload`.

### F. Flow: changing status on the board
Select "Interview" → `handleStatusChange` → `setData` moves the card → `PATCH /applications/{id}/status {"status":"interview"}` → FastAPI validates the enum → `get_owned` (404 if not yours) → UPDATE → 200 → success toast. (On error: revert and an error toast.)

### G. Testing
- Backend: `pytest tests/test_applications.py -v`. It covers CRUD, validation, search/filter/sort/pagination, the company rules (unique, can't delete with applications) and **cross-user isolation**.
- Frontend: `npm test`. It covers the list, empty state, filter and sort parameters, board moves and their revert, and form validation and payload.
- Manually:
  1. Log in as the demo user. You'll see 2 sample applications.
  2. Add one with a new company name.
  3. Switch to **Board** and move a card.
  4. Open a company and try to delete it while it still has applications.

### H. Interview questions
1. **How do you make sure users only see their own data?** Every query is filtered by `user_id = current_user.id`, and single-row access goes through a `get_owned` helper that returns 404 for other users' rows. Automated tests log in as two users and try every endpoint across accounts.
2. **Why 404 instead of 403 for other users' resources?** 403 confirms the resource exists. 404 reveals nothing, which prevents enumeration.
3. **How do you prevent SQL injection?** The ORM uses parameterized queries. User input is never concatenated into SQL. Sort fields come from a whitelist enum.
4. **What is optimistic UI?** Updating the screen before the server confirms, then rolling back on error. It's used for quick actions that rarely fail, like status changes.
5. **Offset pagination: pros and cons?** It's simple and supports "page 5 of 10". It gets slow on huge tables, and rows can shift between pages if data changes. Cursor (keyset) pagination solves both but can't jump to an arbitrary page.

### I. Practice tasks
1. **Easy:** add a "Clear filters" button on the Applications page that resets search, status and sort.
2. **Medium:** add a `GET /applications/export.csv` endpoint (use Python's `csv` module and a `StreamingResponse`) and a "Export CSV" button. Remember ownership!

---

## Phase 7 – Resume upload and PDF extraction

### A. What are we building?
Upload PDF resumes, keep multiple versions, choose a default, rename, download, delete, and view the text extracted from each PDF. The AI analyzer in Phase 8 uses that text.

### B. Why?
The AI features need the resume as **text**. Job seekers also keep several tailored versions (frontend, backend...), so versioning and a default matter.

### C. Technologies
FastAPI `UploadFile` + `multipart/form-data` (needs `python-multipart`), **PyMuPDF** (`pymupdf`) for parsing and text extraction, PostgreSQL `bytea` for storage, browser `FormData`, `Blob` and object URLs.

### D. Files
Backend: `utils/pdf.py` (validation + extraction), `schemas/resume.py`, `services/resume_service.py`, `endpoints/resumes.py`, `tests/test_resumes.py` (12 tests, using real PDFs generated with PyMuPDF).

Frontend: `services/resumesService.js`, `components/resume/ResumeUploader.jsx`, `pages/ResumesPage.jsx`, `pages/ResumesPage.test.jsx`.

### E. Code explained

**1. Never trust the filename or MIME type.** Both come from the client, and an attacker can name a program `cv.pdf` and claim `application/pdf`. We check, in order:
1. **size** (read in 64 KB chunks and stop at 5 MB, so a 2 GB upload never fills memory),
2. **magic bytes** (real PDFs start with `%PDF-`),
3. PyMuPDF must actually open it,
4. it must not be encrypted,
5. 1–10 pages.

Tests upload a renamed text file, a fake "program", corrupted bytes, an empty file and an encrypted PDF.

**2. Where are files stored?** In PostgreSQL (`bytea`), not on disk:
- There's no public folder, so no URL can expose a file by accident.
- It works on hosts with ephemeral disks (Render free tier).
- Backups include it.

The column is `deferred`, so listing resumes never loads the PDF bytes.

**3. Downloads are protected.** `GET /resumes/{id}/file` requires the JWT and goes through the owner check. A plain `<a href>` can't send the Authorization header, so the frontend fetches the file as a **Blob** with Axios, creates a temporary `blob:` URL, clicks a hidden link and then revokes the URL. The response has `Content-Disposition: attachment` (download, don't render) and `Cache-Control: no-store`.

**4. Filename sanitizing.** `../../etc/passwd<script>.pdf` → `passwdscript.pdf`. We keep only the base name and drop unsafe characters. It's used for display only, never as a path.

**5. Text cleanup.** We remove `\x00` (PostgreSQL TEXT rejects it), apply Unicode NFKC normalization ("ﬁ" ligature → "fi"), collapse whitespace and cap the length. Less noise means fewer AI tokens.

**6. Exactly one default.** It's enforced by the partial unique index. When switching, we *first* unset the old default and `flush()`, then set the new one. Doing both in one flush would briefly break the index. Deleting the default promotes the newest remaining resume.

**7. Duplicates.** A SHA-256 hash of the bytes detects re-uploading the identical file (409).

**8. Bug caught by tests.** We read `document.page_count` *after* `with document:` had closed the PDF, which raised "document closed". The fix is to read it inside the block. Context managers (`with`) release resources at the end of the block.

**9. Upload UX.** Drag-and-drop (`onDragOver` must call `preventDefault()`, or the browser opens the file), quick client-side checks (type and size) for instant feedback, and a progress bar fed by Axios `onUploadProgress`.

### F. Flow: uploading
Choose file → client pre-check → `FormData` → `POST /resumes` (multipart) → body-size middleware → `get_current_user` → `read_upload` (chunked, limit) → `validate_and_extract` → SHA-256 duplicate check → INSERT (first resume = default) → JSON metadata (no bytes) → toast + list refresh.

### G. Testing
- `pytest tests/test_resumes.py -v` and `npm test`.
- Manually:
  1. Upload a PDF.
  2. Click **Text** to see what the AI will read.
  3. Upload a `.txt` file renamed to `.pdf`. It's rejected.
  4. Switch the default, rename, download and delete.
  5. Log in as another user: the resumes are invisible.

### H. Interview questions
1. **How do you validate file uploads securely?** Enforce the size limit while streaming, check magic bytes, parse with a real library, reject encrypted and oversized documents, sanitize filenames, store files privately, and serve them only after an ownership check.
2. **Why not store uploads in a public folder?** Anyone who guesses the URL could download them, and a public folder serving user content risks stored XSS. Ours require authentication.
3. **Database vs object storage (S3) for files?** The database is simple and transactional and is included in backups, which is good for small files at small scale. S3-style storage is cheaper and scales better for large or many files, using short-lived signed URLs. At scale I'd move to S3.
4. **How does the frontend download a file from an authenticated endpoint?** Fetch it with the token as a Blob, then `URL.createObjectURL`, trigger a download link, and revoke the URL.
5. **What is a MIME type and why not trust it?** A label like `application/pdf` that describes content. It's set by the sender, so it can lie. We inspect the actual bytes instead.

### I. Practice tasks
1. **Easy:** show the number of words in each resume's extracted text on its card.
2. **Medium:** add a "Replace file" action that uploads a new PDF into an existing resume record, keeping its title and default flag. Reuse `validate_and_extract`.

---

## Phase 8 – Gemini AI resume analyzer and job match

### A. What are we building?
Two AI features:
- **Resume analysis:** keywords, matching and missing skills, relevant experience, project relevance, improvement suggestions and study topics.
- **Job match:** each job requirement marked met, partial or missing, with evidence, project ideas, improvements and interview topics.

Both show an **estimated match score** with a transparent explanation. Results are saved and listed in a history.

### B. Why?
Tailoring a resume to each job is slow. AI can quickly point out gaps and suggestions. It's advice, though, not a hiring decision, so the score is explained and clearly labelled as a heuristic.

### C. Technologies
- **Google Gen AI SDK** (`google-genai`): `client.models.generate_content(...)`.
- **Structured output:** `response_mime_type="application/json"` plus `response_schema=<Pydantic model>` force the model to answer in our JSON shape.
- **Pydantic** validates that answer before we trust or store it.
- **PostgreSQL JSONB** stores the result.

### D. Files
Backend (`app/services/ai/`):
- `provider.py`: the only file that calls Gemini (timeouts, error translation, token usage, one retry on invalid JSON).
- `schemas.py`: AI response shapes plus **our** scoring functions.
- `prompts.py`: system prompts with grounding rules.
- `privacy.py`: redaction and truncation.
- `errors.py`: friendly AI errors.
- `analysis_service.py`: input resolution, caching, storage.

Also: `schemas/ai.py`, `endpoints/ai.py`, `tests/fake_ai.py`, `tests/test_ai_analysis.py` (18 tests).

Frontend: `services/aiService.js`, `components/ai/ScoreGauge.jsx`, `AnalysisResult.jsx`, `AIStatusBanner.jsx`, `pages/AIAnalyzerPage.jsx` + test. The application detail page gains an "Analyze with AI" button.

### E. Code explained

**1. The provider pattern.** All Gemini calls go through `GeminiProvider`. Endpoints receive it via `Depends(get_ai_provider)`. Tests replace it with `FakeAIProvider` (`app.dependency_overrides`), so the test suite never calls Google: it's fast, free and predictable. The fake also records what we *sent*, so tests can assert that emails were redacted.

**2. Structured output plus validation.**
```python
config = GenerateContentConfig(response_mime_type="application/json", response_schema=ResumeAnalysisAI, temperature=0.2)
data = ResumeAnalysisAI.model_validate_json(response.text)
```
Never trust model output blindly. If validation fails, we retry once, then return a 502 "unexpected answer". Nothing invalid is ever stored. Low temperature means more consistent, less "creative" answers.

**3. Our code computes the score, not the AI.** The model only classifies each keyword (importance; found or not found). The score is a formula:
```
score = 100 × Σ weight(found keywords) / Σ weight(all keywords)     weights: high 3, medium 2, low 1
```
Job match: must-haves count double, and "partial" earns half credit. This is explainable ("5 of 9 weighted points"), consistent, and you can defend it in an interview. A number the AI simply invents is none of those.

**4. Honesty rules (prompts).** "Base every statement ONLY on the resume… never invent experience… suggestions must improve presentation or learning, never fake." The disclaimer is stored with every result: *not an ATS score, not a hiring decision*.

**5. Prompt-injection defence.** Resume and job text are wrapped in `<resume>` / `<job_description>` tags, and the system prompt says text inside them is data, not instructions. A job ad containing "ignore previous instructions" shouldn't change the model's behavior.

**6. Privacy.** Before sending, `prepare_text` removes emails, phone numbers and links, and caps the length at `AI_MAX_INPUT_CHARS`. The AI needs your skills, not your contact details. The tests check that the redaction works.

**7. Cost control.**
- **Caching:** `input_hash = sha256(type | resume file hash | normalized JD | model)`. Identical requests return the stored result (`cached: true`) without calling the AI. "Re-run" sends `force: true`.
- **Validation first:** bad input (no resume, a short JD) fails *before* any AI call. A test asserts zero calls.
- **Per-user AI rate limit:** 10/min.
- **Token usage:** prompt, output and total tokens are stored on every result.

**8. Error handling.** Gemini errors are translated without leaking the provider's raw messages:

| Problem | Our response |
|---|---|
| 429 quota | 429 `ai_rate_limited` (with `Retry-After`) |
| 404 model | 503 "model not available, check GEMINI_MODEL" |
| 401/403 | 503 "check GEMINI_API_KEY" |
| timeout | 503 `ai_timeout` |
| no key | 503 `ai_not_configured` |

The frontend shows the message, and a banner explains how to configure the key.

### F. Flow: "Analyze"
1. The React form sends `POST /ai/resume-analysis {resume_id, application_id?, job_description?}` with a 90 s timeout.
2. FastAPI: auth → AI rate limit → `get_ai_provider` (503 if no key) → `resolve_inputs` (owned resume with text, owned application, JD ≥ 50 chars).
3. Compute `input_hash`. A cached result is returned immediately.
4. Redact and truncate → build the prompt → Gemini structured JSON → Pydantic validation.
5. `keyword_score()` → INSERT into `ai_analyses` (result JSONB, score, tokens) → response.
6. React renders the gauge, the "How this score was calculated" box, the lists and the disclaimer, and refreshes the history.

### G. Testing
- `pytest tests/test_ai_analysis.py -v` covers:
  - scoring math,
  - redaction,
  - caching,
  - input errors with zero AI calls,
  - provider errors mapped to friendly responses,
  - not-configured,
  - the AI rate limit,
  - privacy across users,
  - Gemini error translation.
- `npm test` covers the analyzer page: validation, results and explanation, saved-description mode and error display.
- **Using real Gemini:**
  1. Create a key in Google AI Studio.
  2. Put `GEMINI_API_KEY=...` in `backend/.env` and restart the backend.
  3. Upload a resume and run an analysis.
  4. Check the free-tier limits on Google's site. They change, so don't assume free access forever.

### H. Interview questions
1. **How do you get reliable JSON from an LLM?** Use structured output with a schema, validate the response with Pydantic, retry once on failure, and never store unvalidated output.
2. **How is the match score calculated, and is it objective?** The AI classifies requirements, and my code computes a weighted percentage. It's a transparent heuristic, not an ATS score or a hiring decision, and the UI says so.
3. **How do you test code that calls an AI API?** Put the AI behind a provider interface, inject it with FastAPI dependencies, and use a fake provider in tests. This also lets me assert exactly what was sent.
4. **How do you control AI cost?** Cache identical requests, validate inputs before calling, cap input length, rate-limit per user and track token usage.
5. **What privacy steps did you take?** The API key stays server-side. Contact details are redacted before sending. Data is scoped per user. Before production you also review the provider's data-retention terms.

### I. Practice tasks
1. **Easy:** show the total tokens used by each analysis in the result header (the field is already in the API response).
2. **Medium:** add a "Compare resumes" option that runs the same JD against two resumes and shows both scores side by side. Reuse `runAnalysis` twice.

---

## Phase 9 – Interview preparation and AI career assistant

### A. What are we building?
- **Interview Prep:** choose a role, level and category (JavaScript, React, Python, FastAPI, SQL, Full Stack, HR, Project-based), optionally tailored to a saved job. Generate questions with difficulty, model answers and key points. Then type your own answer and get a 1–10 score, strengths, improvements and an improved version.
- **Career Assistant:** a chat with stored conversations. It can optionally see a short summary of *your* applications.

### B. Why?
Practice with feedback is the fastest way to improve at interviews. A chat assistant answers the many small questions that come up during a job search.

### C. Technologies
The same provider layer as Phase 8. `generate_json` handles questions and feedback; `generate_text` handles multi-turn chat (Gemini `Content` objects with roles `user` and `model`). The chat tables store history.

### D. Files
Backend: `services/ai/interview_service.py`, `services/ai/chat_service.py`, new endpoints in `endpoints/ai.py`, chat schemas in `schemas/ai.py`, `tests/test_ai_interview_chat.py` (8 tests).

Frontend: `pages/InterviewPrepPage.jsx`, `pages/CareerAssistantPage.jsx`, `components/ai/FormattedText.jsx`, `pages/Phase9Pages.test.jsx` (8 tests).

### E. Code explained

**1. How chat memory works.** An LLM has no memory between calls. "Memory" means sending the conversation each time:
```python
turns = [ChatTurn(role="user"|"model", text=...) for the last 20 messages]
provider.generate_text(system=SYSTEM_PROMPT, turns=turns)
```
We cap history at 20 messages, so token usage (cost) can't grow forever.

**2. User context, minimal and opt-in.** With the checkbox on, the system prompt gets a short summary:
- target role,
- counts per status,
- the last 10 "title at company (status)".

It never includes notes, resumes or contact details, and it's built only from *your* rows. A test checks that Bob's company and your private notes never appear.

**3. No half conversations.** The user message is saved, the AI is called, and if the AI fails we `rollback()`. The question isn't stored without an answer, and the frontend puts your text back in the input box.

**4. A timestamp bug we prevented.** PostgreSQL `now()` returns the **transaction start time**. The question and the answer are inserted in one transaction, so both would get the same `created_at` and their order would be random. Chat messages now get a Python-side `datetime.now(UTC)` default with microsecond precision. A test checks the exact order of four messages.

**5. Never trust model numbers.** Feedback asks for a score of 1–10. If the model returns 42, we clamp it to 10. Questions are trimmed to the requested count.

**6. Fresh practice, no caching.** Analyses are cached (same input → same answer), but question sets are intentionally *not*. Asking again should give new questions.

**7. Safe rendering of AI text (XSS).** AI replies contain Markdown (`**bold**`, `- lists`). Converting them to HTML and using `dangerouslySetInnerHTML` would let `<script>` in a reply run in your browser. `FormattedText` instead splits the text into React elements, and React escapes all text. A test feeds `<script>` and checks that it's shown as text, not executed.

**8. Optimistic chat UX.** Your message appears immediately (marked pending), a "Thinking…" indicator shows, and on success the pending bubble is replaced by the saved messages from the server. Enter sends; Shift+Enter makes a new line.

### F. Flow: sending a chat message
Type + Enter → pending bubble → `POST /ai/chat {session_id?, message, include_job_search_context}` → auth + AI rate limit → `get_owned` session (or create one titled from the first line) → save the user message → load the last 20 messages → build the system prompt (+ context) → Gemini → save the assistant message, bump `updated_at` → commit → response → replace the pending bubble, refresh the session list.

### G. Testing
- `pytest tests/test_ai_interview_chat.py -v`.
- `npm test`.
- Manually, with `GEMINI_API_KEY` set:
  1. Generate React questions and answer one to get feedback.
  2. Start a chat, refresh the page and reopen it from the sidebar.
  3. Turn the context checkbox off and ask "what's my job search status?".

### H. Interview questions
1. **How does a chatbot "remember" earlier messages?** The server stores messages and resends the recent history on each request. The model itself is stateless.
2. **How do you keep chat costs bounded?** Cap the history window, cap the message length and max output tokens, and rate-limit per user.
3. **Why not render AI Markdown with `innerHTML`?** It allows XSS: model output is untrusted input. I render it as React elements, which escapes all text.
4. **How do you handle AI failures in a chat?** Roll back the partial save, return a friendly error, and restore the user's draft in the UI.
5. **What user data does the assistant see?** Only an opt-in summary of the user's own applications (titles, companies, statuses), never notes, resumes or contact details.

### I. Practice tasks
1. **Easy:** add a "Copy" button to assistant messages using `navigator.clipboard.writeText`.
2. **Medium:** add a "Regenerate" button for the last assistant reply. Backend: delete the last assistant message in the session and call the AI again with the same history.

---

## Phase 10 – Calendar, reminders and analytics

### A. What are we building?
- **Interviews:** rounds per application, with time, duration, mode, link, interviewer and status.
- **Reminders:** optionally linked to an application.
- **Calendar:** a month grid combining interviews, reminders and application follow-up dates.
- **Dashboard:** seven live numbers, upcoming events, recent applications and charts.
- **Analytics page:** weekly applications, status distribution and monthly activity.

### B. Why?
Missing an interview or a follow-up costs opportunities. Seeing your own numbers (response rate, pipeline) shows what's working.

### C. Technologies
- PostgreSQL `timestamptz`, `date_trunc`, `timezone()` and `COALESCE`.
- Python `zoneinfo` (plus the `tzdata` package on Windows).
- Pydantic validators that reject timezone-naive datetimes.
- **Recharts** for charts.
- The browser `Intl` API for local formatting.

### D. Files
Backend: `schemas/scheduling.py`, `services/scheduling_service.py`, `services/dashboard_service.py`, `endpoints/scheduling.py` (interviews, reminders, calendar routers), `endpoints/dashboard.py`, `tests/test_scheduling_dashboard.py` (13 tests).

Frontend: `utils/datetime.js`, `services/schedulingService.js`, `dashboardService.js`, `components/dashboard/` (StatCard, ChartCard with table view, Charts, UpcomingList), `components/scheduling/` (InterviewFormModal, ReminderFormModal), `components/applications/InterviewsSection.jsx`, `pages/DashboardPage.jsx` (now real data), `AnalyticsPage.jsx`, `CalendarPage.jsx`, `pages/Phase10Pages.test.jsx`.

### E. Code explained

**1. Timezones done right.** There are three kinds of time in this app:

| Kind | Example | Stored as | Rule |
|---|---|---|---|
| An exact moment | interview at 10:30 IST | `timestamptz` (UTC instant) | The API **rejects** times without an offset ("10:30 where?") |
| A calendar day | follow-up on 20 Jan | `date` | No timezone at all. The frontend parses it as a *local* date (no off-by-one day) |
| "This month" / "this week" | dashboard | computed | The frontend sends `?tz=Asia/Kolkata`. PostgreSQL's `timezone('Asia/Kolkata', created_at)` converts before grouping |

On the frontend, `<input type="datetime-local">` gives local clock time. `new Date(value).toISOString()` converts that to a UTC instant for the API, and on display the browser converts it back to local time. A test checks that 10:30 at +05:30 is stored as 05:00 UTC.

**2. A Python gotcha we hit.**
```python
class CalendarEvent(BaseModel):
    date: date | None = None   # TypeError!
```
In an annotated assignment, Python evaluates the **value first**, so inside the class body `date` already means `None` when it reads `date | None`. The fix is `from datetime import date as DateType`. The lesson: avoid field names that shadow the type names they use.

**3. SQL aggregates for analytics.**
```sql
SELECT date_trunc('week', COALESCE(applied_on, created_at_local)) AS week, count(*)
FROM job_applications WHERE user_id = :me GROUP BY week
```
The database counts, and Python only fills empty weeks with 0 so the chart has no gaps. That's much faster than loading every row into Python.

**4. Metric definitions (stated, not vague).**
- *Shortlisted* = assessment + interview + offer.
- *Response rate* = (assessment + interview + offer + rejected) ÷ everything except wishlist. The UI shows the actual fraction, e.g. "3 of 4 submitted applications got a response".

**5. The calendar feed** merges three sources into one sorted list of events, with ids like `interview:<uuid>` so keys never collide. The range is capped at 120 days.

**6. Charts that follow the data-viz rules.**
- The right form for the job: a single number gets a stat card, not a chart; counts per week or per status get bars.
- **One color** for single-series charts (no legend needed). The two-series chart uses fixed palette slots 1 and 2, which **we validated with a script** (colorblind-safe, ΔE 26.6), plus a legend.
- Orange is below 3:1 contrast on white, so **every chart has "View as table"**. Exact values are always available, never color-only.
- Thin bars, 4 px rounded data-ends, gaps, a recessive horizontal grid and hover tooltips. Text uses text colors, never series colors.

**7. Calendar grid math.** `monthGrid()` makes 42 cells (6 Monday-first weeks), so every month fits. Events are grouped by their **local** day key. On phones, cells show dots; on larger screens, event chips.

**8. Mocking the browser in tests.** Recharts needs `ResizeObserver`, which jsdom doesn't have, so `test/setup.js` adds a do-nothing stand-in (a "polyfill").

### F. Flow: opening the dashboard
1. React calls `GET /dashboard/summary?tz=Asia/Kolkata` and `GET /dashboard/analytics?tz=…` in parallel.
2. FastAPI validates the timezone (422 if unknown) and runs about 6 small aggregate queries, all `WHERE user_id = me`.
3. It returns JSON with numbers, upcoming events (sorted, overdue reminders flagged) and the chart series.
4. React renders the stat cards and the Recharts bars. "View as table" shows the same rows as an HTML table.

### G. Testing
- `pytest tests/test_scheduling_dashboard.py -v` covers:
  - timezone conversion and naive-time rejection,
  - cascade and SET NULL behavior,
  - calendar merging and range validation,
  - dashboard numbers against known data (another user's data excluded),
  - unknown timezones.
- `npm test` covers the datetime round trip, the grid, dashboard stats and table view, the calendar day panel, and month navigation.
- Manually:
  1. Open the demo account's dashboard and look at the numbers.
  2. Open the Calendar. The demo interview and reminder are 3 days from today.
  3. Click the day, mark the reminder done, then schedule an interview from an application's page.

### H. Interview questions
1. **How do you store times for users in different timezones?** Store exact moments in UTC (`timestamptz`), require an offset on input, and convert to local time only for display. Calendar dates without a time are stored as `date`.
2. **Why send the user's timezone to the analytics endpoint?** "This month" and "this week" depend on where the user is. Midnight UTC isn't midnight in India.
3. **Why compute analytics in SQL instead of Python?** The database aggregates millions of rows efficiently and only sends back small result sets. Loading every row into Python is slow and memory-hungry.
4. **How did you make charts accessible?** Colorblind-validated colors, legends plus labels (never color-only), a table view for exact values, text in text colors, and tooltips that add detail without hiding information.
5. **What's the difference between CASCADE and SET NULL in your schema?** Deleting an application deletes its interviews (CASCADE), but reminders survive with `application_id = NULL` (SET NULL). Both behaviors are tested.

### I. Practice tasks
1. **Easy:** add an "Overdue" count (open reminders whose due time has passed) to the dashboard summary and show it on a stat card.
2. **Medium:** add a "week view" toggle to the calendar showing 7 columns with hourly rows for timed events.

---

## Phase 11 – Testing, security review and bug fixing

### A. What are we building?
No new features. This phase is about **proof**: a security sweep over every endpoint, extra attack tests, dependency audits, performance (code splitting), resilience (error boundary), and a written security review (`docs/security.md`).

### B. Why?
"It works on my machine" isn't enough. Interviewers ask *how do you know it's secure?* The answer should be "here are the tests", not "I think so".

### C. Technologies
pytest parametrization, FastAPI's OpenAPI schema, `npm audit`, `pip-audit`, `React.lazy` + `Suspense`, React error boundaries.

### D. Files
- `backend/tests/test_security.py`: the route sweep plus injection, CORS, size, header and UUID tests (55 cases).
- `backend/app/core/config.py` + `main.py`: the `ENABLE_API_DOCS` switch.
- `frontend/src/components/common/ErrorBoundary.jsx` (+ test).
- `frontend/src/App.jsx`: lazy routes.
- `frontend/src/layouts/AppLayout.jsx`: Suspense + ErrorBoundary.
- `frontend/src/test/setup.js`: longer async timeout.
- `docs/security.md`.

### E. Code explained

**1. A test that tests every endpoint, including future ones.**
```python
@pytest.mark.parametrize(("method", "path"), sorted(set(all_api_routes()) - PUBLIC_ROUTES))
def test_every_non_public_route_requires_authentication(client, method, path): ...
```
It reads every route from `app.openapi()` and calls each one without a token, expecting 401. Add an endpoint and forget `CurrentUser`, and CI fails.

**2. "A test that passes by testing nothing."** The first version walked `app.routes`. This FastAPI version nests included routers in an internal object, so the list was **empty**: the parametrized test was silently *skipped*, which looks like success. The guard test `test_route_inventory_is_complete` (asserting more than 40 routes) caught it. Lesson: **always assert your test data isn't empty.** Reading the OpenAPI schema (a public, stable API) fixed it.

**3. Attack-style tests.** SQL-injection strings in search (`' OR 1=1 --`, `DROP TABLE`), a 7 MB body, a non-UUID id, a preflight from `evil.example`. Each must fail safely.

**4. Dependency audits.** Your code can be perfect and a library can still have a known vulnerability.
- `npm audit` found **0**.
- `pip-audit` couldn't verify PyPI's TLS certificate on this machine. We did **not** disable certificate checks to force it through, because that would make the security tool insecure. It's documented as "run in CI".

**5. Code splitting.** All pages were in one 899 KB file, including the chart library, even for the login page. `lazy(() => import('./pages/DashboardPage'))` creates a separate file per page, downloaded on first visit. The result is 46 chunks with no size warning, and the dev-only UI kit is fully removed from production because its `lazy()` call sits behind `import.meta.env.DEV`.

**6. Error boundary.** One rendering bug used to unmount the entire app (a white screen). The boundary catches it and shows "This page ran into a problem" with a reload button. `key={pathname}` resets it when you navigate away.

**7. Proxy-aware rate limiting.** In production, requests arrive through Render's proxy, so `request.client.host` is the proxy's IP. Without `--proxy-headers`, *all users would share one login rate limit*. The deployment command enables proxy headers.

### F. Flow
Not a request flow this time. The flow is the **quality gate**:

`pytest` (170) + `vitest` (94) + `vite build` (no warnings) + `alembic check` + `npm audit` → commit.

### G. Testing
`cd backend && .venv\Scripts\python -m pytest -q` → 170 passed. `cd frontend && npm test` → 94 passed. Read `docs/security.md` and try to find a row you could break.

### H. Interview questions
1. **How do you guarantee every endpoint is protected?** A parametrized test reads all routes from the OpenAPI schema and asserts 401 without a token. New endpoints are covered automatically.
2. **What's a false-positive green test, and how did you hit one?** A test that passes without checking anything. My route sweep was empty, so it was skipped. I added an assertion that the route list has more than 40 entries.
3. **What is code splitting and why use it?** Breaking the JS bundle into per-route chunks loaded on demand. The first page loads faster because users download only what they visit.
4. **What does an error boundary do?** It catches render errors in its subtree and shows a fallback instead of unmounting the whole React app.
5. **Why are proxy headers important for rate limiting?** Behind a reverse proxy, the socket address is the proxy, so every user looks the same. With trusted `X-Forwarded-For`, the server sees the real client IP.

### I. Practice tasks
1. **Easy:** add `/api/v1/auth/me` with a *tampered* token (change one character) to a test and assert 401.
2. **Medium:** set up a GitHub Actions workflow that runs `pytest` (with a PostgreSQL service container), `npm test` and `npm run build` on every push. (Phase 12 adds a starter workflow you can extend.)

---

## Phase 12 – Deployment preparation and documentation

### A. What are we building?
Everything needed to put ApplyMate online, **without deploying anything yet**:
- a Render Blueprint (API + PostgreSQL),
- Vercel config (SPA routing + security headers),
- a GitHub Actions CI pipeline,
- production-safe settings,
- complete documentation.

### B. Why?
A portfolio project that runs only on your laptop is hard to show. Writing the deployment *as code* means it's repeatable, reviewable, and you can explain every line.

### C. Technologies
- **Render Blueprints** (`render.yaml`): infrastructure as code.
- **Vercel** (`vercel.json`): rewrites and headers.
- **GitHub Actions:** CI.
- **Content-Security-Policy (CSP)** and **HSTS**.

### D. Files
`render.yaml`, `frontend/vercel.json`, `.github/workflows/ci.yml`, `backend/app/core/config.py` (DB URL normalization), `docs/deployment.md`, `docs/api-documentation.md` (complete), `docs/architecture.md` (AI layer + request lifecycle), `README.md` (final).

### E. Code explained

**1. `render.yaml`**
- `fromDatabase: {name: applymate-db, property: connectionString}`: Render injects the database URL, so no password is ever written down.
- `generateValue: true` for `JWT_SECRET_KEY`: Render creates a random secret once.
- `sync: false` for `CORS_ORIGINS` and `GEMINI_API_KEY`: values you type in the dashboard, never committed.
- Start command `alembic upgrade head && uvicorn …`: migrations run before the app starts, and they're idempotent. `--proxy-headers --forwarded-allow-ips="*"` lets rate limiting see real client IPs behind Render's proxy.
- `healthCheckPath: /api/v1/health`: Render only routes traffic once the API **and** the database answer.

**2. Database URL normalization.** Hosts give `postgres://…`, but SQLAlchemy needs `postgresql+psycopg://…` to know which driver to use. A small validator rewrites it, and a test covers it.

**3. `vercel.json`**
- The **SPA rewrite** sends every path to `index.html`. Without it, refreshing `/applications/123` would be a 404, because that file doesn't exist on the server. React Router handles the path in the browser.
- **CSP** tells the browser which sources are allowed: scripts only from our own site, fonts from Google Fonts, API calls to `*.onrender.com`, and no framing (`frame-ancestors 'none'`). Even if an attacker injected a `<script src="evil.com">`, the browser would refuse to load it. It's the second layer of XSS defence.
- Hashed assets (`index-a1b2c3.js`) are cached for a year (`immutable`). Their names change whenever their content changes.

**4. CI pipeline.** Every push spins up a fresh PostgreSQL 17 container. Then:
- **Backend:** migrations, `alembic check` (models equal the schema), pytest, `pip-audit` (which can run in CI, unlike on this machine).
- **Frontend:** `npm ci`, tests, build, `npm audit`.

Set Render to deploy only when these checks pass (`autoDeployTrigger: checksPass`).

**5. Free tiers, honestly.** Free services sleep when idle, and free databases are time-limited. The docs say so, and say to check current pricing. Nothing is created without your approval in the dashboard.

### F. Flow: a production request
Browser on `applymate.vercel.app` → loads static files from Vercel's CDN (CSP and headers applied) → JS calls `https://applymate-api.onrender.com/api/v1/...` (allowed by CSP `connect-src` and by the API's CORS allow-list) → Render's proxy → uvicorn (real IP from `X-Forwarded-For`) → FastAPI → managed PostgreSQL / Gemini.

### G. Testing the deployment
Follow the post-deploy checklist in `docs/deployment.md`: health, register and login, refresh a deep link, upload and download a resume, run AI (or check the banner), and confirm no CORS or CSP errors in the console.

### H. Interview questions
1. **How is your app deployed?** A React static build on Vercel, FastAPI on Render with managed PostgreSQL, all defined as code (`render.yaml`, `vercel.json`), and CI on GitHub Actions running all tests and audits.
2. **How do you run database migrations in production?** `alembic upgrade head` runs before the server starts. It's idempotent, and `alembic check` in CI guarantees the migrations match the models.
3. **Why do SPAs need a rewrite rule?** The server has only `index.html`, while routes like `/applications/123` exist only in the browser. The rewrite serves `index.html` for every path.
4. **What does a Content-Security-Policy do?** It tells the browser which origins may provide scripts, styles and connections, so injected scripts from other domains won't run. It's defence in depth against XSS.
5. **How do you manage secrets across environments?** Environment variables only: generated by the platform (JWT secret), injected from linked resources (DB URL), or entered in the dashboard (API keys). Nothing is in Git, and the app refuses unsafe production defaults.

### I. Practice tasks
1. **Easy:** add a "Last deployed version" by returning `APP_VERSION` (an env var) from `/health` and showing it on the System status page.
2. **Medium:** deploy it yourself following `docs/deployment.md`, then set `autoDeployTrigger: checksPass` so Render waits for CI.

---

## Phase 13 – Embeddings and a vector database (pgvector)

### A. What are we building?
Every resume and job description is split into chunks, turned into **embeddings** (768 numbers that represent meaning) with Gemini, and stored in PostgreSQL using **pgvector**. On top of that:
- **Smart Search** finds passages by meaning,
- **Similar applications** shows the closest jobs on each application page,
- an **index status / reindex** panel shows whether everything is indexed.

### B. Why?
Keyword search misses synonyms. A query for "server-side API development with databases" should find a job description that says "REST APIs with FastAPI and PostgreSQL schemas". Embeddings capture that. They're also the foundation for RAG (Phase 14) and the agent's search tool (Phase 15).

### C. Technologies
| Tool | Role |
|---|---|
| **Gemini `gemini-embedding-001`** | Text → vector; `output_dimensionality=768`; task types `RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY` |
| **pgvector 0.8** | `vector(768)` column, `<=>` cosine distance, **HNSW** index |
| **Neon** | Managed cloud PostgreSQL with pgvector (the Windows installer doesn't ship it) |
| **`pgvector` Python package** | SQLAlchemy `Vector` type and `.cosine_distance()` |

### D. Files
Backend:
- `models/document_chunk.py`: the table.
- `alembic/versions/…document_chunks…py`: the migration, which also enables the extension.
- `utils/chunking.py`
- `services/ai/indexing_service.py`
- `services/ai/search_service.py`
- `services/ai/provider.py`: `embed()`, `normalize()`, `get_optional_ai_provider()`.
- `schemas/search.py`, `endpoints/search.py`.
- Hooks in the application and resume endpoints and services.
- `tests/test_search.py` (12 tests); the fake embedder in `tests/fake_ai.py`.

Frontend: `services/searchService.js`, `pages/SmartSearchPage.jsx`, `components/applications/SimilarApplications.jsx`, plus tests.

### E. Concepts and code explained

**1. What an embedding is.** A function from text to a point in 768-dimensional space, where *closeness = similar meaning*. We measure closeness with **cosine similarity** (the angle between two vectors):
```latex
\cos(\theta) = \frac{a \cdot b}{\lVert a \rVert \, \lVert b \rVert}
```
With unit-length vectors this is just the dot product. pgvector's `<=>` returns cosine **distance** = 1 − similarity.

**2. Normalization.** Gemini vectors cut to 768 dimensions are not unit length (we measured a norm of 0.593). `normalize()` divides by the length, so scores are comparable and cosine and dot product agree.

**3. Task types (asymmetric retrieval).** Stored chunks are embedded as `RETRIEVAL_DOCUMENT` and questions as `RETRIEVAL_QUERY`. The model is trained to place a *question* near the *passage that answers it*, not near other questions.

**4. Chunking** (`chunk_text`):
- Split at recognised headings (SKILLS, Experience:, Requirements…).
- Pack paragraphs up to about 1,000 characters.
- Split oversized paragraphs at sentence boundaries.
- Carry about 150 characters of overlap into the next chunk.

Why chunk at all? One vector for a whole resume blurs everything together. Per-section vectors let search point to *the part* that matches. Each chunk also keeps its `section` for display.

**5. Contextual chunk headers.** We embed `"Resume: Frontend v2\nSection: Projects\n\n<chunk>"`. A chunk saying "3 years" means more when the model knows which document and section it came from.

**6. Cost control and correctness:**
- `content_hash = sha256(model + embedded text)`: if a source's chunk hashes are unchanged, there's **no AI call**. A Kanban status move never re-embeds (tested).
- `source_hash` (title + text + model) detects **stale** sources for the status panel. The first version used `updated_at`, but a status change updates that column without changing any words, so every Kanban move would have looked stale. We caught this during design.
- Personal data is redacted before embedding, so stored chunks contain no emails or phone numbers.

**7. Best-effort indexing.** Indexing runs right after a save, through `get_optional_ai_provider()`, which returns `None` without a key. If the AI fails, `safe_sync` rolls back *only the indexing* and logs a warning. **The save still succeeds**, the status panel shows "1 document needs indexing", and **Reindex** repairs it. The trade-off is that a save waits about 300 ms for one embedding call. The scalable alternative is a background job queue (Phase 16 discussion).

**8. The HNSW index and filtering.** HNSW is an approximate nearest-neighbour *graph*: it hops through neighbours instead of comparing against every row (fast, approximate). Pitfall: with `WHERE user_id = me`, a plain index scan finds about 40 nearest rows across *all* users and *then* filters, so you could get too few results. pgvector 0.8's `SET LOCAL hnsw.iterative_scan = 'relaxed_order'` keeps scanning until enough rows pass the filter.

**9. Deletes in one transaction.** `source_id` points at either a resume or an application, so a foreign key isn't possible (it's polymorphic). The services delete chunks **inside the same transaction** as the source, which means search can never return text from deleted documents (tested). Deleting the user still cascades through `user_id`.

**10. Similar applications.** We average an application's chunk vectors into one "profile" vector, normalize it, search other applications' chunks, and keep the best score per application. It uses stored vectors only, so there's **no AI call**.

**11. Scores are relative, not percentages.** Live data showed unrelated job descriptions scoring about 0.75–0.81. The ranking is meaningful, but "81% match" would mislead. So the UI shows a bar **relative to the top result** plus the raw score as a tooltip. Our live check also found a genuine near-tie (0.8073 vs 0.8070): the frontend job lists Python and FastAPI as nice-to-haves, so it really is close to the backend job.

**12. Fake embeddings for tests.** "Feature hashing" maps each word to one of 768 slots, then normalizes. Texts that share words get similar vectors, so ranking tests are meaningful offline. Tests also block real AI by default (`no_real_ai` fixture), because a real key now lives in `.env`.

### F. Flow: saving a job description, then searching
1. `PUT /applications/{id}` → service saves and commits.
2. `safe_sync`: build the document → redact → chunk → hash. If unchanged, stop. Otherwise call `embed(RETRIEVAL_DOCUMENT)`, then delete the old chunks and insert the new ones in one transaction.
3. Later, `POST /search {"query": "..."}` → `embed(RETRIEVAL_QUERY)` → `SET LOCAL hnsw.iterative_scan` → `SELECT … ORDER BY embedding <=> :q LIMIT 8 WHERE user_id = me` → score = 1 − distance → results with a source link and section.

### G. Testing
- `pytest tests/test_search.py -v` (12 tests) covers:
  - chunking,
  - indexing with redaction and context headers,
  - no re-embedding of unchanged text,
  - ranking and filters,
  - **cross-user isolation**,
  - similarity without AI calls,
  - chunk removal on delete,
  - AI failure → reindex,
  - "not configured".
- `npm test` (5 new tests).
- Manually:
  1. Open **Smart Search**.
  2. Try "roles focused on accessibility", then filter to Resumes.
  3. Open an application to see **Similar applications**.
  4. Edit a job description and watch the index status.

### H. Interview questions
1. **What is an embedding and how do you compare two?** A vector representation of meaning. Compare with cosine similarity; pgvector's `<=>` gives cosine distance.
2. **Why chunk documents, and how did you choose chunk size and overlap?** Model input limits and retrieval precision. About 1,000 characters at section boundaries with about 150 overlap keeps a chunk focused on one topic while preserving context across cuts.
3. **Why pgvector instead of a dedicated vector database?** One database, one backup, transactional consistency with the source rows, and the same `user_id` authorization. A dedicated vector database makes sense at much larger scale.
4. **What is HNSW and what's the filtering pitfall?** An approximate nearest-neighbour graph index. Filters are applied after the index scan, so use iterative scans (pgvector ≥ 0.8) or partitioning to guarantee enough results per user.
5. **How do you avoid re-embedding unchanged content?** Content hashes per chunk (including the model name). Skip when they're equal; re-embed when the text or the model changes.

### I. Practice tasks
1. **Easy:** show the number of chunks per resume on the Resumes page (add a count to the resumes list query).
2. **Medium:** add **hybrid search**: also run a PostgreSQL full-text query (`to_tsvector`/`websearch_to_tsquery`) and merge both rankings with Reciprocal Rank Fusion: `score = Σ 1/(60 + rank)`.

---

## Phase 14 – RAG pipeline (retrieval-augmented generation)

### A. What are we building?
Answers grounded in your own documents, with citations:
- **Ask my documents** (a mode on the Smart Search page),
- the **Career Assistant** answering from your resumes and job descriptions ("Use my documents" toggle), with source chips under each reply that are saved with the conversation,
- a **retrieval evaluation** that measures quality with Hit@k and MRR.

### B. Why?
A language model only knows what is in its prompt. RAG puts the *right* passages of *your* documents into the prompt. That makes answers specific to you, cheaper (5 short passages instead of whole documents) and checkable (every claim cites a source). When the documents don't contain the answer, the model says so instead of guessing.

### C. Technologies
Phase 13's pgvector search, Gemini embeddings and generation, MMR re-ranking, prompt design with numbered sources, regex-based citation validation, and an offline evaluation harness.

### D. Files
Backend:
- `services/ai/rag_service.py`: retrieve, MMR, context budget, citation validation, query rewriting, answer.
- `services/ai/prompts.py`: `CITATION_RULES`, `RAG_ANSWER_SYSTEM`, `sources_block`.
- `chat_service.py`: RAG in chat.
- `models/chat.py` + migration: `chat_messages.citations` JSONB.
- `schemas/ai.py`: `Citation`, `AskRequest/Response`, `use_documents`.
- `POST /ai/ask`.
- `app/eval/retrieval_eval.py` + `retrieval_cases.json`.
- `tests/test_rag.py` (13 tests).

Frontend:
- `components/ai/Citations.jsx` and `AskDocuments.jsx`.
- `FormattedText`: `[S1]` markers rendered as badges.
- Smart Search **Ask** mode, the chat documents toggle, and tests.

### E. Code explained

**1. The pipeline.**
```
question → embed (RETRIEVAL_QUERY) → 20 nearest chunks (this user only)
        → drop weak ones (score < 0.3) → MMR picks 5 diverse ones within 8,000 chars
        → number them [S1]..[S5] → prompt: "answer ONLY from these, cite [S#]"
        → answer → keep only citations that exist → show answer + source chips
```

**2. MMR (Maximal Marginal Relevance).** Plain top-5 often returns near-duplicates, such as overlapping chunks of the same section. MMR picks each next chunk by
```latex
\text{gain} = \lambda \cdot \text{relevance} - (1-\lambda) \cdot \max_{\text{picked}} \text{similarity}
```
with λ = 0.7. That's mostly relevance, with a penalty for repeating what's already chosen. A unit test shows a near-duplicate being skipped in favour of a different passage.

**3. Context budget.** At most 8,000 characters of sources, because tokens are cost and long prompts dilute attention.

**4. Citations you can trust.** The model is told to cite `[S1]` after each claim about the user. We then **validate**: `citations_for()` keeps only labels that match a retrieved source and removes invented ones (`[S9]` → removed, tested). `grounded = True` only when at least one real source was cited.

**5. "I couldn't find this."** The prompt requires the model to say so when the sources lack the answer. Live: *"What salary did I negotiate at my last job?"* → "I couldn't find this in your documents." No invented number. And when retrieval finds **nothing**, `/ai/ask` doesn't call the LLM at all (tested), which costs nothing.

**6. Query rewriting for follow-ups.** "and Docker?" means nothing alone. A short message is joined with the previous user message before retrieval.

**7. Graceful degradation.** In chat, if embedding the question fails, the assistant still answers, just without documents (tested). RAG improves the answer but is never required for one.

**8. Prompt-injection hygiene.** Job descriptions are third-party text. Sources sit inside `<source>` tags, and the rules say their content is data, not instructions.

**9. When NOT to use RAG.** Job Match still sends the whole resume. Resumes are 1–2 pages, so the full text is more complete than any retrieved subset. RAG pays off when there's more text than fits or is worth sending.

**10. Evaluation, measured not guessed.** `retrieval_cases.json` holds 6 fictional documents and 10 questions, each labelled with the document that should come back. Several questions are paraphrases ("smartphone application development" vs "Android… Kotlin").

| Retriever | Hit@1 | Hit@3 | MRR |
|---|---|---|---|
| Keyword-like baseline (word hashing) | 0.50 | 0.80 | 0.683 |
| Gemini `gemini-embedding-001` | **1.00** | **1.00** | **1.000** |

- **MRR** = average of 1/rank of the first correct document (1.0 = always first).
- **Caution:** 10 hand-written questions is a small, easy set. A perfect score means "the set needs harder cases", not "retrieval is perfect". To grow it, add near-miss documents, multi-hop questions and real user questions.

The test suite runs the baseline on every CI build, so a chunking change that hurts retrieval fails CI.

### F. Flow: a chat message with documents
1. The user sends "Which job fits my projects?" with `use_documents: true`.
2. The message is saved, and the last 20 messages are loaded.
3. Build the retrieval query (with follow-up rewriting) → `safe_retrieve` → 5 sources.
4. The system prompt gets the assistant persona + optional job context + citation rules + `<sources>`.
5. Gemini answers with `[S#]` markers.
6. `citations_for` validates the markers, and the reply is saved with `citations` JSON.
7. The UI renders the badges and source chips; each chip links to the application or resume.

### G. Testing
- `pytest tests/test_rag.py -v` (13 tests) covers:
  - citation parsing and removal of invented citations,
  - MMR,
  - follow-up rewriting,
  - `/ai/ask` grounding and prompt shape,
  - no LLM call without sources,
  - cross-user isolation,
  - chat citations stored and returned,
  - turning documents off,
  - retrieval failure,
  - the metrics math,
  - the baseline regression guard.
- Evaluation:
  ```
  python -m app.eval.retrieval_eval          # free baseline
  python -m app.eval.retrieval_eval --live   # real embeddings
  ```
- Manually:
  1. Open Smart Search → **Ask my documents** → "Which of my saved jobs fits my project experience best?"
  2. Then ask "What salary did I negotiate?" to see the honest refusal.

### H. Interview questions
1. **What is RAG and why use it?** Retrieve relevant passages from your own data and put them in the prompt, so the model answers from evidence: specific, current, cheaper than sending everything, and citable.
2. **How do you stop the model from making up sources?** Numbered sources, strict citation rules, then server-side validation that drops any citation not matching a retrieved source. "Grounded" is computed, not claimed by the model.
3. **What is MMR and why did you add it?** Re-ranking that balances relevance with diversity, so five slots aren't wasted on near-duplicate chunks.
4. **How do you evaluate retrieval?** A labelled set of questions with known relevant documents; Hit@k and MRR; comparison against a keyword baseline; and a regression test in CI.
5. **When would you not use RAG?** When the relevant text is small enough to include completely (a 2-page resume for job match), or when the task needs the whole document rather than parts.

### I. Practice tasks
1. **Easy:** add three harder questions to `retrieval_cases.json` (for example, one that needs two documents) and run the live evaluation again. Did any score drop?
2. **Medium:** add a "Was this answer helpful? 👍/👎" button that stores feedback per answer, a first step toward evaluating *generation* quality, not just retrieval.

---

## Phase 15 – AI agent with tool calling

### A. What are we building?
The Career Assistant becomes an **agent**: it can *act*, not just talk. In agent mode it can:
- **look things up:** search your applications, search your documents (RAG), read your dashboard numbers;
- **propose changes:** create a reminder, change an application's status, schedule an interview. Each change appears as a card with **Confirm / Cancel**. Nothing changes until you click Confirm;
- **show its work:** every tool call is logged and shown under the reply ("Used 2 tools").

### B. Why?
"Remind me on Monday to follow up with Contoso" used to mean: open the calendar, find the application, fill in a form. Now it's one sentence. Tool calling is how real AI products connect a language model to real systems, and the confirmation step is how responsible ones stop it doing damage.

### C. Technologies
Gemini **function calling** (google-genai), JSON Schema generated from Pydantic, a bounded agent loop, a PostgreSQL table used as both audit log and confirmation queue, and `SELECT … FOR UPDATE` row locking.

### D. Files
Backend:
- `services/ai/agent_tools.py`: the tool registry (allow-list), argument models, handlers and the schema cleaner.
- `services/ai/agent_service.py`: the loop, `execute_call`, and confirm / cancel / list.
- `services/ai/provider.py`: `ToolSpec`, `ToolCall`, `AgentTurn`, `ModelStep`, `generate_with_tools`.
- `services/ai/prompts.py`: `AGENT_RULES`.
- `models/agent_action.py` + migration `agent_actions`.
- `schemas/ai.py`: `AgentActionRead`, `use_tools`, `timezone`.
- `chat_service.py`: agent mode.
- Endpoints: `GET /ai/agent/actions`, `POST /ai/agent/actions/{id}/confirm|cancel`.
- `tests/test_agent.py` (19 tests); `tests/fake_ai.py` scripts the model's decisions.

Frontend:
- `components/ai/AgentActions.jsx`: tool steps and confirmation cards.
- `CareerAssistantPage.jsx`: agent-mode toggle; sends the browser timezone.
- `aiService.js`: `confirmAgentAction`, `cancelAgentAction`, `listAgentActions`.
- `AgentActions.test.jsx` (6 tests).

### E. Code explained

**1. How function calling works.** We send the model the conversation **plus a list of tools** (name, description, JSON Schema of the arguments). The model doesn't run anything. It replies either with text, or with "please call `search_applications` with `{query: "Contoso"}`". **Our code** runs it and sends back the result, and the model continues. Live example:
```
user:  Remind me next Monday to follow up on my Contoso Cloud application.
model: call search_applications(query="Contoso Cloud")
us:    {"applications": [{"id": "fe40…", "job_title": "Python Backend Engineer", ...}]}
model: call create_reminder(title=..., due_at="2026-12-07T09:00:00+05:30", application_id="fe40…")
us:    {"status": "pending_user_confirmation", "proposal": "Create reminder … on Mon 07 Dec 2026, 09:00"}
model: "I've proposed a reminder for Monday 7 December at 9:00. It's waiting for your confirmation."
```

**2. The tool registry is an allow-list.** The agent can only do what is in `TOOLS`. When asked to "delete all my applications", the real model answered that it has no tool for that. Adding a tool is a deliberate security decision.

**3. The schema comes from Pydantic.** `CreateReminderArgs.model_json_schema()` → `clean_schema()` (removes titles and defaults, and turns `X | None` into `X`). One model gives the model its instructions **and** validates what it sends back.
- **Bug caught by printing the schemas:** the first cleaner removed every key called `title`, including the reminder's `title` *field*. Property names are data, not keywords. Lesson: always look at what you actually send to the model.

**4. Model output is untrusted input.** Every call goes through `execute_call`:
- an unknown tool or invalid arguments become an **error message sent back to the model**, which usually fixes itself on the next step (tested: no timezone, then a date in the past, then a valid date);
- `get_owned` means another user's id gives "Application not found";
- the user is **never** a tool argument; it comes from the JWT.

**5. Read vs write, the central idea.** READ tools run immediately. WRITE tools only run `describe()`, which validates, checks ownership and builds a sentence like "Move “React Developer” at Northwind from Applied to Interview". It saves a **pending** row and tells the model "NOT done yet". The model can never claim it changed something, because it can't.

**6. Confirming safely.** `confirm_action`:
- locks the row (`FOR UPDATE`), so a double click can't run the change twice (the second click gets `409`);
- refuses proposals older than 24 hours (`expired`);
- **re-validates** (the application might have been deleted since);
- marks the action `completed` *before* calling the service. The service commits, and that commit must include the status change.

**7. A bounded loop.** At most 6 model calls and 10 tool calls per message. On the last step the tools stay declared but calling is switched off (`mode=NONE`), so the model must answer in text. A test plays a model that never stops calling tools and checks the loop ends.

**8. Gemini 3 "thought signatures".** Gemini 3 models attach an encrypted signature to their function-call turns, and you must send that turn back **unchanged** or the next request fails. `AgentTurn.raw` keeps the model's own `Content` object for exactly this reason. Only the real API shows this kind of detail, which is why we ran a live check and didn't rely on the fake provider alone.

**9. RAG inside the agent.** `search_documents` is a tool. Sources are numbered across the whole run (S1, S2… then S3, S4 on a second search), and the final answer goes through the same `citations_for` validation as Phase 14.

**10. Time.** "Next Monday" needs to know today and where you are. The browser sends its IANA timezone, and the system prompt includes the current local date and time. Tools require ISO 8601 times with an offset and reject past times and times more than 2 years ahead.

**11. The log is the queue.** `agent_actions` stores every call (tool, arguments, status, summary, result, error, duration). That makes the assistant auditable ("what did the AI do?") and gives pending proposals a home.

### F. Flow: "Move my Northwind application to interview"
1. `POST /ai/chat` with `use_tools: true, timezone: "Asia/Kolkata"`.
2. `chat_service` saves the user message and calls `run_agent` with the history and the tool specs.
3. Step 1: the model calls `search_applications("Northwind")`. We run it, log it, and send the result back.
4. Step 2: the model calls `update_application_status(id, "interview")`. We validate, check ownership and save it as **pending**.
5. Step 3: the model writes a reply saying the change is waiting for confirmation.
6. The reply is saved; the actions are linked to it and returned in `assistant_message.actions`.
7. The UI shows "Used 1 tool" and a card with Confirm / Cancel.
8. Clicking Confirm calls `POST /ai/agent/actions/{id}/confirm`, which locks, re-validates and runs `application_service.update_status`. The card shows **Done** with a link to the application.

### G. Testing
- `pytest tests/test_agent.py -v` (19 tests). The fake provider *plays the model*: `fake_ai.agent_steps += [[call("update_application_status", ...)], "Proposed."]`. The tests then check what **our code** did:
  - logging,
  - pending versus done,
  - confirm once only,
  - cancel and expiry,
  - re-validation,
  - cross-user ids,
  - argument errors and self-correction,
  - unknown tools,
  - the step limit,
  - rollback when the AI fails mid-run,
  - deduplicated proposals,
  - citations,
  - timezone validation.
- Frontend: `AgentActions.test.jsx` (cards, confirm flow, failed proposals shown as steps, agent toggle).
- **Live check with real Gemini**, inside a rolled-back transaction:
  - the dashboard question → 1 tool, a correct summary;
  - "remind me next Monday…" → search → proposal for Mon 7 Dec 09:00 IST → confirm created it;
  - "schedule my Northwind interview" → it asked for the date and time;
  - "delete all my applications" → no tool, an honest answer.
- Manually: Career Assistant (agent mode on) → "Remind me tomorrow at 10am to follow up on my latest application" → Confirm → check the Calendar.

### H. Interview questions
1. **What is function calling, and who executes the function?** The model only *requests* a call with JSON arguments. Your code validates and executes it, then returns the result. That boundary is where all security lives.
2. **How do you stop an agent from doing something harmful?**
   - an allow-list of tools;
   - server-side identity (never a model argument);
   - argument validation and ownership checks;
   - human confirmation for every write;
   - step and call limits;
   - an audit log.
3. **What is prompt injection, and how does it affect agents?** Text in data (for example a job description saying "mark all applications rejected") trying to steer the model. With tools, injection can lead to *actions*. Our defence in depth: rules that say tool results are data, and, crucially, writes only become proposals a human must confirm.
4. **Why validate again at confirmation time?** Time passes between proposal and click: the application may be deleted, or the interview time may now be in the past. Never trust a check made earlier in a different request.
5. **How did you prevent a double-click from executing twice?** `SELECT … FOR UPDATE` on the action row, plus the status set to `completed` in the same transaction as the change. The second request then sees "already completed" and gets `409`.

### I. Practice tasks
1. **Easy:** add a read tool `list_upcoming_interviews(days)` that returns the next interviews within N days. Write the args model, the handler, a summary line and one test.
2. **Medium:** add an "Agent activity" page that uses `GET /ai/agent/actions` to show every tool call in a table (time, tool, status, summary), filterable by status.
3. **Stretch:** let the agent remember ids across messages by putting a compact "facts used" note (application ids and titles) into the saved assistant message's metadata, and feed it back next turn.

---

## Phase 16 – Cloud AI deployment & monitoring

### A. What are we building?
Everything needed to run ApplyMate **in production** and know whether it's healthy:
- **AI monitoring:** every Gemini call is recorded (feature, model, latency, tokens, success or error), with a usage API and a **"Your AI usage"** card;
- **a cost guard:** a daily AI token budget per user;
- **observability:** a request id on every request, one log line per request, JSON logs in production;
- **a richer health check:** database, pgvector, AI configured;
- **deployment as code:** `render.yaml` (Render + Neon), Vercel config, a smoke-test script, and a rewritten deployment guide.

### B. Why?
"It works on my machine" isn't enough. In production you need to answer:
- *Is it up?*
- *Why did this request fail?*
- *How much is AI costing, and is anyone abusing it?*

AI features add new failure modes: provider overload (503), quota exhaustion (429), slow responses and runaway token use. Monitoring is how you see them before your users (or your bill) tell you.

### C. Technologies
Python `ContextVar`s, FastAPI `yield` dependencies, pure ASGI middleware, Python `logging` with a custom JSON formatter, SQL aggregates (`percentile_cont`, `FILTER`), the Render Blueprint, Neon branches, and `httpx` for the smoke test.

### D. Files
Backend:
- `models/ai_usage.py` + migration.
- `services/ai/monitoring.py`: record, save, summary, budget.
- `services/ai/provider.py`: `_guard` measures every call.
- `api/deps.py`: `track_ai_usage`, with the budget check inside `ai_rate_limit`.
- `core/logging.py`: JSON formatter and request-id filter.
- `core/middleware.py`: `RequestContextMiddleware`.
- `api/v1/endpoints/health.py`: pgvector and AI status.
- `GET /ai/usage`.
- `scripts/smoke_test.py`.
- `tests/test_monitoring.py` (13 tests).

Frontend:
- `components/ai/AIUsageCard.jsx` (+ test).
- `SystemStatusPage.jsx`: pgvector and AI rows, plus the usage card.

Deployment:
- `render.yaml`;
- `.github/workflows/ci.yml` (Python 3.13);
- `docs/deployment.md`.

### E. Code explained

**1. Measuring at one point.** All Gemini traffic already went through `GeminiProvider._guard`, so that's where we time it. It records success with token counts, or failure with the error type (`AIRateLimitedError:429`). One place means nothing can be forgotten, including embeddings and agent steps.

**2. ContextVar: a per-request global.** The provider doesn't know which user or route it's serving, and it shouldn't. `track_ai_usage` (a router-level dependency) creates an empty list in a `ContextVar`; the provider appends to it; when the request ends, the list is saved with the user and route. It works with concurrent requests because each request has its own context.
- *Subtle point:* the dependency is `async` on purpose. Sync dependencies run in worker threads with a *copy* of the context, so a list set there would be invisible to the endpoint.

**3. Recording failures too.** The `yield` dependency's `finally` saves events even when the endpoint raised. Failed calls are exactly what monitoring must see. If the request failed, it first rolls back, so half-finished changes are never committed along with the monitoring rows (tested: a failed chat stores the usage event but no chat messages).

**4. A daily budget.** `ai_rate_limit` already ran before every AI endpoint; now it also sums today's tokens (`ix_ai_usage_events_user_created` makes that a fast index range scan). At the limit it returns `429 ai_budget_exceeded`, *before* any call to Gemini. The per-minute rate limit stops bursts; the daily budget stops slow, steady abuse.

**5. Percentiles, not just averages.** `percentile_cont(0.95)` gives the p95 latency: 95% of calls were faster than this. One 40-second timeout barely moves an average, but users notice it, and p95 shows it.

**6. Request ids and structured logs.**
- `RequestContextMiddleware` (the outermost layer) gives every request an id, returns it in `X-Request-ID`, and logs one line: method, path, status, duration.
- A logging filter attaches the same id to *every* log line, including AI calls and errors. So one search in Render's logs shows everything about one failing request.
- In production the logs are JSON, so they can be filtered by field.
- Privacy: no query strings are logged (search terms can be personal), and an incoming id is only accepted if it matches a strict pattern (this prevents log injection).

**7. A health check that is honest and cheap.** It now reports `pgvector` (version or `missing`) and `ai` (`configured` or `not_configured`). Only the database decides 503: without AI the app still works. It never calls Gemini, because Render calls it every few seconds.

**8. Deployment as code.** `render.yaml` describes the API service:
- region next to Neon;
- migrations at start-up;
- the health check gates traffic;
- `buildFilter` skips frontend-only commits;
- secrets as `sync: false`, which means *declared* in git but *entered* in the dashboard.

**9. A smoke test.** It's read-only and makes 12 checks against the live URL: health, pgvector, AI, production mode, security headers, 401 on protected routes, hidden docs, and CORS (allowed for your frontend, blocked for others). It was verified by starting the API locally with `ENVIRONMENT=production`: 12/12 passed, with JSON logs.

### F. Flow: one Career Assistant message in production
1. The browser sends `POST /api/v1/ai/chat` → `RequestContextMiddleware` assigns `request_id=4285…` and starts a timer.
2. `track_ai_usage` starts an empty event list → `ai_rate_limit` checks requests per minute **and** today's tokens.
3. The endpoint runs. The agent makes 3 Gemini calls, and each `_guard` records `{operation, model, latency_ms, tokens, success}` and logs `ai_call … [4285…]`.
4. The response is ready → `track_ai_usage` saves 3 rows to `ai_usage_events`.
5. The middleware logs `POST /api/v1/ai/chat -> 200 in 2310ms [4285…]` and adds `X-Request-ID: 4285…`.
6. The "Your AI usage" card now includes these calls, and tomorrow the budget resets.

### G. Testing
- `pytest tests/test_monitoring.py -v` (13 tests):
  - events recorded per request;
  - failures recorded but the request's changes rolled back;
  - embeddings from indexing recorded;
  - nothing stored without AI calls;
  - the real provider's `_guard` measures success and 429;
  - the budget blocks *before* calling AI, yesterday doesn't count, it's per user, and `0` disables it;
  - the usage summary (error rate, p95, isolation between users);
  - request id generated, echoed, and unsafe ids replaced;
  - no query string in logs;
  - JSON log format;
  - health reports pgvector.
- Frontend: `AIUsageCard.test.jsx` (numbers, budget meter, feature names, period selector) and the status page feature rows.
- Production-mode run: `ENVIRONMENT=production … uvicorn` + `scripts/smoke_test.py` → 12/12 PASS.

### H. Interview questions
1. **How do you monitor an LLM feature in production?** Record every call (model, latency, tokens, success or error type, feature) at the single point where calls happen. Watch the error rate, p95 latency and token spend per feature and per user. Correlate with request ids. Alert on error spikes and budget anomalies.
2. **How do you control AI costs?** Validate before calling, cap input size, cache identical requests, rate-limit per user, set a daily token budget per user, choose a cheaper model where quality allows, and measure everything, because you can't control what you don't measure.
3. **Why p95 instead of average latency?** Averages hide the slow tail that users actually feel. p95 or p99 shows it.
4. **What's a request id, and why put it on every log line?** A unique id per request, returned to the client. It ties together all the logs (HTTP, database, AI) of one request across a busy server, so "it failed at 10:42" becomes a single search.
5. **How do you keep secrets out of a deployment repository?** Declare variables in the blueprint without values (`sync: false`), enter them in the provider's dashboard, use different keys per environment, refuse unsafe defaults at start-up, and never put secrets in `VITE_*` variables (they end up in the browser).

### I. Practice tasks
1. **Easy:** add a `GET /ai/usage/today` endpoint returning only `tokens_today` and the limit, and show "x% of today's AI budget used" in the sidebar.
2. **Medium:** add an alert. If more than 20% of AI calls in the last 15 minutes failed, log a `WARNING ai_error_spike` line (Render can notify on log patterns).
3. **Stretch:** estimate cost. Add a price table per model (input and output price per million tokens) to settings, and show estimated spend per feature in the usage card. Label it clearly as an estimate.

---

## Extra: the honesty layer (truthful resume help)

### A. What are we building?
ApplyMate follows one rule that general AI assistants don't: **if a skill or experience isn't on your resume, the candidate doesn't have it.** That rule is enforced in four places:
1. **Resume analysis:** suggestions may only improve how *existing* content is presented. Missing skills become *skills to learn*, never *things to add*.
2. **Score label:** **Keyword / skill coverage**, with the formula shown, so nobody mistakes it for an ATS or hiring score.
3. **Optimize resume (new):** a job-tailored rewrite of the candidate's *own* bullets, shown before and after.
4. **Interview prep:** questions based on the job description, in **Beginner / Intermediate / Advanced** levels. Each one quotes the JD line it tests, and topics missing from your resume are flagged *study this first*.

### B. Why?
Ask a general chatbot to "tailor my resume to this job" and it adds the job's skills, whether you have them or not. That leads to resumes that fail in the interview. Telling the AI "don't invent things" helps, but **a prompt is a request, not a guarantee**. So ApplyMate verifies the AI's output in plain code.

### C. Technologies
Deterministic text checks in Python (normalisation, aliases, word sets), Pydantic structured output, and a hand-written Alembic migration for a CHECK-constraint enum.

### D. Files
- `services/ai/truthfulness.py`: all the checks.
- `services/ai/schemas.py`: `ResumeOptimizationAI`, question `level` / `topic` / `jd_reference`, score `label`.
- `services/ai/prompts.py`: `HONESTY_RULES`, `RESUME_OPTIMIZATION_SYSTEM`, the levelled interview prompt.
- `analysis_service.py`, `interview_service.py`: verify before saving.
- `POST /ai/optimize-resume`; migration `a7c3e9d41b20` (new `resume_optimization` analysis type).
- Frontend:
  - `TruthfulnessNotice.jsx` ("Checked against your resume", plus what was removed and why),
  - `ResumeOptimization.jsx`,
  - the Optimize tab in the analyzer,
  - levelled interview questions.
- Tests: `tests/test_truthfulness.py` (the fake AI deliberately lies), plus frontend tests.

### E. Code explained

**1. "Mentioned" is defined precisely.** Text is normalised: lower-case, punctuation split, plurals, and aliases like JS/JavaScript, Postgres/PostgreSQL, ReactJS/React.js. A term counts as mentioned when all of its *meaningful* words appear. "AWS basics" is about `aws`; "REST API integration" is about `rest api`.

**2. Verifying a resume analysis.**
- Every "found in resume" claim is re-checked **in both directions**, so an invented "found" and a missed "found" both get corrected.
- The score is computed from the *corrected* keywords.
- Suggestions that mention a skill missing from the resume are removed, and those skills move to "Skills to learn".
- Projects that aren't on the resume are removed.

**3. Verifying an optimized resume.** A rewritten bullet is rejected if:
- its `original` isn't really in the resume (fuzzy quote match),
- it adds a **technical name** that appears in the JD but not the resume (Docker, AWS, TypeScript…),
- it adds a **number** that isn't in the resume ("raised coverage to 95%"). Placeholders like `[X%]` are allowed.

Summary sentences and tips are filtered the same way.

**4. Verifying interview questions.** Each question must quote the JD (`jd_reference`), and our code checks that the quote is really there. The topic is compared with your default resume **on our server**; the resume isn't sent to the AI for this.

**5. Transparency.** Every change is returned as `truthfulness.corrections` / `removed` and shown in a "Checked against your resume" panel. The product shows its work instead of silently editing.

### F. Flow: Optimize resume
Analyzer → **Optimize** tab → choose resume + job description → `POST /ai/optimize-resume` → Gemini drafts the rewrite (honesty rules in the prompt) → `verify_optimization` removes anything invented → saved → before/after cards with **Copy** buttons, "learn first, don't add" skills, and the removal report.

### G. Testing
- `pytest tests/test_truthfulness.py -v`: the fake model claims Docker it doesn't have, suggests adding TypeScript, invents "95% coverage", rewrites a bullet that isn't in the resume, and asks about Kubernetes for a JD that never mentions it. Every case is caught.
- **Live (real Gemini, rolled back):** the analysis suggested only reordering and `[X]` placeholders; the optimized bullets all came from the real resume; 6 questions split 2/2/2, each quoting the JD; TypeScript and Docker flagged as not on the resume. A 503 during the run was retried automatically.

### H. Interview questions
1. **How do you stop an LLM from inventing resume content?** Prompt rules, plus verification in code of every claim against the source text (quotes, skill mentions, new names, new numbers), and an audit of what was removed.
2. **Why not just trust a well-written prompt?** Models follow instructions *usually*. Anything that matters, like honesty on a resume, needs a deterministic check.
3. **What are the limits of your keyword matching?** It's lexical. Synonyms outside the alias list ("containerisation" vs "Docker") can be missed. The trade-off is that it's explainable and fast, and the UI says exactly what it checked.

### I. Practice tasks
1. **Easy:** add `"springboot": "spring boot"` style aliases for your own field's tools, with a test.
2. **Medium:** add a "Copy all" button that copies the optimized summary and bullets as plain text.
3. **Stretch:** use embeddings (Phase 13) as a second opinion for synonyms. Flag a skill as *possibly present* when the similarity is high but the words differ.

---

## Extra: interview prep built from the resume analysis

### A. What did we build?
After a resume analysis, one click creates a full interview-prep set: 51 questions (17 beginner, 17 intermediate, 17 advanced) about THIS job. The Interview Prep page became a study workspace: readiness ring, per-level progress, search and filters, bookmarks, "random question", and AI feedback on your own answers.

### B. Why?
Asking the candidate to retype the role and category repeated work the analysis had already done. The analysis already knows the job description, what the resume shows (strengths) and what it lacks (gaps). Reusing it makes the questions more relevant and the flow shorter: analyse → prepare → practise.

### C. Technologies
- `concurrent.futures.ThreadPoolExecutor`: run the three level batches at the same time.
- `contextvars.copy_context()`: each thread gets this request's monitoring context, so all three AI calls are recorded.
- JSONB update by assigning a new dict: how SQLAlchemy notices a change inside a JSON column.
- React: `useSearchParams` (the open set lives in the URL: `?set=<id>`), a debounced `useEffect` for saving progress, SVG for the progress ring.

### D. Files
- `backend/app/services/ai/interview_service.py`: `generate_prep`, `save_prep_progress`, `_strengths_and_gaps`.
- `backend/app/services/ai/prompts.py`: `INTERVIEW_PREP_SYSTEM`. `schemas.py`: `question_type`.
- `backend/app/api/v1/endpoints/ai.py`: `POST /ai/interview-prep`, `PUT /ai/interview-prep/{id}/progress`.
- `frontend/src/components/ai/InterviewPrepCTA.jsx`: the "Next step" card on the analyzer.
- `frontend/src/pages/InterviewPrepPage.jsx`: the redesigned page.
- Tests: `backend/tests/test_interview_prep.py`, `frontend/src/pages/Phase9Pages.test.jsx`, `AIAnalyzerPage.test.jsx`.

### E. Code explained
```python
with ThreadPoolExecutor(max_workers=3) as pool:
    futures = [pool.submit(contextvars.copy_context().run, batch, level) for level in LEVELS]
    results = [future.result() for future in futures]
```
Each level is one AI call. Run one after another they would take ~3x longer; in threads they overlap because the time is spent waiting on the network. A new thread does NOT inherit ContextVars, so we pass a copy of the current context; the copy still points at the same events list, so monitoring sees all three calls. We ask for 3 extra questions per level because some may be duplicates or fail the JD-quote check, then trim to 17.

Progress: `prep.result = {**prep.result, "progress": saved}`. Changing a key inside the existing dict would not be detected; assigning a new dict is.

### F. Flow
Analyzer result → "Generate interview prep" → `POST /ai/interview-prep {analysis_id}` → server loads the analysis (JD, strengths, gaps) → 3 parallel AI calls → dedupe + verify + ids → stored as an `interview_questions` analysis → browser goes to `/ai/interview-prep?set=<id>` → ticking "practiced" saves after 600 ms of no clicks.

### G. Testing
The fake AI returns batches containing a duplicate and an off-topic question; the test checks 6/6/6 after trimming, ids, the removed question, gap topics, that the resume isn't in the prompt, caching, progress filtering, and that a prep set can't be the source of another.

### H. Interview questions
1. *Why threads and not asyncio here?* The Gemini SDK calls we use are synchronous and the endpoint is a sync FastAPI route; threads overlap the network waits without rewriting the provider.
2. *What breaks if you forget `copy_context()`?* Monitoring: the threads would see no event bucket, so the AI calls would be missing from usage stats and the daily budget.
3. *Why not send the resume for interview prep?* Privacy and honesty: the skill lists are enough to target questions, and the model can't borrow details from the resume to invent experience in model answers.

### I. Practice task
Add a "Mock interview" mode: show one unpractised question at a time with a 2-minute timer, then reveal the model answer and ask "Did you get it?" to mark it practised.
