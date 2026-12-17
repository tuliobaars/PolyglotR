"""Team cohort skill gaps, interview mode, and SQLite progress persistence.

Ports ``qs_results``, ``qs_sessions``, ``qs_interviews``, ``question_card``,
``qs_archive``, and session dispatch from legacy R into an offline SQLite store.
"""

from __future__ import annotations

import csv
import datetime as _dt
import html
import json
import sqlite3
import tarfile
import uuid
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from polyglotr.assessment.adaptive import QS_LEVELS, score10
from polyglotr.assessment.mastery import MasteryState
from polyglotr.assessment.scoring import (
    DIFF_BG,
    DIFF_BORDER,
    band,
    iv_rating,
    qs_now,
    qs_round,
)

_SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    session_id TEXT PRIMARY KEY,
    learner_name TEXT NOT NULL,
    email TEXT DEFAULT '',
    team TEXT DEFAULT '',
    categories_json TEXT DEFAULT '[]',
    length TEXT DEFAULT 'standard',
    status TEXT DEFAULT 'in_progress',
    resume_code TEXT DEFAULT '',
    self_ratings_json TEXT DEFAULT '{}',
    summary_json TEXT DEFAULT '{}',
    verified INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    finished_at TEXT
);

CREATE TABLE IF NOT EXISTS responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    category_id TEXT NOT NULL,
    topic TEXT DEFAULT '',
    difficulty TEXT DEFAULT 'Moderate',
    item_type TEXT DEFAULT 'single',
    score REAL NOT NULL,
    confidence REAL,
    dont_know INTEGER DEFAULT 0,
    staked_score REAL,
    brier REAL,
    time_ms REAL,
    irt_a REAL DEFAULT 1.2,
    irt_b REAL DEFAULT 0.0,
    irt_c REAL DEFAULT 0.25,
    graded_at TEXT NOT NULL,
    FOREIGN KEY(session_id) REFERENCES sessions(session_id)
);

CREATE TABLE IF NOT EXISTS mastery (
    learner_name TEXT NOT NULL,
    concept_id TEXT NOT NULL,
    stability_days REAL NOT NULL,
    ease_factor REAL NOT NULL,
    repetitions INTEGER NOT NULL,
    lapses INTEGER NOT NULL,
    last_score REAL NOT NULL,
    last_reviewed_day REAL NOT NULL,
    PRIMARY KEY (learner_name, concept_id)
);

CREATE TABLE IF NOT EXISTS interviews (
    interview_id TEXT PRIMARY KEY,
    candidate TEXT NOT NULL,
    interviewers TEXT DEFAULT '',
    scope TEXT DEFAULT 'general',
    status TEXT DEFAULT 'in_progress',
    plan_json TEXT DEFAULT '[]',
    grades_json TEXT DEFAULT '[]',
    started_at TEXT NOT NULL,
    finished_at TEXT
);

CREATE TABLE IF NOT EXISTS notebooks (
    notebook_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


class TeamStore:
    """SQLite-backed store for learner sessions, mastery, interviews, and notebooks."""

    def __init__(self, db_path: str | Path = ":memory:") -> None:
        self.db_path = str(db_path)
        if self.db_path != ":memory:":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.executescript(_SCHEMA)
        self._conn.commit()

    def close(self) -> None:
        self._conn.close()

    def create_session(
        self,
        learner_name: str,
        categories: Sequence[str],
        email: str = "",
        team: str = "",
        self_ratings: Optional[Dict[str, float]] = None,
        length: str = "standard",
        session_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        sid = session_id or f"pg-{uuid.uuid4().hex[:8]}"
        code = f"{uuid.uuid4().hex[:4].upper()}-{uuid.uuid4().hex[:4].upper()}"
        now = qs_now()
        self._conn.execute(
            """
            INSERT INTO sessions (
                session_id, learner_name, email, team, categories_json,
                length, status, resume_code, self_ratings_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'in_progress', ?, ?, ?, ?)
            """,
            (
                sid,
                learner_name,
                email,
                team,
                json.dumps(list(categories)),
                length,
                code,
                json.dumps(self_ratings or {}),
                now,
                now,
            ),
        )
        self._conn.commit()
        return {
            "session_id": sid,
            "resume_code": code,
            "learner_name": learner_name,
            "team": team,
            "categories": list(categories),
            "status": "in_progress",
        }

    def record_response(
        self,
        session_id: str,
        item_id: str,
        category_id: str,
        score: float,
        confidence: Optional[float] = None,
        dont_know: bool = False,
        staked_score: Optional[float] = None,
        brier: Optional[float] = None,
        time_ms: Optional[float] = None,
        topic: str = "",
        difficulty: str = "Moderate",
        item_type: str = "single",
        irt_a: float = 1.2,
        irt_b: float = 0.0,
        irt_c: float = 0.25,
    ) -> None:
        now = qs_now()
        self._conn.execute(
            """
            INSERT INTO responses (
                session_id, item_id, category_id, topic, difficulty, item_type,
                score, confidence, dont_know, staked_score, brier, time_ms,
                irt_a, irt_b, irt_c, graded_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session_id,
                item_id,
                category_id,
                topic,
                difficulty,
                item_type,
                float(score),
                confidence,
                1 if dont_know else 0,
                staked_score,
                brier,
                time_ms,
                float(irt_a),
                float(irt_b),
                float(irt_c),
                now,
            ),
        )
        self._conn.execute(
            "UPDATE sessions SET updated_at = ? WHERE session_id = ?",
            (now, session_id),
        )
        self._conn.commit()

    def finish_session(
        self, session_id: str, summary: Dict[str, Any], verified: bool = True
    ) -> None:
        now = qs_now()
        self._conn.execute(
            """
            UPDATE sessions
            SET status = 'finished', summary_json = ?, verified = ?,
                updated_at = ?, finished_at = ?
            WHERE session_id = ?
            """,
            (json.dumps(summary), 1 if verified else 0, now, now, session_id),
        )
        self._conn.commit()

    def get_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        row = self._conn.execute(
            "SELECT * FROM sessions WHERE session_id = ?", (session_id,)
        ).fetchone()
        if row is None:
            return None
        resps = self._conn.execute(
            "SELECT * FROM responses WHERE session_id = ? ORDER BY id ASC",
            (session_id,),
        ).fetchall()
        return {
            "session_id": row["session_id"],
            "learner_name": row["learner_name"],
            "email": row["email"],
            "team": row["team"],
            "categories": json.loads(row["categories_json"] or "[]"),
            "length": row["length"],
            "status": row["status"],
            "resume_code": row["resume_code"],
            "self_ratings": json.loads(row["self_ratings_json"] or "{}"),
            "summary": json.loads(row["summary_json"] or "{}"),
            "verified": bool(row["verified"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "finished_at": row["finished_at"],
            "responses": [dict(r) for r in resps],
        }

    def list_sessions(self) -> List[Dict[str, Any]]:
        """List all assessment sessions (`qs_sessions`)."""
        rows = self._conn.execute(
            """
            SELECT s.*, COUNT(r.id) AS answered
            FROM sessions s
            LEFT JOIN responses r ON s.session_id = r.session_id
            GROUP BY s.session_id
            ORDER BY s.created_at DESC
            """
        ).fetchall()
        per_cat = {"quick": 4, "standard": 8, "deep": 12}
        out: List[Dict[str, Any]] = []
        for r in rows:
            cats = json.loads(r["categories_json"] or "[]")
            planned = len(cats) * per_cat.get(r["length"], 8)
            ans = int(r["answered"])
            out.append(
                {
                    "session_id": r["session_id"],
                    "status": r["status"],
                    "name": r["learner_name"],
                    "email": r["email"],
                    "team": r["team"],
                    "resume_code": r["resume_code"],
                    "categories": ",".join(cats),
                    "length": r["length"],
                    "answered": ans,
                    "planned": planned,
                    "progress": round(ans / planned, 3) if planned > 0 else None,
                    "verified": bool(r["verified"]),
                    "created_at": r["created_at"],
                    "updated_at": r["updated_at"],
                    "finished_at": r["finished_at"],
                }
            )
        return out

    def save_mastery(self, learner_name: str, state: MasteryState) -> None:
        self._conn.execute(
            """
            INSERT INTO mastery (
                learner_name, concept_id, stability_days, ease_factor,
                repetitions, lapses, last_score, last_reviewed_day
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(learner_name, concept_id) DO UPDATE SET
                stability_days = excluded.stability_days,
                ease_factor = excluded.ease_factor,
                repetitions = excluded.repetitions,
                lapses = excluded.lapses,
                last_score = excluded.last_score,
                last_reviewed_day = excluded.last_reviewed_day
            """,
            (
                learner_name,
                state.concept_id,
                state.stability_days,
                state.ease_factor,
                state.repetitions,
                state.lapses,
                state.last_score,
                state.last_reviewed_day,
            ),
        )
        self._conn.commit()

    def get_mastery(self, learner_name: str) -> Dict[str, MasteryState]:
        rows = self._conn.execute(
            "SELECT * FROM mastery WHERE learner_name = ?", (learner_name,)
        ).fetchall()
        return {
            r["concept_id"]: MasteryState(
                concept_id=r["concept_id"],
                stability_days=r["stability_days"],
                ease_factor=r["ease_factor"],
                repetitions=r["repetitions"],
                lapses=r["lapses"],
                last_score=r["last_score"],
                last_reviewed_day=r["last_reviewed_day"],
            )
            for r in rows
        }

    def save_interview(
        self,
        candidate: str,
        interviewers: str = "",
        scope: str = "general",
        plan: Optional[Sequence[Dict[str, Any]]] = None,
        grades: Optional[Sequence[Dict[str, Any]]] = None,
        finished: bool = False,
        interview_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        iv_id = interview_id or f"iv-{uuid.uuid4().hex[:8]}"
        now = qs_now()
        fin = now if finished else None
        status = "finished" if finished else "in_progress"
        self._conn.execute(
            """
            INSERT INTO interviews (
                interview_id, candidate, interviewers, scope, status,
                plan_json, grades_json, started_at, finished_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(interview_id) DO UPDATE SET
                candidate = excluded.candidate,
                interviewers = excluded.interviewers,
                scope = excluded.scope,
                status = excluded.status,
                plan_json = excluded.plan_json,
                grades_json = excluded.grades_json,
                finished_at = COALESCE(excluded.finished_at, interviews.finished_at)
            """,
            (
                iv_id,
                candidate,
                interviewers,
                scope,
                status,
                json.dumps(list(plan or [])),
                json.dumps(list(grades or [])),
                now,
                fin,
            ),
        )
        self._conn.commit()
        return self.list_interviews(interview_id=iv_id)[0]

    def list_interviews(
        self, interview_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Summarize saved interviews (`qs_interviews`)."""
        if interview_id:
            rows = self._conn.execute(
                "SELECT * FROM interviews WHERE interview_id = ?", (interview_id,)
            ).fetchall()
        else:
            rows = self._conn.execute(
                "SELECT * FROM interviews ORDER BY started_at DESC"
            ).fetchall()
        out: List[Dict[str, Any]] = []
        for r in rows:
            plan = json.loads(r["plan_json"] or "[]")
            grades = json.loads(r["grades_json"] or "[]")
            ratings = [x for x in (iv_rating(g) for g in grades) if x is not None]
            mean_r = (sum(ratings) / len(ratings)) if ratings else None
            out.append(
                {
                    "interview_id": r["interview_id"],
                    "candidate": r["candidate"],
                    "interviewers": r["interviewers"],
                    "scope": r["scope"],
                    "status": r["status"],
                    "questions": len(plan),
                    "graded": len(grades),
                    "rated": len(ratings),
                    "mean_rating": qs_round(mean_r, 2) if mean_r is not None else None,
                    "score": qs_round(2.0 * mean_r, 1) if mean_r is not None else None,
                    "started_at": r["started_at"],
                    "finished_at": r["finished_at"],
                }
            )
        return out

    def cohort_skill_gaps(self, team: Optional[str] = None) -> Dict[str, Any]:
        """Aggregate cohort skill scores and predicted-vs-demonstrated gaps by category."""
        query = "SELECT * FROM sessions WHERE status = 'finished'"
        params: Tuple[Any, ...] = ()
        if team:
            query += " AND team = ?"
            params = (team,)
        rows = self._conn.execute(query, params).fetchall()

        cat_scores: Dict[str, List[float]] = {}
        cat_gaps: Dict[str, List[float]] = {}
        learners: List[Dict[str, Any]] = []
        for r in rows:
            summary = json.loads(r["summary_json"] or "{}")
            cats = summary.get("categories", {})
            learners.append(
                {
                    "session_id": r["session_id"],
                    "name": r["learner_name"],
                    "team": r["team"],
                    "categories": cats,
                    "calibration": summary.get("calibration", {}),
                }
            )
            for cid, cdata in cats.items():
                if cdata.get("score") is not None:
                    cat_scores.setdefault(cid, []).append(float(cdata["score"]))
                if cdata.get("gap") is not None:
                    cat_gaps.setdefault(cid, []).append(float(cdata["gap"]))

        by_category: Dict[str, Dict[str, Any]] = {}
        for cid, scores in sorted(cat_scores.items()):
            mean_sc = qs_round(sum(scores) / len(scores), 1)
            gaps = cat_gaps.get(cid, [])
            mean_gap = qs_round(sum(gaps) / len(gaps), 1) if gaps else None
            by_category[cid] = {
                "n_learners": len(scores),
                "mean_score": mean_sc,
                "min_score": min(scores),
                "max_score": max(scores),
                "band": band(mean_sc),
                "level_name": QS_LEVELS[band(mean_sc) - 1],
                "mean_gap": mean_gap,
            }

        return {
            "team": team or "all",
            "n_sessions": len(rows),
            "by_category": by_category,
            "learners": learners,
        }

    def save_notebook(
        self, notebook_id: str, title: str, payload: Dict[str, Any]
    ) -> None:
        now = qs_now()
        self._conn.execute(
            """
            INSERT INTO notebooks (notebook_id, title, payload_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(notebook_id) DO UPDATE SET
                title = excluded.title,
                payload_json = excluded.payload_json,
                updated_at = excluded.updated_at
            """,
            (notebook_id, title, json.dumps(payload), now, now),
        )
        self._conn.commit()

    def load_notebook(self, notebook_id: str) -> Optional[Dict[str, Any]]:
        row = self._conn.execute(
            "SELECT * FROM notebooks WHERE notebook_id = ?", (notebook_id,)
        ).fetchone()
        if row is None:
            return None
        return json.loads(row["payload_json"])

    def list_notebooks(self) -> List[Dict[str, Any]]:
        rows = self._conn.execute(
            "SELECT notebook_id, title, created_at, updated_at FROM notebooks ORDER BY updated_at DESC"
        ).fetchall()
        return [dict(r) for r in rows]


def results_long(records: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Flatten completed assessment JSON payloads into long format (`qs_results(format='long')`)."""
    out: List[Dict[str, Any]] = []
    for r in records:
        sess = r.get("session", {})
        user = sess.get("user", {})
        summary = r.get("summary", {})
        cats = summary.get("categories") or []
        srv_cats = (r.get("server") or {}).get("categories") or {}
        if isinstance(cats, dict):
            cat_iter = [{"id": k, **v} for k, v in cats.items()]
        else:
            cat_iter = cats
        new_scale = summary.get("scale") == "0-10"
        for c in cat_iter:
            cid = c.get("id")
            v = srv_cats.get(cid, c)
            theta = v.get("theta")
            se = v.get("se")
            sc = score10(float(theta)) if theta is not None else v.get("score")
            sr = c.get("selfRating")
            if not new_scale and sr is not None:
                sr = 2.0 * float(sr) - 1.0
            gap = qs_round(float(sr) - float(sc), 1) if (sr is not None and sc is not None) else None
            lv = band(float(sc)) if sc is not None else None
            out.append(
                {
                    "session_id": sess.get("id", ""),
                    "name": user.get("name", ""),
                    "email": user.get("email", ""),
                    "team": user.get("team", ""),
                    "verified": bool(r.get("serverVerified")),
                    "scale": "0-10" if new_scale else "upgraded",
                    "category": cid,
                    "n": v.get("n"),
                    "score": sc,
                    "ci_low": score10(float(theta) - 1.96 * float(se))
                    if (theta is not None and se is not None)
                    else None,
                    "ci_high": score10(float(theta) + 1.96 * float(se))
                    if (theta is not None and se is not None)
                    else None,
                    "self_rating": sr,
                    "gap": gap,
                    "level": lv,
                    "level_name": QS_LEVELS[lv - 1] if lv is not None else None,
                    "theta": theta,
                    "se": se,
                    "accuracy": c.get("accuracy"),
                }
            )
    return out


def results_wide(records: Sequence[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Pivot completed assessment records into wide format (`qs_results(format='wide')`)."""
    long_rows = results_long(records)
    by_sid: Dict[str, Dict[str, Any]] = {}
    for row in long_rows:
        sid = row["session_id"]
        if sid not in by_sid:
            by_sid[sid] = {
                "session_id": sid,
                "name": row["name"],
                "email": row["email"],
                "team": row["team"],
                "verified": row["verified"],
                "scale": row["scale"],
            }
        cid = row["category"]
        for k in ("self_rating", "score", "level_name", "gap"):
            by_sid[sid][f"{cid}_{k}"] = row[k]
    return list(by_sid.values())


def question_card(r: Dict[str, Any], idx: int) -> str:
    """Render an interview question card HTML snippet (`question_card`)."""
    dif = str(r.get("dif_norm") or r.get("difficulty") or "Moderate")
    bg = DIFF_BG.get(dif, "#F5F5F5")
    bd = DIFF_BORDER.get(dif, "#607D8B")
    return (
        f'<div class="q-card" style="background:{bg};border-left:8px solid {bd};">'
        f'<div class="q-head"><span class="q-num">#{idx:02d}</span>'
        f'<span class="q-badge" style="background:{bd};">{html.escape(dif)}</span>'
        f'<span class="q-id">{html.escape(str(r.get("question_id", "")))}</span></div>'
        f'<div class="q-text"><strong>Question: </strong>{html.escape(str(r.get("question", "")))}</div>'
        f'<div class="q-ans"><strong>Expected response: </strong>{html.escape(str(r.get("expected_response") or "-"))}</div>'
        "</div>"
    )


def archive_results(
    store: TeamStore,
    output_file: str | Path,
    fmt: str = "zip",
) -> Path:
    """Export sessions and interviews to a zip or tar.gz archive (`qs_archive`)."""
    out = Path(output_file)
    out.parent.mkdir(parents=True, exist_ok=True)
    sessions = store.list_sessions()
    interviews = store.list_interviews()
    cohort = store.cohort_skill_gaps()

    def _csv_bytes(rows: List[Dict[str, Any]]) -> bytes:
        if not rows:
            return b""
        from io import StringIO

        buf = StringIO()
        writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
        return buf.getvalue().encode("utf-8")

    files = {
        "exports/sessions.csv": _csv_bytes(sessions),
        "exports/interviews.csv": _csv_bytes(interviews),
        "exports/cohort.json": json.dumps(cohort, indent=2).encode("utf-8"),
        "README.txt": f"PolyglotR archive created {qs_now()}\n".encode("utf-8"),
    }

    if fmt == "zip":
        with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for name, data in files.items():
                zf.writestr(name, data)
    elif fmt == "tar.gz":
        from io import BytesIO

        with tarfile.open(out, "w:gz") as tf:
            for name, data in files.items():
                info = tarfile.TarInfo(name=name)
                info.size = len(data)
                tf.addfile(info, BytesIO(data))
    else:
        raise ValueError(f"Unsupported archive format: {fmt}")
    return out
