/* ==========================================================================
   35-learner.js: the signed-in learner. Keeps the profile, applies every
   change (XP, daily activity, answers, lessons, flashcards, badges) and saves
   it through the transport: at once in this browser, debounced on a Shiny
   server (with a local backup, merged back in if the server missed it).
   Profile format: see R/profiles.R.
   ========================================================================== */
PG.learner = (function () {
  'use strict';
  var E = PG.engine, U = PG.util;
  var S = { profile: null, transport: null, content: null, status: 'idle', listeners: [], timer: null, dirty: false };

  function today() { return U.dayKey(); }
  function emit(ev, data) { S.listeners.forEach(function (l) { try { l(ev, data); } catch (e) { console.error(e); } }); }
  function on(fn) { S.listeners.push(fn); return function () { S.listeners = S.listeners.filter(function (f) { return f !== fn; }); }; }
  function setStatus(s) { if (S.status !== s) { S.status = s; emit('status', s); } }

  function init(transport, content) { S.transport = transport; S.content = content; }
  function profile() { return S.profile; }
  function settings() { var p = S.profile; return p ? (p.settings = p.settings || {}) : {}; }

  /** A first course: English for everyone, Portuguese for English speakers. */
  function defaultTarget(native, en) {
    var want = native === 'en' ? 'pt' : 'en';
    return en.indexOf(want) >= 0 && want !== native ? want : en.filter(function (l) { return l !== native; })[0];
  }
  /** The learner's own corrections of the content (Edit content): appended, never removed (see Content.applyEdits). */
  function edits() { var p = S.profile; return p ? (p.edits = Array.isArray(p.edits) ? p.edits : []) : []; }
  function addEdits(list) {
    var p = S.profile; if (!p || !list || !list.length) return 0;
    var now = Date.now();
    list.forEach(function (e, i) { edits().push({ id: U.uid ? U.uid() : String(now) + i, at: now + i, kind: e.kind, ref: e.ref, field: e.field, value: String(e.value), old: String(e.old === undefined ? '' : e.old) }); });
    touch(true); emit('edits', list.length);
    return list.length;
  }
  function normalise(p) {
    ['settings', 'days', 'badges', 'courses', 'resets', 'info'].forEach(function (k) { if (!p[k] || Array.isArray(p[k])) p[k] = {}; });
    p.xp = +p.xp || 0;
    var st = p.settings, en = S.content.enabled;
    if (!st.native || en.indexOf(st.native) < 0) st.native = en.indexOf(PG.i18n.get()) >= 0 ? PG.i18n.get() : en[0];
    if (!st.target || en.indexOf(st.target) < 0 || st.target === st.native) st.target = defaultTarget(st.native, en);
    if (!Array.isArray(p.edits)) p.edits = [];
    if (!st.goal) st.goal = 20;
    if (!st.newPerDay) st.newPerDay = 10;
    if (st.leaderboard === undefined) st.leaderboard = true;
    return p;
  }

  // ------------------------------------------------------------- sign in / out
  function login(name) {
    return S.transport.enter(name).then(function (r) {
      var p = normalise(r.profile);
      if (S.transport.persistent) {            // a local copy may hold changes the server missed
        var bak = U.store.get('backup:' + p.key, null);
        if (bak && (+bak.updatedAt || 0) > (+p.updatedAt || 0)) { p = normalise(E.mergeProfile(p, bak)); S.profile = p; save(true); }
      }
      S.profile = p;
      U.store.set('lastLearner', p.name);
      PG.i18n.set(p.settings.uiLang || p.settings.native);
      emit('login', p);
      setStatus(S.transport.persistent ? 'saved' : 'device');
      return { status: r.status, profile: p };
    });
  }
  function logout() { flush(); S.profile = null; U.store.del('lastLearner'); emit('logout'); }

  // --------------------------------------------------------------- courses
  function courseKey() { var st = settings(); return st.native + '>' + st.target; }
  function course(key) {
    var p = S.profile; if (!p) return null;
    key = key || courseKey();
    var c = p.courses[key];
    if (!c) { c = p.courses[key] = { startedAt: Date.now(), lessons: {}, cards: {}, skills: {}, topics: {}, mistakes: [], counters: {}, checks: [] }; touch(); }
    ['lessons', 'cards', 'skills', 'topics', 'counters'].forEach(function (k) { if (!c[k] || Array.isArray(c[k])) c[k] = {}; });
    if (!Array.isArray(c.mistakes)) c.mistakes = []; if (!Array.isArray(c.checks)) c.checks = [];
    return c;
  }
  // --------------------------------------------- about the learner, objectives, setup
  /** Basic information kept with the profile (by name, across sessions and devices): when the
   *  one-time setup was done, where it stopped, and anything the learner told us about themselves. */
  function info() { var p = S.profile; if (!p) return {}; if (!p.info || typeof p.info !== 'object' || Array.isArray(p.info)) p.info = {}; return p.info; }
  /** 'full' for a new learner (languages, objectives, level, placement), 'course' for a course never set up
   *  and not started yet, null otherwise (learners from before objectives existed are invited, not forced). */
  function needsSetup() {
    var p = S.profile; if (!p) return null;
    var started = function (x) { return x && Object.keys(x.lessons || {}).length > 0; };
    if (!info().setupAt) return Object.keys(p.courses).some(function (k) { return started(p.courses[k]); }) ? null : 'full';
    var c = p.courses[courseKey()];
    return c && (c.setupDone || started(c)) ? null : 'course';
  }
  function objectives() { var c = course(); return c ? (Array.isArray(c.objectives) ? c.objectives : []) : []; }
  function setObjectives(ids) { var c = course(); c.objectives = (ids || []).slice(0, 3); c.objectivesAt = Date.now(); touch(true); emit('objectives', c.objectives); }
  function plan() { var c = course(); return (c && c.plan) || {}; }
  function setPlan(o) { var c = course(); c.plan = Object.assign({}, c.plan || {}, o); touch(); }
  /** Placement from the positioning test (or a skill check): opens the path up to that level. */
  function setPlacement(level, checkId) { var c = course(); c.placement = { level: level, checkId: checkId || null, at: Date.now() }; touch(true); emit('placement', level); }
  function finishSetup() { var i = info(); if (!i.setupAt) i.setupAt = Date.now(); delete i.setupStep; course().setupDone = Date.now(); touch(true); }

  function setCourse(native, target) {
    var st = settings();
    if (native) st.native = native;
    if (target) st.target = target;
    if (st.native === st.target) st.target = S.content.enabled.filter(function (l) { return l !== st.native; })[0];
    PG.i18n.set(st.uiLang || st.native);
    course(); touch(); emit('course', courseKey());
  }
  function resetCourse() {
    var p = S.profile, k = courseKey();
    delete p.courses[k]; p.resets[k] = Date.now(); course(); touch(true); emit('course', k);
  }

  // -------------------------------------------------------------- activity
  function day(key) { var p = S.profile, k = key || today(); return (p.days[k] = p.days[k] || { xp: 0, ms: 0, lessons: 0, reviews: 0, answered: 0, correct: 0 }); }
  /** Add to today's activity: {xp, ms, lessons, reviews, answered, correct} */
  function log(delta) {
    if (!S.profile) return;
    var d = day(), before = goalMet();
    Object.keys(delta).forEach(function (k) { if (typeof delta[k] === 'number') d[k] = (d[k] || 0) + delta[k]; });
    if (delta.xp) { S.profile.xp = Math.max(0, (S.profile.xp || 0) + delta.xp); emit('xp', { delta: delta.xp, total: S.profile.xp }); }
    if (!before && goalMet()) emit('goal', settings().goal);
    var h = new Date().getHours(); if (delta.xp > 0) { var c = course().counters; if (h >= 22 || h < 4) c.night = (c.night || 0) + 1; if (h >= 4 && h < 7) c.early = (c.early || 0) + 1; }
    touch();
  }
  function todayXp() { return S.profile ? (day().xp || 0) : 0; }
  function goalMet(k) { return S.profile && ((S.profile.days[k || today()] || {}).xp || 0) >= (settings().goal || 20); }
  function streak() { return S.profile ? E.streak(S.profile.days, today()) : 0; }

  /** One answered exercise (first attempt) -> skill and topic tallies, mistakes list. */
  function answer(ex, correct) {
    if (!S.profile || ex.noScore) return;
    var c = course(), a = ex.area || 'vocab';
    var sk = c.skills[a] = c.skills[a] || { n: 0, ok: 0 }; sk.n++; if (correct) sk.ok++;
    if (ex.topic) { var tp = c.topics[ex.topic] = c.topics[ex.topic] || { n: 0, ok: 0 }; tp.n++; if (correct) tp.ok++; }
    if (ex.ref) {
      c.mistakes = c.mistakes.filter(function (m) { return m.ref !== ex.ref; });
      if (!correct) { c.mistakes.unshift({ ref: ex.ref, at: Date.now(), area: a }); c.mistakes = c.mistakes.slice(0, 60); }
    }
    if (ex.ref && ex.ref.indexOf('w:') === 0) ex.ref.slice(2).split(',').forEach(function (id) { markWord(id, modeOf(ex), correct); });
    log({ answered: 1, correct: correct ? 1 : 0 });
  }
  /** How a word was practised: r read (recognised in writing), l listened (audio only), s spoken, w written (typed). */
  function modeOf(ex) {
    if (ex.type === 'speak') return 's';
    if (ex.type === 'type') return ex.prompt && ex.prompt.big && ex.prompt.audio ? 'l' : 'w';
    if (ex.prompt && ex.prompt.big && ex.prompt.audio) return 'l';
    return 'r';
  }
  /**
   * Per-word record of the four ways of knowing a word: words[id] = {r, ro, l, lo, s, so, w, wo}
   * (attempts and successes), e.g. to follow HSK words read, heard and said.
   */
  function markWord(id, mode, ok) {
    if (!S.profile || !id) return;
    var m = { read: 'r', listen: 'l', speak: 's', write: 'w' }[mode] || mode;
    if (['r', 'l', 's', 'w'].indexOf(m) < 0) return;
    var c = course(); c.words = c.words && typeof c.words === 'object' && !Array.isArray(c.words) ? c.words : {};
    var w = c.words[id] = c.words[id] || {};
    w[m] = (w[m] || 0) + 1; if (ok) w[m + 'o'] = (w[m + 'o'] || 0) + 1;
    touch();
  }
  /** {read, listen, speak, write}: has the word been done right at least once that way? */
  function wordSkills(id) {
    var w = (course().words || {})[id] || {};
    return { read: (w.ro || 0) > 0, listen: (w.lo || 0) > 0, speak: (w.so || 0) > 0, write: (w.wo || 0) > 0 };
  }
  function count(key, n) { var c = course().counters; c[key] = (c[key] || 0) + (n || 1); touch(); }

  // ---------------------------------------------------------------- lessons
  function finishLesson(id, res) {
    var c = course(), l = c.lessons[id] = c.lessons[id] || { best: 0, stars: 0, done: 0, last: 0 };
    l.best = Math.max(l.best || 0, res.pct); l.stars = Math.max(l.stars || 0, res.stars); l.done = (l.done || 0) + 1; l.last = Date.now();
    log({ lessons: 1, xp: res.xp, ms: res.ms || 0 });
    touch(true);
    return l;
  }

  // ------------------------------------------------------------- flashcards
  function card(id) { return course().cards[id] || null; }
  /** A word met in a lesson becomes a flashcard, first review tomorrow. */
  function learn(id) {
    var c = course();
    if (!c.cards[id]) { c.cards[id] = E.srsNext(E.newCard(today()), 'good', today()); touch(); return true; }
    return false;
  }
  function review(id, rating) {
    var c = course(), nc = E.srsNext(c.cards[id] || E.newCard(today()), rating, today());
    c.cards[id] = nc;
    var d = day(); d.reviews = (d.reviews || 0) + 1; if (rating === 'again') d.again = (d.again || 0) + 1;
    log({ xp: rating === 'again' ? 0 : 1 });
    return nc;
  }
  function newToday() { var d = S.profile ? (S.profile.days[today()] || {}) : {}; return d.newCards || 0; }
  function countNew() { var d = day(); d.newCards = (d.newCards || 0) + 1; touch(); }

  // ----------------------------------------------------------------- badges
  var ACH = [
    ['first_lesson', 'flag', function (s) { return s.lessons >= 1; }],
    ['lessons_10', 'book', function (s) { return s.lessons >= 10; }],
    ['lessons_50', 'crown', function (s) { return s.lessons >= 50; }],
    ['perfect', 'star', function (s) { return s.perfect >= 1; }],
    ['unit_done', 'trophy', function (s) { return s.units >= 1; }],
    ['a1_done', 'mountain', function (s) { return s.a1Done; }],
    ['streak_3', 'flame', function (s) { return s.best >= 3; }],
    ['streak_7', 'flame', function (s) { return s.best >= 7; }],
    ['streak_30', 'bolt', function (s) { return s.best >= 30; }],
    ['goal_7', 'target', function (s) { return s.goalDays >= 7; }],
    ['words_50', 'cards', function (s) { return s.words >= 50; }],
    ['words_150', 'hex', function (s) { return s.words >= 150; }],
    ['reviews_100', 'redo', function (s) { return s.reviews >= 100; }],
    ['speaker', 'mic', function (s) { return s.speakOk >= 10; }],
    ['idioms_10', 'quote', function (s) { return s.idioms >= 10; }],
    ['calligrapher', 'pen', function (s) { return s.traces >= 20; }],
    ['polyglot', 'globe', function (s) { return s.courses >= 2; }],
    ['night_owl', 'moon', function (s) { return s.night >= 3; }],
    ['early_bird', 'sun', function (s) { return s.early >= 3; }],
    ['first_check', 'compass', function (s) { return s.checks >= 1; }],
    // awarded by the skill check (70-check.js), QuantSkill's self-knowledge badges
    ['calibrated', 'compass', function () { return false; }],
    ['honest_mirror', 'mirror', function () { return false; }],
    ['sharpshooter', 'target', function () { return false; }],
    ['summit', 'mountain', function () { return false; }],
    ['mission', 'target', function (s) { return s.missions >= 1; }],
    ['two_missions', 'trophy', function (s) { return s.missions >= 2; }]
  ];
  function stats() {
    var p = S.profile, c = course(), t0 = today(), s = { lessons: 0, reviews: 0, goalDays: 0 };
    Object.keys(p.days).forEach(function (k) { var d = p.days[k]; s.lessons += d.lessons || 0; s.reviews += d.reviews || 0; if ((d.xp || 0) >= (settings().goal || 20)) s.goalDays++; });
    var cs = p.courses, all = Object.keys(cs).map(function (k) { return cs[k]; });
    s.courses = all.filter(function (x) { return Object.keys(x.lessons || {}).length; }).length;
    s.missions = 0;
    s.perfect = 0; s.units = 0; s.words = 0; s.speakOk = 0; s.idioms = 0; s.traces = 0; s.night = 0; s.early = 0; s.checks = 0;
    all.forEach(function (x) {
      Object.keys(x.lessons || {}).forEach(function (id) {
        var l = x.lessons[id], u = S.content.unit[id.split(':')[0]];
        if (l.stars >= 3) s.perfect++;
        if (/:review$/.test(id) && l.best >= E.PASS) { s.units++; if (u && u.kind === 'mission') s.missions++; }
      });
      Object.keys(x.cards || {}).forEach(function (id) { if (x.cards[id].reps > 0 && id.charAt(0) === 'w') s.words++; });
      var ct = x.counters || {}; s.speakOk += ct.speakOk || 0; s.idioms += ct.idioms || 0; s.traces += ct.traces || 0; s.night += ct.night || 0; s.early += ct.early || 0;
      s.checks += (x.checks || []).length;
    });
    var a1 = S.content.pathUnits().filter(function (u) { return u.level === 'A1'; });
    s.a1Done = a1.length > 0 && a1.every(function (u) { var l = c.lessons[u.id + ':review']; return l && l.best >= E.PASS; });
    s.best = E.bestStreak(p.days); s.streak = E.streak(p.days, t0);
    return s;
  }
  function checkBadges() {
    if (!S.profile) return [];
    var s = stats(), got = [];
    ACH.forEach(function (a) { if (!S.profile.badges[a[0]] && a[2](s)) { S.profile.badges[a[0]] = Date.now(); got.push(a[0]); } });
    if (got.length) { touch(true); emit('badges', got); }
    return got;
  }

  // ------------------------------------------------------------------ saving
  function touch(now) {
    if (!S.profile) return;
    S.profile.updatedAt = Date.now(); S.dirty = true;
    clearTimeout(S.timer);
    S.timer = setTimeout(function () { save(); }, now ? 0 : S.transport.persistent ? 1500 : 250);
  }
  function save(force) {
    if (!S.profile || (!S.dirty && !force)) return Promise.resolve(null);
    var p = S.profile; S.dirty = false;
    if (S.transport.persistent) { U.store.set('backup:' + p.key, p); setStatus('saving'); }
    return S.transport.save(p).then(function (r) {
      if (S.transport.persistent) { U.store.del('backup:' + p.key); setStatus('saved'); } else setStatus('device');
      return r;
    }, function (err) {
      S.dirty = true; setStatus(S.transport.online === false ? 'offline' : 'error');
      clearTimeout(S.timer); S.timer = setTimeout(function () { save(); }, 15000);
      return null;
    });
  }
  function flush() { clearTimeout(S.timer); if (S.dirty) save(); }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  return { defaultTarget: defaultTarget, edits: edits, addEdits: addEdits, init: init, on: on, profile: profile, settings: settings, login: login, logout: logout, course: course, courseKey: courseKey,
    setCourse: setCourse, resetCourse: resetCourse, info: info, needsSetup: needsSetup, objectives: objectives, setObjectives: setObjectives,
    plan: plan, setPlan: setPlan, setPlacement: setPlacement, finishSetup: finishSetup, log: log, todayXp: todayXp, goalMet: goalMet, streak: streak, answer: answer, count: count, markWord: markWord, wordSkills: wordSkills,
    finishLesson: finishLesson, card: card, learn: learn, review: review, newToday: newToday, countNew: countNew,
    ACH: ACH, stats: stats, checkBadges: checkBadges, touch: touch, save: save, flush: flush, status: function () { return S.status; } };
})();
