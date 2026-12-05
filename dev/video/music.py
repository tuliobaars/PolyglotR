"""Original music + sound design for the promo videos, synthesised with numpy.

    python3 dev/video/music.py teaser|launch

No samples or third-party loops: every sound (kick, clap, hats, bass, plucks,
pads, felt piano, risers, impacts, whooshes) is generated here, so the tracks
are free to use. Writes $PG_VIDEO_BUILD/audio/<name>_music.wav (48 kHz stereo).
"""
import json, os, sys, wave
import numpy as np
from scipy import signal

SR = 48000
import film_lang  # noqa: E402
BUILD = film_lang.build_dir()
OUT = os.path.join(BUILD, "audio")
RNG = np.random.default_rng(2026)


def n2f(n):  # midi -> Hz
    return 440.0 * 2 ** ((n - 69) / 12)


def env_adsr(n, a, d, s, r, sr=SR, hold=None):
    a, d, r = int(a * sr), int(d * sr), int(r * sr)
    hold = n - a - d - r if hold is None else int(hold * sr)
    hold = max(0, hold)
    e = np.concatenate([np.linspace(0, 1, max(1, a), endpoint=False), np.linspace(1, s, max(1, d), endpoint=False), np.full(hold, s), np.linspace(s, 0, max(1, r))])
    return np.pad(e, (0, max(0, n - len(e))))[:n]


def saw(f, n, phase=0.0, sr=SR):
    """band-limited sawtooth by additive synthesis"""
    t = np.arange(n) / sr
    k = int(min(60, (sr / 2 - 200) / max(f, 1)))
    out = np.zeros(n)
    for h in range(1, k + 1):
        out += np.sin(2 * np.pi * h * f * t + phase * h) / h
    return out * (2 / np.pi)


def lp(x, fc, order=2):
    return signal.sosfilt(signal.butter(order, min(fc, SR / 2 - 100), "lp", fs=SR, output="sos"), x)


def hp(x, fc, order=2):
    return signal.sosfilt(signal.butter(order, fc, "hp", fs=SR, output="sos"), x)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, min(hi, SR / 2 - 100)], "bp", fs=SR, output="sos"), x)


def sweep_lp(x, f0, f1, curve=2.0, blocks=64):
    """time-varying low-pass (block-wise, crossfaded)"""
    n = len(x); out = np.zeros(n); B = n // blocks + 1
    zi = None; sos_prev = None
    for i in range(blocks):
        a, b = i * B, min(n, (i + 1) * B)
        if a >= n: break
        p = (i / max(1, blocks - 1)) ** curve
        fc = f0 * (f1 / f0) ** p
        sos = signal.butter(2, min(fc, SR / 2 - 200), "lp", fs=SR, output="sos")
        if zi is None: zi = signal.sosfilt_zi(sos) * x[a]
        out[a:b], zi = signal.sosfilt(sos, x[a:b], zi=zi)
    return out


class Track:
    def __init__(self, dur):
        self.n = int(dur * SR) + SR * 3
        self.bus = {k: np.zeros((2, self.n)) for k in ("drums", "bass", "music", "fx", "verb")}

    def put(self, bus, x, t, pan=0.0, gain=1.0, send=0.0):
        i = int(round(t * SR))
        if i >= self.n: return
        x = x[: self.n - i]
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        self.bus[bus][0, i:i + len(x)] += x * gain * l * 1.414
        self.bus[bus][1, i:i + len(x)] += x * gain * r * 1.414
        if send:
            self.bus["verb"][0, i:i + len(x)] += x * gain * send * l
            self.bus["verb"][1, i:i + len(x)] += x * gain * send * r


# ------------------------------------------------------------------ instruments
def kick(punch=1.0):
    n = int(0.55 * SR); t = np.arange(n) / SR
    f = 46 + 120 * np.exp(-t * 38) + 30 * np.exp(-t * 200)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t * 6.5)
    click = hp(RNG.standard_normal(n), 2500) * np.exp(-t * 300) * 0.25
    return np.tanh((body + click * punch) * 1.6) * 0.9


def clap():
    n = int(0.45 * SR); t = np.arange(n) / SR
    nz = RNG.standard_normal(n)
    e = np.zeros(n)
    for k, d in enumerate([0, 0.011, 0.022]):
        i = int(d * SR); e[i:] += np.exp(-(t[: n - i]) * 95) * (0.8 if k < 2 else 1.0)
    e += np.exp(-t * 16) * 0.35
    return bp(nz * e, 900, 4200) * 1.4


def hat(open_=False):
    n = int((0.28 if open_ else 0.06) * SR); t = np.arange(n) / SR
    x = hp(RNG.standard_normal(n), 7500, 4) * np.exp(-t * (14 if open_ else 80))
    return x * 0.6


def snare():
    n = int(0.3 * SR); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.6
    nz = bp(RNG.standard_normal(n), 1500, 9000) * np.exp(-t * 22)
    return (body + nz) * 0.8


def sub(note, dur, glide_from=None):
    n = int(dur * SR); t = np.arange(n) / SR
    f = np.full(n, n2f(note))
    if glide_from is not None: f = n2f(note) + (n2f(glide_from) - n2f(note)) * np.exp(-t * 30)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.18 * np.sin(2 * ph)
    return np.tanh(1.4 * x) * env_adsr(n, 0.004, 0.08, 0.85, 0.05)


def pluck(note, dur=0.35, bright=5000, detune=0.08):
    n = int(dur * SR); t = np.arange(n) / SR
    f = n2f(note)
    x = saw(f * (1 + detune / 100), n) + saw(f * (1 - detune / 100), n, 1.3) * 0.8 + np.sin(2 * np.pi * f * t) * 0.4
    cut = 400 + bright * np.exp(-t * 14)
    # approximate time-varying filter: mix of bright and dark versions
    w = np.exp(-t * 14)
    x = lp(x, bright) * w + lp(x, 700) * (1 - w)
    return x * env_adsr(n, 0.002, 0.18, 0.25, 0.12) * 0.35


def pad_chord(notes, dur, cutoff=2200, attack=0.6, release=0.9, voices=3):
    n = int(dur * SR); out = np.zeros(n)
    for k, m in enumerate(notes):
        f = n2f(m)
        for v in range(voices):
            d = (v - (voices - 1) / 2) * 0.11
            out += saw(f * 2 ** (d / 12), n, phase=RNG.uniform(0, 6.28))
    out = lp(out / (len(notes) * voices), cutoff, 2)
    return out * env_adsr(n, attack, 0.4, 0.85, release)


def felt_piano(note, dur=2.5, vel=0.8):
    n = int(dur * SR); t = np.arange(n) / SR; f = n2f(note)
    x = np.zeros(n)
    for h, (amp, dec) in enumerate([(1, 2.2), (0.45, 3.2), (0.22, 4.5), (0.12, 6), (0.07, 8), (0.04, 10)], start=1):
        inh = h * (1 + 0.0004 * h * h)
        x += amp * np.sin(2 * np.pi * f * inh * t + RNG.uniform(0, 1)) * np.exp(-t * dec * (0.7 + 0.3 * vel))
    att = np.minimum(1, t / 0.006)
    hammer = lp(RNG.standard_normal(n), 2500) * np.exp(-t * 120) * 0.05
    return lp((x * att + hammer) * vel, 2800 + 1800 * vel) * 0.3


def riser(dur, f0=300, f1=9000):
    n = int(dur * SR); t = np.arange(n) / SR
    nz = RNG.standard_normal(n)
    x = sweep_lp(hp(nz, 200), f0, f1, curve=1.6) * (t / dur) ** 2.2
    tone_f = 220 * 2 ** (2.5 * (t / dur) ** 1.5)
    tone = np.sin(2 * np.pi * np.cumsum(tone_f) / SR) * (t / dur) ** 2.5 * 0.15
    return (x * 0.5 + tone)


def impact(size=1.0):
    n = int(2.6 * SR); t = np.arange(n) / SR
    boom = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-t * 9)) / SR) * np.exp(-t * 2.2)
    nz = lp(RNG.standard_normal(n), 3000) * np.exp(-t * 7) * 0.5
    return np.tanh((boom + nz) * 1.5 * size) * 0.9


def whoosh(dur=0.5, up=True):
    n = int(dur * SR); t = np.arange(n) / SR
    nz = RNG.standard_normal(n)
    e = np.sin(np.pi * t / dur) ** 2
    f0, f1 = (500, 6000) if up else (6000, 500)
    x = sweep_lp(hp(nz, 300), f0, f1, curve=1.0, blocks=32)
    return x * e * 0.35


def tick():
    n = int(0.05 * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 120) * 0.3


def ui_click():
    n = int(0.04 * SR); t = np.arange(n) / SR
    blip = np.sin(2 * np.pi * 1750 * t) * np.exp(-t * 260)
    nz = bp(RNG.standard_normal(n), 2000, 7000) * np.exp(-t * 400) * 0.5
    return (blip + nz) * 0.5


def click_times(name):
    """on-screen times of the cursor clicks in the recorded footage (from the edit's cut list + shot markers)"""
    import glob
    cp = os.path.join(BUILD, "render", name + "_clips.json")
    if not os.path.exists(cp): return []
    clips = json.load(open(cp)); out = []
    for c in clips:
        mp = os.path.join(BUILD, "shots", c["shot"], "markers.json")
        if not os.path.exists(mp): continue
        for k, f in json.load(open(mp)).items():
            if k in ("s0", "s1", "s2", "radar", "cards", "badges", "reveal", "type", "sweep", "plan_scroll", "drop", "scatter", "heatmap"): continue
            src = f / 30.0
            t = c["t0"] + (src - c["from"]) / c["speed"]
            if c["t0"] + 0.05 <= t < c["t1"] - 0.02: out.append(round(t, 3))
    return sorted(set(out))


def reverb_ir(t60=2.2, pre=0.02):
    n = int(t60 * SR); t = np.arange(n) / SR
    irs = []
    for ch in range(2):
        nz = RNG.standard_normal(n) * np.exp(-6.9 * t / t60)
        nz = lp(nz, 6000) ; nz[: int(pre * SR)] = 0
        irs.append(nz / np.sqrt((nz ** 2).sum()))
    return irs


def sidechain_env(n, kicks, depth=0.6, rel=0.22):
    g = np.ones(n)
    for k in kicks:
        i = int(k * SR); m = int(rel * SR)
        if i >= n: continue
        seg = 1 - depth * (1 - (np.arange(min(m, n - i)) / m)) ** 2
        g[i:i + len(seg)] = np.minimum(g[i:i + len(seg)], seg)
    return g


def mixdown(tr, kicks, duck=None, sc_depth=0.55, master=0.9):
    ir = reverb_ir()
    verb = np.stack([signal.fftconvolve(tr.bus["verb"][c], ir[c])[: tr.n] for c in range(2)])
    g = sidechain_env(tr.n, kicks, sc_depth)
    mix = tr.bus["drums"] + tr.bus["fx"] + (tr.bus["bass"] + tr.bus["music"] + verb * 0.5) * g
    if duck is not None: mix = mix * duck
    mix = hp(mix, 28)
    peak = np.max(np.abs(mix)) + 1e-9
    mix = np.tanh(mix / peak * 1.25) / np.tanh(1.25) * master
    return mix


def write(path, x):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    x = np.clip(x, -1, 1)
    w = wave.open(path, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((x.T * 32767).astype(np.int16).tobytes()); w.close()


# ------------------------------------------------------------------ songs
# progression (B minor / D major): Bm9 - Gmaj7 - D(add9) - A(sus)
PROG = [
    (47, [59, 62, 66, 69, 73]),   # Bm9:   B D F# A C#
    (43, [59, 62, 66, 67, 71]),   # Gmaj7: G B D F#
    (38, [57, 62, 64, 66, 69]),   # D add9
    (45, [57, 61, 64, 66, 69]),   # A6/9-ish
]
ARP = [0, 2, 4, 1, 3, 2, 4, 3]   # index into chord tones, 16ths


def teaser(dur=30.0, bpm=120.0):
    """30 s: intro 0-4 (filtered), drop at 4, break 18-20, lift 20-26, final hit at 26."""
    b = 60 / bpm; bar = 4 * b
    tr = Track(dur)
    kicks = []
    for i in range(int(dur / b)):
        t = i * b
        if 4 <= t < 18 or 20 <= t < 26:
            tr.put("drums", kick(), t, gain=0.95); kicks.append(t)
            if i % 2 == 1: tr.put("drums", clap(), t, gain=0.5, pan=0.05, send=0.25)
        if (4 <= t < 26) and not (18 <= t < 20):
            for k in range(4):
                tt = t + k * b / 4
                tr.put("drums", hat(open_=(k == 2)), tt, gain=(0.22 if k == 2 else 0.16) * (1.15 if k % 2 else 0.9), pan=0.25 if k % 2 else -0.2)
    # intro: ticking 8ths, building
    for i in range(8):
        tr.put("fx", tick(), i * b, gain=0.25 + i * 0.05, pan=-0.3 if i % 2 else 0.3)
    # break 18-20: half-time kick + snare
    for t in (18.0, 19.0):
        tr.put("drums", kick(0.6), t, gain=0.8); kicks.append(t)
    tr.put("drums", snare(), 19.5, gain=0.35, send=0.4)
    # snare roll into 26
    for i in range(16):
        t = 24 + i * b / 4
        tr.put("drums", snare(), t, gain=0.1 + 0.3 * i / 16, pan=(i % 2 - .5) * .3)
    # harmony
    nb = int(dur / bar) + 1
    for k in range(nb):
        t0 = k * bar
        root, ch = PROG[k % 4]
        if t0 >= 26: break
        cut = 900 if t0 < 4 else (1600 if 18 <= t0 < 20 else 3200)
        tr.put("music", pad_chord(ch[:4], bar + 0.3, cutoff=cut, attack=0.25 if t0 >= 4 else 1.0, release=0.4), t0, gain=0.22, send=0.35)
        # bass: 8ths on root, off-beat pumping
        if 4 <= t0 < 26 and not (18 <= t0 < 20):
            for j in range(8):
                tt = t0 + j * b / 2
                note = root - 12 + (12 if j in (3, 7) else 0)
                tr.put("bass", sub(note, b / 2 * 0.9), tt, gain=0.42)
        # plucked arp 16ths
        if t0 >= 2:
            for j in range(16):
                tt = t0 + j * b / 4
                if tt >= 26: break
                m = ch[ARP[j % 8] % len(ch)] + (12 if j % 8 in (4, 5) else 0)
                gain = 0.2 if t0 < 4 else 0.26
                tr.put("music", pluck(m, 0.3, bright=2500 if t0 < 4 else 6000), tt, gain=gain, pan=(0.35 if j % 2 else -0.35), send=0.25)
    # fx
    tr.put("fx", riser(3.5), 0.5, gain=0.32)
    tr.put("fx", impact(1.0), 4.0, gain=0.7, send=0.3)
    tr.put("fx", impact(0.8), 18.0, gain=0.5, send=0.35)
    tr.put("fx", riser(1.8, 600, 7000), 18.2, gain=0.25)
    tr.put("fx", riser(2.0, 500, 9000), 24.0, gain=0.38)
    tr.put("fx", impact(1.2), 26.0, gain=0.85, send=0.5)
    for t in (7.5, 9.5, 14.0, 22.0):
        tr.put("fx", whoosh(0.45), t - 0.3, gain=0.4, pan=0.2)
    # final chord: big, long tail
    root, ch = PROG[2]
    tr.put("music", pad_chord(ch + [ch[0] + 12], 4.0, cutoff=4200, attack=0.02, release=2.5), 26.0, gain=0.3, send=0.6)
    tr.put("bass", sub(root - 12, 2.5), 26.0, gain=0.5)
    for j, m in enumerate([ch[0] + 12, ch[2] + 12, ch[4] + 12, ch[0] + 24]):
        tr.put("music", felt_piano(m, 3.5, 0.9), 26.0 + j * b / 2, gain=0.55, send=0.5, pan=(j - 1.5) * 0.2)
    for t in click_times("teaser"):
        tr.put("fx", ui_click(), t, gain=0.35, pan=0.1)
    mix = mixdown(tr, kicks)
    n = int(dur * SR)
    mix = mix[:, :n]
    fade = np.ones(n); f = int(1.2 * SR); fade[-f:] = np.linspace(1, 0, f) ** 2
    return mix * fade


def demo(timing, dur=60.0, bpm=96.0):
    """60 s bed under the voice-over: felt piano + pad, pulse from ~9.7 s, lift at the end."""
    b = 60 / bpm; bar = 4 * b
    tr = Track(dur)
    segs = {s["id"]: s for s in timing["segments"]}
    t_beat_in = segs["s3"]["start"] - 0.05          # "PolyglotR measures instead."
    t_end = segs["s10"]["start"]                    # logo
    kicks = []
    nb = int(dur / bar) + 1
    for k in range(nb):
        t0 = k * bar
        if t0 >= t_end - 0.2: break
        root, ch = PROG[k % 4]
        tr.put("music", pad_chord(ch[:4], bar + 0.6, cutoff=1500 if t0 < t_beat_in else 2400, attack=0.9, release=1.0, voices=2), t0, gain=0.16, send=0.4)
        for j in range(8):                           # gentle 8th-note piano
            tt = t0 + j * b / 2
            if tt >= t_end - 0.1: break
            m = ch[[0, 2, 4, 2, 1, 3, 4, 3][j] % len(ch)]
            tr.put("music", felt_piano(m, 1.8, 0.55 + 0.15 * (j % 4 == 0)), tt, gain=0.42, send=0.45, pan=(-0.25 if j % 2 else 0.25))
        if t0 + bar > t_beat_in:
            for j in range(4):
                tt = t0 + j * b
                if tt < t_beat_in or tt >= t_end - 0.1: continue
                tr.put("drums", kick(0.3), tt, gain=0.3); kicks.append(tt)
                for q in range(2):
                    tr.put("drums", hat(), tt + q * b / 2 + b / 4, gain=0.07, pan=0.3)
                if j % 2 == 1: tr.put("drums", clap(), tt, gain=0.1, send=0.3)
            for j in range(4):
                tt = t0 + j * b
                if tt < t_beat_in or tt >= t_end - 0.1: continue
                tr.put("bass", sub(root - 12, b * 0.9), tt, gain=0.2)
    tr.put("fx", riser(2.2, 400, 6000), t_end - 2.2, gain=0.22)
    tr.put("fx", impact(0.7), t_end, gain=0.5, send=0.5)
    root, ch = PROG[2]
    tr.put("music", pad_chord(ch + [ch[0] + 12], dur - t_end, cutoff=3500, attack=0.05, release=3.0), t_end, gain=0.42, send=0.6)
    for j, m in enumerate([ch[0] + 12, ch[2] + 12, ch[4] + 12, ch[0] + 24]):
        tr.put("music", felt_piano(m, 4.5, 0.85), t_end + j * 0.22, gain=0.8, send=0.6, pan=(j - 1.5) * 0.2)
    for t in click_times("demo"):
        tr.put("fx", ui_click(), t, gain=0.28, pan=0.1)
    # duck the music under the voice (smooth, -9 dB)
    n = tr.n
    duck = np.ones(n)
    for s in timing["segments"]:
        a, z = int((s["start"] - 0.15) * SR), int((s["end"] + 0.25) * SR)
        duck[max(0, a):min(n, z)] = 10 ** (-12 / 20)
    k = int(0.18 * SR); win = np.hanning(2 * k); win /= win.sum()
    duck = signal.fftconvolve(duck, win, mode="same")
    mix = mixdown(tr, kicks, duck=duck, sc_depth=0.3, master=0.8)
    nn = int(dur * SR); mix = mix[:, :nn]
    fade = np.ones(nn); f = int(2.0 * SR); fade[-f:] = np.linspace(1, 0, f) ** 2
    return mix * fade


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "teaser"
    if which == "teaser":
        write(os.path.join(OUT, "teaser_music.wav"), teaser())
    else:
        timing = json.load(open(os.path.join(BUILD, "vo", "timing.json")))
        write(os.path.join(OUT, "demo_music.wav"), demo(timing))
    print("ok", which)
