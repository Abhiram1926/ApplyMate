"""The ONLY place that talks to Google Gemini.

Everything else calls `AIProvider.generate_json(...)` / `generate_text(...)`.
Benefits:
  - tests replace the provider with a fake (no network, no cost, deterministic),
  - switching models/providers later changes one file,
  - every call gets the same timeout, error translation, validation and token tracking.

The API key is read from the server environment. It never reaches the browser.
"""

import logging
import math
import os
import platform
import random
import ssl
import time
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any, Generic, Protocol, TypeVar

from pydantic import BaseModel, ValidationError

from app.core.config import get_settings
from app.services.ai import monitoring
from app.services.ai.errors import (
    AIInvalidResponseError,
    AINotConfiguredError,
    AIRateLimitedError,
    AITimeoutError,
    AIUnavailableError,
)

logger = logging.getLogger("applymate.ai")

T = TypeVar("T", bound=BaseModel)


@dataclass
class TokenUsage:
    prompt_tokens: int | None = None
    output_tokens: int | None = None
    total_tokens: int | None = None


@dataclass
class AIResult(Generic[T]):
    data: T
    model: str
    usage: TokenUsage


@dataclass
class ChatTurn:
    role: str  # "user" or "model"
    text: str


# ---------- function calling (Phase 15) ----------


@dataclass
class ToolSpec:
    """A tool the model may call: name, what it does, and a JSON Schema for its arguments."""

    name: str
    description: str
    parameters: dict


@dataclass
class ToolCall:
    name: str
    args: dict
    id: str | None = None


@dataclass
class ToolResult:
    name: str
    response: dict
    id: str | None = None


@dataclass
class AgentTurn:
    """One entry of an agent conversation, provider-neutral.

    user text | model text | model tool calls | tool results (sent back with role "user").
    `raw` keeps the provider's own object for model turns: Gemini 3 attaches "thought
    signatures" to function calls and REQUIRES them to be sent back unchanged.
    """

    role: str  # "user" or "model"
    text: str | None = None
    calls: list[ToolCall] = field(default_factory=list)
    results: list[ToolResult] = field(default_factory=list)
    raw: Any = None


@dataclass
class ModelStep:
    """What the model did in one step: answered (text) and/or asked to call tools."""

    text: str | None
    calls: list[ToolCall]
    raw: Any = None


class AIProvider(Protocol):
    model_name: str

    def generate_json(self, *, system: str, prompt: str, schema: type[T], temperature: float = 0.2) -> AIResult[T]: ...

    def generate_text(self, *, system: str, turns: list[ChatTurn], temperature: float = 0.5) -> AIResult[str]: ...

    embedding_model: str

    def embed(self, texts: list[str], *, task_type: str) -> list[list[float]]: ...

    def generate_with_tools(self, *, system: str, turns: list[AgentTurn], tools: list[ToolSpec], allow_calls: bool = True, temperature: float = 0.2) -> AIResult[ModelStep]: ...


EMBED_BATCH_SIZE = 50
# Retries for temporary Google errors: wait ~1 s, then ~3 s (total worst case ~4 s extra).
RETRY_DELAYS_SECONDS = (1.0, 3.0)
RETRYABLE_STATUS_CODES = {500, 502, 503, 504}


def tls_client_args() -> dict | None:
    """HTTPS trust settings for the Gemini client.

    On Linux the SDK's HTTP library looks for the OS certificate files in a few standard
    places. Minimal serverless images (Vercel) may have none, and then EVERY call fails at
    the TLS handshake. So on Linux we pass Mozilla's CA bundle (certifi) explicitly:
    verification stays fully ON, it just no longer depends on the image.
    Windows/macOS keep the OS trust store (works with corporate/antivirus certificates),
    and SSL_CERT_FILE / SSL_CERT_DIR still win when an operator sets them.
    """
    if os.environ.get("SSL_CERT_FILE") or os.environ.get("SSL_CERT_DIR") or platform.system() in ("Windows", "Darwin"):
        return None  # library default
    import certifi

    return {"verify": ssl.create_default_context(cafile=certifi.where())}


def normalize(vector: list[float]) -> list[float]:
    """Scale to length 1. Gemini embeddings cut to fewer dimensions are NOT unit length;
    normalising makes cosine distance and dot product agree and scores comparable."""
    length = math.sqrt(sum(x * x for x in vector))
    if length == 0:
        raise AIInvalidResponseError()
    return [x / length for x in vector]


class GeminiProvider:
    def __init__(self, api_key: str, model_name: str, timeout_seconds: int, embedding_model: str = "gemini-embedding-001", fallback_model: str | None = None):
        from google import genai
        from google.genai import types

        self._types = types
        self.model_name = model_name
        self.fallback_model = fallback_model if fallback_model and fallback_model != model_name else None
        self.embedding_model = embedding_model
        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_seconds * 1000, client_args=tls_client_args()),  # timeout in ms
        )

    # ---------- public API ----------

    def generate_json(self, *, system: str, prompt: str, schema: type[T], temperature: float = 0.2) -> AIResult[T]:
        config = self._types.GenerateContentConfig(
            system_instruction=system,
            temperature=temperature,
            response_mime_type="application/json",  # structured output: JSON only
            response_schema=schema,  # ...that must follow this Pydantic schema
        )
        # One retry: models occasionally return malformed JSON; a second attempt usually succeeds.
        for attempt in (1, 2):
            response, model = self._call(contents=prompt, config=config, operation="generate_json")
            try:
                data = schema.model_validate_json(response.text or "")
                return AIResult(data=data, model=model, usage=self._usage(response))
            except ValidationError:
                logger.warning("Gemini returned JSON that failed validation (attempt %s)", attempt)
        raise AIInvalidResponseError()

    def generate_text(self, *, system: str, turns: list[ChatTurn], temperature: float = 0.5) -> AIResult[str]:
        types = self._types
        contents = [types.Content(role=turn.role, parts=[types.Part(text=turn.text)]) for turn in turns]
        config = types.GenerateContentConfig(system_instruction=system, temperature=temperature, max_output_tokens=1500)
        response, model = self._call(contents=contents, config=config, operation="generate_text")
        text = (response.text or "").strip()
        if not text:
            raise AIInvalidResponseError()
        return AIResult(data=text, model=model, usage=self._usage(response))

    def embed(self, texts: list[str], *, task_type: str) -> list[list[float]]:
        """One normalised 768-number vector per text.

        task_type tells the model how the text will be used:
          RETRIEVAL_DOCUMENT for stored chunks, RETRIEVAL_QUERY for a search question.
        Asymmetric task types measurably improve retrieval quality.
        """
        from app.models.document_chunk import EMBEDDING_DIMENSIONS

        vectors: list[list[float]] = []
        for start in range(0, len(texts), EMBED_BATCH_SIZE):
            batch = texts[start : start + EMBED_BATCH_SIZE]
            config = self._types.EmbedContentConfig(task_type=task_type, output_dimensionality=EMBEDDING_DIMENSIONS)
            response = self._guard(
                lambda: self._client.models.embed_content(model=self.embedding_model, contents=batch, config=config),
                operation="embed", model=self.embedding_model, items=len(batch),
            )
            embeddings = response.embeddings or []
            if len(embeddings) != len(batch):
                raise AIInvalidResponseError()
            vectors.extend(normalize(list(item.values)) for item in embeddings)
        return vectors

    def generate_with_tools(self, *, system: str, turns: list[AgentTurn], tools: list[ToolSpec], allow_calls: bool = True, temperature: float = 0.2) -> AIResult[ModelStep]:
        """One step of function calling. WE run the tools (automatic calling is off), so every
        call passes through our validation, ownership checks and confirmation rules.
        allow_calls=False forces a plain text answer (the final step of the loop). The tools stay
        declared because the history already contains calls to them."""
        types = self._types
        config = types.GenerateContentConfig(system_instruction=system, temperature=temperature, max_output_tokens=1500)
        if tools:
            config.tools = [
                types.Tool(
                    function_declarations=[
                        types.FunctionDeclaration(name=t.name, description=t.description, parameters_json_schema=t.parameters) for t in tools
                    ]
                )
            ]
            mode = types.FunctionCallingConfigMode.AUTO if allow_calls else types.FunctionCallingConfigMode.NONE
            config.tool_config = types.ToolConfig(function_calling_config=types.FunctionCallingConfig(mode=mode))
            config.automatic_function_calling = types.AutomaticFunctionCallingConfig(disable=True)

        # No backup model here: the history carries this model's own "thought signatures", which
        # another model may reject half-way through a conversation.
        response, _ = self._call(contents=[self._content(turn) for turn in turns], config=config, operation="generate_with_tools", allow_fallback=False)
        candidate = (response.candidates or [None])[0]
        content = getattr(candidate, "content", None)
        calls = [
            ToolCall(name=call.name, args=dict(call.args or {}), id=getattr(call, "id", None))
            for call in (response.function_calls or [])
        ]
        texts = [part.text for part in (getattr(content, "parts", None) or []) if getattr(part, "text", None) and not getattr(part, "thought", False)]
        text = "".join(texts).strip() or None
        if not calls and not text:
            raise AIInvalidResponseError()
        return AIResult(data=ModelStep(text=text, calls=calls, raw=content), model=self.model_name, usage=self._usage(response))

    def _content(self, turn: AgentTurn):
        types = self._types
        if turn.raw is not None:
            return turn.raw  # the model's own turn, thought signatures included
        if turn.results:
            return types.Content(
                role="user",
                parts=[types.Part(function_response=types.FunctionResponse(id=r.id, name=r.name, response=r.response)) for r in turn.results],
            )
        if turn.calls:
            return types.Content(role="model", parts=[types.Part(function_call=types.FunctionCall(id=c.id, name=c.name, args=c.args)) for c in turn.calls])
        return types.Content(role=turn.role, parts=[types.Part(text=turn.text or "")])

    # ---------- internals ----------

    def _call(self, *, contents, config, operation: str, allow_fallback: bool = True) -> tuple[Any, str]:
        """Returns (response, the model that answered).

        When the main model is overloaded even after the retries (Google 5xx), the same request
        goes once to the backup model: it runs on separate capacity, so it usually answers."""

        def ask(model: str):
            return self._guard(lambda: self._client.models.generate_content(model=model, contents=contents, config=config), operation=operation, model=model)

        try:
            return ask(self.model_name), self.model_name
        except AIUnavailableError as exc:
            if not (allow_fallback and self.fallback_model and getattr(exc, "overloaded", False)):
                raise
            logger.warning("Gemini %s overloaded on %s, using backup model %s", self.model_name, operation, self.fallback_model)
            return ask(self.fallback_model), self.fallback_model

    def _guard(self, request, *, operation: str, model: str | None = None, items: int | None = None):
        """Run one SDK request, measure it (monitoring) and translate every failure into our friendly AI errors.

        Temporary errors from Google (500/502/503/504, e.g. "model overloaded") are retried
        after a short, growing pause with a little randomness (so many users don't retry in
        lock-step). Each attempt is recorded, so monitoring shows how often retries happen.
        Quota (429) and request errors (400/401/403/404) are not retried: trying again can't help.
        """
        from google.genai import errors as genai_errors

        model = model or self.model_name
        for attempt in range(len(RETRY_DELAYS_SECONDS) + 1):
            started = time.perf_counter()
            try:
                response = request()
            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None)
                error = translate_api_error(exc)
                monitoring.record(operation=operation, model=model, started=started, success=False, error_code=f"{type(error).__name__}:{code or ''}", items=items)
                if code in RETRYABLE_STATUS_CODES and attempt < len(RETRY_DELAYS_SECONDS):
                    delay = RETRY_DELAYS_SECONDS[attempt] * random.uniform(0.8, 1.2)
                    logger.warning("Gemini %s on %s, retrying in %.1fs (attempt %s)", code, operation, delay, attempt + 1)
                    time.sleep(delay)
                    continue
                error.overloaded = code in RETRYABLE_STATUS_CODES  # lets _call switch to the backup model
                raise error from exc
            except Exception as exc:  # network problems, timeouts
                error = AITimeoutError() if "timeout" in type(exc).__name__.lower() else AIUnavailableError()
                if isinstance(error, AIUnavailableError):
                    logger.exception("Unexpected Gemini error")
                # The cause's CLASS name only (e.g. ConnectError): useful for monitoring, never contains data.
                monitoring.record(operation=operation, model=model, started=started, success=False, error_code=f"{type(error).__name__}:{type(exc).__name__}"[:64], items=items)
                raise error from exc
            monitoring.record(operation=operation, model=model, started=started, success=True, usage=self._usage(response), items=items)
            return response

    @staticmethod
    def _usage(response) -> TokenUsage:
        meta = getattr(response, "usage_metadata", None)
        if meta is None:
            return TokenUsage()
        return TokenUsage(
            prompt_tokens=getattr(meta, "prompt_token_count", None),
            output_tokens=getattr(meta, "candidates_token_count", None),
            total_tokens=getattr(meta, "total_token_count", None),
        )


def translate_api_error(exc) -> Exception:
    """Map Gemini HTTP errors to our user-friendly errors. Never leak the raw provider message."""
    code = getattr(exc, "code", None)
    logger.warning("Gemini API error %s: %s", code, getattr(exc, "message", exc))
    if code == 429:
        return AIRateLimitedError()
    if code in (401, 403):
        return AIUnavailableError("AI features aren't available right now. Please try again later.")  # details are in the server log (never shown to users)
    if code == 404:
        return AIUnavailableError("AI features aren't available right now. Please try again later.")
    if code == 400:
        return AIUnavailableError("The AI service could not process this request. Try shortening the text.")
    if code in (500, 502, 503, 504):
        return AIUnavailableError()
    return AIUnavailableError()


@lru_cache
def _cached_provider(api_key: str, model: str, timeout: int, embedding_model: str, fallback_model: str | None = None) -> GeminiProvider:
    return GeminiProvider(api_key, model, timeout, embedding_model, fallback_model)


def get_ai_provider() -> AIProvider:
    """FastAPI dependency. Tests override it with a fake provider."""
    settings = get_settings()
    if settings.GEMINI_API_KEY and not settings.gemini_key_valid:
        logger.error("GEMINI_API_KEY contains characters that are not allowed (often an invisible character copied with it)")
        raise AIUnavailableError("AI features aren't available right now. Please try again later.")
    if not settings.GEMINI_API_KEY:
        raise AINotConfiguredError()
    return _cached_provider(
        settings.GEMINI_API_KEY, settings.GEMINI_MODEL, settings.GEMINI_TIMEOUT_SECONDS, settings.GEMINI_EMBEDDING_MODEL, settings.GEMINI_FALLBACK_MODEL
    )


def get_optional_ai_provider() -> AIProvider | None:
    """Like get_ai_provider, but None instead of an error when AI isn't configured.

    Used where AI is a bonus, not the point (indexing after a resume upload):
    the upload must succeed even without an API key.
    """
    try:
        return get_ai_provider()
    except AINotConfiguredError:
        return None
