"""Command-line interface for PolyglotR (`python -m polyglotr`)."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import List, Optional

from polyglotr.api import StudyStudio
from polyglotr.exporter import export_portable_html
from polyglotr.server import create_server


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="polyglotr",
        description="PolyglotR: Offline Zero-LLM Study Studio & Confidence-Staked Adaptive Assessment",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_ing = sub.add_parser("ingest", help="Ingest local docs/repos into SQLite study pack")
    p_ing.add_argument("paths", nargs="+", help="Local files or repository directories")
    p_ing.add_argument("--db", default="polyglotr.sqlite", help="SQLite database path")
    p_ing.add_argument("--title", default=None, help="Study pack title")
    p_ing.add_argument("--out", default=None, help="Optional JSON output path")

    p_comp = sub.add_parser("compile", help="Compile a single-file portable offline HTML bundle")
    p_comp.add_argument("paths", nargs="+", help="Local files or repository directories")
    p_comp.add_argument("--out", required=True, help="Output HTML file path")
    p_comp.add_argument("--title", default=None, help="Study pack title")

    p_exam = sub.add_parser("exam", help="Run an adaptive confidence-staked exam from CLI")
    p_exam.add_argument("paths", nargs="+", help="Local files or repository directories")
    p_exam.add_argument("--db", default="polyglotr.sqlite", help="SQLite database path")
    p_exam.add_argument("--learner", default="Learner", help="Learner name")
    p_exam.add_argument("--team", default="", help="Team name")
    p_exam.add_argument("--self-rating", type=float, default=6.0, help="Predicted self-rating (0-10)")
    p_exam.add_argument("--answers-json", default=None, help="Non-interactive JSON list of {choice, confidence}")

    p_rep = sub.add_parser("report", help="Generate printable calibration gap report for a session")
    p_rep.add_argument("--db", required=True, help="SQLite database path")
    p_rep.add_argument("--session", required=True, help="Session ID")
    p_rep.add_argument("--out", required=True, help="Output HTML report path")

    p_srv = sub.add_parser("serve", help="Start local offline Study Studio web server")
    p_srv.add_argument("paths", nargs="*", help="Optional files or directories to pre-ingest")
    p_srv.add_argument("--db", default="polyglotr.sqlite", help="SQLite database path")
    p_srv.add_argument("--host", default="127.0.0.1", help="Bind host")
    p_srv.add_argument("--port", type=int, default=8765, help="Bind port")

    return parser


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == "ingest":
        studio = StudyStudio(args.db)
        try:
            payload = studio.ingest_paths(args.paths, title=args.title)
            if args.out:
                Path(args.out).write_text(json.dumps(payload, indent=2), encoding="utf-8")
            print(
                f"Ingested {len(payload['sources'])} source(s), "
                f"{len(payload['study_pack']['flashcards'])} flashcard(s), "
                f"{len(payload['items'])} adaptive quiz item(s)."
            )
            return 0
        finally:
            studio.close()

    if args.command == "compile":
        studio = StudyStudio(":memory:")
        try:
            payload = studio.ingest_paths(args.paths, title=args.title)
            out = export_portable_html(payload, args.out)
            print(f"Compiled portable offline bundle -> {out}")
            return 0
        finally:
            studio.close()

    if args.command == "exam":
        studio = StudyStudio(args.db)
        try:
            studio.ingest_paths(args.paths)
            cats = sorted({it["category_id"] for it in studio.item_bank})
            ratings = {c: args.self_rating for c in cats}
            sess = studio.start_exam(args.learner, self_ratings=ratings, team=args.team)
            sid = sess["session_id"]

            scripted = json.loads(args.answers_json) if args.answers_json else None
            idx = 0
            while True:
                item = studio.next_question(sid)
                if not item:
                    break
                if scripted is not None:
                    if idx >= len(scripted):
                        break
                    ans = scripted[idx]
                    resp = {"dontKnow": True} if ans.get("dontKnow") else {"choice": ans.get("choice", 0)}
                    conf = ans.get("confidence", 0.7)
                    idx += 1
                else:  # pragma: no cover
                    print(f"\n[{item['id']}] ({item['difficulty']}) {item['prompt']}")
                    for i, opt in enumerate(item.get("options", [])):
                        print(f"  {i}. {opt}")
                    raw = input("Choice index (or 'dk' for Don't Know, 'q' to finish): ").strip().lower()
                    if raw == "q":
                        break
                    if raw == "dk":
                        resp, conf = {"dontKnow": True}, 0.0
                    else:
                        resp = {"choice": int(raw)}
                        conf = float(input("Confidence (0.0-1.0, default 0.7): ").strip() or "0.7")
                res = studio.submit_answer(sid, item["id"], resp, confidence=conf)
                print(f"  -> score={res['score']} staked={res['staked_score']} theta={res['theta']}")

            fin = studio.finish_exam(sid)
            print(json.dumps({"session_id": sid, "profile": fin["profile"]}, indent=2))
            return 0
        finally:
            studio.close()

    if args.command == "report":
        studio = StudyStudio(args.db)
        try:
            fin = studio.finish_exam(args.session)
            Path(args.out).write_text(fin["report_html"], encoding="utf-8")
            print(f"Calibration report written -> {args.out}")
            return 0
        finally:
            studio.close()

    if args.command == "serve":  # pragma: no cover
        studio = StudyStudio(args.db)
        if args.paths:
            studio.ingest_paths(args.paths)
        srv = create_server(studio, host=args.host, port=args.port)
        print(f"PolyglotR Study Studio running at http://{args.host}:{args.port} (100% offline)")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            srv.server_close()
            studio.close()
        return 0

    return 1


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
