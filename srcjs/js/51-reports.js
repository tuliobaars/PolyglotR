/* ==========================================================================
   51-reports.js: PDF reports (layout helpers adapted from QuantSkill).
     progress(profile, content, course)   learner progress report
     check(result, content, profile)      skill check report, one section per skill
   Text that the standard PDF fonts cannot show (Chinese, pinyin tones, IPA)
   is embedded as images by the writer (50-pdf.js).
   ========================================================================== */
PG.reports = (function () {
  'use strict';
  var U = PG.util, E = PG.engine, t = PG.i18n.t, ml = PG.i18n.ml;
  var INK = '#1d1d1f', GREY = '#6e6e73', MUTED = '#8e8e93', LIGHT = '#f5f5f7', LINE = '#e5e5ea';
  var GOOD = '#1f9d55', BAD = '#e5484d', WARN = '#f59e0b', ACCENT = '#6366f1';
  var M = 48;

  function Flow(pdf) { this.pdf = pdf; this.top = 64; this.bottom = pdf.H - 58; this.x = M; this.w = pdf.W - 2 * M; this.y = this.top; this.onNewPage = null; }
  Flow.prototype.page = function (noHeader) { this.pdf.addPage(); this.y = this.top; if (this.onNewPage && !noHeader) this.onNewPage(this); };
  Flow.prototype.ensure = function (hh) { if (this.y + hh > this.bottom) { this.page(); return true; } return false; };
  Flow.prototype.para = function (text, o) {
    o = o || {}; var size = o.size || 10, lh = size * 1.45, self = this;
    this.pdf.wrap(text, o.font || 'R', size, o.width || this.w).forEach(function (l) { self.ensure(lh); self.pdf.text(l, o.x || self.x, self.y + lh * 0.74, { font: o.font || 'R', size: size, color: o.color || INK }); self.y += lh; });
  };
  Flow.prototype.gap = function (hh) { this.y += hh; };
  Flow.prototype.h2 = function (tx) { this.ensure(44); this.pdf.text(String(tx).toUpperCase(), this.x, this.y + 12, { font: 'B', size: 8.5, color: MUTED, spacing: 0.8 }); this.y += 22; };

  function footer(pdf, left) {
    var n = pdf.pages.length;
    pdf.pages.forEach(function (p, i) {
      pdf.page = p;
      pdf.line(M, pdf.H - 40, pdf.W - M, pdf.H - 40, { color: LINE, lw: 0.6 });
      pdf.text(left, M, pdf.H - 26, { size: 7.5, color: MUTED, maxWidth: 380 });
      pdf.text(t('report.page', { a: i + 1, b: n }), pdf.W - M, pdf.H - 26, { size: 7.5, color: MUTED, align: 'right' });
    });
  }
  function pill(pdf, text, x, y, o) {
    o = o || {}; var size = 7.5, w = pdf.width(text, 'B', size) + 12, hh = size + 7;
    pdf.rect(x, y, w, hh, { fill: o.fill || LIGHT, r: hh / 2 }); pdf.text(text, x + 6, y + hh - 4.6, { font: 'B', size: size, color: o.color || INK });
    return w;
  }
  function ringPdf(pdf, cx, cy, r, value, color, track, lw) {
    pdf.arc(cx, cy, r, 0, 359.99, { color: track || LINE, lw: lw || 6, cap: false });
    if (value > 0) pdf.arc(cx, cy, r, 0, 360 * U.clamp(value, 0, 100) / 100, { color: color, lw: lw || 6 });
  }
  function barRow(pdf, x, y, w, label, value, color, note, labelW) {
    labelW = labelW || 110;
    pdf.text(label, x, y + 8, { size: 8.5, color: INK, maxWidth: labelW - 6 });
    var bx = x + labelW, bw = w - labelW - 66;
    pdf.rect(bx, y + 1.5, bw, 8, { fill: LINE, r: 4 });
    if (value !== null && value !== undefined && value > 0) pdf.rect(bx, y + 1.5, Math.max(8, bw * U.clamp(value, 0, 1)), 8, { fill: color, r: 4 });
    pdf.text(note, x + w, y + 8.5, { size: 8.5, color: GREY, align: 'right' });
  }
  function radarPdf(pdf, cx, cy, r, axes, series) {
    var MAX = 10, n = axes.length, pt = function (i, v) { var a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + r * v / MAX * Math.cos(a), cy + r * v / MAX * Math.sin(a)]; };
    for (var lv = 2; lv <= MAX; lv += 2) pdf.polygon(axes.map(function (_, i) { return pt(i, lv); }), { stroke: lv === MAX ? '#d1d1d6' : LINE, lw: lv === MAX ? 0.9 : 0.6 });
    axes.forEach(function (ax, i) {
      var p = pt(i, MAX); pdf.line(cx, cy, p[0], p[1], { color: LINE, lw: 0.6 });
      var lp = pt(i, MAX * 1.22), al = Math.abs(lp[0] - cx) < 6 ? 'center' : lp[0] > cx ? 'left' : 'right';
      pdf.text(ax.label, lp[0], lp[1] + 3, { font: 'B', size: 8, color: ax.color || INK, align: al });
    });
    series.forEach(function (s) {
      var pts = s.values.map(function (v, i) { return pt(i, v === null || v === undefined ? 0 : U.clamp(v, 0, MAX)); });
      if (s.fill) pdf.polygon(pts, { fill: s.fill });
      pdf.polygon(pts, { stroke: s.color, lw: s.lw || 1.6, dash: s.dash });
      if (!s.dash) pts.forEach(function (p) { pdf.circle(p[0], p[1], 2.4, { fill: s.color }); });
    });
  }
  function logo(pdf, x, y, s) {
    pdf.rect(x, y, s, s, { fill: '#6366F1', r: s * 0.28 });
    pdf.rect(x, y, s * 0.5, s, { fill: '#06B6D4', r: s * 0.28 }); pdf.rect(x + s * 0.25, y, s * 0.5, s, { fill: '#4F86E8' });
    pdf.rect(x + s * 0.16, y + s * 0.26, s * 0.56, s * 0.34, { fill: '#ffffff', r: s * 0.08 });
    pdf.polygon([[x + s * 0.3, y + s * 0.58], [x + s * 0.3, y + s * 0.72], [x + s * 0.44, y + s * 0.58]], { fill: '#ffffff' });
  }
  function onColor(hex) { return U.luminance(hex) > 0.28 ? '#1d1d1f' : '#ffffff'; }
  function cover(pdf, title, who, sub, right) {
    pdf.addPage();
    pdf.rect(0, 0, pdf.W, 232, { fill: '#0b0b0f' });
    logo(pdf, M, 40, 26);
    pdf.text('PolyglotR', M + 34, 58, { font: 'B', size: 13, color: '#ffffff' });
    pdf.text(right, pdf.W - M, 58, { size: 8, color: '#8e8e93', align: 'right' });
    pdf.text(title, M, 132, { font: 'B', size: 34, color: '#ffffff' });
    pdf.text(who, M, 164, { size: 18, color: '#e5e5ea' });
    pdf.text(sub, M, 186, { size: 10, color: '#8e8e93', maxWidth: pdf.W - 2 * M });
  }
  function tiles(pdf, y, list) {
    var n = list.length, gap = 8, w = (pdf.W - 2 * M - gap * (n - 1)) / n, hh = 66;
    list.forEach(function (k, i) {
      var x = M + i * (w + gap);
      pdf.rect(x, y, w, hh, { fill: LIGHT, r: 10 });
      pdf.text(String(k[0]).toUpperCase(), x + 9, y + 15, { font: 'B', size: 6.4, color: MUTED, spacing: 0.4, maxWidth: w - 14 });
      pdf.text(k[1], x + 9, y + 39, { font: 'B', size: String(k[1]).length > 7 ? 13 : 18, color: INK, maxWidth: w - 14 });
      pdf.text(k[2] || '', x + 9, y + 55, { size: 7, color: GREY, maxWidth: w - 14 });
    });
    return y + hh;
  }
  function bandLabel(score) { return t('band.' + E.band(U.clamp(+score || 0, 0, 10)).key); }
  function f1(v) { return v === null || v === undefined || isNaN(v) ? '–' : (+v).toFixed(1); }

  // ======================================================== PROGRESS REPORT
  function progress(p, content, course) {
    var c = content, cd = p.courses[course.key] || {}, today = U.dayKey(), days = p.days || {};
    var pdf = new PG.PDF({ title: t('report.progressTitle') + ': ' + p.name, author: p.name, subject: 'PolyglotR' });
    var fl = new Flow(pdf);
    cover(pdf, t('report.progressTitle'), p.name, c.langName(course.native) + ' → ' + c.langName(course.target) + '  ·  ' + t('rank.' + E.rank(p.xp || 0)),
      U.fmtDateTime(Date.now()) + '  ·  ' + t('footer.mode.' + PG.app.state.mode));
    var words = Object.keys(cd.cards || {}).filter(function (k) { return k.charAt(0) === 'w' && cd.cards[k].reps > 0; }).length;
    var lessons = Object.keys(cd.lessons || {}).filter(function (k) { return cd.lessons[k].done; }).length;
    var ms = Object.keys(days).reduce(function (a, k) { return a + (days[k].ms || 0); }, 0);
    var n = 0, ok = 0; Object.keys(cd.skills || {}).forEach(function (k) { n += cd.skills[k].n || 0; ok += cd.skills[k].ok || 0; });
    var y = tiles(pdf, 256, [[t('prog.xp'), PG.i18n.num(p.xp || 0), t('rank.' + E.rank(p.xp || 0))], [t('prog.streak'), String(E.streak(days, today)), t('prog.best', { n: E.bestStreak(days) })],
      [t('prog.words'), String(words), t('prog.ofWords', { n: c.words.length })], [t('prog.lessons'), String(lessons), ''],
      [t('prog.minutes'), String(Math.round(ms / 60000)), ''], [t('prog.accuracy'), n ? Math.round(100 * ok / n) + '%' : '–', t('prog.answers', { n: n })]]);
    // skills
    var skills = c.skills.filter(function (s) { return s.check; }), checks = cd.checks || [], last = checks[checks.length - 1];
    pdf.text(t('prog.skills').toUpperCase(), M, y + 32, { font: 'B', size: 8.5, color: MUTED, spacing: 0.8 });
    radarPdf(pdf, 160, y + 160, 84, skills.map(function (s) { return { label: ml(s.short), color: s.color }; }), [
      { values: skills.map(function (s) { var v = (cd.skills || {})[s.id]; return v && v.n ? 10 * v.ok / v.n : 0; }), color: '#10b981', dash: last ? [3, 2.5] : null, fill: last ? null : '#dcfce7', lw: 1.4 }
    ].concat(last ? [{ values: skills.map(function (s) { var a = last.areas.filter(function (x) { return x.id === s.id; })[0]; return a ? a.score : 0; }), color: ACCENT, fill: '#e0e7ff', lw: 1.8 }] : []));
    pdf.line(80, y + 290, 100, y + 290, { color: '#10b981', dash: last ? [3, 2.5] : null, lw: 1.4 }); pdf.text(t('prog.practiceAcc'), 104, y + 293, { size: 7.5, color: GREY });
    if (last) { pdf.line(190, y + 290, 210, y + 290, { color: ACCENT, lw: 1.8 }); pdf.text(t('prog.checkScore'), 214, y + 293, { size: 7.5, color: GREY }); }
    var by = y + 52;
    c.skills.forEach(function (s) { var v = (cd.skills || {})[s.id]; barRow(pdf, 318, by, pdf.W - M - 318, ml(s.label), v && v.n ? v.ok / v.n : null, s.color, v && v.n ? Math.round(100 * v.ok / v.n) + '% · ' + v.n : '–', 86); by += 20; });
    // activity: XP per week, last 12 weeks
    var ay = y + 320;
    pdf.text(t('report.weekly').toUpperCase(), M, ay, { font: 'B', size: 8.5, color: MUTED, spacing: 0.8 });
    var weeks = [], ws = E.weekStart(today);
    for (var w = 11; w >= 0; w--) { var start = E.addDays(ws, -7 * w), sum = 0; for (var d = 0; d < 7; d++) sum += ((days[E.addDays(start, d)] || {}).xp || 0); weeks.push({ start: start, xp: sum }); }
    var goal = ((p.settings || {}).goal || 20) * 7, maxv = Math.max(goal, 1, Math.max.apply(null, weeks.map(function (x) { return x.xp; }))) * 1.1;
    var bw = (pdf.W - 2 * M) / 12, base = ay + 120;
    weeks.forEach(function (x, i) {
      var hh = 100 * x.xp / maxv, bx = M + i * bw + 6;
      if (hh > 0) pdf.rect(bx, base - hh, bw - 12, hh, { fill: x.xp >= goal ? '#22c55e' : '#a5b4fc', r: 3 });
      pdf.text(new Date(x.start + 'T12:00:00').toLocaleDateString(PG.i18n.locale(), { month: 'short', day: 'numeric' }), bx + (bw - 12) / 2, base + 12, { size: 6.5, color: MUTED, align: 'center' });
      if (x.xp) pdf.text(String(x.xp), bx + (bw - 12) / 2, base - hh - 3, { size: 6.5, color: GREY, align: 'center' });
    });
    pdf.line(M, base - 100 * goal / maxv, pdf.W - M, base - 100 * goal / maxv, { color: '#f97316', dash: [3, 3], lw: 0.8 });
    pdf.text(t('report.weeklyGoal', { n: goal }), pdf.W - M, base - 100 * goal / maxv - 4, { size: 7, color: '#f97316', align: 'right' });

    // ---- page 2: path, flashcards, checks, focus, badges
    fl.onNewPage = function (F) { pdf.text(p.name + ' · ' + t('report.progressTitle'), M, 40, { size: 8, color: MUTED }); F.y = 58; };
    fl.page();
    var ps = PG.pathState(c, course, cd);
    if (ps.objectives.length) {                                        // objectives: readiness and target skills
      fl.h2(t('prog.objectives'));
      ps.objectives.forEach(function (oid) {
        var o = c.objective[oid], r = PG.objectives.readiness(c, cd, oid, ps);
        fl.ensure(34 + 14 * r.skills.length);
        var yy = fl.y;
        pdf.circle(M + 4, yy + 6.5, 4, { fill: o.color });
        pdf.text(ml(o.title) + ' · ' + t('home.objReady', { n: r.pct }), M + 14, yy + 10, { size: 10, font: 'B' });
        pdf.text(t('prog.objUnits', { a: r.done, b: r.total }), pdf.W - M, yy + 10, { size: 8.5, color: GREY, align: 'right' });
        pdf.text(ml(o.goal), M + 14, yy + 24, { size: 8.5, color: GREY, maxWidth: fl.w - 20 });
        yy += 34;
        r.skills.forEach(function (k) {
          barRow(pdf, M + 14, yy, fl.w - 14, ml(c.skill[k.id].label), k.measured === null ? null : Math.min(1, k.measured / 10), c.skill[k.id].color,
            (k.measured === null ? '–' : PG.i18n.num(k.measured, 1)) + ' / ' + k.target, 110);
          yy += 14;
        });
        fl.y = yy + 8;
      });
      fl.gap(8);
    }
    fl.h2(t('report.path'));
    ps.units.forEach(function (u, i) {
      fl.ensure(18);
      var yy = fl.y;
      if (i % 2 === 0) pdf.rect(M - 6, yy - 2, fl.w + 12, 17, { fill: '#fafafa', r: 4 });
      pdf.circle(M + 4, yy + 6.5, 4, { fill: u.unit.color });
      pdf.text(u.unit.level + ' · ' + ml(u.unit.title), M + 14, yy + 10, { size: 8.8, font: 'B', maxWidth: 220 });
      pdf.text(t('report.lessonsOf', { a: u.doneCount, b: u.lessons.length }), M + 250, yy + 10, { size: 8.5, color: GREY });
      var rv = (cd.lessons || {})[u.unit.id + ':review'];
      pdf.text(rv ? t('report.review', { n: rv.best }) : '–', M + 350, yy + 10, { size: 8.5, color: GREY });
      pdf.text(t('path.status.' + u.status), pdf.W - M, yy + 10, { size: 8.5, font: 'B', color: u.status === 'done' ? GOOD : u.status === 'open' ? ACCENT : MUTED, align: 'right' });
      fl.y += 17;
    });
    fl.gap(14);
    fl.h2(t('nav.cards'));
    var dist = [0, 0, 0, 0, 0]; Object.keys(cd.cards || {}).forEach(function (k) { dist[E.mastery(cd.cards[k])]++; });
    var tot = dist.reduce(function (a, b) { return a + b; }, 0) || 1, xx = M, COL = ['#94a3b8', '#f97316', '#eab308', '#22c55e', '#6366f1'];
    fl.ensure(44);
    dist.forEach(function (v, m) { var ww = fl.w * v / tot; if (ww > 0) pdf.rect(xx, fl.y, ww, 10, { fill: COL[m] }); xx += ww; });
    fl.y += 22; xx = M;
    dist.forEach(function (v, m) { pdf.circle(xx + 4, fl.y - 3, 3.5, { fill: COL[m] }); var wl = pdf.text(t('mastery.' + m) + ' ' + v, xx + 11, fl.y, { size: 8, color: GREY }); xx += wl + 26; });
    fl.y += 16;
    if (checks.length) {
      fl.gap(8); fl.h2(t('prog.history'));
      var cols = [M, M + 92, M + 150];
      skills.forEach(function (s, i) { cols.push(M + 216 + i * 48); });
      pdf.text(t('report.date').toUpperCase(), cols[0], fl.y, { font: 'B', size: 6.8, color: MUTED }); pdf.text(t('check.overall').toUpperCase(), cols[1], fl.y, { font: 'B', size: 6.8, color: MUTED });
      skills.forEach(function (s, i) { pdf.text(ml(s.short).toUpperCase(), cols[3 + i], fl.y, { font: 'B', size: 6.8, color: s.color, maxWidth: 46 }); });
      fl.y += 8;
      checks.slice(-8).forEach(function (x) {
        fl.ensure(16);
        pdf.text(U.fmtDate(x.finishedAt), cols[0], fl.y + 10, { size: 8.5 });
        pdf.text(f1(x.overall) + ' · ' + bandLabel(x.overall), cols[1], fl.y + 10, { size: 8.5, font: 'B' });
        skills.forEach(function (s, i) { var a = x.areas.filter(function (z) { return z.id === s.id; })[0]; pdf.text(a ? f1(a.score) : '–', cols[3 + i], fl.y + 10, { size: 8.5, color: GREY }); });
        fl.y += 16;
      });
    }
    var weak = Object.keys(cd.topics || {}).map(function (k) { var v = cd.topics[k]; return { k: k, n: v.n, p: v.ok / v.n }; }).filter(function (x) { return x.n >= 3 && x.p < 0.8; }).sort(function (a, b) { return a.p - b.p; }).slice(0, 6);
    if (weak.length) {
      fl.gap(10); fl.h2(t('check.focus'));
      weak.forEach(function (x) { fl.ensure(20); var tp = c.topic[x.k], u = c.unit[x.k]; barRow(pdf, M, fl.y, fl.w, tp ? ml(tp.title) : u ? ml(u.title) : x.k, x.p, '#f97316', Math.round(x.p * 100) + '% · ' + x.n, 220); fl.y += 19; });
    }
    var earned = PG.learner.ACH.filter(function (a) { return (p.badges || {})[a[0]]; });
    if (earned.length) {
      fl.gap(10); fl.h2(t('prog.badges'));
      var bx = M; fl.ensure(20);
      earned.forEach(function (a) { var lab = t('ach.' + a[0]), ww = pdf.width(lab, 'B', 7.5) + 12; if (bx + ww > pdf.W - M) { bx = M; fl.y += 16; fl.ensure(20); } pill(pdf, lab, bx, fl.y, { fill: '#eef2ff', color: '#4338ca' }); bx += ww + 5; });
      fl.y += 20;
    }
    footer(pdf, 'PolyglotR · ' + t('report.progressTitle') + ' · ' + p.name + ' · ' + U.fmtDate(Date.now()));
    return pdf.toBlob();
  }

  // =========================================================== CHECK REPORT
  function describe(c, item, co) {
    var disp = PG.Content.disp, k = item.kind, w = c.word[item.ref], s = c.sentence[item.ref], i = c.idiom[item.ref], ex = c.exercise[item.ref];
    if (k === 'vm' && w) return t('ex.meaning') + ' ' + w.t[co.target];
    if ((k === 'vr' || k === 'vt') && w) return t('ex.recall') + ' ' + w.t[co.native];
    if (k === 'lw' && w) return t('ex.listen') + ' [' + w.t[co.target] + ']';
    if (k === 'lm' && s) return t('ex.listenMeaning') + ' [' + disp(s.t[co.target], co.target) + ']';
    if ((k === 'im' || k === 'ic') && i) return i.text;
    if (ex) return (ex.prompt ? disp(ex.prompt, co.target) + ' ' : '') + (ml(ex.q) || '') + (ex.audio && !ex.prompt ? ' [' + ex.audio + ']' : '');
    return item.id;
  }
  function optText(c, item, o, co) {
    var k = item.kind, w = c.word[o], s = c.sentence[o], i = c.idiom[o];
    if (k === 'vm' && w) return w.t[co.native];
    if ((k === 'vr' || k === 'lw') && w) return w.t[co.target];
    if (k === 'lm' && s) return PG.Content.disp(s.t[co.native], co.native);
    if (k === 'im' && i) return ml(i.meaning, co.native);
    if (k === 'tone') return t('tone.' + o.charAt(1));
    if (o.charAt(0) === '@' && c.word[o.slice(1)]) return c.word[o.slice(1)].t[co.native];
    return o;
  }
  function check(result, content, p) {
    var c = content, ck = result.check, S = result.summary, comp = result.compact;
    var co = { native: ck.native || (ck.course || '').split('>')[0], target: ck.target || (ck.course || '').split('>')[1] };
    var areas = S ? S.areas : comp.areas, overall = S ? S.overall.score : comp.overall;
    var pdf = new PG.PDF({ title: t('report.checkTitle') + ': ' + p.name, author: p.name, subject: 'PolyglotR' });
    var fl = new Flow(pdf);
    cover(pdf, t('report.checkTitle'), p.name, c.langName(co.native) + ' → ' + c.langName(co.target) + '  ·  ' + t('check.len.' + (ck.length || 'standard')) + (result.server && result.server.verified ? '  ·  ' + t('check.verifiedShort') : ''),
      U.fmtDateTime(ck.finishedAt || Date.now()) + '  ·  ' + t('footer.mode.' + (result.mode || PG.app.state.mode)));
    var y = 256;
    y = tiles(pdf, y, [[t('check.overall'), f1(overall) + ' / 10', bandLabel(overall)],
      [t('check.selfVs'), S && S.overall.gapMean !== null ? (S.overall.gapMean > 0 ? '+' : '') + f1(S.overall.gapMean) : '–', ''],
      [t('check.calibration'), t('cal.' + (S ? S.calibration.label : comp.calibration)), ''],
      ['XP', '+' + (S ? S.xp : comp.xp || 0), S ? t('check.bestStreak', { n: S.bestStreak }) : '']]);
    if (areas.length >= 3) {
      radarPdf(pdf, 160, y + 150, 84, areas.map(function (a) { var s = c.skill[a.id]; return { label: ml(s.short), color: s.color }; }), [
        { values: areas.map(function (a) { return a.selfRating || 0; }), color: '#8e8e93', dash: [3, 2.5], lw: 1.2 },
        { values: areas.map(function (a) { return a.score; }), color: ACCENT, fill: '#e0e7ff', lw: 1.8 }]);
      pdf.line(80, y + 282, 100, y + 282, { color: '#8e8e93', dash: [3, 2.5], lw: 1.2 }); pdf.text(t('check.selfRating'), 104, y + 285, { size: 7.5, color: GREY });
      pdf.line(190, y + 282, 210, y + 282, { color: ACCENT, lw: 1.8 }); pdf.text(t('check.measured'), 214, y + 285, { size: 7.5, color: GREY });
    }
    var ty = y + 40, cols = [318, 408, 440, 480];
    [t('report.skill'), t('report.self'), t('report.score'), t('report.band')].forEach(function (h0, i) { pdf.text(h0.toUpperCase(), cols[i], ty, { font: 'B', size: 6.8, color: MUTED }); });
    ty += 8;
    areas.forEach(function (a, i) {
      var s = c.skill[a.id], ry = ty + i * 24;
      if (i % 2 === 0) pdf.rect(cols[0] - 6, ry, pdf.W - M - cols[0] + 12, 24, { fill: '#fafafa', r: 5 });
      pdf.circle(cols[0] + 4, ry + 12, 4, { fill: s.color });
      pdf.text(ml(s.label), cols[0] + 12, ry + 15, { font: 'B', size: 8.5, maxWidth: 80 });
      pdf.text(a.selfRating === null || a.selfRating === undefined ? '–' : String(a.selfRating), cols[1], ry + 15, { size: 8.5 });
      pdf.text(f1(a.score), cols[2], ry + 15, { size: 8.5, font: 'B' });
      pdf.text(bandLabel(a.score), cols[3], ry + 15, { size: 8.5, color: GREY, maxWidth: pdf.W - M - cols[3] });
    });
    pdf.text(t('check.disclaimer'), M, pdf.H - 70, { size: 7, color: MUTED, maxWidth: pdf.W - 2 * M });
    // one section per skill (needs the full result kept on this device)
    if (S) S.areas.forEach(function (a) {
      var s = c.skill[a.id], col = s.color, fg = onColor(col);
      fl.onNewPage = function (F) { pdf.rect(0, 0, pdf.W, 34, { fill: col }); pdf.text(ml(s.label), M, 22, { font: 'B', size: 10, color: fg }); F.y = 52; };
      fl.page(true);
      pdf.rect(0, 0, pdf.W, 110, { fill: col });
      pdf.text(ml(s.label), M, 54, { font: 'B', size: 24, color: fg });
      pdf.text(bandLabel(a.score) + ' · ' + t('check.range', { s: f1(a.score), a: f1(a.ciLow), b: f1(a.ciHigh) }), M, 80, { size: 11, color: fg });
      ringPdf(pdf, pdf.W - M - 34, 55, 30, a.score * 10, fg, U.mix(col, fg === '#ffffff' ? '#ffffff' : '#000000', 0.3), 7);
      pdf.text(f1(a.score), pdf.W - M - 34, 61, { font: 'B', size: 15, color: fg, align: 'center' });
      fl.y = 130;
      fl.para(ml((c.descriptors[a.id] || [])[E.band(a.score).n - 1]), { size: 9.5 });
      if (a.selfRating !== null) fl.para(t('report.selfLine', { n: a.selfRating, band: t('band.' + E.band(a.selfRating).key) }) + ' ' + ml((c.descriptors[a.id] || [])[E.band(a.selfRating).n - 1]), { size: 9, color: GREY });
      fl.gap(8); fl.h2(t('check.byTopic'));
      a.byTopic.forEach(function (x) { fl.ensure(20); var tp = c.topic[x.key], u = c.unit[x.key]; barRow(pdf, M, fl.y, fl.w, tp ? ml(tp.title) : u ? ml(u.title) : x.key, x.mean, col, Math.round(x.mean * 100) + '% · ' + x.n, 230); fl.y += 19; });
      fl.gap(8); fl.h2(t('report.answers'));
      ck.responses.filter(function (r) { return r.area === a.id; }).forEach(function (r, i) {
        var item = c.checkItems.filter(function (x) { return x.id === r.itemId; })[0]; if (!item) return;
        var your = r.confidence === 'none' ? t('stake.none') : item.type === 'single' ? optText(c, item, item.options[r.response.choice], co) : item.type === 'order' ? r.response.order.map(function (k) { return item.options[k]; }).join(' ') : r.response.text;
        var right = item.type === 'single' ? optText(c, item, item.options[+item.answer], co) : item.type === 'order' ? String(item.answer).split('|').map(function (k) { return item.options[+k]; }).join(' ') : String(item.answer).split('|')[0];
        var lines = pdf.wrap((i + 1) + '. ' + describe(c, item, co), 'B', 8.8, fl.w - 60);
        fl.ensure(16 + lines.length * 12 + 26);
        var kind = r.score >= 0.999 ? GOOD : r.score > 0 ? WARN : r.confidence === 'none' ? MUTED : BAD;
        pdf.circle(M + 5, fl.y + 6, 4, { fill: kind });
        lines.forEach(function (l) { pdf.text(l, M + 16, fl.y + 9, { font: 'B', size: 8.8 }); fl.y += 12; });
        pdf.text(t('report.yours') + ' ' + (your || '–') + '  ·  ' + t('stake.' + r.confidence), M + 16, fl.y + 8, { size: 8.2, color: GREY, maxWidth: fl.w - 20 });
        fl.y += 12;
        if (r.score < 0.999) { pdf.text(t('fb.answer') + ' ' + right, M + 16, fl.y + 8, { size: 8.2, color: GOOD, font: 'B', maxWidth: fl.w - 20 }); fl.y += 12; }
        fl.y += 6;
      });
    });
    fl.onNewPage = null;
    fl.page(true);
    pdf.rect(0, 0, pdf.W, 90, { fill: '#0b0b0f' });
    pdf.text(t('report.method'), M, 56, { font: 'B', size: 19, color: '#ffffff' });
    fl.y = 116;
    ['report.m1', 'report.m2', 'report.m3', 'report.m4'].forEach(function (k) { fl.para(t(k), { size: 9.5 }); fl.gap(6); });
    footer(pdf, 'PolyglotR · ' + t('report.checkTitle') + ' · ' + p.name + ' · ' + U.fmtDate(ck.finishedAt || Date.now()));
    return pdf.toBlob();
  }

  return { progress: progress, check: check };
})();
