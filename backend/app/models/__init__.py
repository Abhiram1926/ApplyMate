"""Importing this package registers every model on Base.metadata.

Alembic and the tests import `app.models` so that ALL tables are known.
"""

from app.models.agent_action import AgentAction
from app.models.ai_analysis import AIAnalysis
from app.models.ai_usage import AIUsageEvent
from app.models.chat import ChatMessage, ChatSession
from app.models.company import Company
from app.models.document_chunk import DocumentChunk
from app.models.interview import Interview
from app.models.job_application import JobApplication
from app.models.platform import PasswordResetToken, PlatformSetting, RequestLog, SystemLog
from app.models.reminder import Reminder
from app.models.resume import Resume
from app.models.user import User
from app.models.user_profile import UserProfile

__all__ = [
    "AIAnalysis",
    "AIUsageEvent",
    "AgentAction",
    "ChatMessage",
    "ChatSession",
    "Company",
    "DocumentChunk",
    "Interview",
    "JobApplication",
    "PasswordResetToken",
    "PlatformSetting",
    "Reminder",
    "RequestLog",
    "Resume",
    "SystemLog",
    "User",
    "UserProfile",
]
