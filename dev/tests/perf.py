"""Performance benchmark of the standalone page: load and boot times, render time per view,
frame rate of the effects (animated background, landing orbit, path scrolling, lesson-end
confetti, achievements) and main-thread work, in Chromium.

    python3 dev/tests/perf.py [--lite] [--json out.json] [--label before] [--page other.html]

--page measures another copy of the page (e.g. the previous version's, to compare them side by side).

Headless Chromium renders on the CPU (no GPU), so absolute frame rates are lower than on a real
device: compare runs with each other (before/after a change, full vs lite effects).
"""
import asyncio, json, os, sys, statistics
sys.path.insert(0, os.path.dirname(__file__))
from e2e_common import URL, DRIVER, play
if '--page' in sys.argv: URL = 'file://' + os.path.abspath(sys.argv[sys.argv.index('--page') + 1])
from playwright.async_api import async_playwright

SAMPLER = """
window.__fps = function (ms, drive) {
  return new Promise(function (done) {
    var t = [], start = performance.now(), step = 0;
    function f(now) {
      t.push(now);
      if (drive) drive(step++);
      if (now - start < ms) requestAnimationFrame(f);
      else {
        var d = []; for (var i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]);
        d.sort(function (a, b) { return a - b; });
        var med = d[Math.floor(d.length / 2)] || 0, p95 = d[Math.floor(d.length * 0.95)] || 0;
        done({ frames: t.length, fps: Math.round(1000 * (t.length - 1) / (t[t.length - 1] - t[0]) * 10) / 10,
               medianMs: Math.round(med * 10) / 10, p95Ms: Math.round(p95 * 10) / 10, janky: d.filter(function (x) { return x > 50; }).length });
      }
    }
    requestAnimationFrame(f);
  });
};
window.__bootSeen = null;
new MutationObserver(function (m, o) {
  if (!window.__bootSeen && document.querySelector('#polyglotr .pg-page, #polyglotr .pg-hero')) { window.__bootSeen = performance.now(); o.disconnect(); }
}).observe(document, { childList: true, subtree: true });
"""

async def metrics(cdp):
    m = await cdp.send('Performance.getMetrics')
    return {x['name']: x['value'] for x in m['metrics']}

async def main():
    lite = '--lite' in sys.argv
    label = sys.argv[sys.argv.index('--label') + 1] if '--label' in sys.argv else ('lite' if lite else 'full')
    out = sys.argv[sys.argv.index('--json') + 1] if '--json' in sys.argv else None
    res = {'label': label, 'runs': []}
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for run in range(3):
            ctx = await b.new_context(viewport={'width': 1280, 'height': 860})
            pg = await ctx.new_page()
            await pg.add_init_script(SAMPLER + DRIVER)
            # effects forced to full or lite (auto could switch to lite by itself on a slow machine)
            await pg.add_init_script("localStorage.setItem('polyglotr.effects', JSON.stringify('%s'))" % ('lite' if lite else 'full'))
            cdp = await ctx.new_cdp_session(pg)
            await cdp.send('Performance.enable')
            r = {}
            await pg.goto(URL, wait_until='load')
            await pg.wait_for_function("() => window.__bootSeen", timeout=20000)
            nav = await pg.evaluate("""(() => { const n = performance.getEntriesByType('navigation')[0] || {};
              const fcp = (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime;
              return { domInteractive: Math.round(n.domInteractive), domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd),
                       firstPaint: fcp ? Math.round(fcp) : null, firstView: Math.round(window.__bootSeen), bytes: n.decodedBodySize,
                       perf: window.PG && PG.perf ? PG.perf.report() : null }; })()""")
            r['load'] = nav
            m0 = await metrics(cdp)
            r['landing'] = await pg.evaluate("window.__fps(3000)")
            await pg.fill('.pg-name-input', 'Perf Tester'); await pg.click('.pg-login .pg-btn.is-primary'); await pg.wait_for_timeout(600)
            if '#/setup' in pg.url:      # skip the one-time setup: a learner with an objective, placed at A1
                await pg.evaluate("PG.learner.setObjectives(['travel']); PG.learner.setPlan({ level: 0 }); PG.learner.finishSetup()")
            views = {}
            for v in ['', 'path', 'vocab', 'cards', 'practice', 'speak', 'progress', 'check']:
                t = await pg.evaluate("""v => new Promise(ok => { const t0 = performance.now(); location.hash = '#/' + v;
                    requestAnimationFrame(() => requestAnimationFrame(() => ok(Math.round(performance.now() - t0)))); })""", v)
                views[v or 'home'] = t
                await pg.wait_for_timeout(250)
            r['viewRenderMs'] = views
            await pg.evaluate("location.hash = '#/'"); await pg.wait_for_timeout(800)
            r['home'] = await pg.evaluate("window.__fps(3000)")
            await pg.evaluate("location.hash = '#/path'"); await pg.wait_for_timeout(800)
            r['pathScroll'] = await pg.evaluate("window.__fps(3000, function (i) { window.scrollBy(0, i % 120 < 60 ? 40 : -40); })")
            await pg.evaluate("location.hash = '#/lesson/greetings:words1'"); await pg.wait_for_timeout(600)
            await play(pg)
            r['lessonEnd'] = await pg.evaluate("window.__fps(2500)")
            await pg.evaluate("location.hash = '#/progress'"); await pg.wait_for_timeout(800)
            r['progress'] = await pg.evaluate("window.__fps(3000)")
            m1 = await metrics(cdp)
            r['mainThread'] = {k: round(m1[k] - m0.get(k, 0), 3) for k in ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration'] if k in m1}
            r['heapMB'] = round(m1.get('JSHeapUsedSize', 0) / 1e6, 1)
            res['runs'].append(r)
            await ctx.close()
        await b.close()

    def med(path):
        vals = []
        for r in res['runs']:
            x = r
            for k in path: x = x.get(k) if isinstance(x, dict) else None
            if isinstance(x, (int, float)): vals.append(x)
        return statistics.median(vals) if vals else None
    summary = {
        'firstViewMs': med(['load', 'firstView']), 'domContentLoadedMs': med(['load', 'domContentLoaded']), 'pageKB': round((med(['load', 'bytes']) or 0) / 1024),
        'fps.landing': med(['landing', 'fps']), 'fps.home': med(['home', 'fps']), 'fps.pathScroll': med(['pathScroll', 'fps']),
        'fps.lessonEnd': med(['lessonEnd', 'fps']), 'fps.progress': med(['progress', 'fps']),
        'p95FrameMs.pathScroll': med(['pathScroll', 'p95Ms']), 'render.path': med(['viewRenderMs', 'path']), 'render.progress': med(['viewRenderMs', 'progress']),
        'render.vocab': med(['viewRenderMs', 'vocab']), 'mainThread.taskS': med(['mainThread', 'TaskDuration']), 'heapMB': med(['heapMB'])}
    res['summary'] = summary
    print(f"== {label}")
    for k, v in summary.items(): print(f"  {k:24s} {v}")
    if out:
        json.dump(res, open(out, 'w'), indent=1)

asyncio.run(main())
