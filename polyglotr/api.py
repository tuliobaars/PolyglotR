"""High-level Python API (`StudyStudio`) unifying ingestion, synthesis, exams & SQLite."""

from __future__ import annotations

import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from polyglotr.assessment.adaptive import eap, select_next_item
from polyglotr.assessment.mastery import MasteryState, update_mastery
from polyglotr.assessment.penalization import confidence_staked_score, normalize_confidence
from polyglotr.assessment.scoring import grade_item
from polyglotr.ingest.docs import IngestedDocument, ingest_document, ingest_markdown
from polyglotr.ingest.repo import RepoAnalysis, analyze_repo
from polyglotr.items.generator import generate_item_bank
from polyglotr.reporting.calibration import (
    build_calibration_report_html,
    calibration_profile,
)
from polyglotr.study.synthesis import BM25Index, StudyPack, build_study_pack
from polyglotr.team.dashboard import TeamStore


class StudyStudio:
    """Offline Zero-LLM Polyglot Study Studio backed by SQLite."""

    def __init__(self, db_path: str | Path = ":memory:") -> None:
        self.store = TeamStore(db_path)
        self.docs: List[IngestedDocument] = []
        self.repo: Optional[RepoAnalysis] = None
        self.study_pack: Optional[StudyPack] = None
        self.bm25: Optional[BM25Index] = None
        self.item_bank: List[Dict[str, Any]] = []

    def close(self) -> None:
        self.store.close()

    def ingest_paths(
        self,
        paths: Sequence[str | Path],
        title: Optional[str] = None,
        notebook_id: str = "default",
    ) -> Dict[str, Any]:
        """Ingest local files (Markdown, HTML, text, PDF text) and/or code directories."""
        docs: List[IngestedDocument] = []
        repo: Optional[RepoAnalysis] = None

        for raw_p in paths:
            p = Path(raw_p)
            if p.is_dir():
                repo = analyze_repo(p)
                for doc_file in sorted(p.rglob("*")):
                    if doc_file.is_file() and doc_file.suffix.lower() in (".md", ".markdown", ".html", ".htm", ".txt"):
                        if not any(part.startswith(".") or part in ("node_modules", "__pycache__") for part in doc_file.parts):
                            docs.append(ingest_document(doc_file))
            elif p.is_file():
                docs.append(ingest_document(p))

        self.docs = docs
        self.repo = repo
        self.study_pack, self.bm25 = build_study_pack(docs=docs, repo=repo, title=title)
        self.item_bank = generate_item_bank(docs=docs, repo=repo)
        payload = self.notebook_payload()
        self.store.save_notebook(notebook_id, self.study_pack.title, payload)
        return payload

    def ingest_inline_markdown(
        self,
        text: str,
        title: str = "Notebook",
        source_file: str = "notes.md",
        notebook_id: str = "default",
    ) -> Dict[str, Any]:
        """Ingest inline Markdown text directly (useful for UI uploads or API)."""
        doc = ingest_markdown(text, source_file=source_file)
        self.docs = [doc]
        self.repo = None
        self.study_pack, self.bm25 = build_study_pack(docs=[doc], title=title)
        self.item_bank = generate_item_bank(docs=[doc])
        payload = self.notebook_payload()
        self.store.save_notebook(notebook_id, self.study_pack.title, payload)
        return payload

    def load_notebook(self, notebook_id: str = "default") -> Optional[Dict[str, Any]]:
        """Restore a persisted notebook payload from SQLite."""
        data = self.store.load_notebook(notebook_id)
        if not data:
            return None
        self.item_bank = list(data.get("items", []))
        return data

    def notebook_payload(self) -> Dict[str, Any]:
        """Return the complete serializable notebook (study pack + item bank + sources)."""
        return {
            "study_pack": self.study_pack.to_dict() if self.study_pack else None,
            "items": self.item_bank,
            "sources": [d.to_dict() for d in self.docs],
            "repo": self.repo.to_dict() if self.repo else None,
        }

    def search(self, query: str, top_k: int = 5) -> List[Dict[str, Any]]:
        """Run offline BM25 search across ingested documents and code symbols."""
        if not self.bm25:
            return []
        return self.bm25.search(query, top_k=top_k)

    def start_exam(
        self,
        learner_name: str,
        self_ratings: Optional[Dict[str, float]] = None,
        email: str = "",
        team: str = "",
        categories: Optional[Sequence[str]] = None,
    ) -> Dict[str, Any]:
        """Create a new confidence-staked adaptive exam session."""
        cats = list(categories) if categories else sorted({it["category_id"] for it in self.item_bank})
        return self.store.create_session(
            learner_name=learner_name,
            categories=cats,
            email=email,
            team=team,
            self_ratings=self_ratings,
        )

    def next_question(
        self, session_id: str, target_category: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """Pick the next adaptive item maximizing Fisher Information at current theta."""
        sess = self.store.get_session(session_id)
        if not sess:
            raise KeyError(f"Unknown session: {session_id}")
        resps = sess["responses"]
        asked = [r["item_id"] for r in resps]
        if resps:
            est = eap(
                [r["irt_a"] for r in resps],
                [r["irt_b"] for r in resps],
                [r["irt_c"] for r in resps],
                [r["score"] for r in resps],
            )
            theta = est["theta"]
        else:
            theta = 0.0
        item = select_next_item(theta, self.item_bank, asked_ids=asked, target_category=target_category)
        if not item:
            return None
        public = {k: v for k, v in item.items() if k != "answer"}
        public["current_theta"] = theta
        return public

    def submit_answer(
        self,
        session_id: str,
        item_id: str,
        response: Dict[str, Any],
        confidence: Any = 0.7,
        time_ms: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Grade one item, apply confidence staking & guessing penalty, update mastery."""
        sess = self.store.get_session(session_id)
        if not sess:
            raise KeyError(f"Unknown session: {session_id}")
        item = next((it for it in self.item_bank if it["id"] == item_id), None)
        if not item:
            raise KeyError(f"Unknown item: {item_id}")

        dont_know = bool(response.get("dontKnow"))
        graded = grade_item(item["type"], item["answer"], response, scores=item.get("scores"))
        staked = confidence_staked_score(
            graded["score"],
            confidence=confidence,
            c=float(item.get("irt_c", 0.25)),
            dont_know=dont_know,
        )
        self.store.record_response(
            session_id=session_id,
            item_id=item_id,
            category_id=item["category_id"],
            score=graded["score"],
            confidence=staked["confidence"],
            dont_know=dont_know,
            staked_score=staked["staked_score"],
            brier=staked["brier"],
            time_ms=time_ms,
            topic=item.get("topic", ""),
            difficulty=item.get("difficulty", "Moderate"),
            item_type=item["type"],
            irt_a=float(item.get("irt_a", 1.2)),
            irt_b=float(item.get("irt_b", 0.0)),
            irt_c=float(item.get("irt_c", 0.25)),
        )

        # Update spaced-repetition mastery state
        learner = sess["learner_name"]
        concept = item.get("topic") or item["category_id"]
        current_states = self.store.get_mastery(learner)
        prev = current_states.get(concept, MasteryState(concept_id=concept))
        day_now = time.time() / 86400.0
        updated = update_mastery(
            prev,
            score=graded["score"],
            current_day=day_now,
            confidence=normalize_confidence(confidence),
        )
        self.store.save_mastery(learner, updated)

        # Compute updated theta
        updated_sess = self.store.get_session(session_id)
        assert updated_sess is not None
        resps = updated_sess["responses"]
        est = eap(
            [r["irt_a"] for r in resps],
            [r["irt_b"] for r in resps],
            [r["irt_c"] for r in resps],
            [r["score"] for r in resps],
        )

        return {
            **graded,
            **staked,
            "answer": item["answer"],
            "explanation": item.get("explanation", ""),
            "provenance": item.get("provenance"),
            "theta": est["theta"],
            "se": est["se"],
            "mastery": updated.to_dict(),
        }

    def finish_exam(self, session_id: str) -> Dict[str, Any]:
        """Finalize session, compute predicted-vs-demonstrated calibration profile."""
        sess = self.store.get_session(session_id)
        if not sess:
            raise KeyError(f"Unknown session: {session_id}")
        profile = calibration_profile(
            sess["responses"], self_ratings=sess["self_ratings"]
        )
        self.store.finish_session(session_id, profile, verified=True)
        html_report = build_calibration_report_html(profile, learner_name=sess["learner_name"])
        return {
            "session_id": session_id,
            "learner_name": sess["learner_name"],
            "profile": profile,
            "report_html": html_report,
        }
