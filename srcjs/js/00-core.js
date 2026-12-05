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
