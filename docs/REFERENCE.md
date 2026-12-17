# PolyglotR Technical Reference

Complete technical reference for PolyglotR's standalone **Python (3.9–3.12) + Vanilla JS** offline study studio, multi-language code/document ingestion engine, and confidence-staked 3PL IRT assessment core.

For source authoring and ingestion formats, see [CONTENT.md](CONTENT.md). For workspace views and optional media tooling, see [GALLERY.md](GALLERY.md).

## Core Architecture

PolyglotR has zero third-party Python runtime dependencies, zero LLM APIs, zero ML model weights, and zero external CDNs.

| Package | Responsibility |
|---|---|
| `polyglotr/assessment/scoring.py` | Item grading (`single`, `multi`, `order`, `sjt`, `scenario`, `text` with pinyin/accent folding), half-up rounding, test-wiseness audit, and bank bundling. |
| `polyglotr/assessment/penalization.py` | 3PL lower-asymptote guessing (`guess_c`), confidence staking, Brier and logarithmic proper scoring rules, Expected Calibration Error (ECE), bluffing detection, and bank validation. |
| `polyglotr/assessment/adaptive.py` | 3PL IRT probability (`prob_3pl`), quadrature EAP ability ($\theta$) estimation, piecewise-linear 0–10 scaling (`score10`), band/level mapping, Fisher Information, and dynamic next-item selection. |
| `polyglotr/assessment/mastery.py` | Ebbinghaus retention decay (`retention_probability`), target-retention review intervals, and confidence-aware SM-2 stability updates (`update_mastery`). |
| `polyglotr/ingest/docs.py` | Deterministic parsers for Markdown, saved HTML, plain-text textbooks, and extracted PDF text with exact line and byte provenance offsets. |
| `polyglotr/ingest/repo.py` | Python `ast` analyzer plus structural tokenizers for R, SAS, SQL, JavaScript, and C/C++ extracting signatures, docstrings, call graphs, and cross-language idioms. |
| `polyglotr/study/synthesis.py` | Offline TF-IDF keyphrase extraction, TextRank extractive summaries, Okapi BM25 ranking index, concept co-occurrence/call graphs, flashcards, and two-voice (Host/Expert) study scripts. |
| `polyglotr/items/generator.py` | Template- and AST-driven generator for definition-matching, cloze, code-output, bug-spotting, and cross-language drills with same-category distractors. |
| `polyglotr/reporting/traceability.py` | SHA-256 `ProvenancePointer` and `ProvenanceRegistry` verifying exact byte spans back to source files. |
| `polyglotr/reporting/calibration.py` | Predicted-vs-demonstrated gap profiles (`calibration_profile`) and standalone printable HTML calibration and interview reports. |
| `polyglotr/team/dashboard.py` | SQLite persistence (`TeamStore`), cohort skill-gap aggregation, structured interview mode, long/wide result pivots, and `.zip`/`.tar.gz` archiving. |
| `polyglotr/api.py`, `cli.py`, `server.py`, `exporter.py` | `StudyStudio` Python API, `python -m polyglotr` CLI, local stdlib `ThreadingHTTPServer`, and single-file portable HTML bundler. |
| `polyglotr/web/` | Zero-CDN HTML5 + CSS3 + Vanilla JS browser studio supporting both local server mode and standalone portable HTML bundles. |

## Correctness & Verification Bar

The core engines are verified against strict, automated acceptance bars:

1. **Numeric IRT & Scoring Parity**: `eap`, `score10`, `band`, `level`, `level_value`, `domain_score`, `guess_c`, and all item graders match golden reference values to exact rounded precision ($\le 10^{-3}$ for $\theta$/SE and exact decimal match for 0–10 scores) in `tests/test_assessment_parity.py`.
2. **Cryptographic Provenance Integrity**: Every ingested chunk and generated study/quiz artifact carries a SHA-256 `ProvenancePointer` whose byte slice verifies against the raw source file (`verify_pointer`).
3. **Adversarial & Fuzz Resilience**: `tests/test_fuzz_adversarial.py` verifies bounded behavior under malformed HTML/Markdown, unclosed fences, control bytes, 120-file multi-language repositories, `NaN`/`Inf`/out-of-range confidence values, and 100% high-confidence bluffing sequences.
4. **Coverage & E2E Thresholds**:
   - Python unit/integration/fuzz suite: `pytest --cov=polyglotr` passing with **> 92% Python coverage** (currently 94%) and Python 3.9–3.12 syntax compatibility.
   - Browser E2E suite: Playwright headless Chromium (`tests/e2e/test_studio_e2e.py`) passing across both live HTTP server mode and single-file portable HTML mode with **> 82% V8 JS coverage** (currently 91.12%).

## HTTP API & CLI Surface

- CLI (`python -m polyglotr`):
  - `ingest <paths...> [--db studio.sqlite] [--title ...] [--out pack.json]`
  - `compile <paths...> --out bundle.html [--title ...]`
  - `exam <paths...> [--db studio.sqlite] [--learner ...] [--self-rating 7.0]`
  - `report --db studio.sqlite --session <id> --out report.html`
  - `serve [paths...] [--db studio.sqlite] [--host 127.0.0.1] [--port 8765]`
- Local HTTP endpoints (`polyglotr/server.py`):
  - `GET /`, `/styles.css`, `/app.js`, `/api/health`, `/api/notebook`, `/api/search?q=...`, `/api/team/cohort`, `/api/team/sessions`, `/api/team/interviews`, `/api/export/html`
  - `POST /api/ingest`, `/api/exam/start`, `/api/exam/next`, `/api/exam/submit`, `/api/exam/finish`, `/api/team/interviews`

## Optional Tooling

The `dev/video/` directory (and rendered assets in `media/`) is **optional standalone media-production tooling** retained for generating promotional/demo videos. It is not imported by `polyglotr`, not required to run the Python Study Studio, and not required by the test suite.
