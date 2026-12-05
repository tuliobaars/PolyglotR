/* ==========================================================================
   71-class.js: class dashboard for teachers (QuantSkill's team view, adapted).
   Learners come from the Shiny server (admin code), from this device, or from
   progress files learners exported. Nothing leaves the browser.
   ========================================================================== */
PG.views['class'] = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, today = U.dayKey();
  var profiles = {}, filter = 'all', body = h('div.pg-class-body');
  var areas = c.skills.filter(function (s) { return s.check; });

  function add(list, source) {
    var n = 0;
    list.forEach(function (p) { if (p && p.key) { profiles[p.key] = profiles[p.key] ? E.mergeProfile(profiles[p.key], p) : p; n++; } });
    if (n) PG.ui.toast(t('class.added', { n: n, src: source }), 'good');
    paint();
  }
  function rows() {
    var out = [];
    Object.keys(profiles).forEach(function (k) {
      var p = profiles[k], days = p.days || {}, xp7 = 0, spark = [];
      for (var i = 13; i >= 0; i--) { var d = E.addDays(today, -i), v = (days[d] || {}).xp || 0; spark.push(v); if (i < 7) xp7 += v; }
      var act = Object.keys(days).filter(function (d) { return days[d].xp > 0; }).sort();
      Object.keys(p.courses || {}).forEach(function (ck) {
        if (filter !== 'all' && filter !== ck) return;
        var x = p.courses[ck], n = 0, ok = 0;
        Object.keys(x.skills || {}).forEach(function (s) { n += x.skills[s].n || 0; ok += x.skills[s].ok || 0; });
        var lc = (x.checks || [])[(x.checks || []).length - 1];
        out.push({ name: p.name, key: k, course: ck, xp: p.xp || 0, xp7: xp7, spark: spark, streak: E.streak(days, today), last: act[act.length - 1] || '',
          words: Object.keys(x.cards || {}).filter(function (id) { return id.charAt(0) === 'w' && x.cards[id].reps > 0; }).length,
          lessons: Object.keys(x.lessons || {}).filter(function (id) { return x.lessons[id].done; }).length,
          units: Object.keys(x.lessons || {}).filter(function (id) { return /:review$/.test(id) && x.lessons[id].best >= E.PASS; }).length,
          acc: n ? ok / n : null, answers: n, check: lc || null, checks: (x.checks || []).length,
          objectives: (x.objectives || []).filter(function (id) { return c.objective[id]; }), placement: x.placement && x.placement.level !== 'start' ? x.placement.level : '' });
      });
    });
    return out.sort(function (a, b) { return b.xp7 - a.xp7 || b.xp - a.xp; });
  }
  function paint() {
    U.clear(body);
    var R = rows();
    if (!R.length) { body.appendChild(h('div.pg-empty-state', U.svg(PG.icons.users), h('h3', t('class.emptyTitle')), h('p', t('class.emptyBody')))); return; }
    var courses = {}; Object.keys(profiles).forEach(function (k) { Object.keys(profiles[k].courses || {}).forEach(function (ck) { courses[ck] = 1; }); });
    var sel = h('select.pg-input.is-sm', { 'aria-label': t('class.course'), onchange: function (e) { filter = e.target.value; paint(); } },
      h('option', { value: 'all' }, t('class.allCourses')), Object.keys(courses).sort().map(function (ck) { var pr = ck.split('>'); return h('option', { value: ck, selected: filter === ck || null }, c.langName(pr[0]) + ' → ' + c.langName(pr[1])); }));
    var people = {}; R.forEach(function (r) { people[r.key] = r; });            // a learner with two courses has two rows
    var active = Object.keys(people).filter(function (k) { var r = people[k]; return r.last && E.daysBetween(r.last, today) < 7; }).length;
    var xp7 = Object.keys(people).reduce(function (a, k) { return a + people[k].xp7; }, 0);
    body.appendChild(h('div.pg-team-toolbar', sel, h('span.pg-muted', t('class.count', { n: Object.keys(profiles).length })),
      h('span.pg-spacer'), ctx.btn(t('class.csv'), { kind: 'ghost', icon: 'download', onClick: function () { csv(R); } }),
      ctx.transport.persistent && state.admin ? ctx.btn(t('class.archive'), { kind: 'ghost', icon: 'download', onClick: function () { ctx.transport.downloadArchive().catch(function (e) { PG.ui.toast(e.message, 'bad'); }); } }) : null));
    body.appendChild(h('div.pg-kpis', [
      [String(Object.keys(profiles).length), t('class.learners')], [String(active), t('class.active7')],
      [PG.i18n.num(xp7), t('class.xp7')],
      [PG.i18n.num(R.reduce(function (a, r) { return a + r.words; }, 0)), t('class.words')],
      [String(R.reduce(function (a, r) { return a + r.checks; }, 0)), t('class.checks')]
    ].map(function (k) { return h('div.pg-kpi', h('strong', k[0]), h('span', k[1])); })));
    var table = h('table.pg-heat.pg-class-table', h('thead', h('tr', h('th', t('class.learner')), h('th', t('class.courseCol')), h('th', t('class.week')), h('th', t('class.streak')),
      h('th', t('class.wordsCol')), h('th', t('class.unitsCol')), h('th', t('class.acc')), areas.map(function (a) { return h('th', { style: { color: a.color } }, ctx.ml(a.short)); }), h('th', t('class.lastActive')))),
      h('tbody', R.map(function (r) {
        var pr = r.course.split('>');
        return h('tr',
          h('th', h('strong', r.name), h('small', t('class.total', { n: PG.i18n.num(r.xp) }))),
          h('td.pg-class-course', ctx.langTile(pr[0], 'is-xs'), ' → ', ctx.langTile(pr[1], 'is-xs'),
            r.objectives.length ? h('div.pg-class-objs', r.objectives.map(function (id) { return ctx.objIcon(c.objective[id], 'is-xs'); })) : null),
          h('td', h('div.pg-week-cell', h('strong', String(r.xp7)), PG.fx.sparkline(r.spark))),
          h('td', U.svg(PG.icons.flame), ' ', String(r.streak)),
          h('td', String(r.words)), h('td', r.units + ' · ' + r.lessons), h('td', r.acc === null ? '–' : Math.round(r.acc * 100) + '%'),
          areas.map(function (a) {
            var v = r.check && r.check.areas.filter(function (x) { return x.id === a.id; })[0];
            if (!v) return h('td.is-na', '–');
            return h('td', { style: { background: 'rgba(' + U.hexToRgb(a.color).join(',') + ',' + (0.12 + 0.7 * v.score / 10).toFixed(2) + ')' }, title: ctx.ml(a.label) + ': ' + v.score + ' · ' + ctx.bandName(v.score) },
              h('strong', ctx.fmtScore(v.score)), h('small', ctx.bandName(v.score)));
          }),
          h('td', r.last ? U.fmtDate(r.last + 'T12:00:00') : '–'));
      })));
    body.appendChild(h('div.pg-card.pg-heat-card', h('div.pg-heat-scroll', table)));
  }
  function csv(R) {
    var head = ['name', 'course', 'xp_total', 'xp_7d', 'streak', 'last_active', 'words_learned', 'units_done', 'lessons_done', 'practice_answers', 'practice_accuracy', 'checks', 'last_check_overall', 'objectives', 'placement']
      .concat(areas.map(function (a) { return 'check_' + a.id; }));
    var q = function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [head.join(',')].concat(R.map(function (r) {
      return [r.name, r.course, r.xp, r.xp7, r.streak, r.last, r.words, r.units, r.lessons, r.answers, r.acc === null ? '' : Math.round(r.acc * 1000) / 1000, r.checks, r.check ? r.check.overall : '', r.objectives.join(' '), r.placement]
        .concat(areas.map(function (a) { var v = r.check && r.check.areas.filter(function (x) { return x.id === a.id; })[0]; return v ? v.score : ''; })).map(q).join(',');
    }));
    U.download('polyglotr_class_' + today + '.csv', lines.join('\n'), 'text/csv');
  }
  // ------------------------------------------------------------------ sources
  var state = { admin: false };
  var fileIn = h('input', { type: 'file', accept: '.json,application/json', multiple: true, style: { display: 'none' } });
  function readFiles(files) {
    Promise.all(Array.prototype.map.call(files, function (f) { return U.readFile(f).then(function (txt) { try { var j = JSON.parse(txt); return j.profile || (j.key && j.courses ? j : null); } catch (e) { return null; } }); }))
      .then(function (ps) { add(ps.filter(Boolean), t('class.files')); });
  }
  fileIn.addEventListener('change', function () { readFiles(fileIn.files); fileIn.value = ''; });
  var drop = h('button.pg-drop.pg-reveal', { type: 'button', onclick: function () { fileIn.click(); } }, U.svg(PG.icons.upload), h('strong', t('class.drop')), h('span', t('class.dropHint')));
  drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('is-over'); });
  drop.addEventListener('dragleave', function () { drop.classList.remove('is-over'); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('is-over'); readFiles(e.dataTransfer.files); });
  var code = h('input.pg-input', { type: 'password', placeholder: t('class.code'), autocomplete: 'off' });
  var serverBox = ctx.transport.persistent ? h('div.pg-card.pg-server-load.pg-reveal', h('div', h('strong', t('class.server')), h('span.pg-muted', t('class.serverHint'))), code,
    ctx.btn(t('class.load'), { kind: 'primary', icon: 'lock', onClick: function () {
      ctx.transport.classData(code.value).then(function (d) { state.admin = true; add(d.profiles || [], t('class.fromServer')); }, function (e) { PG.ui.toast(e.message, 'bad'); });
    } })) : null;
  var local = ctx.transport.list();
  var localBtn = local.length ? h('button.pg-card.pg-local-load.pg-reveal', { type: 'button', onclick: function () { add(local, t('class.device')); } },
    U.svg(PG.icons.users), h('div', h('strong', t('class.fromDevice')), h('span.pg-muted', t('class.fromDeviceN', { n: local.length })))) : null;
  paint();
  var el = h('div.pg-page.pg-teampage',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('nav.class')), h('h1.pg-h1.pg-reveal', t('class.h1')), h('p.pg-lede.pg-reveal', t('class.lede'))),
    h('div.pg-team-sources', drop, serverBox, localBtn), fileIn, body);
  return { el: el };
};
