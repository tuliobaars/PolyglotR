/* ==========================================================================
   46-tones.js: Mandarin pronunciation with tones.
     1. Pinyin space: what the recogniser heard (characters) and the target are
        both turned into syllables (character -> pinyin table generated from
        pypinyin, plus the curated pinyin of every word and sentence), aligned,
        and scored on segments (initial + final) and tones separately.
     2. Pitch: a recording is turned into an F0 contour (YIN), cut into
        syllables and each syllable's contour is classified as tone 1-4 by
        comparing its shape and height with the four tone templates, relative to
        the learner's own voice range.
     3. Helpers: tone sandhi (3-3, 不, 一), a synthetic "tone hum" that plays the
        target melody, contour templates for the charts.
   Pure logic first (loaded as is by the Node tests); browser-only helpers
   (microphone capture, WebAudio hum) are attached when a window exists.
   ========================================================================== */
(function (root, factory) {
  var T = factory();
  if (typeof module === 'object' && module.exports) module.exports = T;
  else root.PG.tones = T;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ----------------------------------------------------------------- pinyin
  var MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', v: 'ǖǘǚǜ' };
  var UNMARK = {};
  Object.keys(MARKS).forEach(function (b) { Array.from(MARKS[b]).forEach(function (ch, i) { UNMARK[ch] = [b, i + 1]; }); });
  UNMARK['ü'] = ['v', 0];
  var HAN = /[\u3400-\u9fff]/;
  var table = {};            // 字 -> ['zi4', ...]
  var inventory = {};        // toneless syllables: 'zhong' -> true
  var EXTRA = ['a', 'o', 'e', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'er', 'yo', 'lo'];
  EXTRA.forEach(function (s) { inventory[s] = true; });

  /** Load the character table: a {char: 'zi4 zi5'} map or the TSV text "char\tpinyin\trank". */
  function loadTable(src) {
    table = {};
    if (typeof src === 'string') src = src.split('\n').reduce(function (m, l) { var p = l.split('\t'); if (p[0] && p[1] && p[0] !== 'char') m[p[0]] = p[1]; return m; }, {});
    Object.keys(src || {}).forEach(function (ch) {
      var r = Array.isArray(src[ch]) ? src[ch] : String(src[ch]).split(/[\s,]+/).filter(Boolean);
      table[ch] = r;
      r.forEach(function (x) { inventory[x.replace(/[1-5]$/, '')] = true; });
    });
    return Object.keys(table).length;
  }
  function readings(ch) { return (table[ch] || []).map(parseNumbered); }
  /** 'zhong1' -> {base: 'zhong', tone: 1}; tone 5 = neutral */
  function parseNumbered(s) { var m = String(s).match(/^([a-zv]+)([1-5])?$/); return m ? { base: m[1], tone: +(m[2] || 5) } : { base: String(s), tone: 5 }; }
  /** 'mā' / 'ma1' / 'lǜ' / 'lv4' -> {base, tone} */
  function parseSyllable(s) {
    s = String(s || '').toLowerCase().trim();
    if (/[1-5]$/.test(s)) return parseNumbered(s.replace('ü', 'v').replace('u:', 'v'));
    var base = '', tone = 5;
    Array.from(s).forEach(function (ch) { var u = UNMARK[ch]; if (u) { base += u[0]; if (u[1]) tone = u[1]; } else if (/[a-z]/.test(ch)) base += ch; });
    return { base: base, tone: tone };
  }
  function mark(base, tone) {
    var b = String(base), t = +tone;
    if (!(t >= 1 && t <= 4)) return b.replace(/v/g, 'ü');
    // the mark goes on a or e; on the o of ou; otherwise on the last vowel
    var idx = b.search(/[ae]/);
    if (idx < 0) idx = b.indexOf('ou');
    if (idx < 0) { for (var i = b.length - 1; i >= 0; i--) if ('iouv'.indexOf(b[i]) >= 0) { idx = i; break; } }
    if (idx < 0) return b;
    return (b.slice(0, idx) + MARKS[b[idx]][t - 1] + b.slice(idx + 1)).replace(/v/g, 'ü');
  }
  /** Split written pinyin ("Nǐ hǎo! zàijiàn, wǎn'ān") into syllables {base, tone, text}. */
  function splitPinyin(roman) {
    var out = [];
    // u: is an ASCII spelling of ü (lu:3); any other colon is punctuation ("ba: ...")
    String(roman || '').toLowerCase().replace(/u:/g, 'ü').split(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+/).forEach(function (word) {
      if (!word) return;
      var letters = [], tones = [];
      Array.from(word).forEach(function (ch) { var u = UNMARK[ch]; letters.push(u ? u[0] : ch); tones.push(u ? u[1] : 0); });
      var s = letters.join(''), parts = segment(s);
      if (!parts) { out.push({ base: s, tone: Math.max.apply(null, tones.concat([0])) || 5, text: word }); return; }
      var pos = 0;
      parts.forEach(function (p) {
        var tn = 0; for (var k = pos; k < pos + p.length; k++) if (tones[k]) tn = tones[k];
        var er = !inventory[p] && /r$/.test(p);            // erhua: nǎr = 哪儿 (two characters, one syllable)
        out.push({ base: er ? p.slice(0, -1) : p, tone: tn || 5, text: Array.from(word).slice(pos, pos + p.length).join(''), erhua: er || undefined });
        pos += p.length;
      });
    });
    return out;
  }
  /**
   * Longest-first segmentation into known syllables, with backtracking. Inside a word a syllable never
   * starts with a, o or e (pinyin writes an apostrophe there: xī'ān), and an erhua r only ends a word.
   */
  function segment(s) {
    var memo = {};
    function ok(p, i) {
      if (i > 0 && /^[aoe]/.test(p)) return false;
      if (inventory[p]) return true;
      return i + p.length === s.length && p.length > 1 && /r$/.test(p) && !!inventory[p.slice(0, -1)];
    }
    function go(i) {
      if (i === s.length) return [];
      if (i in memo) return memo[i];
      for (var L = Math.min(7, s.length - i); L >= 1; L--) {
        var p = s.slice(i, i + L);
        if (ok(p, i)) { var rest = go(i + L); if (rest) return (memo[i] = [p].concat(rest)); }
      }
      return (memo[i] = null);
    }
    return go(0);
  }

  // digits the recogniser writes as numbers ("我有2个") -> characters
  var DIG = '零一二三四五六七八九';
  function numToZh(n) {
    n = +n; if (!(n >= 0) || n > 99999 || n !== Math.floor(n)) return String(n);
    if (n < 10) return DIG[n];
    var units = ['', '十', '百', '千', '万'], s = '', str = String(n), zero = false;
    for (var i = 0; i < str.length; i++) {
      var d = +str[i], u = units[str.length - 1 - i];
      if (d === 0) { zero = true; continue; }
      if (zero && s) s += '零';
      zero = false;
      s += (d === 1 && u === '十' && i === 0 ? '' : DIG[d]) + u;
    }
    return s;
  }
  /** Syllables of a Chinese text: [{ch, options: [{base, tone}]}] (Han characters only).
   *  Numbers are read as numbers (305 = 三百零五) or, with digits = true, digit by digit (三零五, room numbers). */
  function textSyllables(text, digits) {
    var s = String(text || '').replace(/\d+/g, function (d) { return digits ? Array.from(d).map(function (x) { return DIG[+x]; }).join('') : numToZh(d); });
    return Array.from(s).filter(function (ch) { return HAN.test(ch); }).map(function (ch) { return { ch: ch, options: readings(ch) }; });
  }
  /**
   * Target syllables of a text with its curated pinyin: when the pinyin has one syllable per character
   * it is used as is (so polyphonic characters get the reading of this word); otherwise the table's.
   */
  function targetSyllables(text, roman) {
    var chars = textSyllables(text), py = roman ? splitPinyin(roman) : [];
    // erhua (哪儿 = nǎr) and numbers read digit by digit: line the pinyin up with the characters
    if (py.some(function (p) { return p.erhua; })) py = py.reduce(function (a, p) { a.push(p); if (p.erhua) a.push({ base: 'er', tone: 5 }); return a; }, []);
    if (py.length && py.length !== chars.length && /\d/.test(text)) { var alt = textSyllables(text, true); if (alt.length === py.length) chars = alt; }
    var out = chars.map(function (c, i) {
      var r = py.length === chars.length ? { base: py[i].base, tone: py[i].tone } : (c.options[0] || { base: '?', tone: 5 });
      return { ch: c.ch, base: r.base, tone: r.tone, options: c.options };
    });
    out.aligned = py.length === chars.length;
    return out;
  }
  /** Surface tones after sandhi: 3+3 -> 2+3, 不 + 4 -> bú, 一 + 4 -> yí, 一 + 1/2/3 -> yì (not at the end). */
  function sandhi(syl) {
    var out = syl.map(function (s) { return s.tone; });
    for (var i = 0; i < syl.length - 1; i++) {
      var nx = out[i + 1];
      if (syl[i].ch === '不' && syl[i].tone === 4 && nx === 4) out[i] = 2;
      if (syl[i].ch === '一' && syl[i].tone === 1) out[i] = nx === 4 ? 2 : nx >= 1 && nx <= 3 ? 4 : 1;
    }
    // a run of third tones: all but the last are said as second tones (我很好 wó hén hǎo)
    for (i = 0; i < syl.length; i++) {
      if (out[i] !== 3) continue;
      var j = i; while (j + 1 < syl.length && out[j + 1] === 3) j++;
      for (var k = i; k < j; k++) out[k] = 2;
      i = j;
    }
    return out;
  }
  /** Tones that count as right for each syllable (neutral = anything; 一/不 also in their dictionary tone). */
  function accepted(syl) {
    var sur = sandhi(syl);
    return syl.map(function (s, i) {
      if (s.tone === 5) return [1, 2, 3, 4, 5];
      var a = [sur[i]];
      // in runs of three or more third tones speakers group them differently (wǒ hén hǎo / wó hén hǎo): both count
      var run = function (k) { return k >= 0 && k < syl.length && syl[k].tone === 3; };
      if (s.tone === 3 && sur[i] === 2 && ((run(i - 1) && run(i + 1)) || (run(i + 1) && run(i + 2)))) a.push(3);
      if ((s.ch === '一' || s.ch === '不') && a.indexOf(s.tone) < 0) a.push(s.tone);
      if (s.ch === '一') a.push(1, 2, 4);
      return a.filter(function (x, k) { return a.indexOf(x) === k; });
    });
  }

  /**
   * Compare what was heard (recogniser text) with the target (text + curated pinyin).
   * Returns {score, segments, tones, syllables: [{ch, base, tone, heard, seg, toneOk}]} with scores 0-100.
   * Segments count 60%, tones 40% (a tone is only right on a syllable whose segments are right).
   */
  function compare(heard, target, roman) {
    var T = targetSyllables(target, roman), H = textSyllables(heard), n = T.length, m = H.length;
    if (!n) return { score: 0, segments: 0, tones: 0, syllables: [] };
    var cost = function (i, j) { return H[j].options.some(function (o) { return o.base === T[i].base; }) || H[j].ch === T[i].ch ? 0 : 1; };
    var D = [], i, j;
    for (i = 0; i <= n; i++) { D.push([]); for (j = 0; j <= m; j++) D[i].push(i === 0 ? j : j === 0 ? i : 0); }
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + cost(i - 1, j - 1));
    var match = new Array(n).fill(null), extra = 0;
    i = n; j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + cost(i - 1, j - 1)) { match[i - 1] = j - 1; i--; j--; }
      else if (i > 0 && D[i][j] === D[i - 1][j] + 1) i--;
      else { extra++; j--; }
    }
    var acc = accepted(T), segOk = 0, toneOk = 0;
    var rows = T.map(function (s, k) {
      var hj = match[k], hs = hj === null ? null : H[hj];
      var same = hs && (hs.ch === s.ch || hs.options.some(function (o) { return o.base === s.base; }));
      var tones = !hs ? [] : hs.ch === s.ch ? [s.tone].concat(acc[k]) : hs.options.filter(function (o) { return o.base === s.base; }).map(function (o) { return o.tone; });
      var tOk = !!same && tones.some(function (x) { return acc[k].indexOf(x) >= 0 || x === s.tone; });
      if (same) segOk++; if (tOk) toneOk++;
      var ht = hs ? (hs.ch === s.ch ? s.tone : (hs.options.filter(function (o) { return o.base === s.base; })[0] || hs.options[0] || {}).tone) : null;
      var hb = hs ? (hs.ch === s.ch ? s.base : (hs.options.filter(function (o) { return o.base === s.base; })[0] || hs.options[0] || {}).base) : null;
      return { ch: s.ch, base: s.base, tone: s.tone, pinyin: mark(s.base, s.tone), heard: hs ? hs.ch : null, heardPinyin: hs && hb ? mark(hb, ht) : null, heardTone: ht, seg: !!same, toneOk: tOk };
    });
    var denom = n + extra;
    var seg = Math.round(100 * segOk / denom), ton = Math.round(100 * toneOk / denom);
    return { score: Math.round(0.6 * seg + 0.4 * ton), segments: seg, tones: ton, syllables: rows };
  }
  /** Best comparison over the recogniser's alternatives. */
  function bestCompare(alternatives, target, roman) {
    return (alternatives || []).reduce(function (best, a) { var r = compare(a, target, roman); r.text = a; return !best || r.score > best.score ? r : best; }, null)
      || compare('', target, roman);
  }

  // ------------------------------------------------------------------ pitch
  /** YIN fundamental frequency of one frame (0 = unvoiced). */
  function yin(x, sr, o) {
    o = o || {};
    var fmin = o.fmin || 70, fmax = o.fmax || 500, thr = o.threshold || 0.15;
    var W = Math.floor(x.length / 2), tauMin = Math.max(2, Math.floor(sr / fmax)), tauMax = Math.min(W - 1, Math.ceil(sr / fmin));
    if (tauMax <= tauMin) return 0;
    var d = new Float64Array(tauMax + 2), cm = new Float64Array(tauMax + 2), run = 0;
    for (var tau = 1; tau <= tauMax + 1; tau++) {
      var s = 0; for (var j = 0; j < W; j++) { var df = x[j] - x[j + tau]; s += df * df; }
      d[tau] = s; run += s; cm[tau] = run ? s * tau / run : 1;
    }
    var best = -1;
    for (tau = tauMin; tau <= tauMax; tau++) {
      if (cm[tau] < thr) { while (tau + 1 <= tauMax && cm[tau + 1] < cm[tau]) tau++; best = tau; break; }
    }
    if (best < 0) return 0;
    var a = cm[best - 1], b = cm[best], c = cm[best + 1], den = a + c - 2 * b;
    var shift = den ? Math.max(-1, Math.min(1, (a - c) / (2 * den))) : 0;
    return sr / (best + shift);
  }
  function median(a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); var k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }
  /** F0 track of a recording: [{t (s), f0 (Hz, 0 = unvoiced), rms}], 10 ms hop. */
  function track(samples, sr, o) {
    o = o || {};
    var dec = Math.max(1, Math.round(sr / 16000)), x = samples;
    if (dec > 1) { x = new Float32Array(Math.floor(samples.length / dec)); for (var i = 0; i < x.length; i++) { var s = 0; for (var k = 0; k < dec; k++) s += samples[i * dec + k]; x[i] = s / dec; } }
    var fs = sr / dec, win = Math.round(fs * 0.04), hop = Math.round(fs * 0.01), out = [], peak = 0;
    for (var st = 0; st + win <= x.length; st += hop) {
      var fr = x.subarray(st, st + win), e = 0;
      for (i = 0; i < fr.length; i++) e += fr[i] * fr[i];
      var rms = Math.sqrt(e / fr.length); peak = Math.max(peak, rms);
      out.push({ t: (st + win / 2) / fs, rms: rms, frame: fr });
    }
    var gate = Math.max(o.minRms || 0.004, peak * (o.gate || 0.12));
    out.forEach(function (f) { f.f0 = f.rms >= gate ? yin(f.frame, fs, o) : 0; delete f.frame; });
    // octave errors: a value far from its neighbours' median is folded back
    var f0 = out.map(function (f) { return f.f0; });
    out.forEach(function (f, i) {
      if (!f.f0) return;
      var nb = f0.slice(Math.max(0, i - 3), i + 4).filter(Boolean), md = median(nb);
      if (md && f.f0 / md > 1.7) f.f0 /= 2; else if (md && f.f0 / md < 0.6) f.f0 *= 2;
    });
    // 5-point median smoothing inside voiced stretches
    var sm = out.map(function (f, i) { if (!f.f0) return 0; return median(out.slice(Math.max(0, i - 2), i + 3).map(function (g) { return g.f0; }).filter(Boolean)); });
    out.forEach(function (f, i) { f.f0 = sm[i]; });
    return out;
  }
  /** Voiced stretches of a track: [{a, b}] frame indexes (gaps up to maxGap frames are bridged). */
  function voicedRuns(tr, o) {
    o = o || {};
    var maxGap = o.maxGap === undefined ? 3 : o.maxGap, minLen = o.minLen || 6, runs = [], cur = null, gap = 0;
    tr.forEach(function (f, i) {
      if (f.f0 > 0) { if (cur && gap <= maxGap) cur.b = i; else { cur = { a: i, b: i }; runs.push(cur); } gap = 0; }
      else gap++;
      if (gap > maxGap) cur = null;
    });
    return runs.filter(function (r) { return r.b - r.a + 1 >= minLen; });
  }
  /** Cut a track into n syllables: voiced stretches are merged or split (at the weakest point) until there are n. */
  function syllableSegments(tr, n) {
    var runs = voicedRuns(tr);
    if (!runs.length || !n) return [];
    // a recording longer than the word (a looped or repeated take): keep the n consecutive runs that last longest
    if (runs.length > n) {
      var bestK = 0, bestLen = -1;
      for (var k = 0; k + n <= runs.length; k++) {
        var len = 0; for (var q = k; q < k + n; q++) len += runs[q].b - runs[q].a;
        var span = runs[k + n - 1].b - runs[k].a;
        if (span < 140 && len > bestLen) { bestLen = len; bestK = k; }
      }
      runs = runs.slice(bestK, bestK + n);
    }
    while (runs.length < n) {
      var li = 0; runs.forEach(function (r, i) { if (r.b - r.a > runs[li].b - runs[li].a) li = i; });
      var r = runs[li]; if (r.b - r.a < 24) break;          // never cut below ~120 ms a syllable
      var lo = r.a + Math.floor((r.b - r.a) * 0.25), hi = r.a + Math.ceil((r.b - r.a) * 0.75), cut = lo;
      for (var i = lo; i <= hi; i++) if (tr[i].rms < tr[cut].rms) cut = i;
      runs.splice(li, 1, { a: r.a, b: cut - 1 }, { a: cut + 1, b: r.b });
    }
    return runs.map(function (r) { return { a: r.a, b: r.b, t0: tr[r.a].t, t1: tr[r.b].t, dur: tr[r.b].t - tr[r.a].t }; });
  }
  function resample(v, k) {
    if (!v.length) return [];
    if (v.length === 1) return new Array(k).fill(v[0]);
    var out = [];
    for (var i = 0; i < k; i++) { var p = i * (v.length - 1) / (k - 1), a = Math.floor(p), f = p - a; out.push(a + 1 < v.length ? v[a] * (1 - f) + v[a + 1] * f : v[a]); }
    return out;
  }
  function st(f, ref) { return 12 * Math.log(f / ref) / Math.LN2; }
  /** Semitone contour (10 points) of one syllable, relative to the reference pitch. */
  function segContour(tr, seg, ref) {
    var f = tr.slice(seg.a, seg.b + 1).map(function (x) { return x.f0; }).filter(Boolean);
    var cut = Math.floor(f.length * 0.1); if (f.length - 2 * cut >= 4) f = f.slice(cut, f.length - cut);
    return resample(f.map(function (x) { return st(x, ref); }), 10);
  }

  // Chao tone letters (1 low .. 5 high), 10 points; 2.5 semitones per level around level 3
  var TPL = {
    1: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5],
    2: [3, 2.9, 2.9, 3.1, 3.4, 3.8, 4.2, 4.6, 4.9, 5],
    3: [2, 1.6, 1.2, 1, 1, 1.2, 1.8, 2.6, 3.4, 4],
    '3h': [2.2, 1.8, 1.5, 1.2, 1.05, 1, 1, 1, 1, 1],
    4: [5, 4.9, 4.6, 4.2, 3.7, 3.1, 2.5, 1.9, 1.4, 1],
    5: [2.6, 2.5, 2.4, 2.3, 2.2, 2.1, 2, 1.9, 1.8, 1.7]
  };
  var STEP = 2.5;
  function template(tone) { return (TPL[tone] || TPL[5]).map(function (l) { return (l - 3) * STEP; }); }
  function meanOf(v) { return v.reduce(function (a, b) { return a + b; }, 0) / (v.length || 1); }
  /**
   * Tone of a semitone contour: distance to each template (shape after removing the mean, plus
   * height when the reference pitch is known) -> probabilities. {tone, p: {1..4}, conf}
   */
  function classify(c, o) {
    o = o || {};
    var lw = o.levelWeight === undefined ? 0.45 : o.levelWeight, mc = meanOf(c);
    var dist = function (tp) {
      var mt = meanOf(tp), sh = 0;
      for (var i = 0; i < c.length; i++) { var e = (c[i] - mc) - (tp[i] - mt); sh += e * e; }
      return Math.sqrt(sh / c.length) + lw * Math.abs(mc - mt);
    };
    var d = { 1: dist(template(1)), 2: dist(template(2)), 3: Math.min(dist(template(3)), dist(template('3h'))), 4: dist(template(4)) };
    var w = {}, sum = 0;
    [1, 2, 3, 4].forEach(function (k) { w[k] = Math.exp(-d[k] / 1.2); sum += w[k]; });
    var best = 1; [2, 3, 4].forEach(function (k) { if (d[k] < d[best]) best = k; });
    var p = {}; [1, 2, 3, 4].forEach(function (k) { p[k] = Math.round(100 * w[k] / sum) / 100; });
    return { tone: best, p: p, conf: p[best], dist: d };
  }
  /**
   * Analyse a recording of a word or phrase of n syllables.
   *   o.ref      the learner's reference pitch (Hz) if known (see PG.tones.voice)
   * Returns {ok, ref, track, syllables: [{t0, t1, contour, tone, p, conf}]} or {ok: false, reason}.
   */
  function analyze(samples, sr, n, o) {
    o = o || {};
    var tr = track(samples, sr, o), voiced = tr.filter(function (f) { return f.f0 > 0; });
    if (voiced.length < 6) return { ok: false, reason: 'silence', track: tr };
    var segs = syllableSegments(tr, n);
    if (!segs.length) return { ok: false, reason: 'silence', track: tr };
    var inSeg = []; segs.forEach(function (s) { for (var i = s.a; i <= s.b; i++) if (tr[i].f0) inSeg.push(tr[i].f0); });
    var own = median(inSeg);
    // the height of a tone is only meaningful against the speaker's range: several syllables give it,
    // a single one needs the reference learnt from earlier recordings
    var ref = o.ref || own, levelKnown = !!o.ref || segs.length >= 3;
    if (!o.ref && segs.length >= 2) ref = own;
    var syl = segs.map(function (s) {
      var cn = segContour(tr, s, ref), cl = classify(cn, { levelWeight: levelKnown ? 0.45 : segs.length === 2 ? 0.25 : 0.08 });
      return { t0: s.t0, t1: s.t1, dur: s.dur, contour: cn, tone: cl.tone, p: cl.p, conf: cl.conf };
    });
    return { ok: syl.length === n, reason: syl.length === n ? '' : 'count', ref: ref, median: own, track: tr, syllables: syl };
  }
  /** Judge an analysis against the expected tones: [{expected, accepted, got, ok}] and a 0-100 score. */
  function judge(an, target, roman) {
    var T = targetSyllables(target, roman), acc = accepted(T), sur = sandhi(T);
    var rows = T.map(function (s, i) {
      var g = an.syllables[i], exp = sur[i];
      var ok = !!g && (s.tone === 5 || acc[i].indexOf(g.tone) >= 0 || (exp === 3 && g.tone === 3));
      return { ch: s.ch, pinyin: mark(s.base, s.tone), expected: exp, citation: s.tone, accepted: acc[i], got: g ? g.tone : null, conf: g ? g.conf : 0, ok: ok, neutral: s.tone === 5 };
    });
    var scored = rows.filter(function (r) { return !r.neutral; });
    return { rows: rows, score: scored.length ? Math.round(100 * scored.filter(function (r) { return r.ok; }).length / scored.length) : 100 };
  }

  // ------------------------------------------------------- synthetic signals
  /** A voice-like test signal: harmonics following the tone contours (used by the tests and the hum). */
  function synth(tones, o) {
    o = o || {};
    var sr = o.sr || 16000, base = o.base || 200, dur = o.dur || 0.32, gap = o.gap || 0.09, pad = o.pad === undefined ? 0.15 : o.pad, noise = o.noise || 0;
    var range = o.range || 1, rnd = o.rng || Math.random;
    var total = pad * 2 + tones.length * dur + (tones.length - 1) * gap, x = new Float32Array(Math.round(total * sr)), ph = 0;
    tones.forEach(function (tn, k) {
      var tp = template(tn === 3 && o.fullThird !== true && k < tones.length - 1 ? '3h' : tn).map(function (v) { return v * range; });
      var d = tn === 5 ? dur * 0.6 : dur, start = Math.round((pad + k * (dur + gap)) * sr), len = Math.round(d * sr);
      for (var i = 0; i < len; i++) {
        var p = i / len, pos = p * 9, a = Math.floor(pos), f = pos - a, v = a < 9 ? tp[a] * (1 - f) + tp[a + 1] * f : tp[9];
        var f0 = base * Math.pow(2, v / 12);
        ph += 2 * Math.PI * f0 / sr;
        var env = Math.min(1, p * 12, (1 - p) * 12);
        x[start + i] = env * 0.3 * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph)) + noise * (rnd() * 2 - 1);
      }
    });
    if (noise) for (var i = 0; i < x.length; i++) if (!x[i]) x[i] = noise * (rnd() * 2 - 1);
    return { samples: x, sr: sr };
  }

  var api = {
    loadTable: loadTable, readings: readings, parseSyllable: parseSyllable, parseNumbered: parseNumbered, mark: mark, splitPinyin: splitPinyin,
    numToZh: numToZh, textSyllables: textSyllables, targetSyllables: targetSyllables, sandhi: sandhi, accepted: accepted,
    compare: compare, bestCompare: bestCompare,
    yin: yin, track: track, voicedRuns: voicedRuns, syllableSegments: syllableSegments, classify: classify, analyze: analyze, judge: judge,
    template: template, synth: synth, median: median, STEP: STEP,
    size: function () { return Object.keys(table).length; }
  };
  return api;
});
