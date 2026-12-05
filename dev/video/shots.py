"""Record the app footage of the PolyglotR promo films (standalone page, deterministic 30 fps frames).

    python3 dev/video/shots.py [group ...]      # groups: state intro app tones phone (default: all missing)

1. `state` prepares a learner the normal way (real clock, the test driver): Ana Lima chooses travel and
   films, plays lessons in Portuguese and Mandarin, and gets an activity history; her browser storage is
   saved to $PG_VIDEO_BUILD/state.json. The filmed groups start from that storage.
2. The other groups film the app with recorder.py (virtual clock, a scripted cursor that really clicks):
   intro  landing page, its interface language picker (Spanish, Arabic right to left, Chinese), a new learner's setup
   app    a lesson, the speed pill and the mute button, flashcards, progress, HSK, the path in Arabic
   tones  the Mandarin tone coach with Chromium's fake microphone playing a synthetic voice
   phone  the installable app on a phone: path, bottom tab bar, a flashcard
The browser locale is the film language's (film_lang.py), so the app opens in that language by itself.
Device voices are simulated as in the tests (headless Chromium has none). Frames and markers.json (named
frame indices used by the edit) go to $PG_VIDEO_BUILD/shots/<shot>/.
"""
import asyncio, json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "dev", "tests"))
import film_lang  # noqa: E402
FL = film_lang.C
BUILD = os.environ.setdefault("PG_VIDEO_BUILD", film_lang.build_dir())
SHOTS = os.path.join(BUILD, "shots")
URL = "file://" + os.path.join(ROOT, "inst", "standalone", "polyglotr.html")
GROUPS = {"intro": ["hero", "langs", "setup"], "app": ["lesson", "speed", "cards", "progress", "hsk", "rtl"], "tones": ["tones"], "phone": ["phone"]}
from e2e_common import SPEECH_STUB  # noqa: E402


# ------------------------------------------------------------------ 1. learner state (real clock)
HISTORY = """(() => {
  const p = PG.learner.profile(), E = PG.engine, today = PG.util.dayKey();
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 1; k <= 90; k++) { if (rnd() < 0.25 && k > 2) continue; const d = E.addDays(today, -k), xp = Math.round(10 + rnd() * 40); p.days[d] = { xp: xp, ms: xp * 40000 }; p.xp += xp; }
  PG.learner.touch(true);
})()"""


async def make_state():
    from playwright.async_api import async_playwright
    from e2e_common import new_page, login, play, complete_setup, URL as TURL
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx, pg = await new_page(b, speech=True, locale=FL["locale"])     # the interface language comes from the browser locale
        await login(pg, "Ana Lima", objectives=(1, 2), level=1, horizon=2)
        await pg.evaluate("([n, m]) => { PG.learner.setCourse(n, m); }", [FL["native"], FL["main"]])
        await pg.evaluate(HISTORY)
        for lid in ["m_travel:words1", "m_travel:words2", "greetings:words1", "greetings:words2", "m_travel:phrases", "numbers:words1"]:
            await pg.goto(TURL + "#/lesson/" + lid); await pg.wait_for_timeout(400); await play(pg)
        await pg.evaluate("n => PG.learner.setCourse(n, 'zh')", FL["native"]); await pg.goto(TURL + "#/setup/course"); await pg.wait_for_timeout(400)
        await complete_setup(pg, objectives=(1,))
        for lid in ["greetings:words1", "greetings:words2", "greetings:words3", "questions:words1", "numbers:words1"]:
            await pg.goto(TURL + "#/lesson/" + lid); await pg.wait_for_timeout(400); await play(pg)
        await pg.evaluate("""([n, m]) => { const c = PG.learner.course(), t = PG.util.dayKey();
          Object.keys(c.cards).slice(0, 14).forEach(k => { c.cards[k].due = t; }); PG.learner.setCourse(n, m);
          const d = PG.learner.course(); Object.keys(d.cards).slice(0, 14).forEach(k => { d.cards[k].due = t; });
          PG.learner.touch(true); }""", [FL["native"], FL["main"]])
        info = await pg.evaluate("({ ui: PG.i18n.get(), st: PG.learner.settings() })")
        print("state: interface %s, course %s > %s" % (info["ui"], info["st"]["native"], info["st"]["target"]))
        await pg.wait_for_timeout(800)
        st = await pg.evaluate("Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('polyglotr.')).map(k => [k, localStorage.getItem(k)]))")
        await b.close()
    st = {k: v for k, v in st.items() if not k.startswith("polyglotr.usage")}
    json.dump(st, open(os.path.join(BUILD, "state.json"), "w"))
    print("state: %d keys" % len(st))


# ------------------------------------------------------------------ 2. filmed shots
def recorder(group, **kw):
    from recorder import Recorder
    kw.setdefault("locale", FL["locale"])
    r = Recorder(os.path.join(SHOTS, "_" + group), **kw)
    r.ctx.add_init_script(SPEECH_STUB)
    r.ctx.add_init_script("window.__PG_TEST__ = window.__PG_TEST__ || {};")
    r.ctx.add_init_script("try { localStorage.setItem('polyglotr.effects', JSON.stringify('full')); } catch (e) {}")
    return r


def seed(r, state):
    r.ctx.add_init_script("""(s => { if (sessionStorage.getItem('__seeded')) return; localStorage.clear();
      Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); sessionStorage.setItem('__seeded', '1'); })(%s)""" % json.dumps(state))


def current(r):
    return r.js("(() => { const P = window.__PG_TEST__.player; const e = P && P.current(); return e ? { type: e.type, answer: e.answer, pairs: e.pairs && e.pairs.map(p => p.id), tiles: e.answers && e.answers[0], solution: e.accepted && e.accepted[0] } : null; })()")


def answer(r, cur, n=6):
    """Answer n exercises of the current lesson with the cursor, like a learner."""
    done = 0
    for _ in range(40):
        if done >= n: break
        ex = current(r)
        if not ex: break
        if r.js("!!document.querySelector('.pg-feedback .pg-btn')"):
            cur.click_on(".pg-feedback .pg-btn", 420); r.rec(250); continue
        t = ex["type"]
        if t in ("intro", "note"):
            r.rec(900); cur.click_on(".pg-quiz-dock .pg-btn.is-primary", 450); r.rec(200); continue
        if t == "pick":
            cur.click_on('.pg-option[data-id="%s"]' % ex["answer"], 520, mark="pick%d" % done); r.rec(200)
            cur.click_on(".pg-check-btn", 380, mark="check%d" % done); r.rec(900); done += 1; continue
        if t == "build":
            for tok in ex["tiles"]:
                idx = r.js("""t => { const n = s => s.normalize('NFC').toLowerCase().replace(/[.,!?;:。，！？]/g, '').trim();
                  return Array.from(document.querySelectorAll('.pg-tiles .pg-tile')).findIndex(x => !x.classList.contains('is-used') && n(x.textContent) === n(t)); }""", tok)
                if idx < 0: break
                cur.click_on(".pg-tiles .pg-tile >> nth=%d" % idx, 300); r.rec(60)
            cur.click_on(".pg-check-btn", 380, mark="check%d" % done); r.rec(900); done += 1; continue
        if t == "match":
            for pid in ex["pairs"]:
                cur.click_on('.pg-match-btn[data-side=left][data-id="%s"]' % pid, 320); cur.click_on('.pg-match-btn[data-side=right][data-id="%s"]' % pid, 320)
            r.rec(700); done += 1; continue
        if t == "type":
            cur.click_on(".pg-type-input", 400)
            for ch in ex["solution"]:
                r.page.keyboard.type(ch); r.rec(70)
            cur.click_on(".pg-check-btn", 380, mark="check%d" % done); r.rec(900); done += 1; continue
        # speak, trace, free: skip politely
        cur.click_on(".pg-quiz-dock .pg-btn.is-ghost", 420); r.rec(300)
    return done


def group_intro():
    from recorder import Cursor
    r = recorder("intro")
    try:
        r.set_out(os.path.join(SHOTS, "hero"))
        r.goto(URL); r.idle(2200)
        r.rec(4200)
        r.set_out(os.path.join(SHOTS, "langs"))
        # the interface language picker of the product page (the browser's language is already chosen)
        pill = lambda l: '.pg-hero-langs .pg-uilang-pill[data-lang="%s"]' % l
        cur = Cursor(r, 1100, 420); cur.show(300)
        r.mark("menu")
        cur.click_on(pill("es"), 650, mark="es"); r.rec(1200)
        cur.click_on(pill("ar"), 600, mark="ar"); r.rec(1400)
        cur.click_on(pill("zh"), 600, mark="zh"); r.rec(1100)
        cur.click_on(pill(FL["ui"]), 500, mark="back"); r.rec(600)
        r.set_out(os.path.join(SHOTS, "setup"))
        cur.click_on(".pg-name-input", 500)
        for ch in "Ana Lima":
            r.page.keyboard.type(ch); r.rec(90)
        cur.click_on(".pg-login .pg-btn.is-primary", 500, mark="start"); r.rec(1300)
        cur.click_on(".pg-setup-foot .pg-btn.is-primary", 600, mark="lang_next"); r.rec(900)
        cur.click_on(".pg-obj-card >> nth=1", 600, mark="obj_travel"); r.rec(350)
        cur.click_on(".pg-obj-card >> nth=2", 500, mark="obj_films"); r.rec(900)
        cur.click_on(".pg-setup-foot .pg-btn.is-primary", 600, mark="obj_next"); r.rec(700)
        cur.click_on(".pg-level-pick >> nth=1", 550); cur.click_on(".pg-seg.is-5 button >> nth=2", 450); r.rec(500)
        cur.click_on(".pg-setup-foot .pg-btn.is-primary", 600, mark="plan"); r.rec(1700)
        cur.click_on(".pg-plan-choice >> nth=1", 650, mark="path"); r.rec(1500)
        cur.hide(200); r.scroll_rec(520, 1800); r.rec(600)
    finally:
        print("intro errors:", r.errors[:3]); r.close()


def group_app(state):
    from recorder import Cursor
    r = recorder("app"); seed(r, state)
    try:
        r.set_out(os.path.join(SHOTS, "lesson"))
        r.goto(URL + "#/lesson/greetings:words2"); r.idle(2600)
        cur = Cursor(r, 900, 600); cur.show(250, record=False)
        r.mark("start")
        answer(r, cur, 6)
        r.set_out(os.path.join(SHOTS, "speed"))
        r.js("location.hash = '#/lesson/m_travel:words1'"); r.idle(1500)
        answer(r, cur, 1); r.rec(300)
        cur.click_on(".pg-quiz-top .pg-speed-btn", 600, mark="speed"); r.rec(900)
        cur.click_on(".pg-quiz-top .pg-speed-btn", 400, mark="speed2"); r.rec(900)
        cur.click_on(".pg-quiz-top .pg-sound-btn", 600, mark="mute"); r.rec(1800)
        cur.click_on(".pg-quiz-top .pg-sound-btn", 400, mark="unmute"); r.rec(600)
        cur.click_on(".pg-quiz-top .pg-speed-btn", 300); r.idle(300)
        r.set_out(os.path.join(SHOTS, "cards"))
        r.js("location.hash = '#/cards'"); r.idle(1500); r.js("window.scrollTo(0, 0)")
        r.rec(500)
        for k in range(3):
            cur.click_on(".pg-cards-stage .pg-rates .pg-btn.is-primary", 550, mark="show%d" % k); r.rec(700)
            cur.click_on(".pg-rate.is-%s" % ("good" if k != 1 else "easy"), 520, mark="rate%d" % k); r.rec(600)
        r.set_out(os.path.join(SHOTS, "progress"))
        r.js("location.hash = '#/progress'"); r.idle(1800)
        cur.hide(100, record=False)
        r.rec(900); r.mark("kpis")
        y = r.js("(() => { const e = document.querySelector('.pg-radar-card'); return e ? e.getBoundingClientRect().top + scrollY - 90 : 900; })()")
        r.scroll_rec(y, 2000); r.mark("radar"); r.rec(1600)
        y2 = r.js("(() => { const e = document.querySelector('.pg-activity'); return e ? e.getBoundingClientRect().top + scrollY - 90 : 600; })()")
        r.scroll_rec(y2, 1400); r.rec(900)
        r.set_out(os.path.join(SHOTS, "hsk"))
        r.js("n => PG.learner.setCourse(n, 'zh')", FL["native"]); r.js("location.hash = '#/vocab'"); r.idle(2000); r.js("window.scrollTo(0, 0)")
        y = r.js("(() => { const e = document.querySelector('.pg-hsk-card'); return e ? e.getBoundingClientRect().top + scrollY - 120 : 500; })()")
        r.rec(500); r.scroll_rec(y, 1300); r.mark("hsk"); r.rec(1200)
        r.scroll_rec(y + 420, 1200); r.rec(900)
        r.set_out(os.path.join(SHOTS, "rtl"))
        r.js("([n, m]) => { PG.learner.setCourse(n, m); PG.app.setUiLang('ar'); location.hash = '#/path'; }", [FL["native"], FL["main"]]); r.idle(2000); r.js("window.scrollTo(0, 0)")
        r.rec(1600); r.scroll_rec(360, 1500); r.rec(600)
        r.js("PG.app.setUiLang(%s)" % json.dumps(FL["ui"] if FL["ui"] != FL["native"] else None)); r.idle(300)
    finally:
        print("app errors:", r.errors[:3]); r.close()


def group_tones(state):
    from recorder import Cursor
    wav = os.path.join(BUILD, "tone2.wav")
    subprocess.run(["node", os.path.join(ROOT, "dev", "tests", "make_tone_wav.mjs"), wav, "2", "205"], check=True, capture_output=True)
    r = recorder("tones", args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-file-for-fake-audio-capture=" + wav],
                 permissions=["microphone"])
    st = dict(state); st["polyglotr.speakPrefs"] = json.dumps({"unit": "greetings", "kind": "words"})
    seed(r, st)
    try:
        r.set_out(os.path.join(SHOTS, "tones"))
        r.goto(URL + "#/path"); r.idle(1500)
        r.js("n => { PG.learner.setCourse(n, 'zh'); location.hash = '#/speak/tones'; }", FL["native"]); r.idle(1800)
        y = r.js("(() => { const e = document.querySelector('.pg-coach-card'); return e ? e.getBoundingClientRect().top + scrollY - 330 : 900; })()")
        r.js("(y) => window.scrollTo(0, y)", y); r.idle(300)
        cur = Cursor(r, 700, 500); cur.show(250)
        cur.click_on(".pg-speak-picker .pg-preset >> nth=1", 600, mark="pick"); r.rec(600)
        cur.click_on('.pg-coach .pg-hum-btn', 550, mark="hum"); r.rec(900)
        cur.click_on(".pg-coach .pg-btn.is-primary", 550, mark="rec")
        t0 = time.time()
        while time.time() - t0 < 2.4: r.rec(100)          # real time passes for the (fake) microphone
        cur.click_on(".pg-coach .pg-btn.is-primary", 300, mark="stop"); r.idle(200)
        r.rec(2600)
        res = r.js("window.__PG_TEST__.coach || null")
        print("tone coach:", res and res.get("analysis"), res and res.get("verdict", {}) and res["verdict"].get("score"))
        cur.click_on(".pg-speak-picker .pg-preset >> nth=0", 500, mark="pick2"); r.rec(300)
        cur.click_on(".pg-coach .pg-btn.is-primary", 500, mark="rec2")
        t0 = time.time()
        while time.time() - t0 < 2.4: r.rec(100)
        cur.click_on(".pg-coach .pg-btn.is-primary", 300, mark="stop2"); r.idle(200)
        r.rec(2600)
    finally:
        print("tones errors:", r.errors[:3]); r.close()


def group_phone(state):
    from recorder import Cursor
    r = recorder("phone", width=390, height=844, scale=2.5, mobile=True); seed(r, state)
    try:
        r.set_out(os.path.join(SHOTS, "phone"))
        r.goto(URL + "#/path"); r.idle(2200)
        cur = Cursor(r, 200, 600)
        r.rec(1200); r.scroll_rec(420, 1400); r.rec(400)
        cur.show(200)
        cur.click_on(".pg-tab-item >> nth=2", 600, mark="cards"); r.rec(900)
        cur.click_on(".pg-cards-stage .pg-rates .pg-btn.is-primary", 550); r.rec(700)
        cur.click_on(".pg-rate.is-good", 500); r.rec(600)
        cur.click_on(".pg-tab-item >> nth=4", 600, mark="speak"); r.rec(1200)
        cur.click_on(".pg-tab-item >> nth=5", 600, mark="progress"); r.rec(1300)
        cur.hide(200)
    finally:
        print("phone errors:", r.errors[:3]); r.close()


def missing_groups():
    have = lambda s: os.path.isdir(os.path.join(SHOTS, s)) and any(f.endswith(".jpg") for f in os.listdir(os.path.join(SHOTS, s)))
    return [g for g, shots in GROUPS.items() if not all(have(s) for s in shots)]


def main():
    os.makedirs(SHOTS, exist_ok=True)
    todo = sys.argv[1:] or missing_groups()
    sp = os.path.join(BUILD, "state.json")
    if "state" in todo or not os.path.exists(sp):
        asyncio.run(make_state())
    state = json.load(open(sp))
    for g in todo:
        if g == "state": continue
        t = time.time()
        {"intro": lambda: group_intro(), "app": lambda: group_app(state), "tones": lambda: group_tones(state), "phone": lambda: group_phone(state)}[g]()
        print("recorded", g, "in %.0fs" % (time.time() - t), flush=True)


if __name__ == "__main__":
    main()
