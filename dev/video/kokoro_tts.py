"""Kokoro-82M text to speech for the film voice-overs (offline, ONNX, Apache-2.0 weights).

Kokoro is a small neural TTS (StyleTTS 2 architecture) that reads *phonemes*, not text:
  English     misaki's G2P (lexicon + spaCy tagger, espeak-ng for unknown words)  -> af_heart, bf_emma ...
  Portuguese  espeak-ng pt-br through misaki.espeak                               -> pf_dora, pm_alex ...
  Hebrew      Kokoro was not trained on Hebrew: vo_script.he.json carries a hand-written IPA line
              per sentence (stress marked), read by one of the other voices; intelligible, with an accent.

What it needs (nothing is vendored in the repository):
  pip install onnxruntime misaki phonemizer-fork espeakng-loader   (+ spacy and en_core_web_sm for English)
  KOKORO_MODEL   path to kokoro-v1.0.onnx or kokoro-v1.0.int8.onnx
                 (github.com/thewh1teagle/kokoro-onnx/releases, tag model-files-v1.0)
  KOKORO_VOICES  voices-v1.0.bin from the same release, or a folder of <voice>.bin files
                 (float32 [510, 1, 256], as in onnx-community/Kokoro-82M-v1.0-ONNX/voices)
The phoneme vocabulary of the model is in kokoro_vocab.json next to this file.

    python3 dev/video/kokoro_tts.py pt pf_dora "Aprender um idioma deveria parecer um jogo." out.wav
"""
import json, os, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 24000
_sess = None
_voices = {}
_g2p = {}


def vocab():
    return json.load(open(os.path.join(HERE, "kokoro_vocab.json"), encoding="utf-8"))


def model_path():
    p = os.environ.get("KOKORO_MODEL", "")
    if p and os.path.exists(p): return p
    for c in ("~/.cache/kokoro/kokoro-v1.0.onnx", "~/.cache/kokoro/kokoro-v1.0.int8.onnx", "/tmp/kt/kokoro-v1.0.int8.onnx"):
        c = os.path.expanduser(c)
        if os.path.exists(c): return c
    return None


def voices_path():
    p = os.environ.get("KOKORO_VOICES", "")
    if p and os.path.exists(p): return p
    for c in ("~/.cache/kokoro/voices-v1.0.bin", "~/.cache/kokoro/voices", "/tmp/kk/kokoro-0.9.4/kokoro.js/voices"):
        c = os.path.expanduser(c)
        if os.path.exists(c): return c
    return None


def available():
    """None if Kokoro can run here, else the reason."""
    try:
        import onnxruntime  # noqa: F401
    except ImportError:
        return "onnxruntime missing (pip install onnxruntime)"
    if not model_path(): return "Kokoro model not found (set KOKORO_MODEL to kokoro-v1.0.onnx)"
    if not voices_path(): return "Kokoro voices not found (set KOKORO_VOICES to voices-v1.0.bin or a folder of <voice>.bin)"
    return None


def session():
    global _sess
    if _sess is None:
        import onnxruntime as ort
        o = ort.SessionOptions(); o.log_severity_level = 3
        _sess = ort.InferenceSession(model_path(), o, providers=["CPUExecutionProvider"])
    return _sess


def voice(name):
    if name not in _voices:
        p = voices_path()
        if os.path.isdir(p):
            _voices[name] = np.fromfile(os.path.join(p, name + ".bin"), dtype=np.float32).reshape(-1, 1, 256)
        else:
            _voices[name] = np.load(p)[name].reshape(-1, 1, 256)
    return _voices[name]


def g2p(lang):
    """A phonemizer for 'en' (American), 'en-gb', 'pt' (Brazilian), 'es', 'fr', 'hi', 'it', 'zh'. Hebrew has none: its script brings IPA."""
    if lang in _g2p: return _g2p[lang]
    if lang in ("en", "en-gb"):
        import spacy, spacy.util
        load = spacy.load
        def load2(name, **k):                      # accept the spaCy model under another package name
            try: return load(name, **k)
            except (OSError, ImportError):
                for alt in ("en_core_web_sm_vbspacy", "en_core_web_sm_qbf"):
                    try: return __import__(alt).load()
                    except ImportError: pass
                raise
        spacy.load = load2
        util_is = spacy.util.is_package
        spacy.util.is_package = lambda n: True if n == "en_core_web_sm" else util_is(n)   # no download attempt
        from misaki import en, espeak
        gb = lang == "en-gb"
        m = en.G2P(trf=False, british=gb, fallback=espeak.EspeakFallback(british=gb))
        f = lambda s: m(s)[0]
    elif lang in ("pt", "es", "fr", "hi", "it"):
        from misaki import espeak
        m = espeak.EspeakG2P(language={"pt": "pt-br", "es": "es", "fr": "fr-fr", "hi": "hi", "it": "it"}[lang])
        f = lambda s: m(s)[0]
    elif lang == "zh":
        try:
            from misaki import zh
            m = zh.ZHG2P()
        except Exception:                     # misaki[zh] not installed: espeak-ng Mandarin
            from misaki import espeak
            m = espeak.EspeakG2P(language="cmn")
        f = lambda s: m(s)[0]
    else:
        raise ValueError("no phonemizer for %r (give IPA)" % lang)
    _g2p[lang] = f
    return f


def synth_phonemes(ps, voice_name, speed=1.0):
    """Phoneme string -> float32 audio at 24 kHz. Long input is split at sentence punctuation (the model reads <= 510 tokens)."""
    V = vocab()
    chunks, cur = [], ""
    for part in _split(ps):
        if len(cur) + len(part) > 400 and cur: chunks.append(cur); cur = part
        else: cur += part
    if cur.strip(): chunks.append(cur)
    out = []
    for ch in chunks:
        toks = [V[c] for c in ch if c in V][:510]
        st = voice(voice_name)[min(len(toks), 509)]
        a = session().run(None, {"tokens": np.array([[0, *toks, 0]], np.int64), "style": st.reshape(1, 256), "speed": np.array([speed], np.float32)})[0]
        out.append(np.asarray(a, np.float32).ravel())
    return np.concatenate(out) if out else np.zeros(1, np.float32)


def _split(ps):
    parts, cur = [], ""
    for c in ps:
        cur += c
        if c in ".!?;:": parts.append(cur); cur = ""
    if cur: parts.append(cur)
    return parts


def unknown(ps):
    V = vocab(); return sorted(set(c for c in ps if c not in V))


def synth(text, lang, voice_name, speed=1.0, ipa=None):
    ps = ipa if ipa else g2p(lang)(text)
    return synth_phonemes(ps, voice_name, speed), ps


def save(path, a, sr=SR):
    w = wave.open(path, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()


if __name__ == "__main__":
    lang, vname, text, out = sys.argv[1:5]
    a, ps = synth(text, lang, vname, ipa=text if lang == "ipa" else None)
    print(ps); save(out, a)
