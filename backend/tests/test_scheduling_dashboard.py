"""Interviews, reminders, calendar and dashboard tests."""

from datetime import UTC, date, datetime, timedelta

import pytest

API = "/api/v1"


def make_app(client, headers, **overrides):
    payload = {"company_name": "Acme", "job_title": "Frontend Dev", "status": "applied", "applied_on": date.today().isoformat()} | overrides
    response = client.post(f"{API}/applications", headers=headers, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def iso(dt: datetime) -> str:
    return dt.isoformat()


# ---------- interviews ----------


def test_interview_crud_and_timezone_handling(client, auth_headers):
    app = make_app(client, auth_headers)
    # 10:30 in India (+05:30) is 05:00 UTC.
    payload = {"application_id": app["id"], "round_name": "Technical 1", "scheduled_at": "2030-01-15T10:30:00+05:30", "meeting_link": "meet.example.com/abc", "interviewer_email": "lead@acme.example"}
    created = client.post(f"{API}/interviews", headers=auth_headers, json=payload)
    assert created.status_code == 201, created.text
    interview = created.json()
    assert datetime.fromisoformat(interview["scheduled_at"]).astimezone(UTC) == datetime(2030, 1, 15, 5, 0, tzinfo=UTC)
    assert interview["application"]["company_name"] == "Acme"
    assert interview["meeting_link"] == "https://meet.example.com/abc"

    url = f"{API}/interviews/{interview['id']}"
    done = client.patch(f"{url}/status", headers=auth_headers, json={"status": "completed"})
    assert done.json()["status"] == "completed"

    by_app = client.get(f"{API}/interviews", headers=auth_headers, params={"application_id": app["id"], "status": "completed"}).json()
    assert by_app["total"] == 1

    assert client.put(url, headers=auth_headers, json=payload | {"round_name": "HR"}).json()["round_name"] == "HR"
    assert client.delete(url, headers=auth_headers).status_code == 204


def test_naive_datetimes_are_rejected(client, auth_headers):
    app = make_app(client, auth_headers)
    response = client.post(f"{API}/interviews", headers=auth_headers, json={"application_id": app["id"], "round_name": "R1", "scheduled_at": "2030-01-15T10:30:00"})
    assert response.status_code == 422
    assert "timezone" in response.json()["error"]["message"]


def test_deleting_application_cascades_interviews(client, auth_headers):
    app = make_app(client, auth_headers)
    client.post(f"{API}/interviews", headers=auth_headers, json={"application_id": app["id"], "round_name": "R1", "scheduled_at": "2030-01-15T10:30:00Z"})
    client.delete(f"{API}/applications/{app['id']}", headers=auth_headers)
    assert client.get(f"{API}/interviews", headers=auth_headers).json()["total"] == 0


# ---------- reminders ----------


def test_reminder_crud_and_set_null_on_application_delete(client, auth_headers):
    app = make_app(client, auth_headers)
    created = client.post(f"{API}/reminders", headers=auth_headers, json={"title": "Email recruiter", "due_at": "2030-02-01T09:00:00+00:00", "application_id": app["id"]}).json()
    assert created["application"]["job_title"] == "Frontend Dev"

    done = client.patch(f"{API}/reminders/{created['id']}/done", headers=auth_headers, json={"is_done": True})
    assert done.json()["is_done"] is True
    assert client.get(f"{API}/reminders", headers=auth_headers, params={"is_done": False}).json()["total"] == 0

    client.delete(f"{API}/applications/{app['id']}", headers=auth_headers)
    remaining = client.get(f"{API}/reminders", headers=auth_headers).json()["items"]
    assert len(remaining) == 1 and remaining[0]["application"] is None  # SET NULL kept the reminder


# ---------- authorization ----------


def test_scheduling_is_private(client, auth_headers, other_auth_headers):
    app = make_app(client, auth_headers)
    interview = client.post(f"{API}/interviews", headers=auth_headers, json={"application_id": app["id"], "round_name": "R1", "scheduled_at": "2030-01-15T10:30:00Z"}).json()
    reminder = client.post(f"{API}/reminders", headers=auth_headers, json={"title": "Mine", "due_at": "2030-01-15T10:30:00Z"}).json()

    # Bob can't schedule onto Alice's application, nor see/modify her items.
    assert client.post(f"{API}/interviews", headers=other_auth_headers, json={"application_id": app["id"], "round_name": "x", "scheduled_at": "2030-01-15T10:30:00Z"}).status_code == 404
    assert client.post(f"{API}/reminders", headers=other_auth_headers, json={"title": "x", "due_at": "2030-01-15T10:30:00Z", "application_id": app["id"]}).status_code == 404
    assert client.get(f"{API}/interviews", headers=other_auth_headers).json()["total"] == 0
    assert client.delete(f"{API}/interviews/{interview['id']}", headers=other_auth_headers).status_code == 404
    assert client.patch(f"{API}/reminders/{reminder['id']}/done", headers=other_auth_headers, json={"is_done": True}).status_code == 404
    events = client.get(f"{API}/calendar/events", headers=other_auth_headers, params={"start": "2030-01-01T00:00:00Z", "end": "2030-02-01T00:00:00Z"}).json()
    assert events == []


# ---------- calendar ----------


def test_calendar_combines_sources_in_range(client, auth_headers):
    app = make_app(client, auth_headers, follow_up_on="2030-01-20")
    client.post(f"{API}/interviews", headers=auth_headers, json={"application_id": app["id"], "round_name": "Tech", "scheduled_at": "2030-01-15T10:00:00Z"})
    client.post(f"{API}/reminders", headers=auth_headers, json={"title": "Prepare", "due_at": "2030-01-14T08:00:00Z"})
    client.post(f"{API}/reminders", headers=auth_headers, json={"title": "Out of range", "due_at": "2030-03-01T08:00:00Z"})

    events = client.get(f"{API}/calendar/events", headers=auth_headers, params={"start": "2030-01-01T00:00:00Z", "end": "2030-02-01T00:00:00Z"}).json()
    assert [e["type"] for e in events] == ["reminder", "interview", "follow_up"]  # sorted by time
    assert events[2]["date"] == "2030-01-20"


@pytest.mark.parametrize(
    "params",
    [
        {"start": "2030-02-01T00:00:00Z", "end": "2030-01-01T00:00:00Z"},  # end before start
        {"start": "2030-01-01T00:00:00Z", "end": "2031-01-01T00:00:00Z"},  # range too long
        {"start": "2030-01-01T00:00:00", "end": "2030-01-10T00:00:00"},  # no timezone
    ],
)
def test_calendar_range_validation(client, auth_headers, params):
    assert client.get(f"{API}/calendar/events", headers=auth_headers, params=params).status_code == 422


# ---------- dashboard ----------


def test_dashboard_summary_counts_real_data(client, auth_headers, other_auth_headers):
    today = date.today().isoformat()
    long_ago = (date.today() - timedelta(days=400)).isoformat()
    make_app(client, auth_headers, status="wishlist", applied_on=None)
    make_app(client, auth_headers, status="applied", applied_on=today)
    make_app(client, auth_headers, status="interview", applied_on=today)
    make_app(client, auth_headers, status="offer", applied_on=long_ago)
    rejected = make_app(client, auth_headers, status="rejected", applied_on=long_ago)
    make_app(client, other_auth_headers, status="offer")  # Bob's data must not be counted
    client.post(f"{API}/interviews", headers=auth_headers, json={"application_id": rejected["id"], "round_name": "R", "scheduled_at": iso(datetime.now(UTC) + timedelta(days=2))})

    summary = client.get(f"{API}/dashboard/summary", headers=auth_headers, params={"tz": "Asia/Kolkata"}).json()
    assert summary["total_applications"] == 5
    assert summary["applications_this_month"] == 3  # 2 applied today + wishlist created today
    assert summary["shortlisted"] == 2  # interview + offer
    assert summary["rejected"] == 1
    assert summary["offers"] == 1
    assert summary["interviews_scheduled"] == 1
    assert summary["response_rate"] == 75  # 3 responses (interview, offer, rejected) of 4 submitted
    assert summary["upcoming"][0]["type"] == "interview"
    assert len(summary["recent_applications"]) == 5


def test_dashboard_analytics_shapes(client, auth_headers):
    make_app(client, auth_headers, status="applied", applied_on=date.today().isoformat())
    data = client.get(f"{API}/dashboard/analytics", headers=auth_headers, params={"tz": "UTC"}).json()

    assert len(data["applications_over_time"]) == 12
    assert data["applications_over_time"][-1]["applications"] == 1  # this week
    assert sum(week["applications"] for week in data["applications_over_time"]) == 1
    assert {row["status"]: row["count"] for row in data["status_distribution"]}["applied"] == 1
    assert len(data["status_distribution"]) == 7
    assert len(data["monthly_activity"]) == 6 and data["monthly_activity"][-1]["applications"] == 1


def test_dashboard_rejects_unknown_timezone(client, auth_headers):
    response = client.get(f"{API}/dashboard/summary", headers=auth_headers, params={"tz": "Mars/Olympus"})
    assert response.status_code == 422


def test_empty_dashboard(client, auth_headers):
    summary = client.get(f"{API}/dashboard/summary", headers=auth_headers).json()
    assert summary["total_applications"] == 0 and summary["response_rate"] is None
