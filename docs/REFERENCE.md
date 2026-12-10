# PolyglotR Technical Reference

Complete reference for PolyglotR's modules, 10-language curriculum statistics, word-photo pipeline, deployment configuration, learner syncing, teacher analytics, performance benchmarks, test suites, and known limitations.

For curriculum authoring rules, see [CONTENT.md](CONTENT.md). For all 39 screenshots, see [GALLERY.md](GALLERY.md).

## Full feature inventory

| Section | What learners do |
|---|---|
| **Setup** | One-time per-course setup: languages, up to 3 objectives, starting level, target date, daily goal, study plan, and optional 5-minute positioning test. |
| **Objectives** | Survival basics, Travel, Films & series, Comics, Dating, Work with foreign colleagues, News — each reorders the path around its foundations, dedicated **mission** unit (vocab, phrases, role-play), and target readiness. |
| **Path** | 42 A1–B2 units (15 A1, 12 A2, 9 B1, 6 B2) + 8 missions, each with ~7-word lessons, Phrases, Role-play, Grammar, Sounds, Idioms, Writing, Unit review (80% unlocks next), *Jump here* test-out, and a unit **guidebook**. |
| **Lessons** | Single-exercise focus with rule-based feedback: word photos (Rosetta-style), recall/meaning choices, pairs, sentence tiles, dialogue replies, typing (accepts accents & numbered pinyin), dictation, listening, speaking, tones, Chinese character tracing, and short free writing; mistakes return at the end. |
| **Vocabulary** | Every word, phrase, and idiom with audio, romanisation, noun gender, mastery, and 4 skill marks (**read, heard, said, written**), plus HSK 1–2 tags/filter in Mandarin and adjustable non-Latin character size. |
| **Flashcards** | Day-based SM-2 spaced repetition (*Again / Hard / Good / Easy*), daily new-card cap, recognise/recall/listen modes, 7-day forecast, and retention stats. |
| **Practice** | Personalised mix (due/weak words, mistakes, objective skills), Fix mistakes, Listening, Speaking, Grammar, Sounds, Idioms, Writing, Pictures only, and 60-second speed round. |
| **Speak & listen** | Listening lab, pronunciation studio (character match or Mandarin pinyin scoring sounds & tones separately), 12 role-play dialogues, Mandarin tone chart, and **YIN F0 tone coach** overlaying your live pitch contour on each tone shape. Works with device voices or any OpenAI-compatible neural TTS (`dev/tts_server.py` / Kokoro) + per-language speed pill (`1x / 0.75x / 0.5x`). |
| **Songs & films** | Lyrics (LRCLIB + MyMemory translation + YouTube alongside) and films/series (Wikidata + OpenSubtitles or local `.srt`), with a **0–10 mixing slider** weaving known words into lines; tap words for glosses & flashcards. Offline course dialogue scenes included. |
| **Edit content** | Learners can override any word, sentence, idiom, rule, exercise, or UI string for themselves (with warning + confirmation; synced with profile and inspectable by authors via `pg_content_edits()`). |
| **Progress** | XP, streaks, objective readiness, 20-week calendar, skill radar (practice + latest check + target), flashcard health, 26 achievements, PDF progress report, and JSON export. |
| **Skill check** | QuantSkill's 3-parameter IRT adaptive assessment across 6 skills with confidence stakes, 0–10 score + 95% interval, indicative CEFR band (Starter–B2), calibration gap, path placement, and PDF report. |
| **Class** | Teacher dashboard showing every learner's objectives, streaks, accuracy, and skill-check scores (from server with admin code, local device, or imported JSON files) + CSV/archive export. |
| **Settings** | Goals, languages, 10-language UI picker (RTL for Arabic & Hebrew), character size, voices, speed, one-tap mute, themes (light/dark/auto), PWA install, usage log, and self-measured performance/effects controls. |

## The curriculum in numbers (v2.5)

| Metric | English, Portuguese, Mandarin (each) | Spanish, French, German, Hindi, Arabic, Russian, Hebrew (each) |
|---|---|---|
| Words & phrases (incl. 66 in missions) | 983 (Mandarin: 1,002 with pinyin, incl. 19 particles/measure words) | 983 (gender in ES/FR/DE; romanised in HI/AR/RU/HE) |
| HSK 2.0 levels 1 & 2 | All 302 Mandarin words (153 + 149) | — |
| Sentences (incl. 34 role-play dialogues) | 678 | 678 (romanised in HI/AR/RU/HE) |
| Path units (A1 / A2 / B1 / B2) & missions | 42 (15 / 12 / 9 / 6) + 8 missions | Same |
| Grammar / Phonetics / Writing topics | 42 / 21–22 / 4–5 | 42 / 10 / 4 |
| Authored exercises | 419–455 | 169–179 |
| Idioms (literal, example, equivalents) | 42–44 | 26 |
| Explanations language | English, Portuguese & Chinese | English |

Totals across all 10 languages: **2,514 authored exercises**, **48,876 skill-check items**, **1,289 UI strings in 10 languages**, **4,023-character Mandarin pinyin table**, and **309 photographable words**.

*Editorial notice:* The v2.3 expansions, the 10-language UI translations, and the seven courses added in v2.5 were drafted with machine assistance and have not yet undergone native-speaker review (gaps and answerability are verified automatically). Learners can report/fix items in-app via *Edit content*, and authors can inspect edits via `pg_content_edits()`.

## Word photos pipeline

The UI uses line icons (never emoji) and openly licensed word photos (`inst/extdata/content/pictures.tsv` lists 309 concrete words; inspect with `pg_pictures()`).

`data-raw/fetch_pictures.py` (Python 3 + Pillow) searches **Openverse**, **Wikimedia Commons**, and optionally **Pexels** / **Pixabay** (`PEXELS_API_KEY` / `PIXABAY_API_KEY`), filtering strictly to reuse/crop-safe licenses (CC0, PD, CC BY, CC BY-SA, Pexels, Pixabay; NC only with `--allow-nc`, ND never), cropping to 400×300 (4:3 JPEG) into `inst/extdata/pictures/`, and recording full credits.

```sh
pip install pillow
python3 data-raw/fetch_pictures.py --contact you@example.org
python3 data-raw/fetch_pictures.py --review                     # data-raw/.pictures-cache/review.html
python3 data-raw/fetch_pictures.py --pick apple=3
python3 data-raw/fetch_pictures.py --own apple=~/apple.jpg --creator "Ana Lima"
Rscript data-raw/build.R                                        # embed into standalone/PWA & Shiny
```

This repository ships with **4 sample photos** (*cat*, *coffee*, *coin*, *universe* — CC0/PD from scikit-image) to demonstrate the workflow offline; run the script above to populate the remaining 305 words. Pass `pictures = FALSE` to `pg_export_html()` for a lighter build.

## Deployment & environment variables

`app.R` is the entry point for Posit Connect, Shiny Server, and shinyapps.io (`rsconnect::deployApp()`). Behind Posit Connect authentication, the signed-in username becomes the learner's profile automatically.

| Variable | Meaning |
|---|---|
| `POLYGLOTR_DATA` | Persistent directory for profiles, checks, and logs (default `user_data`). |
| `POLYGLOTR_ADMIN_CODE` | Unlocks the server class dashboard and archive download (disabled when unset). |
| `POLYGLOTR_CURRICULUM` | Optional custom curriculum folder built by `pg_build_curriculum()`. |
| `POLYGLOTR_OPENSUBTITLES_KEY` | Optional OpenSubtitles API key (`_USER` and `_PASSWORD` raise daily quota). |
| `POLYGLOTR_MYMEMORY_EMAIL` | Optional email raising MyMemory's daily lyrics translation quota. |
| `POLYGLOTR_TTS_URL` | Optional OpenAI-compatible `/v1/audio/speech` endpoint (e.g. `dev/tts_server.py` / Kokoro-FastAPI), tuned via `POLYGLOTR_TTS_KEY`, `POLYGLOTR_TTS_VOICES`, `POLYGLOTR_TTS_MODEL`. |

In Shiny mode, the **server** proxies all Songs & films and TTS calls (restricted to LRCLIB, MyMemory, Wikidata, OpenSubtitles, noembed, and configured TTS) so API keys never reach the browser. Standalone/PWA modes call public endpoints directly from the browser.

## Learners, merging & migration

- **Profiles:** Case/whitespace-insensitive learner names (no password unless behind Posit Connect). Shiny saves JSON files to `user_data/profiles/` with offline browser queuing and **conflict-free merging** (max XP/lessons/counters, latest flashcard review, unioned badges/mistakes/checks, latest objectives).
- **Verified skill checks (Shiny):** Every check answer is graded server-side against `check_keys.tsv`; mismatches are flagged `verified = FALSE`.
- **Migrating from PolyglotR v1 draft:** Automatic on startup (renames `<data>/users.json` to `users.json.migrated`, converts Leitner boxes to SM-2 cards, imports standalone `polyglotr.profiles` from `localStorage`). Manual helper: `pg_migrate_users("user_data/users.json", "user_data")`.

## Teacher & administrator analytics

All Shiny data is stored as plain files under `POLYGLOTR_DATA`:

```text
user_data/
├── profiles/<name>-<hash>.json        learner settings, XP, courses, lessons, flashcards, edits
├── checks/<checkId>.json              server log of every graded check item
├── completed/<time>_<name>_<id>.json  completed check + server verified block
├── responses.csv                      item-level graded responses for IRT calibration
├── audit.log                          JSON lines event audit trail
├── telemetry.csv                      anonymous performance reports
├── usage.csv                          salted-pseudonym engagement events
└── usage_salt.txt                     random server salt (keep private)
```

```r
library(PolyglotR)
d <- "user_data"
pg_learners(d)          # per-learner/course summary (XP, streak, lessons, words, objectives, placement)
pg_activity(d)          # daily XP, minutes, lessons, reviews, answers
pg_checks(d)            # skill-check scores (or "wide" format)
pg_responses(d)         # graded item responses
pg_audit(d)             # audit log
pg_telemetry(d)         # load times & FPS by browser/device
pg_usage(d)             # raw pseudonymised usage events
e <- pg_engagement()    # funnel, completion, exercise accuracy, adoption, D1/D7 retention
pg_content_edits(d)     # learners' personal content corrections
pg_archive(d, "polyglotr-2026-T1.tar.gz")
```

Usage tracking excludes learner names and answer text, uses a server-salted pseudonym in `usage.csv`, and can be toggled off per learner in *Settings → Your usage*.

## Performance & benchmarks

PolyglotR self-measures start-up times, page paint, sampled FPS, and memory (*Settings → Performance*), automatically switching from *full* to *lite* effects on low-end devices (≤ 2 cores / ≤ 2 GB RAM / Save-Data), `prefers-reduced-motion`, or < 30 FPS.

`dev/tests/perf.py` benchmarks the standalone page in CPU-rendered headless Chromium (3-run medians):

| Metric | 2.0.0 | 2.1.0 full | 2.1.0 lite | 2.2.0 full | 2.3.0 full | 2.3.0 lite | 2.5.0 full (10 langs) |
|---|---|---|---|---|---|---|---|
| First screen (ms) | 2475 | 475 | 340 | 416 | 492 | 750 | 581 |
| Opening Path (ms) | 611 | 168 | 103 | 146 | 282 | 156 | 285 |
| Opening Progress (ms) | 863 | 259 | 94 | 224 | 189 | 131 | 187 |
| Opening Vocabulary (ms) | 2235 | 415 | 152 | 663 | 572 | 409 | 453 |
| Landing FPS | 3.5 | 39 | 60 | 46 | 43 | 60 | 38 |
| Lesson confetti FPS | 3.5 | 25 | 60 | 31 | 25 | 60 | 26 |
| Page size (KB) | 1412 | 1642 | 1642 | 2564 | 4071 | 4071 | 5415 |

In v2.5.0, the ~49,000 skill-check items unpack lazily on check start (~0.15 s) instead of at boot.

## Architecture & repository layout

```text
inst/extdata/content/*.tsv   curriculum sources (one column per language -> CONTENT.md)
R/                           build/validation, Shiny protocol (pg_handle), profiles, IRT scoring, admin API
srcjs/js, srcjs/css          modular front end (core, i18n, engine, lessons, speech, tones, PDF, views)
inst/pwa/                    manifest, service worker, icons (pg_export_pwa)
inst/extdata/pictures/       word photos (embedded offline, served by Shiny)
data-raw/build.R             validates curriculum & compiles curriculum.json, Shiny assets & standalone HTML
data-raw/make_zh_pinyin.py   character -> pinyin table (pypinyin + jieba)
data-raw/fetch_pictures.py   open-license word photo fetcher & reviewer
dev/i18n/ui.py               manages & checks 10-language UI strings
dev/tts_server.py            local Kokoro-82M OpenAI-compatible TTS server
dev/video/                   demo film capture, edit, music & voice-over
```

Shared scoring logic (name keys, accented/pinyin typing, check grading, IRT estimates, streaks, profile merging) is implemented in both R and JavaScript and locked in sync by `tests/testthat/fixtures/parity.json`.

## Tests & coverage

```sh
Rscript -e 'devtools::test()'
Rscript -e 'covr::report(covr::package_coverage())'
dev/tests/run_all.sh                    # full suite via webR + Node + Playwright (no local R needed)
PG_PERF=1 dev/tests/run_all.sh          # includes headless Chromium perf benchmark
```

| Stage | Scope | Result |
|---|---|---|
| Build | Validates 10-language curriculum & i18n; builds Shiny + standalone | 0 warnings |
| Engine | JS engine + R/JS parity fixture (incl. AR/HE/RU/DE/FR spelling folding) | 162 checks |
| Tones & speech | Pinyin alignment of all ZH content, tone sandhi, YIN pitch tracking on 240 synthetic utterances, voice ranking & mute | 70 checks |
| Lessons | Builds every lesson & practice session across all 90 courses (`PG_FULL_LESSONS=1`), with & without mic/photos | 91,666 lessons · 1,159,869 exercises |
| Word photos | `fetch_pictures.py` against local Openverse/Wikimedia/Pexels/Pixabay mocks | 40 checks |
| Package | Static Rd/NAMESPACE checks + `testthat` (validation, 10 langs, packed checks, PWA, media proxy, TTS, `pg_content_edits`) | 1,042 expectations |
| R coverage | Statement coverage of `R/` in webR (`dev/tests/coverage.R`) | **94.2% of 1,710 statements** |
| Standalone E2E | Playwright click-through across setup, path, lessons, flashcards, IRT PDF, speaking, tracing, class, dark mode | 118 checks |
| v2.2–2.4 E2E | Mute, speed, fake-mic tone coach, HSK, 10 UI langs + RTL, theme, usage, zero emoji, word photos | 117 checks |
| v2.5 E2E | 10 languages (ES/AR/HI/DE), Edit content, Songs & films mocks, neural TTS mocks | 59 checks |
| PWA E2E | Emulated iPhone 13 & Pixel 7: manifest, SW, full offline lesson, 44 px targets | 44 checks |
| Shiny bridge E2E | Real R server code in webR (`pg_handle`) + `window.Shiny` shim: merge, verified checks, archive, `pg_engagement` | 29 checks |
| JS coverage | V8 precise line coverage of `srcjs/js` | **92.9% of 7,486 lines** |

## Limitations & notes

- **Tested via webR bridge:** v2.5 was developed and tested in webR + `dev/tests/shiny_bridge.mjs`; run `devtools::test()`, `R CMD check`, and `run_app()` on a local R install before production deployment.
- **Native-speaker review needed:** The 7 newer courses (v2.5) and new UI translations were machine-assisted and need native review before classroom use (Arabic is MSA; Hebrew/Russian omit vowel/stress marks; Hindi omits Urdu-style forms).
- **Speech & tone coach:** Device TTS/ASR availability varies by browser; the YIN F0 tone coach (~95% accuracy on synthetic voices) is best treated as constructive feedback rather than formal grading.
- **External media services:** Songs & films integrations (LRCLIB, MyMemory, Wikidata, OpenSubtitles, YouTube) were tested against mocks; lyrics/subtitles are copyrighted and kept local for personal study only. YouTube embeds require HTTP/HTTPS (Shiny or PWA, not `file://`).
- **Neural TTS & films:** Kokoro-82M covers EN, PT, ES, FR, HI, ZH (DE, AR, RU, HE fall back to device voices); demo film voice-overs are synthetic (Hebrew uses phonetic Spanish transcription).
- **Skill check & auth:** Skill checks are progress diagnostics (CEFR bands are indicative, not certificates; calibrate item difficulty with `pg_responses()`). Learner names are not passwords — use Posit Connect auth when access control matters. PWA service workers require HTTPS or `localhost`.
