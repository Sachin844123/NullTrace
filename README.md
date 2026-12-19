# NullTrace

**Trace the unseen.**

NullTrace is a self-hosted workspace for reviewing existing application security assessments. A team can attach a report to a repository revision, filter its findings, discuss a remediation proposal and preserve the approval decision. An empty workspace contains no invented assessments.

![NullTrace home page](docs/landing-1440.png)

## Start locally

For **Docker Desktop with PostgreSQL 17**, follow the [PostgreSQL setup](docs/DEPLOY.md#postgresql) to create an untracked `.env`, then run the following command from the project root.

```sh
docker compose -f compose.yaml -f compose.postgres.yaml up -d --build --wait
```

Open [NullTrace](http://127.0.0.1:3000). PostgreSQL uses a named volume separate from the SQLite file. Use the same two Compose files for subsequent commands. Only one local stack can bind port 3000 at a time.

### Native Python and Node.js with SQLite

Use Python 3.12, Node.js 24 and npm. From the project root on Windows, start the API in one PowerShell terminal.

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.lock
.\.venv\Scripts\python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In a second terminal, start the web client.

```powershell
Set-Location web
npm.cmd ci
npm.cmd run build
npm.cmd run start -- --hostname 127.0.0.1 --port 3000
```

Open [NullTrace](http://127.0.0.1:3000) and select **Create workspace**. On macOS or Linux substitute `.venv/bin/python`, `cd web` and `npm` in the commands above. Use `npm run dev -- --hostname 127.0.0.1` for frontend development. To stop local services press Ctrl+C in each terminal. The SQLite file `nulltrace.db` persists in the project root.

For containers or PostgreSQL see the [deployment guide](docs/DEPLOY.md). Keep the service private. Anyone who can reach registration can create an independent workspace. There is no email verification or password recovery service.

After installation and the first web build, you can start both services with one command from the project root. This shortcut uses loopback HTTP and the local SQLite database regardless of database environment variables.

```powershell
.\.venv\Scripts\python run_local.py
```

## Review a release

1. Register a repository by name and language. Names and paths are labels only.
2. Choose **New assessment**, record revision, scope and methodology, then enter a finding, import a redacted JSON array, or save an assessment with zero findings. The [API guide](backend/README.md) lists the fields, limits and permissions. The CLI accepts an entire assessment object.
3. Filter by severity, language, repository, engine, CWE, status or minimum confidence. Open an assessment's evidence map to see which findings cite each file. Ctrl+K or Command+K searches pages, revisions and records.
4. Add a review note, set a status and save a remediation proposal. An administrator can approve the displayed version. An edit cancels approval. Approval never writes to repository files. Mark the issue fixed after independent verification.
5. Compare two records from the same repository. Matching uses the exact title, file, line and engine. A move can appear as one absent and one new record. For duplicate keys, pairs follow record order. Status reflects the most recent human review, so comparisons can change over time. Missing evidence is never proof of resolution.
6. Download a report in PDF, HTML, CSV, JSON or SARIF. See the [CLI and reporting guide](docs/cli.md), [sample PDF](docs/example.pdf) and [sample HTML](docs/example.html).

![Fresh dashboard before registration of the first repository](docs/dashboard.png)

## How the application fits together

```mermaid
flowchart LR
  Browser --> Web[Next.js and React]
  Web -->|same origin /api| API[FastAPI and Pydantic]
  CLI[Python CLI] --> API
  API --> DB[SQLAlchemy and Alembic]
  DB --> SQLite[(SQLite)]
  DB --> PG[(PostgreSQL)]
  API --> Review[Status and approval history]
  API --> Reports[Report renderers]
```

The client uses TypeScript, Tailwind CSS, TanStack Query, Framer Motion, Recharts and React Flow. The graphs and charts load on demand. Python renders reports directly. Each import is limited to 100 records and 1 MiB. The workspace loads a full snapshot of the team's assessments and displays findings in pages of 20. Dashboard totals count records across revisions, including recurring findings. The audit log retrieves 50 events per page, newest first.

## Scope and verification

This is a private-workspace application for previously documented findings. It does not retrieve source trees, run scanners, infer vulnerabilities with AI, apply patches, store model credentials or benchmark detection tools. The map represents submitted file references. There is no source-derived architecture graph. The app does not need queue workers, Redis or model services.

- [Implementation checklist](docs/PLAN.md)
- [Trust boundaries and verification history](docs/VERIFICATION.md)
- [Contributing and running tests](CONTRIBUTING.md)
- [API schema when running locally](http://127.0.0.1:8000/api/docs)

Released under the [MIT license](LICENSE).
