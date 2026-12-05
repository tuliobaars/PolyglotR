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
