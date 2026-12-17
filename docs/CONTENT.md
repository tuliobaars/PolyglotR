# Source Ingestion & Content Guide

PolyglotR compiles study packs and adaptive item banks directly from local files and multi-language code repositories with zero external APIs.

## Supported Document Formats (`polyglotr/ingest/docs.py`)

| Format | Extensions | Parsed Structures |
|---|---|---|
| Markdown | `.md`, `.markdown`, `.qmd`, `.rmd` | ATX headings, paragraphs, fenced code blocks (with language tags), bold/code definitions (`**Term**: ...`, `` `Term`: ... ``). |
| Saved HTML | `.html`, `.htm`, `.xhtml` | Headings (`h1`–`h6`), paragraphs, list items, `<pre>` code blocks, and `<dl><dt><dd>` definition lists; strips `<script>`, `<style>`, `<svg>`, and `<iframe>`. |
| Textbooks / Plain Text | `.txt` | `Chapter` / `Section` / `Unit` / `Module` headings, paragraphs, and `Term is defined as ...` / `Definition: ...` patterns. |
| Extracted PDF Text | `.pdf.txt` or form-feed (`\f`) text | Page-level chunks with ligature normalization (`fi`, `fl`), de-hyphenation across line breaks, and inline definition extraction. |

Every parsed `DocumentChunk` records `line_start`, `line_end`, `byte_start`, `byte_end`, and a SHA-256 `ProvenancePointer` linking back to the raw source file.

## Supported Code Languages (`polyglotr/ingest/repo.py`)

- **Python** (`.py`): Full stdlib `ast` parsing for functions, async functions, classes, signatures, docstrings, call graphs, pure-AST code-output drills, and deterministic bug-spotting mutations.
- **R** (`.r`, `.R`), **SAS** (`.sas`), **SQL** (`.sql`), **JavaScript** (`.js`, `.mjs`, `.cjs`, `.jsx`), and **C/C++** (`.c`, `.h`, `.cpp`, `.hpp`): Structural tokenization for functions, macros, procedures, data steps, tables/views, comments, call graphs, and cross-language idiom detection (`Group & Aggregate`, `Filtering & Subsetting`, `Joining & Merging`, `Missing Value Handling`).

## Custom Question Banks & Validation

Custom JSON question banks can be validated and compiled via `polyglotr.assessment.penalization.validate_items()` and `polyglotr.reporting.calibration.build_bank_from()`. The validator checks:
- Contiguous options and valid answer letters for `single`, `multi`, `order`, `sjt`, `scenario`, `text`, and `open` items.
- Scenario step numbering (`ID.1`, `ID.2`, ...) and orphan step detection.
- Test-wiseness audit (`testwise_audit`) flagging longest-option giveaways and "all/none of the above" options.
- Default 3PL IRT parameter assignment (`irt_a`, `irt_b`, `irt_c`).
