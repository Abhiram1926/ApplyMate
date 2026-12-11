"""Optional e-mail (password-reset links). Configured with SMTP_* settings; off when SMTP_HOST is empty.

TLS is always verified (ssl.create_default_context). The SMTP password comes from the
environment and is never logged.
"""

import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.core.config import get_settings

logger = logging.getLogger("applymate")


def email_enabled() -> bool:
    settings = get_settings()
    return bool(settings.SMTP_HOST and (settings.SMTP_FROM or settings.SMTP_USERNAME))


def send_email(to: str, subject: str, body: str) -> bool:
    """True if the message was handed to the mail server."""
    settings = get_settings()
    if not email_enabled():
        return False
    message = EmailMessage()
    message["From"] = settings.SMTP_FROM or settings.SMTP_USERNAME
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    try:
        context = ssl.create_default_context()
        if settings.SMTP_PORT == 465:
            with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, context=context, timeout=15) as server:
                _login_and_send(server, message)
        else:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
                if settings.SMTP_USE_TLS:
                    server.starttls(context=context)
                _login_and_send(server, message)
        return True
    except (smtplib.SMTPException, OSError) as exc:
        logger.warning("Could not send e-mail (%s)", type(exc).__name__)
        return False


def _login_and_send(server, message) -> None:
    settings = get_settings()
    if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
        server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
    server.send_message(message)
