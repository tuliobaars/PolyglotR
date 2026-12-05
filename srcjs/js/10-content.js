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
