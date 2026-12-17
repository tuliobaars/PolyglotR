# PolyglotR Study Studio Workspace Overview

The offline browser studio (`polyglotr/web/index.html`, `styles.css`, `app.js`) runs with zero external CDNs in two modes:

1. **Local Server Mode** (`python -m polyglotr serve ...`): Backed by the Python stdlib HTTP server and SQLite persistence (`TeamStore`).
2. **Portable Single-File HTML Mode** (`python -m polyglotr compile ... --out bundle.html`): Self-contained HTML file with embedded CSS, Vanilla JS, study pack, and local JS 3PL IRT EAP scoring engine.

## Workspace Views

| Tab | Capabilities |
|---|---|
| **Sources & Search** | Inline Markdown ingestion, grounded source chunk reader with SHA-256 provenance badges, and offline Okapi BM25 search. |
| **Concept Map** | Interactive SVG concept co-occurrence and code call graph with clickable node inspection (kind, weight, source citation). |
| **Study Guide & Script** | TextRank extractive summary bullets with citations, cross-language idiom comparison matrix, and deterministic two-voice (Host/Expert) study-guide dialogue. |
| **Flashcards** | Interactive flip cards generated from definitions, code symbols, and cross-language idioms with recall controls. |
| **Adaptive Quiz** | Confidence-staked 3PL IRT exam with live $\theta$ display, confidence slider, honest "Don't Know (0 Penalty)" pass, Brier/staked feedback, and an inline SVG predicted-vs-demonstrated reality-check gap chart. |
| **Team & Interview** | SQLite-backed cohort skill-gap summary by category and structured interview rubric grader. |

## Optional Demo Media Tooling

Pre-rendered promotional clips in `media/` and the video-rendering scripts in `dev/video/` are **optional standalone tooling** and are not required to build, run, or test the Python Study Studio.
