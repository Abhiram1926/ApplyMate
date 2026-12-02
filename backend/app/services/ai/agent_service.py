"""The AI agent: a bounded tool-calling loop, plus confirming/cancelling proposed changes.

    user message
      └─▶ model ──"call search_applications(query='Northwind')"──▶ WE run it (validated, this user only)
            ◀── result ───────────────────────────────────────────┘
          model ──"call update_application_status(id, 'interview')"──▶ WE only record a PROPOSAL
            ◀── "pending: the user must confirm" ─────────────────────┘
          model ──"I've proposed moving Northwind to Interview. Confirm below."──▶ reply

Guard rails:
  - At most MAX_STEPS model calls and MAX_TOOL_CALLS tool calls per message (cost + no infinite loops).
  - Arguments are validated with Pydantic; errors go back to the model so it can correct itself.
  - Changes never run inside the loop. The user confirms each one; confirming re-checks everything.
  - Every call is logged in agent_actions (what, arguments, result, duration).
"""

import json
import logging
import time
import uuid
from dataclasses import dataclass, field
from datetime import timedelta
from zoneinfo import ZoneInfo

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ConflictError, NotFoundError
from app.models import AgentAction, ChatSession, User
from app.models.enums import AgentActionStatus, AgentToolKind
from app.services.ai import rag_service
from app.services.ai.agent_tools import TOOLS, Tool, ToolContext, ToolError, available_tools, utc_now, validation_message
from app.services.ai.prompts import AGENT_RULES
from app.services.ai.provider import AgentTurn, AIProvider, ChatTurn, ToolCall, ToolResult

logger = logging.getLogger("applymate.ai.agent")

MAX_STEPS = 6  # model calls per user message
MAX_TOOL_CALLS = 10  # tool executions per user message
MAX_RESULT_CHARS = 6000  # a tool result sent back to the model is cut to this size
PENDING_TTL = timedelta(hours=24)  # proposals older than this can no longer be confirmed

OUT_OF_STEPS = "I couldn't finish this within the number of steps I'm allowed. Try a narrower request, for example one application at a time."


@dataclass
class AgentRun:
    text: str
    actions: list[AgentAction] = field(default_factory=list)
    citations: list[dict] = field(default_factory=list)
    total_tokens: int = 0
    steps: int = 0


def agent_system(base: str, ctx: ToolContext) -> str:
    now = ctx.now.astimezone(ctx.timezone)
    rules = AGENT_RULES.format(now=now.strftime("%A %Y-%m-%d %H:%M (UTC%z)"), timezone=ctx.timezone.key)
    return f"{base}\n\n{rules}"


def _limit(result: dict) -> dict:
    """Keep tool results small: they are sent to the model (tokens = cost)."""
    text = json.dumps(result, default=str)
    if len(text) <= MAX_RESULT_CHARS:
        return result
    return {"truncated": True, "partial_json": text[:MAX_RESULT_CHARS]}


def execute_call(ctx: ToolContext, session: ChatSession, tools: dict[str, Tool], call: ToolCall) -> tuple[AgentAction, dict]:
    """Run ONE tool call requested by the model. Never raises for tool problems: the error
    goes back to the model (it can fix the arguments) and into the log."""
    tool = tools.get(call.name)
    action = AgentAction(
        user_id=ctx.user.id,
        session_id=session.id,
        tool_name=call.name[:64],
        kind=tool.kind if tool else AgentToolKind.READ,
        status=AgentActionStatus.FAILED,
        arguments=json.loads(json.dumps(call.args, default=str)),
        summary=tool.title if tool else f"Unknown tool {call.name[:40]}",
    )
    started = time.perf_counter()
    try:
        if tool is None:
            raise ToolError(f"There is no tool called {call.name}.")
        args = tool.args_model.model_validate(call.args)
        action.arguments = args.model_dump(mode="json")
        if tool.kind == AgentToolKind.READ:
            result = tool.run(ctx, args)
            action.status = AgentActionStatus.COMPLETED
            action.summary = tool.summarize(args, result)[:500] if tool.summarize else tool.title
            action.result = _limit(result)
            action.executed_at = utc_now()
            response = action.result
        else:
            # A change: validate and describe it now, but DON'T run it.
            action.summary = tool.describe(ctx, args)[:500]
            action.status = AgentActionStatus.PENDING
            response = {
                "status": "pending_user_confirmation",
                "proposal": action.summary,
                "note": "NOT done yet. The user will see Confirm / Cancel buttons. Tell them it is waiting for their confirmation.",
            }
    except ValidationError as exc:
        action.error = validation_message(exc)[:500]
    except (ToolError, AppError) as exc:  # AppError: "Application not found", AI errors...
        action.error = exc.message[:500]
    except Exception:  # a bug: log it, don't show internals to the model or the user
        logger.exception("Agent tool %s crashed", call.name)
        action.error = "The tool failed unexpectedly."
    if action.status == AgentActionStatus.FAILED:
        action.summary = f"{action.summary}: failed"
        response = {"error": action.error}
    action.duration_ms = round((time.perf_counter() - started) * 1000)
    ctx.db.add(action)
    return action, response


def run_agent(
    db: Session,
    user: User,
    provider: AIProvider,
    session: ChatSession,
    history: list[ChatTurn],
    *,
    base_system: str,
    timezone: ZoneInfo,
    use_documents: bool,
) -> AgentRun:
    ctx = ToolContext(db=db, user=user, provider=provider, timezone=timezone, now=utc_now())
    tools = {tool.name: tool for tool in available_tools(use_documents=use_documents)}
    specs = [tool.spec() for tool in tools.values()]
    system = agent_system(base_system, ctx)
    turns = [AgentTurn(role=turn.role, text=turn.text) for turn in history]

    run = AgentRun(text=OUT_OF_STEPS)
    proposals: dict[str, AgentAction] = {}  # the same change proposed twice -> one card
    calls_made = 0
    for step in range(MAX_STEPS):
        last_step = step == MAX_STEPS - 1 or calls_made >= MAX_TOOL_CALLS
        result = provider.generate_with_tools(system=system, turns=turns, tools=specs, allow_calls=not last_step)
        run.total_tokens += result.usage.total_tokens or 0
        run.steps = step + 1
        model_step = result.data

        if not model_step.calls or last_step:
            run.text = model_step.text or OUT_OF_STEPS
            break

        turns.append(AgentTurn(role="model", text=model_step.text, calls=model_step.calls, raw=model_step.raw))
        results = []
        for call in model_step.calls:
            key = f"{call.name}:{json.dumps(call.args, sort_keys=True, default=str)}"
            if key in proposals:
                response = {"status": "pending_user_confirmation", "proposal": proposals[key].summary, "note": "Already proposed."}
            elif calls_made >= MAX_TOOL_CALLS:
                response = {"error": "Tool call limit reached. Answer with what you have."}
            else:
                calls_made += 1
                action, response = execute_call(ctx, session, tools, call)
                run.actions.append(action)
                if action.status == AgentActionStatus.PENDING:
                    proposals[key] = action
            results.append(ToolResult(name=call.name, response=response, id=call.id))
        turns.append(AgentTurn(role="user", results=results))

    if ctx.sources:
        run.text, run.citations = rag_service.citations_for(run.text, rag_service.Retrieval(query="", sources=ctx.sources))
    logger.info("Agent run: %s step(s), %s tool call(s), %s token(s)", run.steps, calls_made, run.total_tokens)
    return run


# ---------- confirming proposed changes ----------


def _locked_action(db: Session, user: User, action_id: uuid.UUID) -> AgentAction:
    # FOR UPDATE: two clicks on "Confirm" (or two tabs) can't both run the change.
    action = db.scalar(select(AgentAction).where(AgentAction.id == action_id, AgentAction.user_id == user.id).with_for_update())
    if action is None:
        raise NotFoundError("Action not found")
    if action.status != AgentActionStatus.PENDING:
        raise ConflictError(f"This action is already {action.status.value}.")
    if utc_now() - action.created_at > PENDING_TTL:
        action.status = AgentActionStatus.EXPIRED
        db.commit()
        raise ConflictError("This proposal has expired. Ask the assistant again.")
    return action


def confirm_action(db: Session, user: User, action_id: uuid.UUID) -> AgentAction:
    action = _locked_action(db, user, action_id)
    tool = TOOLS.get(action.tool_name)
    ctx = ToolContext(db=db, user=user, provider=None, timezone=ZoneInfo("UTC"), now=utc_now())
    started = time.perf_counter()
    try:
        args = tool.args_model.model_validate(action.arguments)
        tool.describe(ctx, args)  # re-check NOW: the application may be gone, the time may have passed
        # Mark it done BEFORE running: the service commits, and that commit must include
        # the new status, so a second confirm can never run the change again.
        action.status = AgentActionStatus.COMPLETED
        action.executed_at = utc_now()
        db.flush()
        action.result = _limit(tool.run(ctx, args))
    except (ValidationError, ToolError, AppError) as exc:
        db.rollback()
        action = db.get(AgentAction, action_id)
        action.status = AgentActionStatus.FAILED
        action.executed_at = utc_now()  # attempted (the user confirmed), unlike a proposal the tool rejected
        action.error = (validation_message(exc) if isinstance(exc, ValidationError) else exc.message)[:500]
    action.duration_ms = round((time.perf_counter() - started) * 1000)
    db.commit()
    db.refresh(action)
    return action


def cancel_action(db: Session, user: User, action_id: uuid.UUID) -> AgentAction:
    action = _locked_action(db, user, action_id)
    action.status = AgentActionStatus.CANCELLED
    db.commit()
    db.refresh(action)
    return action


def list_actions(db: Session, user: User, *, session_id: uuid.UUID | None = None, limit: int = 50) -> list[AgentAction]:
    query = select(AgentAction).where(AgentAction.user_id == user.id)
    if session_id:
        query = query.where(AgentAction.session_id == session_id)
    return db.scalars(query.order_by(AgentAction.created_at.desc()).limit(limit)).all()
