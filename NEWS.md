# PolyglotR 2.0.0 — Python + Vanilla JS Offline Study Studio

## Architecture Migration
* **Standalone Python (3.9–3.12) + Vanilla JS platform**: Retired all legacy R/Shiny runtime files (`R/`, `app.R`, `DESCRIPTION`, `NAMESPACE`, `man/`, `inst/`, `srcjs/`, `data-raw/`, `tests/testthat/`) in favor of a zero-dependency Python standard-library package (`polyglotr`) and zero-CDN browser frontend (`polyglotr/web/`).
* **100% Offline & Zero-LLM**: Runs completely locally with no external APIs, no LLM tokens, no ML weights, and no external CDNs.

## Assessment, Calibration & Team Persistence
* **3PL IRT Adaptive Core** (`polyglotr/assessment/adaptive.py`): Quadrature EAP ability ($\theta$) estimation, piecewise-linear 0–10 scaling, band/level mapping, Fisher Information, and dynamic next-item selection with golden numeric parity tests (`tests/test_assessment_parity.py`).
* **Confidence Staking & Guessing Penalization** (`polyglotr/assessment/penalization.py`): Formula guessing penalties, honest "Don't Know" pass (0 penalty), Brier and logarithmic proper scoring rules, Expected Calibration Error (ECE), and high-confidence bluffing detection.
* **Spaced-Repetition Mastery Decay** (`polyglotr/assessment/mastery.py`): Ebbinghaus retention curves, target-retention scheduling, and confidence-aware SM-2 stability updates.
* **SQLite Team & Interview Dashboard** (`polyglotr/team/dashboard.py`, `polyglotr/reporting/calibration.py`): Persistent learner sessions, cohort skill-gap aggregation, structured interview mode, printable HTML calibration reports, and `.zip`/`.tar.gz` exports.

## Offline Ingestion, Study Synthesis & Item Generation
* **Grounded Document & Multi-Language Repo Parsers** (`polyglotr/ingest/`): Deterministic parsers for Markdown, saved HTML, textbooks, and extracted PDF text, plus Python `ast` analysis and structural tokenizers for R, SAS, SQL, JavaScript, and C/C++ with cross-language idiom mapping.
* **SHA-256 Source Provenance** (`polyglotr/reporting/traceability.py`): Exact file/line/byte SHA-256 pointers verifiable against source files.
* **Zero-LLM Study Pack & Item Generator** (`polyglotr/study/`, `polyglotr/items/`): TF-IDF keyphrases, TextRank summaries, Okapi BM25 search, concept graphs, flashcards, two-voice study scripts, and template/AST-driven quiz items.

## CLI, Local Server, Portable HTML Exporter & Verification
* **CLI & HTTP Server** (`python -m polyglotr`): `ingest`, `compile`, `exam`, `report`, and `serve` subcommands plus single-file portable HTML bundles (`polyglotr/exporter.py`).
* **Verification**: Full `pytest` + `pytest-cov` suite (94% Python coverage), adversarial fuzzing (`tests/test_fuzz_adversarial.py`), and Playwright headless Chromium E2E specs (91.12% V8 JS coverage).
* **Optional Tooling**: `dev/video/` (and `media/`) remains optional standalone media-production tooling and is not part of the Python Study Studio runtime.
