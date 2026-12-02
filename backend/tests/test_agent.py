"""Phase 15: the tool-calling agent.

The fake provider plays the model: each test scripts which tools it "decides" to call,
then checks what OUR code did with those decisions: validation, ownership, confirmation,
limits and the log.
"""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update

from app.models import AgentAction, ChatMessage
from app.models.enums import AgentActionStatus
from app.services.ai import agent_service
from app.services.ai.agent_tools import TOOLS, clean_schema
from app.services.ai.errors import AIUnavailableError
from tests.fake_ai import call
from tests.test_applications import create_app
from tests.test_resumes import make_pdf, upload

AI = "/api/v1/ai"
TZ = "Asia/Kolkata"


def agent_chat(client, headers, message, **extra):
    payload = {"message": message, "use_tools": True, "timezone": TZ} | extra
    response = client.post(f"{AI}/chat", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    return response.json()


def future(days=3, hour=10):
    moment = (datetime.now(UTC) + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)
    return moment.isoformat()


def last_results(fake_ai):
    """The tool results our code sent back to the model in its latest step."""
    return fake_ai.agent_calls[-1]["turns"][-1].results


# ---------- tool definitions ----------


def test_tool_schemas_are_clean_and_keep_field_names():
    schema = TOOLS["create_reminder"].spec().parameters
    assert set(schema["properties"]) == {"title", "due_at", "notes", "application_id"}  # a field called "title" survives
    assert schema["required"] == ["title", "due_at"]
    assert "anyOf" not in str(schema) and "default" not in str(schema)
    assert clean_schema({"anyOf": [{"type": "string"}, {"type": "null"}], "title": "X"}) == {"type": "string"}


# ---------- read tools ----------


def test_agent_searches_applications_and_logs_the_call(client, auth_headers, fake_ai):
    app_id = create_app(client, auth_headers, company_name="Northwind", job_title="React Developer")["id"]
    fake_ai.agent_steps += [[call("search_applications", query="Northwind")], "You applied to Northwind for React Developer."]

    body = agent_chat(client, auth_headers, "What did I apply for at Northwind?")
    reply = body["assistant_message"]
    assert reply["content"] == "You applied to Northwind for React Developer."
    [action] = reply["actions"]
    assert action["tool_name"] == "search_applications" and action["kind"] == "read" and action["status"] == "completed"
    assert action["summary"] == "Searched “Northwind”: 1 found"
    assert action["duration_ms"] is not None

    # The real result went back to the model, with the id it needs for follow-up tools.
    [result] = last_results(fake_ai)
    assert result.response["applications"][0]["id"] == app_id
    assert "notes" not in result.response["applications"][0]  # data minimisation
    # The model was told the date, the user's timezone and the rules.
    system = fake_ai.agent_calls[0]["system"]
    assert TZ in system and "only PROPOSE" in system
    assert fake_ai.agent_calls[0]["tools"] == list(TOOLS)


def test_dashboard_tool_and_conversation_history_include_actions(client, auth_headers, fake_ai):
    create_app(client, auth_headers)
    fake_ai.agent_steps += [[call("get_dashboard_stats")], "You have 1 application."]
    body = agent_chat(client, auth_headers, "How is my job search going?")
    assert last_results(fake_ai)[0].response["total_applications"] == 1

    session = client.get(f"{AI}/chat/sessions/{body['session']['id']}", headers=auth_headers).json()
    assert session["messages"][1]["actions"][0]["tool_name"] == "get_dashboard_stats"
    assert session["messages"][0]["actions"] == []


def test_search_documents_tool_gives_validated_citations(client, auth_headers, fake_ai):
    upload(client, auth_headers, make_pdf("SKILLS\nReact, TypeScript, Jest\n\nPROJECTS\nApplyMate built with React and FastAPI"))
    fake_ai.agent_steps += [[call("search_documents", query="React projects FastAPI")], "You built ApplyMate [S1]. You also led a team [S7]."]
    reply = agent_chat(client, auth_headers, "Which React projects have I built?")["assistant_message"]

    sources = last_results(fake_ai)[0].response["sources"]
    assert sources and sources[0]["id"] == "S1"
    assert reply["content"] == "You built ApplyMate [S1]. You also led a team."  # invented [S7] removed
    assert reply["citations"][0]["label"] == "S1"


def test_documents_tool_is_not_offered_when_documents_are_off(client, auth_headers, fake_ai):
    agent_chat(client, auth_headers, "hi", use_documents=False)
    assert "search_documents" not in fake_ai.agent_calls[0]["tools"]


# ---------- write tools: propose, then confirm ----------


def test_status_change_is_only_proposed_until_confirmed(client, auth_headers, fake_ai):
    app_id = create_app(client, auth_headers, company_name="Northwind", job_title="React Developer")["id"]
    fake_ai.agent_steps += [
        [call("update_application_status", application_id=app_id, status="interview")],
        "I've proposed moving it to Interview. Please confirm.",
    ]
    action = agent_chat(client, auth_headers, "Move Northwind to interview")["assistant_message"]["actions"][0]

    assert action["status"] == "pending" and action["kind"] == "write"
    assert action["summary"] == "Move “React Developer” at Northwind from Applied to Interview"
    assert last_results(fake_ai)[0].response["status"] == "pending_user_confirmation"
    assert client.get(f"/api/v1/applications/{app_id}", headers=auth_headers).json()["status"] == "applied"  # NOT changed yet

    confirmed = client.post(f"{AI}/agent/actions/{action['id']}/confirm", headers=auth_headers)
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["status"] == "completed" and confirmed.json()["executed_at"]
    assert client.get(f"/api/v1/applications/{app_id}", headers=auth_headers).json()["status"] == "interview"

    again = client.post(f"{AI}/agent/actions/{action['id']}/confirm", headers=auth_headers)
    assert again.status_code == 409  # a change can only run once


def test_confirming_a_reminder_and_an_interview_creates_them(client, auth_headers, fake_ai):
    app_id = create_app(client, auth_headers)["id"]
    fake_ai.agent_steps += [
        [
            call("create_reminder", title="Follow up with Acme", due_at=future(2, 4), application_id=app_id),
            call("schedule_interview", application_id=app_id, round_name="Technical round", scheduled_at=future(5), duration_minutes=45),
        ],
        "Proposed both. Please confirm.",
    ]
    actions = agent_chat(client, auth_headers, "Remind me to follow up and add my technical interview")["assistant_message"]["actions"]
    assert [a["status"] for a in actions] == ["pending", "pending"]
    assert client.get("/api/v1/reminders", headers=auth_headers).json()["total"] == 0

    for action in actions:
        assert client.post(f"{AI}/agent/actions/{action['id']}/confirm", headers=auth_headers).json()["status"] == "completed"
    reminders = client.get("/api/v1/reminders", headers=auth_headers).json()["items"]
    interviews = client.get("/api/v1/interviews", headers=auth_headers).json()["items"]
    assert reminders[0]["title"] == "Follow up with Acme" and reminders[0]["application"]["id"] == app_id
    assert interviews[0]["round_name"] == "Technical round" and interviews[0]["duration_minutes"] == 45


def test_cancel_a_proposal(client, auth_headers, fake_ai):
    app_id = create_app(client, auth_headers)["id"]
    fake_ai.agent_steps += [[call("update_application_status", application_id=app_id, status="rejected")], "Proposed."]
    action = agent_chat(client, auth_headers, "I was rejected")["assistant_message"]["actions"][0]

    assert client.post(f"{AI}/agent/actions/{action['id']}/cancel", headers=auth_headers).json()["status"] == "cancelled"
    assert client.post(f"{AI}/agent/actions/{action['id']}/confirm", headers=auth_headers).status_code == 409
    assert client.get(f"/api/v1/applications/{app_id}", headers=auth_headers).json()["status"] == "applied"


def test_confirm_rechecks_and_fails_safely_when_the_application_is_gone(client, auth_headers, fake_ai):
    app_id = create_app(client, auth_headers)["id"]
    fake_ai.agent_steps += [[call("update_application_status", application_id=app_id, status="offer")], "Proposed."]
    action = agent_chat(client, auth_headers, "I got an offer!")["assistant_message"]["actions"][0]
    client.delete(f"/api/v1/applications/{app_id}", headers=auth_headers)

    # Confirming re-validates NOW, so a stale proposal fails cleanly instead of crashing.
    body =client.post(f"{AI}/agent/actions/{action['id']}/confirm", headers=auth_headers).json()
    assert body["status"] == "failed" and body["error"] == "Application not found"


def test_expired_proposals_cannot_be_confirmed(client, auth_headers, fake_ai, db_session):
    app_id = create_app(client, auth_headers)["id"]
    fake_ai.agent_steps += [[call("update_application_status", application_id=app_id, status="offer")], "Proposed."]
    action_id = agent_chat(client, auth_headers, "offer")["assistant_message"]["actions"][0]["id"]
    db_session.execute(update(AgentAction).where(AgentAction.id == action_id).values(created_at=datetime.now(UTC) - agent_service.PENDING_TTL - timedelta(minutes=1)))

    response = client.post(f"{AI}/agent/actions/{action_id}/confirm", headers=auth_headers)
    assert response.status_code == 409 and "expired" in response.json()["error"]["message"]
    assert db_session.get(AgentAction, action_id).status == AgentActionStatus.EXPIRED


def test_same_change_proposed_twice_gives_one_card(client, auth_headers, fake_ai):
    app_id = create_app(client, auth_headers)["id"]
    proposal = call("update_application_status", application_id=app_id, status="interview")
    fake_ai.agent_steps += [[proposal], [proposal], "Proposed."]
    actions = agent_chat(client, auth_headers, "interview!")["assistant_message"]["actions"]
    assert len(actions) == 1
    assert last_results(fake_ai)[0].response["note"] == "Already proposed."


# ---------- safety: ownership, validation, limits ----------


def test_agent_cannot_touch_another_users_application(client, auth_headers, other_auth_headers, fake_ai):
    bobs_app = create_app(client, other_auth_headers, company_name="Bob Corp")["id"]
    fake_ai.agent_steps += [[call("update_application_status", application_id=bobs_app, status="rejected")], "I couldn't find that application."]
    action = agent_chat(client, auth_headers, "Reject application " + bobs_app)["assistant_message"]["actions"][0]

    assert action["status"] == "failed" and action["error"] == "Application not found"
    assert last_results(fake_ai)[0].response == {"error": "Application not found"}
    assert client.get(f"/api/v1/applications/{bobs_app}", headers=other_auth_headers).json()["status"] == "applied"


def test_users_cannot_confirm_or_list_each_others_actions(client, auth_headers, other_auth_headers, fake_ai):
    app_id = create_app(client, auth_headers)["id"]
    fake_ai.agent_steps += [[call("update_application_status", application_id=app_id, status="offer")], "Proposed."]
    action = agent_chat(client, auth_headers, "offer")["assistant_message"]["actions"][0]

    assert client.post(f"{AI}/agent/actions/{action['id']}/confirm", headers=other_auth_headers).status_code == 404
    assert client.post(f"{AI}/agent/actions/{action['id']}/cancel", headers=other_auth_headers).status_code == 404
    assert client.get(f"{AI}/agent/actions", headers=other_auth_headers).json() == []
    assert len(client.get(f"{AI}/agent/actions", headers=auth_headers).json()) == 1


def test_bad_arguments_go_back_to_the_model_which_can_fix_them(client, auth_headers, fake_ai):
    fake_ai.agent_steps += [
        [call("create_reminder", title="Call recruiter", due_at="2026-12-05T09:00:00")],  # no timezone offset
        [call("create_reminder", title="Call recruiter", due_at="2020-01-01T09:00:00+05:30")],  # in the past
        [call("create_reminder", title="Call recruiter", due_at=future(1))],
        "Proposed a reminder.",
    ]
    actions = agent_chat(client, auth_headers, "Remind me to call the recruiter")["assistant_message"]["actions"]
    assert [a["status"] for a in actions] == ["failed", "failed", "pending"]
    assert "timezone offset" in actions[0]["error"]
    assert "in the past" in actions[1]["error"]


def test_unknown_tools_and_invalid_values_are_rejected(client, auth_headers, fake_ai):
    fake_ai.agent_steps += [[call("delete_everything"), call("search_applications", status="hired")], "Sorry."]
    actions = agent_chat(client, auth_headers, "hmm")["assistant_message"]["actions"]
    assert actions[0]["error"] == "There is no tool called delete_everything."
    assert actions[1]["status"] == "failed" and "status" in actions[1]["error"]


def test_the_loop_is_bounded(client, auth_headers, fake_ai):
    fake_ai.agent_steps += [[call("get_dashboard_stats")]] * 10  # a model that never stops calling tools
    reply = agent_chat(client, auth_headers, "loop forever")["assistant_message"]
    assert len(fake_ai.agent_calls) == agent_service.MAX_STEPS
    assert fake_ai.agent_calls[-1]["allow_calls"] is False  # the last step must answer in text
    assert len(reply["actions"]) == agent_service.MAX_STEPS - 1
    assert reply["content"] == agent_service.OUT_OF_STEPS


def test_ai_failure_mid_run_saves_nothing(client, auth_headers, fake_ai, db_session):
    fake_ai.agent_steps += [[call("get_dashboard_stats")], AIUnavailableError()]
    response = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "stats?", "use_tools": True})
    assert response.status_code == 503
    assert db_session.scalars(select(AgentAction)).all() == []
    assert db_session.scalars(select(ChatMessage)).all() == []


def test_unknown_timezone_is_rejected(client, auth_headers, fake_ai):
    response = client.post(f"{AI}/chat", headers=auth_headers, json={"message": "hi", "use_tools": True, "timezone": "Mars/Base"})
    assert response.status_code == 422


def test_activity_log_can_be_filtered_by_conversation(client, auth_headers, fake_ai):
    fake_ai.agent_steps += [[call("get_dashboard_stats")], "one", [call("search_applications")], "two"]
    first = agent_chat(client, auth_headers, "first")["session"]["id"]
    agent_chat(client, auth_headers, "second")
    log = client.get(f"{AI}/agent/actions", headers=auth_headers).json()
    assert [a["tool_name"] for a in log] == ["search_applications", "get_dashboard_stats"]  # newest first
    only_first = client.get(f"{AI}/agent/actions", headers=auth_headers, params={"session_id": first}).json()
    assert [a["tool_name"] for a in only_first] == ["get_dashboard_stats"]
