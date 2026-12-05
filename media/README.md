# PolyglotR films

Three languages, the same two films (made with version 2.4: they show the app before Songs & films, Edit content and the seven new courses): English, **Brazilian Portuguese** (`_pt-BR`) and **Hebrew** (`_he`).

| File (English; `_pt-BR` and `_he` versions alongside) | What |
|---|---|
| `PolyglotR_teaser_30s.mp4` | 30-second teaser, music only (1920x1080, 30 fps, -14 LUFS) |
| `PolyglotR_demo_60s.mp4` | 60-second demo with voice-over and music (1920x1080, 30 fps, -16 LUFS) |
| `PolyglotR_demo_60s.srt` | captions of the demo (load them in the player; `make.py --captioned` also writes a copy with burned-in captions) |
| `PolyglotR_demo_60s_script.txt` | the voice-over script with its timing |
| `*_poster.jpg` | poster frames |

Each language is filmed in its own right: the browser the app is filmed in has that language, so the
app opens in it by itself (the product page's language picker says so), the captions, the words on
screen and the voice-over are in it, and the Hebrew films run right to left.

| Film | Interface | Learner filmed | Voice-over |
|---|---|---|---|
| English | English | English speaker learning Portuguese (and Mandarin) | Kokoro-82M `af_heart` (American English) |
| Brazilian Portuguese | Portuguese | Brazilian learning English (and Mandarin) | Kokoro-82M `pf_dora` (Brazilian Portuguese) |
| Hebrew | Hebrew, right to left | Hebrew interface over an English > Portuguese course (filmed with 2.4, before Hebrew became a course language in 2.5) | Kokoro-82M `ef_dora` reading hand-written Hebrew IPA |

Everything on screen is the real app (the standalone page `inst/standalone/polyglotr.html`), filmed by
`dev/video/shots.py` with a scripted learner; the edit, the music (synthesised, no samples) and the
mix are made by `dev/video/` (see its README). What is simulated: the device voices (headless
Chromium has none, so speaker buttons use a test stand-in), the microphone of the tone-coach shot
(Chromium's fake microphone plays a synthetic rising voice; the pitch drawn on screen is really
measured by the app) and the learner's older activity history.

**The voice-overs are synthetic**, made offline with Kokoro-82M (a small neural text-to-speech model,
Apache-2.0). They are much more natural than the SVOX Pico voice of earlier versions. Checked with
an automatic speech recogniser (Whisper base), 97% of the English words and about 90% of the
Portuguese words came back right. **Kokoro has no Hebrew voice.** The Hebrew film is read from
hand-written phonetic transcriptions by a Spanish voice, so it is understandable but clearly accented
(Whisper base wrote back 57% of the words as scripted; that small model is weak at Hebrew, and many of
its misses are homophone spellings such as כסרים for קצרים, but a native speaker should judge it).
For a public launch, have native speakers record the scripts (`PolyglotR_demo_60s*_script.txt`) as
`media/src/vo/`, `media/src/vo_pt-BR/` or `media/src/vo_he/` `s1.wav` ... `s10.wav` and run
`python3 dev/video/make.py [--lang pt|he]`: the cut, the music ducking and the captions follow the new timing.

The films are released with the project under the MIT license. They use the Inter font and, for
Hebrew, Rubik (both SIL Open Font License 1.1).
