# PolyglotR: languages, learned.

**Learn ten of the world's most spoken languages — from any of the other nine — in one offline-ready R package.**

PolyglotR combines an objective-driven **A1–B2 learning path**, **SM-2 spaced-repetition flashcards**, a **3-parameter IRT adaptive skill check** (powered by QuantSkill's psychometric engine), a **live-pitch Mandarin tone coach**, and **Songs & Films** with level-mixed lyrics and subtitles. One front end ships three ways: as a **Shiny server app**, a **single 5.5 MB offline HTML file**, or an **installable mobile PWA**.

**Languages (courses & UI, with RTL for Arabic & Hebrew):** English · 中文 (Mandarin + HSK 1–2) · Português · हिन्दी · Español · Français · العربية · Deutsch · Русский · עברית.

| Delivery mode | Entry point | Where progress lives |
|---|---|---|
| **Shiny app** | `PolyglotR::run_app()` · `app.R` | Server profiles (merged across devices), server-verified skill checks, class dashboard, media/TTS proxy & `pg_engagement()` |
| **Standalone HTML** | `inst/standalone/polyglotr.html` · `pg_export_html()` | Browser `localStorage` — one 5.5 MB offline file for all 10 languages (email, USB, or static host) |
| **Installable PWA** | `pg_export_pwa("polyglotr-app")` | Browser `localStorage` + service worker offline lessons, mobile bottom tab bar & Add to Home Screen |

> **Watch it in action:** [30s teaser](media/PolyglotR_teaser_30s.mp4) · [60s voiced demo](media/PolyglotR_demo_60s.mp4) · Captions: [EN](media/PolyglotR_demo_60s.srt) · [PT-BR](media/PolyglotR_demo_60s_pt-BR.srt) · [HE](media/PolyglotR_demo_60s_he.srt) · [All 39 screenshots →](docs/GALLERY.md)

---

## Ten languages, RTL & objective-driven paths

Pick up to three real-world goals (**Travel, Work, Films & series, Comics, Dating, News, Survival basics**) and PolyglotR restructures the **42 A1–B2 units + 8 mission units** so the words, phrases, and role-play dialogues you actually need come first — with an optional 5-minute positioning test to skip what you already know.

| | |
|---|---|
| ![Product page with 10-language picker](man/figures/landing.jpg)<br>**Auto-detected 10-language UI (incl. Arabic & Hebrew RTL)** | ![Objective-driven path](man/figures/path.jpg)<br>**A1–B2 path tailored to your objectives & missions** |

---

## Interactive lessons, speech lab & Mandarin tone coach

Lessons cycle through word-photo immersion, recall, sentence building, dialogue replies, accented/pinyin typing, dictation, Chinese character tracing, and free writing — always explaining the grammar rule on feedback. In Mandarin, the **tone coach** tracks your voice pitch (YIN F0) against each tone shape and scores sounds and tones separately in pinyin, paired with either device voices or an optional local **Kokoro-82M neural TTS** service.

| | |
|---|---|
| ![Interactive lesson](man/figures/lesson.jpg)<br>**Focused single-exercise lessons with rule feedback** | ![Mandarin tone coach](man/figures/tone-coach.jpg)<br>**Live pitch contour overlaid on Mandarin tone shapes** |

---

## How it works

![PolyglotR architecture diagram](docs/images/architecture.svg)

- **One codebase, three targets:** `data-raw/build.R` validates all 10 languages and 1,289 UI strings, compiles `curriculum.json` + `check_keys.tsv`, and bundles identical JS/CSS into Shiny, standalone HTML, and the PWA.
- **R ↔ JS scoring parity:** Typing tolerance, SM-2 scheduling, 3PL IRT ability estimates, streaks, and profile merging run identically in R and JavaScript, locked by `tests/testthat/fixtures/parity.json`.
- **Self-adapting performance:** Measures load times and FPS automatically, dropping heavy visual effects (*lite* mode) on low-power devices or when `prefers-reduced-motion` is enabled.

---

## Songs & films mixing, IRT skill checks & class progress

Load real songs (LRCLIB + MyMemory + YouTube) or film subtitles (Wikidata + OpenSubtitles / `.srt`) and drag the **0–10 mixing slider** to weave words you already know into lines at your exact level. Track mastery across **SM-2 flashcards**, **3-parameter IRT skill checks** (0–10 + indicative CEFR band + PDF report), personal content corrections (*Edit content*), and a **teacher class dashboard** with `pg_engagement()` analytics.

| | |
|---|---|
| ![Songs & films mixing player](man/figures/media-player.jpg)<br>**Lyrics mixed to your level with tap-to-flashcard glosses** | ![Progress & objective readiness](man/figures/progress.jpg)<br>**Objective readiness, skill radar & PDF progress reports** |

> See all 39 screens — including Arabic/Hindi lessons, character tracing, HSK 1–2, class dashboard, and mobile PWA views — in the **[Full Screenshot Gallery](docs/GALLERY.md)**.

---

## Install & run

Only two runtime R dependencies (`shiny`, `jsonlite`):

```r
install.packages(c("shiny", "jsonlite"))
install.packages(".", repos = NULL, type = "source")

PolyglotR::run_app(data_dir = "~/polyglotr-data", admin_code = "change-me")
```

For development without installing: `pkgload::load_all(); run_app()`.

- **Standalone HTML (no R required):** open `inst/standalone/polyglotr.html` directly, or rebuild via `PolyglotR::pg_export_html("polyglotr.html")`.
- **Installable PWA:** run `PolyglotR::pg_export_pwa("polyglotr-app")` and serve the folder over HTTPS (or `python3 -m http.server -d polyglotr-app` locally).

## Documentation & tests

- **[Technical Reference](docs/REFERENCE.md)** — Full curriculum stats across all 10 languages, word-photo fetching (`fetch_pictures.py`), `POLYGLOTR_*` deploy env vars, profile merging, `pg_learners()` / `pg_engagement()` admin API, benchmarks, and limitations (including native-speaker review notes for the v2.5 courses).
- **[Screenshot Gallery & Films](docs/GALLERY.md)** — All 39 annotated screenshots and demo videos.
- **[Curriculum Authoring Guide](docs/CONTENT.md)** · **[Release History](NEWS.md)**

```sh
Rscript -e 'devtools::test()'   # testthat suite
dev/tests/run_all.sh            # full 13-stage webR + Node + Playwright suite (94.2% R / 92.9% JS cov)
```

## License

MIT — see [LICENSE](LICENSE) and [LICENSE.md](LICENSE.md). Character-to-pinyin data uses `pypinyin` & `jieba` (MIT); demo films use Inter/Rubik fonts (OFL 1.1) and Kokoro-82M (Apache 2.0, not bundled).
