"""Build the Postman collection for the ApplyMate API from its own OpenAPI schema.

    cd backend
    .venv\\Scripts\\python scripts/build_postman_collection.py      (Windows)
    python scripts/build_postman_collection.py                   (macOS / Linux / CI)

Writes ../postman/ApplyMate.postman_collection.json and ../postman/ApplyMate.local.postman_environment.json.
Re-run it after adding or changing endpoints, so the collection never drifts from the real API.

The collection has two parts:
  1. "Quick start (run me)": a scripted end-to-end flow with tests. Register a throwaway account,
     log in (the token is saved automatically), create an application, change its status, check the
     company, then delete everything again. Run it with Postman's Collection Runner or Newman:
         npx newman run postman/ApplyMate.postman_collection.json --folder "Quick start (run me)"
  2. One folder per API area with EVERY endpoint (generated), for exploring the API by hand.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.main import app  # noqa: E402

API_PREFIX = "/api/v1"
OUT_DIR = ROOT.parent / "postman"
SCHEMA_URL = "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
HTTP_METHODS = ("get", "post", "put", "patch", "delete")

# Path parameters -> collection variables (filled in by the Quick start flow where possible).
PATH_VARIABLES = {
    "application_id": "applicationId",
    "company_id": "companyId",
}

# ---------------------------------------------------------------- small builders


def js(*lines: str) -> list[str]:
    return list(lines)


def event(kind: str, lines: list[str]) -> dict:
    return {"listen": kind, "script": {"type": "text/javascript", "exec": lines}}


def url(path: str, query: list[dict] | None = None) -> dict:
    raw_path = path.lstrip("/")
    item = {"raw": "{{baseUrl}}/" + raw_path, "host": ["{{baseUrl}}"], "path": raw_path.split("/")}
    if query:
        item["query"] = query
        item["raw"] += "?" + "&".join(f"{q['key']}={q['value']}" for q in query if not q.get("disabled"))
    return item


def json_body(data: dict) -> dict:
    return {"mode": "raw", "raw": json.dumps(data, indent=2), "options": {"raw": {"language": "json"}}}


def request(name: str, method: str, path: str, *, body: dict | None = None, tests: list[str] | None = None,
            prerequest: list[str] | None = None, auth: bool = True, description: str = "") -> dict:
    req: dict = {"method": method.upper(), "header": [], "url": url(path), "description": description}
    if body is not None:
        req["body"] = json_body(body)
        req["header"].append({"key": "Content-Type", "value": "application/json"})
    if not auth:
        req["auth"] = {"type": "noauth"}
    item: dict = {"name": name, "request": req}
    events = []
    if prerequest:
        events.append(event("prerequest", prerequest))
    if tests:
        events.append(event("test", tests))
    if events:
        item["event"] = events
    return item


def status_test(code: int) -> list[str]:
    return js(f'pm.test("Status is {code}", () => pm.response.to.have.status({code}));')


# ---------------------------------------------------------------- 1. Quick start flow


def quick_start() -> dict:
    items = [
        request(
            "1. Health check", "get", "/health", auth=False,
            tests=status_test(200) + js('pm.test("API and database are up", () => {',
                                        '  pm.expect(pm.response.json().status).to.eql("ok");',
                                        '});'),
            description="No login needed. Public, so it only says ok/degraded; details are in GET /admin/system-status.",
        ),
        request(
            "2. Register a throwaway account", "post", "/auth/register", auth=False,
            body={"email": "{{email}}", "full_name": "Postman Tester", "password": "{{password}}"},
            prerequest=js(
                "// A fresh, unique email on every run, so the flow can be repeated.",
                'pm.collectionVariables.set("email", `postman.${Date.now()}@example.com`);',
                'if (!pm.collectionVariables.get("password")) pm.collectionVariables.set("password", "Postman-Test-123");',
            ),
            tests=status_test(201) + js(
                'pm.test("Returns a token and the new user", () => {',
                '  const body = pm.response.json();',
                '  pm.expect(body.access_token).to.be.a("string");',
                '  pm.expect(body.user.email).to.eql(pm.collectionVariables.get("email"));',
                '});',
            ),
        ),
        request(
            "3. Log in (saves the token)", "post", "/auth/login", auth=False,
            body={"email": "{{email}}", "password": "{{password}}"},
            tests=status_test(200) + js(
                "const body = pm.response.json();",
                'pm.test("Token type is bearer", () => pm.expect(body.token_type).to.eql("bearer"));',
                "// Every other request uses {{accessToken}} through the collection's Bearer auth.",
                'pm.collectionVariables.set("accessToken", body.access_token);',
            ),
        ),
        request(
            "4. Who am I", "get", "/auth/me",
            tests=status_test(200) + js('pm.test("It is the account we created", () => pm.expect(pm.response.json().email).to.eql(pm.collectionVariables.get("email")));'),
        ),
        request(
            "5. Request without a token is refused", "get", "/auth/me", auth=False,
            tests=status_test(401),
            description="Security check: protected endpoints reject anonymous calls.",
        ),
        request(
            "6. Create an application", "post", "/applications",
            body={
                "company_name": "Postman Labs",
                "job_title": "Backend Developer",
                "location": "Hyderabad",
                "work_mode": "hybrid",
                "status": "applied",
                "job_description": "Python, FastAPI, PostgreSQL, Docker, REST APIs.",
            },
            tests=status_test(201) + js(
                "const body = pm.response.json();",
                'pm.test("Company was created from the name", () => pm.expect(body.company.name).to.eql("Postman Labs"));',
                'pm.collectionVariables.set("applicationId", body.id);',
                'pm.collectionVariables.set("companyId", body.company.id);',
            ),
        ),
        request(
            "7. List applications", "get", "/applications",
            tests=status_test(200) + js('pm.test("The new application is listed", () => {',
                                        '  const ids = pm.response.json().items.map((item) => item.id);',
                                        '  pm.expect(ids).to.include(pm.collectionVariables.get("applicationId"));',
                                        '});'),
        ),
        request(
            "8. Move it to Interview", "patch", "/applications/{{applicationId}}/status",
            body={"status": "interview"},
            tests=status_test(200) + js('pm.test("Status changed", () => pm.expect(pm.response.json().status).to.eql("interview"));'),
        ),
        request(
            "9. Company page shows the application", "get", "/companies/{{companyId}}",
            tests=status_test(200) + js('pm.test("Application is linked to the company", () => {',
                                        '  const body = pm.response.json();',
                                        '  pm.expect(body.application_count).to.eql(1);',
                                        '  pm.expect(body.applications[0].id).to.eql(pm.collectionVariables.get("applicationId"));',
                                        '});'),
        ),
        request(
            "10. Company with applications can't be deleted", "delete", "/companies/{{companyId}}",
            tests=status_test(409),
            description="Business rule: delete or move the applications first.",
        ),
        request(
            "11. Dashboard summary", "get", "/dashboard/summary",
            tests=status_test(200) + js('pm.test("Counts the application", () => pm.expect(pm.response.json().total_applications).to.eql(1));'),
        ),
        request("12. Delete the application", "delete", "/applications/{{applicationId}}", tests=status_test(204)),
        request("13. Delete the company", "delete", "/companies/{{companyId}}", tests=status_test(204)),
        request(
            "14. Delete the throwaway account", "delete", "/auth/me",
            tests=status_test(204) + js("// Leave nothing behind.", 'pm.collectionVariables.unset("accessToken");'),
        ),
    ]
    return {
        "name": "Quick start (run me)",
        "description": "End-to-end flow with tests. Run the whole folder: it creates a throwaway account and cleans up after itself.",
        "item": items,
    }


# ---------------------------------------------------------------- 2. every endpoint, from OpenAPI


def resolve(schema: dict, components: dict) -> dict:
    while "$ref" in schema:
        schema = components["schemas"][schema["$ref"].split("/")[-1]]
    return schema


def example(schema: dict, components: dict, depth: int = 0):
    schema = resolve(schema, components)
    if "example" in schema:
        return schema["example"]
    if "default" in schema and schema["default"] is not None:
        return schema["default"]
    for key in ("anyOf", "oneOf", "allOf"):
        if key in schema:
            options = [option for option in schema[key] if option.get("type") != "null"]
            return example(options[0], components, depth) if options else None
    if "enum" in schema:
        return schema["enum"][0]
    kind = schema.get("type")
    if kind == "object" or "properties" in schema:
        if depth > 3:
            return {}
        required = set(schema.get("required", []))
        return {name: example(prop, components, depth + 1) for name, prop in schema.get("properties", {}).items() if name in required}
    if kind == "array":
        return [example(schema.get("items", {}), components, depth + 1)]
    fmt = schema.get("format")
    return {
        "string": {"email": "you@example.com", "uuid": "00000000-0000-0000-0000-000000000000", "date": "2026-12-31",
                   "date-time": "2026-12-31T10:00:00Z", "uri": "https://example.com"}.get(fmt, "text"),
        "integer": 1,
        "number": 1,
        "boolean": True,
    }.get(kind, None)


def postman_path(path: str) -> str:
    path = path.removeprefix(API_PREFIX)
    for name, variable in PATH_VARIABLES.items():
        path = path.replace("{" + name + "}", "{{" + variable + "}}")
    # Any other path parameter becomes a variable with the same name, e.g. {{analysis_id}}.
    return path.replace("{", "{{").replace("}", "}}").replace("{{{{", "{{").replace("}}}}", "}}")


def reference_folders(spec: dict) -> tuple[list[dict], set[str]]:
    components = spec.get("components", {})
    folders: dict[str, list[dict]] = {}
    extra_variables: set[str] = set()
    for path, operations in spec["paths"].items():
        for method, operation in operations.items():
            if method not in HTTP_METHODS:
                continue
            tag = (operation.get("tags") or ["Other"])[0]
            pm_path = postman_path(path)
            extra_variables.update(part[2:-2] for part in pm_path.split("/") if part.startswith("{{"))
            query = [
                {"key": param["name"], "value": str(example(param.get("schema", {}), components) or ""), "disabled": not param.get("required", False),
                 "description": param.get("description", "")}
                for param in operation.get("parameters", []) if param.get("in") == "query"
            ]
            req = {
                "method": method.upper(),
                "header": [],
                "url": url(pm_path, query or None),
                "description": operation.get("description") or operation.get("summary", ""),
            }
            if not operation.get("security"):
                req["auth"] = {"type": "noauth"}
            if tag == "Admin":
                # Admin APIs need an ADMIN token: run "Admin login" (Authentication folder) first.
                req["auth"] = {"type": "bearer", "bearer": [{"key": "token", "value": "{{adminAccessToken}}", "type": "string"}]}
            content = operation.get("requestBody", {}).get("content", {})
            if "application/json" in content:
                req["body"] = json_body(example(content["application/json"]["schema"], components) or {})
                req["header"].append({"key": "Content-Type", "value": "application/json"})
            elif "multipart/form-data" in content:
                form = resolve(content["multipart/form-data"]["schema"], components)
                req["body"] = {
                    "mode": "formdata",
                    "formdata": [
                        {"key": name, "type": "file", "src": []} if prop.get("format") == "binary" or prop.get("contentMediaType")
                        else {"key": name, "value": str(example(prop, components) or ""), "type": "text"}
                        for name, prop in form.get("properties", {}).items()
                    ],
                }
            entry = {"name": operation.get("summary") or f"{method.upper()} {pm_path}", "request": req}
            if path.endswith("/auth/admin/login"):
                req["body"] = json_body({"email": "{{adminEmail}}", "password": "{{adminPassword}}", "remember_me": False})
                entry["event"] = [event("test", js(
                    "// Saves the admin token used by every request in the Admin folder.",
                    'if (pm.response.code === 200) pm.collectionVariables.set("adminAccessToken", pm.response.json().access_token);',
                ))]
            folders.setdefault(tag, []).append(entry)
    return [{"name": tag, "item": items} for tag, items in folders.items()], extra_variables


# ---------------------------------------------------------------- write files


def build() -> tuple[dict, dict]:
    spec = app.openapi()
    folders, extra_variables = reference_folders(spec)
    variables = [
        {"key": "baseUrl", "value": "http://localhost:8000/api/v1"},
        {"key": "accessToken", "value": ""},
        {"key": "adminAccessToken", "value": ""},
        {"key": "adminEmail", "value": ""},
        {"key": "adminPassword", "value": ""},
        {"key": "email", "value": ""},
        {"key": "password", "value": "Postman-Test-123"},
        {"key": "applicationId", "value": ""},
        {"key": "companyId", "value": ""},
    ]
    known = {variable["key"] for variable in variables}
    variables += [{"key": name, "value": ""} for name in sorted(extra_variables - known)]

    collection = {
        "info": {
            "name": "ApplyMate API",
            "description": (
                "REST API of ApplyMate, an AI job-application tracker (FastAPI + PostgreSQL/pgvector).\n\n"
                "1. Pick the environment (Local or Docker: http://localhost:8000/api/v1) or set {{baseUrl}}.\n"
                "2. Run the **Quick start (run me)** folder: it registers a throwaway account, logs in "
                "(the token is stored in {{accessToken}} automatically), exercises the main endpoints with tests "
                "and deletes everything again.\n"
                "3. Explore every endpoint in the other folders. They use the same token.\n\n"
                f"Generated from the OpenAPI schema ({sum(len(folder['item']) for folder in folders)} endpoints) by backend/scripts/build_postman_collection.py."
            ),
            "schema": SCHEMA_URL,
        },
        "auth": {"type": "bearer", "bearer": [{"key": "token", "value": "{{accessToken}}", "type": "string"}]},
        "variable": variables,
        "item": [quick_start(), *folders],
    }
    environment = {
        "name": "ApplyMate local (Docker or uvicorn)",
        "values": [{"key": "baseUrl", "value": "http://localhost:8000/api/v1", "type": "default", "enabled": True}],
        "_postman_variable_scope": "environment",
    }
    return collection, environment


def main() -> None:
    collection, environment = build()
    OUT_DIR.mkdir(exist_ok=True)
    (OUT_DIR / "ApplyMate.postman_collection.json").write_text(json.dumps(collection, indent=2) + "\n", encoding="utf-8")
    (OUT_DIR / "ApplyMate.local.postman_environment.json").write_text(json.dumps(environment, indent=2) + "\n", encoding="utf-8")
    endpoints = sum(len(folder["item"]) for folder in collection["item"][1:])
    print(f"Wrote {OUT_DIR / 'ApplyMate.postman_collection.json'}: quick start ({len(collection['item'][0]['item'])} steps) + {endpoints} endpoints")


if __name__ == "__main__":
    main()
