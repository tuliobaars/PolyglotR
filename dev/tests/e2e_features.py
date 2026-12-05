"""End to end tests of the 2.2 features on the standalone page (Playwright + Chromium).

    python3 dev/tests/e2e_features.py

Covers: the mute button (automatic speech and effects silenced, speaker buttons still play, in the nav
and in the lesson bar), the voice speed pill (1x / 0.75x / 0.5x, per language, Chinese slower), syllable
by syllable playback; Mandarin pronunciation with tones: recogniser text compared in pinyin (segments and
tones), and the tone coach with Chromium's fake microphone fed synthetic WAV voices (right and wrong tone,
hum); HSK progress (vocabulary filter, progress card, read / heard / said / written marks); the interface
in all ten languages with right-to-left Arabic and Hebrew (no overflow, mirrored arrows, language kept
per learner); usage and engagement events (Settings > Your usage, the switch that turns them off).
"""
import asyncio, json, os, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from e2e_common import new_page, login, play, complete_setup, save_coverage, URL, SPEECH_STUB, DRIVER, ROOT
from playwright.async_api import async_playwright

fails = []
def ok(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond: fails.append(msg)

async def zh_course(pg):
    await pg.evaluate("PG.learner.setCourse('en', 'zh')"); await pg.goto(URL + '#/setup/course'); await pg.wait_for_timeout(400)
    await complete_setup(pg)

async def to_exercise(pg, kind, limit=80):
    """Answer the current lesson until an exercise of this type is on screen (True) or the lesson ends."""
    for _ in range(limit):
        t = await pg.evaluate("(() => { const e = window.__PG_TEST__.player && window.__PG_TEST__.player.current(); return e && e.type; })()")
        if t == kind and not await pg.query_selector('.pg-feedback'): return True
        if await pg.evaluate("m => window.__pgStep(m)", 'right') in ('end', 'empty'): return False
    return False

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        print('== mute: nothing plays by itself, speaker buttons still do; effects follow')
        ctx, pg = await new_page(b, speech=True)
        await login(pg, 'Mute Mia')
        await pg.goto(URL + '#/lesson/greetings:words1'); await pg.wait_for_timeout(600)
        await to_exercise(pg, 'pick'); await pg.wait_for_timeout(700)      # spoken prompts start after a short delay
        n0 = await pg.evaluate("window.__spoken.length")
        ok(n0 > 0, 'sound on: new words and prompts are read aloud (%d)' % n0)
        ok(await pg.query_selector('.pg-quiz-top .pg-sound-btn') is not None, 'the mute button is in the lesson bar too')
        await pg.click('.pg-quiz-top .pg-sound-btn'); await pg.wait_for_timeout(200)
        ok(await pg.evaluate("PG.speech.isMuted() && !PG.fx.sound.enabled()"), 'muted: speech and sound effects off')
        ok(await pg.evaluate("document.querySelector('.pg-quiz-top .pg-sound-btn').getAttribute('aria-pressed')") == 'true', 'the button shows it (aria-pressed)')
        n1 = await pg.evaluate("window.__spoken.length")
        for _ in range(6): await pg.evaluate("m => window.__pgStep(m)", 'right')
        ok(await pg.evaluate("window.__spoken.length") == n1, 'muted: no automatic speech while answering')
        btn = await pg.query_selector('.pg-quiz-stage .pg-speak')
        if btn:
            await btn.click(); await pg.wait_for_timeout(150)
            ok(await pg.evaluate("window.__spoken.length") == n1 + 1, 'muted: a speaker button still plays when tapped')
        await pg.goto(URL + '#/path'); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("document.querySelector('.pg-nav .pg-sound-btn').classList.contains('is-muted')"), 'the nav button shows the muted state after the lesson')
        await pg.reload(); await pg.wait_for_timeout(900)
        ok(await pg.evaluate("PG.speech.isMuted()"), 'muted stays muted after a reload')
        await pg.click('.pg-nav .pg-sound-btn'); await pg.wait_for_timeout(150)
        ok(await pg.evaluate("!PG.speech.isMuted() && PG.fx.sound.enabled()"), 'unmuted: speech and effects back')
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(500)
        await pg.click('.pg-setting:has-text("Sound effects") .pg-switch'); await pg.wait_for_timeout(150)
        ok(await pg.evaluate("!PG.fx.sound.enabled() && !PG.speech.isMuted()"), 'Settings: sound effects off on their own')
        await pg.click('.pg-setting:has-text("Mute everything") .pg-switch'); await pg.wait_for_timeout(150)
        ok(await pg.evaluate("PG.speech.isMuted()"), 'Settings: mute everything')
        await pg.click('.pg-setting:has-text("Mute everything") .pg-switch'); await pg.wait_for_timeout(150)

        print('== voice speed (1x, 0.75x, 0.5x), syllable by syllable')
        sp = await pg.query_selector('.pg-setting:has-text("Speech speed") .pg-seg')
        ok(sp is not None and await pg.evaluate("document.querySelectorAll('.pg-setting .pg-seg button.is-on')[0] !== undefined"), 'speed in Settings')
        await pg.goto(URL + '#/lesson/greetings:words2'); await pg.wait_for_timeout(500)
        lab = await pg.inner_text('.pg-speed-btn')
        await pg.click('.pg-speed-btn'); await pg.wait_for_timeout(150)
        lab2 = await pg.inner_text('.pg-speed-btn')
        ok(lab.strip() == '1×' and lab2.strip() == '0.75×', 'the lesson bar speed pill cycles (%s -> %s)' % (lab.strip(), lab2.strip()))
        ok(await pg.evaluate("PG.learner.settings().speed.pt") == 0.75 and await pg.evaluate("window.__spokenRates.slice(-1)[0]") == 0.75, 'saved for Portuguese and used by the voice')
        await pg.click('.pg-speed-btn'); await pg.click('.pg-speed-btn'); await pg.wait_for_timeout(100)
        ok(await pg.evaluate("PG.speech.speedFor('pt')") == 1, 'back to 1x after 0.5x')
        await zh_course(pg)
        ok(await pg.evaluate("PG.speech.speedFor('zh')") == 0.75, 'Chinese starts at 0.75x')
        await pg.goto(URL + '#/lesson/greetings:words1'); await pg.wait_for_timeout(600)
        syl = None
        for _ in range(40):                      # the first new word with two syllables or more
            if not await to_exercise(pg, 'intro'): break
            syl = await pg.query_selector('.pg-quiz-stage .pg-speak.is-syll')
            if syl: break
            await pg.evaluate("m => window.__pgStep(m)", 'right')
        await pg.wait_for_timeout(600)          # let the intro's own autoplay (the whole word) finish first
        n0 = await pg.evaluate("window.__spoken.length")
        if syl:
            await syl.click(); await pg.wait_for_timeout(1200)
            said = await pg.evaluate("n => window.__spoken.slice(n)", n0)
            ok(len(said) >= 2 and all(len(x) == 1 for x in said), 'syllable by syllable: %s' % said)
        else:
            ok(False, 'the syllable button is shown for Chinese words of two syllables or more')

        print('== Mandarin pronunciation: recogniser text compared in pinyin (segments and tones)')
        await pg.goto(URL + '#/speak/speak'); await pg.wait_for_timeout(600)
        await pg.click('.pg-speak-picker .pg-preset >> nth=0'); await pg.wait_for_timeout(200)      # 你好
        target = await pg.evaluate("document.querySelector('.pg-studio .pg-prompt-text').textContent")
        await pg.evaluate("window.__heard = '你号'")
        await pg.click('.pg-studio .pg-speak-actions .pg-btn >> nth=0'); await pg.wait_for_timeout(300)
        chips = await pg.evaluate("Array.from(document.querySelectorAll('.pg-speak-result .pg-tone-chip')).map(c => c.className)")
        ok(target == '你好' and len(chips) == 2 and 'is-good' in chips[0] and 'is-warn' in chips[1], 'heard 你号 for 你好: right sounds, wrong tone on the 2nd syllable (%s)' % chips)
        txt = await pg.inner_text('.pg-speak-result')
        ok('hào' in txt and 'Tones 50%' in txt and 'Sounds 100%' in txt, 'feedback names the tone heard and scores sounds and tones apart')
        await pg.evaluate("window.__heard = '你好'")
        await pg.click('.pg-studio .pg-speak-actions .pg-btn >> nth=0'); await pg.wait_for_timeout(300)
        ok('100%' in await pg.inner_text('.pg-speak-score'), 'right tones: 100%')
        ok(await pg.evaluate("PG.learner.wordSkills('hello').speak"), 'the word is marked as said')
        await pg.evaluate("delete window.__heard")
        await ctx.close()

        print('== tone coach with a (fake) microphone: pitch, tone verdicts, hum')
        tmp = tempfile.mkdtemp()
        wav4, wav2 = os.path.join(tmp, 't4.wav'), os.path.join(tmp, 't2.wav')
        for f, tn, hz in [(wav4, '4', '190'), (wav2, '2', '130')]:
            subprocess.run(['node', os.path.join(ROOT, 'dev', 'tests', 'make_tone_wav.mjs'), f, tn, hz], check=True, capture_output=True)
        for wav, tone in [(wav4, 4), (wav2, 2)]:
            mic = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + wav, '--autoplay-policy=no-user-gesture-required'])
            mctx = await mic.new_context(viewport={'width': 1280, 'height': 900}, permissions=['microphone'])
            mp = await mctx.new_page(); mp.errs = []
            mp.on('pageerror', lambda e: mp.errs.append(str(e)))
            await mp.add_init_script(SPEECH_STUB); await mp.add_init_script(DRIVER)
            await login(mp, 'Tone Tao %d' % tone)
            await zh_course(mp)
            await mp.goto(URL + '#/speak/tones'); await mp.wait_for_timeout(700)
            ok(await mp.query_selector('.pg-coach-svg') is not None, 'tone coach drawn with the target tone shapes (tone %d voice)' % tone)
            idx = {4: 3, 2: 1}[tone]                    # 骂 mà / 麻 má
            for pick, expect in [(idx, 100), (0, 0)]:   # the right syllable, then 妈 mā (tone 1)
                await mp.click('.pg-speak-picker .pg-preset >> nth=%d' % pick); await mp.wait_for_timeout(300)
                await mp.click('.pg-coach .pg-btn.is-primary'); await mp.wait_for_timeout(2600)
                if await mp.evaluate("!!document.querySelector('.pg-coach .pg-btn.is-listening')"):
                    await mp.click('.pg-coach .pg-btn.is-primary'); await mp.wait_for_timeout(600)
                res = await mp.evaluate("window.__PG_TEST__.coach || null")
                got = res and res['analysis']['tones']
                score = res and res['verdict'] and res['verdict']['score']
                ok(got == [tone] and score == expect, 'voice with tone %d on preset %d: heard tone %s, score %s (expected %d)' % (tone, pick, got, score, expect))
                if expect == 0: ok(await mp.query_selector('.pg-coach-tip') is not None and await mp.query_selector('.pg-coach-mine') is not None, 'a wrong tone shows the learner contour and a tip')
            await mp.click('.pg-coach .pg-btn:has-text("Hum")'); await mp.wait_for_timeout(300)
            ok(not mp.errs, 'no page errors with the microphone (%s)' % mp.errs[:2])
            ok(await mp.evaluate("PG.tones.voice.ref()") is not None, 'the learner voice range was learnt (%s Hz)' % await mp.evaluate("PG.tones.voice.ref()"))
            await mic.close()

        print('== HSK progress: filter, card, read / heard / said / written marks')
        ctx, pg = await new_page(b, speech=True)
        await login(pg, 'Hsk Hu')
        await zh_course(pg)
        await pg.goto(URL + '#/lesson/greetings:words1'); await pg.wait_for_timeout(500)
        tr = await play(pg)
        ok(tr[-1] == 'end', 'a Mandarin word lesson')
        sk = await pg.evaluate("(() => { const w = PG.learner.course().words || {}; return Object.keys(w).length; })()")
        ok(sk >= 5, 'per-word record of how each word was practised (%d words)' % sk)
        await pg.goto(URL + '#/vocab'); await pg.wait_for_timeout(700)
        ok(await pg.query_selector('.pg-hsk-card') is not None, 'HSK card on the vocabulary page')
        await pg.select_option('select[aria-label="HSK level"]', '1'); await pg.wait_for_timeout(400)
        n1 = await pg.evaluate("document.querySelectorAll('.pg-word-row').length")
        chips = await pg.evaluate("Array.from(document.querySelectorAll('.pg-word-row .pg-hsk-chip')).map(c => c.textContent)")
        ok(n1 >= 100 and all(c == 'HSK 1' for c in chips) and len(chips) == n1, 'HSK 1 filter: %d words, all tagged HSK 1' % n1)
        on = await pg.evaluate("document.querySelectorAll('.pg-word-skills i.is-on').length")
        ok(on >= 3, 'read / heard / said / written marks lit for practised words (%d)' % on)
        await pg.goto(URL + '#/progress'); await pg.wait_for_timeout(700)
        t = await pg.inner_text('.pg-hsk-card')
        ok('HSK 1' in t and 'HSK 2' in t and '302' in t, 'Progress: HSK 1 and 2 card')
        await pg.evaluate("PG.learner.setCourse('en', 'pt')"); await pg.goto(URL + '#/vocab'); await pg.wait_for_timeout(600)
        ok(await pg.query_selector('.pg-hsk-card') is None, 'no HSK card in other courses')
        ok(await pg.evaluate("PG.app.state.content.words.every(w => !w.langs.length)"), 'Chinese-only words (particles, measure words) are not in the Portuguese course')
        await ctx.close()

        print('== the interface in ten languages, right to left for Arabic and Hebrew')
        ctx, pg = await new_page(b, 390, 844, has_touch=True, is_mobile=True)
        await pg.goto(URL); await pg.wait_for_selector('.pg-name-input')
        langs = await pg.evaluate("PG.i18n.available()")
        ok(len(langs) == 10, 'ten interface languages: %s' % langs)
        labels = {}
        for l in langs:
            await pg.evaluate("l => PG.app.setUiLang(l)", l); await pg.wait_for_timeout(250)
            labels[l] = await pg.inner_text('.pg-login .pg-btn')
            over = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            if over > 2: ok(False, '%s landing overflows by %d px' % (l, over))
        ok(len(set(labels.values())) >= 9, 'the start button is translated: %s' % ' | '.join(labels.values()))
        await pg.evaluate("PG.app.setUiLang('ar')"); await pg.wait_for_timeout(300)
        ok(await pg.evaluate("[document.documentElement.dir, document.documentElement.lang]") == ['rtl', 'ar'], 'Arabic: right to left')
        flip = await pg.evaluate("getComputedStyle(document.querySelector('.pg-login .pg-btn .pg-ico.is-dir')).transform")
        ok(flip and flip != 'none', 'arrows are mirrored (%s)' % flip)
        await login(pg, 'Rami')
        ok(await pg.evaluate("[PG.i18n.get(), PG.learner.settings().native, PG.learner.settings().target]") == ['ar', 'ar', 'en'],
           'the interface language chosen before signing in is the language the new learner speaks (Arabic is taught), learning English')
        for route in ['path', 'vocab', 'cards', 'practice', 'speak', 'progress', 'settings', 'lesson/greetings:words1']:
            await pg.goto(URL + '#/' + route); await pg.wait_for_timeout(450)
            over = await pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            miss = await pg.evaluate("document.body.innerText.match(/\\b[a-z]+\\.[a-zA-Z]+\\.[a-zA-Z.]+\\b/g)")
            ok(over <= 2 and not miss, 'Arabic %s: no horizontal overflow (%d px), no untranslated keys %s' % (route, over, miss or ''))
        q = await pg.evaluate("(() => { const s = document.querySelector('.pg-quiz-stage [lang=\"pt-BR\"], .pg-quiz-stage [lang=\"en-US\"]'); return s ? s.getAttribute('dir') : 'none'; })()")
        ok(q in ('ltr', 'none'), 'Latin-script words keep left-to-right inside the Arabic page (%s)' % q)
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(500)
        await pg.select_option('.pg-uilang-select', 'he'); await pg.wait_for_timeout(500)
        ok(await pg.evaluate("[document.documentElement.dir, PG.learner.settings().uiLang]") == ['rtl', 'he'], 'Hebrew from Settings, saved with the learner')
        nav = await pg.inner_text('.pg-tabbar')
        ok('מסלול' in nav, 'Hebrew tab bar: %s' % nav.replace('\n', ' ')[:60])
        await pg.select_option('.pg-uilang-select', ''); await pg.wait_for_timeout(500)
        ok(await pg.evaluate("[document.documentElement.dir, document.documentElement.lang, PG.learner.settings().uiLang === undefined]") == ['rtl', 'ar', True], 'back to the language I speak (Arabic)')
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(400)
        await pg.select_option('.pg-uilang-select', 'de'); await pg.wait_for_timeout(500)
        ok('Einstellungen' in await pg.inner_text('.pg-page-head'), 'German settings page')
        await pg.select_option('.pg-uilang-select', 'ru'); await pg.wait_for_timeout(500)
        ok('Настройки' in await pg.inner_text('.pg-page-head'), 'Russian settings page')
        await pg.select_option('.pg-uilang-select', 'hi'); await pg.wait_for_timeout(500)
        ok('सेटिंग्स' in await pg.inner_text('.pg-page-head'), 'Hindi settings page')
        await pg.select_option('.pg-uilang-select', ''); await pg.wait_for_timeout(300)
        await ctx.close()

        print('== the browser languages choose the interface; the product page picker; theme switch')
        det = {}
        for loc in ['pt-BR', 'he-IL', 'fr-CA', 'ja-JP', 'zh-TW', 'en-GB']:
            c2, p2 = await new_page(b, locale=loc)
            await p2.goto(URL); await p2.wait_for_selector('.pg-hero-langs')
            det[loc] = await p2.evaluate("[PG.i18n.get(), document.documentElement.dir, (document.querySelector('.pg-uilang-pill.is-on') || {}).dataset.lang]")
            await c2.close()
        ok(det == {'pt-BR': ['pt', 'ltr', 'pt'], 'he-IL': ['he', 'rtl', 'he'], 'fr-CA': ['fr', 'ltr', 'fr'], 'ja-JP': ['en', 'ltr', 'en'], 'zh-TW': ['zh', 'ltr', 'zh'], 'en-GB': ['en', 'ltr', 'en']},
           'first visit: the interface language follows the browser (%s)' % det)
        ctx, pg = await new_page(b, locale='pt-BR')
        await pg.goto(URL); await pg.wait_for_selector('.pg-hero-langs')
        ok(await pg.evaluate("[PG.i18n.detect(['iw-IL']), PG.i18n.detect(['ja', 'zh-Hant-TW', 'en']), PG.i18n.detect(['xx', 'de_AT']), PG.i18n.detect([]), PG.i18n.detect(['sw-KE'])]") == ['he', 'zh', 'de', 'en', 'en'],
           'detect(): region and script dropped, old codes mapped, first match wins, English otherwise')
        ok(len(await pg.query_selector_all('.pg-hero-langs .pg-uilang-pill')) == 10, 'the picker lists the ten interface languages')
        ok('Idioma da interface' in await pg.inner_text('.pg-hero-langs-head') and 'navegador' in await pg.inner_text('.pg-hero-langs-note'), 'picker says the language came from the browser')
        tiles = await pg.evaluate("Array.from(document.querySelectorAll('.pg-orbit-tile')).map(t => t.dataset.lang).sort().join(',')")
        ok(tiles == 'ar,de,en,es,fr,he,hi,pt,ru,zh', 'the wheel shows hello in the ten languages (%s)' % tiles)
        ok(await pg.evaluate("document.querySelector('.pg-orbit-tile[data-lang=he] strong').getAttribute('dir')") == 'rtl', 'Hebrew and Arabic greetings run right to left')
        await pg.click('.pg-uilang-pill[data-lang=de]'); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("[PG.i18n.get(), JSON.parse(localStorage.getItem('polyglotr.uiLangPicked'))]") == ['de', True], 'a pill switches the interface and remembers the pick')
        ok('Sprache der Oberfläche' in await pg.inner_text('.pg-hero-langs-head') and 'Browsereinstellungen' not in await pg.inner_text('.pg-hero-langs-note'), 'German picker, no "from your browser" note after a pick')
        await pg.reload(); await pg.wait_for_selector('.pg-hero-langs')
        ok(await pg.evaluate("PG.i18n.get()") == 'de', 'the pick beats the browser language on the next visit')
        await pg.goto(URL + '?lang=ru'); await pg.wait_for_selector('.pg-hero-langs')
        ok(await pg.evaluate("PG.i18n.get()") == 'ru', '?lang=ru in the address forces Russian')
        await ctx.close()
        ctx, pg = await new_page(b, locale='he-IL')
        await login(pg, 'Dana')
        ok(await pg.evaluate("[PG.i18n.get(), PG.learner.settings().native, PG.learner.settings().target]") == ['he', 'he', 'en'],
           'a new learner from a Hebrew browser speaks Hebrew (taught since 2.5) and learns English, in a Hebrew interface')
        await ctx.close()
        ctx, pg = await new_page(b)
        await pg.goto(URL); await pg.wait_for_selector('.pg-theme-btn')
        th = await pg.evaluate("(() => { const b = document.querySelector('.pg-theme-btn'); return [b.innerText.trim(), b.title, b.getAttribute('aria-label'), document.querySelector('#polyglotr').dataset.theme]; })()")
        ok(th == ['Dark', 'Switch to dark mode', 'Switch to dark mode', 'light'], 'theme button says what it turns on: %s' % th)
        await pg.click('.pg-theme-btn'); await pg.wait_for_timeout(300)
        th = await pg.evaluate("(() => { const b = document.querySelector('.pg-theme-btn'); return [b.innerText.trim(), b.title, document.querySelector('#polyglotr').dataset.theme]; })()")
        ok(th == ['Light', 'Switch to light mode', 'dark'], 'dark mode on, the button now offers light (%s)' % th)
        await login(pg, 'Theo')
        await pg.goto(URL + '#/settings'); await pg.wait_for_selector('.pg-theme-seg')
        segs = await pg.evaluate("Array.from(document.querySelectorAll('.pg-theme-seg button')).map(b => b.innerText + (b.classList.contains('is-on') ? '*' : ''))")
        ok(segs == ['Automatic', 'Light', 'Dark*'], 'Settings > Appearance shows the current theme (%s)' % segs)
        await pg.click('.pg-theme-seg button >> nth=1'); await pg.wait_for_timeout(300)
        ok(await pg.evaluate("[document.querySelector('#polyglotr').dataset.theme, JSON.parse(localStorage.getItem('polyglotr.theme'))]") == ['light', 'light'], 'Settings switches to light')
        await pg.click('.pg-theme-seg button >> nth=0'); await pg.wait_for_timeout(300)
        ok(await pg.evaluate("JSON.parse(localStorage.getItem('polyglotr.theme'))") == 'auto', 'and back to automatic (follows the system)')
        errs = [e for e in pg.errs if 'PAGEERROR' in e]
        ok(not errs, 'no page errors (%s)' % errs[:2])
        await ctx.close()

        print('== usage and engagement events')
        ctx, pg = await new_page(b, speech=True)
        await login(pg, 'Usage Uma', objectives=(0,))
        await pg.goto(URL + '#/lesson/greetings:words1'); await pg.wait_for_timeout(500)
        await play(pg)
        await pg.goto(URL + '#/lesson/greetings:words2'); await pg.wait_for_timeout(500)
        for _ in range(3): await pg.evaluate("m => window.__pgStep(m)", 'right')
        await pg.goto(URL + '#/cards'); await pg.wait_for_timeout(500)
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(600)
        kinds = await pg.evaluate("[...new Set(PG.usage.log().map(e => e.k))]")
        for k in ['session', 'view', 'view_end', 'setup', 'objectives', 'lesson_start', 'lesson_end', 'lesson_quit', 'answer']:
            ok(k in kinds, 'event: ' + k)
        sm = await pg.evaluate("PG.usage.summary()")
        ok(sm['lessons'].get('words', {}).get('started') == 2 and sm['lessons']['words']['finished'] == 1 and sm['lessons']['words']['left'] == 1,
           'summary: 2 word lessons started, 1 finished, 1 left (%s)' % sm['lessons'].get('words'))
        ok(await pg.evaluate("PG.usage.log().every(e => !JSON.stringify(e).includes('Usage Uma'))"), 'no learner name in the events')
        ok(await pg.query_selector('.pg-usage-grid .pg-bar-row') is not None, 'Settings > Your usage: time per page and lessons')
        await pg.click('.pg-setting:has-text("Share usage statistics") .pg-switch'); await pg.wait_for_timeout(200)
        n = await pg.evaluate("PG.usage.log().length")
        await pg.goto(URL + '#/path'); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("PG.usage.log().length") == n, 'switched off: no more events')
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(400)
        async with pg.expect_download() as d:
            await pg.click('.pg-btn:has-text("Download usage data")')
        data = json.load(open(await (await d.value).path()))
        ok(data['schema'] == 'polyglotr/usage@1' and len(data['events']) == n, 'usage data downloaded')
        errs = [e for e in pg.errs if 'PAGEERROR' in e]
        ok(not errs, 'no page errors (%s)' % errs[:2])

        print('== no emoji anywhere in the interface')
        EMOJI = r"/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u"
        for route in ['', 'path', 'vocab', 'cards', 'practice', 'speak', 'progress', 'settings', 'about', 'lesson/food:words1']:
            await pg.goto(URL + '#/' + route); await pg.wait_for_timeout(450)
            found = await pg.evaluate("re => { const m = document.body.innerText.match(new RegExp(re.slice(1, -2), 'u')); return m ? m[0] : ''; }", EMOJI)
            ok(not found, 'no emoji on #/%s %s' % (route, found))
        from photo_page import without_photos
        NURL = 'file://' + without_photos(os.path.join(ROOT, 'dev', 'tests', '_nophotos.html'))
        await pg.goto(NURL + '#/practice'); await pg.wait_for_timeout(900)
        ok(await pg.query_selector('.pg-practice-card.is-off:has-text("No word photos")') is not None, 'without photos the picture round is switched off and says why')
        await pg.goto(NURL + '#/about'); await pg.wait_for_timeout(400)
        ok(await pg.query_selector('.pg-credits:has-text("no word photos yet")') is not None, 'About: no photos yet, and how to add them')
        await pg.goto(URL + '#/about'); await pg.wait_for_timeout(600)
        if await pg.query_selector('.pg-credit-details'):
            await pg.click('.pg-credit-details summary'); await pg.wait_for_timeout(300)
            rows = await pg.evaluate("[...document.querySelectorAll('.pg-credit-row')].map(r => r.textContent)")
            ok(len(rows) >= 1 and all('·' in r for r in rows), 'the shipped photos are credited on About (%d)' % len(rows))
            loaded = await pg.evaluate("[...document.querySelectorAll('.pg-credit-row img')].every(i => i.complete && i.naturalWidth === 400)")
            ok(loaded, 'the shipped photos are embedded in the standalone page (400 x 300)')

        print('== word photos (a test copy where every photographable word has one)')
        from photo_page import make as make_photo_page
        photos = os.path.join(ROOT, 'dev', 'tests', '_photos.html'); n_pics = make_photo_page(photos)
        PURL = 'file://' + photos
        ctx, pg = await new_page(b, speech=True)
        await login(pg, 'Photo Pia', url=PURL)
        await pg.goto(PURL + '#/practice/pictures'); await pg.wait_for_timeout(600)
        ex = await pg.evaluate("window.__PG_TEST__.player.current()")
        shown = await pg.evaluate("[...document.querySelectorAll('.pg-quiz-stage .pg-photo img')].map(i => i.complete && i.naturalWidth)")
        ok(ex and (ex.get('instruction') in ('ex.picture', 'ex.recall') or ex['type'] == 'match') and shown and all(w == 400 for w in shown), 'picture round: photos on screen (%s)' % shown[:4])
        tr = await play(pg, limit=60)
        ok(tr[-1] == 'end', 'picture round played to the end (%d steps)' % len(tr))
        await pg.goto(PURL + '#/lesson/food:words1'); await pg.wait_for_timeout(600)
        intro = None
        for _ in range(20):
            intro = await pg.query_selector('.pg-intro .pg-photo.is-intro img')
            if intro: break
            await pg.evaluate("m => window.__pgStep(m)", 'right')
        ok(intro is not None and await intro.evaluate("i => i.naturalWidth") == 400, 'a new word is introduced with its photo')
        pic = await pg.query_selector('.pg-photo')
        ok(pic is not None and 'PolyglotR tests · CC0 · test' in (await pic.get_attribute('title') or ''), 'the photo carries its credit (tooltip)')
        tr = await play(pg, limit=80); ok(tr[-1] == 'end', 'food lesson with photos played to the end')
        await pg.evaluate("(() => { const cd = PG.learner.course(), d = PG.util.dayKey(); Object.keys(cd.cards).forEach(k => delete cd.cards[k]); cd.cards['w:apple'] = Object.assign(PG.engine.newCard(d), { due: d }); PG.learner.save(true); })()")
        await pg.goto(PURL + '#/cards'); await pg.wait_for_timeout(600)
        for _ in range(12):
            await pg.keyboard.press('Space'); await pg.wait_for_timeout(120)
            if await pg.query_selector('.pg-flashcard.is-flipped .pg-fc-face.is-back .pg-photo img'): break
            await pg.keyboard.press('3'); await pg.wait_for_timeout(120)
        ok(await pg.query_selector('.pg-flashcard.is-flipped .pg-fc-face.is-back .pg-photo img') is not None, 'flashcards: the back shows the photo')
        await pg.goto(PURL + '#/vocab'); await pg.wait_for_timeout(700)
        ok(len(await pg.query_selector_all('.pg-word-row .pg-photo.is-thumb')) >= 10 and len(await pg.query_selector_all('.pg-word-row .pg-word-nopic')) > 0,
           'vocabulary: thumbnails, and an empty frame for words without a photo')
        await pg.goto(PURL + '#/about'); await pg.wait_for_timeout(500)
        await pg.click('.pg-credit-details summary'); await pg.wait_for_timeout(300)
        ok(len(await pg.query_selector_all('.pg-credit-row')) == n_pics, 'About: one credit per photo (%d)' % n_pics)
        ok(await pg.query_selector('.pg-credit-row a[href^="https://example.org/test/"]') is not None, 'credits link to the source')
        errs = [e for e in pg.errs if 'PAGEERROR' in e]
        ok(not errs, 'no page errors with photos (%s)' % errs[:2])

        await save_coverage('e2e_features')
        await b.close()
    print('\nFEATURES E2E: %d failed' % len(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
