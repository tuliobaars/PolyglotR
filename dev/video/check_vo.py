"""Intelligibility check of a voice-over: transcribe each clip with Whisper and compare with the script.

    pip install faster-whisper
    PG_FILM_LANG=he python3 dev/video/check_vo.py [--model base|small|/path/to/ctranslate2-model]

Reads $PG_VIDEO_BUILD/vo/<id>.wav (written by vo.py) and prints, per sentence, the share of the
script's words found in the transcript (in order), then the total. A rough, automatic ear: small
Whisper models are weak in some languages (Hebrew) and count homophone spellings as misses, so
a low score says "listen to this one", not "this is wrong". Nothing in the films depends on it.
"""
import argparse, difflib, json, os, re, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import film_lang  # noqa: E402

WHISPER_LANG = {"en": "en", "pt": "pt", "he": "he"}


def load16k(path):
    from scipy.signal import resample_poly
    from math import gcd
    w = wave.open(path); sr = w.getframerate(); ch = w.getnchannels()
    a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    if ch > 1: a = a.reshape(-1, ch).mean(1)
    g = gcd(sr, 16000)
    return resample_poly(a, 16000 // g, sr // g).astype(np.float32)


def words(t):
    return re.sub(r"[^\w\s]", " ", t.lower()).split()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=os.environ.get("PG_WHISPER_MODEL", "base"))
    a = ap.parse_args()
    from faster_whisper import WhisperModel
    m = WhisperModel(a.model, device="cpu", compute_type="int8")
    build = film_lang.build_dir()
    script = json.load(open(os.path.join(HERE, film_lang.C["script"]), encoding="utf-8"))
    tot = hit = 0
    for s in script:
        segs, _ = m.transcribe(load16k(os.path.join(build, "vo", s["id"] + ".wav")), language=WHISPER_LANG[film_lang.LANG], beam_size=5)
        heard = " ".join(x.text.strip() for x in segs)
        ref, hyp = words(s["caption"]), words(heard)
        n = sum(b.size for b in difflib.SequenceMatcher(None, ref, hyp).get_matching_blocks())
        tot += len(ref); hit += n
        print("%-4s %3.0f%%  %s" % (s["id"], 100 * n / max(1, len(ref)), heard), flush=True)
    print("%s: %.0f%% of the script's words heard" % (film_lang.C["label"], 100 * hit / max(1, tot)))


if __name__ == "__main__":
    main()
