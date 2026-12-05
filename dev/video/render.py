"""Render a PolyglotR promo timeline (stage/<name>.js) to video frames with Chromium.

    python3 dev/video/render.py teaser [--chunks 3] [--preview 0.5] [--t0 S --t1 S]

The stage page is a pure function of time: for every output frame we call
Stage.render(t), wait for images/fonts, and screenshot. Frames are piped to
ffmpeg (H.264, 1920x1080, 30 fps). --preview N writes one PNG every N seconds
instead (fast visual check).
"""
import argparse, base64, glob, json, os, shutil, subprocess, sys, time
from concurrent.futures import ProcessPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ff as FF  # noqa: E402
import film_lang  # noqa: E402
BUILD = film_lang.build_dir()
FPS = 30


def prepare(name):
    run = os.path.join(BUILD, "stage_run")
    os.makedirs(run, exist_ok=True)
    for f in ("stage.css", "stage.js", "common.js", name + ".js"):
        shutil.copy(os.path.join(HERE, "stage", f), os.path.join(run, f))
    from fonts import inter_woff2
    font = inter_woff2()
    if font: open(os.path.join(run, "inter.woff2"), "wb").write(font)
    else: print("  note: Inter font not found (dev/video/stage/inter.woff2.b64); using system fonts")
    from fonts import rubik_hebrew_woff2
    he = rubik_hebrew_woff2()
    if he: open(os.path.join(run, "rubik-hebrew.woff2"), "wb").write(he)
    shots = os.path.join(BUILD, "shots")
    link = os.path.join(run, "shots")
    if not os.path.exists(link): os.symlink(shots, link)
    counts, marks = {}, {}
    for d in sorted(glob.glob(os.path.join(shots, "*"))):
        if not os.path.isdir(d): continue
        k = os.path.basename(d)
        counts[k] = len(glob.glob(os.path.join(d, "f*.jpg")))
        mp = os.path.join(d, "markers.json")
        marks[k] = json.load(open(mp)) if os.path.exists(mp) else {}
    pdf_pages = sorted(glob.glob(os.path.join(shots, "pdf", "page-*.png")), key=lambda p: int(p.rsplit("-", 1)[1].split(".")[0]))
    data = {"L10N": film_lang.l10n(), "SHOTS": counts, "MARKS": marks, "PDF": ["shots/pdf/" + os.path.basename(p) for p in pdf_pages]}
    vt = os.path.join(BUILD, "vo", "timing.json")
    if os.path.exists(vt): data["VO"] = json.load(open(vt))
    extra = os.path.join(BUILD, "facts.json")
    if os.path.exists(extra): data["FACTS"] = json.load(open(extra))
    with open(os.path.join(run, "data.js"), "w") as f:
        for k, v in data.items(): f.write("window.%s = %s;\n" % (k, json.dumps(v)))
    html = """<!doctype html><html lang="%s"><head><meta charset="utf-8"><link rel="stylesheet" href="stage.css"></head>
<body><div id="stage"></div><script src="data.js"></script><script src="stage.js"></script><script src="common.js"></script><script src="%s.js"></script></body></html>""" % (film_lang.LANG, name)
    page = os.path.join(run, name + ".html")
    open(page, "w").write(html)
    return page


def _browser(pw):
    b = pw.chromium.launch(args=["--force-color-profile=srgb", "--font-render-hinting=none", "--hide-scrollbars", "--allow-file-access-from-files"])
    ctx = b.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    return b, ctx


def render_range(args):
    name, page, f0, f1, out, preview = args
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b, ctx = _browser(pw)
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        pg.goto("file://" + page); pg.evaluate("document.fonts.ready")
        cdp = ctx.new_cdp_session(pg)
        if preview:
            os.makedirs(out, exist_ok=True)
            for fi in range(f0, f1):
                pg.evaluate("t => Stage.render(t)", fi / FPS)
                d = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 88})
                open(os.path.join(out, "t%07.3f.jpg" % (fi / FPS)), "wb").write(base64.b64decode(d["data"]))
            b.close(); return errs
        ff = subprocess.Popen([FF.ffmpeg(), "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-"]
                              + FF.h264(24) + ["-r", str(FPS), out], stdin=subprocess.PIPE)
        t = time.time()
        for fi in range(f0, f1):
            pg.evaluate("t => Stage.render(t)", fi / FPS)
            d = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 95})
            ff.stdin.write(base64.b64decode(d["data"]))
            if (fi - f0) % 150 == 0: print("  frame", fi, "%.2fs/frame" % ((time.time() - t) / max(1, fi - f0)), flush=True)
        ff.stdin.close(); ff.wait()
        b.close()
        return errs


def preview_frames(name, times, out):
    page = prepare(name)
    from playwright.sync_api import sync_playwright
    os.makedirs(out, exist_ok=True)
    with sync_playwright() as pw:
        b, ctx = _browser(pw)
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("file://" + page); pg.evaluate("document.fonts.ready")
        cdp = ctx.new_cdp_session(pg)
        paths = []
        for t in times:
            pg.evaluate("t => Stage.render(t)", t)
            d = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 88})
            p = os.path.join(out, "t%07.3f.jpg" % t); open(p, "wb").write(base64.b64decode(d["data"])); paths.append(p)
        b.close()
    return paths, errs


def duration_of(name, page):
    """timeline length; also writes the cut list (used to place UI click sounds)"""
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b, ctx = _browser(pw); pg = ctx.new_page(); pg.goto("file://" + page)
        d = pg.evaluate("window.DURATION"); clips = pg.evaluate("Stage.clips"); b.close()
    os.makedirs(os.path.join(BUILD, "render"), exist_ok=True)
    json.dump(clips, open(os.path.join(BUILD, "render", name + "_clips.json"), "w"), indent=1)
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("name"); ap.add_argument("--chunks", type=int, default=3)
    ap.add_argument("--t0", type=float, default=0); ap.add_argument("--t1", type=float, default=None)
    ap.add_argument("--preview", type=float, default=0, help="seconds between preview stills")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    page = prepare(a.name)
    dur = a.t1 or duration_of(a.name, page)
    if a.preview:
        times = [a.t0 + i * a.preview for i in range(int((dur - a.t0) / a.preview) + 1)]
        paths, errs = preview_frames(a.name, times, a.out or os.path.join(BUILD, "preview", a.name))
        print(len(paths), "stills", "errors:", errs[:5]); return
    f0, f1 = int(round(a.t0 * FPS)), int(round(dur * FPS))
    n = a.chunks; step = (f1 - f0 + n - 1) // n
    parts = []
    jobs = []
    for i in range(n):
        s, e = f0 + i * step, min(f1, f0 + (i + 1) * step)
        if s >= e: continue
        p = os.path.join(BUILD, "render", "%s_part%d.mp4" % (a.name, i)); os.makedirs(os.path.dirname(p), exist_ok=True)
        parts.append(p); jobs.append((a.name, page, s, e, p, False))
    t = time.time()
    with ProcessPoolExecutor(max_workers=n) as ex:
        for errs in ex.map(render_range, jobs):
            if errs: print("page errors:", errs[:5])
    lst = os.path.join(BUILD, "render", a.name + "_parts.txt")
    open(lst, "w").write("".join("file '%s'\n" % p for p in parts))
    out = a.out or os.path.join(BUILD, "render", a.name + "_video.mp4")
    subprocess.run([FF.ffmpeg(), "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", out], check=True)
    print("rendered", out, "in %.0fs" % (time.time() - t))


if __name__ == "__main__":
    main()
