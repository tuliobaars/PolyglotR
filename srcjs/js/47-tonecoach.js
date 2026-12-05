/* ==========================================================================
   47-tonecoach.js: the browser side of Mandarin tone training.
     PG.tones.capture()   microphone -> raw samples (Web Audio; works offline)
     PG.tones.hum(tones)  the melody of the tones played as a hum (no voice needed)
     PG.tones.chart(...)  learner contour (solid) over the target tone shapes (dashed)
     PG.tones.coach(ctx, item)  the widget used on Speak > Tones and in lessons
     PG.tones.feedback(ctx, cmp) syllable chips after speech recognition (segments and tones)
   The learner's voice range is learnt from their recordings (stored on the device) so that
   the height of a single syllable (high level tone 1 vs low tone 3) can be judged.
   ========================================================================== */
(function () {
  'use strict';
  var T = PG.tones, U = PG.util, h = U.h;
  var COLORS = { 1: '#e11d48', 2: '#f59e0b', 3: '#16a34a', 4: '#2563eb', 5: '#94a3b8' };

  // ------------------------------------------------------------ voice range
  T.voice = {
    ref: function () { var v = U.store.get('toneRef', null); return v && v.n >= 1 ? v.hz : null; },
    /** Running estimate of the learner's mid pitch (median F0 of their recordings). */
    learn: function (hz, weight) {
      if (!(hz > 60 && hz < 600)) return;
      var v = U.store.get('toneRef', { hz: hz, n: 0 }), w = weight || 1, k = Math.min(v.n, 12);
      v.hz = Math.round(((v.hz * k) + hz * w) / (k + w) * 10) / 10; v.n = Math.min(50, v.n + w);
      U.store.set('toneRef', v);
    },
    reset: function () { U.store.del('toneRef'); }
  };

  // ---------------------------------------------------------------- capture
  T.canCapture = function () { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext)); };
  /** Start recording raw audio; resolves {stop() -> Promise<{samples, sr}>, level() -> 0..1}. Stops by itself after o.max ms. */
  T.capture = function (o) {
    o = o || {};
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }).then(function (stream) {
      var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), src = ac.createMediaStreamSource(stream);
      var proc = ac.createScriptProcessor(4096, 1, 1), chunks = [], lvl = 0, done = null, total = 0;
      proc.onaudioprocess = function (e) {
        var d = e.inputBuffer.getChannelData(0), c = new Float32Array(d.length), s = 0;
        for (var i = 0; i < d.length; i++) { c[i] = d[i]; s += d[i] * d[i]; }
        chunks.push(c); total += c.length; lvl = Math.min(1, Math.sqrt(s / d.length) * 6);
      };
      src.connect(proc); proc.connect(ac.destination);
      if (ac.state === 'suspended' && ac.resume) ac.resume();
      function stop() {
        if (done) return done;
        done = new Promise(function (res) {
          try { src.disconnect(); proc.disconnect(); } catch (e) { /* ignore */ }
          stream.getTracks().forEach(function (tk) { tk.stop(); });
          var x = new Float32Array(total), p = 0;
          chunks.forEach(function (c) { x.set(c, p); p += c.length; });
          var sr = ac.sampleRate;
          if (ac.close) ac.close();
          res({ samples: x, sr: sr });
        });
        return done;
      }
      var timer = setTimeout(function () { stop().then(function (r) { if (o.onAutoStop) o.onAutoStop(r); }); }, o.max || 4000);
      return { stop: function () { clearTimeout(timer); return stop(); }, level: function () { return lvl; } };
    });
  };

  // -------------------------------------------------------------------- hum
  var hctx = null;
  /** Play the pitch melody of the tones (surface tones, after sandhi) as a soft hum. */
  T.hum = function (tones, o) {
    o = o || {};
    return new Promise(function (res) {
      try {
        hctx = hctx || new (window.AudioContext || window.webkitAudioContext)();
        if (hctx.state === 'suspended' && hctx.resume) hctx.resume();
        var base = o.base || T.voice.ref() || 190, dur = (o.dur || 0.42) / Math.max(0.5, o.speed || 1), gap = 0.12, t0 = hctx.currentTime + 0.05;
        var osc = hctx.createOscillator(), g = hctx.createGain(), lp = hctx.createBiquadFilter();
        osc.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = 1400;
        osc.connect(lp); lp.connect(g); g.connect(hctx.destination);
        g.gain.setValueAtTime(0.0001, t0);
        var t = t0;
        tones.forEach(function (tn) {
          var tp = T.template(tn === 3 && tones.length > 1 ? '3h' : tn), d = tn === 5 ? dur * 0.55 : dur;
          var curve = new Float32Array(tp.map(function (v) { return base * Math.pow(2, v / 12); }));
          osc.frequency.setValueCurveAtTime(curve, t, d);
          g.gain.setTargetAtTime(0.16, t, 0.015); g.gain.setTargetAtTime(0.0001, t + d - 0.04, 0.02);
          t += d + gap;
        });
        osc.start(t0); osc.stop(t + 0.05);
        osc.onended = function () { res(true); };
        setTimeout(function () { res(true); }, (t - t0 + 0.3) * 1000);
      } catch (e) { res(false); }
    });
  };

  // ------------------------------------------------------------------ chart
  /** SVG: per syllable, the target tone shape (dashed) and the learner's contour (solid). */
  T.chart = function (targets, an, o) {
    o = o || {};
    var n = targets.length, W = o.width || Math.max(260, 120 * n), H = o.height || 150, pad = 14, colW = (W - pad * 2) / n, lo = -8, hi = 8;
    var svgEl = PG.fx.svgEl, s = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-coach-svg', role: 'img', 'aria-label': o.aria || 'Pitch' });
    var Y = function (v) { return pad + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * (H - 2 * pad - 14); };
    for (var lv = 1; lv <= 5; lv++) { var y = Y((lv - 3) * T.STEP); s.appendChild(svgEl('line', { x1: pad, x2: W - pad, y1: y, y2: y, class: 'pg-coach-grid' })); }
    targets.forEach(function (tg, i) {
      var x0 = pad + i * colW + 8, x1 = pad + (i + 1) * colW - 8;
      var X = function (k, len) { return x0 + (x1 - x0) * k / Math.max(1, len - 1); };
      var tp = T.template(tg.tone === 3 && n > 1 && i < n - 1 ? '3h' : tg.tone);
      if (tg.tone === 5) s.appendChild(svgEl('circle', { cx: (x0 + x1) / 2, cy: Y(-1.5), r: 4, class: 'pg-coach-target', style: 'stroke:' + COLORS[5] }));
      else s.appendChild(svgEl('polyline', { points: tp.map(function (v, k) { return X(k, tp.length).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' '), class: 'pg-coach-target', style: 'stroke:' + COLORS[tg.tone] }));
      var g = an && an.syllables && an.syllables[i];
      if (g && g.contour && g.contour.length) {
        var m = T.median(g.contour), shift = an.levelKnown === false ? -m : 0;
        s.appendChild(svgEl('polyline', { points: g.contour.map(function (v, k) { return X(k, g.contour.length).toFixed(1) + ',' + Y(v + shift).toFixed(1); }).join(' '),
          class: 'pg-coach-mine' + (tg.ok === false ? ' is-bad' : tg.ok ? ' is-good' : '') }));
      }
      var lab = svgEl('text', { x: (x0 + x1) / 2, y: H - 4, class: 'pg-coach-label', 'text-anchor': 'middle' }); lab.textContent = tg.label || ''; s.appendChild(lab);
    });
    return s;
  };

  /** Pinyin with each syllable in its tone colour. */
  T.colored = function (syl) {
    return h('span.pg-pinyin-colored', syl.map(function (s) { return h('span', { style: { color: COLORS[s.tone] || 'inherit' } }, T.mark(s.base, s.tone)); }).reduce(function (a, x, i) { if (i) a.push(' '); a.push(x); return a; }, []));
  };

  /** Chips after speech recognition: every syllable, right / wrong tone / wrong sounds. */
  T.feedback = function (ctx, cmp) {
    var t = ctx.t;
    if (!cmp || !cmp.syllables.length) return null;
    return h('div.pg-tone-feedback',
      h('div.pg-tone-chips', cmp.syllables.map(function (r) {
        var cls = !r.seg ? '.is-bad' : r.toneOk ? '.is-good' : '.is-warn';
        var why = !r.heard ? t('tones.fb.missing') : !r.seg ? t('tones.fb.sound', { x: r.heardPinyin || r.heard }) : r.toneOk ? t('tones.fb.ok') : t('tones.fb.tone', { x: r.heardPinyin, n: t('tone.' + (r.heardTone === 5 ? 0 : r.heardTone)) });
        return h('span.pg-tone-chip' + cls, { title: why }, h('strong', { lang: 'zh-CN' }, r.ch), h('small', r.pinyin), h('em', why));
      })),
      h('div.pg-tone-split', h('span', t('tones.segments', { n: cmp.segments })), h('span', t('tones.tones', { n: cmp.tones }))));
  };

  // ------------------------------------------------------------------ coach
  /**
   * The tone coach: hear the word (voice, syllable by syllable, or hummed), record yourself,
   * see your pitch over the target shapes, and get a verdict and a tip for every syllable.
   * item = {text, roman, tr}
   */
  T.coach = function (ctx, item, o) {
    o = o || {};
    var t = ctx.t, syl = T.targetSyllables(item.text, item.roman), sur = T.sandhi(syl);
    var out = h('div.pg-coach'), result = h('div.pg-coach-result'), meter = h('i'), handle = null, raf = 0;
    var targets = syl.map(function (s, i) { return { tone: sur[i], label: T.mark(s.base, s.tone) }; });
    function paintTarget(an, verdict) {
      U.clear(result);
      var tg = targets.map(function (x, i) { return Object.assign({}, x, { ok: verdict ? verdict.rows[i].ok : undefined }); });
      result.appendChild(T.chart(tg, an, { aria: t('tones.chartAria') }));
      if (!an) { result.appendChild(h('p.pg-muted.is-small', t('tones.howTo'))); return; }
      if (!an.ok) { result.appendChild(h('p.pg-form-error', t('tones.fail.' + (an.reason === 'count' ? 'count' : 'silence'), { n: syl.length }))); return; }
      result.appendChild(h('div.pg-coach-verdict.is-' + (verdict.score >= 80 ? 'good' : verdict.score >= 50 ? 'part' : 'bad'),
        h('strong', verdict.score + '%'), h('span', t(verdict.score >= 80 ? 'tones.great' : verdict.score >= 50 ? 'tones.close' : 'tones.again'))));
      result.appendChild(h('div.pg-tone-chips', verdict.rows.map(function (r) {
        var cls = r.neutral ? '' : r.ok ? '.is-good' : '.is-warn';
        var why = r.neutral ? t('tones.neutral') : r.ok ? t('tones.fb.ok') : t('tones.heardAs', { n: t('tone.' + r.got) });
        return h('span.pg-tone-chip' + cls, h('strong', { lang: 'zh-CN' }, r.ch), h('small', r.pinyin), h('em', why));
      })));
      var wrong = verdict.rows.filter(function (r) { return !r.ok && !r.neutral; })[0];
      if (wrong) result.appendChild(h('p.pg-coach-tip', U.svg(PG.icons.info), t('tones.tip' + wrong.expected)));
      if (o.onResult) o.onResult(verdict.score, verdict);
    }
    var recBtn = ctx.btn(t('tones.record'), { kind: 'primary', icon: 'mic', disabled: !T.canCapture(), onClick: function () {
      if (handle) { finish(handle); return; }
      PG.speech.stop();
      T.capture({ max: 1600 + 900 * syl.length, onAutoStop: function () { if (handle) finish(handle); } }).then(function (hd) {
        handle = hd; recBtn.classList.add('is-listening'); recBtn.querySelector('span').textContent = t('tones.stop');
        (function loop() { if (!handle) return; meter.style.width = Math.round(100 * hd.level()) + '%'; raf = requestAnimationFrame(loop); })();
      }, function () { U.clear(result).appendChild(h('p.pg-form-error', t('speak.error.not-allowed'))); });
    } });
    function finish(hd) {
      handle = null; cancelAnimationFrame(raf); meter.style.width = '0';
      recBtn.classList.remove('is-listening'); recBtn.querySelector('span').textContent = t('tones.record');
      hd.stop().then(function (r) {
        var ref = T.voice.ref(), an = T.analyze(r.samples, r.sr, syl.length, { ref: ref });
        an.levelKnown = !!ref || syl.length >= 3;
        if (an.ok) T.voice.learn(an.median, syl.length >= 2 ? 2 : 1);
        var verdict = an.ok ? T.judge(an, item.text, item.roman) : null;
        if (window.__PG_TEST__) window.__PG_TEST__.coach = { analysis: { ok: an.ok, reason: an.reason, tones: (an.syllables || []).map(function (x) { return x.tone; }) }, verdict: verdict };
        if (PG.usage) PG.usage.track('tonecoach', { n: syl.length, ok: an.ok, score: verdict ? verdict.score : null });
        paintTarget(an, verdict);
      });
    }
    var speed = PG.speech.speedFor('zh');
    out.appendChild(h('div.pg-coach-head',
      h('div.pg-coach-word', h('div.pg-prompt-text.is-big', ctx.lt(item.text, 'zh')), h('div.pg-roman', T.colored(syl)), item.tr ? h('div.pg-muted', item.tr) : null),
      h('div.pg-coach-actions',
        h('div.pg-audio-prompt', ctx.speakSet(item.text, 'zh', true)),
        ctx.btn(t('tones.hum'), { kind: 'ghost', size: 'sm', icon: 'wave', cls: 'pg-hum-btn', onClick: function () { T.hum(sur, { speed: speed }); if (PG.usage) PG.usage.track('audio', { what: 'hum' }); } }),
        recBtn, h('div.pg-coach-meter', meter))));
    if (!T.canCapture()) out.appendChild(h('p.pg-muted.is-small', t('tones.noMic')));
    out.appendChild(result);
    paintTarget(null, null);
    out.destroy = function () { if (handle) { handle.stop(); handle = null; } cancelAnimationFrame(raf); };
    return out;
  };
})();
