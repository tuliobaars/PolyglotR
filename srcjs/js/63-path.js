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
