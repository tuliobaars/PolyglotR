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
