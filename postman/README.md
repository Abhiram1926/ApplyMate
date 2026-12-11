# ApplyMate API in Postman

| File | What it is |
|---|---|
| `ApplyMate.postman_collection.json` | The collection: a scripted **Quick start** flow + every endpoint (87), grouped by area |
| `ApplyMate.local.postman_environment.json` | Environment with `baseUrl = http://localhost:8000/api/v1` (Docker or `uvicorn`) |

## Use it

1. Start the API: `docker compose up` (or `uvicorn app.main:app` in `backend/`).
2. Postman → **Import** → select both files → pick the environment *ApplyMate local* (top right).
3. Open the folder **Quick start (run me)** → **Run** (Collection Runner) → **Run ApplyMate API**.

All 14 steps should be green:

| # | Request | Test |
|---|---|---|
| 1 | `GET /health` | 200, `{status: "ok"}` (the public health check shows nothing else) |
| 2 | `POST /auth/register` | 201, a fresh `postman.<time>@example.com` account every run |
| 3 | `POST /auth/login` | 200, the token is stored in `{{accessToken}}` |
| 4 | `GET /auth/me` | 200, it's the account we created |
| 5 | `GET /auth/me` **without** a token | 401, protected endpoints refuse anonymous calls |
| 6 | `POST /applications` | 201, the company "Postman Labs" is created from its name; ids are stored |
| 7 | `GET /applications` | 200, the new application is in the list |
| 8 | `PATCH /applications/{{applicationId}}/status` | 200, status is now `interview` |
| 9 | `GET /companies/{{companyId}}` | 200, the company page lists the application |
| 10 | `DELETE /companies/{{companyId}}` | 409, a company with applications can't be deleted |
| 11 | `GET /dashboard/summary` | 200, counts the application |
| 12–14 | delete the application, the company and the account | 204, nothing is left behind |

The other folders (Authentication, Applications, Companies, Resumes, AI, Interviews, Reminders, Calendar,
Dashboard, Semantic search) contain every endpoint with an example body. They all use the collection's
Bearer auth (`{{accessToken}}`), so run step 3 first. Ids in URLs are variables such as `{{applicationId}}`.

### Admin folder

The **Admin** folder uses a separate token, `{{adminAccessToken}}`, because job-seeker tokens are refused by
admin APIs (403). To use it:

1. Create an administrator on the server: `python -m app.scripts.create_admin --email ... --name ...`
   (see [docs/admin-portal.md](../docs/admin-portal.md)).
2. Set the collection variables `adminEmail` and `adminPassword` in Postman (current value only, so the
   password never ends up in an exported file).
3. Run **Authentication → Admin login**: it saves `{{adminAccessToken}}`. Then run any Admin request.

## From the command line (Newman)

```bash
npx newman run postman/ApplyMate.postman_collection.json --folder "Quick start (run me)"
# against another server:
npx newman run postman/ApplyMate.postman_collection.json --folder "Quick start (run me)" --env-var baseUrl=https://your-api.example.com/api/v1
```

CI does exactly this against the Docker stack (`docker` job in `.github/workflows/ci.yml`).

## Keep it in sync

The collection is **generated** from the API's OpenAPI schema, so it can't drift:

```bash
cd backend
.venv\Scripts\python scripts/build_postman_collection.py   # Windows (macOS/Linux: python scripts/...)
```

`backend/tests/test_postman_collection.py` fails if the file is out of date, if an endpoint is missing, or if
any Quick start step stops returning the expected status code.
