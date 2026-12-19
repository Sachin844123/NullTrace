import csv
import io
import json

import pytest

from backend.reports import render_report
import nulltrace

REPO = {"id": "test", "name": "Testing", "language": ""}
ITEM = {
    "title": "=expression", "file": "a dir/document.txt", "line": 4,
    "severity": "High", "engine": "Test fixture", "evidence": "<tag> & text", "confidence": 40,
}
ASSESSMENT = {
    "id": "id1", "revision": "r1", "created_at": "2026-12-19", "repository_id": "test",
    "scope": "", "methodology": "",
    "findings": [
        dict(ITEM, id="a", status="Fixed", severity="Low"),
        dict(ITEM, id="b", status="Open"),
        dict(ITEM, id="c", status="Accepted risk", severity="Critical"),
    ],
}


def test_formats():
    def export(fmt):
        return render_report(ASSESSMENT, REPO, fmt)[0]

    data = json.loads(export("json"))
    assert data["roadmap"] == ["b"]
    assert data["severity"] == {"Critical": 1, "High": 1, "Medium": 0, "Low": 1, "Info": 0}
    assert [r["id"] for r in data["findings"]] == ["c", "b", "a"]
    assert ASSESSMENT["findings"][0]["id"] == "a"
    assert b"&lt;tag&gt; &amp; text" in export("html")
    csv_rows = list(csv.DictReader(io.StringIO(export("csv").decode("utf-8-sig"))))
    assert csv_rows[1]["title"] == "'=expression"
    assert csv_rows[1]["priority"] == "1" and not csv_rows[0]["priority"]
    sarif = json.loads(export("sarif"))["runs"][0]
    assert sarif["properties"]["roadmap"] == ["b"]
    loc = sarif["results"][0]["locations"][0]["physicalLocation"]
    assert loc["artifactLocation"]["uri"] == "a%20dir/document.txt"
    assert loc["region"]["startLine"] == 4
    assert export("pdf").startswith(b"%PDF-")
    with pytest.raises(ValueError):
        export("txt")


@pytest.mark.parametrize("fmt", ["pdf", "json", "csv", "html", "sarif"])
def test_empty(fmt):
    blob, mime = render_report(dict(ASSESSMENT, findings=[]), REPO, fmt)
    assert len(blob) > 100 and "/" in mime


def test_pdf_pagination():
    finding = dict(ITEM, id="x", status="Confirmed", evidence="中" + "A" * 3000 + "\n" * 900)
    pdf, _ = render_report(dict(ASSESSMENT, findings=[finding]), REPO, "pdf")
    assert pdf.count(b"/Type /Page\n") >= 2


def test_cli_rejects_remote_http(capsys):
    assert nulltrace.main(["--url", "http://example.com", "history"]) == 1
    assert "HTTPS" in capsys.readouterr().err


def test_cli_in_process_api(monkeypatch, capsys, tmp_path):
    from fastapi.testclient import TestClient
    from backend.main import create_app

    app = create_app("sqlite:///:memory:")
    email, password = "reports@example.test", "test-credentials"
    monkeypatch.setenv("NULLTRACE_EMAIL", email)
    monkeypatch.setenv("NULLTRACE_PASSWORD", password)
    monkeypatch.setenv("NULLTRACE_URL", "https://testserver")
    with TestClient(app, base_url="https://testserver", headers={"X-NullTrace": "1"}) as client:
        from contextlib import nullcontext
        monkeypatch.setattr(nulltrace.httpx, "Client", lambda **kwargs: nullcontext(client))
        reg = client.post("/api/register", json=dict(name="Editor", workspace="QA", email=email, password=password))
        assert reg.status_code == 201
        client.post("/api/logout", json={})

        def invoke(*args, expected=0):
            assert nulltrace.main(["--json", *args]) == expected
            assert client.get("/api/state").status_code == 401
            result = capsys.readouterr()
            assert not result.err
            return json.loads(result.out)

        repo = invoke("add", "QA")["id"]
        assert invoke("repositories")[0]["id"] == repo
        record = tmp_path / "record.json"
        record.write_text(json.dumps(dict(repository_id=repo, revision="qa", findings=[ITEM])))
        key = invoke("import", str(record))["id"]
        assert invoke("history")[0]["active"] == 1
        record = invoke("show", key, "--fail-on", "Medium", expected=3)
        fid = record["findings"][0]["id"]
        assert invoke("show", key, "--finding", fid)["title"] == ITEM["title"]
        for fmt in ("json", "html", "sarif", "pdf", "csv"):
            file = tmp_path / f"report.{fmt}"
            assert invoke("export", key, fmt, str(file))["bytes"] == file.stat().st_size
        assert nulltrace.main(["export", key, fmt, str(file)]) == 1
        assert "already exists" in capsys.readouterr().err
