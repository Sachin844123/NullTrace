# NullTrace CLI and reports

Run the CLI from the repository root with the project's Python environment active. Start the API and create a user in the web app first. The CLI manages existing records. It never reads a source tree.

## Configuration

Use `--url` or `NULLTRACE_URL` for a trusted HTTPS origin. The local default is `http://127.0.0.1:8000`. Use `--email` or `NULLTRACE_EMAIL` to select the account. Each command signs in, sends its request and attempts to sign out. Passwords are prompted privately. In automation, inject `NULLTRACE_PASSWORD` from a secret store. Keep credentials out of command lines, committed files and logs.

## Import and inspect

```powershell
$env:NULLTRACE_EMAIL = "reviewer@example.test"
python nulltrace.py add "Application" --language Python
python nulltrace.py repositories
```

Copy the returned repository ID into an assessment JSON document. An empty record is useful for demonstrating the report format. Only submit records you are authorized to store. Remove secrets and personal information from evidence, descriptions and plans before submission.

```json
{
  "repository_id": "REPLACE_WITH_REPOSITORY_ID",
  "revision": "empty-example",
  "scope": "Report format demonstration only",
  "methodology": "No testing performed",
  "findings": []
}
```

An import accepts one document of up to 1 MiB and up to 100 findings. Each finding requires `title`, `severity`, `confidence` (an integer percentage), `file`, `line` (starting at 1), `engine` and `evidence`. Optional fields include `description`, `cwe`, `owasp`, `cvss` and `recommendation`. See the API schema at `/api/docs` for exact field limits. Use an editor or administrator account for writes.

```powershell
python nulltrace.py import assessment.json
python nulltrace.py history
python nulltrace.py show ASSESSMENT_ID
python nulltrace.py show ASSESSMENT_ID --finding FINDING_ID
python nulltrace.py export ASSESSMENT_ID pdf review.pdf
```

## CI

Use a viewer account and a trusted API origin for read-only jobs. The following check returns exit code 3 when an open, confirmed or under-review record is High or Critical. It checks the specified snapshot only. Other exit codes are 0 for success, 1 for a request or data error and 2 for invalid command syntax. The threshold accepts Critical, High, Medium, Low and Info in descending order. Protect output, which can include sensitive evidence and review history.

```powershell
python nulltrace.py --json show $env:ASSESSMENT_ID --fail-on High > $null
exit $LASTEXITCODE
```

## Export behavior

- PDF and HTML provide a summary, scope, methodology, limitations, severity distribution, prioritized active records and a detail section. View the [empty HTML example](example.html) or [PDF example](example.pdf). PDF uses embedded fonts and escapes unsupported characters. Prefer HTML or JSON for Unicode text and exact whitespace.
- JSON retains all records, decisions, history and workspace-supplied details. Exported JSON includes derived fields and differs from the import schema.
- CSV repeats assessment details on each row. An empty assessment has one summary row. A leading apostrophe protects formula-like text in spreadsheets.
- SARIF 2.1.0 maps severity to error, warning or note. The original record is in each result's properties. Nonrelative file names use logical locations.
- The CLI refuses to overwrite a report. Save exports to a restricted folder. Report priorities cover active records in descending severity and exclude fixed records, accepted risks and false positives.
