/* ==========================================================================
   01-perf.js: performance telemetry and the effects level.
     - load and boot timings (navigation timing, first paint, our own marks)
     - time to render each view, long main-thread tasks, JS heap
     - frame rate sampled for a moment after start-up, after each view change
       and during effects (confetti), never continuously
     - the effects level: 'full' or 'lite' (no animated background, no glass
       blur, fewer particles). 'auto' starts full and switches to lite when the
       device is low-end, asks for reduced motion or measures < 30 fps.
   The report is shown in Settings and can be downloaded; the Shiny app also
   stores it on the server (pg_telemetry()). Nothing about the learner is in it.
   ========================================================================== */
PG.perf = (function () {
  'use strict';
  var now = function () { return window.performance && performance.now ? performance.now() : Date.now(); };
  var T = { marks: { script: Math.round(PG.t0 || 0) }, views: [], samples: [], longTasks: { n: 0, ms: 0, max: 0 }, effects: 'full', reason: 'default', tuned: false };
  var busy = false, listeners = [];

  function mark(name) { if (!(name in T.marks)) T.marks[name] = Math.round(now()); }
  function since(name) { return T.marks[name] === undefined ? null : Math.round(now() - T.marks[name]); }
  function view(name, ms) {
    T.views.push({ view: name, ms: Math.round(ms), at: Math.round(now()) });
    if (T.views.length > 80) T.views.shift();
  }

  try {
    if (window.PerformanceObserver && (PerformanceObserver.supportedEntryTypes || []).indexOf('longtask') >= 0) {
      new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (e) { T.longTasks.n++; T.longTasks.ms += e.duration; T.longTasks.max = Math.max(T.longTasks.max, e.duration); });
      }).observe({ type: 'longtask', buffered: true });
    }
  } catch (e) { /* not supported */ }

  /** Frame-rate sample over `ms` milliseconds (skipped while another one runs or the page is hidden). */
  function sample(label, ms) {
    if (busy || document.hidden || !window.requestAnimationFrame) return Promise.resolve(null);
    busy = true;
    return new Promise(function (done) {
      var t = [], start = now();
      function f(x) {
        t.push(x);
        if (x - start < (ms || 1500) && !document.hidden) return requestAnimationFrame(f);
        busy = false;
        if (t.length < 3) return done(null);
        var d = []; for (var i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]);
        d.sort(function (a, b) { return a - b; });
        var s = { label: label, fps: Math.round(10000 * (t.length - 1) / (t[t.length - 1] - t[0])) / 10,
          medianMs: Math.round(d[Math.floor(d.length / 2)] * 10) / 10, p95Ms: Math.round(d[Math.min(d.length - 1, Math.floor(d.length * 0.95))] * 10) / 10,
          janky: d.filter(function (x) { return x > 50; }).length, frames: t.length, effects: T.effects, at: Math.round(start) };
        T.samples.push(s); if (T.samples.length > 60) T.samples.shift();
        done(s);
      }
      requestAnimationFrame(f);
    });
  }

  // ------------------------------------------------------------- effects
  function pref() { return PG.util.store.get('effects', 'auto'); }
  function lowEnd() {
    var n = navigator.hardwareConcurrency || 8, m = navigator.deviceMemory || 8, c = navigator.connection || {};
    return n <= 2 || m <= 2 || !!c.saveData;
  }
  function apply(mode, reason) {
    T.effects = mode; T.reason = reason;
    document.documentElement.classList.toggle('pg-lite', mode === 'lite');
    listeners.forEach(function (f) { try { f(mode); } catch (e) { /* ignore */ } });
  }
  function initEffects() {
    var p = pref();
    if (p === 'full' || p === 'lite') return apply(p, 'setting');
    if (PG.util.reducedMotion()) return apply('lite', 'reduced-motion');
    if (lowEnd()) return apply('lite', 'device');
    apply('full', 'auto');
  }
  function setEffects(p) { PG.util.store.set('effects', p); T.tuned = false; initEffects(); }
  /** 'auto' drops to lite when a sample shows the device struggling. */
  function tune(s) {
    if (!s || pref() !== 'auto' || T.effects !== 'full' || T.tuned) return;
    if (s.fps < 30 || s.p95Ms > 70) { T.tuned = true; apply('lite', 'measured ' + s.fps + ' fps'); }
  }
  function lite() { return T.effects === 'lite'; }

  // -------------------------------------------------------------- report
  function median(a) { if (!a.length) return null; var b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.floor(b.length / 2)]; }
  function report() {
    var nav = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    var fcp = performance.getEntriesByName ? (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime : null;
    var vm = T.views.map(function (v) { return v.ms; }), idle = T.samples.filter(function (s) { return s.label === 'idle'; })[0] || null;
    var fx = T.samples.filter(function (s) { return s.label !== 'idle'; });
    var mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e5) / 10 : null;
    return {
      app: PG.version, mode: (PG.app && PG.app.state && PG.app.state.mode) || null,
      curriculum: PG.app && PG.app.state && PG.app.state.content ? PG.app.state.content.version : null,
      load: { domInteractive: nav.domInteractive ? Math.round(nav.domInteractive) : null, domContentLoaded: nav.domContentLoadedEventEnd ? Math.round(nav.domContentLoadedEventEnd) : null,
        firstPaint: fcp ? Math.round(fcp) : null, pageKB: nav.decodedBodySize ? Math.round(nav.decodedBodySize / 1024) : null },
      marks: T.marks,
      boot: { scriptToContent: diff('script', 'content'), contentToFirstView: diff('content', 'firstView'), firstView: T.marks.firstView || null },
      views: { n: vm.length, medianMs: median(vm), maxMs: vm.length ? Math.max.apply(null, vm) : null, last: T.views.slice(-12) },
      fps: { idle: idle ? idle.fps : null, idleP95Ms: idle ? idle.p95Ms : null, medianAfterViews: median(fx.map(function (s) { return s.fps; })),
        worst: fx.length ? Math.min.apply(null, fx.map(function (s) { return s.fps; })) : null, samples: T.samples.slice(-12) },
      longTasks: { n: T.longTasks.n, totalMs: Math.round(T.longTasks.ms), maxMs: Math.round(T.longTasks.max) },
      heapMB: mem, effects: T.effects, effectsReason: T.reason,
      device: { cores: navigator.hardwareConcurrency || null, memoryGB: navigator.deviceMemory || null, dpr: window.devicePixelRatio || 1,
        viewport: window.innerWidth + 'x' + window.innerHeight, browser: browser(), touch: 'ontouchstart' in window }
    };
  }
  function diff(a, b) { return T.marks[a] !== undefined && T.marks[b] !== undefined ? T.marks[b] - T.marks[a] : null; }
  function browser() {
    var u = navigator.userAgent || '', m = u.match(/(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/);
    var name = !m ? 'other' : m[1] === 'Edg' ? 'Edge' : m[1] === 'OPR' ? 'Opera' : m[1] === 'Version' ? (/Safari/.test(u) ? 'Safari' : 'other') : m[1];
    var os = /Android/.test(u) ? 'Android' : /iPhone|iPad|iPod/.test(u) ? 'iOS' : /Mac OS X/.test(u) ? 'macOS' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'other';
    return name + (m ? ' ' + m[2] : '') + ' · ' + os;
  }
  /** Short summaries of the last sessions on this device (Settings shows the trend). */
  function remember() {
    var r = report(), log = PG.util.store.get('perfLog', []);
    log.push({ at: new Date().toISOString(), firstView: r.boot.firstView, fps: r.fps.idle, views: r.views.medianMs, effects: r.effects });
    PG.util.store.set('perfLog', log.slice(-20));
    return r;
  }
  function onEffects(f) { listeners.push(f); }

  return { mark: mark, since: since, view: view, sample: sample, report: report, remember: remember, initEffects: initEffects, setEffects: setEffects,
    tune: tune, lite: lite, pref: pref, onEffects: onEffects, now: now };
})();
