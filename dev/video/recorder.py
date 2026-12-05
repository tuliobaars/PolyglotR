"""Deterministic frame-stepping recorder for PolyglotR promo videos.

Every frame: advance a fake clock (JS timers, rAF, Date, performance.now via
Playwright's clock API) and seek every Web Animation (CSS animations and
transitions) by the same dt, then take a screenshot. The result is perfectly
smooth 30 fps footage regardless of how slow the screenshot itself is.
"""
import os, io, time
from playwright.sync_api import sync_playwright

FPS = 30
DT = 1000.0 / FPS
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys_path_here = os.path.dirname(os.path.abspath(__file__))

CAPTURE_CSS = """
html,body{scroll-behavior:auto!important}
.pg-blob{filter:none!important}
.pg-grain{display:none!important}
.pg-hero-glow{filter:none!important;opacity:.42!important;-webkit-mask-image:radial-gradient(circle,#000 0%,rgba(0,0,0,.55) 38%,transparent 70%);mask-image:radial-gradient(circle,#000 0%,rgba(0,0,0,.55) 38%,transparent 70%);inset:4%!important}
.pg-card,.pg-nav,.pg-quiz-top,.pg-quiz-dock,.pg-tabbar,.pg-toast,.pg-menu-sheet{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
"""

ANIM_JS = r"""
(() => {
  // no view transitions: cuts happen in the edit; keep the in-page enter animation
  try { document.startViewTransition = undefined; Document.prototype.startViewTransition = undefined; } catch (e) {}
  const st = { t: 0, map: new WeakMap() };
  // deterministic randomness (question selection, confetti, shuffles)
  let seed = (window.__pgSeed || 20261115) >>> 0;
  Math.random = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // freeze every animation the moment it starts; __qsAdvance moves them on
  const grab = (e) => { try { for (const a of e.target.getAnimations()) { if (!st.map.has(a)) { st.map.set(a, { base: 0, t0: st.t }); a.pause(); a.currentTime = 0; } } } catch (err) {} };
  document.addEventListener('animationstart', grab, true);
  document.addEventListener('transitionrun', grab, true);
  window.__qsAdvance = (dt) => {
    st.t += dt;
    for (const a of document.getAnimations()) {
      let s = st.map.get(a);
      if (!s) { s = { base: a.currentTime || 0, t0: st.t - dt }; st.map.set(a, s); try { a.pause(); } catch (e) {} }
      try { a.currentTime = s.base + (st.t - s.t0); } catch (e) {}
    }
    return document.getAnimations().length;
  };
  // virtual smooth scroll helper driven by frames
  window.__qsScrollTo = (y) => window.scrollTo(0, y);
})();
"""


class Recorder:
    def __init__(self, outdir, width=1440, height=810, scale=4 / 3, theme="light", fmt="jpeg", args=(), permissions=None, mobile=False, locale="en-US"):
        self.outdir = outdir
        if os.path.isdir(outdir):
            import shutil; shutil.rmtree(outdir)
        os.makedirs(outdir, exist_ok=True)
        self.n = 0
        self.fmt = fmt
        self._pw = sync_playwright().start()
        self.browser = self._pw.chromium.launch(args=["--force-color-profile=srgb", "--font-render-hinting=none", "--hide-scrollbars"] + list(args))
        self.ctx = self.browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=scale, permissions=permissions or [],
                                            is_mobile=mobile, has_touch=mobile,
                                            color_scheme="dark" if theme == "dark" else "light", reduced_motion="no-preference",
                                            locale=locale)     # the app takes its interface language from the browser's
        self.ctx.add_init_script(ANIM_JS)
        import sys as _sys, base64
        _sys.path.insert(0, sys_path_here)
        from fonts import inter_woff2, rubik_hebrew_woff2, HEBREW_RANGE
        font = inter_woff2()
        if font:
            b64 = base64.b64encode(font).decode()
            he = rubik_hebrew_woff2()       # Hebrew letters in Rubik (Inter has none), under the same family name
            he_face = ("@font-face{font-family:'Inter';src:url(data:font/woff2;base64,%s) format('woff2');font-weight:300 900;font-display:block;unicode-range:%s}"
                       % (base64.b64encode(he).decode(), HEBREW_RANGE)) if he else ""
            self.ctx.add_init_script("""document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style');
              s.textContent = "@font-face{font-family:'Inter';src:url(data:font/woff2;base64,%s) format('woff2');font-weight:100 900;font-display:block}%s"
                + "html,body,.pg{--font:'Inter',-apple-system,system-ui,sans-serif;font-family:'Inter',-apple-system,system-ui,sans-serif !important;font-feature-settings:'cv11','ss01'}";
              document.head.appendChild(s); });""" % (b64, he_face))
        self.ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.id = 'qs-capture-css'; s.textContent = %r; document.head.appendChild(s); });" % CAPTURE_CSS)
        self.page = self.ctx.new_page()
        self.cdp = self.ctx.new_cdp_session(self.page)
        import datetime
        self.page.clock.install(time=datetime.datetime.combine(datetime.date.today(), datetime.time(9, 40, 58)))
        self.errors = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))

    # -- time control -------------------------------------------------------
    def goto(self, url, settle_ms=0):
        import datetime
        self._t0 = getattr(self, "_t0", datetime.datetime.combine(datetime.date.today(), datetime.time(9, 41, 0)))
        self.page.clock.pause_at(self._t0)
        self.page.goto(url, wait_until="load")
        self.page.evaluate("document.fonts.ready")
        if settle_ms: self.idle(settle_ms)

    def _tick(self, ms):
        self._acc = getattr(self, "_acc", 0.0) + ms
        whole = int(self._acc)
        if whole > 0:
            self.page.clock.run_for(whole); self._acc -= whole
        self.page.evaluate("(dt) => window.__qsAdvance(dt)", ms)

    def idle(self, ms, step=None):
        """advance time without recording (coarser steps are fine off-camera)"""
        step = step or 50.0
        steps = max(1, int(round(ms / step)))
        for _ in range(steps): self._tick(ms / steps)

    def idle_each(self, ms, each):
        n = max(1, int(round(ms / DT)))
        for i in range(n):
            each(i, n); self._tick(DT)

    def snap(self, path):
        import base64
        d = self.cdp.send("Page.captureScreenshot", {"format": "png"})
        with open(path, "wb") as f: f.write(base64.b64decode(d["data"]))

    def set_out(self, outdir):
        """start a new shot folder"""
        import shutil
        if os.path.isdir(outdir): shutil.rmtree(outdir)
        os.makedirs(outdir); self.outdir = outdir; self.n = 0

    def mark(self, name):
        """remember the current frame index under a name (used by the edit timelines)"""
        import json
        p = os.path.join(self.outdir, "markers.json")
        m = json.load(open(p)) if os.path.exists(p) else {}
        m[name] = self.n
        json.dump(m, open(p, "w"), indent=1)

    def frame(self):
        if os.environ.get("PG_DRY"):
            if self.n % 30 == 0:
                import base64
                d = self.cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 60})
                open(os.path.join(self.outdir, "f%05d.jpg" % self.n), "wb").write(base64.b64decode(d["data"]))
            self.n += 1; return
        p = os.path.join(self.outdir, "f%05d.%s" % (self.n, "jpg" if self.fmt == "jpeg" else "png"))
        import base64
        d = self.cdp.send("Page.captureScreenshot", {"format": self.fmt, "quality": 92, "optimizeForSpeed": True} if self.fmt == "jpeg" else {"format": "png", "optimizeForSpeed": True})
        with open(p, "wb") as f: f.write(base64.b64decode(d["data"]))
        self.n += 1

    def rec(self, ms, each=None):
        """record ms of footage; each(i, n) is called before each frame (for scripted motion)"""
        n = max(1, int(round(ms / DT)))
        for i in range(n):
            if each: each(i, n)
            self._tick(DT)
            self.frame()

    # -- scripted interaction helpers -----------------------------------
    def js(self, code, arg=None):
        return self.page.evaluate(code, arg) if arg is not None else self.page.evaluate(code)

    def scroll_rec(self, y_to, ms, ease=None):
        y0 = self.js("window.scrollY")
        ease = ease or (lambda t: t * t * (3 - 2 * t))
        def each(i, n):
            y = y0 + (y_to - y0) * ease((i + 1) / n)
            self.js("(y) => { window.scrollTo(0, y); window.dispatchEvent(new Event('scroll')); }", y)
        self.rec(ms, each)

    def close(self):
        try: self.browser.close()
        finally: self._pw.stop()


# ----------------------------------------------------------------------------- cursor
CURSOR_JS = r"""
(() => {
  if (window.__qsCur) return;
  const c = document.createElement('div'); c.id = '__qsCursor';
  c.innerHTML = '<svg width="30" height="30" viewBox="0 0 28 28"><path d="M6 3 L6 23 L11 18.5 L14.6 26 L18 24.4 L14.5 17 L21 17 Z" fill="#111" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg><i></i>';
  c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:30px;height:30px;transform-origin:6px 3px;filter:drop-shadow(0 3px 6px rgba(0,0,0,.28));opacity:0;transition:none';
  const ring = c.querySelector('i');
  ring.style.cssText = 'position:absolute;left:-16px;top:-19px;width:44px;height:44px;border-radius:50%;background:rgba(0,113,227,.28);transform:scale(0);opacity:0;pointer-events:none';
  document.documentElement.appendChild(c);
  window.__qsCur = { x: 0, y: 0, press: 0, ring: 0, vis: 0 };
  window.__qsCurSet = (x, y, press, ringT, vis) => {
    const s = window.__qsCur; s.x = x; s.y = y;
    c.style.opacity = vis; c.style.left = (x - 6) + 'px'; c.style.top = (y - 3) + 'px';
    c.querySelector('svg').style.transform = 'scale(' + (1 - 0.16 * press) + ')';
    c.querySelector('svg').style.transformOrigin = '6px 3px';
    if (ringT > 0 && ringT < 1) { ring.style.opacity = (1 - ringT) * 0.9; ring.style.transform = 'scale(' + (0.3 + ringT * 1.1) + ')'; }
    else { ring.style.opacity = 0; }
  };
})();
"""


def ease_io(t):  # cubic in-out
    return 4 * t * t * t if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


def ease_out(t):
    return 1 - (1 - t) ** 3


class Cursor:
    """Synthetic macOS-like cursor that also drives the real mouse (hover states)."""
    def __init__(self, rec, x=720, y=700):
        self.r = rec; self.x = x; self.y = y; self.vis = 0.0
        rec.js(CURSOR_JS)
        self._apply()

    def _apply(self, press=0.0, ring=0.0):
        self.r.js("(a) => window.__qsCurSet(...a)", [self.x, self.y, press, ring, self.vis])

    def show(self, ms=250, record=True):
        n = max(1, int(ms / DT))
        def each(i, n_):
            self.vis = (i + 1) / n_; self._apply()
        (self.r.rec if record else self.r.idle_each)(ms, each)

    def hide(self, ms=250, record=True):
        def each(i, n_):
            self.vis = 1 - (i + 1) / n_; self._apply()
        (self.r.rec if record else self.r.idle_each)(ms, each)

    def center_of(self, sel, nth=0, dx=0, dy=0):
        bb = self.r.page.locator(sel).nth(nth).bounding_box()
        if bb is None: raise RuntimeError("no element for " + sel)
        return bb["x"] + bb["width"] / 2 + dx, bb["y"] + bb["height"] / 2 + dy

    def ensure_visible(self, sel, record=True, top=110, bottom=90, ms=650):
        bb = self.r.page.locator(sel).first.bounding_box()
        if bb is None: raise RuntimeError("no element for " + sel)
        vh = self.r.js("innerHeight")
        if bb["y"] < top or bb["y"] + bb["height"] > vh - bottom:
            y = self.r.js("scrollY") + bb["y"] + bb["height"] / 2 - vh * 0.55
            if record: self.r.scroll_rec(max(0, y), ms)
            else: self.r.js("(y) => window.scrollTo(0, y)", max(0, y)); self.r.idle(100)

    def move(self, target, ms=600, record=True, arc=0.12):
        if isinstance(target, str):
            self.ensure_visible(target, record)
            target = self.center_of(target)
        x0, y0 = self.x, self.y; x1, y1 = target
        # gentle arc
        mx, my = (x0 + x1) / 2 - (y1 - y0) * arc, (y0 + y1) / 2 + (x1 - x0) * arc
        def each(i, n):
            t = ease_io((i + 1) / n)
            self.x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * mx + t * t * x1
            self.y = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * my + t * t * y1
            self.r.page.mouse.move(self.x, self.y)
            self._apply()
        (self.r.rec if record else self.r.idle_each)(ms, each)

    def click(self, record=True, hold_ms=90, after_ms=260, mark=None):
        """press animation, real click, ripple"""
        def down(i, n):
            self._apply(press=(i + 1) / n)
        (self.r.rec if record else self.r.idle_each)(hold_ms, down)
        if mark: self.r.mark(mark)
        self.r.page.mouse.down(); self.r.page.mouse.up()
        def up(i, n):
            t = (i + 1) / n
            self._apply(press=max(0, 1 - t * 2.5), ring=t)
        (self.r.rec if record else self.r.idle_each)(after_ms, up)
        self._apply()

    def click_on(self, target, ms=600, record=True, mark=None, **kw):
        self.move(target, ms, record)
        self.click(record, mark=mark, **kw)
