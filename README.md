# PolyglotR — Offline Zero-LLM Study Studio & Adaptive Assessment

PolyglotR is a standalone, **100% offline Python (3.9–3.12) + Vanilla JS** study studio and adaptive assessment platform with **zero LLM APIs, zero ML weights, zero external CDNs, and zero R/Shiny dependencies**.

## Features
- **Offline Document & Multi-Language Repo Ingestion** (`polyglotr/ingest/`):
  - Deterministic parsers for Markdown, saved HTML, textbooks, and extracted PDF text with exact line/byte offsets.
  - Python `ast` analyzer + structural tokenizers for **R, SAS, SQL, JavaScript, and C/C++** extracting signatures, docstrings, call graphs, and cross-language idioms.
  - Exact **SHA-256 provenance pointers** (`polyglotr/reporting/traceability.py`) linking every generated artifact back to its source line/symbol.
- **Zero-LLM Study Synthesis & Item Generation** (`polyglotr/study/`, `polyglotr/items/`):
  - TF-IDF keyphrase extraction, TextRank extractive summaries, Okapi BM25 offline search, concept co-occurrence graphs, flashcards, and two-voice (Host/Expert) study-guide scripts.
  - Template- and AST-driven cloze, definition-matching, code-output, bug-spotting, and cross-language drills with same-category distractors.
- **Confidence-Staked Adaptive IRT Assessment** (`polyglotr/assessment/`, `polyglotr/reporting/`, `polyglotr/team/`):
  - 3PL IRT EAP ability ($\theta$) estimation, Fisher Information next-item selection, guessing penalization, Brier & log proper scoring rules, bluffing detection, and SM-2/Ebbinghaus mastery decay.
  - Predicted-vs-demonstrated reality-check calibration reports, SQLite persistence, cohort skill-gap dashboard, and structured interview mode.
- **Offline Browser UI & Single-File Portable HTML Exporter** (`polyglotr/web/`, `polyglotr/exporter.py`):
  - Zero-CDN HTML5 + CSS3 + Vanilla JS workspace served locally or exported as a self-contained single-file HTML bundle.

## Quickstart
```bash
# Ingest local docs or a multi-language repository into SQLite
python -m polyglotr ingest ./notes.md ./my_repo --db studio.sqlite

# Launch the local offline Study Studio UI
python -m polyglotr serve ./notes.md ./my_repo --db studio.sqlite --port 8765

# Compile a single-file portable offline HTML study/exam bundle
python -m polyglotr compile ./notes.md ./my_repo --out study_bundle.html

# Run a confidence-staked adaptive CLI exam
python -m polyglotr exam ./notes.md --db studio.sqlite --learner Alex --self-rating 7.0
```

## Testing & Coverage
```bash
pytest --cov=polyglotr --cov-report=term-missing
```
