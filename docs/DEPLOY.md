# Local deployment

Use Linux containers with a current Docker Compose v2 release supporting the `!reset` tag. Run commands from the project root. Enable Docker Desktop's Linux engine on Windows. Only the web service publishes a port, bound to the local machine.

## SQLite on a laptop

```sh
docker compose config --quiet
docker compose up --build --wait
docker compose ps
```

Open [NullTrace](http://127.0.0.1:3000) and create a workspace. Check [API health](http://127.0.0.1:3000/api/health) and the [API schema](http://127.0.0.1:3000/api/openapi.json) through the same port. Pass `--url http://127.0.0.1:3000` to the CLI or set `NULLTRACE_URL` to this origin.

The API migrates SQLite on startup. Its database lives in the named `sqlite` volume at `/data/nulltrace.db`. Compose limits each of the two runtime services to 768 MiB and 1.5 CPU cores. Builds can consume more. On an 8 GB laptop, close heavy applications and build sequentially if necessary.

```sh
docker compose build api
docker compose build web
docker compose up --wait
```

Use `docker compose stop` to pause the stack. Use `docker compose down` to remove containers while preserving named volumes. Deleting volumes destroys the corresponding database.

## PostgreSQL

Stop the SQLite stack first. Switching stacks selects a separate database. It does not transfer any records.

Create an untracked `.env` at the project root with two variables, `POSTGRES_PASSWORD` for database setup and `APP_PASSWORD` for the app role. Generate two independent values by running the following command twice and assigning each result in a separate `NAME=value` line. Keep this file private. Use only hexadecimal characters so the app password is safe to embed in the database URL.

```sh
python -c "import secrets; print(secrets.token_hex(32))"
```

```sh
docker compose -f compose.yaml -f compose.postgres.yaml config --quiet
docker compose -f compose.yaml -f compose.postgres.yaml up --build --wait
docker compose -f compose.yaml -f compose.postgres.yaml ps -a
```

The overlay starts PostgreSQL 17 with a named `postgres` volume. A one-time setup service creates the `nt_app` login, updates its password and grants schema access to run migrations. Exit code 0 is expected for this service. The API migrates the database before serving requests. Use the same two `-f` flags on subsequent Compose commands for this stack. The database administrator password must match the initialized volume. Changing an environment variable alone will not rotate that password.

Open [NullTrace](http://127.0.0.1:3000) and create an account in the new database. Accounts from another database cannot sign in automatically. To verify the migration or pause and resume services without deleting data, use the following commands.

```sh
docker compose -f compose.yaml -f compose.postgres.yaml exec -T api python -m alembic -c backend/alembic.ini current
docker compose -f compose.yaml -f compose.postgres.yaml stop
docker compose -f compose.yaml -f compose.postgres.yaml up -d --wait
```

For browser verification, follow the [temporary PostgreSQL test procedure](../CONTRIBUTING.md#verify-the-postgresql-stack-in-chrome). Keep test runs separate from regular workspace data.

## Configuration and limits

| Variable | Purpose |
| --- | --- |
| `API_ORIGIN` | Next.js build argument for server-side API rewrites. Compose uses `http://api:8000`. Rebuild the web image when changing it. |
| `DATABASE_URL` | Passed to the API by Compose. For a separate native PostgreSQL install use `postgresql+psycopg://USER:PASSWORD@HOST:5432/DB` and run `python -m alembic -c backend/alembic.ini upgrade head` before startup. |
| `SECURE_COOKIE` | Defaults to `0` for local HTTP. Set to `1` when the browser connects through HTTPS. |

This deployment is for a trusted local machine. It permits self-registration, uses process-local request limits and runs one API process. The web proxy can cause clients to share the same rate limit. Keep the loopback binding. Before any shared deployment, arrange controlled access, HTTPS termination, request limits at the ingress, a secret manager, encrypted backups, monitoring and a reviewed retention policy. Compose administrator access includes access to the container environment. Avoid sharing expanded configuration or logs containing confidential records.

Before an upgrade, stop writes and back up the database. For SQLite, stop the API and copy the volume contents together. For PostgreSQL, use a consistent database dump. Test a restore in a separate environment. Keep the prior image and matching backup together for rollback.

## Troubleshooting

- If the Docker daemon is unavailable, start the Linux engine and verify `docker version` reports a server.
- If port 3000 is busy, stop the other local server or change the host port in `compose.yaml` and update the CLI origin.
- For startup failures, inspect `docker compose logs --tail 60 api web`. Include `db setup` and both file flags for PostgreSQL. Check migration failures and database credentials before retrying.
- For repeated sign-in prompts over HTTP, confirm that `SECURE_COOKIE` is unset or set to `0`. Keep the same browser hostname throughout.
- If a build fails at `npm ci`, verify that the package manifest and lockfile were committed together.
