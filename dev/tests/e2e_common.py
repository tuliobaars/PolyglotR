"""Shared helpers of the browser tests (Playwright + Chromium)."""
import os, json
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + os.path.join(ROOT, 'inst', 'standalone', 'polyglotr.html')
BRIDGE = os.environ.get('PG_BRIDGE', 'http://localhost:8765')
DRIVER = open(os.path.join(HERE, 'e2e_driver.js'), encoding='utf-8').read()

COV_DIR = os.environ.get('PG_JS_COVERAGE')     # set it to collect JavaScript coverage (see js_coverage.py)
_pages = []

async def cov_snapshot(pg):
    """Precise V8 coverage of the app script so far (taken before navigations, which would drop it)."""
    if not COV_DIR or not getattr(pg, 'cov', None): return
    try:
        r = await pg.cov.send('Profiler.takePreciseCoverage')
        pg.cov_snaps.extend(x for x in r['result'] if x['url'].endswith(('polyglotr.html', 'polyglotr.js', '/index.html', '_photos.html')))
    except Exception:
        pass

# Device voices and speech recognition, simulated (headless Chromium has neither): three voices
# (en-US, pt-BR, zh-CN) that "speak" instantly, and a recogniser that hears what the exercise expects
# (or window.__heard when a test sets it).
SPEECH_STUB = """
(() => {
  const voices = [{ name: 'Test English', lang: 'en-US', voiceURI: 'test-en', localService: true, default: true },
    { name: 'Test Portugu\u00eas', lang: 'pt-BR', voiceURI: 'test-pt', localService: true },
    { name: 'Test Portugu\u00eas 2', lang: 'pt-PT', voiceURI: 'test-pt2', localService: false },
    { name: 'Test \u4e2d\u6587', lang: 'zh-CN', voiceURI: 'test-zh', localService: true }];
  window.__spoken = []; window.__spokenRates = [];
  const synth = { speaking: false, pending: false, paused: false, getVoices: () => voices,
    speak(u) { window.__spoken.push(u.text); window.__spokenRates.push(u.rate); setTimeout(() => { if (u.onend) u.onend(); }, 15); },
    cancel() {}, pause() {}, resume() {}, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  function Rec() {}
  Rec.prototype.start = function () {
    const P = window.__PG_TEST__ && window.__PG_TEST__.player, e = P && P.current();
    const heard = window.__heard !== undefined ? window.__heard : (e && e.text) || '';
    setTimeout(() => {
      if (heard === null) { if (this.onerror) this.onerror({ error: 'no-speech' }); if (this.onend) this.onend(); return; }
      if (this.onresult) this.onresult({ results: [[{ transcript: heard }, { transcript: heard + ' uh' }]] });
      if (this.onend) this.onend();
    }, 20);
  };
  Rec.prototype.stop = function () {}; Rec.prototype.abort = function () {};
  window.SpeechRecognition = window.webkitSpeechRecognition = Rec;
})();
"""

async def new_page(b, w=1280, h=860, speech=False, **kw):
    """A fresh browser profile (own localStorage), reduced motion, test hooks on; speech=True simulates voices."""
    kw.setdefault('locale', 'en-US')      # the interface follows the browser's languages on a first visit
    ctx = await b.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce', accept_downloads=True, **kw)
    pg = await ctx.new_page()
    if speech: await pg.add_init_script(SPEECH_STUB)
    pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append('PAGEERROR ' + str(e)))
    pg.on('console', lambda m: pg.errs.append(m.type + ' ' + m.text) if m.type in ('error', 'warning') else None)
    await pg.add_init_script(DRIVER)
    if COV_DIR:
        pg.cov = await ctx.new_cdp_session(pg); pg.cov_snaps = []
        await pg.cov.send('Profiler.enable')
        await pg.cov.send('Profiler.startPreciseCoverage', {'callCount': True, 'detailed': True})
        goto, reload = pg.goto, pg.reload
        async def goto2(url, **k):
            await cov_snapshot(pg); return await goto(url, **k)
        async def reload2(**k):
            await cov_snapshot(pg); return await reload(**k)
        pg.goto, pg.reload = goto2, reload2
        _pages.append(pg)
    return ctx, pg

async def save_coverage(name):
    """Write the coverage of every page of this run to PG_JS_COVERAGE/<name>.json."""
    if not COV_DIR: return
    os.makedirs(COV_DIR, exist_ok=True)
    for pg in _pages: await cov_snapshot(pg)
    with open(os.path.join(COV_DIR, name + '.json'), 'w') as f:
        json.dump([x for pg in _pages for x in pg.cov_snaps], f)

async def complete_setup(pg, objectives=(), level=0, horizon=0, positioning=False):
    """Walk through the one-time setup: languages (as they are), objectives (indexes of the cards;
    none = general course), experience level, deadline, then the beginning of the path or the test."""
    for _ in range(6):
        if '#/setup' not in pg.url: return
        step = await pg.evaluate("(document.querySelector('.pg-setup-step.is-now small') || {}).textContent || ''")
        if await pg.query_selector('.pg-obj-grid'):
            for i in objectives: await pg.click(f'.pg-obj-card >> nth={i}')
        if await pg.query_selector('.pg-level-picks'):
            await pg.click(f'.pg-level-pick >> nth={level}'); await pg.click(f'.pg-seg.is-5 button >> nth={horizon}')
        if await pg.query_selector('.pg-plan-choices'):
            await pg.click('.pg-plan-choice >> nth=' + ('0' if positioning else '1')); await pg.wait_for_timeout(700)
            return
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(450)

async def login(pg, name, start=True, url=URL, **setup):
    await pg.goto(url); await pg.wait_for_selector('.pg-name-input')
    await pg.fill('.pg-name-input', name); await pg.click('.pg-login .pg-btn.is-primary'); await pg.wait_for_timeout(800)
    if start and '#/setup' in pg.url:
        await complete_setup(pg, **setup)

async def play(pg, mode='right', limit=150):
    """Answer the current lesson or practice session until its end screen."""
    trace = []
    for _ in range(limit):
        r = await pg.evaluate("m => window.__pgStep(m)", mode)
        trace.append(r)
        if r in ('end', 'empty', 'noplayer') or r.startswith('build-miss') or r.startswith('unknown'): break
    return trace

async def check_run(pg, p=0.7, setup=True):
    """Run a quick skill check from the setup page (p = share of right answers); returns the last step."""
    if setup:
        await pg.click('.pg-seg.is-lg button[data-v=quick]'); await pg.wait_for_timeout(100)
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(600)
        cards = await pg.query_selector_all('.pg-rate-card')
        for i, c in enumerate(cards):
            bts = await c.query_selector_all('.pg-rate-seg button'); await bts[[3, 5, 2, 6, 4, 1][i % 6]].click(); await pg.wait_for_timeout(40)
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(800)
    r = ''
    for _ in range(500):
        r = await pg.evaluate("p => window.__pgCheckStep(p)", p)
        if r.startswith('left'): break
    return r
