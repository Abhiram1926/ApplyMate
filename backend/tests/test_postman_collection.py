"""The Postman collection (postman/ApplyMate.postman_collection.json) stays correct.

1. It is up to date: regenerating it from the current OpenAPI schema gives the same file, so a new
   or changed endpoint can't silently go missing from it.
2. The "Quick start (run me)" flow really works: every request is replayed here through the test
   client, in order, and must return the status code its Postman test expects. The variables the
   Postman scripts store (token, ids) are captured the same way.
"""

import json
import re
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
COLLECTION = BACKEND.parent / "postman" / "ApplyMate.postman_collection.json"
sys.path.insert(0, str(BACKEND / "scripts"))

import build_postman_collection  # noqa: E402

pytestmark = pytest.mark.skipif(not COLLECTION.exists(), reason="postman collection not generated")


def load_collection() -> dict:
    return json.loads(COLLECTION.read_text(encoding="utf-8"))


def test_collection_matches_the_current_api():
    collection, _ = build_postman_collection.build()
    assert collection == load_collection(), "Run: python scripts/build_postman_collection.py"


def test_every_endpoint_is_in_the_collection():
    from app.main import app

    spec = app.openapi()
    operations = sum(1 for path in spec["paths"].values() for method in path if method in ("get", "post", "put", "patch", "delete"))
    folders = load_collection()["item"][1:]
    assert sum(len(folder["item"]) for folder in folders) == operations


def fill(text: str, variables: dict) -> str:
    return re.sub(r"\{\{(\w+)\}\}", lambda match: str(variables.get(match.group(1), match.group(0))), text)


def test_quick_start_flow_runs_end_to_end(client):
    quick_start = load_collection()["item"][0]
    assert quick_start["name"] == "Quick start (run me)"
    variables = {"email": "postman.flow@example.com", "password": "Postman-Test-123", "accessToken": ""}

    for item in quick_start["item"]:
        request = item["request"]
        scripts = {event["listen"]: "\n".join(event["script"]["exec"]) for event in item.get("event", [])}
        expected = int(re.search(r"to\.have\.status\((\d+)\)", scripts["test"]).group(1))

        path = fill(request["url"]["raw"], variables).replace("{{baseUrl}}", "/api/v1")
        body = json.loads(fill(request["body"]["raw"], variables)) if "body" in request else None
        headers = {} if request.get("auth", {}).get("type") == "noauth" else {"Authorization": f"Bearer {variables['accessToken']}"}

        response = client.request(request["method"], path, json=body, headers=headers)
        assert response.status_code == expected, f"{item['name']}: {response.status_code} {response.text}"

        # Same variables the Postman test scripts save.
        data = response.json() if response.content else {}
        if 'collectionVariables.set("accessToken"' in scripts["test"]:
            variables["accessToken"] = data["access_token"]
        if 'collectionVariables.set("applicationId"' in scripts["test"]:
            variables["applicationId"] = data["id"]
            variables["companyId"] = data["company"]["id"]
