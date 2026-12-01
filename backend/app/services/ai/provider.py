"""The ONLY place that talks to Google Gemini.

Everything else calls `AIProvider.generate_json(...)` / `generate_text(...)`.
Benefits:
  - tests replace the provider with a fake (no network, no cost, deterministic),
  - switching models/providers later changes one file,
  - every call gets the same timeout, error translation, validation and token tracking.

The API key is read from the server environment. It never reaches the browser.
"""

import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Generic, Protocol, TypeVar

from pydantic import BaseModel, ValidationError

from app.core.config import get_settings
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


class AIProvider(Protocol):
    model_name: str

    def generate_json(self, *, system: str, prompt: str, schema: type[T], temperature: float = 0.2) -> AIResult[T]: ...

    def generate_text(self, *, system: str, turns: list[ChatTurn], temperature: float = 0.5) -> AIResult[str]: ...


class GeminiProvider:
    def __init__(self, api_key: str, model_name: str, timeout_seconds: int):
        from google import genai
        from google.genai import types

        self._types = types
        self.model_name = model_name
        self._client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_seconds * 1000),  # milliseconds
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
            response = self._call(contents=prompt, config=config)
            try:
                data = schema.model_validate_json(response.text or "")
                return AIResult(data=data, model=self.model_name, usage=self._usage(response))
            except ValidationError:
                logger.warning("Gemini returned JSON that failed validation (attempt %s)", attempt)
        raise AIInvalidResponseError()

    def generate_text(self, *, system: str, turns: list[ChatTurn], temperature: float = 0.5) -> AIResult[str]:
        types = self._types
        contents = [types.Content(role=turn.role, parts=[types.Part(text=turn.text)]) for turn in turns]
        config = types.GenerateContentConfig(system_instruction=system, temperature=temperature, max_output_tokens=1500)
        response = self._call(contents=contents, config=config)
        text = (response.text or "").strip()
        if not text:
            raise AIInvalidResponseError()
        return AIResult(data=text, model=self.model_name, usage=self._usage(response))

    # ---------- internals ----------

    def _call(self, *, contents, config):
        from google.genai import errors as genai_errors

        try:
            return self._client.models.generate_content(model=self.model_name, contents=contents, config=config)
        except genai_errors.APIError as exc:
            raise translate_api_error(exc) from exc
        except Exception as exc:  # network problems, timeouts
            if "timeout" in type(exc).__name__.lower():
                raise AITimeoutError() from exc
            logger.exception("Unexpected Gemini error")
            raise AIUnavailableError() from exc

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
        return AIUnavailableError("The AI service rejected the API key. Check GEMINI_API_KEY.")
    if code == 404:
        return AIUnavailableError("The configured AI model is not available. Check GEMINI_MODEL.")
    if code == 400:
        return AIUnavailableError("The AI service could not process this request. Try shortening the text.")
    if code in (500, 502, 503, 504):
        return AIUnavailableError()
    return AIUnavailableError()


@lru_cache
def _cached_provider(api_key: str, model: str, timeout: int) -> GeminiProvider:
    return GeminiProvider(api_key, model, timeout)


def get_ai_provider() -> AIProvider:
    """FastAPI dependency. Tests override it with a fake provider."""
    settings = get_settings()
    if not settings.GEMINI_API_KEY:
        raise AINotConfiguredError()
    return _cached_provider(settings.GEMINI_API_KEY, settings.GEMINI_MODEL, settings.GEMINI_TIMEOUT_SECONDS)
