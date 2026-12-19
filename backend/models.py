"""Persistence. Assessment evidence is immutable. Decisions are recorded as events."""
import os
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import ForeignKey, Index, UniqueConstraint, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.pool import StaticPool


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./nulltrace.db")


def make_engine(url):
    options = {}
    if url.startswith("sqlite"):
        options["connect_args"] = {"check_same_thread": False}
        if url.endswith(":memory:"):
            options["poolclass"] = StaticPool
    engine = create_engine(url, pool_pre_ping=True, **options)
    if engine.dialect.name == "sqlite":
        @event.listens_for(engine, "connect")
        def enforce_keys(connection, _):
            connection.execute("PRAGMA foreign_keys = ON")
    return engine


class Base(DeclarativeBase):
    pass


class Record(Base):
    __abstract__ = True
    id: Mapped[str] = mapped_column(primary_key=True, default=lambda: uuid4().hex)


class Workspace(Record):
    __tablename__ = "workspaces"
    name: Mapped[str]


class Scoped(Record):
    __abstract__ = True
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id"), index=True)


class User(Scoped):
    __tablename__ = "users"
    name: Mapped[str]
    email: Mapped[str] = mapped_column(unique=True)
    role: Mapped[str]
    password_hash: Mapped[str]
    version: Mapped[int] = mapped_column(default=1)
    __mapper_args__ = {"version_id_col": version}


class Login(Base):
    __tablename__ = "logins"
    digest: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    version: Mapped[int]
    expires_at: Mapped[int] = mapped_column(index=True)


class Repository(Scoped):
    __tablename__ = "repositories"
    __table_args__ = (UniqueConstraint("workspace_id", "name"),)
    name: Mapped[str]
    language: Mapped[str]
    description: Mapped[str]
    created_at: Mapped[str] = mapped_column(default=timestamp)


class Assessment(Scoped):
    __tablename__ = "assessments"
    repository_id: Mapped[str] = mapped_column(ForeignKey("repositories.id"), index=True)
    revision: Mapped[str]
    scope: Mapped[str]
    methodology: Mapped[str]
    created_at: Mapped[str] = mapped_column(default=timestamp)


class Finding(Scoped):
    __tablename__ = "findings"
    __table_args__ = (UniqueConstraint("assessment_id", "fingerprint"),)
    assessment_id: Mapped[str] = mapped_column(ForeignKey("assessments.id"))
    fingerprint: Mapped[str]
    title: Mapped[str]
    description: Mapped[str]
    severity: Mapped[str]
    confidence: Mapped[int]
    cwe: Mapped[str]
    owasp: Mapped[str]
    cvss: Mapped[float | None]
    file: Mapped[str]
    line: Mapped[int]
    evidence: Mapped[str]
    engine: Mapped[str]
    recommendation: Mapped[str]
    status: Mapped[str] = mapped_column(default="Open")
    remediation: Mapped[str] = mapped_column(default="")
    approved: Mapped[bool] = mapped_column(default=False)
    version: Mapped[int] = mapped_column(default=1)
    __mapper_args__ = {"version_id_col": version}


class Event(Scoped):
    __tablename__ = "events"
    __table_args__ = (Index("ix_workspace_time", "workspace_id", "created_at"),)
    actor: Mapped[str]
    action: Mapped[str]
    created_at: Mapped[str] = mapped_column(default=timestamp)
    finding_id: Mapped[str | None] = mapped_column(ForeignKey("findings.id"), index=True)
