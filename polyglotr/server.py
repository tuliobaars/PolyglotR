"""Local zero-dependency HTTP server for the offline PolyglotR Study Studio UI."""

from __future__ import annotations

import json
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, Optional, Tuple
from urllib.parse import parse_qs, urlparse

from polyglotr.api import StudyStudio
from polyglotr.exporter import export_portable_html

_WEB_DIR = Path(__file__).parent / "web"


def create_server(
    studio: StudyStudio, host: str = "127.0.0.1", port: int = 8765
) -> ThreadingHTTPServer:
    """Create a ThreadingHTTPServer bound to ``host:port`` backed by ``studio``."""

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # pragma: no cover
            pass

        def _send_json(self, payload: Any, status: int = HTTPStatus.OK) -> None:
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _send_bytes(self, data: bytes, content_type: str, status: int = HTTPStatus.OK) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _read_json(self) -> Dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or "0")
            raw = self.rfile.read(length) if length > 0 else b"{}"
            return json.loads(raw.decode("utf-8", errors="replace"))

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            qs = parse_qs(parsed.query)

            if path == "/" or path == "/index.html":
                html_text = (_WEB_DIR / "index.html").read_text(encoding="utf-8")
                self._send_bytes(html_text.encode("utf-8"), "text/html; charset=utf-8")
                return
            if path == "/styles.css":
                css_text = (_WEB_DIR / "styles.css").read_text(encoding="utf-8")
                self._send_bytes(css_text.encode("utf-8"), "text/css; charset=utf-8")
                return
            if path == "/app.js":
                js_text = (_WEB_DIR / "app.js").read_text(encoding="utf-8")
                self._send_bytes(js_text.encode("utf-8"), "application/javascript; charset=utf-8")
                return
            if path == "/api/health":
                self._send_json({"ok": True, "offline": True, "items": len(studio.item_bank)})
                return
            if path == "/api/notebook":
                self._send_json(studio.notebook_payload())
                return
            if path == "/api/search":
                q = (qs.get("q") or [""])[0]
                self._send_json({"query": q, "results": studio.search(q, top_k=10)})
                return
            if path == "/api/team/cohort":
                team = (qs.get("team") or [None])[0]
                self._send_json(studio.store.cohort_skill_gaps(team=team))
                return
            if path == "/api/team/sessions":
                self._send_json({"sessions": studio.store.list_sessions()})
                return
            if path == "/api/team/interviews":
                self._send_json({"interviews": studio.store.list_interviews()})
                return
            if path == "/api/export/html":
                import tempfile

                with tempfile.NamedTemporaryFile(suffix=".html", delete=False) as tmp:
                    out = export_portable_html(studio.notebook_payload(), tmp.name)
                    data = out.read_bytes()
                    out.unlink(missing_ok=True)
                self._send_bytes(data, "text/html; charset=utf-8")
                return
            self._send_json({"error": "Not found"}, status=HTTPStatus.NOT_FOUND)

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            try:
                body = self._read_json()
                if path == "/api/ingest":
                    md = body.get("markdown", "")
                    title = body.get("title", "Notebook")
                    source_file = body.get("source_file", "uploaded.md")
                    payload = studio.ingest_inline_markdown(md, title=title, source_file=source_file)
                    self._send_json(payload)
                    return
                if path == "/api/exam/start":
                    sess = studio.start_exam(
                        learner_name=body.get("learner_name", "Learner"),
                        self_ratings=body.get("self_ratings") or {},
                        email=body.get("email", ""),
                        team=body.get("team", ""),
                        categories=body.get("categories"),
                    )
                    self._send_json(sess)
                    return
                if path == "/api/exam/next":
                    q = studio.next_question(
                        session_id=body["session_id"],
                        target_category=body.get("category_id"),
                    )
                    self._send_json({"item": q})
                    return
                if path == "/api/exam/submit":
                    res = studio.submit_answer(
                        session_id=body["session_id"],
                        item_id=body["item_id"],
                        response=body.get("response") or {},
                        confidence=body.get("confidence", 0.7),
                        time_ms=body.get("time_ms"),
                    )
                    self._send_json(res)
                    return
                if path == "/api/exam/finish":
                    res = studio.finish_exam(session_id=body["session_id"])
                    self._send_json(res)
                    return
                if path == "/api/team/interviews":
                    iv = studio.store.save_interview(
                        candidate=body.get("candidate", "Candidate"),
                        interviewers=body.get("interviewers", ""),
                        scope=body.get("scope", "general"),
                        plan=body.get("plan") or [],
                        grades=body.get("grades") or [],
                        finished=bool(body.get("finished", False)),
                        interview_id=body.get("interview_id"),
                    )
                    self._send_json(iv)
                    return
                self._send_json({"error": "Not found"}, status=HTTPStatus.NOT_FOUND)
            except KeyError as exc:
                self._send_json({"error": str(exc)}, status=HTTPStatus.BAD_REQUEST)
            except Exception as exc:
                self._send_json({"error": str(exc)}, status=HTTPStatus.INTERNAL_SERVER_ERROR)

    return ThreadingHTTPServer((host, port), Handler)
