"""Build both PolyglotR films end to end (pipeline adapted from QuantSkill's dev/video).

    python3 dev/video/make.py doctor             # check the tools first
    python3 dev/video/make.py                    # everything (reuses recorded footage if present)
    python3 dev/video/make.py --only teaser      # just the teaser (no voice-over needed)
    python3 dev/video/make.py --voice pico       # force a voice: auto | human | say | pico
    python3 dev/video/make.py --reshoot          # record the app footage again
    python3 dev/video/make.py mux                # only re-mix audio, captions and posters
    python3 dev/video/make.py --lang pt          # the Brazilian Portuguese films (--lang he: Hebrew)

Outputs (media/), with _pt-BR or _he before the extension for the other languages:
  PolyglotR_teaser_30s.mp4            30 s, music only
  PolyglotR_demo_60s.mp4              60 s, voice-over + music
  PolyglotR_demo_60s_captions.mp4     same, captions burned in (only with --captioned: players load the .srt)
  PolyglotR_demo_60s.srt              captions
  PolyglotR_demo_60s_script.txt       the voice-over script with its timing
  *_poster.jpg                        poster frames
"""
import argparse, importlib, json, os, shutil, subprocess, sys, wave

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
# the film language must be known before film_lang is imported (here and in every step run below)
for _i, _a in enumerate(sys.argv):
    if _a == "--lang" and _i + 1 < len(sys.argv): os.environ["PG_FILM_LANG"] = sys.argv[_i + 1]
    elif _a.startswith("--lang="): os.environ["PG_FILM_LANG"] = _a.split("=", 1)[1]
import film_lang  # noqa: E402
FL = film_lang.C
BUILD = os.environ.setdefault("PG_VIDEO_BUILD", film_lang.build_dir())
N = film_lang.out_name
MEDIA = os.environ.get("PG_MEDIA_DIR", os.path.join(ROOT, "media"))
SR = 48000
PY = sys.executable
import numpy as np  # noqa: E402
import ff as FF  # noqa: E402


def doctor(need_voice=True):
    probs, notes = [], []
    need = ["dev/video/stage/stage.js", "dev/video/stage/common.js", "dev/video/stage/teaser.js", "dev/video/stage/demo.js", "dev/video/" + FL["script"],
            "inst/standalone/polyglotr.html", "dev/tests/e2e_common.py", "dev/tests/make_tone_wav.mjs"]
    gone = [f for f in need if not os.path.exists(os.path.join(ROOT, f))]
    if gone: probs.append("project files missing: " + ", ".join(gone))
    miss = film_lang.missing_words()
    if miss: probs.append("words on screen not translated for %s (film_lang.TEXT): %s" % (FL["label"], ", ".join(miss)))
    for mod, pkg in (("numpy", "numpy"), ("scipy", "scipy"), ("PIL", "pillow"), ("playwright", "playwright"), ("fontTools", "fonttools"), ("brotli", "brotli")):
        try: importlib.import_module(mod)
        except ImportError: probs.append("Python package '%s' missing: pip install %s" % (pkg, pkg))
    if not (os.environ.get("FFMPEG") or shutil.which("ffmpeg")): probs.append("ffmpeg missing")
    elif not FF.has_filter("ass"): notes.append("ffmpeg has no libass: the captioned film is skipped (the .srt is still written)")
    if not shutil.which("node"): probs.append("node missing (it writes the synthetic voice for the tone coach shot)")
    if need_voice:
        import vo
        try: notes.append("voice-over: %s" % vo.choose_voice(os.environ.get("PG_VOICE", "auto")))
        except SystemExit as e: probs.append(str(e))
    for n in notes: print("  note:", n)
    for p in probs: print("  MISSING:", p)
    print("doctor: %s" % ("all good" if not probs else "%d problem(s)" % len(probs)))
    return probs


def sh(*cmd):
    print("$", " ".join(cmd)); subprocess.run(cmd, check=True)


def read_wav(p):
    w = wave.open(p); ch = w.getnchannels()
    a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
    a = a.reshape(-1, ch).T
    return a if ch == 2 else np.vstack([a[0], a[0]])


def write_wav(p, x):
    w = wave.open(p, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(x, -1, 1).T * 32767).astype(np.int16).tobytes()); w.close()


def fmt_t(t):
    h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return "%02d:%02d:%02d,%03d" % (h, m, int(s), round((s - int(s)) * 1000))


def captions(timing):
    srt, ass = [], []
    ass_t = lambda t: "%d:%02d:%05.2f" % (int(t // 3600), int(t % 3600 // 60), t % 60)
    for i, s in enumerate(timing["segments"], 1):
        a, b = s["start"] - 0.05, s["end"] + 0.25
        srt.append("%d\n%s --> %s\n%s\n" % (i, fmt_t(a), fmt_t(b), ("\u200f" if FL["dir"] == "rtl" else "") + s["caption"]))
        txt = s["caption"]
        if len(txt) > 62:
            words = txt.split(); best = None
            for k in range(1, len(words)):
                l1, l2 = " ".join(words[:k]), " ".join(words[k:]); d = abs(len(l1) - len(l2))
                if best is None or d < best[0]: best = (d, l1, l2)
            txt = best[1] + "\\N" + best[2]
        if FL["dir"] == "rtl": txt = "\u200f" + txt.replace("\\N", "\\N\u200f")     # right-to-left lines, even when they start with a Latin word
        ass.append("Dialogue: 0,%s,%s,Cap,,0,0,0,,%s" % (ass_t(a), ass_t(b), txt))
    head = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,%(font)s,40,&H00FFFFFF,&H00FFFFFF,&H64141414,&H64141414,0,0,0,0,100,100,0,0,3,14,0,2,200,200,46,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    # Encoding -1: libass finds each line's base direction (from the RLM above) instead of assuming left to right
    head = head.replace("%(font)s", CAPTION_FONT)
    if FL["dir"] == "rtl": head = head.replace(",200,200,46,1\n", ",200,200,46,-1\n")
    return "\n".join(srt), head + "\n".join(ass) + "\n"


CAPTION_FONT = "PG Rubik SemiBold" if FL["dir"] == "rtl" else "Inter"


def ensure_font():
    if FL["dir"] == "rtl": return ensure_hebrew_font()
    p = os.path.join(BUILD, "fonts", "Inter-SemiBold.ttf")
    if os.path.exists(p): return os.path.dirname(p)
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    import io
    from fonts import inter_woff2
    data = inter_woff2()
    if not data: return None
    os.makedirs(os.path.dirname(p), exist_ok=True)
    f = TTFont(io.BytesIO(data)); f.flavor = None
    instancer.instantiateVariableFont(f, {"wght": 600}).save(p)
    return os.path.dirname(p)


def ensure_hebrew_font():
    """Rubik SemiBold with Latin and Hebrew (the two subsets of stage/rubik-*.woff2.b64 merged) for Hebrew captions."""
    p = os.path.join(BUILD, "fonts", "PGRubik-SemiBold.ttf")
    if os.path.exists(p): return os.path.dirname(p)
    import base64, io, tempfile
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    from fontTools import merge
    os.makedirs(os.path.dirname(p), exist_ok=True)
    parts = []
    for sub in ("latin", "hebrew"):
        b64 = os.path.join(HERE, "stage", "rubik-%s.woff2.b64" % sub)
        if not os.path.exists(b64): return None
        f = TTFont(io.BytesIO(base64.b64decode("".join(open(b64).read().split())))); f.flavor = None
        tmp = os.path.join(BUILD, "fonts", "rubik-%s-600.ttf" % sub)
        instancer.instantiateVariableFont(f, {"wght": 600}).save(tmp); parts.append(tmp)
    font = merge.Merger().merge(parts)
    for n in font["name"].names:
        if n.nameID in (1, 4, 16): n.string = CAPTION_FONT
        elif n.nameID == 6: n.string = CAPTION_FONT.replace(" ", "")
        elif n.nameID in (2, 17): n.string = "Regular"
    font.save(p)
    return os.path.dirname(p)


def poster(name, t):
    sh(FF.ffmpeg(), "-y", "-loglevel", "error", "-ss", str(t), "-i", os.path.join(MEDIA, name + ".mp4"), "-frames:v", "1", "-q:v", "3", os.path.join(MEDIA, name + "_poster.jpg"))


def mux_teaser(R, A):
    sh(FF.ffmpeg(), "-y", "-loglevel", "error", "-i", os.path.join(R, "teaser_video.mp4"), "-i", os.path.join(A, "teaser_music.wav"),
       "-filter_complex", "[1:a]loudnorm=I=-14:TP=-1.0:LRA=9[a]", "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
       "-t", "30", "-movflags", "+faststart", os.path.join(MEDIA, N("PolyglotR_teaser_30s") + ".mp4"))
    poster(N("PolyglotR_teaser_30s"), 27.5)


def mux_demo(R, A, captioned=False):
    timing = json.load(open(os.path.join(BUILD, "vo", "timing.json")))
    music = read_wav(os.path.join(A, "demo_music.wav"))
    n = int(60 * SR); mus = np.zeros((2, n)); mus[:, :min(n, music.shape[1])] = music[:, :n]
    seg = {s["id"]: s for s in timing["segments"]}
    rms = lambda a: np.sqrt(np.mean(a ** 2)) + 1e-12
    vo_db = -19.0                                   # vo.py normalises speech to -19 dBFS RMS
    bed = [mus[:, int(s["start"] * SR):int(s["end"] * SR)] for s in timing["segments"] if s["start"] >= seg["s3"]["start"]]
    bed_db = 20 * np.log10(np.median([rms(x) for x in bed]))
    g = 10 ** ((vo_db - 17 - bed_db) / 20)
    t = np.arange(n) / SR
    lift_db = np.where(t < seg["s3"]["start"], 5.0, 0.0) + 9.0 * np.clip((t - (seg["s10"]["end"] + 0.15)) / 0.8, 0, 1)
    from scipy.signal import fftconvolve
    k = int(0.25 * SR); win = np.hanning(2 * k); win /= win.sum()
    lift_db = fftconvolve(np.pad(lift_db, k, mode="edge"), win, mode="same")[k:-k]
    mix = mus * g * 10 ** (lift_db / 20)
    for s in timing["segments"]:
        w = wave.open(os.path.join(BUILD, "vo", s["id"] + ".wav")); v = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
        i = int(s["start"] * SR); v = v[: n - i]
        mix[0, i:i + len(v)] += v; mix[1, i:i + len(v)] += v
    mix /= max(1.0, np.max(np.abs(mix)) / 0.95)
    write_wav(os.path.join(A, "demo_mix.wav"), mix)
    out = os.path.join(MEDIA, N("PolyglotR_demo_60s") + ".mp4")
    sh(FF.ffmpeg(), "-y", "-loglevel", "error", "-i", os.path.join(R, "demo_video.mp4"), "-i", os.path.join(A, "demo_mix.wav"),
       "-filter_complex", "[1:a]loudnorm=I=-16:TP=-1.0:LRA=11[a]", "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
       "-t", "60", "-movflags", "+faststart", out)
    srt, ass = captions(timing)
    open(os.path.join(MEDIA, N("PolyglotR_demo_60s") + ".srt"), "w", encoding="utf-8").write(srt)
    ass_p = os.path.join(BUILD, "demo.ass"); open(ass_p, "w", encoding="utf-8").write(ass)
    if captioned and FF.has_filter("ass"):
        fonts = ensure_font()
        esc = lambda p: "'" + p + "'"
        vf = "ass=filename=%s" % esc(ass_p) + (":fontsdir=%s" % esc(fonts) if fonts else "")
        sh(*([FF.ffmpeg(), "-y", "-loglevel", "error", "-i", out, "-vf", vf] + FF.h264(24) + ["-c:a", "copy", "-movflags", "+faststart", os.path.join(MEDIA, N("PolyglotR_demo_60s") + "_captions.mp4")]))
    poster(N("PolyglotR_demo_60s"), 57.0)
    with open(os.path.join(MEDIA, N("PolyglotR_demo_60s") + "_script.txt"), "w", encoding="utf-8") as f:
        f.write("PolyglotR demo film, %s: voice-over script (%s)\n\n" % (FL["label"], timing["voice"]))
        for s in timing["segments"]: f.write("[%05.2f-%05.2f]  %s\n" % (s["start"], s["end"], s["caption"]))


def main():
    ap = argparse.ArgumentParser(description="Build the PolyglotR films")
    ap.add_argument("step", nargs="?", choices=["all", "doctor", "mux"], default="all")
    ap.add_argument("--only", choices=["teaser", "demo"])
    ap.add_argument("--voice", choices=["auto", "human", "kokoro", "say", "pico"], default=os.environ.get("PG_VOICE", "auto"))
    ap.add_argument("--lang", choices=sorted(film_lang.CONF), default=film_lang.LANG, help="film language (read before anything else)")
    ap.add_argument("--say-voice", default=os.environ.get("PG_SAY_VOICE"))
    ap.add_argument("--reshoot", action="store_true")
    ap.add_argument("--captioned", action="store_true", help="also write a copy of the demo with burned-in captions")
    ap.add_argument("--chunks", type=int, default=4)
    a = ap.parse_args()
    os.environ["PG_VOICE"] = a.voice
    which = [a.only] if a.only else ["teaser", "demo"]
    print("film language: %s · build folder: %s" % (FL["label"], BUILD))
    if a.step == "doctor": sys.exit(1 if doctor("demo" in which) else 0)
    if a.step == "all":
        if doctor("demo" in which): sys.exit("\nFix the problems above, then run again.")
        if "demo" in which:
            sh(PY, os.path.join(HERE, "vo.py"), "--voice", a.voice, *(["--say-voice", a.say_voice] if a.say_voice else []))
        import shots
        todo = ["state"] + list(shots.GROUPS) if a.reshoot else shots.missing_groups()
        if todo: sh(PY, os.path.join(HERE, "shots.py"), *todo)
        else: print("reusing recorded footage in", os.path.join(BUILD, "shots"), "(--reshoot to record again)")
        for w in which: sh(PY, os.path.join(HERE, "render.py"), w, "--chunks", str(a.chunks))
        for w in which: sh(PY, os.path.join(HERE, "music.py"), w)
    os.makedirs(MEDIA, exist_ok=True)
    R = os.path.join(BUILD, "render"); A = os.path.join(BUILD, "audio")
    if "teaser" in which: mux_teaser(R, A)
    if "demo" in which: mux_demo(R, A, a.captioned)
    print("\ndone: films are in", MEDIA)


if __name__ == "__main__":
    main()
