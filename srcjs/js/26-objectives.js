/* ==========================================================================
   26-objectives.js: learning objectives (objectives.tsv). Each objective is a
   special path: its focus units (with its mission unit) come first, ordered by
   level, and the rest of the course follows as "more to explore". Objectives
   also say which skills matter most (practice leans towards them) and which
   skill-check scores mean "ready" (readiness on Home and Progress).
   Per course the learner keeps: objectives [ids], plan {level, deadline} and
   placement {level, checkId, at} (from the positioning test).
   ========================================================================== */
PG.objectives = (function () {
  'use strict';
  var LEVELS = ['A1', 'A2', 'B1', 'B2'];
  function lv(u) { var i = LEVELS.indexOf(u.level); return i < 0 ? 9 : i; }

  function all(content) { return content.objectives || []; }
  /** The course's objectives that exist in this curriculum. */
  function chosen(content, cd) { return ((cd && cd.objectives) || []).filter(function (id) { return content.objective && content.objective[id]; }); }

  /**
   * Unit order of a course's path. No objective: the general path. With objectives: their units (the
   * union, sorted by level, then by their rank in the objectives' lists) and then every other unit.
   * Returns {ids, focus: {unitId: true}, by: {unitId: [objectiveIds]}, nFocus}.
   */
  function order(content, ids) {
    var general = content.pathUnits().map(function (u) { return u.id; });
    if (!ids || !ids.length) return { ids: general, focus: {}, by: {}, nFocus: 0 };
    var rank = {}, by = {};
    ids.forEach(function (oid, k) {
      content.objective[oid].units.forEach(function (u, r) {
        var sc = r + k * 0.01;
        if (rank[u] === undefined || sc < rank[u]) rank[u] = sc;
        (by[u] = by[u] || []).push(oid);
      });
    });
    var focusIds = Object.keys(rank).sort(function (a, b) {
      var ua = content.unit[a], ub = content.unit[b];
      return lv(ua) - lv(ub) || rank[a] - rank[b] || ua.index - ub.index;
    });
    var focus = {}; focusIds.forEach(function (u) { focus[u] = true; });
    return { ids: focusIds.concat(general.filter(function (u) { return !focus[u]; })), focus: focus, by: by, nFocus: focusIds.length };
  }

  /** Skill emphasis of a set of objectives: {skill: summed weight 0-3 per objective}. */
  function weights(content, ids) {
    var w = {};
    (ids || []).forEach(function (id) { var o = content.objective[id]; if (o) Object.keys(o.skills).forEach(function (k) { w[k] = (w[k] || 0) + (+o.skills[k] || 0); }); });
    return w;
  }
  function topSkills(content, ids, n) {
    var w = weights(content, ids);
    return Object.keys(w).filter(function (k) { return w[k] > 0; }).sort(function (a, b) { return w[b] - w[a]; }).slice(0, n || 3);
  }
  /** Recommended practice modes (in the objectives' order, no duplicates). */
  function practice(content, ids) {
    var out = [];
    (ids || []).forEach(function (id) { var o = content.objective[id]; if (o) o.practice.forEach(function (m) { if (out.indexOf(m) < 0) out.push(m); }); });
    return out;
  }

  /**
   * How ready the learner is for an objective: 60% its units passed, 40% its target skill-check scores
   * (when a check exists; otherwise units only). Returns {pct, done, total, skills[], measured, next}.
   */
  function readiness(content, cd, oid, ps) {
    var o = content.objective[oid]; if (!o) return null;
    var doneSet = {}; (ps.doneUnits || []).concat(ps.testedOut || []).forEach(function (u) { doneSet[u] = true; });   // units below a placement count as known
    var done = o.units.filter(function (u) { return doneSet[u]; }).length, total = o.units.length;
    var checks = cd.checks || [], last = checks[checks.length - 1];
    var skills = Object.keys(o.target).map(function (k) {
      var a = last ? (last.areas || []).filter(function (x) { return x.id === k; })[0] : null;
      var m = a && a.score !== null && a.score !== undefined ? +a.score : null, tg = +o.target[k];
      return { id: k, target: tg, measured: m, ratio: m === null || !tg ? null : Math.min(1, m / tg) };
    });
    var got = skills.filter(function (s) { return s.ratio !== null; });
    var unitPart = total ? done / total : 0, skillPart = got.length ? got.reduce(function (a, s) { return a + s.ratio; }, 0) / got.length : null;
    var pct = Math.round(100 * (skillPart === null ? unitPart : 0.6 * unitPart + 0.4 * skillPart));
    var next = o.units.filter(function (u) { return !doneSet[u]; })[0] || null;
    return { id: oid, pct: pct, done: done, total: total, skills: skills, measured: got.length > 0, next: next };
  }

  /** Pace towards a deadline: units still to pass in the focus path and how many per week that takes. */
  function pace(content, cd, ps, today) {
    var plan = cd.plan || {}, ord = order(content, chosen(content, cd));
    var known = (ps.doneUnits || []).concat(ps.testedOut || []);
    var left = ord.ids.slice(0, ord.nFocus || ord.ids.length).filter(function (u) { return known.indexOf(u) < 0; }).length;
    if (!plan.deadline) return { left: left, weeks: null, perWeek: null, deadline: null };
    var days = Math.max(1, PG.engine.daysBetween(today, plan.deadline)), weeks = Math.max(1, days / 7);
    return { left: left, weeks: Math.round(weeks), perWeek: Math.round(10 * left / weeks) / 10, deadline: plan.deadline, late: PG.engine.daysBetween(today, plan.deadline) < 0 };
  }

  /**
   * What a placement opens: every unit below the placed level ('A1+' = the first half of the A1 units of the
   * path) and the first unit at that level, the frontier. Returns {open: {unitId: true}, frontier}.
   */
  function placementOpen(content, ids, level) {
    var rankOf = { 'A1+': 0.5, A2: 1, B1: 2, B2: 3 }[level], open = {}, frontier = null;
    if (rankOf === undefined) return { open: open, frontier: null };
    var a1 = ids.filter(function (id) { return content.unit[id].level === 'A1'; }), half = a1.slice(0, Math.floor(a1.length / 2));
    ids.forEach(function (id) {
      var below = lv(content.unit[id]) < rankOf && (level !== 'A1+' || half.indexOf(id) >= 0);
      if (below) open[id] = true; else if (!frontier) frontier = id;
    });
    if (frontier) open[frontier] = true;
    return { open: open, frontier: frontier };
  }
  /** The level a check's overall score places the learner at (same cut-offs as the skill check's suggestion). */
  function levelFor(score) { return score === null || score === undefined ? null : score >= 8 ? 'B2' : score >= 6 ? 'B1' : score >= 4 ? 'A2' : score >= 2.6 ? 'A1+' : null; }

  return { all: all, chosen: chosen, order: order, weights: weights, topSkills: topSkills, practice: practice, readiness: readiness,
    pace: pace, placementOpen: placementOpen, levelFor: levelFor, LEVELS: LEVELS };
})();
