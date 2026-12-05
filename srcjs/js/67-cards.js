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
