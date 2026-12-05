"""README screenshots (man/figures/*.jpg) from the standalone page, with a scripted learner.

    python3 dev/screens.py            every screenshot
    python3 dev/screens.py --new      only those of the 2.5 features (ten languages, Songs & films, Edit content, voice)

The learner goes through the setup (objectives: travel and work), takes the positioning test, plays
real lessons and reviews flashcards through the UI. Device voices are simulated (headless Chromium has
none) so listening features show as they do on a real device; only the older activity history (the
calendar) is simulated, so the progress page is not empty.
"""
import asyncio, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'tests'))
from e2e_common import new_page, login, play, check_run, complete_setup, URL
from playwright.async_api import async_playwright

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'man', 'figures')
os.makedirs(OUT, exist_ok=True)
FULL = "document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '.pg * { content-visibility: visible !important; }' }))"

async def shot(pg, name, full=False, wait=1600):
    await pg.wait_for_timeout(wait)
    await pg.evaluate("document.querySelectorAll('.pg-toast').forEach(t => t.remove())")   # badges earned while scripting
    if full: await pg.evaluate(FULL)
    await pg.screenshot(path=os.path.join(OUT, name + '.jpg'), type='jpeg', quality=80, full_page=full)
    print('  ', name)

HISTORY = """(() => {
  const p = PG.learner.profile(), E = PG.engine, today = PG.util.dayKey();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 1; k <= 110; k++) {
    if (rnd() < 0.28 && k > 3) continue;
    const d = E.addDays(today, -k), xp = Math.round(8 + rnd() * 45);
    p.days[d] = { xp: xp, ms: xp * 40000 }; p.xp += xp;
  }
  PG.learner.touch(true);
})()"""

async def find(pg, route, cond, tries=6):
    """Step through lessons or practice sessions at route until the current exercise matches cond (JS, on e)."""
    for _ in range(tries):
        await pg.goto(URL + route); await pg.wait_for_timeout(700)
        for _ in range(80):
            hit = await pg.evaluate("() => { const e = window.__PG_TEST__.player.current(); return !!(e && (%s)) && !document.querySelector('.pg-feedback'); }" % cond)
            if hit: return True
            r = await pg.evaluate("m => window.__pgStep(m)", 'right')
            if r in ('end', 'empty'): break
        await pg.goto(URL + '#/'); await pg.wait_for_timeout(300)
    raise SystemExit('not found: ' + cond)

async def new_features(b):
    """Screenshots of the 2.5 features: a lesson in Arabic and in Hindi, Songs & films (a course sample), Edit content, voice."""
    ctx, pg = await new_page(b, speech=True)
    await login(pg, 'Rafa Souza')
    for target, name in (('ar', 'lesson-arabic'), ('hi', 'lesson-hindi'), ('es', None)):
        await pg.evaluate("t => PG.learner.setCourse('en', t)", target); await pg.goto(URL + '#/setup/course'); await pg.wait_for_timeout(400)
        await complete_setup(pg)
        if not name: continue                  # Spanish: only the grammar note below
        await find(pg, '#/lesson/family:grammar', "e.type === 'pick' && e.prompt && e.prompt.gap")
        await shot(pg, name, wait=1500)
    await pg.goto(URL + '#/lesson/greetings:grammar'); await pg.wait_for_timeout(700)
    await shot(pg, 'grammar-note-spanish', wait=700)
    await pg.goto(URL + '#/media/library'); await pg.wait_for_timeout(600)
    await shot(pg, 'media-library', wait=600)
    await pg.click('.pg-media-item-main >> nth=1'); await pg.wait_for_timeout(700)
    await pg.evaluate("(() => { const s = document.querySelector('.pg-media-level'); s.value = 5; s.dispatchEvent(new Event('input')); })()")
    await pg.click('.pg-lyric >> nth=1'); await pg.wait_for_timeout(300)
    w = await pg.query_selector('.pg-lyric.is-active .pg-lyric-word')
    if w: await w.click()
    await shot(pg, 'media-player', wait=700)
    await pg.goto(URL + '#/edit/word'); await pg.wait_for_timeout(500)
    await shot(pg, 'edit-warning', wait=400)
    await pg.click('.pg-edit-gate input[type=checkbox]'); await pg.click('.pg-edit-gate .pg-btn.is-primary'); await pg.wait_for_timeout(300)
    await pg.fill('.pg-edit-search', 'thanks'); await pg.wait_for_timeout(500)
    await pg.click('.pg-edit-row[data-ref="thanks"]'); await pg.wait_for_timeout(300)
    await shot(pg, 'edit-content', wait=400)
    await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(600)
    await pg.evaluate("document.querySelector('.pg-natural-box').scrollIntoView({ block: 'center' })")
    await shot(pg, 'settings-voice', wait=500)
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        if '--new' in sys.argv:
            await new_features(b); await b.close(); return
        await new_features(b)
        ctx, pg = await new_page(b, speech=True)
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await shot(pg, 'landing')
        # the product page in a Hebrew browser: the interface language comes from the browser
        hctx, hp = await new_page(b, locale='he-IL', color_scheme='dark')
        await hp.goto(URL); await hp.wait_for_timeout(1200)
        await shot(hp, 'landing-he'); await hctx.close()
        # the one-time setup
        await login(pg, 'Ana Lima', start=False)
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(500)
        await pg.click('.pg-obj-card >> nth=1'); await pg.click('.pg-obj-card >> nth=5')
        await shot(pg, 'setup-objectives', wait=700)
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(500)
        await pg.click('.pg-level-pick >> nth=1'); await pg.click('.pg-seg.is-5 button >> nth=2')
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(500)
        await shot(pg, 'setup-plan', wait=700)
        await pg.click('.pg-plan-choice >> nth=0'); await pg.wait_for_timeout(800)
        await check_run(pg, 0.72, setup=False)
        await shot(pg, 'positioning', wait=2600)
        await pg.evaluate(HISTORY)
        for k in range(8):
            await pg.goto(URL + '#/path'); await pg.wait_for_timeout(300)
            await pg.click('.pg-page-head .pg-btn.is-primary'); await pg.wait_for_timeout(400)
            await play(pg, mode='wrong' if k == 3 else 'right')
        await pg.wait_for_timeout(4000)
        # lessons: a picture, a mistake with its rule, a role-play reply
        await find(pg, '#/lesson/food:words1', "e.type === 'pick' && e.instruction === 'ex.meaning'")
        await shot(pg, 'lesson', wait=900)
        await find(pg, '#/lesson/greetings:grammar', "e.type === 'type' && /ser/.test(e.hint || '')", tries=12)
        await pg.fill('.pg-type-input', 'sou'); await pg.evaluate("document.querySelector('.pg-type-input').dispatchEvent(new Event('input'))")
        await pg.click('.pg-check-btn')
        await shot(pg, 'lesson-feedback', wait=900)
        await find(pg, '#/lesson/m_travel:roleplay', "e.instruction === 'ex.reply'")
        await shot(pg, 'roleplay', wait=900)
        await pg.goto(URL + '#/'); await shot(pg, 'home')
        await pg.goto(URL + '#/path'); await pg.wait_for_timeout(700)
        await pg.evaluate("window.scrollTo(0, document.querySelector('.pg-focus-path').offsetTop - 90)")
        await shot(pg, 'path')
        await pg.click('.pg-unit .pg-btn:has-text("Guidebook") >> nth=1'); await shot(pg, 'guidebook', wait=900)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500)
        await pg.evaluate("(() => { const cd = PG.learner.course(); Object.values(cd.cards).slice(0, 14).forEach(c => c.due = '2000-01-01'); })()")
        await pg.goto(URL + '#/cards'); await pg.wait_for_timeout(800)
        for i in range(3):
            await pg.keyboard.press('Space'); await pg.wait_for_timeout(120); await pg.keyboard.press('3'); await pg.wait_for_timeout(120)
        await pg.keyboard.press('Space'); await shot(pg, 'flashcards', wait=1200)
        await pg.goto(URL + '#/practice'); await shot(pg, 'practice')
        # word photos: the picture round with the photos this copy ships (four sample photos); with fewer
        # than four, on a test copy with placeholder cards
        pctx, pp = await new_page(b, speech=True)
        await login(pp, 'Photo Pia')
        PURL = URL
        if await pp.evaluate("PG.app.state.content.pictured().length") < 4:
            from photo_page import make as make_photo_page
            photos = os.path.join(os.path.dirname(__file__), 'tests', '_photos.html'); make_photo_page(photos)
            PURL = 'file://' + photos
            await login(pp, 'Photo Pia', url=PURL)
        for _ in range(6):
            await pp.goto(PURL + '#/practice/pictures'); await pp.wait_for_timeout(700)
            ok = False
            for _ in range(30):
                if await pp.evaluate("(() => { const e = window.__PG_TEST__.player.current(); return !!(e && e.instruction === 'ex.picture') && !document.querySelector('.pg-feedback'); })()"):
                    ok = True; break
                await pp.evaluate("m => window.__pgStep(m)", 'right')
            if ok: break
        await shot(pp, 'lesson-photos', wait=1200)
        await pctx.close()
        await pg.goto(URL + '#/vocab'); await shot(pg, 'vocabulary')
        await pg.goto(URL + '#/vocab/idioms'); await shot(pg, 'idioms')
        await pg.goto(URL + '#/speak/dialogues'); await shot(pg, 'speak')
        await pg.goto(URL + '#/progress'); await shot(pg, 'progress', full=True, wait=2600)
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(900)
        await pg.evaluate("document.querySelector('.pg-perf-grid').closest('.pg-card').scrollIntoView({ block: 'center' })")
        await shot(pg, 'performance', wait=800)
        await pg.evaluate("window.scrollTo({ top: document.evaluate(\"//h3[contains(., 'Listening and speaking')]\", document, null, 9, null).singleNodeValue.getBoundingClientRect().top + scrollY - 80, behavior: 'instant' })")
        await shot(pg, 'settings-audio', wait=600)
        await pg.evaluate("window.scrollTo({ top: document.querySelector('.pg-usage-grid').closest('.pg-card').getBoundingClientRect().top + scrollY - 80, behavior: 'instant' })")
        await shot(pg, 'usage', wait=600)
        # the interface in Arabic (right to left)
        await pg.evaluate("PG.app.setUiLang('ar')"); await pg.goto(URL + '#/path'); await pg.wait_for_timeout(800)
        await shot(pg, 'rtl-arabic', wait=700)
        await pg.evaluate("PG.app.setUiLang(null)")
        # Mandarin: a new course with its own setup, tones and tracing
        await pg.evaluate("PG.learner.setCourse(null, 'zh')"); await pg.goto(URL + '#/setup/course'); await pg.wait_for_timeout(400)
        await complete_setup(pg, objectives=(2,))
        await pg.goto(URL + '#/speak/tones'); await shot(pg, 'tones')
        for lid in ['greetings:words1', 'greetings:words2', 'questions:words1']:
            await pg.goto(URL + '#/lesson/' + lid); await pg.wait_for_timeout(400); await play(pg)
        await pg.goto(URL + '#/vocab'); await shot(pg, 'vocabulary-zh')
        await pg.select_option('select[aria-label="HSK level"]', '1'); await pg.wait_for_timeout(400)
        await pg.evaluate("window.scrollTo(0, document.querySelector('.pg-hsk-card').getBoundingClientRect().top + scrollY - 80)")
        await shot(pg, 'hsk', wait=700)
        await pg.evaluate("localStorage.setItem('polyglotr.speakPrefs', JSON.stringify({ unit: 'greetings', kind: 'words' }))")
        await pg.goto(URL + '#/speak/speak'); await pg.wait_for_timeout(700)
        await pg.evaluate("window.__heard = '十'"); await pg.click('.pg-studio .pg-speak-actions .pg-btn >> nth=0')
        await pg.evaluate("window.scrollTo({ top: document.querySelector('.pg-studio').getBoundingClientRect().top + scrollY - 80, behavior: 'instant' })")
        await shot(pg, 'tone-feedback', wait=800)
        await pg.evaluate("delete window.__heard")
        await find(pg, '#/lesson/greetings:writing', "e.type === 'trace'")
        box = await pg.query_selector('.pg-trace-canvas'); bb = await box.bounding_box()
        cx, cy, s = bb['x'], bb['y'], bb['width']
        for (x0, y0, x1, y1) in [(.2, .3, .8, .3), (.5, .1, .5, .9), (.25, .55, .75, .5), (.3, .75, .7, .85)]:
            await pg.mouse.move(cx + s * x0, cy + s * y0); await pg.mouse.down()
            for k in range(1, 11): await pg.mouse.move(cx + s * (x0 + (x1 - x0) * k / 10), cy + s * (y0 + (y1 - y0) * k / 10))
            await pg.mouse.up()
        await shot(pg, 'trace', wait=600)
        await pg.evaluate("PG.learner.setCourse(null, 'pt')")
        # class dashboard: two more learners on this device
        for name, n, objs in [('Bruno Costa', 3, (4,)), ('Chen Wei', 2, (3, 6))]:
            await pg.goto(URL + '#/'); await pg.wait_for_timeout(500)
            await pg.click('.pg-avatar'); await pg.wait_for_timeout(150)
            await pg.click('.pg-account-menu .pg-popover-item:last-child'); await pg.wait_for_timeout(400)
            await login(pg, name, objectives=objs)
            for k in range(n):
                await pg.goto(URL + '#/path'); await pg.wait_for_timeout(300)
                await pg.click('.pg-page-head .pg-btn.is-primary'); await pg.wait_for_timeout(400)
                await play(pg, mode='wrong' if k == 1 else 'right')
        await pg.goto(URL + '#/class'); await pg.wait_for_timeout(600)
        await pg.click('.pg-local-load'); await pg.wait_for_timeout(4500)
        await pg.evaluate("document.querySelector('.pg-teampage > header').style.display = 'none'")   # the table, not the headline
        await shot(pg, 'class', wait=800)
        # phone, dark
        ctx2, ph = await new_page(b, 390, 844, color_scheme='dark', speech=True)
        await login(ph, 'Mei', objectives=(4,))
        for k in range(3):
            await ph.goto(URL + '#/path'); await ph.wait_for_timeout(300)
            await ph.click('.pg-page-head .pg-btn.is-primary'); await ph.wait_for_timeout(400)
            await play(ph)
        await ph.goto(URL + '#/path'); await shot(ph, 'phone-path')
        # the tone coach with a fake microphone (a synthetic voice saying má, rising)
        import subprocess, tempfile
        wav = os.path.join(tempfile.mkdtemp(), 'ma2.wav')
        subprocess.run(['node', os.path.join(os.path.dirname(OUT), '..', 'dev', 'tests', 'make_tone_wav.mjs'), wav, '2', '200'], check=True, capture_output=True)
        mic = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav])
        mctx = await mic.new_context(viewport={'width': 1280, 'height': 860}, permissions=['microphone'], reduced_motion='reduce')
        mp = await mctx.new_page()
        from e2e_common import SPEECH_STUB, DRIVER
        await mp.add_init_script(SPEECH_STUB); await mp.add_init_script(DRIVER)
        await login(mp, 'Tao', objectives=(1,))
        await mp.evaluate("PG.learner.setCourse('en', 'zh')"); await mp.goto(URL + '#/setup/course'); await mp.wait_for_timeout(400)
        await complete_setup(mp)
        await mp.goto(URL + '#/speak/tones'); await mp.wait_for_timeout(800)
        await mp.click('.pg-speak-picker .pg-preset >> nth=0'); await mp.wait_for_timeout(300)     # 妈 mā: tone 1 expected
        await mp.click('.pg-coach .pg-btn.is-primary'); await mp.wait_for_timeout(2600)
        if await mp.query_selector('.pg-coach .pg-btn.is-listening'): await mp.click('.pg-coach .pg-btn.is-primary')
        await mp.evaluate("window.scrollTo(0, document.querySelector('.pg-coach-card').getBoundingClientRect().top + scrollY - 200)")
        await shot(mp, 'tone-coach', wait=900)
        await mic.close()
        # the installable app on a phone: bottom tab bar
        ctx3, ph2 = await new_page(b, 390, 844, speech=True, is_mobile=True, has_touch=True, device_scale_factor=2)
        await login(ph2, 'Lu', objectives=(0,))
        await ph2.goto(URL + '#/lesson/m_survival:words1'); await ph2.wait_for_timeout(400); await play(ph2)
        await ph2.goto(URL + '#/cards'); await shot(ph2, 'phone-app')
        await b.close()

asyncio.run(main())
