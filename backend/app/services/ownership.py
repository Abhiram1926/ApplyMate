"""The single most important security helper in the app.

Every read/update/delete of a user-owned row goes through `get_owned`, which
loads the row ONLY IF it belongs to the current user. Otherwise -> 404.

Why 404 and not 403 ("forbidden")? A 403 would confirm that the id EXISTS
(just not yours). 404 reveals nothing about other users' data.
"""

import uuid
from typing import TypeVar

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models import User

ModelT = TypeVar("ModelT")


def get_owned(db: Session, model: type[ModelT], object_id: uuid.UUID, user: User, label: str | None = None) -> ModelT:
    obj = db.scalar(select(model).where(model.id == object_id, model.user_id == user.id))
    if obj is None:
        raise NotFoundError(f"{label or model.__name__} not found")
    return obj
