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

import hashlib
import secrets
import uuid
from dataclasses import dataclass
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


@dataclass(frozen=True)
class TokenClaims:
    user_id: uuid.UUID
    scope: str  # "user" or "admin": which portal issued the token
    version: int  # must equal users.token_version, else the token was revoked (logout etc.)


def token_lifetime(scope: str, remember: bool) -> timedelta:
    settings = get_settings()
    if scope == "admin":
        return timedelta(hours=settings.ADMIN_REMEMBER_ME_EXPIRE_HOURS) if remember else timedelta(minutes=settings.ADMIN_TOKEN_EXPIRE_MINUTES)
    return timedelta(days=settings.REMEMBER_ME_EXPIRE_DAYS) if remember else timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)


def create_access_token(user_id: uuid.UUID, *, scope: str = "user", version: int = 0, remember: bool = False) -> tuple[str, int]:
    """Returns (token, expires_in_seconds).

    The role is NOT trusted from the token: every request reloads the user and checks
    users.role. `scope` only says which login page issued it, so an admin token can't be used
    on user APIs and a user token can never reach admin APIs, even if the role changed.
    """
    settings = get_settings()
    now = datetime.now(UTC)
    expires_delta = token_lifetime(scope, remember)
    payload = {
        "sub": str(user_id),  # "subject": who this token is about
        "type": "access",
        "scope": scope,
        "ver": version,
        "iat": now,  # issued at
        "exp": now + expires_delta,  # PyJWT rejects the token automatically after this
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, int(expires_delta.total_seconds())


def decode_token_claims(token: str) -> TokenClaims | None:
    """The token's claims, or None if it is invalid, expired or tampered with."""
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
        scope = payload.get("scope", "user")
        if scope not in ("user", "admin"):
            return None
        return TokenClaims(user_id=uuid.UUID(payload["sub"]), scope=scope, version=int(payload.get("ver", 0)))
    except (jwt.PyJWTError, ValueError, TypeError):
        return None


def decode_access_token(token: str) -> uuid.UUID | None:
    """Returns the user id, or None if the token is invalid, expired or tampered with."""
    claims = decode_token_claims(token)
    return claims.user_id if claims else None

def new_reset_secret() -> tuple[str, str]:
    """A one-time password-reset secret and its SHA-256 hash. Only the hash is stored."""
    secret = secrets.token_urlsafe(32)
    return secret, hash_reset_secret(secret)


def hash_reset_secret(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()
