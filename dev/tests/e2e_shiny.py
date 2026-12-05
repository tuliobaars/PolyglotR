"""Shiny mode end to end: the real front-end against the real R server code (webR), through
dev/tests/shiny_bridge.mjs, which stands in for the Shiny runtime (input$pg_msg in,
session$sendCustomMessage('pg-msg') out).

    node dev/tests/shiny_bridge.mjs --legacy=dev/tests/fixtures/legacy_users.json &   # wait for "listening"
    python3 dev/tests/e2e_shiny.py

Covers: curriculum from the server, new and existing profiles (also the learners of the first
draft, migrated from users.json), autosave and reload, two devices merging into one profile,
a dropped connection, a skill check graded and verified on the server, the class dashboard with
the admin code, and the archive download.
"""
import asyncio, json, sys, os, io, tarfile, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from e2e_common import new_page, play, check_run, complete_setup, save_coverage, BRIDGE
from playwright.async_api import async_playwright

fails = []
def ok(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond: fails.append(msg)

def r(code):
    req = urllib.request.Request(BRIDGE + '/r', data=code.encode(), method='POST')
    return urllib.request.urlopen(req).read().decode()

async def enter(pg, name):
    await pg.goto(BRIDGE); await pg.wait_for_selector('.pg-name-input', timeout=30000)
    await pg.fill('.pg-name-input', name); await pg.click('.pg-login .pg-btn.is-primary')
    await pg.wait_for_function("() => window.PG && PG.learner.profile()", timeout=20000)
    await pg.wait_for_timeout(500)
    if '#/setup' in pg.url:
        await complete_setup(pg, objectives=(1,))

async def next_lesson(pg):
    await pg.goto(BRIDGE + '/#/path'); await pg.wait_for_timeout(400)
    await pg.click('.pg-page-head .pg-btn.is-primary'); await pg.wait_for_timeout(500)
    return await play(pg)

async def saved(pg, timeout=15000):
    await pg.wait_for_function("() => PG.learner.status() === 'saved'", timeout=timeout)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        print('== curriculum from the server, new learner')
        ctx, pg = await new_page(b)
        await enter(pg, 'Zoe Server')
        ok(await pg.evaluate("PG.app.state.mode") == 'shiny', 'front-end runs in Shiny mode')
        ok(await pg.evaluate("PG.app.state.content.words.length") >= 250, 'curriculum arrived from the R server')
        ok(await pg.evaluate("window.__bridge.sent.indexOf('hello') === 0"), 'hello sent first')
        pics = await pg.evaluate("PG.app.state.content.pictures.map(p => p.src)")
        if pics:
            w = await pg.evaluate("src => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = src; })", pics[0])
            ok(pics[0].startswith('polyglotr-pictures/') and w == 400, 'word photos are served by the app (%s, %d px)' % (pics[0], w))
        tr = await next_lesson(pg); ok(tr[-1] == 'end', 'lesson played to the end')
        await saved(pg)
        prof = json.loads(r("cat(pg_to_json(pg_profile_load(cfg$data_dir, 'zoe server')))"))
        ok('m_travel:words1' in prof['courses']['en>pt']['lessons'], 'lesson (of the travel path) stored in the server profile')
        ok(prof['xp'] > 0, 'XP stored on the server (%s)' % prof['xp'])
        c0 = prof['courses']['en>pt']
        ok(c0.get('objectives') == ['travel'] and 'setupAt' in prof.get('info', {}) and c0.get('plan', {}).get('level') == 0,
           'objective, plan and setup date stored with the server profile')

        print('== reload = new Shiny session, progress comes back from the server')
        await pg.evaluate("localStorage.clear()")
        await enter(pg, 'zoe SERVER')
        ok(await pg.evaluate("Object.keys(PG.learner.course().lessons).length") == 1, 'same learner, case-insensitive name, progress restored')
        ok('#/setup' not in pg.url and await pg.evaluate("PG.learner.objectives().join()") == 'travel', 'objectives come back from the server: no second setup')

        print('== two devices, one learner: saves merge')
        ctx2, pg2 = await new_page(b)
        await enter(pg2, 'Zoe Server')
        await next_lesson(pg); await saved(pg)
        await pg2.goto(BRIDGE + '/#/lesson/numbers:words1'); await pg2.wait_for_timeout(500)
        await play(pg2); await saved(pg2)
        prof = json.loads(r("cat(pg_to_json(pg_profile_load(cfg$data_dir, 'zoe server')))"))
        ls = sorted(prof['courses']['en>pt']['lessons'].keys())
        ok({'m_travel:words1', 'm_travel:words2', 'numbers:words1'} <= set(ls), 'both devices\' lessons kept: %s' % ls)

        print('== connection drop: changes wait, then save')
        await pg.evaluate("window.__bridge.drop()")
        await pg.goto(BRIDGE + '/#/practice/smart'); await pg.wait_for_timeout(400); await play(pg)
        await pg.wait_for_timeout(2500)
        st = await pg.evaluate("PG.learner.status()")
        ok(st in ('offline', 'error', 'saving'), 'save is pending while offline (%s)' % st)
        ok(await pg.evaluate("!!localStorage.getItem('polyglotr.backup:zoe server')"), 'local backup kept while offline')
        await pg.evaluate("window.__bridge.restore(); PG.learner.save(true)")
        await saved(pg, 20000)
        ok(True, 'saved again after reconnecting')

        print('== learners of the first draft (users.json) were migrated')
        ctx3, pg3 = await new_page(b)
        await enter(pg3, 'TBaars')
        ok(await pg3.evaluate("PG.learner.profile().xp") == 30, 'tbaars kept 30 XP')
        ok('users.json.migrated' in r("cat(list.files(cfg$data_dir))"), 'users.json renamed after migration')

        print('== skill check graded on the server')
        await pg3.goto(BRIDGE + '/#/check'); await pg3.wait_for_timeout(600)
        res = await check_run(pg3, 0.7)
        ok(res.startswith('left:#/check/results/'), 'check finished: ' + res)
        await pg3.wait_for_timeout(1500)
        last = await pg3.evaluate("(PG.learner.course().checks || []).slice(-1)[0]")
        ok(last and last.get('verified') is True, 'result verified by the server')
        ok(await pg3.query_selector('.pg-chip:has-text("erified")') is not None, 'verified badge shown')
        out = r("cat(length(list.files(file.path(cfg$data_dir, 'completed'))), nrow(read.csv(file.path(cfg$data_dir, 'responses.csv'))))").split()
        ok(int(out[0]) == 1 and int(out[1]) >= 10, 'completed file + %s graded responses on the server' % out[1])
        await saved(pg3)

        print('== class dashboard with the admin code, archive download')
        await pg3.goto(BRIDGE + '/#/class'); await pg3.wait_for_timeout(600)
        await pg3.fill('.pg-server-load input', 'wrong'); await pg3.click('.pg-server-load .pg-btn'); await pg3.wait_for_timeout(2500)
        ok(await pg3.evaluate("document.querySelectorAll('.pg-class-table tbody tr').length") == 0, 'wrong code: nothing loaded')
        await pg3.fill('.pg-server-load input', 'teach'); await pg3.click('.pg-server-load .pg-btn'); await pg3.wait_for_timeout(1500)
        n = await pg3.evaluate("document.querySelectorAll('.pg-class-table tbody tr').length")
        ok(n >= 2, 'learners from the server listed (%d rows: Zoe, tbaars)' % n)
        await pg3.screenshot(path='/tmp/pg-shiny-class.png', full_page=True)
        async with pg3.expect_download() as dl:
            await pg3.click('.pg-btn:has-text("archive")')
        d = await dl.value; data = open(await d.path(), 'rb').read()
        names = tarfile.open(fileobj=io.BytesIO(data)).getnames()
        ok(any('profiles/' in x for x in names) and any('responses.csv' in x for x in names), 'archive holds profiles and responses (%d files)' % len(names))

        print('== anonymous performance telemetry')
        rows = r("tl <- pg_telemetry(cfg$data_dir); cat(nrow(tl), sum(!is.na(tl$first_view_ms)), any(grepl('Zoe|tbaars', unlist(tl))))").split()
        ok(int(rows[0]) >= 3 and int(rows[1]) >= 3 and rows[2] == 'FALSE', 'telemetry.csv: %s reports with load times, no names' % rows[0])

        print('== usage and engagement events (pseudonymous) and pg_engagement()')
        for x in (pg, pg2, pg3):
            try: await x.evaluate("PG.usage.flush()")
            except Exception: pass
        await pg.wait_for_timeout(1500)
        rows = r("u <- pg_usage(cfg$data_dir); e <- pg_engagement(u); cat(nrow(u), length(unique(stats::na.omit(u$learner))), any(grepl('Zoe|tbaars|zoe', unlist(u))), nrow(e$lessons), sum(e$lessons$started), e$overview$learners, all(grepl('^L[0-9a-f]{16}$', stats::na.omit(u$learner))), file.exists(file.path(cfg$data_dir, 'usage_salt.txt')))").split()
        ok(int(rows[0]) >= 20 and int(rows[1]) >= 1, 'usage.csv: %s events from %s learner(s)' % (rows[0], rows[1]))
        ok(rows[2] == 'FALSE' and rows[6] == 'TRUE' and rows[7] == 'TRUE', 'learners appear only under a salted pseudonym (L + 16 hex digits), never by name')
        ok(int(rows[3]) >= 1 and int(rows[4]) >= 2, 'pg_engagement(): lessons started and finished by kind (%s kinds, %s started)' % (rows[3], rows[4]))

        print('== leaderboard from the server')
        await pg3.goto(BRIDGE + '/#/'); await pg3.wait_for_timeout(1200)
        rows = await pg3.evaluate("Array.from(document.querySelectorAll('.pg-board-row strong')).map(x => x.textContent)")
        ok(len(rows) >= 2, 'weekly leaderboard rows: %s' % rows)

        errs = pg.errs + pg2.errs + pg3.errs
        ok(not [e for e in errs if 'PAGEERROR' in e], 'no page errors')
        if errs: print('\n'.join(errs[:20]))
        await save_coverage('shiny')
        await b.close()
    print('\nSHINY E2E: %d failed' % len(fails))
    sys.exit(1 if fails else 0)

asyncio.run(main())
