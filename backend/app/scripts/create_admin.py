"""Create (or re-enable) an ApplyMate administrator account.

    python -m app.scripts.create_admin --email admin@yourdomain.com --name "Your Name"

The password is typed in (hidden) and asked twice; nothing is stored in code or shell history.
For automated setups (CI, Docker) set ADMIN_PASSWORD in the environment instead.

Administrator accounts are separate from job-seeker accounts: an existing job-seeker e-mail
is NOT turned into an admin unless you pass --promote (that account then loses access to the
user portal, because the two portals are separate).
"""

import argparse
import getpass
import os
import sys

from sqlalchemy import select

from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models import User
from app.schemas.auth import _check_password_strength
from app.services.auth_service import normalize_email
from app.services.system_log import log_event

MIN_ADMIN_PASSWORD = 12


def read_password() -> str:
    from_env = os.environ.get("ADMIN_PASSWORD")
    if from_env:
        return from_env
    first = getpass.getpass(f"Admin password (at least {MIN_ADMIN_PASSWORD} characters, letters and numbers): ")
    if first != getpass.getpass("Repeat the password: "):
        sys.exit("The passwords don't match. Nothing was changed.")
    return first


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create an ApplyMate administrator.")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--promote", action="store_true", help="turn an existing job-seeker account into an administrator")
    args = parser.parse_args(argv)

    email = normalize_email(args.email)
    if "@" not in email or len(args.name.strip()) < 2:
        sys.exit("Give a valid --email and a --name of at least 2 characters.")
    password = read_password()
    try:
        _check_password_strength(password)
    except ValueError as exc:
        sys.exit(str(exc))
    if len(password) < MIN_ADMIN_PASSWORD:
        sys.exit(f"Admin passwords must be at least {MIN_ADMIN_PASSWORD} characters.")

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user and user.role != "admin" and not args.promote:
            sys.exit(f"{email} is a job-seeker account. Use another e-mail, or pass --promote to convert it (it then loses user-portal access).")
        if user is None:
            user = User(email=email, full_name=args.name.strip(), password_hash=hash_password(password), role="admin")
            db.add(user)
            action = "created"
        else:
            user.role = "admin"
            user.is_active = True
            user.full_name = args.name.strip()
            user.password_hash = hash_password(password)
            user.token_version += 1  # old sessions end
            action = "updated"
        db.flush()
        log_event(db, category="admin", event=f"admin_{action}", message=f"Administrator account {action} from the command line", user_id=user.id, commit=False)
        db.commit()
    print(f"Administrator {email} {action}. Sign in at /admin/login.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
