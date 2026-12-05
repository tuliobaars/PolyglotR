"""Standalone page end to end (inst/standalone/polyglotr.html, opened from disk like a learner would).

    python3 dev/tests/e2e_html.py            # needs: pip install playwright && playwright install chromium

Covers: the first draft's profiles migrated from localStorage; the one-time setup (languages,
objectives, about you, plan) and the positioning test; objective paths (mission first, focus units,
readiness on Home and Progress, recommended practice, role-play lessons); the whole first unit of the
general path; the path popover above the next unit; flashcards; every practice mode; a skill check
with its PDF; the progress page, its PDF and export; another course (with its own setup) and another
interface language; larger characters for Chinese; the performance panel and lite effects; the class
dashboard; logging out and in; phone width and dark mode; no page errors.
"""
import asyncio, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_common import new_page, login, play, check_run, complete_setup, save_coverage, URL
from playwright.async_api import async_playwright

fails = []
def ok(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond: fails.append(msg)

LEGACY = {"users": {"tbaars": {"progress": {"xp": 30, "courses": {"en>pt": {"srs": {"hello": {"box": 3, "due": "2026-01-10"}}, "units": {"greetings": 90, "numbers": 50}}}}},
                    "tulio": {"progress": {"xp": 0}}}}
OUT = os.environ.get('PG_E2E_OUT', '/tmp/pg-e2e')
os.makedirs(OUT, exist_ok=True)
PS = "PG.pathState(PG.app.state.content, PG.app.ctx().course(), PG.learner.course())"

async def continue_lesson(pg):
    await pg.goto(URL + '#/path'); await pg.wait_for_timeout(300)
    await pg.click('.pg-page-head .pg-btn.is-primary'); await pg.wait_for_timeout(400)
    lid = pg.url.split('#/lesson/')[-1]
    return lid, await play(pg)

async def logout(pg):
    await pg.goto(URL + '#/'); await pg.wait_for_timeout(400)
    await pg.click('.pg-avatar'); await pg.wait_for_timeout(150)
    await pg.click('.pg-account-menu .pg-popover-item:last-child'); await pg.wait_for_timeout(500)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx, pg = await new_page(b)

        print('== profiles of the first draft (localStorage) are migrated')
        await pg.goto(URL); await pg.evaluate("d => { localStorage.clear(); localStorage.setItem('polyglotr.profiles', JSON.stringify(d)); }", LEGACY)
        await pg.reload(); await pg.wait_for_selector('.pg-name-input')
        db = await pg.evaluate("JSON.parse(localStorage.getItem('polyglotr.learners'))")
        ok(sorted(db['users'].keys()) == ['tbaars', 'tulio'], 'two draft learners migrated')
        ok(db['users']['tbaars']['xp'] == 30, 'XP kept')
        ok('greetings:review' in db['users']['tbaars']['courses']['en>pt']['lessons'], 'passed unit kept as a passed review')
        await login(pg, 'TBaars', start=False)
        ok('#/setup' not in pg.url, 'a learner with progress from the draft is not forced through the setup')
        ok(await pg.query_selector('.pg-obj-home.is-invite') is not None, '... and is invited to choose an objective on Home')
        await logout(pg)

        print('== one-time setup: languages, objectives, about you, plan, positioning test')
        await login(pg, 'Tara Travel', start=False)
        ok('#/setup' in pg.url, 'a new learner starts with the setup')
        ok(await pg.evaluate("document.querySelectorAll('.pg-setup-step').length") == 4, 'four steps')
        await pg.goto(URL + '#/progress'); await pg.wait_for_timeout(400)
        ok('#/setup' in pg.url, 'the setup comes first, even from another page')
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(400)
        n_obj = await pg.evaluate("document.querySelectorAll('.pg-obj-card').length")
        ok(n_obj == 9, 'eight objectives and the general course (%d cards)' % n_obj)
        for i in [1, 5, 0, 2]: await pg.click(f'.pg-obj-card >> nth={i}')
        ok(await pg.evaluate("document.querySelectorAll('.pg-obj-card.is-on').length") == 3, 'at most three objectives')
        await pg.click('.pg-obj-card >> nth=0'); await pg.wait_for_timeout(200)       # remove "survival"
        preview = await pg.evaluate("Array.from(document.querySelectorAll('.pg-preview-unit')).map(x => x.textContent)")
        ok(preview and 'On the road' in preview[0], 'the preview starts with the travel mission: %s' % preview[:3])
        await pg.screenshot(path=f'{OUT}/setup-objectives.png')
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("document.querySelector('.pg-setup-foot .pg-btn.is-primary').disabled"), 'the level must be chosen')
        await pg.click('.pg-level-pick >> nth=1'); await pg.click('.pg-seg.is-5 button >> nth=2'); await pg.wait_for_timeout(200)
        await pg.click('.pg-setup-foot .pg-btn.is-primary'); await pg.wait_for_timeout(400)
        pace = await pg.inner_text('.pg-plan-pace')
        ok('week' in pace, 'the plan gives a weekly pace for the deadline: ' + pace)
        ok(await pg.query_selector('.pg-plan-choice.is-recommended >> text=Positioning test') is not None, 'the test is recommended to someone who knows a few words')
        # leave in the middle and come back: the setup is saved
        saved = await pg.evaluate("JSON.stringify({o: PG.learner.objectives(), p: PG.learner.plan(), s: PG.learner.info().setupStep})")
        ok(json.loads(saved)['o'] == ['travel', 'work'] and json.loads(saved)['p']['level'] == 1 and json.loads(saved)['s'] == 'plan', 'each step is saved at once: ' + saved)
        await pg.reload(); await pg.wait_for_timeout(1500)
        ok('#/setup' in pg.url and await pg.query_selector('.pg-plan-choices') is not None, 'after a reload the setup resumes at the plan')
        await pg.click('.pg-plan-choice >> nth=0'); await pg.wait_for_timeout(800)
        ok('#/check/quiz' in pg.url, 'the positioning test starts without a self-rating step')
        res = await check_run(pg, 0.8, setup=False)
        ok(res.startswith('left:#/check/results/'), 'positioning test finished')
        await pg.wait_for_timeout(1500)
        ok(await pg.query_selector('.pg-place.is-positioning') is not None, 'the results say where the learner starts')
        await pg.screenshot(path=f'{OUT}/positioning.png')
        pl = await pg.evaluate("PG.learner.course().placement")
        ok(pl and pl['level'] in ('A1+', 'A2', 'B1'), 'placement stored: %s' % pl)
        st = await pg.evaluate(f"(() => {{ const ps = {PS}; return {{ ids: ps.ids.slice(0, 3), focus: ps.nFocus, next: ps.next && ps.next.unit, tested: ps.testedOut.length, status: ps.units.slice(0, 8).map(u => u.status) }}; }})()")
        ok(st['ids'][0] == 'm_travel' and st['focus'] >= 12, 'the path starts with the travel mission and its focus units: %s' % st)
        ok(st['tested'] > 0 and st['next'] not in ('m_travel', 'greetings'), 'units below the placed level are open and Continue goes to the frontier (%s)' % st['next'])

        print('== objective path: Home, Path, Practice, Progress, role-play')
        await pg.goto(URL + '#/'); await pg.wait_for_timeout(900)
        home = await pg.inner_text('.pg-obj-home')
        ok('Travel' in home and 'Work' in home and 'ready' in home, 'Home shows how ready the learner is for each objective')
        await pg.goto(URL + '#/path'); await pg.wait_for_timeout(900)
        ok(await pg.query_selector('.pg-focus-path') is not None and await pg.query_selector('.pg-explore-head') is not None, 'the path has a focus section and "more to explore"')
        h1 = await pg.inner_text('.pg-page-head .pg-h1')
        ok('Travel' in h1 and 'Work' in h1, 'path title: ' + h1)
        ok(await pg.query_selector('.pg-unit.is-mission') is not None, 'mission units are marked')
        # the popover of a lesson node is above the next unit card (the bug of the first screenshot)
        await pg.evaluate("document.querySelector('.pg-unit .pg-node').scrollIntoView({ block: 'center' })"); await pg.wait_for_timeout(300)
        await pg.click('.pg-unit .pg-node >> nth=0'); await pg.wait_for_timeout(500)
        top = await pg.evaluate("(() => { const b = document.querySelector('.pg-node-pop .pg-btn'); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && b.contains(e); })()")
        ok(top, 'the lesson popover and its button are on top of the next unit')
        await pg.screenshot(path=f'{OUT}/path-objectives.png')
        await pg.goto(URL + '#/practice'); await pg.wait_for_timeout(700)
        ok(await pg.evaluate("document.querySelectorAll('.pg-rec-chip').length") >= 2, 'practice modes recommended for the objectives')
        await pg.goto(URL + '#/practice/smart'); await pg.wait_for_timeout(500)
        tr = await play(pg); ok(tr[-1] == 'end', 'personal practice with objective emphasis')
        await pg.goto(URL + '#/lesson/m_travel:roleplay'); await pg.wait_for_timeout(500)
        first = await pg.evaluate("(() => { const s = window.__PG_TEST__.player.session; return s.exercises.map(e => e.instruction).filter(Boolean); })()")
        tr = await play(pg)
        ok(tr[-1] == 'end' and 'ex.reply' in first, 'role-play lesson of the mission (reply to the other person)')
        await pg.goto(URL + '#/progress'); await pg.wait_for_timeout(900)
        ok(await pg.query_selector('.pg-obj-progress') is not None, 'Progress shows the objectives: readiness and target skills')
        ok(await pg.evaluate("document.querySelectorAll('.pg-obj-skill').length") >= 6, 'target vs measured skills')
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(600)
        about = await pg.inner_text('.pg-about-you')
        ok('Travel' in about and 'A few words' in about, 'Settings: you and your goals')
        await pg.reload(); await pg.wait_for_timeout(1200)
        ok(await pg.evaluate("PG.learner.objectives().join(',')") == 'travel,work', 'objectives kept after a reload')
        await logout(pg)
        await login(pg, 'tara travel', start=False)
        ok('#/setup' not in pg.url and await pg.evaluate("PG.learner.plan().horizon") == '3m', 'objectives and plan kept by name after logging in again')
        await logout(pg)

        print('== general path: the whole first unit')
        await login(pg, 'Ana Lima')
        done = []
        for _ in range(9):
            lid, tr = await continue_lesson(pg)
            done.append((lid, tr[-1]))
            if lid.endswith(':review'): break
        ok(all(r == 'end' for _, r in done), 'lessons played to the end: ' + ', '.join(l for l, _ in done))
        ok(done[-1][0] == 'greetings:review' and any(l.endswith(':roleplay') for l, _ in done), 'the unit has a role-play and ends with its review')
        st = await pg.evaluate(f"(() => {{ const ps = {PS}; return {{ open: ps.openUnits, done: ps.doneUnits, badges: Object.keys(PG.learner.profile().badges) }}; }})()")
        ok('numbers' in st['open'] and 'greetings' in st['done'], 'passing the review opens unit 2')
        ok({'first_lesson', 'unit_done'} <= set(st['badges']), 'badges earned: %s' % st['badges'])

        print('== flashcards (spaced repetition)')
        n = await pg.evaluate("(() => { const cd = PG.learner.course(); Object.values(cd.cards).forEach(c => c.due = '2000-01-01'); return Object.keys(cd.cards).length; })()")
        await pg.goto(URL + '#/cards'); await pg.wait_for_timeout(700)
        for i in range(6):
            await pg.keyboard.press('Space'); await pg.wait_for_timeout(80)
            await pg.keyboard.press(str(2 + i % 3)); await pg.wait_for_timeout(80)
        dues = await pg.evaluate("Object.values(PG.learner.course().cards).filter(c => c.due > '2000-01-01').length")
        ok(n >= 10 and dues == 6, f'{n} cards in the deck, 6 reviewed and rescheduled')
        await pg.keyboard.press('Space'); await pg.wait_for_timeout(100); await pg.keyboard.press('1'); await pg.wait_for_timeout(100)
        ok(await pg.evaluate("Object.values(PG.learner.course().cards).some(c => c.lapses > 0)"), '"again" counts a lapse')

        print('== practice: every mode')
        for m in ['smart', 'mistakes', 'grammar', 'sounds', 'idioms', 'writing', 'pictures', 'speed', 'speaking']:
            await pg.goto(URL + '#/practice/' + m); await pg.wait_for_timeout(400)
            tr = await play(pg, mode='wrong' if m == 'grammar' else 'right', limit=60)
            ok(tr[-1] in ('end', 'continued', 'pick') or (m in ('mistakes', 'pictures') and tr[-1] in ('end', 'empty')), f'practice {m}: {tr[-1]} after {len(tr)} steps')
        ok(await pg.evaluate("PG.learner.course().mistakes.length") > 0, 'wrong answers are kept for "fix my mistakes"')

        print('== skill check, PDF report')
        await pg.goto(URL + '#/check'); await pg.wait_for_timeout(500)
        res = await check_run(pg, 0.7)
        ok(res.startswith('left:#/check/results/'), 'check finished')
        await pg.wait_for_timeout(1500)
        async with pg.expect_download() as dl:
            await pg.click('.pg-btn:has-text("PDF")')
        d = await dl.value; f = f'{OUT}/' + d.suggested_filename; await d.save_as(f)
        ok(open(f, 'rb').read(5) == b'%PDF-' and os.path.getsize(f) > 8000, 'check PDF downloaded (%d bytes)' % os.path.getsize(f))

        print('== progress page, PDF and export')
        await pg.goto(URL + '#/progress'); await pg.wait_for_timeout(1200)
        btns = await pg.query_selector_all('.pg-page-head .pg-btn')
        async with pg.expect_download() as dl:
            await btns[0].click()
        d = await dl.value; f = f'{OUT}/' + d.suggested_filename; await d.save_as(f)
        ok(open(f, 'rb').read(5) == b'%PDF-', 'progress PDF downloaded (%d bytes)' % os.path.getsize(f))
        async with pg.expect_download() as dl:
            await btns[1].click()
        d = await dl.value; exp = f'{OUT}/' + d.suggested_filename; await d.save_as(exp)
        ok(json.load(open(exp))['profile']['name'] == 'Ana Lima', 'progress exported as JSON')

        print('== another course (its own setup) and another interface language; larger Chinese')
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(500)
        sels = await pg.query_selector_all('select.pg-input')
        await sels[1].select_option('zh'); await pg.wait_for_timeout(700)
        ok('#/setup/course' in pg.url and await pg.evaluate("document.querySelectorAll('.pg-setup-step').length") == 3, 'a new course opens with its own setup (3 steps)')
        await complete_setup(pg, objectives=(2,), level=0)
        ok(await pg.evaluate("PG.learner.courseKey()") == 'en>zh' and await pg.evaluate("PG.learner.objectives().join()") == 'movies', 'Mandarin course with its objective')
        kinds = set()
        for _ in range(7):                      # the first units have three or four word lessons before the phrases
            lid, tr = await continue_lesson(pg)
            kinds |= set(tr)
            if {'build', 'type'} <= kinds: break
        ok({'build', 'type'} <= kinds, 'Mandarin lessons: tiles and typing (%s)' % sorted(kinds))
        size = await pg.evaluate("""(() => { const e = document.querySelector('.pg-lt.is-scaled'); if (!e) return null;
            return [parseFloat(getComputedStyle(e).fontSize), parseFloat(getComputedStyle(e.parentElement).fontSize)]; })()""")
        await pg.goto(URL + '#/vocab'); await pg.wait_for_timeout(700)
        size = await pg.evaluate("""(() => { const e = document.querySelector('.pg-word-main .pg-lt.is-scaled'); return e ? [parseFloat(getComputedStyle(e).fontSize), parseFloat(getComputedStyle(e.parentElement).fontSize)] : null; })()""")
        ok(size and size[0] > size[1] * 1.15, 'Chinese characters are drawn larger than the text around them (%s)' % size)
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(500)
        await pg.click('.pg-setting:has-text("Character size") .pg-seg button >> nth=2'); await pg.wait_for_timeout(300)
        await pg.goto(URL + '#/vocab'); await pg.wait_for_timeout(600)
        size2 = await pg.evaluate("""(() => { const e = document.querySelector('.pg-word-main .pg-lt.is-scaled'); return parseFloat(getComputedStyle(e).fontSize); })()""")
        ok(size2 > size[0] * 1.2, 'Settings > Character size makes them larger still (%s -> %s px)' % (size[0], size2))
        ok(await pg.evaluate("Object.keys(PG.learner.course('en>pt').lessons).length") >= 8, 'the Portuguese course kept its progress')
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(400)
        sels = await pg.query_selector_all('select.pg-input')
        await sels[0].select_option('pt'); await pg.wait_for_timeout(700)
        await complete_setup(pg)
        ok(await pg.evaluate("document.documentElement.lang") == 'pt', 'interface in Portuguese')
        nav = await pg.inner_text('.pg-nav-links')
        ok('Trilha' in nav and 'Vocabulário' in nav, 'navigation translated: ' + nav.replace('\n', ' ')[:80])

        print('== performance panel and lite effects')
        await pg.goto(URL + '#/settings'); await pg.wait_for_timeout(800)
        ok(await pg.query_selector('.pg-perf-grid') is not None, 'Settings shows the performance report')
        rep = await pg.evaluate("PG.perf.report()")
        ok(rep['boot']['firstView'] and rep['views']['n'] > 5 and rep['fps']['idle'], 'telemetry: first view %s ms, %s views, %s fps at rest' % (rep['boot']['firstView'], rep['views']['n'], rep['fps']['idle']))
        await pg.click('.pg-card:has(.pg-perf-grid) .pg-seg button >> nth=2'); await pg.wait_for_timeout(300)
        ok(await pg.evaluate("document.documentElement.classList.contains('pg-lite')"), 'lite effects switch on')
        await pg.click('.pg-card:has(.pg-perf-grid) .pg-seg button >> nth=0'); await pg.wait_for_timeout(300)

        print('== log out, class dashboard, log in again')
        await logout(pg)
        ok(await pg.query_selector('.pg-name-input') is not None, 'logged out to the landing page')
        await login(pg, 'Teacher Tess')
        await pg.goto(URL + '#/class'); await pg.wait_for_timeout(500)
        await (await pg.query_selector('input[type=file]')).set_input_files(exp); await pg.wait_for_timeout(500)
        rows = await pg.evaluate("Array.from(document.querySelectorAll('.pg-class-table tbody tr')).map(r => r.innerText.split('\\n')[0])")
        ok(any('Ana Lima' in r for r in rows), 'exported learner loaded in the class view: %s' % rows)
        await pg.click('.pg-local-load'); await pg.wait_for_timeout(500)
        ok(await pg.evaluate("document.querySelectorAll('.pg-class-objs span').length") >= 2, 'objectives shown in the class view')
        await logout(pg)
        await login(pg, '  ana   LIMA ', start=False)
        ok(await pg.evaluate("PG.learner.profile().name") == 'Ana Lima', 'same learner found by name, case and spaces ignored')
        ok(await pg.evaluate("Object.keys(PG.learner.course('en>pt').lessons).length") >= 8, 'progress still there after logging in again')
        await pg.reload()
        try: await pg.wait_for_function("() => window.PG && PG.learner.profile()", timeout=15000)
        except Exception: pass
        ok(await pg.evaluate("PG.learner.profile() && PG.learner.profile().name") == 'Ana Lima', 'a reload keeps the learner signed in (until they log out)')

        print('== listening and speaking with device voices (simulated voices and recogniser)')
        ctx3, sp = await new_page(b, speech=True)
        await login(sp, 'Voice Vera', objectives=(1,))
        ok(await sp.evaluate("PG.speech.canSpeak('pt') && PG.speech.canListen()"), 'voices and speech recognition detected')
        await sp.goto(URL + '#/lesson/greetings:phrases'); await sp.wait_for_timeout(600)
        tr = await play(sp)
        ok(tr[-1] == 'end' and 'speak-said' in tr, 'a lesson with listening and a spoken answer scored by recognition')
        ok(await sp.evaluate("window.__spoken.length") > 3, 'sentences were read aloud (%d)' % await sp.evaluate("window.__spoken.length"))
        await sp.goto(URL + '#/practice/listening'); await sp.wait_for_timeout(500)
        tr = await play(sp); ok(tr[-1] == 'end', 'listening practice (needs a voice)')
        await sp.goto(URL + '#/practice/speaking'); await sp.wait_for_timeout(500)
        tr = await play(sp); ok(tr[-1] == 'end' and tr.count('speak-said') >= 4, 'speaking practice scored by recognition')
        await sp.evaluate("window.__heard = null")
        await sp.goto(URL + '#/lesson/greetings:words1'); await sp.wait_for_timeout(400)
        for _ in range(60):
            t = await sp.evaluate("(() => { const e = window.__PG_TEST__.player.current(); return e && e.type; })()")
            if t == 'speak' and not await sp.query_selector('.pg-feedback'): break
            if await sp.evaluate("m => window.__pgStep(m)", 'right') == 'end': break
        if await sp.query_selector('.pg-speak-actions .pg-btn'):
            await sp.click('.pg-speak-actions .pg-btn'); await sp.wait_for_timeout(300)
            ok(await sp.query_selector('.pg-speak-result .pg-form-error') is not None, 'nothing heard: the learner is told, and can try again')
        await sp.evaluate("delete window.__heard")
        await sp.goto(URL + '#/speak'); await sp.wait_for_timeout(600)
        n0 = await sp.evaluate("window.__spoken.length")
        await sp.click('.pg-lab-row .pg-speak >> nth=0'); await sp.click('.pg-lab-row .pg-icon-btn >> nth=0'); await sp.wait_for_timeout(200)
        ok(await sp.evaluate("window.__spoken.length") > n0 and await sp.query_selector('.pg-lab-text strong') is not None, 'listening lab: play, then reveal')
        await sp.goto(URL + '#/speak/speak'); await sp.wait_for_timeout(600)
        await sp.evaluate("window.__heard = 'xyz'")
        await sp.click('.pg-studio .pg-speak-actions .pg-btn >> nth=0'); await sp.wait_for_timeout(300)
        low = await sp.inner_text('.pg-speak-result')
        await sp.evaluate("window.__heard = document.querySelector('.pg-studio .pg-prompt-text').textContent")
        await sp.click('.pg-studio .pg-speak-actions .pg-btn >> nth=0'); await sp.wait_for_timeout(300)
        high = await sp.inner_text('.pg-speak-result')
        ok('100%' in high and '100%' not in low and await sp.query_selector('.pg-diff') is not None, 'pronunciation studio: score and character match (%s / %s)' % (low.split()[0], high.split()[0]))
        await sp.evaluate("delete window.__heard")
        await sp.click('.pg-seg.is-small button >> nth=1'); await sp.wait_for_timeout(300)
        ok(await sp.evaluate("document.querySelectorAll('.pg-speak-picker .pg-preset').length") > 3, 'studio: phrases')
        await sp.goto(URL + '#/speak/dialogues'); await sp.wait_for_timeout(600)
        n0 = await sp.evaluate("window.__spoken.length")
        await sp.click('.pg-dialogue .pg-btn.is-primary >> nth=0'); await sp.wait_for_timeout(1500)
        ok(await sp.evaluate("window.__spoken.length") > n0, 'a dialogue is played')
        await sp.click('.pg-dialogue .pg-btn >> nth=2'); await sp.wait_for_timeout(800)           # be B: say your lines
        btn = await sp.query_selector('.pg-dialogue .pg-cta .pg-btn.is-primary')
        if btn: await btn.click(); await sp.wait_for_timeout(600)
        await sp.goto(URL + '#/cards'); await sp.wait_for_timeout(500)
        await sp.click('.pg-seg.is-small button >> nth=2'); await sp.wait_for_timeout(200)
        await sp.keyboard.press('Space'); await sp.wait_for_timeout(100); await sp.keyboard.press('3')
        ok(await sp.evaluate("JSON.parse(localStorage.getItem('polyglotr.cardsPrefs')).dir") == 'listen', 'flashcards: listen direction')
        await sp.goto(URL + '#/settings'); await sp.wait_for_timeout(500)
        opts = await sp.evaluate("Array.from(document.querySelectorAll('.pg-setting select')).map(s => s.options.length)")
        await sp.select_option('.pg-setting:has-text("Voice for") select', index=1); await sp.wait_for_timeout(200)
        ok(await sp.evaluate("PG.learner.settings().voices.pt") == 'test-pt2', 'a voice can be chosen per language')
        await sp.evaluate("PG.learner.setCourse(null, 'zh')"); await sp.goto(URL + '#/setup/course'); await sp.wait_for_timeout(400)
        await complete_setup(sp)
        await sp.goto(URL + '#/speak/tones'); await sp.wait_for_timeout(600)
        n0 = await sp.evaluate("window.__spoken.length")
        await sp.click('.pg-tone-cell >> nth=5'); await sp.wait_for_timeout(200)
        ok(await sp.evaluate("window.__spoken.length") > n0, 'Mandarin tone chart plays syllables')
        await sp.goto(URL + '#/practice/sounds'); await sp.wait_for_timeout(500)
        tr = await play(sp); ok(tr[-1] == 'end', 'Mandarin sounds practice with audio (tones)')

        print('== the rest of the interface: vocabulary, guidebook, test-out, lesson controls, settings')
        ctx4, ui = await new_page(b)
        await login(ui, 'Uma Interface')
        await ui.goto(URL + '#/vocab'); await ui.wait_for_timeout(600)
        await ui.fill('.pg-input.is-search', 'bread'); await ui.wait_for_timeout(400)
        rows = await ui.evaluate("document.querySelectorAll('.pg-word-row').length")
        ok(rows >= 1 and rows <= 3, 'vocabulary search (%d rows for "bread")' % rows)
        await ui.click('.pg-word-row >> nth=0'); await ui.wait_for_timeout(200)
        ok(await ui.query_selector('.pg-word-row.is-open + .pg-word-details') is not None, 'a word opens its details')
        await ui.click('.pg-deck-btn >> nth=0'); await ui.wait_for_timeout(200)
        ok(await ui.evaluate("Object.keys(PG.learner.course().cards).length") == 1, 'a word added to the flashcards')
        await ui.fill('.pg-input.is-search', ''); await ui.select_option('.pg-toolbar select >> nth=0', 'food'); await ui.wait_for_timeout(300)
        await ui.select_option('.pg-toolbar select >> nth=1', '0'); await ui.wait_for_timeout(300)
        ok(await ui.evaluate("document.querySelectorAll('.pg-word-group').length") == 1, 'filtered by unit and mastery')
        for tab, sel in [('phrases', '.pg-phrase-row'), ('idioms', '.pg-idiom-card'), ('guide', '.pg-guide-item')]:
            await ui.goto(URL + '#/vocab/' + tab); await ui.wait_for_timeout(500)
            ok(await ui.evaluate(f"document.querySelectorAll('{sel}').length") > 5, f'vocabulary tab: {tab}')
        await ui.click('.pg-idiom-card .pg-deck-btn >> nth=0') if False else None
        await ui.click('.pg-guide-item summary >> nth=0'); await ui.click('.pg-guide-item[open] .pg-btn'); await ui.wait_for_timeout(500)
        ok('#/lesson/' in ui.url, 'a guide topic opens its lesson')
        await ui.click('.pg-quiz-exit'); await ui.wait_for_timeout(400)
        ok('#/path' in ui.url or '#/practice' in ui.url, 'leaving a lesson before answering needs no confirmation')
        await ui.goto(URL + '#/lesson/greetings:words1'); await ui.wait_for_timeout(500)
        for _ in range(4): await ui.evaluate("m => window.__pgStep(m)", 'right')
        await ui.click('.pg-quiz-exit'); await ui.wait_for_timeout(400)
        ok(await ui.query_selector('.pg-modal') is not None, 'leaving in the middle asks first')
        await ui.click('.pg-modal .pg-btn.is-primary'); await ui.wait_for_timeout(400)
        for _ in range(30):                                   # answer with the keyboard
            e = await ui.evaluate("(() => { const e = window.__PG_TEST__.player.current(); return e && e.type === 'pick' ? e.options.findIndex(o => o.id === e.answer) : -1; })()")
            if e >= 0 and not await ui.query_selector('.pg-feedback'):
                await ui.keyboard.press(str(e + 1)); await ui.keyboard.press('Enter'); await ui.wait_for_timeout(150)
                ok(await ui.query_selector('.pg-feedback.is-good') is not None, 'keyboard: number keys choose, Enter checks')
                await ui.keyboard.press('Enter'); break
            await ui.evaluate("m => window.__pgStep(m)", 'right')
        await ui.click('.pg-quiz-exit'); await ui.wait_for_timeout(300)
        if await ui.query_selector('.pg-modal'): await ui.click('.pg-modal .pg-btn >> nth=1'); await ui.wait_for_timeout(400)
        await ui.goto(URL + '#/path'); await ui.wait_for_timeout(700)
        await ui.evaluate("document.querySelector('#unit-numbers').scrollIntoView({ block: 'center' })"); await ui.wait_for_timeout(300)
        await ui.click('#unit-numbers .pg-node >> nth=0'); await ui.wait_for_timeout(300)
        ok(await ui.query_selector('.pg-node-pop .pg-muted') is not None, 'a locked lesson explains how to open it')
        await ui.click('#unit-numbers .pg-btn:has-text("Guidebook")'); await ui.wait_for_timeout(500)
        ok(await ui.query_selector('.pg-guidebook .pg-guide-word') is not None, 'the guidebook lists the unit\'s words')
        await ui.keyboard.press('Escape'); await ui.wait_for_timeout(500)
        await ui.click('#unit-numbers .pg-btn:has-text("Jump here")'); await ui.wait_for_timeout(600)
        tr = await play(ui)
        st = await ui.evaluate(f"(() => {{ const ps = {PS}; return ps.units.filter(u => u.unit.id === 'numbers' || u.unit.id === 'family').map(u => u.status); }})()")
        ok(tr[-1] == 'end' and st[0] != 'locked', 'testing out of a unit opens it (%s)' % st)
        # writing: trace a character (Mandarin) and a free text (rubric)
        await ui.evaluate("PG.learner.setCourse(null, 'zh')"); await ui.goto(URL + '#/setup/course'); await ui.wait_for_timeout(300)
        await complete_setup(ui)
        traced = rated = False
        for lesson in ['greetings:writing', 'family:writing']:
          await ui.goto(URL + '#/lesson/' + lesson); await ui.wait_for_timeout(500)
          for _ in range(60):
              e = await ui.evaluate("(() => { const e = window.__PG_TEST__.player.current(); return e && e.type; })()")
              if e == 'trace' and not traced and not await ui.query_selector('.pg-feedback'):
                  bb = await (await ui.query_selector('.pg-trace-canvas')).bounding_box()
                  for (x0, y0, x1, y1) in [(.2, .3, .8, .3), (.5, .1, .5, .9), (.25, .6, .75, .55)]:
                      await ui.mouse.move(bb['x'] + bb['width'] * x0, bb['y'] + bb['height'] * y0); await ui.mouse.down()
                      for k in range(1, 8): await ui.mouse.move(bb['x'] + bb['width'] * (x0 + (x1 - x0) * k / 7), bb['y'] + bb['height'] * (y0 + (y1 - y0) * k / 7))
                      await ui.mouse.up()
                  await ui.click('.pg-dock-inner .pg-btn:has-text("Guide")') if await ui.query_selector('.pg-dock-inner .pg-btn:has-text("Guide")') else None
                  await ui.click('.pg-check-btn'); await ui.wait_for_timeout(300)
                  traced = await ui.query_selector('.pg-feedback') is not None
                  continue
              r = await ui.evaluate("m => window.__pgStep(m)", 'right')
              if r == 'free-rated': rated = True
              if r in ('end', 'empty'): break
        ok(traced, 'a traced character is scored')
        ok(rated, 'a free text is written and rated with the rubric')
        await ui.goto(URL + '#/settings'); await ui.wait_for_timeout(500)
        for i in range(3): await ui.click(f'.pg-switch >> nth={i}'); await ui.wait_for_timeout(100)
        await ui.click('.pg-seg.is-small >> nth=1 >> button >> nth=2'); await ui.wait_for_timeout(200)
        ok(await ui.evaluate("PG.learner.settings().romanFront === false"), 'settings toggles are saved')
        async with ui.expect_download() as dl:
            await ui.click('.pg-btn:has-text("Download report")')
        d = await dl.value; rp = json.load(open(await d.path()))
        ok(rp['report']['boot']['firstView'] is not None, 'performance report downloaded')
        await ui.click('.pg-btn:has-text("Measure now")'); await ui.wait_for_timeout(3200)
        ok('fps' in await ui.inner_text('.pg-perf-grid'), 'performance measured on demand')
        await ui.set_input_files('.pg-settings input[type=file]', exp); await ui.wait_for_timeout(600)
        ok(await ui.evaluate("Object.keys(PG.learner.course('en>pt').lessons).length") >= 8, 'progress imported from a file (merged)')
        await ui.click('.pg-btn:has-text("Reset")'); await ui.wait_for_timeout(300)
        await ui.click('.pg-modal .pg-btn.is-danger'); await ui.wait_for_timeout(600)
        ok(await ui.evaluate("Object.keys(PG.learner.course().lessons).length") == 0, 'a course can be reset')
        await ui.goto(URL + '#/about'); await ui.wait_for_timeout(400)
        ok(await ui.query_selector('.pg-page') is not None, 'about page')
        await ui.goto(URL + '#/settings'); await ui.wait_for_timeout(400)
        await ui.click('.pg-btn:has-text("Delete this learner")'); await ui.wait_for_timeout(300)
        await ui.click('.pg-modal .pg-btn.is-danger'); await ui.wait_for_timeout(600)
        ok(await ui.evaluate("!JSON.parse(localStorage.getItem('polyglotr.learners')).users['uma interface']"), 'a learner can be deleted from the device')

        print('== phone width, dark mode')
        ctx2, ph = await new_page(b, 390, 844, color_scheme='dark')
        await login(ph, 'Phone User', objectives=(4,))
        for r in ['', 'path', 'cards', 'practice', 'speak', 'progress', 'settings']:
            await ph.goto(URL + '#/' + r); await ph.wait_for_timeout(500)
            wide = await ph.evaluate("document.documentElement.scrollWidth")
            ok(wide <= 392, f'#/{r} fits the phone width ({wide}px)')
        ok(await ph.evaluate("document.querySelector('#polyglotr').getAttribute('data-theme')") == 'dark', 'dark theme follows the system')
        await ph.goto(URL + '#/path'); await ph.wait_for_timeout(600); await ph.screenshot(path=f'{OUT}/phone-path.png')

        errs = [e for e in pg.errs + ph.errs + sp.errs + ui.errs if 'PAGEERROR' in e or e.startswith('error') or 'missing string' in e]
        ok(not errs, 'no page errors or missing strings' + ('' if not errs else ': ' + ' | '.join(errs[:5])))
        await save_coverage('html')
        await b.close()
    print('\nHTML E2E: %d failed' % len(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
