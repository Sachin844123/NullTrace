"""Tenant-scoped management of supplied assessment records."""
import hashlib
import json
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from alembic import command
from alembic.config import Config
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import APIKeyHeader
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from . import schemas as schema
from .models import (
    DATABASE_URL, Assessment, Event, Finding, Login, Repository,
    User, Workspace, make_engine,
)
from .security import (
    COOKIE, DUMMY, Guard, admin, current, database, digest, hashes, sign_in,
    verify, writer,
)


def migrate(engine):
    cfg = Config(str(Path(__file__).with_name("alembic.ini")))
    with engine.begin() as conn:
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")


def create_app(url=DATABASE_URL):
    @asynccontextmanager
    async def lifespan(app):
        engine = make_engine(url)
        app.state.engine = engine
        try:
            if engine.dialect.name == "sqlite":
                migrate(engine)
            yield
        finally:
            engine.dispose()

    app = FastAPI(title="NullTrace", lifespan=lifespan, docs_url="/api/docs",
                  redoc_url=None, openapi_url="/api/openapi.json")
    app.add_middleware(Guard)
    app.include_router(routes)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        # Validation inputs may contain passwords and must never be reflected.
        error = exc.errors()[0]
        field = ".".join(str(x) for x in error["loc"][1:] if isinstance(x, int) or
                         str(x) in FIELD_NAMES)
        return JSONResponse({"detail": f"Invalid {field or 'request'}. Check the input format and limits."}, 422)

    @app.exception_handler(IntegrityError)
    async def conflict(request, exc):
        return JSONResponse({"detail": "The account or record already exists."}, 409)

    @app.exception_handler(StaleDataError)
    async def outdated(request, exc):
        return JSONResponse({"detail": "The record changed. Refresh and retry."}, 409)

    return app


FIELD_NAMES = set().union(*(model.model_fields for model in (
    schema.Registration, schema.Member, schema.PasswordChange, schema.NewRepository,
    schema.ImportedFinding, schema.Import, schema.Update,
)))
request_header = APIKeyHeader(name="X-NullTrace", auto_error=False,
                              description="Enter 1 for same-origin writes. Access requires a session cookie.")
routes = APIRouter(prefix="/api", dependencies=[Depends(request_header)])
DB = Annotated[Session, Depends(database)]
Reader = Annotated[User, Depends(current)]
Writer = Annotated[User, Depends(writer)]
Administrator = Annotated[User, Depends(admin)]


def public(user, workspace):
    return dict(id=user.id, name=user.name, email=user.email, role=user.role, workspace=workspace)


def record(db, user, action, finding=None):
    db.add(Event(workspace_id=user.workspace_id, actor=user.email, action=action,
                 finding_id=finding.id if finding else None))


def owned(model, user):
    return select(model).where(model.workspace_id == user.workspace_id)


def get_owned(db, model, user, identifier):
    item = db.scalar(owned(model, user).where(model.id == identifier))
    if item is None:
        raise HTTPException(404, "Record not found.")
    return item


def create_user(db, data, workspace_id, role):
    user = User(name=data.name, email=data.email, workspace_id=workspace_id,
                role=role, password_hash=hashes.hash(data.password))
    db.add(user)
    db.flush()
    return user


@routes.get("/health")
def health():
    return {"ok": True}


@routes.post("/register", status_code=201)
def register(data: schema.Registration, db: DB, response: Response):
    workspace = Workspace(name=data.workspace)
    db.add(workspace)
    db.flush()
    user = create_user(db, data, workspace.id, "admin")
    sign_in(db, response, user)
    record(db, user, "Created workspace")
    db.commit()
    return public(user, workspace.name)


@routes.post("/login")
def login(data: schema.Credentials, db: DB, response: Response):
    user = db.scalar(select(User).where(User.email == data.email))
    if not verify(user.password_hash if user else DUMMY, data.password) or not user:
        raise HTTPException(401, "Email or password is incorrect.")
    workspace = db.get(Workspace, user.workspace_id)
    sign_in(db, response, user)
    record(db, user, "Signed in")
    db.commit()
    return public(user, workspace.name)


@routes.post("/logout")
def logout(request: Request, response: Response, db: DB, user: Reader):
    db.execute(delete(Login).where(Login.digest == digest(request.cookies[COOKIE])))
    response.delete_cookie(COOKIE, path="/api")
    record(db, user, "Signed out")
    db.commit()
    return {"ok": True}


@routes.post("/password")
def password(data: schema.PasswordChange, response: Response, db: DB, user: Reader):
    if not verify(user.password_hash, data.current):
        raise HTTPException(403, "Current password is incorrect.")
    user.password_hash = hashes.hash(data.password)
    db.flush()
    db.execute(delete(Login).where(Login.user_id == user.id))
    sign_in(db, response, user)
    record(db, user, "Changed password and revoked previous sessions")
    db.commit()
    return {"ok": True}


@routes.post("/members", status_code=201)
def add_member(data: schema.Member, db: DB, user: Administrator):
    member = create_user(db, data, user.workspace_id, data.role)
    record(db, user, f"Added {member.email} as {member.role}")
    db.commit()
    return {"id": member.id}


@routes.post("/repositories", status_code=201)
def add_repository(data: schema.NewRepository, db: DB, user: Writer):
    repo = Repository(workspace_id=user.workspace_id, **data.model_dump())
    db.add(repo)
    record(db, user, f"Registered repository {repo.name}")
    db.commit()
    return {"id": repo.id}


@routes.post("/assessments", status_code=201)
def add_assessment(data: schema.Import, db: DB, user: Writer):
    repo = get_owned(db, Repository, user, data.repository_id)
    assessment = Assessment(workspace_id=user.workspace_id,
                            **data.model_dump(exclude={"findings"}))
    db.add(assessment)
    db.flush()
    seen = set()
    for entry in data.findings:
        values = entry.model_dump()
        fingerprint = hashlib.sha256(json.dumps(values, sort_keys=True).encode()).hexdigest()
        if fingerprint in seen:
            continue
        seen.add(fingerprint)
        finding = Finding(workspace_id=user.workspace_id, assessment_id=assessment.id,
                          fingerprint=fingerprint, **values)
        db.add(finding)
        db.flush()
        record(db, user, f"Imported {entry.title} as Open", finding)
    record(db, user, f"Imported {repo.name} at {data.revision} with {len(seen)} findings")
    db.commit()
    return {"id": assessment.id, "count": len(seen)}


@routes.patch("/findings/{identifier}")
def update_finding(identifier: str, data: schema.Update, db: DB, user: Writer):
    item = get_owned(db, Finding, user, identifier)
    if data.version is not None and data.version != item.version:
        raise HTTPException(409, "The record changed. Refresh and retry.")
    changes = []
    if data.approve:
        if user.role != "admin":
            raise HTTPException(403, "Only administrators may approve a remediation.")
        if data.version is None or data.remediation is not None or not item.remediation:
            raise HTTPException(422, "Review the saved remediation and supply its version separately.")
        if not item.approved:
            item.approved = True
            changes.append(f"Approved remediation version {item.version}")
    if data.remediation is not None and data.remediation != item.remediation:
        item.remediation = data.remediation
        changes.append("Updated remediation" if data.remediation else "Cleared remediation")
        if item.approved:
            item.approved = False
            changes.append("Removed approval")
    if data.status and data.status != item.status:
        changes.append(f"{item.status} → {data.status}")
        item.status = data.status
    if data.note:
        changes.append(data.note)
    if not changes:
        raise HTTPException(422, "No changes to save.")
    record(db, user, item.title + " · " + " · ".join(changes), item)
    db.commit()
    return {"id": item.id, "version": item.version}


def event_dict(event):
    return dict(created_at=event.created_at, actor=event.actor, action=event.action)


def repo_dict(repo):
    return dict(id=repo.id, name=repo.name, language=repo.language, description=repo.description)


def assessments(db, user, identifier=None):
    records = owned(Assessment, user).order_by(Assessment.created_at.desc())
    findings = owned(Finding, user)
    history = owned(Event, user).where(Event.finding_id.is_not(None))
    if identifier is not None:
        records = records.where(Assessment.id == identifier)
        findings = findings.where(Finding.assessment_id == identifier)
        history = history.join(Finding).where(Finding.assessment_id == identifier,
                                              Finding.workspace_id == user.workspace_id)
    results = {
        row.id: dict(id=row.id, repository_id=row.repository_id, revision=row.revision,
                     created_at=row.created_at, scope=row.scope, methodology=row.methodology,
                     findings=[])
        for row in db.scalars(records)
    }
    items = {}
    for item in db.scalars(findings):
        if item.assessment_id not in results:
            continue
        values = {name: getattr(item, name) for name in schema.ImportedFinding.model_fields}
        items[item.id] = dict(**values, id=item.id, status=item.status, version=item.version,
                              remediation=item.remediation, approved=item.approved, history=[])
        results[item.assessment_id]["findings"].append(items[item.id])
    for event in db.scalars(history.order_by(Event.created_at.desc())):
        if event.finding_id in items:
            items[event.finding_id]["history"].append(event_dict(event))
    return list(results.values())


def get_logs(db, user, offset, limit):
    events = owned(Event, user).order_by(Event.created_at.desc(), Event.id.desc())
    return [event_dict(e) for e in db.scalars(events.offset(offset).limit(limit))]


@routes.get("/logs")
def logs(db: DB, user: Reader, offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200)):
    return get_logs(db, user, offset, limit)


@routes.get("/state")
def state(db: DB, user: Reader):
    workspace = db.get(Workspace, user.workspace_id)
    members = [public(m, workspace.name) for m in db.scalars(owned(User, user))] if user.role == "admin" else []
    repos = db.scalars(owned(Repository, user).order_by(Repository.created_at.desc()))
    return dict(user=public(user, workspace.name), members=members,
                repositories=[repo_dict(r) for r in repos], assessments=assessments(db, user),
                logs=get_logs(db, user, 0, 100))


@routes.get("/reports/{identifier}.{fmt}")
def report(identifier: str, fmt: Literal["pdf", "json", "csv", "html", "sarif"], db: DB, user: Reader):
    from .reports import render_report

    rows = assessments(db, user, identifier)
    if not rows:
        raise HTTPException(404, "Assessment not found.")
    assessment = rows[0]
    repo = get_owned(db, Repository, user, assessment["repository_id"])
    content, mime = render_report(assessment, repo_dict(repo), fmt)
    record(db, user, f"Exported {fmt.upper()} report for {repo.name} at {assessment['revision']}")
    db.commit()
    return Response(content, media_type=mime, headers={
        "Content-Disposition": f'attachment; filename="nulltrace-{assessment["id"]}.{fmt}"',
        "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    })


app = create_app()
