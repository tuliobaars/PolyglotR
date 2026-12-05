# Writing the curriculum

Everything learners see (words, sentences, grammar and phonetics notes, exercises, idioms, the
self-rating descriptions of the skill check and every interface string) lives in tab-separated
files in `inst/extdata/content/`. Open them in any spreadsheet (LibreOffice, Excel, Google Sheets:
import as *tab-separated, UTF-8, no quoting*) or a text editor.

- **One row per item, one column per language.** Adding a language means adding its columns.
- Lines starting with `#` and blank lines are ignored. Cells must not contain tabs or line breaks.
- Several values in one cell are separated by `|` (alternatives, options).
- After editing, build: `Rscript data-raw/build.R` (or `pg_build_curriculum()`, see below). The
  build **stops** and lists every problem with its file and line when something would break the app
  (unknown unit, missing translation, an answer that is not among the options, a dialogue with a
  missing turn...). Softer issues are written to `inst/extdata/validation.csv`.

```r
# work on your own copy of the curriculum
dir.create("my-course")
file.copy(PolyglotR::pg_content_dir(), "my-course", recursive = TRUE)
# ... edit my-course/content/*.tsv ...
PolyglotR::pg_build_curriculum("my-course/content")          # writes my-course/curriculum.json, check_keys.tsv
PolyglotR::run_app(curriculum_dir = "my-course")              # or POLYGLOTR_CURRICULUM=my-course
PolyglotR::pg_export_html("my-course.html", curriculum_dir = "my-course")
```

The curriculum version shown in the footer is the package version plus a hash of the sources, so
browsers notice new content.

## The files

| File | One row per | Columns |
|---|---|---|
| `languages.tsv` | language | `id` (ISO 639-1), `name_<lang>`, `endonym`, `bcp47` (speech voices), `dir` (`ltr`/`rtl`), `script`, `roman` (e.g. `pinyin`, `IAST`, `translit`: the language has romanisation columns, which the build then requires for every word and sentence and accepts as typed answers), `enabled` (`yes`: taught now; otherwise shown as "coming soon"; all ten are enabled since 2.5), `order`, `color`, `color2`, `tile` (2-3 characters on the language badge), `scale` (text in this language is drawn this much larger: 1.22 for Chinese, about 1.2 for Hindi and Arabic, 1.15 for Hebrew, so characters are easy to tell apart; learners can enlarge them further in Settings). Every language with a `ui.tsv` column is also an **interface language**, chosen independently of the language the learner speaks; `dir = rtl` (Arabic, Hebrew) turns the whole page right to left |
| `skills.tsv` | skill area | `id`, `order`, `icon`, `color`, `color2`, `check` (`yes`: measured by the skill check), `label_<lang>`, `short_<lang>`, `tagline_<lang>` |
| `units.tsv` | unit of the path | `id`, `order`, `level` (`A1`, `A2`, `B1`, `B2`), `icon` (the name of a line icon of the app, e.g. `hand`, `apple`, `plane`, `flask`, `scale`; see `PG.icons` in `srcjs/js/40-fx.js`), `color`, `color2`, `title_<lang>`, `kind` (`path`, or `mission`: the unit of an objective, shown only on that objective's path), `objective` (for missions) |
| `objectives.tsv` | learning objective | `id`, `order`, `icon` (line icon), `color`, `color2`, `units` (the objective's units in priority order, `|`-separated, usually its mission and the general units that matter for it), `skills` (practice emphasis, `skill=0..3`, e.g. `listening=3|idioms=3`), `target` (the skill-check scores that mean "ready", `skill=0..10`), `practice` (recommended practice modes), `title_<lang>`, `tagline_<lang>`, `goal_<lang>` (an "I can..." statement) |
| `lexicon.tsv` | concept (word or set phrase) | `id`, `unit`, `level`, `pos` (`noun verb adj adv phrase num conj pron prep particle measure`), then per language `<lang>` (main form), `<lang>_alt` (other accepted forms, `|`-separated), `<lang>_roman` (romanisation: `zh_roman` pinyin, `hi_roman` IAST, `ar_roman`, `ru_roman`, `he_roman` a plain Latin transliteration), and `<lang>_gender` for `pt`, `es`, `fr` (`m f mp fp`) and `de` (`m f n` and plurals `mp fp np`), which shows the article (*o/a*, *el/la*, *le/la/l'*, *der/die/das*), and `langs`: empty for a concept every course teaches, or the target languages that teach it (e.g. `zh` for 吗, 了, 个: the other columns then hold a gloss such as *(question particle)*; the word never appears in the other courses) |
| `sentences.tsv` | sentence | `id`, `unit`, `level`, `dialogue` (same id = one role-play dialogue), `turn` (1, 2, 3...), per language `<lang>`, `<lang>_alt`, `<lang>_roman`. **Chinese is written with spaces between words** (`我 是 学生 。`): they become the tiles of "build the sentence" and are removed when displayed. |
| `topics.tsv` | grammar, phonetics or writing topic of one target language | `id`, `lang` (the language taught), `kind` (`grammar`, `phonetics`, `writing`), `unit`, `level`. A unit gets a *Grammar* / *Sounds* lesson when it has a topic of that kind for the course's language. |
| `guide.tsv` | part of a topic's explanation | `topic`, `part` (`title`, `note`, `rule1`, `rule2`, `rule3`), then one column per **learner** language. Notes use `**bold**`. The column of the topic's own language may stay empty (a Portuguese topic is explained in English to English speakers and in Chinese to Chinese speakers). Topics of English, Portuguese and Chinese are explained in all three; topics of the seven newer languages need only `en` (English topics need `pt`), and learners whose language has no column read the English text. Add a column (e.g. `es`) to explain in more languages: the app uses it at once. |
| `exercises.tsv` | authored exercise | see below |
| `idioms.tsv` | idiom | `id`, `lang`, `unit`, `level`, `text`, `roman`, `blank` (the word hidden in "complete the idiom"; must be part of `text`), `literal_<lang>`, `meaning_<lang>`, `example`, `example_roman`, `example_<lang>` (the same rule as the guide: English is enough for the newer languages), `equiv` (ids of idioms with the same or a close meaning in other languages, `|`-separated; the app makes the link both ways) |
| `descriptors.tsv` | skill area x band | `area`, `band` (1 Starter, 2 A1, 3 A2, 4 B1, 5 B2), `<lang>`: the "I can..." statement shown when learners rate themselves before a check |
| `ui.tsv` | interface string | `key`, then one column per interface language (`en pt zh es fr de hi ar ru he` today). `{name}` placeholders are filled in by the app and must be the same in every column (the build stops otherwise); plural forms use `key_one` / `key_other` (languages with more plural forms fall back to `_other`, so phrase those strings with the number apart, e.g. *Карточек: {n}*). A missing translation falls back to English (a build warning). Each dialogue needs a title, `speak.dialogue.<dialogue id>`. `dev/i18n/ui.py` adds, changes, removes and checks strings in all ten columns at once (see `dev/i18n/README.md`). |
| `hsk.tsv` | HSK word (optional) | `zh`, `pinyin`, `level`: the HSK 2.0 lists of levels 1 and 2. The build maps each word to the lexicon (`zh`, then `zh_alt`) and warns about any HSK word that is not taught; the app shows HSK levels, a filter and HSK progress in the Mandarin course. |
| `pictures.tsv` | photographable word (optional) | `id` (a lexicon id), `query` (English search terms for `data-raw/fetch_pictures.py`; be specific: *bowl of rice*, *red apple*), then the photo and its credit, filled in by the script or by hand: `file` (in the curriculum folder's `pictures/`), `title`, `creator`, `license` (`cc0 pdm by by-sa pexels pixabay unsplash own`; `by-nc by-nc-sa` are accepted with a warning; no-derivatives licences are refused because photos are cropped), `license_url`, `source_url`, `provider`. CC BY and BY-SA photos need `creator` and `source_url`. Only words whose photo exists get picture exercises; give a row only to words a photo shows unambiguously (an apple, a bus), not to *hello* or *because*. The interface itself uses line icons: do not put emoji in any file. |
| `zh_pinyin.tsv` | Chinese character (optional) | `char`, `pinyin` (readings in tone-number pinyin, most common first, `5` = neutral), `rank`: used to compare what the speech recogniser heard with the target in pinyin (sounds and tones). Generated by `data-raw/make_zh_pinyin.py` from pypinyin (MIT) and jieba's word frequencies (MIT): the 4,000 most frequent characters plus every character of the curriculum. |

### `exercises.tsv`

| Column | Meaning |
|---|---|
| `id` | unique, e.g. `gr-pt-ser-1` |
| `topic` | a topic id; the exercise is practised in that topic's lesson, in *Practice*, and becomes a skill-check item |
| `level` | optional; defaults to the topic's level |
| `type` | `gap` (choose the missing word), `choice` (question + options), `order` (put the words in order), `text` (type the missing word), `listen` (hear it, choose what you heard), `tone` (hear a syllable, choose its tone), `trace` (trace a Chinese character), `prompt` (free writing task) |
| `stem` | for `choice` only: empty (use `q_<lang>`), `correct_sentence` (which sentence is correct?) or `spelling` (which spelling is correct?) |
| `prompt` | the sentence with `___` (gap, text), the sentence to order (order), the character (trace), or the model answer (prompt) |
| `roman` | romanisation of the prompt (Chinese, Hindi, Arabic, Russian, Hebrew); `___` stays as it is |
| `options` | `|`-separated, **the first option is the right answer** (the app shuffles them). `@conceptId` inserts a lexicon word in the target language; `T0`-`T4` are tones (T0 neutral); `∅` means "nothing". For `text`: the accepted answers. For `prompt`: the words the text should use. |
| `rule` | 1, 2 or 3: the topic rule shown when the answer is wrong |
| `audio` | text spoken by the device's voice (`listen`, `tone`, or a `choice` about a sound) |
| `q_<lang>` | the question, in each learner language (for `choice`, `tone` and `prompt`; English is enough for the newer languages) |
| `tr_<lang>` | translation of the sentence, shown after answering (a missing one is a build warning) |
| `extra` | `text`: a hint such as `(ser)`; `prompt`: `min=15` (minimum words, or characters in Chinese), optionally `;unit=family` |

A gap must have one right answer **from the sentence alone**: the translation is shown only after answering, so avoid options that also fit (a dropped subject pronoun in Spanish or Arabic makes every person fit; add the pronoun or use a `choice` with a question). A grammar or sounds lesson shows all the topic's exercises; a topic with fewer than five is topped up with one exercise from each earlier topic of the same kind (review).

Every word, sentence and idiom also produces exercises automatically (meaning, recall, pictures,
listening, dictation, matching, building sentences, typing, speaking, idiom completion and
equivalents), so authored exercises are only needed for grammar, phonetics and writing.

## Objectives and missions

An objective (travel, work, films and series, comics, dating, news, survival basics) turns the path
into a special path. Learners choose up to three in the one-time setup (or later in Settings):

- **Order.** The objectives' units come first (the *focus* section), sorted by level and then by their
  rank in the objectives' lists; every other unit follows as *more to explore*. List the foundations an
  objective needs (greetings, numbers...) in its `units`, before its A2 or B1 units.
- **Mission.** A `kind = mission` unit holds the objective's own words, key phrases and a role-play
  dialogue (8 words, 8 phrases and a 6-turn dialogue in the shipped missions). Its lessons are built like
  any unit's: new words, phrases, role-play, writing and the review.
- **Emphasis.** Personal practice adds exercises of the objective's two heaviest `skills`, drawn from its
  units, and the Practice page puts its `practice` modes first.
- **Readiness.** Home and Progress show how ready the learner is: 60% the objective's units passed
  (units below a placement count as known), 40% the latest skill check against `target`.

Adding an objective = a row in `objectives.tsv`, optionally a mission unit with its words and sentences,
a `speak.dialogue.<id>` title and the interface strings; no code.

## How content becomes lessons and the skill check

- **Path.** Each unit has lessons: *New words*, *More words*, *Words 3*... (the unit's words, about 7 per lesson),
  *Phrases* (its sentences), *Role-play* (when it has a dialogue: understand the other person, choose
  the answer, rebuild and say your lines), *Grammar* and *Sounds* (the unit's topics, with their
  guidebook card), *Idioms*, *Writing* (spelling, accents, pinyin or characters, and a short free
  text), and the *Unit review*. Passing the review (80%) opens the next unit; a test-out opens one
  further on, and the positioning test opens every unit below the learner's level plus the first one at it.
- **Skill check.** Items are generated from the same sources: vocabulary (meaning, recall,
  translation), listening (words and sentences), grammar, phonetics and writing (the authored
  exercises) and idioms (meaning and completion). Their IRT difficulty comes from the level
  (A1 -1.25, A2 0, B1 1.25, B2 2) plus a small offset per item kind; discrimination 1.2-1.7;
  guessing 1/number of options (0 for typed answers, 1/n! for ordering). `check_keys.tsv` holds the keys the Shiny server grades with.
  With ten languages there are about 49,000 items; `curriculum.json` stores them **packed** (ids left out because they follow from kind, language and reference, every column a dictionary plus base-36 indexes, options as indexes into one token list: 1.6 MB instead of 6.3 MB) and the front-end unpacks them (`pg_pack_check()` in `R/content.R`, `unpack()` in `srcjs/js/10-content.js`).

## Adding a language

All ten languages of `languages.tsv` are taught since 2.5. Adding an eleventh (say Japanese):

1. `languages.tsv`: a row (`id`, names, `endonym`, `bcp47`, `dir`, `script`, `roman`, `enabled`, colours,
   `tile`, `scale`), and its `name_xx` column.
2. Its columns in `skills.tsv`, `units.tsv` (`title_xx`), `lexicon.tsv` (`xx`, `xx_alt`, `xx_roman` when it
   has a romanisation, `xx_gender` when nouns have a gender the app should show), `sentences.tsv`,
   `descriptors.tsv` and `ui.tsv` (interface strings: `dev/i18n/ui.py`). Explanations *for* speakers of the
   new language (`guide.tsv`, `q_`, `tr_`, `literal_`, `meaning_`, `example_` columns) are optional: they
   read English until a column exists.
3. Its own grammar, phonetics and writing `topics.tsv` rows (one grammar topic per unit of the path),
   their `guide.tsv` explanations in English, their exercises, and its idioms (linked with `equiv` to the
   idioms of the same meaning).
4. Build. The validator lists everything still missing. Right-to-left scripts are declared with
   `dir = rtl`.
5. The front-end needs a locale for numbers and dates in `srcjs/js/05-i18n.js`, and, when the script
   has marks or letters that typed answers should ignore, a line in the folding rules (`fold()` and `normText()` in
   `srcjs/js/20-engine.js`, `pg_fold()` in `R/utils.R` and `pg_norm_text()` in `R/engine.R`, kept identical by the
   parity fixture).
   Speech uses the device's voices (matched by `bcp47`) and, when configured, the natural voice service;
   the skill check, PDF reports and the class dashboard need no change.
