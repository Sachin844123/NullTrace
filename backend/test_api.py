"""Use disposable SQLite databases and deliberately generic input records."""
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from backend.main import create_app
from backend.models import Login, User

ADMIN = dict(email="admin@example.test", password="sample passphrase")
HEADER = {"X-NullTrace": "1"}
ENTRY = dict(title="Record A", file="example.txt", line=1, evidence="example text",
             engine="Reviewer", confidence=90, severity="Info")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("SECURE_COOKIE", "0")
    with TestClient(create_app("sqlite:///:memory:")) as c:
        c.headers.update(HEADER)
        yield c


@pytest.fixture
def admin(client):
    result = client.post("/api/register", json=dict(**ADMIN, workspace="Review", name="Alice"))
    assert result.status_code == 201, result.text
    assert "httponly" in result.headers["set-cookie"].lower()
    assert "samesite=strict" in result.headers["set-cookie"].lower()
    assert "password" not in result.text
    return client


@pytest.fixture
def imported(admin):
    repo = admin.post("/api/repositories", json={"name": "review"}).json()["id"]
    response = admin.post("/api/assessments", json=dict(
        repository_id=repo, revision="baseline", findings=[ENTRY, ENTRY]))
    assert response.status_code == 201, response.text
    assert response.json()["count"] == 1
    row = admin.get("/api/state").json()["assessments"][0]
    assert len(row["findings"]) == 1 and row["findings"][0]["status"] == "Open"
    return row


def test_sessions(admin):
    cookie = admin.cookies["nt_session"]
    with Session(admin.app.state.engine) as db:
        assert db.scalar(select(User.password_hash)).startswith("$argon2id$")
        assert cookie != db.scalar(select(Login.digest))
    assert admin.post("/api/password", json={"current": "invalid password", "password": "valid password"}).status_code == 403
    assert admin.post("/api/password", json={"current": ADMIN["password"], "password": "valid password"}).is_success
    assert admin.get("/api/state").is_success
    admin.cookies.clear()
    assert admin.get("/api/state", headers={"Cookie": f"nt_session={cookie}"}).status_code == 401
    assert admin.post("/api/login", json=ADMIN).status_code == 401
    assert admin.post("/api/login", json=dict(ADMIN, password="valid password")).is_success
    assert admin.post("/api/logout").is_success
    assert admin.get("/api/state").status_code == 401


def test_expiration(admin):
    with Session(admin.app.state.engine) as db:
        db.execute(update(Login).values(expires_at=int(time.time()) - 1))
        db.commit()
    assert admin.get("/api/state").status_code == 401


def test_request_limits(client):
    assert client.post("/api/register", headers={"X-NullTrace": ""}, json={}).status_code == 403
    assert client.post("/api/login", headers={"Sec-Fetch-Site": "cross-site"}, json={}).status_code == 403
    assert client.post("/api/repositories", content=b"x" * (1024**2 + 1)).status_code == 413
    assert client.post("/api/repositories", content="not json").status_code == 415
    for _ in range(30):
        res = client.post("/api/login", json={"password": "private"})
        assert res.status_code == 422 and "private" not in res.text
    assert client.post("/api/login", json={}).status_code == 429


def test_tenant_isolation(admin, imported):
    assert admin.post("/api/register", json=dict(ADMIN, name="Same", workspace="Review")).status_code == 409
    admin.post("/api/logout")
    admin.post("/api/register", json=dict(ADMIN, email="other@example.test", name="Other", workspace="Review"))
    snapshot = admin.get("/api/state").json()
    assert snapshot["assessments"] == snapshot["repositories"] == []
    assert len(snapshot["logs"]) == len(snapshot["members"]) == 1
    assert admin.get(f"/api/reports/{imported['id']}.json").status_code == 404
    assert admin.patch(f"/api/findings/{imported['findings'][0]['id']}", json={"status": "Fixed"}).status_code == 404
    res = admin.post("/api/assessments", json=dict(repository_id=imported["repository_id"], revision="v2", findings=[]))
    assert res.status_code == 404


def test_roles(admin, imported):
    url = "/api/findings/" + imported["findings"][0]["id"]
    for role in ["viewer", "editor"]:
        credentials = dict(ADMIN, email=f"{role}@example.test")
        data = dict(credentials, name=role, role=role)
        assert admin.post("/api/members", json=data).status_code == 201
        assert admin.post("/api/login", json=credentials).is_success
        state = admin.get("/api/state").json()
        assert not state["members"] and state["assessments"] == [imported]
        assert admin.post("/api/members", json=data).status_code == 403
        assert admin.patch(url, json={"status": "Fixed"}).status_code == (403 if role == "viewer" else 200)
        assert admin.patch(url, json={"approve": True}).status_code == 403
        assert admin.post("/api/login", json=ADMIN).is_success


def test_approval_and_history(admin, imported):
    url = "/api/findings/" + imported["findings"][0]["id"]
    assert admin.patch(url, json={"approve": True, "version": 1}).status_code == 422
    assert admin.patch(url, json={"remediation": "Change text", "note": "token=hidden"}).is_success
    assert admin.patch(url, json={"approve": True, "version": 1}).status_code == 409
    assert admin.patch(url, json={"approve": True, "version": 2}).is_success
    assert admin.get("/api/state").json()["assessments"][0]["findings"][0]["approved"]
    assert admin.patch(url, json={"remediation": "New plan"}).is_success
    response = admin.get("/api/state")
    assert "hidden" not in response.text and "[redacted]" in response.text
    item = response.json()["assessments"][0]["findings"][0]
    assert len(item["history"]) == 4 and not item["approved"]
    assert admin.get("/api/logs?offset=1&limit=2").json() == response.json()["logs"][1:3]


def test_import_validation(admin, imported):
    body = dict(repository_id=imported["repository_id"], revision="v2")
    for changes in [{"severity": "Other"}, {"line": 0}, {"evidence": " "},
                    {"confidence": 101}, {"cvss": -1}, {"status": "Fixed"}]:
        data = dict(body, findings=[dict(ENTRY, **changes)])
        assert admin.post("/api/assessments", json=data).status_code == 422
    assert admin.post("/api/assessments", json=dict(body, findings=[ENTRY]*101)).status_code == 422
    assert admin.post("/api/assessments", json=dict(body, findings=[])).status_code == 201
    assert len(admin.get("/api/state").json()["assessments"]) == 2


def test_reports(admin, imported):
    for fmt in ["html", "json", "pdf", "csv", "sarif"]:
        response = admin.get(f"/api/reports/{imported['id']}.{fmt}")
        assert response.status_code == 200 and response.content
        assert response.headers["content-disposition"].startswith("attachment")
        assert response.headers["cache-control"] == "no-store"
