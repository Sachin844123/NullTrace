# NullTrace records API

The API stores assessments supplied by a reviewer. File paths and evidence are treated as text. It never opens the named files, executes repository code, or contacts a repository host. An assessment with zero records documents an empty submission. It does not certify the repository.

## Run from the project root

Use a Python 3.12 environment with the root requirements installed.

```sh
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
python -m pytest backend/test_api.py
```

SQLite defaults to `sqlite:///./nulltrace.db` and runs Alembic migrations at startup. Use one API worker in this mode. Keep the database outside the served web root. For PostgreSQL set `DATABASE_URL` to a `postgresql+psycopg://` connection URL. Run `python -m alembic -c backend/alembic.ini upgrade head` once before starting the API. The deployment role needs migration permissions. The API role needs schema usage and table reads, writes and session deletions. Keep both credentials outside version control.

For local interactive docs open [Swagger UI](http://127.0.0.1:8000/api/docs), click Authorize, and enter `1` in the X-NullTrace field. Register or sign in on the same origin. Use [OpenAPI JSON](http://127.0.0.1:8000/api/openapi.json) for precise request schemas. The documentation UI requires its externally hosted JavaScript and CSS. Request bodies are JSON, limited to 1 MiB, and reject unknown fields. All POST and PATCH calls require `X-NullTrace: 1`. Preserve cookies between requests.

## Endpoints

All routes below start with `/api`. Dates are ISO 8601 UTC. IDs are opaque strings.

| Method | Path | Access and behavior |
| --- | --- | --- |
| GET | /health | Public API liveness only |
| POST | /register | Create an independent workspace with name, email, password and workspace. Returns the admin and sets a session cookie. |
| POST | /login | Email and password. Returns user and sets session. |
| POST | /logout | Ends this session. |
| POST | /password | Supply current and password. Revokes prior sessions and issues a replacement. |
| POST | /members | Admin supplies name, email, password and role of viewer or editor. Returns id. |
| GET | /state | Signed-in workspace snapshot with user, members (admin only), repositories, assessments including findings and history, and the latest 100 log events. |
| GET | /logs | Signed-in workspace log, newest first. Use offset and limit (default 50, max 200). |
| POST | /repositories | Admin or editor sends name and optional language and description. Returns id. |
| POST | /assessments | Admin or editor sends repository_id, revision, optional scope and methodology, and findings. Returns id and retained count. |
| PATCH | /findings/{id} | Admin or editor sends status, note or remediation. Send the displayed version to detect concurrent changes. Admin approves a saved revision separately. |
| GET | /reports/{id}.{fmt} | Any signed-in member downloads this workspace's assessment in pdf, json, html, csv or sarif. Each export creates a log event. |

An empty assessment is valid. Supply a real repository ID returned by the API.

```json
{
  "repository_id": "REPLACE_WITH_REPOSITORY_ID",
  "revision": "v1",
  "scope": "Release documentation",
  "methodology": "Manual review",
  "findings": []
}
```

Each submission allows up to 100 findings. Identical records within the submission collapse to one after validation. The original evidence fields cannot be edited. Each new record starts Open.

| Field | Constraint |
| --- | --- |
| title | 1–200 characters |
| file, line | 1–512 characters and positive integer |
| evidence | 1–4,000 characters, pre-redacted |
| engine | Reviewer or source label, 1–100 characters |
| confidence | Integer from 0 through 100 |
| severity | Critical, High, Medium, Low or Info |
| description, recommendation | Optional, up to 4,000 characters each |
| cwe, owasp | Optional, up to 50 and 150 characters respectively |
| cvss | Optional numeric 0–10 or null |

Use a status of Open, Confirmed, Under review, Fixed, False positive or Accepted risk. Notes allow 1,000 characters. A remediation permits 8,000. To approve a saved remediation, submit only `{"approve": true, "version": 2}` with the number from the current record. An outdated version returns 409. Editing the text revokes approval. Approval records a decision only. The API never changes source code. The history stores decisions and notes, without preserving earlier remediation text.

## Operating boundaries

- Passwords are 12–128 characters, hashed using Argon2id. The email address is unique across workspaces. Registration is open and creates a separate workspace even when the name matches another. There is no email verification or recovery service. Use a private network or restrict registration at the reverse proxy. Deliver initial member passwords privately and rotate them on first sign-in.
- Sessions last eight hours. The API stores a digest of the random session token. Cookies are HttpOnly and SameSite Strict, scoped to /api. Set `SECURE_COOKIE=1` when serving via HTTPS. Keep the web app and API on the same origin and do not add permissive cross-origin middleware.
- Roles are workspace-wide. A viewer can read all workspace evidence, logs and reports. User email addresses appear in activity history. The application scopes queries by workspace. PostgreSQL row-level policies are not configured.
- Avoid uploading credentials or personal data. A basic masking pass covers some obvious bearer strings and labeled values in records. Pre-redact every submission. The database and downloads contain readable evidence. Protect storage, backups, downloads and log retention outside the application.
- Request limits are per process and client IP, 600 requests per minute with a separate 30 per minute for account operations. Clients behind the same proxy can share this quota. Configure trusted forwarding and shared edge limits for multi-process deployments.
- This version targets small teams. The state endpoint loads the full record history. Plan for pagination of assessment data and a retention policy before large imports.
