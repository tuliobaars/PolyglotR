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
