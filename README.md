# PolyglotR — Offline Python Study Studio & Adaptive Assessment

PolyglotR is a standalone, **100% offline Python (3.9–3.12) + Vanilla JS** study studio and adaptive assessment platform with **zero LLM APIs, zero ML model weights, zero external CDNs, and zero R/Shiny runtime dependencies**.

## What Is Built

- **Core Numeric Assessment & Calibration Engine** (`polyglotr/assessment/`, `polyglotr/reporting/`):
  - 3PL IRT quadrature EAP ability ($\theta$) estimation, piecewise-linear 0–10 scaling, band/level mapping, Fisher Information, and dynamic next-item selection.
  - Guessing penalization, confidence staking, Brier and logarithmic proper scoring rules, Expected Calibration Error (ECE), and high-confidence bluffing detection.
  - Ebbinghaus retention curves and confidence-aware SM-2 spaced-repetition mastery decay.
  - Predicted-vs-demonstrated gap profiles and standalone printable HTML calibration and interview reports.
- **Deterministic Multi-Language Ingestion & Provenance** (`polyglotr/ingest/`, `polyglotr/reporting/traceability.py`):
  - Offline parsers for Markdown, saved HTML, plain-text textbooks, and extracted PDF text with exact line and byte offsets.
  - Python `ast` analyzer plus structural tokenizers for **R, SAS, SQL, JavaScript, and C/C++** extracting signatures, docstrings, call graphs, and cross-language idioms.
  - SHA-256 `ProvenancePointer` citations verifiable against raw source byte spans.
- **Zero-LLM Study Synthesis & Item Generation** (`polyglotr/study/`, `polyglotr/items/`):
  - TF-IDF keyphrases, TextRank extractive summaries, Okapi BM25 search, concept co-occurrence/call graphs, flashcards, and two-voice (Host/Expert) study scripts.
  - Template- and AST-driven definition-matching, cloze, code-output, bug-spotting, and cross-language drills with same-category distractors.
- **CLI, Local HTTP Server, SQLite Persistence & Offline Browser UI** (`polyglotr/api.py`, `cli.py`, `server.py`, `exporter.py`, `team/dashboard.py`, `web/`):
  - `python -m polyglotr` subcommands (`ingest`, `compile`, `exam`, `report`, `serve`), zero-CDN vanilla JS UI, cohort/interview dashboard, and single-file portable HTML exporter.

## Verification Bar

- **Numeric Parity**: `tests/test_assessment_parity.py` locks `eap`, `score10`, `band`, `level`, `level_value`, `domain_score`, `guess_c`, and all item graders against golden reference outputs ($\le 10^{-3}$ tolerance on $\theta$/SE, exact match on 0–10 scores).
- **Python Test & Fuzz Suite**: `pytest --cov=polyglotr` passes across unit, integration, and adversarial fuzzing tests (`tests/test_fuzz_adversarial.py`) with **> 92% Python coverage** (verified at **94%**) and Python 3.9–3.12 compatibility.
- **Playwright E2E & JS Coverage**: Headless Chromium E2E specs (`tests/e2e/test_studio_e2e.py`) verify both local server mode and single-file portable HTML bundles with **> 82% V8 JS coverage** (verified at **91.12%**).

## Optional Tooling

`dev/video/` (and `media/`) contains **optional standalone media-production scripts** for rendering demo videos. It is not imported by `polyglotr` and is not required for installation, execution, or testing.

## Quickstart

```bash
# Ingest local documents or a multi-language repository into SQLite
python -m polyglotr ingest ./notes.md ./my_repo --db studio.sqlite

# Launch the local offline Study Studio UI
python -m polyglotr serve ./notes.md ./my_repo --db studio.sqlite --port 8765

# Compile a single-file portable offline HTML study/exam bundle
python -m polyglotr compile ./notes.md ./my_repo --out study_bundle.html

# Run a confidence-staked adaptive CLI exam
python -m polyglotr exam ./notes.md --db studio.sqlite --learner LearnerA --self-rating 7.0

# Run tests and coverage
pytest --cov=polyglotr --cov-report=term-missing
```

See [docs/REFERENCE.md](docs/REFERENCE.md) for the full technical reference and [docs/CONTENT.md](docs/CONTENT.md) for ingestion formats.
