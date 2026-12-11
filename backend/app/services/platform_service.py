"""Platform settings an admin can change without a redeploy.

Each setting has a default here; the platform_settings table only stores values an admin changed.
Every setting is really enforced by the backend (not just shown in the UI):
  registration_open             -> POST /auth/register refuses new accounts when False
  ai_features_enabled           -> every AI endpoint answers 503 with a friendly message when False
  ai_daily_token_limit_per_user -> the per-user daily AI budget (None = the server default)
  user_announcement             -> a banner shown to every signed-in user (empty = none)
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import PlatformSetting

DEFAULTS: dict[str, object] = {
    "registration_open": True,
    "ai_features_enabled": True,
    "ai_daily_token_limit_per_user": None,
    "user_announcement": "",
}


def all_settings(db: Session) -> dict[str, object]:
    stored = {row.key: row.value for row in db.scalars(select(PlatformSetting).where(PlatformSetting.key.in_(DEFAULTS)))}
    return {key: stored.get(key, default) for key, default in DEFAULTS.items()}


def get_setting(db: Session, key: str):
    row = db.get(PlatformSetting, key)
    return DEFAULTS[key] if row is None else row.value


def update_settings(db: Session, changes: dict[str, object], admin_id: uuid.UUID) -> dict[str, object]:
    for key, value in changes.items():
        if key not in DEFAULTS:
            continue
        row = db.get(PlatformSetting, key)
        if row is None:
            db.add(PlatformSetting(key=key, value=value, updated_by=admin_id))
        else:
            row.value = value
            row.updated_by = admin_id
    db.commit()
    return all_settings(db)


def ai_daily_token_limit(db: Session) -> int:
    override = get_setting(db, "ai_daily_token_limit_per_user")
    return int(override) if override is not None else get_settings().AI_DAILY_TOKEN_LIMIT_PER_USER
