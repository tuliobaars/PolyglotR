/* ==========================================================================
   30-transport.js: where the curriculum comes from and where progress goes.
     LocalTransport  standalone HTML: curriculum embedded, profiles in this
                     browser's localStorage (several learners per device)
     ShinyTransport  Shiny: curriculum sent by the R server; profiles stored on
                     the server (any device), check answers graded server-side
   Protocol (Shiny), JSON strings:
     client -> server  input$pg_msg   {rid, kind, ...}
     server -> client  'pg-msg'       {rid, ok, data | error}   ('init' has no rid)
   ========================================================================== */
PG.transport = (function () {
  'use strict';
  var E = PG.engine, U = PG.util;

  // -------------------------------------------------------- local profiles
  var KEY = 'learners';
  function readDb() { var db = U.store.get(KEY, null); return db && db.users ? db : { schema: 'polyglotr/learners@1', users: {} }; }
  function writeDb(db) { U.store.set(KEY, db); }
  function newProfile(name) {
    var now = Date.now();
    return { schema: 'polyglotr/profile@2', key: E.nameKey(name), name: E.cleanName(name), createdAt: now, updatedAt: now, xp: 0,
      settings: {}, days: {}, badges: {}, courses: {}, resets: {} };
  }
  /** Profiles saved by the first PolyglotR draft ('polyglotr.profiles': {users: {key: {progress: {xp, courses}}}}). */
  function migrateLegacy() {
    var old = U.store.get('profiles', null);
    if (!old || !old.users || U.store.get('legacyMigrated', false)) return 0;
    var db = readDb(), n = 0, DAYS = [0, 1, 3, 7, 14], today = U.dayKey();
    Object.keys(old.users).forEach(function (k) {
      if (db.users[k] || !E.validName(k)) return;
      var prog = old.users[k].progress || {}, p = newProfile(k);
      p.xp = +prog.xp || 0; p.legacy = { source: 'polyglotr.profiles', importedAt: new Date().toISOString() };
      Object.keys(prog.courses || {}).forEach(function (ck) {
        var c0 = prog.courses[ck], cards = {}, lessons = {};
        Object.keys(c0.srs || {}).forEach(function (w) { var b = Math.max(1, Math.min(5, +c0.srs[w].box || 1));
          cards['w:' + w] = { due: c0.srs[w].due || today, ivl: DAYS[b - 1], ease: 2.5, reps: b - 1, lapses: 0, last: today }; });
        Object.keys(c0.units || {}).forEach(function (u) { var pct = +c0.units[u] || 0;
          lessons[u + ':review'] = { best: pct, stars: pct >= E.PASS ? 1 : 0, done: 1, last: p.createdAt }; });
        p.courses[ck] = { startedAt: p.createdAt, lessons: lessons, cards: cards };
        if (!p.settings.native) { var pr = ck.split('>'); p.settings.native = pr[0]; p.settings.target = pr[1]; }
      });
      db.users[p.key] = p; n++;
    });
    writeDb(db); U.store.set('legacyMigrated', true);
    return n;
  }

  function LocalTransport() {
    this.mode = 'html'; this.persistent = false;
    this.features = { classFromServer: false, persistence: false, leaderboard: true };
    this.migrated = migrateLegacy();
  }
  /** A web request for Songs & films (LRCLIB, MyMemory, Wikidata, OpenSubtitles, noembed): -> {status, text}. */
  function browserFetch(url, o) {
    o = o || {};
    if (!window.fetch) return Promise.reject(new Error('This browser cannot fetch.'));
    return window.fetch(url, { method: o.method || 'GET', headers: o.headers || {}, body: o.body || undefined, credentials: 'omit' })
      .then(function (r) { return r.text().then(function (t) { return { status: r.status, text: t }; }); },
        function () { throw new Error(navigator.onLine === false ? 'offline' : 'network or CORS error'); });
  }
  LocalTransport.prototype.fetch = browserFetch;
  LocalTransport.prototype.ready = function () {
    var c = PG.Content.fromPage();
    return c ? Promise.resolve(c) : Promise.reject(new Error('No curriculum embedded in this page.'));
  };
  LocalTransport.prototype.enter = function (name) {
    if (!E.validName(name)) return Promise.reject(new Error('bad_name'));
    var db = readDb(), k = E.nameKey(name);
    if (Object.prototype.hasOwnProperty.call(db.users, k)) return Promise.resolve({ status: 'existing', profile: db.users[k] });
    var p = newProfile(name); db.users[k] = p; writeDb(db);
    return Promise.resolve({ status: 'new', profile: p });
  };
  LocalTransport.prototype.save = function (p) {
    var db = readDb(); db.users[p.key] = E.mergeProfile(db.users[p.key], p); writeDb(db);
    return Promise.resolve({ saved: true, updatedAt: p.updatedAt });
  };
  LocalTransport.prototype.list = function () { var db = readDb(); return Object.keys(db.users).map(function (k) { return db.users[k]; }); };
  LocalTransport.prototype.remove = function (key) { var db = readDb(); delete db.users[key]; writeDb(db); };
  LocalTransport.prototype.leaderboard = function (weekStart) {
    var rows = this.list().filter(function (p) { return !(p.settings && p.settings.leaderboard === false); }).map(function (p) {
      var wk = 0; Object.keys(p.days || {}).forEach(function (d) { if (d >= weekStart) wk += p.days[d].xp || 0; });
      return { name: p.name, week: wk, xp: p.xp || 0, streak: E.streak(p.days, U.dayKey()) };
    }).sort(function (a, b) { return b.week - a.week || b.xp - a.xp; });
    return Promise.resolve({ weekStart: weekStart, rows: rows.slice(0, 30), scope: 'device' });
  };
  LocalTransport.prototype.checkStart = function () { return Promise.resolve(null); };
  LocalTransport.prototype.checkAnswer = function () { return Promise.resolve(null); };
  LocalTransport.prototype.checkFinish = function () { return Promise.resolve({ stored: 'browser' }); };
  LocalTransport.prototype.classData = function () { return Promise.reject(new Error('Only the Shiny app keeps learners on a server.')); };
  LocalTransport.prototype.downloadArchive = function () { return Promise.reject(new Error('Only available in the Shiny app.')); };
  LocalTransport.prototype.on = function () { return function () { }; };
  /** Standalone: telemetry stays on this device (Settings > Performance shows and downloads it). */
  LocalTransport.prototype.telemetry = function () { return Promise.resolve(null); };

  // ------------------------------------------------------------------- Shiny
  function ShinyTransport() {
    var self = this;
    this.mode = 'shiny'; this.persistent = true; this.pending = {}; this.seq = 0; this.features = {};
    this._ready = new Promise(function (res, rej) { self._res = res; self._rej = rej; });
    var attach = function () {
      window.Shiny.addCustomMessageHandler('pg-msg', function (raw) { self._onMessage(raw); });
      var hello = function () { self._send({ kind: 'hello', client: PG.version }); };
      if (window.Shiny.shinyapp && window.Shiny.shinyapp.isConnected && window.Shiny.shinyapp.isConnected()) hello();
      else document.addEventListener('shiny:connected', hello, { once: true });
      if (window.jQuery) window.jQuery(document).one('shiny:connected', function () { if (!self._helloSent) hello(); });
      var online = function () { if (self.online === false) { self.online = true; self._emit('online'); } else self.online = true; };
      document.addEventListener('shiny:connected', online);
      if (window.jQuery) window.jQuery(document).on('shiny:connected', online);
      var offline = function () {
        if (self.online === false) return;
        self.online = false;
        Object.keys(self.pending).forEach(function (rid) {
          var p = self.pending[rid]; clearTimeout(p.timer); delete self.pending[rid];
          p.reject(new Error('The connection to the server was lost.'));
        });
        self._emit('offline');
      };
      document.addEventListener('shiny:disconnected', offline);
      if (window.jQuery) window.jQuery(document).on('shiny:disconnected', offline);
    };
    if (window.Shiny && window.Shiny.addCustomMessageHandler) attach();
    else {
      var tries = 0, iv = setInterval(function () {
        if (window.Shiny && window.Shiny.addCustomMessageHandler) { clearInterval(iv); attach(); }
        else if (++tries > 400) { clearInterval(iv); self._rej(new Error('Shiny did not load.')); }
      }, 25);
    }
    setTimeout(function () { self._rej(new Error('The server did not send the curriculum (timeout).')); }, 45000);
  }
  /** One message per macrotask, so Shiny never coalesces two values of input$pg_msg. */
  ShinyTransport.prototype._send = function (obj) {
    var self = this;
    if (obj.kind === 'hello') this._helloSent = true;
    (this._queue = this._queue || []).push(JSON.stringify(obj));
    if (this._pumping) return;
    this._pumping = true;
    (function pump() {
      var m = self._queue.shift();
      if (m === undefined) { self._pumping = false; return; }
      window.Shiny.setInputValue('pg_msg', m, { priority: 'event' });
      setTimeout(pump, 0);
    })();
  };
  ShinyTransport.prototype._onMessage = function (raw) {
    var msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (msg && typeof msg.json === 'string') msg = JSON.parse(msg.json);
    if (msg.kind === 'init') {
      if (!msg.ok) return this._rej(new Error(msg.error || 'The server could not load the curriculum.'));
      this.user = msg.data.user || null;
      this.features = msg.data.features || {};
      if (msg.data.pictures) PG.Content.pictureBase = msg.data.pictures;   // the server's pictures folder
      return this._res(new PG.Content(msg.data.content));
    }
    var p = this.pending[msg.rid];
    if (!p) return;
    clearTimeout(p.timer); delete this.pending[msg.rid];
    if (msg.ok) p.resolve(msg.data); else p.reject(new Error(msg.error || 'Server error'));
  };
  ShinyTransport.prototype.request = function (kind, payload, timeoutMs) {
    var self = this, rid = 'r' + (++this.seq) + '-' + Date.now().toString(36);
    if (this.online === false) return Promise.reject(new Error('Offline'));
    return new Promise(function (resolve, reject) {
      self.pending[rid] = { resolve: resolve, reject: reject,
        timer: setTimeout(function () { delete self.pending[rid]; reject(new Error('The server did not answer in time.')); }, timeoutMs || 20000) };
      var o = { rid: rid, kind: kind }; Object.keys(payload || {}).forEach(function (k) { o[k] = payload[k]; });
      self._send(o);
    });
  };
  ShinyTransport.prototype.on = function (ev, fn) {
    var ls = (this._ls = this._ls || {}); ls[ev] = (ls[ev] || []).concat(fn);
    return function () { ls[ev] = (ls[ev] || []).filter(function (f) { return f !== fn; }); };
  };
  ShinyTransport.prototype._emit = function (ev) { ((this._ls || {})[ev] || []).forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } }); };
  ShinyTransport.prototype.ready = function () { return this._ready; };
  ShinyTransport.prototype.enter = function (name) { return this.request('enter', { name: name }); };
  ShinyTransport.prototype.save = function (p, wantMerged) { return this.request('save', { profileJson: JSON.stringify(p), wantMerged: !!wantMerged }); };
  ShinyTransport.prototype.list = function () { return []; };
  ShinyTransport.prototype.leaderboard = function (weekStart) {
    return this.request('leaderboard', { weekStart: weekStart }).then(function (d) { d.scope = 'server'; d.rows = [].concat(d.rows || []); return d; });
  };
  ShinyTransport.prototype.checkStart = function (ck) {
    return this.request('check_start', { checkId: ck.id, course: ck.course, areas: ck.areas, length: ck.length });
  };
  ShinyTransport.prototype.checkAnswer = function (ck, rec) {
    return this.request('check_answer', { checkId: ck.id, itemId: rec.itemId, response: rec.response, confidence: rec.confidence, timeMs: rec.timeMs });
  };
  ShinyTransport.prototype.checkFinish = function (result) { return this.request('check_finish', { resultJson: JSON.stringify(result) }, 30000); };
  /** Anonymous performance report (no name, no answers), stored by the server in telemetry.csv. */
  ShinyTransport.prototype.telemetry = function (event, report) { return this.request('telemetry', { event: event, report: report }, 10000); };
  /** Usage events (see 36-usage.js), stored by the server in usage.csv under a pseudonym of the learner. */
  ShinyTransport.prototype.usage = function (events) { return this.request('usage', { events: events }, 15000); };
  /** Web requests go through the server: no CORS limits, and the server's API keys stay on the server. */
  ShinyTransport.prototype.fetch = function (url, o) {
    o = o || {};
    return this.request('fetch', { url: url, method: o.method || 'GET', headers: o.headers || {}, body: o.body || '' }, 40000);
  };
  /** Speech from the server's natural voice service (see R/media.R: pg_tts): -> {mime, b64}. */
  ShinyTransport.prototype.tts = function (text, lang, speed) { return this.request('tts', { text: text, lang: lang, speed: speed || 1 }, 40000); };
  ShinyTransport.prototype.classData = function (code) {
    return this.request('class', { code: code || '' }, 30000).then(function (d) { d.profiles = [].concat(d.profiles || []); return d; });
  };
  ShinyTransport.prototype.downloadArchive = function () {
    var a = document.getElementById('pg_archive');
    if (!a || !a.getAttribute('href')) return Promise.reject(new Error('The archive download is not ready yet.'));
    a.click(); return Promise.resolve(true);
  };

  function detectMode(root) {
    var m = root && root.getAttribute('data-mode');
    if (m) return m;
    return window.Shiny || document.querySelector('script[src*="shiny"]') ? 'shiny' : 'html';
  }
  function create(root) { return detectMode(root) === 'shiny' ? new ShinyTransport() : new LocalTransport(); }
  return { browserFetch: browserFetch, create: create, LocalTransport: LocalTransport, ShinyTransport: ShinyTransport, detectMode: detectMode, newProfile: newProfile };
})();
