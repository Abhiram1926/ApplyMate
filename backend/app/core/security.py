"""Password hashing (Argon2) and access tokens (JWT).

PASSWORDS
---------
We never store passwords, only a one-way Argon2 *hash*. On login we hash the
attempt and compare. Argon2id (winner of the Password Hashing Competition) is
deliberately slow and memory-hungry, so an attacker who steals the database can't
try billions of guesses per second. Each hash includes a random *salt*, so two
users with the same password get different hashes.

TOKENS
------
After login we issue a JWT: three base64 parts "header.payload.signature".
The payload contains the user id (`sub`) and an expiry (`exp`). The signature is an
HMAC made with JWT_SECRET_KEY, so anyone can READ a token but nobody without the
secret can FORGE or MODIFY one. Never put secrets inside a JWT payload.
"""

import uuid
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.core.config import get_settings

_password_hasher = PasswordHasher()  # argon2id with library-recommended parameters

# A real hash of a random string, used to spend the same time when an email doesn't
# exist, so attackers can't discover registered emails by measuring response time.
DUMMY_HASH = _password_hasher.hash(uuid.uuid4().hex)


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    """True when hashing parameters were strengthened since this hash was made."""
    return _password_hasher.check_needs_rehash(password_hash)


def create_access_token(user_id: uuid.UUID) -> tuple[str, int]:
    """Returns (token, expires_in_seconds)."""
    settings = get_settings()
    now = datetime.now(UTC)
    expires_delta = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),  # "subject": who this token is about
        "type": "access",
        "iat": now,  # issued at
        "exp": now + expires_delta,  # PyJWT rejects the token automatically after this
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, int(expires_delta.total_seconds())


def decode_access_token(token: str) -> uuid.UUID | None:
    """Returns the user id, or None if the token is invalid, expired or tampered with."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],  # explicit list: blocks "alg=none" attacks
            options={"require": ["exp", "sub", "iat"]},
        )
        if payload.get("type") != "access":
            return None
        return uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, ValueError):
        return None
