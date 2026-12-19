"""Session lifecycle and lightweight, process-local request limits."""
import hashlib
import os
import secrets
import time
from collections import OrderedDict

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session
from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from .models import Login, User

hashes = PasswordHasher()
DUMMY = hashes.hash(secrets.token_urlsafe())
TTL = 8 * 3600
COOKIE = "nt_session"
BODY_LIMIT = 1_048_576


class Guard:
    """Reject cross-origin writes and bound JSON before FastAPI deserializes it."""

    def __init__(self, app):
        self.app = app
        self.windows = OrderedDict()

    def allowed(self, key, limit):
        now = time.monotonic()
        start, count = self.windows.pop(key, (now, 0))
        if now - start >= 60:
            start, count = now, 0
        self.windows[key] = start, count + 1
        if len(self.windows) > 4096:
            self.windows.popitem(last=False)
        return count < limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def error(status, detail):
            await JSONResponse({"detail": detail}, status_code=status)(scope, receive, send)

        headers = Headers(scope=scope)
        client = (scope.get("client") or ("local",))[0]
        path = scope["path"].rstrip("/")
        if not self.allowed((client, "all"), 600):
            return await error(429, "Request limit reached. Retry in a minute.")
        if scope["method"] not in {"GET", "HEAD", "OPTIONS"}:
            if headers.get("x-nulltrace") != "1" or headers.get("sec-fetch-site") == "cross-site":
                return await error(403, "A same-origin application request is required.")
            if path in {"/api/register", "/api/login", "/api/password", "/api/members"}:
                if not self.allowed((client, "auth"), 30):
                    return await error(429, "Account request limit reached. Retry in a minute.")
            body = bytearray()
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                if len(body) + len(message["body"]) > BODY_LIMIT:
                    return await error(413, "Request exceeds the 1 MiB limit.")
                body.extend(message["body"])
                if not message.get("more_body"):
                    break
            if body and headers.get("content-type", "").split(";")[0].strip() != "application/json":
                return await error(415, "Expected application/json.")
            original = receive
            sent = False

            async def replay():
                nonlocal sent
                if sent:
                    return await original()
                sent = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}

            receive = replay

        async def private(message):
            if message["type"] == "http.response.start":
                message["headers"].extend([
                    (b"cache-control", b"no-store"),
                    (b"x-content-type-options", b"nosniff"),
                    (b"x-frame-options", b"DENY"),
                    (b"referrer-policy", b"no-referrer"),
                ])
            await send(message)

        await self.app(scope, receive, private)


def database(request: Request):
    with Session(request.app.state.engine, expire_on_commit=False) as session:
        yield session


def verify(stored, supplied):
    try:
        return hashes.verify(stored, supplied)
    except VerificationError:
        return False


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def sign_in(db, response, user):
    now = int(time.time())
    db.execute(delete(Login).where(Login.expires_at <= now))
    token = secrets.token_urlsafe(32)
    db.add(Login(user_id=user.id, version=user.version, digest=digest(token), expires_at=now + TTL))
    response.set_cookie(COOKIE, token, max_age=TTL, secure=os.getenv("SECURE_COOKIE") == "1",
                        httponly=True, samesite="strict", path="/api")


def current(request: Request, db: Session = Depends(database)):
    user = db.scalar(select(User).join(Login).where(
        Login.digest == digest(request.cookies.get(COOKIE, "")),
        Login.expires_at > int(time.time()), Login.version == User.version,
    ))
    if not user:
        raise HTTPException(401, "Sign in to continue.")
    return user


def writer(user: User = Depends(current)):
    if user.role not in {"editor", "admin"}:
        raise HTTPException(403, "Editor access required.")
    return user


def admin(user: User = Depends(current)):
    if user.role != "admin":
        raise HTTPException(403, "Administrator access required.")
    return user
