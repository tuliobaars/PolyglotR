"""Adversarial fuzzing tests: malformed HTML/MD, large repos & extreme bluffing."""

from __future__ import annotations

import random
from pathlib import Path

from polyglotr.assessment.adaptive import eap, score10
from polyglotr.assessment.penalization import (
    calibration_metrics,
    confidence_staked_score,
    detect_bluffing,
)
from polyglotr.ingest.docs import ingest_html, ingest_markdown, ingest_pdf_text
from polyglotr.ingest.repo import analyze_repo
from polyglotr.study.synthesis import build_study_pack


def test_fuzz_malformed_html_and_markdown():
    rng = random.Random(1337)
    weird_fragments = [
        "<div><p>unclosed<b><i><script>bad()</script><svg><path d='x'/>",
        "```python\ndef broken(:\n  pass\n",  # unclosed code fence
        "##### " + ("x" * 2000) + "\n\n**Term**: " + ("y" * 500),
        "\x00\xff\xfe<title><<<>>></title><dt>A</dt><dd></dd>",
        "<<<>>>>&&&;;;   \r\n\f\f\f",
        "",
        "   \n\n   ",
    ]
    for idx, frag in enumerate(weird_fragments):
        doc_h = ingest_html(frag, source_file=f"fuzz_{idx}.html")
        doc_m = ingest_markdown(frag, source_file=f"fuzz_{idx}.md")
        doc_p = ingest_pdf_text(frag, source_file=f"fuzz_{idx}.pdf.txt")
        pack, idx_bm25 = build_study_pack(docs=[doc_h, doc_m, doc_p])
        assert pack.to_dict()["title"]
        assert isinstance(idx_bm25.search("test"), list)

    # Random soup of tags and punctuation
    alphabet = list("<>/'\"#*-`abc123 \n\t\f")
    for trial in range(15):
        soup = "".join(rng.choice(alphabet) for _ in range(400))
        ingest_html(soup, source_file=f"soup_{trial}.html")
        ingest_markdown(soup, source_file=f"soup_{trial}.md")


def test_fuzz_large_multi_language_repo(tmp_path: Path):
    for i in range(60):
        (tmp_path / f"mod_{i}.py").write_text(
            f"def fn_{i}(x):\n    return x + {i}\n", encoding="utf-8"
        )
    for i in range(30):
        (tmp_path / f"script_{i}.R").write_text(
            f"rfn_{i} <- function(x) {{ x + {i} }}\n", encoding="utf-8"
        )
    for i in range(30):
        (tmp_path / f"query_{i}.sql").write_text(
            f"CREATE VIEW v_{i} AS SELECT {i} FROM t WHERE x > 0 GROUP BY x;\n",
            encoding="utf-8",
        )
    analysis = analyze_repo(tmp_path, max_files=200)
    assert len(analysis.symbols) == 120
    assert analysis.languages["python"] == 60
    assert analysis.languages["r"] == 30
    assert analysis.languages["sql"] == 30


def test_fuzz_extreme_guessing_and_bluffing_patterns():
    # Pattern 1: 100% high-confidence wrong guesses (extreme bluffer)
    bluff_records = []
    for _ in range(25):
        st = confidence_staked_score(0.0, confidence=0.99, c=0.25, dont_know=False)
        assert st["staked_score"] < -1.0
        bluff_records.append({"score": 0.0, "confidence": 0.99, "timeMs": 400})
    cal = calibration_metrics(bluff_records)
    assert cal["overconfidence"] > 0.9
    assert detect_bluffing(bluff_records)["flagged"] is True

    # Pattern 2: Honest all "don't know" beats extreme bluffer
    dk_scores = [
        confidence_staked_score(0.0, confidence=0.99, c=0.25, dont_know=True)["staked_score"]
        for _ in range(25)
    ]
    assert sum(dk_scores) == 0.0
    assert sum(dk_scores) > sum(
        confidence_staked_score(0.0, 0.99, c=0.25)["staked_score"] for _ in range(25)
    )

    # Pattern 3: Extreme confidence values (NaN, Inf, -50, 9999) never crash
    for weird in (float("nan"), float("inf"), float("-inf"), -100, 9999, "???", None):
        res = confidence_staked_score(1.0, confidence=weird, c=0.25)
        assert 0.0 <= res["confidence"] <= 1.0

    # Pattern 4: Extreme IRT sequences remain bounded
    est_hi = eap([2.0] * 30, [2.0] * 30, [0.25] * 30, [1.0] * 30)
    est_lo = eap([2.0] * 30, [-2.0] * 30, [0.25] * 30, [0.0] * 30)
    assert score10(est_hi["theta"]) == 10.0
    assert score10(est_lo["theta"]) == 0.0
