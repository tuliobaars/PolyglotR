"""Tests for zero-LLM study synthesis (TF-IDF, TextRank, BM25) and item generation."""

from __future__ import annotations

from pathlib import Path

from polyglotr.ingest.docs import ingest_markdown
from polyglotr.ingest.repo import analyze_repo
from polyglotr.items.generator import generate_item_bank
from polyglotr.study.synthesis import build_study_pack


def test_study_pack_and_item_bank_generation(tmp_path: Path):
    md = (
        "# Systems & Psychometrics\n\n"
        "**Brier Score**: Measures the mean squared difference between predicted probability and actual outcome.\n"
        "**Fisher Information**: Quantifies how much information an item provides about ability theta.\n"
        "**Spaced Repetition**: Schedules reviews near the forgetting threshold to strengthen memory stability.\n"
        "**Calibration**: Alignment between stated confidence and observed empirical accuracy.\n\n"
        "Adaptive testing selects the next item maximizing Fisher Information at the current ability estimate. "
        "Confidence staking rewards calibrated certainty and penalizes overconfident guessing. "
        "Spaced repetition tracks stability in days and schedules reviews before retention decays too far. "
        "Every generated flashcard and summary bullet carries a SHA-256 provenance pointer to its source line.\n"
    )
    doc = ingest_markdown(md, source_file="guide.md")

    (tmp_path / "math_ops.py").write_text(
        "def double_plus(x, y):\n    return x * 2 + y\n\n"
        "def is_pass(score):\n    return score >= 6\n",
        encoding="utf-8",
    )
    (tmp_path / "agg.R").write_text(
        "agg_r <- function(df) { group_by(df, id) }\n", encoding="utf-8"
    )
    (tmp_path / "agg.sql").write_text(
        "CREATE VIEW v AS SELECT id, COUNT(*) FROM t GROUP BY id;\n", encoding="utf-8"
    )
    repo = analyze_repo(tmp_path)

    pack, bm25 = build_study_pack(docs=[doc], repo=repo, title="Study Pack")
    assert len(pack.keyphrases) >= 5
    assert len(pack.summary) >= 2
    assert len(pack.concept_graph["nodes"]) >= 5
    assert len(pack.flashcards) >= 4
    assert len(pack.study_script) >= 4

    hits = bm25.search("Fisher Information adaptive", top_k=3)
    assert len(hits) >= 1
    assert hits[0]["score"] > 0

    items = generate_item_bank(docs=[doc], repo=repo)
    prefixes = {it["id"].split("-")[0] for it in items}
    assert "DEF" in prefixes
    assert "CLZ" in prefixes
    assert "OUT" in prefixes
    assert "BUG" in prefixes
    assert "XLG" in prefixes
    for it in items:
        assert "provenance" in it
        assert 0 <= it["answer"] < len(it["options"])
