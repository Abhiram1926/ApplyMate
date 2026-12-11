"""My Profile (/api/v1/profile) and the platform notice shown to signed-in users."""

from fastapi import APIRouter

from app.api.deps import CurrentUser, DbSession
from app.models import UserProfile
from app.schemas.profile import PlatformNotice, ProfileData, ProfileRead
from app.services import platform_service

router = APIRouter(tags=["Profile"])


@router.get("/profile", response_model=ProfileRead)
def read_profile(user: CurrentUser, db: DbSession):
    """Your career profile. Empty until you save it the first time."""
    profile = db.get(UserProfile, user.id)
    return profile if profile else ProfileRead()


@router.put("/profile", response_model=ProfileRead)
def save_profile(data: ProfileData, user: CurrentUser, db: DbSession):
    profile = db.get(UserProfile, user.id) or UserProfile(user_id=user.id)
    for field, value in data.model_dump().items():
        setattr(profile, field, value)
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/platform/notice", response_model=PlatformNotice)
def platform_notice(user: CurrentUser, db: DbSession):
    """The announcement an administrator set (Platform settings), if any."""
    return PlatformNotice(announcement=(platform_service.get_setting(db, "user_announcement") or None))
