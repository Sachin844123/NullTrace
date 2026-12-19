"""Stateless exports of a single, already authorized assessment snapshot."""
import csv
import io
import json
from collections import Counter
from html import escape
from urllib.parse import quote

SEVERITIES = ("Critical", "High", "Medium", "Low", "Info")
COLORS = ("#af2448", "#b94c12", "#946000", "#126c90", "#52617a")
ACTIVE = {"Confirmed", "Open", "Under review"}
LIMITS = (
    "This report reflects the records and review decisions supplied by the workspace. "
    "NullTrace did not run tests or verify the evidence. Missing findings do not establish safety."
)
MIME = {
    "pdf": "application/pdf",
    "html": "text/html",
    "json": "application/json",
    "csv": "text/csv",
    "sarif": "application/sarif+json",
}


def _snapshot(assessment, repository):
    records = sorted(assessment["findings"], key=lambda f: SEVERITIES.index(f["severity"]))
    counts = Counter(f["severity"] for f in records)
    active = [f for f in records if f["status"] in ACTIVE]
    urgent = sum(f["severity"] in ("Critical", "High") for f in active)
    if records:
        total = len(records)
        summary = (
            f"The assessment lists {total} {'finding' if total == 1 else 'findings'}. "
            f"The active queue includes {len(active)} in total and {urgent} with high or critical severity."
        )
    else:
        summary = "This assessment contains no recorded findings."
    return {
        "repository": repository,
        "assessment": {k: v for k, v in assessment.items() if k != "findings"},
        "summary": summary,
        "severity": {key: counts[key] for key in SEVERITIES},
        "limitations": LIMITS,
        "roadmap": [f["id"] for f in active],
        "findings": records,
    }


def _json(value):
    return json.dumps(value, ensure_ascii=False, indent=2).encode()


def _csv_cell(value):
    # Prevent spreadsheet applications from interpreting untrusted text as formulas.
    if isinstance(value, str) and value.lstrip("\ufeff \t\n\r\v\f").startswith(("=", "-", "+", "@")):
        return "'" + value
    return value


def _csv(report):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream, quoting=csv.QUOTE_ALL)
    shared = {
        "repository": report["repository"]["name"],
        "language": report["repository"]["language"],
        "assessment_id": report["assessment"]["id"],
        **{k: report["assessment"][k] for k in ("revision", "created_at", "scope", "methodology")},
        "summary": report["summary"],
        **report["severity"],
        "limitations": LIMITS,
    }
    fields = (
        "id", "severity", "title", "description", "confidence", "cwe", "owasp", "cvss",
        "file", "line", "evidence", "engine", "recommendation", "status", "remediation", "approved",
    )
    writer.writerow([*shared, "priority", *fields])
    priority = {key: i for i, key in enumerate(report["roadmap"], 1)}
    for f in report["findings"] or [{}]:
        row = [*shared.values(), priority.get(f.get("id")), *(f.get(k) for k in fields)]
        writer.writerow([_csv_cell(x) for x in row])
    return stream.getvalue().encode("utf-8-sig")


def _sarif(report):
    levels = {"Critical": "error", "High": "error", "Medium": "warning", "Low": "note", "Info": "note"}
    results = []
    for f in report["findings"]:
        path = f["file"].replace("\\", "/")
        location = {"logicalLocations": [{"name": f["file"]}]}
        if not path.startswith("/") and ".." not in path.split("/") and ":" not in path:
            location = {"physicalLocation": {
                "artifactLocation": {"uri": quote(path)},
                "region": {"startLine": f["line"], "snippet": {"text": f["evidence"]}},
            }}
        results.append({
            "level": levels[f["severity"]],
            "message": {"text": f["title"]},
            "locations": [location],
            "properties": {"record": f},
        })
    return _json({
        "version": "2.1.0",
        "runs": [{
            "tool": {"driver": {"name": "NullTrace"}},
            "properties": {key: value for key, value in report.items() if key != "findings"},
            "results": results,
        }],
    })


def _overview(report):
    a = report["assessment"]
    yield "Executive summary", report["summary"]
    yield "Assessment scope", a["scope"] or "No scope supplied."
    yield "Methodology", a["methodology"] or "No methodology supplied."
    yield "Limitations", report["limitations"]
    if report["roadmap"]:
        yield "Remediation roadmap", (
            "Address active findings in the order below, starting with the highest severity. "
            "Verify each change before marking the finding fixed."
        )
    else:
        yield "Remediation roadmap", "No active findings to prioritize."


def _details(f):
    yield "Finding ID", f["id"]
    yield "Location", f'{f["file"]}  ·  line {f["line"]}'
    metrics = [f["engine"], f'{f["confidence"]}% confidence', f.get("cwe"), f.get("owasp")]
    if f.get("cvss") is not None:
        metrics.append(f'CVSS {f["cvss"]}')
    yield "Classification", "  ·  ".join(x for x in metrics if x)
    yield "Description", f.get("description") or "No description supplied."
    yield "Source evidence", f["evidence"]
    yield "Recommendation", f.get("recommendation") or "No recommendation supplied."
    if f.get("remediation"):
        yield "Approved plan" if f["approved"] else "Proposed plan", f["remediation"]


def _html(report):
    a, repo = report["assessment"], report["repository"]
    parts = ["""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<title>NullTrace | Assessment report</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;max-width:56rem;padding:5%;font:1rem/1.55 system-ui,sans-serif;
color:#1e293b;overflow-wrap:anywhere}header{border-top:4px solid #38bdf8;padding-top:1rem;color:#0b1018}
h1{font-size:2rem;margin:.4rem 0}h2{font-size:1.12rem;margin:1.3rem 0 .3rem}p{margin:0;white-space:pre-wrap}
dt{font-weight:600;font-size:.9rem;margin:.9rem 0 .15rem}dd{margin:0;white-space:pre-wrap}
article{border-top:1px solid #ccd4df;padding-top:.8rem;margin-top:1.8rem}
ul{display:flex;flex-wrap:wrap;padding:0;gap:.75rem;list-style:none}
ul li{flex:1;min-width:5.5rem;border-top:3px solid;padding-top:.6rem}
strong{display:block;font-size:1.6rem}pre{white-space:pre-wrap;padding:1rem;background:#f1f5f9;margin:0}
@media print{article{break-inside:avoid}h2,dt{break-after:avoid}body{font-size:10pt;padding:0}}
</style></head><body><header><b>NullTrace</b> &nbsp; / &nbsp; Assessment report""",
        f'<h1>{escape(repo["name"])}</h1><p>{escape(a["revision"])} · {escape(a["created_at"])}</p>',
        f'<p>Assessment {escape(a["id"])}</p></header><main><h2>Severity distribution</h2><ul>',
    ]
    for (label, count), color in zip(report["severity"].items(), COLORS):
        parts.append(f'<li style="color:{color}">{label}<strong>{count}</strong></li>')
    parts.append("</ul>")
    for title, body in _overview(report):
        parts.append(f"<h2>{title}</h2><p>{escape(body)}</p>")
    if report["roadmap"]:
        parts.append("<ol>")
        for i, f in enumerate(report["findings"], 1):
            if f["status"] in ACTIVE:
                parts.append(f'<li><a href="#f{i}">{f["severity"]} · {escape(f["title"])}</a></li>')
        parts.append("</ol>")
    for i, f in enumerate(report["findings"], 1):
        parts.append(f'<article id="f{i}"><b>{f["severity"]} · {f["status"]}</b><h2>{escape(f["title"])}</h2><dl>')
        for title, body in _details(f):
            content = escape(body)
            if title == "Source evidence":
                content = f"<pre>{content}</pre>"
            parts.append(f"<dt>{title}</dt><dd>{content}</dd>")
        parts.append("</dl></article>")
    return ("".join(parts) + "</main></body></html>").encode()


def render_report(assessment: dict, repository: dict, fmt: str) -> tuple[bytes, str]:
    """Return downloadable bytes and media type. Callers enforce workspace access."""
    if fmt not in MIME:
        raise ValueError("Unsupported format")
    report = _snapshot(assessment, repository)
    if fmt == "pdf":
        from .report_pdf import render_pdf
        return render_pdf(report), MIME[fmt]
    renderer = {"json": _json, "csv": _csv, "sarif": _sarif, "html": _html}[fmt]
    return renderer(report), MIME[fmt]
