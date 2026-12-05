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
