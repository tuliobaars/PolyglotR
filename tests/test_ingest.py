"""Tests for deterministic document ingestion, provenance & multi-language repo analysis."""

from __future__ import annotations

from pathlib import Path

from polyglotr.ingest.docs import (
    ingest_document,
    ingest_html,
    ingest_markdown,
    ingest_pdf_text,
    ingest_textbook,
)
from polyglotr.ingest.repo import analyze_file, analyze_repo, detect_language
from polyglotr.reporting.traceability import ProvenanceRegistry, verify_pointer


def test_markdown_ingestion_and_provenance(tmp_path: Path):
    md_text = (
        "# Statistical Computing\n\n"
        "**Calibration**: Alignment between predicted confidence and empirical accuracy.\n"
        "`IRT`: Item Response Theory models item difficulty and learner ability.\n\n"
        "```python\n"
        "def add(x, y):\n"
        "    return x + y\n"
        "```\n"
    )
    f = tmp_path / "stats.md"
    f.write_text(md_text, encoding="utf-8")

    doc = ingest_document(f)
    assert doc.source_type == "markdown"
    assert doc.title == "Statistical Computing"
    assert len(doc.definitions) == 2
    assert any(c.kind == "code" and c.language == "python" for c in doc.chunks)

    reg = ProvenanceRegistry()
    for c in doc.chunks:
        assert verify_pointer(c.provenance, md_text) is True
        reg.register(c.chunk_id, c.provenance)
    verified = reg.verify_against_files()
    assert all(verified.values())
    assert len(reg.all_pointers()) == len(doc.chunks)


def test_html_textbook_and_pdf_text_ingestion(tmp_path: Path):
    html_src = (
        "<html><head><title>Web Notes</title><script>alert(1)</script></head>"
        "<body><h1>Data Engineering</h1>"
        "<dl><dt>Idempotency</dt><dd>Applying an operation multiple times yields the same result.</dd></dl>"
        "<p>Pipelines should be deterministic and reproducible.</p>"
        "<pre>SELECT * FROM events;</pre></body></html>"
    )
    hf = tmp_path / "page.html"
    hf.write_text(html_src, encoding="utf-8")
    hdoc = ingest_document(hf)
    assert hdoc.source_type == "html"
    assert hdoc.title == "Web Notes"
    assert len(hdoc.definitions) == 1
    assert all("alert(1)" not in c.text for c in hdoc.chunks)

    tb_src = (
        "Chapter 1: Foundations\n\n"
        "Variance is defined as the expected squared deviation from the mean.\n\n"
        "Section 1.2: Sampling\n\n"
        "Random sampling reduces selection bias across cohorts.\n"
    )
    tf = tmp_path / "book.txt"
    tf.write_text(tb_src, encoding="utf-8")
    tdoc = ingest_document(tf)
    assert tdoc.source_type == "textbook"
    assert len(tdoc.definitions) == 1
    assert any(c.kind == "heading" for c in tdoc.chunks)

    pdf_src = "Page one has ef\ufb01cient algo-\nrithms.\fDefinition: Bias means systematic error in estimation."
    pdoc = ingest_pdf_text(pdf_src, source_file="paper.pdf.txt")
    assert len(pdoc.chunks) == 2
    assert "efficient algorithms" in pdoc.chunks[0].text
    assert len(pdoc.definitions) == 1


def test_multi_language_repo_analyzer(tmp_path: Path):
    (tmp_path / "calc.py").write_text(
        'def aggregate_scores(df):\n    """Group and aggregate scores."""\n    return df.groupby("team").agg("mean")\n\n'
        "class Scorer:\n    def run(self, x):\n        return aggregate_scores(x)\n",
        encoding="utf-8",
    )
    (tmp_path / "analysis.R").write_text(
        "# Summarize by team\nsummarize_team <- function(df) {\n  df |> group_by(team) |> summarise(m = mean(score, na.rm = TRUE))\n}\n",
        encoding="utf-8",
    )
    (tmp_path / "report.sas").write_text(
        "* Team summary\n%macro team_agg(ds);\n  proc means data=&ds;\n    class team;\n    var score;\n  run;\n%mend;\n",
        encoding="utf-8",
    )
    (tmp_path / "queries.sql").write_text(
        "-- Team averages\nCREATE VIEW team_avg AS\nSELECT team, AVG(score) FROM results WHERE score IS NOT NULL GROUP BY team;\n",
        encoding="utf-8",
    )
    (tmp_path / "ui.js").write_text(
        "// Filter active learners\nexport const activeOnly = (rows) => rows.filter((r) => r.score !== null);\n",
        encoding="utf-8",
    )
    (tmp_path / "fast.c").write_text(
        "// Filter positive values\nint count_pos(int n) {\n  if (n > 0) return n;\n  return 0;\n}\n",
        encoding="utf-8",
    )

    assert detect_language("a.py") == "python"
    assert detect_language("a.unknown") is None
    assert analyze_file(tmp_path / "calc.py")

    analysis = analyze_repo(tmp_path)
    assert set(analysis.languages.keys()) >= {"python", "r", "sas", "sql", "javascript", "c"}
    assert len(analysis.symbols) >= 7
    assert any(i.concept == "Group & Aggregate" and len(i.examples) >= 3 for i in analysis.idioms)
    assert analysis.to_dict()["root"] == str(tmp_path)
