/*! PolyglotR 2.5.0 | built from srcjs/ by data-raw/build.R: do not edit */
/* ==========================================================================
   00-core.js: namespace, DOM helpers, text formatting, RNG, storage, dates
   (adapted from QuantSkill 2.3)
   ========================================================================== */
var PG = (window.PolyglotR = window.PolyglotR || {});
PG.version = '2.5.0';
PG.t0 = window.performance && performance.now ? performance.now() : 0;     // script start (see 01-perf.js)

PG.util = (function () {
  'use strict';

  /** Hyperscript: h('div.cls#id', {attrs}, children...) */
  function h(sel, attrs) {
    var m = sel.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i) || [];
    var tag = m[1] || 'div';
    var el = /^(svg|path|circle|line|polygon|polyline|g|text|rect|defs|linearGradient|radialGradient|stop|ellipse|clipPath|mask|filter|feGaussianBlur|tspan)$/.test(tag)
      ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    (m[2] || '').replace(/([.#])([\w-]+)/g, function (_, t, v) {
      if (t === '.') el.classList.add(v); else el.id = v;
    });
    var kids = Array.prototype.slice.call(arguments, 2);
    if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach(function (c) { el.classList.add(c); });
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) {
        if (s.indexOf('--') === 0) el.style.setProperty(s, v[s]); else el.style[s] = v[s];
      });
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'dataset') Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    append(el, kids);
    return el;
  }
  function append(el, kids) {
    kids.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) return append(el, c);
      el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    });
    return el;
  }
  function $(s, root) { return (root || document).querySelector(s); }
  function $$(s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  var svgCache = {};
  /** Icon element; each icon's markup is parsed once and then cloned (cheaper on long lists). */
  function svg(markup, cls) {
    var tpl = svgCache[markup];
    if (!tpl) { tpl = svgCache[markup] = document.createElement('span'); tpl.innerHTML = markup; }
    var d = tpl.cloneNode(true);
    d.className = 'pg-ico' + (cls ? ' ' + cls : '') + (PG.icons && (markup === PG.icons.arrow || markup === PG.icons.back) ? ' is-dir' : '');   // mirrored in right-to-left pages
    return d;
  }

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }

  /** Mini markdown: `code` (multi-backtick aware), **bold**, *em*, line breaks. Returns HTML. */
  function md(src) {
    var s = String(src || ''), out = '', i = 0, codes = [];
    // extract code spans first
    var re = /(`+)([\s\S]*?[^`])\1(?!`)/g, last = 0, m, tmp = '';
    while ((m = re.exec(s))) {
      tmp += s.slice(last, m.index) + '\u0000' + codes.length + '\u0000';
      codes.push(m[2].replace(/^ (.*) $/, '$1'));
      last = re.lastIndex;
    }
    tmp += s.slice(last);
    out = esc(tmp)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
      .replace(/\n/g, '<br>');
    out = out.replace(/\u0000(\d+)\u0000/g, function (_, k) { return '<code>' + esc(codes[+k]) + '</code>'; });
    void i;
    return out;
  }
  /** Plain text version of md (for PDF): strips markers. */
  function plain(src) {
    return String(src || '').replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, function (_, __, c) { return c.replace(/^ (.*) $/, '$1'); })
      .replace(/\*\*([^*]+)\*\*/g, '$1');
  }

  // ------------------------------------------------------------------ random
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { var h1 = 2166136261; for (var i = 0; i < s.length; i++) { h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 16777619); } return h1 >>> 0; }
  function shuffle(arr, rng) {
    var a = arr.slice(); rng = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function uid(p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  // ----------------------------------------------------------------- storage
  var PFX = 'polyglotr.';
  var mem = {};
  var store = {
    get: function (k, d) {
      try { var v = window.localStorage.getItem(PFX + k); return v === null ? (k in mem ? mem[k] : d) : JSON.parse(v); }
      catch (e) { return k in mem ? mem[k] : d; }
    },
    set: function (k, v) { mem[k] = v; try { window.localStorage.setItem(PFX + k, JSON.stringify(v)); } catch (e) { /* private mode / quota */ } },
    del: function (k) { delete mem[k]; try { window.localStorage.removeItem(PFX + k); } catch (e) { /* ignore */ } }
  };

  // ------------------------------------------------------------------- misc
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function pct(x) { return x === null || x === undefined ? '–' : Math.round(x * 100) + '%'; }
  var locale, dateFmt = {};
  function setLocale(l) { locale = l; dateFmt = {}; }
  /** Intl formatters are expensive to create: one per locale and style. */
  function formatter(kind, o) {
    if (!dateFmt[kind]) { try { dateFmt[kind] = new Intl.DateTimeFormat(locale, o); } catch (e) { dateFmt[kind] = new Intl.DateTimeFormat('en', o); } }
    return dateFmt[kind];
  }
  function fmtDate(d) {
    d = d ? new Date(d) : new Date();
    return formatter('date', { year: 'numeric', month: 'short', day: 'numeric' }).format(d);
  }
  function fmtDateTime(d) {
    d = d ? new Date(d) : new Date();
    return formatter('datetime', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
  }
  function fmtDuration(ms) {
    var s = Math.round((ms || 0) / 1000), m = Math.floor(s / 60);
    return m ? m + ' min ' + (s % 60) + ' s' : s + ' s';
  }
  /** Local calendar day 'YYYY-MM-DD' (activity, streaks and due dates use the learner's own days). */
  function dayKey(d) {
    d = d === undefined ? new Date() : new Date(d);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function addDays(key, n) { var p = key.split('-'); return dayKey(new Date(+p[0], +p[1] - 1, +p[2] + n)); }
  function daysBetween(a, b) { var pa = a.split('-'), pb = b.split('-'); return Math.round((Date.UTC(+pb[0], pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], pa[1] - 1, +pa[2])) / 864e5); }
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'anonymous'; }
  function download(name, data, type) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }
  function readFile(file) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result)); }; r.onerror = rej; r.readAsText(file); });
  }
  function debounce(fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
  function reducedMotion() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function hexToRgb(hex) { var m = String(hex).replace('#', ''); if (m.length === 3) m = m.split('').map(function (c) { return c + c; }).join(''); var n = parseInt(m, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(hexA, hexB, t) {
    var a = hexToRgb(hexA), b = hexToRgb(hexB);
    return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(lerp(a[i], b[i], t)).toString(16)).slice(-2); }).join('');
  }

  function luminance(hex) { return hexToRgb(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }
  /** A shade of hex on which white text has good contrast. */
  function fillFor(hex) { var L = luminance(hex); return L > 0.2 ? mix(hex, '#000000', Math.min(0.45, (L - 0.12) * 1.1)) : hex; }
  /** A shade of hex readable as text on white. */
  function inkFor(hex) { return luminance(hex) > 0.18 ? mix(hex, '#000000', 0.35) : hex; }

  return {
    luminance: luminance, fillFor: fillFor, inkFor: inkFor,
    h: h, append: append, $: $, $$: $$, clear: clear, svg: svg, esc: esc, md: md, plain: plain,
    mulberry32: mulberry32, hashStr: hashStr, shuffle: shuffle, uid: uid, store: store,
    clamp: clamp, lerp: lerp, easeOutCubic: easeOutCubic, easeInOut: easeInOut, pct: pct,
    fmtDate: fmtDate, fmtDateTime: fmtDateTime, fmtDuration: fmtDuration, slug: slug, download: download,
    setLocale: setLocale, dayKey: dayKey, addDays: addDays, daysBetween: daysBetween, readFile: readFile,
    debounce: debounce, reducedMotion: reducedMotion, hexToRgb: hexToRgb, mix: mix
  };
})();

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

/* ==========================================================================
   05-i18n.js: interface language. Strings live in inst/extdata/content/ui.tsv
   (one column per language) and arrive with the curriculum; English is the
   fallback for any missing string. The interface follows the learner's own
   ("I speak") language unless they pick another interface language (globe
   menu, Settings): every language of languages.tsv can be an interface
   language, and right-to-left ones (Arabic, Hebrew) turn the page around.
   ========================================================================== */
PG.i18n = (function () {
  'use strict';
  var tables = { en: {} }, lang = 'en', dirs = {}, order = [];
  var LOCALES = { en: 'en-US', pt: 'pt-BR', zh: 'zh-CN', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN', ar: 'ar', de: 'de-DE', ru: 'ru-RU', he: 'he-IL' };
  /** load(ui, languages): the strings of every interface language, and the languages (for their direction and order). */
  function load(ui, languages) {
    tables = ui || { en: {} };
    dirs = {}; order = [];
    (languages || []).forEach(function (l) { dirs[l.id] = l.dir === 'rtl' ? 'rtl' : 'ltr'; order.push(l.id); });
  }
  /** Interface languages: those with (nearly) every string translated. */
  function available() {
    var n = Object.keys(tables.en || {}).length;
    var ids = Object.keys(tables).filter(function (l) { return Object.keys(tables[l] || {}).length >= 0.9 * n; });
    return ids.sort(function (a, b) { return (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99); });
  }
  function set(l) {
    lang = tables[l] ? l : 'en';
    PG.util.setLocale(LOCALES[lang] || lang);
    var d = dirs[lang] || 'ltr', de = document.documentElement;
    de.setAttribute('lang', lang); de.setAttribute('dir', d);
    try { var root = document.getElementById('polyglotr') || document.querySelector('.pg'); if (root) root.setAttribute('dir', d); } catch (e) { /* no page */ }
    return lang;
  }
  function dir() { return dirs[lang] || 'ltr'; }
  /** The browser's preferred languages (navigator.languages, in order) mapped to the first available interface language, else 'en'.
      Region and script subtags are dropped (pt-BR, pt-PT -> pt; zh-TW, zh-Hans -> zh) and old codes mapped (iw -> he). */
  var ALIAS = { iw: 'he', 'in': 'id', ji: 'yi', nb: 'no', nn: 'no', cmn: 'zh', yue: 'zh' };
  function detect(prefs) {
    var avail = available();
    if (!prefs) { try { prefs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || navigator.userLanguage || 'en']; } catch (e) { prefs = ['en']; } }
    for (var i = 0; i < prefs.length; i++) {
      var code = String(prefs[i] || '').toLowerCase().replace('_', '-').split('-')[0];
      code = ALIAS[code] || code;
      if (avail.indexOf(code) >= 0) return code;
    }
    return 'en';
  }
  function get() { return lang; }
  function has(key) { return !!((tables[lang] || {})[key] || (tables.en || {})[key]); }
  /** t('key', {n: 3}) -> string; 'key_one' / 'key_other' are chosen by the number n when they exist. */
  function t(key, vars) {
    var k = key;
    if (vars && typeof vars.n === 'number') {
      var form = plural(vars.n);
      if (has(key + '_' + form)) k = key + '_' + form; else if (has(key + '_other')) k = key + '_other';
    }
    var s = (tables[lang] || {})[k];
    if (s === undefined || s === '') s = (tables.en || {})[k];
    if (s === undefined) { if (window.console) console.warn('PolyglotR: missing string', key); return key; }
    return vars ? String(s).replace(/\{(\w+)\}/g, function (m, v) { return vars[v] === undefined ? m : fmtVar(vars[v]); }) : s;
  }
  var pr = {};
  function plural(n) {
    if (n === 0 && lang === 'pt') return 'other';          // CLDR puts 0 with 'one' in Portuguese; '0 palavras' reads better
    try { pr[lang] = pr[lang] || new Intl.PluralRules(LOCALES[lang] || lang); return pr[lang].select(n); } catch (e) { return n === 1 ? 'one' : 'other'; }
  }
  function fmtVar(v) { return typeof v === 'number' ? num(v) : v; }
  var numFmt = {};
  function num(v, digits) {
    var k = lang + '|' + (digits === undefined ? '' : digits);
    try {
      if (!numFmt[k]) numFmt[k] = new Intl.NumberFormat(LOCALES[lang] || lang, digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits });
      return numFmt[k].format(v);
    } catch (e) { return digits === undefined ? String(v) : (+v).toFixed(digits); }
  }
  /** Pick the learner's language from a multilingual field {en, pt, zh}, falling back to English. */
  function ml(obj, l) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    l = l || lang;
    return obj[l] || obj.en || obj[Object.keys(obj)[0]] || '';
  }
  return { load: load, set: set, get: get, t: t, ml: ml, num: num, has: has, available: available, dir: dir, detect: detect, LOCALES: LOCALES, locale: function () { return LOCALES[lang] || lang; } };
})();

/* ==========================================================================
   10-content.js: the curriculum model (built from inst/extdata/content/*.tsv
   by pg_build_curriculum()). Tables arrive column-major; this turns them into
   objects with per-language fields, e.g. word.t.pt = 'água', word.roman.zh.
   ========================================================================== */
PG.Content = (function () {
  'use strict';
  function rows(cols) {
    if (!cols) return [];
    if (Array.isArray(cols)) return cols;
    var keys = Object.keys(cols), n = keys.length ? cols[keys[0]].length : 0, out = [];
    for (var i = 0; i < n; i++) { var r = {}; keys.forEach(function (k) { r[k] = cols[k][i]; }); out.push(r); }
    return out;
  }
  /** Check items as stored in curriculum.json (see pg_pack_check() in R/content.R) -> item objects. */
  var EX_KINDS = ['gap', 'choice', 'listen', 'tone', 'order', 'text'];
  var B36 = []; '0123456789abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (ch, i) { B36[ch.charCodeAt(0)] = i; });
  function unpack(p) {
    var n = p.n, dec = {};
    Object.keys(p.cols).forEach(function (k) {
      var c = p.cols[k], a = new Array(n), w = c.w, s = c.i, d = c.d;
      if (k === 'a' || k === 'b' || k === 'c') d = d.map(Number);
      for (var j = 0, o = 0; j < n; j++, o += w) { var v = 0; for (var q = 0; q < w; q++) v = v * 36 + B36[s.charCodeAt(o + q)]; a[j] = d[v]; }
      dec[k] = a;
    });
    var tok = p.tokens.map(function (x) { return String(x).trim(); }), w = p.w, out = new Array(n);
    for (var j = 0; j < n; j++) {
      var s = p.options[j], opts = [];
      for (var o = 0; o < s.length; o += w) { var v = 0; for (var q = 0; q < w; q++) v = v * 36 + B36[s.charCodeAt(o + q)]; if (tok[v]) opts.push(tok[v]); }
      var kind = dec.kind[j], ref = dec.ref[j], tg = dec.target[j];
      out[j] = { id: EX_KINDS.indexOf(kind) >= 0 ? 'ex.' + ref : kind + '.' + tg + '.' + ref, target: tg, area: dec.area[j], kind: kind, ref: ref,
        topic: dec.topic[j], level: dec.level[j], type: dec.type[j], options: opts, answer: dec.answer[j], a: dec.a[j], b: dec.b[j], c: dec.c[j] };
    }
    return out;
  }
  function split(v) { return String(v || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean); }
  function extra(v) { var o = {}; String(v || '').split(';').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); }); return o; }

  function Content(bundle) {
    var self = this;
    this.version = bundle.version || 'dev';
    this.built = bundle.built;
    this.languages = (bundle.languages || []).slice().sort(function (a, b) { return a.order - b.order; });
    this.lang = {}; this.languages.forEach(function (l) { self.lang[l.id] = l; });
    this.enabled = this.languages.filter(function (l) { return l.enabled; }).map(function (l) { return l.id; });
    this.skills = (bundle.skills || []).slice().sort(function (a, b) { return a.order - b.order; });
    this.skill = {}; this.skills.forEach(function (s) { self.skill[s.id] = s; });
    this.units = (bundle.units || []).slice().sort(function (a, b) { return a.order - b.order; });
    this.units.forEach(function (u) { u.kind = u.kind || 'path'; u.objective = u.objective || ''; u.icon = u.icon || 'book'; });
    this.unit = {}; this.units.forEach(function (u, i) { u.index = i; self.unit[u.id] = u; });
    /** Learning objectives (travel, work, films...): each is a special path starting with its mission unit. */
    this.objectives = (bundle.objectives || []).map(function (o) {
      return { id: o.id, order: o.order, icon: o.icon || 'target', color: o.color, color2: o.color2, title: o.title || {}, tagline: o.tagline || {}, goal: o.goal || {},
        units: [].concat(o.units || []).filter(function (u) { return self.unit[u]; }), skills: o.skills || {}, target: o.target || {}, practice: [].concat(o.practice || []) };
    }).sort(function (a, b) { return a.order - b.order; });
    this.objective = {}; this.objectives.forEach(function (o) { self.objective[o.id] = o; });
    var L = this.enabled.concat(this.languages.map(function (l) { return l.id; })).filter(function (v, i, a) { return a.indexOf(v) === i; });
    function multi(r, prefix) { var o = {}; L.forEach(function (l) { var v = r[prefix ? prefix + '_' + l : l]; if (v) o[l] = v; }); return o; }
    function multiAlt(r) { var o = {}; L.forEach(function (l) { o[l] = split(r[l + '_alt']); }); return o; }

    this.allWords = rows(bundle.lexicon).map(function (r) {
      return { id: r.id, unit: r.unit, level: r.level, pos: r.pos, pic: null, t: multi(r), alt: multiAlt(r), roman: romanOf(r), gender: genderOf(r),
        langs: split(String(r.langs || '').replace(/,/g, '|')) };
    });
    function genderOf(r) { var o = {}; L.forEach(function (l) { if (r[l + '_gender']) o[l] = r[l + '_gender']; }); return o; }
    function romanOf(r) { var o = {}; L.forEach(function (l) { if (r[l + '_roman']) o[l] = r[l + '_roman']; }); return o; }
    this.word = {}; this.allWords.forEach(function (w) { self.word[w.id] = w; });
    // word photos (pictures.tsv): only those whose image can be shown here (embedded in the page or served by the host)
    this.pictures = rows(bundle.pictures).map(function (r) {
      return { id: r.id, file: r.file, src: Content.pictureSrc(r.file), title: r.title || '', creator: r.creator || '', license: r.license || '',
        licenseUrl: r.license_url || '', source: r.source_url || '', provider: r.provider || '' };
    }).filter(function (p) { return p.src && self.word[p.id]; });
    this.pictures.forEach(function (p) { self.word[p.id].pic = p; });
    // HSK 2.0 levels 1-2: each HSK word and the lexicon word that teaches it
    var hk = bundle.hsk && bundle.hsk.zh ? rows(bundle.hsk) : [];
    this.hsk = hk.map(function (r) { return { zh: r.zh, pinyin: r.pinyin, level: +r.level, word: r.word || '' }; });
    this.hskOf = {}; this.hsk.forEach(function (x) { if (x.word && !(self.hskOf[x.word] <= x.level)) self.hskOf[x.word] = x.level; });
    this.target = null;
    this.setTarget(null);
    this.sentences = rows(bundle.sentences).map(function (r) {
      return { id: r.id, unit: r.unit, level: r.level, dialogue: r.dialogue || '', turn: +r.turn || 0, t: multi(r), alt: multiAlt(r), roman: romanOf(r) };
    });
    this.sentence = {}; this.sentences.forEach(function (s) { self.sentence[s.id] = s; });
    this._sentBy = {}; this.sentences.forEach(function (s) { (self._sentBy[s.unit] = self._sentBy[s.unit] || []).push(s); });
    this.topics = (bundle.topics || []);
    this.topic = {}; this.topics.forEach(function (tp) { self.topic[tp.id] = tp; });
    var topicLang = {}; this.topics.forEach(function (tp) { topicLang[tp.id] = tp.lang; });
    this.exercises = rows(bundle.exercises).map(function (r) {
      var ex = extra(r.extra), tp = self.topic[r.topic] || {};
      return { id: r.id, topic: r.topic, lang: topicLang[r.topic], kind: tp.kind, unit: ex.unit || tp.unit, level: r.level || tp.level, type: r.type,
        stem: r.stem || '', prompt: r.prompt || '', roman: r.roman || '', options: split(r.options), rule: +r.rule || 0, audio: r.audio || '',
        q: multi(r, 'q'), tr: multi(r, 'tr'), extra: ex, extraRaw: r.extra || '' };
    });
    this.exercise = {}; this.exercises.forEach(function (e) { self.exercise[e.id] = e; });
    this.idioms = rows(bundle.idioms).map(function (r) {
      return { id: r.id, lang: r.lang, unit: r.unit, level: r.level, text: r.text, roman: r.roman || '', blank: r.blank,
        literal: multi(r, 'literal'), meaning: multi(r, 'meaning'), example: r.example, exampleRoman: r.example_roman || '',
        exampleTr: multi(r, 'example'), equiv: split(r.equiv) };
    });
    this.idiom = {}; this.idioms.forEach(function (i) { self.idiom[i.id] = i; });
    // equivalences are symmetric
    this.idioms.forEach(function (i) { i.equiv.forEach(function (e) { var o = self.idiom[e]; if (o && o.equiv.indexOf(i.id) < 0) o.equiv.push(i.id); }); });
    this.descriptors = bundle.descriptors || {};
    this.ui = bundle.ui || {};
    this.zhPinyin = bundle.zh_pinyin || {};
    if (PG.tones && Object.keys(this.zhPinyin).length) PG.tones.loadTable(this.zhPinyin);
    // the skill check's items (about 50 000 with ten languages) are unpacked the first time they are needed,
    // not at start-up; checkCount() gives their number without unpacking them
    var ck = bundle.check || {};
    this._checkN = ck.packed ? ck.packed.n : ck.items && ck.items.id ? ck.items.id.length : 0;
    Object.defineProperty(this, 'checkItems', { configurable: true, enumerable: true, get: function () {
      var v = ck.packed ? unpack(ck.packed) : rows(ck.items).map(function (r) {
        return { id: r.id, target: r.target, area: r.area, kind: r.kind, ref: r.ref, topic: r.topic, level: r.level, type: r.type,
          options: split(r.options), answer: r.answer, a: +r.a, b: +r.b, c: +r.c };
      });
      Object.defineProperty(self, 'checkItems', { value: v, writable: true, configurable: true, enumerable: true });
      return v;
    } });
  }

  // ------------------------------------------------------------ learners' own corrections
  /** The object an edit applies to: kind word | sentence | idiom | topic | exercise | ui (ref = the interface key). */
  Content.prototype.editTarget = function (kind, ref) {
    return kind === 'word' ? this.word[ref] : kind === 'sentence' ? this.sentence[ref] : kind === 'idiom' ? this.idiom[ref]
      : kind === 'topic' ? this.topic[ref] : kind === 'exercise' ? this.exercise[ref] : kind === 'ui' ? this.ui : null;
  };
  /** Current value of a field ('t.pt', 'alt.pt', 'rules.0.en', 'options', 'pt' for an interface string...), as text. */
  Content.prototype.editValue = function (kind, ref, field) {
    var o = this.editTarget(kind, ref); if (!o) return '';
    var path = kind === 'ui' ? [field, ref] : field.split('.');
    for (var i = 0; i < path.length; i++) { if (o === null || o === undefined) return ''; o = o[path[i]]; }
    return Array.isArray(o) ? o.join('|') : o === undefined || o === null ? '' : String(o);
  };
  function setPath(o, path, v) {
    for (var i = 0; i < path.length - 1; i++) { if (o[path[i]] === undefined || o[path[i]] === null) o[path[i]] = /^\d+$/.test(path[i + 1]) ? [] : {}; o = o[path[i]]; }
    o[path[path.length - 1]] = v;
  }
  /**
   * Apply a learner's corrections (profile.edits: [{id, at, kind, ref, field, value}], the last one of a field wins)
   * on top of the shipped curriculum. The originals are remembered, so that another learner on the same
   * device (or none) sees the shipped text again: applyEdits([]) restores everything.
   */
  Content.prototype.applyEdits = function (edits) {
    var self = this, orig = this._orig = this._orig || {};
    Object.keys(orig).forEach(function (k) { var e = orig[k]; var o = self.editTarget(e.kind, e.ref); if (o) setPath(o, e.path, e.v); });
    this._orig = orig = {};
    var n = 0;
    (edits || []).slice().sort(function (a, b) { return (+a.at || 0) - (+b.at || 0); }).forEach(function (e) {
      var o = self.editTarget(e.kind, e.ref); if (!o || !e.field) return;
      var path = e.kind === 'ui' ? [e.field, e.ref] : String(e.field).split('.');
      if (e.kind === 'ui' && !o[e.field]) o[e.field] = {};
      var key = e.kind + '|' + e.ref + '|' + e.field;
      if (!(key in orig)) { var cur = o; for (var i = 0; i < path.length && cur !== undefined && cur !== null; i++) cur = cur[path[i]];
        orig[key] = { kind: e.kind, ref: e.ref, path: path, v: Array.isArray(cur) ? cur.slice() : cur }; }
      var list = /^alt\./.test(e.field) || e.field === 'options' || e.field === 'equiv';
      setPath(o, path, list ? split(e.value) : String(e.value));
      n++;
    });
    return n;
  };
  /** The article that goes with a noun, from its gender (pt o/a, es el/la, fr le/la/l', de der/die/das); '' when none. */
  var ARTICLES = { pt: { m: 'o', f: 'a', mp: 'os', fp: 'as' }, es: { m: 'el', f: 'la', mp: 'los', fp: 'las' },
    fr: { m: 'le', f: 'la', mp: 'les', fp: 'les' }, de: { m: 'der', f: 'die', n: 'das', mp: 'die', fp: 'die', np: 'die' } };
  Content.article = function (w, lang) {
    var g = w && w.gender && w.gender[lang], a = g && ARTICLES[lang] && ARTICLES[lang][g];
    if (!a) return '';
    if (lang === 'fr' && (g === 'm' || g === 'f') && /^[aeiouyhâàéèêëîïôöûüœ]/i.test(String(w.t.fr || ''))) return "l'";
    return a;
  };
  /** Text shown to people: Chinese sentences are stored word-segmented (for tiles) and displayed without spaces. */
  Content.disp = function (text, lang) { return lang === 'zh' ? String(text || '').replace(/\s+/g, '') : String(text || ''); };
  Content.prototype.langName = function (id, inLang) { var l = this.lang[id]; return l ? PG.i18n.ml(l.name, inLang) : id; };
  Content.prototype.unitsFor = function () { return this.units; };
  /** Words are shared by every course except those marked for some languages only (Chinese particles, measure words...). */
  Content.prototype.setTarget = function (target) {
    if (this._wordsBy && this.target === target) return this;
    var self = this;
    this.target = target || null;
    this.words = this.allWords.filter(function (w) { return !w.langs.length || !target || w.langs.indexOf(target) >= 0; });
    this._wordsBy = {}; this.words.forEach(function (w) { (self._wordsBy[w.unit] = self._wordsBy[w.unit] || []).push(w); });
    return this;
  };
  Content.prototype.wordsIn = function (unit) { return (this._wordsBy[unit] || []).slice(); };
  Content.prototype.sentencesIn = function (unit) { return (this._sentBy[unit] || []).slice(); };
  /** Units of the general path (mission units belong to an objective's path). */
  Content.prototype.pathUnits = function () { return this.units.filter(function (u) { return u.kind !== 'mission'; }); };
  Content.prototype.scale = function (lang) { var l = this.lang[lang]; return l && l.scale ? +l.scale : 1; };
  Content.prototype.topicsFor = function (target, unit, kind) {
    return this.topics.filter(function (tp) { return tp.lang === target && (!unit || tp.unit === unit) && (!kind || tp.kind === kind); });
  };
  Content.prototype.exercisesOf = function (topicId) { return this.exercises.filter(function (e) { return e.topic === topicId; }); };
  Content.prototype.writingFor = function (target, unit) {
    return this.exercises.filter(function (e) { return e.lang === target && e.kind === 'writing' && e.unit === unit; });
  };
  Content.prototype.idiomsFor = function (target, unit) { return this.idioms.filter(function (i) { return i.lang === target && (!unit || i.unit === unit); }); };
  Content.prototype.dialogues = function () {
    var d = {}; this.sentences.forEach(function (s) { if (s.dialogue) (d[s.dialogue] = d[s.dialogue] || []).push(s); });
    Object.keys(d).forEach(function (k) { d[k].sort(function (a, b) { return a.turn - b.turn; }); });
    return d;
  };
  Content.prototype.checkCount = function () { return this._checkN; };
  Content.prototype.checkBank = function (target) { return this.checkItems.filter(function (i) { return i.target === target; }); };

  /** Where a photo file can be loaded from: a data: URI embedded in the page (standalone file, PWA), or a
   *  URL under Content.pictureBase (the Shiny app serves the pictures folder); '' when it is not available. */
  Content.pictureBase = '';
  Content.pictureSrc = function (file) {
    if (!file) return '';
    if (Content._picData === undefined) {
      Content._picData = null;
      var el = typeof document !== 'undefined' && document.getElementById('polyglotr-pictures');
      if (el) { try { Content._picData = JSON.parse(el.textContent); } catch (e) { console.error('PolyglotR: pictures JSON invalid', e); } }
    }
    if (Content._picData && Content._picData[file]) return Content._picData[file];
    return Content.pictureBase ? Content.pictureBase + encodeURIComponent(file) : '';
  };
  /** Words with a photo (picture exercises need them). */
  Content.prototype.pictured = function (words) { return (words || this.words).filter(function (w) { return !!w.pic; }); };

  /** Read the embedded curriculum (<script type="application/json" id="polyglotr-content">). */
  Content.fromPage = function () {
    var el = document.getElementById('polyglotr-content');
    if (!el) return null;
    try { return new Content(JSON.parse(el.textContent)); } catch (e) { console.error('PolyglotR: curriculum JSON invalid', e); return null; }
  };
  Content.split = split;
  return Content;
})();

/* ==========================================================================
   20-engine.js: pure logic, no DOM (loaded as is by the Node tests).
     names (profiles), typed-answer grading (accents, pinyin tones), check grading,
     3PL IRT + EAP, the 0-10 scale and its CEFR-style bands, adaptive selection,
     confidence stakes and calibration (adapted from QuantSkill), spaced
     repetition, lesson results and path unlocking, streaks, pronunciation match
     and profile merging.
   Mirrored in R (R/engine.R, R/profiles.R) wherever the server needs the same
   answer; tests/fixtures/parity.json keeps both identical.
   ========================================================================== */
(function (root, factory) {
  var E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else root.PG.engine = E;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------ names
  var NAME_RE = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _'\u2019-]{0,29}$/u;
  function cleanName(s) { return String(s === null || s === undefined ? '' : s).replace(/[\p{Z}\s]+/gu, ' ').trim(); }
  function nameKey(s) { return cleanName(s).toLowerCase(); }
  function validName(s) { return NAME_RE.test(cleanName(s)); }

  // ------------------------------------------------------------ typed answers
  var FOLD_FROM = 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿāēīōūǎěǐǒǔǖǘǚǜ', FOLD_TO = 'aaaaaaceeeeiiiinooooouuuuyyaeiouaeiouuuuu';
  var FOLD = {}; for (var fi = 0; fi < FOLD_FROM.length; fi++) FOLD[FOLD_FROM.charAt(fi)] = FOLD_TO.charAt(fi);
  // letters written two ways (German ß, French œ), Arabic hamza seats, alif maqsura and ta marbuta,
  // Hindi candrabindu and nukta: "nearly right" (half a point), like a missing accent
  var FOLD2 = { 'ß': 'ss', 'œ': 'oe', 'æ': 'ae', 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي', 'ँ': 'ं', '़': '' };
  Object.keys(FOLD2).forEach(function (k) { FOLD[k] = FOLD2[k]; });
  function fold(s) { return String(s).toLowerCase().replace(/[^\u0000-\u007f]/g, function (c) { return c in FOLD ? FOLD[c] : c; }); }

  var TONES = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', 'ü': 'ǖǘǚǜ' };
  function pinyinSyllable(y) {
    var tone = +y.charAt(y.length - 1), b = y.slice(0, -1).replace(/u:|v/g, 'ü');
    if (tone === 0 || tone === 5) return b;
    var ch = b.split(''), low = b.toLowerCase().split(''), vow = [];
    low.forEach(function (c, i) { if ('aeiouü'.indexOf(c) >= 0) vow.push(i); });
    if (!vow.length) return b;
    var k = low.indexOf('a') >= 0 ? low.indexOf('a') : low.indexOf('e') >= 0 ? low.indexOf('e')
      : low.join('').indexOf('ou') >= 0 ? low.indexOf('o') : vow[vow.length - 1];
    var mark = TONES[low[k]].charAt(tone - 1);
    ch[k] = ch[k] === low[k] ? mark : mark.toUpperCase();
    return ch.join('');
  }
  /** 'ni3 hao3' -> 'nǐ hǎo'; only whole tokens made of pinyin syllables with tone digits are touched. */
  function pinyinMarks(s) {
    return String(s).split(' ').map(function (tok) {
      if (!/^(?:[A-Za-züÜ:]+[0-5])+$/.test(tok)) return tok;
      return tok.match(/[A-Za-züÜ:]+[0-5]/g).map(pinyinSyllable).join('');
    }).join(' ');
  }
  function normText(s) {
    s = String(s === null || s === undefined ? '' : s).normalize('NFC').replace(/[\p{Z}\s]+/gu, ' ').replace(/['\u2019\u2018`]/g, '');
    // marks learners' keyboards leave out: Arabic short vowels and tatweel, Hebrew points, Russian stress accents; ё = е
    s = s.replace(/[\u064B-\u065F\u0670\u0640\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0300\u0301]/g, '').replace(/ё/g, 'е').replace(/Ё/g, 'Е');
    s = pinyinMarks(s.trim()).toLowerCase();
    return s.replace(/[\p{P}\p{S}]+/gu, '').replace(/[\p{Z}\s]+/gu, ' ').trim();
  }
  function nospace(s) { return s.replace(/ /g, ''); }
  /** Check grading of a typed answer: 1 exact (case, punctuation, spacing ignored), 0.5 accents/tones only, else 0. */
  function gradeText(accepted, typed) {
    var acc = (Array.isArray(accepted) ? accepted : String(accepted || '').split('|')).filter(function (a) { return String(a).trim(); });
    var tt = normText(typed);
    if (!tt || !acc.length) return { score: 0, match: 'none' };
    var a = acc.map(normText);
    if (a.some(function (x) { return nospace(x) === nospace(tt); })) return { score: 1, match: 'exact' };
    if (a.some(function (x) { return nospace(fold(x)) === nospace(fold(tt)); })) return { score: 0.5, match: 'accents' };
    return { score: 0, match: 'none' };
  }
  function lev(a, b) {
    a = Array.from(a); b = Array.from(b);
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev.push(j);
    for (i = 0; i < a.length; i++) {
      cur = [i + 1];
      for (j = 0; j < b.length; j++) cur.push(Math.min(prev[j + 1] + 1, cur[j] + 1, prev[j] + (a[i] === b[j] ? 0 : 1)));
      prev = cur;
    }
    return prev[b.length];
  }
  /** Practice grading is friendlier: accents/tones and one typo in a long answer count as right, with a note. */
  function practiceText(accepted, typed) {
    var g = gradeText(accepted, typed);
    if (g.match === 'exact') return { ok: true, note: '' };
    if (g.match === 'accents') return { ok: true, note: 'accents' };
    var tt = nospace(fold(normText(typed)));
    var close = (Array.isArray(accepted) ? accepted : String(accepted).split('|')).some(function (a) {
      var x = nospace(fold(normText(a)));
      return x.length >= 5 && lev(x, tt) <= 1;
    });
    return close ? { ok: true, note: 'typo' } : { ok: false, note: '' };
  }

  // --------------------------------------------------------- check grading
  /** item: {type: 'single'|'order'|'text', answer}; response: {choice}|{order:[]}|{text}|{dontKnow:true}. */
  function grade(item, response) {
    var score = 0;
    if (response && !response.dontKnow) {
      if (item.type === 'single') {
        score = +response.choice === +item.answer && response.choice !== null && response.choice !== undefined ? 1 : 0;
      } else if (item.type === 'order') {
        var key = String(item.answer).split('|').map(Number), ord = (response.order || []).map(Number);
        var pos = {}; ord.forEach(function (x, i) { pos[x] = i; });
        var n = key.length, conc = 0, tot = 0;
        for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) { tot++; if (pos[key[i]] !== undefined && pos[key[j]] !== undefined && pos[key[i]] < pos[key[j]]) conc++; }
        var exact = ord.length === n && ord.every(function (x, k) { return x === key[k]; });
        score = exact ? 1 : Math.max(0, 2 * (conc / Math.max(tot, 1)) - 1);
      } else if (item.type === 'text') {
        score = gradeText(item.answer, response.text).score;
      }
    }
    score = round(Math.max(0, Math.min(1, score)), 3);
    return { score: score, correct: score >= 0.999, partial: score > 0 && score < 0.999 };
  }

  // ---------------------------------------------------------------- IRT (3PL)
  var PRIOR = { mu: 0, sd: 1.25 };
  function logistic(x) { return 1 / (1 + Math.exp(-x)); }
  function prob(theta, it) { return it.c + (1 - it.c) * logistic(it.a * (theta - it.b)); }
  function info(theta, it) {
    var p = prob(theta, it), q = 1 - p;
    if (p <= 0 || q <= 0) return 0;
    var r = (p - it.c) / (1 - it.c);
    return it.a * it.a * r * r * (q / p);
  }
  var GRID = (function () { var g = []; for (var x = -4; x <= 4.0001; x += 0.05) g.push(Math.round(x * 100) / 100); return g; })();
  function eap(responses, prior) {
    prior = prior || PRIOR;
    var lp = GRID.map(function (th) {
      var z = (th - prior.mu) / prior.sd, l = -0.5 * z * z;
      for (var k = 0; k < responses.length; k++) {
        var r = responses[k]; if (r.score === null || r.score === undefined) continue;
        var p = Math.min(1 - 1e-9, Math.max(1e-9, prob(th, r)));
        l += r.score * Math.log(p) + (1 - r.score) * Math.log(1 - p);
      }
      return l;
    });
    var mx = Math.max.apply(null, lp), w = lp.map(function (v) { return Math.exp(v - mx); });
    var sw = w.reduce(function (s, v) { return s + v; }, 0), m = 0, v2 = 0, i;
    for (i = 0; i < GRID.length; i++) m += GRID[i] * w[i] / sw;
    for (i = 0; i < GRID.length; i++) v2 += (GRID[i] - m) * (GRID[i] - m) * w[i] / sw;
    return { theta: round(m, 3), se: round(Math.sqrt(v2), 3) };
  }
  // Ability -> score 0-10, piecewise linear; five two-point bands with indicative CEFR labels.
  var SCALE = [[-2.5, 0], [-1.0, 2], [-0.25, 4], [0.8, 6], [1.5, 8], [2.5, 10]];
  var BANDS = [{ n: 1, key: 'starter', cefr: 'Pre-A1' }, { n: 2, key: 'a1', cefr: 'A1' }, { n: 3, key: 'a2', cefr: 'A2' },
    { n: 4, key: 'b1', cefr: 'B1' }, { n: 5, key: 'b2', cefr: 'B2' }];
  function score10(theta) {
    if (theta === null || theta === undefined || isNaN(theta)) return null;
    if (theta <= SCALE[0][0]) return 0;
    if (theta >= SCALE[SCALE.length - 1][0]) return 10;
    for (var i = 0; i < SCALE.length - 1; i++) {
      var a = SCALE[i], b = SCALE[i + 1];
      if (theta <= b[0]) return round(a[1] + (theta - a[0]) / (b[0] - a[0]) * (b[1] - a[1]), 1);
    }
    return 10;
  }
  function band(score) { return BANDS[Math.max(0, Math.min(4, Math.floor(score / 2 + 1e-9)))]; }
  function scoreOf(rs, self) {
    var est = eap(rs), sc = score10(est.theta), b = band(sc), has = self !== null && self !== undefined && self !== '';
    return { n: rs.length, theta: est.theta, se: est.se, score: sc, ciLow: score10(est.theta - 1.96 * est.se), ciHigh: score10(est.theta + 1.96 * est.se),
      level: b.n, band: b.key, accuracy: rs.length ? round(mean(rs.map(function (r) { return r.score; })), 3) : 0,
      selfRating: has ? +self : null, gap: has ? round(+self - sc, 1) : null };
  }

  // ------------------------------------------------------- adaptive selection
  /** Next item: the level tier with the most information at the current estimate, then the least-used topic. */
  function selectNext(pool, answered, rng) {
    var used = {}; answered.forEach(function (r) { used[r.itemId] = 1; });
    var cand = pool.filter(function (it) { return !used[it.id]; });
    if (!cand.length) return null;
    var est = eap(answered).theta, tiers = {};
    cand.forEach(function (it) { (tiers[it.level] = tiers[it.level] || []).push(it); });
    var best = null, bestInfo = -1;
    Object.keys(tiers).sort().forEach(function (d) {
      var m = tiers[d].reduce(function (s, it) { return s + info(est, it); }, 0) / tiers[d].length;
      if (m > bestInfo + 1e-9) { bestInfo = m; best = d; }
    });
    var list = tiers[best], use = {};
    answered.forEach(function (r) { use[r.topic] = (use[r.topic] || 0) + 1; });
    var minUse = Math.min.apply(null, list.map(function (it) { return use[it.topic] || 0; }));
    var fresh = list.filter(function (it) { return (use[it.topic] || 0) === minUse; });
    return fresh[Math.floor((rng || Math.random)() * fresh.length)];
  }

  // ----------------------------------------------------- stakes and calibration
  var CONF = {
    low: { key: 'low', gain: 1, loss: 0, p: 0.45 }, mid: { key: 'mid', gain: 2, loss: -2, p: 0.75 },
    high: { key: 'high', gain: 3, loss: -6, p: 0.92 }, none: { key: 'none', gain: 0, loss: 0, p: 0 }
  };
  var LEVEL_XP = { A1: 2, A2: 3, B1: 4, B2: 5 };
  var LENGTHS = { quick: 5, standard: 8, deep: 12 };
  function xpFor(score, conf, level, streak) {
    var c = CONF[conf] || CONF.none, base = LEVEL_XP[level] || 2;
    if (conf === 'none') return 0;
    var xp = base * (score * c.gain + (1 - score) * c.loss);
    if (score >= 0.999 && streak >= 3) xp += 1;
    return Math.round(xp);
  }
  function calibration(resps) {
    var rated = resps.filter(function (r) { return r.confidence && r.confidence !== 'none'; }), buckets = {};
    ['low', 'mid', 'high'].forEach(function (k) {
      var rs = rated.filter(function (r) { return r.confidence === k; });
      buckets[k] = { n: rs.length, accuracy: rs.length ? round(mean(rs.map(function (r) { return r.score; })), 3) : null };
    });
    var dk = resps.filter(function (r) { return r.confidence === 'none'; }).length;
    if (!rated.length) return { n: 0, buckets: buckets, overconfidence: null, label: 'unknown', dontKnow: dk };
    var mc = mean(rated.map(function (r) { return CONF[r.confidence].p; })), ms = mean(rated.map(function (r) { return r.score; }));
    var oc = round(mc - ms, 3);
    return { n: rated.length, buckets: buckets, meanConfidence: round(mc, 3), meanScore: round(ms, 3), overconfidence: oc,
      label: rated.length < 5 ? 'unknown' : oc > 0.1 ? 'over' : oc < -0.1 ? 'under' : 'good', dontKnow: dk };
  }
  function groupMean(rs, key) {
    var g = {}; rs.forEach(function (r) { (g[r[key]] = g[r[key]] || []).push(r.score); });
    return Object.keys(g).map(function (k) { return { key: k, n: g[k].length, mean: round(mean(g[k]), 3) }; });
  }
  /** Summary of a finished skill check: one 0-10 score per area (with 95% range and band), overall, calibration. */
  function summarizeCheck(check) {
    var areas = [];
    (check.areas || []).forEach(function (a) {
      var rs = check.responses.filter(function (r) { return r.area === a; });
      if (!rs.length) return;
      var sc = scoreOf(rs, check.selfRatings ? check.selfRatings[a] : null);
      sc.id = a; sc.correct = rs.filter(function (r) { return r.score >= 0.999; }).length;
      sc.byTopic = groupMean(rs, 'topic').sort(function (x, y) { return x.mean - y.mean; });
      sc.byLevel = groupMean(rs, 'level');
      sc.calibration = calibration(rs);
      sc.xp = rs.reduce(function (s, r) { return s + (r.xp || 0); }, 0);
      areas.push(sc);
    });
    var all = check.responses, best = 0, st = 0;
    all.forEach(function (r) { if (r.score >= 0.999) { st++; best = Math.max(best, st); } else st = 0; });
    var rated = areas.filter(function (a) { return a.selfRating !== null; });
    var os = areas.length ? round(mean(areas.map(function (a) { return a.score; })), 1) : null;
    return {
      scale: '0-10', areas: areas,
      overall: areas.length ? { score: os, level: band(os).n, band: band(os).key, n: all.length,
        accuracy: round(mean(all.map(function (r) { return r.score; })), 3),
        gapMean: rated.length ? round(mean(rated.map(function (a) { return a.gap; })), 1) : null } : null,
      calibration: calibration(all), bestStreak: best,
      xp: Math.max(0, all.reduce(function (s, r) { return s + (r.xp || 0); }, 0)),
      timeMs: all.reduce(function (s, r) { return s + (r.timeMs || 0); }, 0)
    };
  }

  // --------------------------------------------------------- spaced repetition
  // A day-based SM-2 variant. Ratings: again | hard | good | easy. Cards: {due, ivl, ease, reps, lapses, last}.
  var MAX_IVL = 365;
  function addDays(key, n) { var p = key.split('-'); var d = new Date(Date.UTC(+p[0], p[1] - 1, +p[2] + n)); return d.toISOString().slice(0, 10); }
  function daysBetween(a, b) { var pa = a.split('-'), pb = b.split('-'); return Math.round((Date.UTC(+pb[0], pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], pa[1] - 1, +pa[2])) / 864e5); }
  function newCard(today) { return { due: today, ivl: 0, ease: 2.5, reps: 0, lapses: 0, last: '' }; }
  function nextIvl(c, rating) {
    var ivl = c.ivl || 0, ease = c.ease || 2.5, reps = c.reps || 0;
    if (rating === 'again') return 0;
    if (rating === 'hard') return reps === 0 ? 1 : Math.max(ivl + 1, Math.round(ivl * 1.2));
    if (rating === 'good') return reps === 0 ? 1 : reps === 1 ? 3 : Math.max(ivl + 1, Math.round(ivl * ease));
    return reps === 0 ? 3 : reps === 1 ? 5 : Math.max(ivl + 2, Math.round(ivl * ease * 1.3));
  }
  function srsNext(card, rating, today) {
    var c = Object.assign(newCard(today), card || {}), ease = c.ease || 2.5;
    var ivl = Math.min(MAX_IVL, nextIvl(c, rating));
    if (rating === 'again') { ease = Math.max(1.3, ease - 0.2); return { due: today, ivl: 0, ease: round(ease, 2), reps: 0, lapses: (c.lapses || 0) + 1, last: today }; }
    if (rating === 'hard') ease = Math.max(1.3, ease - 0.15);
    if (rating === 'easy') ease = ease + 0.15;
    return { due: addDays(today, ivl), ivl: ivl, ease: round(ease, 2), reps: (c.reps || 0) + 1, lapses: c.lapses || 0, last: today };
  }
  function srsPreview(card, today) {
    var o = {}; ['again', 'hard', 'good', 'easy'].forEach(function (r) { o[r] = Math.min(MAX_IVL, nextIvl(Object.assign(newCard(today), card || {}), r)); }); return o;
  }
  /** Estimated chance (0-1) of still knowing a card today (half-life = its interval). */
  function strength(card, today) {
    if (!card || !card.reps) return 0;
    var el = Math.max(0, daysBetween(card.last || today, today)), hl = Math.max(1, card.ivl || 1);
    return round(Math.pow(2, -el / hl), 3);
  }
  /** 0 new · 1 learning · 2 familiar · 3 known · 4 mastered */
  function mastery(card) {
    if (!card || !card.reps) return 0;
    var ivl = card.ivl || 0;
    return ivl < 3 ? 1 : ivl < 10 ? 2 : ivl < 30 ? 3 : 4;
  }

  // --------------------------------------------------------- lessons and path
  var PASS = 80;
  function lessonResult(correct, total) {
    var pct = total ? Math.round(100 * correct / total) : 0;
    return { pct: pct, passed: pct >= PASS, stars: pct >= 100 ? 3 : pct >= PASS ? 2 : 1,
      xp: 5 + Math.round(correct * 1.5) + (total && correct === total ? 5 : 0) };
  }
  /** Units open one after the other: a unit opens when the previous unit's review is passed, up to a test-out
   *  (unlockedTo), or when a placement opened it (extraOpen: {unitId: true}). */
  function unitStatus(ids, done, unlockedTo, extraOpen) {
    var upto = unlockedTo ? ids.indexOf(unlockedTo) : -1;
    return ids.map(function (id, i) {
      if (done.indexOf(id) >= 0) return 'done';
      return i === 0 || i <= upto || (extraOpen && extraOpen[id]) || done.indexOf(ids[i - 1]) >= 0 ? 'open' : 'locked';
    });
  }

  // ------------------------------------------------------- streaks and goals
  var GOALS = [10, 20, 30, 50];
  function streak(days, today) {
    var act = function (k) { return days && days[k] && (days[k].xp || 0) > 0; };
    var d = act(today) ? today : addDays(today, -1), n = 0;
    while (act(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function bestStreak(days) {
    var keys = Object.keys(days || {}).filter(function (k) { return (days[k].xp || 0) > 0; }).sort(), best = 0, cur = 0, prev = null;
    keys.forEach(function (k) { cur = prev && daysBetween(prev, k) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = k; });
    return best;
  }
  /** Monday of the week of a day key. */
  function weekStart(key) { var p = key.split('-'), d = new Date(Date.UTC(+p[0], p[1] - 1, +p[2])); return addDays(key, -((d.getUTCDay() + 6) % 7)); }
  var RANKS = [[0, 'tourist'], [100, 'traveller'], [300, 'explorer'], [700, 'talker'], [1500, 'storyteller'], [3000, 'linguist'], [6000, 'polyglot']];
  function rank(xp) { var r = RANKS[0][1]; RANKS.forEach(function (x) { if (xp >= x[0]) r = x[1]; }); return r; }
  function nextRank(xp) { for (var i = 0; i < RANKS.length; i++) if (xp < RANKS[i][0]) return { at: RANKS[i][0], key: RANKS[i][1] }; return null; }

  // -------------------------------------------------------- pronunciation
  // Kept from the first PolyglotR draft: a character-level match between what the recogniser heard and the target.
  function pronNorm(s) { return String(s).toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu, ''); }
  function pronScore(heard, target) {
    var h = pronNorm(heard), tg = pronNorm(target);
    return Math.round(100 * (1 - lev(h, tg) / Math.max(Array.from(h).length, Array.from(tg).length, 1)));
  }

  // ------------------------------------------------------- profile merging
  // Same rules as pg_merge_profile() in R/profiles.R.
  function num(x, d) { var v = +x; return x === null || x === undefined || isNaN(v) ? (d === undefined ? 0 : d) : v; }
  function mergeMap(a, b, f) {
    var out = {}; a = a || {}; b = b || {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (k) {
      if (k in out) return;
      out[k] = !(k in a) ? b[k] : !(k in b) ? a[k] : f(a[k], b[k]);
    });
    return out;
  }
  function maxFields(x, y) { return mergeMap(x, y, function (u, v) { return typeof u === 'number' && typeof v === 'number' ? Math.max(u, v) : v; }); }
  function mergeCourse(x, y) {
    var out = Object.assign({}, y);
    // what the learner set up (objectives, plan, placement) survives a save from a copy that does not have it;
    // objectives changed on both copies: the most recent change wins
    ['plan', 'placement', 'setupDone', 'unlockedTo'].forEach(function (k) { if (out[k] === undefined && x[k] !== undefined) out[k] = x[k]; });
    if (x.objectives && (!y.objectives || num(x.objectivesAt) > num(y.objectivesAt))) { out.objectives = x.objectives; out.objectivesAt = x.objectivesAt; }
    out.startedAt = Math.min(num(x.startedAt, Infinity), num(y.startedAt, Infinity));
    if (!isFinite(out.startedAt)) out.startedAt = null;
    out.lessons = mergeMap(x.lessons, y.lessons, maxFields);
    out.cards = mergeMap(x.cards, y.cards, function (u, v) {
      var lu = u.last || '', lv = v.last || '';
      return lu > lv || (lu === lv && num(u.reps) > num(v.reps)) ? u : v;
    });
    var pickN = function (u, v) { return num(u.n) > num(v.n) ? u : v; };
    out.skills = mergeMap(x.skills, y.skills, pickN);
    out.counters = maxFields(x.counters, y.counters);
    out.topics = mergeMap(x.topics, y.topics, pickN);
    if (x.words || y.words) out.words = mergeMap(x.words, y.words, maxFields);
    if (x.speak || y.speak) out.speak = !y.speak || num(x.speak && x.speak.n) > num(y.speak.n) ? x.speak : y.speak;
    var m = (x.mistakes || []).concat(y.mistakes || []);
    if (m.length) {
      m = m.slice().sort(function (p, q) { return num(q.at) - num(p.at); });
      var seen = {}; out.mistakes = m.filter(function (r) { if (seen[r.ref]) return false; seen[r.ref] = 1; return true; }).slice(0, 60);
    }
    var ch = (x.checks || []).concat(y.checks || []);
    if (ch.length) {
      var ids = {}; ch = ch.filter(function (r) { if (ids[r.id]) return false; ids[r.id] = 1; return true; });
      out.checks = ch.sort(function (p, q) { return num(p.finishedAt) - num(q.finishedAt); });
    }
    var cx = x.check, cy = y.check;
    out.check = !cy ? (cx || null) : !cx ? cy : num(cx.updatedAt) > num(cy.updatedAt) ? cx : cy;
    if (out.check && (out.checks || []).some(function (r) { return r.id === out.check.id; })) out.check = null;
    return out;
  }
  function mergeProfile(a, b) {
    if (!a) return b; if (!b) return a;
    var newer = num(b.updatedAt) >= num(a.updatedAt) ? b : a, older = newer === b ? a : b;
    var out = Object.assign({}, newer);
    out.xp = Math.max(num(a.xp), num(b.xp));
    out.createdAt = Math.min(num(a.createdAt, Infinity), num(b.createdAt, Infinity));
    out.updatedAt = Math.max(num(a.updatedAt), num(b.updatedAt));
    out.days = mergeMap(older.days, newer.days, maxFields);
    out.badges = mergeMap(older.badges, newer.badges, function (u, v) { return Math.min(num(u), num(v)); });
    out.resets = mergeMap(older.resets, newer.resets, function (u, v) { return Math.max(num(u), num(v)); });
    var dropReset = function (cs) {
      var o = {}; Object.keys(cs || {}).forEach(function (k) { if (num(cs[k].startedAt) >= num(out.resets[k])) o[k] = cs[k]; }); return o;
    };
    out.courses = mergeMap(dropReset(older.courses), dropReset(newer.courses), mergeCourse);
    out.info = mergeMap(older.info, newer.info, function (u, v) { return v; });
    // the learner's own content corrections: every edit made on either copy, in time order
    var ed = (older.edits || []).concat(newer.edits || []);
    if (ed.length) {
      var eids = {};
      out.edits = ed.filter(function (e) { if (!e || !e.id || eids[e.id]) return false; eids[e.id] = 1; return true; })
        .sort(function (p, q) { return num(p.at) - num(q.at) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0); });
    }
    return out;
  }

  // ---------------------------------------------------------------- helpers
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : 0; }
  function round(x, d) { var m = Math.pow(10, d || 0); return Math.round(x * m) / m; }
  function mulberry32(a) {
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function shuffle(arr, rng) {
    var a = arr.slice(); rng = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }

  return {
    NAME_RE: NAME_RE, cleanName: cleanName, nameKey: nameKey, validName: validName,
    fold: fold, pinyinMarks: pinyinMarks, normText: normText, gradeText: gradeText, practiceText: practiceText, lev: lev,
    grade: grade, PRIOR: PRIOR, prob: prob, info: info, eap: eap, SCALE: SCALE, BANDS: BANDS, score10: score10, band: band, scoreOf: scoreOf,
    selectNext: selectNext, CONF: CONF, LEVEL_XP: LEVEL_XP, LENGTHS: LENGTHS, xpFor: xpFor, calibration: calibration, summarizeCheck: summarizeCheck,
    newCard: newCard, srsNext: srsNext, srsPreview: srsPreview, strength: strength, mastery: mastery, addDays: addDays, daysBetween: daysBetween,
    PASS: PASS, lessonResult: lessonResult, unitStatus: unitStatus,
    GOALS: GOALS, streak: streak, bestStreak: bestStreak, weekStart: weekStart, RANKS: RANKS, rank: rank, nextRank: nextRank,
    pronScore: pronScore, mergeProfile: mergeProfile, mean: mean, round: round, mulberry32: mulberry32, shuffle: shuffle
  };
});

/* ==========================================================================
   25-lessons.js: the path (units -> lessons) and every exercise generator.
   Exercises are plain objects rendered by the player (64-player.js):
     intro  a new word or idiom            note   a guidebook card (topic rules)
     pick   single choice (text, picture, audio or tone options)
     match  tap the pairs                  build  put tiles in order (translate / dictation)
     type   typed answer (words, dictation, gaps, pinyin, accents)
     speak  say it (speech recognition, or record and compare)
     trace  trace a Chinese character      free   write a short text (checklist + self-rating)
   Every exercise carries `area` (skill), `topic` (a topic id or a unit id) and
   `ref` (w:word, s:sentence, e:exercise, i:idiom) for progress and mistakes.
   ========================================================================== */
PG.lessons = (function () {
  'use strict';
  var ACCENTED = { pt: 1, es: 1, fr: 1, de: 1 };     // Latin-script languages whose accents are worth spelling out
  var E = PG.engine, C = PG.Content, disp = C.disp;
  // words lessons are words1, words2, ... (about 7 words each, see chunks())
  var KINDS = ['words1', 'words2', 'phrases', 'roleplay', 'grammar', 'sounds', 'idioms', 'writing', 'review'];
  var ICON = { words1: 'book', words2: 'book', phrases: 'chat', roleplay: 'users', grammar: 'puzzle', sounds: 'wave', idioms: 'quote', writing: 'pen', review: 'crown' };
  var AREA = { words1: 'vocab', words2: 'vocab', phrases: 'listening', roleplay: 'speaking', grammar: 'grammar', sounds: 'phonetics', idioms: 'idioms', writing: 'writing', review: 'vocab' };

  function rngFor(seed) { return E.mulberry32(PG.util.hashStr(String(seed))); }
  function take(a, n) { return a.slice(0, Math.max(0, n)); }
  function uniqBy(a, f) { var seen = {}; return a.filter(function (x) { var k = f(x); if (seen[k]) return false; seen[k] = 1; return true; }); }
  /** The unit's words in lessons of about 7: fewer than 8 words make one lesson, 8-11 two, 12-18 two or three... */
  function chunks(ws) {
    var n = ws.length, parts = n < 8 ? 1 : Math.max(2, Math.round(n / 7.5)), k = Math.ceil(n / parts), out = [];
    for (var i = 0; i < n; i += k) out.push(ws.slice(i, i + k));
    return out.length ? out : [[]];
  }
  function wordsIndex(kind) { var m = /^words(\d+)$/.exec(kind); return m ? +m[1] - 1 : -1; }

  // ------------------------------------------------------------------ catalog
  /** The lessons of every unit for a course (target language). */
  function catalog(content, course) {
    var tg = course.target;
    content.setTarget(tg);
    return content.units.map(function (u) {
      var ws = content.wordsIn(u.id), ch = chunks(ws), ls = [];
      var add = function (kind, extra) { var wk = wordsIndex(kind) >= 0 ? 'words1' : kind; ls.push(Object.assign({ id: u.id + ':' + kind, unit: u.id, kind: kind, icon: ICON[wk], area: AREA[wk] }, extra || {})); };
      ch.forEach(function (c, i) { if (c.length) add('words' + (i + 1), { n: c.length, part: i + 1 }); });
      if (content.sentencesIn(u.id).length) add('phrases');
      if (content.sentencesIn(u.id).some(function (s) { return s.dialogue; })) add('roleplay');
      var g = content.topicsFor(tg, u.id, 'grammar')[0]; if (g) add('grammar', { topic: g.id });
      var p = content.topicsFor(tg, u.id, 'phonetics')[0]; if (p) add('sounds', { topic: p.id });
      if (content.idiomsFor(tg, u.id).length) add('idioms');
      add('writing');
      add('review');
      return { unit: u, lessons: ls };
    });
  }
  function lessonTitle(content, l) {
    var t = PG.i18n.t;
    if (l.kind === 'grammar' || l.kind === 'sounds') return PG.i18n.ml(content.topic[l.topic].title);
    var wi = wordsIndex(l.kind);
    if (wi >= 2) return t('lesson.wordsN', { n: wi + 1 });
    return t('lesson.' + l.kind);
  }

  // ------------------------------------------------------------------ helpers
  function ctxOf(content, course, opts) {
    opts = opts || {};
    return { c: content, nt: course.native, tg: course.target, rng: opts.rng || rngFor(course.target + (opts.seed || Date.now())),
      audio: opts.audio !== false && PG.speech && PG.speech.canSpeak(course.target), mic: !!opts.mic,
      immersion: !!opts.immersion, known: opts.known || {} };
  }
  function wtext(x, w, lang) { return { text: w.t[lang], lang: lang, roman: w.roman[lang] || '' }; }
  function sameText(x, a, b) { return x.c.enabled.some(function (l) { return a.t[l] === b.t[l]; }); }
  /** n words to show next to w: same part of speech first, never w itself, never two that read alike in any language. */
  function distractors(x, w, pool, n, need) {
    var cand = uniqBy(pool, function (o) { return o.id; }).filter(function (o) { return o.id !== w.id && !sameText(x, o, w) && (!need || need(o)); });
    var same = cand.filter(function (o) { return o.pos === w.pos; }), other = cand.filter(function (o) { return o.pos !== w.pos; }), out = [];
    E.shuffle(same, x.rng).concat(E.shuffle(other, x.rng)).forEach(function (o) {
      if (out.length < n && !out.some(function (p) { return sameText(x, p, o); })) out.push(o);
    });
    return out;
  }
  function poolFor(x, w) {
    var inUnit = x.c.wordsIn(w.unit);
    return inUnit.length >= 6 ? inUnit : inUnit.concat(x.c.words.filter(function (o) { return o.unit !== w.unit && o.level === w.level; }));
  }
  function accepted(w, lang) { return [w.t[lang]].concat(w.alt[lang] || [], w.roman[lang] ? [w.roman[lang]] : []); }
  function sentAccepted(s, lang) { return [s.t[lang]].concat(s.alt[lang] || []).map(function (v) { return disp(v, lang); }); }
  function tokens(text, lang) {
    return String(text).trim().split(/\s+/).map(function (tk) { return tk.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, ''); }).filter(Boolean);
  }
  function shuffleOpts(x, opts) { return E.shuffle(opts, x.rng); }

  // ------------------------------------------------------------ word exercises
  function intro(x, w) { return { type: 'intro', area: 'vocab', topic: w.unit, ref: 'w:' + w.id, word: w, tg: x.tg, nt: x.nt, noScore: true }; }
  function meaningPick(x, w) {
    var d = distractors(x, w, poolFor(x, w), 3);
    return { type: 'pick', area: 'vocab', topic: w.unit, ref: 'w:' + w.id, instruction: 'ex.meaning',
      prompt: Object.assign(wtext(x, w, x.tg), { audio: x.audio ? w.t[x.tg] : '' }),
      options: shuffleOpts(x, [w].concat(d).map(function (o) { return { id: o.id, text: o.t[x.nt], lang: x.nt }; })), answer: w.id };
  }
  function recallPick(x, w) {
    var d = distractors(x, w, poolFor(x, w), 3);
    return { type: 'pick', area: 'vocab', topic: w.unit, ref: 'w:' + w.id, instruction: 'ex.recall',
      prompt: x.immersion && w.pic ? { pic: w.pic } : { text: w.t[x.nt], lang: x.nt },
      options: shuffleOpts(x, [w].concat(d).map(function (o) { return { id: o.id, text: o.t[x.tg], lang: x.tg, roman: o.roman[x.tg] || '', audio: x.audio ? o.t[x.tg] : '' }; })), answer: w.id };
  }
  function picturePick(x, w) {
    if (!w.pic) return null;
    var d = distractors(x, w, poolFor(x, w).concat(x.c.words), 3, function (o) { return !!o.pic; });
    if (d.length < 3) return null;
    return { type: 'pick', area: 'vocab', topic: w.unit, ref: 'w:' + w.id, instruction: 'ex.picture', grid: true,
      prompt: Object.assign(wtext(x, w, x.tg), { audio: x.audio ? w.t[x.tg] : '' }),
      options: shuffleOpts(x, [w].concat(d).map(function (o) { return { id: o.id, pic: o.pic, text: x.immersion ? '' : o.t[x.nt], lang: x.nt }; })), answer: w.id };
  }
  function listenPick(x, w) {
    if (!x.audio) return null;
    var d = distractors(x, w, poolFor(x, w), 3);
    return { type: 'pick', area: 'listening', topic: w.unit, ref: 'w:' + w.id, instruction: 'ex.listen',
      prompt: { audio: w.t[x.tg], lang: x.tg, big: true },
      options: shuffleOpts(x, [w].concat(d).map(function (o) { return { id: o.id, text: o.t[x.tg], lang: x.tg, roman: o.roman[x.tg] || '' }; })), answer: w.id,
      reveal: w.t[x.nt] };
  }
  function typeWord(x, w) {
    var zh = x.tg === 'zh';
    return { type: 'type', area: 'writing', topic: w.unit, ref: 'w:' + w.id, instruction: zh ? 'ex.typeZh' : 'ex.typeWord',
      prompt: { text: w.t[x.nt], lang: x.nt, pic: w.pic }, accepted: accepted(w, x.tg), lang: x.tg,
      solution: w.t[x.tg] + (w.roman[x.tg] ? ' · ' + w.roman[x.tg] : ''), keyboard: x.tg };
  }
  function match(x, ws, topic) {
    ws = take(uniqBy(ws, function (w) { return w.t[x.nt]; }), 5);
    if (ws.length < 3) return null;
    return { type: 'match', area: 'vocab', topic: topic, ref: 'w:' + ws.map(function (w) { return w.id; }).join(','), instruction: 'ex.match',
      pairs: ws.map(function (w) { return { id: w.id, left: { text: w.t[x.tg], lang: x.tg, roman: w.roman[x.tg] || '', audio: x.audio ? w.t[x.tg] : '' },
        right: x.immersion && w.pic ? { pic: w.pic } : { text: w.t[x.nt], lang: x.nt } }; }) };
  }
  function speakWord(x, w) {
    return { type: 'speak', area: 'speaking', topic: w.unit, ref: 'w:' + w.id, instruction: 'ex.speak', text: w.t[x.tg], lang: x.tg, roman: w.roman[x.tg] || '', tr: w.t[x.nt], optional: true };
  }

  // -------------------------------------------------------- sentence exercises
  function sentenceTiles(x, s, lang, extra) {
    var tk = tokens(s.t[lang], lang), others = x.c.sentences.filter(function (o) { return o.id !== s.id && o.unit === s.unit; });
    var pool = []; others.forEach(function (o) { pool = pool.concat(tokens(o.t[lang], lang)); });
    var low = tk.map(function (v) { return v.toLowerCase(); });
    var dis = take(E.shuffle(uniqBy(pool.filter(function (v) { return low.indexOf(v.toLowerCase()) < 0; }), function (v) { return v.toLowerCase(); }), x.rng), extra === undefined ? Math.min(3, Math.max(2, Math.round(tk.length / 3))) : extra);
    var answers = [tk].concat((s.alt[lang] || []).map(function (a) { return tokens(lang === 'zh' ? a.split('').join(' ') : a, lang); }));
    return { tiles: E.shuffle(tk.concat(dis), x.rng), answers: answers };
  }
  function buildSentence(x, s) {
    var tl = sentenceTiles(x, s, x.tg);
    return { type: 'build', area: 'listening', topic: s.unit, ref: 's:' + s.id, instruction: 'ex.build',
      prompt: { text: disp(s.t[x.nt], x.nt), lang: x.nt }, tiles: tl.tiles, answers: tl.answers, lang: x.tg,
      solution: disp(s.t[x.tg], x.tg), roman: s.roman[x.tg] || '', accepted: sentAccepted(s, x.tg), area2: 'grammar' };
  }
  function listenBuild(x, s) {
    if (!x.audio) return null;
    var tl = sentenceTiles(x, s, x.tg);
    return { type: 'build', area: 'listening', topic: s.unit, ref: 's:' + s.id, instruction: 'ex.buildListen',
      prompt: { audio: disp(s.t[x.tg], x.tg), lang: x.tg, big: true }, tiles: tl.tiles, answers: tl.answers, lang: x.tg,
      solution: disp(s.t[x.tg], x.tg), roman: s.roman[x.tg] || '', reveal: disp(s.t[x.nt], x.nt) };
  }
  function sentenceMeaning(x, s, audioOnly) {
    if (audioOnly && !x.audio) return null;
    var others = x.c.sentences.filter(function (o) { return o.id !== s.id; });
    var near = E.shuffle(others.filter(function (o) { return o.unit === s.unit; }), x.rng).concat(E.shuffle(others, x.rng));
    var d = take(uniqBy(near, function (o) { return o.id; }), 2);
    return { type: 'pick', area: 'listening', topic: s.unit, ref: 's:' + s.id, instruction: audioOnly ? 'ex.listenMeaning' : 'ex.sentenceMeaning',
      prompt: audioOnly ? { audio: disp(s.t[x.tg], x.tg), lang: x.tg, big: true }
        : { text: disp(s.t[x.tg], x.tg), lang: x.tg, roman: s.roman[x.tg] || '', audio: x.audio ? disp(s.t[x.tg], x.tg) : '' },
      options: shuffleOpts(x, [s].concat(d).map(function (o) { return { id: o.id, text: disp(o.t[x.nt], x.nt), lang: x.nt }; })), answer: s.id, wide: true,
      reveal: audioOnly ? disp(s.t[x.tg], x.tg) : '' };
  }
  function dictation(x, s) {
    if (!x.audio) return null;
    return { type: 'type', area: 'listening', topic: s.unit, ref: 's:' + s.id, instruction: x.tg === 'zh' ? 'ex.dictationZh' : 'ex.dictation',
      prompt: { audio: disp(s.t[x.tg], x.tg), lang: x.tg, big: true }, accepted: sentAccepted(s, x.tg).concat(s.roman[x.tg] ? [s.roman[x.tg]] : []),
      lang: x.tg, solution: disp(s.t[x.tg], x.tg) + (s.roman[x.tg] ? ' · ' + s.roman[x.tg] : ''), long: true, keyboard: x.tg };
  }
  function speakSentence(x, s) {
    return { type: 'speak', area: 'speaking', topic: s.unit, ref: 's:' + s.id, instruction: 'ex.speak', text: disp(s.t[x.tg], x.tg), lang: x.tg,
      roman: s.roman[x.tg] || '', tr: disp(s.t[x.nt], x.nt), optional: true };
  }

  // ------------------------------------------------------------- role-play
  function dialoguesIn(x, unit) {
    var d = {}; x.c.sentencesIn(unit).forEach(function (s) { if (s.dialogue) (d[s.dialogue] = d[s.dialogue] || []).push(s); });
    return Object.keys(d).map(function (k) { return d[k].sort(function (a, b) { return a.turn - b.turn; }); });
  }
  /** Hear (and read) the other person's line, then choose what you would answer. */
  function replyPick(x, prev, s) {
    var same = function (a, b) { return disp(a.t[x.tg], x.tg) === disp(b.t[x.tg], x.tg); };
    var pool = x.c.sentences.filter(function (o) { return o.id !== s.id && o.id !== prev.id && !same(o, s); });
    var near = E.shuffle(pool.filter(function (o) { return o.unit === s.unit; }), x.rng).concat(E.shuffle(pool.filter(function (o) { return o.dialogue && o.unit !== s.unit; }), x.rng));
    var d = take(uniqBy(near, function (o) { return disp(o.t[x.tg], x.tg); }), 3);
    return { type: 'pick', area: 'speaking', topic: s.unit, ref: 's:' + s.id, instruction: 'ex.reply', wide: true,
      prompt: { text: disp(prev.t[x.tg], x.tg), lang: x.tg, roman: prev.roman[x.tg] || '', audio: x.audio ? disp(prev.t[x.tg], x.tg) : '', sub: x.immersion ? '' : disp(prev.t[x.nt], x.nt) },
      options: shuffleOpts(x, [s].concat(d).map(function (o) { return { id: o.id, text: disp(o.t[x.tg], x.tg), lang: x.tg, roman: o.roman[x.tg] || '', audio: x.audio ? disp(o.t[x.tg], x.tg) : '' }; })),
      answer: s.id, gloss: disp(s.t[x.nt], x.nt) };
  }
  /** Play a dialogue of the unit: understand the first line, answer the other person, rebuild the lines, say your part. */
  function roleplayLesson(x, unit) {
    var out = [];
    dialoguesIn(x, unit).slice(0, 2).forEach(function (turns) {
      turns.forEach(function (s, i) {
        if (i === 0) out.push(sentenceMeaning(x, s, true) || sentenceMeaning(x, s));
        else if (i % 2 === 1) out.push(replyPick(x, turns[i - 1], s));
        else out.push(i % 4 === 2 ? (listenBuild(x, s) || buildSentence(x, s)) : buildSentence(x, s));
      });
      if (x.mic) turns.filter(function (s, i) { return i % 2 === 1; }).slice(0, 2).forEach(function (s) { out.push(speakSentence(x, s)); });
    });
    return compose(out);
  }

  // -------------------------------------------------------- authored exercises
  function ruleText(x, e) {
    var tp = x.c.topic[e.topic];
    return e.rule && tp && tp.rules[e.rule - 1] ? PG.i18n.ml(tp.rules[e.rule - 1]) : '';
  }
  function optText(x, o) {
    if (o.charAt(0) === '@') { var w = x.c.word[o.slice(1)]; return { text: w ? w.t[x.nt] : o, lang: x.nt }; }
    if (/^T[0-4]$/.test(o)) return { tone: +o.charAt(1) };
    if (o === '∅') return { text: '∅', lang: x.tg, empty: true };
    return { text: o, lang: x.tg };
  }
  /** Turn an authored exercise (exercises.tsv) into a runtime exercise. The first option is the answer. */
  function authored(x, e) {
    var base = { area: e.type === 'listen' ? 'phonetics' : e.kind, topic: e.topic, ref: 'e:' + e.id, rule: ruleText(x, e), gloss: PG.i18n.ml(e.tr) || '' };
    if (e.kind === 'phonetics' && e.type !== 'listen') base.area = 'phonetics';
    if (e.type === 'gap' || e.type === 'choice' || e.type === 'listen' || e.type === 'tone') {
      if (e.type === 'listen' && !x.audio) return null;
      var opts = e.options.map(function (o, i) { return Object.assign({ id: 'o' + i }, optText(x, o)); });
      var prompt;
      if (e.type === 'gap') prompt = { gap: e.prompt, lang: e.lang, roman: e.roman };
      else if (e.type === 'listen') prompt = { audio: e.audio, lang: e.lang, big: true };
      else if (e.type === 'tone') prompt = { text: e.audio, lang: e.lang, audio: x.audio ? e.audio : '', big: true };
      else prompt = { text: '', audio: e.audio && x.audio ? e.audio : '', lang: e.lang, roman: e.roman };
      var ins = e.type === 'gap' ? 'ex.gap' : e.type === 'listen' ? 'ex.listenPick' : e.stem ? 'ex.' + e.stem : '';
      return Object.assign(base, { type: 'pick', instruction: ins, question: ins ? '' : PG.i18n.ml(e.q), prompt: prompt,
        options: shuffleOpts(x, opts), answer: 'o0', wide: e.stem === 'correct_sentence', tone: e.type === 'tone' });
    }
    if (e.type === 'order') {
      var tk = tokens(e.prompt, e.lang);
      return Object.assign(base, { type: 'build', instruction: 'ex.order', prompt: { text: PG.i18n.ml(e.tr), lang: x.nt }, tiles: E.shuffle(tk, x.rng), answers: [tk],
        lang: e.lang, solution: disp(e.prompt, e.lang), roman: e.roman });
    }
    if (e.type === 'text') {
      return Object.assign(base, { type: 'type', instruction: 'ex.text', prompt: { gap: e.prompt, lang: e.lang, roman: e.roman },
        hint: e.extraRaw.indexOf('=') < 0 ? e.extraRaw : '', accepted: e.options, lang: e.lang, solution: e.options[0], keyboard: e.lang });
    }
    if (e.type === 'trace') return Object.assign(base, { type: 'trace', instruction: 'ex.trace', char: e.prompt, roman: e.roman, meaning: PG.i18n.ml(e.tr), lang: e.lang, noGloss: true });
    if (e.type === 'prompt') {
      return Object.assign(base, { type: 'free', instruction: 'ex.free', task: PG.i18n.ml(e.q), words: e.options, min: +(e.extra.min || 20), model: e.prompt, lang: e.lang, noScore: true });
    }
    return null;
  }
  function note(x, topicId) { var tp = x.c.topic[topicId]; return tp ? { type: 'note', topicId: topicId, area: tp.kind, topic: topicId, noScore: true } : null; }

  // ------------------------------------------------------------------- idioms
  function idiomIntro(x, i) { return { type: 'intro', area: 'idioms', topic: i.unit, ref: 'i:' + i.id, idiom: i, tg: x.tg, nt: x.nt, noScore: true }; }
  function idiomMeaning(x, i) {
    var others = E.shuffle(x.c.idiomsFor(x.tg).filter(function (o) { return o.id !== i.id; }), x.rng).slice(0, 3);
    return { type: 'pick', area: 'idioms', topic: i.unit, ref: 'i:' + i.id, instruction: 'ex.idiomMeaning', wide: true,
      prompt: { text: i.text, lang: x.tg, roman: i.roman, audio: x.audio ? i.text : '' },
      options: shuffleOpts(x, [i].concat(others).map(function (o) { return { id: o.id, text: PG.i18n.ml(o.meaning, x.nt), lang: x.nt }; })), answer: i.id,
      gloss: PG.i18n.ml(i.literal, x.nt) };
  }
  function idiomComplete(x, i) {
    var pool = x.c.idiomsFor(x.tg).filter(function (o) { return o.id !== i.id && o.blank !== i.blank; }).map(function (o) { return o.blank; });
    var same = pool.filter(function (b) { return Array.from(b).length === Array.from(i.blank).length; });
    var d = take(uniqBy(E.shuffle(same, x.rng).concat(E.shuffle(pool, x.rng)), function (b) { return b; }), 3);
    var idx = i.text.lastIndexOf(i.blank);
    return { type: 'pick', area: 'idioms', topic: i.unit, ref: 'i:' + i.id, instruction: 'ex.idiomComplete',
      prompt: { gap: i.text.slice(0, idx) + '___' + i.text.slice(idx + i.blank.length), lang: x.tg, plain: true },
      options: shuffleOpts(x, [i.blank].concat(d).map(function (b, k) { return { id: 'b' + k, text: b, lang: x.tg }; })), answer: 'b0',
      gloss: PG.i18n.ml(i.meaning, x.nt) };
  }
  function idiomEquiv(x, i) {
    var eq = i.equiv.map(function (id) { return x.c.idiom[id]; }).filter(function (o) { return o && o.lang === x.nt; })[0];
    if (!eq) return null;
    var others = E.shuffle(x.c.idiomsFor(x.tg).filter(function (o) { return o.id !== i.id && o.equiv.indexOf(eq.id) < 0; }), x.rng).slice(0, 3);
    return { type: 'pick', area: 'idioms', topic: i.unit, ref: 'i:' + i.id, instruction: 'ex.idiomEquiv', instructionVars: { x: eq.text }, wide: true,
      prompt: { text: '“' + eq.text + '”', lang: x.nt },
      options: shuffleOpts(x, [i].concat(others).map(function (o) { return { id: o.id, text: o.text, lang: x.tg, roman: o.roman }; })), answer: i.id };
  }

  // ------------------------------------------------------------------ writing
  function writingTyping(x, w) {
    if (x.tg === 'zh') return { type: 'type', area: 'writing', topic: w.unit, ref: 'w:' + w.id, instruction: 'ex.pinyin',
      prompt: { text: w.t.zh, lang: 'zh', audio: x.audio ? w.t.zh : '', big: true, sub: w.t[x.nt] }, accepted: [w.roman.zh], lang: 'pinyin', solution: w.roman.zh, keyboard: 'pinyin' };
    return Object.assign(typeWord(x, w), { instruction: ACCENTED[x.tg] ? 'ex.accents' : 'ex.spellWord', prompt: { text: w.t[x.nt], lang: x.nt, pic: w.pic, audio: x.audio ? w.t[x.tg] : '' } });
  }

  // ------------------------------------------------------------------ lessons
  function compose(list) { return list.filter(Boolean); }
  function interleave(x, items) { return E.shuffle(items.filter(Boolean), x.rng); }
  function wordsLesson(x, ws) {
    var news = ws.filter(function (w) { return !x.known['w:' + w.id]; }), out = [];
    var intros = take(news, 6).map(function (w) { return intro(x, w); });
    var ex = [];
    ws.forEach(function (w, i) {
      var kinds = [meaningPick, recallPick, picturePick, listenPick];
      var first = kinds[i % kinds.length](x, w) || meaningPick(x, w);
      ex.push(first);
      if (i % 2 === 0) ex.push(recallPick(x, w));
    });
    take(E.shuffle(ws, x.rng), 2).forEach(function (w) { ex.push(typeWord(x, w)); });
    ex = interleave(x, ex);
    var m = match(x, ws, ws[0] && ws[0].unit);
    if (m) ex.splice(Math.floor(ex.length / 2), 0, m);
    if (x.mic && ws.length) ex.push(speakWord(x, ws[Math.floor(x.rng() * ws.length)]));
    // introduce each new word right before its first exercise
    var seen = {};
    ex.forEach(function (e) {
      var id = e.ref && e.ref.slice(0, 2) === 'w:' ? e.ref.slice(2) : null;
      intros.forEach(function (it) { if (!seen[it.word.id] && (it.word.id === id || (e.type === 'match' && e.pairs.some(function (p) { return p.id === it.word.id; })))) { seen[it.word.id] = 1; out.push(it); } });
      out.push(e);
    });
    return out;
  }
  function phrasesLesson(x, ss) {
    ss = take(E.shuffle(ss, x.rng), 6);
    var ex = [];
    ss.forEach(function (s, i) {
      ex.push([buildSentence, sentenceMeaning, listenBuild][i % 3](x, s) || buildSentence(x, s));
      if (i < 2 && tokens(s.t[x.tg], x.tg).length <= 6) ex.push(dictation(x, s));
    });
    ex.push(sentenceMeaning(x, ss[ss.length - 1], true));
    if (x.mic && ss.length) ex.push(speakSentence(x, ss[0]));
    return compose(ex);
  }
  /** A grammar or sounds lesson: the topic's note and exercises. Topics with few exercises (the newer courses
   *  have three or four per topic) are topped up to five with one exercise from each earlier topic of the same
   *  kind (review, most recent first) or, at the very start of the course, from the next ones. */
  function topicLesson(x, topicId, extra) {
    var usable = function (e) { return e.type !== 'prompt' && e.type !== 'trace'; }, t = x.c.topic[topicId];
    var ex = x.c.exercisesOf(topicId).filter(usable).map(function (e) { return authored(x, e); }).filter(Boolean);
    if (ex.length < 5) {
      var at = function (o) { return (x.c.unit[o.unit] || { index: 0 }).index; }, idx = at(t);
      var same = x.c.topicsFor(t.lang, null, t.kind).filter(function (o) { return o.id !== t.id; });
      var earlier = same.filter(function (o) { return at(o) < idx; }).sort(function (a, b) { return at(b) - at(a); });
      var later = same.filter(function (o) { return at(o) >= idx; }).sort(function (a, b) { return at(a) - at(b); });
      earlier.concat(later).some(function (o) {
        var e = E.shuffle(x.c.exercisesOf(o.id).filter(usable), x.rng).map(function (r) { return authored(x, r); }).filter(Boolean)[0];
        if (e) ex.push(e);
        return ex.length >= 5;
      });
    }
    return compose([note(x, topicId)].concat(interleave(x, ex), extra || []));
  }
  /** New idioms of the unit (intro + meaning, then completion and equivalents). Units with few idioms are
   *  topped up with idioms of earlier units (review) or, at the very start, of the next ones (new, introduced). */
  function idiomsLesson(x, is, unit) {
    var out = [], practice = [], news = take(is, 4), idx = x.c.unit[unit].index, all = x.c.idiomsFor(x.tg);
    news.forEach(function (i) { out.push(idiomIntro(x, i)); out.push(idiomMeaning(x, i)); });
    E.shuffle(news, x.rng).forEach(function (i) { practice.push(idiomComplete(x, i)); practice.push(idiomEquiv(x, i)); });
    var scored = function () { return out.concat(practice).filter(function (e) { return e && !e.noScore; }).length; };
    var earlier = E.shuffle(all.filter(function (i) { return x.c.unit[i.unit].index < idx; }), x.rng);
    var later = all.filter(function (i) { return x.c.unit[i.unit].index > idx; }).sort(function (a, b) { return x.c.unit[a.unit].index - x.c.unit[b.unit].index; });
    earlier.forEach(function (i, k) { if (scored() < 7) practice.push(k % 2 ? idiomComplete(x, i) : idiomMeaning(x, i)); });
    later.forEach(function (i) { if (scored() < 5) { out.push(idiomIntro(x, i)); out.push(idiomMeaning(x, i)); practice.push(idiomComplete(x, i)); } });
    return compose(out.concat(interleave(x, practice)));
  }
  function writingLesson(x, unit) {
    var authoredW = x.c.writingFor(x.tg, unit);
    var topics = uniqBy(authoredW.map(function (e) { return e.topic; }).concat(x.c.topicsFor(x.tg, unit, 'writing').map(function (tp) { return tp.id; })), function (v) { return v; });
    var notes = topics.filter(function (tp) { return x.c.topic[tp].unit === unit; }).map(function (tp) { return note(x, tp); });
    var items = authoredW.filter(function (e) { return e.type !== 'prompt'; }).map(function (e) { return authored(x, e); });
    items = take(E.shuffle(items.filter(Boolean), x.rng), 6);
    var ws = x.c.wordsIn(unit).filter(function (w) { return w.pos !== 'phrase'; });
    if (ws.length < 4) ws = ws.concat(x.c.wordsIn(unit).filter(function (w) { return w.pos === 'phrase'; }));   // e.g. greetings: mostly phrases
    if (ACCENTED[x.tg]) ws = ws.filter(function (w) { return /[^\u0000-\u007f]/.test(w.t[x.tg]); }).concat(ws.filter(function (w) { return !/[^\u0000-\u007f]/.test(w.t[x.tg]); }));
    else ws = E.shuffle(ws, x.rng);
    var typed = take(ws, Math.max(3, 8 - items.length)).map(function (w) { return writingTyping(x, w); });
    var free = authoredW.filter(function (e) { return e.type === 'prompt'; }).map(function (e) { return authored(x, e); });
    return compose(notes.concat(interleave(x, items.concat(typed)), free));
  }
  function reviewLesson(x, unit) {
    var ws = E.shuffle(x.c.wordsIn(unit), x.rng), ss = E.shuffle(x.c.sentencesIn(unit), x.rng), out = [];
    take(ws, 4).forEach(function (w, i) { out.push(i % 2 ? recallPick(x, w) : typeWord(x, w)); });
    take(ws.slice(4), 2).forEach(function (w) { out.push(listenPick(x, w) || meaningPick(x, w)); });
    take(ss, 2).forEach(function (s) { out.push(buildSentence(x, s)); });
    var g = x.c.topicsFor(x.tg, unit, 'grammar')[0], p = x.c.topicsFor(x.tg, unit, 'phonetics')[0];
    if (g) take(E.shuffle(x.c.exercisesOf(g.id), x.rng), 2).forEach(function (e) { out.push(authored(x, e)); });
    if (p) take(E.shuffle(x.c.exercisesOf(p.id).filter(function (e) { return x.audio || e.type !== 'listen'; }), x.rng), 1).forEach(function (e) { out.push(authored(x, e)); });
    var is = x.c.idiomsFor(x.tg, unit); if (is.length) out.push(idiomMeaning(x, is[Math.floor(x.rng() * is.length)]));
    return interleave(x, out);
  }

  /** Build a lesson of the path. opts: {known: {cardId: true}, mic, immersion, seed} */
  function build(content, course, lessonId, opts) {
    content.setTarget(course.target);
    var p = lessonId.split(':'), unit = p[0], kind = p[1], x = ctxOf(content, course, opts);
    var ch = chunks(content.wordsIn(unit)), ex;
    if (wordsIndex(kind) >= 0) ex = wordsLesson(x, ch[wordsIndex(kind)] || []);
    else if (kind === 'phrases') ex = phrasesLesson(x, content.sentencesIn(unit));
    else if (kind === 'roleplay') ex = roleplayLesson(x, unit);
    else if (kind === 'grammar') ex = topicLesson(x, content.topicsFor(course.target, unit, 'grammar')[0].id);
    else if (kind === 'sounds') {
      var tp = content.topicsFor(course.target, unit, 'phonetics')[0];
      var sp = x.mic ? content.exercisesOf(tp.id).filter(function (e) { return e.type === 'listen'; }).slice(0, 1).map(function (e) {
        return { type: 'speak', area: 'speaking', topic: tp.id, ref: 'e:' + e.id, instruction: 'ex.speak', text: e.audio, lang: course.target, roman: '', tr: '', optional: true }; }) : [];
      ex = topicLesson(x, tp.id, sp);
    } else if (kind === 'idioms') ex = idiomsLesson(x, content.idiomsFor(course.target, unit), unit);
    else if (kind === 'writing') ex = writingLesson(x, unit);
    else ex = reviewLesson(x, unit);
    return { id: lessonId, unit: unit, kind: kind, exercises: ex.filter(Boolean) };
  }

  // ---------------------------------------------------------------- practice
  /** Regenerate an exercise from a reference (mistakes, weak words). */
  function fromRef(x, ref, variant) {
    var kind = ref.slice(0, 1), id = ref.slice(2);
    if (kind === 'w') { var w = x.c.word[id.split(',')[0]]; if (!w) return null; return [recallPick, typeWord, meaningPick, listenPick][variant % 4](x, w) || recallPick(x, w); }
    if (kind === 's') { var s = x.c.sentence[id]; return s ? buildSentence(x, s) : null; }
    if (kind === 'e') { var e = x.c.exercise[id]; return e ? authored(x, e) : null; }
    if (kind === 'i') { var i = x.c.idiom[id]; return i ? (variant % 2 ? idiomComplete(x, i) : idiomMeaning(x, i)) : null; }
    return null;
  }
  /** Personal practice leans towards what the learner's objectives need (their two heaviest skills), with
   *  words and sentences of the objectives' units first. */
  function objectiveExtras(content, course, x, state, units, fromTopics) {
    var w = {}, focus = state.focus || {};
    (state.objectives || []).forEach(function (id) { var o = content.objective && content.objective[id]; if (o) Object.keys(o.skills).forEach(function (k) { w[k] = (w[k] || 0) + (+o.skills[k] || 0); }); });
    var top = Object.keys(w).filter(function (k) { return w[k] >= 2; }).sort(function (a, b) { return w[b] - w[a]; }).slice(0, 2);
    if (!top.length) return [];
    var fu = units.filter(function (u) { return focus[u]; }); if (!fu.length) fu = units;
    var fw = content.words.filter(function (o) { return fu.indexOf(o.unit) >= 0; }), fs = content.sentences.filter(function (o) { return fu.indexOf(o.unit) >= 0; });
    var two = function (a) { return take(E.shuffle(a, x.rng), 2); }, out = [];
    top.forEach(function (k) {
      if (k === 'listening') two(fs).forEach(function (s) { out.push(sentenceMeaning(x, s, true) || sentenceMeaning(x, s)); });
      else if (k === 'speaking') two(fs).forEach(function (s) { out.push(x.mic ? speakSentence(x, s) : buildSentence(x, s)); });
      else if (k === 'idioms') two(content.idiomsFor(course.target).filter(function (i) { return units.indexOf(i.unit) >= 0; })).forEach(function (i) { out.push(idiomMeaning(x, i)); });
      else if (k === 'writing') two(fw.filter(function (o) { return o.pos !== 'phrase'; })).forEach(function (o) { out.push(writingTyping(x, o)); });
      else if (k === 'grammar') out = out.concat(fromTopics('grammar', 2));
      else if (k === 'phonetics') out = out.concat(fromTopics('phonetics', 2));
      else two(fw).forEach(function (o) { out.push(recallPick(x, o)); });
    });
    return out.filter(Boolean);
  }

  /**
   * Practice sessions. mode: smart | mistakes | listening | speaking | grammar | sounds | idioms | writing | pictures | speed
   * state: {units: [open unit ids], cards: {...}, mistakes: [...], today}
   */
  function practice(content, course, mode, state, opts) {
    content.setTarget(course.target);
    var x = ctxOf(content, course, opts), units = state.units.length ? state.units : [content.units[0].id], out = [];
    var inUnits = function (o) { return units.indexOf(o.unit) >= 0; };
    var words = content.words.filter(inUnits), sents = content.sentences.filter(inUnits);
    var topics = function (kind) { return content.topics.filter(function (tp) { return tp.lang === course.target && tp.kind === kind && units.indexOf(tp.unit) >= 0; }); };
    var fromTopics = function (kind, n) {
      var es = []; topics(kind).forEach(function (tp) { es = es.concat(content.exercisesOf(tp.id)); });
      es = es.filter(function (e) { return e.type !== 'prompt' && (kind !== 'writing' || units.indexOf(e.unit) >= 0); });
      return take(E.shuffle(es, x.rng).map(function (e) { return authored(x, e); }).filter(Boolean), n);
    };
    if (mode === 'mistakes') {
      out = (state.mistakes || []).slice(0, 12).map(function (m, i) { return fromRef(x, m.ref, i); });
    } else if (mode === 'listening') {
      E.shuffle(words, x.rng).slice(0, 5).forEach(function (w) { out.push(listenPick(x, w)); });
      E.shuffle(sents, x.rng).slice(0, 6).forEach(function (s, i) { out.push([listenBuild, sentenceMeaning, dictation][i % 3](x, s, true)); });
      if (!x.audio) out = [];
    } else if (mode === 'speaking') {
      E.shuffle(words, x.rng).slice(0, 4).forEach(function (w) { out.push(Object.assign(speakWord(x, w), { optional: false })); });
      E.shuffle(sents, x.rng).slice(0, 4).forEach(function (s) { out.push(Object.assign(speakSentence(x, s), { optional: false })); });
    } else if (mode === 'grammar') out = fromTopics('grammar', 12);
    else if (mode === 'sounds') out = fromTopics('phonetics', 10);
    else if (mode === 'writing') {
      out = fromTopics('writing', 6).concat(E.shuffle(words.filter(function (w) { return w.pos !== 'phrase'; }), x.rng).slice(0, 6).map(function (w) { return writingTyping(x, w); }));
      out = E.shuffle(out, x.rng);
    } else if (mode === 'idioms') {
      var all = content.idiomsFor(course.target), is = all.filter(inUnits);
      if (is.length < 3) {                      // nothing unlocked yet: preview the first idioms of the course, introduced first
        var extra = all.filter(function (i) { return is.indexOf(i) < 0; }).sort(function (a, b) { return content.unit[a.unit].index - content.unit[b.unit].index; }).slice(0, 4 - is.length);
        extra.forEach(function (i) { out.push(idiomIntro(x, i)); });
        is = is.concat(extra);
      }
      E.shuffle(is, x.rng).slice(0, 8).forEach(function (i, k) { out.push(k % 3 === 2 ? idiomEquiv(x, i) || idiomComplete(x, i) : k % 3 ? idiomComplete(x, i) : idiomMeaning(x, i)); });
    } else if (mode === 'pictures') {
      x.immersion = true;
      var pics = content.pictured(words);                 // unlocked words with a photo; too few: photos of the whole course
      if (pics.length < 8) pics = pics.concat(E.shuffle(content.pictured().filter(function (w) { return pics.indexOf(w) < 0; }), x.rng).slice(0, 12 - pics.length));
      if (pics.length >= 4) {
        E.shuffle(pics, x.rng).slice(0, 12).forEach(function (w, i) { out.push(i % 3 === 2 ? recallPick(x, w) : picturePick(x, w)); });
        var m = match(x, E.shuffle(pics, x.rng), 'pictures'); if (m) out.splice(4, 0, m);
      }
    } else if (mode === 'speed') {
      E.shuffle(words, x.rng).slice(0, 40).forEach(function (w, i) { out.push(i % 2 ? meaningPick(x, w) : recallPick(x, w)); });
    } else {                                                              // smart
      var cards = state.cards || {}, today = state.today;
      var due = words.filter(function (w) { var c = cards['w:' + w.id]; return c && c.due <= today; });
      var weak = words.filter(function (w) { return cards['w:' + w.id]; }).sort(function (a, b) { return E.strength(cards['w:' + a.id], today) - E.strength(cards['w:' + b.id], today); });
      var picks = uniqBy(due.concat(weak), function (w) { return w.id; }).slice(0, 5);
      if (picks.length < 5) picks = picks.concat(E.shuffle(words, x.rng).filter(function (w) { return picks.indexOf(w) < 0; }).slice(0, 5 - picks.length));
      picks.forEach(function (w, i) { out.push(fromRef(x, 'w:' + w.id, i)); });
      (state.mistakes || []).slice(0, 3).forEach(function (m, i) { out.push(fromRef(x, m.ref, i + 1)); });
      E.shuffle(sents, x.rng).slice(0, 2).forEach(function (s) { out.push(buildSentence(x, s)); });
      out = out.concat(fromTopics('grammar', 2), fromTopics('phonetics', 1));
      var extra = objectiveExtras(content, course, x, state, units, fromTopics);
      out = E.shuffle(out.filter(Boolean), x.rng).slice(0, 12 - Math.min(4, extra.length)).concat(extra);
      out = E.shuffle(out, x.rng);
    }
    return { id: 'practice:' + mode, mode: mode, exercises: out.filter(Boolean) };
  }

  return { KINDS: KINDS, chunks: chunks, wordsIndex: wordsIndex, dialoguesIn: dialoguesIn, catalog: catalog, lessonTitle: lessonTitle, build: build, practice: practice, tokens: tokens, fromRef: fromRef, authored: authored, ctxOf: ctxOf };
})();

/* ==========================================================================
   26-objectives.js: learning objectives (objectives.tsv). Each objective is a
   special path: its focus units (with its mission unit) come first, ordered by
   level, and the rest of the course follows as "more to explore". Objectives
   also say which skills matter most (practice leans towards them) and which
   skill-check scores mean "ready" (readiness on Home and Progress).
   Per course the learner keeps: objectives [ids], plan {level, deadline} and
   placement {level, checkId, at} (from the positioning test).
   ========================================================================== */
PG.objectives = (function () {
  'use strict';
  var LEVELS = ['A1', 'A2', 'B1', 'B2'];
  function lv(u) { var i = LEVELS.indexOf(u.level); return i < 0 ? 9 : i; }

  function all(content) { return content.objectives || []; }
  /** The course's objectives that exist in this curriculum. */
  function chosen(content, cd) { return ((cd && cd.objectives) || []).filter(function (id) { return content.objective && content.objective[id]; }); }

  /**
   * Unit order of a course's path. No objective: the general path. With objectives: their units (the
   * union, sorted by level, then by their rank in the objectives' lists) and then every other unit.
   * Returns {ids, focus: {unitId: true}, by: {unitId: [objectiveIds]}, nFocus}.
   */
  function order(content, ids) {
    var general = content.pathUnits().map(function (u) { return u.id; });
    if (!ids || !ids.length) return { ids: general, focus: {}, by: {}, nFocus: 0 };
    var rank = {}, by = {};
    ids.forEach(function (oid, k) {
      content.objective[oid].units.forEach(function (u, r) {
        var sc = r + k * 0.01;
        if (rank[u] === undefined || sc < rank[u]) rank[u] = sc;
        (by[u] = by[u] || []).push(oid);
      });
    });
    var focusIds = Object.keys(rank).sort(function (a, b) {
      var ua = content.unit[a], ub = content.unit[b];
      return lv(ua) - lv(ub) || rank[a] - rank[b] || ua.index - ub.index;
    });
    var focus = {}; focusIds.forEach(function (u) { focus[u] = true; });
    return { ids: focusIds.concat(general.filter(function (u) { return !focus[u]; })), focus: focus, by: by, nFocus: focusIds.length };
  }

  /** Skill emphasis of a set of objectives: {skill: summed weight 0-3 per objective}. */
  function weights(content, ids) {
    var w = {};
    (ids || []).forEach(function (id) { var o = content.objective[id]; if (o) Object.keys(o.skills).forEach(function (k) { w[k] = (w[k] || 0) + (+o.skills[k] || 0); }); });
    return w;
  }
  function topSkills(content, ids, n) {
    var w = weights(content, ids);
    return Object.keys(w).filter(function (k) { return w[k] > 0; }).sort(function (a, b) { return w[b] - w[a]; }).slice(0, n || 3);
  }
  /** Recommended practice modes (in the objectives' order, no duplicates). */
  function practice(content, ids) {
    var out = [];
    (ids || []).forEach(function (id) { var o = content.objective[id]; if (o) o.practice.forEach(function (m) { if (out.indexOf(m) < 0) out.push(m); }); });
    return out;
  }

  /**
   * How ready the learner is for an objective: 60% its units passed, 40% its target skill-check scores
   * (when a check exists; otherwise units only). Returns {pct, done, total, skills[], measured, next}.
   */
  function readiness(content, cd, oid, ps) {
    var o = content.objective[oid]; if (!o) return null;
    var doneSet = {}; (ps.doneUnits || []).concat(ps.testedOut || []).forEach(function (u) { doneSet[u] = true; });   // units below a placement count as known
    var done = o.units.filter(function (u) { return doneSet[u]; }).length, total = o.units.length;
    var checks = cd.checks || [], last = checks[checks.length - 1];
    var skills = Object.keys(o.target).map(function (k) {
      var a = last ? (last.areas || []).filter(function (x) { return x.id === k; })[0] : null;
      var m = a && a.score !== null && a.score !== undefined ? +a.score : null, tg = +o.target[k];
      return { id: k, target: tg, measured: m, ratio: m === null || !tg ? null : Math.min(1, m / tg) };
    });
    var got = skills.filter(function (s) { return s.ratio !== null; });
    var unitPart = total ? done / total : 0, skillPart = got.length ? got.reduce(function (a, s) { return a + s.ratio; }, 0) / got.length : null;
    var pct = Math.round(100 * (skillPart === null ? unitPart : 0.6 * unitPart + 0.4 * skillPart));
    var next = o.units.filter(function (u) { return !doneSet[u]; })[0] || null;
    return { id: oid, pct: pct, done: done, total: total, skills: skills, measured: got.length > 0, next: next };
  }

  /** Pace towards a deadline: units still to pass in the focus path and how many per week that takes. */
  function pace(content, cd, ps, today) {
    var plan = cd.plan || {}, ord = order(content, chosen(content, cd));
    var known = (ps.doneUnits || []).concat(ps.testedOut || []);
    var left = ord.ids.slice(0, ord.nFocus || ord.ids.length).filter(function (u) { return known.indexOf(u) < 0; }).length;
    if (!plan.deadline) return { left: left, weeks: null, perWeek: null, deadline: null };
    var days = Math.max(1, PG.engine.daysBetween(today, plan.deadline)), weeks = Math.max(1, days / 7);
    return { left: left, weeks: Math.round(weeks), perWeek: Math.round(10 * left / weeks) / 10, deadline: plan.deadline, late: PG.engine.daysBetween(today, plan.deadline) < 0 };
  }

  /**
   * What a placement opens: every unit below the placed level ('A1+' = the first half of the A1 units of the
   * path) and the first unit at that level, the frontier. Returns {open: {unitId: true}, frontier}.
   */
  function placementOpen(content, ids, level) {
    var rankOf = { 'A1+': 0.5, A2: 1, B1: 2, B2: 3 }[level], open = {}, frontier = null;
    if (rankOf === undefined) return { open: open, frontier: null };
    var a1 = ids.filter(function (id) { return content.unit[id].level === 'A1'; }), half = a1.slice(0, Math.floor(a1.length / 2));
    ids.forEach(function (id) {
      var below = lv(content.unit[id]) < rankOf && (level !== 'A1+' || half.indexOf(id) >= 0);
      if (below) open[id] = true; else if (!frontier) frontier = id;
    });
    if (frontier) open[frontier] = true;
    return { open: open, frontier: frontier };
  }
  /** The level a check's overall score places the learner at (same cut-offs as the skill check's suggestion). */
  function levelFor(score) { return score === null || score === undefined ? null : score >= 8 ? 'B2' : score >= 6 ? 'B1' : score >= 4 ? 'A2' : score >= 2.6 ? 'A1+' : null; }

  return { all: all, chosen: chosen, order: order, weights: weights, topSkills: topSkills, practice: practice, readiness: readiness,
    pace: pace, placementOpen: placementOpen, levelFor: levelFor, LEVELS: LEVELS };
})();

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

/* ==========================================================================
   31-media.js: songs and films (no DOM; loaded as is by the Node tests).
     parseLRC / parseSRT / fromPlain   lyrics and subtitles -> timed lines
     align(target, native)             the two languages side by side (by time, else by line)
     ytId / imdbId                     ids from pasted links
     Mixer                             the bilingual reading: each line in the learner's language, in the
                                       language learned, or woven (known words switched into the other
                                       language). The level (0-10, from the learner's level or the
                                       slider) decides how much: the easiest lines switch first.
     sources                           LRCLIB (lyrics), MyMemory (line translation), Wikidata (films and
                                       their IMDb ids), OpenSubtitles (subtitles), noembed (YouTube titles).
                                       Requests go through a fetcher: the browser's fetch in the offline
                                       page and the PWA, the R server in the Shiny app (keys stay there).
   ========================================================================== */
(function (root, factory) {
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.PG.media = M;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------ parsing
  /** '01:02:03,456', '02:03.45', '1:02' -> seconds */
  function parseTime(s) {
    var m = String(s).trim().replace(',', '.').split(':').map(Number);
    if (m.some(isNaN)) return NaN;
    return m.length === 3 ? m[0] * 3600 + m[1] * 60 + m[2] : m.length === 2 ? m[0] * 60 + m[1] : m[0];
  }
  function cleanCue(t) {
    return String(t || '').replace(/\{\\[^}]*\}/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  }
  /** LRC lyrics: '[mm:ss.xx] text' (several stamps per line allowed), tags like [ar:...] kept as meta. */
  function parseLRC(text) {
    var lines = [], meta = {}, any = false;
    String(text || '').replace(/\r/g, '').split('\n').forEach(function (raw) {
      var tag = raw.match(/^\s*\[(ar|ti|al|by|offset|length):([^\]]*)\]\s*$/i);
      if (tag) { meta[tag[1].toLowerCase()] = tag[2].trim(); return; }
      var stamps = [], rest = raw, m;
      while ((m = rest.match(/^\s*\[(\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?)\]/))) { stamps.push(parseTime(m[1].replace(/:(\d{1,3})$/, '.$1'))); rest = rest.slice(m[0].length); }
      var txt = cleanCue(rest.replace(/<\d{1,3}:\d{1,2}(?:\.\d{1,3})?>/g, ''));     // word-level stamps of enhanced LRC
      if (stamps.length) { any = true; stamps.forEach(function (t) { lines.push({ t: t, text: txt }); }); }
      else if (txt) lines.push({ t: null, text: txt });
    });
    var off = +meta.offset || 0;
    if (any) {
      lines = lines.filter(function (l) { return l.t !== null; });
      lines.forEach(function (l) { l.t = Math.max(0, l.t + off / 1000); });
      lines.sort(function (a, b) { return a.t - b.t; });
    }
    lines = lines.filter(function (l) { return l.text; });
    lines.forEach(function (l, i) { l.end = lines[i + 1] && lines[i + 1].t !== null ? lines[i + 1].t : (l.t === null ? null : l.t + 4); });
    return { lines: lines, synced: any, meta: meta };
  }
  /** SRT or WebVTT subtitles -> [{t, end, text}] */
  function parseSRT(text) {
    var out = [];
    String(text || '').replace(/\r/g, '').replace(/^\ufeff/, '').split(/\n{2,}/).forEach(function (block) {
      var ls = block.split('\n').filter(function (l) { return l.trim() !== ''; });
      var k = ls.findIndex(function (l) { return /-->/.test(l); });
      if (k < 0) return;
      var m = ls[k].match(/([\d:.,]+)\s*-->\s*([\d:.,]+)/);
      if (!m) return;
      var txt = cleanCue(ls.slice(k + 1).join('\n'));
      if (txt) out.push({ t: parseTime(m[1]), end: parseTime(m[2]), text: txt });
    });
    return out.filter(function (c) { return !isNaN(c.t); }).sort(function (a, b) { return a.t - b.t; });
  }
  /** Plain lyrics without times: spread over the duration by length (or ~3.5 s a line). */
  function fromPlain(text, duration) {
    var ls = String(text || '').replace(/\r/g, '').split('\n').map(cleanCue).filter(Boolean);
    if (!ls.length) return [];
    var w = ls.map(function (l) { return 4 + l.length; }), tot = w.reduce(function (a, b) { return a + b; }, 0);
    var span = duration > 0 ? duration * 0.92 : ls.length * 3.5, t = duration > 0 ? duration * 0.04 : 0;
    return ls.map(function (l, i) { var d = span * w[i] / tot, c = { t: +t.toFixed(2), end: +(t + d).toFixed(2), text: l }; t += d; return c; });
  }
  /** Pair each target line with the native text: by time overlap when both are timed, else line by line. */
  function align(target, native) {
    native = native || [];
    var timed = target.length && native.length && target.every(function (c) { return c.t !== null && c.t !== undefined; }) &&
      native.every(function (c) { return c.t !== null && c.t !== undefined; }) && native.length !== target.length;
    return target.map(function (c, i) {
      var nt = '';
      if (timed) {
        var a = c.t, b = c.end || (c.t + 3), best = [];
        native.forEach(function (n) {
          var ov = Math.min(b, n.end || n.t + 3) - Math.max(a, n.t);
          if (ov > 0.25 * Math.min(b - a, (n.end || n.t + 3) - n.t)) best.push(n.text);
        });
        if (!best.length) {      // nothing overlaps: the nearest cue within 1.5 s
          var near = native.reduce(function (p, n) { var d = Math.abs(n.t - a); return !p || d < p.d ? { d: d, n: n } : p; }, null);
          if (near && near.d < 1.5) best.push(near.n.text);
        }
        nt = best.join('\n');
      } else nt = native[i] ? native[i].text : '';
      return { t: c.t, end: c.end, tt: c.text, nt: nt };
    });
  }

  // ---------------------------------------------------------------- links
  function ytId(s) {
    s = String(s || '').trim();
    var m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{11}$/.test(s) ? s : '';
  }
  function imdbId(s) { var m = String(s || '').match(/\btt\d{5,10}\b/); return m ? m[0] : ''; }
  /** 'Artist - Title (Official Video) [HD]' -> {artist, title} */
  function splitTitle(s) {
    s = String(s || '').replace(/[([【][^)\]】]*(official|video|audio|lyric|letra|clipe|music|hd|4k|mv|live|remaster)[^)\]】]*[)\]】]/ig, '').replace(/\s+/g, ' ').trim();
    var m = s.split(/\s+[-–—|]\s+/);
    return m.length >= 2 ? { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() } : { artist: '', title: s };
  }

  // ------------------------------------------------------------ the mixer
  var SPACELESS = { zh: 1, ja: 1, th: 1 };
  function foldOf(s) { return String(s || '').toLowerCase().normalize('NFC'); }
  /** Tokens of a line: words and the text between them (spaces, punctuation); Chinese: one per character. */
  function tokenize(text, lang) {
    var out = [], re = SPACELESS[lang] ? /([\u3400-\u9fff])|([^\u3400-\u9fff]+)/g : /([\p{L}\p{M}\p{N}'’-]+)|([^\p{L}\p{M}\p{N}'’-]+)/gu, m;
    while ((m = re.exec(String(text || '')))) out.push({ s: m[0], w: !!m[1] });
    return out;
  }
  /** The lexicon of a language as a phrase index: folded form -> word (main form, alternatives). */
  function lexIndex(words, lang) {
    var map = {}, maxLen = 1;
    words.forEach(function (w) {
      var forms = [w.t[lang]].concat(w.alt[lang] || []).filter(Boolean);
      forms.forEach(function (f) {
        var toks = tokenize(f, lang).filter(function (x) { return x.w; }).map(function (x) { return foldOf(x.s); });
        if (!toks.length || toks.length > 4) return;
        var k = toks.join(' ');
        if (!map[k] || (map[k].pos === 'phrase' && w.pos !== 'phrase')) map[k] = w;
        maxLen = Math.max(maxLen, toks.length);
      });
    });
    return { map: map, maxLen: maxLen, lang: lang };
  }
  /** Word spans of a line: [{i, j, word}] for the longest lexicon matches (i..j token indexes). */
  function spans(toks, idx) {
    var words = [], at = [];
    toks.forEach(function (t, i) { if (t.w) { words.push(foldOf(t.s)); at.push(i); } });
    var out = [];
    for (var k = 0; k < words.length;) {
      var hit = null;
      for (var n = Math.min(idx.maxLen, words.length - k); n >= 1; n--) {
        var w = idx.map[words.slice(k, k + n).join(' ')];
        if (w) { hit = { i: at[k], j: at[k + n - 1], word: w }; k += n; break; }
      }
      if (hit) out.push(hit); else k++;
    }
    return out;
  }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h / 4294967296; }

  /**
   * Mixer(opts): opts.words (the course's words), target, native, known (word id -> true), easy (word id -> true:
   * words low enough to weave in even when not yet studied).
   */
  function Mixer(o) {
    this.o = o;
    this.tIdx = lexIndex(o.words, o.target);
    this.nIdx = lexIndex(o.words, o.native);
  }
  /** How easy a target line is for this learner (0-1): the share of its words the learner knows, a little less for long lines. */
  Mixer.prototype.ease = function (line) {
    var toks = tokenize(line.tt, this.o.target), sp = spans(toks, this.tIdx), known = this.o.known || {};
    var n = toks.filter(function (t) { return t.w; }).length || 1, k = 0;
    sp.forEach(function (s) { if (known[s.word.id]) k += (s.j - s.i) / 2 + 1; else if ((this.o.easy || {})[s.word.id]) k += 0.5; }, this);
    return Math.max(0, Math.min(1, k / n) - Math.min(0.25, n / 200));
  };
  /**
   * The plan for a level (0-10): per line {mode: 'native' | 'target' | 'weave', share}.
   * 0: everything in the learner's language; 10: everything in the language learned. In between, round(level/10)
   * of the lines (the easiest first) are shown in the language learned and the others are woven, with
   * level/10 of their known words switched.
   */
  Mixer.prototype.plan = function (lines, level) {
    level = Math.max(0, Math.min(10, +level || 0));
    var self = this, N = lines.length;
    var order = lines.map(function (l, i) { return { i: i, e: l.tt ? self.ease(l) : -1, h: hash(l.tt) }; })
      .sort(function (a, b) { return b.e - a.e || a.h - b.h; });
    var nTarget = Math.round(N * level / 10), mode = new Array(N);
    order.forEach(function (x, k) { mode[x.i] = k < nTarget ? 'target' : 'weave'; });
    return lines.map(function (l, i) {
      var m = !l.nt ? 'target' : level === 0 ? 'native' : mode[i];
      return { mode: m, share: level / 10 };
    });
  };
  /** A line as segments [{text, lang, word, alt}] for a mode: woven lines switch known native words into the target language. */
  Mixer.prototype.render = function (line, p) {
    var o = this.o;
    if (p.mode === 'target') return [{ text: line.tt, lang: o.target, whole: true }];
    if (p.mode === 'native' || !p.share) return [{ text: line.nt, lang: o.native, whole: true }];
    var toks = tokenize(line.nt, o.native), sp = spans(toks, this.nIdx), out = [], last = 0, known = o.known || {}, easy = o.easy || {};
    var sw = sp.filter(function (s) { return (known[s.word.id] || easy[s.word.id]) && s.word.t[o.target] && (!s.word.langs.length || s.word.langs.indexOf(o.target) >= 0); });
    sw.forEach(function (s) {
      if (hash(line.nt + '|' + s.word.id) >= p.share) return;
      if (s.i > last) out.push({ text: toks.slice(last, s.i).map(function (t) { return t.s; }).join(''), lang: o.native });
      out.push({ text: String(s.word.t[o.target]).replace(/^[¡¿]+|[.!?。！？؟…]+$/g, ''), lang: o.target, word: s.word, alt: toks.slice(s.i, s.j + 1).map(function (t) { return t.s; }).join('') });
      last = s.j + 1;
    });
    if (last < toks.length) out.push({ text: toks.slice(last).map(function (t) { return t.s; }).join(''), lang: o.native });
    return out;
  };
  /** The lexicon word at a place of a target line (for the gloss): the span containing token k. */
  Mixer.prototype.glosses = function (text) {
    var toks = tokenize(text, this.o.target), sp = spans(toks, this.tIdx);
    return { toks: toks, spans: sp };
  };
  /** A learner's level 0-10 from a CEFR-like band: nothing yet 1, A1 2, A2 4, B1 6, B2 8. */
  function levelFor(band) { return { Starter: 1, A1: 2, A2: 4, B1: 6, B2: 8 }[band] || 2; }

  // -------------------------------------------------------------- sources
  /** fetcher(url, {method, headers, body}) -> Promise<{status, text}> (see PG.transport: fetch). */
  function json(fetcher, url, opts) {
    return fetcher(url, opts || {}).then(function (r) {
      if (r.status >= 400) { var e = new Error('HTTP ' + r.status); e.status = r.status; e.body = r.text; throw e; }
      return JSON.parse(r.text);
    });
  }
  var UA = 'PolyglotR';
  var sources = {
    /** LRCLIB: lyrics, often synced (LRC). q: free text, or {artist, title}. */
    lrclib: function (fetcher, q) {
      var u = 'https://lrclib.net/api/search?' + (typeof q === 'string' ? 'q=' + encodeURIComponent(q)
        : 'track_name=' + encodeURIComponent(q.title || '') + (q.artist ? '&artist_name=' + encodeURIComponent(q.artist) : ''));
      return json(fetcher, u, { headers: { 'Lrclib-Client': UA } }).then(function (rows) {
        return [].concat(rows || []).filter(function (r) { return r && !r.instrumental && (r.syncedLyrics || r.plainLyrics); }).map(function (r) {
          return { id: r.id, title: r.trackName || r.name, artist: r.artistName, album: r.albumName, duration: +r.duration || 0,
            synced: !!r.syncedLyrics, lyrics: r.syncedLyrics || r.plainLyrics };
        }).sort(function (a, b) { return (b.synced ? 1 : 0) - (a.synced ? 1 : 0); });
      });
    },
    /** MyMemory: machine translation of lines (repeated lines once), a few requests at a time. */
    translate: function (fetcher, lines, from, to, opts) {
      opts = opts || {};
      var uniq = [], seen = {};
      lines.forEach(function (l) { if (l && !seen[l]) { seen[l] = 1; uniq.push(l); } });
      var out = {}, i = 0, fails = 0;
      function one(l) {
        var u = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(l.slice(0, 480)) + '&langpair=' + encodeURIComponent(from + '|' + to) + (opts.email ? '&de=' + encodeURIComponent(opts.email) : '');
        return json(fetcher, u).then(function (r) {
          var t = r && r.responseData && r.responseData.translatedText;
          if (r && +r.responseStatus >= 400) throw new Error(String(r.responseDetails || t || 'MyMemory error'));
          out[l] = t ? cleanCue(t) : '';
          if (opts.progress) opts.progress(Object.keys(out).length, uniq.length);
        }, function (e) { fails++; out[l] = ''; if (fails > 3 && !Object.keys(out).some(function (k) { return out[k]; })) throw e; });
      }
      function worker() { if (i >= uniq.length) return Promise.resolve(); var l = uniq[i++]; return one(l).then(worker); }
      return Promise.all([worker(), worker(), worker()]).then(function () { return lines.map(function (l) { return l ? out[l] || '' : ''; }); });
    },
    /** Wikidata: films and series by title -> [{qid, label, desc, imdb, year}] (only items with an IMDb id). */
    films: function (fetcher, q, lang) {
      var W = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
      return json(fetcher, W + 'action=wbsearchentities&type=item&limit=15&language=' + encodeURIComponent(lang || 'en') + '&uselang=' + encodeURIComponent(lang || 'en') + '&search=' + encodeURIComponent(q))
        .then(function (r) {
          var hits = (r.search || []).slice(0, 15);
          if (!hits.length) return [];
          return json(fetcher, W + 'action=wbgetentities&props=claims&ids=' + hits.map(function (x) { return x.id; }).join('|')).then(function (d) {
            return hits.map(function (x) {
              var e = (d.entities || {})[x.id] || {}, cl = e.claims || {};
              var v = function (p) { var c = cl[p] && cl[p][0] && cl[p][0].mainsnak && cl[p][0].mainsnak.datavalue; return c ? c.value : null; };
              var imdb = v('P345'), date = v('P577');
              return { qid: x.id, label: x.label || x.id, desc: x.description || '', imdb: typeof imdb === 'string' && /^tt\d+$/.test(imdb) ? imdb : '',
                year: date && date.time ? date.time.slice(1, 5) : '' };
            }).filter(function (x) { return x.imdb; });
          });
        });
    },
    /** OpenSubtitles (REST API, needs a free API key): subtitles of a film in some languages. */
    subtitles: function (fetcher, imdb, langs, key) {
      var u = 'https://api.opensubtitles.com/api/v1/subtitles?imdb_id=' + String(imdb).replace(/^tt0*/, '') + '&languages=' + langs.join(',') + '&order_by=download_count';
      return json(fetcher, u, { headers: osHeaders(key) }).then(function (r) {
        return [].concat(r.data || []).map(function (d) {
          var a = d.attributes || {}, f = (a.files || [])[0] || {};
          return { fileId: f.file_id, name: f.file_name || a.release || '', lang: String(a.language || '').toLowerCase(), downloads: +a.download_count || 0,
            title: a.feature_details ? a.feature_details.movie_name || a.feature_details.title : '' };
        }).filter(function (x) { return x.fileId; });
      });
    },
    subtitleFile: function (fetcher, fileId, key, token) {
      var hd = osHeaders(key); hd['Content-Type'] = 'application/json'; if (token) hd.Authorization = 'Bearer ' + token;
      return json(fetcher, 'https://api.opensubtitles.com/api/v1/download', { method: 'POST', headers: hd, body: JSON.stringify({ file_id: fileId, sub_format: 'srt' }) })
        .then(function (r) {
          if (!r.link) throw new Error(r.message || 'OpenSubtitles gave no download link');
          return fetcher(r.link, {}).then(function (x) { if (x.status >= 400) throw new Error('HTTP ' + x.status); return x.text; });
        });
    },
    /** The title of a YouTube video (noembed: oEmbed with CORS). */
    youtubeTitle: function (fetcher, id) {
      return json(fetcher, 'https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)).then(function (r) {
        return { title: r.title || '', author: r.author_name || '' };
      });
    }
  };
  function osHeaders(key) { var h = { 'X-User-Agent': UA + ' v1', Accept: 'application/json' }; if (key) h['Api-Key'] = key; return h; }
  /** Language codes of OpenSubtitles from a language id (and its BCP 47 tag). */
  function osLang(id, bcp) { return id === 'pt' ? (String(bcp).toLowerCase() === 'pt-pt' ? 'pt-pt' : 'pt-br') : id === 'zh' ? 'zh-cn' : id; }

  return { parseTime: parseTime, parseLRC: parseLRC, parseSRT: parseSRT, fromPlain: fromPlain, align: align, cleanCue: cleanCue,
    ytId: ytId, imdbId: imdbId, splitTitle: splitTitle, tokenize: tokenize, lexIndex: lexIndex, spans: spans, Mixer: Mixer, levelFor: levelFor,
    sources: sources, osLang: osLang, hash: hash };
});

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

/* ==========================================================================
   37-pwa.js: the installable web app (see pg_export_pwa() in R).
     - registers the service worker when the page is served over http(s)
       with a manifest (the exported app folder), so it works offline
     - keeps the browser's install prompt for an "Install app" button
     - tells whether the app runs installed (standalone) and on iOS, where
       installing is "Share > Add to Home Screen"
   ========================================================================== */
PG.pwa = (function () {
  'use strict';
  var deferred = null, listeners = [], registration = null;
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) { /* ignore */ } }); }
  function standalone() {
    return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function ios() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function served() { return /^https?:$/.test(location.protocol) && !!document.querySelector('link[rel="manifest"]'); }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', function () { deferred = null; if (PG.usage) PG.usage.track('install', { how: 'prompt' }); emit(); });
  /** Register the service worker (standalone page only: the Shiny app needs its server anyway). */
  function register(mode) {
    if (mode !== 'html' || !served() || !('serviceWorker' in navigator)) return Promise.resolve(null);
    return navigator.serviceWorker.register('sw.js').then(function (r) { registration = r; emit(); return r; }, function (e) { console.warn('PolyglotR: service worker', e); return null; });
  }
  function canInstall() { return !!deferred; }
  function install() {
    if (!deferred) return Promise.resolve(false);
    var d = deferred; deferred = null;
    d.prompt();
    return (d.userChoice || Promise.resolve({})).then(function (c) { if (PG.usage) PG.usage.track('install', { how: 'button', outcome: c && c.outcome }); emit(); return c && c.outcome === 'accepted'; });
  }
  return { register: register, canInstall: canInstall, install: install, standalone: standalone, ios: ios, served: served,
    on: function (f) { listeners.push(f); }, registration: function () { return registration; } };
})();

/* ==========================================================================
   40-fx.js: icons, SVG charts, confetti, sound, motion helpers, toasts
   ========================================================================== */
PG.icons = (function () {
  'use strict';
  var S = function (body, vb) {
    return '<svg viewBox="' + (vb || '0 0 24 24') + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  };
  return {
    check: S('<path d="M4.5 12.5l5 5L19.5 7"/>'),
    x: S('<path d="M6 6l12 12M18 6L6 18"/>'),
    minus: S('<path d="M5 12h14"/>'),
    plus: S('<path d="M12 5v14M5 12h14"/>'),
    arrow: S('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    back: S('<path d="M19 12H5M11 18l-6-6 6-6"/>'),
    chevron: S('<path d="M6 9l6 6 6-6"/>'),
    sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: S('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
    sound: S('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
    mute: S('<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>'),
    download: S('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    upload: S('<path d="M12 21V9M7 14l5-5 5 5"/><path d="M5 3h14"/>'),
    play: S('<path d="M7 4.5v15l12-7.5z"/>'),
    redo: S('<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>'),
    flame: S('<path d="M12 22c4 0 7-2.7 7-7 0-3.5-2.2-5.6-3.6-7.3-.4 1.7-1.4 2.8-2.6 3.3.3-3.1-1-6-3.8-8-.2 3-1.6 4.7-3 6.4C4.6 11.2 5 13 5 15c0 4.3 3 7 7 7z"/>'),
    bolt: S('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
    target: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>'),
    compass: S('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
    mirror: S('<ellipse cx="12" cy="10" rx="6" ry="7.5"/><path d="M12 17.5V22M9 22h6"/><path d="M9.5 7.5l3-2M9.5 10.5l5-3.5"/>'),
    shield: S('<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.4-7.5 9.5-4.3-1.1-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
    mountain: S('<path d="M3 20l6.5-11 4 6.5 2.5-3.5L21 20z"/><path d="M9.5 9l1.8 2.9"/>'),
    hex: S('<path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z"/><path d="M12 7.5l4 2.3v4.4l-4 2.3-4-2.3V9.8z"/>'),
    dive: S('<path d="M2 15c2 0 2-1.5 4-1.5S8 15 10 15s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M2 19.5c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M12 3v7M9 7l3 3 3-3"/>'),
    crown: S('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>'),
    flag: S('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
    star: S('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
    lock: S('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>'),
    users: S('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M17 14.2c2.7.3 4.5 2.3 4.5 5.3"/>'),
    mic: S('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
    doc: S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
    info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
    grip: S('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>'),
    search: S('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
    trash: S('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    eye: S('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    timer: S('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>'),
    sparkle: S('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
    up: S('<path d="M12 19V5M6 11l6-6 6 6"/>'),
    down: S('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    equal: S('<path d="M5 9h14M5 15h14"/>'),
    logo: '<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="pgLogoG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#06B6D4"/><stop offset=".5" stop-color="#6366F1"/><stop offset="1" stop-color="#EC4899"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#pgLogoG)"/><path d="M7.5 8.5h11a3 3 0 0 1 3 3v4.2a3 3 0 0 1-3 3h-5.6l-4 3.3v-3.3H7.5a3 3 0 0 1-3-3v-4.2a3 3 0 0 1 3-3z" fill="#fff"/><path d="M23.6 13.2h.9a3 3 0 0 1 3 3v3.6a3 3 0 0 1-3 3h-.9v2.6l-3.3-2.6h-2.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><circle cx="9.6" cy="13.6" r="1.3" fill="#6366F1"/><circle cx="13" cy="13.6" r="1.3" fill="#6366F1"/><circle cx="16.4" cy="13.6" r="1.3" fill="#6366F1"/></svg>'
  };
})();

Object.assign(PG.icons, (function () {
  var S = function (body) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>'; };
  return {
    home: S('<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>'),
    path: S('<circle cx="6" cy="18.5" r="2.2"/><circle cx="18" cy="5.5" r="2.2"/><path d="M8.2 18.5h6.3a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7h6.3"/>'),
    book: S('<path d="M5 4.8A1.8 1.8 0 0 1 6.8 3H19v15H6.8A1.8 1.8 0 0 0 5 19.8z"/><path d="M5 19.8A1.8 1.8 0 0 0 6.8 21.6H19"/><path d="M9 7.5h6M9 11h4"/>'),
    cards: S('<rect x="3" y="7.5" width="13.5" height="12.5" rx="2.2"/><path d="M7 7.5V5.8A1.8 1.8 0 0 1 8.8 4h10.4A1.8 1.8 0 0 1 21 5.8v9.4a1.8 1.8 0 0 1-1.8 1.8h-2.7"/>'),
    chat: S('<path d="M4 5.5h16v10.5H10l-5.5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
    puzzle: S('<path d="M9 3.5h4.5v2.6a1.9 1.9 0 1 0 3.8 0V3.5h3.2v6.8h-2.6a1.9 1.9 0 1 0 0 3.8h2.6v6.4h-6.8v-2.6a1.9 1.9 0 1 0-3.8 0v2.6H3.5v-6.4h2.6a1.9 1.9 0 1 0 0-3.8H3.5V3.5z"/>'),
    wave: S('<path d="M3 12h1.5M7 8v8M11 4.5v15M15 8v8M19 10.5v3"/>'),
    ear: S('<path d="M6.5 9a5.5 5.5 0 1 1 11 0c0 3.8-3 4.6-3 7.6a2.9 2.9 0 0 1-5.8.4"/><path d="M9.5 9.2a2.5 2.5 0 0 1 5 0c0 1.7-1.7 1.9-1.7 3.6"/>'),
    quote: S('<path d="M5 7h5v5c0 3-1.8 5-4.2 5.5"/><path d="M14 7h5v5c0 3-1.8 5-4.2 5.5"/>'),
    pen: S('<path d="M4 20l1.2-4.6L16 4.6a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z"/><path d="M14.5 6.2l3.3 3.3"/>'),
    globe: S('<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6"/><path d="M12 3.2c2.5 2.4 3.9 5.4 3.9 8.8s-1.4 6.4-3.9 8.8c-2.5-2.4-3.9-5.4-3.9-8.8s1.4-6.4 3.9-8.8z"/>'),
    gear: S('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M4.2 7.5l2.3 1.3M17.5 15.2l2.3 1.3M4.2 16.5l2.3-1.3M17.5 8.8l2.3-1.3"/><circle cx="12" cy="12" r="7"/>'),
    logout: S('<path d="M14.5 4H18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3.5"/><path d="M10 16.5L5.5 12 10 7.5M5.5 12H16"/>'),
    turtle: S('<path d="M4 15.5c0-4.2 3.6-7.5 8-7.5s8 3.3 8 7.5z"/><path d="M6.5 15.5v2.5M17.5 15.5v2.5M20 15.5h1.8"/><circle cx="20.8" cy="11.2" r="1.6"/><path d="M9 9.5l3 6 3-6"/>'),
    record: S('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3.6" fill="currentColor"/>'),
    stop: S('<rect x="6.5" y="6.5" width="11" height="11" rx="2.2"/>'),
    pause: S('<path d="M8.5 5v14M15.5 5v14"/>'),
    trophy: S('<path d="M8 4h8v5.5a4 4 0 0 1-8 0z"/><path d="M8 6H5.2a3 3 0 0 0 3.1 4.2M16 6h2.8a3 3 0 0 1-3.1 4.2M12 13.5V17M8.5 20.5h7M9.5 17h5"/>'),
    gem: S('<path d="M6.5 4h11l3.5 5-9 11L3 9z"/><path d="M3 9h18M9.2 4L12 9l2.8-5M12 20L8.7 9M12 20l3.3-11"/>'),
    calendar: S('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    chart: S('<path d="M4.5 19.5v-6M10 19.5V5M15.5 19.5v-9M21 19.5v-4M3 20.5h19"/>'),
    bulb: S('<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.3h5c0-.9.4-1.7 1.1-2.3A6 6 0 0 0 12 3z"/>'),
    image: S('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M21 15.5l-5-4.5-8.5 8.5"/>'),
    translate: S('<path d="M3 5h9M7.5 3v2M5 5c.9 3.6 3.5 6.3 6.5 7.5M10 5c-.9 3.6-3.5 6.3-6.5 7.5"/><path d="M13 21l4-9 4 9M14.5 18h5"/>'),
    keyboard: S('<rect x="2.5" y="6" width="19" height="12" rx="2.2"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7.5 14h9"/>'),
    heart: S('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>'),
    school: S('<path d="M2.5 9.5L12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4.3c0 1.6 2.5 3.2 5.5 3.2s5.5-1.6 5.5-3.2v-4.3M21.5 9.5v5"/>'),
    skip: S('<path d="M5 5l9 7-9 7z"/><path d="M18 5v14"/>')
  };
})());

/* Unit, mission and objective icons (line drawings in the same style; no emoji anywhere in the interface). */
Object.assign(PG.icons, (function () {
  var S = function (body) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>'; };
  return {
    hand: S('<path d="M8 12.5V6.2a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V4.7a1.5 1.5 0 0 1 3 0v5.8"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v6"/><path d="M17 11.5V9.2a1.5 1.5 0 0 1 3 0v4.3a7.5 7.5 0 0 1-7.5 7.5h-.8a6 6 0 0 1-4.7-2.3l-3.1-4a1.6 1.6 0 0 1 2.4-2.1L8 14.3"/>'),
    hash: S('<path d="M9.5 3.5L7.5 20.5M16.5 3.5l-2 17M4.5 8.5h16M3.5 15.5h16"/>'),
    question: S('<circle cx="12" cy="12" r="9"/><path d="M9.3 9.3a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4.1"/><path d="M12 17.6v.1"/>'),
    apple: S('<path d="M12 7.6c-1.6-1.2-3.6-1.3-5-.5C4.6 8.4 4 11.7 5.2 15.1c1.1 3 3.3 5.4 5.2 5.4.7 0 1-.4 1.6-.4s.9.4 1.6.4c1.9 0 4.1-2.4 5.2-5.4 1.2-3.4.6-6.7-1.8-8-1.4-.8-3.4-.7-5 .5z"/><path d="M12 7.6c0-2 .8-3.6 2.6-4.6"/>'),
    clock: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>'),
    palette: S('<path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.8 2-1.8 0-.6-.3-1-.6-1.4-.3-.4-.6-.8-.6-1.4 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.2-4-7.6-9-7.6z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7.2" r="1.1"/><circle cx="14.5" cy="7.2" r="1.1"/><circle cx="17" cy="11" r="1.1"/>'),
    run: S('<circle cx="15" cy="4.6" r="1.9"/><path d="M5 12.5l2.8-3.6 4.7-.4 2.2 3.6 3.3 1.2"/><path d="M12.5 8.5l-2 5.5 3.6 2.6-1 4.9"/><path d="M10.5 14l-2.3 3.4H4.5"/>'),
    building: S('<path d="M3.5 20.5h17"/><path d="M5.5 20.5V5A1.5 1.5 0 0 1 7 3.5h6A1.5 1.5 0 0 1 14.5 5v15.5"/><path d="M14.5 9.5h3A1.5 1.5 0 0 1 19 11v9.5"/><path d="M8.5 7.5h3M8.5 11h3M8.5 14.5h3"/>'),
    car: S('<path d="M5 12l1.8-4.6A2 2 0 0 1 8.7 6h6.6a2 2 0 0 1 1.9 1.4L19 12"/><rect x="3.5" y="12" width="17" height="5" rx="1.5"/><path d="M6 17v2.5M18 17v2.5M7 14.5h.1M17 14.5h.1"/>'),
    pulse: S('<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/><path d="M3 12.5h5l1.5-2.5 2.5 5 1.5-2.5H21"/>'),
    cloudsun: S('<path d="M8 2.8V4M3.6 4.6l.9.9M2 9h1.3M12.4 4.6l-.9.9"/><path d="M5.2 11.6A3.5 3.5 0 1 1 11 7"/><path d="M17.5 20.5H8a3.8 3.8 0 1 1 .9-7.5 5 5 0 0 1 9.6 1.3 3.1 3.1 0 0 1-1 6.2z"/>'),
    briefcase: S('<rect x="3" y="7.5" width="18" height="12.5" rx="2"/><path d="M8.5 7.5v-2A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5v2"/><path d="M3 12.5h18M10.5 12.5v1.5h3v-1.5"/>'),
    bag: S('<path d="M5.5 7.5h13l-1 13h-11z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>'),
    music: S('<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
    smile: S('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.2a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5v.1M15 9.5v.1"/>'),
    leaf: S('<path d="M6 20c-1-8.5 4-15 14-15.5C20.3 14 14.5 19.5 6 20z"/><path d="M6 20c2.5-4.5 6-8 10-10.5"/>'),
    newspaper: S('<path d="M4.5 5h12v14a1.5 1.5 0 0 0 1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M16.5 9h3v10a1.5 1.5 0 0 1-1.5 1.5"/><path d="M7.5 8.5h6M7.5 12h6M7.5 15.5h4"/>'),
    laptop: S('<rect x="4.5" y="4.5" width="15" height="10.5" rx="1.5"/><path d="M2.5 19h19M6 15l-1.5 4M18 15l1.5 4"/>'),
    shirt: S('<path d="M8.5 3.5L4 6l-1.5 4.5 3 1.2 1-2.2v11h11v-11l1 2.2 3-1.2L20 6l-4.5-2.5c-.6 1.5-1.9 2.4-3.5 2.4s-2.9-.9-3.5-2.4z"/>'),
    alarm: S('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.3 1.6"/><path d="M3.8 5.2L6.6 3M20.2 5.2L17.4 3M7 19.5l-1.5 2M17 19.5l1.5 2"/>'),
    badge: S('<rect x="4.5" y="3.5" width="15" height="17" rx="2"/><circle cx="12" cy="10" r="2.6"/><path d="M8 16.5c.8-1.8 2.2-2.7 4-2.7s3.2.9 4 2.7"/><path d="M10 3.5v2h4v-2"/>'),
    plane: S('<path d="M21 12c0-.9-.8-1.5-1.7-1.5H14L9.5 3.5h-2l2.3 7H5.2L3.5 8H2l1 4-1 4h1.5l1.7-2.5h4.6l-2.3 7h2l4.5-7h5.3c.9 0 1.7-.6 1.7-1.5z"/>'),
    utensils: S('<path d="M7 3v7.5M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 10.5V21"/><path d="M17.5 21V3c-2.2 1.2-3.5 3.6-3.5 7v3.5h3.5"/>'),
    pill: S('<path d="M10.5 20.2a4.9 4.9 0 0 1-6.9-6.9l9.7-9.7a4.9 4.9 0 0 1 6.9 6.9z"/><path d="M8.5 8.5l7 7"/>'),
    broom: S('<path d="M20.5 3.5l-8 8"/><path d="M12.5 11.5l-2-2-4.5 2.5L3 21l9-3 2.5-4.5z"/><path d="M6.5 15.5l-1.5 4M9.5 16.8l-2 2.4"/>'),
    ball: S('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6a9 9 0 0 1 0 12.8M18.4 5.6a9 9 0 0 0 0 12.8"/>'),
    hourglass: S('<path d="M6.5 3h11M6.5 21h11"/><path d="M7.5 3c0 5 4.5 6 4.5 9s-4.5 4-4.5 9M16.5 3c0 5-4.5 6-4.5 9s4.5 4 4.5 9"/>'),
    clipboard: S('<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="M8.5 10l1.3 1.3L12 9M8.5 15l1.3 1.3L12 14M14 10.2h2M14 15.2h2"/>'),
    tv: S('<rect x="3" y="6.5" width="18" height="12.5" rx="2"/><path d="M8.5 2.5L12 6.5l3.5-4M8 22h8"/>'),
    sprout: S('<path d="M12 21v-9"/><path d="M12 12c0-4 2.5-6.5 7-6.5 0 4.5-2.8 6.5-7 6.5z"/><path d="M12 14.5c0-3.4-2.2-5.5-6.5-5.5 0 3.8 2.4 5.5 6.5 5.5z"/><path d="M7 21h10"/>'),
    wallet: S('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16.5" height="12" rx="2"/><path d="M20.5 12h-4a2 2 0 0 0 0 4h4"/>'),
    flask: S('<path d="M9.5 3h5M10.5 3v6.2L4.8 18.5A1.7 1.7 0 0 0 6.3 21h11.4a1.7 1.7 0 0 0 1.5-2.5L13.5 9.2V3"/><path d="M7.5 15h9"/>'),
    landmark: S('<path d="M3.5 9.5L12 4l8.5 5.5z"/><path d="M5.5 9.5v8M10 9.5v8M14 9.5v8M18.5 9.5v8"/><path d="M3 20.5h18M4 17.5h16"/>'),
    trend: S('<path d="M3 17.5l6-6 4 4 8-8"/><path d="M15 7.5h6v6"/>'),
    brush: S('<path d="M18.4 2.8a1.9 1.9 0 0 1 2.8 2.8L12 14.8 9.2 12z"/><path d="M9.2 12c-2.5 0-4.2 1.7-4.2 4.2 0 1.9-1 2.9-2.5 3.5 4.6 1.6 9.5.6 9.5-4.2"/>'),
    debate: S('<path d="M3.5 4.5h11V12h-6L5 15v-3H3.5z"/><path d="M14.5 8.5h6V16H19v3l-3.5-3H10v-4"/>'),
    scale: S('<path d="M12 3.5v17M7 20.5h10M4.5 6.5h15"/><path d="M4.5 6.5L2 12.5a2.7 2.7 0 0 0 5 0zM19.5 6.5L17 12.5a2.7 2.7 0 0 0 5 0z"/>'),
    lifebuoy: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"/>'),
    film: S('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4"/>'),
    burst: S('<path d="M12 2.5l2 4.5 4.6-1.9-1.6 4.7 4.5 2.2-4.5 2 1.6 4.7-4.6-1.9-2 4.7-2-4.7-4.6 1.9 1.6-4.7-4.5-2 4.5-2.2-1.6-4.7L10 7z"/>'),
    camera: S('<path d="M4 7.5h3.2L9 5h6l1.8 2.5H20a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5V9A1.5 1.5 0 0 1 4 7.5z"/><circle cx="12" cy="13.5" r="3.6"/>'),
    party: S('<path d="M4 20.5l4.5-12.5 8 8z"/><path d="M13.5 3.5c.5 1.5 0 3-1.5 3.5M20.5 10.5c-1.5-.5-3 0-3.5 1.5M16.5 4.5l.1.1M19.5 7.5l.1.1M9.5 4.5l.1.1"/>')
  };
})());

PG.fx = (function () {
  'use strict';
  var U = PG.util, h = U.h;
  var NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  // ----------------------------------------------------------- radar chart
  function radarPoints(values, cx, cy, r, max) {
    var n = values.length;
    return values.map(function (v, i) {
      var a = -Math.PI / 2 + (2 * Math.PI * i) / n, rr = r * U.clamp(v, 0, max) / max;
      return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
    });
  }
  function ptsStr(p) { return p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '); }

  /** radar({axes:[{label,color,icon}], series:[{values, color, fill, dashed, label, id}], size, max}) */
  function radar(o) {
    var size = o.size || 420, cx = size / 2, cy = size / 2, r = size * 0.36, max = o.max || 5, n = o.axes.length;
    var s = svgEl('svg', { viewBox: '0 0 ' + size + ' ' + size, class: 'pg-radar', role: 'img', 'aria-label': o.ariaLabel || 'Radar chart' });
    var defs = svgEl('defs');
    s.appendChild(defs);
    var step = o.step || (max > 5 ? max / 5 : 1);   // five rings: one per level band
    for (var lv = step; lv <= max + 1e-9; lv += step) {
      s.appendChild(svgEl('polygon', { points: ptsStr(radarPoints(o.axes.map(function () { return lv; }), cx, cy, r, max)), class: 'pg-radar-grid' + (lv === max ? ' outer' : '') }));
    }
    o.axes.forEach(function (ax, i) {
      var p = radarPoints(o.axes.map(function (_, k) { return k === i ? max : 0; }), cx, cy, r, max)[i];
      s.appendChild(svgEl('line', { x1: cx, y1: cy, x2: p[0], y2: p[1], class: 'pg-radar-axis' }));
      var ang = -Math.PI / 2 + (2 * Math.PI * i) / n, ca = Math.cos(ang), sa = Math.sin(ang);
      var lr = r + 16 + (Math.abs(sa) > 0.9 ? 8 : 0);
      var lp = [cx + lr * ca, cy + lr * sa];
      var t = svgEl('text', { x: lp[0], y: lp[1], class: 'pg-radar-label', 'text-anchor': Math.abs(ca) < 0.2 ? 'middle' : ca > 0 ? 'start' : 'end', 'dominant-baseline': 'middle' });
      t.textContent = ax.label;
      if (ax.color) t.style.fill = ax.color;
      s.appendChild(t);
    });
    var polys = {};
    (o.series || []).forEach(function (se, k) {
      var gid = 'pgRadarFill' + k + Math.random().toString(36).slice(2, 6);
      var g = svgEl('radialGradient', { id: gid, cx: '50%', cy: '50%', r: '60%' });
      g.appendChild(svgEl('stop', { offset: '0', 'stop-color': se.color, 'stop-opacity': se.fill === false ? 0 : 0.05 }));
      g.appendChild(svgEl('stop', { offset: '1', 'stop-color': se.color, 'stop-opacity': se.fill === false ? 0 : 0.32 }));
      defs.appendChild(g);
      var start = o.animate === false ? se.values : se.values.map(function () { return 0; });
      var poly = svgEl('polygon', { points: ptsStr(radarPoints(start, cx, cy, r, max)), class: 'pg-radar-series' + (se.dashed ? ' dashed' : ''), fill: 'url(#' + gid + ')', stroke: se.color });
      s.appendChild(poly);
      var dots = svgEl('g', { class: 'pg-radar-dots' });
      radarPoints(start, cx, cy, r, max).forEach(function (p) { dots.appendChild(svgEl('circle', { cx: p[0], cy: p[1], r: se.dashed ? 2.5 : 4, fill: se.color })); });
      s.appendChild(dots);
      polys[se.id || k] = { poly: poly, dots: dots, values: start.slice() };
    });
    function set(id, values) {
      var P = polys[id]; if (!P) return;
      var pts = radarPoints(values, cx, cy, r, max);
      P.poly.setAttribute('points', ptsStr(pts));
      Array.prototype.forEach.call(P.dots.children, function (c, i) { c.setAttribute('cx', pts[i][0]); c.setAttribute('cy', pts[i][1]); });
      P.values = values.slice();
    }
    function animateTo(id, values, ms, delay) {
      var P = polys[id]; if (!P) return;
      var from = P.values.slice(), t0 = null; ms = U.reducedMotion() ? 1 : (ms || 1100);
      setTimeout(function () {
        requestAnimationFrame(function step(ts) {
          if (!t0) t0 = ts;
          var t = Math.min(1, (ts - t0) / ms), e = 1 - Math.pow(1 - t, 4);
          set(id, from.map(function (v, i) { return U.lerp(v, values[i], e); }));
          if (t < 1) requestAnimationFrame(step);
        });
      }, delay || 0);
    }
    s.pgSet = set;
    s.pgAnimateTo = animateTo;
    s.pgPlay = function () { (o.series || []).forEach(function (se, k) { animateTo(se.id || k, se.values, 1200, 150 * k); }); };
    return s;
  }

  // ------------------------------------------------------------ score ring
  /** ring({value 0-100, size, stroke, color, color2, label, sub}) returns a wrapper element. */
  function ring(o) {
    var size = o.size || 120, sw = o.stroke || 10, r = (size - sw) / 2, c = 2 * Math.PI * r;
    var gid = 'pgRing' + Math.random().toString(36).slice(2, 8);
    var wrap = h('div.pg-ring', { style: { width: size + 'px', height: size + 'px' } });
    var s = svgEl('svg', { viewBox: '0 0 ' + size + ' ' + size });
    var defs = svgEl('defs'), g = svgEl('linearGradient', { id: gid, x1: '0', y1: '0', x2: '1', y2: '1' });
    g.appendChild(svgEl('stop', { offset: '0', 'stop-color': o.color || '#0071e3' }));
    g.appendChild(svgEl('stop', { offset: '1', 'stop-color': o.color2 || o.color || '#7c3aed' }));
    defs.appendChild(g); s.appendChild(defs);
    s.appendChild(svgEl('circle', { cx: size / 2, cy: size / 2, r: r, class: 'pg-ring-track', 'stroke-width': sw }));
    var arc = svgEl('circle', { cx: size / 2, cy: size / 2, r: r, class: 'pg-ring-arc', 'stroke-width': sw, stroke: 'url(#' + gid + ')',
      'stroke-dasharray': c.toFixed(2), 'stroke-dashoffset': c.toFixed(2), transform: 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')' });
    s.appendChild(arc);
    wrap.appendChild(s);
    var center = h('div.pg-ring-center', h('div.pg-ring-value', o.label !== undefined ? o.label : ''), o.sub ? h('div.pg-ring-sub', o.sub) : null);
    wrap.appendChild(center);
    wrap.pgPlay = function (delay) {
      var v = U.clamp(o.value || 0, 0, 100);
      setTimeout(function () { arc.style.strokeDashoffset = (c * (1 - v / 100)).toFixed(2); }, delay || 60);
      if (o.countUp !== false && typeof o.label === 'number') countUp(center.firstChild, o.label, 1200, o.fmt, delay);
    };
    if (o.autoplay !== false) requestAnimationFrame(function () { wrap.pgPlay(o.delay); });
    return wrap;
  }

  /** Horizontal mini bars: [{label, value 0..1, color, note}] */
  function bars(rows, opts) {
    opts = opts || {};
    return h('div.pg-bars', rows.map(function (r, i) {
      var fill = h('div.pg-bar-fill', { style: { background: r.color || 'var(--accent)', transitionDelay: (120 + i * 90) + 'ms' } });
      var el = h('div.pg-bar-row',
        h('div.pg-bar-label', r.label),
        h('div.pg-bar-track', fill),
        h('div.pg-bar-val', r.note !== undefined ? r.note : U.pct(r.value)));
      requestAnimationFrame(function () { requestAnimationFrame(function () { fill.style.width = (r.value === null ? 0 : U.clamp(r.value, 0, 1) * 100) + '%'; }); });
      if (r.value === null) el.classList.add('is-empty');
      return el;
    }));
  }

  // ---------------------------------------------------------------- motion
  function countUp(el, to, ms, fmt, delay) {
    if (!el) return;
    fmt = fmt || function (v) { return Math.round(v).toLocaleString(); };
    if (U.reducedMotion()) { el.textContent = fmt(to); return; }
    var from = 0, t0 = null; ms = ms || 1000;
    el.textContent = fmt(from);
    setTimeout(function () {
      requestAnimationFrame(function step(ts) {
        if (!t0) t0 = ts;
        var t = Math.min(1, (ts - t0) / ms);
        el.textContent = fmt(U.lerp(from, to, U.easeOutCubic(t)));
        if (t < 1) requestAnimationFrame(step);
      });
    }, delay || 0);
  }

  var io = null;
  function reveal(root) {
    var els = U.$$('.pg-reveal:not(.is-in)', root);
    if (!('IntersectionObserver' in window) || U.reducedMotion()) { els.forEach(function (e) { e.classList.add('is-in'); }); return; }
    if (!io) io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          if (en.target.pgOnReveal) { en.target.pgOnReveal(); en.target.pgOnReveal = null; }
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  function tilt(el, strength) {
    if (U.reducedMotion() || !window.matchMedia('(hover: hover)').matches) return el;
    strength = strength || 8;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--rx', ((0.5 - y) * strength).toFixed(2) + 'deg');
      el.style.setProperty('--ry', ((x - 0.5) * strength).toFixed(2) + 'deg');
      el.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    });
    el.addEventListener('pointerleave', function () { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
    return el;
  }

  function magnetic(el) {
    if (U.reducedMotion() || !window.matchMedia('(hover: hover)').matches) return el;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.12).toFixed(1) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.18).toFixed(1) + 'px)';
    });
    el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    return el;
  }

  // -------------------------------------------------------------- confetti
  var cv = null, parts = [], running = false;
  function confetti(opts) {
    if (U.reducedMotion()) return;
    opts = opts || {};
    if (!cv) {
      cv = h('canvas.pg-confetti', { 'aria-hidden': 'true' });
      document.body.appendChild(cv);
    }
    var lite = PG.perf && PG.perf.lite(), dpr = lite ? 1 : Math.min(2, window.devicePixelRatio || 1);
    cv.width = window.innerWidth * dpr; cv.height = window.innerHeight * dpr; cv.pgDpr = dpr;
    var colors = opts.colors || ['#2563EB', '#A855F7', '#F97316', '#10B981', '#F59E0B', '#EC4899', '#0EA5E9'];
    var n = Math.round((opts.count || 160) * (lite ? 0.35 : 1)), ox = (opts.x === undefined ? 0.5 : opts.x) * window.innerWidth, oy = (opts.y === undefined ? 0.35 : opts.y) * window.innerHeight;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * (opts.power || 9);
      parts.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, g: 0.22 + Math.random() * 0.1, w: 5 + Math.random() * 7, hgt: 3 + Math.random() * 6,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35, c: colors[i % colors.length], life: 0, max: 110 + Math.random() * 70, shape: Math.random() < 0.3 ? 1 : 0 });
    }
    if (!running) { running = true; requestAnimationFrame(tick); if (PG.perf) PG.perf.sample('confetti', 1500).then(PG.perf.tune); }
  }
  function tick() {
    var ctx = cv.getContext('2d'), dpr = cv.pgDpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter(function (p) { return p.life < p.max && p.y < window.innerHeight + 40; });
    parts.forEach(function (p) {
      p.life++; p.vx *= 0.985; p.vy = p.vy * 0.985 + p.g; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
      ctx.fillStyle = p.c;
      if (p.shape) { ctx.beginPath(); ctx.arc(0, 0, p.hgt / 1.5, 0, Math.PI * 2); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.hgt / 2, p.w, p.hgt * Math.abs(Math.cos(p.r * 2)) + 1);
      ctx.restore();
    });
    if (parts.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, cv.width, cv.height); }
  }

  // ----------------------------------------------------------------- sound
  var actx = null;
  var sound = {
    // effects play unless the learner switched them off (Settings > Audio) or muted everything (nav button)
    on: function () { return U.store.get('fxSound', true) !== false; },
    enabled: function () { return this.on() && !(PG.speech && PG.speech.isMuted()); },
    set: function (v) { U.store.set('fxSound', !!v); if (this.enabled()) this.play('click'); return this.on(); },
    play: function (kind) {
      if (!this.enabled()) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        var seqs = {
          click: [[880, 0.04, 0.05]],
          select: [[660, 0.05, 0.05]],
          correct: [[660, 0.09, 0.09], [990, 0.16, 0.09]],
          partial: [[600, 0.1, 0.08], [700, 0.14, 0.07]],
          wrong: [[240, 0.14, 0.1], [190, 0.22, 0.1]],
          streak: [[784, 0.07, 0.07], [988, 0.07, 0.07], [1318, 0.2, 0.07]],
          levelup: [[523, 0.1, 0.08], [659, 0.1, 0.08], [784, 0.1, 0.08], [1046, 0.35, 0.09]]
        }[kind] || [[600, 0.05, 0.05]];
        var t = actx.currentTime;
        seqs.forEach(function (n) {
          var o = actx.createOscillator(), g = actx.createGain();
          o.type = kind === 'wrong' ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(n[0], t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(n[2], t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t + n[1]);
          o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + n[1] + 0.02);
          t += n[1] * 0.75;
        });
      } catch (e) { /* audio unavailable */ }
    }
  };
  function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) { /* ignore */ } }

  // ------------------------------------------------------------ activity heatmap
  /** heatmap({values: {'YYYY-MM-DD': xp}, end: 'YYYY-MM-DD', weeks: 18, goal, label(key, v)}) -> SVG (GitHub-style calendar) */
  function heatmap(o) {
    var weeks = o.weeks || 18, cell = 13, gap = 3, top = 16, left = 22, E = PG.engine;
    var end = o.end, endDow = (new Date(end + 'T12:00:00').getDay() + 6) % 7;     // Monday = 0
    var start = E.addDays(end, -(weeks - 1) * 7 - endDow);
    var W = left + weeks * (cell + gap), H = top + 7 * (cell + gap);
    var s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'pg-heat-svg', role: 'img', 'aria-label': o.aria || 'Activity' });
    var max = Math.max(o.goal || 20, 1), lastMonth = '';
    for (var w = 0; w < weeks; w++) for (var d = 0; d < 7; d++) {
      var key = E.addDays(start, w * 7 + d);
      if (key > end) continue;
      var v = o.values[key] || 0, lvl = v <= 0 ? 0 : v < max * 0.5 ? 1 : v < max ? 2 : v < max * 2 ? 3 : 4;
      var r = svgEl('rect', { x: left + w * (cell + gap), y: top + d * (cell + gap), width: cell, height: cell, rx: 3, class: 'pg-heat-c is-' + lvl + (key === end ? ' is-today' : '') });
      var tt = svgEl('title'); tt.textContent = o.label ? o.label(key, v) : key + ': ' + v; r.appendChild(tt);
      s.appendChild(r);
      if (d === 0) {
        var m = key.slice(0, 7);
        if (m !== lastMonth && w < weeks - 1) {
          lastMonth = m;
          var lt = svgEl('text', { x: left + w * (cell + gap), y: 10, class: 'pg-heat-m' });
          lt.textContent = new Date(key + 'T12:00:00').toLocaleDateString(PG.i18n.locale(), { month: 'short' });
          s.appendChild(lt);
        }
      }
    }
    (o.dayLabels || []).forEach(function (t, i) {
      if (i % 2) return;
      var dl = svgEl('text', { x: 0, y: top + i * (cell + gap) + cell - 2, class: 'pg-heat-m' }); dl.textContent = t; s.appendChild(dl);
    });
    return s;
  }

  // --------------------------------------------------------------- bar chart
  /** barChart({values: [{label, value, sub, today}], goal, height}) -> SVG with a dashed goal line */
  function barChart(o) {
    var n = o.values.length, bw = 22, gap = 10, H = o.height || 150, top = 14, bottom = 22, W = n * (bw + gap) + 30;
    var max = Math.max(o.goal || 0, 1, Math.max.apply(null, o.values.map(function (v) { return v.value; }))) * 1.1;
    var s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-bars-svg', role: 'img', 'aria-label': o.aria || '' });
    var y = function (v) { return top + (H - top - bottom) * (1 - v / max); };
    o.values.forEach(function (v, i) {
      var x = 6 + i * (bw + gap), hgt = Math.max(2, H - bottom - y(v.value));
      var r = svgEl('rect', { x: x, y: H - bottom - hgt, width: bw, height: hgt, rx: 5, class: 'pg-bar' + (o.goal && v.value >= o.goal ? ' is-goal' : '') + (v.today ? ' is-today' : '') });
      r.style.setProperty('--d', (i * 35) + 'ms');
      var tt = svgEl('title'); tt.textContent = v.title || (v.label + ': ' + v.value); r.appendChild(tt);
      s.appendChild(r);
      var lab = svgEl('text', { x: x + bw / 2, y: H - 6, class: 'pg-bar-lab', 'text-anchor': 'middle' }); lab.textContent = v.label; s.appendChild(lab);
    });
    if (o.goal) {
      s.appendChild(svgEl('line', { x1: 0, x2: W - 24, y1: y(o.goal), y2: y(o.goal), class: 'pg-bar-goal' }));
      var gl = svgEl('text', { x: W - 2, y: y(o.goal) + 4, class: 'pg-bar-goal-lab', 'text-anchor': 'end' }); gl.textContent = o.goal; s.appendChild(gl);
    }
    return s;
  }

  // -------------------------------------------------------------- line chart
  /** lineChart({series: [{label, color, points: [{x: ms, y}]}], yMax: 10, bands: [2,4,6,8], xLabel(ms)}) */
  function lineChart(o) {
    var W = o.width || 560, H = o.height || 220, L = 30, R = 12, T = 12, B = 26, yMax = o.yMax || 10;
    var xs = []; o.series.forEach(function (se) { se.points.forEach(function (p) { xs.push(p.x); }); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs); if (x1 === x0) { x0 -= 864e5; x1 += 864e5; }
    var X = function (v) { return L + (W - L - R) * (v - x0) / (x1 - x0); }, Y = function (v) { return T + (H - T - B) * (1 - v / yMax); };
    var s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-line-svg', role: 'img', 'aria-label': o.aria || '' });
    (o.bands || [0, 2, 4, 6, 8, 10]).forEach(function (b) {
      s.appendChild(svgEl('line', { x1: L, x2: W - R, y1: Y(b), y2: Y(b), class: 'pg-line-grid' }));
      var tl = svgEl('text', { x: L - 6, y: Y(b) + 4, class: 'pg-line-tick', 'text-anchor': 'end' }); tl.textContent = b; s.appendChild(tl);
    });
    (o.bandLabels || []).forEach(function (bl) {
      var tx = svgEl('text', { x: W - R - 2, y: Y(bl.y) - 4, class: 'pg-line-band', 'text-anchor': 'end' }); tx.textContent = bl.label; s.appendChild(tx);
    });
    var seen = {};
    o.series.forEach(function (se) {
      se.points.forEach(function (p) {
        var k = Math.round(X(p.x));
        if (!seen[k]) { seen[k] = 1; var tl = svgEl('text', { x: X(p.x), y: H - 8, class: 'pg-line-tick', 'text-anchor': 'middle' }); tl.textContent = o.xLabel ? o.xLabel(p.x) : ''; s.appendChild(tl); }
      });
    });
    o.series.forEach(function (se, k) {
      var pts = se.points.slice().sort(function (a, b) { return a.x - b.x; });
      if (pts.length > 1) s.appendChild(svgEl('polyline', { points: pts.map(function (p) { return X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1); }).join(' '),
        class: 'pg-line' + (se.main ? ' is-main' : ''), stroke: se.color, style: 'animation-delay:' + (k * 80) + 'ms' }));
      pts.forEach(function (p) {
        var c = svgEl('circle', { cx: X(p.x), cy: Y(p.y), r: se.main ? 4.5 : 3, fill: se.color, class: 'pg-line-dot' });
        var tt = svgEl('title'); tt.textContent = se.label + ': ' + p.y; c.appendChild(tt); s.appendChild(c);
      });
    });
    return s;
  }

  // ------------------------------------------------------------- tone contour
  // Chao tone letters on a 1-5 pitch scale: T1 55, T2 35, T3 214, T4 51; T0 is a short neutral dot.
  var TONE_PATH = { 1: [[0, 5], [1, 5]], 2: [[0, 3], [1, 5]], 3: [[0, 2], [0.45, 1], [1, 4]], 4: [[0, 5], [1, 1]] };
  function toneContour(tone, size) {
    size = size || 44;
    var pad = 6, w = size, h = size, s = svgEl('svg', { viewBox: '0 0 ' + w + ' ' + h, class: 'pg-tone-svg', 'aria-hidden': 'true' });
    for (var lv = 1; lv <= 5; lv++) s.appendChild(svgEl('line', { x1: pad, x2: w - pad, y1: h - pad - (lv - 1) * (h - 2 * pad) / 4, y2: h - pad - (lv - 1) * (h - 2 * pad) / 4, class: 'pg-tone-grid' }));
    var P = function (p) { return [pad + p[0] * (w - 2 * pad), h - pad - (p[1] - 1) * (h - 2 * pad) / 4]; };
    if (!TONE_PATH[tone]) { var c = P([0.5, 2.2]); s.appendChild(svgEl('circle', { cx: c[0], cy: c[1], r: 3.2, class: 'pg-tone-dot' })); return s; }
    var pts = TONE_PATH[tone].map(P);
    s.appendChild(svgEl('polyline', { points: pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '), class: 'pg-tone-line' }));
    return s;
  }

  // --------------------------------------------------------------- sparkline
  function sparkline(values, o) {
    o = o || {};
    var W = o.width || 90, H = o.height || 24, max = Math.max.apply(null, values.concat([1]));
    var s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-spark', 'aria-hidden': 'true' });
    var pts = values.map(function (v, i) { return [(i / Math.max(1, values.length - 1)) * (W - 2) + 1, H - 2 - (H - 4) * v / max]; });
    s.appendChild(svgEl('polyline', { points: pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '), class: 'pg-spark-line' }));
    return s;
  }

  /** Segmented bar: [{value, color, label}] -> element */
  function stack(parts) {
    var total = parts.reduce(function (a, p) { return a + p.value; }, 0) || 1;
    return h('div.pg-stackbar', parts.map(function (p) {
      return h('i', { style: { width: (100 * p.value / total) + '%', background: p.color }, title: p.label + ': ' + p.value });
    }));
  }

  return { radar: radar, radarPoints: radarPoints, ring: ring, bars: bars, countUp: countUp, reveal: reveal,
    heatmap: heatmap, barChart: barChart, lineChart: lineChart, toneContour: toneContour, sparkline: sparkline, stack: stack,
    tilt: tilt, magnetic: magnetic, confetti: confetti, sound: sound, haptic: haptic, svgEl: svgEl };
})();

PG.ui = (function () {
  'use strict';
  var U = PG.util, h = U.h;
  var host = null;
  function toastHost() {
    if (!host || !document.body.contains(host)) { host = h('div.pg-toasts', { 'aria-live': 'polite' }); document.body.appendChild(host); }
    return host;
  }
  function toast(msg, kind, ms) {
    var t = h('div.pg-toast' + (kind ? '.is-' + kind : ''), { role: 'status' },
      kind === 'good' ? U.svg(PG.icons.check) : kind === 'bad' ? U.svg(PG.icons.info) : kind === 'fire' ? U.svg(PG.icons.flame) : U.svg(PG.icons.sparkle),
      h('span', msg));
    toastHost().appendChild(t);
    requestAnimationFrame(function () { t.classList.add('is-in'); });
    setTimeout(function () { t.classList.remove('is-in'); setTimeout(function () { t.remove(); }, 400); }, ms || 2600);
  }
  function modal(content, opts) {
    opts = opts || {};
    var close = function () { ov.classList.remove('is-in'); document.removeEventListener('keydown', onKey); setTimeout(function () { ov.remove(); }, 350); if (opts.onClose) opts.onClose(); };
    var onKey = function (e) { if (e.key === 'Escape' && opts.dismissable !== false) close(); };
    var card = h('div.pg-modal-card' + (opts.wide ? '.is-wide' : ''), { role: 'dialog', 'aria-modal': 'true' }, content);
    var ov = h('div.pg-modal', { onclick: function (e) { if (e.target === ov && opts.dismissable !== false) close(); } }, card);
    (opts.root || document.querySelector('#polyglotr') || document.body).appendChild(ov);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(function () { ov.classList.add('is-in'); });
    return { close: close, el: card };
  }
  return { toast: toast, modal: modal };
})();

/* ==========================================================================
   45-speech.js: listening and speaking with the browser's own speech engines.
     speak(text, lang, opts)   text-to-speech with the best installed voice for the language
                               opts: {explicit} the learner pressed a speaker button (plays even when muted),
                                     {slow} the turtle button, {rate} an exact rate
     speakSyllables(text, lang) one syllable at a time (Chinese tone drills)
     listen(lang)              speech recognition (Chrome/Edge/Safari; Chrome needs a network)
     record()                  record yourself and play it back (works offline)
     muted / speed             the nav mute button silences automatic speech and sound effects;
                               speed (1, 0.75, 0.5) is kept per language (Chinese starts slower)
   Everything degrades gracefully: without a voice for a language, audio-only
   exercises are left out; without recognition, speaking falls back to
   "record, listen and compare".
   ========================================================================== */
PG.speech = (function () {
  'use strict';
  var synth = window.speechSynthesis || null, voices = [], loaded = false, waiters = [];
  var BCP = { en: 'en-US', pt: 'pt-BR', zh: 'zh-CN', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN', ar: 'ar-SA', de: 'de-DE', ru: 'ru-RU', he: 'he-IL' };
  var SPEEDS = [1, 0.75, 0.5];
  var DEFAULT_SPEED = { zh: 0.75 };        // tones are easier to hear a little slower
  var prefs = {};          // lang -> voiceURI chosen in settings
  var speeds = {};         // lang -> 1 | 0.75 | 0.5
  var listeners = [];
  var gen = 0;             // bumped by stop(): cancels syllable-by-syllable playback

  function loadVoices() {
    if (!synth) { loaded = true; return; }
    var v = synth.getVoices();
    if (v && v.length) { voices = v; loaded = true; waiters.splice(0).forEach(function (f) { f(); }); }
  }
  if (synth) {
    loadVoices();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices);
    else synth.onvoiceschanged = loadVoices;
  }
  /** Resolves when the voice list is known (or after a short wait: some browsers never announce it). */
  function ready() {
    return new Promise(function (res) {
      if (loaded || !synth) return res();
      waiters.push(res);
      setTimeout(function () { loadVoices(); loaded = true; res(); }, 1200);
    });
  }
  function code(lang) { return (PG.app && PG.app.state.content && PG.app.state.content.lang[lang] && PG.app.state.content.lang[lang].bcp47) || BCP[lang] || lang; }
  function norm(l) { return String(l || '').toLowerCase().replace('_', '-'); }
  /**
   * Voice quality score (higher is better): the exact regional variant, then the natural / neural /
   * premium / enhanced voices that modern systems ship, then well-known good voices, then offline ones.
   * Novelty and whisper voices are pushed down.
   */
  function voiceScore(v, bcp) {
    var name = String(v.name || ''), s = 0;
    if (norm(v.lang) === bcp) s += 8;
    if (/natural|neural|premium|wavenet|studio|journey/i.test(name)) s += 8;
    else if (/enhanced|online|siri/i.test(name)) s += 6;
    if (/^google|microsoft .*(online)|siri/i.test(name)) s += 3;
    if (/espeak|mbrola|festival|pico|flite|\bdesktop\b/i.test(name)) s -= 6;
    if (/xiaoxiao|yunxi|tingting|meijia|lili|yaoyao|huihui|francisca|luciana|thiago|ava|samantha|jenny|aria|guy/i.test(name)) s += 2;
    if (v.localService) s += 1;
    if (/compact|whisper|novelty|bad news|bells|boing|bubbles|cellos|jester|organ|trinoids|zarvox|albert|fred|junior|ralph|kathy|superstar|wobble/i.test(name)) s -= 12;
    return s;
  }
  function voicesFor(lang) {
    var bcp = norm(code(lang)), base = bcp.split('-')[0];
    var list = voices.filter(function (v) { return norm(v.lang).split('-')[0] === base; });
    if (base === 'zh') list = list.filter(function (v) { return !/hk|yue|tw|canton/i.test(v.lang + v.name) || list.length === 1; });
    return list.map(function (v, i) { return { v: v, s: voiceScore(v, bcp), i: i }; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return x.v; });
  }
  function voiceFor(lang) {
    var list = voicesFor(lang);
    if (prefs[lang]) { var v = list.filter(function (x) { return x.voiceURI === prefs[lang]; })[0]; if (v) return v; }
    return list[0] || null;
  }
  /** How natural a device voice is likely to sound: natural (neural) | enhanced | standard | basic. */
  function voiceTier(v) {
    if (!v) return 'none';
    var n = String(v.name || '');
    if (/natural|neural|premium|wavenet|studio|journey/i.test(n)) return 'natural';
    if (/enhanced|siri|online|^google/i.test(n)) return 'enhanced';
    if (/espeak|mbrola|festival|pico|flite|compact/i.test(n)) return 'basic';
    return 'standard';
  }
  function canSpeak(lang) { return natural.has(lang) || (!!synth && !!voiceFor(lang)); }

  // ------------------------------------------------- natural voice service
  /**
   * A neural voice from a speech service (any OpenAI-compatible /v1/audio/speech endpoint, e.g. Kokoro-FastAPI
   * or dev/tts_server.py): set in Settings (URL, key, on) or provided by the Shiny server (POLYGLOTR_TTS_URL).
   * Audio is cached; a failure falls back to the device voice for a minute.
   */
  var natural = (function () {
    var cache = {}, order = [], failedAt = 0, audio = null;
    function conf() { return PG.util.store.get('naturalVoice', { on: false, url: '', key: '', voices: {} }); }
    function server() { var T = PG.app && PG.app.state.transport; return T && T.mode === 'shiny' && T.features && [].concat(T.features.tts || []); }
    var DEFAULT = { en: 'af_heart', pt: 'pf_dora', es: 'ef_dora', fr: 'ff_siwis', hi: 'hf_alpha', zh: 'zf_xiaoxiao' };
    function has(lang) {
      if (Date.now() - failedAt < 60000) return false;
      var c = conf(), sv = server();
      if (c.off) return false;
      if (sv && sv.length) return sv.indexOf(lang) >= 0;
      return !!(c.on && c.url && ((c.voices || {})[lang] || DEFAULT[lang]));
    }
    function fetchAudio(text, lang, speed) {
      var k = lang + '|' + speed + '|' + text;
      if (cache[k]) return Promise.resolve(cache[k]);
      var T = PG.app && PG.app.state.transport, sv = server(), p;
      if (sv && sv.length) p = T.tts(text, lang, speed).then(function (r) { return 'data:' + (r.mime || 'audio/mpeg') + ';base64,' + r.b64; });
      else {
        var c = conf(), hd = { 'Content-Type': 'application/json' };
        if (c.key) hd.Authorization = 'Bearer ' + c.key;
        p = window.fetch(String(c.url).replace(/\/+$/, '') + '/audio/speech', { method: 'POST', headers: hd,
          body: JSON.stringify({ model: c.model || 'kokoro', input: text, voice: (c.voices || {})[lang] || DEFAULT[lang], response_format: 'mp3', speed: speed, lang_code: lang }) })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function (b) { return URL.createObjectURL(b); });
      }
      return p.then(function (url) { cache[k] = url; order.push(k); if (order.length > 200) { var o = order.shift(); if (/^blob:/.test(cache[o])) URL.revokeObjectURL(cache[o]); delete cache[o]; } return url; });
    }
    function play(text, lang, speed) {
      return fetchAudio(text, lang, speed).then(function (url) {
        return new Promise(function (res) {
          stopAudio();
          audio = new Audio(url); var a = audio, done = false, fin = function (ok) { if (!done) { done = true; if (audio === a) audio = null; res(ok); } };
          a.onended = function () { fin(true); }; a.onerror = function () { fin(false); };
          a.play().catch(function () { fin(false); });
        });
      }, function (e) { failedAt = Date.now(); throw e; });
    }
    function stopAudio() { if (audio) { try { audio.pause(); } catch (e) { /* gone */ } audio = null; } }
    function test(c) {
      var hd = { 'Content-Type': 'application/json' }; if (c.key) hd.Authorization = 'Bearer ' + c.key;
      return window.fetch(String(c.url).replace(/\/+$/, '') + '/audio/speech', { method: 'POST', headers: hd,
        body: JSON.stringify({ model: c.model || 'kokoro', input: 'Hello!', voice: (c.voices || {}).en || DEFAULT.en, response_format: 'mp3', lang_code: 'en' }) })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function (b) { return b.size; });
    }
    return { has: has, play: play, stop: stopAudio, conf: conf, server: server, test: test, DEFAULT: DEFAULT, reset: function () { failedAt = 0; } };
  })();

  /** Text as it should be read: no gaps or alternatives, a full stop after a lone word so voices end it naturally. */
  function speakable(text, lang) {
    var s = String(text || '').replace(/_{2,}/g, lang === 'zh' ? '，' : ', ').replace(/\s*\|\s*/g, lang === 'zh' ? '，' : ', ').replace(/\s+/g, ' ').trim();
    if (s && !/[.!?。！？…:;؟]$/.test(s) && s.split(' ').length <= 4) s += lang === 'zh' ? '。' : lang === 'ar' ? '.' : lang === 'hi' ? '।' : '.';
    return s;
  }
  /** Long text in sentences (some engines stop after about 15 seconds of one utterance). */
  function chunks(s) {
    if (s.length <= 180) return [s];
    var parts = s.match(/[^.!?。！？؟।]+[.!?。！？؟।]*\s*/g) || [s], out = [], cur = '';
    parts.forEach(function (p) { if ((cur + p).length > 180 && cur) { out.push(cur.trim()); cur = p; } else cur += p; });
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  // ------------------------------------------------------------ mute and speed
  function isMuted() { return !!PG.util.store.get('muted', false); }
  function setMuted(v) {
    PG.util.store.set('muted', !!v);
    if (v) stop();
    listeners.forEach(function (f) { f('muted', !!v); });
    return !!v;
  }
  function speedFor(lang) { var v = +speeds[lang]; return SPEEDS.indexOf(v) >= 0 ? v : (DEFAULT_SPEED[lang] || 1); }
  function setSpeed(lang, v) { speeds[lang] = +v; listeners.forEach(function (f) { f('speed', { lang: lang, speed: +v }); }); return +v; }
  function nextSpeed(lang) { var i = SPEEDS.indexOf(speedFor(lang)); return setSpeed(lang, SPEEDS[(i + 1) % SPEEDS.length]); }
  function on(f) { listeners.push(f); }
  function rateFor(lang, opts) {
    var r = opts.rate ? +opts.rate : speedFor(lang);
    return opts.slow ? Math.max(0.4, Math.round(r * 0.7 * 100) / 100) : r;
  }

  var current = null;
  function speak(text, lang, opts) {
    opts = opts || {};
    if (!text) return Promise.resolve(false);
    // muted: only what the learner explicitly asked to hear is spoken
    if (isMuted() && !opts.explicit) return Promise.resolve(false);
    var clean = opts.raw ? String(text) : speakable(text, lang);      // raw: syllable drills say just the syllable
    if (natural.has(lang) && !opts.device) {
      if (!opts.queue) { natural.stop(); if (synth) try { synth.cancel(); } catch (e) { /* ignore */ } }
      return natural.play(clean, lang, rateFor(lang, opts)).catch(function () { return speakDevice(clean, lang, opts); });
    }
    var parts = chunks(clean);
    if (parts.length === 1) return speakDevice(clean, lang, opts);
    var my = ++gen;
    return parts.reduce(function (p, part, i) { return p.then(function (ok) { return my !== gen ? false : speakDevice(part, lang, Object.assign({}, opts, { queue: i > 0 })); }); }, Promise.resolve(true));
  }
  function speakDevice(text, lang, opts) {
    return new Promise(function (res) {
      if (!synth || !text) return res(false);
      if (!opts.queue) try { synth.cancel(); } catch (e) { /* ignore */ }
      var u = new SpeechSynthesisUtterance(String(text));
      var v = voiceFor(lang);
      u.lang = v ? v.lang : code(lang);
      if (v) u.voice = v;
      u.rate = rateFor(lang, opts);
      if (opts.pitch) u.pitch = opts.pitch;
      var done = false, finish = function (ok) { if (!done) { done = true; current = null; res(ok); } };
      u.onend = function () { finish(true); }; u.onerror = function () { finish(false); };
      current = u;
      synth.speak(u);
      setTimeout(function () { finish(true); }, (2000 + String(text).length * 250) / Math.min(1, u.rate));
    });
  }
  /** Chinese: the syllables (characters) of a word one at a time, with a pause, so each tone can be heard. */
  function syllables(text, lang) {
    var s = String(text || '');
    if (lang === 'zh') return Array.from(s).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); });
    return s.split(/[\s\-\u00b7]+/).filter(Boolean);
  }
  function speakSyllables(text, lang, opts) {
    opts = opts || {};
    var parts = syllables(text, lang), my = ++gen, i = 0;
    return new Promise(function (res) {
      (function next() {
        if (my !== gen || i >= parts.length) return res(i >= parts.length);
        speak(parts[i++], lang, Object.assign({}, opts, { queue: i > 1, raw: true })).then(function (ok) {
          if (!ok && isMuted() && !opts.explicit) return res(false);
          setTimeout(next, opts.gap || 380);
        });
      })();
    });
  }
  function stop() { gen++; natural.stop(); if (synth) try { synth.cancel(); } catch (e) { /* ignore */ } }
  // ------------------------------------------------------------ recognition
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  function canListen() { return !!SR; }
  /** Resolves {text, alternatives} or rejects with an Error whose .code is the recognition error. */
  function listen(lang, opts) {
    opts = opts || {};
    return new Promise(function (res, rej) {
      if (!SR) { var e0 = new Error('unsupported'); e0.code = 'unsupported'; return rej(e0); }
      var r = new SR(); r.lang = code(lang); r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
      var got = false;
      r.onresult = function (ev) {
        got = true;
        var alts = []; for (var i = 0; i < ev.results[0].length; i++) alts.push(ev.results[0][i].transcript);
        res({ text: alts[0] || '', alternatives: alts });
      };
      r.onerror = function (ev) { var e = new Error(ev.error || 'error'); e.code = ev.error || 'error'; rej(e); };
      r.onend = function () { if (!got) { var e = new Error('no-speech'); e.code = 'no-speech'; rej(e); } };
      try { r.start(); } catch (e) { e.code = 'busy'; rej(e); }
      if (opts.onStart) opts.onStart(function () { try { r.stop(); } catch (e) { /* ignore */ } });
    });
  }
  /** Best match among the recogniser's alternatives (0-100). */
  function match(result, target) {
    return (result.alternatives || [result.text]).reduce(function (best, a) { return Math.max(best, PG.engine.pronScore(a, target)); }, 0);
  }

  // --------------------------------------------------------------- recording
  function canRecord() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
  /** Start recording; resolves a handle with stop() -> Promise<url>. */
  function record() {
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var chunks = [], rec = new MediaRecorder(stream);
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.start();
      return {
        stop: function () {
          return new Promise(function (res) {
            rec.onstop = function () {
              stream.getTracks().forEach(function (tk) { tk.stop(); });
              res(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })));
            };
            rec.stop();
          });
        }
      };
    });
  }

  /** configure({voices: {lang: voiceURI}, speed: {lang: 1|0.75|0.5}}) from the learner's settings. */
  function configure(o) { if (o.voices) prefs = o.voices; if (o.speed) speeds = o.speed; }
  return { natural: natural, voiceTier: voiceTier, speakable: speakable, chunks: chunks, ready: ready, voicesFor: voicesFor, voiceFor: voiceFor, voiceScore: voiceScore, canSpeak: canSpeak, speak: speak, stop: stop,
    speakSyllables: speakSyllables, syllables: syllables, SPEEDS: SPEEDS, speedFor: speedFor, setSpeed: setSpeed, nextSpeed: nextSpeed, rateFor: rateFor,
    isMuted: isMuted, setMuted: setMuted, on: on,
    canListen: canListen, listen: listen, match: match, canRecord: canRecord, record: record, configure: configure, code: code };
})();

/* ==========================================================================
   46-tones.js: Mandarin pronunciation with tones.
     1. Pinyin space: what the recogniser heard (characters) and the target are
        both turned into syllables (character -> pinyin table generated from
        pypinyin, plus the curated pinyin of every word and sentence), aligned,
        and scored on segments (initial + final) and tones separately.
     2. Pitch: a recording is turned into an F0 contour (YIN), cut into
        syllables and each syllable's contour is classified as tone 1-4 by
        comparing its shape and height with the four tone templates, relative to
        the learner's own voice range.
     3. Helpers: tone sandhi (3-3, 不, 一), a synthetic "tone hum" that plays the
        target melody, contour templates for the charts.
   Pure logic first (loaded as is by the Node tests); browser-only helpers
   (microphone capture, WebAudio hum) are attached when a window exists.
   ========================================================================== */
(function (root, factory) {
  var T = factory();
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.PG.tones = T;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ----------------------------------------------------------------- pinyin
  var MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', v: 'ǖǘǚǜ' };
  var UNMARK = {};
  Object.keys(MARKS).forEach(function (b) { Array.from(MARKS[b]).forEach(function (ch, i) { UNMARK[ch] = [b, i + 1]; }); });
  UNMARK['ü'] = ['v', 0];
  var HAN = /[\u3400-\u9fff]/;
  var table = {};            // 字 -> ['zi4', ...]
  var inventory = {};        // toneless syllables: 'zhong' -> true
  var EXTRA = ['a', 'o', 'e', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'er', 'yo', 'lo'];
  EXTRA.forEach(function (s) { inventory[s] = true; });

  /** Load the character table: a {char: 'zi4 zi5'} map or the TSV text "char\tpinyin\trank". */
  function loadTable(src) {
    table = {};
    if (typeof src === 'string') src = src.split('\n').reduce(function (m, l) { var p = l.split('\t'); if (p[0] && p[1] && p[0] !== 'char') m[p[0]] = p[1]; return m; }, {});
    Object.keys(src || {}).forEach(function (ch) {
      var r = Array.isArray(src[ch]) ? src[ch] : String(src[ch]).split(/[\s,]+/).filter(Boolean);
      table[ch] = r;
      r.forEach(function (x) { inventory[x.replace(/[1-5]$/, '')] = true; });
    });
    return Object.keys(table).length;
  }
  function readings(ch) { return (table[ch] || []).map(parseNumbered); }
  /** 'zhong1' -> {base: 'zhong', tone: 1}; tone 5 = neutral */
  function parseNumbered(s) { var m = String(s).match(/^([a-zv]+)([1-5])?$/); return m ? { base: m[1], tone: +(m[2] || 5) } : { base: String(s), tone: 5 }; }
  /** 'mā' / 'ma1' / 'lǜ' / 'lv4' -> {base, tone} */
  function parseSyllable(s) {
    s = String(s || '').toLowerCase().trim();
    if (/[1-5]$/.test(s)) return parseNumbered(s.replace('ü', 'v').replace('u:', 'v'));
    var base = '', tone = 5;
    Array.from(s).forEach(function (ch) { var u = UNMARK[ch]; if (u) { base += u[0]; if (u[1]) tone = u[1]; } else if (/[a-z]/.test(ch)) base += ch; });
    return { base: base, tone: tone };
  }
  function mark(base, tone) {
    var b = String(base), t = +tone;
    if (!(t >= 1 && t <= 4)) return b.replace(/v/g, 'ü');
    // the mark goes on a or e; on the o of ou; otherwise on the last vowel
    var idx = b.search(/[ae]/);
    if (idx < 0) idx = b.indexOf('ou');
    if (idx < 0) { for (var i = b.length - 1; i >= 0; i--) if ('iouv'.indexOf(b[i]) >= 0) { idx = i; break; } }
    if (idx < 0) return b;
    return (b.slice(0, idx) + MARKS[b[idx]][t - 1] + b.slice(idx + 1)).replace(/v/g, 'ü');
  }
  /** Split written pinyin ("Nǐ hǎo! zàijiàn, wǎn'ān") into syllables {base, tone, text}. */
  function splitPinyin(roman) {
    var out = [];
    // u: is an ASCII spelling of ü (lu:3); any other colon is punctuation ("ba: ...")
    String(roman || '').toLowerCase().replace(/u:/g, 'ü').split(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+/).forEach(function (word) {
      if (!word) return;
      var letters = [], tones = [];
      Array.from(word).forEach(function (ch) { var u = UNMARK[ch]; letters.push(u ? u[0] : ch); tones.push(u ? u[1] : 0); });
      var s = letters.join(''), parts = segment(s);
      if (!parts) { out.push({ base: s, tone: Math.max.apply(null, tones.concat([0])) || 5, text: word }); return; }
      var pos = 0;
      parts.forEach(function (p) {
        var tn = 0; for (var k = pos; k < pos + p.length; k++) if (tones[k]) tn = tones[k];
        var er = !inventory[p] && /r$/.test(p);            // erhua: nǎr = 哪儿 (two characters, one syllable)
        out.push({ base: er ? p.slice(0, -1) : p, tone: tn || 5, text: Array.from(word).slice(pos, pos + p.length).join(''), erhua: er || undefined });
        pos += p.length;
      });
    });
    return out;
  }
  /**
   * Longest-first segmentation into known syllables, with backtracking. Inside a word a syllable never
   * starts with a, o or e (pinyin writes an apostrophe there: xī'ān), and an erhua r only ends a word.
   */
  function segment(s) {
    var memo = {};
    function ok(p, i) {
      if (i > 0 && /^[aoe]/.test(p)) return false;
      if (inventory[p]) return true;
      return i + p.length === s.length && p.length > 1 && /r$/.test(p) && !!inventory[p.slice(0, -1)];
    }
    function go(i) {
      if (i === s.length) return [];
      if (i in memo) return memo[i];
      for (var L = Math.min(7, s.length - i); L >= 1; L--) {
        var p = s.slice(i, i + L);
        if (ok(p, i)) { var rest = go(i + L); if (rest) return (memo[i] = [p].concat(rest)); }
      }
      return (memo[i] = null);
    }
    return go(0);
  }

  // digits the recogniser writes as numbers ("我有2个") -> characters
  var DIG = '零一二三四五六七八九';
  function numToZh(n) {
    n = +n; if (!(n >= 0) || n > 99999 || n !== Math.floor(n)) return String(n);
    if (n < 10) return DIG[n];
    var units = ['', '十', '百', '千', '万'], s = '', str = String(n), zero = false;
    for (var i = 0; i < str.length; i++) {
      var d = +str[i], u = units[str.length - 1 - i];
      if (d === 0) { zero = true; continue; }
      if (zero && s) s += '零';
      zero = false;
      s += (d === 1 && u === '十' && i === 0 ? '' : DIG[d]) + u;
    }
    return s;
  }
  /** Syllables of a Chinese text: [{ch, options: [{base, tone}]}] (Han characters only).
   *  Numbers are read as numbers (305 = 三百零五) or, with digits = true, digit by digit (三零五, room numbers). */
  function textSyllables(text, digits) {
    var s = String(text || '').replace(/\d+/g, function (d) { return digits ? Array.from(d).map(function (x) { return DIG[+x]; }).join('') : numToZh(d); });
    return Array.from(s).filter(function (ch) { return HAN.test(ch); }).map(function (ch) { return { ch: ch, options: readings(ch) }; });
  }
  /**
   * Target syllables of a text with its curated pinyin: when the pinyin has one syllable per character
   * it is used as is (so polyphonic characters get the reading of this word); otherwise the table's.
   */
  function targetSyllables(text, roman) {
    var chars = textSyllables(text), py = roman ? splitPinyin(roman) : [];
    // erhua (哪儿 = nǎr) and numbers read digit by digit: line the pinyin up with the characters
    if (py.some(function (p) { return p.erhua; })) py = py.reduce(function (a, p) { a.push(p); if (p.erhua) a.push({ base: 'er', tone: 5 }); return a; }, []);
    if (py.length && py.length !== chars.length && /\d/.test(text)) { var alt = textSyllables(text, true); if (alt.length === py.length) chars = alt; }
    var out = chars.map(function (c, i) {
      var r = py.length === chars.length ? { base: py[i].base, tone: py[i].tone } : (c.options[0] || { base: '?', tone: 5 });
      return { ch: c.ch, base: r.base, tone: r.tone, options: c.options };
    });
    out.aligned = py.length === chars.length;
    return out;
  }
  /** Surface tones after sandhi: 3+3 -> 2+3, 不 + 4 -> bú, 一 + 4 -> yí, 一 + 1/2/3 -> yì (not at the end). */
  function sandhi(syl) {
    var out = syl.map(function (s) { return s.tone; });
    for (var i = 0; i < syl.length - 1; i++) {
      var nx = out[i + 1];
      if (syl[i].ch === '不' && syl[i].tone === 4 && nx === 4) out[i] = 2;
      if (syl[i].ch === '一' && syl[i].tone === 1) out[i] = nx === 4 ? 2 : nx >= 1 && nx <= 3 ? 4 : 1;
    }
    // a run of third tones: all but the last are said as second tones (我很好 wó hén hǎo)
    for (i = 0; i < syl.length; i++) {
      if (out[i] !== 3) continue;
      var j = i; while (j + 1 < syl.length && out[j + 1] === 3) j++;
      for (var k = i; k < j; k++) out[k] = 2;
      i = j;
    }
    return out;
  }
  /** Tones that count as right for each syllable (neutral = anything; 一/不 also in their dictionary tone). */
  function accepted(syl) {
    var sur = sandhi(syl);
    return syl.map(function (s, i) {
      if (s.tone === 5) return [1, 2, 3, 4, 5];
      var a = [sur[i]];
      // in runs of three or more third tones speakers group them differently (wǒ hén hǎo / wó hén hǎo): both count
      var run = function (k) { return k >= 0 && k < syl.length && syl[k].tone === 3; };
      if (s.tone === 3 && sur[i] === 2 && ((run(i - 1) && run(i + 1)) || (run(i + 1) && run(i + 2)))) a.push(3);
      if ((s.ch === '一' || s.ch === '不') && a.indexOf(s.tone) < 0) a.push(s.tone);
      if (s.ch === '一') a.push(1, 2, 4);
      return a.filter(function (x, k) { return a.indexOf(x) === k; });
    });
  }

  /**
   * Compare what was heard (recogniser text) with the target (text + curated pinyin).
   * Returns {score, segments, tones, syllables: [{ch, base, tone, heard, seg, toneOk}]} with scores 0-100.
   * Segments count 60%, tones 40% (a tone is only right on a syllable whose segments are right).
   */
  function compare(heard, target, roman) {
    var T = targetSyllables(target, roman), H = textSyllables(heard), n = T.length, m = H.length;
    if (!n) return { score: 0, segments: 0, tones: 0, syllables: [] };
    var cost = function (i, j) { return H[j].options.some(function (o) { return o.base === T[i].base; }) || H[j].ch === T[i].ch ? 0 : 1; };
    var D = [], i, j;
    for (i = 0; i <= n; i++) { D.push([]); for (j = 0; j <= m; j++) D[i].push(i === 0 ? j : j === 0 ? i : 0); }
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + cost(i - 1, j - 1));
    var match = new Array(n).fill(null), extra = 0;
    i = n; j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + cost(i - 1, j - 1)) { match[i - 1] = j - 1; i--; j--; }
      else if (i > 0 && D[i][j] === D[i - 1][j] + 1) i--;
      else { extra++; j--; }
    }
    var acc = accepted(T), segOk = 0, toneOk = 0;
    var rows = T.map(function (s, k) {
      var hj = match[k], hs = hj === null ? null : H[hj];
      var same = hs && (hs.ch === s.ch || hs.options.some(function (o) { return o.base === s.base; }));
      var tones = !hs ? [] : hs.ch === s.ch ? [s.tone].concat(acc[k]) : hs.options.filter(function (o) { return o.base === s.base; }).map(function (o) { return o.tone; });
      var tOk = !!same && tones.some(function (x) { return acc[k].indexOf(x) >= 0 || x === s.tone; });
      if (same) segOk++; if (tOk) toneOk++;
      var ht = hs ? (hs.ch === s.ch ? s.tone : (hs.options.filter(function (o) { return o.base === s.base; })[0] || hs.options[0] || {}).tone) : null;
      var hb = hs ? (hs.ch === s.ch ? s.base : (hs.options.filter(function (o) { return o.base === s.base; })[0] || hs.options[0] || {}).base) : null;
      return { ch: s.ch, base: s.base, tone: s.tone, pinyin: mark(s.base, s.tone), heard: hs ? hs.ch : null, heardPinyin: hs && hb ? mark(hb, ht) : null, heardTone: ht, seg: !!same, toneOk: tOk };
    });
    var denom = n + extra;
    var seg = Math.round(100 * segOk / denom), ton = Math.round(100 * toneOk / denom);
    return { score: Math.round(0.6 * seg + 0.4 * ton), segments: seg, tones: ton, syllables: rows };
  }
  /** Best comparison over the recogniser's alternatives. */
  function bestCompare(alternatives, target, roman) {
    return (alternatives || []).reduce(function (best, a) { var r = compare(a, target, roman); r.text = a; return !best || r.score > best.score ? r : best; }, null)
      || compare('', target, roman);
  }

  // ------------------------------------------------------------------ pitch
  /** YIN fundamental frequency of one frame (0 = unvoiced). */
  function yin(x, sr, o) {
    o = o || {};
    var fmin = o.fmin || 70, fmax = o.fmax || 500, thr = o.threshold || 0.15;
    var W = Math.floor(x.length / 2), tauMin = Math.max(2, Math.floor(sr / fmax)), tauMax = Math.min(W - 1, Math.ceil(sr / fmin));
    if (tauMax <= tauMin) return 0;
    var d = new Float64Array(tauMax + 2), cm = new Float64Array(tauMax + 2), run = 0;
    for (var tau = 1; tau <= tauMax + 1; tau++) {
      var s = 0; for (var j = 0; j < W; j++) { var df = x[j] - x[j + tau]; s += df * df; }
      d[tau] = s; run += s; cm[tau] = run ? s * tau / run : 1;
    }
    var best = -1;
    for (tau = tauMin; tau <= tauMax; tau++) {
      if (cm[tau] < thr) { while (tau + 1 <= tauMax && cm[tau + 1] < cm[tau]) tau++; best = tau; break; }
    }
    if (best < 0) return 0;
    var a = cm[best - 1], b = cm[best], c = cm[best + 1], den = a + c - 2 * b;
    var shift = den ? Math.max(-1, Math.min(1, (a - c) / (2 * den))) : 0;
    return sr / (best + shift);
  }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); var k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }
  /** F0 track of a recording: [{t (s), f0 (Hz, 0 = unvoiced), rms}], 10 ms hop. */
  function track(samples, sr, o) {
    o = o || {};
    var dec = Math.max(1, Math.round(sr / 16000)), x = samples;
    if (dec > 1) { x = new Float32Array(Math.floor(samples.length / dec)); for (var i = 0; i < x.length; i++) { var s = 0; for (var k = 0; k < dec; k++) s += samples[i * dec + k]; x[i] = s / dec; } }
    var fs = sr / dec, win = Math.round(fs * 0.04), hop = Math.round(fs * 0.01), out = [], peak = 0;
    for (var st = 0; st + win <= x.length; st += hop) {
      var fr = x.subarray(st, st + win), e = 0;
      for (i = 0; i < fr.length; i++) e += fr[i] * fr[i];
      var rms = Math.sqrt(e / fr.length); peak = Math.max(peak, rms);
      out.push({ t: (st + win / 2) / fs, rms: rms, frame: fr });
    }
    var gate = Math.max(o.minRms || 0.004, peak * (o.gate || 0.12));
    out.forEach(function (f) { f.f0 = f.rms >= gate ? yin(f.frame, fs, o) : 0; delete f.frame; });
    // octave errors: a value far from its neighbours' median is folded back
    var f0 = out.map(function (f) { return f.f0; });
    out.forEach(function (f, i) {
      if (!f.f0) return;
      var nb = f0.slice(Math.max(0, i - 3), i + 4).filter(Boolean), md = median(nb);
      if (md && f.f0 / md > 1.7) f.f0 /= 2; else if (md && f.f0 / md < 0.6) f.f0 *= 2;
    });
    // 5-point median smoothing inside voiced stretches
    var sm = out.map(function (f, i) { if (!f.f0) return 0; return median(out.slice(Math.max(0, i - 2), i + 3).map(function (g) { return g.f0; }).filter(Boolean)); });
    out.forEach(function (f, i) { f.f0 = sm[i]; });
    return out;
  }
  /** Voiced stretches of a track: [{a, b}] frame indexes (gaps up to maxGap frames are bridged). */
  function voicedRuns(tr, o) {
    o = o || {};
    var maxGap = o.maxGap === undefined ? 3 : o.maxGap, minLen = o.minLen || 6, runs = [], cur = null, gap = 0;
    tr.forEach(function (f, i) {
      if (f.f0 > 0) { if (cur && gap <= maxGap) cur.b = i; else { cur = { a: i, b: i }; runs.push(cur); } gap = 0; }
      else gap++;
      if (gap > maxGap) cur = null;
    });
    return runs.filter(function (r) { return r.b - r.a + 1 >= minLen; });
  }
  /** Cut a track into n syllables: voiced stretches are merged or split (at the weakest point) until there are n. */
  function syllableSegments(tr, n) {
    var runs = voicedRuns(tr);
    if (!runs.length || !n) return [];
    // a recording longer than the word (a looped or repeated take): keep the n consecutive runs that last longest
    if (runs.length > n) {
      var bestK = 0, bestLen = -1;
      for (var k = 0; k + n <= runs.length; k++) {
        var len = 0; for (var q = k; q < k + n; q++) len += runs[q].b - runs[q].a;
        var span = runs[k + n - 1].b - runs[k].a;
        if (span < 140 && len > bestLen) { bestLen = len; bestK = k; }
      }
      runs = runs.slice(bestK, bestK + n);
    }
    while (runs.length < n) {
      var li = 0; runs.forEach(function (r, i) { if (r.b - r.a > runs[li].b - runs[li].a) li = i; });
      var r = runs[li]; if (r.b - r.a < 24) break;          // never cut below ~120 ms a syllable
      var lo = r.a + Math.floor((r.b - r.a) * 0.25), hi = r.a + Math.ceil((r.b - r.a) * 0.75), cut = lo;
      for (var i = lo; i <= hi; i++) if (tr[i].rms < tr[cut].rms) cut = i;
      runs.splice(li, 1, { a: r.a, b: cut - 1 }, { a: cut + 1, b: r.b });
    }
    return runs.map(function (r) { return { a: r.a, b: r.b, t0: tr[r.a].t, t1: tr[r.b].t, dur: tr[r.b].t - tr[r.a].t }; });
  }
  function resample(v, k) {
    if (!v.length) return [];
    if (v.length === 1) return new Array(k).fill(v[0]);
    var out = [];
    for (var i = 0; i < k; i++) { var p = i * (v.length - 1) / (k - 1), a = Math.floor(p), f = p - a; out.push(a + 1 < v.length ? v[a] * (1 - f) + v[a + 1] * f : v[a]); }
    return out;
  }
  function st(f, ref) { return 12 * Math.log(f / ref) / Math.LN2; }
  /** Semitone contour (10 points) of one syllable, relative to the reference pitch. */
  function segContour(tr, seg, ref) {
    var f = tr.slice(seg.a, seg.b + 1).map(function (x) { return x.f0; }).filter(Boolean);
    var cut = Math.floor(f.length * 0.1); if (f.length - 2 * cut >= 4) f = f.slice(cut, f.length - cut);
    return resample(f.map(function (x) { return st(x, ref); }), 10);
  }

  // Chao tone letters (1 low .. 5 high), 10 points; 2.5 semitones per level around level 3
  var TPL = {
    1: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
    2: [3, 2.9, 2.9, 3.1, 3.4, 3.8, 4.2, 4.6, 4.9, 5],
    3: [2, 1.6, 1.2, 1, 1, 1.2, 1.8, 2.6, 3.4, 4],
    '3h': [2.2, 1.8, 1.5, 1.2, 1.05, 1, 1, 1, 1, 1],
    4: [5, 4.9, 4.6, 4.2, 3.7, 3.1, 2.5, 1.9, 1.4, 1],
    5: [2.6, 2.5, 2.4, 2.3, 2.2, 2.1, 2, 1.9, 1.8, 1.7]
  };
  var STEP = 2.5;
  function template(tone) { return (TPL[tone] || TPL[5]).map(function (l) { return (l - 3) * STEP; }); }
  function meanOf(v) { return v.reduce(function (a, b) { return a + b; }, 0) / (v.length || 1); }
  /**
   * Tone of a semitone contour: distance to each template (shape after removing the mean, plus
   * height when the reference pitch is known) -> probabilities. {tone, p: {1..4}, conf}
   */
  function classify(c, o) {
    o = o || {};
    var lw = o.levelWeight === undefined ? 0.45 : o.levelWeight, mc = meanOf(c);
    var dist = function (tp) {
      var mt = meanOf(tp), sh = 0;
      for (var i = 0; i < c.length; i++) { var e = (c[i] - mc) - (tp[i] - mt); sh += e * e; }
      return Math.sqrt(sh / c.length) + lw * Math.abs(mc - mt);
    };
    var d = { 1: dist(template(1)), 2: dist(template(2)), 3: Math.min(dist(template(3)), dist(template('3h'))), 4: dist(template(4)) };
    var w = {}, sum = 0;
    [1, 2, 3, 4].forEach(function (k) { w[k] = Math.exp(-d[k] / 1.2); sum += w[k]; });
    var best = 1; [2, 3, 4].forEach(function (k) { if (d[k] < d[best]) best = k; });
    var p = {}; [1, 2, 3, 4].forEach(function (k) { p[k] = Math.round(100 * w[k] / sum) / 100; });
    return { tone: best, p: p, conf: p[best], dist: d };
  }
  /**
   * Analyse a recording of a word or phrase of n syllables.
   *   o.ref      the learner's reference pitch (Hz) if known (see PG.tones.voice)
   * Returns {ok, ref, track, syllables: [{t0, t1, contour, tone, p, conf}]} or {ok: false, reason}.
   */
  function analyze(samples, sr, n, o) {
    o = o || {};
    var tr = track(samples, sr, o), voiced = tr.filter(function (f) { return f.f0 > 0; });
    if (voiced.length < 6) return { ok: false, reason: 'silence', track: tr };
    var segs = syllableSegments(tr, n);
    if (!segs.length) return { ok: false, reason: 'silence', track: tr };
    var inSeg = []; segs.forEach(function (s) { for (var i = s.a; i <= s.b; i++) if (tr[i].f0) inSeg.push(tr[i].f0); });
    var own = median(inSeg);
    // the height of a tone is only meaningful against the speaker's range: several syllables give it,
    // a single one needs the reference learnt from earlier recordings
    var ref = o.ref || own, levelKnown = !!o.ref || segs.length >= 3;
    if (!o.ref && segs.length >= 2) ref = own;
    var syl = segs.map(function (s) {
      var cn = segContour(tr, s, ref), cl = classify(cn, { levelWeight: levelKnown ? 0.45 : segs.length === 2 ? 0.25 : 0.08 });
      return { t0: s.t0, t1: s.t1, dur: s.dur, contour: cn, tone: cl.tone, p: cl.p, conf: cl.conf };
    });
    return { ok: syl.length === n, reason: syl.length === n ? '' : 'count', ref: ref, median: own, track: tr, syllables: syl };
  }
  /** Judge an analysis against the expected tones: [{expected, accepted, got, ok}] and a 0-100 score. */
  function judge(an, target, roman) {
    var T = targetSyllables(target, roman), acc = accepted(T), sur = sandhi(T);
    var rows = T.map(function (s, i) {
      var g = an.syllables[i], exp = sur[i];
      var ok = !!g && (s.tone === 5 || acc[i].indexOf(g.tone) >= 0 || (exp === 3 && g.tone === 3));
      return { ch: s.ch, pinyin: mark(s.base, s.tone), expected: exp, citation: s.tone, accepted: acc[i], got: g ? g.tone : null, conf: g ? g.conf : 0, ok: ok, neutral: s.tone === 5 };
    });
    var scored = rows.filter(function (r) { return !r.neutral; });
    return { rows: rows, score: scored.length ? Math.round(100 * scored.filter(function (r) { return r.ok; }).length / scored.length) : 100 };
  }

  // ------------------------------------------------------- synthetic signals
  /** A voice-like test signal: harmonics following the tone contours (used by the tests and the hum). */
  function synth(tones, o) {
    o = o || {};
    var sr = o.sr || 16000, base = o.base || 200, dur = o.dur || 0.32, gap = o.gap || 0.09, pad = o.pad === undefined ? 0.15 : o.pad, noise = o.noise || 0;
    var range = o.range || 1, rnd = o.rng || Math.random;
    var total = pad * 2 + tones.length * dur + (tones.length - 1) * gap, x = new Float32Array(Math.round(total * sr)), ph = 0;
    tones.forEach(function (tn, k) {
      var tp = template(tn === 3 && o.fullThird !== true && k < tones.length - 1 ? '3h' : tn).map(function (v) { return v * range; });
      var d = tn === 5 ? dur * 0.6 : dur, start = Math.round((pad + k * (dur + gap)) * sr), len = Math.round(d * sr);
      for (var i = 0; i < len; i++) {
        var p = i / len, pos = p * 9, a = Math.floor(pos), f = pos - a, v = a < 9 ? tp[a] * (1 - f) + tp[a + 1] * f : tp[9];
        var f0 = base * Math.pow(2, v / 12);
        ph += 2 * Math.PI * f0 / sr;
        var env = Math.min(1, p * 12, (1 - p) * 12);
        x[start + i] = env * 0.3 * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph)) + noise * (rnd() * 2 - 1);
      }
    });
    if (noise) for (var i = 0; i < x.length; i++) if (!x[i]) x[i] = noise * (rnd() * 2 - 1);
    return { samples: x, sr: sr };
  }

  var api = {
    loadTable: loadTable, readings: readings, parseSyllable: parseSyllable, parseNumbered: parseNumbered, mark: mark, splitPinyin: splitPinyin,
    numToZh: numToZh, textSyllables: textSyllables, targetSyllables: targetSyllables, sandhi: sandhi, accepted: accepted,
    compare: compare, bestCompare: bestCompare,
    yin: yin, track: track, voicedRuns: voicedRuns, syllableSegments: syllableSegments, classify: classify, analyze: analyze, judge: judge,
    template: template, synth: synth, median: median, STEP: STEP,
    size: function () { return Object.keys(table).length; }
  };
  return api;
});

/* ==========================================================================
   47-tonecoach.js: the browser side of Mandarin tone training.
     PG.tones.capture()   microphone -> raw samples (Web Audio; works offline)
     PG.tones.hum(tones)  the melody of the tones played as a hum (no voice needed)
     PG.tones.chart(...)  learner contour (solid) over the target tone shapes (dashed)
     PG.tones.coach(ctx, item)  the widget used on Speak > Tones and in lessons
     PG.tones.feedback(ctx, cmp) syllable chips after speech recognition (segments and tones)
   The learner's voice range is learnt from their recordings (stored on the device) so that
   the height of a single syllable (high level tone 1 vs low tone 3) can be judged.
   ========================================================================== */
(function () {
  'use strict';
  var T = PG.tones, U = PG.util, h = U.h;
  var COLORS = { 1: '#e11d48', 2: '#f59e0b', 3: '#16a34a', 4: '#2563eb', 5: '#94a3b8' };

  // ------------------------------------------------------------ voice range
  T.voice = {
    ref: function () { var v = U.store.get('toneRef', null); return v && v.n >= 1 ? v.hz : null; },
    /** Running estimate of the learner's mid pitch (median F0 of their recordings). */
    learn: function (hz, weight) {
      if (!(hz > 60 && hz < 600)) return;
      var v = U.store.get('toneRef', { hz: hz, n: 0 }), w = weight || 1, k = Math.min(v.n, 12);
      v.hz = Math.round(((v.hz * k) + hz * w) / (k + w) * 10) / 10; v.n = Math.min(50, v.n + w);
      U.store.set('toneRef', v);
    },
    reset: function () { U.store.del('toneRef'); }
  };

  // ---------------------------------------------------------------- capture
  T.canCapture = function () { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext)); };
  /** Start recording raw audio; resolves {stop() -> Promise<{samples, sr}>, level() -> 0..1}. Stops by itself after o.max ms. */
  T.capture = function (o) {
    o = o || {};
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }).then(function (stream) {
      var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), src = ac.createMediaStreamSource(stream);
      var proc = ac.createScriptProcessor(4096, 1, 1), chunks = [], lvl = 0, done = null, total = 0;
      proc.onaudioprocess = function (e) {
        var d = e.inputBuffer.getChannelData(0), c = new Float32Array(d.length), s = 0;
        for (var i = 0; i < d.length; i++) { c[i] = d[i]; s += d[i] * d[i]; }
        chunks.push(c); total += c.length; lvl = Math.min(1, Math.sqrt(s / d.length) * 6);
      };
      src.connect(proc); proc.connect(ac.destination);
      if (ac.state === 'suspended' && ac.resume) ac.resume();
      function stop() {
        if (done) return done;
        done = new Promise(function (res) {
          try { src.disconnect(); proc.disconnect(); } catch (e) { /* ignore */ }
          stream.getTracks().forEach(function (tk) { tk.stop(); });
          var x = new Float32Array(total), p = 0;
          chunks.forEach(function (c) { x.set(c, p); p += c.length; });
          var sr = ac.sampleRate;
          if (ac.close) ac.close();
          res({ samples: x, sr: sr });
        });
        return done;
      }
      var timer = setTimeout(function () { stop().then(function (r) { if (o.onAutoStop) o.onAutoStop(r); }); }, o.max || 4000);
      return { stop: function () { clearTimeout(timer); return stop(); }, level: function () { return lvl; } };
    });
  };

  // -------------------------------------------------------------------- hum
  var hctx = null;
  /** Play the pitch melody of the tones (surface tones, after sandhi) as a soft hum. */
  T.hum = function (tones, o) {
    o = o || {};
    return new Promise(function (res) {
      try {
        hctx = hctx || new (window.AudioContext || window.webkitAudioContext)();
        if (hctx.state === 'suspended' && hctx.resume) hctx.resume();
        var base = o.base || T.voice.ref() || 190, dur = (o.dur || 0.42) / Math.max(0.5, o.speed || 1), gap = 0.12, t0 = hctx.currentTime + 0.05;
        var osc = hctx.createOscillator(), g = hctx.createGain(), lp = hctx.createBiquadFilter();
        osc.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = 1400;
        osc.connect(lp); lp.connect(g); g.connect(hctx.destination);
        g.gain.setValueAtTime(0.0001, t0);
        var t = t0;
        tones.forEach(function (tn) {
          var tp = T.template(tn === 3 && tones.length > 1 ? '3h' : tn), d = tn === 5 ? dur * 0.55 : dur;
          var curve = new Float32Array(tp.map(function (v) { return base * Math.pow(2, v / 12); }));
          osc.frequency.setValueCurveAtTime(curve, t, d);
          g.gain.setTargetAtTime(0.16, t, 0.015); g.gain.setTargetAtTime(0.0001, t + d - 0.04, 0.02);
          t += d + gap;
        });
        osc.start(t0); osc.stop(t + 0.05);
        osc.onended = function () { res(true); };
        setTimeout(function () { res(true); }, (t - t0 + 0.3) * 1000);
      } catch (e) { res(false); }
    });
  };

  // ------------------------------------------------------------------ chart
  /** SVG: per syllable, the target tone shape (dashed) and the learner's contour (solid). */
  T.chart = function (targets, an, o) {
    o = o || {};
    var n = targets.length, W = o.width || Math.max(260, 120 * n), H = o.height || 150, pad = 14, colW = (W - pad * 2) / n, lo = -8, hi = 8;
    var svgEl = PG.fx.svgEl, s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-coach-svg', role: 'img', 'aria-label': o.aria || 'Pitch' });
    var Y = function (v) { return pad + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * (H - 2 * pad - 14); };
    for (var lv = 1; lv <= 5; lv++) { var y = Y((lv - 3) * T.STEP); s.appendChild(svgEl('line', { x1: pad, x2: W - pad, y1: y, y2: y, class: 'pg-coach-grid' })); }
    targets.forEach(function (tg, i) {
      var x0 = pad + i * colW + 8, x1 = pad + (i + 1) * colW - 8;
      var X = function (k, len) { return x0 + (x1 - x0) * k / Math.max(1, len - 1); };
      var tp = T.template(tg.tone === 3 && n > 1 && i < n - 1 ? '3h' : tg.tone);
      if (tg.tone === 5) s.appendChild(svgEl('circle', { cx: (x0 + x1) / 2, cy: Y(-1.5), r: 4, class: 'pg-coach-target', style: 'stroke:' + COLORS[5] }));
      else s.appendChild(svgEl('polyline', { points: tp.map(function (v, k) { return X(k, tp.length).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' '), class: 'pg-coach-target', style: 'stroke:' + COLORS[tg.tone] }));
      var g = an && an.syllables && an.syllables[i];
      if (g && g.contour && g.contour.length) {
        var m = T.median(g.contour), shift = an.levelKnown === false ? -m : 0;
        s.appendChild(svgEl('polyline', { points: g.contour.map(function (v, k) { return X(k, g.contour.length).toFixed(1) + ',' + Y(v + shift).toFixed(1); }).join(' '),
          class: 'pg-coach-mine' + (tg.ok === false ? ' is-bad' : tg.ok ? ' is-good' : '') }));
      }
      var lab = svgEl('text', { x: (x0 + x1) / 2, y: H - 4, class: 'pg-coach-label', 'text-anchor': 'middle' }); lab.textContent = tg.label || ''; s.appendChild(lab);
    });
    return s;
  };

  /** Pinyin with each syllable in its tone colour. */
  T.colored = function (syl) {
    return h('span.pg-pinyin-colored', syl.map(function (s) { return h('span', { style: { color: COLORS[s.tone] || 'inherit' } }, T.mark(s.base, s.tone)); }).reduce(function (a, x, i) { if (i) a.push(' '); a.push(x); return a; }, []));
  };

  /** Chips after speech recognition: every syllable, right / wrong tone / wrong sounds. */
  T.feedback = function (ctx, cmp) {
    var t = ctx.t;
    if (!cmp || !cmp.syllables.length) return null;
    return h('div.pg-tone-feedback',
      h('div.pg-tone-chips', cmp.syllables.map(function (r) {
        var cls = !r.seg ? '.is-bad' : r.toneOk ? '.is-good' : '.is-warn';
        var why = !r.heard ? t('tones.fb.missing') : !r.seg ? t('tones.fb.sound', { x: r.heardPinyin || r.heard }) : r.toneOk ? t('tones.fb.ok') : t('tones.fb.tone', { x: r.heardPinyin, n: t('tone.' + (r.heardTone === 5 ? 0 : r.heardTone)) });
        return h('span.pg-tone-chip' + cls, { title: why }, h('strong', { lang: 'zh-CN' }, r.ch), h('small', r.pinyin), h('em', why));
      })),
      h('div.pg-tone-split', h('span', t('tones.segments', { n: cmp.segments })), h('span', t('tones.tones', { n: cmp.tones }))));
  };

  // ------------------------------------------------------------------ coach
  /**
   * The tone coach: hear the word (voice, syllable by syllable, or hummed), record yourself,
   * see your pitch over the target shapes, and get a verdict and a tip for every syllable.
   * item = {text, roman, tr}
   */
  T.coach = function (ctx, item, o) {
    o = o || {};
    var t = ctx.t, syl = T.targetSyllables(item.text, item.roman), sur = T.sandhi(syl);
    var out = h('div.pg-coach'), result = h('div.pg-coach-result'), meter = h('i'), handle = null, raf = 0;
    var targets = syl.map(function (s, i) { return { tone: sur[i], label: T.mark(s.base, s.tone) }; });
    function paintTarget(an, verdict) {
      U.clear(result);
      var tg = targets.map(function (x, i) { return Object.assign({}, x, { ok: verdict ? verdict.rows[i].ok : undefined }); });
      result.appendChild(T.chart(tg, an, { aria: t('tones.chartAria') }));
      if (!an) { result.appendChild(h('p.pg-muted.is-small', t('tones.howTo'))); return; }
      if (!an.ok) { result.appendChild(h('p.pg-form-error', t('tones.fail.' + (an.reason === 'count' ? 'count' : 'silence'), { n: syl.length }))); return; }
      result.appendChild(h('div.pg-coach-verdict.is-' + (verdict.score >= 80 ? 'good' : verdict.score >= 50 ? 'part' : 'bad'),
        h('strong', verdict.score + '%'), h('span', t(verdict.score >= 80 ? 'tones.great' : verdict.score >= 50 ? 'tones.close' : 'tones.again'))));
      result.appendChild(h('div.pg-tone-chips', verdict.rows.map(function (r) {
        var cls = r.neutral ? '' : r.ok ? '.is-good' : '.is-warn';
        var why = r.neutral ? t('tones.neutral') : r.ok ? t('tones.fb.ok') : t('tones.heardAs', { n: t('tone.' + r.got) });
        return h('span.pg-tone-chip' + cls, h('strong', { lang: 'zh-CN' }, r.ch), h('small', r.pinyin), h('em', why));
      })));
      var wrong = verdict.rows.filter(function (r) { return !r.ok && !r.neutral; })[0];
      if (wrong) result.appendChild(h('p.pg-coach-tip', U.svg(PG.icons.info), t('tones.tip' + wrong.expected)));
      if (o.onResult) o.onResult(verdict.score, verdict);
    }
    var recBtn = ctx.btn(t('tones.record'), { kind: 'primary', icon: 'mic', disabled: !T.canCapture(), onClick: function () {
      if (handle) { finish(handle); return; }
      PG.speech.stop();
      T.capture({ max: 1600 + 900 * syl.length, onAutoStop: function () { if (handle) finish(handle); } }).then(function (hd) {
        handle = hd; recBtn.classList.add('is-listening'); recBtn.querySelector('span').textContent = t('tones.stop');
        (function loop() { if (!handle) return; meter.style.width = Math.round(100 * hd.level()) + '%'; raf = requestAnimationFrame(loop); })();
      }, function () { U.clear(result).appendChild(h('p.pg-form-error', t('speak.error.not-allowed'))); });
    } });
    function finish(hd) {
      handle = null; cancelAnimationFrame(raf); meter.style.width = '0';
      recBtn.classList.remove('is-listening'); recBtn.querySelector('span').textContent = t('tones.record');
      hd.stop().then(function (r) {
        var ref = T.voice.ref(), an = T.analyze(r.samples, r.sr, syl.length, { ref: ref });
        an.levelKnown = !!ref || syl.length >= 3;
        if (an.ok) T.voice.learn(an.median, syl.length >= 2 ? 2 : 1);
        var verdict = an.ok ? T.judge(an, item.text, item.roman) : null;
        if (window.__PG_TEST__) window.__PG_TEST__.coach = { analysis: { ok: an.ok, reason: an.reason, tones: (an.syllables || []).map(function (x) { return x.tone; }) }, verdict: verdict };
        if (PG.usage) PG.usage.track('tonecoach', { n: syl.length, ok: an.ok, score: verdict ? verdict.score : null });
        paintTarget(an, verdict);
      });
    }
    var speed = PG.speech.speedFor('zh');
    out.appendChild(h('div.pg-coach-head',
      h('div.pg-coach-word', h('div.pg-prompt-text.is-big', ctx.lt(item.text, 'zh')), h('div.pg-roman', T.colored(syl)), item.tr ? h('div.pg-muted', item.tr) : null),
      h('div.pg-coach-actions',
        h('div.pg-audio-prompt', ctx.speakSet(item.text, 'zh', true)),
        ctx.btn(t('tones.hum'), { kind: 'ghost', size: 'sm', icon: 'wave', cls: 'pg-hum-btn', onClick: function () { T.hum(sur, { speed: speed }); if (PG.usage) PG.usage.track('audio', { what: 'hum' }); } }),
        recBtn, h('div.pg-coach-meter', meter))));
    if (!T.canCapture()) out.appendChild(h('p.pg-muted.is-small', t('tones.noMic')));
    out.appendChild(result);
    paintTarget(null, null);
    out.destroy = function () { if (handle) { handle.stop(); handle = null; } cancelAnimationFrame(raf); };
    return out;
  };
})();

/* ==========================================================================
   50-pdf.js: dependency-free PDF 1.4 writer (standard Type1 fonts, vector
   shapes, optional deflate via CompressionStream) used by all report types.
   Coordinates are top-left based (points; A4 = 595.28 x 841.89).
   ========================================================================== */
PG.PDF = (function () {
  'use strict';
  var W_HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500];
  var W_HELVB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556];
  var CP1252 = { 8364: 128, 8218: 130, 402: 131, 8222: 132, 8230: 133, 8224: 134, 8225: 135, 710: 136, 8240: 137, 352: 138, 8249: 139, 338: 140, 381: 142, 8216: 145, 8217: 146, 8220: 147, 8221: 148, 8226: 149, 8211: 150, 8212: 151, 732: 152, 8482: 153, 353: 154, 8250: 155, 339: 156, 382: 158, 376: 159 };
  var TRANSLIT = { '\u2192': '->', '\u2190': '<-', '\u2194': '<->', '\u21d2': '=>', '\u2265': '>=', '\u2264': '<=', '\u2260': '!=', '\u2248': '~',
    '\u2212': '-', '\u2011': '-', '\u2010': '-', '\u03b8': 'theta', '\u03c3': 'sigma', '\u03bc': 'mu', '\u2713': 'v', '\u2714': 'v', '\u2717': 'x', '\u2718': 'x',
    '\u2605': '*', '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ', '\u200b': '', '\ufe0f': '', '\u2026': '...', '\u25b2': '^', '\u25bc': 'v', '\u2191': '^', '\u2193': 'v', '\u00b1': '\u00b1' };
  var FONTS = { R: 'Helvetica', B: 'Helvetica-Bold', I: 'Helvetica-Oblique', M: 'Courier', MB: 'Courier-Bold' };
  var FKEYS = { R: 'F1', B: 'F2', I: 'F3', M: 'F4', MB: 'F5' };

  /** Unicode string -> array of WinAnsi byte codes */
  function encode(str) {
    var out = [], s = String(str === null || str === undefined ? '' : str);
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i), c = s.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff) { i++; continue; } // astral (emoji) dropped
      if (TRANSLIT[ch] !== undefined && TRANSLIT[ch] !== ch) { var t = TRANSLIT[ch]; for (var k = 0; k < t.length; k++) out.push(t.charCodeAt(k)); continue; }
      if (c === 9) { out.push(32); continue; }
      if (c < 32) continue;
      if (c < 128 || (c >= 160 && c <= 255)) { out.push(c); continue; }
      if (CP1252[c]) { out.push(CP1252[c]); continue; }
      out.push(63); // '?'
    }
    return out;
  }
  function widthOf(codes, font, size) {
    var w = 0;
    if (font === 'M' || font === 'MB') return codes.length * 600 * size / 1000;
    var tab = font === 'B' ? W_HELVB : W_HELV;
    for (var i = 0; i < codes.length; i++) { var c = codes[i]; w += c >= 32 ? (tab[c - 32] || 556) : 0; }
    return w * size / 1000;
  }
  function pdfStr(codes) {
    var s = '(';
    for (var i = 0; i < codes.length; i++) {
      var c = codes[i];
      if (c === 40 || c === 41 || c === 92) s += '\\' + String.fromCharCode(c);
      else if (c < 32 || c > 126) s += '\\' + ('00' + c.toString(8)).slice(-3);
      else s += String.fromCharCode(c);
    }
    return s + ')';
  }
  function rgb(hex) {
    var m = String(hex || '#000').replace('#', '');
    if (m.length === 3) m = m.split('').map(function (x) { return x + x; }).join('');
    var n = parseInt(m, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(function (v) { return +v.toFixed(3); }).join(' ');
  }
  function f(n) { return (Math.round(n * 100) / 100).toString(); }

  function PDF(meta) {
    this.W = 595.28; this.H = 841.89;
    this.pages = []; this.page = null; this.images = [];
    this.meta = meta || {};
  }
  PDF.prototype.addPage = function () { this.page = { ops: [], xobjects: [] }; this.pages.push(this.page); return this.page; };

  // ---- text outside WinAnsi (Chinese, pinyin tone marks, IPA...): drawn on a canvas, embedded as an image
  function isWide(str) {
    var s = String(str === null || str === undefined ? '' : str);
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i), ch = s.charAt(i);
      if (c < 128 || (c >= 160 && c <= 255) || CP1252[c] || (TRANSLIT[ch] !== undefined && TRANSLIT[ch] !== ch)) continue;
      if (c >= 0xd800 && c <= 0xdfff) continue;      // emoji are dropped in both paths
      return true;
    }
    return false;
  }
  var K = 4, cnv = null;
  function canvasFont(font, size) {
    return (font === 'B' || font === 'MB' ? '700 ' : '400 ') + (font === 'I' ? 'italic ' : '') + (size * K) + 'px ' +
      (font === 'M' || font === 'MB' ? 'ui-monospace, Menlo, Consolas, monospace' : '"Helvetica Neue", Helvetica, Arial, "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif');
  }
  function ctx2d() { cnv = cnv || document.createElement('canvas'); return cnv.getContext('2d'); }
  function wideWidth(str, font, size) { var c = ctx2d(); c.font = canvasFont(font, size); return c.measureText(str.replace(/[\ud800-\udfff]/g, '')).width / K; }
  PDF.prototype._textImage = function (str, x, y, o) {
    var font = o.font || 'R', size = o.size || 10, s = String(str).replace(/[\ud800-\udfff]/g, '');
    var w = wideWidth(s, font, size);
    if (o.maxWidth && w > o.maxWidth) { while (s.length > 1 && wideWidth(s + '…', font, size) > o.maxWidth) s = s.slice(0, -1); s += '…'; w = wideWidth(s, font, size); }
    var cw = Math.max(1, Math.ceil(w * K) + 4), ch = Math.ceil(size * K * 1.4), base = Math.round(size * K * 1.08);
    var c = document.createElement('canvas'); c.width = cw; c.height = ch;
    var g = c.getContext('2d'); g.font = canvasFont(font, size); g.fillStyle = '#000'; g.textBaseline = 'alphabetic';
    g.fillText(s, 2, base);
    var px = g.getImageData(0, 0, cw, ch).data, n = cw * ch, alpha = new Uint8Array(n), rgbB = new Uint8Array(n * 3);
    var col = String(o.color || '#1d1d1f').replace('#', ''); if (col.length === 3) col = col.split('').map(function (q) { return q + q; }).join('');
    var R = parseInt(col.slice(0, 2), 16), G = parseInt(col.slice(2, 4), 16), B = parseInt(col.slice(4, 6), 16);
    for (var i = 0; i < n; i++) { alpha[i] = px[i * 4 + 3]; rgbB[i * 3] = R; rgbB[i * 3 + 1] = G; rgbB[i * 3 + 2] = B; }
    var name = 'Im' + (this.images.length + 1);
    this.images.push({ name: name, w: cw, h: ch, rgb: rgbB, alpha: alpha });
    this.page.xobjects.push(name);
    var wpt = cw / K, hpt = ch / K, X = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
    var top = y - base / K;
    this.op('q ' + f(wpt) + ' 0 0 ' + f(hpt) + ' ' + f(X - 2 / K) + ' ' + f(this.Y(top + hpt)) + ' cm /' + name + ' Do Q');
    return w;
  };
  PDF.prototype.op = function (s) { this.page.ops.push(s); };
  PDF.prototype.Y = function (y) { return this.H - y; };

  PDF.prototype._paint = function (o) {
    var fill = o.fill && o.fill !== 'none', stroke = o.stroke && o.stroke !== 'none';
    if (fill) this.op(rgb(o.fill) + ' rg');
    if (stroke) { this.op(rgb(o.stroke) + ' RG'); this.op(f(o.lw || 1) + ' w'); }
    if (o.dash) this.op('[' + o.dash.join(' ') + '] 0 d');
    this.op(fill && stroke ? 'B' : fill ? 'f' : stroke ? 'S' : 'n');
    if (o.dash) this.op('[] 0 d');
  };
  PDF.prototype.rect = function (x, y, w, h, o) {
    o = o || {};
    if (o.r) this._rrPath(x, y, w, h, Math.min(o.r, w / 2, h / 2));
    else this.op(f(x) + ' ' + f(this.Y(y + h)) + ' ' + f(w) + ' ' + f(h) + ' re');
    this._paint(o);
  };
  PDF.prototype._rrPath = function (x, y, w, h, r) {
    var k = 0.5523 * r, X = x, Yt = this.Y(y), Yb = this.Y(y + h), R = x + w;
    this.op(f(X + r) + ' ' + f(Yt) + ' m');
    this.op(f(R - r) + ' ' + f(Yt) + ' l');
    this.op(f(R - r + k) + ' ' + f(Yt) + ' ' + f(R) + ' ' + f(Yt - r + k) + ' ' + f(R) + ' ' + f(Yt - r) + ' c');
    this.op(f(R) + ' ' + f(Yb + r) + ' l');
    this.op(f(R) + ' ' + f(Yb + r - k) + ' ' + f(R - r + k) + ' ' + f(Yb) + ' ' + f(R - r) + ' ' + f(Yb) + ' c');
    this.op(f(X + r) + ' ' + f(Yb) + ' l');
    this.op(f(X + r - k) + ' ' + f(Yb) + ' ' + f(X) + ' ' + f(Yb + r - k) + ' ' + f(X) + ' ' + f(Yb + r) + ' c');
    this.op(f(X) + ' ' + f(Yt - r) + ' l');
    this.op(f(X) + ' ' + f(Yt - r + k) + ' ' + f(X + r - k) + ' ' + f(Yt) + ' ' + f(X + r) + ' ' + f(Yt) + ' c');
    this.op('h');
  };
  PDF.prototype.circle = function (cx, cy, r, o) {
    var k = 0.5523 * r, Y = this.Y(cy);
    this.op(f(cx + r) + ' ' + f(Y) + ' m');
    this.op(f(cx + r) + ' ' + f(Y + k) + ' ' + f(cx + k) + ' ' + f(Y + r) + ' ' + f(cx) + ' ' + f(Y + r) + ' c');
    this.op(f(cx - k) + ' ' + f(Y + r) + ' ' + f(cx - r) + ' ' + f(Y + k) + ' ' + f(cx - r) + ' ' + f(Y) + ' c');
    this.op(f(cx - r) + ' ' + f(Y - k) + ' ' + f(cx - k) + ' ' + f(Y - r) + ' ' + f(cx) + ' ' + f(Y - r) + ' c');
    this.op(f(cx + k) + ' ' + f(Y - r) + ' ' + f(cx + r) + ' ' + f(Y - k) + ' ' + f(cx + r) + ' ' + f(Y) + ' c');
    this.op('h');
    this._paint(o || {});
  };
  PDF.prototype.line = function (x1, y1, x2, y2, o) {
    o = o || {};
    this.op(rgb(o.color || '#000') + ' RG ' + f(o.lw || 1) + ' w ' + (o.cap ? '1 J ' : '0 J '));
    if (o.dash) this.op('[' + o.dash.join(' ') + '] 0 d');
    this.op(f(x1) + ' ' + f(this.Y(y1)) + ' m ' + f(x2) + ' ' + f(this.Y(y2)) + ' l S');
    if (o.dash) this.op('[] 0 d');
    this.op('0 J');
  };
  PDF.prototype.polygon = function (pts, o) {
    var self = this;
    pts.forEach(function (p, i) { self.op(f(p[0]) + ' ' + f(self.Y(p[1])) + (i ? ' l' : ' m')); });
    if ((o || {}).close !== false) this.op('h');
    this._paint(o || {});
  };
  /** Arc stroke; angles in degrees clockwise from 12 o'clock (screen convention). */
  PDF.prototype.arc = function (cx, cy, r, a0, a1, o) {
    o = o || {};
    if (a1 - a0 <= 0.01) return;
    var segs = Math.ceil((a1 - a0) / 90), step = (a1 - a0) / segs, self = this;
    var P = function (a) { var t = (a - 90) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; };
    var p0 = P(a0);
    this.op(rgb(o.color || '#000') + ' RG ' + f(o.lw || 1) + ' w ' + (o.cap === false ? '0' : '1') + ' J');
    this.op(f(p0[0]) + ' ' + f(this.Y(p0[1])) + ' m');
    for (var i = 0; i < segs; i++) {
      var s = a0 + i * step, e = s + step, k = 4 / 3 * Math.tan((e - s) * Math.PI / 720) * r;
      var ps = P(s), pe = P(e), ts = (s - 90) * Math.PI / 180, te = (e - 90) * Math.PI / 180;
      var c1 = [ps[0] - k * Math.sin(ts), ps[1] + k * Math.cos(ts)], c2 = [pe[0] + k * Math.sin(te), pe[1] - k * Math.cos(te)];
      self.op(f(c1[0]) + ' ' + f(this.Y(c1[1])) + ' ' + f(c2[0]) + ' ' + f(this.Y(c2[1])) + ' ' + f(pe[0]) + ' ' + f(this.Y(pe[1])) + ' c');
    }
    this.op('S 0 J');
  };
  PDF.prototype.width = function (str, font, size) { return isWide(str) ? wideWidth(String(str), font || 'R', size || 10) : widthOf(encode(str), font || 'R', size || 10); };
  /** Draw text with baseline at y. align: left|center|right. */
  PDF.prototype.text = function (str, x, y, o) {
    o = o || {};
    if (isWide(str)) return this._textImage(str, x, y, o);
    var font = o.font || 'R', size = o.size || 10, codes = encode(str);
    if (!codes.length) return 0;
    var w = widthOf(codes, font, size);
    if (o.maxWidth && w > o.maxWidth) {
      while (codes.length > 1 && widthOf(codes, font, size) + widthOf([133], font, size) > o.maxWidth) codes.pop();
      codes.push(133); w = widthOf(codes, font, size);
    }
    var X = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
    var cs = o.spacing ? ' ' + f(o.spacing) + ' Tc' : '';
    this.op('BT /' + FKEYS[font] + ' ' + f(size) + ' Tf ' + rgb(o.color || '#1d1d1f') + ' rg' + cs + ' ' + f(X) + ' ' + f(this.Y(y)) + ' Td ' + pdfStr(codes) + ' Tj ET' + (o.spacing ? ' 0 Tc' : ''));
    return w;
  };
  /** Word-wrap text to maxW; returns array of lines (strings). */
  PDF.prototype.wrap = function (str, font, size, maxW) {
    var self = this, out = [];
    String(str === null || str === undefined ? '' : str).split('\n').forEach(function (para) {
      var words = para.split(/\s+/).filter(function (w) { return w.length; }), line = '';
      if (!words.length) { out.push(''); return; }
      words.forEach(function (w) {
        var cand = line ? line + ' ' + w : w;
        if (self.width(cand, font, size) <= maxW) { line = cand; return; }
        if (line) out.push(line);
        // hard-break very long words (and Chinese, which has no spaces)
        while (self.width(w, font, size) > maxW) {
          var k = w.length;
          while (k > 1 && self.width(w.slice(0, k), font, size) > maxW) k--;
          out.push(w.slice(0, k)); w = w.slice(k);
        }
        line = w;
      });
      out.push(line);
    });
    return out;
  };

  /** Text string for the document Info dictionary (UTF-16BE hex with BOM). */
  function infoStr(str) {
    var s = String(str || ''), hex = '<FEFF';
    for (var i = 0; i < s.length; i++) hex += ('000' + s.charCodeAt(i).toString(16)).slice(-4);
    return hex + '>';
  }
  function bytesOf(str) { var u = new Uint8Array(str.length); for (var i = 0; i < str.length; i++) u[i] = str.charCodeAt(i) & 255; return u; }
  function deflate(u8) {
    if (typeof CompressionStream === 'undefined' || typeof Response === 'undefined') return Promise.resolve(null);
    try {
      var cs = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
      return new Response(cs).arrayBuffer().then(function (b) { return new Uint8Array(b); }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function pdfDate(d) {
    var p = function (n) { return ('0' + n).slice(-2); };
    return 'D:' + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z';
  }

  /** Serialise to a Blob (Promise). */
  PDF.prototype.toBlob = function (opts) {
    var self = this, compress = !(opts && opts.compress === false);
    var contents = this.pages.map(function (p) { return bytesOf(p.ops.join('\n')); });
    var imgData = [];
    this.images.forEach(function (im) { imgData.push(im.rgb, im.alpha); });
    return Promise.all(contents.concat(imgData).map(function (c) { return compress ? deflate(c) : Promise.resolve(null); })).then(function (all) {
      var zs = all.slice(0, contents.length), zi = all.slice(contents.length);
      var chunks = [], offsets = [], pos = 0;
      var push = function (x) { var u = typeof x === 'string' ? bytesOf(x) : x; chunks.push(u); pos += u.length; };
      push('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
      var nFonts = Object.keys(FONTS).length, firstPage = 3 + nFonts + 1; // 1 catalog, 2 pages, fonts, info
      var obj = function (n, body) { offsets[n] = pos; push(n + ' 0 obj\n'); if (typeof body === 'string') push(body); else body(); push('\nendobj\n'); };
      var kids = self.pages.map(function (_, i) { return (firstPage + 2 * i) + ' 0 R'; }).join(' ');
      obj(1, '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /DisplayDocTitle true >> >>');
      obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + self.pages.length + ' >>');
      var fontRes = Object.keys(FONTS).map(function (k, i) {
        obj(3 + i, '<< /Type /Font /Subtype /Type1 /BaseFont /' + FONTS[k] + ' /Encoding /WinAnsiEncoding >>');
        return '/' + FKEYS[k] + ' ' + (3 + i) + ' 0 R';
      }).join(' ');
      var info = 3 + nFonts, m = self.meta;
      obj(info, '<< /Title ' + infoStr(m.title || 'PolyglotR report') + ' /Author ' + infoStr(m.author || '') +
        ' /Subject ' + infoStr(m.subject || '') + ' /Creator ' + infoStr('PolyglotR ' + PG.version) +
        ' /Producer ' + infoStr('PolyglotR PDF writer') + ' /CreationDate ' + pdfStr(encode(pdfDate(new Date()))) + ' >>');
      var firstImg = firstPage + 2 * self.pages.length, imgNum = {};
      self.images.forEach(function (im, j) { imgNum[im.name] = firstImg + 2 * j; });
      self.pages.forEach(function (p, i) {
        var pn = firstPage + 2 * i, cn = pn + 1, data = zs[i] || contents[i];
        var xo = p.xobjects && p.xobjects.length ? ' /XObject << ' + p.xobjects.map(function (nm) { return '/' + nm + ' ' + imgNum[nm] + ' 0 R'; }).join(' ') + ' >>' : '';
        obj(pn, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(self.W) + ' ' + f(self.H) + '] /Resources << /Font << ' + fontRes + ' >>' + xo + ' >> /Contents ' + cn + ' 0 R >>');
        obj(cn, function () {
          push('<< /Length ' + data.length + (zs[i] ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n');
          push(data); push('\nendstream');
        });
      });
      self.images.forEach(function (im, j) {
        var on = firstImg + 2 * j, mn = on + 1, rz = zi[2 * j], az = zi[2 * j + 1], rd = rz || im.rgb, ad = az || im.alpha;
        obj(on, function () {
          push('<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask ' + mn + ' 0 R /Length ' + rd.length + (rz ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n');
          push(rd); push('\nendstream');
        });
        obj(mn, function () {
          push('<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceGray /BitsPerComponent 8 /Length ' + ad.length + (az ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n');
          push(ad); push('\nendstream');
        });
      });
      var n = firstPage + 2 * self.pages.length + 2 * self.images.length, xref = pos;
      var x = 'xref\n0 ' + n + '\n0000000000 65535 f \n';
      for (var k = 1; k < n; k++) x += ('0000000000' + offsets[k]).slice(-10) + ' 00000 n \n';
      push(x + 'trailer\n<< /Size ' + n + ' /Root 1 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      return new Blob(chunks, { type: 'application/pdf' });
    });
  };

  PDF.encode = encode;
  PDF.isWide = isWide;
  return PDF;
})();

/* ==========================================================================
   51-reports.js: PDF reports (layout helpers adapted from QuantSkill).
     progress(profile, content, course)   learner progress report
     check(result, content, profile)      skill check report, one section per skill
   Text that the standard PDF fonts cannot show (Chinese, pinyin tones, IPA)
   is embedded as images by the writer (50-pdf.js).
   ========================================================================== */
PG.reports = (function () {
  'use strict';
  var U = PG.util, E = PG.engine, t = PG.i18n.t, ml = PG.i18n.ml;
  var INK = '#1d1d1f', GREY = '#6e6e73', MUTED = '#8e8e93', LIGHT = '#f5f5f7', LINE = '#e5e5ea';
  var GOOD = '#1f9d55', BAD = '#e5484d', WARN = '#f59e0b', ACCENT = '#6366f1';
  var M = 48;

  function Flow(pdf) { this.pdf = pdf; this.top = 64; this.bottom = pdf.H - 58; this.x = M; this.w = pdf.W - 2 * M; this.y = this.top; this.onNewPage = null; }
  Flow.prototype.page = function (noHeader) { this.pdf.addPage(); this.y = this.top; if (this.onNewPage && !noHeader) this.onNewPage(this); };
  Flow.prototype.ensure = function (hh) { if (this.y + hh > this.bottom) { this.page(); return true; } return false; };
  Flow.prototype.para = function (text, o) {
    o = o || {}; var size = o.size || 10, lh = size * 1.45, self = this;
    this.pdf.wrap(text, o.font || 'R', size, o.width || this.w).forEach(function (l) { self.ensure(lh); self.pdf.text(l, o.x || self.x, self.y + lh * 0.74, { font: o.font || 'R', size: size, color: o.color || INK }); self.y += lh; });
  };
  Flow.prototype.gap = function (hh) { this.y += hh; };
  Flow.prototype.h2 = function (tx) { this.ensure(44); this.pdf.text(String(tx).toUpperCase(), this.x, this.y + 12, { font: 'B', size: 8.5, color: MUTED, spacing: 0.8 }); this.y += 22; };

  function footer(pdf, left) {
    var n = pdf.pages.length;
    pdf.pages.forEach(function (p, i) {
      pdf.page = p;
      pdf.line(M, pdf.H - 40, pdf.W - M, pdf.H - 40, { color: LINE, lw: 0.6 });
      pdf.text(left, M, pdf.H - 26, { size: 7.5, color: MUTED, maxWidth: 380 });
      pdf.text(t('report.page', { a: i + 1, b: n }), pdf.W - M, pdf.H - 26, { size: 7.5, color: MUTED, align: 'right' });
    });
  }
  function pill(pdf, text, x, y, o) {
    o = o || {}; var size = 7.5, w = pdf.width(text, 'B', size) + 12, hh = size + 7;
    pdf.rect(x, y, w, hh, { fill: o.fill || LIGHT, r: hh / 2 }); pdf.text(text, x + 6, y + hh - 4.6, { font: 'B', size: size, color: o.color || INK });
    return w;
  }
  function ringPdf(pdf, cx, cy, r, value, color, track, lw) {
    pdf.arc(cx, cy, r, 0, 359.99, { color: track || LINE, lw: lw || 6, cap: false });
    if (value > 0) pdf.arc(cx, cy, r, 0, 360 * U.clamp(value, 0, 100) / 100, { color: color, lw: lw || 6 });
  }
  function barRow(pdf, x, y, w, label, value, color, note, labelW) {
    labelW = labelW || 110;
    pdf.text(label, x, y + 8, { size: 8.5, color: INK, maxWidth: labelW - 6 });
    var bx = x + labelW, bw = w - labelW - 66;
    pdf.rect(bx, y + 1.5, bw, 8, { fill: LINE, r: 4 });
    if (value !== null && value !== undefined && value > 0) pdf.rect(bx, y + 1.5, Math.max(8, bw * U.clamp(value, 0, 1)), 8, { fill: color, r: 4 });
    pdf.text(note, x + w, y + 8.5, { size: 8.5, color: GREY, align: 'right' });
  }
  function radarPdf(pdf, cx, cy, r, axes, series) {
    var MAX = 10, n = axes.length, pt = function (i, v) { var a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + r * v / MAX * Math.cos(a), cy + r * v / MAX * Math.sin(a)]; };
    for (var lv = 2; lv <= MAX; lv += 2) pdf.polygon(axes.map(function (_, i) { return pt(i, lv); }), { stroke: lv === MAX ? '#d1d1d6' : LINE, lw: lv === MAX ? 0.9 : 0.6 });
    axes.forEach(function (ax, i) {
      var p = pt(i, MAX); pdf.line(cx, cy, p[0], p[1], { color: LINE, lw: 0.6 });
      var lp = pt(i, MAX * 1.22), al = Math.abs(lp[0] - cx) < 6 ? 'center' : lp[0] > cx ? 'left' : 'right';
      pdf.text(ax.label, lp[0], lp[1] + 3, { font: 'B', size: 8, color: ax.color || INK, align: al });
    });
    series.forEach(function (s) {
      var pts = s.values.map(function (v, i) { return pt(i, v === null || v === undefined ? 0 : U.clamp(v, 0, MAX)); });
      if (s.fill) pdf.polygon(pts, { fill: s.fill });
      pdf.polygon(pts, { stroke: s.color, lw: s.lw || 1.6, dash: s.dash });
      if (!s.dash) pts.forEach(function (p) { pdf.circle(p[0], p[1], 2.4, { fill: s.color }); });
    });
  }
  function logo(pdf, x, y, s) {
    pdf.rect(x, y, s, s, { fill: '#6366F1', r: s * 0.28 });
    pdf.rect(x, y, s * 0.5, s, { fill: '#06B6D4', r: s * 0.28 }); pdf.rect(x + s * 0.25, y, s * 0.5, s, { fill: '#4F86E8' });
    pdf.rect(x + s * 0.16, y + s * 0.26, s * 0.56, s * 0.34, { fill: '#ffffff', r: s * 0.08 });
    pdf.polygon([[x + s * 0.3, y + s * 0.58], [x + s * 0.3, y + s * 0.72], [x + s * 0.44, y + s * 0.58]], { fill: '#ffffff' });
  }
  function onColor(hex) { return U.luminance(hex) > 0.28 ? '#1d1d1f' : '#ffffff'; }
  function cover(pdf, title, who, sub, right) {
    pdf.addPage();
    pdf.rect(0, 0, pdf.W, 232, { fill: '#0b0b0f' });
    logo(pdf, M, 40, 26);
    pdf.text('PolyglotR', M + 34, 58, { font: 'B', size: 13, color: '#ffffff' });
    pdf.text(right, pdf.W - M, 58, { size: 8, color: '#8e8e93', align: 'right' });
    pdf.text(title, M, 132, { font: 'B', size: 34, color: '#ffffff' });
    pdf.text(who, M, 164, { size: 18, color: '#e5e5ea' });
    pdf.text(sub, M, 186, { size: 10, color: '#8e8e93', maxWidth: pdf.W - 2 * M });
  }
  function tiles(pdf, y, list) {
    var n = list.length, gap = 8, w = (pdf.W - 2 * M - gap * (n - 1)) / n, hh = 66;
    list.forEach(function (k, i) {
      var x = M + i * (w + gap);
      pdf.rect(x, y, w, hh, { fill: LIGHT, r: 10 });
      pdf.text(String(k[0]).toUpperCase(), x + 9, y + 15, { font: 'B', size: 6.4, color: MUTED, spacing: 0.4, maxWidth: w - 14 });
      pdf.text(k[1], x + 9, y + 39, { font: 'B', size: String(k[1]).length > 7 ? 13 : 18, color: INK, maxWidth: w - 14 });
      pdf.text(k[2] || '', x + 9, y + 55, { size: 7, color: GREY, maxWidth: w - 14 });
    });
    return y + hh;
  }
  function bandLabel(score) { return t('band.' + E.band(U.clamp(+score || 0, 0, 10)).key); }
  function f1(v) { return v === null || v === undefined || isNaN(v) ? '–' : (+v).toFixed(1); }

  // ======================================================== PROGRESS REPORT
  function progress(p, content, course) {
    var c = content, cd = p.courses[course.key] || {}, today = U.dayKey(), days = p.days || {};
    var pdf = new PG.PDF({ title: t('report.progressTitle') + ': ' + p.name, author: p.name, subject: 'PolyglotR' });
    var fl = new Flow(pdf);
    cover(pdf, t('report.progressTitle'), p.name, c.langName(course.native) + ' → ' + c.langName(course.target) + '  ·  ' + t('rank.' + E.rank(p.xp || 0)),
      U.fmtDateTime(Date.now()) + '  ·  ' + t('footer.mode.' + PG.app.state.mode));
    var words = Object.keys(cd.cards || {}).filter(function (k) { return k.charAt(0) === 'w' && cd.cards[k].reps > 0; }).length;
    var lessons = Object.keys(cd.lessons || {}).filter(function (k) { return cd.lessons[k].done; }).length;
    var ms = Object.keys(days).reduce(function (a, k) { return a + (days[k].ms || 0); }, 0);
    var n = 0, ok = 0; Object.keys(cd.skills || {}).forEach(function (k) { n += cd.skills[k].n || 0; ok += cd.skills[k].ok || 0; });
    var y = tiles(pdf, 256, [[t('prog.xp'), PG.i18n.num(p.xp || 0), t('rank.' + E.rank(p.xp || 0))], [t('prog.streak'), String(E.streak(days, today)), t('prog.best', { n: E.bestStreak(days) })],
      [t('prog.words'), String(words), t('prog.ofWords', { n: c.words.length })], [t('prog.lessons'), String(lessons), ''],
      [t('prog.minutes'), String(Math.round(ms / 60000)), ''], [t('prog.accuracy'), n ? Math.round(100 * ok / n) + '%' : '–', t('prog.answers', { n: n })]]);
    // skills
    var skills = c.skills.filter(function (s) { return s.check; }), checks = cd.checks || [], last = checks[checks.length - 1];
    pdf.text(t('prog.skills').toUpperCase(), M, y + 32, { font: 'B', size: 8.5, color: MUTED, spacing: 0.8 });
    radarPdf(pdf, 160, y + 160, 84, skills.map(function (s) { return { label: ml(s.short), color: s.color }; }), [
      { values: skills.map(function (s) { var v = (cd.skills || {})[s.id]; return v && v.n ? 10 * v.ok / v.n : 0; }), color: '#10b981', dash: last ? [3, 2.5] : null, fill: last ? null : '#dcfce7', lw: 1.4 }
    ].concat(last ? [{ values: skills.map(function (s) { var a = last.areas.filter(function (x) { return x.id === s.id; })[0]; return a ? a.score : 0; }), color: ACCENT, fill: '#e0e7ff', lw: 1.8 }] : []));
    pdf.line(80, y + 290, 100, y + 290, { color: '#10b981', dash: last ? [3, 2.5] : null, lw: 1.4 }); pdf.text(t('prog.practiceAcc'), 104, y + 293, { size: 7.5, color: GREY });
    if (last) { pdf.line(190, y + 290, 210, y + 290, { color: ACCENT, lw: 1.8 }); pdf.text(t('prog.checkScore'), 214, y + 293, { size: 7.5, color: GREY }); }
    var by = y + 52;
    c.skills.forEach(function (s) { var v = (cd.skills || {})[s.id]; barRow(pdf, 318, by, pdf.W - M - 318, ml(s.label), v && v.n ? v.ok / v.n : null, s.color, v && v.n ? Math.round(100 * v.ok / v.n) + '% · ' + v.n : '–', 86); by += 20; });
    // activity: XP per week, last 12 weeks
    var ay = y + 320;
    pdf.text(t('report.weekly').toUpperCase(), M, ay, { font: 'B', size: 8.5, color: MUTED, spacing: 0.8 });
    var weeks = [], ws = E.weekStart(today);
    for (var w = 11; w >= 0; w--) { var start = E.addDays(ws, -7 * w), sum = 0; for (var d = 0; d < 7; d++) sum += ((days[E.addDays(start, d)] || {}).xp || 0); weeks.push({ start: start, xp: sum }); }
    var goal = ((p.settings || {}).goal || 20) * 7, maxv = Math.max(goal, 1, Math.max.apply(null, weeks.map(function (x) { return x.xp; }))) * 1.1;
    var bw = (pdf.W - 2 * M) / 12, base = ay + 120;
    weeks.forEach(function (x, i) {
      var hh = 100 * x.xp / maxv, bx = M + i * bw + 6;
      if (hh > 0) pdf.rect(bx, base - hh, bw - 12, hh, { fill: x.xp >= goal ? '#22c55e' : '#a5b4fc', r: 3 });
      pdf.text(new Date(x.start + 'T12:00:00').toLocaleDateString(PG.i18n.locale(), { month: 'short', day: 'numeric' }), bx + (bw - 12) / 2, base + 12, { size: 6.5, color: MUTED, align: 'center' });
      if (x.xp) pdf.text(String(x.xp), bx + (bw - 12) / 2, base - hh - 3, { size: 6.5, color: GREY, align: 'center' });
    });
    pdf.line(M, base - 100 * goal / maxv, pdf.W - M, base - 100 * goal / maxv, { color: '#f97316', dash: [3, 3], lw: 0.8 });
    pdf.text(t('report.weeklyGoal', { n: goal }), pdf.W - M, base - 100 * goal / maxv - 4, { size: 7, color: '#f97316', align: 'right' });

    // ---- page 2: path, flashcards, checks, focus, badges
    fl.onNewPage = function (F) { pdf.text(p.name + ' · ' + t('report.progressTitle'), M, 40, { size: 8, color: MUTED }); F.y = 58; };
    fl.page();
    var ps = PG.pathState(c, course, cd);
    if (ps.objectives.length) {                                        // objectives: readiness and target skills
      fl.h2(t('prog.objectives'));
      ps.objectives.forEach(function (oid) {
        var o = c.objective[oid], r = PG.objectives.readiness(c, cd, oid, ps);
        fl.ensure(34 + 14 * r.skills.length);
        var yy = fl.y;
        pdf.circle(M + 4, yy + 6.5, 4, { fill: o.color });
        pdf.text(ml(o.title) + ' · ' + t('home.objReady', { n: r.pct }), M + 14, yy + 10, { size: 10, font: 'B' });
        pdf.text(t('prog.objUnits', { a: r.done, b: r.total }), pdf.W - M, yy + 10, { size: 8.5, color: GREY, align: 'right' });
        pdf.text(ml(o.goal), M + 14, yy + 24, { size: 8.5, color: GREY, maxWidth: fl.w - 20 });
        yy += 34;
        r.skills.forEach(function (k) {
          barRow(pdf, M + 14, yy, fl.w - 14, ml(c.skill[k.id].label), k.measured === null ? null : Math.min(1, k.measured / 10), c.skill[k.id].color,
            (k.measured === null ? '–' : PG.i18n.num(k.measured, 1)) + ' / ' + k.target, 110);
          yy += 14;
        });
        fl.y = yy + 8;
      });
      fl.gap(8);
    }
    fl.h2(t('report.path'));
    ps.units.forEach(function (u, i) {
      fl.ensure(18);
      var yy = fl.y;
      if (i % 2 === 0) pdf.rect(M - 6, yy - 2, fl.w + 12, 17, { fill: '#fafafa', r: 4 });
      pdf.circle(M + 4, yy + 6.5, 4, { fill: u.unit.color });
      pdf.text(u.unit.level + ' · ' + ml(u.unit.title), M + 14, yy + 10, { size: 8.8, font: 'B', maxWidth: 220 });
      pdf.text(t('report.lessonsOf', { a: u.doneCount, b: u.lessons.length }), M + 250, yy + 10, { size: 8.5, color: GREY });
      var rv = (cd.lessons || {})[u.unit.id + ':review'];
      pdf.text(rv ? t('report.review', { n: rv.best }) : '–', M + 350, yy + 10, { size: 8.5, color: GREY });
      pdf.text(t('path.status.' + u.status), pdf.W - M, yy + 10, { size: 8.5, font: 'B', color: u.status === 'done' ? GOOD : u.status === 'open' ? ACCENT : MUTED, align: 'right' });
      fl.y += 17;
    });
    fl.gap(14);
    fl.h2(t('nav.cards'));
    var dist = [0, 0, 0, 0, 0]; Object.keys(cd.cards || {}).forEach(function (k) { dist[E.mastery(cd.cards[k])]++; });
    var tot = dist.reduce(function (a, b) { return a + b; }, 0) || 1, xx = M, COL = ['#94a3b8', '#f97316', '#eab308', '#22c55e', '#6366f1'];
    fl.ensure(44);
    dist.forEach(function (v, m) { var ww = fl.w * v / tot; if (ww > 0) pdf.rect(xx, fl.y, ww, 10, { fill: COL[m] }); xx += ww; });
    fl.y += 22; xx = M;
    dist.forEach(function (v, m) { pdf.circle(xx + 4, fl.y - 3, 3.5, { fill: COL[m] }); var wl = pdf.text(t('mastery.' + m) + ' ' + v, xx + 11, fl.y, { size: 8, color: GREY }); xx += wl + 26; });
    fl.y += 16;
    if (checks.length) {
      fl.gap(8); fl.h2(t('prog.history'));
      var cols = [M, M + 92, M + 150];
      skills.forEach(function (s, i) { cols.push(M + 216 + i * 48); });
      pdf.text(t('report.date').toUpperCase(), cols[0], fl.y, { font: 'B', size: 6.8, color: MUTED }); pdf.text(t('check.overall').toUpperCase(), cols[1], fl.y, { font: 'B', size: 6.8, color: MUTED });
      skills.forEach(function (s, i) { pdf.text(ml(s.short).toUpperCase(), cols[3 + i], fl.y, { font: 'B', size: 6.8, color: s.color, maxWidth: 46 }); });
      fl.y += 8;
      checks.slice(-8).forEach(function (x) {
        fl.ensure(16);
        pdf.text(U.fmtDate(x.finishedAt), cols[0], fl.y + 10, { size: 8.5 });
        pdf.text(f1(x.overall) + ' · ' + bandLabel(x.overall), cols[1], fl.y + 10, { size: 8.5, font: 'B' });
        skills.forEach(function (s, i) { var a = x.areas.filter(function (z) { return z.id === s.id; })[0]; pdf.text(a ? f1(a.score) : '–', cols[3 + i], fl.y + 10, { size: 8.5, color: GREY }); });
        fl.y += 16;
      });
    }
    var weak = Object.keys(cd.topics || {}).map(function (k) { var v = cd.topics[k]; return { k: k, n: v.n, p: v.ok / v.n }; }).filter(function (x) { return x.n >= 3 && x.p < 0.8; }).sort(function (a, b) { return a.p - b.p; }).slice(0, 6);
    if (weak.length) {
      fl.gap(10); fl.h2(t('check.focus'));
      weak.forEach(function (x) { fl.ensure(20); var tp = c.topic[x.k], u = c.unit[x.k]; barRow(pdf, M, fl.y, fl.w, tp ? ml(tp.title) : u ? ml(u.title) : x.k, x.p, '#f97316', Math.round(x.p * 100) + '% · ' + x.n, 220); fl.y += 19; });
    }
    var earned = PG.learner.ACH.filter(function (a) { return (p.badges || {})[a[0]]; });
    if (earned.length) {
      fl.gap(10); fl.h2(t('prog.badges'));
      var bx = M; fl.ensure(20);
      earned.forEach(function (a) { var lab = t('ach.' + a[0]), ww = pdf.width(lab, 'B', 7.5) + 12; if (bx + ww > pdf.W - M) { bx = M; fl.y += 16; fl.ensure(20); } pill(pdf, lab, bx, fl.y, { fill: '#eef2ff', color: '#4338ca' }); bx += ww + 5; });
      fl.y += 20;
    }
    footer(pdf, 'PolyglotR · ' + t('report.progressTitle') + ' · ' + p.name + ' · ' + U.fmtDate(Date.now()));
    return pdf.toBlob();
  }

  // =========================================================== CHECK REPORT
  function describe(c, item, co) {
    var disp = PG.Content.disp, k = item.kind, w = c.word[item.ref], s = c.sentence[item.ref], i = c.idiom[item.ref], ex = c.exercise[item.ref];
    if (k === 'vm' && w) return t('ex.meaning') + ' ' + w.t[co.target];
    if ((k === 'vr' || k === 'vt') && w) return t('ex.recall') + ' ' + w.t[co.native];
    if (k === 'lw' && w) return t('ex.listen') + ' [' + w.t[co.target] + ']';
    if (k === 'lm' && s) return t('ex.listenMeaning') + ' [' + disp(s.t[co.target], co.target) + ']';
    if ((k === 'im' || k === 'ic') && i) return i.text;
    if (ex) return (ex.prompt ? disp(ex.prompt, co.target) + ' ' : '') + (ml(ex.q) || '') + (ex.audio && !ex.prompt ? ' [' + ex.audio + ']' : '');
    return item.id;
  }
  function optText(c, item, o, co) {
    var k = item.kind, w = c.word[o], s = c.sentence[o], i = c.idiom[o];
    if (k === 'vm' && w) return w.t[co.native];
    if ((k === 'vr' || k === 'lw') && w) return w.t[co.target];
    if (k === 'lm' && s) return PG.Content.disp(s.t[co.native], co.native);
    if (k === 'im' && i) return ml(i.meaning, co.native);
    if (k === 'tone') return t('tone.' + o.charAt(1));
    if (o.charAt(0) === '@' && c.word[o.slice(1)]) return c.word[o.slice(1)].t[co.native];
    return o;
  }
  function check(result, content, p) {
    var c = content, ck = result.check, S = result.summary, comp = result.compact;
    var co = { native: ck.native || (ck.course || '').split('>')[0], target: ck.target || (ck.course || '').split('>')[1] };
    var areas = S ? S.areas : comp.areas, overall = S ? S.overall.score : comp.overall;
    var pdf = new PG.PDF({ title: t('report.checkTitle') + ': ' + p.name, author: p.name, subject: 'PolyglotR' });
    var fl = new Flow(pdf);
    cover(pdf, t('report.checkTitle'), p.name, c.langName(co.native) + ' → ' + c.langName(co.target) + '  ·  ' + t('check.len.' + (ck.length || 'standard')) + (result.server && result.server.verified ? '  ·  ' + t('check.verifiedShort') : ''),
      U.fmtDateTime(ck.finishedAt || Date.now()) + '  ·  ' + t('footer.mode.' + (result.mode || PG.app.state.mode)));
    var y = 256;
    y = tiles(pdf, y, [[t('check.overall'), f1(overall) + ' / 10', bandLabel(overall)],
      [t('check.selfVs'), S && S.overall.gapMean !== null ? (S.overall.gapMean > 0 ? '+' : '') + f1(S.overall.gapMean) : '–', ''],
      [t('check.calibration'), t('cal.' + (S ? S.calibration.label : comp.calibration)), ''],
      ['XP', '+' + (S ? S.xp : comp.xp || 0), S ? t('check.bestStreak', { n: S.bestStreak }) : '']]);
    if (areas.length >= 3) {
      radarPdf(pdf, 160, y + 150, 84, areas.map(function (a) { var s = c.skill[a.id]; return { label: ml(s.short), color: s.color }; }), [
        { values: areas.map(function (a) { return a.selfRating || 0; }), color: '#8e8e93', dash: [3, 2.5], lw: 1.2 },
        { values: areas.map(function (a) { return a.score; }), color: ACCENT, fill: '#e0e7ff', lw: 1.8 }]);
      pdf.line(80, y + 282, 100, y + 282, { color: '#8e8e93', dash: [3, 2.5], lw: 1.2 }); pdf.text(t('check.selfRating'), 104, y + 285, { size: 7.5, color: GREY });
      pdf.line(190, y + 282, 210, y + 282, { color: ACCENT, lw: 1.8 }); pdf.text(t('check.measured'), 214, y + 285, { size: 7.5, color: GREY });
    }
    var ty = y + 40, cols = [318, 408, 440, 480];
    [t('report.skill'), t('report.self'), t('report.score'), t('report.band')].forEach(function (h0, i) { pdf.text(h0.toUpperCase(), cols[i], ty, { font: 'B', size: 6.8, color: MUTED }); });
    ty += 8;
    areas.forEach(function (a, i) {
      var s = c.skill[a.id], ry = ty + i * 24;
      if (i % 2 === 0) pdf.rect(cols[0] - 6, ry, pdf.W - M - cols[0] + 12, 24, { fill: '#fafafa', r: 5 });
      pdf.circle(cols[0] + 4, ry + 12, 4, { fill: s.color });
      pdf.text(ml(s.label), cols[0] + 12, ry + 15, { font: 'B', size: 8.5, maxWidth: 80 });
      pdf.text(a.selfRating === null || a.selfRating === undefined ? '–' : String(a.selfRating), cols[1], ry + 15, { size: 8.5 });
      pdf.text(f1(a.score), cols[2], ry + 15, { size: 8.5, font: 'B' });
      pdf.text(bandLabel(a.score), cols[3], ry + 15, { size: 8.5, color: GREY, maxWidth: pdf.W - M - cols[3] });
    });
    pdf.text(t('check.disclaimer'), M, pdf.H - 70, { size: 7, color: MUTED, maxWidth: pdf.W - 2 * M });
    // one section per skill (needs the full result kept on this device)
    if (S) S.areas.forEach(function (a) {
      var s = c.skill[a.id], col = s.color, fg = onColor(col);
      fl.onNewPage = function (F) { pdf.rect(0, 0, pdf.W, 34, { fill: col }); pdf.text(ml(s.label), M, 22, { font: 'B', size: 10, color: fg }); F.y = 52; };
      fl.page(true);
      pdf.rect(0, 0, pdf.W, 110, { fill: col });
      pdf.text(ml(s.label), M, 54, { font: 'B', size: 24, color: fg });
      pdf.text(bandLabel(a.score) + ' · ' + t('check.range', { s: f1(a.score), a: f1(a.ciLow), b: f1(a.ciHigh) }), M, 80, { size: 11, color: fg });
      ringPdf(pdf, pdf.W - M - 34, 55, 30, a.score * 10, fg, U.mix(col, fg === '#ffffff' ? '#ffffff' : '#000000', 0.3), 7);
      pdf.text(f1(a.score), pdf.W - M - 34, 61, { font: 'B', size: 15, color: fg, align: 'center' });
      fl.y = 130;
      fl.para(ml((c.descriptors[a.id] || [])[E.band(a.score).n - 1]), { size: 9.5 });
      if (a.selfRating !== null) fl.para(t('report.selfLine', { n: a.selfRating, band: t('band.' + E.band(a.selfRating).key) }) + ' ' + ml((c.descriptors[a.id] || [])[E.band(a.selfRating).n - 1]), { size: 9, color: GREY });
      fl.gap(8); fl.h2(t('check.byTopic'));
      a.byTopic.forEach(function (x) { fl.ensure(20); var tp = c.topic[x.key], u = c.unit[x.key]; barRow(pdf, M, fl.y, fl.w, tp ? ml(tp.title) : u ? ml(u.title) : x.key, x.mean, col, Math.round(x.mean * 100) + '% · ' + x.n, 230); fl.y += 19; });
      fl.gap(8); fl.h2(t('report.answers'));
      ck.responses.filter(function (r) { return r.area === a.id; }).forEach(function (r, i) {
        var item = c.checkItems.filter(function (x) { return x.id === r.itemId; })[0]; if (!item) return;
        var your = r.confidence === 'none' ? t('stake.none') : item.type === 'single' ? optText(c, item, item.options[r.response.choice], co) : item.type === 'order' ? r.response.order.map(function (k) { return item.options[k]; }).join(' ') : r.response.text;
        var right = item.type === 'single' ? optText(c, item, item.options[+item.answer], co) : item.type === 'order' ? String(item.answer).split('|').map(function (k) { return item.options[+k]; }).join(' ') : String(item.answer).split('|')[0];
        var lines = pdf.wrap((i + 1) + '. ' + describe(c, item, co), 'B', 8.8, fl.w - 60);
        fl.ensure(16 + lines.length * 12 + 26);
        var kind = r.score >= 0.999 ? GOOD : r.score > 0 ? WARN : r.confidence === 'none' ? MUTED : BAD;
        pdf.circle(M + 5, fl.y + 6, 4, { fill: kind });
        lines.forEach(function (l) { pdf.text(l, M + 16, fl.y + 9, { font: 'B', size: 8.8 }); fl.y += 12; });
        pdf.text(t('report.yours') + ' ' + (your || '–') + '  ·  ' + t('stake.' + r.confidence), M + 16, fl.y + 8, { size: 8.2, color: GREY, maxWidth: fl.w - 20 });
        fl.y += 12;
        if (r.score < 0.999) { pdf.text(t('fb.answer') + ' ' + right, M + 16, fl.y + 8, { size: 8.2, color: GOOD, font: 'B', maxWidth: fl.w - 20 }); fl.y += 12; }
        fl.y += 6;
      });
    });
    fl.onNewPage = null;
    fl.page(true);
    pdf.rect(0, 0, pdf.W, 90, { fill: '#0b0b0f' });
    pdf.text(t('report.method'), M, 56, { font: 'B', size: 19, color: '#ffffff' });
    fl.y = 116;
    ['report.m1', 'report.m2', 'report.m3', 'report.m4'].forEach(function (k) { fl.para(t(k), { size: 9.5 }); fl.gap(6); });
    footer(pdf, 'PolyglotR · ' + t('report.checkTitle') + ' · ' + p.name + ' · ' + U.fmtDate(ck.finishedAt || Date.now()));
    return pdf.toBlob();
  }

  return { progress: progress, check: check };
})();

/* ==========================================================================
   60-app.js: application shell: router, navigation, course switcher, learner
   chips (streak, XP, daily goal, saving), theme, sound and shared view helpers.
   (Structure adapted from QuantSkill's shell.)
   ========================================================================== */
PG.views = {};
PG.app = (function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine, L = PG.learner, t = PG.i18n.t, ml = PG.i18n.ml;

  var S = { root: null, content: null, transport: null, mode: 'html', view: null, route: '', params: [] };

  // [pattern, view, {login, focus}]
  var ROUTES = [
    [/^$/, 'home'], [/^welcome$/, 'setup', { login: true }], [/^setup(?:\/(course))?$/, 'setup', { login: true }],
    [/^path$/, 'path', { login: true }], [/^lesson\/(.+)$/, 'player', { login: true, focus: true }],
    [/^practice$/, 'practice', { login: true }], [/^practice\/(\w+)$/, 'player', { login: true, focus: true }],
    [/^vocab(?:\/(\w+))?$/, 'vocab', { login: true }], [/^cards$/, 'cards', { login: true }],
    [/^speak(?:\/(\w+))?$/, 'speak', { login: true }], [/^progress$/, 'progress', { login: true }],
    [/^check$/, 'checkSetup', { login: true }], [/^check\/predict$/, 'checkPredict', { login: true }],
    [/^check\/quiz$/, 'checkQuiz', { login: true, focus: true }], [/^check\/results(?:\/(.+))?$/, 'checkResults', { login: true }],
    [/^class$/, 'class'], [/^settings$/, 'settings', { login: true }], [/^about$/, 'about'],
    [/^edit(?:\/(\w+))?$/, 'editor', { login: true }], [/^media(?:\/(\w+))?$/, 'media', { login: true }], [/^play\/(.+)$/, 'mediaPlay', { login: true }]
  ];
  var NAV = [['path', 'nav.path', 'path'], ['vocab', 'nav.vocab', 'book'], ['cards', 'nav.cards', 'cards'],
    ['practice', 'nav.practice', 'bolt'], ['speak', 'nav.speak', 'mic'], ['progress', 'nav.progress', 'chart'], ['media', 'nav.media', 'music']];

  // ------------------------------------------------------------------ helpers
  function btn(label, opts) {
    opts = opts || {};
    var b = h('button.pg-btn' + (opts.kind ? '.is-' + opts.kind : '') + (opts.size ? '.is-' + opts.size : '') + (opts.cls ? '.' + opts.cls : ''),
      { type: 'button', onclick: opts.onClick, disabled: opts.disabled || null, title: opts.title || null, 'aria-label': opts.aria || null, id: opts.id || null },
      opts.icon && !opts.iconRight ? U.svg(PG.icons[opts.icon]) : null, label ? h('span', label) : null, opts.icon && opts.iconRight ? U.svg(PG.icons[opts.icon]) : null,
      opts.kbd ? h('kbd', opts.kbd) : null);
    if (opts.magnetic) PG.fx.magnetic(b);
    return b;
  }
  function styleOf(c, c2) {
    c2 = c2 || c;
    return { '--cat': c, '--cat2': c2, '--cat-soft': U.mix(c, '#ffffff', 0.86), '--cat-ink': U.inkFor(c), '--cat-fill': U.fillFor(c), '--cat2-fill': U.fillFor(c2) };
  }
  function skillStyle(id) { var s = S.content.skill[id] || { color: '#0071e3', color2: '#7c3aed' }; return styleOf(s.color, s.color2); }
  function skillIcon(id) { var s = S.content.skill[id]; return U.svg(PG.icons[(s && s.icon) || 'sparkle']); }
  function unitStyle(u) { return styleOf(u.color, u.color2); }
  function objStyle(o) { return styleOf(o.color, o.color2); }
  /** A unit's or an objective's icon on its colour gradient (line icons: the interface uses no emoji). */
  function unitIcon(u, cls) { return h('span.pg-unit-icon' + (cls ? '.' + cls : ''), { style: unitStyle(u), 'aria-hidden': 'true' }, U.svg(PG.icons[u.icon] || PG.icons.book)); }
  function objIcon(o, cls) { return h('span.pg-obj-icon' + (cls ? '.' + cls : ''), { style: objStyle(o), title: ml(o.title) }, U.svg(PG.icons[o.icon] || PG.icons.target)); }
  var LICENSE = { cc0: 'CC0', pdm: 'Public domain', by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nc': 'CC BY-NC', 'by-nc-sa': 'CC BY-NC-SA', pexels: 'Pexels License', pixabay: 'Pixabay Content License', unsplash: 'Unsplash License' };
  function licenseName(code) { return code === 'own' ? t('photo.own') : LICENSE[code] || code; }
  /** One line of credit for a photo: creator, licence, collection. */
  function photoCredit(p) { return [p.creator, licenseName(p.license), p.provider].filter(Boolean).join(' · '); }
  /** A word's photo (4:3, cropped to fill its box); null without one. */
  function photo(p, cls) {
    if (!p) return null;
    var img = h('img', { src: p.src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
    var box = h('span.pg-photo' + (cls ? '.' + cls : ''), { title: photoCredit(p) }, img);
    img.addEventListener('error', function () { box.classList.add('is-broken'); });
    return box;
  }
  function langStyle(id) { var l = S.content.lang[id] || {}; return styleOf(l.color || '#0071e3', l.color2); }
  function langTile(id, cls) { var l = S.content.lang[id] || { tile: id }; return h('span.pg-lang-tile' + (cls ? '.' + cls : ''), { style: langStyle(id), title: S.content.langName(id) }, l.tile); }
  function fmtScore(v) { return v === null || v === undefined || isNaN(v) ? '–' : PG.i18n.num(+v, 1); }
  function bandName(score) { return t('band.' + E.band(U.clamp(+score || 0, 0, 10)).key); }
  function gapChip(gap) {
    if (gap === null || gap === undefined) return h('span.pg-chip', t('check.noSelf'));
    gap = Math.round(gap * 10) / 10;
    if (gap >= 1) return h('span.pg-chip.is-bad', U.svg(PG.icons.up), t('check.over', { x: '+' + gap.toFixed(1) }));
    if (gap <= -1) return h('span.pg-chip.is-info', U.svg(PG.icons.down), t('check.under', { x: gap.toFixed(1) }));
    return h('span.pg-chip.is-good', U.svg(PG.icons.check), t('check.accurate'));
  }
  function section(cls, kids) { return h('section.pg-section' + (cls ? '.' + cls : ''), kids); }
  function course() { var st = L.settings(); return { native: st.native, target: st.target, key: L.courseKey() }; }
  /** Text in a given language, tagged so the browser uses the right font and direction. */
  function lt(text, lang, cls) {
    var l = S.content.lang[lang] || {}, sc = +l.scale || 1;
    // non-Latin scripts (Chinese, and later Hindi, Arabic...) are drawn larger so their characters are easy to tell apart
    // the direction is always set, so that e.g. "Tudo bem?" keeps its question mark at the end on a right-to-left page
    return h('span' + (cls ? '.' + cls : '') + (sc !== 1 ? '.pg-lt.is-scaled' : ''), { lang: l.bcp47 || lang, dir: l.dir === 'rtl' ? 'rtl' : 'ltr',
      style: sc !== 1 ? { '--lt': sc } : null }, text);
  }
  function speakBtn(text, lang, opts) {
    opts = opts || {};
    if (!text || !PG.speech.canSpeak(lang)) return null;
    var b = h('button.pg-speak' + (opts.big ? '.is-big' : '') + (opts.slow ? '.is-slow' : '') + (opts.syll ? '.is-syll' : ''), { type: 'button',
      'aria-label': opts.syll ? t('a11y.listenSyll') : opts.slow ? t('a11y.listenSlow') : t('a11y.listen'), title: opts.syll ? t('a11y.listenSyll') : null,
      onclick: function (e) {
        e.stopPropagation(); b.classList.add('is-playing');
        var o = { slow: opts.slow, explicit: true };
        (opts.syll ? PG.speech.speakSyllables(text, lang, o) : PG.speech.speak(text, lang, o)).then(function () { b.classList.remove('is-playing'); });
        if (PG.usage) PG.usage.track('audio', { what: opts.syll ? 'syllables' : opts.slow ? 'slow' : 'play' });
      } },
      U.svg(PG.icons[opts.syll ? 'grip' : opts.slow ? 'turtle' : 'sound']));
    return b;
  }
  /** Speaker buttons of a prompt: normal, slow and (Chinese, several syllables) one syllable at a time. */
  function speakSet(text, lang, big) {
    var many = lang === 'zh' && PG.speech.syllables(text, lang).length > 1;
    return [speakBtn(text, lang, { big: big }), speakBtn(text, lang, { slow: true }), many ? speakBtn(text, lang, { syll: true }) : null];
  }
  /** Interface language: the learner's choice, otherwise the language they speak (or the device's before sign-in). */
  function uiLang() {
    var p = L.profile(), st = p ? L.settings() : null;
    return (st && st.uiLang) || (st && st.native) || U.store.get('uiLang', 'en');
  }
  function applyUiLang() { if (PG.i18n.get() !== uiLang()) PG.i18n.set(uiLang()); }
  function setUiLang(l) {
    var p = L.profile();
    if (p) { var st = L.settings(); if (l && l !== st.native) st.uiLang = l; else delete st.uiLang; L.touch(); }
    var eff = l || uiLang();
    U.store.set('uiLang', eff); U.store.set('uiLangPicked', !!l);
    PG.i18n.set(eff);
    if (PG.usage) PG.usage.track('ui_lang', { lang: PG.i18n.get() });
    var banner = U.$('.pg-offline', S.root);
    if (banner) { banner.querySelector('strong').textContent = t('offline.title'); banner.querySelector('strong + span').textContent = t('offline.body'); banner.querySelector('.pg-btn span').textContent = t('offline.reload'); }
    paintNav(); render();
  }
  /** Globe menu: every interface language, by its own name. */
  function uiLangBtn() {
    var cur = PG.i18n.get();
    var b = h('button.pg-icon-btn.pg-uilang-btn', { type: 'button', 'aria-label': t('nav.uiLang'), title: t('nav.uiLang') }, U.svg(PG.icons.globe),
      h('span.pg-uilang-code', cur.toUpperCase()));
    return menu(b, [{ head: t('nav.uiLang') }].concat(PG.i18n.available().map(function (l) {
      var lg = S.content.lang[l] || { endonym: l };
      return { label: lg.endonym, on: l === cur, tile: langTile(l, 'is-sm'), onClick: function () { setUiLang(l); } };
    })), 'pg-uilang-menu');
  }
  /** One switch for everything that plays by itself: spoken prompts, autoplay and sound effects (nav bar and lesson bar). */
  function muteBtn() {
    var muted = PG.speech.isMuted();
    var b = h('button.pg-icon-btn.pg-sound-btn' + (muted ? '.is-muted' : ''), { type: 'button', 'aria-pressed': String(muted),
      'aria-label': muted ? t('nav.unmute') : t('nav.mute'), title: muted ? t('nav.unmuteTitle') : t('nav.muteTitle'),
      onclick: function (e) {
        e.stopPropagation();
        var m = PG.speech.setMuted(!PG.speech.isMuted());
        PG.ui.toast(m ? t('nav.mutedToast') : t('nav.unmutedToast'), m ? null : 'good', 2200);
        if (!m) PG.fx.sound.play('click');
        if (PG.usage) PG.usage.track('mute', { on: m });
        U.$$('.pg-sound-btn').forEach(function (x) { x.parentNode.replaceChild(muteBtn(), x); });
      } }, U.svg(muted ? PG.icons.mute : PG.icons.sound));
    return b;
  }
  /** Speed pill (1x, 0.75x, 0.5x) for the voice of a language; the choice is saved with the learner's settings. */
  function speedBtn(lang) {
    if (!PG.speech.canSpeak(lang)) return null;
    var label = function () { var v = PG.speech.speedFor(lang); return (v === 1 ? '1' : PG.i18n.num(v, String(v).length - 2)) + '×'; };
    var b = h('button.pg-speed-btn', { type: 'button', title: t('speed.title'), 'aria-label': t('speed.title'),
      onclick: function (e) {
        e.stopPropagation();
        var v = PG.speech.nextSpeed(lang), st = L.settings();
        st.speed = Object.assign({}, st.speed || {}); st.speed[lang] = v; L.touch();
        U.$$('.pg-speed-btn').forEach(function (x) { x.lastChild.textContent = label(); x.classList.toggle('is-slow', v < 1); });
        PG.speech.speak(S.content.word.thanks ? S.content.word.thanks.t[lang] : '', lang, { explicit: true });
        if (PG.usage) PG.usage.track('speed', { lang: lang, v: v });
      } }, U.svg(PG.icons.timer), h('span', label()));
    b.classList.toggle('is-slow', PG.speech.speedFor(lang) < 1);
    return b;
  }

  // -------------------------------------------------------------- routing
  function parse() {
    var hsh = decodeURIComponent((location.hash || '').replace(/^#\/?/, '').split('?')[0]);
    for (var i = 0; i < ROUTES.length; i++) { var m = hsh.match(ROUTES[i][0]); if (m) return { path: hsh, view: ROUTES[i][1], opts: ROUTES[i][2] || {}, params: m.slice(1) }; }
    return { path: '', view: 'home', opts: {}, params: [] };
  }
  function go(path) {
    var target = '#/' + path;
    if (location.hash === target || (!location.hash && path === '')) render(); else location.hash = target;
  }
  function render() {
    var r = parse();
    if (r.opts.login && !L.profile()) { r = { path: '', view: 'home', opts: {}, params: [] }; if (location.hash && location.hash !== '#/') history.replaceState(null, '', '#/'); }
    if (r.view === 'home' && !L.profile()) r.view = 'landing';
    // the one-time setup comes first (new learners), and a course never set up opens with its own setup
    var need = L.profile() ? L.needsSetup() : null;
    if (need && r.view !== 'setup' && (need === 'full' ? ['settings', 'about', 'class'].indexOf(r.view) < 0 && r.view.indexOf('check') !== 0 : ['home', 'path'].indexOf(r.view) >= 0)) {
      r = { path: need === 'full' ? 'setup' : 'setup/course', view: 'setup', opts: { login: true }, params: need === 'full' ? [] : ['course'] };
      history.replaceState(null, '', '#/' + r.path);
    }
    var viewFn = PG.views[r.view];
    if (!viewFn) return;
    S.route = r.path; S.params = r.params;
    var main = U.$('.pg-main', S.root);
    var swap = function () {
      if (S.view && S.view.destroy) try { S.view.destroy(); } catch (e) { /* ignore */ }
      PG.speech.stop();
      U.clear(main);
      var v = viewFn(ctx()) || {};
      S.view = v;
      main.appendChild(v.el || h('div'));
      S.root.classList.toggle('is-focus', !!(r.opts.focus || v.focus));
      document.documentElement.classList.toggle('pg-focus', !!(r.opts.focus || v.focus));   // toasts move to the top, away from the answer dock
      S.root.setAttribute('data-route', r.view);
      if (PG.usage) PG.usage.setView(r.view);
      paintNav();
      if (!v.keepScroll) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (v.mount) v.mount();
      PG.fx.reveal(main);
      var nav = NAV.filter(function (n) { return r.path.split('/')[0] === n[0]; })[0];
      document.title = 'PolyglotR · ' + (nav ? t(nav[1]) : t('app.tagline'));
    };
    var done = false, first = !S.view, t0 = PG.perf.now();
    var safe = function () {
      if (done) return; done = true;
      try {
        swap();
        requestAnimationFrame(function () { requestAnimationFrame(function () { afterView(r.view, PG.perf.now() - t0, first); }); });
      } catch (err) {
        console.error('PolyglotR view error (' + r.view + '):', err);
        U.clear(main).appendChild(h('div.pg-page.pg-empty', h('h1.pg-h1', t('app.errorTitle')), h('p.pg-lede', err.message),
          btn(t('app.backHome'), { kind: 'primary', onClick: function () { go(''); } })));
      }
    };
    if (document.startViewTransition && !U.reducedMotion() && !PG.perf.lite() && S.view && !S.vt && !document.hidden) {
      try {
        var vt = S.vt = document.startViewTransition(safe);
        var clr = function () { if (S.vt === vt) S.vt = null; };
        vt.finished.then(clr, clr);
        if (vt.ready) vt.ready.catch(function () { /* skipped */ });
        setTimeout(safe, 400);
      } catch (e) { S.vt = null; safe(); }
    } else {
      main.classList.remove('pg-enter'); safe();
      requestAnimationFrame(function () { main.classList.add('pg-enter'); });   // no forced reflow: the entrance restarts on the next frame
    }
  }
  /** Telemetry: render time of every view, a frame-rate sample after start-up and after effect-heavy views. */
  var SAMPLED = { landing: 1, home: 1, path: 1, progress: 1, checkResults: 1 };
  function afterView(view, ms, first) {
    PG.perf.view(view, ms);
    if (first) {
      PG.perf.mark('firstView');
      setTimeout(function () {
        PG.perf.sample('idle', 2000).then(function (s) {
          PG.perf.tune(s);
          var rep = PG.perf.remember();
          if (S.transport.telemetry) S.transport.telemetry('boot', rep).catch(function () { /* best effort */ });
        });
      }, 700);
    } else if (SAMPLED[view]) setTimeout(function () { PG.perf.sample('view:' + view, 1200).then(PG.perf.tune); }, 350);
  }
  function ctx() {
    return { S: S, go: go, content: S.content, transport: S.transport, learner: L, h: h, U: U, E: E, t: t, ml: ml, btn: btn, skillStyle: skillStyle,
      skillIcon: skillIcon, unitStyle: unitStyle, objStyle: objStyle, unitIcon: unitIcon, objIcon: objIcon, photo: photo, photoCredit: photoCredit, licenseName: licenseName, langStyle: langStyle, langTile: langTile, styleOf: styleOf, fmtScore: fmtScore, bandName: bandName,
      gapChip: gapChip, section: section, course: course, lt: lt, speakBtn: speakBtn, speakSet: speakSet, speedBtn: speedBtn, muteBtn: muteBtn, setUiLang: setUiLang, uiLang: uiLang, rerender: render, params: S.params };
  }

  // ----------------------------------------------------------------- theme
  function applyTheme(th) {
    var dark = th === 'auto' ? !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) : th === 'dark';
    S.root.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.documentElement.classList.toggle('pg-dark', dark);
  }
  /** Theme: 'auto' (follows the system), 'light' or 'dark'; remembered on this device. */
  function setTheme(th) { U.store.set('theme', th); applyTheme(th); paintNav(); }
  function toggleTheme() { var cur = S.root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; U.store.set('theme', cur); applyTheme(cur); paintNav(); }

  // ------------------------------------------------------------------ shell
  var navEls = {};
  function shell() {
    var nav = h('header.pg-nav',
      h('div.pg-nav-inner',
        h('a.pg-brand', { href: '#/', 'aria-label': 'PolyglotR' }, h('span.pg-brand-logo', { html: PG.icons.logo }), h('span', 'PolyglotR')),
        navEls.links = h('nav.pg-nav-links', { 'aria-label': 'Main' }),
        navEls.actions = h('div.pg-nav-actions')));
    navEls.sheet = h('nav.pg-menu-sheet', { 'aria-label': 'Mobile' });
    nav.appendChild(navEls.sheet);
    var bg = h('div.pg-bg', { 'aria-hidden': 'true' }, h('div.pg-blob.b1'), h('div.pg-blob.b2'), h('div.pg-blob.b3'), h('div.pg-grain'));
    var main = h('main.pg-main', { id: 'pg-main', tabindex: '-1' });
    navEls.foot = h('footer.pg-footer');
    navEls.tabbar = h('nav.pg-tabbar', { 'aria-label': t('nav.tabs') });
    U.clear(S.root);
    S.root.classList.add('pg');
    S.root.appendChild(bg); S.root.appendChild(nav); S.root.appendChild(main); S.root.appendChild(navEls.foot); S.root.appendChild(navEls.tabbar);
    var banner = h('div.pg-offline', { role: 'alert' },
      h('span.pg-offline-dot'),
      h('div', h('strong', t('offline.title')), h('span', t('offline.body'))),
      btn(t('offline.reload'), { kind: 'white', size: 'sm', icon: 'redo', onClick: function () { window.location.reload(); } }));
    S.root.appendChild(banner);
    S.transport.on('offline', function () { banner.classList.add('is-on'); });
    S.transport.on('online', function () { banner.classList.remove('is-on'); PG.ui.toast(t('offline.back'), 'good'); L.save(true); });
    var lastSent = 0;
    document.addEventListener('visibilitychange', function () {
      document.documentElement.classList.toggle('pg-hidden', document.hidden);    // pauses background animations
      if (document.hidden && S.transport.telemetry && Date.now() - lastSent > 60000) { lastSent = Date.now(); S.transport.telemetry('session', PG.perf.report()).catch(function () { /* best effort */ }); }
    });
    var onScroll = function () { S.root.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    document.addEventListener('click', function (e) { if (!e.target.closest('.pg-menu-wrap')) U.$$('.pg-menu-wrap.is-open', S.root).forEach(function (m) { m.classList.remove('is-open'); }); });
  }
  function menu(trigger, items, cls) {
    var wrap = h('div.pg-menu-wrap' + (cls ? '.' + cls : ''));
    var pop = h('div.pg-popover', { role: 'menu' }, items.map(function (it) {
      if (it === '-') return h('hr');
      if (it.head) return h('div.pg-popover-head', it.head);
      return h('button.pg-popover-item' + (it.on ? '.is-on' : ''), { type: 'button', role: 'menuitem', onclick: function () { wrap.classList.remove('is-open'); it.onClick(); } },
        it.tile || (it.icon ? U.svg(PG.icons[it.icon]) : null), h('span', it.label), it.note ? h('small', it.note) : null);
    }));
    trigger.addEventListener('click', function (e) { e.stopPropagation(); var open = !wrap.classList.contains('is-open'); U.$$('.pg-menu-wrap.is-open', S.root).forEach(function (m) { m.classList.remove('is-open'); }); wrap.classList.toggle('is-open', open); });
    wrap.appendChild(trigger); wrap.appendChild(pop);
    return wrap;
  }
  function paintNav() {
    if (!navEls.links) return;
    var p = L.profile(), path = S.route.split('/')[0];
    U.clear(navEls.links); U.clear(navEls.sheet); U.clear(navEls.actions); U.clear(navEls.tabbar);
    S.root.classList.toggle('has-tabbar', !!p);
    document.documentElement.classList.toggle('pg-tabbar-on', !!p);
    if (p) NAV.forEach(function (n) {
      var on = path === n[0] || (n[0] === 'practice' && S.route.indexOf('lesson/') === 0 && false);
      navEls.links.appendChild(h('a.pg-nav-link' + (on ? '.is-active' : ''), { href: '#/' + n[0] }, t(n[1])));
      // phones: a bottom tab bar within thumb reach (the top links are hidden there)
      navEls.tabbar.appendChild(h('a.pg-tab-item' + (on ? '.is-active' : ''), { href: '#/' + n[0], 'aria-current': on ? 'page' : null }, U.svg(PG.icons[n[2]]), h('span', t('tab.' + n[0]))));
      navEls.sheet.appendChild(h('a.pg-nav-link' + (on ? '.is-active' : ''), { href: '#/' + n[0], onclick: function () { S.root.classList.remove('is-menu'); } }, U.svg(PG.icons[n[2]]), t(n[1])));
    });
    var A = navEls.actions;
    if (p) {
      var c = course(), st = L.settings();
      var courseBtn = h('button.pg-course-pill', { type: 'button', 'aria-label': t('nav.course') }, langTile(c.native, 'is-sm'), U.svg(PG.icons.arrow), langTile(c.target, 'is-sm'));
      var items = [{ head: t('nav.learning') }];
      S.content.enabled.filter(function (l) { return l !== c.native; }).forEach(function (l) {
        items.push({ tile: langTile(l, 'is-sm'), label: S.content.langName(l), on: l === c.target, onClick: function () { L.setCourse(null, l); if (L.needsSetup()) go('setup/course'); else render(); } });
      });
      items.push('-', { head: t('nav.ispeak') });
      S.content.enabled.forEach(function (l) {
        items.push({ tile: langTile(l, 'is-sm'), label: S.content.langName(l, l), on: l === c.native, onClick: function () { L.setCourse(l, null); if (L.needsSetup()) go('setup/course'); else render(); } });
      });
      var soon = S.content.languages.filter(function (l) { return !l.enabled; });
      if (soon.length) items.push('-', { head: t('nav.soon') + ': ' + soon.map(function (l) { return l.endonym; }).join(' · ') });
      A.appendChild(menu(courseBtn, items, 'pg-course-menu'));
      var goal = st.goal || 20, today = L.todayXp();
      var ring = PG.fx.ring({ value: Math.min(100, 100 * today / goal), size: 26, stroke: 3.5, color: '#f97316', color2: '#f43f5e', label: '', autoplay: true });
      A.appendChild(h('a.pg-chip.pg-streak-chip' + (L.goalMet() ? '.is-done' : ''), { href: '#/progress', title: t('nav.streakTitle', { n: L.streak(), x: today, goal: goal }) },
        ring, U.svg(PG.icons.flame), h('strong', String(L.streak()))));
      A.appendChild(h('a.pg-chip.pg-xp-chip', { href: '#/progress', title: t('nav.xpTitle') }, U.svg(PG.icons.gem), h('strong', PG.i18n.num(p.xp || 0))));
      A.appendChild(h('span.pg-save-dot.is-' + L.status(), { title: t('save.' + L.status()) }));
      var avatar = h('button.pg-avatar', { type: 'button', 'aria-label': t('nav.account') }, (p.name || '?').charAt(0).toUpperCase());
      A.appendChild(menu(avatar, [
        { head: p.name },
        { icon: 'compass', label: t('nav.check'), onClick: function () { go('check'); } },
        { icon: 'school', label: t('nav.class'), onClick: function () { go('class'); } },
        { icon: 'gear', label: t('nav.settings'), onClick: function () { go('settings'); } },
        { icon: 'pen', label: t('nav.edit'), onClick: function () { go('edit'); } },
        { icon: 'info', label: t('nav.about'), onClick: function () { go('about'); } },
        '-',
        { icon: 'logout', label: t('nav.logout'), onClick: function () { L.logout(); go(''); } }
      ], 'pg-account-menu'));
    }
    A.appendChild(h('button.pg-icon-btn.pg-menu-btn', { type: 'button', 'aria-label': t('nav.menu'), onclick: function () { S.root.classList.toggle('is-menu'); } }, U.svg(PG.icons.grip)));
    A.appendChild(uiLangBtn());
    A.appendChild(muteBtn());
    // theme switch: the icon and a small word say which mode a click turns on (sun: light, moon: dark)
    var isDark = S.root.getAttribute('data-theme') === 'dark';
    A.appendChild(h('button.pg-icon-btn.pg-theme-btn', { type: 'button', 'aria-label': t(isDark ? 'nav.themeToLight' : 'nav.themeToDark'),
      title: t(isDark ? 'nav.themeToLight' : 'nav.themeToDark'), 'data-mode': isDark ? 'dark' : 'light', onclick: toggleTheme },
      U.svg(isDark ? PG.icons.sun : PG.icons.moon), h('span.pg-theme-label', t(isDark ? 'nav.themeLight' : 'nav.themeDark'))));
    U.clear(navEls.foot).appendChild(h('div.pg-footer-inner',
      h('div', h('strong', 'PolyglotR'), ' · ' + t('app.tagline') + ' · v' + PG.version),
      h('div', t('footer.mode.' + S.mode) + ' · ' + t('footer.curriculum', { v: S.content.version, w: S.content.words.length, s: S.content.sentences.length, i: S.content.checkCount() }))));
  }

  // ------------------------------------------------------------------- boot
  function boot(root) {
    S.root = root;
    S.transport = PG.transport.create(root);
    S.mode = S.transport.mode;
    PG.usage.init(S.transport);
    PG.pwa.register(S.mode);
    document.documentElement.classList.toggle('pg-standalone', PG.pwa.standalone());
    document.documentElement.classList.add('pg-host', 'pg-host-' + S.mode);
    applyTheme(U.store.get('theme', 'auto'));
    if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { applyTheme(U.store.get('theme', 'auto')); paintNav(); });
    PG.perf.mark('boot');
    PG.perf.initEffects();
    root.classList.add('pg', 'is-loading');
    root.innerHTML = '<div class="pg-boot"><div class="pg-boot-logo">' + PG.icons.logo + '</div><div class="pg-boot-text">PolyglotR</div></div>';
    // the voice list is not awaited (some devices take a second or never announce it): views that need a voice repaint when it arrives
    var voiceBefore = null;
    PG.speech.ready().then(function () {
      if (!S.content || !L.profile()) return;
      var c = course(), now = PG.speech.canSpeak(c.target);
      if (now !== voiceBefore && !S.root.classList.contains('is-focus') && ['speak', 'practice', 'cards', 'home', 'vocab'].indexOf(S.root.getAttribute('data-route')) >= 0) render();
    });
    return S.transport.ready().then(function (content) {
      S.content = content;
      PG.perf.mark('content');
      PG.i18n.load(S.content.ui, S.content.languages);
      // first visit: the browser's languages (navigator.languages) give the first guess; a language picked once is kept
      var forced = (location.search.match(/[?&](?:lang|ui)=([a-z]{2})/) || [])[1];
      S.detected = PG.i18n.detect();
      PG.i18n.set(forced && PG.i18n.available().indexOf(forced) >= 0 ? forced : U.store.get('uiLang', S.detected));
      if (forced) { U.store.set('uiLang', PG.i18n.get()); U.store.set('uiLangPicked', true); }
      L.init(S.transport, S.content);
      L.on(function (ev, data) {
        if ((ev === 'login' || ev === 'course') && L.profile()) S.content.setTarget(L.settings().target);
        if (ev === 'status' || ev === 'xp' || ev === 'course' || ev === 'login' || ev === 'logout') paintNav();
        if (ev === 'badges') data.forEach(function (b, i) { setTimeout(function () { PG.ui.toast(t('badge.earned', { name: t('ach.' + b) }), 'good', 3600); PG.fx.sound.play('levelup'); }, 600 + i * 900); });
        if (ev === 'goal') { PG.ui.toast(t('goal.met', { n: data }), 'fire', 4000); PG.fx.confetti({ count: 120, y: 0.2 }); }
        if (ev === 'login') {
          var st = L.settings(); PG.speech.configure({ speed: st.speed || {}, voices: st.voices || {} }); applyScriptSize(st.scriptSize || 1);
          if (!st.uiLang && U.store.get('uiLangPicked', false) && U.store.get('uiLang', '') !== st.native) { st.uiLang = U.store.get('uiLang'); L.touch(); }
        }
        if (ev === 'login' || ev === 'logout' || ev === 'edits') S.content.applyEdits(ev === 'logout' ? [] : L.edits());
        if (ev === 'edits') paintNav();             // corrected interface texts show at once
        if (ev === 'login' || ev === 'course') applyUiLang();
      });
      root.classList.remove('is-loading');
      shell();
      window.addEventListener('hashchange', render);
      var auto = S.transport.user || U.store.get('lastLearner', null);   // signed-in user (Connect), or the last learner on this device until they log out
      var first = function () { voiceBefore = L.profile() ? PG.speech.canSpeak(course().target) : null; render(); return S; };
      if (auto) return L.login(auto).then(first, first);
      first();
      return S;
    }).catch(function (err) {
      console.error(err);
      root.classList.remove('is-loading');
      root.innerHTML = '<div class="pg-boot is-error"><div class="pg-boot-logo">' + PG.icons.logo + '</div><h2>PolyglotR could not start</h2><p>' + U.esc(err.message) + '</p></div>';
    });
  }

  /** Extra size of non-Latin scripts (Settings > Character size), on top of each language's own scale. */
  function applyScriptSize(v) { document.documentElement.style.setProperty('--pg-script-boost', String(+v || 1)); }
  return { boot: boot, go: go, render: render, state: S, paintNav: paintNav, ctx: ctx, btn: btn, applyScriptSize: applyScriptSize, setUiLang: setUiLang, uiLang: uiLang, setTheme: setTheme };
})();

/* ==========================================================================
   61-landing.js: the product page with sign-in (learners enter a name, as in
   the first PolyglotR draft) and the first-run welcome (languages, daily goal,
   placement).
   ========================================================================== */
(function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine;

  function nameForm(ctx, opts) {
    var t = ctx.t, L = ctx.learner;
    var input = h('input.pg-input.pg-name-input', { type: 'text', placeholder: t('login.placeholder'), autocomplete: 'given-name', maxlength: 30, 'aria-label': t('login.name'), value: opts && opts.value || '' });
    var err = h('p.pg-form-error', { role: 'alert' });
    var go = ctx.btn(t('login.go'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, onClick: submit });
    function submit() {
      var nm = input.value;
      if (!E.validName(nm)) { err.textContent = t('login.badName'); input.classList.add('is-invalid'); input.focus(); return; }
      go.disabled = true; go.classList.add('is-loading'); err.textContent = '';
      var seen = PG.i18n.get();
      L.login(nm).then(function (r) {
        if (r.status === 'new' && seen !== L.settings().native && !L.settings().uiLang) ctx.setUiLang(seen);
        PG.ui.toast(r.status === 'new' ? t('login.welcomeNew', { name: r.profile.name }) : t('login.welcomeBack', { name: r.profile.name }), 'good', 3200);
        var need = L.needsSetup();
        ctx.go(need === 'full' ? 'setup' : need === 'course' ? 'setup/course' : '');
      }, function (e) {
        go.disabled = false; go.classList.remove('is-loading');
        err.textContent = e.message === 'bad_name' ? t('login.badName') : e.message;
      });
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    input.addEventListener('input', function () { input.classList.remove('is-invalid'); err.textContent = ''; });
    var recent = ctx.transport.list().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }).slice(0, 5);
    return h('div.pg-login.pg-reveal',
      h('label.pg-login-row', input, go),
      err,
      recent.length ? h('div.pg-login-recent', h('small', t('login.recent')), recent.map(function (p) {
        return h('button.pg-preset', { type: 'button', onclick: function () { input.value = p.name; submit(); } }, p.name);
      })) : null,
      h('p.pg-login-note', U.svg(PG.icons[ctx.transport.persistent ? 'lock' : 'doc']), ctx.transport.persistent ? t('login.noteServer') : t('login.noteDevice')));
  }

  /** The interface language, first thing on the product page: every interface language by its own name.
      The browser's languages give the first guess (PG.i18n.detect); a pick is remembered on this device. */
  function uiLangPicker(ctx) {
    var t = ctx.t, c = ctx.content, cur = PG.i18n.get(), picked = U.store.get('uiLangPicked', false);
    var auto = !picked && ctx.S.detected === cur;
    return h('div.pg-hero-langs.pg-reveal', { role: 'group', 'aria-label': t('landing.uiLang') },
      h('div.pg-hero-langs-head', U.svg(PG.icons.globe), h('strong', t('landing.uiLang')),
        h('small.pg-hero-langs-note', auto ? t('landing.uiLangDetected') : t('landing.uiLangHint'))),
      h('div.pg-hero-langs-list', PG.i18n.available().map(function (l) {
        var lg = c.lang[l] || { endonym: l, bcp47: l };
        return h('button.pg-uilang-pill' + (l === cur ? '.is-on' : ''), { type: 'button', lang: lg.bcp47 || l, dir: lg.dir === 'rtl' ? 'rtl' : null,
          'aria-pressed': String(l === cur), 'data-lang': l, title: c.langName(l, cur),
          onclick: function () { if (l !== PG.i18n.get() || !U.store.get('uiLangPicked', false)) ctx.setUiLang(l); } }, lg.endonym);
      })));
  }

  // =============================================================== LANDING
  PG.views.landing = function (ctx) {
    var t = ctx.t, c = ctx.content, cleanups = [];
    // the wheel: "hello" in each of the ten interface languages, in its own script and direction
    var HELLO = { en: 'Hello', pt: 'Olá', zh: '你好', es: '¡Hola!', fr: 'Bonjour', de: 'Hallo', hi: 'नमस्ते', ar: 'مرحبا', ru: 'Привет', he: 'שלום' };
    var greet = c.languages.filter(function (l) { return HELLO[l.id]; });
    var orbit = h('div.pg-orbit.is-dense.is-ten', { 'aria-hidden': 'true' }, greet.map(function (l, i) {
      return h('div.pg-orbit-slot', { style: { '--i': i, '--n': greet.length } },
        h('div.pg-orbit-tile.is-word', { style: ctx.langStyle(l.id), 'data-lang': l.id },
          h('strong', { lang: l.bcp47 || l.id, dir: l.dir === 'rtl' ? 'rtl' : 'ltr' }, HELLO[l.id]), h('span', l.tile)));
    }));
    var hero = h('section.pg-hero',
      h('div.pg-hero-copy',
        uiLangPicker(ctx),
        h('div.pg-eyebrow.pg-reveal', h('span.pg-dot'), c.enabled.map(function (l) { return c.lang[l].endonym; }).join(' · ')),
        h('h1.pg-display.pg-reveal', h('span', t('landing.h1a')), h('span.pg-grad', t('landing.h1b'))),
        h('p.pg-lede.pg-reveal', t('landing.lede')),
        nameForm(ctx)),
      h('div.pg-hero-visual', orbit, h('div.pg-hero-glow')));

    // skills bento
    var counts = {
      vocab: t('landing.count.vocab', { n: c.words.length }),
      grammar: t('landing.count.grammar', { n: c.topics.filter(function (x) { return x.kind === 'grammar'; }).length }),
      phonetics: t('landing.count.phonetics', { n: c.topics.filter(function (x) { return x.kind === 'phonetics'; }).length }),
      listening: t('landing.count.listening', { n: c.sentences.length }),
      idioms: t('landing.count.idioms', { n: c.idioms.length }),
      writing: t('landing.count.writing', { n: c.exercises.filter(function (e) { return e.kind === 'writing'; }).length }),
      speaking: t('landing.count.speaking')
    };
    var bento = h('div.pg-bento', c.skills.map(function (s, i) {
      return PG.fx.tilt(h('div.pg-bento-card.pg-reveal', { style: Object.assign(ctx.skillStyle(s.id), { transitionDelay: (i * 60) + 'ms' }) },
        h('div.pg-bento-glow'), h('div.pg-bento-icon', ctx.skillIcon(s.id)),
        h('div.pg-bento-body', h('h3', ctx.ml(s.label)), h('p', ctx.ml(s.tagline)), h('div.pg-bento-meta', h('span', counts[s.id] || '')))), 6);
    }));
    var how = h('div.pg-steps', [['01', 'landing.step1', 'path'], ['02', 'landing.step2', 'cards'], ['03', 'landing.step3', 'compass']].map(function (s, i) {
      return h('div.pg-step.pg-reveal', { style: { transitionDelay: (i * 90) + 'ms' } },
        h('div.pg-step-num', s[0]), h('div.pg-step-icon', U.svg(PG.icons[s[2]])), h('h3', t(s[1] + '.title')), h('p', t(s[1] + '.body')));
    }));
    // forgetting-curve illustration for spaced repetition
    var curve = (function () {
      var W = 460, H = 200, s = PG.fx.svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-curve', role: 'img', 'aria-label': t('landing.srs.aria') });
      var reviews = [0, 1, 4, 11, 30], xs = function (d) { return 20 + d * 13.5; };
      var path = '', prevX = null;
      reviews.forEach(function (d, i) {
        var next = reviews[i + 1] === undefined ? 32 : reviews[i + 1], hl = [1, 2.2, 5, 12, 30][i];
        for (var x = d; x <= next; x += 0.25) { var y = 170 - 140 * Math.pow(2, -(x - d) / hl); path += (path ? ' L' : 'M') + xs(x).toFixed(1) + ',' + y.toFixed(1); }
        if (prevX !== null) path += ' L' + xs(next).toFixed(1) + ',30';
        prevX = next;
      });
      s.appendChild(PG.fx.svgEl('path', { d: path, class: 'pg-curve-line' }));
      reviews.slice(1).forEach(function (d, i) { var c0 = PG.fx.svgEl('circle', { cx: xs(d), cy: 30, r: 5, class: 'pg-curve-dot' }); c0.style.animationDelay = (0.6 + i * 0.25) + 's'; s.appendChild(c0); });
      s.appendChild(PG.fx.svgEl('line', { x1: 20, x2: W - 10, y1: 172, y2: 172, class: 'pg-curve-axis' }));
      var lab = PG.fx.svgEl('text', { x: W - 12, y: 190, class: 'pg-curve-lab', 'text-anchor': 'end' }); lab.textContent = t('landing.srs.days'); s.appendChild(lab);
      return s;
    })();
    var nums = [[c.words.length, 'landing.num.words'], [c.sentences.length, 'landing.num.sentences'],
      [c.topics.length, 'landing.num.topics'], [c.exercises.length + c.idioms.length, 'landing.num.exercises']];
    var numbers = h('div.pg-numbers', nums.map(function (n) {
      var v = h('strong', '0'), el = h('div.pg-number.pg-reveal', v, h('span', t(n[1])));
      el.pgOnReveal = function () { PG.fx.countUp(v, n[0], 1400); };
      return el;
    }));
    var langs = h('div.pg-lang-grid', c.languages.map(function (l, i) {
      return h('div.pg-lang-card.pg-reveal' + (l.enabled ? '' : '.is-soon'), { style: Object.assign(ctx.langStyle(l.id), { transitionDelay: (i * 40) + 'ms' }) },
        ctx.langTile(l.id), h('strong', { lang: l.bcp47, dir: l.dir === 'rtl' ? 'rtl' : null }, l.endonym), h('small', c.langName(l.id)),
        h('span.pg-chip.is-mini' + (l.enabled ? '.is-good' : ''), l.enabled ? t('landing.lang.ready') : t('landing.lang.soon')));
    }));
    var modes = h('div.pg-modes', [['html', 'doc'], ['shiny', 'lock']].map(function (m) {
      return h('div.pg-mode.pg-reveal' + (ctx.S.mode === m[0] ? '.is-current' : ''), U.svg(PG.icons[m[1]]), h('h4', t('landing.mode.' + m[0] + '.title')),
        h('p', t('landing.mode.' + m[0] + '.body')), ctx.S.mode === m[0] ? h('span.pg-chip.is-good', t('landing.mode.here')) : null);
    }));
    var el = h('div.pg-landing',
      hero,
      ctx.section('is-center', [h('div.pg-eyebrow.pg-reveal', t('landing.skills.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.skills.h2a'), h('br'), h('span.pg-muted', t('landing.skills.h2b'))), bento]),
      ctx.section('is-center', [h('div.pg-eyebrow.pg-reveal', t('landing.how.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.how.h2')), how]),
      ctx.section('is-split', [
        h('div.pg-split-copy', h('div.pg-eyebrow.pg-reveal', t('landing.srs.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.srs.h2')), h('p.pg-lede.pg-reveal', t('landing.srs.body'))),
        h('div.pg-card.pg-curve-card.pg-reveal', curve, h('div.pg-legend', h('span.is-meas', t('landing.srs.memory')), h('span.is-dot', t('landing.srs.review'))))]),
      ctx.section('is-center.is-tight', [numbers]),
      ctx.section('is-center', [h('div.pg-eyebrow.pg-reveal', t('landing.langs.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.langs.h2')), h('p.pg-lede.pg-reveal', t('landing.langs.body')), langs]),
      ctx.section('is-center', [h('div.pg-eyebrow.pg-reveal', t('landing.modes.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.modes.h2')), modes]),
      ctx.section('is-center.is-final', [h('h2.pg-display.is-small.pg-reveal', t('landing.final')),
        h('div.pg-cta.is-center.pg-reveal', ctx.btn(t('landing.start'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, magnetic: true,
          onClick: function () { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(function () { var i = U.$('.pg-name-input'); if (i) i.focus(); }, 500); } }))]));
    // long headline words (aprendidos., нелегко...) shrink the headline instead of running under the wheel
    function fitDisplay() {
      var d = U.$('.pg-hero .pg-display', el); if (!d) return;
      d.style.fontSize = '';
      var room = d.clientWidth, widest = 0;
      U.$$('span', d).forEach(function (s) { var r = document.createRange(); r.selectNodeContents(s); widest = Math.max(widest, r.getBoundingClientRect().width); });
      if (room > 0 && widest > room * 0.98) d.style.fontSize = (parseFloat(getComputedStyle(d).fontSize) * room * 0.96 / widest).toFixed(1) + 'px';
    }
    window.addEventListener('resize', fitDisplay);
    cleanups.push(function () { window.removeEventListener('resize', fitDisplay); });
    return { el: el, mount: function () { fitDisplay(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitDisplay); var i = U.$('.pg-name-input', el); if (i && window.innerWidth > 720) i.focus({ preventScroll: true }); }, destroy: function () { cleanups.forEach(function (f) { f(); }); } };
  };

  // ================================================================= SETUP
  /**
   * The one-time setup of a new learner (and of each new course): languages, objectives, a little about the
   * learner (experience, deadline, daily goal), then the plan and the choice between the positioning test
   * and the beginning of the path. Each step is saved at once, so a learner who leaves comes back to it.
   * Route 'setup' (all steps) or 'setup/course' (a course: objectives, about, plan).
   */
  PG.views.setup = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, st = L.settings(), info = L.info();
    var courseMode = ctx.params[0] === 'course' || ctx.S.route === 'setup/course';
    var STEPS = courseMode ? ['objectives', 'about', 'plan'] : ['languages', 'objectives', 'about', 'plan'];
    var step = Math.max(0, Math.min(STEPS.length - 1, courseMode ? 0 : STEPS.indexOf(info.setupStep || 'languages')));
    var pl = L.plan();
    var sel = { native: st.native, target: st.target, goal: st.goal || 20, objectives: L.objectives().slice(), level: pl.level === undefined ? null : pl.level,
      horizon: pl.horizon || 'none' };
    var HORIZONS = [['none', 0], ['1m', 1], ['3m', 3], ['6m', 6], ['1y', 12]];
    var body = h('div.pg-setup-body');
    var pickTarget = function () { if (sel.target === sel.native) sel.target = L.defaultTarget(sel.native, c.enabled); };

    function langTiles(kind) {
      var list = kind === 'native' ? c.enabled : c.enabled.filter(function (l) { return l !== sel.native; });
      return h('div.pg-pick-grid.is-langs', list.map(function (l) {
        return h('button.pg-pick' + (sel[kind] === l ? '.is-on' : ''), { type: 'button', style: ctx.langStyle(l), 'aria-pressed': String(sel[kind] === l),
          onclick: function () { sel[kind] = l; pickTarget(); if (kind === 'native' && !st.uiLang) PG.i18n.set(l); paint(); } },
          h('span.pg-pick-check', U.svg(PG.icons.check)), h('span.pg-pick-icon', c.lang[l].tile),
          h('span.pg-pick-label', { lang: c.lang[l].bcp47 }, kind === 'native' ? c.langName(l, l) : c.langName(l)), h('span.pg-pick-meta', c.lang[l].endonym));
      }));
    }
    function objectiveCards() {
      var cards = c.objectives.map(function (o) {
        var on = sel.objectives.indexOf(o.id) >= 0;
        return h('button.pg-obj-card' + (on ? '.is-on' : ''), { type: 'button', style: ctx.objStyle(o), 'aria-pressed': String(on),
          onclick: function () {
            if (on) sel.objectives = sel.objectives.filter(function (x) { return x !== o.id; });
            else if (sel.objectives.length < 3) sel.objectives.push(o.id);
            else PG.ui.toast(t('setup.maxObjectives'));
            paint();
          } },
          h('span.pg-pick-check', U.svg(PG.icons.check)), ctx.objIcon(o, 'is-lg'),
          h('strong', ctx.ml(o.title)), h('span.pg-obj-tagline', ctx.ml(o.tagline)), h('small', ctx.ml(o.goal)));
      });
      var general = h('button.pg-obj-card.is-general' + (!sel.objectives.length ? '.is-on' : ''), { type: 'button', 'aria-pressed': String(!sel.objectives.length),
        onclick: function () { sel.objectives = []; paint(); } },
        h('span.pg-pick-check', U.svg(PG.icons.check)), h('span.pg-obj-icon.is-lg.is-general', U.svg(PG.icons.path)), h('strong', t('setup.general')), h('span.pg-obj-tagline', t('setup.generalTag')), h('small', t('setup.generalBody')));
      return h('div.pg-obj-grid', cards.concat([general]));
    }
    function pathPreview() {
      var ord = PG.objectives.order(c, sel.objectives), first = ord.ids.slice(0, Math.max(5, Math.min(8, ord.nFocus)));
      return h('div.pg-path-preview', first.map(function (id, i) {
        var u = c.unit[id];
        return h('span.pg-preview-unit' + (u.kind === 'mission' ? '.is-mission' : ''), { style: ctx.unitStyle(u) }, h('i', String(i + 1)), U.svg(PG.icons[u.icon] || PG.icons.book), ctx.ml(u.title));
      }), ord.ids.length > first.length ? h('span.pg-muted', t('setup.andMore', { n: ord.ids.length - first.length })) : null);
    }
    function deadline() {
      var m = HORIZONS.filter(function (x) { return x[0] === sel.horizon; })[0];
      if (!m || !m[1]) return null;
      var d = new Date(); d.setMonth(d.getMonth() + m[1]); return U.dayKey(d);
    }
    function planText() {
      var ord = PG.objectives.order(c, sel.objectives), n = ord.nFocus || ord.ids.length, dl = deadline();
      if (!dl) return t('setup.paceFree', { n: n, xp: sel.goal });
      var weeks = Math.max(1, E.daysBetween(U.dayKey(), dl) / 7), per = Math.max(0.5, Math.round(10 * n / weeks) / 10);
      return t('setup.paceDeadline', { n: n, d: U.fmtDate(dl + 'T12:00:00'), w: PG.i18n.num(per, per % 1 ? 1 : 0) });
    }
    function save(nextStep) {
      var nm = STEPS[step];
      if (nm === 'languages') { st.goal = st.goal || 20; L.setCourse(sel.native, sel.target); }
      if (nm === 'objectives') L.setObjectives(sel.objectives);
      if (nm === 'about') { st.goal = sel.goal; L.setPlan({ level: sel.level === null ? 0 : sel.level, horizon: sel.horizon, deadline: deadline() }); }
      if (!courseMode && nextStep !== undefined) L.info().setupStep = STEPS[nextStep];
      if (PG.usage) {
        PG.usage.track('setup', { step: nm, course: courseMode || undefined });
        if (nm === 'objectives') PG.usage.track('objectives', { ids: sel.objectives.slice() });
      }
      L.touch(true);
    }
    function nav(to) { save(to); step = to; paint(); window.scrollTo({ top: 0, behavior: 'instant' }); }
    function stepView() {
      var nm = STEPS[step], lang = c.langName(sel.target);
      if (nm === 'languages') return [
        h('h1.pg-h1', t('setup.langH1', { name: L.profile().name })), h('p.pg-lede', t('setup.langLede')),
        h('h3.pg-h3', t('welcome.speak')), langTiles('native'), h('h3.pg-h3', t('welcome.learn')), langTiles('target')];
      if (nm === 'objectives') return [
        h('h1.pg-h1', t('setup.objH1', { lang: lang })), h('p.pg-lede', t('setup.objLede')),
        objectiveCards(),
        h('div.pg-card.pg-preview-card', h('div.pg-eyebrow', t('setup.previewTitle')), pathPreview())];
      if (nm === 'about') return [
        h('h1.pg-h1', t('setup.aboutH1')), h('p.pg-lede', t('setup.aboutLede', { lang: lang })),
        h('h3.pg-h3', t('setup.levelQ', { lang: lang })),
        h('div.pg-level-picks', [0, 1, 2, 3].map(function (v) {
          return h('button.pg-level-pick' + (sel.level === v ? '.is-on' : ''), { type: 'button', 'aria-pressed': String(sel.level === v), onclick: function () { sel.level = v; paint(); } },
            h('span.pg-level-bars', [0, 1, 2, 3].map(function (k) { return h('i' + (k <= v ? '.is-on' : '')); })),
            h('strong', t('setup.level' + v)), h('small', t('setup.level' + v + '.desc', { lang: lang })));
        })),
        h('h3.pg-h3', t('setup.horizonQ')),
        h('div.pg-seg.is-lg.is-5', HORIZONS.map(function (x) {
          return h('button' + (sel.horizon === x[0] ? '.is-on' : ''), { type: 'button', onclick: function () { sel.horizon = x[0]; paint(); } }, h('strong', t('setup.horizon.' + x[0])));
        })),
        h('h3.pg-h3', t('welcome.goal')),
        h('div.pg-seg.is-lg.is-4', E.GOALS.map(function (g, i) {
          return h('button' + (sel.goal === g ? '.is-on' : ''), { type: 'button', onclick: function () { sel.goal = g; paint(); } }, h('strong', t('goal.name' + i)), h('small', t('goal.xp', { n: g })));
        }))];
      // plan
      var objs = sel.objectives.map(function (id) { return c.objective[id]; });
      var recommend = (sel.level || 0) >= 1;
      return [
        h('h1.pg-h1', t('setup.planH1')), h('p.pg-lede', t('setup.planLede', { lang: lang })),
        h('div.pg-plan-card.pg-card',
          h('div.pg-plan-row', ctx.langTile(sel.native, 'is-sm'), ' → ', ctx.langTile(sel.target, 'is-sm'), h('strong', lang),
            objs.length ? objs.map(function (o) { return h('span.pg-chip.pg-obj-chip', { style: ctx.objStyle(o) }, U.svg(PG.icons[o.icon] || PG.icons.target), ctx.ml(o.title)); }) : h('span.pg-chip', t('setup.general'))),
          objs.length ? h('ul.pg-plan-goals', objs.map(function (o) { return h('li', ctx.objIcon(o, 'is-xs'), h('span', ctx.ml(o.goal))); })) : null,
          h('div.pg-eyebrow', t('setup.previewTitle')), pathPreview(),
          h('p.pg-plan-pace', U.svg(PG.icons.timer), planText())),
        h('div.pg-plan-choices',
          h('button.pg-plan-choice' + (recommend ? '.is-recommended' : ''), { type: 'button', onclick: function () { save(); L.finishSetup(); if (PG.usage) PG.usage.track('setup', { step: 'done', choice: 'positioning' }); PG.check.startPositioning(ctx); } },
            U.svg(PG.icons.compass), h('strong', t('setup.placeTitle')), h('span', t('setup.placeBody', { lang: lang })), recommend ? h('span.pg-chip.is-mini.is-info', t('setup.recommended')) : null),
          h('button.pg-plan-choice' + (!recommend ? '.is-recommended' : ''), { type: 'button', onclick: function () { save(); L.finishSetup(); if (PG.usage) PG.usage.track('setup', { step: 'done', choice: 'path' }); ctx.go('path'); } },
            U.svg(PG.icons.play), h('strong', t('setup.startTitle')), h('span', t('setup.startBody')), !recommend ? h('span.pg-chip.is-mini.is-info', t('setup.recommended')) : null))];
    }
    function paint() {
      var nm = STEPS[step];
      U.clear(body).appendChild(h('div',
        h('div.pg-setup-steps', { 'aria-label': t('setup.stepOf', { a: step + 1, b: STEPS.length }) }, STEPS.map(function (x, i) {
          return h('span.pg-setup-step' + (i === step ? '.is-now' : i < step ? '.is-done' : ''), h('i', i < step ? U.svg(PG.icons.check) : String(i + 1)), h('small', t('setup.step.' + x)));
        })),
        h('header.pg-page-head.is-setup', h('div.pg-eyebrow', courseMode ? t('setup.courseEyebrow', { lang: c.langName(sel.target) }) : t('welcome.eyebrow', { name: L.profile().name })), stepView()),
        nm !== 'plan' ? h('div.pg-setup-foot',
          step > 0 ? ctx.btn(t('setup.back'), { kind: 'ghost', icon: 'back', onClick: function () { nav(step - 1); } }) : h('span.pg-muted', t('setup.changeLater')),
          ctx.btn(t('setup.next'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, disabled: nm === 'about' && sel.level === null, onClick: function () { nav(step + 1); } }))
          : h('div.pg-setup-foot', ctx.btn(t('setup.back'), { kind: 'ghost', icon: 'back', onClick: function () { nav(step - 1); } }), h('span.pg-muted', t('setup.changeLater')))));
    }
    paint();
    return { el: h('div.pg-page.pg-welcome.pg-setup-page', body) };
  };
  PG.views.welcome = PG.views.setup;
  PG.views.nameForm = nameForm;
})();

/* ==========================================================================
   62-home.js: today: daily goal and streak, continue the path, cards due,
   quick practice, the latest skill check, this week's leaderboard and a
   word of the day.
   ========================================================================== */
PG.views.home = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner;
  var p = L.profile(), co = ctx.course(), cd = L.course(), st = L.settings(), today = U.dayKey();
  var ps = PG.pathState(c, co, cd);
  var hour = new Date().getHours();
  var greet = t(hour < 12 ? 'home.morning' : hour < 18 ? 'home.afternoon' : 'home.evening', { name: p.name });

  // ---------------------------------------------------------------- goal + streak
  var goal = st.goal || 20, xpToday = L.todayXp(), streak = L.streak();
  var ring = PG.fx.ring({ value: Math.min(100, 100 * xpToday / goal), size: 148, stroke: 13, color: '#f97316', color2: '#f43f5e', label: xpToday, sub: '/ ' + goal + ' XP' });
  var week = E.weekStart(today), days = [];
  for (var i = 0; i < 7; i++) {
    var k = E.addDays(week, i), d = p.days[k] || {};
    days.push(h('div.pg-week-day' + ((d.xp || 0) > 0 ? '.is-on' : '') + ((d.xp || 0) >= goal ? '.is-goal' : '') + (k === today ? '.is-today' : ''),
      h('i', (d.xp || 0) > 0 ? U.svg(PG.icons.flame) : null), h('small', t('day.short' + i))));
  }
  var goalCard = h('section.pg-card.pg-goal-card.pg-reveal',
    h('div.pg-goal-main', ring,
      h('div',
        h('div.pg-eyebrow', t('home.goal')),
        h('h3.pg-h3', xpToday >= goal ? t('home.goalDone') : t('home.goalLeft', { n: goal - xpToday })),
        h('div.pg-streak-big', U.svg(PG.icons.flame), h('strong', String(streak)), h('span', t('home.streakDays', { n: streak }))),
        h('div.pg-week', days))));

  // -------------------------------------------------------------- continue
  var nx = ps.next, nu = nx && c.unit[nx.unit], nps = nx ? ps.units.filter(function (u) { return u.unit.id === nx.unit; })[0] : null;
  var contCard = nx ? h('button.pg-card.pg-continue.pg-reveal', { type: 'button', style: ctx.unitStyle(nu), onclick: function () { ctx.go('lesson/' + nx.id); } },
    h('span.pg-continue-icon', U.svg(PG.icons[nu.icon] || PG.icons.book)),
    h('div',
      h('div.pg-eyebrow', t('home.continue') + ' · ' + nu.level + ' · ' + PG.unitLabel(ctx, nu, ps)),
      h('h3.pg-h3', PG.lessons.lessonTitle(c, nx)),
      h('p.pg-muted', ctx.ml(nu.title) + ' · ' + t('home.unitProgress', { a: nps.doneCount, b: nps.lessons.length }))),
    h('span.pg-continue-go', U.svg(PG.icons.play))) : null;

  // ------------------------------------------------------------- objectives
  var pace = PG.objectives.pace(c, cd, ps, today);
  var objCard = ps.objectives.length ? h('a.pg-card.pg-obj-home.pg-reveal', { href: '#/path', style: ctx.objStyle(c.objective[ps.objectives[0]]) },
    h('div.pg-eyebrow', t('home.objective')),
    ps.objectives.map(function (oid) {
      var o = c.objective[oid], r = PG.objectives.readiness(c, cd, oid, ps), nu2 = r.next ? c.unit[r.next] : null;
      return h('div.pg-obj-home-row', { style: ctx.objStyle(o) },
        PG.fx.ring({ value: r.pct, size: 58, stroke: 6, color: o.color, color2: o.color2, label: r.pct + '%', countUp: false }),
        h('div', h('strong.pg-obj-name', ctx.objIcon(o, 'is-xs'), ctx.ml(o.title)), h('small', t('home.objReady', { n: r.pct })),
          nu2 ? h('small.pg-muted', t('home.objNext', { unit: ctx.ml(nu2.title) })) : h('small.pg-muted', t('home.objDone'))));
    }),
    pace.deadline ? h('p.pg-obj-pace' + (pace.late ? '.is-late' : ''), U.svg(PG.icons.timer), pace.late ? t('home.paceLate') : t('home.pace', { w: PG.i18n.num(pace.perWeek, pace.perWeek % 1 ? 1 : 0), d: U.fmtDate(pace.deadline + 'T12:00:00') })) : null)
    : h('a.pg-card.pg-obj-home.is-invite.pg-reveal', { href: '#/setup/course' }, h('div.pg-eyebrow', t('home.objective')),
      h('strong', t('home.objInvite', { lang: c.langName(co.target) })), h('small.pg-muted', t('home.objInviteBody')),
      h('div.pg-obj-icons', c.objectives.map(function (o) { return ctx.objIcon(o, 'is-sm'); })));

  // ------------------------------------------------------------------ cards due
  var cards = cd.cards, due = Object.keys(cards).filter(function (id) { return cards[id].due <= today; }).length;
  var learned = Object.keys(cards).filter(function (id) { return cards[id].reps > 0; }).length;
  var cardsCard = h('a.pg-card.pg-mini-card.pg-reveal', { href: '#/cards', style: ctx.skillStyle('vocab') },
    h('span.pg-mini-icon', U.svg(PG.icons.cards)),
    h('div', h('strong', due ? t('home.due', { n: due }) : t('home.noDue')), h('small', t('home.learned', { n: learned }))));
  var mistakes = (cd.mistakes || []).length;
  var quick = h('div.pg-quick.pg-reveal', [
    ['smart', 'sparkle', 'practice.smart'], ['mistakes', 'redo', 'practice.mistakes'], ['listening', 'ear', 'practice.listening'], ['speaking', 'mic', 'practice.speaking']
  ].map(function (q) {
    var off = q[0] === 'mistakes' && !mistakes;
    return h('button.pg-quick-btn', { type: 'button', disabled: off || null, onclick: function () { ctx.go(q[0] === 'speaking' ? 'speak/speak' : 'practice/' + q[0]); } },
      U.svg(PG.icons[q[1]]), h('span', t(q[2] + '.title')), q[0] === 'mistakes' && mistakes ? h('b', String(mistakes)) : null);
  }));

  // ------------------------------------------------------------------ check
  var last = (cd.checks || [])[cd.checks.length - 1];
  var checkCard = h('a.pg-card.pg-mini-card.pg-reveal', { href: last ? '#/check/results/' + last.id : '#/check', style: ctx.skillStyle('listening') },
    h('span.pg-mini-icon', U.svg(PG.icons.compass)),
    last ? h('div', h('strong', t('home.level', { band: ctx.bandName(last.overall), score: ctx.fmtScore(last.overall) })), h('small', t('home.lastCheck', { d: U.fmtDate(last.finishedAt) })))
      : h('div', h('strong', t('home.findLevel')), h('small', t('home.findLevelSub'))));

  // ------------------------------------------------------------ leaderboard
  var board = h('div.pg-board', h('p.pg-muted.is-small', t('app.loading')));
  ctx.transport.leaderboard(week).then(function (d) {
    U.clear(board);
    var rows = d.rows || [];
    if (!rows.length) { board.appendChild(h('p.pg-muted.is-small', t('home.boardEmpty'))); return; }
    rows.slice(0, 6).forEach(function (r, i) {
      board.appendChild(h('div.pg-board-row' + (E.nameKey(r.name) === p.key ? '.is-me' : ''),
        h('span.pg-board-rank', String(i + 1)), h('strong', r.name), h('span.pg-muted', U.svg(PG.icons.flame), String(r.streak || 0)), h('b', t('home.weekXp', { n: r.week || 0 }))));
    });
    board.appendChild(h('p.pg-muted.is-small', d.scope === 'server' ? t('home.boardServer') : t('home.boardDevice')));
  }, function () { U.clear(board).appendChild(h('p.pg-muted.is-small', t('home.boardEmpty'))); });

  // --------------------------------------------------------------- word of the day
  var open = ps.openUnits, pool = c.words.filter(function (w) { return open.indexOf(w.unit) >= 0; });
  var wd = pool[U.hashStr(today + p.key) % Math.max(1, pool.length)] || c.words[0];
  var wotd = h('section.pg-card.pg-wotd.pg-reveal', { style: ctx.unitStyle(c.unit[wd.unit]) },
    h('div.pg-eyebrow', t('home.wotd')),
    h('div.pg-wotd-main', ctx.photo(wd.pic, 'is-wotd'),
      h('div', h('strong.pg-wotd-word', ctx.lt(wd.t[co.target], co.target)), wd.roman[co.target] ? h('small.pg-roman', wd.roman[co.target]) : null,
        h('span.pg-muted', wd.t[co.native])),
      ctx.speakBtn(wd.t[co.target], co.target, { big: true })));

  var newBadges = Object.keys(p.badges || {}).length;
  var el = h('div.pg-page.pg-home',
    h('header.pg-home-head',
      h('div', h('div.pg-eyebrow.pg-reveal', ctx.langTile(co.native, 'is-sm'), ' → ', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)),
        h('h1.pg-h1.pg-reveal', greet),
        h('p.pg-lede.pg-reveal', t('home.lede', { rank: t('rank.' + E.rank(p.xp || 0)), xp: PG.i18n.num(p.xp || 0), badges: newBadges }))),
      h('div.pg-cta.pg-reveal', ctx.btn(t('home.openPath'), { kind: 'ghost', icon: 'path', onClick: function () { ctx.go('path'); } }))),
    h('div.pg-home-grid',
      h('div.pg-stack', goalCard, contCard, quick),
      h('div.pg-stack', objCard, cardsCard, checkCard, wotd,
        h('section.pg-card.pg-reveal', h('div.pg-eyebrow', t('home.board')), h('h3.pg-h3', t('home.boardTitle')), board))));
  return { el: el };
};

/* ==========================================================================
   63-path.js: the learning path. Units by level (A1, A2, B1), each with word,
   phrase, grammar, sound, idiom and writing lessons and a unit review that
   opens the next unit (or "jump here" to test out). Each unit has a guidebook.
   ========================================================================== */
/**
 * Path state of a course: the unit order (the general path, or the objectives' special path first), lesson
 * results, unit status (done / open / locked), the open units and the recommended next lesson.
 * Units open one after the other; a test-out (unlockedTo) or the positioning test (placement) opens more.
 */
PG.pathState = function (content, course, cd) {
  'use strict';
  var E = PG.engine, byId = {};
  PG.lessons.catalog(content, course).forEach(function (u) { byId[u.unit.id] = u; });
  var objs = PG.objectives.chosen(content, cd), ord = PG.objectives.order(content, objs), ids = ord.ids;
  var cat = ids.map(function (id) { return byId[id]; });
  var done = ids.filter(function (id) { var r = (cd.lessons || {})[id + ':review']; return r && r.best >= E.PASS; });
  var placed = PG.objectives.placementOpen(content, ids, cd.placement && cd.placement.level);
  var status = E.unitStatus(ids, done, cd.unlockedTo && ids.indexOf(cd.unlockedTo) >= 0 ? cd.unlockedTo : null, placed.open);
  cat.forEach(function (u, i) {
    u.status = status[i]; u.index = i; u.focus = !!ord.focus[u.unit.id]; u.objectives = ord.by[u.unit.id] || [];
    u.lessons.forEach(function (l) { var r = (cd.lessons || {})[l.id]; l.done = !!(r && r.done); l.best = r ? r.best : 0; l.stars = r ? r.stars : 0; });
    u.doneCount = u.lessons.filter(function (l) { return l.done; }).length;
  });
  var open = cat.filter(function (u) { return u.status !== 'locked'; });
  // the frontier: the furthest open unit, not counting the units a placement opened below the learner's level
  var cur = open.filter(function (u) { return u.status === 'open' && (!placed.open[u.unit.id] || u.unit.id === placed.frontier); }).pop() || open[open.length - 1];
  var next = cur ? (cur.lessons.filter(function (l) { return !l.done; })[0] || cur.lessons[cur.lessons.length - 1]) : null;
  return { units: cat, ids: ids, next: next, current: cur, openUnits: open.map(function (u) { return u.unit.id; }), doneUnits: done,
    objectives: objs, focus: ord.focus, nFocus: ord.nFocus,
    testedOut: Object.keys(placed.open).filter(function (id) { return id !== placed.frontier; }) };
};

/** 'Unit 3' (its place on the learner's own path) or 'Mission' for an objective's mission unit. */
PG.unitLabel = function (ctx, unit, ps) {
  if (unit.kind === 'mission') return ctx.t('path.mission');
  ps = ps || PG.pathState(ctx.content, ctx.course(), ctx.learner.course());
  var i = ps.ids.indexOf(unit.id);
  return ctx.t('path.unit', { n: i >= 0 ? i + 1 : unit.order });
};

PG.guidebook = function (ctx, unitId) {
  'use strict';
  var h = ctx.h, t = ctx.t, c = ctx.content, co = ctx.course(), u = c.unit[unitId], ml = ctx.ml, disp = PG.Content.disp;
  var topics = c.topicsFor(co.target, unitId);
  var topicBlock = function (tp) {
    return h('section.pg-guide-topic', { style: ctx.skillStyle(tp.kind === 'grammar' ? 'grammar' : tp.kind === 'phonetics' ? 'phonetics' : 'writing') },
      h('div.pg-eyebrow', t('kind.' + tp.kind)), h('h3.pg-h3', ml(tp.title)),
      h('p.pg-guide-note', { html: PG.util.md(ml(tp.note)) }),
      h('ul.pg-rules', tp.rules.map(function (r, i) { var x = ml(r); return x ? h('li', h('span.pg-rule-n', String(i + 1)), h('span', { html: PG.util.md(x) })) : null; })));
  };
  var phrases = c.sentencesIn(unitId).slice(0, 8).map(function (s) {
    return h('div.pg-guide-phrase', ctx.speakBtn(disp(s.t[co.target], co.target), co.target),
      h('div', h('strong', ctx.lt(disp(s.t[co.target], co.target), co.target)), s.roman[co.target] ? h('small.pg-roman', s.roman[co.target]) : null, h('span.pg-muted', disp(s.t[co.native], co.native))));
  });
  var words = c.wordsIn(unitId).map(function (w) {
    return h('div.pg-guide-word', ctx.photo(w.pic, 'is-thumb'),
      h('div', h('strong', ctx.lt(w.t[co.target], co.target)), w.roman[co.target] ? h('small.pg-roman', w.roman[co.target]) : null, h('span.pg-muted', w.t[co.native])),
      ctx.speakBtn(w.t[co.target], co.target));
  });
  var idioms = c.idiomsFor(co.target, unitId).map(function (i) {
    return h('div.pg-guide-phrase', ctx.speakBtn(i.text, co.target), h('div', h('strong', ctx.lt(i.text, co.target)), i.roman ? h('small.pg-roman', i.roman) : null, h('span.pg-muted', ml(i.meaning))));
  });
  var m = PG.ui.modal(h('div.pg-modal-body.pg-guidebook', { style: ctx.unitStyle(u) },
    h('div.pg-guide-head', ctx.unitIcon(u), h('div', h('div.pg-eyebrow', u.level + ' · ' + PG.unitLabel(ctx, u) + ' · ' + t('path.guidebook')), h('h2.pg-h2.is-left', ml(u.title))),
      h('button.pg-icon-btn', { type: 'button', 'aria-label': t('app.close'), onclick: function () { m.close(); } }, PG.util.svg(PG.icons.x))),
    topics.map(topicBlock),
    phrases.length ? h('section', h('h4.pg-guide-sub', t('path.keyPhrases')), h('div.pg-guide-phrases', phrases)) : null,
    idioms.length ? h('section', h('h4.pg-guide-sub', t('path.idioms')), h('div.pg-guide-phrases', idioms)) : null,
    h('section', h('h4.pg-guide-sub', t('path.words')), h('div.pg-guide-words', words))), { wide: true });
  return m;
};

PG.views.path = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course();
  var ps = PG.pathState(c, co, cd);
  var OFFS = [0, 46, 72, 46, 0, -46, -72, -46];      // wave of the trail (vertical offset, see CSS)
  var pop = null;
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  function lessonNode(u, l, i) {
    var locked = u.status === 'locked', isNext = ps.next && ps.next.id === l.id;
    var node = h('button.pg-node.is-' + l.kind + (l.done ? '.is-done' : '') + (locked ? '.is-locked' : '') + (isNext ? '.is-next' : ''),
      { type: 'button', style: { '--x': OFFS[i % OFFS.length] + 'px' }, 'aria-label': PG.lessons.lessonTitle(c, l) + (l.done ? ' · ' + t('path.done') : '') },
      h('span.pg-node-disc', U.svg(PG.icons[locked ? 'lock' : l.done && l.kind === 'review' ? 'crown' : l.icon])),
      l.stars ? h('span.pg-node-stars', [1, 2, 3].map(function (k) { return h('i' + (k <= l.stars ? '.is-on' : ''), U.svg(PG.icons.star)); })) : null,
      isNext ? h('span.pg-node-tip', t('path.start')) : null);
    node.addEventListener('click', function (e) {
      e.stopPropagation(); closePop();
      var info = t('lessonInfo.' + (/^words\d+$/.test(l.kind) && l.kind !== 'words1' ? 'words2' : l.kind), { n: l.n || 0 });
      pop = h('div.pg-node-pop', { style: ctx.unitStyle(c.unit[u.unit.id]) },
        h('strong', PG.lessons.lessonTitle(c, l)), h('p', info),
        l.done ? h('small', t('path.best', { n: l.best })) : null,
        locked ? h('p.pg-muted', t('path.lockedHint')) : ctx.btn(l.done ? t('path.again') : t('path.startLesson'), { kind: 'primary', icon: 'play', onClick: function () { ctx.go('lesson/' + l.id); } }));
      // The popover lives at page level, above every unit card: inside the trail it was painted under the next
      // unit (each card is its own stacking context), which hid the "Start lesson" button.
      var page = node.closest('.pg-path') || document.body;
      page.appendChild(pop);
      var pr = page.getBoundingClientRect(), nr = node.getBoundingClientRect(), w = pop.offsetWidth || 260;
      pop.style.left = Math.max(8, Math.min(nr.left - pr.left + nr.width / 2 - w / 2, pr.width - w - 8)) + 'px';
      pop.style.top = (nr.bottom - pr.top + 12) + 'px';
    });
    return node;
  }
  function unitCard(u) {
    var unit = u.unit, pct = Math.round(100 * u.doneCount / u.lessons.length);
    var ring = PG.fx.ring({ value: pct, size: 64, stroke: 6, color: unit.color, color2: unit.color2, label: u.doneCount + '/' + u.lessons.length, autoplay: false });
    var head = h('div.pg-unit-head',
      h('div.pg-unit-banner', ctx.unitIcon(unit),
        h('div', h('small', unit.level + ' · ' + PG.unitLabel(ctx, unit, ps)), h('h3', ctx.ml(unit.title)),
          h('div.pg-unit-chips', h('span.pg-chip.is-mini' + (u.status === 'done' ? '.is-good' : u.status === 'locked' ? '' : '.is-info'), t('path.status.' + u.status)),
            u.objectives.map(function (oid) { var o = c.objective[oid]; return h('span.pg-chip.is-mini.pg-obj-chip', { title: ctx.ml(o.title), style: ctx.objStyle(o) }, U.svg(PG.icons[o.icon] || PG.icons.target), ctx.ml(o.title)); }))),
        ring),
      h('div.pg-unit-actions',
        ctx.btn(t('path.guidebook'), { kind: 'ghost', size: 'sm', icon: 'book', onClick: function () { PG.guidebook(ctx, unit.id); } }),
        u.status === 'locked' ? ctx.btn(t('path.jump'), { kind: 'ghost', size: 'sm', icon: 'bolt', title: t('path.jumpHint'), onClick: function () {
          U.store.set('testOut', unit.id); ctx.go('lesson/' + unit.id + ':review'); } }) : null));
    var trail = h('div.pg-trail', u.lessons.map(function (l, i) { return lessonNode(u, l, i); }));
    var card = h('article.pg-unit.pg-reveal.is-' + u.status + (unit.kind === 'mission' ? '.is-mission' : ''), { style: ctx.unitStyle(unit), id: 'unit-' + unit.id }, head, trail);
    card.pgOnReveal = function () { ring.pgPlay(150); };
    return card;
  }
  function levelSections(list) {
    var byLevel = {}, order = [];
    list.forEach(function (u) { var lv = u.unit.level; if (!byLevel[lv]) { byLevel[lv] = []; order.push(lv); } byLevel[lv].push(u); });
    return order.map(function (lv) {
      var us = byLevel[lv], doneN = us.filter(function (u) { return u.status === 'done'; }).length;
      return h('section.pg-level',
        h('div.pg-level-head.pg-reveal', h('span.pg-level-badge', lv), h('div', h('h2', t('level.' + lv)), h('p.pg-muted', t('level.' + lv + '.desc'))),
          h('span.pg-chip', t('path.unitsDone', { a: doneN, b: us.length }))),
        h('div.pg-units', us.map(unitCard)));
    });
  }
  var focusUnits = ps.units.filter(function (u) { return u.focus; }), rest = ps.units.filter(function (u) { return !u.focus; });
  var objCards = ps.objectives.map(function (oid) {
    var o = c.objective[oid], r = PG.objectives.readiness(c, cd, oid, ps);
    return h('div.pg-obj-summary', { style: ctx.objStyle(o) }, ctx.objIcon(o),
      h('div', h('strong', ctx.ml(o.title)), h('small', ctx.ml(o.goal))),
      PG.fx.ring({ value: r.pct, size: 54, stroke: 6, color: o.color, color2: o.color2, label: r.pct + '%', countUp: false }));
  });
  var body = focusUnits.length
    ? [h('section.pg-focus-path',
        h('div.pg-level-head.pg-reveal', h('span.pg-level-badge.is-focus', U.svg(PG.icons.target)),
          h('div', h('h2', t('path.focusTitle')), h('p.pg-muted', t('path.focusLede', { n: focusUnits.length }))),
          h('span.pg-chip', t('path.unitsDone', { a: focusUnits.filter(function (u) { return u.status === 'done'; }).length, b: focusUnits.length }))),
        h('div.pg-obj-summaries.pg-reveal', objCards),
        h('div.pg-units', focusUnits.map(unitCard))),
      h('div.pg-explore-head.pg-reveal', h('h2.pg-h2.is-left', t('path.exploreTitle')), h('p.pg-muted', t('path.exploreLede'))),
      levelSections(rest)]
    : [h('div.pg-card.pg-obj-invite.pg-reveal', U.svg(PG.icons.target), h('div', h('strong', t('path.noObjective')), h('small', t('path.noObjectiveBody'))),
        ctx.btn(t('path.chooseObjective'), { kind: 'primary', size: 'sm', icon: 'arrow', iconRight: true, onClick: function () { ctx.go('setup/course'); } })),
      levelSections(rest)];
  var total = ps.units.length, doneAll = ps.doneUnits.length;
  var el = h('div.pg-page.pg-path', { onclick: closePop },
    h('header.pg-page-head',
      h('div.pg-eyebrow.pg-reveal', ctx.langTile(co.native, 'is-sm'), ' → ', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)),
      h('h1.pg-h1.pg-reveal', ps.objectives.length ? t('path.h1Focus', { x: ps.objectives.map(function (id) { return ctx.ml(c.objective[id].title); }).join(' + ') }) : t('path.h1')),
      h('p.pg-lede.pg-reveal', t('path.lede', { a: doneAll, b: total })),
      h('div.pg-cta.pg-reveal',
        ps.next ? ctx.btn(t('path.continue'), { kind: 'primary', icon: 'play', onClick: function () { ctx.go('lesson/' + ps.next.id); } }) : null,
        ctx.btn(t('path.placement'), { kind: 'ghost', icon: 'compass', onClick: function () { PG.check.startPositioning(ctx); } }),
        ps.objectives.length ? ctx.btn(t('path.editObjectives'), { kind: 'ghost', icon: 'target', onClick: function () { ctx.go('setup/course'); } }) : null)),
    body);
  return {
    el: el,
    mount: function () {
      var cur = ps.current && document.getElementById('unit-' + ps.current.unit.id);
      if (cur && ps.current.index > 0) setTimeout(function () { cur.scrollIntoView({ behavior: U.reducedMotion() ? 'auto' : 'smooth', block: 'center' }); }, 350);
    }
  };
};

/* ==========================================================================
   64-player.js: plays a lesson of the path or a practice session.
   One exercise at a time, "Check", then feedback with the rule that applies.
   Mistakes come back at the end of the lesson (scored on the first try).
   ========================================================================== */
PG.views.player = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course(), st = L.settings();
  var disp = PG.Content.disp, route = ctx.S.route;
  var isLesson = route.indexOf('lesson/') === 0, id = ctx.params[0], mode = isLesson ? null : id;
  var testOut = isLesson && U.store.get('testOut', null) === id.split(':')[0]; if (testOut) U.store.del('testOut');
  var known = {}; Object.keys(cd.cards).forEach(function (k) { known[k] = true; });
  var opts = { known: known, mic: st.speakInLessons !== false && PG.speech.canListen(), immersion: !!st.immersion, seed: id + Date.now() };
  var session;
  try {
    session = isLesson ? PG.lessons.build(c, co, id, opts)
      : (function () { var ps = PG.pathState(c, co, cd);
          return PG.lessons.practice(c, co, mode, { units: ps.openUnits, cards: cd.cards, mistakes: cd.mistakes, today: U.dayKey(), objectives: ps.objectives, focus: ps.focus }, opts); })();
  } catch (e) { console.error(e); session = { exercises: [] }; }
  var lessonMeta = isLesson ? PG.lessons.catalog(c, co)[c.unit[id.split(':')[0]].index].lessons.filter(function (l) { return l.id === id; })[0] : null;
  var unit = isLesson ? c.unit[id.split(':')[0]] : null;
  var speed = mode === 'speed', SPEED_MS = 60000;

  var el = h('div.pg-quiz.pg-player', { style: unit ? ctx.unitStyle(unit) : ctx.skillStyle('vocab') });
  var top = h('div.pg-quiz-top'), stage = h('div.pg-quiz-stage'), dock = h('div.pg-quiz-dock');
  el.appendChild(top); el.appendChild(stage); el.appendChild(dock);

  if (!session.exercises.length) {
    var why = mode === 'listening' && !PG.speech.canSpeak(co.target) ? t('player.noVoice', { lang: c.langName(co.target) }) : mode === 'mistakes' ? t('player.noMistakes') : mode === 'pictures' ? t('player.noPictures') : t('player.empty');
    U.clear(stage).appendChild(h('div.pg-empty-state', U.svg(PG.icons.info), h('h3', t('player.emptyTitle')), h('p', why),
      ctx.btn(t('player.back'), { kind: 'primary', onClick: function () { ctx.go(isLesson ? 'path' : 'practice'); } })));
    return { el: el, focus: true };
  }

  var queue = session.exercises.slice(), pos = 0, first = {}, combo = 0, bestCombo = 0, t0 = Date.now(), cur = null, finished = false, timer = null;
  var scored = queue.filter(function (e) { return !e.noScore; }).length;
  queue.forEach(function (e, i) { e._i = i; });

  // ------------------------------------------------------------------ top bar
  var bar = h('i'), comboEl = h('div.pg-streak'), clock = h('div.pg-xp');
  function paintTop() {
    var done = Object.keys(first).length, pct = speed ? 100 * Math.min(1, (Date.now() - t0) / SPEED_MS) : 100 * Math.min(1, pos / Math.max(1, queue.length));
    bar.style.width = pct + '%';
    U.clear(comboEl).appendChild(U.svg(PG.icons.flame)); comboEl.appendChild(h('span', String(combo)));
    comboEl.classList.toggle('is-hot', combo >= 3);
    if (speed) { U.clear(clock).appendChild(h('strong', String(Math.max(0, Math.ceil((SPEED_MS - (Date.now() - t0)) / 1000))))); clock.appendChild(h('small', 's')); }
    else { U.clear(clock).appendChild(h('strong', done + '/' + scored)); }
  }
  U.clear(top).appendChild(h('div.pg-quiz-top-inner',
    h('button.pg-icon-btn.pg-quiz-exit', { type: 'button', 'aria-label': t('player.exit'), onclick: exit }, U.svg(PG.icons.x)),
    h('div.pg-quiz-cat', h('span.pg-quiz-cat-icon', U.svg(PG.icons[unit ? unit.icon : 'bolt'] || PG.icons.book)),
      h('div', h('strong', isLesson ? PG.lessons.lessonTitle(c, lessonMeta || { kind: id.split(':')[1] }) : t('practice.' + mode + '.title')),
        h('small', isLesson ? ctx.ml(unit.title) + (testOut ? ' · ' + t('player.testOut') : '') : c.langName(co.target)))),
    h('div.pg-quiz-progress-inline', bar),
    h('div.pg-quiz-stats', ctx.speedBtn(co.target), ctx.muteBtn(), comboEl, clock)));
  paintTop();

  // ------------------------------------------------------------------- flow
  function next() {
    if (speed && Date.now() - t0 >= SPEED_MS) return finish();
    if (pos >= queue.length) return finish();
    cur = { ex: queue[pos], answered: false, value: null, shownAt: Date.now() };
    paintTop();
    render(cur.ex);
  }
  function advance() { pos++; next(); }
  function record(ok, extra) {
    var ex = cur.ex; cur.answered = true;
    if (PG.usage && !ex.noScore) PG.usage.track('answer', { type: ex.type + (ex.instruction ? ':' + ex.instruction.replace(/^ex\./, '') : ''), area: ex.area, ok: !!ok,
      ms: cur.shownAt ? Math.min(Date.now() - cur.shownAt, 600000) : null, retry: !!ex._retry });
    var firstTry = !(ex._i in first) && !ex._retry;
    if (!ex.noScore && firstTry) {
      first[ex._i] = ok;
      L.answer(ex, ok);
      if (ok && ex.ref && ex.ref.indexOf('w:') === 0) ex.ref.slice(2).split(',').forEach(function (w) { L.learn('w:' + w); });
      if (!ok && !speed) { var again = Object.assign({}, ex, { _retry: true }); queue.push(again); }
    }
    combo = ok ? combo + 1 : 0; bestCombo = Math.max(bestCombo, combo);
    paintTop();
    feedback(ok, extra || {});
  }

  // --------------------------------------------------------------- renderers
  function instruction(ex) {
    var txt = ex.question || (ex.instruction ? t(ex.instruction, Object.assign({ lang: c.langName(co.target) }, ex.instructionVars || {})) : '');
    return txt ? h('h2.pg-qprompt', txt) : null;
  }
  function textBlock(p) {
    if (!p) return null;
    var parts = [];
    if (p.pic) parts.push(ctx.photo(p.pic, 'is-prompt'));
    if (p.audio && p.big) parts.push(h('div.pg-audio-prompt', ctx.speakSet(p.audio, p.lang, true)));
    if (p.gap) {
      var g = disp(p.gap, p.lang).split('___');
      parts.push(h('div.pg-gap-line', { lang: (c.lang[p.lang] || {}).bcp47, dir: dirOf(p.lang) }, g[0], h('span.pg-gap-slot', '\u00a0'), g.slice(1).join('___')));
      if (p.roman && !p.plain) parts.push(h('div.pg-roman.is-prompt', p.roman));
    } else if (p.text) {
      parts.push(h('div.pg-prompt-text' + (p.big ? '.is-big' : ''), ctx.lt(p.text, p.lang), p.audio && !p.big ? ctx.speakBtn(p.audio, p.lang) : null));
      if (p.roman) parts.push(h('div.pg-roman.is-prompt', p.roman));
      if (p.sub) parts.push(h('div.pg-muted', p.sub));
    } else if (p.audio && !p.big) parts.push(h('div.pg-audio-prompt', ctx.speakBtn(p.audio, p.lang, { big: true })));
    return parts.length ? h('div.pg-prompt', parts) : null;
  }
  function card(ex, kids) {
    var tag = ex.area ? h('span.pg-chip.is-mini.pg-skill-chip', { style: ctx.skillStyle(ex.area) }, ctx.skillIcon(ex.area), ctx.ml(c.skill[ex.area] ? c.skill[ex.area].short : ex.area)) : null;
    var cardEl = h('article.pg-qcard.is-' + ex.type, { 'aria-live': 'polite' }, h('div.pg-qmeta', tag, ex._retry ? h('span.pg-chip.is-mini.is-warn', t('player.retry')) : null), kids);
    U.clear(stage).appendChild(cardEl);
    requestAnimationFrame(function () { cardEl.classList.add('is-in'); });
    return cardEl;
  }
  function checkDock(enabled, onCheck, extraBtns) {
    var check = ctx.btn(t('player.check'), { kind: 'primary', size: 'lg', kbd: '↵', disabled: !enabled, onClick: onCheck });
    check.classList.add('pg-check-btn');
    U.clear(dock).appendChild(h('div.pg-dock-inner.is-check',
      h('div.pg-dock-left', extraBtns || (cur.ex.noScore ? null : ctx.btn(t('player.skip'), { kind: 'ghost', onClick: function () { if (!cur.answered) record(false, { skipped: true }); } }))),
      check));
    return check;
  }
  function enableCheck(on) { var b = U.$('.pg-check-btn', dock); if (b) b.disabled = !on; }
  function autoSpeak(text, lang) { if (text && PG.speech.canSpeak(lang) && st.autoplay !== false) setTimeout(function () { PG.speech.speak(text, lang); }, 250); }

  function render(ex) {
    var fn = R[ex.type] || R.pick;
    fn(ex);
  }
  var R = {};
  R.intro = function (ex) {
    var kids;
    if (ex.word) {
      var w = ex.word, g = PG.Content.article(w, co.target);
      kids = h('div.pg-intro',
        h('div.pg-eyebrow', U.svg(PG.icons.sparkle), t('player.newWord')),
        ctx.photo(w.pic, 'is-intro'),
        h('div.pg-intro-word', g ? h('span.pg-article', g) : null, ctx.lt(w.t[co.target], co.target), ctx.speakSet(w.t[co.target], co.target, true)),
        w.roman[co.target] ? h('div.pg-roman.is-big', w.roman[co.target]) : null,
        h('div.pg-intro-tr', ctx.lt(w.t[co.native], co.native)),
        (w.alt[co.target] || []).length ? h('div.pg-muted.is-small', t('player.alsoSaid', { x: w.alt[co.target].join(' · ') })) : null);
      autoSpeak(w.t[co.target], co.target);
    } else {
      var i = ex.idiom;
      kids = h('div.pg-intro.is-idiom',
        h('div.pg-eyebrow', U.svg(PG.icons.quote), t('player.newIdiom')),
        h('div.pg-intro-word.is-idiom', ctx.lt('“' + i.text + '”', co.target), ctx.speakBtn(i.text, co.target, { big: true })),
        i.roman ? h('div.pg-roman', i.roman) : null,
        ctx.ml(i.literal) ? h('div.pg-idiom-lit', h('small', t('player.literally')), h('span', ctx.ml(i.literal))) : null,
        h('div.pg-idiom-mean', h('small', t('player.means')), h('strong', ctx.ml(i.meaning))),
        h('div.pg-idiom-ex', ctx.speakBtn(i.example, co.target), h('div', h('span', ctx.lt(i.example, co.target)), i.exampleRoman ? h('small.pg-roman', i.exampleRoman) : null, h('small.pg-muted', ctx.ml(i.exampleTr)))));
      autoSpeak(i.text, co.target);
    }
    card(ex, kids);
    var go = ctx.btn(t('player.gotIt'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, kbd: '↵', onClick: function () {
      if (ex.word) L.learn('w:' + ex.word.id); else { if (L.learn('i:' + ex.idiom.id)) L.count('idioms'); }
      advance(); } });
    U.clear(dock).appendChild(h('div.pg-dock-inner.is-check', h('div.pg-dock-left'), go));
    cur.primary = go;
  };
  R.note = function (ex) {
    var tp = c.topic[ex.topicId];
    card(ex, h('div.pg-note', { style: ctx.skillStyle(tp.kind === 'phonetics' ? 'phonetics' : tp.kind) },
      h('div.pg-eyebrow', U.svg(PG.icons.bulb), t('player.tip') + ' · ' + t('kind.' + tp.kind)),
      h('h2.pg-h2.is-left', ctx.ml(tp.title)),
      h('p.pg-guide-note', { html: U.md(ctx.ml(tp.note)) }),
      h('ul.pg-rules', tp.rules.map(function (r, i) { var x = ctx.ml(r); return x ? h('li', h('span.pg-rule-n', String(i + 1)), h('span', { html: U.md(x) })) : null; }))));
    var go = ctx.btn(t('player.gotIt'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, kbd: '↵', onClick: advance });
    U.clear(dock).appendChild(h('div.pg-dock-inner.is-check', h('div.pg-dock-left'), go));
    cur.primary = go;
  };
  R.pick = function (ex) {
    var opts = h('div.pg-options' + (ex.grid ? '.is-grid' : '') + (ex.tone ? '.is-tones' : '') + (ex.wide ? '.is-wide' : ''), { role: 'radiogroup' }, ex.options.map(function (o, k) {
      var body = o.tone !== undefined ? [PG.fx.toneContour(o.tone, 46), h('span.pg-option-text', t('tone.' + o.tone))]
        : [ctx.photo(o.pic, 'is-option'), o.text ? h('span.pg-option-text', o.empty ? t('player.nothing') : ctx.lt(o.text, o.lang)) : null,
          o.roman ? h('span.pg-option-roman', o.roman) : null];
      var b = h('button.pg-option', { type: 'button', role: 'radio', 'aria-checked': 'false', 'data-id': o.id, style: { '--k': k } },
        h('span.pg-option-key', String(k + 1)), body, h('span.pg-option-mark'));
      b.addEventListener('click', function () {
        if (cur.answered) return;
        cur.value = o.id;
        U.$$('.pg-option', opts).forEach(function (x) { var on = x === b; x.classList.toggle('is-selected', on); x.setAttribute('aria-checked', String(on)); });
        if (o.text && o.audio && PG.speech.canSpeak(o.lang)) PG.speech.speak(o.audio, o.lang);
        PG.fx.sound.play('select'); enableCheck(true);
      });
      return b;
    }));
    card(ex, [instruction(ex), textBlock(ex.prompt), opts]);
    if (ex.prompt && ex.prompt.audio && (ex.prompt.big || ex.instruction === 'ex.meaning')) autoSpeak(ex.prompt.audio, ex.prompt.lang);
    checkDock(false, function () {
      var ok = cur.value === ex.answer;
      U.$$('.pg-option', opts).forEach(function (b) { b.disabled = true; if (b.dataset.id === ex.answer) b.classList.add('is-correct'); else if (b.dataset.id === cur.value) b.classList.add('is-wrong'); });
      var right = ex.options.filter(function (o) { return o.id === ex.answer; })[0] || {};
      record(ok, { solution: right.tone !== undefined ? t('tone.' + right.tone) : right.text, solutionLang: right.lang });
    });
  };
  R.match = function (ex) {
    var sel = null, matched = 0, mistakes = 0;
    var left = E.shuffle(ex.pairs, Math.random), right = E.shuffle(ex.pairs, Math.random);
    function side(list, which) {
      return h('div.pg-match-col', list.map(function (p) {
        var s = p[which];
        var b = h('button.pg-match-btn', { type: 'button', 'data-id': p.id, 'data-side': which }, ctx.photo(s.pic, 'is-match'), s.text ? ctx.lt(s.text, s.lang) : null);
        b.addEventListener('click', function () {
          if (b.classList.contains('is-done')) return;
          if (which === 'left' && s.audio && PG.speech.canSpeak(s.lang)) PG.speech.speak(s.audio, s.lang);
          if (!sel || sel.dataset.side === which) { if (sel) sel.classList.remove('is-selected'); sel = b; b.classList.add('is-selected'); PG.fx.sound.play('select'); return; }
          if (sel.dataset.id === b.dataset.id) {
            [sel, b].forEach(function (x) { x.classList.remove('is-selected'); x.classList.add('is-done'); }); sel = null; matched++; PG.fx.sound.play('correct');
            if (matched === ex.pairs.length) setTimeout(function () { record(mistakes === 0, { note: mistakes ? t('player.matchMistakes', { n: mistakes }) : '' }); }, 350);
          } else {
            mistakes++; var a = sel; [a, b].forEach(function (x) { x.classList.add('is-bad'); }); PG.fx.sound.play('wrong');
            setTimeout(function () { [a, b].forEach(function (x) { x.classList.remove('is-bad', 'is-selected'); }); }, 450); sel = null;
          }
        });
        return b;
      }));
    }
    card(ex, [instruction(ex), h('div.pg-match', side(left, 'left'), side(right, 'right'))]);
    U.clear(dock).appendChild(h('div.pg-dock-inner.is-check', h('div.pg-dock-left', h('span.pg-muted', t('player.matchHint')))));
  };
  R.build = function (ex) {
    var chosen = [], bank = h('div.pg-tiles', { dir: dirOf(ex.lang) }), line = h('div.pg-build-line', { 'aria-label': t('player.yourAnswer'), dir: dirOf(ex.lang) });
    var tiles = ex.tiles.map(function (tx, k) { return { k: k, text: tx }; });
    function paint() {
      U.clear(line); U.clear(bank);
      chosen.forEach(function (tl) { line.appendChild(h('button.pg-tile.is-chosen', { type: 'button', onclick: function () { if (cur.answered) return; chosen = chosen.filter(function (x) { return x !== tl; }); PG.fx.sound.play('select'); paint(); } }, ctx.lt(tl.text, ex.lang))); });
      tiles.forEach(function (tl) {
        var used = chosen.indexOf(tl) >= 0;
        bank.appendChild(h('button.pg-tile' + (used ? '.is-used' : ''), { type: 'button', disabled: used || null, onclick: function () {
          if (cur.answered) return;
          chosen.push(tl); PG.fx.sound.play('select');
          if (PG.speech.canSpeak(ex.lang) && ex.lang !== 'zh' && st.tileAudio) PG.speech.speak(tl.text, ex.lang);
          paint(); } }, ctx.lt(tl.text, ex.lang)));
      });
      enableCheck(chosen.length > 0);
    }
    card(ex, [instruction(ex), textBlock(ex.prompt), line, bank]);
    if (ex.prompt && ex.prompt.audio) autoSpeak(ex.prompt.audio, ex.prompt.lang);
    checkDock(false, function () {
      var norm = function (a) { return a.map(function (x) { return E.normText(x); }).join(' '); };
      var got = norm(chosen.map(function (x) { return x.text; }));
      var ok = ex.answers.some(function (a) { return norm(a) === got || norm(a).replace(/ /g, '') === got.replace(/ /g, ''); });
      line.classList.add(ok ? 'is-good' : 'is-bad');
      record(ok, { solution: ex.solution, solutionLang: ex.lang, roman: ex.roman, reveal: ex.reveal });
    });
    paint();
  };
  /** Writing direction of a language's text (so that e.g. Arabic punctuation lands at the end of the line). */
  function dirOf(lang) { return (c.lang[lang] || {}).dir === 'rtl' ? 'rtl' : 'ltr'; }
  // letters that are not on every keyboard, offered as keys under typed answers
  var KEYS = { pt: ['á', 'à', 'â', 'ã', 'ç', 'é', 'ê', 'í', 'ó', 'ô', 'õ', 'ú'], es: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'],
    fr: ['à', 'â', 'ç', 'é', 'è', 'ê', 'ë', 'î', 'ï', 'ô', 'ù', 'û', 'œ'], de: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'], pinyin: ['ā', 'á', 'ǎ', 'à', 'ē', 'é', 'ě', 'è', 'ī', 'í', 'ǐ', 'ì', 'ō', 'ó', 'ǒ', 'ò', 'ū', 'ú', 'ǔ', 'ù', 'ü', 'ǚ'] };
  R.type = function (ex) {
    var input = h(ex.long ? 'textarea.pg-input.pg-type-input' : 'input.pg-input.pg-type-input', { type: 'text', rows: ex.long ? 2 : null, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      lang: ex.lang === 'pinyin' ? 'zh-Latn' : (c.lang[ex.lang] || {}).bcp47, dir: ex.lang === 'pinyin' ? 'ltr' : dirOf(ex.lang), placeholder: ex.lang === 'pinyin' ? t('player.pinyinHint') : ex.lang === 'zh' ? t('player.zhHint') : t('player.typeHere', { lang: c.langName(ex.lang === 'pinyin' ? 'zh' : ex.lang) }) });
    input.addEventListener('input', function () { enableCheck(!!input.value.trim()); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && input.value.trim()) { e.preventDefault(); e.stopPropagation(); if (!cur.answered) doCheck(); else advance(); } });
    var keys = KEYS[ex.keyboard] ? h('div.pg-keys', KEYS[ex.keyboard].map(function (k) {
      return h('button.pg-key', { type: 'button', onclick: function () { var s = input.selectionStart || input.value.length; input.value = input.value.slice(0, s) + k + input.value.slice(input.selectionEnd || s); input.focus(); input.setSelectionRange(s + 1, s + 1); enableCheck(true); } }, k);
    })) : null;
    card(ex, [instruction(ex), textBlock(ex.prompt), ex.hint ? h('div.pg-qhint', U.svg(PG.icons.info), ex.hint) : null, input, keys]);
    if (ex.prompt && ex.prompt.audio && ex.prompt.big) autoSpeak(ex.prompt.audio, ex.prompt.lang);
    function doCheck() {
      var g = E.practiceText(ex.accepted, input.value);
      input.disabled = true; input.classList.add(g.ok ? 'is-good' : 'is-bad');
      record(g.ok, { solution: ex.solution, solutionLang: ex.lang === 'pinyin' ? 'zh' : ex.lang, note: g.note ? t('player.note.' + g.note, { x: ex.solution }) : '', reveal: ex.reveal });
    }
    checkDock(false, doCheck);
    setTimeout(function () { input.focus({ preventScroll: true }); }, 200);
  };
  R.speak = function (ex) {
    var res = h('div.pg-speak-result'), tries = 0;
    var canSR = PG.speech.canListen(), canRec = PG.speech.canRecord();
    var mic = ctx.btn(canSR ? t('speak.sayIt') : t('speak.record'), { kind: 'primary', size: 'lg', icon: canSR ? 'mic' : 'record', onClick: canSR ? listen : rec });
    function listen() {
      mic.disabled = true; mic.classList.add('is-listening'); U.clear(res).appendChild(h('span.pg-muted', t('speak.listening')));
      PG.speech.listen(ex.lang).then(function (r) {
        mic.disabled = false; mic.classList.remove('is-listening'); tries++;
        var zh = ex.lang === 'zh', cmp = zh ? PG.tones.bestCompare(r.alternatives || [r.text], ex.text, ex.roman) : null;
        var score = zh ? cmp.score : PG.speech.match(r, ex.text), ok = score >= 70;
        U.clear(res).appendChild(h('div.pg-speak-score.is-' + (ok ? 'good' : score >= 50 ? 'part' : 'bad'), h('strong', score + '%'), h('span', t('speak.heard', { x: zh ? cmp.text : r.text }))));
        if (zh) res.appendChild(PG.tones.feedback(ctx, cmp));
        if (ok || tries >= 3) { var c0 = L.course(); c0.speak = c0.speak || { n: 0, ok: 0, best: 0 }; c0.speak.n++; if (ok) { c0.speak.ok++; L.count('speakOk'); } c0.speak.best = Math.max(c0.speak.best || 0, score); record(ok, { note: t('speak.match', { n: score }) }); }
      }, function (e) {
        mic.disabled = false; mic.classList.remove('is-listening');
        U.clear(res).appendChild(h('p.pg-form-error', t('speak.error.' + (['not-allowed', 'no-speech', 'network', 'unsupported'].indexOf(e.code) >= 0 ? e.code : 'other'))));
      });
    }
    var recHandle = null;
    function rec() {
      if (recHandle) { var hd = recHandle; recHandle = null; mic.querySelector('span').textContent = t('speak.record');
        hd.stop().then(function (url) {
          U.clear(res).appendChild(h('div.pg-self-check', h('audio', { controls: true, src: url }), h('p', t('speak.compare')),
            h('div.pg-cta', ctx.btn(t('speak.selfGood'), { kind: 'primary', icon: 'check', onClick: function () { L.count('speakOk'); record(true); } }),
              ctx.btn(t('speak.selfBad'), { kind: 'ghost', onClick: function () { record(false); } }))));
        });
        return; }
      PG.speech.record().then(function (hd) { recHandle = hd; mic.querySelector('span').textContent = t('speak.stop'); U.clear(res).appendChild(h('span.pg-muted', t('speak.recording'))); },
        function () { U.clear(res).appendChild(h('p.pg-form-error', t('speak.error.not-allowed'))); });
    }
    card(ex, [instruction(ex), h('div.pg-speak-target', h('div.pg-prompt-text.is-big', ctx.lt(ex.text, ex.lang)), ex.roman ? h('div.pg-roman', ex.roman) : null, ex.tr ? h('div.pg-muted', ex.tr) : null,
      h('div.pg-audio-prompt', ctx.speakSet(ex.text, ex.lang, true))),
      (canSR || canRec) ? h('div.pg-speak-actions', mic) : h('p.pg-muted', t('speak.unavailable')), res]);
    U.clear(dock).appendChild(h('div.pg-dock-inner.is-check', h('div.pg-dock-left'),
      ctx.btn(t('speak.cantNow'), { kind: 'ghost', onClick: function () { if (ex.optional) { scored -= first[ex._i] === undefined ? 1 : 0; ex.noScore = true; advance(); } else record(false, { skipped: true }); } })));
  };
  R.trace = function (ex) {
    var size = Math.min(320, window.innerWidth - 80), dpr = window.devicePixelRatio || 1;
    var cv = h('canvas.pg-trace-canvas', { width: size * dpr, height: size * dpr, style: { width: size + 'px', height: size + 'px' }, 'aria-label': t('ex.trace') });
    var g = cv.getContext('2d'), drawing = false, strokes = 0, guide = true;
    var font = function (px) { return '400 ' + px + 'px "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif'; };
    function paintGuide() {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size);
      g.strokeStyle = 'rgba(128,128,128,.35)'; g.setLineDash([6, 6]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(size / 2, 0); g.lineTo(size / 2, size); g.moveTo(0, size / 2); g.lineTo(size, size / 2); g.stroke(); g.setLineDash([]);
      if (guide) { g.fillStyle = 'rgba(128,128,128,.22)'; g.font = font(size * 0.78); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ex.char, size / 2, size / 2 + size * 0.03); }
    }
    var ink = document.createElement('canvas'); ink.width = size; ink.height = size; var ig = ink.getContext('2d');
    function pt(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    var last = null, lw = size * 0.055;
    cv.addEventListener('pointerdown', function (e) { if (cur.answered) return; drawing = true; last = pt(e); cv.setPointerCapture(e.pointerId); strokes++; enableCheck(true); });
    cv.addEventListener('pointermove', function (e) {
      if (!drawing) return; var p = pt(e);
      [g, ig].forEach(function (x, k) { if (k === 0) x.setTransform(dpr, 0, 0, dpr, 0, 0); x.strokeStyle = k ? '#000' : getComputedStyle(el).getPropertyValue('--cat') || '#6366f1';
        x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(last[0], last[1]); x.lineTo(p[0], p[1]); x.stroke(); });
      last = p;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { cv.addEventListener(ev, function () { drawing = false; }); });
    function score() {
      var m = document.createElement('canvas'); m.width = size; m.height = size; var mg = m.getContext('2d');
      mg.font = font(size * 0.78); mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.fillText(ex.char, size / 2, size / 2 + size * 0.03);
      var A = mg.getImageData(0, 0, size, size).data, B = ig.getImageData(0, 0, size, size).data, step = 3, glyph = 0, ink2 = 0, hitI = 0, hitG = 0, R2 = Math.round(lw * 0.9);
      var on = function (D, x, y) { return x >= 0 && y >= 0 && x < size && y < size && D[(y * size + x) * 4 + 3] > 100; };
      var near = function (D, x, y) { for (var dy = -R2; dy <= R2; dy += 3) for (var dx = -R2; dx <= R2; dx += 3) if (on(D, x + dx, y + dy)) return true; return false; };
      for (var y = 0; y < size; y += step) for (var x = 0; x < size; x += step) {
        if (on(A, x, y)) { glyph++; if (near(B, x, y)) hitG++; }
        if (on(B, x, y)) { ink2++; if (near(A, x, y)) hitI++; }
      }
      var prec = ink2 ? hitI / ink2 : 0, recall = glyph ? hitG / glyph : 0;
      return prec + recall ? Math.round(100 * 2 * prec * recall / (prec + recall)) : 0;
    }
    card(ex, [instruction(ex), h('div.pg-trace', h('div.pg-trace-info', h('div.pg-prompt-text.is-big', ctx.lt(ex.char, 'zh')), h('div.pg-roman', ex.roman), h('div.pg-muted', ex.meaning),
      ctx.speakBtn(ex.char, 'zh', { big: true }),
      h('div.pg-cta', ctx.btn(t('trace.clear'), { kind: 'ghost', size: 'sm', icon: 'redo', onClick: function () { ig.clearRect(0, 0, size, size); strokes = 0; paintGuide(); enableCheck(false); } }),
        ctx.btn(t('trace.guide'), { kind: 'ghost', size: 'sm', icon: 'eye', onClick: function () { guide = !guide; ig.clearRect(0, 0, size, size); paintGuide(); } }))), cv)]);
    paintGuide();
    checkDock(false, function () {
      var s = score(), ok = s >= 55 && strokes > 0;
      if (ok) L.count('traces');
      record(ok, { note: t('trace.score', { n: s }) });
    });
  };
  R.free = function (ex) {
    var ta = h('textarea.pg-input.pg-free-input', { rows: 6, lang: (c.lang[ex.lang] || {}).bcp47, dir: dirOf(ex.lang), placeholder: t('free.placeholder') });
    var chips = h('div.pg-free-words'), counter = h('span.pg-muted');
    var count = function (s) { return ex.lang === 'zh' ? (s.match(/[\u4e00-\u9fff]/g) || []).length || s.trim().split(/\s+/).filter(Boolean).length : s.trim().split(/\s+/).filter(Boolean).length; };
    function paint() {
      var v = ta.value, low = E.normText(v);
      U.clear(chips); ex.words.forEach(function (w) { chips.appendChild(h('span.pg-chip' + (low.indexOf(E.normText(w)) >= 0 ? '.is-good' : ''), w)); });
      var n = count(v); counter.textContent = t(ex.lang === 'zh' ? 'free.chars' : 'free.words', { n: n, min: ex.min });
      counter.classList.toggle('is-ok', n >= ex.min);
      enableCheck(n > 0);
    }
    ta.addEventListener('input', paint);
    card(ex, [h('div.pg-eyebrow', U.svg(PG.icons.pen), t('free.title')), h('h2.pg-qprompt', ex.task), h('div.pg-free-meta', h('small', t('free.use')), chips, counter), ta]);
    checkDock(false, function () {
      ta.disabled = true;
      var used = ex.words.filter(function (w) { return E.normText(ta.value).indexOf(E.normText(w)) >= 0; }).length, n = count(ta.value);
      var rubric = h('div.pg-rubric', [0, 1, 2, 3, 4, 5].map(function (v) {
        return h('button.pg-rubric-btn', { type: 'button', title: t('rubric.' + v + '.desc'), onclick: function () {
          var xp = Math.round(v * 2 + (n >= ex.min ? 3 : 0) + used);
          L.log({ xp: xp }); L.count('freeTexts'); if (v >= 3) L.count('freeGood');
          PG.ui.toast(t('free.saved', { n: xp }), 'good'); advance(); } }, h('strong', String(v)), h('small', t('rubric.' + v))); }));
      U.clear(dock).appendChild(h('div.pg-feedback.is-info',
        h('div.pg-feedback-head', h('span.pg-feedback-icon', U.svg(PG.icons.doc)), h('div', h('strong', t('free.review')), h('small', t('free.checklist', { a: used, b: ex.words.length, n: n, min: ex.min })))),
        h('div.pg-feedback-ans', h('small', t('free.model')), h('span', ctx.lt(ex.model, ex.lang)), ctx.speakBtn(ex.model, ex.lang)),
        h('p.pg-muted.is-small', t('free.rate')), rubric));
    });
    paint();
  };

  // ----------------------------------------------------------------- feedback
  var CHEERS = ['fb.good1', 'fb.good2', 'fb.good3', 'fb.good4', 'fb.good5'];
  function feedback(ok, x) {
    var ex = cur.ex, cheer = t(CHEERS[(pos + combo) % CHEERS.length]);
    if (combo > 0 && [5, 10, 15, 20].indexOf(combo) >= 0) { cheer = t('fb.combo', { n: combo }); PG.fx.sound.play('streak'); PG.fx.confetti({ count: 50 + combo * 4, y: 0.2, power: 6 }); }
    else PG.fx.sound.play(ok ? 'correct' : 'wrong');
    PG.fx.haptic(ok ? 10 : 30);
    if (ok && ex.solutionLang !== 'zh' && x.solution && ex.type === 'pick' && PG.speech.canSpeak(co.target) && x.solutionLang === co.target && st.autoplay !== false) PG.speech.speak(x.solution, co.target);
    var cont = ctx.btn(t('player.continue'), { kind: ok ? 'primary' : 'danger', size: 'lg', icon: 'arrow', iconRight: true, kbd: '↵', onClick: advance });
    var showSol = !ok || x.note;
    U.clear(dock).appendChild(h('div.pg-feedback.is-' + (ok ? 'good' : 'bad'),
      h('div.pg-feedback-head',
        h('span.pg-feedback-icon', U.svg(PG.icons[ok ? 'check' : 'x'])),
        h('div', h('strong', ok ? cheer : x.skipped ? t('fb.skipped') : t('fb.bad')), x.note ? h('small', x.note) : null)),
      showSol && x.solution && !(ok && !x.note) ? h('div.pg-feedback-ans', h('small', t('fb.answer')), h('span', ctx.lt(x.solution, x.solutionLang || co.target)),
        x.roman ? h('small.pg-roman', x.roman) : null, x.solutionLang === co.target ? ctx.speakBtn(x.solution, co.target) : null) : null,
      x.reveal ? h('p.pg-feedback-expl', x.reveal) : null,
      !ok && ex.rule ? h('p.pg-feedback-expl', U.svg(PG.icons.bulb), h('span', { html: U.md(ex.rule) })) : null,
      ex.gloss && !ex.noGloss ? h('p.pg-feedback-expl.is-gloss', ex.gloss) : null,
      h('div.pg-feedback-foot', cont)));
    cur.primary = cont;
    setTimeout(function () { cont.focus({ preventScroll: true }); }, 60);
  }

  // ------------------------------------------------------------------ finish
  function finish() {
    if (finished) return; finished = true;
    clearInterval(timer);
    var keys = Object.keys(first), correct = keys.filter(function (k) { return first[k]; }).length, total = speed ? keys.length : Math.max(keys.length, 0);
    var res = E.lessonResult(correct, total), ms = Date.now() - t0;
    if (speed) { res.xp = Math.round(correct * 1.5); var cc = L.course().counters; cc.speedBest = Math.max(cc.speedBest || 0, correct); }
    var unitDone = false, wasDone = false;
    if (isLesson) {
      var u0 = id.split(':')[0], rv = cd.lessons[u0 + ':review'];
      wasDone = !!(rv && rv.best >= E.PASS);
      res.ms = ms;
      if (testOut) {
        if (res.passed) { var ids0 = PG.pathState(c, co, cd).ids, idx = ids0.indexOf(u0), curIdx = cd.unlockedTo ? ids0.indexOf(cd.unlockedTo) : -1; if (idx > curIdx) cd.unlockedTo = u0; }
        L.log({ xp: res.xp, ms: ms, lessons: 1 });
      } else L.finishLesson(id, res);
      unitDone = id.split(':')[1] === 'review' && res.passed && !wasDone && !testOut;
    } else L.log({ xp: res.xp, ms: ms });
    L.checkBadges(); L.save(true);
    U.clear(dock);
    var title = testOut ? (res.passed ? t('end.testOutPass') : t('end.testOutFail')) : unitDone ? t('end.unitDone') : res.passed || !isLesson ? t('end.done') : t('end.keepGoing');
    var stars = isLesson && !testOut ? h('div.pg-end-stars', [1, 2, 3].map(function (k) { var s = h('i' + (k <= res.stars ? '.is-on' : ''), U.svg(PG.icons.star)); s.style.animationDelay = (0.4 + k * 0.25) + 's'; return s; })) : null;
    var ring = PG.fx.ring({ value: total ? 100 * correct / total : 0, size: 150, stroke: 12, color: '#22c55e', color2: '#0ea5e9', label: total ? res.pct : 0, sub: '%' });
    var nextBtn;
    var ps = PG.pathState(c, co, L.course()), nx = ps.next;
    if (isLesson && nx && nx.id !== id && (res.passed || testOut)) nextBtn = ctx.btn(t('end.next'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, kbd: '↵', onClick: function () { ctx.go('lesson/' + nx.id); } });
    else nextBtn = ctx.btn(isLesson ? t('end.backPath') : t('end.backPractice'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, kbd: '↵', onClick: function () { ctx.go(isLesson ? 'path' : 'practice'); } });
    var missed = keys.filter(function (k) { return !first[k]; }).length;
    U.clear(stage).appendChild(h('div.pg-end',
      h('div.pg-eyebrow', isLesson ? ctx.ml(unit.title) : t('practice.' + mode + '.title')),
      h('h1.pg-h1', title), stars,
      h('div.pg-end-main', ring,
        h('div.pg-end-stats',
          h('div', h('strong', '+' + res.xp), h('small', 'XP')),
          h('div', h('strong', correct + '/' + total), h('small', t('end.firstTry'))),
          h('div', h('strong', String(bestCombo)), h('small', t('end.combo'))),
          h('div', h('strong', U.fmtDuration(ms)), h('small', t('end.time'))))),
      h('div.pg-cta.is-center', nextBtn,
        missed && !speed ? ctx.btn(t('end.mistakes', { n: missed }), { kind: 'ghost', icon: 'redo', onClick: function () { ctx.go('practice/mistakes'); } }) : null,
        ctx.btn(t('end.again'), { kind: 'ghost', icon: 'redo', onClick: function () { ctx.rerender(); } }))));
    cur = { primary: nextBtn, answered: true, ex: {} };
    if (PG.usage) PG.usage.track(isLesson ? 'lesson_end' : 'practice_end', { id: isLesson ? id : undefined, kind: isLesson ? id.split(':')[1] : undefined, mode: mode || undefined,
      pct: res.pct, passed: !!res.passed, n: total, ms: ms });
    if (res.passed || speed) { setTimeout(function () { PG.fx.confetti({ count: unitDone ? 220 : 120 }); PG.fx.sound.play('levelup'); }, 400); }
    if (unitDone) PG.ui.toast(t('end.unlocked'), 'good', 4000);
    paintTop(); bar.style.width = '100%';
  }
  function exit() {
    if (finished || !Object.keys(first).length) return ctx.go(isLesson ? 'path' : 'practice');
    var m = PG.ui.modal(h('div.pg-modal-body', h('h3', t('player.quitTitle')), h('p', t('player.quitBody')),
      h('div.pg-modal-actions', ctx.btn(t('player.keepGoing'), { kind: 'primary', onClick: function () { m.close(); } }),
        ctx.btn(t('player.quit'), { kind: 'ghost', onClick: function () { m.close(); L.log({ ms: Date.now() - t0 }); L.save(true); ctx.go(isLesson ? 'path' : 'practice'); } }))));
  }
  function onKey(e) {
    if (U.$('.pg-modal')) return;
    var tag = e.target && e.target.tagName;
    if (e.key === 'Enter' && !/textarea/i.test(tag)) {
      if (/input/i.test(tag)) return;
      var chk = U.$('.pg-check-btn', dock);
      if (cur && cur.primary && document.body.contains(cur.primary) && !cur.primary.disabled) { e.preventDefault(); cur.primary.click(); return; }
      if (chk && !chk.disabled) { e.preventDefault(); chk.click(); }
      return;
    }
    if (/input|textarea/i.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[1-6]$/.test(e.key) && cur && !cur.answered) { var b = U.$$('.pg-option', stage)[+e.key - 1]; if (b) { e.preventDefault(); b.click(); } }
  }
  document.addEventListener('keydown', onKey);
  if (window.__PG_TEST__) window.__PG_TEST__.player = { current: function () { return cur && cur.ex; }, session: session };
  return {
    el: el, focus: true,
    mount: function () {
      if (PG.usage) PG.usage.track(isLesson ? 'lesson_start' : 'practice_start', isLesson ? { id: id, kind: id.split(':')[1], unit: id.split(':')[0], testOut: testOut || undefined } : { mode: mode });
      next(); if (speed) timer = setInterval(function () { paintTop(); if (Date.now() - t0 >= SPEED_MS && !cur.answered) finish(); }, 250); },
    destroy: function () {
      document.removeEventListener('keydown', onKey); clearInterval(timer);
      if (!finished && PG.usage) PG.usage.track(isLesson ? 'lesson_quit' : 'practice_quit', { id: isLesson ? id : undefined, kind: isLesson ? id.split(':')[1] : undefined, mode: mode || undefined,
        answered: Object.keys(first).length, of: scored, ms: Date.now() - t0 });
      if (!finished && Object.keys(first).length) { L.log({ ms: Date.now() - t0 }); } L.save(true); }
  };
};

/* ==========================================================================
   65-practice.js: practice hub. A personalised session (due and weak words,
   recent mistakes, grammar and sounds), mistakes only, one skill at a time,
   a picture-only round (Rosetta Stone style immersion) and a 60-second round.
   Everything draws from the units opened on the path.
   ========================================================================== */
PG.views.practice = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course();
  var ps = PG.pathState(c, co, cd), today = U.dayKey();
  var sk = cd.skills || {}, tone = function (a) { var s = sk[a]; return s && s.n ? Math.round(100 * s.ok / s.n) + '%' : '–'; };
  var due = Object.keys(cd.cards).filter(function (k) { return cd.cards[k].due <= today; }).length;
  var voice = PG.speech.canSpeak(co.target);
  var MODES = [
    ['smart', 'sparkle', 'vocab', t('practice.smart.meta', { n: due })],
    ['mistakes', 'redo', 'writing', t('practice.mistakes.meta', { n: (cd.mistakes || []).length }), !(cd.mistakes || []).length],
    ['listening', 'ear', 'listening', voice ? t('practice.accuracy', { x: tone('listening') }) : t('practice.noVoice'), !voice],
    ['speaking', 'mic', 'speaking', PG.speech.canListen() ? t('practice.speaking.meta') : PG.speech.canRecord() ? t('practice.speaking.record') : t('practice.noMic'), !PG.speech.canListen() && !PG.speech.canRecord()],
    ['grammar', 'puzzle', 'grammar', t('practice.accuracy', { x: tone('grammar') })],
    ['sounds', 'wave', 'phonetics', t('practice.accuracy', { x: tone('phonetics') })],
    ['idioms', 'quote', 'idioms', t('practice.accuracy', { x: tone('idioms') }), !c.idiomsFor(co.target).length],
    ['writing', 'pen', 'writing', t('practice.accuracy', { x: tone('writing') })],
    ['pictures', 'image', 'vocab', c.pictured().length >= 4 ? t('practice.pictures.meta') : t('practice.pictures.none'), c.pictured().length < 4],
    ['speed', 'timer', 'phonetics', t('practice.speed.meta', { n: (cd.counters || {}).speedBest || 0 })]
  ];
  // modes the learner's objectives recommend come first, with the objective's icon
  var rec = PG.objectives.practice(c, ps.objectives), recBy = {};
  ps.objectives.forEach(function (oid) { c.objective[oid].practice.forEach(function (m) { (recBy[m] = recBy[m] || []).push(c.objective[oid]); }); });
  if (rec.length) MODES = MODES.slice(0, 1).concat(MODES.slice(1).filter(function (m) { return rec.indexOf(m[0]) >= 0; }), MODES.slice(1).filter(function (m) { return rec.indexOf(m[0]) < 0; }));
  var grid = h('div.pg-practice-grid', MODES.map(function (m, i) {
    var off = !!m[4];
    return h('button.pg-practice-card.pg-reveal' + (i === 0 ? '.is-hero' : '') + (off ? '.is-off' : ''), { type: 'button', disabled: off || null,
      style: Object.assign(ctx.skillStyle(m[2]), { transitionDelay: (i * 40) + 'ms' }),
      onclick: function () { ctx.go(m[0] === 'speaking' ? 'speak/speak' : 'practice/' + m[0]); } },
      h('span.pg-practice-icon', U.svg(PG.icons[m[1]])),
      h('div', h('h3', t('practice.' + m[0] + '.title')), h('p', t('practice.' + m[0] + '.body')), h('small', m[3]),
        recBy[m[0]] ? h('span.pg-chip.is-mini.pg-rec-chip', recBy[m[0]].map(function (o) { return ctx.objIcon(o, 'is-xs'); }), t('practice.recommended')) : null),
      h('span.pg-bento-go', U.svg(PG.icons.arrow)));
  }));
  // weakest topics with enough answers: one tap to work on them
  var tp = Object.keys(cd.topics || {}).map(function (k) { var v = cd.topics[k]; return { k: k, n: v.n, p: v.ok / v.n }; })
    .filter(function (x) { return x.n >= 3 && x.p < 0.8 && c.topic[x.k]; }).sort(function (a, b) { return a.p - b.p; }).slice(0, 4);
  var weak = tp.length ? h('section.pg-card.pg-reveal', h('div.pg-eyebrow', t('practice.weak')), h('h3.pg-h3', t('practice.weakTitle')),
    h('div.pg-focus-list', tp.map(function (x) {
      var topic = c.topic[x.k];
      return h('button.pg-focus-row', { type: 'button', style: ctx.skillStyle(topic.kind === 'phonetics' ? 'phonetics' : topic.kind), onclick: function () { PG.guidebook(ctx, topic.unit); } },
        h('span.pg-focus-dot'), h('div', h('strong', ctx.ml(topic.title)), h('small', t('kind.' + topic.kind) + ' · ' + t('practice.answers', { n: x.n }))),
        h('span.pg-focus-score', Math.round(x.p * 100) + '%'));
    }))) : null;
  var el = h('div.pg-page.pg-practice',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('nav.practice')), h('h1.pg-h1.pg-reveal', t('practice.h1')), h('p.pg-lede.pg-reveal', t('practice.lede', { n: ps.openUnits.length }))),
    grid, weak);
  return { el: el };
};

/* ==========================================================================
   66-vocab.js: the course's reference: words (with mastery and flashcards),
   phrases and dialogues, idioms (with equivalents across languages) and the
   guide (grammar, sounds and writing notes). Everything can be heard.
   ========================================================================== */
PG.views.vocab = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course();
  var hasPics = c.pictured().length >= 4;                             // a photo column only when this copy has photos
  var disp = PG.Content.disp, today = U.dayKey(), tab = ctx.params[0] || 'words';
  var ps = PG.pathState(c, co, cd);
  var TABS = [['words', 'book'], ['phrases', 'chat'], ['idioms', 'quote'], ['guide', 'bulb']];
  var state = U.store.get('vocabFilter', { q: '', unit: '', mastery: '', hsk: '' });
  var zh = co.target === 'zh';
  var body = h('div.pg-vocab-body');
  var MCOL = ['#94a3b8', '#f97316', '#eab308', '#22c55e', '#6366f1'];
  function mastery(id) { return E.mastery(cd.cards[id]); }
  function dots(m) { return h('span.pg-mastery', { title: t('mastery.' + m) }, [1, 2, 3, 4].map(function (k) { return h('i' + (k <= m ? '.is-on' : ''), { style: k <= m ? { background: MCOL[m] } : null }); })); }
  function deckBtn(cid) {
    var inDeck = !!cd.cards[cid];
    var b = h('button.pg-icon-btn.is-sm.pg-deck-btn' + (inDeck ? '.is-on' : ''), { type: 'button', 'aria-label': inDeck ? t('vocab.inDeck') : t('vocab.addDeck'), title: inDeck ? t('vocab.inDeck') : t('vocab.addDeck'),
      onclick: function (e) { e.stopPropagation(); if (cd.cards[cid]) return; cd.cards[cid] = E.newCard(today); L.touch(); b.classList.add('is-on'); U.clear(b).appendChild(U.svg(PG.icons.check)); PG.ui.toast(t('vocab.added'), 'good'); } },
      U.svg(PG.icons[inDeck ? 'check' : 'plus']));
    return b;
  }
  /** Four small marks: read, heard, said and written right at least once (see learner.markWord). */
  function skillPips(id) {
    var sk = L.wordSkills(id);
    return h('span.pg-word-skills', { title: t('vocab.skillsTitle') },
      [['read', 'book'], ['listen', 'ear'], ['speak', 'mic'], ['write', 'pen']].map(function (x) {
        return h('i' + (sk[x[0]] ? '.is-on' : ''), { title: t('vocab.skill.' + x[0]) + (sk[x[0]] ? ' ✓' : '') }, U.svg(PG.icons[x[1]]));
      }));
  }
  var fold = function (s) { return E.fold(String(s || '')).replace(/\s+/g, ' '); };
  function wordMatches(w, q) {
    if (!q) return true;
    q = fold(q);
    return [w.t[co.target], w.t[co.native], w.roman[co.target]].concat(w.alt[co.target] || [], w.alt[co.native] || []).some(function (s) { return s && fold(s).indexOf(q) >= 0; });
  }

  function words() {
    var q = h('input.pg-input.is-search', { type: 'search', placeholder: t('vocab.search'), value: state.q, 'aria-label': t('vocab.search') });
    var unitSel = h('select.pg-input.is-sm', { 'aria-label': t('vocab.unit') }, h('option', { value: '' }, t('vocab.allUnits')),
      c.units.map(function (u) { return h('option', { value: u.id, selected: state.unit === u.id || null }, u.level + ' · ' + ctx.ml(u.title)); }));
    var mSel = h('select.pg-input.is-sm', { 'aria-label': t('vocab.mastery') }, h('option', { value: '' }, t('vocab.allMastery')),
      [0, 1, 2, 3, 4].map(function (m) { return h('option', { value: String(m), selected: state.mastery === String(m) || null }, t('mastery.' + m)); }));
    var hskSel = zh && c.hsk.length ? h('select.pg-input.is-sm', { 'aria-label': t('vocab.hsk') }, h('option', { value: '' }, t('vocab.hskAll')),
      ['1', '2'].map(function (l) { return h('option', { value: l, selected: state.hsk === l || null }, 'HSK ' + l); }),
      h('option', { value: 'no', selected: state.hsk === 'no' || null }, t('vocab.hskNone'))) : null;
    var list = h('div.pg-word-list'), count = h('span.pg-muted');
    var dist = [0, 0, 0, 0, 0]; c.words.forEach(function (w) { dist[mastery('w:' + w.id)]++; });
    var painted = null;
    function paint() {
      var hv = hskSel ? hskSel.value : '';
      var key = [q.value, unitSel.value, mSel.value, hv].join('\u0001');
      if (key === painted) return;              // 'change' after 'input' (e.g. the search box losing focus): nothing new
      painted = key;
      state = { q: q.value, unit: unitSel.value, mastery: mSel.value, hsk: hv }; U.store.set('vocabFilter', state);
      var hskOk = function (w) { var lv = c.hskOf[w.id]; return !hv || (hv === 'no' ? !lv : String(lv) === hv); };
      U.clear(list); var n = 0;
      c.units.forEach(function (u) {
        if (state.unit && state.unit !== u.id) return;
        var ws = c.wordsIn(u.id).filter(function (w) { return wordMatches(w, state.q) && (state.mastery === '' || String(mastery('w:' + w.id)) === state.mastery) && (!zh || hskOk(w)); });
        if (!ws.length) return;
        n += ws.length;
        var locked = ps.openUnits.indexOf(u.id) < 0;
        var group = h('section.pg-word-group');                       // one block per unit (rendered lazily off-screen, see CSS)
        list.appendChild(group);
        group.appendChild(h('h3.pg-word-unit', { style: ctx.unitStyle(u) }, ctx.unitIcon(u, 'is-xs'), u.level + ' · ' + ctx.ml(u.title), locked ? h('span.pg-chip.is-mini', U.svg(PG.icons.lock), t('vocab.notYet')) : null));
        ws.forEach(function (w) {
          var g = PG.Content.article(w, co.target);
          var details = null;
          var makeDetails = function () {
          var ex = c.sentences.filter(function (s) { return s.unit === w.unit && disp(s.t[co.target], co.target).toLowerCase().indexOf(String(w.t[co.target]).toLowerCase().replace(/^to /, '')) >= 0; })[0];
          return h('div.pg-word-details',
            (w.alt[co.target] || []).length ? h('p', h('small', t('vocab.also')), ' ', w.alt[co.target].join(' · ')) : null,
            ex ? h('div.pg-guide-phrase', ctx.speakBtn(disp(ex.t[co.target], co.target), co.target),
              h('div', h('strong', ctx.lt(disp(ex.t[co.target], co.target), co.target)), ex.roman[co.target] ? h('small.pg-roman', ex.roman[co.target]) : null, h('span.pg-muted', disp(ex.t[co.native], co.native)))) : null,
            cd.cards['w:' + w.id] ? h('p.pg-muted.is-small', t('vocab.nextReview', { d: cd.cards['w:' + w.id].due })) : null);
          };
          var row = h('div.pg-word-row' + (locked ? '.is-locked' : '') + (hasPics ? '' : '.is-nopic'), { tabindex: '0', role: 'button', 'aria-expanded': 'false' },
            hasPics ? ctx.photo(w.pic, 'is-thumb') || h('span.pg-word-nopic') : null,
            h('div.pg-word-main', h('strong', g ? h('span.pg-article', g) : null, ctx.lt(w.t[co.target], co.target)), w.roman[co.target] ? h('small.pg-roman', w.roman[co.target]) : null,
              zh && c.hskOf[w.id] ? h('span.pg-chip.is-mini.pg-hsk-chip', 'HSK ' + c.hskOf[w.id]) : null),
            h('span.pg-word-tr', ctx.lt(w.t[co.native], co.native)),
            skillPips(w.id), dots(mastery('w:' + w.id)), ctx.speakBtn(w.t[co.target], co.target), deckBtn('w:' + w.id));
          var toggle = function () {
            if (!details) { details = makeDetails(); row.parentNode.insertBefore(details, row.nextSibling); }   // built on first open
            var open = row.classList.toggle('is-open'); row.setAttribute('aria-expanded', String(open));
          };
          row.addEventListener('click', toggle);
          row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
          group.appendChild(row);
        });
      });
      count.textContent = t('vocab.count', { n: n });
      if (!n) list.appendChild(h('div.pg-empty-state', U.svg(PG.icons.search), h('p', t('vocab.none'))));
    }
    [q, unitSel, mSel].concat(hskSel ? [hskSel] : []).forEach(function (x) { x.addEventListener('input', U.debounce(paint, 120)); x.addEventListener('change', paint); });
    paint();
    return h('div',
      h('div.pg-card.pg-mastery-card.pg-reveal', h('div', h('strong', t('vocab.masteryTitle')), h('small.pg-muted', t('vocab.masteryBody'))),
        PG.fx.stack(dist.map(function (v, m) { return { value: v, color: MCOL[m], label: t('mastery.' + m) }; })),
        h('div.pg-legend.is-cats', dist.map(function (v, m) { return h('span', { style: { '--c': MCOL[m] } }, t('mastery.' + m) + ' ' + v); }))),
      zh && c.hsk.length ? PG.views.hskCard(ctx, { compact: true }) : null,
      h('div.pg-toolbar', q, unitSel, mSel, hskSel, count), list);
  }
  function phrases() {
    var dl = c.dialogues(), out = [];
    c.units.forEach(function (u) {
      var ss = c.sentencesIn(u.id); if (!ss.length) return;
      out.push(h('h3.pg-word-unit', { style: ctx.unitStyle(u) }, ctx.unitIcon(u, 'is-xs'), u.level + ' · ' + ctx.ml(u.title)));
      ss.forEach(function (s) {
        out.push(h('div.pg-phrase-row' + (s.dialogue ? '.is-dialogue' : ''), s.dialogue ? h('span.pg-turn', s.turn % 2 ? 'A' : 'B') : null,
          h('div', h('strong', ctx.lt(disp(s.t[co.target], co.target), co.target)), s.roman[co.target] ? h('small.pg-roman', s.roman[co.target]) : null, h('span.pg-muted', disp(s.t[co.native], co.native))),
          ctx.speakSet(disp(s.t[co.target], co.target), co.target)));
      });
    });
    return h('div', h('p.pg-muted', t('vocab.phrasesLede', { n: c.sentences.length, d: Object.keys(dl).length }), ' ', h('a', { href: '#/speak/dialogues' }, t('vocab.toDialogues'))), out);
  }
  function idioms() {
    var is = c.idiomsFor(co.target);
    return h('div.pg-idiom-grid', is.map(function (i, k) {
      var eq = i.equiv.map(function (x) { return c.idiom[x]; }).filter(Boolean);
      return h('article.pg-idiom-card.pg-reveal', { style: Object.assign(ctx.unitStyle(c.unit[i.unit]), { transitionDelay: (k % 6) * 40 + 'ms' }) },
        h('div.pg-idiom-head', h('strong', ctx.lt(i.text, co.target)), ctx.speakBtn(i.text, co.target), deckBtn('i:' + i.id)),
        i.roman ? h('small.pg-roman', i.roman) : null,
        ctx.ml(i.literal) ? h('p.pg-idiom-lit', h('small', t('player.literally')), ' ', ctx.ml(i.literal)) : null,
        h('p.pg-idiom-mean', ctx.ml(i.meaning)),
        h('p.pg-idiom-ex', h('span', ctx.lt(i.example, co.target)), h('small.pg-muted', ctx.ml(i.exampleTr))),
        eq.length ? h('div.pg-idiom-eq', h('small', t('vocab.equivalents')), eq.map(function (o) { return h('span.pg-chip', ctx.langTile(o.lang, 'is-xs'), ' ', o.text); })) : null,
        h('span.pg-chip.is-mini', c.unit[i.unit].level + ' · ' + ctx.ml(c.unit[i.unit].title)));
    }));
  }
  function guide() {
    var kinds = ['grammar', 'phonetics', 'writing'];
    return h('div', kinds.map(function (k) {
      var tps = c.topicsFor(co.target, null, k).sort(function (a, b) { return c.unit[a.unit].order - c.unit[b.unit].order; });
      return h('section.pg-guide-kind', h('h2.pg-h2.is-left', { style: ctx.skillStyle(k === 'phonetics' ? 'phonetics' : k) }, t('kind.' + k)),
        tps.map(function (tp) {
          var stat = cd.topics[tp.id];
          return h('details.pg-card.pg-guide-item', { style: ctx.skillStyle(k === 'phonetics' ? 'phonetics' : k) },
            h('summary', h('span.pg-chip.is-mini', c.unit[tp.unit].level), h('strong', ctx.ml(tp.title)), h('small.pg-muted', ctx.ml(c.unit[tp.unit].title)),
              stat ? h('span.pg-chip.is-mini' + (stat.ok / stat.n >= 0.8 ? '.is-good' : '.is-warn'), Math.round(100 * stat.ok / stat.n) + '%') : null),
            h('p.pg-guide-note', { html: U.md(ctx.ml(tp.note)) }),
            h('ul.pg-rules', tp.rules.map(function (r, i) { var x = ctx.ml(r); return x ? h('li', h('span.pg-rule-n', String(i + 1)), h('span', { html: U.md(x) })) : null; })),
            h('div.pg-cta', ctx.btn(t('vocab.openLesson'), { kind: 'ghost', size: 'sm', icon: 'play', onClick: function () { ctx.go('lesson/' + tp.unit + ':' + (k === 'phonetics' ? 'sounds' : k)); } })));
        }));
    }));
  }
  var render = { words: words, phrases: phrases, idioms: idioms, guide: guide };
  body.appendChild((render[tab] || words)());
  var el = h('div.pg-page.pg-vocab',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)), h('h1.pg-h1.pg-reveal', t('vocab.h1')), h('p.pg-lede.pg-reveal', t('vocab.lede'))),
    h('div.pg-tabs', { role: 'tablist' }, TABS.map(function (x) {
      return h('a.pg-tab' + (tab === x[0] ? '.is-on' : ''), { href: '#/vocab/' + x[0], role: 'tab', 'aria-selected': String(tab === x[0]) }, U.svg(PG.icons[x[1]]), t('vocab.tab.' + x[0]));
    })),
    body);
  return { el: el };
};

/* ==========================================================================
   67-cards.js: flashcards with spaced repetition (SM-2 style, see engine).
   Cards due today come first, then new words from the open units (up to the
   daily limit). Three directions: recognise, recall and listen.
   ========================================================================== */
PG.views.cards = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course(), st = L.settings();
  var today = U.dayKey(), ps = PG.pathState(c, co, cd);
  var prefs = U.store.get('cardsPrefs', { deck: 'all', dir: 'recognize' });
  var voice = PG.speech.canSpeak(co.target);
  if (prefs.dir === 'listen' && !voice) prefs.dir = 'recognize';

  function entity(id) {
    var k = id.slice(0, 1), x = id.slice(2);
    if (k === 'w') { var w = c.word[x]; return w ? { kind: 'w', id: id, front: w.t[co.target], back: w.t[co.native], roman: w.roman[co.target] || '', pic: w.pic, unit: w.unit,
      gender: PG.Content.article(w, co.target), alt: w.alt[co.target] || [] } : null; }
    if (k === 'i') { var i = c.idiom[x]; return i && i.lang === co.target ? { kind: 'i', id: id, front: i.text, back: ctx.ml(i.meaning), roman: i.roman, unit: i.unit, lit: ctx.ml(i.literal), example: i.example, exampleTr: ctx.ml(i.exampleTr) } : null; }
    return null;
  }
  function inDeck(e) { return e && (prefs.deck === 'all' || (prefs.deck === 'idioms' ? e.kind === 'i' : e.unit === prefs.deck)); }
  function buildQueue(cram) {
    var due = Object.keys(cd.cards).filter(function (id) { return cram || cd.cards[id].due <= today; }).map(entity).filter(inDeck);
    due.sort(function (a, b) { return (cd.cards[a.id].due > cd.cards[b.id].due ? 1 : -1) || E.strength(cd.cards[a.id], today) - E.strength(cd.cards[b.id], today); });
    var left = Math.max(0, (st.newPerDay || 10) - L.newToday()), fresh = [];
    if (!cram && left > 0) {
      c.words.filter(function (w) { return ps.openUnits.indexOf(w.unit) >= 0 && !cd.cards['w:' + w.id]; }).forEach(function (w) { var e = entity('w:' + w.id); if (inDeck(e) && fresh.length < left) { e.isNew = true; fresh.push(e); } });
    }
    return due.concat(fresh);
  }
  var queue = buildQueue(false), i = 0, flipped = false, done = 0, again = 0, t0 = Date.now(), cram = false;
  var stage = h('div.pg-cards-stage'), side = h('aside.pg-cards-side');

  function interval(days) { return days <= 0 ? t('cards.now') : days < 30 ? t('cards.days', { n: days }) : days < 365 ? t('cards.months', { n: Math.round(days / 30) }) : t('cards.year'); }
  function paint() {
    U.clear(stage);
    if (i >= queue.length) return finished();
    var e = queue[i], card = cd.cards[e.id], pv = E.srsPreview(card || E.newCard(today), today);
    var frontMain = prefs.dir === 'recall' ? h('div.pg-fc-word.is-native', e.back) : prefs.dir === 'listen'
      ? h('div.pg-audio-prompt', ctx.speakSet(e.front, co.target, true))
      : h('div.pg-fc-word', e.gender ? h('span.pg-article', e.gender) : null, ctx.lt(e.front, co.target));
    var front = h('div.pg-fc-face.is-front',
      h('div.pg-fc-tags', e.isNew ? h('span.pg-chip.is-mini.is-info', t('cards.new')) : h('span.pg-chip.is-mini', t('mastery.' + E.mastery(card))), e.kind === 'i' ? h('span.pg-chip.is-mini.is-warn', t('cards.idiom')) : null),
      frontMain, prefs.dir === 'recognize' && e.roman && st.romanFront !== false ? h('div.pg-roman', e.roman) : null,
      h('div.pg-fc-hint', t('cards.flipHint')));
    var back = h('div.pg-fc-face.is-back',
      ctx.photo(e.pic, 'is-card'),
      h('div.pg-fc-word.is-small', e.gender ? h('span.pg-article', e.gender) : null, ctx.lt(e.front, co.target), ctx.speakBtn(e.front, co.target)),
      e.roman ? h('div.pg-roman', e.roman) : null,
      h('div.pg-fc-meaning', e.back),
      e.lit ? h('div.pg-muted.is-small', t('player.literally') + ' ' + e.lit) : null,
      e.example ? h('div.pg-fc-example', ctx.lt(e.example, co.target), h('small', e.exampleTr)) : null,
      e.alt && e.alt.length ? h('div.pg-muted.is-small', t('vocab.also') + ' ' + e.alt.join(' · ')) : null);
    var fc = h('button.pg-flashcard' + (flipped ? '.is-flipped' : ''), { type: 'button', 'aria-label': t('cards.flip'), onclick: flip }, h('div.pg-fc-inner', front, back));
    var rates = h('div.pg-rates' + (flipped ? '.is-on' : ''), ['again', 'hard', 'good', 'easy'].map(function (r, k) {
      return h('button.pg-rate.is-' + r, { type: 'button', disabled: !flipped || null, onclick: function () { rate(r); } },
        h('strong', t('cards.' + r)), h('small', interval(pv[r])), h('kbd', String(k + 1)));
    }));
    stage.appendChild(h('div.pg-cards-count', h('span', t('cards.left', { n: queue.length - i })), h('span', t('cards.reviewed', { n: done }))));
    stage.appendChild(fc);
    stage.appendChild(flipped ? rates : h('div.pg-rates', ctx.btn(t('cards.show'), { kind: 'primary', size: 'lg', kbd: '␣', onClick: flip })));
    if (!flipped && prefs.dir !== 'recall' && voice && st.autoplay !== false) PG.speech.speak(e.front, co.target);
  }
  function flip() { if (i >= queue.length) return; flipped = !flipped; if (flipped && prefs.dir === 'recall' && voice) PG.speech.speak(queue[i].front, co.target); paint(); PG.fx.sound.play('select'); }
  function rate(r) {
    var e = queue[i];
    if (e.isNew) { L.countNew(); e.isNew = false; }
    L.review(e.id, r); done++;
    if (PG.usage) PG.usage.track('cards', { rating: r, dir: prefs.dir });
    if (r === 'again') { again++; queue.push(e); }
    PG.fx.sound.play(r === 'again' ? 'wrong' : 'correct');
    i++; flipped = false; paint(); paintSide();
  }
  function finished() {
    L.log({ ms: Date.now() - t0 }); t0 = Date.now(); L.checkBadges();
    var next = Object.keys(cd.cards).map(function (id) { return cd.cards[id].due; }).filter(function (d) { return d > today; }).sort()[0];
    stage.appendChild(h('div.pg-empty-state.is-done',
      h('div.pg-done-icon', U.svg(PG.icons[done ? 'trophy' : 'check'])),
      h('h3', done ? t('cards.doneTitle', { n: done }) : t('cards.caughtUp')),
      h('p', next ? t('cards.nextDue', { d: U.fmtDate(next + 'T12:00:00') }) : t('cards.noCards')),
      h('div.pg-cta.is-center',
        ctx.btn(t('cards.learnWords'), { kind: 'primary', icon: 'path', onClick: function () { ctx.go('path'); } }),
        Object.keys(cd.cards).length ? ctx.btn(t('cards.cram'), { kind: 'ghost', icon: 'redo', onClick: function () { cram = true; queue = buildQueue(true); i = 0; paint(); } }) : null)));
  }
  function paintSide() {
    U.clear(side);
    var days = [], counts = {};
    Object.keys(cd.cards).forEach(function (id) { var d = cd.cards[id].due < today ? today : cd.cards[id].due; counts[d] = (counts[d] || 0) + 1; });
    for (var k = 0; k < 7; k++) { var d = E.addDays(today, k); days.push({ label: k ? t('day.short' + ((new Date(d + 'T12:00:00').getDay() + 6) % 7)) : t('cards.today'), value: counts[d] || 0, today: !k }); }
    var dist = [0, 0, 0, 0, 0]; Object.keys(cd.cards).forEach(function (id) { dist[E.mastery(cd.cards[id])]++; });
    var retention = (function () { var n = 0, a = 0; for (var k = 0; k < 30; k++) { var x = L.profile().days[E.addDays(today, -k)]; if (x) { n += x.reviews || 0; a += x.again || 0; } } return n ? Math.round(100 * (n - a) / n) : null; })();
    side.appendChild(h('div.pg-card',
      h('div.pg-eyebrow', t('cards.forecast')), h('h3.pg-h3', t('cards.next7')), PG.fx.barChart({ values: days, height: 130 }),
      h('div.pg-kv', h('span', t('cards.inDeck')), h('strong', String(Object.keys(cd.cards).length))),
      h('div.pg-kv', h('span', t('cards.retention')), h('strong', retention === null ? '–' : retention + '%')),
      PG.fx.stack(dist.map(function (v, m) { return { value: v, color: ['#94a3b8', '#f97316', '#eab308', '#22c55e', '#6366f1'][m], label: t('mastery.' + m) }; })),
      h('p.pg-muted.is-small', t('cards.srsExplain'))));
  }
  var deckSel = h('select.pg-input.is-sm', { 'aria-label': t('cards.deck'), onchange: function () { prefs.deck = deckSel.value; U.store.set('cardsPrefs', prefs); queue = buildQueue(cram); i = 0; flipped = false; paint(); } },
    h('option', { value: 'all', selected: prefs.deck === 'all' || null }, t('cards.deckAll')),
    h('option', { value: 'idioms', selected: prefs.deck === 'idioms' || null }, t('cards.deckIdioms')),
    c.units.filter(function (u) { return ps.openUnits.indexOf(u.id) >= 0; }).map(function (u) { return h('option', { value: u.id, selected: prefs.deck === u.id || null }, u.level + ' · ' + ctx.ml(u.title)); }));
  var dirSeg = h('div.pg-seg.is-small', ['recognize', 'recall', 'listen'].map(function (d) {
    return h('button' + (prefs.dir === d ? '.is-on' : ''), { type: 'button', disabled: d === 'listen' && !voice || null, onclick: function () { prefs.dir = d; U.store.set('cardsPrefs', prefs); flipped = false; U.$$('button', dirSeg).forEach(function (b, k) { b.classList.toggle('is-on', ['recognize', 'recall', 'listen'][k] === d); }); paint(); } }, t('cards.dir.' + d));
  }));
  function onKey(e) {
    if (/input|textarea|select/i.test(e.target.tagName) || U.$('.pg-modal')) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!flipped) flip(); else rate('good'); }
    else if (flipped && /^[1-4]$/.test(e.key)) rate(['again', 'hard', 'good', 'easy'][+e.key - 1]);
  }
  document.addEventListener('keydown', onKey);
  paint(); paintSide();
  var el = h('div.pg-page.pg-cards',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('nav.cards')), h('h1.pg-h1.pg-reveal', t('cards.h1')), h('p.pg-lede.pg-reveal', t('cards.lede'))),
    h('div.pg-toolbar', deckSel, dirSeg, ctx.speedBtn(co.target)),
    h('div.pg-cards-grid', stage, side));
  return { el: el, destroy: function () { document.removeEventListener('keydown', onKey); if (done) L.log({ ms: Date.now() - t0 }); L.save(true); } };
};

/* ==========================================================================
   68-speak.js: Speak & listen. Listening lab (hear first, read later),
   pronunciation studio (speech recognition score with a character diff, or
   record and compare), role-play dialogues, and the Mandarin tone chart.
   ========================================================================== */
PG.views.speak = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course(), st = L.settings();
  var disp = PG.Content.disp, tab = ctx.params[0] || 'listen', ps = PG.pathState(c, co, cd);
  var voice = PG.speech.canSpeak(co.target), canSR = PG.speech.canListen(), canRec = PG.speech.canRecord();
  var TABS = [['listen', 'ear'], ['speak', 'mic'], ['dialogues', 'chat']].concat(co.target === 'zh' ? [['tones', 'wave']] : []);
  var prefs = U.store.get('speakPrefs', { unit: ps.openUnits[ps.openUnits.length - 1] || c.units[0].id, kind: 'words' });
  if (ps.openUnits.indexOf(prefs.unit) < 0) prefs.unit = ps.openUnits[0] || c.units[0].id;
  var savePrefs = function () { U.store.set('speakPrefs', prefs); };
  function say(text, o) { return PG.speech.speak(text, co.target, Object.assign({ explicit: true }, o || {})); }

  function voiceCard() {
    var v = PG.speech.voiceFor(co.target);
    return h('div.pg-card.pg-voice-card' + (v ? '' : '.is-warn'), U.svg(PG.icons[v ? 'sound' : 'info']),
      h('div', h('strong', v ? t('speak.voice', { name: v.name }) : t('speak.noVoice', { lang: c.langName(co.target) })),
        h('small', v ? t('speak.voiceHint') : t('speak.installVoice'))),
      h('div', ctx.speedBtn(co.target), h('span.pg-chip' + (canSR ? '.is-good' : ''), U.svg(PG.icons.mic), canSR ? t('speak.srYes') : t('speak.srNo')),
        h('span.pg-chip' + (canRec ? '.is-good' : ''), U.svg(PG.icons.record), canRec ? t('speak.recYes') : t('speak.recNo'))));
  }
  function unitSelect(onChange) {
    return h('select.pg-input.is-sm', { 'aria-label': t('vocab.unit'), onchange: function (e) { prefs.unit = e.target.value; savePrefs(); onChange(); } },
      c.units.filter(function (u) { return ps.openUnits.indexOf(u.id) >= 0; }).map(function (u) { return h('option', { value: u.id, selected: prefs.unit === u.id || null }, u.level + ' · ' + ctx.ml(u.title)); }));
  }

  // ------------------------------------------------------------------ listen
  function listen() {
    var list = h('div.pg-lab-list');
    function paint() {
      U.clear(list);
      c.sentencesIn(prefs.unit).forEach(function (s) {
        var txt = disp(s.t[co.target], co.target), shown = false;
        var reveal = h('div.pg-lab-text', h('span.pg-lab-hidden', t('speak.hidden')));
        var row = h('div.pg-lab-row',
          h('div.pg-lab-play', ctx.speakSet(txt, co.target, true)),
          reveal,
          h('button.pg-icon-btn', { type: 'button', 'aria-label': t('speak.reveal'), onclick: function () {
            shown = !shown; U.clear(reveal).appendChild(shown ? h('div', h('strong', ctx.lt(txt, co.target)), s.roman[co.target] ? h('small.pg-roman', s.roman[co.target]) : null, h('span.pg-muted', disp(s.t[co.native], co.native))) : h('span.pg-lab-hidden', t('speak.hidden'))); } },
            U.svg(PG.icons.eye)));
        list.appendChild(row);
      });
    }
    paint();
    return h('div',
      h('div.pg-two',
        h('button.pg-practice-card.is-hero', { type: 'button', disabled: !voice || null, style: ctx.skillStyle('listening'), onclick: function () { ctx.go('practice/listening'); } },
          h('span.pg-practice-icon', U.svg(PG.icons.ear)), h('div', h('h3', t('practice.listening.title')), h('p', t('practice.listening.body'))), h('span.pg-bento-go', U.svg(PG.icons.arrow))),
        voiceCard()),
      h('h2.pg-h2.is-left', t('speak.lab')), h('p.pg-muted', t('speak.labLede')),
      h('div.pg-toolbar', unitSelect(paint)), list);
  }

  // ------------------------------------------------------------------- speak
  /** Character alignment of what was heard with the target: matched characters are green. */
  function diff(target, heard) {
    var a = Array.from(target), b = Array.from(E.fold(heard).replace(/[^\p{L}\p{M}\p{N}]/gu, ''));
    var A = a.map(function (ch) { return E.fold(ch); }), n = A.length, m = b.length, D = [];
    for (var i = 0; i <= n; i++) { D.push([i]); for (var j = 1; j <= m; j++) D[i].push(i ? 0 : j); }
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (A[i - 1] === b[j - 1] ? 0 : 1));
    var ok = new Array(n).fill(false); i = n; j = m;
    while (i > 0 && j > 0) { if (A[i - 1] === b[j - 1] && D[i][j] === D[i - 1][j - 1]) { ok[i - 1] = true; i--; j--; } else if (D[i][j] === D[i - 1][j] + 1) i--; else if (D[i][j] === D[i][j - 1] + 1) j--; else { i--; j--; } }
    return h('div.pg-diff', a.map(function (ch, k) { return h('span' + (/[\p{L}\p{M}\p{N}]/u.test(ch) ? (ok[k] ? '.is-ok' : '.is-miss') : ''), ch); }));
  }
  function speak() {
    var items = function () {
      return prefs.kind === 'phrases' ? c.sentencesIn(prefs.unit).map(function (s) { return { id: 's:' + s.id, text: disp(s.t[co.target], co.target), roman: s.roman[co.target] || '', tr: disp(s.t[co.native], co.native) }; })
        : c.wordsIn(prefs.unit).map(function (w) { return { id: 'w:' + w.id, text: w.t[co.target], roman: w.roman[co.target] || '', tr: w.t[co.native], pic: w.pic }; });
    };
    var picker = h('div.pg-speak-picker'), studio = h('div.pg-card.pg-studio'), cur = null, history = [], recHandle = null, myAudio = null;
    function paintPicker() {
      U.clear(picker);
      var list = items(); if (!cur || !list.some(function (x) { return x.id === cur.id; })) cur = list[0];
      list.forEach(function (x) { picker.appendChild(h('button.pg-preset' + (cur && x.id === cur.id ? '.is-on' : ''), { type: 'button', onclick: function () { cur = x; history = []; myAudio = null; paintPicker(); paintStudio(); } }, x.text)); });
    }
    var result = h('div.pg-speak-result');
    function paintStudio() {
      U.clear(studio);
      if (!cur) return;
      var sr = ctx.btn(t('speak.sayIt'), { kind: 'primary', size: 'lg', icon: 'mic', disabled: !canSR, onClick: function () {
        sr.disabled = true; sr.classList.add('is-listening'); U.clear(result).appendChild(h('span.pg-muted', t('speak.listening')));
        PG.speech.listen(co.target).then(function (r) {
          sr.disabled = false; sr.classList.remove('is-listening');
          var zh = co.target === 'zh', cmp = zh ? PG.tones.bestCompare(r.alternatives || [r.text], cur.text, cur.roman) : null;
          var score = zh ? cmp.score : PG.speech.match(r, cur.text); history.unshift(score); history = history.slice(0, 6);
          if (cur.id.indexOf('w:') === 0) L.markWord(cur.id.slice(2), 'speak', score >= 80);
          var c0 = L.course(); c0.speak = c0.speak || { n: 0, ok: 0, best: 0 }; c0.speak.n++; c0.speak.best = Math.max(c0.speak.best || 0, score);
          if (PG.usage) PG.usage.track('speak', { score: score, kind: prefs.kind, where: 'studio' });
          if (score >= 80) { c0.speak.ok++; L.count('speakOk'); var key = 'spk:' + cur.id + ':' + U.dayKey(); if (!U.store.get(key, false)) { U.store.set(key, true); L.log({ xp: 3 }); } }
          L.touch(); L.checkBadges();
          U.clear(result).appendChild(h('div', h('div.pg-speak-score.is-' + (score >= 80 ? 'good' : score >= 50 ? 'part' : 'bad'), h('strong', score + '%'), h('span', t('speak.heard', { x: zh ? cmp.text : r.text }))), zh ? PG.tones.feedback(ctx, cmp) : diff(cur.text, r.text),
            h('p.pg-muted.is-small', t(zh ? (score >= 80 ? 'tones.great' : score >= 50 ? 'tones.close' : 'tones.again') : (score >= 80 ? 'speak.great' : score >= 50 ? 'speak.close' : 'speak.again')))));
          paintHistory();
        }, function (e) { sr.disabled = false; sr.classList.remove('is-listening'); U.clear(result).appendChild(h('p.pg-form-error', t('speak.error.' + (['not-allowed', 'no-speech', 'network', 'unsupported'].indexOf(e.code) >= 0 ? e.code : 'other')))); });
      } });
      var recBtn = ctx.btn(t('speak.record'), { kind: 'ghost', icon: 'record', disabled: !canRec, onClick: function () {
        if (recHandle) { var hd = recHandle; recHandle = null; recBtn.querySelector('span').textContent = t('speak.record'); hd.stop().then(function (url) { myAudio = url; paintMine(); }); return; }
        PG.speech.record().then(function (hd) { recHandle = hd; recBtn.querySelector('span').textContent = t('speak.stop'); recBtn.classList.add('is-listening'); },
          function () { U.clear(result).appendChild(h('p.pg-form-error', t('speak.error.not-allowed'))); });
      } });
      var mine = h('div.pg-mine');
      function paintMine() { U.clear(mine); recBtn.classList.remove('is-listening'); if (myAudio) mine.appendChild(h('div.pg-self-check', h('small', t('speak.yours')), h('audio', { controls: true, src: myAudio }), h('small', t('speak.compareModel')), ctx.speakBtn(cur.text, co.target))); }
      var hist = h('div.pg-history');
      function paintHistory() { U.clear(hist); if (history.length) hist.appendChild(h('small', t('speak.attempts'))); history.forEach(function (s) { hist.appendChild(h('span.pg-chip.is-' + (s >= 80 ? 'good' : s >= 50 ? 'warn' : 'bad'), s + '%')); }); }
      studio.appendChild(h('div.pg-studio-target', { style: ctx.skillStyle('speaking') },
        ctx.photo(cur.pic, 'is-prompt'),
        h('div.pg-prompt-text.is-big', ctx.lt(cur.text, co.target)), cur.roman ? h('div.pg-roman', cur.roman) : null, h('div.pg-muted', cur.tr),
        h('div.pg-audio-prompt', ctx.speakSet(cur.text, co.target, true))));
      studio.appendChild(h('div.pg-speak-actions', sr, recBtn));
      if (!canSR) studio.appendChild(h('p.pg-muted.is-small', t('speak.noSR')));
      studio.appendChild(result); studio.appendChild(mine); studio.appendChild(hist);
      if (co.target === 'zh') studio.appendChild(h('details.pg-coach-box', { ontoggle: function (e) {
        var d = e.target; if (d.open && !d.querySelector('.pg-coach')) d.appendChild(PG.tones.coach(ctx, cur)); } },
        h('summary', U.svg(PG.icons.wave), t('tones.coachTitle'), h('small.pg-muted', t('tones.coachShort')))));
      paintHistory(); paintMine();
    }
    var kindSeg = h('div.pg-seg.is-small', ['words', 'phrases'].map(function (k) {
      return h('button' + (prefs.kind === k ? '.is-on' : ''), { type: 'button', onclick: function () { prefs.kind = k; savePrefs(); U.$$('button', kindSeg).forEach(function (b, i) { b.classList.toggle('is-on', ['words', 'phrases'][i] === k); }); cur = null; paintPicker(); paintStudio(); } }, t('speak.kind.' + k));
    }));
    paintPicker(); paintStudio();
    var sp = cd.speak || { n: 0, ok: 0, best: 0 };
    return h('div',
      h('div.pg-toolbar', unitSelect(function () { cur = null; paintPicker(); paintStudio(); }), kindSeg,
        h('span.pg-muted', t('speak.stats', { n: sp.n || 0, ok: sp.ok || 0, best: sp.best || 0 }))),
      picker, studio, voiceCard());
  }

  // -------------------------------------------------------------- dialogues
  function dialogues() {
    var dl = c.dialogues();
    return h('div.pg-dialogues', Object.keys(dl).map(function (k) {
      var lines = dl[k], u = c.unit[lines[0].unit], role = null, showTr = false, playing = false;
      var box = h('div.pg-chat');
      function paint(active) {
        U.clear(box);
        lines.forEach(function (s, i) {
          var who = s.turn % 2 ? 'A' : 'B', txt = disp(s.t[co.target], co.target);
          box.appendChild(h('div.pg-bubble.is-' + who + (active === i ? '.is-active' : '') + (role === who ? '.is-me' : ''),
            h('span.pg-turn', who), h('div', h('strong', ctx.lt(txt, co.target)), s.roman[co.target] ? h('small.pg-roman', s.roman[co.target]) : null,
              showTr ? h('small.pg-muted', disp(s.t[co.native], co.native)) : null), ctx.speakBtn(txt, co.target)));
        });
      }
      function run(asRole) {
        if (playing) return; playing = true; role = asRole || null;
        if (PG.usage) PG.usage.track('dialogue', { id: k, role: asRole || 'listen' });
        var i = 0;
        (function step() {
          if (i >= lines.length) { playing = false; role = null; paint(); return; }
          var s = lines[i], who = s.turn % 2 ? 'A' : 'B', txt = disp(s.t[co.target], co.target);
          paint(i);
          if (role === who) {
            var go = function () { i++; step(); };
            var actions = h('div.pg-cta', canSR ? ctx.btn(t('speak.sayIt'), { kind: 'primary', icon: 'mic', onClick: function () {
              PG.speech.listen(co.target).then(function (r) { var sc = PG.speech.match(r, txt); PG.ui.toast(sc + '% · ' + r.text, sc >= 70 ? 'good' : 'bad'); if (sc >= 70) L.count('speakOk'); go(); }, function () { go(); }); } }) : null,
              ctx.btn(t('speak.next'), { kind: 'ghost', icon: 'arrow', onClick: go }));
            box.appendChild(actions);
          } else say(txt, { pitch: who === 'A' ? 1 : 1.2 }).then(function () { i++; setTimeout(step, 350); });
        })();
      }
      paint();
      return h('section.pg-card.pg-dialogue.pg-reveal', { style: ctx.unitStyle(u) },
        h('div.pg-dialogue-head', ctx.unitIcon(u), h('div', h('div.pg-eyebrow', u.level + ' · ' + ctx.ml(u.title)), h('h3.pg-h3', t('speak.dialogue.' + k))),
          h('div.pg-cta',
            ctx.btn(t('speak.playAll'), { kind: 'primary', size: 'sm', icon: 'play', disabled: !voice, onClick: function () { run(null); } }),
            ctx.btn(t('speak.beA'), { kind: 'ghost', size: 'sm', disabled: !voice, onClick: function () { run('A'); } }),
            ctx.btn(t('speak.beB'), { kind: 'ghost', size: 'sm', disabled: !voice, onClick: function () { run('B'); } }),
            ctx.btn(t('speak.translation'), { kind: 'ghost', size: 'sm', icon: 'translate', onClick: function () { showTr = !showTr; paint(); } }))),
        box);
    }));
  }

  // ------------------------------------------------------------------ tones
  function tones() {
    var rows = [['妈', '麻', '马', '骂', 'ma'], ['汤', '糖', '躺', '烫', 'tang'], ['诗', '十', '使', '是', 'shi'], ['一', '姨', '椅', '亿', 'yi'], ['八', '拔', '把', '爸', 'ba']];
    var marks = { ma: ['mā', 'má', 'mǎ', 'mà'], tang: ['tāng', 'táng', 'tǎng', 'tàng'], shi: ['shī', 'shí', 'shǐ', 'shì'], yi: ['yī', 'yí', 'yǐ', 'yì'], ba: ['bā', 'bá', 'bǎ', 'bà'] };
    var chart = h('div.pg-tone-chart', [1, 2, 3, 4, 0].map(function (tn) {
      return h('div.pg-tone-card.pg-reveal', PG.fx.toneContour(tn, 72), h('strong', t('tone.' + tn)), h('small', t('tone.desc' + tn)));
    }));
    var grid = h('table.pg-tone-grid', h('tbody', rows.map(function (r) {
      return h('tr', r.slice(0, 4).map(function (ch, i) {
        return h('td', h('button.pg-tone-cell', { type: 'button', disabled: !voice || null, onclick: function () { say(ch); } }, h('strong', { lang: 'zh-CN' }, ch), h('small', marks[r[4]][i]), PG.fx.toneContour(i + 1, 26)));
      }));
    })));
    // tone coach: pick a word, hear it (voice, syllables, hum), record, see the pitch
    var coachHost = h('div.pg-card.pg-coach-card'), picks = h('div.pg-speak-picker'), curItem = null, coachEl = null;
    var pool = [{ text: '妈', roman: 'mā', tr: '' }, { text: '麻', roman: 'má', tr: '' }, { text: '马', roman: 'mǎ', tr: '' }, { text: '骂', roman: 'mà', tr: '' }]
      .concat(c.wordsIn(prefs.unit).filter(function (w) { return w.t.zh && PG.tones.textSyllables(w.t.zh).length >= 1 && PG.tones.textSyllables(w.t.zh).length <= 4; })
        .map(function (w) { return { text: w.t.zh, roman: w.roman.zh || '', tr: w.t[co.native], id: w.id }; }));
    function pickCoach(it) {
      curItem = it; if (coachEl && coachEl.destroy) coachEl.destroy();
      U.$$('.pg-preset', picks).forEach(function (b, i) { b.classList.toggle('is-on', pool[i] === it); });
      coachEl = PG.tones.coach(ctx, it, { onResult: function (score) { if (it.id) L.markWord(it.id, 'speak', score >= 80); L.count('toneCoach'); L.touch(); } });
      U.clear(coachHost).appendChild(coachEl);
    }
    pool.forEach(function (it) { picks.appendChild(h('button.pg-preset', { type: 'button', onclick: function () { pickCoach(it); } }, h('span', { lang: 'zh-CN' }, it.text), ' ', h('small.pg-muted', it.roman))); });
    pickCoach(pool[0]);
    return h('div',
      h('p.pg-lede', t('speak.tonesLede')), chart,
      h('h2.pg-h2.is-left', t('tones.coachTitle')), h('p.pg-muted', t('tones.coachLede')),
      h('div.pg-toolbar', unitSelect(function () { ctx.rerender(); })), picks, coachHost,
      h('h2.pg-h2.is-left', t('speak.tonePairs')), h('p.pg-muted', voice ? t('speak.toneTap') : t('speak.noVoice', { lang: c.langName('zh') })), grid,
      h('div.pg-cta', ctx.btn(t('speak.toneDrill'), { kind: 'primary', icon: 'wave', onClick: function () { ctx.go('practice/sounds'); } })));
  }

  var render = { listen: listen, speak: speak, dialogues: dialogues, tones: tones };
  var el = h('div.pg-page.pg-speak-page',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('nav.speak')), h('h1.pg-h1.pg-reveal', t('speak.h1')), h('p.pg-lede.pg-reveal', t('speak.lede'))),
    h('div.pg-tabs', { role: 'tablist' }, TABS.map(function (x) { return h('a.pg-tab' + (tab === x[0] ? '.is-on' : ''), { href: '#/speak/' + x[0], role: 'tab' }, U.svg(PG.icons[x[1]]), t('speak.tab.' + x[0])); })),
    (render[tab] || listen)());
  return { el: el, destroy: function () { PG.speech.stop(); U.$$('.pg-coach', el).forEach(function (x) { if (x.destroy) x.destroy(); }); } };
};

/* ==========================================================================
   69-progress.js: progress monitoring. KPIs, activity calendar, XP per day
   against the daily goal, skills (practice accuracy and the latest check),
   check history over time, flashcard health, what to work on next,
   achievements, every course, and the PDF progress report.
   ========================================================================== */
PG.views.progress = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course(), p = L.profile(), st = L.settings();
  var today = U.dayKey(), ps = PG.pathState(c, co, cd), s = L.stats();
  var goal = st.goal || 20;

  // --------------------------------------------------------------------- KPIs
  var words = Object.keys(cd.cards).filter(function (k) { return k.charAt(0) === 'w' && cd.cards[k].reps > 0; }).length;
  var lessons = Object.keys(cd.lessons).filter(function (k) { return cd.lessons[k].done; }).length;
  var ms = Object.keys(p.days).reduce(function (a, k) { return a + (p.days[k].ms || 0); }, 0);
  var ans = 0, ok = 0; Object.keys(cd.skills).forEach(function (k) { ans += cd.skills[k].n || 0; ok += cd.skills[k].ok || 0; });
  var nr = E.nextRank(p.xp || 0);
  var kpis = h('div.pg-kpis.is-6', [
    ['gem', PG.i18n.num(p.xp || 0), t('prog.xp'), t('rank.' + E.rank(p.xp || 0)) + (nr ? ' · ' + t('prog.toNext', { n: nr.at - p.xp, r: t('rank.' + nr.key) }) : '')],
    ['flame', String(s.streak), t('prog.streak'), t('prog.best', { n: s.best })],
    ['cards', String(words), t('prog.words'), t('prog.ofWords', { n: c.words.length })],
    ['path', lessons + '', t('prog.lessons'), t('prog.units', { a: ps.doneUnits.length, b: ps.units.length })],
    ['timer', Math.round(ms / 60000) + '', t('prog.minutes'), t('prog.days', { n: Object.keys(p.days).filter(function (k) { return p.days[k].xp > 0; }).length })],
    ['target', ans ? Math.round(100 * ok / ans) + '%' : '–', t('prog.accuracy'), t('prog.answers', { n: ans })]
  ].map(function (k, i) {
    return h('div.pg-kpi.pg-reveal', { style: { transitionDelay: (i * 50) + 'ms' } }, h('span.pg-kpi-icon', U.svg(PG.icons[k[0]])), h('strong', k[1]), h('span', k[2]), h('small', k[3]));
  }));

  // ------------------------------------------------------------- activity
  var vals = {}; Object.keys(p.days).forEach(function (k) { vals[k] = p.days[k].xp || 0; });
  var heat = PG.fx.heatmap({ values: vals, end: today, weeks: 20, goal: goal, dayLabels: [0, 1, 2, 3, 4, 5, 6].map(function (i) { return t('day.short' + i); }),
    label: function (k, v) { return U.fmtDate(k + 'T12:00:00') + ': ' + v + ' XP'; }, aria: t('prog.activity') });
  var bars = [];
  for (var i = 13; i >= 0; i--) { var k = E.addDays(today, -i), d = new Date(k + 'T12:00:00'); bars.push({ label: i ? String(d.getDate()) : t('cards.today'), value: vals[k] || 0, today: !i, title: U.fmtDate(k + 'T12:00:00') + ': ' + (vals[k] || 0) + ' XP' }); }
  var goalsMet = Object.keys(vals).filter(function (k) { return vals[k] >= goal; }).length;
  var activity = h('section.pg-card.pg-activity.pg-reveal',
    h('div.pg-card-head', h('div', h('div.pg-eyebrow', t('prog.activity')), h('h3.pg-h3', t('prog.activityTitle', { n: goalsMet }))),
      h('div.pg-legend.is-heat', h('small', t('prog.less')), [0, 1, 2, 3, 4].map(function (l) { return h('i.pg-heat-c.is-' + l); }), h('small', t('prog.more')))),
    h('div.pg-activity-grid',
      h('div.pg-heat-wrap', heat),
      h('div.pg-activity-bars', h('div.pg-eyebrow', t('prog.daily')), PG.fx.barChart({ values: bars, goal: goal, height: 120, aria: t('prog.daily') }))));

  // --------------------------------------------------------------- skills
  var checks = cd.checks || [], last = checks[checks.length - 1];
  var obj0 = ps.objectives.length ? c.objective[ps.objectives[0]] : null;
  var skillIds = c.skills.filter(function (x) { return x.check; }).map(function (x) { return x.id; });
  var practiceVals = skillIds.map(function (id) { var v = cd.skills[id]; return v && v.n ? 10 * v.ok / v.n : 0; });
  var radar = PG.fx.radar({
    axes: skillIds.map(function (id) { return { label: ctx.ml(c.skill[id].short), color: c.skill[id].color }; }), size: 400, max: 10,
    series: [{ id: 'practice', values: practiceVals, color: '#10b981', dashed: !!last, fill: !last }].concat(last ? [{ id: 'check', values: skillIds.map(function (id) { var a = last.areas.filter(function (x) { return x.id === id; })[0]; return a ? a.score : 0; }), color: '#6366f1' }] : [],
      obj0 ? [{ id: 'target', values: skillIds.map(function (id) { return +(obj0.target[id] || 0); }), color: obj0.color, dashed: true, fill: false }] : [])
  });
  var skillBars = PG.fx.bars(c.skills.map(function (sk) {
    var v = cd.skills[sk.id]; return { label: ctx.ml(sk.label), value: v && v.n ? v.ok / v.n : null, note: v && v.n ? Math.round(100 * v.ok / v.n) + '% · ' + v.n : '–', color: sk.color };
  }));
  var skills = h('section.pg-card.pg-radar-card.pg-reveal', h('div.pg-radar-wrap', radar),
    h('div.pg-radar-side', h('div.pg-eyebrow', t('prog.skills')), h('h3.pg-h3', last ? t('prog.skillsTitleCheck') : t('prog.skillsTitle')),
      h('p.pg-muted', last ? t('prog.skillsBodyCheck', { d: U.fmtDate(last.finishedAt) }) : t('prog.skillsBody')),
      h('div.pg-legend', h('span.is-practice' + (last ? '.is-dashed' : ''), t('prog.practiceAcc')), last ? h('span.is-meas', t('prog.checkScore')) : null,
        obj0 ? h('span.is-target', { style: { '--c': obj0.color } }, t('prog.targetOf', { x: ctx.ml(obj0.title) })) : null),
      skillBars,
      h('div.pg-cta', ctx.btn(last ? t('prog.newCheck') : t('prog.firstCheck'), { kind: last ? 'ghost' : 'primary', icon: 'compass', onClick: function () { ctx.go('check'); } }))));

  // ------------------------------------------------------------- objectives
  var pace = PG.objectives.pace(c, cd, ps, today), plan = cd.plan || {};
  var objSection = ps.objectives.length ? h('section.pg-card.pg-obj-progress.pg-reveal',
    h('div.pg-card-head', h('div', h('div.pg-eyebrow', t('prog.objectives')), h('h3.pg-h3', t('prog.objectivesTitle'))),
      ctx.btn(t('path.editObjectives'), { kind: 'ghost', size: 'sm', icon: 'target', onClick: function () { ctx.go('setup/course'); } })),
    h('div.pg-obj-progress-grid', ps.objectives.map(function (oid) {
      var o = c.objective[oid], r = PG.objectives.readiness(c, cd, oid, ps);
      return h('div.pg-obj-block', { style: ctx.objStyle(o) },
        h('div.pg-obj-block-head', PG.fx.ring({ value: r.pct, size: 84, stroke: 8, color: o.color, color2: o.color2, label: r.pct + '%', countUp: false }),
          h('div', h('strong.pg-obj-name', ctx.objIcon(o, 'is-xs'), ctx.ml(o.title)), h('small', ctx.ml(o.goal)), h('small.pg-muted', t('prog.objUnits', { a: r.done, b: r.total })))),
        h('div.pg-obj-skills', r.skills.map(function (k) {
          var sk = c.skill[k.id];
          return h('div.pg-obj-skill', h('span', ctx.ml(sk.label)),
            h('div.pg-obj-track', h('i', { style: { width: (k.measured === null ? 0 : Math.min(100, 10 * k.measured)) + '%', background: sk.color } }), h('b', { style: { left: (10 * k.target) + '%' }, title: t('prog.target') })),
            h('small', k.measured === null ? '– / ' + k.target : ctx.fmtScore(k.measured) + ' / ' + k.target));
        })),
        r.measured ? null : h('p.pg-muted.is-small', t('prog.objNoCheck')));
    })),
    h('p.pg-obj-plan', U.svg(PG.icons.timer), t('prog.planLine', { level: t('setup.level' + (plan.level || 0)) }),
      pace.deadline ? ' · ' + (pace.late ? t('home.paceLate') : t('home.pace', { w: PG.i18n.num(pace.perWeek, pace.perWeek % 1 ? 1 : 0), d: U.fmtDate(pace.deadline + 'T12:00:00') })) : '',
      cd.placement && cd.placement.level && cd.placement.level !== 'start' ? ' · ' + t('prog.placedAt', { level: cd.placement.level === 'A1+' ? 'A1' : cd.placement.level }) : ''))
    : null;

  // -------------------------------------------------------- check history
  var history = checks.length ? h('section.pg-card.pg-reveal', h('div.pg-eyebrow', t('prog.history')), h('h3.pg-h3', t('prog.historyTitle', { n: checks.length })),
    checks.length > 1 ? PG.fx.lineChart({
      series: [{ label: t('check.overall'), color: '#111827', main: true, points: checks.map(function (x) { return { x: x.finishedAt, y: x.overall }; }) }].concat(skillIds.map(function (id) {
        return { label: ctx.ml(c.skill[id].label), color: c.skill[id].color, points: checks.map(function (x) { var a = x.areas.filter(function (y) { return y.id === id; })[0]; return a ? { x: x.finishedAt, y: a.score } : null; }).filter(Boolean) };
      })),
      bandLabels: [{ y: 2, label: 'A1' }, { y: 4, label: 'A2' }, { y: 6, label: 'B1' }, { y: 8, label: 'B2' }],
      xLabel: function (ms) { return new Date(ms).toLocaleDateString(PG.i18n.locale(), { month: 'short', day: 'numeric' }); }, aria: t('prog.history') }) : null,
    h('div.pg-check-list', checks.slice().reverse().map(function (x) {
      return h('a.pg-check-row', { href: '#/check/results/' + x.id }, h('strong', ctx.bandName(x.overall)), h('span', ctx.fmtScore(x.overall) + ' / 10'),
        h('small.pg-muted', U.fmtDate(x.finishedAt) + ' · ' + t('check.len.' + x.length) + (x.placement ? ' · ' + t('check.placementShort') : '')), x.verified ? h('span.pg-chip.is-mini.is-good', t('check.verifiedShort')) : null, U.svg(PG.icons.arrow));
    }))) : null;

  // ------------------------------------------------------------ flashcards
  var dist = [0, 0, 0, 0, 0]; Object.keys(cd.cards).forEach(function (k) { dist[E.mastery(cd.cards[k])]++; });
  var due7 = 0; Object.keys(cd.cards).forEach(function (k) { if (cd.cards[k].due <= E.addDays(today, 7)) due7++; });
  var leeches = Object.keys(cd.cards).filter(function (k) { return (cd.cards[k].lapses || 0) >= 2; }).sort(function (a, b) { return cd.cards[b].lapses - cd.cards[a].lapses; }).slice(0, 6);
  var COLORS = ['#94a3b8', '#f97316', '#eab308', '#22c55e', '#6366f1'];
  var deck = h('section.pg-card.pg-reveal', h('div.pg-eyebrow', t('nav.cards')), h('h3.pg-h3', t('prog.deckTitle', { n: Object.keys(cd.cards).length, d: due7 })),
    PG.fx.stack(dist.map(function (v, m) { return { value: v, color: COLORS[m], label: t('mastery.' + m) }; })),
    h('div.pg-legend.is-cats', dist.map(function (v, m) { return h('span', { style: { '--c': COLORS[m] } }, t('mastery.' + m) + ' ' + v); })),
    leeches.length ? h('div', h('h4.pg-focus-sub', t('prog.leeches')), h('div.pg-leech-list', leeches.map(function (k) {
      var w = k.charAt(0) === 'w' ? c.word[k.slice(2)] : null, i = k.charAt(0) === 'i' ? c.idiom[k.slice(2)] : null;
      return h('span.pg-chip', (w ? w.t[co.target] + ' · ' + w.t[co.native] : i ? i.text : k) + ' ×' + cd.cards[k].lapses);
    }))) : h('p.pg-muted.is-small', t('prog.noLeeches')),
    h('div.pg-cta', ctx.btn(t('prog.review'), { kind: 'ghost', icon: 'cards', onClick: function () { ctx.go('cards'); } })));

  // ------------------------------------------------------------- focus next
  var weak = Object.keys(cd.topics).map(function (k) { var v = cd.topics[k]; return { k: k, n: v.n, p: v.ok / v.n }; })
    .filter(function (x) { return x.n >= 3; }).sort(function (a, b) { return a.p - b.p || b.n - a.n; });
  var strong = weak.filter(function (x) { return x.p >= 0.95 && x.n >= 5; }).reverse().slice(0, 4);
  weak = weak.filter(function (x) { return x.p < 0.8; }).slice(0, 5);
  var row = function (x) {
    var tp = c.topic[x.k], u = c.unit[x.k], area = tp ? (tp.kind === 'phonetics' ? 'phonetics' : tp.kind) : 'vocab';
    return h('div.pg-focus-row', { style: ctx.skillStyle(area) }, h('span.pg-focus-dot'),
      h('div', h('strong', tp ? ctx.ml(tp.title) : u ? ctx.ml(u.title) : x.k), h('small', (tp ? t('kind.' + tp.kind) : t('prog.unitWords')) + ' · ' + t('practice.answers', { n: x.n }))),
      h('span.pg-focus-score', Math.round(x.p * 100) + '%'));
  };
  var focus = h('section.pg-card.pg-focus.pg-reveal', h('div.pg-eyebrow', t('check.focus')), h('h3.pg-h3', weak.length ? t('prog.focusTitle') : t('prog.noFocus')),
    weak.length ? h('div.pg-focus-list', weak.map(row)) : h('p.pg-muted', t('prog.noFocusBody')),
    strong.length ? h('div', h('h4.pg-focus-sub', t('prog.strengths')), h('div.pg-focus-list', strong.map(row))) : null,
    (cd.mistakes || []).length ? h('div.pg-cta', ctx.btn(t('prog.fixMistakes', { n: cd.mistakes.length }), { kind: 'ghost', icon: 'redo', onClick: function () { ctx.go('practice/mistakes'); } })) : null);

  // ------------------------------------------------------------------ badges
  var badgeGrid = h('div.pg-badges', L.ACH.map(function (a, i) {
    var got = !!p.badges[a[0]];
    return h('div.pg-badge.pg-reveal' + (got ? '.is-earned' : ''), { style: { transitionDelay: (i * 30) + 'ms' }, title: t('ach.' + a[0] + '.desc') },
      h('div.pg-badge-medal', U.svg(PG.icons[a[1]] || PG.icons.star)), h('strong', t('ach.' + a[0])), h('small', got ? U.fmtDate(p.badges[a[0]]) : t('ach.' + a[0] + '.desc')));
  }));
  var earned = L.ACH.filter(function (a) { return p.badges[a[0]]; }).length;

  // ----------------------------------------------------------------- courses
  var courses = Object.keys(p.courses).map(function (k) {
    var x = p.courses[k], pr = k.split('>'), w = Object.keys(x.cards || {}).filter(function (id) { return id.charAt(0) === 'w' && x.cards[id].reps > 0; }).length;
    var l = Object.keys(x.lessons || {}).filter(function (id) { return x.lessons[id].done; }).length, lc = (x.checks || [])[(x.checks || []).length - 1];
    return h('button.pg-course-row' + (k === co.key ? '.is-on' : ''), { type: 'button', onclick: function () { L.setCourse(pr[0], pr[1]); ctx.rerender(); } },
      ctx.langTile(pr[0], 'is-sm'), U.svg(PG.icons.arrow), ctx.langTile(pr[1], 'is-sm'),
      h('strong', c.langName(pr[1])), h('span.pg-muted', t('prog.courseLine', { w: w, l: l })), lc ? h('span.pg-chip.is-mini', ctx.bandName(lc.overall)) : null);
  });

  var pdfBtn = ctx.btn(t('report.progressPdf'), { kind: 'primary', size: 'lg', icon: 'download', onClick: function () {
    pdfBtn.disabled = true; pdfBtn.classList.add('is-loading');
    PG.reports.progress(p, c, co).then(function (blob) { U.download('PolyglotR_progress_' + U.slug(p.name) + '_' + today + '.pdf', blob); PG.ui.toast(t('report.done'), 'good'); })
      .catch(function (e) { console.error(e); PG.ui.toast(t('report.failed', { x: e.message }), 'bad'); })
      .then(function () { pdfBtn.disabled = false; pdfBtn.classList.remove('is-loading'); });
  } });
  var el = h('div.pg-page.pg-progress',
    h('header.pg-page-head',
      h('div.pg-eyebrow.pg-reveal', ctx.langTile(co.native, 'is-sm'), ' → ', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)),
      h('h1.pg-h1.pg-reveal', t('prog.h1', { name: p.name })),
      h('p.pg-lede.pg-reveal', t('prog.lede')),
      h('div.pg-cta.pg-reveal', pdfBtn,
        ctx.btn(t('prog.export'), { kind: 'ghost', icon: 'upload', onClick: function () { U.download('polyglotr_progress_' + U.slug(p.name) + '_' + today + '.json', JSON.stringify({ schema: 'polyglotr/export@1', exportedAt: new Date().toISOString(), profile: p }, null, 2), 'application/json'); } }),
        ctx.btn(t('nav.check'), { kind: 'ghost', icon: 'compass', onClick: function () { ctx.go('check'); } }))),
    kpis, co.target === 'zh' && c.hsk.length ? PG.views.hskCard(ctx) : null, objSection, activity, skills, history,
    h('div.pg-two', deck, focus),
    h('section.pg-card.pg-reveal', h('div.pg-eyebrow', t('prog.badges')), h('h3.pg-h3', t('prog.badgesTitle', { a: earned, b: L.ACH.length })), badgeGrid),
    courses.length ? h('section.pg-card.pg-reveal', h('div.pg-eyebrow', t('prog.courses')), h('div.pg-course-list', courses)) : null);
  return { el: el, mount: function () { setTimeout(function () { radar.pgPlay(); }, 300); } };
};

/**
 * HSK progress (Mandarin course): for the HSK 2.0 levels 1 and 2, how many words were met in lessons and how
 * many were read, heard, said and written right at least once. Used on Progress (full) and Vocabulary (compact).
 */
PG.views.hskCard = function (ctx, o) {
  'use strict';
  o = o || {};
  var h = ctx.h, U = ctx.U, t = ctx.t, c = ctx.content, L = ctx.learner, cd = L.course();
  var MODES = [['read', 'book', '#0ea5e9'], ['listen', 'ear', '#8b5cf6'], ['speak', 'mic', '#ec4899'], ['write', 'pen', '#f59e0b']];
  var levels = [1, 2].map(function (lv) {
    var ws = c.hsk.filter(function (x) { return x.level === lv; }), r = { lv: lv, n: ws.length, met: 0, read: 0, listen: 0, speak: 0, write: 0 };
    ws.forEach(function (x) {
      if (!x.word) return;
      if (cd.cards['w:' + x.word]) r.met++;
      var sk = L.wordSkills(x.word); MODES.forEach(function (m) { if (sk[m[0]]) r[m[0]]++; });
    });
    return r;
  });
  var all = levels.reduce(function (a, r) { return { n: a.n + r.n, met: a.met + r.met }; }, { n: 0, met: 0 });
  var block = function (r) {
    return h('div.pg-hsk-level',
      h('div.pg-hsk-head', h('strong', 'HSK ' + r.lv), h('span.pg-muted', t('hsk.met', { a: r.met, b: r.n }))),
      h('div.pg-hsk-bar', h('i', { style: { width: (100 * r.met / Math.max(1, r.n)) + '%' } })),
      h('div.pg-hsk-modes', MODES.map(function (m) {
        return h('span.pg-hsk-mode', { style: { '--c': m[2] }, title: t('vocab.skill.' + m[0]) }, U.svg(PG.icons[m[1]]), h('b', String(r[m[0]])),
          h('i', h('u', { style: { width: (100 * r[m[0]] / Math.max(1, r.n)) + '%' } })));
      })));
  };
  return h('section.pg-card.pg-hsk-card.pg-reveal' + (o.compact ? '.is-compact' : ''),
    h('div.pg-card-head', h('div', h('div.pg-eyebrow', t('hsk.eyebrow')), h('h3.pg-h3', t('hsk.title', { a: all.met, b: all.n }))),
      o.compact ? null : PG.fx.ring({ value: 100 * all.met / Math.max(1, all.n), size: 72, stroke: 7, color: '#e11d48', color2: '#f59e0b', label: Math.round(100 * all.met / Math.max(1, all.n)) + '%', countUp: false })),
    o.compact ? null : h('p.pg-muted', t('hsk.lede')),
    h('div.pg-hsk-grid', levels.map(block)),
    o.compact ? null : h('div.pg-cta', ctx.btn(t('hsk.browse'), { kind: 'ghost', size: 'sm', icon: 'book', onClick: function () {
      var f = U.store.get('vocabFilter', {}); f.hsk = '1'; f.unit = ''; U.store.set('vocabFilter', f); ctx.go('vocab'); } })));
};

/* ==========================================================================
   70-check.js: the skill check, adapted from QuantSkill's assessment:
     setup -> predict (self-rating 0-10 per skill) -> adaptive quiz with
     confidence stakes -> results (reality-check radar, 0-10 score with 95%
     range and an indicative CEFR band per skill, calibration, focus next,
     placement on the path, PDF report).
   Items come from the curriculum build (check items of the target language).
   In Shiny mode every answer is also graded by the server, which verifies the
   saved result.
   ========================================================================== */
(function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine;
  var SCHEMA = 'polyglotr/check-result@1';

  function areasFor(ctx) {
    var voice = PG.speech.canSpeak(ctx.course().target);
    return ctx.content.skills.filter(function (s) { return s.check && (s.id !== 'listening' || voice); });
  }
  function poolFor(ctx, area) {
    var voice = PG.speech.canSpeak(ctx.course().target), c = ctx.content;
    return c.checkBank(ctx.course().target).filter(function (it) {
      if (it.area !== area) return false;
      if (!voice && (it.kind === 'lw' || it.kind === 'lm' || it.kind === 'listen')) return false;
      if (it.kind === 'ex') return true;
      return true;
    });
  }
  function current(ctx) { var ck = ctx.learner.course().check; return ck && ck.course === ctx.course().key ? ck : null; }
  function saveCk(ctx, ck) { ck.updatedAt = Date.now(); ctx.learner.course().check = ck; ctx.learner.touch(); }
  function results() { return U.store.get('checkResults', []); }

  // ================================================================ SETUP
  PG.views.checkSetup = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course();
    var preset = U.store.get('checkPreset', {}); U.store.del('checkPreset');
    var existing = current(ctx), areas = areasFor(ctx), sel = {}, len = preset.placement ? 'standard' : U.store.get('checkLength', 'standard');
    areas.forEach(function (a) { sel[a.id] = true; });
    var placement = !!preset.placement;
    var summary = h('div.pg-setup-summary');
    var go = ctx.btn(t('check.continue'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, onClick: start });
    var picks = areas.map(function (a) {
      var n = poolFor(ctx, a.id).length;
      var b = h('button.pg-pick', { type: 'button', style: ctx.skillStyle(a.id), 'aria-pressed': 'true' },
        h('span.pg-pick-check', U.svg(PG.icons.check)), h('span.pg-pick-icon', ctx.skillIcon(a.id)),
        h('span.pg-pick-label', ctx.ml(a.label)), h('span.pg-pick-meta', t('check.items', { n: n })));
      b.addEventListener('click', function () { sel[a.id] = !sel[a.id]; b.setAttribute('aria-pressed', String(sel[a.id])); PG.fx.sound.play('select'); paint(); });
      return b;
    });
    var lenSeg = h('div.pg-seg.is-lg', Object.keys(E.LENGTHS).map(function (k) {
      return h('button', { type: 'button', 'data-v': k, onclick: function () { len = k; U.store.set('checkLength', k); paint(); } },
        h('strong', t('check.len.' + k)), h('small', t('check.perArea', { n: E.LENGTHS[k] })));
    }));
    var placeBox = h('label.pg-check-opt', h('input', { type: 'checkbox', checked: placement || null, onchange: function (e) { placement = e.target.checked; } }),
      h('span', h('strong', t('check.placement')), h('small', t('check.placementHint'))));
    function paint() {
      var n = areas.filter(function (a) { return sel[a.id]; }).length, per = E.LENGTHS[len];
      U.$$('button', lenSeg).forEach(function (b) { b.classList.toggle('is-on', b.dataset.v === len); });
      U.clear(summary).appendChild(n ? h('span', h('strong', t('check.questions', { n: n * per })), ' · ' + t('check.minutes', { n: Math.max(1, Math.round(n * per * 0.35)) }))
        : h('span.pg-muted', t('check.chooseOne')));
      go.disabled = !n;
    }
    function start() {
      var chosen = areas.filter(function (a) { return sel[a.id]; }).map(function (a) { return a.id; });
      var ck = { id: 'ck-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), schema: 'polyglotr/check@1', course: co.key, native: co.native, target: co.target,
        areas: chosen, length: len, perArea: E.LENGTHS[len], placement: placement, selfRatings: {}, selfLocked: false, responses: [], areaIdx: 0, current: null,
        xp: 0, streak: 0, bestStreak: 0, startedAt: Date.now(), seed: U.hashStr(co.key + Date.now()) };
      saveCk(ctx, ck); ctx.go('check/predict');
    }
    paint();
    var past = (L.course().checks || []).slice(-3).reverse();
    var el = h('div.pg-page.pg-setup',
      existing ? h('div.pg-banner.pg-reveal', U.svg(PG.icons.info), h('div', h('strong', t('check.inProgress')), h('span', t('check.answered', { n: existing.responses.length }))),
        ctx.btn(t('check.resume'), { kind: 'primary', onClick: function () { ctx.go(existing.selfLocked ? 'check/quiz' : 'check/predict'); } }),
        ctx.btn(t('check.discard'), { kind: 'ghost', onClick: function () { L.course().check = null; L.touch(); ctx.rerender(); } })) : null,
      h('header.pg-page-head',
        h('div.pg-eyebrow.pg-reveal', t('check.eyebrow'), ' · ', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)),
        h('h1.pg-h1.pg-reveal', t('check.h1')),
        h('p.pg-lede.pg-reveal', t('check.lede'))),
      h('div.pg-steps.is-3.pg-reveal', [['mirror', 'check.s1'], ['bolt', 'check.s2'], ['chart', 'check.s3']].map(function (s, i) {
        return h('div.pg-step', h('div.pg-step-num', '0' + (i + 1)), h('div.pg-step-icon', U.svg(PG.icons[s[0]])), h('h3', t(s[1] + '.title')), h('p', t(s[1] + '.body')));
      })),
      h('h3.pg-h3.pg-reveal', t('check.areas')),
      areas.length < c.skills.filter(function (s) { return s.check; }).length ? h('p.pg-muted.pg-reveal', t('check.noListening')) : null,
      h('div.pg-pick-grid.pg-reveal', picks),
      h('h3.pg-h3.pg-reveal', t('check.length')), h('div.pg-reveal', lenSeg),
      h('div.pg-reveal', placeBox),
      past.length ? h('div.pg-reveal.pg-past-checks', h('small', t('check.past')), past.map(function (p) {
        return h('a.pg-chip', { href: '#/check/results/' + p.id }, U.fmtDate(p.finishedAt) + ' · ' + ctx.bandName(p.overall) + ' ' + ctx.fmtScore(p.overall)); })) : null,
      h('div.pg-setup-foot.pg-reveal', summary, go));
    return { el: el };
  };

  // ============================================================== PREDICT
  PG.views.checkPredict = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, ck = current(ctx);
    if (!ck) { setTimeout(function () { ctx.go('check'); }); return { el: h('div') }; }
    if (ck.selfLocked) { setTimeout(function () { ctx.go('check/quiz'); }); return { el: h('div') }; }
    var lock = ctx.btn(t('check.lock'), { kind: 'primary', size: 'lg', icon: 'lock', onClick: lockIn });
    var cards = ck.areas.map(function (aid, i) {
      var a = c.skill[aid], desc = h('div.pg-rate-desc'), isSet = function (v) { return v !== null && v !== undefined; };
      var seg = h('div.pg-rate-seg.is-10', { role: 'radiogroup', 'aria-label': t('check.rateAria', { area: ctx.ml(a.label) }) },
        Array.apply(null, Array(11)).map(function (_, v) {
          var b = E.band(v);
          var btn = h('button.is-band-' + b.n, { type: 'button', role: 'radio', 'data-v': v, 'aria-checked': String(ck.selfRatings[aid] === v), title: t('band.' + b.key) },
            h('strong', String(v)), h('small', v % 2 ? '' : t('band.' + b.key)));
          btn.addEventListener('mouseenter', function () { showDesc(v, true); });
          btn.addEventListener('focus', function () { showDesc(v, true); });
          btn.addEventListener('mouseleave', function () { showDesc(ck.selfRatings[aid]); });
          btn.addEventListener('click', function () {
            ck.selfRatings[aid] = v; saveCk(ctx, ck); PG.fx.sound.play('select'); PG.fx.haptic();
            U.$$('button', seg).forEach(function (x) { x.setAttribute('aria-checked', String(+x.dataset.v === v)); });
            card.classList.add('is-done'); showDesc(v); check();
          });
          return btn;
        }));
      function showDesc(v, preview) {
        U.clear(desc);
        if (!isSet(v)) { desc.appendChild(h('span.pg-muted', t('check.hover'))); return; }
        var b = E.band(v);
        desc.appendChild(h('span.pg-rate-desc-lv' + (preview ? '.is-preview' : ''), v + ' / 10 · ' + t('band.' + b.key)));
        desc.appendChild(h('span', ctx.ml((c.descriptors[aid] || [])[b.n - 1])));
      }
      var card = h('div.pg-rate-card.pg-reveal' + (isSet(ck.selfRatings[aid]) ? '.is-done' : ''), { style: Object.assign(ctx.skillStyle(aid), { transitionDelay: (i * 50) + 'ms' }) },
        h('div.pg-rate-head', h('span.pg-rate-icon', ctx.skillIcon(aid)), h('div', h('h3', ctx.ml(a.label)), h('p', ctx.ml(a.tagline))), h('span.pg-rate-check', U.svg(PG.icons.check))),
        seg, desc);
      showDesc(ck.selfRatings[aid]);
      return card;
    });
    function check() { lock.disabled = ck.areas.some(function (a) { var v = ck.selfRatings[a]; return v === null || v === undefined; }); }
    function lockIn() {
      ck.selfLocked = true; ck.ratedAt = Date.now(); saveCk(ctx, ck); L.save(true);
      PG.fx.sound.play('streak');
      ctx.transport.checkStart(ck).catch(function () { /* the answers are still saved in the profile */ });
      if (PG.usage) PG.usage.track('check_start', { length: ck.length, placement: !!ck.placement, areas: (ck.areas || []).length });
      ctx.go('check/quiz');
    }
    check();
    var el = h('div.pg-page.pg-calibrate',
      h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('check.step1')), h('h1.pg-h1.pg-reveal', t('check.predictH1')), h('p.pg-lede.pg-reveal', t('check.predictLede'))),
      h('div.pg-rate-list', cards),
      h('div.pg-setup-foot.is-sticky', h('span.pg-muted', t('check.predictFoot', { n: ck.areas.length, q: ck.perArea })), lock));
    return { el: el };
  };

  // ================================================================= QUIZ
  PG.views.checkQuiz = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), ck = current(ctx), T = ctx.transport, disp = PG.Content.disp;
    if (!ck) { setTimeout(function () { ctx.go('check'); }); return { el: h('div') }; }
    if (!ck.selfLocked) { setTimeout(function () { ctx.go('check/predict'); }); return { el: h('div') }; }
    var byId = {}; c.checkBank(co.target).forEach(function (it) { byId[it.id] = it; });
    var el = h('div.pg-quiz.pg-check-quiz'), top = h('div.pg-quiz-top'), stage = h('div.pg-quiz-stage'), dock = h('div.pg-quiz-dock');
    el.appendChild(top); el.appendChild(stage); el.appendChild(dock);
    var cur = null, xpEl;
    function area() { return ck.areas[ck.areaIdx]; }
    function inArea(a) { return ck.responses.filter(function (r) { return r.area === a; }); }
    function paintTop() {
      var a = area(); if (!a) return;
      var st = ctx.skillStyle(a); Object.keys(st).forEach(function (k) { el.style.setProperty(k, st[k]); });
      var rs = inArea(a), k = Math.max(1, Math.min(cur && cur.graded ? rs.length : rs.length + 1, ck.perArea));
      U.clear(top).appendChild(h('div.pg-quiz-top-inner',
        h('button.pg-icon-btn.pg-quiz-exit', { type: 'button', 'aria-label': t('check.pause'), onclick: pause }, U.svg(PG.icons.x)),
        h('div.pg-quiz-cat', h('span.pg-quiz-cat-icon', ctx.skillIcon(a)), h('div', h('strong', ctx.ml(c.skill[a].label)), h('small', t('check.progress', { a: ck.areaIdx + 1, b: ck.areas.length, q: k, n: ck.perArea })))),
        h('div.pg-quiz-segs', Array.apply(null, Array(ck.perArea)).map(function (_, i) {
          var r = rs[i];
          return h('span.pg-seg-pip' + (r ? (r.confidence === 'none' ? '.is-skip' : r.score >= 0.999 ? '.is-good' : r.score > 0 ? '.is-part' : '.is-bad') : i === rs.length ? '.is-now' : ''));
        })),
        h('div.pg-quiz-stats', ctx.muteBtn(),
          h('div.pg-streak' + (ck.streak >= 3 ? '.is-hot' : ''), U.svg(PG.icons.flame), h('span', String(ck.streak))),
          xpEl = h('div.pg-xp', h('strong', String(Math.max(0, ck.xp))), h('small', 'XP')))));
      var total = ck.areas.length * ck.perArea;
      top.appendChild(h('div.pg-quiz-progress', h('i', { style: { width: (100 * ck.responses.length / total) + '%' } })));
    }
    function next() {
      if (ck.areaIdx >= ck.areas.length) return finish();
      var a = area(), rs = inArea(a);
      if (rs.length >= ck.perArea) return ck.positioning ? nextArea() : interstitial(a);
      var item = ck.current && ck.current.area === a ? byId[ck.current.itemId] : null;
      if (!item) {
        item = E.selectNext(poolFor(ctx, a), rs, E.mulberry32(ck.seed + ck.responses.length * 7919));
        if (!item) return ck.positioning ? nextArea() : interstitial(a);
        var rng = E.mulberry32(ck.seed ^ U.hashStr(item.id));
        ck.current = { area: a, itemId: item.id, order: E.shuffle(item.options.map(function (_, i) { return i; }), rng), shownAt: Date.now() };
        saveCk(ctx, ck);
      } else if (!ck.current.shownAt) ck.current.shownAt = Date.now();
      renderItem(item);
    }
    // --------------------------------------------------------- rendering an item
    function optionView(item, o) {
      var k = item.kind, w, s, i;
      if (k === 'vm') { w = c.word[o]; return { text: w.t[co.native], lang: co.native }; }
      if (k === 'vr' || k === 'lw') { w = c.word[o]; return { text: w.t[co.target], lang: co.target, roman: k === 'vr' ? w.roman[co.target] : '' }; }
      if (k === 'lm') { s = c.sentence[o]; return { text: disp(s.t[co.native], co.native), lang: co.native }; }
      if (k === 'im') { i = c.idiom[o]; return { text: ctx.ml(i.meaning, co.native), lang: co.native }; }
      if (k === 'ic') return { text: o, lang: co.target };
      if (k === 'tone') return { tone: +o.charAt(1) };
      if (o.charAt(0) === '@') { w = c.word[o.slice(1)]; return { text: w ? w.t[co.native] : o, lang: co.native }; }
      if (o === '∅') return { text: t('player.nothing'), lang: co.native };
      return { text: o, lang: co.target };
    }
    function promptView(item) {
      var k = item.kind, w, s, i, ex;
      if (k === 'vm') { w = c.word[item.ref]; return { q: t('ex.meaning'), text: w.t[co.target], lang: co.target, roman: w.roman[co.target], audio: w.t[co.target] }; }
      if (k === 'vr') { w = c.word[item.ref]; return { q: t('ex.recall'), text: w.t[co.native], lang: co.native }; }
      if (k === 'vt') { w = c.word[item.ref]; return { q: t(co.target === 'zh' ? 'ex.typeZh' : 'ex.typeWord', { lang: c.langName(co.target) }), text: w.t[co.native], lang: co.native, pic: w.pic }; }
      if (k === 'lw') { w = c.word[item.ref]; return { q: t('ex.listen'), audio: w.t[co.target], big: true }; }
      if (k === 'lm') { s = c.sentence[item.ref]; return { q: t('ex.listenMeaning'), audio: disp(s.t[co.target], co.target), big: true }; }
      if (k === 'im') { i = c.idiom[item.ref]; return { q: t('ex.idiomMeaning'), text: i.text, lang: co.target, roman: i.roman, audio: i.text }; }
      if (k === 'ic') { i = c.idiom[item.ref]; var idx = i.text.lastIndexOf(i.blank); return { q: t('ex.idiomComplete'), gap: i.text.slice(0, idx) + '___' + i.text.slice(idx + i.blank.length), lang: co.target }; }
      ex = c.exercise[item.ref];
      var base = { q: ex.stem ? t('ex.' + ex.stem) : ctx.ml(ex.q) || t({ gap: 'ex.gap', order: 'ex.order', text: 'ex.text', listen: 'ex.listenPick' }[ex.type] || 'ex.gap'), lang: co.target };
      if (ex.type === 'gap' || ex.type === 'text') return Object.assign(base, { gap: ex.prompt, roman: '', hint: ex.type === 'text' && ex.extraRaw.indexOf('=') < 0 ? ex.extraRaw : '' });
      if (ex.type === 'listen') return Object.assign(base, { audio: ex.audio, big: true });
      if (ex.type === 'tone') return Object.assign(base, { text: ex.audio, audio: ex.audio, big: true });
      if (ex.type === 'order') return Object.assign(base, { text: ctx.ml(ex.tr), lang: co.native });
      return Object.assign(base, { audio: ex.audio || '' });
    }
    function renderItem(item) {
      paintTop();
      var p = promptView(item), ord = ck.current.order;
      cur = { item: item, sel: item.type === 'order' ? ord.slice() : null, graded: false, busy: false, text: '' };
      var kids = [h('div.pg-qmeta', h('span.pg-chip.is-mini', item.level), h('span', topicName(item)))];
      kids.push(h('h2.pg-qprompt', p.q));
      var pr = [];
      if (p.pic) pr.push(ctx.photo(p.pic, 'is-prompt'));
      if (p.audio && p.big) pr.push(h('div.pg-audio-prompt', ctx.speakSet(p.audio, co.target, true)));
      var tgl = c.lang[co.target] || {}, tdir = tgl.dir === 'rtl' ? 'rtl' : 'ltr';
      if (p.gap) { var g = disp(p.gap, co.target).split('___'); pr.push(h('div.pg-gap-line', { lang: tgl.bcp47, dir: tdir }, g[0], h('span.pg-gap-slot', '\u00a0'), g.slice(1).join('___'))); }
      else if (p.text) pr.push(h('div.pg-prompt-text' + (p.big ? '.is-big' : ''), ctx.lt(p.text, p.lang), p.audio && !p.big ? ctx.speakBtn(p.audio, co.target) : null));
      if (p.roman) pr.push(h('div.pg-roman.is-prompt', p.roman));
      if (p.hint) pr.push(h('div.pg-qhint', U.svg(PG.icons.info), p.hint));
      if (pr.length) kids.push(h('div.pg-prompt', pr));
      if (p.audio && p.big) setTimeout(function () { PG.speech.speak(p.audio, co.target); }, 300);
      var body;
      if (item.type === 'single') {
        body = h('div.pg-options' + (item.kind === 'tone' ? '.is-tones' : '') + (['lm', 'im'].indexOf(item.kind) >= 0 ? '.is-wide' : ''), { role: 'radiogroup' }, ord.map(function (oi, k) {
          var ov = optionView(item, item.options[oi]);
          var b = h('button.pg-option', { type: 'button', role: 'radio', 'aria-checked': 'false', 'data-oi': oi, style: { '--k': k } },
            h('span.pg-option-key', String.fromCharCode(65 + k)),
            ov.tone !== undefined ? [PG.fx.toneContour(ov.tone, 40), h('span.pg-option-text', t('tone.' + ov.tone))] : h('span.pg-option-text', ctx.lt(ov.text, ov.lang)),
            ov.roman ? h('span.pg-option-roman', ov.roman) : null, h('span.pg-option-mark'));
          b.addEventListener('click', function () { choose(oi); });
          return b;
        }));
      } else if (item.type === 'order') {
        body = h('ol.pg-order'); renderOrder(body);
      } else {
        body = h('input.pg-input.pg-type-input', { type: 'text', autocomplete: 'off', spellcheck: 'false', lang: tgl.bcp47, dir: tdir, placeholder: co.target === 'zh' ? t('player.zhHint') : t('player.typeHere', { lang: c.langName(co.target) }) });
        body.addEventListener('input', function () { cur.text = body.value; renderDock(true); });
        setTimeout(function () { body.focus({ preventScroll: true }); }, 200);
      }
      kids.push(body);
      var cardEl = h('article.pg-qcard', { 'aria-live': 'polite' }, kids);
      U.clear(stage).appendChild(cardEl);
      requestAnimationFrame(function () { cardEl.classList.add('is-in'); });
      renderDock();
    }
    function topicName(item) {
      var tp = c.topic[item.topic]; if (tp) return ctx.ml(tp.title);
      var u = c.unit[item.topic]; return u ? ctx.ml(u.title) : item.topic;
    }
    function renderOrder(list) {
      U.clear(list);
      cur.sel.forEach(function (oi, k) {
        list.appendChild(h('li.pg-order-item', { 'data-oi': oi },
          h('span.pg-order-n', String(k + 1)), h('span.pg-order-text', ctx.lt(cur.item.options[oi], co.target)),
          h('span.pg-order-btns',
            h('button.pg-icon-btn.is-sm', { type: 'button', 'aria-label': t('check.up'), disabled: k === 0 || null, onclick: function () { move(k, k - 1); } }, U.svg(PG.icons.up)),
            h('button.pg-icon-btn.is-sm', { type: 'button', 'aria-label': t('check.down'), disabled: k === cur.sel.length - 1 || null, onclick: function () { move(k, k + 1); } }, U.svg(PG.icons.down)))));
      });
    }
    function move(a, b) { if (cur.graded) return; var o = cur.sel.slice(), x = o.splice(a, 1)[0]; o.splice(b, 0, x); cur.sel = o; cur.moved = true; renderOrder(U.$('.pg-order', stage)); PG.fx.sound.play('select'); }
    function choose(oi) {
      if (cur.graded || cur.busy) return;
      cur.sel = oi;
      U.$$('.pg-option', stage).forEach(function (b) { var on = +b.dataset.oi === oi; b.classList.toggle('is-selected', on); b.setAttribute('aria-checked', String(on)); });
      var ov = optionView(cur.item, cur.item.options[oi]);
      if ((cur.item.kind === 'vr' || cur.item.kind === 'lw') && PG.speech.canSpeak(co.target)) PG.speech.speak(ov.text, co.target);
      PG.fx.sound.play('select'); renderDock(true);
    }
    function hasSel() { return cur && (cur.item.type === 'order' ? true : cur.item.type === 'text' ? !!cur.text.trim() : cur.sel !== null); }
    function renderDock(keep) {
      var ready = hasSel();
      if (keep && U.$('.pg-stakes', dock)) { U.$$('.pg-stake:not(.is-none)', dock).forEach(function (b) { b.disabled = !ready; }); return; }
      U.clear(dock).appendChild(h('div.pg-dock-inner',
        h('div.pg-dock-label', t('check.howSure'), h('small', t('check.stakeHint'))),
        h('div.pg-stakes',
          h('button.pg-stake.is-none', { type: 'button', onclick: function () { submit('none'); } }, h('strong', t('stake.none')), h('small', t('stake.noneSub')), h('kbd', '0')),
          ['low', 'mid', 'high'].map(function (k, i) {
            var cf = E.CONF[k], base = E.LEVEL_XP[cur.item.level] || 2;
            return h('button.pg-stake.is-' + k, { type: 'button', disabled: !ready || null, onclick: function () { submit(k); } },
              h('strong', t('stake.' + k)), h('small', '+' + base * cf.gain + ' / ' + (cf.loss ? base * cf.loss : '0')), h('kbd', 'JKL'.charAt(i)));
          }))));
    }
    function submit(conf) {
      if (!cur || cur.graded || cur.busy) return;
      if (conf !== 'none' && !hasSel()) { PG.ui.toast(t('check.chooseFirst')); return; }
      var it = cur.item;
      var resp = conf === 'none' ? { dontKnow: true } : it.type === 'single' ? { choice: cur.sel } : it.type === 'order' ? { order: cur.sel.slice() } : { text: cur.text.normalize('NFC') };
      var g = E.grade(it, resp), timeMs = Date.now() - (ck.current.shownAt || Date.now());
      ck.streak = g.score >= 0.999 ? ck.streak + 1 : 0; ck.bestStreak = Math.max(ck.bestStreak, ck.streak);
      var xp = E.xpFor(g.score, conf, it.level, ck.streak); ck.xp += xp;
      var rec = { itemId: it.id, area: it.area, kind: it.kind, topic: it.topic, level: it.level, a: it.a, b: it.b, c: it.c,
        response: resp, score: g.score, confidence: conf, xp: xp, timeMs: timeMs, at: Date.now() };
      ck.responses.push(rec); ck.current = null; saveCk(ctx, ck);
      L.log({ xp: Math.max(0, xp), answered: 1, correct: g.correct ? 1 : 0 });
      T.checkAnswer(ck, rec).then(function (srv) { if (srv && Math.abs(srv.score - rec.score) > 1e-6) console.warn('PolyglotR: server graded', it.id, 'as', srv.score); }, function () { /* graded again at the end */ });
      cur.graded = true;
      showFeedback(rec, g);
    }
    function answerText(it) {
      if (it.type === 'single') { var ov = optionView(it, it.options[+it.answer]); return ov.tone !== undefined ? t('tone.' + ov.tone) : ov.text; }
      if (it.type === 'order') return String(it.answer).split('|').map(function (i) { return it.options[+i]; }).join(co.target === 'zh' ? '' : ' ');
      return String(it.answer).split('|')[0];
    }
    function showFeedback(rec, g) {
      var it = cur.item, kind = rec.confidence === 'none' ? 'skip' : rec.score >= 0.999 ? 'good' : rec.score > 0 ? 'part' : 'bad';
      if (it.type === 'single') U.$$('.pg-option', stage).forEach(function (b) { b.disabled = true; if (+b.dataset.oi === +it.answer) b.classList.add('is-correct'); else if (b.classList.contains('is-selected')) b.classList.add('is-wrong'); });
      var head = { good: t('fb.good1'), part: t('check.fbPart'), bad: t('fb.bad'), skip: t('check.fbSkip') }[kind];
      if (kind === 'bad' && rec.confidence === 'high') head = t('check.fbOuch');
      var ex = c.exercise[it.ref], tp = ex ? c.topic[ex.topic] : null, rule = ex && ex.rule && tp ? ctx.ml(tp.rules[ex.rule - 1]) : '';
      var lastInArea = inArea(it.area).length >= ck.perArea;
      var cont = ctx.btn(lastInArea ? t('check.finishArea') : t('player.continue'), { kind: 'primary', icon: 'arrow', iconRight: true, kbd: '↵', onClick: next });
      U.clear(dock).appendChild(h('div.pg-feedback.is-' + kind,
        h('div.pg-feedback-head', h('span.pg-feedback-icon', U.svg(PG.icons[kind === 'good' ? 'check' : kind === 'part' ? 'minus' : kind === 'skip' ? 'info' : 'x'])),
          h('div', h('strong', head), h('small', kind === 'skip' ? t('check.skipSub') : Math.round(rec.score * 100) + '% · ' + t('stake.' + rec.confidence))),
          h('span.pg-xp-delta' + (rec.xp >= 0 ? '.is-pos' : '.is-neg'), (rec.xp > 0 ? '+' : '') + rec.xp + ' XP')),
        kind !== 'good' ? h('div.pg-feedback-ans', h('small', t('fb.answer')), h('span', ctx.lt(answerText(it), co.target))) : null,
        rule ? h('p.pg-feedback-expl', U.svg(PG.icons.bulb), h('span', { html: U.md(rule) })) : null,
        h('div.pg-feedback-foot', cont)));
      setTimeout(function () { cont.focus({ preventScroll: true }); }, 50);
      PG.fx.sound.play(kind === 'good' ? 'correct' : kind === 'part' ? 'partial' : kind === 'bad' ? 'wrong' : 'click');
      paintTop();
      if ([3, 5, 10].indexOf(ck.streak) >= 0 && kind === 'good') { PG.ui.toast(t('fb.combo', { n: ck.streak }), 'fire'); PG.fx.sound.play('streak'); }
    }
    /** The positioning test goes straight on to the next skill (no interstitial: it should feel short). */
    function nextArea() { ck.areaIdx++; ck.current = null; saveCk(ctx, ck); next(); }
    function interstitial(a) {
      var rs = inArea(a), sc = E.scoreOf(rs, ck.selfRatings[a]), s = c.skill[a], isLast = ck.areaIdx >= ck.areas.length - 1, nextA = isLast ? null : c.skill[ck.areas[ck.areaIdx + 1]];
      var ring = PG.fx.ring({ value: sc.score * 10, size: 200, stroke: 14, color: '#ffffff', color2: '#ffffff', label: sc.score, fmt: function (v) { return PG.i18n.num(v, 1); }, sub: t('check.outOf10'), autoplay: false });
      var lvEl = h('div.pg-inter-level', h('small', t('check.measured')), h('strong', t('band.' + sc.band)), h('span', t('check.range', { s: ctx.fmtScore(sc.score), a: ctx.fmtScore(sc.ciLow), b: ctx.fmtScore(sc.ciHigh) })));
      var self = ck.selfRatings[a];
      var cmp = h('div.pg-inter-cmp', h('div', h('small', t('check.predicted')), h('strong', String(self)), h('span', t('band.' + E.band(self).key))),
        h('div.pg-inter-arrow', U.svg(PG.icons.arrow)), h('div', h('small', t('check.measured')), h('strong', ctx.fmtScore(sc.score)), h('span', t('band.' + sc.band))), ctx.gapChip(sc.gap));
      var ov = h('div.pg-inter', { style: ctx.skillStyle(a), role: 'dialog' },
        h('div.pg-inter-inner',
          h('div.pg-eyebrow.is-light', t('check.areaDone', { a: ck.areaIdx + 1, b: ck.areas.length })),
          h('h2.pg-inter-title', ctx.skillIcon(a), ctx.ml(s.label)),
          h('div.pg-inter-main', ring, lvEl), cmp,
          h('div.pg-inter-stats', h('div', h('strong', rs.filter(function (r) { return r.score >= 0.999; }).length + '/' + rs.length), h('small', t('check.correct'))),
            h('div', h('strong', String(rs.reduce(function (x, r) { return x + r.xp; }, 0))), h('small', 'XP'))),
          ctx.btn(isLast ? t('check.seeResults') : t('check.nextArea', { a: ctx.ml(nextA.label) }), { kind: 'white', size: 'lg', icon: 'arrow', iconRight: true, kbd: '↵', onClick: function () {
            if (ov.pgLeaving) return; ov.pgLeaving = true;
            ov.classList.remove('is-in'); ov.classList.add('is-out');
            setTimeout(function () { ov.remove(); ck.areaIdx++; ck.current = null; saveCk(ctx, ck); next(); }, 380);
          } })));
      U.clear(stage); U.clear(dock); el.appendChild(ov);
      requestAnimationFrame(function () {
        ov.classList.add('is-in');
        setTimeout(function () { ring.pgPlay(); }, 350);
        setTimeout(function () { lvEl.classList.add('is-in'); PG.fx.sound.play('levelup'); if (sc.score >= 6 || sc.score >= self) PG.fx.confetti({ colors: [s.color, s.color2, '#ffffff'], y: 0.3 }); }, 1300);
        setTimeout(function () { cmp.classList.add('is-in'); }, 1900);
      });
    }
    function finish() {
      if (PG.usage) PG.usage.track('check_end', { length: ck.length, placement: !!ck.placement, n: ck.responses.length });
      U.clear(stage); U.clear(dock);
      stage.appendChild(h('div.pg-crunch', h('div.pg-crunch-orb'), h('h2', t('check.crunch')), h('p', t('check.crunchSub'))));
      var t0 = Date.now();
      PG.check.finalize(ctx, ck).then(function (res) { setTimeout(function () { ctx.go('check/results/' + res.check.id); }, Math.max(0, 1500 - (Date.now() - t0))); });
    }
    function pause() {
      var m = PG.ui.modal(h('div.pg-modal-body', h('h3', t('check.pauseTitle')), h('p', ctx.transport.persistent ? t('check.pauseServer') : t('check.pauseDevice')),
        h('div.pg-modal-actions', ctx.btn(t('player.keepGoing'), { kind: 'primary', onClick: function () { m.close(); } }),
          ctx.btn(t('check.pauseExit'), { kind: 'ghost', onClick: function () { m.close(); L.save(true); ctx.go(''); } }))));
    }
    function onKey(e) {
      if (U.$('.pg-modal')) return;
      var inter = U.$('.pg-inter.is-in .pg-btn', el), tag = e.target && e.target.tagName;
      if (e.key === 'Enter') {
        if (inter) { e.preventDefault(); inter.click(); return; }
        if (cur && cur.graded) { e.preventDefault(); var b = U.$('.pg-feedback .pg-btn', dock); if (b) b.click(); return; }
        if (cur && hasSel() && !(e.target.classList && e.target.classList.contains('pg-option'))) { e.preventDefault(); submit('mid'); }
        return;
      }
      if (/input|textarea/i.test(tag) || !cur || cur.graded || e.metaKey || e.ctrlKey || e.altKey) return;
      var k = e.key.toLowerCase();
      if (k === 'j') return submit('low'); if (k === 'k') return submit('mid'); if (k === 'l') return submit('high'); if (k === '0' || k === '?') return submit('none');
      var n = /^[1-6]$/.test(k) ? +k - 1 : /^[a-f]$/.test(k) ? k.charCodeAt(0) - 97 : -1;
      if (n >= 0 && cur.item.type === 'single' && n < ck.current.order.length) { e.preventDefault(); choose(ck.current.order[n]); }
    }
    document.addEventListener('keydown', onKey);
    if (window.__PG_TEST__) window.__PG_TEST__.check = { current: function () { return cur && cur.item; }, ck: function () { return ck; } };
    return { el: el, focus: true, mount: next, destroy: function () { document.removeEventListener('keydown', onKey); } };
  };

  // ============================================================= FINALIZE
  PG.check = {
    finalize: function (ctx, ck) {
      var L = ctx.learner, cd = L.course();
      ck.finishedAt = Date.now();
      var summary = E.summarizeCheck(ck);
      var result = { schema: SCHEMA, app: PG.version, curriculum: ctx.content.version, mode: ctx.S.mode, check: ck, summary: summary, learner: { name: L.profile().name } };
      var compact = { id: ck.id, finishedAt: ck.finishedAt, course: ck.course, length: ck.length, placement: ck.placement,
        overall: summary.overall ? summary.overall.score : null, gapMean: summary.overall ? summary.overall.gapMean : null,
        calibration: summary.calibration.label, xp: summary.xp,
        areas: summary.areas.map(function (a) { return { id: a.id, n: a.n, score: a.score, ciLow: a.ciLow, ciHigh: a.ciHigh, level: a.level, selfRating: a.selfRating, gap: a.gap, accuracy: a.accuracy,
          weak: a.byTopic.filter(function (x) { return x.mean < 0.75; }).slice(0, 3).map(function (x) { return x.key; }) }; }) };
      if (ck.positioning) compact.positioning = true;
      cd.checks = (cd.checks || []).concat([compact]);
      cd.check = null;
      if (ck.positioning) { var lvl = PG.objectives.levelFor(compact.overall); L.setPlacement(lvl || 'start', ck.id); compact.placedAt = lvl || 'start'; }
      // badges from the check (QuantSkill's calibration and self-knowledge badges)
      var b = L.profile().badges, now = Date.now(), S = summary;
      if (S.calibration.n >= 10 && Math.abs(S.calibration.overconfidence) <= 0.08) b.calibrated = b.calibrated || now;
      var rated = S.areas.filter(function (a) { return a.selfRating !== null; });
      if (rated.length >= 2 && E.mean(rated.map(function (a) { return Math.abs(a.gap); })) <= 1) b.honest_mirror = b.honest_mirror || now;
      if (S.areas.some(function (a) { return a.n >= 5 && a.accuracy >= 0.9; })) b.sharpshooter = b.sharpshooter || now;
      if (S.areas.some(function (a) { return a.score >= 8; })) b.summit = b.summit || now;
      L.checkBadges(); L.touch(true);
      var hist = U.store.get('checkResults', []).filter(function (r) { return r.check.id !== ck.id; });
      hist.push(result); U.store.set('checkResults', hist.slice(-10));
      return ctx.transport.checkFinish(result).then(function (srv) {
        result.server = srv || null; compact.verified = !!(srv && srv.verified);
        U.store.set('checkResults', U.store.get('checkResults', []).map(function (r) { return r.check.id === ck.id ? result : r; }));
        L.touch(true); return result;
      }, function (err) { result.serverError = err.message; return result; });
    },
    /**
     * The positioning test of the setup (and of the path's "Placement test" button): a short adaptive check
     * of vocabulary, grammar and listening (or sounds without a voice), no self-rating step and no
     * interstitials; the result places the learner on the path (PG.objectives.placementOpen).
     */
    startPositioning: function (ctx) {
      var co = ctx.course(), want = ['vocab', 'grammar', 'listening', 'phonetics'];
      var avail = areasFor(ctx).map(function (a) { return a.id; });
      var areas = want.filter(function (a) { return avail.indexOf(a) >= 0; }).slice(0, 3);
      var ck = { id: 'ck-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), schema: 'polyglotr/check@1', course: co.key, native: co.native, target: co.target,
        areas: areas, length: 'quick', perArea: E.LENGTHS.quick, placement: true, positioning: true, selfRatings: {}, selfLocked: true, responses: [], areaIdx: 0, current: null,
        xp: 0, streak: 0, bestStreak: 0, startedAt: Date.now(), ratedAt: Date.now(), seed: U.hashStr(co.key + Date.now()) };
      saveCk(ctx, ck); ctx.learner.save(true);
      ctx.transport.checkStart(ck).catch(function () { /* the answers are still saved in the profile */ });
      if (PG.usage) PG.usage.track('check_start', { length: ck.length, placement: !!ck.placement, areas: (ck.areas || []).length });
      ctx.go('check/quiz');
    },
    /** The unit to unlock on the path for a measured overall score. */
    placementUnit: function (content, score) {
      var lv = score >= 8 ? 'B2' : score >= 6 ? 'B1' : score >= 4 ? 'A2' : score >= 2.6 ? 'A1+' : null;
      if (!lv) return null;
      var first = function (level) { return content.units.filter(function (u) { return u.level === level; })[0]; };
      if (lv === 'A1+') { var a1 = content.units.filter(function (u) { return u.level === 'A1'; }); return a1[Math.floor(a1.length / 2)]; }
      return first(lv) || null;
    }
  };

  // ============================================================== RESULTS
  PG.views.checkResults = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, cd = L.course(), id = ctx.params[0];
    var full = results().filter(function (r) { return !id || r.check.id === id; }).pop();
    var compact = (cd.checks || []).filter(function (r) { return !id || r.id === id; }).pop();
    if (!full && !compact) return { el: h('div.pg-page.pg-empty', h('h1.pg-h1', t('check.noResults')), h('p.pg-lede', t('check.noResultsSub')),
      ctx.btn(t('check.start'), { kind: 'primary', size: 'lg', onClick: function () { ctx.go('check'); } })) };
    var S = full ? full.summary : null;
    var areas = S ? S.areas : compact.areas, overall = S ? S.overall.score : compact.overall, when = full ? full.check.finishedAt : compact.finishedAt;
    var gapMean = S ? S.overall.gapMean : compact.gapMean, calLabel = S ? S.calibration.label : compact.calibration;
    var verified = full && full.server ? full.server.verified : compact && compact.verified;
    var radar = areas.length >= 3 ? PG.fx.radar({
      axes: areas.map(function (a) { var s = c.skill[a.id]; return { label: ctx.ml(s.short), color: s.color }; }), size: 440, max: 10,
      series: [{ id: 'self', values: areas.map(function (a) { return a.selfRating === null || a.selfRating === undefined ? 0 : a.selfRating; }), color: '#8e8e93', dashed: true, fill: false },
        { id: 'meas', values: areas.map(function (a) { return a.score; }), color: '#6366f1' }]
    }) : null;
    var cards = areas.map(function (a, i) {
      var s = c.skill[a.id], ring = PG.fx.ring({ value: a.score * 10, size: 96, stroke: 9, color: s.color, color2: s.color2, label: ctx.fmtScore(a.score), sub: '/ 10', autoplay: false });
      var band = E.band(a.score);
      var range = h('div.pg-range',
        h('div.pg-range-track', [0, 2, 4, 6, 8, 10].map(function (n) { return h('i', { style: { left: (n * 10) + '%' } }); })),
        h('div.pg-range-band', { style: { left: (a.ciLow * 10) + '%', width: ((a.ciHigh - a.ciLow) * 10) + '%' } }),
        h('div.pg-range-dot', { style: { left: (a.score * 10) + '%' } }),
        a.selfRating !== null && a.selfRating !== undefined ? h('div.pg-range-self', { style: { left: (a.selfRating * 10) + '%' } }) : null,
        h('div.pg-range-labels.is-10', ['Pre-A1', 'A1', 'A2', 'B1', 'B2'].map(function (x) { return h('span', x); })));
      var fa = S ? S.areas[i] : null;
      var details = fa ? h('details.pg-details', h('summary', t('check.byTopic')), h('div.pg-cat-details',
        PG.fx.bars(fa.byTopic.map(function (x) { var tp = c.topic[x.key], u = c.unit[x.key]; return { label: tp ? ctx.ml(tp.title) : u ? ctx.ml(u.title) : x.key, value: x.mean, note: Math.round(x.mean * 100) + '% · ' + x.n, color: s.color }; })))) : null;
      var card = h('article.pg-cat-card.pg-reveal', { style: Object.assign(ctx.skillStyle(a.id), { transitionDelay: (i * 70) + 'ms' }) },
        h('div.pg-cat-card-head', h('span.pg-cat-card-icon', ctx.skillIcon(a.id)),
          h('div', h('h3', ctx.ml(s.label)), h('div.pg-cat-card-level', h('strong', t('band.' + band.key)), h('span', t('check.range', { s: ctx.fmtScore(a.score), a: ctx.fmtScore(a.ciLow), b: ctx.fmtScore(a.ciHigh) })))), ring),
        range,
        h('div.pg-cat-card-foot', ctx.gapChip(a.gap), h('span.pg-chip', t('check.nAnswers', { n: a.n })), h('span.pg-chip', Math.round((a.accuracy || 0) * 100) + '%')),
        h('p.pg-cat-card-desc', ctx.ml((c.descriptors[a.id] || [])[band.n - 1])), details);
      card.pgOnReveal = function () { ring.pgPlay(120); };
      return card;
    });
    var cal = S ? S.calibration : null;
    var calCard = h('div.pg-card.pg-cal.pg-reveal', h('div.pg-eyebrow', t('check.calibration')), h('h3.pg-h3', t('cal.' + calLabel)),
      h('p.pg-muted', cal && cal.n ? t('cal.body', { c: Math.round(cal.meanConfidence * 100), s: Math.round(cal.meanScore * 100) }) + ' ' + t('cal.tip.' + calLabel) : t('cal.tip.' + calLabel)),
      cal ? PG.fx.bars(['low', 'mid', 'high'].map(function (k, i) { var b = cal.buckets[k]; return { label: t('stake.' + k), value: b.n ? b.accuracy : null, note: b.n ? Math.round(b.accuracy * 100) + '% · ' + b.n : '–', color: ['#94a3b8', '#60a5fa', '#6366f1'][i] }; })) : null);
    // focus next: weakest topics -> practice
    var weak = [];
    areas.forEach(function (a) { (a.weak || (S ? (S.areas.filter(function (x) { return x.id === a.id; })[0].byTopic.filter(function (x) { return x.mean < 0.75; }).slice(0, 3).map(function (x) { return x.key; })) : [])).forEach(function (k) { weak.push({ area: a.id, key: k }); }); });
    var focus = h('div.pg-card.pg-focus.pg-reveal', h('div.pg-eyebrow', t('check.focus')), h('h3.pg-h3', weak.length ? t('check.focusTitle') : t('check.noWeak')),
      h('div.pg-focus-list', weak.slice(0, 6).map(function (w) {
        var tp = c.topic[w.key], u = c.unit[w.key];
        return h('button.pg-focus-row', { type: 'button', style: ctx.skillStyle(w.area), onclick: function () { if (tp) ctx.go('lesson/' + tp.unit + ':' + ({ grammar: 'grammar', phonetics: 'sounds', writing: 'writing' }[tp.kind])); else ctx.go('practice/' + ({ vocab: 'smart', listening: 'listening', idioms: 'idioms', writing: 'writing', grammar: 'grammar', phonetics: 'sounds' }[w.area])); } },
          h('span.pg-focus-dot'), h('div', h('strong', tp ? ctx.ml(tp.title) : u ? ctx.ml(u.title) : w.key), h('small', ctx.ml(c.skill[w.area].label))), U.svg(PG.icons.arrow));
      })));
    // placement on the path
    // placement: the level the score suggests, and the unit of the learner's own path (general or objectives) it opens
    var lvl = PG.objectives.levelFor(overall), ps0 = PG.pathState(c, ctx.course(), cd);
    var fr = PG.objectives.placementOpen(c, ps0.ids, lvl).frontier, pu = fr ? c.unit[fr] : null;
    var isPos = !!(compact && compact.positioning), applied = cd.placement && cd.placement.checkId === (compact && compact.id);
    var frLocked = pu && ps0.units.some(function (u) { return u.unit.id === fr && u.status === 'locked'; });
    var place = isPos ? h('div.pg-card.pg-place.is-positioning.pg-reveal', { style: pu ? ctx.unitStyle(pu) : null }, U.svg(PG.icons.compass),
        h('div', h('strong', lvl ? t('check.posTitle', { level: lvl === 'A1+' ? 'A1' : lvl }) : t('check.posStart')),
          h('small', pu && lvl ? t('check.posBody', { unit: ctx.ml(pu.title) }) : t('check.posStartBody'))),
        ctx.btn(t('check.posGo'), { kind: 'primary', icon: 'arrow', iconRight: true, onClick: function () { ctx.go('path'); } }),
        applied && lvl ? ctx.btn(t('check.posUndo'), { kind: 'ghost', size: 'sm', onClick: function () { L.setPlacement('start', compact.id); PG.ui.toast(t('check.posUndone')); ctx.go('path'); } }) : null)
      : pu && frLocked ? h('div.pg-card.pg-place.pg-reveal', { style: ctx.unitStyle(pu) }, U.svg(PG.icons.path),
        h('div', h('strong', t('check.placeTitle', { unit: ctx.ml(pu.title), level: pu.level })), h('small', t('check.placeBody'))),
        ctx.btn(t('check.placeGo'), { kind: 'primary', icon: 'arrow', iconRight: true, onClick: function () { L.setPlacement(lvl, compact && compact.id); PG.ui.toast(t('check.placed'), 'good'); ctx.go('path'); } })) : null;
    var pdfBtn = ctx.btn(t('report.pdf'), { kind: 'primary', size: 'lg', icon: 'download', onClick: function () {
      pdfBtn.disabled = true; pdfBtn.classList.add('is-loading');
      PG.reports.check(full || { check: { id: compact.id, finishedAt: compact.finishedAt, course: compact.course, length: compact.length }, summary: null, compact: compact }, c, L.profile())
        .then(function (blob) { U.download('PolyglotR_check_' + U.slug(L.profile().name) + '_' + new Date(when).toISOString().slice(0, 10) + '.pdf', blob); PG.ui.toast(t('report.done'), 'good'); })
        .catch(function (e) { console.error(e); PG.ui.toast(t('report.failed', { x: e.message }), 'bad'); })
        .then(function () { pdfBtn.disabled = false; pdfBtn.classList.remove('is-loading'); });
    } });
    var status = h('div.pg-save-status', verified ? h('span.pg-chip.is-good', U.svg(PG.icons.lock), t('check.verified')) : full && full.serverError ? h('span.pg-chip.is-bad', t('check.serverFail', { x: full.serverError })) : h('span.pg-chip', t(ctx.transport.persistent ? 'check.savedServer' : 'check.savedDevice')));
    var co = ctx.course();
    var el = h('div.pg-page.pg-results',
      h('header.pg-results-hero',
        h('div.pg-eyebrow.pg-reveal', t('check.resultsEyebrow', { d: U.fmtDate(when) }), ' · ', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)),
        h('h1.pg-display.is-small.pg-reveal', L.profile().name),
        h('div.pg-results-overall.pg-reveal',
          h('div', h('small', t('check.overall')), h('strong.pg-grad', ctx.fmtScore(overall)), h('span', t('check.outOf10') + ' · ' + ctx.bandName(overall))),
          h('div', h('small', t('check.selfVs')), h('strong', gapMean === null || gapMean === undefined ? '–' : (gapMean > 0 ? '+' : '') + PG.i18n.num(gapMean, 1)), h('span', gapMean >= 1 ? t('check.overrated') : gapMean <= -1 ? t('check.underrated') : t('check.wellJudged'))),
          h('div', h('small', t('check.calibration')), h('strong.is-sm', t('cal.' + calLabel)), h('span', cal && cal.n ? t('check.rated', { n: cal.n }) : '')),
          h('div', h('small', 'XP'), h('strong', '+' + PG.i18n.num(S ? S.xp : compact.xp || 0)), h('span', S ? t('check.bestStreak', { n: S.bestStreak }) : ''))),
        h('div.pg-cta.is-center.pg-reveal', pdfBtn,
          full ? ctx.btn(t('check.export'), { kind: 'ghost', icon: 'upload', onClick: function () { U.download('polyglotr_check_' + U.slug(L.profile().name) + '_' + new Date(when).toISOString().slice(0, 10) + '.json', JSON.stringify(full, null, 2), 'application/json'); } }) : null,
          ctx.btn(t('check.retake'), { kind: 'ghost', icon: 'redo', onClick: function () { ctx.go('check'); } })),
        status),
      place,
      radar ? h('section.pg-card.pg-radar-card.pg-reveal', h('div.pg-radar-wrap', radar),
        h('div.pg-radar-side', h('div.pg-eyebrow', t('check.reality')), h('h3.pg-h3', t('check.realityTitle')), h('p.pg-muted', t('check.realityBody')),
          h('div.pg-legend', h('span.is-self', t('check.selfRating')), h('span.is-meas', t('check.measured'))))) : null,
      h('h2.pg-h2.is-left.pg-reveal', t('check.bySkill')),
      h('div.pg-cat-grid', cards),
      h('div.pg-two', calCard, focus),
      h('p.pg-muted.is-small.pg-reveal.pg-disclaimer', t('check.disclaimer')));
    var played = false;
    return { el: el, mount: function () {
      if (radar) setTimeout(function () { radar.pgPlay(); }, 400);
      if (!played && Date.now() - when < 60000) { played = true; setTimeout(function () { PG.fx.confetti({ count: 200 }); PG.fx.sound.play('levelup'); }, 700); }
    } };
  };
})();

/* ==========================================================================
   71-class.js: class dashboard for teachers (QuantSkill's team view, adapted).
   Learners come from the Shiny server (admin code), from this device, or from
   progress files learners exported. Nothing leaves the browser.
   ========================================================================== */
PG.views['class'] = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, today = U.dayKey();
  var profiles = {}, filter = 'all', body = h('div.pg-class-body');
  var areas = c.skills.filter(function (s) { return s.check; });

  function add(list, source) {
    var n = 0;
    list.forEach(function (p) { if (p && p.key) { profiles[p.key] = profiles[p.key] ? E.mergeProfile(profiles[p.key], p) : p; n++; } });
    if (n) PG.ui.toast(t('class.added', { n: n, src: source }), 'good');
    paint();
  }
  function rows() {
    var out = [];
    Object.keys(profiles).forEach(function (k) {
      var p = profiles[k], days = p.days || {}, xp7 = 0, spark = [];
      for (var i = 13; i >= 0; i--) { var d = E.addDays(today, -i), v = (days[d] || {}).xp || 0; spark.push(v); if (i < 7) xp7 += v; }
      var act = Object.keys(days).filter(function (d) { return days[d].xp > 0; }).sort();
      Object.keys(p.courses || {}).forEach(function (ck) {
        if (filter !== 'all' && filter !== ck) return;
        var x = p.courses[ck], n = 0, ok = 0;
        Object.keys(x.skills || {}).forEach(function (s) { n += x.skills[s].n || 0; ok += x.skills[s].ok || 0; });
        var lc = (x.checks || [])[(x.checks || []).length - 1];
        out.push({ name: p.name, key: k, course: ck, xp: p.xp || 0, xp7: xp7, spark: spark, streak: E.streak(days, today), last: act[act.length - 1] || '',
          words: Object.keys(x.cards || {}).filter(function (id) { return id.charAt(0) === 'w' && x.cards[id].reps > 0; }).length,
          lessons: Object.keys(x.lessons || {}).filter(function (id) { return x.lessons[id].done; }).length,
          units: Object.keys(x.lessons || {}).filter(function (id) { return /:review$/.test(id) && x.lessons[id].best >= E.PASS; }).length,
          acc: n ? ok / n : null, answers: n, check: lc || null, checks: (x.checks || []).length,
          objectives: (x.objectives || []).filter(function (id) { return c.objective[id]; }), placement: x.placement && x.placement.level !== 'start' ? x.placement.level : '' });
      });
    });
    return out.sort(function (a, b) { return b.xp7 - a.xp7 || b.xp - a.xp; });
  }
  function paint() {
    U.clear(body);
    var R = rows();
    if (!R.length) { body.appendChild(h('div.pg-empty-state', U.svg(PG.icons.users), h('h3', t('class.emptyTitle')), h('p', t('class.emptyBody')))); return; }
    var courses = {}; Object.keys(profiles).forEach(function (k) { Object.keys(profiles[k].courses || {}).forEach(function (ck) { courses[ck] = 1; }); });
    var sel = h('select.pg-input.is-sm', { 'aria-label': t('class.course'), onchange: function (e) { filter = e.target.value; paint(); } },
      h('option', { value: 'all' }, t('class.allCourses')), Object.keys(courses).sort().map(function (ck) { var pr = ck.split('>'); return h('option', { value: ck, selected: filter === ck || null }, c.langName(pr[0]) + ' → ' + c.langName(pr[1])); }));
    var people = {}; R.forEach(function (r) { people[r.key] = r; });            // a learner with two courses has two rows
    var active = Object.keys(people).filter(function (k) { var r = people[k]; return r.last && E.daysBetween(r.last, today) < 7; }).length;
    var xp7 = Object.keys(people).reduce(function (a, k) { return a + people[k].xp7; }, 0);
    body.appendChild(h('div.pg-team-toolbar', sel, h('span.pg-muted', t('class.count', { n: Object.keys(profiles).length })),
      h('span.pg-spacer'), ctx.btn(t('class.csv'), { kind: 'ghost', icon: 'download', onClick: function () { csv(R); } }),
      ctx.transport.persistent && state.admin ? ctx.btn(t('class.archive'), { kind: 'ghost', icon: 'download', onClick: function () { ctx.transport.downloadArchive().catch(function (e) { PG.ui.toast(e.message, 'bad'); }); } }) : null));
    body.appendChild(h('div.pg-kpis', [
      [String(Object.keys(profiles).length), t('class.learners')], [String(active), t('class.active7')],
      [PG.i18n.num(xp7), t('class.xp7')],
      [PG.i18n.num(R.reduce(function (a, r) { return a + r.words; }, 0)), t('class.words')],
      [String(R.reduce(function (a, r) { return a + r.checks; }, 0)), t('class.checks')]
    ].map(function (k) { return h('div.pg-kpi', h('strong', k[0]), h('span', k[1])); })));
    var table = h('table.pg-heat.pg-class-table', h('thead', h('tr', h('th', t('class.learner')), h('th', t('class.courseCol')), h('th', t('class.week')), h('th', t('class.streak')),
      h('th', t('class.wordsCol')), h('th', t('class.unitsCol')), h('th', t('class.acc')), areas.map(function (a) { return h('th', { style: { color: a.color } }, ctx.ml(a.short)); }), h('th', t('class.lastActive')))),
      h('tbody', R.map(function (r) {
        var pr = r.course.split('>');
        return h('tr',
          h('th', h('strong', r.name), h('small', t('class.total', { n: PG.i18n.num(r.xp) }))),
          h('td.pg-class-course', ctx.langTile(pr[0], 'is-xs'), ' → ', ctx.langTile(pr[1], 'is-xs'),
            r.objectives.length ? h('div.pg-class-objs', r.objectives.map(function (id) { return ctx.objIcon(c.objective[id], 'is-xs'); })) : null),
          h('td', h('div.pg-week-cell', h('strong', String(r.xp7)), PG.fx.sparkline(r.spark))),
          h('td', U.svg(PG.icons.flame), ' ', String(r.streak)),
          h('td', String(r.words)), h('td', r.units + ' · ' + r.lessons), h('td', r.acc === null ? '–' : Math.round(r.acc * 100) + '%'),
          areas.map(function (a) {
            var v = r.check && r.check.areas.filter(function (x) { return x.id === a.id; })[0];
            if (!v) return h('td.is-na', '–');
            return h('td', { style: { background: 'rgba(' + U.hexToRgb(a.color).join(',') + ',' + (0.12 + 0.7 * v.score / 10).toFixed(2) + ')' }, title: ctx.ml(a.label) + ': ' + v.score + ' · ' + ctx.bandName(v.score) },
              h('strong', ctx.fmtScore(v.score)), h('small', ctx.bandName(v.score)));
          }),
          h('td', r.last ? U.fmtDate(r.last + 'T12:00:00') : '–'));
      })));
    body.appendChild(h('div.pg-card.pg-heat-card', h('div.pg-heat-scroll', table)));
  }
  function csv(R) {
    var head = ['name', 'course', 'xp_total', 'xp_7d', 'streak', 'last_active', 'words_learned', 'units_done', 'lessons_done', 'practice_answers', 'practice_accuracy', 'checks', 'last_check_overall', 'objectives', 'placement']
      .concat(areas.map(function (a) { return 'check_' + a.id; }));
    var q = function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [head.join(',')].concat(R.map(function (r) {
      return [r.name, r.course, r.xp, r.xp7, r.streak, r.last, r.words, r.units, r.lessons, r.answers, r.acc === null ? '' : Math.round(r.acc * 1000) / 1000, r.checks, r.check ? r.check.overall : '', r.objectives.join(' '), r.placement]
        .concat(areas.map(function (a) { var v = r.check && r.check.areas.filter(function (x) { return x.id === a.id; })[0]; return v ? v.score : ''; })).map(q).join(',');
    }));
    U.download('polyglotr_class_' + today + '.csv', lines.join('\n'), 'text/csv');
  }
  // ------------------------------------------------------------------ sources
  var state = { admin: false };
  var fileIn = h('input', { type: 'file', accept: '.json,application/json', multiple: true, style: { display: 'none' } });
  function readFiles(files) {
    Promise.all(Array.prototype.map.call(files, function (f) { return U.readFile(f).then(function (txt) { try { var j = JSON.parse(txt); return j.profile || (j.key && j.courses ? j : null); } catch (e) { return null; } }); }))
      .then(function (ps) { add(ps.filter(Boolean), t('class.files')); });
  }
  fileIn.addEventListener('change', function () { readFiles(fileIn.files); fileIn.value = ''; });
  var drop = h('button.pg-drop.pg-reveal', { type: 'button', onclick: function () { fileIn.click(); } }, U.svg(PG.icons.upload), h('strong', t('class.drop')), h('span', t('class.dropHint')));
  drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('is-over'); });
  drop.addEventListener('dragleave', function () { drop.classList.remove('is-over'); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('is-over'); readFiles(e.dataTransfer.files); });
  var code = h('input.pg-input', { type: 'password', placeholder: t('class.code'), autocomplete: 'off' });
  var serverBox = ctx.transport.persistent ? h('div.pg-card.pg-server-load.pg-reveal', h('div', h('strong', t('class.server')), h('span.pg-muted', t('class.serverHint'))), code,
    ctx.btn(t('class.load'), { kind: 'primary', icon: 'lock', onClick: function () {
      ctx.transport.classData(code.value).then(function (d) { state.admin = true; add(d.profiles || [], t('class.fromServer')); }, function (e) { PG.ui.toast(e.message, 'bad'); });
    } })) : null;
  var local = ctx.transport.list();
  var localBtn = local.length ? h('button.pg-card.pg-local-load.pg-reveal', { type: 'button', onclick: function () { add(local, t('class.device')); } },
    U.svg(PG.icons.users), h('div', h('strong', t('class.fromDevice')), h('span.pg-muted', t('class.fromDeviceN', { n: local.length })))) : null;
  paint();
  var el = h('div.pg-page.pg-teampage',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('nav.class')), h('h1.pg-h1.pg-reveal', t('class.h1')), h('p.pg-lede.pg-reveal', t('class.lede'))),
    h('div.pg-team-sources', drop, serverBox, localBtn), fileIn, body);
  return { el: el };
};

/* ==========================================================================
   72-settings.js: settings (languages, goal, audio, lesson options, data) and
   the About page (how PolyglotR teaches and measures).
   ========================================================================== */
PG.views.settings = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, p = L.profile(), st = L.settings(), co = ctx.course();
  function changed(msg) { L.touch(); PG.ui.toast(msg || t('settings.saved'), 'good', 1600); }
  function row(label, hint, control) { return h('div.pg-setting', h('div', h('strong', label), hint ? h('small', hint) : null), control); }
  function toggle(key, def, after) {
    var on = st[key] === undefined ? def : !!st[key];
    var b = h('button.pg-switch' + (on ? '.is-on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: function () {
      on = !on; st[key] = on; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); if (after) after(on); changed(); } }, h('i'));
    return b;
  }
  function seg(values, cur, labels, onPick) {
    var s = h('div.pg-seg.is-small', values.map(function (v, i) {
      return h('button' + (v === cur ? '.is-on' : ''), { type: 'button', onclick: function () { U.$$('button', s).forEach(function (b, k) { b.classList.toggle('is-on', values[k] === v); }); onPick(v); } }, labels[i]);
    }));
    return s;
  }
  var langSel = function (val, list, onPick) {
    return h('select.pg-input.is-sm', { onchange: function (e) { onPick(e.target.value); } }, list.map(function (l) { return h('option', { value: l, selected: l === val || null }, c.langName(l, l === val ? null : null)); }));
  };
  var voices = PG.speech.voicesFor(co.target);
  var voiceSel = h('select.pg-input.is-sm', { disabled: !voices.length || null, onchange: function (e) { st.voices = st.voices || {}; st.voices[co.target] = e.target.value; PG.speech.configure({ voices: st.voices }); PG.speech.speak(c.word.hello.t[co.target], co.target, { explicit: true }); changed(); } },
    voices.length ? voices.map(function (v) { return h('option', { value: v.voiceURI, selected: (st.voices || {})[co.target] === v.voiceURI || null }, v.name + ' (' + v.lang + ')'); }) : h('option', t('settings.noVoices')));
  // how natural the device voice is, and how to get a better one
  var tier = PG.speech.voiceTier(PG.speech.voiceFor(co.target));
  var tierInfo = h('div.pg-voice-tier',
    h('span.pg-chip.is-mini.is-tier-' + tier, t('voice.tier.' + tier)),
    h('details.pg-voice-help', h('summary', t('voice.help')), h('ul', ['mac', 'ios', 'win', 'android', 'edge'].map(function (k) { return h('li', t('voice.help.' + k)); }))));
  // the natural (neural) voice service
  var nv = PG.speech.natural, nc = nv.conf(), sv = nv.server();
  var nvBox = (function () {
    if (sv && sv.length) {
      var on = !nc.off;
      var b = h('button.pg-switch' + (on ? '.is-on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': t('voice.natural'), onclick: function () {
        on = !on; var c2 = nv.conf(); c2.off = !on; U.store.set('naturalVoice', c2); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on));
        PG.speech.speak(c.word.hello.t[co.target], co.target, { explicit: true }); changed(); } }, h('i'));
      return h('div.pg-natural-box', b, h('small.pg-muted', t('voice.serverLangs', { langs: sv.map(function (l) { return c.langName(l); }).join(', ') })));
    }
    var url = h('input.pg-input.is-sm.pg-natural-url', { type: 'url', value: nc.url || '', placeholder: 'http://localhost:8880/v1', 'aria-label': t('voice.url') });
    var key = h('input.pg-input.is-sm', { type: 'password', value: nc.key || '', autocomplete: 'off', placeholder: t('voice.keyOptional'), 'aria-label': t('voice.key') });
    var onBox = h('input', { type: 'checkbox', checked: nc.on || null, 'aria-label': t('voice.use') });
    var msg = h('small.pg-muted.pg-natural-msg', { role: 'status' });
    var save = function () { U.store.set('naturalVoice', Object.assign(nv.conf(), { url: url.value.trim(), key: key.value.trim(), on: onBox.checked, off: false })); nv.reset(); };
    return h('div.pg-natural-box',
      h('div.pg-media-row', url, key),
      h('label.pg-media-check', onBox, h('span', t('voice.use'))),
      h('div.pg-cta', ctx.btn(t('voice.test'), { kind: 'ghost', size: 'sm', icon: 'sound', onClick: function () {
        save(); msg.textContent = t('voice.testing');
        nv.test(nv.conf()).then(function (n) { msg.textContent = t('voice.testOk', { kb: Math.max(1, Math.round(n / 1024)) }); PG.speech.speak(c.word.hello.t[co.target], co.target, { explicit: true }); },
          function (e) { msg.textContent = t('voice.testFail', { msg: e.message }); });
      } }), ctx.btn(t('media.saveKeys'), { kind: 'ghost', size: 'sm', icon: 'check', onClick: function () { save(); changed(); } })), msg);
  })();
  var speedSeg = seg(PG.speech.SPEEDS, PG.speech.speedFor(co.target), PG.speech.SPEEDS.map(function (v) { return v + '×'; }), function (v) {
    st.speed = Object.assign({}, st.speed || {}); st.speed[co.target] = v; PG.speech.setSpeed(co.target, v);
    PG.speech.speak(c.word.thanks.t[co.target], co.target, { explicit: true }); changed(); });
  var fxToggle = (function () {
    var on = PG.fx.sound.on();
    var b = h('button.pg-switch' + (on ? '.is-on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: function () {
      on = PG.fx.sound.set(!on); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); changed(); } }, h('i'));
    return b;
  })();
  var muteToggle = (function () {
    var on = PG.speech.isMuted();
    var b = h('button.pg-switch' + (on ? '.is-on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: function () {
      on = PG.speech.setMuted(!on); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); PG.app.paintNav(); changed(); } }, h('i'));
    return b;
  })();
  var importIn = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: function () {
    var f = importIn.files[0]; if (!f) return;
    U.readFile(f).then(function (txt) {
      var j = JSON.parse(txt), q = j.profile || j;
      if (!q || !q.courses) throw new Error(t('settings.importBad'));
      var merged = E.mergeProfile(p, Object.assign({}, q, { key: p.key, name: p.name }));
      Object.keys(merged).forEach(function (k) { p[k] = merged[k]; });
      L.touch(true); PG.ui.toast(t('settings.imported'), 'good'); ctx.rerender();
    }).catch(function (e) { PG.ui.toast(e.message || t('settings.importBad'), 'bad'); });
    importIn.value = '';
  } });
  // ------------------------------------------------------------ you and your goals
  var cd = L.course(), info = L.info(), plan = cd.plan || {}, objs = L.objectives().map(function (id) { return c.objective[id]; }).filter(Boolean);
  var about = h('section.pg-card.pg-about-you.pg-reveal', h('h3.pg-h3', t('settings.you')),
    row(t('settings.youName'), t('settings.youSince', { d: U.fmtDate(p.createdAt) }), h('strong', p.name)),
    row(t('settings.youObjectives', { lang: c.langName(co.target) }), objs.length ? objs.map(function (o) { return ctx.ml(o.goal); }).join(' ') : t('setup.generalBody'),
      h('div.pg-cta.is-tight', objs.map(function (o) { return h('span.pg-chip.pg-obj-chip', { style: ctx.objStyle(o) }, U.svg(PG.icons[o.icon] || PG.icons.target), ctx.ml(o.title)); }),
        ctx.btn(t('settings.change'), { kind: 'ghost', size: 'sm', icon: 'target', onClick: function () { ctx.go('setup/course'); } }))),
    row(t('settings.youLevel'), plan.deadline ? t('settings.youDeadline', { d: U.fmtDate(plan.deadline + 'T12:00:00') }) : t('settings.youNoDeadline'),
      h('span.pg-chip', t('setup.level' + (plan.level || 0)))),
    row(t('settings.youPlacement'), t('settings.youPlacementHint'),
      h('div.pg-cta.is-tight', cd.placement && cd.placement.level && cd.placement.level !== 'start' ? h('span.pg-chip.is-info', cd.placement.level === 'A1+' ? 'A1' : cd.placement.level) : h('span.pg-chip', t('settings.youNotPlaced')),
        ctx.btn(t('path.placement'), { kind: 'ghost', size: 'sm', icon: 'compass', onClick: function () { PG.check.startPositioning(ctx); } }))));

  // ------------------------------------------------------------------ performance
  var perfBody = h('div.pg-perf');
  function paintPerf() {
    var r = PG.perf.report(), log = U.store.get('perfLog', []);
    var kv = function (k, v) { return h('div.pg-kv', h('span', k), h('strong', v === null || v === undefined ? '–' : String(v))); };
    U.clear(perfBody).appendChild(h('div.pg-perf-grid',
      h('div', kv(t('perf.firstView'), r.boot.firstView !== null ? r.boot.firstView + ' ms' : null), kv(t('perf.boot'), r.boot.contentToFirstView !== null ? r.boot.contentToFirstView + ' ms' : null),
        kv(t('perf.views'), r.views.medianMs !== null ? t('perf.viewsVal', { m: r.views.medianMs, x: r.views.maxMs }) : null), kv(t('perf.longTasks'), t('perf.longTasksVal', { n: r.longTasks.n, ms: r.longTasks.totalMs }))),
      h('div', kv(t('perf.fps'), r.fps.idle !== null ? r.fps.idle + ' fps' : null), kv(t('perf.fpsViews'), r.fps.medianAfterViews !== null ? r.fps.medianAfterViews + ' fps' : null),
        kv(t('perf.effects'), t('perf.mode.' + r.effects) + ' · ' + r.effectsReason), kv(t('perf.device'), r.device.browser + (r.device.cores ? ' · ' + r.device.cores + ' ' + t('perf.cores') : '')))),
      log.length > 1 ? h('div.pg-perf-trend', h('small', t('perf.trend', { n: log.length })), PG.fx.sparkline(log.map(function (x) { return x.fps || 0; }), { width: 160, height: 28 })) : null);
  }
  paintPerf();
  var perf = h('section.pg-card.pg-reveal', h('h3.pg-h3', t('perf.title')), h('p.pg-muted', t('perf.lede')),
    row(t('perf.effectsLabel'), t('perf.effectsHint'), seg(['auto', 'full', 'lite'], PG.perf.pref(), [t('perf.mode.auto'), t('perf.mode.full'), t('perf.mode.lite')], function (v) { PG.perf.setEffects(v); paintPerf(); changed(t('perf.applied')); })),
    perfBody,
    h('div.pg-cta',
      ctx.btn(t('perf.measure'), { kind: 'ghost', icon: 'timer', onClick: function () {
        PG.fx.confetti({ count: 140 });
        PG.perf.sample('measure', 2500).then(function (x) { paintPerf(); if (x) PG.ui.toast(t('perf.measured', { n: x.fps }), 'good'); });
      } }),
      ctx.btn(t('perf.download'), { kind: 'ghost', icon: 'download', onClick: function () {
        U.download('polyglotr_performance_' + U.dayKey() + '.json', JSON.stringify({ schema: 'polyglotr/perf@1', at: new Date().toISOString(), report: PG.perf.report(), history: U.store.get('perfLog', []) }, null, 2), 'application/json'); } })));

  // -------------------------------------------------------------- your usage (this device's usage log)
  var usageBody = h('div.pg-usage');
  function paintUsage() {
    var sm = PG.usage.summary(null, null), VIEW = { home: 'usage.home', landing: 'usage.home', setup: 'usage.setup', path: 'nav.path', vocab: 'nav.vocab', cards: 'nav.cards', practice: 'nav.practice', speak: 'nav.speak', progress: 'nav.progress',
      player: 'usage.lessons', settings: 'nav.settings', checkSetup: 'nav.check', checkPredict: 'nav.check', checkQuiz: 'nav.check', checkResults: 'nav.check', class: 'nav.class', about: 'nav.about' };
    var vs = Object.keys(sm.views).map(function (k) { return { k: k, ms: sm.views[k].ms }; }).sort(function (a, b) { return b.ms - a.ms; }).slice(0, 6), maxMs = vs.length ? vs[0].ms : 1;
    var lk = Object.keys(sm.lessons).sort(function (a, b) { return sm.lessons[b].started - sm.lessons[a].started; }).slice(0, 6);
    U.clear(usageBody).appendChild(h('div.pg-usage-grid',
      h('div', h('div.pg-kv', h('span', t('usage.sessions')), h('strong', String(sm.sessions))), h('div.pg-kv', h('span', t('usage.days')), h('strong', String(sm.days))),
        h('div.pg-kv', h('span', t('usage.minutes')), h('strong', String(sm.minutes))), h('div.pg-kv', h('span', t('usage.events')), h('strong', String(sm.events)))),
      h('div', h('small.pg-eyebrow', t('usage.timePerView')), vs.length ? PG.fx.bars(vs.map(function (v) {
        return { label: VIEW[v.k] ? t(VIEW[v.k]) : v.k, value: v.ms / maxMs, note: Math.max(1, Math.round(v.ms / 60000)) + ' min', color: '#6366f1' }; })) : h('p.pg-muted.is-small', t('usage.none'))),
      h('div', h('small.pg-eyebrow', t('usage.lessons')), lk.length ? PG.fx.bars(lk.map(function (k) {
        var l = sm.lessons[k], nm = k.indexOf('practice:') === 0 ? t('practice.' + k.slice(9) + '.title') : t('lesson.' + (k === 'words' ? 'words1' : k));
        return { label: nm, value: l.started ? l.finished / l.started : 0, note: t('usage.finished', { a: l.finished, b: l.started }), color: '#10b981' }; })) : h('p.pg-muted.is-small', t('usage.none')))));
  }
  var usageCard = h('section.pg-card.pg-reveal', h('h3.pg-h3', t('usage.title')), h('p.pg-muted', ctx.transport.persistent ? t('usage.ledeServer') : t('usage.ledeDevice')),
    row(t('settings.usage'), t('settings.usageHint'), toggle('usage', true, function (on) { if (PG.usage) PG.usage.track('usage_toggle', { on: on }); })),
    usageBody,
    h('div.pg-cta',
      ctx.btn(t('usage.download'), { kind: 'ghost', icon: 'download', onClick: function () {
        U.download('polyglotr_usage_' + U.dayKey() + '.json', JSON.stringify({ schema: 'polyglotr/usage@1', at: new Date().toISOString(), summary: PG.usage.summary(), events: PG.usage.log() }, null, 1), 'application/json'); } }),
      ctx.btn(t('usage.clear'), { kind: 'ghost', icon: 'trash', onClick: function () { PG.usage.clear(); paintUsage(); changed(t('usage.cleared')); } })));
  paintUsage();

  var el = h('div.pg-page.pg-settings',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', p.name), h('h1.pg-h1.pg-reveal', t('settings.h1'))),
    about,
    h('section.pg-card.pg-reveal', h('h3.pg-h3', t('settings.languages')),
      row(t('settings.native'), t('settings.nativeHint'), langSel(st.native, c.enabled, function (l) { L.setCourse(l, null); if (L.needsSetup()) ctx.go('setup/course'); else ctx.rerender(); })),
      row(t('settings.target'), t('settings.targetHint'), langSel(st.target, c.enabled.filter(function (l) { return l !== st.native; }), function (l) { L.setCourse(null, l); if (L.needsSetup()) ctx.go('setup/course'); else ctx.rerender(); })),
      row(t('settings.uiLang'), t('settings.uiLangHint'), h('select.pg-input.is-sm.pg-uilang-select', { 'aria-label': t('settings.uiLang'), onchange: function (e) { PG.app.setUiLang(e.target.value || null); } },
        h('option', { value: '', selected: !st.uiLang || null }, t('settings.uiLangSame', { lang: c.lang[st.native] ? c.lang[st.native].endonym : st.native })),
        PG.i18n.available().map(function (l) { return h('option', { value: l, selected: st.uiLang === l || null }, (c.lang[l] || { endonym: l }).endonym); }))),
      row(t('settings.roman'), t('settings.romanHint'), toggle('romanFront', true)),
      row(t('settings.scriptSize'), t('settings.scriptSizeHint'), seg([1, 1.15, 1.3], st.scriptSize || 1, [t('settings.size1'), t('settings.size2'), t('settings.size3')], function (v) {
        st.scriptSize = v; PG.app.applyScriptSize(v); changed(); })),
      row(t('settings.theme'), t('settings.themeHint'), h('div.pg-theme-seg', seg(['auto', 'light', 'dark'], U.store.get('theme', 'auto'), [t('settings.themeAuto'), t('nav.themeLight'), t('nav.themeDark')], function (v) {
        PG.app.setTheme(v); PG.ui.toast(t('settings.saved'), 'good', 1600); })))),
    h('section.pg-card.pg-reveal', h('h3.pg-h3', t('settings.goals')),
      row(t('settings.goal'), t('settings.goalHint'), seg(E.GOALS, st.goal || 20, E.GOALS.map(function (g, i) { return t('goal.name' + i) + ' · ' + g; }), function (v) { st.goal = v; changed(); })),
      row(t('settings.newPerDay'), t('settings.newPerDayHint'), seg([5, 10, 15, 20, 30], st.newPerDay || 10, ['5', '10', '15', '20', '30'], function (v) { st.newPerDay = v; changed(); })),
      row(t('settings.leaderboard'), t('settings.leaderboardHint'), toggle('leaderboard', true))),
    h('section.pg-card.pg-reveal', h('h3.pg-h3', t('settings.audio')),
      row(t('settings.voice', { lang: c.langName(co.target) }), voices.length ? t('settings.voiceHint') : t('speak.installVoice'), h('div.pg-voice-cell', voiceSel, tierInfo)),
      row(t('voice.natural'), t(sv && sv.length ? 'voice.naturalServer' : 'voice.naturalHint'), nvBox),
      row(t('settings.speed', { lang: c.langName(co.target) }), t('settings.speedHint'), speedSeg),
      row(t('settings.fx'), t('settings.fxHint'), fxToggle),
      row(t('settings.muted'), t('settings.mutedHint'), muteToggle),
      row(t('settings.autoplay'), t('settings.autoplayHint'), toggle('autoplay', true)),
      row(t('settings.speakLessons'), PG.speech.canListen() ? t('settings.speakLessonsHint') : t('speak.srNo'), toggle('speakInLessons', true)),
      row(t('settings.immersion'), t('settings.immersionHint'), toggle('immersion', false))),
    h('section.pg-card.pg-reveal.pg-settings-content', h('h3.pg-h3', t('edit.h1')),
      h('p.pg-muted', t('edit.settingsLede', { n: L.edits().length })),
      h('div.pg-cta', ctx.btn(t('edit.open'), { kind: 'ghost', icon: 'pen', onClick: function () { ctx.go('edit'); } }))),
    h('section.pg-card.pg-reveal', h('h3.pg-h3', t('settings.data')),
      row(t('settings.install'), PG.pwa.standalone() ? t('settings.installed') : PG.pwa.canInstall() ? t('settings.installHint') : PG.pwa.ios() ? t('settings.installIos') : t('settings.installHow'),
        PG.pwa.standalone() ? h('span.pg-chip.is-good', U.svg(PG.icons.check), t('settings.installed').split(':')[0])
          : ctx.btn(t('settings.installGo'), { kind: 'ghost', size: 'sm', icon: 'download', disabled: !PG.pwa.canInstall(), onClick: function () { PG.pwa.install().then(function () { ctx.rerender(); }); } })),
      h('p.pg-muted', ctx.transport.persistent ? t('settings.whereServer') : t('settings.whereDevice')),
      h('div.pg-cta',
        ctx.btn(t('prog.export'), { kind: 'ghost', icon: 'upload', onClick: function () { U.download('polyglotr_progress_' + U.slug(p.name) + '_' + U.dayKey() + '.json', JSON.stringify({ schema: 'polyglotr/export@1', exportedAt: new Date().toISOString(), profile: p }, null, 2), 'application/json'); } }),
        ctx.btn(t('settings.import'), { kind: 'ghost', icon: 'download', onClick: function () { importIn.click(); } }), importIn,
        ctx.btn(t('settings.reset', { lang: c.langName(co.target) }), { kind: 'ghost', icon: 'trash', onClick: function () {
          var m = PG.ui.modal(h('div.pg-modal-body', h('h3', t('settings.resetTitle')), h('p', t('settings.resetBody', { lang: c.langName(co.target) })),
            h('div.pg-modal-actions', ctx.btn(t('app.cancel'), { kind: 'ghost', onClick: function () { m.close(); } }),
              ctx.btn(t('settings.resetGo'), { kind: 'danger', onClick: function () { m.close(); L.resetCourse(); PG.ui.toast(t('settings.resetDone')); ctx.go('path'); } })))); } }),
        !ctx.transport.persistent ? ctx.btn(t('settings.delete'), { kind: 'ghost', icon: 'trash', onClick: function () {
          var m = PG.ui.modal(h('div.pg-modal-body', h('h3', t('settings.deleteTitle', { name: p.name })), h('p', t('settings.deleteBody')),
            h('div.pg-modal-actions', ctx.btn(t('app.cancel'), { kind: 'ghost', onClick: function () { m.close(); } }),
              ctx.btn(t('settings.deleteGo'), { kind: 'danger', onClick: function () { m.close(); var k = p.key; L.logout(); ctx.transport.remove(k); ctx.go(''); } })))); } }) : null)),
    usageCard,
    perf,
    h('p.pg-muted.is-small', t('settings.version', { v: PG.version, c: c.version })));
  return { el: el };
};

PG.views.about = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, t = ctx.t, c = ctx.content, E = ctx.E;
  var levels = h('div.pg-level-table', E.BANDS.map(function (b, i) {
    return h('div.pg-level-row.pg-reveal', h('span.pg-level-n', (2 * i) + '–' + (2 * i + 2)), h('strong', t('band.' + b.key)), h('span.pg-muted', t('about.band' + (i + 1))));
  }));
  var cards = [['path', 'about.c1'], ['cards', 'about.c2'], ['translate', 'about.c3'], ['mic', 'about.c4'], ['compass', 'about.c5'], ['mirror', 'about.c6'], ['chart', 'about.c7'], ['shield', 'about.c8']]
    .map(function (x, i) { return h('div.pg-step.pg-reveal', { style: { transitionDelay: (i * 50) + 'ms' } }, h('div.pg-step-icon', U.svg(PG.icons[x[0]])), h('h3', t(x[1] + '.title')), h('p', t(x[1] + '.body'))); });
  var el = h('div.pg-page.pg-method',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('nav.about')), h('h1.pg-h1.pg-reveal', t('about.h1')), h('p.pg-lede.pg-reveal', t('about.lede'))),
    h('div.pg-steps.is-3', cards),
    h('div.pg-two',
      h('div.pg-card.pg-reveal', h('div.pg-eyebrow', t('about.scale')), h('h3.pg-h3', t('about.scaleTitle')), levels, h('p.pg-muted.is-small', t('about.scaleBody'))),
      h('div.pg-card.pg-reveal', h('div.pg-eyebrow', t('about.content')), h('h3.pg-h3', t('about.contentTitle')),
        h('p', t('about.contentBody', { w: c.words.length, s: c.sentences.length, g: c.topics.length, e: c.exercises.length, i: c.idioms.length, k: c.checkCount() })),
        h('p.pg-muted', t('about.extend')))),
    photoCredits());
  /** Credits of the word photos (their licences ask for attribution); the list opens on demand. */
  function photoCredits() {
    var ps = c.pictures || [], lang = PG.i18n.get();
    var head = [h('div.pg-eyebrow', t('about.photos')), h('h3.pg-h3', t('about.photosTitle'))];
    if (!ps.length) return h('section.pg-card.pg-credits.pg-reveal', head, h('p.pg-muted', t('about.photosNone')));
    var list = h('div.pg-credit-list');
    var details = h('details.pg-credit-details', h('summary', t('about.photosShow', { n: ps.length })), list);
    details.addEventListener('toggle', function () {
      if (!details.open || list.firstChild) return;                      // built on first open
      ps.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (p) {
        var w = c.word[p.id];
        list.appendChild(h('div.pg-credit-row', ctx.photo(p, 'is-thumb'),
          h('div', h('strong', w.t[lang] || w.t.en || p.id), h('small', (p.title ? '“' + p.title + '” · ' : '') + ctx.photoCredit(p))),
          p.source ? h('a.pg-credit-link', { href: p.source, target: '_blank', rel: 'noopener noreferrer' }, t('about.photoSource')) : null));
      });
    });
    return h('section.pg-card.pg-credits.pg-reveal', head, h('p', t('about.photosBody', { n: ps.length })), details);
  }
  return { el: el };
};

/* ==========================================================================
   73-editor.js: Edit content. Every learner can correct the course for
   themselves: a translation, a sentence, an idiom, a grammar note, an
   exercise or an interface text. Corrections are saved in their profile
   (profile.edits, applied by Content.applyEdits on sign-in), change nothing
   for other learners, and cannot be undone: a dialog says so before the
   editor opens and again before each save. Teachers and course authors see
   every correction with pg_content_edits() in R.
   ========================================================================== */
(function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine;
  var accepted = false;                 // the warning dialog, once per page load

  var KINDS = [['word', 'book'], ['sentence', 'chat'], ['idiom', 'quote'], ['topic', 'bulb'], ['exercise', 'puzzle'], ['ui', 'globe'], ['mine', 'pen']];

  /** The fields of an item, per language (langs: the languages shown). */
  function fieldsOf(c, kind, item, langs) {
    var f = [], romanLangs = c.languages.filter(function (l) { return l.roman; }).map(function (l) { return l.id; });
    if (kind === 'word' || kind === 'sentence') {
      langs.forEach(function (l) {
        if (kind === 'word' && item.langs.length && item.langs.indexOf(l) < 0 && !item.t[l]) return;
        f.push({ field: 't.' + l, lang: l, label: 'text' });
        f.push({ field: 'alt.' + l, lang: l, label: 'alt', list: true });
        if (romanLangs.indexOf(l) >= 0) f.push({ field: 'roman.' + l, lang: l, label: 'roman' });
      });
    } else if (kind === 'idiom') {
      f.push({ field: 'text', lang: item.lang, label: 'text' });
      if (romanLangs.indexOf(item.lang) >= 0) f.push({ field: 'roman', lang: item.lang, label: 'roman' });
      f.push({ field: 'example', lang: item.lang, label: 'example', long: true });
      langs.filter(function (l) { return l !== item.lang; }).forEach(function (l) {
        f.push({ field: 'meaning.' + l, lang: l, label: 'meaning', long: true });
        f.push({ field: 'literal.' + l, lang: l, label: 'literal' });
        f.push({ field: 'exampleTr.' + l, lang: l, label: 'exampleTr', long: true });
      });
    } else if (kind === 'topic') {
      langs.forEach(function (l) {
        f.push({ field: 'title.' + l, lang: l, label: 'title' });
        f.push({ field: 'note.' + l, lang: l, label: 'note', long: true });
        [0, 1, 2].forEach(function (i) { f.push({ field: 'rules.' + i + '.' + l, lang: l, label: 'rule', n: i + 1, long: true }); });
      });
    } else if (kind === 'exercise') {
      f.push({ field: 'prompt', lang: item.lang, label: 'prompt', long: true });
      f.push({ field: 'options', lang: item.lang, label: 'options', list: true });
      if (romanLangs.indexOf(item.lang) >= 0) f.push({ field: 'roman', lang: item.lang, label: 'roman' });
      langs.filter(function (l) { return l !== item.lang; }).forEach(function (l) {
        f.push({ field: 'q.' + l, lang: l, label: 'question', long: true });
        f.push({ field: 'tr.' + l, lang: l, label: 'translation', long: true });
      });
    } else if (kind === 'ui') {
      langs.forEach(function (l) { f.push({ field: l, lang: l, label: 'text', long: true }); });
    }
    return f;
  }

  /** Items of a kind matching a search (at most 60), each with a title line and a second line. */
  function search(c, kind, q, co) {
    var f = function (s) { return E.fold(String(s || '')); }, qq = f(q).trim();
    var has = function (vals) { return !qq || vals.some(function (v) { return v && f(v).indexOf(qq) >= 0; }); };
    var vals = function (o) { return Object.keys(o || {}).map(function (k) { var v = o[k]; return Array.isArray(v) ? v.join(' ') : v; }); };
    var out = [];
    function add(id, item, a, b) { if (out.length < 60) out.push({ id: id, item: item, a: a, b: b }); }
    if (kind === 'word') c.allWords.forEach(function (w) { if (has([w.id].concat(vals(w.t), vals(w.alt), vals(w.roman)))) add(w.id, w, w.t[co.target] || w.t.en, w.t[co.native] || w.t.en); });
    if (kind === 'sentence') c.sentences.forEach(function (s) { if (has([s.id].concat(vals(s.t)))) add(s.id, s, PG.Content.disp(s.t[co.target] || s.t.en, co.target), PG.Content.disp(s.t[co.native] || s.t.en, co.native)); });
    if (kind === 'idiom') c.idioms.forEach(function (i) { if (has([i.id, i.text, i.example].concat(vals(i.meaning), vals(i.literal)))) add(i.id, i, i.text, PG.i18n.ml(i.meaning, co.native)); });
    if (kind === 'topic') c.topics.forEach(function (tp) { if (has([tp.id].concat(vals(tp.title), vals(tp.note)))) add(tp.id, tp, PG.i18n.ml(tp.title, co.native), c.langName(tp.lang) + ' · ' + tp.kind + ' · ' + tp.level); });
    if (kind === 'exercise') c.exercises.forEach(function (e) { if (has([e.id, e.prompt].concat(e.options, vals(e.q), vals(e.tr)))) add(e.id, e, e.prompt || PG.i18n.ml(e.q, co.native), e.options.join(' · ')); });
    if (kind === 'ui') {
      var ui = c.ui, keys = Object.keys(ui.en || {}), cur = PG.i18n.get();
      keys.forEach(function (k) { if (has([k, ui.en[k], (ui[cur] || {})[k]])) add(k, { id: k }, (ui[cur] || {})[k] || ui.en[k], k); });
    }
    return out;
  }

  /** The warning dialog. cb(true) when the learner accepts. */
  function warn(ctx, cb) {
    var t = ctx.t;
    var box = h('input', { type: 'checkbox', id: 'pg-edit-ok' });
    var go = ctx.btn(t('edit.gate.go'), { kind: 'primary', icon: 'pen', disabled: true, onClick: function () { accepted = true; m.close(); cb(true); } });
    box.addEventListener('change', function () { go.disabled = !box.checked; });
    var m = PG.ui.modal(h('div.pg-edit-gate',
      h('div.pg-edit-gate-icon', U.svg(PG.icons.info)),
      h('h2.pg-h3.pg-edit-title', t('edit.gate.title')),
      h('ul.pg-edit-gate-list', ['only', 'final', 'others', 'authors'].map(function (k) { return h('li', t('edit.gate.' + k)); })),
      h('label.pg-edit-gate-check', box, h('span', t('edit.gate.check'))),
      h('div.pg-cta', ctx.btn(t('edit.gate.cancel'), { kind: 'ghost', onClick: function () { m.close(); cb(false); } }), go)),
      { dismissable: false });
  }

  /** The dialog before saving: the changes, old and new, and the reminder that they are final. */
  function confirmSave(ctx, changes, done) {
    var t = ctx.t;
    var box = h('input', { type: 'checkbox' });
    var ok = ctx.btn(t('edit.confirm.save'), { kind: 'danger', icon: 'check', disabled: true, onClick: function () { m.close(); done(); } });
    box.addEventListener('change', function () { ok.disabled = !box.checked; });
    var m = PG.ui.modal(h('div.pg-edit-confirm',
      h('h2.pg-h3.pg-edit-title', t('edit.confirm.title', { n: changes.length })),
      h('p.pg-muted', t('edit.confirm.body')),
      h('div.pg-edit-diff', changes.map(function (ch) {
        return h('div.pg-edit-diff-row', h('small', ch.label),
          h('del', { dir: 'auto' }, ch.old || '∅'), h('ins', { dir: 'auto' }, ch.value || '∅'));
      })),
      h('label.pg-edit-gate-check', box, h('span', t('edit.confirm.check'))),
      h('div.pg-cta', ctx.btn(t('edit.gate.cancel'), { kind: 'ghost', onClick: function () { m.close(); } }), ok)), { wide: true });
  }

  PG.views.editor = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course();
    var kind = ctx.params[0] && KINDS.some(function (k) { return k[0] === ctx.params[0]; }) ? ctx.params[0] : 'word';
    var st = U.store.get('editFilter', { q: '', all: false });
    var body = h('div.pg-edit-body');
    var open = null;
    function langsShown() {
      var base = kind === 'ui' ? [PG.i18n.get(), 'en'] : [co.target, co.native, 'en'];
      var all = kind === 'ui' ? PG.i18n.available() : c.enabled;
      return st.all ? all : base.filter(function (l, i, a) { return a.indexOf(l) === i && all.indexOf(l) >= 0; });
    }
    function langTag(l) { var lg = c.lang[l]; return h('span.pg-chip.is-mini', { style: ctx.langStyle(l) }, lg ? lg.tile : l); }
    function label(fd) {
      var k = 'edit.field.' + fd.label;
      return (fd.n ? t(k, { n: fd.n }) : t(k)) + (fd.lang ? ' · ' + c.langName(fd.lang) : '');
    }
    function isEdited(ref, field) { return L.edits().some(function (e) { return e.kind === kind && e.ref === ref && e.field === field; }); }

    function form(r) {
      var fields = fieldsOf(c, kind, r.item, langsShown());
      var inputs = fields.map(function (fd) {
        var v = c.editValue(kind, r.id, fd.field);
        var lg = c.lang[fd.lang] || {};
        var attrs = { 'data-field': fd.field, lang: lg.bcp47 || fd.lang || null, dir: lg.dir === 'rtl' ? 'rtl' : 'auto', 'aria-label': label(fd) };
        var inp = fd.long || String(v).length > 60 ? h('textarea.pg-input.pg-edit-input', Object.assign({ rows: Math.min(6, 1 + Math.ceil(String(v).length / 70)) }, attrs), v)
          : h('input.pg-input.pg-edit-input', Object.assign({ type: 'text', value: v }, attrs));
        inp.pgOld = v;
        return h('label.pg-edit-field' + (isEdited(r.id, fd.field) ? '.is-edited' : ''),
          h('span.pg-edit-label', fd.lang ? langTag(fd.lang) : null, label(fd), fd.list ? h('small.pg-muted', ' ' + t('edit.listHint')) : null,
            isEdited(r.id, fd.field) ? h('span.pg-chip.is-mini.is-info', t('edit.edited')) : null), inp);
      });
      var save = ctx.btn(t('edit.save'), { kind: 'primary', icon: 'check', onClick: function () {
        var changes = [];
        U.$$('.pg-edit-input', wrap).forEach(function (inp) {
          var v = inp.value.replace(/\s+$/, '').replace(/^\s+/, '');
          if (v !== inp.pgOld) {
            var fd = fields.filter(function (x) { return x.field === inp.getAttribute('data-field'); })[0];
            changes.push({ kind: kind, ref: r.id, field: fd.field, value: v, old: inp.pgOld, label: label(fd) });
          }
        });
        if (!changes.length) { PG.ui.toast(t('edit.nothing')); return; }
        if (kind === 'exercise' && changes.some(function (ch) { return ch.field === 'options' && U_split(ch.value).length < 1; })) { PG.ui.toast(t('edit.badOptions'), 'bad'); return; }
        confirmSave(ctx, changes, function () {
          L.addEdits(changes);
          if (PG.usage) PG.usage.track('content_edit', { kind: kind, n: changes.length });
          PG.ui.toast(t('edit.saved', { n: changes.length }), 'good', 3200);
          open = r.id; paint();
        });
      } });
      var wrap = h('div.pg-edit-form', h('div.pg-edit-fields', inputs),
        h('div.pg-cta', ctx.btn(t('edit.close'), { kind: 'ghost', onClick: function () { open = null; paint(); } }), save));
      return wrap;
    }
    function U_split(v) { return String(v || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean); }

    function mine() {
      var list = L.edits().slice().reverse();
      if (!list.length) return h('p.pg-muted.pg-edit-empty', t('edit.mineEmpty'));
      return h('div',
        h('div.pg-cta', ctx.btn(t('edit.export'), { kind: 'ghost', icon: 'download', onClick: function () {
          U.download('polyglotr_content_edits_' + U.dayKey() + '.json', JSON.stringify({ schema: 'polyglotr/edits@1', curriculum: c.version, at: new Date().toISOString(), edits: L.edits() }, null, 1), 'application/json');
        } })),
        h('p.pg-muted.is-small', t('edit.mineLede', { n: list.length })),
        h('div.pg-edit-log', list.map(function (e) {
          return h('div.pg-edit-log-row', h('small', new Date(+e.at).toLocaleString(PG.i18n.locale()) + ' · ' + t('edit.kind.' + e.kind) + ' · ' + e.ref + ' · ' + e.field),
            h('del', { dir: 'auto' }, e.old || '∅'), h('ins', { dir: 'auto' }, e.value || '∅'));
        })));
    }

    var q = h('input.pg-input.is-search.pg-edit-search', { type: 'search', placeholder: t('edit.search'), value: st.q, 'aria-label': t('edit.search') });
    var allBox = h('input', { type: 'checkbox', checked: st.all || null });
    var tools = h('div.pg-edit-tools', q, h('label.pg-edit-all', allBox, h('span', t('edit.allLangs'))));
    q.addEventListener('input', U.debounce ? U.debounce(function () { st.q = q.value; U.store.set('editFilter', st); paint(); }, 180) : function () { st.q = q.value; paint(); });
    allBox.addEventListener('change', function () { st.all = allBox.checked; U.store.set('editFilter', st); paint(); });

    function paint() {
      U.clear(body);
      tools.style.display = kind === 'mine' ? 'none' : '';
      if (kind === 'mine') { body.appendChild(mine()); return; }
      var res = search(c, kind, st.q, co);
      body.appendChild(h('p.pg-muted.is-small', res.length >= 60 ? t('edit.more') : t('edit.found', { n: res.length })));
      body.appendChild(h('div.pg-edit-list', res.map(function (r) {
        var edited = L.edits().some(function (e) { return e.kind === kind && e.ref === r.id; });
        var row = h('button.pg-edit-row' + (open === r.id ? '.is-open' : ''), { type: 'button', 'data-ref': r.id, onclick: function () { open = open === r.id ? null : r.id; paint(); } },
          h('strong', { dir: 'auto' }, String(r.a || r.id)), h('span.pg-muted', { dir: 'auto' }, String(r.b || '')),
          edited ? h('span.pg-chip.is-mini.is-info', t('edit.edited')) : null, h('small.pg-muted.pg-edit-id', r.id));
        return open === r.id ? h('div.pg-edit-item', row, form(r)) : row;
      })));
    }
    var tabs = h('div.pg-tabs.pg-edit-tabs', { role: 'tablist' }, KINDS.map(function (k) {
      return h('a.pg-tab' + (k[0] === kind ? '.is-on' : ''), { href: '#/edit/' + k[0], role: 'tab', 'aria-selected': String(k[0] === kind) },
        U.svg(PG.icons[k[1]]), h('span', t('edit.tab.' + k[0])), k[0] === 'mine' && L.edits().length ? h('span.pg-chip.is-mini', String(L.edits().length)) : null);
    }));
    var page = h('div.pg-page.pg-editor',
      h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', U.svg(PG.icons.pen), t('edit.eyebrow')), h('h1.pg-h1.pg-reveal', t('edit.h1')), h('p.pg-lede.pg-reveal', t('edit.lede'))),
      h('div.pg-edit-warn.pg-card', U.svg(PG.icons.info), h('div', h('strong', t('edit.warnTitle')), h('p', t('edit.warnBody')))),
      tabs, tools, body);
    if (accepted) paint();
    else {
      body.appendChild(h('p.pg-muted', t('edit.gate.waiting')));
      setTimeout(function () { warn(ctx, function (ok) { if (ok) paint(); else ctx.go('settings'); }); }, 0);
    }
    return { el: page };
  };
  PG.editor = { fieldsOf: fieldsOf, search: search, reset: function () { accepted = false; } };
})();

/* ==========================================================================
   74-media.js: Songs & films. A song from YouTube with its lyrics (LRCLIB)
   and their translation (MyMemory, or pasted), or a film's subtitles in both
   languages (OpenSubtitles, or .srt files), read as a bilingual text whose
   mix follows the learner's level or a slider: the easiest lines switch to
   the language learned first, the others are woven (known words switched).
   The library lives in this browser (media:<learner>), not in the profile.
   Routes: #/media (add and library), #/media/films, #/play/<id>.
   ========================================================================== */
(function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine, M = PG.media;
  var MAX_ITEMS = 24;

  function libKey(L) { var p = L.profile(); return 'media:' + (p ? p.key : '_'); }
  function library(L) { return U.store.get(libKey(L), []); }
  function saveLibrary(L, list) {
    list = list.slice(0, MAX_ITEMS);
    for (;;) {                                   // full storage: drop the oldest items
      try { U.store.set(libKey(L), list); return list; } catch (e) { if (list.length <= 1) throw e; list = list.slice(0, -1); }
    }
  }
  function addItem(L, item) {
    item.id = item.id || U.uid('m');
    item.added = Date.now();
    var list = library(L).filter(function (x) { return x.id !== item.id; });
    list.unshift(item);
    saveLibrary(L, list);
    if (PG.usage) PG.usage.track('media_add', { kind: item.kind, source: item.source || '', mt: !!item.mt });
    return item;
  }
  function keys() { return U.store.get('mediaKeys', { os: '', osUser: '', osPass: '', mmEmail: '' }); }
  /** Fetch through the transport (the R server in Shiny, the browser otherwise). */
  function fetcher(ctx) { return function (url, o) { return ctx.transport.fetch(url, o || {}); }; }
  function bcp(c, l) { return (c.lang[l] && c.lang[l].bcp47) || l; }
  function mtLang(c, l) { var b = bcp(c, l); return l === 'zh' ? 'zh-CN' : l === 'pt' ? b : l; }

  /** The learner's level for the mixer: the level of the path's current unit (Starter before anything is done). */
  function learnerLevel(ctx) {
    var c = ctx.content, co = ctx.course(), cd = ctx.learner.course(), ps = PG.pathState(c, co, cd);
    var band = !ps.doneUnits.length && !cd.placement ? 'Starter' : ps.current ? ps.current.unit.level : 'A1';
    return { band: band, level: M.levelFor(band), ps: ps };
  }
  function mixerFor(ctx, item) {
    var c = ctx.content, cd = ctx.learner.course(), known = {}, easy = {};
    var ps = learnerLevel(ctx).ps, opened = {};
    (ps.openUnits || []).forEach(function (u) { opened[u] = 1; });
    Object.keys(cd.cards || {}).forEach(function (k) { if (k.indexOf('w:') === 0 && E.mastery(cd.cards[k]) >= 1) known[k.slice(2)] = true; });
    c.allWords.forEach(function (w) { if (opened[w.unit] || w.level === 'A1') easy[w.id] = true; });
    return new M.Mixer({ words: c.allWords, target: item.target, native: item.native, known: known, easy: easy });
  }

  // ------------------------------------------------------------------ samples
  /** Scenes built from the course's dialogues: offline, in both languages, for any course. */
  function samples(ctx) {
    var c = ctx.content, co = ctx.course(), d = c.dialogues();
    return Object.keys(d).slice(0, 40).map(function (k) {
      var t = 1.5, lines = d[k].map(function (s) {
        var tt = PG.Content.disp(s.t[co.target], co.target), dur = 2.2 + tt.length * 0.07, l = { t: +t.toFixed(2), end: +(t + dur).toFixed(2), tt: tt, nt: PG.Content.disp(s.t[co.native], co.native) };
        t += dur + 0.6; return l;
      });
      return { id: 'scene:' + co.native + '>' + co.target + ':' + k, kind: 'scene', title: ctx.t('speak.dialogue.' + k), target: co.target, native: co.native, lines: lines, synced: true, source: 'course' };
    });
  }

  // ------------------------------------------------------------------- library
  PG.views.media = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), f = fetcher(ctx);
    var tab = ['music', 'films', 'library'].indexOf(ctx.params[0]) >= 0 ? ctx.params[0] : 'music';
    var lv = learnerLevel(ctx), tgName = c.langName(co.target), ntName = c.langName(co.native);
    var body = h('div.pg-media-body');
    function busy(btn, on) { btn.disabled = !!on; btn.classList.toggle('is-loading', !!on); }
    function err(el, e) { el.textContent = (e && e.message) ? t('media.err', { msg: e.message }) : t('media.errGeneric'); el.classList.add('is-bad'); }
    function open(item) { ctx.go('play/' + encodeURIComponent(item.id)); }

    // --- music
    function music() {
      var yt = h('input.pg-input.pg-media-yt', { type: 'url', placeholder: t('media.ytPlaceholder'), 'aria-label': t('media.ytLabel') });
      var q = h('input.pg-input.pg-media-q', { type: 'search', placeholder: t('media.songPlaceholder', { lang: tgName }), 'aria-label': t('media.songLabel') });
      var mt = h('input', { type: 'checkbox', checked: true });
      var msg = h('p.pg-media-msg', { role: 'status' }), results = h('div.pg-media-results');
      var go = ctx.btn(t('media.findLyrics'), { kind: 'primary', icon: 'search', onClick: find });
      yt.addEventListener('change', function () {
        var id = M.ytId(yt.value); if (!id || q.value) return;
        M.sources.youtubeTitle(f, id).then(function (r) { var s = M.splitTitle(r.title); if (!q.value) q.value = (s.artist ? s.artist + ' - ' : '') + s.title; }, function () { /* no title: the learner types it */ });
      });
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter') find(); });
      function find() {
        var text = q.value.trim(); if (!text) { q.focus(); return; }
        busy(go, true); msg.textContent = t('media.searching'); msg.classList.remove('is-bad'); U.clear(results);
        var s = M.splitTitle(text);
        M.sources.lrclib(f, s.artist ? s : text).then(function (rows) {
          busy(go, false);
          msg.textContent = rows.length ? t('media.pickSong') : t('media.noLyrics');
          rows.slice(0, 12).forEach(function (r) {
            results.appendChild(h('button.pg-media-result', { type: 'button', onclick: function () { take(r); } },
              U.svg(PG.icons.music), h('span', h('strong', r.title), h('small', [r.artist, r.album].filter(Boolean).join(' · ') + (r.duration ? ' · ' + fmt(r.duration) : ''))),
              h('span.pg-chip.is-mini' + (r.synced ? '.is-good' : ''), r.synced ? t('media.synced') : t('media.plain'))));
          });
        }, function (e) { busy(go, false); err(msg, e); });
      }
      function take(r) {
        var p = M.parseLRC(r.lyrics), lines = p.synced ? p.lines : M.fromPlain(r.lyrics, r.duration);
        var item = { kind: 'song', title: r.title, artist: r.artist, yt: M.ytId(yt.value), target: co.target, native: co.native, synced: p.synced, source: 'lrclib',
          lines: lines.map(function (l) { return { t: l.t, end: l.end, tt: l.text, nt: '' }; }) };
        if (!mt.checked) { open(addItem(L, item)); return; }
        msg.textContent = t('media.translating'); msg.classList.remove('is-bad'); U.clear(results);
        M.sources.translate(f, item.lines.map(function (l) { return l.tt; }), mtLang(c, co.target), mtLang(c, co.native),
          { email: keys().mmEmail, progress: function (a, b) { msg.textContent = t('media.translatingN', { a: a, b: b }); } })
          .then(function (tr) { item.lines.forEach(function (l, i) { l.nt = tr[i]; }); item.mt = true; open(addItem(L, item)); },
            function (e) { msg.textContent = t('media.mtFailed', { msg: e.message }); msg.classList.add('is-bad'); open(addItem(L, item)); });
      }
      // pasted lyrics
      var pT = h('textarea.pg-input.pg-media-paste-t', { rows: 7, placeholder: t('media.pasteTarget', { lang: tgName }), lang: bcp(c, co.target), dir: 'auto' });
      var pN = h('textarea.pg-input.pg-media-paste-n', { rows: 7, placeholder: t('media.pasteNative', { lang: ntName }), lang: bcp(c, co.native), dir: 'auto' });
      var pTitle = h('input.pg-input', { type: 'text', placeholder: t('media.titlePlaceholder'), 'aria-label': t('media.titlePlaceholder') });
      var paste = h('details.pg-media-paste', h('summary', t('media.pasteSummary')),
        h('p.pg-muted.is-small', t('media.pasteHelp')), pTitle, h('div.pg-media-two', pT, pN),
        h('div.pg-cta', ctx.btn(t('media.add'), { kind: 'primary', icon: 'plus', onClick: function () {
          if (!pT.value.trim()) { pT.focus(); return; }
          var a = M.parseLRC(pT.value), b = M.parseLRC(pN.value);
          var tl = a.synced ? a.lines : M.fromPlain(pT.value, 0), nl = b.synced ? b.lines : M.fromPlain(pN.value, 0);
          var lines = a.synced && b.synced ? M.align(tl, nl) : tl.map(function (l, i) { return { t: l.t, end: l.end, tt: l.text, nt: nl[i] ? nl[i].text : '' }; });
          open(addItem(L, { kind: 'song', title: pTitle.value.trim() || t('media.untitled'), yt: M.ytId(yt.value), target: co.target, native: co.native, synced: a.synced, source: 'paste', lines: lines }));
        } })));
      return h('div.pg-media-pane',
        h('section.pg-card.pg-media-card',
          h('h3.pg-h3', U.svg(PG.icons.music), t('media.musicTitle', { lang: tgName })),
          h('p.pg-muted', t('media.musicLede', { target: tgName, native: ntName })),
          h('label.pg-media-field', h('span', t('media.ytLabel')), yt),
          h('label.pg-media-field', h('span', t('media.songLabel')), h('div.pg-media-row', q, go)),
          h('label.pg-media-check', mt, h('span', t('media.autoTranslate', { lang: ntName }))),
          msg, results, paste));
    }

    // --- films
    function films() {
      var q = h('input.pg-input.pg-media-film-q', { type: 'search', placeholder: t('media.filmPlaceholder'), 'aria-label': t('media.filmLabel') });
      var msg = h('p.pg-media-msg', { role: 'status' }), results = h('div.pg-media-results'), subs = h('div.pg-media-subs');
      var go = ctx.btn(t('media.findFilm'), { kind: 'primary', icon: 'search', onClick: find });
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter') find(); });
      function find() {
        var text = q.value.trim(); if (!text) { q.focus(); return; }
        U.clear(results); U.clear(subs); msg.classList.remove('is-bad');
        var imdb = M.imdbId(text);
        if (imdb) { pick({ label: text.indexOf('imdb.com') >= 0 ? imdb : text, imdb: imdb, year: '' }); return; }
        busy(go, true); msg.textContent = t('media.searching');
        M.sources.films(f, text, PG.i18n.get()).then(function (rows) {
          busy(go, false);
          msg.textContent = rows.length ? t('media.pickFilm') : t('media.noFilm');
          rows.forEach(function (r) {
            results.appendChild(h('button.pg-media-result', { type: 'button', onclick: function () { U.clear(results); pick(r); } },
              U.svg(PG.icons.film), h('span', h('strong', r.label + (r.year ? ' (' + r.year + ')' : '')), h('small', [r.desc, r.imdb].filter(Boolean).join(' · ')))));
          });
        }, function (e) { busy(go, false); err(msg, e); });
      }
      function pick(film) {
        msg.textContent = ''; U.clear(subs);
        var k = keys(), server = !!(ctx.transport.features || {}).opensubtitles;
        subs.appendChild(h('h4', film.label + (film.year ? ' (' + film.year + ')' : '') + ' · ' + film.imdb));
        var fileT = h('input', { type: 'file', accept: '.srt,.vtt,text/plain', 'aria-label': t('media.srtTarget', { lang: tgName }) });
        var fileN = h('input', { type: 'file', accept: '.srt,.vtt,text/plain', 'aria-label': t('media.srtNative', { lang: ntName }) });
        var upMsg = h('p.pg-media-msg', { role: 'status' });
        var upload = h('div.pg-media-upload',
          h('p.pg-muted.is-small', t('media.srtHelp')),
          h('label.pg-media-field', h('span', t('media.srtTarget', { lang: tgName })), fileT),
          h('label.pg-media-field', h('span', t('media.srtNative', { lang: ntName })), fileN),
          h('div.pg-cta', ctx.btn(t('media.add'), { kind: 'primary', icon: 'upload', onClick: function () {
            if (!fileT.files[0]) { upMsg.textContent = t('media.needSrt'); return; }
            Promise.all([readFile(fileT.files[0]), fileN.files[0] ? readFile(fileN.files[0]) : Promise.resolve('')]).then(function (x) {
              saveFilm(film, M.parseSRT(x[0]), M.parseSRT(x[1]), 'upload');
            });
          } })), upMsg);
        if (!k.os && !server) {
          subs.appendChild(h('p.pg-media-note', U.svg(PG.icons.info), h('span', t('media.noKey'))));
          subs.appendChild(upload); return;
        }
        var list = h('div.pg-media-sublist'), smsg = h('p.pg-media-msg', { role: 'status' }, t('media.searchingSubs'));
        subs.appendChild(smsg); subs.appendChild(list);
        var langs = [M.osLang(co.target, bcp(c, co.target)), M.osLang(co.native, bcp(c, co.native))];
        M.sources.subtitles(f, film.imdb, langs, k.os).then(function (rows) {
          var pickBest = function (lg) { return rows.filter(function (r) { return r.lang === lg; }).sort(function (a, b) { return b.downloads - a.downloads; }); };
          var tr = pickBest(langs[0]), nr = pickBest(langs[1]);
          smsg.textContent = t('media.subsFound', { a: tr.length, b: nr.length, target: tgName, native: ntName });
          if (!tr.length) { subs.appendChild(upload); return; }
          var selT = h('select.pg-input.is-sm', tr.slice(0, 8).map(function (r) { return h('option', { value: r.fileId }, r.name + ' · ' + r.downloads); }));
          var selN = h('select.pg-input.is-sm', [h('option', { value: '' }, t('media.noNative'))].concat(nr.slice(0, 8).map(function (r, i) { return h('option', { value: r.fileId, selected: i === 0 || null }, r.name + ' · ' + r.downloads); })));
          var get = ctx.btn(t('media.getSubs'), { kind: 'primary', icon: 'download', onClick: function () {
            busy(get, true); smsg.textContent = t('media.downloading');
            var dl = function (id) { return id ? M.sources.subtitleFile(f, +id, k.os, k.token) : Promise.resolve(''); };
            Promise.all([dl(selT.value), dl(selN.value)]).then(function (x) { saveFilm(film, M.parseSRT(x[0]), M.parseSRT(x[1]), 'opensubtitles'); },
              function (e) { busy(get, false); err(smsg, e); subs.appendChild(upload); });
          } });
          list.appendChild(h('label.pg-media-field', h('span', t('media.srtTarget', { lang: tgName })), selT));
          list.appendChild(h('label.pg-media-field', h('span', t('media.srtNative', { lang: ntName })), selN));
          list.appendChild(h('div.pg-cta', get));
        }, function (e) { err(smsg, e); subs.appendChild(upload); });
      }
      function saveFilm(film, tl, nl, source) {
        if (!tl.length) { msg.textContent = t('media.emptySrt'); msg.classList.add('is-bad'); return; }
        open(addItem(L, { kind: 'film', title: film.label, year: film.year, imdb: film.imdb, target: co.target, native: co.native, synced: true, source: source, lines: M.align(tl, nl) }));
      }
      return h('div.pg-media-pane',
        h('section.pg-card.pg-media-card',
          h('h3.pg-h3', U.svg(PG.icons.film), t('media.filmsTitle')),
          h('p.pg-muted', t('media.filmsLede', { target: tgName, native: ntName })),
          h('label.pg-media-field', h('span', t('media.filmLabel')), h('div.pg-media-row', q, go)),
          msg, results, subs),
        keysCard());
    }
    function keysCard() {
      var k = keys(), server = ctx.transport.features || {};
      var os = h('input.pg-input.is-sm', { type: 'password', value: k.os || '', autocomplete: 'off', 'aria-label': t('media.osKey') });
      var mm = h('input.pg-input.is-sm', { type: 'email', value: k.mmEmail || '', autocomplete: 'email', 'aria-label': t('media.mmEmail') });
      return h('details.pg-card.pg-media-keys', h('summary', U.svg(PG.icons.gear), t('media.keysTitle')),
        h('p.pg-muted.is-small', server.opensubtitles ? t('media.keysServer') : t('media.keysLede')),
        h('label.pg-media-field', h('span', t('media.osKey')), os), h('label.pg-media-field', h('span', t('media.mmEmail')), mm),
        h('div.pg-cta', ctx.btn(t('media.saveKeys'), { kind: 'ghost', icon: 'check', onClick: function () {
          U.store.set('mediaKeys', Object.assign(keys(), { os: os.value.trim(), mmEmail: mm.value.trim() })); PG.ui.toast(t('settings.saved'), 'good');
        } })));
    }
    function readFile(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result)); }; r.onerror = rej; r.readAsText(file); }); }

    // --- library and samples
    function lib() {
      var list = library(L).filter(function (x) { return x.target === co.target && x.native === co.native; });
      var sm = samples(ctx);
      var row = function (x, sample) {
        var n = x.lines.length;
        return h('div.pg-media-item', { 'data-id': x.id },
          h('span.pg-media-item-icon', U.svg(PG.icons[x.kind === 'song' ? 'music' : x.kind === 'film' ? 'film' : 'chat'])),
          h('button.pg-media-item-main', { type: 'button', onclick: function () { if (sample) addItem(L, x); open(x); } },
            h('strong', x.title + (x.artist ? ' · ' + x.artist : '') + (x.year ? ' (' + x.year + ')' : '')),
            h('small', t('media.lines', { n: n }) + (x.mt ? ' · ' + t('media.mtShort') : '') + (x.yt ? ' · YouTube' : ''))),
          sample ? null : h('button.pg-icon-btn.is-sm', { type: 'button', 'aria-label': t('media.remove'), title: t('media.remove'), onclick: function () {
            saveLibrary(L, library(L).filter(function (y) { return y.id !== x.id; })); ctx.rerender();
          } }, U.svg(PG.icons.trash)));
      };
      return h('div.pg-media-pane',
        h('section.pg-card', h('h3.pg-h3', t('media.libTitle')),
          list.length ? h('div.pg-media-list', list.map(function (x) { return row(x, false); })) : h('p.pg-muted', t('media.libEmpty'))),
        h('section.pg-card', h('h3.pg-h3', U.svg(PG.icons.chat), t('media.samplesTitle')), h('p.pg-muted', t('media.samplesLede')),
          h('div.pg-media-list', sm.slice(0, 12).map(function (x) { return row(x, true); }))));
    }
    var TABS = [['music', 'music'], ['films', 'film'], ['library', 'book']];
    var page = h('div.pg-page.pg-media',
      h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', U.svg(PG.icons.music), t('media.eyebrow')), h('h1.pg-h1.pg-reveal', t('media.h1')),
        h('p.pg-lede.pg-reveal', t('media.lede', { target: tgName, native: ntName, level: lv.band }))),
      h('div.pg-tabs', { role: 'tablist' }, TABS.map(function (x) {
        return h('a.pg-tab' + (x[0] === tab ? '.is-on' : ''), { href: '#/media/' + x[0], role: 'tab', 'aria-selected': String(x[0] === tab) }, U.svg(PG.icons[x[1]]), h('span', t('media.tab.' + x[0])));
      })), body);
    body.appendChild(tab === 'films' ? films() : tab === 'library' ? lib() : music());
    return { el: page };
  };
  function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  // ------------------------------------------------------------------ player
  var ytLoading = null;
  function loadYT() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (ytLoading) return ytLoading;
    ytLoading = new Promise(function (res, rej) {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) prev(); res(window.YT); };
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
      s.onerror = function () { ytLoading = null; rej(new Error('YouTube could not be loaded')); };
      document.head.appendChild(s);
      setTimeout(function () { if (!(window.YT && window.YT.Player)) { ytLoading = null; rej(new Error('YouTube did not answer')); } }, 15000);
    });
    return ytLoading;
  }
  /** A clock for lyrics without a video (films: start it with the film). */
  function localClock() {
    var base = 0, at = 0, on = false;
    var now = function () { return on ? base + (performance.now() - at) / 1000 : base; };
    return { kind: 'clock', now: now, playing: function () { return on; }, play: function () { if (!on) { at = performance.now(); on = true; } },
      pause: function () { base = now(); on = false; }, seek: function (s) { base = Math.max(0, s); at = performance.now(); } };
  }

  PG.views.mediaPlay = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), id = decodeURIComponent(ctx.params[0] || '');
    var item = library(L).filter(function (x) { return x.id === id; })[0] || samples(ctx).filter(function (x) { return x.id === id; })[0];
    if (!item) return { el: h('div.pg-page', h('h1.pg-h1', t('media.notFound')), ctx.btn(t('media.back'), { kind: 'primary', icon: 'back', onClick: function () { ctx.go('media/library'); } })) };
    var cd = L.course(), today = U.dayKey();
    var lv = learnerLevel(ctx), mixer = mixerFor(ctx, item);
    var prefs = U.store.get('mediaPrefs', { under: true, gap: false, offset: {} });
    var level = item.level === undefined ? lv.level : item.level;
    var flipped = {};                     // lines the learner tapped to see in the other language
    var clock = localClock(), yt = null, timer = null, active = -1;
    var offset = +(prefs.offset[item.id] || 0);
    var tgL = c.lang[item.target] || {}, ntL = c.lang[item.native] || {};

    // --- lines
    var list = h('ol.pg-lyrics', { 'aria-live': 'off' });
    var stat = h('p.pg-muted.is-small.pg-lyrics-stat');
    function segsEl(segs, line, i) {
      return segs.map(function (s) {
        var L2 = c.lang[s.lang] || {};
        if (s.whole && s.lang === item.target) return targetText(s.text, i);
        if (s.word) return h('button.pg-lyric-word.is-switched', { type: 'button', lang: L2.bcp47, title: s.alt, onclick: function (e) { e.stopPropagation(); gloss(e.currentTarget, s.word, s.alt); } }, s.text);
        return h('span', { lang: L2.bcp47, dir: L2.dir === 'rtl' ? 'rtl' : null }, s.text);
      });
    }
    /** A target-language line: its known words can be tapped for a gloss; gap mode hides one of them. */
    function targetText(text, i) {
      var g = mixer.glosses(text), toks = g.toks, out = [], k = 0;
      var hideAt = prefs.gap && g.spans.length ? g.spans[Math.floor(M.hash(text) * g.spans.length)] : null;
      g.spans.forEach(function (sp) {
        if (sp.i > k) out.push(h('span', toks.slice(k, sp.i).map(function (x) { return x.s; }).join('')));
        var txt = toks.slice(sp.i, sp.j + 1).map(function (x) { return x.s; }).join('');
        if (sp === hideAt) out.push(h('button.pg-lyric-gap', { type: 'button', 'aria-label': t('media.reveal'), onclick: function (e) { e.stopPropagation(); e.currentTarget.replaceWith(h('span.pg-lyric-word.is-revealed', txt)); } }, '＿'.repeat(Math.min(6, Math.max(2, Array.from(txt).length)))));
        else out.push(h('button.pg-lyric-word', { type: 'button', onclick: function (e) { e.stopPropagation(); gloss(e.currentTarget, sp.word, txt); } }, txt));
        k = sp.j + 1;
      });
      if (k < toks.length) out.push(h('span', toks.slice(k).map(function (x) { return x.s; }).join('')));
      return h('span', { lang: tgL.bcp47, dir: tgL.dir === 'rtl' ? 'rtl' : null }, out);
    }
    var pop = null;
    function gloss(anchor, w, shown) {
      if (pop) pop.remove();
      var inDeck = !!cd.cards['w:' + w.id];
      pop = h('div.pg-lyric-pop', { role: 'dialog' },
        h('strong', { lang: tgL.bcp47 }, PG.Content.disp(w.t[item.target] || shown, item.target)), w.roman[item.target] ? h('small', w.roman[item.target]) : null,
        h('span', { lang: ntL.bcp47 }, PG.Content.disp(w.t[item.native] || '', item.native)),
        h('div.pg-lyric-pop-actions', ctx.speakBtn(w.t[item.target], item.target),
          h('button.pg-btn.is-sm.is-ghost', { type: 'button', disabled: inDeck || null, onclick: function (e) {
            cd.cards['w:' + w.id] = E.newCard(today); L.touch(); e.currentTarget.disabled = true; PG.ui.toast(t('vocab.added'), 'good'); } },
            U.svg(PG.icons[inDeck ? 'check' : 'plus']), h('span', inDeck ? t('vocab.inDeck') : t('vocab.addDeck'))),
          h('button.pg-icon-btn.is-sm', { type: 'button', 'aria-label': t('edit.close'), onclick: function () { pop.remove(); pop = null; } }, U.svg(PG.icons.x))));
      anchor.closest('.pg-lyric').appendChild(pop);
    }
    function paintLines() {
      var plan = mixer.plan(item.lines, level), nT = 0;
      U.clear(list);
      item.lines.forEach(function (line, i) {
        var p = plan[i];
        if (flipped[i]) p = { mode: p.mode === 'target' ? 'native' : 'target', share: p.share };
        if (p.mode === 'target') nT++;
        var main = segsEl(mixer.render(line, p), line, i);
        var under = prefs.under && line.nt && p.mode === 'target' ? h('div.pg-lyric-under', { lang: ntL.bcp47, dir: ntL.dir === 'rtl' ? 'rtl' : null }, line.nt)
          : prefs.under && p.mode !== 'target' && line.tt ? h('div.pg-lyric-under.is-target', { lang: tgL.bcp47, dir: tgL.dir === 'rtl' ? 'rtl' : null }, targetText(line.tt, i)) : null;
        list.appendChild(h('li.pg-lyric.is-' + p.mode + (i === active ? '.is-active' : ''), { 'data-i': i, 'data-mode': p.mode, onclick: function () { seekTo(line); } },
          line.t !== null && line.t !== undefined ? h('small.pg-lyric-time', fmt(line.t)) : null,
          h('div.pg-lyric-main', main), under,
          h('button.pg-icon-btn.is-sm.pg-lyric-flip', { type: 'button', 'aria-label': t('media.flip'), title: t('media.flip'), onclick: function (e) { e.stopPropagation(); flipped[i] = !flipped[i]; paintLines(); } }, U.svg(PG.icons.translate)),
          h('button.pg-icon-btn.is-sm.pg-lyric-say', { type: 'button', 'aria-label': t('media.sayLine'), title: t('media.sayLine'), onclick: function (e) { e.stopPropagation(); PG.speech.speak(line.tt, item.target, { explicit: true }); } }, U.svg(PG.icons.sound))));
      });
      stat.textContent = t('media.mixStat', { a: nT, b: item.lines.length, lang: c.langName(item.target) });
    }

    // --- level
    var slider = h('input.pg-range.pg-media-level', { type: 'range', min: 0, max: 10, step: 1, value: level, 'aria-label': t('media.level') });
    var lvOut = h('output.pg-media-level-out');
    function lvText() { lvOut.textContent = level === 0 ? t('media.level0', { lang: c.langName(item.native) }) : level === 10 ? t('media.level10', { lang: c.langName(item.target) }) : t('media.levelN', { n: level * 10, lang: c.langName(item.target) }); }
    slider.addEventListener('input', function () {
      level = +slider.value; lvText(); paintLines(); item.level = level;
      var lib0 = library(L), k = lib0.map(function (x) { return x.id; }).indexOf(item.id); if (k >= 0) { lib0[k].level = level; saveLibrary(L, lib0); }
    });
    lvText();

    // --- sync
    function now() { return (yt && yt.getCurrentTime ? yt.getCurrentTime() : clock.now()) + offset; }
    function seekTo(line) {
      if (line.t === null || line.t === undefined) return;
      if (yt && yt.seekTo) { yt.seekTo(Math.max(0, line.t - offset), true); if (yt.playVideo) yt.playVideo(); } else { clock.seek(Math.max(0, line.t - offset)); clock.play(); }
      tick(true);
    }
    function tick(force) {
      var s = now(), k = -1;
      for (var i = 0; i < item.lines.length; i++) { var tt = item.lines[i].t; if (tt !== null && tt !== undefined && tt <= s) k = i; }
      timeEl.textContent = fmt(Math.max(0, s));
      playBtn.classList.toggle('is-on', playing());
      if (k === active && !force) return;
      var prev = U.$('.pg-lyric.is-active', list); if (prev) prev.classList.remove('is-active');
      active = k;
      var el = U.$('.pg-lyric[data-i="' + k + '"]', list);
      if (el) { el.classList.add('is-active'); if (autoScroll.checked) el.scrollIntoView({ block: 'center', behavior: U.reducedMotion() ? 'auto' : 'smooth' }); }
    }
    function playing() { return yt && yt.getPlayerState ? yt.getPlayerState() === 1 : clock.playing(); }
    var timeEl = h('span.pg-media-time', '0:00');
    var playBtn = ctx.btn(t('media.playPause'), { kind: 'primary', icon: 'play', cls: 'pg-media-play', onClick: function () {
      if (yt && yt.getPlayerState) { if (playing()) yt.pauseVideo(); else yt.playVideo(); } else if (clock.playing()) clock.pause(); else clock.play();
      setTimeout(function () { tick(true); }, 60);
    } });
    function nudge(d) { offset = Math.round((offset + d) * 10) / 10; prefs.offset[item.id] = offset; U.store.set('mediaPrefs', prefs); offEl.textContent = t('media.offset', { s: (offset > 0 ? '+' : '') + offset.toFixed(1) }); tick(true); }
    var offEl = h('small.pg-muted', t('media.offset', { s: (offset > 0 ? '+' : '') + offset.toFixed(1) }));
    var autoScroll = h('input', { type: 'checkbox', checked: true });
    var underBox = h('input', { type: 'checkbox', checked: prefs.under || null });
    var gapBox = h('input', { type: 'checkbox', checked: prefs.gap || null });
    underBox.addEventListener('change', function () { prefs.under = underBox.checked; U.store.set('mediaPrefs', prefs); paintLines(); });
    gapBox.addEventListener('change', function () { prefs.gap = gapBox.checked; U.store.set('mediaPrefs', prefs); paintLines(); });

    // --- video
    var stage = h('div.pg-media-stage');
    if (item.yt && location.protocol !== 'file:') {
      var holder = h('div.pg-media-yt-frame', h('div', { id: 'pg-yt-' + item.yt.replace(/[^A-Za-z0-9_-]/g, '') }));
      stage.appendChild(holder);
      loadYT().then(function (YT) {
        if (!document.body.contains(holder)) return;
        yt = new YT.Player(holder.firstChild, { videoId: item.yt, width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: location.origin },
          events: { onStateChange: function () { tick(true); }, onError: function () { fallback(t('media.ytError')); } } });
      }, function (e) { fallback(e.message); });
    } else if (item.yt) fallback(t('media.ytFile'));
    else stage.appendChild(h('div.pg-media-clock', U.svg(PG.icons[item.kind === 'song' ? 'music' : 'film']), h('p', t(item.kind === 'song' ? 'media.clockSong' : 'media.clockFilm'))));
    function fallback(why) {
      yt = null; U.clear(stage);
      stage.appendChild(h('div.pg-media-clock', U.svg(PG.icons.music), h('p', why),
        h('a.pg-btn.is-ghost', { href: 'https://www.youtube.com/watch?v=' + item.yt, target: '_blank', rel: 'noopener' }, U.svg(PG.icons.play), h('span', t('media.openYt')))));
    }
    timer = setInterval(tick, 200);

    var level0 = lv.level;
    var page = h('div.pg-page.pg-media-player',
      h('header.pg-page-head',
        h('a.pg-eyebrow', { href: '#/media/library' }, U.svg(PG.icons.back), t('media.back')),
        h('h1.pg-h1', { dir: 'auto' }, item.title), item.artist || item.year ? h('p.pg-lede', { dir: 'auto' }, [item.artist, item.year].filter(Boolean).join(' · ')) : null,
        item.mt ? h('p.pg-media-note', U.svg(PG.icons.info), h('span', t('media.mtNote'))) : null),
      h('div.pg-media-grid',
        h('div.pg-media-side',
          stage,
          h('div.pg-media-controls', playBtn, timeEl,
            h('button.pg-btn.is-sm.is-ghost', { type: 'button', onclick: function () { nudge(-0.5); }, title: t('media.earlier') }, '−0.5 s'),
            h('button.pg-btn.is-sm.is-ghost', { type: 'button', onclick: function () { nudge(0.5); }, title: t('media.later') }, '+0.5 s'), offEl),
          h('div.pg-card.pg-media-mix',
            h('label', h('strong', t('media.level')), h('small.pg-muted', ' ' + t('media.suggested', { n: level0, band: lv.band }))),
            h('div.pg-media-level-row', h('span.pg-chip.is-mini', ntL.tile || item.native), slider, h('span.pg-chip.is-mini', tgL.tile || item.target)),
            lvOut,
            h('div.pg-media-level-steps', ctx.btn(t('media.stepDown'), { kind: 'ghost', size: 'sm', icon: 'minus', onClick: function () { slider.value = Math.max(0, level - 1); slider.dispatchEvent(new Event('input')); } }),
              ctx.btn(t('media.stepUp'), { kind: 'ghost', size: 'sm', icon: 'plus', onClick: function () { slider.value = Math.min(10, level + 1); slider.dispatchEvent(new Event('input')); } }),
              ctx.btn(t('media.mine'), { kind: 'ghost', size: 'sm', icon: 'target', onClick: function () { slider.value = level0; slider.dispatchEvent(new Event('input')); } })),
            h('label.pg-media-check', underBox, h('span', t('media.under'))),
            h('label.pg-media-check', gapBox, h('span', t('media.gap'))),
            h('label.pg-media-check', autoScroll, h('span', t('media.follow'))),
            h('p.pg-muted.is-small', t('media.howMix')))),
        h('div.pg-media-text', stat, list)));
    paintLines();
    return { el: page, destroy: function () { clearInterval(timer); if (yt && yt.destroy) try { yt.destroy(); } catch (e) { /* gone */ } } };
  };
  PG.mediaLib = { library: library, addItem: addItem, samples: samples, learnerLevel: learnerLevel };
})();

/* ==========================================================================
   99-boot.js: start the app on #polyglotr (created if absent)
   ========================================================================== */
(function () {
  'use strict';
  function start() {
    var root = document.getElementById('polyglotr');
    if (!root) { root = document.createElement('div'); root.id = 'polyglotr'; document.body.appendChild(root); }
    if (root.getAttribute('data-pg-booted')) return;
    root.setAttribute('data-pg-booted', '1');
    PG.app.boot(root);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
