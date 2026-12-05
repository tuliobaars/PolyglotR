"""End to end tests of the 2.5 features on the standalone page (Playwright + Chromium).

    python3 dev/tests/e2e_content.py

Covers: the ten taught languages (a grammar lesson in Spanish, Arabic right to left with romanization, Hindi
with IAST, a skill check of German from the packed check items); Edit content (the warning dialog, search,
the confirmation with old and new text, the correction applied to lessons and the interface, kept in the
profile, gone when another learner signs in, back on sign-in, exported); Songs & films with the web services
simulated (LRCLIB lyrics, MyMemory translations, Wikidata films, OpenSubtitles subtitles: Playwright answers
the requests), the mixing slider, gap mode, glosses added to the flashcards, and the samples from the course;
the natural voice service (Settings: address, test, then lessons spoken by it; the device voice when it fails).
"""
import asyncio, io, json, os, struct, sys, wave
sys.path.insert(0, os.path.dirname(__file__))
from e2e_common import new_page, login, play, check_run, complete_setup, save_coverage, URL
from playwright.async_api import async_playwright

fails = []
def ok(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond: fails.append(msg)

CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'}

def wav(seconds=0.15):
    b = io.BytesIO()
    with wave.open(b, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
        w.writeframes(struct.pack('<%dh' % int(16000 * seconds), *([0] * int(16000 * seconds))))
    return b.getvalue()

LRC = """[00:01.00]Hola, ¿cómo estás?
[00:04.00]Me gusta la música
[00:07.50]Vamos a la playa
[00:10.00]Hola, ¿cómo estás?
[00:13.00]Hoy hace calor"""
SRT_ES = """1
00:00:01,000 --> 00:00:03,000
¿Dónde está la estación?

2
00:00:04,000 --> 00:00:06,500
Gracias, amigo.
"""
SRT_EN = """1
00:00:01,000 --> 00:00:03,000
Where is the station?

2
00:00:04,000 --> 00:00:06,500
Thank you, my friend.
"""
MT = {'Hola, ¿cómo estás?': 'Hello, how are you?', 'Me gusta la música': 'I like music', 'Vamos a la playa': "Let's go to the beach", 'Hoy hace calor': "It's hot today"}

async def web_services(ctx, log):
    """Stand-ins for LRCLIB, MyMemory, Wikidata and OpenSubtitles (what the browser would get from them)."""
    async def handle(route):
        req = route.request; u = req.url; log.append((req.method, u, req.headers, req.post_data))
        if req.method == 'OPTIONS': return await route.fulfill(status=204, headers=CORS)
        j = lambda o, s=200: route.fulfill(status=s, headers=dict(CORS, **{'Content-Type': 'application/json'}), body=json.dumps(o))
        if 'lrclib.net/api/search' in u:
            return await j([{'id': 77, 'trackName': 'Canción de prueba', 'artistName': 'Los Tests', 'albumName': 'Demo', 'duration': 15,
                             'instrumental': False, 'syncedLyrics': LRC, 'plainLyrics': ''},
                            {'id': 78, 'trackName': 'Otra', 'artistName': 'X', 'instrumental': True, 'plainLyrics': 'la la'}])
        if 'mymemory.translated.net' in u:
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(u).query)['q'][0]
            return await j({'responseStatus': 200, 'responseData': {'translatedText': MT.get(q, q.upper())}})
        if 'wikidata.org' in u and 'wbsearchentities' in u:
            return await j({'search': [{'id': 'Q1', 'label': 'La película', 'description': '2001 film'}, {'id': 'Q2', 'label': 'Sin IMDb', 'description': 'x'}]})
        if 'wikidata.org' in u and 'wbgetentities' in u:
            return await j({'entities': {'Q1': {'claims': {'P345': [{'mainsnak': {'datavalue': {'value': 'tt0123456'}}}],
                                                            'P577': [{'mainsnak': {'datavalue': {'value': {'time': '+2001-05-01T00:00:00Z'}}}}]}},
                                         'Q2': {'claims': {}}}})
        if 'api.opensubtitles.com/api/v1/subtitles' in u:
            if not req.headers.get('api-key'): return await j({'message': 'missing key'}, 401)
            return await j({'data': [{'attributes': {'language': 'es', 'download_count': 50, 'files': [{'file_id': 11, 'file_name': 'pelicula.es.srt'}]}},
                                     {'attributes': {'language': 'en', 'download_count': 90, 'files': [{'file_id': 12, 'file_name': 'movie.en.srt'}]}}]})
        if 'api.opensubtitles.com/api/v1/download' in u:
            fid = json.loads(req.post_data or '{}').get('file_id')
            return await j({'link': 'https://dl.opensubtitles.com/file/%s.srt' % fid})
        if 'dl.opensubtitles.com/file/' in u:
            return await route.fulfill(status=200, headers=dict(CORS, **{'Content-Type': 'text/plain'}), body=SRT_ES if '/11.srt' in u else SRT_EN)
        if 'noembed.com' in u:
            return await j({'title': 'Los Tests - Canción de prueba', 'author_name': 'Los Tests'})
        return await route.fulfill(status=404, headers=CORS, body='')
    for pat in ['https://lrclib.net/**', 'https://api.mymemory.translated.net/**', 'https://www.wikidata.org/**',
                'https://api.opensubtitles.com/**', 'https://dl.opensubtitles.com/**', 'https://noembed.com/**']:
        await ctx.route(pat, handle)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])

        print('== ten languages: Spanish grammar, Arabic right to left, Hindi romanized, a German skill check')
        ctx, pg = await new_page(b, speech=True)
        await login(pg, 'Polyglot Pat')
        langs = await pg.evaluate("PG.app.state.content.enabled")
        ok(sorted(langs) == sorted(['en', 'pt', 'zh', 'es', 'fr', 'de', 'hi', 'ar', 'ru', 'he']), 'all ten languages are taught (%s)' % ','.join(langs))
        await pg.evaluate("PG.learner.setCourse('en', 'es')"); await pg.goto(URL + '#/setup/course'); await pg.wait_for_timeout(400)
        await complete_setup(pg)
        await pg.goto(URL + '#/path'); await pg.wait_for_timeout(500)
        ok(await pg.query_selector('.pg-path') is not None or await pg.query_selector('.pg-unit') is not None, 'the Spanish path opens')
        await pg.goto(URL + '#/lesson/greetings:grammar'); await pg.wait_for_timeout(600)
        note = await pg.evaluate("document.body.innerText")
        ok('Ser' in note and 'to be' in note, 'the first grammar lesson explains ser')
        tr = await play(pg); ok(tr[-1] == 'end', 'Spanish grammar lesson played to the end (%d steps)' % len(tr))
        await pg.goto(URL + '#/lesson/numbers:grammar'); await pg.wait_for_timeout(500)
        n = await pg.evaluate("(window.__PG_TEST__.player.session.exercises || []).filter(e => !e.noScore && e.type !== 'note' && e.type !== 'intro').length")
        ok(n >= 5, 'topics with few exercises are topped up with review (%d scored)' % n)
        await pg.evaluate("PG.learner.setCourse('en', 'ar')"); await pg.goto(URL + '#/setup/course'); await pg.wait_for_timeout(400)
        await complete_setup(pg)
        await pg.goto(URL + '#/lesson/greetings:grammar'); await pg.wait_for_timeout(600)
        seen_rtl = seen_roman = False
        for _ in range(14):
            e = await pg.evaluate("window.__PG_TEST__.player.current()")
            if e and e.get('type') == 'pick' and (e.get('prompt') or {}).get('gap'):
                seen_rtl = seen_rtl or await pg.evaluate("!!document.querySelector('.pg-quiz-stage [lang=\"ar-SA\"][dir=\"rtl\"], .pg-quiz-stage [dir=\"rtl\"][lang^=\"ar\"]')")
                seen_roman = seen_roman or await pg.evaluate("!!document.querySelector('.pg-quiz-stage .pg-roman')")
            if await pg.evaluate("m => window.__pgStep(m)", 'right') in ('end', 'empty'): break
        ok(seen_rtl, 'Arabic gaps are written right to left')
        ok(seen_roman, 'Arabic exercises show a romanization')
        await pg.evaluate("PG.learner.setCourse('en', 'hi')"); await pg.goto(URL + '#/setup/course'); await pg.wait_for_timeout(400)
        await complete_setup(pg)
        await pg.goto(URL + '#/vocab'); await pg.wait_for_timeout(600)
        roman = await pg.evaluate("[...document.querySelectorAll('.pg-roman')].slice(0, 5).map(x => x.textContent)")
        ok(len(roman) > 0 and any(any(ch in r for ch in 'āīūṭḍṇṃ') or r.isascii() for r in roman), 'Hindi words come with IAST (%s)' % roman[:3])
        await pg.evaluate("PG.learner.setCourse('en', 'de')"); await pg.goto(URL + '#/setup/course'); await pg.wait_for_timeout(400)
        await complete_setup(pg)
        bank = await pg.evaluate("(() => { const b = PG.app.state.content.checkBank('de'); return [b.length, new Set(b.map(i => i.area)).size, b.filter(i => i.type === 'single').every(i => +i.answer < i.options.length)]; })()")
        ok(bank[0] > 3000 and bank[1] == 6 and bank[2], 'German check bank unpacked: %d items, %d areas, keys inside the options' % (bank[0], bank[1]))
        await pg.goto(URL + '#/check'); await pg.wait_for_timeout(500)
        res = await check_run(pg, 0.7)
        ok(res.startswith('left:#/check/results/'), 'a German skill check runs to its results')
        errs = [e for e in pg.errs if 'PAGEERROR' in e]
        ok(not errs, 'no page errors (%s)' % errs[:2])

        print('== Edit content: warning, confirmation, applied, kept per learner, exported')
        ctx, pg = await new_page(b, speech=True)
        await login(pg, 'Editor Eva')
        co = await pg.evaluate("PG.app.state.course ? PG.learner.course && PG.app.state.content && [PG.learner.settings().native, PG.learner.settings().target] : null")
        await pg.click('.pg-avatar-btn, .pg-nav-avatar, button.pg-avatar', timeout=3000) if await pg.query_selector('.pg-avatar-btn, .pg-nav-avatar, button.pg-avatar') else None
        await pg.wait_for_timeout(200)
        has_menu = await pg.query_selector('.pg-menu-item:has-text("Edit content"), .pg-pop a:has-text("Edit content"), button:has-text("Edit content")')
        ok(has_menu is not None, 'the avatar menu offers Edit content')
        await pg.keyboard.press('Escape')
        await pg.goto(URL + '#/edit/word'); await pg.wait_for_timeout(500)
        gate = await pg.query_selector('.pg-edit-gate')
        ok(gate is not None, 'a warning dialog comes first')
        go = await pg.query_selector('.pg-edit-gate .pg-btn.is-primary')
        ok(await go.is_disabled(), 'its button stays disabled until the box is ticked')
        ok('cannot be undone' in (await gate.inner_text()).lower() or 'final' in (await gate.inner_text()).lower() or 'irreversible' in (await gate.inner_text()).lower(),
           'it says the corrections are final')
        await pg.click('.pg-edit-gate input[type=checkbox]'); await go.click(); await pg.wait_for_timeout(300)
        await pg.fill('.pg-edit-search', 'hello'); await pg.wait_for_timeout(500)
        await pg.click('.pg-edit-row[data-ref="hello"]'); await pg.wait_for_timeout(300)
        tg = await pg.evaluate("PG.learner.settings().target")
        inp = await pg.query_selector('.pg-edit-input[data-field="t.%s"]' % tg)
        old = await inp.input_value()
        await inp.fill('Olá olá (corrigido)'); await pg.click('.pg-edit-form .pg-btn.is-primary'); await pg.wait_for_timeout(300)
        conf = await pg.query_selector('.pg-edit-confirm')
        ok(conf is not None and old in await conf.inner_text() and 'corrigido' in await conf.inner_text(), 'the confirmation shows the old and the new text')
        save = await pg.query_selector('.pg-edit-confirm .pg-btn.is-danger')
        ok(await save.is_disabled(), 'saving needs a second tick')
        await pg.click('.pg-edit-confirm input[type=checkbox]'); await save.click(); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("PG.app.state.content.word.hello.t[PG.learner.settings().target]") == 'Olá olá (corrigido)', 'the correction is applied to the course')
        ok(await pg.evaluate("PG.learner.edits().length") == 1, 'and saved in the profile')
        await pg.goto(URL + '#/edit/ui'); await pg.wait_for_timeout(400)
        ok(await pg.query_selector('.pg-edit-gate') is None, 'no second warning in the same visit')
        await pg.fill('.pg-edit-search', 'nav.path'); await pg.wait_for_timeout(500)
        await pg.click('.pg-edit-row[data-ref="nav.path"]'); await pg.wait_for_timeout(300)
        await pg.fill('.pg-edit-input[data-field="en"]', 'My road'); await pg.click('.pg-edit-form .pg-btn.is-primary'); await pg.wait_for_timeout(300)
        await pg.click('.pg-edit-confirm input[type=checkbox]'); await pg.click('.pg-edit-confirm .pg-btn.is-danger'); await pg.wait_for_timeout(500)
        ok('My road' in await pg.inner_text('.pg-nav'), 'an interface text corrected in place (navigation)')
        await pg.goto(URL + '#/edit/mine'); await pg.wait_for_timeout(400)
        ok(len(await pg.query_selector_all('.pg-edit-log-row')) == 2, 'My corrections lists both')
        async with pg.expect_download() as d:
            await pg.click('.pg-btn:has-text("Download")')
        data = json.load(open(await (await d.value).path()))
        ok(data['schema'] == 'polyglotr/edits@1' and len(data['edits']) == 2, 'corrections exported as JSON')
        await pg.evaluate("PG.learner.logout()"); await pg.goto(URL + '#/'); await pg.wait_for_selector('.pg-name-input')
        await pg.fill('.pg-name-input', 'Other Otto'); await pg.click('.pg-login .pg-btn.is-primary'); await pg.wait_for_timeout(800)
        if '#/setup' in pg.url: await complete_setup(pg)
        ok(await pg.evaluate("PG.app.state.content.word.hello.t.pt") != 'Olá olá (corrigido)' and 'My road' not in await pg.inner_text('.pg-nav'),
           'another learner on the same device sees the original course')
        await pg.evaluate("PG.learner.logout()"); await pg.goto(URL + '#/'); await pg.wait_for_selector('.pg-name-input')
        await pg.fill('.pg-name-input', 'Editor Eva'); await pg.click('.pg-login .pg-btn.is-primary'); await pg.wait_for_timeout(900)
        ok(await pg.evaluate("PG.app.state.content.word.hello.t[PG.learner.settings().target]") == 'Olá olá (corrigido)' and 'My road' in await pg.inner_text('.pg-nav'),
           'signing in again brings the corrections back')
        errs = [e for e in pg.errs if 'PAGEERROR' in e]
        ok(not errs, 'no page errors (%s)' % errs[:2])

        print('== Songs & films (web services simulated)')
        ctx, pg = await new_page(b, speech=True)
        log = []; await web_services(ctx, log)
        await login(pg, 'Music Max')
        await pg.evaluate("PG.learner.setCourse('en', 'es')"); await pg.goto(URL + '#/setup/course'); await pg.wait_for_timeout(400)
        await complete_setup(pg)
        ok(await pg.query_selector('.pg-nav a[href="#/media"], .pg-nav a[href^="#/media"]') is not None, 'Songs & films is in the navigation')
        await pg.goto(URL + '#/media/library'); await pg.wait_for_timeout(500)
        samples = await pg.query_selector_all('.pg-media-item-main')
        ok(len(samples) >= 3, 'samples from the course dialogues (%d)' % len(samples))
        await samples[0].click(); await pg.wait_for_timeout(600)
        ok('#/play/' in pg.url and len(await pg.query_selector_all('.pg-lyric')) >= 2, 'a sample opens in the player')
        await pg.goto(URL + '#/media/music'); await pg.wait_for_timeout(400)
        await pg.fill('.pg-media-page input[type=search], .pg-page input.pg-input[type=search]', 'Los Tests Canción')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(800)
        res = await pg.query_selector_all('.pg-media-result')
        ok(len(res) == 1, 'LRCLIB results (instrumental versions left out): %d' % len(res))
        ok(any('lrclib.net/api/search' in x[1] for x in log), 'the lyrics search went to LRCLIB')
        await res[0].click(); await pg.wait_for_timeout(1500)
        ok('#/play/' in pg.url, 'the song opens after its lines are translated')
        mm = [x for x in log if 'mymemory' in x[1]]
        ok(len(mm) == 4, 'MyMemory asked once per distinct line (%d requests for 5 lines)' % len(mm))
        ok(all('langpair=es%7Cen' in x[1] or 'langpair=es|en' in x[1] for x in mm), 'from Spanish to English')
        lines = await pg.query_selector_all('.pg-lyric')
        ok(len(lines) == 5, 'five synced lines')
        await pg.evaluate("(() => { const s = document.querySelector('.pg-media-level'); s.value = 0; s.dispatchEvent(new Event('input')); })()"); await pg.wait_for_timeout(200)
        modes0 = await pg.evaluate("[...document.querySelectorAll('.pg-lyric')].map(l => l.dataset.mode)")
        await pg.evaluate("(() => { const s = document.querySelector('.pg-media-level'); s.value = 10; s.dispatchEvent(new Event('input')); })()"); await pg.wait_for_timeout(200)
        modes10 = await pg.evaluate("[...document.querySelectorAll('.pg-lyric')].map(l => l.dataset.mode)")
        ok(all(m != 'target' for m in modes0) and all(m == 'target' for m in modes10), 'level 0: my language; level 10: all in Spanish (%s / %s)' % (modes0, modes10))
        ok('Hello, how are you?' in await pg.inner_text('.pg-lyrics'), 'the translation under each line')
        await pg.evaluate("(() => { const s = document.querySelector('.pg-media-level'); s.value = 5; s.dispatchEvent(new Event('input')); })()"); await pg.wait_for_timeout(200)
        modes5 = await pg.evaluate("[...document.querySelectorAll('.pg-lyric')].map(l => l.dataset.mode)")
        ok(0 < sum(m == 'target' for m in modes5) < 5 or any(m == 'mixed' for m in modes5), 'level 5: a mix (%s)' % modes5)
        await pg.evaluate("(() => { const s = document.querySelector('.pg-media-level'); s.value = 10; s.dispatchEvent(new Event('input')); })()"); await pg.wait_for_timeout(200)
        w = await pg.query_selector('.pg-lyric .pg-lyric-word')
        ok(w is not None, 'known words can be tapped')
        if w:
            await w.click(); await pg.wait_for_timeout(200)
            pop = await pg.query_selector('.pg-lyric-pop')
            ok(pop is not None, 'a gloss pops up')
            n0 = await pg.evaluate("Object.keys(PG.learner.course().cards).length")
            add = await pg.query_selector('.pg-lyric-pop .pg-btn:not([disabled])')
            if add:
                await add.click(); await pg.wait_for_timeout(200)
                ok(await pg.evaluate("Object.keys(PG.learner.course().cards).length") == n0 + 1, 'the word goes to the flashcards')
        await pg.click('.pg-media-check:has-text("gap") input, .pg-media-check >> nth=1'); await pg.wait_for_timeout(200)
        ok(len(await pg.query_selector_all('.pg-lyric-gap')) >= 1, 'gap mode hides a word per line')
        await pg.click('.pg-lyric >> nth=2'); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("document.querySelector('.pg-lyric.is-active') && document.querySelector('.pg-lyric.is-active').dataset.i") == '2', 'tapping a line jumps there (the clock follows)')
        await pg.click('.pg-media-controls .pg-btn:has-text("+0.5")'); await pg.wait_for_timeout(100)
        ok('+0.5' in await pg.inner_text('.pg-media-controls'), 'timing offset nudged')
        await pg.goto(URL + '#/media/films'); await pg.wait_for_timeout(400)
        await pg.fill('.pg-page input[type=search]', 'La película'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(800)
        fr = await pg.query_selector_all('.pg-media-result')
        ok(len(fr) == 1, 'Wikidata films with an IMDb id only (%d)' % len(fr))
        await fr[0].click(); await pg.wait_for_timeout(700)
        ok(await pg.query_selector('.pg-media-upload, input[type=file]') is not None, 'without an OpenSubtitles key: upload your own subtitle files')
        await pg.evaluate("PG.util.store.set('mediaKeys', { os: 'TESTKEY', osUser: '', osPass: '', mmEmail: '' })")
        await pg.goto(URL + '#/media/films'); await pg.wait_for_timeout(400)
        await pg.fill('.pg-page input[type=search]', 'La película'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(800)
        await (await pg.query_selector_all('.pg-media-result'))[0].click(); await pg.wait_for_timeout(900)
        ok(any('api.opensubtitles.com/api/v1/subtitles' in x[1] and x[2].get('api-key') == 'TESTKEY' for x in log), 'subtitles searched with the API key')
        get = await pg.query_selector('.pg-btn:has-text("subtitles")')
        if get:
            await get.click(); await pg.wait_for_timeout(1200)
        ok('#/play/' in pg.url and 'station' in (await pg.inner_text('.pg-lyrics')).lower(), 'subtitles in both languages downloaded and aligned')
        await pg.goto(URL + '#/media/library'); await pg.wait_for_timeout(400)
        ok(len(await pg.query_selector_all('.pg-media-list .pg-icon-btn')) >= 2, 'the song and the film are in my library')
        errs = [e for e in pg.errs if 'PAGEERROR' in e]
        ok(not errs, 'no page errors (%s)' % errs[:2])

        print('== natural voice service (simulated) and the fallback to the device voice')
        ctx, pg = await new_page(b, speech=True)
        tts = []; audio = wav(); state = {'fail': False}
        async def voice(route):
            req = route.request
            if req.method == 'OPTIONS': return await route.fulfill(status=204, headers=CORS)
            tts.append(json.loads(req.post_data or '{}'))
            if state['fail']: return await route.fulfill(status=503, headers=CORS, body='down')
            await route.fulfill(status=200, headers=dict(CORS, **{'Content-Type': 'audio/wav'}), body=audio)
        await ctx.route('http://localhost:8880/**', voice)
        await login(pg, 'Voice Vic')
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(500)
        ok(await pg.query_selector('.pg-voice-tier .pg-chip') is not None, 'Settings shows how natural the device voice is')
        await pg.fill('.pg-natural-url', 'http://localhost:8880/v1')
        await pg.click('.pg-natural-box .pg-media-check input'); await pg.wait_for_timeout(100)
        await pg.click('.pg-natural-box .pg-btn:has-text("Test")'); await pg.wait_for_timeout(900)
        ok('kb' in (await pg.inner_text('.pg-natural-msg')).lower() or 'KB' in await pg.inner_text('.pg-natural-msg'), 'the test reaches the service (%s)' % await pg.inner_text('.pg-natural-msg'))
        ok(len(tts) >= 1 and tts[0].get('voice') == 'af_heart' and tts[0].get('input') == 'Hello!', 'an OpenAI-style speech request')
        n_dev = await pg.evaluate("window.__spoken.length"); n_tts = len(tts)
        tg = await pg.evaluate("PG.learner.settings().target")
        await pg.evaluate("PG.speech.speak(PG.app.state.content.word.water.t[PG.learner.settings().target], PG.learner.settings().target, { explicit: true })"); await pg.wait_for_timeout(600)
        ok(len(tts) == n_tts + 1 and await pg.evaluate("window.__spoken.length") == n_dev, 'words are spoken by the natural voice (%s), not the device' % tg)
        ok(tts[-1]['input'].endswith('.'), 'a lone word ends with a full stop so it sounds finished (%s)' % tts[-1]['input'])
        await pg.evaluate("PG.speech.speak(PG.app.state.content.word.water.t[PG.learner.settings().target], PG.learner.settings().target, { explicit: true })"); await pg.wait_for_timeout(400)
        ok(len(tts) == n_tts + 1, 'the same text again comes from the cache')
        state['fail'] = True
        await pg.evaluate("PG.speech.speak(PG.app.state.content.word.bread.t[PG.learner.settings().target], PG.learner.settings().target, { explicit: true })"); await pg.wait_for_timeout(700)
        ok(await pg.evaluate("window.__spoken.length") == n_dev + 1, 'service down: the device voice takes over')
        await pg.evaluate("PG.learner.setCourse('en', 'ru')"); await pg.wait_for_timeout(100)
        n_tts = len(tts); n_dev = await pg.evaluate("window.__spoken.length")
        await pg.evaluate("PG.speech.natural.reset(); PG.speech.speak('Привет', 'ru', { explicit: true })"); await pg.wait_for_timeout(500)
        ok(len(tts) == n_tts, 'languages without a natural voice (Russian) use the device voice')
        errs = [e for e in pg.errs if 'PAGEERROR' in e]
        ok(not errs, 'no page errors (%s)' % errs[:2])

        await save_coverage('e2e_content')
        await b.close()
    print('\nCONTENT E2E: %d failed' % len(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
