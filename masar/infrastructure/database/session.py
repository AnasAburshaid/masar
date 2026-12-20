"""SQLAlchemy engine and session management."""

from collections.abc import AsyncIterator, Generator, Iterator
from contextlib import asynccontextmanager, contextmanager
from contextvars import ContextVar, Token
from functools import lru_cache
import itertools
import threading
from typing import Any, cast

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, scoped_session, sessionmaker
from sqlalchemy.pool import StaticPool

from masar.config.settings import get_settings


class Base(DeclarativeBase):
    """Base declarative class for all SQLAlchemy database models."""

    pass


_REQUEST_SCOPE_ID: ContextVar[int | None] = ContextVar("masar_request_scope_id", default=None)
_SCOPE_COUNTER = itertools.count(1)
_SCOPED_REGISTRY_LOCK = threading.Lock()
_SCOPED_FACTORIES: dict[str, scoped_session[Session]] = {}


def _current_session_scope() -> int | tuple[str, int]:
    """Return active request scope ID inside requests/workers, else current thread identity."""
    req_id = _REQUEST_SCOPE_ID.get()
    if req_id is not None:
        return req_id
    return ("thread", threading.get_ident())


def enter_request_session_scope() -> Token[int | None]:
    """Bind a fresh unique SQLAlchemy session scope ID to the current execution context."""
    return _REQUEST_SCOPE_ID.set(next(_SCOPE_COUNTER))


def exit_request_session_scope(token: Token[int | None]) -> None:
    """Close and remove any scoped sessions created under the active request scope."""
    try:
        with _SCOPED_REGISTRY_LOCK:
            factories = list(_SCOPED_FACTORIES.values())
        for factory in factories:
            if factory.registry.has():
                factory.remove()
    finally:
        _REQUEST_SCOPE_ID.reset(token)


@contextmanager
def request_session_scope() -> Iterator[None]:
    """Synchronous context manager isolating DB sessions for a worker cycle or job."""
    token = enter_request_session_scope()
    try:
        yield
    finally:
        exit_request_session_scope(token)


@asynccontextmanager
async def async_request_session_scope() -> AsyncIterator[None]:
    """Async context manager isolating DB sessions for an HTTP request lifecycle."""
    token = enter_request_session_scope()
    try:
        yield
    finally:
        exit_request_session_scope(token)


def is_in_request_session_scope() -> bool:
    """Return True when executing inside an isolated request/worker session scope."""
    return _REQUEST_SCOPE_ID.get() is not None


def normalize_database_url(url: str) -> str:
    """Ensure standard postgresql:// URLs use psycopg2 driver."""
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+psycopg2://", 1)
    return url


@lru_cache()
def get_engine(database_url: str) -> Engine:
    """Create and cache a SQLAlchemy engine for a database URL."""
    url = normalize_database_url(database_url)
    connect_args: dict[str, Any] = {}
    engine_kwargs: dict[str, Any] = {}
    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        if url in ("sqlite://", "sqlite:///:memory:"):
            engine_kwargs["poolclass"] = StaticPool
    engine = create_engine(url, connect_args=connect_args, **engine_kwargs)
    if url.startswith("sqlite"):
        is_memory = url in ("sqlite://", "sqlite:///:memory:")

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=5000")
            if not is_memory:
                cursor.execute("PRAGMA journal_mode=WAL")
                cursor.execute("PRAGMA synchronous=NORMAL")
            cursor.close()

    return engine


def get_session_factory(database_url: str) -> sessionmaker[Session]:
    """Return a sessionmaker bound to the given database URL."""
    engine = get_engine(database_url)
    return sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_scoped_session(database_url: str) -> Session:
    """Return a scope-isolated Session proxy safe for concurrent FastAPI worker threads."""
    normalized = normalize_database_url(database_url)
    with _SCOPED_REGISTRY_LOCK:
        scoped = _SCOPED_FACTORIES.get(normalized)
        if scoped is None:
            scoped = scoped_session(
                get_session_factory(normalized),
                scopefunc=_current_session_scope,
            )
            _SCOPED_FACTORIES[normalized] = scoped
    return cast(Session, scoped)


def get_db(database_url: str | None = None) -> Generator[Session, None, None]:
    """Dependency helper yielding an active database session."""
    url = database_url or get_settings().database_url
    factory = get_session_factory(url)
    session = factory()
    try:
        yield session
    finally:
        session.close()
