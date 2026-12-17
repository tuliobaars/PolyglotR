# Optional Media Tooling (`dev/video`)

> **Optional tooling:** `dev/video/` is standalone video-production tooling retained for rendering demo clips into `media/`. It is not imported by `polyglotr` and is not required to run or test the Python Study Studio.

The pipeline comes from deterministic browser capture, a small motion-graphics engine, synthesised music and voice-over.

```sh
python3 -m pip install -r dev/video/requirements.txt     # + ffmpeg, node and Playwright's Chromium
python3 dev/video/make.py doctor
python3 dev/video/make.py                    # both English films into media/ (about 25 minutes the first time)
python3 dev/video/make.py --lang pt          # the Brazilian Portuguese films (PolyglotR_*_pt-BR.*)
python3 dev/video/make.py --lang he          # the Hebrew films (PolyglotR_*_he.*)
python3 dev/video/make.py --only teaser      # no voice needed
python3 dev/video/make.py mux                # re-mix audio, captions and posters only
PG_FILM_LANG=pt python3 dev/video/render.py demo --preview 2   # stills every 2 s, for checking the edit
```

Intermediate files go to `$PG_VIDEO_BUILD` (default `/tmp/pgvideo`, or `/tmp/pgvideo-pt`, `/tmp/pgvideo-he`;
about 1.5 GB of frames per language).

**Languages.** `film_lang.py` holds everything that changes with the film language (`--lang` or
`PG_FILM_LANG`): the browser locale the app is filmed with (the app picks its interface language from
the browser, so the Portuguese film shows the app in Portuguese, the Hebrew one right to left), the
learner's course (Portuguese film: a Brazilian learning English; Hebrew film: Hebrew interface over an
English > Portuguese course, since Hebrew is not yet a course language), the voice-over script
(`vo_script.json`, `vo_script.pt.json`, `vo_script.he.json`), the voice, and the words on screen of the
edit (`window.L10N`, read by the timelines through `PGV.t(key, English default)`). Hebrew letters use
Rubik (SIL OFL, `stage/RUBIK_LICENSE.txt`, from `@fontsource-variable/rubik`) next to Inter, on screen
and in the burned-in captions.

| Step | File | What it does |
|------|------|--------------|
| 1 | `vo.py` + `vo_script.json` | Voice-over, one clip per sentence, cleaned up (EQ, compression, a small room), with its timing. |
| 2 | `shots.py` + `recorder.py` | Records the real standalone app as 30 fps frames: a learner prepared the normal way (`state`), then scripted scenes with a cursor that really clicks (`intro`, `app`, `tones`, `phone`). |
| 3 | `stage/` + `render.py` | Edits the films: `stage/teaser.js` and `stage/demo.js` are timelines for the engine in `stage/stage.js` (shared pieces in `stage/common.js`), rendered in Chromium frame by frame. |
| 4 | `music.py` | Original music and sound design, synthesised with numpy (no samples), plus UI clicks where the cursor clicks. |
| 5 | `make.py` | Mixes, normalises loudness (-14 LUFS teaser, -16 LUFS demo), muxes, burns in captions, writes the SRT, script and posters. |

**Deterministic capture.** Headless Chromium cannot screen-record smoothly, so nothing is recorded in
real time: Playwright's clock API fakes `Date`, timers and `requestAnimationFrame`, every CSS animation
is paused and stepped by 1/30 s per frame, `Math.random` is seeded, and the cursor is drawn into the
page while driving the real mouse. The one exception is the tone coach: Chromium's fake microphone plays
a synthetic voice (`dev/tests/make_tone_wav.mjs`, rising second tone at 205 Hz) in real time while the
frames are taken, so the pitch drawn on screen is really measured by the app.

`recorder.mark(name)` stores frame numbers of events (clicks, scrolls) in `markers.json`; the timelines
use them (`PGV.M('tones', 'stop')`), so recording again never breaks the edit. The demo's sections start
with their sentence of the voice-over (`window.VO`), so any voice, including a human recording, keeps
the cut in sync.

**Voice-over.** `--voice auto` uses, in order: your recordings (`media/src/vo/s1.wav` ... `s10.wav`,
or `media/src/vo_pt-BR/`, `media/src/vo_he/`; any of .wav/.aiff/.m4a/.mp3), **Kokoro-82M**, macOS
`say` (the best installed voice of the film language), or SVOX Pico (English only).

Kokoro-82M (Apache-2.0) is a small neural text-to-speech model run offline with onnxruntime
(`kokoro_tts.py`). It reads phonemes: misaki's English G2P (lexicon + spaCy tagger) for the English
film (voice `af_heart`), espeak-ng `pt-br` for the Portuguese one (`pf_dora`). Kokoro has no Hebrew
voice, so `vo_script.he.json` carries a hand-written IPA line per sentence (stress marked), read by the
Spanish voice `ef_dora` with ʁ as a tap and χ as the Spanish jota (`ipa_subs` in `film_lang.py`): in a
Whisper check this came through far better than the uvular sounds or the other voices, but it is still
a Hebrew with an accent. The model files are not in the repository: download `kokoro-v1.0.onnx` (or
`kokoro-v1.0.int8.onnx`) and `voices-v1.0.bin` from the `model-files-v1.0` release of
github.com/thewh1teagle/kokoro-onnx and point `KOKORO_MODEL` and `KOKORO_VOICES` at them (or put them
in `~/.cache/kokoro/`). English also needs the spaCy model `en_core_web_sm`
(`python3 -m spacy download en_core_web_sm`). `vo.py` writes the phonemes it used to
`$PG_VIDEO_BUILD/vo/phonemes.json`, so a mispronounced word can be fixed with an `ipa` field in the script.
`check_vo.py` is a rough automatic ear (faster-whisper): it transcribes each clip and reports how many
of the script's words came back. With Whisper base: English 97%, Portuguese 91%, Hebrew 57% (base is
weak at Hebrew and counts homophone spellings as misses; let a native speaker judge).

The same engine speaks **in the app**: `dev/tts_server.py` serves `kokoro_tts.py` behind an
OpenAI-compatible endpoint (`POST /v1/audio/speech`, port 8880), which the app uses as its natural voice
(Settings > Natural voice, or `POLYGLOTR_TTS_URL=http://localhost:8880/v1` for the Shiny server). Its
phonemizers cover English, Brazilian Portuguese, Spanish, French, Hindi, Italian and Mandarin (`misaki[zh]`
for Chinese); German, Arabic, Russian and Hebrew have no Kokoro voice and keep the device's.

All the shipped films use Kokoro (int8 model). They are clear and far more natural than the SVOX Pico
voice of 2.2/2.3, but still synthetic: for a public launch, have native speakers record the scripts
(`media/PolyglotR_demo_60s*_script.txt`) and drop the files in `media/src/vo*/`; the edit follows any voice.

Fonts: Inter (SIL Open Font License, `stage/INTER_LICENSE.txt`), stored as base64 text.
