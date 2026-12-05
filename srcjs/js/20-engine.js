/* ==========================================================================
   20-engine.js: pure logic, no DOM (loaded as is by the Node tests).
     names (profiles), typed-answer grading (accents, pinyin tones), check grading,
     3PL IRT + EAP, the 0-10 scale and its CEFR-style bands, adaptive selection,
     confidence stakes and calibration (adapted from QuantSkill), spaced
     repetition, lesson results and path unlocking, streaks, pronunciation match
     and profile merging.
   Mirrored in R (R/engine.R, R/profiles.R) wherever the server needs the same
   answer; tests/fixtures/parity.json keeps both identical.
   ========================================================================== */
(function (root, factory) {
  var E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else root.PG.engine = E;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------ names
  var NAME_RE = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _'\u2019-]{0,29}$/u;
  function cleanName(s) { return String(s === null || s === undefined ? '' : s).replace(/[\p{Z}\s]+/gu, ' ').trim(); }
  function nameKey(s) { return cleanName(s).toLowerCase(); }
  function validName(s) { return NAME_RE.test(cleanName(s)); }

  // ------------------------------------------------------------ typed answers
  var FOLD_FROM = 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿāēīōūǎěǐǒǔǖǘǚǜ', FOLD_TO = 'aaaaaaceeeeiiiinooooouuuuyyaeiouaeiouuuuu';
  var FOLD = {}; for (var fi = 0; fi < FOLD_FROM.length; fi++) FOLD[FOLD_FROM.charAt(fi)] = FOLD_TO.charAt(fi);
  // letters written two ways (German ß, French œ), Arabic hamza seats, alif maqsura and ta marbuta,
  // Hindi candrabindu and nukta: "nearly right" (half a point), like a missing accent
  var FOLD2 = { 'ß': 'ss', 'œ': 'oe', 'æ': 'ae', 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي', 'ँ': 'ं', '़': '' };
  Object.keys(FOLD2).forEach(function (k) { FOLD[k] = FOLD2[k]; });
  function fold(s) { return String(s).toLowerCase().replace(/[^\u0000-\u007f]/g, function (c) { return c in FOLD ? FOLD[c] : c; }); }

  var TONES = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', 'ü': 'ǖǘǚǜ' };
  function pinyinSyllable(y) {
    var tone = +y.charAt(y.length - 1), b = y.slice(0, -1).replace(/u:|v/g, 'ü');
    if (tone === 0 || tone === 5) return b;
    var ch = b.split(''), low = b.toLowerCase().split(''), vow = [];
    low.forEach(function (c, i) { if ('aeiouü'.indexOf(c) >= 0) vow.push(i); });
    if (!vow.length) return b;
    var k = low.indexOf('a') >= 0 ? low.indexOf('a') : low.indexOf('e') >= 0 ? low.indexOf('e')
      : low.join('').indexOf('ou') >= 0 ? low.indexOf('o') : vow[vow.length - 1];
    var mark = TONES[low[k]].charAt(tone - 1);
    ch[k] = ch[k] === low[k] ? mark : mark.toUpperCase();
    return ch.join('');
  }
  /** 'ni3 hao3' -> 'nǐ hǎo'; only whole tokens made of pinyin syllables with tone digits are touched. */
  function pinyinMarks(s) {
    return String(s).split(' ').map(function (tok) {
      if (!/^(?:[A-Za-züÜ:]+[0-5])+$/.test(tok)) return tok;
      return tok.match(/[A-Za-züÜ:]+[0-5]/g).map(pinyinSyllable).join('');
    }).join(' ');
  }
  function normText(s) {
    s = String(s === null || s === undefined ? '' : s).normalize('NFC').replace(/[\p{Z}\s]+/gu, ' ').replace(/['\u2019\u2018`]/g, '');
    // marks learners' keyboards leave out: Arabic short vowels and tatweel, Hebrew points, Russian stress accents; ё = е
    s = s.replace(/[\u064B-\u065F\u0670\u0640\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0300\u0301]/g, '').replace(/ё/g, 'е').replace(/Ё/g, 'Е');
    s = pinyinMarks(s.trim()).toLowerCase();
    return s.replace(/[\p{P}\p{S}]+/gu, '').replace(/[\p{Z}\s]+/gu, ' ').trim();
  }
  function nospace(s) { return s.replace(/ /g, ''); }
  /** Check grading of a typed answer: 1 exact (case, punctuation, spacing ignored), 0.5 accents/tones only, else 0. */
  function gradeText(accepted, typed) {
    var acc = (Array.isArray(accepted) ? accepted : String(accepted || '').split('|')).filter(function (a) { return String(a).trim(); });
    var tt = normText(typed);
    if (!tt || !acc.length) return { score: 0, match: 'none' };
    var a = acc.map(normText);
    if (a.some(function (x) { return nospace(x) === nospace(tt); })) return { score: 1, match: 'exact' };
    if (a.some(function (x) { return nospace(fold(x)) === nospace(fold(tt)); })) return { score: 0.5, match: 'accents' };
    return { score: 0, match: 'none' };
  }
  function lev(a, b) {
    a = Array.from(a); b = Array.from(b);
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev.push(j);
    for (i = 0; i < a.length; i++) {
      cur = [i + 1];
      for (j = 0; j < b.length; j++) cur.push(Math.min(prev[j + 1] + 1, cur[j] + 1, prev[j] + (a[i] === b[j] ? 0 : 1)));
      prev = cur;
    }
    return prev[b.length];
  }
  /** Practice grading is friendlier: accents/tones and one typo in a long answer count as right, with a note. */
  function practiceText(accepted, typed) {
    var g = gradeText(accepted, typed);
    if (g.match === 'exact') return { ok: true, note: '' };
    if (g.match === 'accents') return { ok: true, note: 'accents' };
    var tt = nospace(fold(normText(typed)));
    var close = (Array.isArray(accepted) ? accepted : String(accepted).split('|')).some(function (a) {
      var x = nospace(fold(normText(a)));
      return x.length >= 5 && lev(x, tt) <= 1;
    });
    return close ? { ok: true, note: 'typo' } : { ok: false, note: '' };
  }

  // --------------------------------------------------------- check grading
  /** item: {type: 'single'|'order'|'text', answer}; response: {choice}|{order:[]}|{text}|{dontKnow:true}. */
  function grade(item, response) {
    var score = 0;
    if (response && !response.dontKnow) {
      if (item.type === 'single') {
        score = +response.choice === +item.answer && response.choice !== null && response.choice !== undefined ? 1 : 0;
      } else if (item.type === 'order') {
        var key = String(item.answer).split('|').map(Number), ord = (response.order || []).map(Number);
        var pos = {}; ord.forEach(function (x, i) { pos[x] = i; });
        var n = key.length, conc = 0, tot = 0;
        for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) { tot++; if (pos[key[i]] !== undefined && pos[key[j]] !== undefined && pos[key[i]] < pos[key[j]]) conc++; }
        var exact = ord.length === n && ord.every(function (x, k) { return x === key[k]; });
        score = exact ? 1 : Math.max(0, 2 * (conc / Math.max(tot, 1)) - 1);
      } else if (item.type === 'text') {
        score = gradeText(item.answer, response.text).score;
      }
    }
    score = round(Math.max(0, Math.min(1, score)), 3);
    return { score: score, correct: score >= 0.999, partial: score > 0 && score < 0.999 };
  }

  // ---------------------------------------------------------------- IRT (3PL)
  var PRIOR = { mu: 0, sd: 1.25 };
  function logistic(x) { return 1 / (1 + Math.exp(-x)); }
  function prob(theta, it) { return it.c + (1 - it.c) * logistic(it.a * (theta - it.b)); }
  function info(theta, it) {
    var p = prob(theta, it), q = 1 - p;
    if (p <= 0 || q <= 0) return 0;
    var r = (p - it.c) / (1 - it.c);
    return it.a * it.a * r * r * (q / p);
  }
  var GRID = (function () { var g = []; for (var x = -4; x <= 4.0001; x += 0.05) g.push(Math.round(x * 100) / 100); return g; })();
  function eap(responses, prior) {
    prior = prior || PRIOR;
    var lp = GRID.map(function (th) {
      var z = (th - prior.mu) / prior.sd, l = -0.5 * z * z;
      for (var k = 0; k < responses.length; k++) {
        var r = responses[k]; if (r.score === null || r.score === undefined) continue;
        var p = Math.min(1 - 1e-9, Math.max(1e-9, prob(th, r)));
        l += r.score * Math.log(p) + (1 - r.score) * Math.log(1 - p);
      }
      return l;
    });
    var mx = Math.max.apply(null, lp), w = lp.map(function (v) { return Math.exp(v - mx); });
    var sw = w.reduce(function (s, v) { return s + v; }, 0), m = 0, v2 = 0, i;
    for (i = 0; i < GRID.length; i++) m += GRID[i] * w[i] / sw;
    for (i = 0; i < GRID.length; i++) v2 += (GRID[i] - m) * (GRID[i] - m) * w[i] / sw;
    return { theta: round(m, 3), se: round(Math.sqrt(v2), 3) };
  }
  // Ability -> score 0-10, piecewise linear; five two-point bands with indicative CEFR labels.
  var SCALE = [[-2.5, 0], [-1.0, 2], [-0.25, 4], [0.8, 6], [1.5, 8], [2.5, 10]];
  var BANDS = [{ n: 1, key: 'starter', cefr: 'Pre-A1' }, { n: 2, key: 'a1', cefr: 'A1' }, { n: 3, key: 'a2', cefr: 'A2' },
    { n: 4, key: 'b1', cefr: 'B1' }, { n: 5, key: 'b2', cefr: 'B2' }];
  function score10(theta) {
    if (theta === null || theta === undefined || isNaN(theta)) return null;
    if (theta <= SCALE[0][0]) return 0;
    if (theta >= SCALE[SCALE.length - 1][0]) return 10;
    for (var i = 0; i < SCALE.length - 1; i++) {
      var a = SCALE[i], b = SCALE[i + 1];
      if (theta <= b[0]) return round(a[1] + (theta - a[0]) / (b[0] - a[0]) * (b[1] - a[1]), 1);
    }
    return 10;
  }
  function band(score) { return BANDS[Math.max(0, Math.min(4, Math.floor(score / 2 + 1e-9)))]; }
  function scoreOf(rs, self) {
    var est = eap(rs), sc = score10(est.theta), b = band(sc), has = self !== null && self !== undefined && self !== '';
    return { n: rs.length, theta: est.theta, se: est.se, score: sc, ciLow: score10(est.theta - 1.96 * est.se), ciHigh: score10(est.theta + 1.96 * est.se),
      level: b.n, band: b.key, accuracy: rs.length ? round(mean(rs.map(function (r) { return r.score; })), 3) : 0,
      selfRating: has ? +self : null, gap: has ? round(+self - sc, 1) : null };
  }

  // ------------------------------------------------------- adaptive selection
  /** Next item: the level tier with the most information at the current estimate, then the least-used topic. */
  function selectNext(pool, answered, rng) {
    var used = {}; answered.forEach(function (r) { used[r.itemId] = 1; });
    var cand = pool.filter(function (it) { return !used[it.id]; });
    if (!cand.length) return null;
    var est = eap(answered).theta, tiers = {};
    cand.forEach(function (it) { (tiers[it.level] = tiers[it.level] || []).push(it); });
    var best = null, bestInfo = -1;
    Object.keys(tiers).sort().forEach(function (d) {
      var m = tiers[d].reduce(function (s, it) { return s + info(est, it); }, 0) / tiers[d].length;
      if (m > bestInfo + 1e-9) { bestInfo = m; best = d; }
    });
    var list = tiers[best], use = {};
    answered.forEach(function (r) { use[r.topic] = (use[r.topic] || 0) + 1; });
    var minUse = Math.min.apply(null, list.map(function (it) { return use[it.topic] || 0; }));
    var fresh = list.filter(function (it) { return (use[it.topic] || 0) === minUse; });
    return fresh[Math.floor((rng || Math.random)() * fresh.length)];
  }

  // ----------------------------------------------------- stakes and calibration
  var CONF = {
    low: { key: 'low', gain: 1, loss: 0, p: 0.45 }, mid: { key: 'mid', gain: 2, loss: -2, p: 0.75 },
    high: { key: 'high', gain: 3, loss: -6, p: 0.92 }, none: { key: 'none', gain: 0, loss: 0, p: 0 }
  };
  var LEVEL_XP = { A1: 2, A2: 3, B1: 4, B2: 5 };
  var LENGTHS = { quick: 5, standard: 8, deep: 12 };
  function xpFor(score, conf, level, streak) {
    var c = CONF[conf] || CONF.none, base = LEVEL_XP[level] || 2;
    if (conf === 'none') return 0;
    var xp = base * (score * c.gain + (1 - score) * c.loss);
    if (score >= 0.999 && streak >= 3) xp += 1;
    return Math.round(xp);
  }
  function calibration(resps) {
    var rated = resps.filter(function (r) { return r.confidence && r.confidence !== 'none'; }), buckets = {};
    ['low', 'mid', 'high'].forEach(function (k) {
      var rs = rated.filter(function (r) { return r.confidence === k; });
      buckets[k] = { n: rs.length, accuracy: rs.length ? round(mean(rs.map(function (r) { return r.score; })), 3) : null };
    });
    var dk = resps.filter(function (r) { return r.confidence === 'none'; }).length;
    if (!rated.length) return { n: 0, buckets: buckets, overconfidence: null, label: 'unknown', dontKnow: dk };
    var mc = mean(rated.map(function (r) { return CONF[r.confidence].p; })), ms = mean(rated.map(function (r) { return r.score; }));
    var oc = round(mc - ms, 3);
    return { n: rated.length, buckets: buckets, meanConfidence: round(mc, 3), meanScore: round(ms, 3), overconfidence: oc,
      label: rated.length < 5 ? 'unknown' : oc > 0.1 ? 'over' : oc < -0.1 ? 'under' : 'good', dontKnow: dk };
  }
  function groupMean(rs, key) {
    var g = {}; rs.forEach(function (r) { (g[r[key]] = g[r[key]] || []).push(r.score); });
    return Object.keys(g).map(function (k) { return { key: k, n: g[k].length, mean: round(mean(g[k]), 3) }; });
  }
  /** Summary of a finished skill check: one 0-10 score per area (with 95% range and band), overall, calibration. */
  function summarizeCheck(check) {
    var areas = [];
    (check.areas || []).forEach(function (a) {
      var rs = check.responses.filter(function (r) { return r.area === a; });
      if (!rs.length) return;
      var sc = scoreOf(rs, check.selfRatings ? check.selfRatings[a] : null);
      sc.id = a; sc.correct = rs.filter(function (r) { return r.score >= 0.999; }).length;
      sc.byTopic = groupMean(rs, 'topic').sort(function (x, y) { return x.mean - y.mean; });
      sc.byLevel = groupMean(rs, 'level');
      sc.calibration = calibration(rs);
      sc.xp = rs.reduce(function (s, r) { return s + (r.xp || 0); }, 0);
      areas.push(sc);
    });
    var all = check.responses, best = 0, st = 0;
    all.forEach(function (r) { if (r.score >= 0.999) { st++; best = Math.max(best, st); } else st = 0; });
    var rated = areas.filter(function (a) { return a.selfRating !== null; });
    var os = areas.length ? round(mean(areas.map(function (a) { return a.score; })), 1) : null;
    return {
      scale: '0-10', areas: areas,
      overall: areas.length ? { score: os, level: band(os).n, band: band(os).key, n: all.length,
        accuracy: round(mean(all.map(function (r) { return r.score; })), 3),
        gapMean: rated.length ? round(mean(rated.map(function (a) { return a.gap; })), 1) : null } : null,
      calibration: calibration(all), bestStreak: best,
      xp: Math.max(0, all.reduce(function (s, r) { return s + (r.xp || 0); }, 0)),
      timeMs: all.reduce(function (s, r) { return s + (r.timeMs || 0); }, 0)
    };
  }

  // --------------------------------------------------------- spaced repetition
  // A day-based SM-2 variant. Ratings: again | hard | good | easy. Cards: {due, ivl, ease, reps, lapses, last}.
  var MAX_IVL = 365;
  function addDays(key, n) { var p = key.split('-'); var d = new Date(Date.UTC(+p[0], p[1] - 1, +p[2] + n)); return d.toISOString().slice(0, 10); }
  function daysBetween(a, b) { var pa = a.split('-'), pb = b.split('-'); return Math.round((Date.UTC(+pb[0], pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], pa[1] - 1, +pa[2])) / 864e5); }
  function newCard(today) { return { due: today, ivl: 0, ease: 2.5, reps: 0, lapses: 0, last: '' }; }
  function nextIvl(c, rating) {
    var ivl = c.ivl || 0, ease = c.ease || 2.5, reps = c.reps || 0;
    if (rating === 'again') return 0;
    if (rating === 'hard') return reps === 0 ? 1 : Math.max(ivl + 1, Math.round(ivl * 1.2));
    if (rating === 'good') return reps === 0 ? 1 : reps === 1 ? 3 : Math.max(ivl + 1, Math.round(ivl * ease));
    return reps === 0 ? 3 : reps === 1 ? 5 : Math.max(ivl + 2, Math.round(ivl * ease * 1.3));
  }
  function srsNext(card, rating, today) {
    var c = Object.assign(newCard(today), card || {}), ease = c.ease || 2.5;
    var ivl = Math.min(MAX_IVL, nextIvl(c, rating));
    if (rating === 'again') { ease = Math.max(1.3, ease - 0.2); return { due: today, ivl: 0, ease: round(ease, 2), reps: 0, lapses: (c.lapses || 0) + 1, last: today }; }
    if (rating === 'hard') ease = Math.max(1.3, ease - 0.15);
    if (rating === 'easy') ease = ease + 0.15;
    return { due: addDays(today, ivl), ivl: ivl, ease: round(ease, 2), reps: (c.reps || 0) + 1, lapses: c.lapses || 0, last: today };
  }
  function srsPreview(card, today) {
    var o = {}; ['again', 'hard', 'good', 'easy'].forEach(function (r) { o[r] = Math.min(MAX_IVL, nextIvl(Object.assign(newCard(today), card || {}), r)); }); return o;
  }
  /** Estimated chance (0-1) of still knowing a card today (half-life = its interval). */
  function strength(card, today) {
    if (!card || !card.reps) return 0;
    var el = Math.max(0, daysBetween(card.last || today, today)), hl = Math.max(1, card.ivl || 1);
    return round(Math.pow(2, -el / hl), 3);
  }
  /** 0 new · 1 learning · 2 familiar · 3 known · 4 mastered */
  function mastery(card) {
    if (!card || !card.reps) return 0;
    var ivl = card.ivl || 0;
    return ivl < 3 ? 1 : ivl < 10 ? 2 : ivl < 30 ? 3 : 4;
  }

  // --------------------------------------------------------- lessons and path
  var PASS = 80;
  function lessonResult(correct, total) {
    var pct = total ? Math.round(100 * correct / total) : 0;
    return { pct: pct, passed: pct >= PASS, stars: pct >= 100 ? 3 : pct >= PASS ? 2 : 1,
      xp: 5 + Math.round(correct * 1.5) + (total && correct === total ? 5 : 0) };
  }
  /** Units open one after the other: a unit opens when the previous unit's review is passed, up to a test-out
   *  (unlockedTo), or when a placement opened it (extraOpen: {unitId: true}). */
  function unitStatus(ids, done, unlockedTo, extraOpen) {
    var upto = unlockedTo ? ids.indexOf(unlockedTo) : -1;
    return ids.map(function (id, i) {
      if (done.indexOf(id) >= 0) return 'done';
      return i === 0 || i <= upto || (extraOpen && extraOpen[id]) || done.indexOf(ids[i - 1]) >= 0 ? 'open' : 'locked';
    });
  }

  // ------------------------------------------------------- streaks and goals
  var GOALS = [10, 20, 30, 50];
  function streak(days, today) {
    var act = function (k) { return days && days[k] && (days[k].xp || 0) > 0; };
    var d = act(today) ? today : addDays(today, -1), n = 0;
    while (act(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function bestStreak(days) {
    var keys = Object.keys(days || {}).filter(function (k) { return (days[k].xp || 0) > 0; }).sort(), best = 0, cur = 0, prev = null;
    keys.forEach(function (k) { cur = prev && daysBetween(prev, k) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = k; });
    return best;
  }
  /** Monday of the week of a day key. */
  function weekStart(key) { var p = key.split('-'), d = new Date(Date.UTC(+p[0], p[1] - 1, +p[2])); return addDays(key, -((d.getUTCDay() + 6) % 7)); }
  var RANKS = [[0, 'tourist'], [100, 'traveller'], [300, 'explorer'], [700, 'talker'], [1500, 'storyteller'], [3000, 'linguist'], [6000, 'polyglot']];
  function rank(xp) { var r = RANKS[0][1]; RANKS.forEach(function (x) { if (xp >= x[0]) r = x[1]; }); return r; }
  function nextRank(xp) { for (var i = 0; i < RANKS.length; i++) if (xp < RANKS[i][0]) return { at: RANKS[i][0], key: RANKS[i][1] }; return null; }

  // -------------------------------------------------------- pronunciation
  // Kept from the first PolyglotR draft: a character-level match between what the recogniser heard and the target.
  function pronNorm(s) { return String(s).toLowerCase().replace(/[\p{P}\p{Z}\s]+/gu, ''); }
  function pronScore(heard, target) {
    var h = pronNorm(heard), tg = pronNorm(target);
    return Math.round(100 * (1 - lev(h, tg) / Math.max(Array.from(h).length, Array.from(tg).length, 1)));
  }

  // ------------------------------------------------------- profile merging
  // Same rules as pg_merge_profile() in R/profiles.R.
  function num(x, d) { var v = +x; return x === null || x === undefined || isNaN(v) ? (d === undefined ? 0 : d) : v; }
  function mergeMap(a, b, f) {
    var out = {}; a = a || {}; b = b || {};
    Object.keys(a).concat(Object.keys(b)).forEach(function (k) {
      if (k in out) return;
      out[k] = !(k in a) ? b[k] : !(k in b) ? a[k] : f(a[k], b[k]);
    });
    return out;
  }
  function maxFields(x, y) { return mergeMap(x, y, function (u, v) { return typeof u === 'number' && typeof v === 'number' ? Math.max(u, v) : v; }); }
  function mergeCourse(x, y) {
    var out = Object.assign({}, y);
    // what the learner set up (objectives, plan, placement) survives a save from a copy that does not have it;
    // objectives changed on both copies: the most recent change wins
    ['plan', 'placement', 'setupDone', 'unlockedTo'].forEach(function (k) { if (out[k] === undefined && x[k] !== undefined) out[k] = x[k]; });
    if (x.objectives && (!y.objectives || num(x.objectivesAt) > num(y.objectivesAt))) { out.objectives = x.objectives; out.objectivesAt = x.objectivesAt; }
    out.startedAt = Math.min(num(x.startedAt, Infinity), num(y.startedAt, Infinity));
    if (!isFinite(out.startedAt)) out.startedAt = null;
    out.lessons = mergeMap(x.lessons, y.lessons, maxFields);
    out.cards = mergeMap(x.cards, y.cards, function (u, v) {
      var lu = u.last || '', lv = v.last || '';
      return lu > lv || (lu === lv && num(u.reps) > num(v.reps)) ? u : v;
    });
    var pickN = function (u, v) { return num(u.n) > num(v.n) ? u : v; };
    out.skills = mergeMap(x.skills, y.skills, pickN);
    out.counters = maxFields(x.counters, y.counters);
    out.topics = mergeMap(x.topics, y.topics, pickN);
    if (x.words || y.words) out.words = mergeMap(x.words, y.words, maxFields);
    if (x.speak || y.speak) out.speak = !y.speak || num(x.speak && x.speak.n) > num(y.speak.n) ? x.speak : y.speak;
    var m = (x.mistakes || []).concat(y.mistakes || []);
    if (m.length) {
      m = m.slice().sort(function (p, q) { return num(q.at) - num(p.at); });
      var seen = {}; out.mistakes = m.filter(function (r) { if (seen[r.ref]) return false; seen[r.ref] = 1; return true; }).slice(0, 60);
    }
    var ch = (x.checks || []).concat(y.checks || []);
    if (ch.length) {
      var ids = {}; ch = ch.filter(function (r) { if (ids[r.id]) return false; ids[r.id] = 1; return true; });
      out.checks = ch.sort(function (p, q) { return num(p.finishedAt) - num(q.finishedAt); });
    }
    var cx = x.check, cy = y.check;
    out.check = !cy ? (cx || null) : !cx ? cy : num(cx.updatedAt) > num(cy.updatedAt) ? cx : cy;
    if (out.check && (out.checks || []).some(function (r) { return r.id === out.check.id; })) out.check = null;
    return out;
  }
  function mergeProfile(a, b) {
    if (!a) return b; if (!b) return a;
    var newer = num(b.updatedAt) >= num(a.updatedAt) ? b : a, older = newer === b ? a : b;
    var out = Object.assign({}, newer);
    out.xp = Math.max(num(a.xp), num(b.xp));
    out.createdAt = Math.min(num(a.createdAt, Infinity), num(b.createdAt, Infinity));
    out.updatedAt = Math.max(num(a.updatedAt), num(b.updatedAt));
    out.days = mergeMap(older.days, newer.days, maxFields);
    out.badges = mergeMap(older.badges, newer.badges, function (u, v) { return Math.min(num(u), num(v)); });
    out.resets = mergeMap(older.resets, newer.resets, function (u, v) { return Math.max(num(u), num(v)); });
    var dropReset = function (cs) {
      var o = {}; Object.keys(cs || {}).forEach(function (k) { if (num(cs[k].startedAt) >= num(out.resets[k])) o[k] = cs[k]; }); return o;
    };
    out.courses = mergeMap(dropReset(older.courses), dropReset(newer.courses), mergeCourse);
    out.info = mergeMap(older.info, newer.info, function (u, v) { return v; });
    // the learner's own content corrections: every edit made on either copy, in time order
    var ed = (older.edits || []).concat(newer.edits || []);
    if (ed.length) {
      var eids = {};
      out.edits = ed.filter(function (e) { if (!e || !e.id || eids[e.id]) return false; eids[e.id] = 1; return true; })
        .sort(function (p, q) { return num(p.at) - num(q.at) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0); });
    }
    return out;
  }

  // ---------------------------------------------------------------- helpers
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : 0; }
  function round(x, d) { var m = Math.pow(10, d || 0); return Math.round(x * m) / m; }
  function mulberry32(a) {
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function shuffle(arr, rng) {
    var a = arr.slice(); rng = rng || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }

  return {
    NAME_RE: NAME_RE, cleanName: cleanName, nameKey: nameKey, validName: validName,
    fold: fold, pinyinMarks: pinyinMarks, normText: normText, gradeText: gradeText, practiceText: practiceText, lev: lev,
    grade: grade, PRIOR: PRIOR, prob: prob, info: info, eap: eap, SCALE: SCALE, BANDS: BANDS, score10: score10, band: band, scoreOf: scoreOf,
    selectNext: selectNext, CONF: CONF, LEVEL_XP: LEVEL_XP, LENGTHS: LENGTHS, xpFor: xpFor, calibration: calibration, summarizeCheck: summarizeCheck,
    newCard: newCard, srsNext: srsNext, srsPreview: srsPreview, strength: strength, mastery: mastery, addDays: addDays, daysBetween: daysBetween,
    PASS: PASS, lessonResult: lessonResult, unitStatus: unitStatus,
    GOALS: GOALS, streak: streak, bestStreak: bestStreak, weekStart: weekStart, RANKS: RANKS, rank: rank, nextRank: nextRank,
    pronScore: pronScore, mergeProfile: mergeProfile, mean: mean, round: round, mulberry32: mulberry32, shuffle: shuffle
  };
});
