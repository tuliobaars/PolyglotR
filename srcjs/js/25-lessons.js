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
