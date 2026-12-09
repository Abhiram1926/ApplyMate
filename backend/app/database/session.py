"""Database connection setup.

- `engine`       : manages a pool of connections to PostgreSQL.
- `SessionLocal` : a factory that creates a new Session (one "conversation" with the DB).
- `get_db`       : a FastAPI dependency that gives each request its own Session
                   and always closes it afterwards.
"""

import ipaddress
import logging
import socket
import time
from collections.abc import Generator

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,  # test a pooled connection before using it (avoids "stale connection" errors)
    connect_args={"connect_timeout": settings.DB_CONNECT_TIMEOUT},  # fail fast if PostgreSQL is down
)

logger = logging.getLogger("applymate.db")

# ---------- reliable host lookup ----------
# Before connecting, the database's NAME (e.g. ep-...neon.tech) must be turned into an IP address.
# Some home routers refuse many of these lookups ("getaddrinfo failed"), and then a request fails
# even though the database is fine. So we look the name up ourselves, retry a few times, and keep
# the last address that worked to use if every retry fails.
# We pass that address as libpq's `hostaddr`: TLS still uses `host` (Neon routes by that name, and
# with sslmode=verify-full the certificate is checked against it), only the lookup is skipped.
DNS_RETRY_DELAYS = (0.2, 0.5, 1.0)
_last_good_address: dict[str, str] = {}


def resolve_host(host: str, port: int = 5432) -> str | None:
    """An IP address for host (IPv4 preferred), retrying temporary lookup failures; None if unknown."""
    for attempt in range(len(DNS_RETRY_DELAYS) + 1):
        try:
            infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        except socket.gaierror:
            if attempt < len(DNS_RETRY_DELAYS):
                time.sleep(DNS_RETRY_DELAYS[attempt])
            continue
        addresses = [info[4][0] for info in infos]
        address = next((a for a in addresses if ":" not in a), addresses[0] if addresses else None)
        if address:
            _last_good_address[host] = address
            return address
    remembered = _last_good_address.get(host)
    if remembered:
        logger.warning("Could not look up %s; using its last known address", host)
    return remembered


def _is_ip_or_socket(host: str) -> bool:
    if host.startswith("/"):
        return True  # a local Unix socket
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


@event.listens_for(engine, "do_connect")
def _connect_with_reliable_lookup(dialect, connection_record, cargs, cparams):
    host = cparams.get("host")
    if not host or "hostaddr" in cparams or "," in host or _is_ip_or_socket(host):
        return None  # nothing to look up (or several hosts): the driver handles it as usual
    address = resolve_host(host, int(cparams.get("port") or 5432))
    if address:
        cparams["hostaddr"] = address
    return None  # continue with the normal connect, now without a lookup of its own


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db  # the endpoint runs here
    finally:
        db.close()  # runs even if the endpoint raised an error


def check_database_connection(db: Session) -> bool:
    """Run the simplest possible query. True = PostgreSQL answered."""
    try:
        db.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def pgvector_version(db: Session) -> str | None:
    """The installed pgvector version, or None. Semantic search and RAG need it."""
    try:
        return db.scalar(text("SELECT extversion FROM pg_extension WHERE extname = 'vector'"))
    except Exception:
        return None
