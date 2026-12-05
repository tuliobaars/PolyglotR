# PolyglotR: languages, learned.

PolyglotR is a language-learning app in the spirit of Duolingo and Rosetta Stone, written as an
**R package**: a gamified **path** of short lessons shaped by **what the learner wants to do with the
language** (travel, work, study, films, comics, dating, the news, or just getting by), a **vocabulary** book
with a guidebook of grammar and sounds, **flashcards** with spaced repetition, personalised
**practice**, a **speak & listen** lab, and **progress** monitoring with an adaptive **skill check**,
objective readiness and a class dashboard, plus **songs and films** (lyrics and subtitles mixed to the
learner's level). It teaches **ten languages**, each to speakers of the other nine: **English, Mandarin
Chinese, Portuguese, Hindi, Spanish, French, Arabic, German, Russian and Hebrew** (the most spoken
languages in the world), with **all of HSK 1 and 2** and a **tone coach** for Mandarin; its interface
speaks the same ten languages (right to left in Arabic and Hebrew). Learners can **correct the
content** for themselves, and the voice can be a **natural (neural) voice service**.

It is a refactoring of the first PolyglotR draft on top of the architecture, design system,
questionnaire engine and progress analysis of **QuantSkill** (adaptive IRT skill check, confidence
stakes and calibration, radar charts, PDF reports, team dashboard, admin functions), extended for
language learning. One front-end ships three ways:

| Mode | How | Progress is kept |
|---|---|---|
| **Shiny app** | `PolyglotR::run_app()` / `polyglotr_app()` / `app.R` | on the server, per learner (any device); skill-check answers are graded by the server and results verified; class dashboard, data archive, performance telemetry and usage analytics (`pg_engagement()`) for teachers and admins |
| **Standalone HTML** | `inst/standalone/polyglotr.html` (or `pg_export_html()`) | in the browser (`localStorage`); one 5.5 MB file for the ten languages (plus the word photos, when installed) that works **offline**: email it, put it on a USB stick, host it anywhere |
| **Installable app (PWA)** | `pg_export_pwa("polyglotr-app")`, then host the folder (any static server, https) | in the browser, like the HTML file; installs on phones, tablets and computers ("Add to Home Screen") and works **offline** (service worker), with a bottom tab bar on phones |

**Films** in three languages, made from the real app by `dev/video/` (see [media/README.md](media/README.md)):

| | 30-second teaser | 60-second demo with voice-over | captions (.srt) |
|---|---|---|---|
| English | [teaser](media/PolyglotR_teaser_30s.mp4) | [demo](media/PolyglotR_demo_60s.mp4) | [captions](media/PolyglotR_demo_60s.srt) |
| Português (Brasil) | [teaser](media/PolyglotR_teaser_30s_pt-BR.mp4) | [demo](media/PolyglotR_demo_60s_pt-BR.mp4) | [legendas](media/PolyglotR_demo_60s_pt-BR.srt) |
| עברית (Hebrew) | [teaser](media/PolyglotR_teaser_30s_he.mp4) | [demo](media/PolyglotR_demo_60s_he.mp4) | [כתוביות](media/PolyglotR_demo_60s_he.srt) |

| ![Product page](man/figures/landing.jpg)<br>**Product page: the interface language picker** | ![Product page in a Hebrew browser](man/figures/landing-he.jpg)<br>**The same page opened by a Hebrew browser (dark mode)** |
|---|---|

| ![Choosing objectives](man/figures/setup-objectives.jpg) | ![Path with objectives](man/figures/path.jpg) |
|---|---|

## What is in it

| Section | What learners do |
|---|---|
| **Setup** | A one-time setup for each new learner, and for each new course: the languages, **objectives** (up to three), how much they already know, by when they need it and a daily goal, then **the plan** (their path and a weekly pace) and a choice between a 5-minute **positioning test** and the beginning. Every step is saved with the profile, by name, so a learner who leaves comes back to it. |
| **Objectives** | Survival basics, Travel, Films and series, Comics, Dating, Work with foreign colleagues, News. Each is a **special path**: its foundations, its **mission** unit (words, key phrases and a role-play dialogue of its own) and the units that matter for it come first, by level; the rest of the course follows as "more to explore". Practice leans towards the objective's skills and Home and Progress show **how ready** the learner is. |
| **Path** | 42 units from A1 to B2 (A1: greetings, numbers, questions, family, food, home, time, describing, actions, city, getting around, body, clothes, daily routine, jobs; A2: weather, work and school, shopping, free time, feelings, nature, trips, the restaurant, health, housework, sport, memories; B1: society, technology, ideas, work life, education, media, the environment, relationships, money; B2: science, politics, business, the arts, making your case, law and justice) plus 8 missions, each with lessons of about 7 new words (*New words*, *More words*, *Words 3*...), *Phrases*, *Role-play*, *Grammar*, *Sounds*, *Idioms*, *Writing* and a *Unit review*. Stars per lesson, passing the review (80%) opens the next unit, *Jump here* tests out of a unit, the positioning test opens the path at the learner's level. Every unit has a **guidebook**. |
| **Lessons** | One exercise at a time, "Check", then feedback with the **rule** that applies. Word photos (Rosetta-style immersion, see [Word photos](#word-photos)), meaning and recall choices, matching pairs, building sentences from tiles, replying in a dialogue, typing (accents and pinyin with tone numbers are accepted, typos get a note), dictation, listening, speaking, tones, tracing Chinese characters and short free writing with a checklist and self-rating. Mistakes come back at the end of the lesson. |
| **Vocabulary** | Every word, phrase and idiom with sound, romanisation, gender and mastery, and four marks: **read, heard, said and written** right at least once; in Mandarin, the **HSK level** of each word, an HSK filter and HSK 1-2 progress; the guidebook of every grammar, phonetics and writing topic. Anything can be added to the flashcards. Chinese characters (and, later, other non-Latin scripts) are drawn larger, and larger still if the learner asks. |
| **Flashcards** | Spaced repetition (SM-2 style, day-based): cards due today, then new words up to a daily limit; recognise, recall or listen; *Again / Hard / Good / Easy* with the next interval shown; a 7-day forecast, retention and mastery. |
| **Practice** | Personal practice (due and weak words, recent mistakes, grammar and sounds, and the skills the objectives need), fix my mistakes, listening, speaking, grammar, sounds, idioms, writing, pictures only, and a 60-second speed round; the modes an objective recommends come first. |
| **Speak & listen** | A listening lab (hear first, read later), a pronunciation studio (speech recognition with a character-by-character match, or record and compare; in Mandarin the match is made **in pinyin, sounds and tones scored apart**, with a chip per syllable), twelve role-play dialogues, the Mandarin tone chart and the **tone coach**: hear a word (whole, syllable by syllable or hummed), record yourself and see the **pitch of your voice over the shape of each tone**, with a verdict and a tip per syllable. Voices are the device's own (the most natural one installed, and Settings says how natural it is and how to get a better one), so it also works offline; or a **natural voice service** (any OpenAI-compatible speech endpoint, e.g. Kokoro with `dev/tts_server.py`, set in Settings or on the Shiny server). A **speed pill** (1x, 0.75x, 0.5x, per language) sits next to the speaker buttons. |
| **Songs & films** | Songs (lyrics from **LRCLIB**, lines translated by **MyMemory**, the YouTube video alongside) and films or series (found on **Wikidata**, subtitles from **OpenSubtitles** or your own .srt files) in the language you learn and yours, with a **mixing slider** from 0 (all in your language) to 10 (all in the new one): the level suggested follows your path and flashcards, the easiest lines switch first and the words you know are woven into the others. Tap a word for its meaning and add it to your flashcards, flip or hear a line, hide a word per line, follow the active line, fix the timing. Scenes from the course dialogues work offline. |
| **Edit content** | Each learner can correct any word, sentence, idiom, grammar or sounds note, exercise or interface text **for themselves** (a warning first, then a confirmation showing old and new text: corrections cannot be undone). They are kept with the profile, merged across devices, applied only when that learner is signed in, listed and exported in *My corrections*, and visible to course authors with `pg_content_edits()`. |
| **Progress** | XP, streak, words learned, lessons, time and accuracy; **objective readiness** (units done, skill-check scores against the objective's target); a 20-week activity calendar and XP per day against the daily goal; practice accuracy, the latest skill check and the objective's target on a radar; checks over time; flashcard health; what to work on next; 26 achievements; every course; a **PDF progress report** and a JSON export. |
| **Skill check** | QuantSkill's adaptive questionnaire for six skills (vocabulary, grammar, phonetics, listening, idioms, writing): rate yourself first, then answer with a **confidence stake**; a 3-parameter IRT model picks the next item and scores each skill **0-10** with a 95% range and an indicative CEFR band (Starter, A1, A2, B1, B2); self-rating vs measured, confidence calibration, focus topics, placement on the path, and a **PDF report**. The positioning test is a short version of it. |
| **Class** | Teachers see every learner: objectives, activity, streaks, words, lessons, accuracy and check scores per skill, from the server (admin code), from this device, or from progress files learners export. CSV export; in Shiny, a download of everything stored. |
| **Settings** | You and your goals (objectives, starting level, target date, placement), languages, **interface language** and character size, goals, voices, speed, sound effects and mute, your data and the **installable app**, **your usage** (what you use and for how long), and **performance** (how fast the app starts and how smoothly it animates on this device, with full or lite effects). |

Gamification: XP and a daily goal ring, streaks with a week strip, ranks (Tourist to Polyglot),
achievements, lesson stars, answer combos, a weekly league, word of the day, sounds and confetti
(with reduced-motion support). **One mute button** (top bar and lesson bar) silences everything that
plays by itself; speaker buttons still play when tapped. Light and dark themes (the sun / moon
button in the top bar says which one it turns on; Settings > Appearance also offers *Automatic*, which
follows the device), phone to desktop (bottom tab bar, safe areas, 44 px targets), keyboard shortcuts.

The interface is available in the same **ten languages**: English, 中文, Português, हिन्दी, Español,
Français, العربية, Deutsch, Русский and עברית. On a first visit it opens in the **browser's
language** (the first of `navigator.languages` it has: pt-BR and pt-PT give Portuguese, zh-TW gives
中文, anything else English), and the product page starts with a **language picker** listing all ten by
their own names (`?lang=xx` in the address also works). A pick is remembered on the device and kept
with the learner; after sign-in the interface follows the language the learner speaks unless they
pick another one (globe menu, Settings). Arabic and Hebrew turn the page **right to left**, and Arabic and
Hebrew text runs right to left in any page. Translations are always in the language the learner speaks;
grammar explanations of the seven newer courses are in English (see below).
*The new interface translations were written for this release without a native-speaker review:
please have them checked before using them with learners.*

| | | |
|---|---|---|
| ![The plan](man/figures/setup-plan.jpg)<br>**The plan (setup)** | ![Positioning test result](man/figures/positioning.jpg)<br>**Positioning test** | ![Home](man/figures/home.jpg)<br>**Home with objective readiness** |
| ![A lesson](man/figures/lesson.jpg)<br>**A lesson** | ![Feedback with the rule](man/figures/lesson-feedback.jpg)<br>**Feedback with the rule** | ![Role-play](man/figures/roleplay.jpg)<br>**Role-play: reply** |
| ![Guidebook](man/figures/guidebook.jpg)<br>**Guidebook** | ![Flashcards](man/figures/flashcards.jpg)<br>**Flashcards** | ![Practice](man/figures/practice.jpg)<br>**Practice** |
| ![Vocabulary](man/figures/vocabulary.jpg)<br>**Vocabulary** | ![Chinese, larger characters](man/figures/vocabulary-zh.jpg)<br>**Larger Chinese characters** | ![Idioms](man/figures/idioms.jpg)<br>**Idioms** |
| ![Dialogues](man/figures/speak.jpg)<br>**Speak & listen** | ![Tones](man/figures/tones.jpg)<br>**Mandarin tones** | ![Tracing](man/figures/trace.jpg)<br>**Tracing characters** |
| ![Progress](man/figures/progress.jpg)<br>**Progress** | ![Class](man/figures/class.jpg)<br>**Class dashboard** | ![Performance](man/figures/performance.jpg)<br>**Settings: performance** |
| ![Tone coach](man/figures/tone-coach.jpg)<br>**Tone coach (pitch of your voice)** | ![Tones in pinyin](man/figures/tone-feedback.jpg)<br>**Sounds and tones scored apart** | ![HSK](man/figures/hsk.jpg)<br>**HSK 1-2 progress** |
| ![Arabic](man/figures/rtl-arabic.jpg)<br>**Interface in Arabic (right to left)** | ![Audio settings](man/figures/settings-audio.jpg)<br>**Speed, effects, mute** | ![Your usage](man/figures/usage.jpg)<br>**Your usage** |
| ![Picture round](man/figures/lesson-photos.jpg)<br>**Picture round (the four sample photos)** | ![Arabic lesson](man/figures/lesson-arabic.jpg)<br>**Learning Arabic (right to left, romanised)** | ![Hindi lesson](man/figures/lesson-hindi.jpg)<br>**Learning Hindi (IAST)** |
| ![Spanish grammar](man/figures/grammar-note-spanish.jpg)<br>**A Spanish grammar note** | ![Songs & films](man/figures/media-library.jpg)<br>**Songs & films** | ![Mixing slider](man/figures/media-player.jpg)<br>**Lyrics mixed to your level, a word's gloss** |
| ![Edit content: warning](man/figures/edit-warning.jpg)<br>**Edit content: the warning first** | ![Edit content](man/figures/edit-content.jpg)<br>**Correcting a word** | ![Natural voice](man/figures/settings-voice.jpg)<br>**Voice: how natural, and a natural voice service** |

*Screenshots of the standalone page, made by `dev/screens.py` with a scripted learner (the older
activity history is simulated, and so are the device voices: headless browsers have none). The
picture round uses the four sample photos shipped; the other words get theirs from
`data-raw/fetch_pictures.py` (see [Word photos](#word-photos)).*
| ![Phone, dark](man/figures/phone-path.jpg) | ![Installable app on a phone](man/figures/phone-app.jpg) |
|---|---|

### The curriculum in numbers

Version 2.3 doubled the curriculum and took it from A1 to **B2**; 2.5 teaches it in **ten languages**:

| | English, Portuguese, Mandarin (each) | Spanish, French, German, Hindi, Arabic, Russian, Hebrew (each) |
|---|---|---|
| Words and phrases (shared concepts, 66 of them in missions) | 983 (Mandarin 1,002 with pinyin, incl. 19 particles and measure words taught only in Mandarin) | 983 (with noun genders in Spanish, French and German; romanised in Hindi, Arabic, Russian and Hebrew) |
| HSK 2.0 levels 1 and 2 | all 302 words in Mandarin (153 + 149) | |
| Sentences, incl. 34 role-play dialogues | 678 | 678 (romanised in Hindi, Arabic, Russian and Hebrew) |
| Units of the path (A1 / A2 / B1 / B2) and objectives | 42 (15 / 12 / 9 / 6), 8 missions | the same |
| Grammar topics (one per unit, A1 to B2) | 42 | 42 |
| Phonetics topics | 21 to 22 | 10 |
| Writing topics (incl. formal writing at B2) | 4 to 5 | 4 |
| Authored exercises | 419 to 455 | 169 to 179 |
| Idioms (with literal meaning, example and equivalents) | 42 to 44 | 26 |
| Explanations (grammar, sounds, idiom meanings) | in English, Portuguese and Chinese | in English |

2,514 authored exercises, 48,876 skill-check items, 1,289 interface strings in ten languages, a
character-to-pinyin table of 4,023 characters for pronunciation feedback, and 309 photographable words
(see [Word photos](#word-photos)). 2.4 taught three languages with 1,304 exercises and 15,254 check items.
Sources and authoring guide: [docs/CONTENT.md](docs/CONTENT.md).

*The 2.3 content (words, sentences, grammar guides, exercises and idioms in English, Portuguese and
Mandarin), the new interface strings in ten languages and **all the content of the seven languages
added in 2.5** (their words, sentences, grammar and phonetics guides, exercises and idioms, written with
machine help) have not been reviewed by native speakers; the Mandarin pinyin was generated with pypinyin
and checked by hand and by the alignment test, the Russian and Hindi romanisation is generated and the
Arabic and Hebrew one written by hand. The seven newer courses are also slimmer than the first three
(fewer phonetics topics, exercises and idioms; explanations in English only). Please have the content
reviewed before using it with learners: learners can already correct what they find (Edit content), and
`pg_content_edits()` collects their corrections.*

### Word photos

The interface uses line icons, never emoji. Pictures of words are **real photos** from openly licensed
collections, credited on the About page:

* `inst/extdata/content/pictures.tsv` lists the 309 words that can be photographed (concrete nouns and
  some actions), each with a search `query`, and, once fetched, its file and credit (title, creator,
  licence, source, collection). `pg_pictures()` returns the table with a `present` column.
* `data-raw/fetch_pictures.py` (Python 3 + Pillow) searches **Openverse** (800 million CC-licensed
  and public-domain images, no key needed) and **Wikimedia Commons**, plus **Pexels** and **Pixabay**
  if you set `PEXELS_API_KEY` / `PIXABAY_API_KEY`. It keeps only licences that allow reuse and
  cropping (CC0, public domain, CC BY, CC BY-SA, Pexels, Pixabay; NC only with `--allow-nc`, ND
  never), ranks the candidates (title match, landscape, no logos or drawings), crops them to 4:3
  (400 x 300 JPEG) into `inst/extdata/pictures/` and writes the credits back. Unsplash is not used:
  its API terms require hotlinking, which an offline app cannot do.

  ```sh
  pip install pillow
  python3 data-raw/fetch_pictures.py --contact you@example.org     # every word without a photo
  python3 data-raw/fetch_pictures.py --review                      # contact sheet: data-raw/.pictures-cache/review.html
  python3 data-raw/fetch_pictures.py --pick apple=3                # another candidate for a word
  python3 data-raw/fetch_pictures.py --own apple=~/apple.jpg --creator "Ana Lima"   # your own photo
  Rscript data-raw/build.R                                         # rebuild: the apps pick the photos up
  ```
  Always look at the review sheet: search results need a human eye.
* The standalone page and the PWA embed the photos (so they keep working offline; `pictures = FALSE`
  makes a lighter page), the Shiny app serves them from the curriculum folder.
* **This copy ships with only four photos** (*cat*, *coffee*, *coin* and *universe*: CC0 and
  public-domain images from scikit-image's sample data, credited like the others), to show the
  feature: the photo collections could not be reached where 2.3 was built. Run the script once to
  illustrate the other 305 words. Words without a photo are taught without one; with fewer than four
  photos the picture exercises and the "Pictures only" round are left out (the round says why). The
  browser tests also check the photo features on a copy where every word has a synthetic test card.

## Install and run

```r
install.packages(c("shiny", "jsonlite"))
install.packages(".", repos = NULL, type = "source")      # from this folder, or remotes::install_local(".")

PolyglotR::run_app(data_dir = "~/polyglotr-data", admin_code = "change-me")
```

Development without installing: `pkgload::load_all(); run_app()`. The only dependencies are `shiny`
and `jsonlite` (plus `testthat` and `pkgload` for development).

The **standalone page** needs nothing: open `inst/standalone/polyglotr.html` in a browser. To rebuild it
(for example after editing the curriculum): `PolyglotR::pg_export_html("polyglotr.html")`.

The **installable app**: `PolyglotR::pg_export_pwa("polyglotr-app")` writes `index.html`, a web app
manifest, icons and a service worker. Put the folder on any static host served over https (GitHub
Pages, Netlify, a school server; `python3 -m http.server -d polyglotr-app` for a local try), open it
once on a phone and choose "Add to Home Screen" (iOS: Share > Add to Home Screen; Android and desktop
Chrome/Edge: Install app, also offered in Settings). It then starts like an app and works offline.

### Deploy (Posit Connect, Shiny Server, shinyapps.io)

`app.R` in the package root is the entry point (deploy the folder with `rsconnect::deployApp()`,
or install the package on the server and use `library(PolyglotR); polyglotr_app()`).
Configure with environment variables:

| Variable | Meaning |
|---|---|
| `POLYGLOTR_DATA` | **Persistent** folder for profiles, skill checks and logs (default `user_data`). On Connect, point it to storage that survives redeployments. |
| `POLYGLOTR_ADMIN_CODE` | Unlocks the class dashboard from the server and the archive download. Off when unset. |
| `POLYGLOTR_CURRICULUM` | Optional: a folder with your own curriculum built by `pg_build_curriculum()`. |
| `POLYGLOTR_OPENSUBTITLES_KEY` | Optional: an OpenSubtitles API key (free account at opensubtitles.com), so every learner can fetch film subtitles in Songs & films; `POLYGLOTR_OPENSUBTITLES_USER` and `_PASSWORD` raise the download quota. Without it learners enter their own key or upload .srt files. |
| `POLYGLOTR_MYMEMORY_EMAIL` | Optional: an e-mail for MyMemory, which then translates more lyrics per day. |
| `POLYGLOTR_TTS_URL` | Optional: a natural voice service for everyone, any OpenAI-compatible `/v1/audio/speech` endpoint (e.g. `http://localhost:8880/v1` with `dev/tts_server.py`, or Kokoro-FastAPI); `POLYGLOTR_TTS_KEY` (bearer key), `POLYGLOTR_TTS_VOICES` (`en=af_heart,pt=pf_dora,...`) and `POLYGLOTR_TTS_MODEL` tune it. |

In the Shiny app the **server** makes the requests of Songs & films (LRCLIB, MyMemory, Wikidata,
OpenSubtitles, noembed; no other host) and of the voice service, so the keys stay on the server and the
browser has no cross-origin limits. The standalone page and the installable app call those services from
the browser (they all allow it).

Behind Posit Connect authentication, the signed-in user name is used as the learner's profile.

## Learners and saving

A learner just types a name (no password, as in the first draft; names are matched ignoring case
and extra spaces). Several learners can share a device. The app remembers the last learner on a
device until they log out.

**What is kept with the name**, across sessions and devices: settings (languages, daily goal,
voices, character size), XP, daily activity and badges, the setup date and, **per course**, the
objectives (and when they were chosen), the plan (starting level, target date), the placement from the
positioning test, lessons, flashcards, skills, mistakes, pronunciation and every skill check. Learners
who started before objectives existed keep their path and are invited (not forced) to choose one.

- **Shiny.** Profiles are JSON files on the server. Changes are saved a moment after they happen
  (and when the page is hidden or closed), with a status dot in the navigation bar
  (saving / saved / offline). While the connection is down, a copy is kept in the browser and sent
  when it is back. Every save is **merged** with what the server has (XP, lessons, activity and
  counters keep their maximum, each flashcard its most recent review, badges, mistakes and checks
  are combined, the objectives changed last win), so two devices or tabs never overwrite each other. Each course (for example
  English to Portuguese) has its own progress; resetting a course is respected on every device.
- **Skill check in Shiny.** The check is registered when it starts, the server grades **every
  answer itself** with keys from `check_keys.tsv`, and at the end re-scores the check from its own
  grading; a result that does not match is saved but flagged (`verified = FALSE`). Answers given
  while offline are graded when the result arrives.
- **Standalone page.** Profiles live in the browser's `localStorage`. Learners can export their
  progress as JSON (Progress page) and teachers can load those files in the class dashboard.

### Moving from the first PolyglotR draft

Nothing to do. The Shiny app imports `<data>/users.json` (the draft's file) on start and renames it
to `users.json.migrated`; the standalone page imports the draft's `polyglotr.profiles` from
`localStorage`. XP is kept, Leitner flashcard boxes become spaced-repetition cards with the same
due dates, and units passed with 80% or more count as done. The draft's password hashes are
dropped (names only, as the draft's own login worked). You can also run
`pg_migrate_users("user_data/users.json", "user_data")` by hand.

## For teachers and administrators

Everything the Shiny app stores is plain files in one folder (`POLYGLOTR_DATA`):

```
user_data/
  profiles/<name>-<hash>.json        one learner: settings, XP, daily activity, badges, setup date and, per course,
                                     objectives, plan, placement, lessons, flashcards, skills, mistakes and checks,
                                     and their own corrections of the content (edits)
  checks/<checkId>.json              the server's log of a skill check (every answer it graded)
  completed/<time>_<name>_<id>.json  finished skill checks: the learner's result + the server's verified block
  responses.csv                      one row per graded check answer (item analysis)
  audit.log                          one JSON line per event (new profile, check start/finish, class view...)
  telemetry.csv                      anonymous performance reports (load times, frame rates, effects level)
  usage.csv                          usage and engagement events, under a salted pseudonym of the learner (see below)
  usage_salt.txt                     the random secret of those pseudonyms (keep it private)
```

```r
library(PolyglotR)
d <- "user_data"
pg_learners(d)             # one row per learner and course: XP (total, 7 days), streak, lessons, words, due cards, accuracy,
                           # last check, objectives, starting level, target date, placement
pg_activity(d)             # one row per learner and active day: XP, minutes, lessons, reviews, answers
pg_checks(d)               # finished skill checks, one row per skill (score 0-10, 95% range, band, self-rating, gap, verified)
pg_checks(d, "wide")       # one row per check
pg_responses(d)            # every graded check answer
pg_audit(d)                # the event log
pg_telemetry(d)            # performance reports: e.g. aggregate(first_view_ms ~ browser, pg_telemetry(d), median)
pg_usage(d)                # usage events: time, session, pseudonym, course, kind, page, data (JSON)
e <- pg_engagement()       # setup funnel, lesson completion by kind, exercise accuracy and time,
e$lessons; e$retention     # feature adoption, time per page, objectives chosen, D1 / D7 retention
pg_content_edits(d)        # learners' own corrections of the content (Edit content): who, when, what, old and new text
pg_archive(d, "polyglotr-2026-T1.tar.gz")   # everything + CSV exports in one archive (clean = TRUE removes finished checks)
```

In the app, **Class** (account menu) shows the same data for a class at a glance; with the admin
code it loads every learner from the server and offers the archive download.

**Usage and engagement.** To see how the app is used (and improve it), the front-end records events:
pages opened and the time spent on them, lessons and practice sessions started, finished or left,
answers by exercise type (right or wrong, seconds), flashcard ratings, speaking, dialogues, the tone
coach, speed and mute, the setup steps and the objectives chosen, sessions and installs. They never
contain the learner's name or what they answered. They stay on the device (Settings > Your usage shows
a summary and downloads them) and, in Shiny, are sent in batches and stored in `usage.csv` with a
**pseudonym** computed by the server (a hash of the profile key salted with a random secret kept in
`usage_salt.txt`, so it cannot be recomputed from a name without the server). Learners can switch it
off in Settings; tell your learners about it as your organisation's rules require.

## Performance

The app measures itself and adapts. At start-up and after each page it records the load and start-up
times, the time to open the page, the frame rate (sampled for a moment after start-up, after
effect-heavy pages and during confetti, never continuously), long main-thread tasks and memory.
**Settings > Performance** shows the report, measures on demand and downloads it; the Shiny app also
stores anonymous reports on the server (`pg_telemetry()`: browser, device class, timings and frame
rates, never the learner's name or answers).

**Effects** are *full* or *lite* (no moving background, no glass blur, no looping animations, a third
of the confetti). *Auto* (the default) uses full effects, and switches to lite on low-end devices (2
cores or 2 GB of memory, data saver), when the system asks for reduced motion, or when it measures
less than 30 frames per second.

`dev/tests/perf.py` benchmarks the standalone page in Chromium (three runs, medians). Headless
Chromium renders on the CPU, so absolute numbers are pessimistic; compare runs with each other:

| | 2.0.0 | 2.1.0, full effects | 2.1.0, lite effects | 2.2.0, full effects | 2.2.0, lite effects | 2.3.0, full effects | 2.3.0, lite effects |
|---|---|---|---|---|---|---|---|
| First screen (ms) | 2475 | 475 | 340 | 416 | 473 | 492 | 750 |
| Opening Path (ms) | 611 | 168 | 103 | 146 | 134 | 282 | 156 |
| Opening Progress (ms) | 863 | 259 | 94 | 224 | 531 | 189 | 131 |
| Opening Vocabulary (ms) | 2235 | 415 | 152 | 663 | 889 | 572 | 409 |
| Frame rate, landing (fps) | 3.5 | 39 | 60 | 46 | 60 | 43 | 60 |
| Frame rate, Home at rest (fps) | 4.1 | 54 | 59 | 56 | 48 | 51 | 56 |
| Frame rate, scrolling the path (fps) | 4 | 12 | 23 | 12.5 | 9.5 | 11.2 | 17 |
| Frame rate, lesson end with confetti (fps) | 3.5 | 25 | 60 | 31 | 37 | 25 | 60 |
| Frame rate, Progress (fps) | 3.9 | 32 | 60 | 41 | 46 | 34 | 59 |
| Page size (KB) | 1412 | 1642 | 1642 | 2564 | 2564 | 4071 | 4071 |

2.3.0 doubled the curriculum (and embeds the four sample photos): the page is 59% bigger and the path has twice as many units, so opening
the path takes longer with full effects.
The page grew with the new curriculum (HSK words and sentences), the interface strings of ten
languages and the character-to-pinyin table; it still opens faster than 2.1.0. Vocabulary has 50%
more words (and four practice marks per word), hence the slower first paint of that page. The lite
column of 2.2.0 was measured on a busier machine: the 2.1.0 page measured the same day gave the same
lite figures (path 485 ms, vocabulary 629 ms, path scrolling 9 fps), so compare runs made together.
Scrolling the path is the slowest case (raster work while scrolling 40 px every frame); on a device
with a GPU it is smooth.

2.4.0 was measured side by side with 2.3.0, page against page, because this virtual machine gave
slower absolute figures that day (2.3.0 itself measured 1.2 s first screen, 41 fps landing, 7 fps
path scrolling): the two pages are level (landing 41-49 against 41 fps with full effects, 60 against
60 lite; the other pages within the noise). A first version of the new language picker had a
backdrop blur that cost a third of the landing's frame rate; it was dropped.

2.5.0 (ten languages, 5,415 KB page) was also measured side by side with 2.4.0 (4,084 KB), in adjacent
runs because this machine's speed varied a lot during the day. With full effects: first screen 581 ms
against 805 ms, landing 38 against 36 fps, path scrolling 10.8 against 10 fps, lesson end 26 against
22 fps, Progress 32 against 25 fps, opening Path / Progress / Vocabulary 285 / 187 / 453 ms against 339 /
268 / 604 ms, memory 28.7 against 24.6 MB. The lite runs were noisier (one pair 1.4 s against 0.9 s
first screen, another 0.6 s against 2.3 s) with the same frame rates. The page is a third bigger, but the
~49,000 skill-check items are unpacked only when a check starts (about 0.15 s) instead of at start-up:
without that, building the content took 0.9 s instead of 0.2 s in Node.

## How it is built

```
inst/extdata/content/*.tsv   curriculum sources (one column per language)      -> docs/CONTENT.md
R/                           the package: curriculum build and validation, Shiny server and protocol,
                             profiles and merging, scoring engine (mirrors the browser's), admin functions
srcjs/js, srcjs/css          the front-end, one file per part (core, i18n, content, engine, lessons,
                             transport, learner, usage, PWA, charts, speech, tones, PDF, views)
inst/pwa                     web app manifest, service worker and icons (pg_export_pwa())
inst/extdata/pictures        the word photos listed in content/pictures.tsv (embedded offline, served by Shiny)
data-raw/make_zh_pinyin.py   the character -> pinyin table (pypinyin + jieba frequencies)
data-raw/fetch_pictures.py   searches, licence-checks, crops and credits the word photos
dev/i18n/ui.py               adds, changes, removes and checks interface strings in the ten languages
dev/tts_server.py            a natural voice service for the app (Kokoro-82M behind an OpenAI-style endpoint)
dev/video                    the films (capture, edit, music, voice-over)
data-raw/build.R             validates the curriculum and writes inst/extdata/curriculum.json + check_keys.tsv,
                             inst/app/www/polyglotr.{js,css} (Shiny) and inst/standalone/polyglotr.html (standalone)
```

Run `Rscript data-raw/build.R` after changing `srcjs/` or the curriculum (base R only). The Shiny
app and the standalone page run the **same** front-end: in Shiny it talks to the server through
one input (`input$pg_msg`) and one custom message (`pg-msg`), handled by `pg_handle()`, a plain
function that is easy to test; standalone, the same calls go to `localStorage`.

Scoring that both sides compute (name keys, typed-answer grading with accents and pinyin, check
grading, IRT estimates, the 0-10 scale, streaks, profile merging) is implemented in R and in
JavaScript and kept identical by a shared fixture (`tests/testthat/fixtures/parity.json`).

## Tests and coverage

```sh
Rscript -e 'devtools::test()'                 # testthat suite (with a local R)
Rscript -e 'covr::report(covr::package_coverage())'
dev/tests/run_all.sh                          # everything, without a local R (see below)
PG_PERF=1 dev/tests/run_all.sh                # ... and the performance benchmark
```

`dev/tests/run_all.sh` runs, in order:

| Step | What | Result |
|---|---|---|
| Build | validates the curriculum (and every interface language), builds the Shiny assets and the standalone page | 0 warnings |
| Engine | JavaScript engine tests and the R/JS parity fixture (including the per-word record merge and the folding of Arabic, Hebrew, Russian, German and French spellings) | 162 checks |
| Tones and speech | pinyin parsing and alignment of **every** Chinese word, sentence and idiom, tone sandhi, recogniser text compared in pinyin, YIN pitch tracking, tone classification on 240 synthetic utterances (95-285 Hz voices, speeds, noise), judging recordings; voice ranking, speed and **mute** (`test_tones.mjs`) | 70 checks |
| Lessons | builds **every lesson and practice session of the ninety courses** (three seeds with and without a microphone for the courses taught from English, Portuguese or Chinese, one for the others; `PG_FULL_LESSONS=1` for all) and checks that each exercise can be answered; Chinese-only words never reach the other courses; word lessons of 3 to 9 words; grammar and sounds lessons of at least four scored exercises; all 302 HSK words taught; the same with every photographable word photographed, and with no photos at all | 91,666 lessons, 1,159,869 exercises |
| Word photos | `data-raw/fetch_pictures.py` against local stand-ins of the Openverse, Wikimedia Commons, Pexels and Pixabay APIs: search, licence filter (NC and ND refused, attribution required), ranking, cropping to 4:3, credits, `--pick`, `--own`, `--remove`, rate-limit retry (`test_fetch_pictures.py`) | 40 checks |
| Package | static checks (DESCRIPTION, imports, NAMESPACE, Rd usage vs code, runnable examples) and the **testthat suite**, including every validation error of the curriculum on a small curriculum built in the tests, the ten languages (grammar in every unit, check items in every area), the packed check items, usage events and `pg_engagement()`, the PWA export, word photos (base64, build, credits, embedding, Shiny serving), the **media proxy** (allowed hosts, headers, keys, the OpenSubtitles login), the **natural voice** (cache, voices, errors) and `pg_content_edits()` | 1,042 expectations |
| R coverage | statement coverage of `R/` by the suite (`dev/tests/coverage.R`, the same idea as covr) | **94.2% of 1,710 statements** |
| Standalone page | Playwright end to end: setup and objectives, positioning test, objective paths, role-play, the whole first unit, flashcards, every practice mode, skill check and PDFs, another course and interface language, character size, performance panel, listening and speaking with simulated voices and recognition, vocabulary, guidebook, test-out, lesson controls, tracing and free writing, settings, class dashboard, phone width, dark mode | 118 checks |
| 2.2 to 2.4 features | mute (nav and lesson bar, reload, Settings), speed pill and syllable playback, Mandarin pronunciation in pinyin, the **tone coach with Chromium's fake microphone** fed synthetic voices (right and wrong tones), HSK filter, card and word marks, **ten interface languages** with Arabic and Hebrew right to left (no overflow, mirrored arrows, language kept per learner), the **interface language taken from the browser** (six locales, `detect()` rules, a pick beating the browser, `?lang=`), the product-page picker and the ten-language wheel, a Hebrew newcomer, the **theme button and Settings > Appearance**, usage events; **no emoji** on any page; **word photos** on a test copy with synthetic cards (picture round, new-word intro, flashcard back, vocabulary thumbnails, credits on About, the four shipped photos embedded and credited) and the picture round switched off without photos (`e2e_features.py`) | 117 checks |
| 2.5 features | **the ten languages** (a Spanish grammar lesson, Arabic right to left with romanisation, Hindi in IAST, a German skill check from the packed items, review top-up), **Edit content** (the warning and the second confirmation, a word and an interface text corrected, kept with the learner, gone for another learner, back on sign-in, exported), **Songs & films** against simulated LRCLIB, MyMemory, Wikidata and OpenSubtitles (lyrics search, one translation per distinct line, the mixing slider at 0, 5 and 10, glosses to flashcards, gap mode, seeking, timing, films with an IMDb id, subtitles with the API key, the library) and the **natural voice** against a simulated service (test button, requests, cache, device fallback, languages without a voice) (`e2e_content.py`) | 59 checks |
| Installable app | `pg_export_pwa()` served over HTTP to an emulated **iPhone 13 and Pixel 7**: manifest and icons, service worker, reload and a whole lesson **offline**, bottom tab bar, 16 px fields, 44 px targets, no horizontal scrolling, the install button (`e2e_pwa.py`) | 44 checks |
| Shiny mode | the same front-end against the **real R server code** (webR) behind a Shiny stand-in: setup stored on the server, autosave and reload, two devices merging, a dropped connection, the draft's `users.json`, a skill check graded and verified by the server, the class dashboard, the archive, telemetry, **usage events under a salted pseudonym and `pg_engagement()`**, word photos served from the curriculum folder | 29 checks |
| JS coverage | line coverage of `srcjs/js` from V8's precise coverage of the browser and Node runs (`dev/tests/js_coverage.py`) | **92.9% of 7,486 lines** |

It needs Node (`npm install` in `dev/tests`) and Python with Playwright; R code runs in **webR**
(R 4.6 compiled to WebAssembly), with small stand-ins for jsonlite and testthat
(`dev/tests/mock_json.R`, `dev/tests/testthat_shim.R`). The R coverage is measured in webR, where
shiny is not installed: the tests of `app_ui()`, `app_server()` (with `shiny::testServer()`) and
`polyglotr_app()` are skipped there, and the 20 statements of these functions are part of what is
not covered; with a local R they run too. The other large part is `pg_http()` (26 statements), the one
function that really goes to the network (curl or `url()`): every caller is tested with a recorder in its
place, but the requests themselves were not made from this sandbox.

For the Shiny mode, `dev/tests/shiny_bridge.mjs` runs the package's real server code
(`pg_config()`, `pg_handle()`, profiles, grading, admin functions) in webR and stands in for the
Shiny runtime: the page is the markup of `app_ui()` and a 20-line `window.Shiny` shim sends
`input$pg_msg` to `pg_handle()` and its reply back to the `pg-msg` handler.

## Limitations and notes

- **Tested without a real R/Shiny runtime.** This version was developed where only webR was
  available: the R code, the build, the testthat suite and the server protocol ran in webR, and the
  Shiny mode was exercised through the bridge described above, not through `shiny::runApp()`.
  The Shiny glue itself is small (`app_ui()`, `app_server()`: one `observeEvent`, one
  `sendCustomMessage`, one `downloadHandler`), but please run `devtools::test()`,
  `R CMD check` and a first `run_app()` on a real R before deploying.
- **Objectives and readiness are editorial choices.** Which units serve which objective, the skill
  weights and the "ready" targets are set in `objectives.tsv` by hand; adjust them to your learners.
  Readiness is a guide (units passed and indicative skill-check scores), not a certification.
- **Speech depends on the device.** Listening uses the browser's text-to-speech voices; if a
  device has no voice for a language, listening exercises are skipped and the app says how to
  install one. Speech recognition (Chrome, Edge, Safari) may need an internet connection in
  some browsers; without it, learners can record themselves and compare.
- **Tones: what is measured, and how well.** The pinyin comparison judges the *characters the
  recogniser wrote*: recognisers lean on their language model and often "correct" a wrong tone to the
  expected word, so a 100% there is encouraging, not proof. The tone coach measures the pitch itself
  (YIN F0 tracking, syllables cut at voiced stretches, each contour compared with the four tone shapes
  relative to the learner's range). It was validated on synthetic voices (about 95% of syllables right
  across 95-285 Hz voices, speeds and noise, `dev/tests/test_tones.mjs`) and with Chromium's fake
  microphone; real voices (creaky third tones, fast connected speech, noisy rooms) are harder, and it has
  not been evaluated with learners or native speakers yet. Treat its verdicts as feedback, not grades.
- **Not reviewed by native speakers**: the interface in Spanish, French, German, Hindi, Arabic, Russian and
  Hebrew, and **the whole content of the seven courses added in 2.5** (words, sentences, romanisation,
  grammar and phonetics notes, exercises, idioms), written with machine help. Gaps were checked to have a
  single right answer and every lesson is tested to be answerable, but wording, register and regional
  usage need a native eye. The seven newer courses are slimmer than the first three (10 phonetics topics,
  about 170 exercises and 26 idioms each, explanations in English only; lessons with few exercises are
  topped up with review). Arabic is Modern Standard Arabic, Hebrew and Russian are written without vowel
  points or stress marks, Hindi without Urdu-style vocabulary.
- **Songs & films rely on outside services** (LRCLIB, MyMemory, Wikidata, OpenSubtitles, noembed,
  YouTube): they were tested against simulated answers, not live (this version was built without
  internet access), and their terms, quotas and availability can change. MyMemory's free machine
  translation makes mistakes (the player says so); OpenSubtitles needs an API key (free) and limits
  downloads per day. **Lyrics and subtitles are copyrighted**: the app fetches them for the learner's
  personal study and stores them only in that browser; do not redistribute them. YouTube videos do not
  play in the standalone page opened from disk (`file://`): it keeps a clock and a link to YouTube; they
  play in the Shiny app and the installable app. Word weaving uses dictionary forms (*ir* for *go*), not
  conjugated ones.
- **The natural voice** needs a speech service you run or trust (the text is sent to it). Kokoro has voices
  for English, Portuguese, Spanish, French, Hindi and Mandarin; German, Arabic, Russian and Hebrew use the
  device's voice.
- **Content corrections** (Edit content) are the learner's own: they are not checked, cannot be undone in the
  app (an administrator can remove them from the profile file), and do not reach other learners until a
  course author applies them to the TSV sources.
- **The films' voices are synthetic** (Kokoro-82M, offline): natural-sounding in English and
  Brazilian Portuguese, but **Kokoro has no Hebrew voice**, so the Hebrew film is read from hand-written
  phonetic transcriptions by a Spanish voice: understandable, clearly accented. The app footage uses
  simulated device voices and a synthetic voice in the fake microphone. Record native voice-overs
  before a public launch (`dev/video/README.md`); the Hebrew and Portuguese scripts were not reviewed
  by native speakers either.
- **The installable app** needs https (or localhost) for the service worker; opened from disk it runs as
  the plain offline page. Install prompts differ by browser (iOS Safari: Share > Add to Home Screen).
- **The skill check is a progress instrument**, built from the same curriculum learners practise
  with. Its answers could be worked out from the page; server-side grading guarantees the
  integrity of the saved record (what was answered and how it scored), not the secrecy of the
  answers. CEFR bands are indicative (aligned with descriptors and this course's content, A1 to B2),
  not a certificate, and item difficulties are set from levels: calibrate them with
  `pg_responses()` once real answers accumulate.
- **Standalone page**: progress stays in that browser; clearing site data deletes it (export first).
- Names are not passwords: anyone who types a learner's name opens that profile (as in the draft).
  Use Posit Connect authentication when that matters.

## License

PolyglotR is released under the **MIT license** (see [LICENSE](LICENSE) and [LICENSE.md](LICENSE.md)):
you may use, copy, modify and distribute it, including commercially, as long as the copyright notice
and the license text are kept. Third-party parts keep their own licenses: the character-to-pinyin
table `inst/extdata/content/zh_pinyin.tsv` is generated from **pypinyin** (MIT) with character
frequencies from **jieba** (MIT); the films use the **Inter** and **Rubik** fonts (SIL Open Font
License 1.1, `dev/video/stage/INTER_LICENSE.txt`, `RUBIK_LICENSE.txt`) and, at build time, the
**Kokoro-82M** voice model (Apache 2.0; not in the repository) with **misaki** and **espeak-ng**
phonemizers; the test and build tools (webR, Playwright, ffmpeg) are not part of the package.

See [NEWS.md](NEWS.md) for what changed in each version.
