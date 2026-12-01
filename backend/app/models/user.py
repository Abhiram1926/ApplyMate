from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"

    # Stored lower-cased by the auth service, so "A@x.com" and "a@x.com" are the same account.
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    # Argon2 hash like "$argon2id$v=19$m=65536,t=3,p=4$...". NEVER the plain password.
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(default=True)
    target_role: Mapped[str | None] = mapped_column(String(120))  # e.g. "Full Stack Developer"
