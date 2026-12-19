"""Command line for working with existing NullTrace assessment records."""
import argparse
import getpass
import json
import os
from pathlib import Path
import re
import sys

import httpx

SEVERITY = ["Critical", "High", "Medium", "Low", "Info"]


def parser():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--url", default=os.getenv("NULLTRACE_URL", "http://127.0.0.1:8000"))
    p.add_argument("--email", default=os.getenv("NULLTRACE_EMAIL"))
    p.add_argument("--json", action="store_true", help="Emit machine-readable output")
    commands = p.add_subparsers(dest="command", required=True)
    commands.add_parser("repositories", help="List repository records")
    repo = commands.add_parser("add", help="Create a repository record")
    repo.add_argument("name")
    repo.add_argument("--language", default="")
    create = commands.add_parser("import", help="Import a previously prepared JSON assessment")
    create.add_argument("file", type=Path)
    commands.add_parser("history", help="List assessments and active counts")
    show = commands.add_parser("show", help="Inspect an assessment or one finding")
    show.add_argument("id")
    show.add_argument("--finding")
    show.add_argument("--fail-on", choices=SEVERITY, help="Exit 3 if an active record meets this threshold")
    report = commands.add_parser("export", help="Download a report without replacing existing files")
    report.add_argument("id")
    report.add_argument("format", choices=["pdf", "html", "csv", "json", "sarif"])
    report.add_argument("output", type=Path)
    return p


def request(client, method, path, payload=None):
    response = client.request(method, "/api/" + path, json=payload)
    if not response.is_success:
        raise ValueError(f"{path} returned HTTP {response.status_code}. Check credentials, permissions and input.")
    return response


def is_active(f):
    return f["status"] in {"Open", "Under review", "Confirmed"}


def execute(client, args):
    cmd = args.command
    if cmd == "add":
        data = {"name": args.name, "language": args.language}
        return request(client, "POST", "repositories", data).json(), 0
    if cmd == "import":
        with args.file.open("rb") as file:
            body = file.read(1048577)
        if len(body) > 1048576:
            raise ValueError("Assessment file exceeds 1 MiB.")
        data = json.loads(body)
        if not isinstance(data, dict):
            raise ValueError("Expected one assessment object.")
        return request(client, "POST", "assessments", data).json(), 0
    if cmd == "export":
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", args.id):
            raise ValueError("Invalid assessment ID.")
        if args.output.exists():
            raise ValueError("Output already exists. Choose another file.")
        response = request(client, "GET", f"reports/{args.id}.{args.format}")
        with open(
            args.output, "xb", opener=lambda p, flags: os.open(p, flags, 0o600)
        ) as stream:
            stream.write(response.content)
        return {"output": str(args.output), "bytes": len(response.content)}, 0
    state = request(client, "GET", "state").json()
    if cmd == "repositories":
        return state["repositories"], 0
    if cmd == "history":
        return [{
            "id": a["id"], "repository_id": a["repository_id"], "revision": a["revision"],
            "created_at": a["created_at"], "total": len(a["findings"]),
            "active": sum(is_active(f) for f in a["findings"]),
        } for a in state["assessments"]], 0
    a = next((a for a in state["assessments"] if a["id"] == args.id), None)
    if not a:
        raise ValueError("Assessment not found.")
    findings = a["findings"]
    if args.finding:
        findings = [f for f in findings if f["id"] == args.finding]
        if not findings:
            raise ValueError("Finding not found.")
    fail = args.fail_on and any(
        is_active(f) and SEVERITY.index(f["severity"]) <= SEVERITY.index(args.fail_on)
        for f in findings
    )
    return findings[0] if args.finding else a, 3 if fail else 0


def main(argv=None):
    args = parser().parse_args(argv)

    def progress(text):
        if not args.json and sys.stderr.isatty():
            print(text, file=sys.stderr)

    try:
        url = httpx.URL(args.url)
        local = url.host in {"localhost", "127.0.0.1", "::1"}
        if (url.scheme != "https" and not (local and url.scheme == "http")) or (
            not url.host or url.userinfo or url.query or url.fragment or url.path != "/"
        ):
            raise ValueError("Provide an HTTPS origin or HTTP loopback origin without credentials or paths.")
        if not args.email:
            raise ValueError("Provide --email or set NULLTRACE_EMAIL.")
        password = os.getenv("NULLTRACE_PASSWORD")
        if not password:
            if not sys.stdin.isatty():
                raise ValueError("Set NULLTRACE_PASSWORD via your CI secret store.")
            password = getpass.getpass("NullTrace password: ")
        with httpx.Client(base_url=url, timeout=60, trust_env=False, headers={"X-NullTrace": "1"}) as client:
            progress("Signing in…")
            request(client, "POST", "login", {"email": args.email, "password": password})
            try:
                progress("Processing request…")
                result, code = execute(client, args)
            finally:
                try:
                    request(client, "POST", "logout", {})
                except (ValueError, httpx.HTTPError):
                    print("Warning: Could not revoke the session.", file=sys.stderr)
        print(json.dumps(result, indent=None if args.json else 2))
        return code
    except (ValueError, OSError, RecursionError, httpx.InvalidURL, httpx.HTTPError, KeyError) as exc:
        message = "Could not reach the API." if isinstance(exc, httpx.HTTPError) else str(exc)
        print(json.dumps({"error": message}) if args.json else message, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
