"""AI-specific errors, each mapped to a helpful HTTP status + message by our error handler."""

from app.core.errors import AppError, BadGatewayError, RateLimitError, ServiceUnavailableError


class AINotConfiguredError(ServiceUnavailableError):
    code = "ai_not_configured"

    def __init__(self):
        # Users see a friendly message; admins see "AI service: Not configured" in System status.
        super().__init__("AI features aren't available right now. Please try again later.")


class AIRateLimitedError(RateLimitError):
    code = "ai_rate_limited"

    def __init__(self, message: str = "The AI service is busy or your quota is used up. Please wait a minute and try again."):
        super().__init__(message, headers={"Retry-After": "60"})


class AITimeoutError(ServiceUnavailableError):
    code = "ai_timeout"

    def __init__(self):
        super().__init__("The AI took too long to respond. Please try again.")


class AIUnavailableError(ServiceUnavailableError):
    code = "ai_unavailable"

    def __init__(self, message: str = "The AI service is temporarily unavailable. Please try again later."):
        super().__init__(message)


class AIInvalidResponseError(BadGatewayError):
    code = "ai_invalid_response"

    def __init__(self):
        super().__init__("The AI returned an unexpected answer. Please try again.")


class AIInputError(AppError):
    code = "ai_input_error"
