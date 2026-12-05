/* ==========================================================================
   36-usage.js: usage and engagement events (what is used, for how long,
   what is finished or left), to improve the app.
     track(kind, data)   one event: {t, s (session), k (kind), v (view), c (course), d (data)}
   Events are kept on this device (the last 5,000, for Settings > Your usage)
   and, with the Shiny app, sent in batches to the server, which stores them
   in usage.csv under a pseudonym derived from the learner (never the name,
   never answers' content): see pg_usage() and pg_engagement() in R.
   Off when the learner unticks "Share usage statistics" (Settings).
   Kinds: session, view, view_end, setup, objectives, lesson_start, lesson_end,
   lesson_quit, practice_start, practice_end, answer, cards, speak, dialogue,
   tonecoach, audio, speed, mute, check_start, check_end, ui_lang, install.
   ========================================================================== */
PG.usage = (function () {
  'use strict';
  var U = PG.util;
  var SESSION_GAP = 30 * 60 * 1000, KEEP = 3000, BATCH = 40;
  var buf = [], transport = null, timer = null, view = null, viewAt = 0, hooks = [], local = null, saveTimer = null;
  // the device log is read once and written at most every 2 seconds (it can hold a few hundred kB)
  function localLog() { if (!local) { local = U.store.get('usageLog', []); if (!Array.isArray(local)) local = []; } return local; }
  function saveLocal(now) {
    clearTimeout(saveTimer); saveTimer = null;
    var write = function () { saveTimer = null; if (local) U.store.set('usageLog', local); };
    if (now) write(); else saveTimer = setTimeout(write, 2000);
  }

  function profile() { return PG.learner && PG.learner.profile ? PG.learner.profile() : null; }
  function enabled() {
    var p = profile();
    if (p && p.settings && p.settings.usage === false) return false;
    return U.store.get('usageOff', false) !== true;
  }
  function courseKey() { var p = profile(); return p && p.settings ? (p.settings.native || '') + '>' + (p.settings.target || '') : ''; }
  function learnerTag() { var p = profile(); return p && p.key ? 'u' + U.hashStr('usage:' + p.key).toString(36) : ''; }
  function device() {
    var w = window.innerWidth || 0;
    return { mode: (PG.app && PG.app.state && PG.app.state.mode) || 'html', ui: PG.i18n.get(), w: w < 600 ? 'phone' : w < 1024 ? 'tablet' : 'desktop',
      pwa: !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true,
      touch: 'ontouchstart' in window };
  }
  /** The current session (a new one after 30 minutes without events). */
  function session() {
    var s = U.store.get('usageSession', null), now = Date.now(), fresh = false;
    if (!s || now - (s.last || 0) > SESSION_GAP) { s = { id: Math.random().toString(36).slice(2, 10), start: now }; fresh = true; }
    s.last = now; U.store.set('usageSession', s);
    return { s: s, fresh: fresh };
  }
  function push(ev) {
    buf.push(ev);
    var lg = localLog(); lg.push(ev); if (lg.length > KEEP) lg.splice(0, lg.length - KEEP);
    if (!saveTimer) saveLocal();
    hooks.forEach(function (f) { try { f(ev); } catch (e) { /* ignore */ } });
    if (buf.length >= BATCH) flush(); else schedule();
  }
  function track(kind, data) {
    if (!enabled()) return null;
    var ss = session(), base = { s: ss.s.id, u: learnerTag(), v: view || '', c: courseKey() };
    if (ss.fresh && kind !== 'session') push(Object.assign({ t: Date.now(), k: 'session', d: device() }, base));
    var ev = Object.assign({ t: Date.now(), k: String(kind), d: data || null }, base);
    push(ev);
    return ev;
  }
  /** A view was opened: closes the previous one with the time spent on it. */
  function setView(name) {
    var now = Date.now();
    if (view && viewAt && name !== view) track('view_end', { view: view, ms: Math.min(now - viewAt, 3600000) });
    if (name === view) return;
    view = name; viewAt = now;
    track('view', { view: name });
  }
  function schedule() { if (!timer) timer = setTimeout(function () { timer = null; flush(); }, 20000); }
  /** Send the buffered events (Shiny); in the standalone page they only stay on this device. */
  function flush() {
    clearTimeout(timer); timer = null;
    if (!buf.length || !transport || !transport.usage) { if (!transport || !transport.usage) buf = []; return Promise.resolve(0); }
    var out = buf.splice(0, 200);
    return transport.usage(out).then(function () { return out.length; }, function () { buf = out.concat(buf).slice(-500); return 0; });
  }
  function init(tr) {
    transport = tr;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { if (view && viewAt) { track('view_end', { view: view, ms: Math.min(Date.now() - viewAt, 3600000) }); viewAt = Date.now(); } flush(); saveLocal(true); }
      else viewAt = Date.now();
    });
  }
  function log() { return localLog().slice(); }
  function clear() { local = []; saveLocal(true); buf = []; }
  function on(f) { hooks.push(f); }

  /**
   * Summary of events (this device's log by default): sessions, time per view, lessons started / finished /
   * left by kind, answers by exercise type, feature use. Mirrors pg_engagement() in R.
   */
  function summary(events, who) {
    var ev = (events || log()).filter(function (e) { return !who || e.u === who; });
    var out = { events: ev.length, sessions: 0, minutes: 0, views: {}, lessons: {}, types: {}, features: {}, days: 0 };
    var sess = {}, days = {};
    ev.forEach(function (e) {
      sess[e.s] = sess[e.s] || { a: e.t, b: e.t }; sess[e.s].a = Math.min(sess[e.s].a, e.t); sess[e.s].b = Math.max(sess[e.s].b, e.t);
      days[new Date(e.t).toISOString().slice(0, 10)] = 1;
      var d = e.d || {};
      if (e.k === 'view_end' && d.view) { var v = out.views[d.view] = out.views[d.view] || { n: 0, ms: 0 }; v.n++; v.ms += +d.ms || 0; }
      if (e.k === 'view' && d.view) out.features[d.view] = (out.features[d.view] || 0) + 1;
      if (/^lesson_|^practice_/.test(e.k)) {
        var lk = e.k.indexOf('practice') === 0 ? 'practice:' + (d.mode || '?') : String(d.kind || '?').replace(/^words\d+$/, 'words');
        var l = out.lessons[lk] = out.lessons[lk] || { started: 0, finished: 0, left: 0 };
        if (/_start$/.test(e.k)) l.started++; else if (/_end$/.test(e.k)) l.finished++; else if (/_quit$/.test(e.k)) l.left++;
      }
      if (e.k === 'answer') { var tp = out.types[d.type || '?'] = out.types[d.type || '?'] || { n: 0, ok: 0, ms: 0 }; tp.n++; if (d.ok) tp.ok++; tp.ms += +d.ms || 0; }
      if (['speak', 'dialogue', 'tonecoach', 'audio', 'speed', 'mute', 'cards', 'ui_lang', 'install'].indexOf(e.k) >= 0) out.features[e.k] = (out.features[e.k] || 0) + 1;
    });
    out.sessions = Object.keys(sess).length;
    out.minutes = Math.round(Object.keys(sess).reduce(function (a, k) { return a + (sess[k].b - sess[k].a); }, 0) / 60000);
    out.days = Object.keys(days).length;
    return out;
  }
  return { track: track, setView: setView, flush: flush, init: init, log: log, clear: clear, on: on, summary: summary, enabled: enabled,
    view: function () { return view; } };
})();
