# Contributing to NullTrace

Use an isolated local workspace. Never attach real evidence, personal information, API credentials, production logs or database files to issues, screenshots or pull requests.

Start with the [local installation](README.md). Stop existing services on ports 8000 and 3100 before running Playwright. Run these checks from the repository root on Windows.

```powershell
.\.venv\Scripts\python -m pytest -q
Set-Location web
npm.cmd run build
npm.cmd test
```

On Linux use the activated virtual environment and run `npx playwright install --with-deps chromium` before testing. Windows tests use locally installed Chrome. Playwright defaults to SQLite in memory and saves captures in `web/test-results`. Review visual changes before updating documentation screenshots. Tests create isolated records that do not represent any real application.

## Verify the PostgreSQL stack in Chrome

Install the web dependencies with `npm ci` in `web`. Prepare the local `.env` as described in the [deployment guide](docs/DEPLOY.md). Free port 3000 before starting the disposable project. From the repository root, run these PowerShell commands.

```powershell
docker compose -f compose.yaml -f compose.postgres.yaml build
$testStack = @("compose", "-p", "nulltrace-test", "-f", "compose.yaml", "-f", "compose.postgres.yaml", "-f", "compose.test.yaml")
docker @testStack up -d --no-build --wait --wait-timeout 180
if ($LASTEXITCODE -ne 0) { throw "Test stack startup failed" }
try {
    $env:NULLTRACE_COMPOSE = "1"
    npm.cmd --prefix web test
    if ($LASTEXITCODE -ne 0) { throw "Browser verification failed" }
} finally {
    Remove-Item Env:NULLTRACE_COMPOSE -ErrorAction SilentlyContinue
    docker @testStack down
}
```

The test overlay reuses the application images and puts PostgreSQL data in temporary memory. Set `NULLTRACE_COMPOSE=1` only when this test stack owns port 3000. The suite creates accounts and records at that address. Stopping the test database discards those records.

Keep API changes compatible with the CLI, import form and reports. Add migration coverage when the schema changes. Update the relevant guide, include regression tests and describe any behavior or permission changes in the pull request. Use Prettier for web files. Submit accessibility fixes with keyboard and viewport checks.
