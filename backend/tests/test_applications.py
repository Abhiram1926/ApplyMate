"""Applications + companies API tests, including cross-user authorization."""

import pytest

APPS = "/api/v1/applications"
COMPANIES = "/api/v1/companies"


def create_app(client, headers, **overrides):
    payload = {"company_name": "Acme", "job_title": "Frontend Developer", "applied_on": "2026-11-20", "status": "applied"} | overrides
    response = client.post(APPS, json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


# ---------- create / read / update / delete ----------


def test_create_application_creates_company_by_name(client, auth_headers):
    app = create_app(client, auth_headers, job_url="acme.com/jobs/1", salary_min=50000, salary_max=70000, salary_currency="inr")
    assert app["company"]["name"] == "Acme"
    assert app["job_url"] == "https://acme.com/jobs/1"  # scheme added
    assert app["salary_currency"] == "INR"

    second = create_app(client, auth_headers, company_name="  ACME ", job_title="Backend Developer")
    assert second["company"]["id"] == app["company"]["id"]  # reused, case-insensitively

    companies = client.get(COMPANIES, headers=auth_headers).json()
    assert companies["total"] == 1
    assert companies["items"][0]["application_count"] == 2


@pytest.mark.parametrize(
    ("overrides", "message"),
    [
        ({"company_name": None}, "Choose a company"),
        ({"salary_min": 9, "salary_max": 1}, "Minimum salary"),
        ({"job_url": "javascript:alert(1)"}, "valid web address"),
        ({"status": "hired"}, "Input should be"),
        ({"job_title": "   "}, None),
    ],
)
def test_create_application_validation(client, auth_headers, overrides, message):
    payload = {"company_name": "Acme", "job_title": "Dev"} | overrides
    response = client.post(APPS, json=payload, headers=auth_headers)
    assert response.status_code == 422
    if message:
        assert message in response.text


def test_get_update_status_and_delete(client, auth_headers):
    app = create_app(client, auth_headers)
    url = f"{APPS}/{app['id']}"

    assert client.get(url, headers=auth_headers).json()["job_title"] == "Frontend Developer"

    updated = client.put(url, headers=auth_headers, json={"company_name": "Globex", "job_title": "Senior Dev", "status": "interview", "notes": "Went well"})
    assert updated.status_code == 200
    assert updated.json()["company"]["name"] == "Globex"
    assert updated.json()["applied_on"] is None  # PUT replaces all fields

    patched = client.patch(f"{url}/status", headers=auth_headers, json={"status": "offer"})
    assert patched.json()["status"] == "offer"

    assert client.delete(url, headers=auth_headers).status_code == 204
    assert client.get(url, headers=auth_headers).status_code == 404


def test_list_search_filter_sort_paginate(client, auth_headers):
    create_app(client, auth_headers, company_name="Acme", job_title="React Developer", applied_on="2026-11-01", status="applied")
    create_app(client, auth_headers, company_name="Globex", job_title="Python Engineer", applied_on="2026-11-10", status="interview")
    create_app(client, auth_headers, company_name="Initech", job_title="Fullstack (React)", applied_on="2026-11-05", status="rejected")

    def titles(**params):
        return [item["job_title"] for item in client.get(APPS, headers=auth_headers, params=params).json()["items"]]

    assert titles() == ["Python Engineer", "Fullstack (React)", "React Developer"]  # default: newest applied first
    assert titles(sort="applied_on", direction="asc")[0] == "React Developer"
    assert titles(search="react") == ["Fullstack (React)", "React Developer"]
    assert titles(search="globex") == ["Python Engineer"]  # search includes company name
    assert titles(status=["interview", "rejected"]) == ["Python Engineer", "Fullstack (React)"]
    assert titles(sort="company", direction="asc") == ["React Developer", "Python Engineer", "Fullstack (React)"]

    page = client.get(APPS, headers=auth_headers, params={"page": 2, "page_size": 2}).json()
    assert (page["total"], page["pages"], len(page["items"])) == (3, 2, 1)


def test_invalid_query_params_rejected(client, auth_headers):
    assert client.get(APPS, headers=auth_headers, params={"sort": "password_hash"}).status_code == 422
    assert client.get(APPS, headers=auth_headers, params={"page_size": 1000}).status_code == 422


# ---------- companies ----------


def test_company_crud_and_rules(client, auth_headers):
    created = client.post(COMPANIES, headers=auth_headers, json={"name": "Initech", "website": "initech.com", "recruiter_email": "hr@initech.com"})
    assert created.status_code == 201
    company = created.json()
    assert company["website"] == "https://initech.com"

    duplicate = client.post(COMPANIES, headers=auth_headers, json={"name": "INITECH"})
    assert duplicate.status_code == 409

    bad_email = client.post(COMPANIES, headers=auth_headers, json={"name": "X", "recruiter_email": "not-email"})
    assert bad_email.status_code == 422

    url = f"{COMPANIES}/{company['id']}"
    updated = client.put(url, headers=auth_headers, json={"name": "Initech Ltd", "recruiter_name": "Sam"})
    assert updated.json()["recruiter_name"] == "Sam"

    create_app(client, auth_headers, company_id=company["id"], company_name=None)
    detail = client.get(url, headers=auth_headers).json()
    assert detail["application_count"] == 1
    assert detail["applications"][0]["job_title"] == "Frontend Developer"

    blocked = client.delete(url, headers=auth_headers)
    assert blocked.status_code == 409
    assert "Delete or move them first" in blocked.json()["error"]["message"]


# ---------- authorization: users are isolated ----------


def test_users_cannot_access_each_others_applications(client, auth_headers, other_auth_headers):
    alice_app = create_app(client, auth_headers)
    url = f"{APPS}/{alice_app['id']}"

    assert client.get(APPS, headers=other_auth_headers).json()["total"] == 0
    assert client.get(url, headers=other_auth_headers).status_code == 404
    assert client.put(url, headers=other_auth_headers, json={"company_name": "X", "job_title": "Hacked"}).status_code == 404
    assert client.patch(f"{url}/status", headers=other_auth_headers, json={"status": "rejected"}).status_code == 404
    assert client.delete(url, headers=other_auth_headers).status_code == 404

    # Alice's data is untouched.
    assert client.get(url, headers=auth_headers).json()["status"] == "applied"


def test_users_cannot_use_or_see_each_others_companies(client, auth_headers, other_auth_headers):
    alice_company = create_app(client, auth_headers)["company"]

    assert client.get(COMPANIES, headers=other_auth_headers).json()["total"] == 0
    assert client.get(f"{COMPANIES}/{alice_company['id']}", headers=other_auth_headers).status_code == 404
    # Bob can't attach his application to Alice's company id.
    response = client.post(APPS, headers=other_auth_headers, json={"company_id": alice_company["id"], "job_title": "Dev"})
    assert response.status_code == 404

    # Same name is fine for Bob: it creates HIS own company.
    bobs = create_app(client, other_auth_headers, company_name="Acme")
    assert bobs["company"]["id"] != alice_company["id"]


def test_endpoints_require_login(client):
    assert client.get(APPS).status_code == 401
    assert client.post(COMPANIES, json={"name": "X"}).status_code == 401
