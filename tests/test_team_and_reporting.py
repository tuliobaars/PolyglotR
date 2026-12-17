"""Tests for TeamStore SQLite persistence, cohort gaps, interviews & HTML reports."""

from __future__ import annotations

import tarfile
import zipfile
from pathlib import Path

from polyglotr.assessment.mastery import MasteryState
from polyglotr.reporting.calibration import (
    build_bank_from,
    build_calibration_report_html,
    build_report_html,
    calibration_profile,
)
from polyglotr.team.dashboard import (
    TeamStore,
    archive_results,
    question_card,
    results_long,
    results_wide,
)


def test_team_store_cohort_interviews_and_archives(tmp_path: Path):
    db = tmp_path / "team.sqlite"
    store = TeamStore(db)
    try:
        s1 = store.create_session("Ada", ["python", "sql"], email="ada@example.org", team="Data", self_ratings={"python": 8.0})
        store.record_response(s1["session_id"], "Q1", "python", score=1.0, confidence=0.9, staked_score=1.2, brier=0.01)
        store.record_response(s1["session_id"], "Q2", "python", score=0.0, confidence=0.9, staked_score=-1.1, brier=0.81)

        sess = store.get_session(s1["session_id"])
        assert sess is not None and len(sess["responses"]) == 2
        profile = calibration_profile(sess["responses"], self_ratings=sess["self_ratings"])
        store.finish_session(s1["session_id"], profile, verified=True)

        assert len(store.list_sessions()) == 1
        cohort = store.cohort_skill_gaps(team="Data")
        assert cohort["n_sessions"] == 1
        assert "python" in cohort["by_category"]

        store.save_mastery("Ada", MasteryState(concept_id="sql", stability_days=5.0, repetitions=2))
        assert store.get_mastery("Ada")["sql"].stability_days == 5.0

        iv = store.save_interview(
            candidate="Grace",
            interviewers="Ada",
            plan=[{"id": "I1"}],
            grades=[{"score": 4.5}, {"grade": "partial"}, {"skipped": True}],
            finished=True,
        )
        assert iv["rated"] == 2
        assert iv["mean_rating"] == 3.5
        assert iv["score"] == 7.0

        store.save_notebook("nb1", "My Notes", {"hello": "world"})
        assert store.load_notebook("nb1") == {"hello": "world"}
        assert len(store.list_notebooks()) == 1

        zpath = archive_results(store, tmp_path / "arc.zip", fmt="zip")
        with zipfile.ZipFile(zpath) as zf:
            assert "exports/sessions.csv" in zf.namelist()

        tpath = archive_results(store, tmp_path / "arc.tar.gz", fmt="tar.gz")
        with tarfile.open(tpath) as tf:
            assert "exports/cohort.json" in tf.getnames()
    finally:
        store.close()


def test_reports_results_pivot_and_build_bank(tmp_path: Path):
    rows = [
        {"section": "Python", "block": 1, "dif_norm": "Easy", "question_id": "P1", "question": "What is PEP8?", "expected_response": "Style guide"},
        {"section": "Python", "block": 1, "dif_norm": "Advanced", "question_id": "P2", "question": "Explain GIL", "expected_response": "Global lock"},
    ]
    assert "P1" in question_card(rows[0], 1)
    rep_html = build_report_html(rows, title="Tech Screen", candidate="Grace")
    assert "Tech Screen" in rep_html and "Grace" in rep_html

    prof = calibration_profile(
        [{"category_id": "python", "a": 1.2, "b": 0.0, "c": 0.25, "score": 1.0, "confidence": 0.9}],
        self_ratings={"python": 6.0},
    )
    cal_html = build_calibration_report_html(prof, learner_name="Ada")
    assert "Calibration Report: Ada" in cal_html

    completed = [
        {
            "session": {"id": "s1", "user": {"name": "Ada", "email": "a@b.c", "team": "Core"}},
            "serverVerified": True,
            "summary": {
                "scale": "0-10",
                "categories": [{"id": "python", "n": 2, "theta": 0.5, "se": 0.7, "selfRating": 7.0, "accuracy": 0.5}],
            },
        }
    ]
    assert len(results_long(completed)) == 1
    wide = results_wide(completed)
    assert wide[0]["python_self_rating"] == 7.0

    res = build_bank_from(
        items=[{"id": "Q1", "category": "py", "difficulty": "Easy", "type": "single", "prompt": "1+1?", "option_a": "2", "option_b": "3", "correct": "A", "explanation": "Math"}],
        cats=[{"category_id": "py", "label": "Python", "short": "Py", "order": "1"}],
        outdir=tmp_path / "bank_out",
    )
    assert res["ok"] is True
    assert (tmp_path / "bank_out" / "question_bank.json").exists()
