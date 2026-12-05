"""The installable web app (PWA) on phones: pg_export_pwa() output served over HTTP, opened in Chromium
emulating an iPhone and an Android phone.

    node dev/tests/webr_run.mjs dev/tests/export_pwa.R R DESCRIPTION inst/extdata/curriculum.json inst/app/www \
         inst/standalone/template.html inst/pwa --out=dev/tests/_pwa
    python3 dev/tests/e2e_pwa.py

Covers: the manifest (name, start URL, standalone display, 192/512/maskable icons, version), the service
worker (registered, controls the page, caches the app), reloading offline, signing in and studying offline;
the phone layout (bottom tab bar within thumb reach, safe areas, 16px inputs so iOS does not zoom, 44px touch
targets, no horizontal scrolling on any page); the install button (browser prompt) and its usage event.
"""
import asyncio, json, os, struct, sys, threading, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
sys.path.insert(0, os.path.dirname(__file__))
from e2e_common import login, play, save_coverage, SPEECH_STUB, DRIVER, COV_DIR, ROOT
import e2e_common
from playwright.async_api import async_playwright

fails = []
def ok(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond: fails.append(msg)

APP = os.path.join(ROOT, 'dev', 'tests', '_pwa')
PORT = int(os.environ.get('PG_PWA_PORT', '8791'))

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache'); super().end_headers()
Quiet.extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{'.webmanifest': 'application/manifest+json', '.js': 'text/javascript'})

def png_size(path):
    with open(path, 'rb') as f:
        head = f.read(24)
    return struct.unpack('>II', head[16:24])

async def phone(p, b, device, name):
    print('== %s' % name)
    url = 'http://localhost:%d/index.html' % PORT
    ctx = await b.new_context(**p.devices[device], service_workers='allow')
    pg = await ctx.new_page(); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    await pg.add_init_script(SPEECH_STUB); await pg.add_init_script(DRIVER)
    if COV_DIR:
        pg.cov = await ctx.new_cdp_session(pg); pg.cov_snaps = []
        await pg.cov.send('Profiler.enable'); await pg.cov.send('Profiler.startPreciseCoverage', {'callCount': True, 'detailed': True})
        e2e_common._pages.append(pg)
    await pg.goto(url); await pg.wait_for_selector('.pg-name-input')
    href = await pg.evaluate("document.querySelector('link[rel=manifest]').href")
    man = await pg.evaluate("u => fetch(u).then(r => r.json())", href)
    ok(man['display'] == 'standalone' and man['start_url'] == './index.html' and man['short_name'] == 'PolyglotR', 'manifest: standalone app starting at index.html')
    sizes = {(i['sizes'], i.get('purpose', 'any')) for i in man['icons']}
    ok({('192x192', 'any'), ('512x512', 'any'), ('512x512', 'maskable')} <= sizes, 'manifest icons: 192, 512 and maskable 512')
    ok('{{' not in json.dumps(man) and man['version'].startswith('2.'), 'manifest version filled in (%s)' % man['version'])
    for i in man['icons']:
        if i['src'].endswith('.png'):
            w, h = png_size(os.path.join(APP, i['src']))
            ok('%dx%d' % (w, h) == i['sizes'], '%s is %dx%d' % (i['src'], w, h))
    await pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== undefined", timeout=10000)
    reg = await pg.evaluate("navigator.serviceWorker.ready.then(r => !!r.active)")
    ok(reg, 'service worker registered and active')
    await pg.reload(); await pg.wait_for_selector('.pg-name-input')
    ok(await pg.evaluate("!!navigator.serviceWorker.controller"), 'the page is controlled by the service worker after a reload')
    cached = await pg.evaluate("caches.keys().then(ks => Promise.all(ks.map(k => caches.open(k).then(c => c.keys())))).then(a => a.flat().map(r => new URL(r.url).pathname))")
    ok('/index.html' in cached and '/icons/icon-512.png' in cached, 'app and icons cached (%d files)' % len(cached))
    await ctx.set_offline(True)
    await pg.reload(); await pg.wait_for_selector('.pg-name-input', timeout=15000)
    ok(await pg.evaluate("document.title.startsWith('PolyglotR')"), 'offline: the app reloads from the cache')
    await login(pg, name + ' Learner', url=url)
    await pg.goto(url + '#/lesson/greetings:words1'); await pg.wait_for_timeout(500)
    tr = await play(pg)
    ok(tr[-1] == 'end', 'offline: a whole lesson')
    await pg.goto(url + '#/path'); await pg.wait_for_timeout(500)
    bar = await pg.evaluate("""(() => { const t = document.querySelector('.pg-tabbar'); const r = t.getBoundingClientRect();
        const items = Array.from(t.querySelectorAll('.pg-tab-item')).map(a => a.getBoundingClientRect());
        return { visible: getComputedStyle(t).display !== 'none', bottom: Math.round(innerHeight - r.bottom), n: items.length, minH: Math.min(...items.map(x => x.height)), minW: Math.min(...items.map(x => x.width)) }; })()""")
    ok(bar['visible'] and bar['bottom'] == 0 and bar['n'] == 7 and bar['minW'] >= 44, 'bottom tab bar with the seven sections, songs and films included, each at least 44 px wide (%s)' % bar)
    ok(bar['minH'] >= 48 and bar['minW'] >= 44, 'tab targets at least 48 x 44 px (%s x %s)' % (bar['minH'], bar['minW']))
    await pg.click('.pg-tab-item >> nth=2'); await pg.wait_for_timeout(400)
    ok('#/cards' in pg.url and await pg.evaluate("document.querySelector('.pg-tab-item.is-active').getAttribute('href')") == '#/cards', 'tapping a tab opens its section')
    for route in ['path', 'vocab', 'cards', 'practice', 'speak', 'progress', 'settings', 'lesson/greetings:words2', 'check']:
        await pg.goto(url + '#/' + route); await pg.wait_for_timeout(400)
        over = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        if over > 2: ok(False, '#/%s overflows by %d px' % (route, over))
    ok(True, 'no horizontal scrolling on any page')
    await pg.goto(url + '#/vocab'); await pg.wait_for_timeout(400)
    fs = await pg.evaluate("Math.min(...Array.from(document.querySelectorAll('input, select')).filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize)))")
    ok(fs >= 16, 'form fields at least 16px (no zoom on focus): %s' % fs)
    small = await pg.evaluate("Array.from(document.querySelectorAll('.pg-nav .pg-icon-btn, .pg-speak')).filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).filter(r => r.width < 44 || r.height < 44).length")
    ok(small == 0, 'icon and speaker buttons at least 44px for fingers (%d smaller)' % small)
    pad = await pg.evaluate("getComputedStyle(document.querySelector('.pg-main')).paddingBottom")
    ok(float(pad.replace('px', '')) >= 70, 'content clears the tab bar (%s)' % pad)
    await pg.goto(url + '#/lesson/greetings:words2'); await pg.wait_for_timeout(400)
    ok(await pg.evaluate("getComputedStyle(document.querySelector('.pg-tabbar')).display") == 'none', 'no tab bar during a lesson (focus mode)')
    await ctx.set_offline(False)
    # install: the browser's prompt is kept for an "Install" button
    await pg.goto(url + '#/settings'); await pg.wait_for_timeout(400)
    await pg.evaluate("""(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; };
        e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); })()""")
    await pg.goto(url + '#/path'); await pg.goto(url + '#/settings'); await pg.wait_for_timeout(400)
    btn = await pg.query_selector('.pg-setting:has-text("Install the app") .pg-btn')
    ok(btn is not None and not await btn.is_disabled(), 'Settings: Install button once the browser offers it')
    if btn:
        await btn.click(); await pg.wait_for_timeout(300)
        ok(await pg.evaluate("window.__prompted === true && PG.usage.log().some(e => e.k === 'install')"), 'install prompt shown, usage event recorded')
    ok(not pg.errs, 'no page errors (%s)' % pg.errs[:2])
    await ctx.close()

async def main():
    if not os.path.exists(os.path.join(APP, 'index.html')):
        print('Export the app first (see the docstring).'); sys.exit(2)
    srv = ThreadingHTTPServer(('localhost', PORT), functools.partial(Quiet, directory=APP))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        await phone(p, b, 'iPhone 13', 'iPhone')
        await phone(p, b, 'Pixel 7', 'Android')
        await save_coverage('e2e_pwa')
        await b.close()
    srv.shutdown()
    print('\nPWA E2E: %d failed' % len(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
