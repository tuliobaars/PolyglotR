"""Voice-over for the demo film: one clip per sentence of the script of the film language
(vo_script.json, vo_script.pt.json, vo_script.he.json; PG_FILM_LANG, see film_lang.py).

    python3 dev/video/vo.py [--voice auto|human|kokoro|say|pico] [--say-voice NAME] [--kokoro-voice NAME]

Voices, in the order `auto` tries them:
  human   recordings in media/src/vo/ (English) or media/src/vo_pt-BR/, media/src/vo_he/:
          s1.wav ... s10.wav (.wav/.aif/.aiff/.m4a/.mp3, any rate)
  kokoro  Kokoro-82M, a small neural voice run offline with onnxruntime (kokoro_tts.py): the most
          natural of the synthetic ones. English af_heart, Brazilian Portuguese pf_dora; Hebrew is read
          from the hand-written IPA of vo_script.he.json by ef_dora (Kokoro has no Hebrew voice).
  say     macOS built-in speech (`say`): the best installed voice of the film language.
  pico    SVOX Pico (`pip install ttspico`, lang files via PICO_LANG_DIR), English only.
Synthetic voices are sped up automatically if the script would run past ~56 s.

Writes $PG_VIDEO_BUILD/vo/<id>.wav (48 kHz mono) and vo/timing.json
"""
import argparse, json, os, re, shutil, subprocess, sys, tempfile, wave, glob
import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
import film_lang  # noqa: E402
BUILD = film_lang.build_dir()
OUT = os.path.join(BUILD, "vo")
SR = 48000
PICO_LANG = os.environ.get("PICO_LANG_DIR", "/tmp/ttspico/ttspico-0.3.2/picopi/pico/lang/")
MAX_END = 56.0          # the end card needs the last line to finish by ~56 s
HUMAN_EXT = (".wav", ".aif", ".aiff", ".m4a", ".mp3", ".flac")
FL = film_lang.C
HUMAN = os.path.join(ROOT, "media", "src", "vo" + FL["suffix"])
SCRIPT = os.path.join(HERE, FL["script"])

# gap after each sentence (s); longer pauses at section breaks
GAPS = {"s1": 0.6, "s2": 0.55, "s3": 0.5, "s4": 0.45, "s5": 0.5, "s6": 0.5, "s7": 0.5, "s8": 0.5, "s9": 0.8, "s10": 0}
START = 1.0


def read_wav(p):
    w = wave.open(p); sr = w.getframerate(); ch = w.getnchannels(); sw = w.getsampwidth()
    a = np.frombuffer(w.readframes(w.getnframes()), {2: np.int16, 4: np.int32}[sw]).astype(np.float64)
    a /= {2: 32768.0, 4: 2147483648.0}[sw]
    if ch > 1: a = a.reshape(-1, ch).mean(1)
    return a, sr


def decode(path):
    """any audio file -> (mono float64, 48000) via ffmpeg (handles 24-bit, m4a, aiff...)"""
    if not shutil.which("ffmpeg"): raise SystemExit("ffmpeg is required (brew install ffmpeg)")
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.int16).astype(np.float64) / 32768.0, SR


def human_file(sid):
    for ext in HUMAN_EXT:
        p = os.path.join(HUMAN, sid + ext)
        if os.path.exists(p): return p
    return None


# ---- macOS `say`
SAY_PREFS = ["Ava (Premium)", "Zoe (Premium)", "Evan (Premium)", "Serena (Premium)", "Jamie (Premium)", "Ava (Enhanced)", "Zoe (Enhanced)",
             "Evan (Enhanced)", "Serena (Enhanced)", "Allison (Enhanced)", "Samantha (Enhanced)", "Daniel (Enhanced)", "Karen (Enhanced)",
             "Samantha", "Daniel", "Karen", "Moira", "Alex"]


def say_voices():
    out = subprocess.run(["say", "-v", "?"], capture_output=True, text=True).stdout
    voices = []
    for line in out.splitlines():
        m = re.match(r"^(.+?)\s{2,}([a-z]{2}[_-][A-Z]{2})\s", line)
        if m: voices.append((m.group(1).strip(), m.group(2)))
    return voices


SAY_PREFS_BY_LANG = {"en": SAY_PREFS,
                     "pt": ["Luciana (Premium)", "Luciana (Enhanced)", "Felipe (Enhanced)", "Luciana", "Felipe"],
                     "he": ["Carmit (Premium)", "Carmit (Enhanced)", "Carmit"]}
SAY_LOCALE = {"en": "en", "pt": "pt_BR", "he": "he"}


def pick_say_voice(wanted=None):
    vs = say_voices(); names = [v[0] for v in vs]
    loc = SAY_LOCALE[film_lang.LANG]
    mine = [n for n, l in vs if l.replace("-", "_").startswith(loc)]
    if wanted:
        if wanted not in names: raise SystemExit("say voice %r not installed. Voices for this film: %s" % (wanted, ", ".join(mine)))
        return wanted
    for p in SAY_PREFS_BY_LANG[film_lang.LANG]:
        if p in names: return p
    return mine[0] if mine else None


def say(text, voice, rate):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "vo.aiff")
        subprocess.run(["say", "-v", voice, "-r", str(int(rate)), "-o", p, text], check=True)
        return decode(p)


def pico_ok():
    try:
        import ttspico  # noqa: F401
        return os.path.isdir(PICO_LANG)
    except ImportError:
        return False


def pico(text, lang="en-GB", rate=106, pitch=100):
    import ttspico
    e = ttspico.TtsEngine(lang, lang_dir=PICO_LANG)
    e.rate = rate; e.pitch = pitch
    buf = bytearray()
    e.speak(text, lambda fmt, audio, fin: buf.extend(audio))
    return np.frombuffer(bytes(buf), np.int16).astype(np.float64) / 32768.0, 16000


def trim(a, sr, thr=0.012, pad=0.04):
    idx = np.where(np.abs(a) > thr)[0]
    if not len(idx): return a
    i0 = max(0, idx[0] - int(pad * sr)); i1 = min(len(a), idx[-1] + int(pad * 2 * sr))
    return a[i0:i1]


def peaking(f0, gain_db, q, sr):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f0 / sr; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return np.array(b) / a[0], np.array(a) / a[0]


def shelf(f0, gain_db, sr, high=True):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f0 / sr; al = np.sin(w) / 2 * np.sqrt(2); c = np.cos(w)
    if high:
        b = [A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al]
    else:
        b = [A * ((A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al]
    return np.array(b) / a[0], np.array(a) / a[0]


def compress(x, sr, thr_db=-20, ratio=2.6, att=0.004, rel=0.08, hop=24):
    """Peak-follower compressor. The envelope runs on blocks of `hop` samples (0.5 ms at 48 kHz) and the
    gain is interpolated back: the same result as per sample, about twenty times faster in Python."""
    n = len(x); m = (n + hop - 1) // hop
    env = np.abs(np.pad(x, (0, m * hop - n))).reshape(m, hop).max(1)
    srb = sr / hop
    a_att = np.exp(-1 / (att * srb)); a_rel = np.exp(-1 / (rel * srb))
    lvl = 0.0; gr = np.empty(m)
    for i in range(m):
        e = env[i]
        lvl = a_att * lvl + (1 - a_att) * e if e > lvl else a_rel * lvl + (1 - a_rel) * e
        db = 20 * np.log10(lvl + 1e-9)
        gr[i] = 0 if db < thr_db else (db - thr_db) * (1 - 1 / ratio)
    g = np.interp(np.arange(n), np.arange(m) * hop + hop / 2, 10 ** (-gr / 20))
    return x * g


def room(x, sr, seed=7, t60=0.35, wet=0.07):
    rng = np.random.default_rng(seed); n = int(t60 * sr)
    ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = signal.lfilter(*signal.butter(2, 5000 / (sr / 2)), ir)
    ir[: int(0.012 * sr)] = 0; ir /= np.sqrt((ir ** 2).sum())
    return x + wet * signal.fftconvolve(x, ir)[: len(x)]


def polish(a, sr, synthetic=True, kind="pico"):
    if sr != SR: a = signal.resample_poly(a, SR, sr)
    a = signal.sosfilt(signal.butter(2, 85, "hp", fs=SR, output="sos"), a)
    if synthetic and kind == "kokoro":                              # a clean 24 kHz neural voice: a touch of presence only
        a = signal.lfilter(*peaking(3000, 1.5, 1.0, SR), a)
        a = a / (np.max(np.abs(a)) + 1e-9) * 0.7
        return room(compress(a, SR, thr_db=-22, ratio=2.0), SR, wet=0.05)
    if synthetic:
        a = signal.lfilter(*peaking(250, -2.0, 1.0, SR), a)       # less boxy
        a = signal.lfilter(*peaking(3200, 3.0, 1.1, SR), a)       # presence
        # gentle exciter: fill the empty band above 8 kHz with harmonics of 3-7.5 kHz
        band = signal.sosfilt(signal.butter(4, [3000, 7500], "bp", fs=SR, output="sos"), a)
        air = signal.sosfilt(signal.butter(4, 8000, "hp", fs=SR, output="sos"), np.tanh(band * 6) / 6)
        a = a + 0.35 * air
    a = a / (np.max(np.abs(a)) + 1e-9) * 0.7
    a = compress(a, SR)
    a = room(a, SR) if synthetic else a
    return a


def rms_db(a):
    return 20 * np.log10(np.sqrt(np.mean(a[np.abs(a) > 0.02] ** 2)) + 1e-9)


def kokoro_ok():
    import kokoro_tts
    return kokoro_tts.available() is None


def choose_voice(kind):
    script = json.load(open(SCRIPT, encoding="utf-8"))
    has_human = all(human_file(x["id"]) for x in script)
    if kind == "human" or (kind == "auto" and has_human):
        if not has_human:
            missing = [x["id"] for x in script if not human_file(x["id"])]
            raise SystemExit("Missing recordings in %s: %s" % (HUMAN, ", ".join(missing)))
        return "human"
    if kind == "kokoro" or (kind == "auto" and kokoro_ok()):
        import kokoro_tts
        why = kokoro_tts.available()
        if why: raise SystemExit("Kokoro not available: " + why)
        return "kokoro"
    if kind == "say" or (kind == "auto" and sys.platform == "darwin" and shutil.which("say")):
        if not shutil.which("say"): raise SystemExit("`say` is only available on macOS")
        return "say"
    if kind == "pico" or (kind == "auto" and pico_ok() and film_lang.LANG == "en"):
        if film_lang.LANG != "en": raise SystemExit("SVOX Pico has no %s voice: use kokoro, say or recordings" % FL["label"])
        if not pico_ok(): raise SystemExit("SVOX Pico not available: pip install ttspico and set PICO_LANG_DIR to its lang/ folder")
        return "pico"
    raise SystemExit("No voice available. Options:\n"
                     "  * record %s/s1.wav ... s10.wav (see media/PolyglotR_demo_60s_script.txt)\n"
                     "  * Kokoro-82M: pip install onnxruntime misaki phonemizer-fork espeakng-loader, KOKORO_MODEL + KOKORO_VOICES (kokoro_tts.py)\n" % os.path.relpath(HUMAN, ROOT) +
                     "  * on macOS the built-in `say` is used automatically\n"
                     "  * pip install ttspico (+ PICO_LANG_DIR) on Linux\n"
                     "  * or build only the teaser: python3 dev/video/make.py --only teaser")


def synth(kind, script, say_voice=None, rate=None):
    clips = []
    for s in script:
        if kind == "human": a, sr = decode(human_file(s["id"]))
        elif kind == "say":
            txt = s.get("text_say") or (s["text"] if film_lang.LANG == "pt" else s["caption"].replace("PolyglotR", "Polyglot R").replace(" — ", ", "))
            a, sr = say(txt, say_voice, rate)
        elif kind == "kokoro":
            import kokoro_tts
            ipa = s.get("ipa")
            for k, v in (FL.get("ipa_subs") or {}).items(): ipa = ipa.replace(k, v) if ipa else ipa
            a, ps = kokoro_tts.synth(s.get("text") or s["caption"], FL["g2p"], say_voice, speed=rate, ipa=ipa)
            a, sr = a.astype(np.float64), kokoro_tts.SR
            s["phonemes"] = ps
        else: a, sr = pico(s["text"], rate=rate)
        a = trim(a, sr)
        a = polish(a, sr, synthetic=(kind in ("pico", "kokoro")), kind=kind)
        a *= 10 ** ((-19 - rms_db(a)) / 20)                       # consistent speech level
        clips.append(np.clip(a, -0.98, 0.98))
    return clips


def layout(script, clips):
    t = START; timing = []
    for s, a in zip(script, clips):
        d = len(a) / SR
        timing.append({"id": s["id"], "start": round(t, 3), "end": round(t + d, 3), "caption": s["caption"]})
        t += d + GAPS.get(s["id"], 0.45)
    return timing


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", default=os.environ.get("PG_VOICE", "auto"), choices=["auto", "human", "kokoro", "say", "pico"])
    ap.add_argument("--say-voice", default=os.environ.get("PG_SAY_VOICE"))
    ap.add_argument("--kokoro-voice", default=os.environ.get("PG_KOKORO_VOICE", FL["voice"]))
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    script = json.load(open(SCRIPT, encoding="utf-8"))
    kind = choose_voice(args.voice)
    label, say_voice = kind, None
    if kind == "say":
        say_voice = pick_say_voice(args.say_voice)
        if not say_voice: raise SystemExit("No English voice installed for `say` (System Settings > Accessibility > Spoken Content)")
        rate = 178
        label = "macOS say: %s (synthetic)" % say_voice
    elif kind == "kokoro":
        say_voice, rate = args.kokoro_voice, FL["speed"]
        label = "Kokoro-82M %s, %s (synthetic, offline)" % (say_voice, FL["label"])
    elif kind == "pico":
        rate = 106; label = "SVOX Pico en-GB (synthetic, offline)"
    else:
        rate = None; label = "human"
    while True:
        clips = synth(kind, script, say_voice, rate)
        timing = layout(script, clips)
        if timing[-1]["end"] <= MAX_END or kind == "human" or rate >= {"say": 230, "pico": 130, "kokoro": 1.25}[kind]: break
        if kind == "kokoro":      # duration scales with 1/speed: aim straight at the end time (a little margin)
            speech = sum(len(c) for c in clips) / SR
            rate = min(1.25, round(rate * speech / (speech - (timing[-1]["end"] - MAX_END)) * 1.01, 3))
        else: rate = int(rate * 1.06) + 1
        print("  voice-over ends at %.1fs, speeding up to rate %s" % (timing[-1]["end"], rate))
    if timing[-1]["end"] > MAX_END:
        print("WARNING: voice-over ends at %.1fs (the end card expects <= %.0fs). Trim the script or speak faster." % (timing[-1]["end"], MAX_END))
    for s, a in zip(script, clips):
        w = wave.open(os.path.join(OUT, s["id"] + ".wav"), "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((a * 32767).astype(np.int16).tobytes()); w.close()
    json.dump({"voice": label, "lang": film_lang.LANG, "segments": timing, "end": timing[-1]["end"]}, open(os.path.join(OUT, "timing.json"), "w"), indent=1, ensure_ascii=False)
    if kind == "kokoro":
        json.dump([{"id": x["id"], "phonemes": x.get("phonemes", "")} for x in script], open(os.path.join(OUT, "phonemes.json"), "w"), indent=1, ensure_ascii=False)
    print("VO:", label, "ends at %.2fs" % timing[-1]["end"])
    for x in timing: print("  %-4s %6.2f-%6.2f  %s" % (x["id"], x["start"], x["end"], x["caption"][:60]))


if __name__ == "__main__":
    main()
