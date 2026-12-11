from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("role IN ('user', 'admin')", name="role_valid"),)

    # Stored lower-cased by the auth service, so "A@x.com" and "a@x.com" are the same account.
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    # Argon2 hash like "$argon2id$v=19$m=65536,t=3,p=4$...". NEVER the plain password.
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(default=True)
    target_role: Mapped[str | None] = mapped_column(String(120))  # e.g. "Full Stack Developer"
    # "user" (job seeker) or "admin". Set ONLY by the server (create_admin command); never from a request.
    role: Mapped[str] = mapped_column(String(16), default="user", server_default=text("'user'"), index=True)
    # Part of every token. Logout, password change/reset and deactivation increase it, which makes
    # every token issued before that moment invalid at once (real server-side logout for JWTs).
    token_version: Mapped[int] = mapped_column(default=0, server_default=text("0"))
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # updated at most hourly

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"
