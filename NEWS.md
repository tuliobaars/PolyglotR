# PolyglotR 2.5.0

## Ten languages taught

* **Spanish, French, German, Hindi, Arabic, Russian and Hebrew are now taught**, to speakers of any of the
  ten languages (90 courses instead of 6). Each has the whole shared curriculum: the 1,002 words and
  phrases (983 shared concepts plus the glosses of the Mandarin-only particles) and 678 sentences with
  their role-play dialogues, with accepted variants, **noun genders** (Spanish, French, German: the
  article is shown, *el/la*, *le/la/l'*, *der/die/das*) and **romanisation** (Hindi in IAST, Arabic,
  Russian and Hebrew in a plain Latin transliteration; typed romanised answers are accepted).
* A course of its own for each: **42 grammar topics** (one per unit, A1 to B2: from *ser* and *être*,
  *der/die/das*, Hindi postpositions and the Arabic nominal sentence to the subjunctive, Konjunktiv II,
  Russian verbal adverbs and the Hebrew construct state), **10 phonetics topics** (the rolled r and the
  jota, French nasal vowels and liaison, German umlauts and final devoicing, Hindi aspiration and
  retroflex consonants, Arabic emphatics and the throat sounds, Russian vowel reduction and soft
  consonants, Hebrew kh and the two sounds of ב כ פ), **4 writing topics** (accents or script, spelling,
  short texts with five writing tasks, formal letters), about 170 exercises and **26 idioms**, each
  linked to its equivalents in the other languages (*pan comido*, *c'est du gâteau*, *ein Kinderspiel*,
  *बाएँ हाथ का खेल*, *سهل كشرب الماء*, *плёвое дело*, *קלי קלות* = *a piece of cake*). The explanations
  are in English (learners of other languages read them in English until their column is written).
* Typed answers are compared the way each script needs: Arabic short vowels and tatweel, Hebrew points,
  Russian stress marks and ё, German ß and French œ/æ, Arabic hamza seats and Hindi nukta are folded
  (the same rules in R and JavaScript, checked by the parity fixture).
* Grammar and sounds lessons of topics with fewer than five exercises are **topped up with review**
  (one exercise from each earlier topic of the same kind).
* Right-to-left content: gap sentences, sentence tiles, typed answers and free writing in Arabic and
  Hebrew now run right to left in lessons and in the skill check (the full stop lands at the end of the
  line), whatever the interface language. Typed answers in Spanish, French and German get keys for their
  letters (ñ ¿ ¡, é è ç œ, ä ö ü ß), like Portuguese.
* A new learner whose browser (or chosen interface) speaks one of the ten languages now **speaks that
  language** in the app and learns English (Portuguese for English speakers), instead of being an English
  speaker with a translated interface.
* The skill check covers the ten languages (48,876 items). They are **packed** in `curriculum.json`
  (1.6 MB instead of 6.3 MB; `pg_pack_check()`), so the standalone page grows from 4.2 to 5.5 MB for
  the ten languages instead of 9.4 MB, and the browser unpacks them only when a check starts (about
  0.15 s), not at start-up.
* *The content of the seven new languages was written for this release (with machine help) and has not
  been reviewed by native speakers. Please have it reviewed before using it with learners.*

## Songs & films

* A new section, **Songs & films** (`#/media`): learn with the lyrics of songs and the subtitles of films
  and series. Songs come from **LRCLIB** (free, often time-synced lyrics) and their lines are translated
  by **MyMemory**; films are found on **Wikidata** and their subtitles come from **OpenSubtitles** (a free
  API key, entered in the section or set on the server) or from your own .srt files. A YouTube link plays
  the video next to the lyrics (in the Shiny app and the installable app; the offline page, opened from
  disk, keeps a clock and a link to YouTube).
* **The mixing slider** (0 to 10): from all in your language to all in the language you learn, through
  lines where the words you know are woven in. The level suggested follows your path and flashcards,
  the easiest lines switch first. Tap a word for its meaning and add it to your flashcards, flip a line,
  hear it, hide a word per line (gap mode), follow the active line, nudge the timing by half seconds.
* Samples from the course dialogues work offline, without any service.
* In the Shiny app the server makes the web requests (no cross-origin limits, keys kept on the server:
  `POLYGLOTR_OPENSUBTITLES_KEY`, `_USER`, `_PASSWORD`, `POLYGLOTR_MYMEMORY_EMAIL`), only to those hosts.

## Edit content

* Every learner can **correct the course for themselves**: a word or sentence (text, variants,
  romanisation), an idiom, a grammar or sounds note, an exercise or an interface text (account menu >
  *Edit content*, or Settings). A dialog says first that corrections apply only to this learner, are kept
  with the profile, **cannot be undone** and are visible to the course authors; each save shows the old and
  new text and needs a second confirmation. *My corrections* lists them and downloads them as JSON.
* Corrections are applied when the learner signs in and removed for anyone else on the same device;
  they merge between devices like the rest of the profile. Course authors list every correction with
  **`pg_content_edits()`** (several learners correcting the same field the same way is a strong hint).

## A more natural voice

* Device voices are ranked better (natural and neural voices first) and Settings says how natural the
  voice in use is, with how to install a better one on each system.
* What is read is cleaned (no blanks or alternatives read aloud, a full stop after a lone word so it
  does not sound cut off, long texts in sentences).
* **Natural voice service**: any OpenAI-compatible speech endpoint (`/v1/audio/speech`), such as
  Kokoro-FastAPI or the small `dev/tts_server.py` (Kokoro-82M, offline; English, Portuguese, Spanish,
  French, Hindi and Chinese voices). Set its address in Settings (with a test button), or on the Shiny
  server (`POLYGLOTR_TTS_URL`, `_KEY`, `_VOICES`, `_MODEL`) for every learner. Audio is cached, and the
  device voice takes over for languages it has no voice for, or when it fails.

## A lighter, cleaner repository

* Removed the leftovers of the QuantSkill source, macOS metadata (`__MACOSX`, `.DS_Store`), renv, a
  stray data folder and screenshot, Python caches, old test artefacts and one-off translation scripts
  (replaced by `dev/i18n/ui.py`). The films were re-encoded (the demo went from 24 to 9 MB), the
  captioned copies replaced by the .srt files next to them and the posters saved as JPEG. The git
  history was rewritten without the removed files and without the earlier encodes of the films (older
  commits no longer carry films): the repository went from 343 to 56 MB. **Clones made before 2.5.0
  must be cloned again.**
* The test of the shipped `curriculum.json` no longer fails after a version bump: it compares the content,
  not the version label.

## Tests

* `dev/tests/e2e_content.py`: the ten languages in the browser (Spanish grammar, Arabic right to left
  with romanisation, Hindi in IAST, a German skill check from the packed items), Edit content (warning,
  confirmation, applied, kept per learner, export), Songs & films against simulated LRCLIB, MyMemory,
  Wikidata and OpenSubtitles, and the natural voice (simulated service, cache, fallback).
* `tests/testthat/test-media.R`: the media proxy's allow-list, headers and keys, the OpenSubtitles
  login, the natural voice (cache, voices, errors), the server features and `pg_content_edits()`;
  the packed check items round-trip; every language has its grammar in every unit.
* The lessons test builds every lesson of the 90 courses (three seeds for courses taught from English,
  Portuguese or Chinese, one for the others; `PG_FULL_LESSONS=1` for all).

# PolyglotR 2.4.0

## Choosing the interface language

* **The browser's language comes first.** On a first visit the interface opens in the first language
  of `navigator.languages` that PolyglotR has (region and script are ignored: pt-BR and pt-PT give
  Portuguese, zh-TW and zh-Hans give 中文, the old code `iw` gives Hebrew), else English
  (`PG.i18n.detect()`). A language picked once is remembered on the device and beats the browser's;
  `?lang=xx` in the address forces one (handy for links and demos).
* **A language picker at the top of the product page**: the ten interface languages by their own
  names, the current one highlighted, with a note saying it was taken from the browser settings
  (until the learner picks one). The globe menu and Settings still work as before.
* A new learner keeps the interface language they saw on the product page even when it is not one of
  the course languages (a Hebrew browser gets a Hebrew interface over an English course).
* **The wheel of the product page greets in the ten interface languages** (Hello, Olá, 你好, ¡Hola!,
  Bonjour, Hallo, नमस्ते, مرحبا, Привет, שלום; Arabic and Hebrew right to left) instead of
  eleven greetings in three languages.
* Long headline words (Spanish *aprendidos.*, for instance) shrink the product-page headline instead of
  running under the wheel.

## Light and dark

* The theme button in the top bar now says what it does: a small *Dark* / *Light* next to the moon or
  sun (hidden on narrow screens, where the tooltip and the label for screen readers remain), and its
  tooltip reads *Switch to dark mode* / *Switch to light mode*.
* **Settings > Appearance**: Automatic (follows the device), Light or Dark. On phones, where the top
  bar has no room for the theme button after sign-in, this is where to change it.

## Films in Brazilian Portuguese and Hebrew, with a more natural voice

* Teaser and demo now also in **Brazilian Portuguese** (`media/*_pt-BR.*`: the app in Portuguese,
  a Brazilian learning English, Portuguese voice-over, captions and words on screen) and in
  **Hebrew** (`media/*_he.*`: the app right to left in Hebrew over an English > Portuguese course,
  Hebrew voice-over, captions and words on screen). The English films were filmed again (the new
  product page and its language picker).
* **New voice: Kokoro-82M**, a small neural text-to-speech model run offline (ONNX, Apache-2.0):
  American English (`af_heart`) and Brazilian Portuguese (`pf_dora`) replace the SVOX Pico voice.
  Kokoro has no Hebrew voice: the Hebrew script carries a hand-written IPA transcription of each
  sentence, read by the Spanish voice (`ef_dora`) with the uvular r and ch adapted; an automatic
  transcription check (Whisper base) gives back 97% of the English words, 91% of the Portuguese and
  57% of the Hebrew ones (a weak model for Hebrew, which also counts homophone spellings as misses).
  The Hebrew is understandable but accented: record native voices before a public launch.
* The film pipeline takes a language (`python3 dev/video/make.py --lang pt|he`, `film_lang.py`):
  browser locale, learner, script, voice, words on screen (`window.L10N`), right-to-left layout of
  the edit, Rubik for Hebrew letters next to Inter, right-to-left captions, separate build folders and
  output names. `kokoro_tts.py` runs Kokoro (model files not vendored, see `dev/video/README.md`);
  `vo.py` gained the `kokoro` voice, `say` voices for Portuguese and Hebrew, recordings per language
  (`media/src/vo_pt-BR/`, `media/src/vo_he/`) and a twenty times faster compressor. The tone-coach
  shot no longer finds its button by its English label.

## Housekeeping

* The `QuantSkill/` folder, `__MACOSX/` and every `.DS_Store` were removed from the repository.
  PolyglotR never loaded QuantSkill: its questionnaire and progress tools were adapted into
  PolyglotR's own code (`srcjs/`, `R/`), so nothing needs QuantSkill installed.
* `.Rbuildignore` now also leaves out `QuantSkill*`, `polyglotr-app/` (the default folder of
  `pg_export_pwa()`), `inst/html/`, top-level zip files and macOS metadata (`._*`, `.Spotlight-V100`,
  `.fseventsd`, `.Trashes`), which `R CMD check` reported as non-standard files.
* Tests: the browser tests pin the browser locale to en-US; new checks for the browser-language
  detection (six locales), the product-page picker, the ten-language wheel, a Hebrew newcomer and the
  theme button and setting.

# PolyglotR 2.3.0

## Twice the curriculum, from A1 to B2

* **42 units instead of 21**, now reaching **B2**: new A1 units *Clothes*, *Daily routine*, *Jobs*; A2
  *Trips and holidays*, *At the restaurant*, *Health and well-being*, *Housework*, *Sports and fitness*,
  *Memories and the past*; B1 *Work life*, *Education*, *Media and entertainment*, *The environment*,
  *Relationships*, *Money and finance*; B2 *Science and research*, *Politics and citizenship*,
  *Business and the economy*, *Arts and culture*, *Making your case*, *Law and justice*.
* 1,002 words (was 489), 675 sentences with 34 role-play dialogues (336, 12), 205 topics (107),
  1,304 authored exercises (618), 128 idioms with equivalents across languages (64), 15,254
  skill-check items (7,348). Every unit has a grammar topic in each course (63 new ones, e.g. the
  second and third conditionals, reported speech, the impersonal passive and modal perfects in
  English; the personal infinitive, the subjunctive after conjunctions, double participles and *se* in
  Portuguese; 是…的, potential and directional complements, 连…都, 无论…都, 难道 and the formal
  passive in Mandarin), 30 new phonetics topics, formal writing at B2 and a free-writing task per unit.
* A new objective, **Study and exams** (mission *Campus life*), and the other objectives gained the
  new units that matter for them. The placement test can now place at B2.
* Mandarin pinyin of the new content was generated with pypinyin and reviewed by hand (neutral tones,
  一 and 不 sandhi, potential complements, erhua); the alignment test checks every syllable.

## No emoji; real photos

* The interface no longer uses emoji anywhere: units, missions and objectives have line icons
  (40 new ones) and the celebration screens use icons too.
* **Word photos** replace the emoji pictures: `pictures.tsv` lists 309 photographable words with a
  search query and, once fetched, the photo's credit; `data-raw/fetch_pictures.py` gets openly
  licensed photos from Openverse and Wikimedia Commons (and Pexels / Pixabay with a free key), checks
  the licence, crops them to 4:3 and writes the credits; `pg_pictures()` lists them. The standalone
  page and the PWA embed the photos, the Shiny app serves them, and the About page credits every photo.
  Only **four sample photos** are shipped (cat, coffee, coin, universe: CC0 / public domain, from
  scikit-image's sample data): run the script once with internet access for the other 305 words (see
  the README). Words without a photo are taught without one; with fewer than four photos the picture
  exercises are left out and the *Pictures only* round says why.

## Readable lessons and flashcards

* Larger type by default in lessons, the skill check and flashcards (prompts, options, tiles, typed
  answers, matching pairs), bigger touch targets, a wider lesson stage and a flashcard that fills the
  screen with its buttons in view; four photo choices side by side on wide screens.

## Fixes and housekeeping

* `testthat` failures reported on macOS: the parity test with empty word lists, the manifest test
  (now renders `app_ui()` with htmltools) and stray local files in the source package
  (`.Rbuildignore`). The standalone page moved to `inst/standalone/` (`inst/html/` was reserved by
  R CMD check).
* Pinyin written with a colon after a syllable ("ba: ...") no longer breaks the tone alignment.

# PolyglotR 2.2.0

## Sound: mute, speed, voices

* **Fixed: the mute button did not mute.** It only switched the (default-off) sound effects, while the
  voice kept reading prompts. It is now one switch for everything that plays by itself (spoken prompts,
  autoplay, effects), also in the lesson and skill-check bars and on phones (it was hidden there); it
  stops what is playing, stays muted after a reload, and speaker buttons still play when tapped.
  Sound effects have their own setting (on by default).
* **Voice speed** 1x / 0.75x / 0.5x on a pill next to the speaker buttons (lesson bar, Speak & listen,
  flashcards) and in Settings, kept per language; Chinese starts at 0.75x. The turtle button is 70% of it.
* **Syllable by syllable**: a third speaker button reads Chinese words one syllable at a time.
* Better voice choice: the exact regional variant, then natural / neural / premium / enhanced voices,
  Cantonese voices kept out of Mandarin, novelty voices last.

## Mandarin: HSK 1-2 and tones

* **All 302 words of HSK 2.0 levels 1 and 2** are taught (163 new words, 19 of them for Mandarin only, two new units: *Questions* and
  *Getting around*, 103 new sentences with pinyin, two new grammar topics, and question-word topics in
  English and Portuguese). Particles and measure words (吗, 呢, 吧, 的, 了, 过, 着, 得, 个, 本, 张, 件, 块,
  元...) are taught only in the Mandarin course (new `langs` column of `lexicon.tsv`); new parts of
  speech: particle, measure, prep. `hsk.tsv` is the reference list the build checks.
* **Per-word record** of how each word was practised: read, heard, said and written right at least once
  (Vocabulary marks, HSK filter, an HSK card on Vocabulary and Progress).
* Word lessons now hold about 7 words each (*Words 3*, *Words 4* in the bigger units).
* **Pronunciation with tones**: what the recogniser heard is compared with the target in pinyin
  (a character table of 4,018 characters from pypinyin, plus the curated pinyin of every word and
  sentence), scoring sounds and tones separately, with tone sandhi (3-3, 不, 一) and a chip per syllable
  ("heard hào, 4th tone").
* **Tone coach** (Speak & listen > Tones, and under the pronunciation studio): hear the word, syllable by
  syllable or hummed (a synthetic melody of its tones), record yourself, and see the pitch of your voice
  (YIN F0 tracking) over the shape of each tone, with a verdict and a tip per syllable. The learner's
  voice range is learnt from their recordings.

## Interface in ten languages

* The interface is translated into **Spanish, French, German, Hindi, Arabic, Russian and Hebrew**
  (plus English, Portuguese and Chinese): 1,065 strings, unit, skill and objective titles. The
  **interface language** is chosen independently of the language you speak (globe menu, Settings) and
  kept with the learner. **Arabic and Hebrew turn the page right to left** (mirrored arrows, logical CSS
  properties, left-to-right words kept in place).
* The roadmap languages are now Hindi, Spanish, French, Arabic, **German**, Russian and **Hebrew**
  (German and Hebrew replace Bengali and Urdu).
* The build checks every interface language: untranslated strings are a warning, a string whose
  `{placeholders}` differ from English is an error.

## Phones and the installable app

* **`pg_export_pwa()`** writes an installable web app (manifest, 192/512/maskable icons, service worker):
  host the folder anywhere, open it once, "Add to Home Screen", and it works offline.
* Phone layout: a bottom tab bar within thumb reach, safe areas, 16 px form fields (no zoom on iOS),
  44 px touch targets; the Shiny app links a manifest too.

## Usage and engagement

* Events (pages and time on them, lessons started / finished / left, answers by exercise type, practice
  modes, speaking, dialogues, flashcards, the tone coach, setup steps, objectives, sessions) are kept on
  the device (Settings > Your usage) and, in Shiny, stored in `usage.csv` under a salted pseudonym
  (never the name or the answers). Learners can switch it off.
* **`pg_usage()`** reads them; **`pg_engagement()`** summarises the setup funnel, lesson completion by
  kind, exercise accuracy and time, feature adoption, time per page, objectives and D1 / D7 retention.

## Films and tests

* A 30-second teaser and a 60-second demo with voice-over (`media/`), made by `dev/video/` (QuantSkill's
  pipeline: deterministic 30 fps capture, a small motion-graphics engine, synthesised music, SVOX Pico).
* New tests: tones and speech in Node (`test_tones.mjs`), the 2.2 features in the browser
  (`e2e_features.py`: mute, speed, a fake microphone for the tone coach, HSK, ten languages, RTL, usage),
  the installable app on emulated iPhone and Android (`e2e_pwa.py`: service worker, offline, tab bar),
  and R tests of usage, engagement, the PWA export and the new validation rules.
* License: MIT, stated in the README with the third-party parts (pypinyin data, Inter font).

# PolyglotR 2.1.0

## Objectives, setup and placement

* **Objectives.** Learners say what they want to do with the language: survival basics, travel,
  films and series, comics, dating, work with foreign colleagues or reading the news (up to three per
  course). Each objective is a **special path**: its units first (the foundations it needs, its
  **mission** unit and the units that matter for it, by level), the rest of the course after. Practice
  leans towards the objective's skills, recommended practice modes come first, and Home and Progress
  show **how ready** the learner is (units passed and skill-check scores against the objective's target).
  Objectives live in `objectives.tsv`; no code is needed to add one.
* **Seven mission units** (56 words, 56 key phrases and seven role-play dialogues in English,
  Portuguese and Mandarin): Survival kit, On the road, Sparks and dates, At work, Movie talk,
  Comic-book speech, Reading the news.
* **Role-play lessons** for every unit with a dialogue: understand the other person, choose your
  answer, rebuild and say your lines.
* **One-time setup** for new learners (and for each new course): languages, objectives, a little about
  the learner (how much they know, by when they need it, daily goal) and the plan, then a **positioning
  test** (a short adaptive check without self-rating) or the beginning of the path. Each step is saved
  with the profile, so a learner who leaves comes back to it.
* **Placement** opens every unit below the measured level and the first unit at it; "Continue" goes to
  that frontier. It can be undone from the results.
* **Basic information kept by name**: setup date, objectives, starting level, target date and
  placement, per course, in the profile (browser or server, merged across devices); shown in Settings
  ("You and your goals"), in the class dashboard and by `pg_learners()`.

## Reading and interface

* **Larger non-Latin scripts.** Chinese is drawn 22% larger than the text around it (a `scale` per
  language in `languages.tsv`, ready for Hindi, Arabic, Bengali, Russian and Urdu), and Settings >
  Character size enlarges it further.
* Fixed: the popover of a lesson on the path was painted under the next unit card, hiding its
  "Start lesson" button.

## Performance and telemetry

* The app measures itself: load and start-up times, time to open each page, frame rate at rest and
  during effects, long main-thread tasks and memory (Settings > Performance, downloadable). The Shiny app
  stores these anonymous reports on the server: `pg_telemetry()`.
* **Effects level**: full or lite (no moving background, no glass blur, no looping animations, fewer
  confetti). "Auto" starts full and switches to lite on low-end devices, with reduced motion, or when it
  measures under 30 frames per second.
* Faster everywhere, measured with `dev/tests/perf.py` (headless Chromium, CPU rendering, full effects):
  first screen 2.5 s to 0.5 s, frame rate on Home 4 to 54 fps and on the landing page 3.5 to 39 fps,
  opening the vocabulary 2.2 s to 0.4 s (lite effects: 60 fps). The background no longer animates outside the landing page and has no blur
  filter, cards have no backdrop blur, off-screen sections are not laid out (`content-visibility`),
  icons are cloned instead of parsed, number and date formatters are cached, lists build details on
  demand, the voice list no longer delays the start, and nothing animates in a hidden tab.

## Tests

* testthat suite 462 to 647 expectations, including every validation error of the curriculum on a
  small curriculum built in the tests, telemetry, merging of the setup fields and edge cases of the
  server; **R statement coverage 96.6%** (`dev/tests/coverage.R`, without covr).
* Browser end to end: 118 checks on the standalone page (setup, objectives, positioning, role-play,
  simulated voices and speech recognition, the whole interface) and 25 on the Shiny mode;
  **JavaScript line coverage 94.0%** of the front-end, measured from V8 (`dev/tests/js_coverage.py`).
* Found and fixed on the way: a course opened from the draft's `users.json` with no flashcards
  failed to import, a search in the vocabulary re-drew the list and lost the click on a word, very
  small curricula produced "NA" options in the skill check, and dialogues without a title are now
  reported by the build.

# PolyglotR 2.0.0

A rewrite of the first draft on the architecture of QuantSkill: one front-end (`srcjs/`) shipped as
a Shiny app and as a standalone offline HTML page, a curriculum kept in spreadsheet-friendly TSV
files, and QuantSkill's questionnaire and progress-analysis tools adapted to language learning.

## Learning

* **Path**: 19 units from A1 to B1 (the draft had 4), each with up to 8 lessons (new words,
  phrases, grammar, sounds, idioms, writing, unit review), stars, unit unlocking, test-out and a
  placement check, and a guidebook per unit.
* **Curriculum** expanded from 32 words to 270 concepts in three languages, 135 sentences and three
  role-play dialogues, 57 grammar topics, 35 phonetics topics (A1 to B1), 11 writing topics,
  594 authored exercises and 64 idioms with literal meanings, examples and cross-language
  equivalents.
* **Exercises**: pictures, meaning and recall, matching, sentence tiles, typing with accent and
  pinyin support, dictation, listening, speaking (speech recognition or record-and-compare),
  Mandarin tones, character tracing and free writing. Feedback shows the rule that applies;
  mistakes come back at the end of the lesson and in *Fix my mistakes*.
* **Flashcards**: the draft's Leitner boxes are replaced by day-based spaced repetition (SM-2
  style) with four ratings, a daily limit for new cards, three directions and a forecast.
* **Practice**: ten modes, from personal practice to a 60-second speed round.
* **Speak & listen**: listening lab, pronunciation studio, dialogues and the Mandarin tone chart.

## Progress and measurement (from QuantSkill)

* Adaptive **skill check** of six skills with self-ratings, confidence stakes, 3PL IRT scoring on
  a 0-10 scale with indicative CEFR bands, calibration, focus topics, placement and a PDF report.
* **Progress** page: KPIs, activity calendar, XP against the daily goal, skills radar (practice vs
  check), check history, flashcard health, focus topics, 24 achievements and a PDF report.
* **Class** dashboard (server, device or exported files) and admin functions: `pg_learners()`,
  `pg_activity()`, `pg_checks()`, `pg_responses()`, `pg_audit()`, `pg_archive()`.
* Gamification: XP, daily goal, streaks, ranks, weekly league, combos, word of the day.

## Platform

* Shiny: profiles stored on the server and merged across devices, autosave with an offline copy,
  server-graded and verified skill checks, admin code, archive download, Posit Connect sign-in.
* Standalone HTML: everything embedded, progress in `localStorage`, export and import of progress.
* Interface in English, Portuguese and Chinese; light and dark themes; phones to desktops.
* Learners of the draft (`user_data/users.json`, and `localStorage` of the draft's offline page)
  are migrated automatically.
* Tests: testthat suite, R/JavaScript parity fixture, engine and lesson-generator tests, and
  browser end-to-end tests of both modes (`dev/tests/run_all.sh`, runnable without a local R
  through webR).

## Removed

* The draft's password hashes (the draft itself logged learners in by name only).
* `build_offline.R`, `offline/` and `www/`: replaced by `data-raw/build.R`, `srcjs/` and `inst/`.
