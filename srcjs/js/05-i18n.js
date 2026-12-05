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
