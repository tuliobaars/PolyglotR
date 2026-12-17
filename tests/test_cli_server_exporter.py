"""Tests for StudyStudio API, portable HTML exporter, HTTP server & CLI."""

from __future__ import annotations

import json
import threading
import urllib.request
from pathlib import Path

from polyglotr.api import StudyStudio
from polyglotr.cli import main as cli_main
from polyglotr.exporter import export_portable_html
from polyglotr.server import create_server

SAMPLE_MD = (
    "# Offline Polyglot Studio\n\n"
    "**EAP**: Expected A Posteriori Bayesian ability estimator on a quadrature grid.\n"
    "**Brier Score**: Mean squared error between predicted confidence and binary outcome.\n"
    "**Provenance**: SHA-256 pointer linking generated study bullets to exact source lines.\n\n"
    "Adaptive testing chooses items with maximum Fisher Information to estimate learner ability efficiently. "
    "Confidence staking discourages bluffing by penalizing overconfident incorrect answers.\n"
)


def test_studio_api_and_portable_exporter(tmp_path: Path):
    md_file = tmp_path / "notes.md"
    md_file.write_text(SAMPLE_MD, encoding="utf-8")

    studio = StudyStudio(tmp_path / "studio.sqlite")
    try:
        payload = studio.ingest_paths([md_file])
        assert len(payload["items"]) >= 2
        assert len(studio.search("Brier Score")) >= 1

        sess = studio.start_exam("LearnerA", self_ratings={payload["items"][0]["category_id"]: 7.0}, team="R&D")
        q1 = studio.next_question(sess["session_id"])
        assert q1 is not None
        sub = studio.submit_answer(sess["session_id"], q1["id"], {"choice": 0}, confidence=0.8)
        assert "theta" in sub and "brier" in sub

        fin = studio.finish_exam(sess["session_id"])
        assert "Calibration Report: LearnerA" in fin["report_html"]

        out_html = export_portable_html(payload, tmp_path / "portable.html")
        text = out_html.read_text(encoding="utf-8")
        assert 'id="polyglotr-bundle"' in text
        assert "http://" not in text and "https://" not in text
    finally:
        studio.close()


def test_http_server_endpoints(tmp_path: Path):
    studio = StudyStudio(":memory:")
    studio.ingest_inline_markdown(SAMPLE_MD, title="Server Test")
    srv = create_server(studio, host="127.0.0.1", port=0)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{port}"

    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def _get(path: str) -> bytes:
        with opener.open(f"{base}{path}") as r:
            return r.read()

    def _post(path: str, data: dict) -> dict:
        req = urllib.request.Request(
            f"{base}{path}",
            data=json.dumps(data).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with opener.open(req) as r:
            return json.loads(r.read().decode("utf-8"))

    try:
        assert b"PolyglotR Study Studio" in _get("/")
        assert b"--primary" in _get("/styles.css")
        assert b"prob3pl" in _get("/app.js")
        assert json.loads(_get("/api/health"))["ok"] is True
        assert json.loads(_get("/api/notebook"))["study_pack"]["title"] == "Server Test"
        assert len(json.loads(_get("/api/search?q=Brier"))["results"]) >= 1
        assert b"polyglotr-bundle" in _get("/api/export/html")

        s = _post("/api/exam/start", {"learner_name": "Sam", "team": "Eng", "self_ratings": {}})
        nxt = _post("/api/exam/next", {"session_id": s["session_id"]})
        assert nxt["item"] is not None
        _post("/api/exam/submit", {"session_id": s["session_id"], "item_id": nxt["item"]["id"], "response": {"dontKnow": True}, "confidence": 0.0})
        fin = _post("/api/exam/finish", {"session_id": s["session_id"]})
        assert fin["session_id"] == s["session_id"]

        iv = _post("/api/team/interviews", {"candidate": "Lin", "grades": [{"score": 5}], "finished": True})
        assert iv["score"] == 10.0
        assert len(json.loads(_get("/api/team/interviews"))["interviews"]) == 1
        assert json.loads(_get("/api/team/cohort"))["n_sessions"] == 1
    finally:
        srv.shutdown()
        srv.server_close()
        studio.close()


def test_cli_subcommands(tmp_path: Path, capsys):
    md_file = tmp_path / "cli_notes.md"
    md_file.write_text(SAMPLE_MD, encoding="utf-8")
    db = tmp_path / "cli.sqlite"

    assert cli_main(["ingest", str(md_file), "--db", str(db), "--out", str(tmp_path / "pack.json")]) == 0
    assert (tmp_path / "pack.json").exists()

    assert cli_main(["compile", str(md_file), "--out", str(tmp_path / "bundle.html")]) == 0
    assert (tmp_path / "bundle.html").exists()

    answers = json.dumps([{"choice": 0, "confidence": 0.8}, {"dontKnow": True}])
    assert cli_main(["exam", str(md_file), "--db", str(db), "--learner", "CLIUser", "--answers-json", answers]) == 0
    out = capsys.readouterr().out
    sid = json.loads(out[out.index("{") :])["session_id"]

    rep = tmp_path / "report.html"
    assert cli_main(["report", "--db", str(db), "--session", sid, "--out", str(rep)]) == 0
    assert "Calibration Report: CLIUser" in rep.read_text(encoding="utf-8")
