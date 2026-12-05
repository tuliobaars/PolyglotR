/* ==========================================================================
   70-check.js: the skill check, adapted from QuantSkill's assessment:
     setup -> predict (self-rating 0-10 per skill) -> adaptive quiz with
     confidence stakes -> results (reality-check radar, 0-10 score with 95%
     range and an indicative CEFR band per skill, calibration, focus next,
     placement on the path, PDF report).
   Items come from the curriculum build (check items of the target language).
   In Shiny mode every answer is also graded by the server, which verifies the
   saved result.
   ========================================================================== */
(function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine;
  var SCHEMA = 'polyglotr/check-result@1';

  function areasFor(ctx) {
    var voice = PG.speech.canSpeak(ctx.course().target);
    return ctx.content.skills.filter(function (s) { return s.check && (s.id !== 'listening' || voice); });
  }
  function poolFor(ctx, area) {
    var voice = PG.speech.canSpeak(ctx.course().target), c = ctx.content;
    return c.checkBank(ctx.course().target).filter(function (it) {
      if (it.area !== area) return false;
      if (!voice && (it.kind === 'lw' || it.kind === 'lm' || it.kind === 'listen')) return false;
      if (it.kind === 'ex') return true;
      return true;
    });
  }
  function current(ctx) { var ck = ctx.learner.course().check; return ck && ck.course === ctx.course().key ? ck : null; }
  function saveCk(ctx, ck) { ck.updatedAt = Date.now(); ctx.learner.course().check = ck; ctx.learner.touch(); }
  function results() { return U.store.get('checkResults', []); }

  // ================================================================ SETUP
  PG.views.checkSetup = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course();
    var preset = U.store.get('checkPreset', {}); U.store.del('checkPreset');
    var existing = current(ctx), areas = areasFor(ctx), sel = {}, len = preset.placement ? 'standard' : U.store.get('checkLength', 'standard');
    areas.forEach(function (a) { sel[a.id] = true; });
    var placement = !!preset.placement;
    var summary = h('div.pg-setup-summary');
    var go = ctx.btn(t('check.continue'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, onClick: start });
    var picks = areas.map(function (a) {
      var n = poolFor(ctx, a.id).length;
      var b = h('button.pg-pick', { type: 'button', style: ctx.skillStyle(a.id), 'aria-pressed': 'true' },
        h('span.pg-pick-check', U.svg(PG.icons.check)), h('span.pg-pick-icon', ctx.skillIcon(a.id)),
        h('span.pg-pick-label', ctx.ml(a.label)), h('span.pg-pick-meta', t('check.items', { n: n })));
      b.addEventListener('click', function () { sel[a.id] = !sel[a.id]; b.setAttribute('aria-pressed', String(sel[a.id])); PG.fx.sound.play('select'); paint(); });
      return b;
    });
    var lenSeg = h('div.pg-seg.is-lg', Object.keys(E.LENGTHS).map(function (k) {
      return h('button', { type: 'button', 'data-v': k, onclick: function () { len = k; U.store.set('checkLength', k); paint(); } },
        h('strong', t('check.len.' + k)), h('small', t('check.perArea', { n: E.LENGTHS[k] })));
    }));
    var placeBox = h('label.pg-check-opt', h('input', { type: 'checkbox', checked: placement || null, onchange: function (e) { placement = e.target.checked; } }),
      h('span', h('strong', t('check.placement')), h('small', t('check.placementHint'))));
    function paint() {
      var n = areas.filter(function (a) { return sel[a.id]; }).length, per = E.LENGTHS[len];
      U.$$('button', lenSeg).forEach(function (b) { b.classList.toggle('is-on', b.dataset.v === len); });
      U.clear(summary).appendChild(n ? h('span', h('strong', t('check.questions', { n: n * per })), ' · ' + t('check.minutes', { n: Math.max(1, Math.round(n * per * 0.35)) }))
        : h('span.pg-muted', t('check.chooseOne')));
      go.disabled = !n;
    }
    function start() {
      var chosen = areas.filter(function (a) { return sel[a.id]; }).map(function (a) { return a.id; });
      var ck = { id: 'ck-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), schema: 'polyglotr/check@1', course: co.key, native: co.native, target: co.target,
        areas: chosen, length: len, perArea: E.LENGTHS[len], placement: placement, selfRatings: {}, selfLocked: false, responses: [], areaIdx: 0, current: null,
        xp: 0, streak: 0, bestStreak: 0, startedAt: Date.now(), seed: U.hashStr(co.key + Date.now()) };
      saveCk(ctx, ck); ctx.go('check/predict');
    }
    paint();
    var past = (L.course().checks || []).slice(-3).reverse();
    var el = h('div.pg-page.pg-setup',
      existing ? h('div.pg-banner.pg-reveal', U.svg(PG.icons.info), h('div', h('strong', t('check.inProgress')), h('span', t('check.answered', { n: existing.responses.length }))),
        ctx.btn(t('check.resume'), { kind: 'primary', onClick: function () { ctx.go(existing.selfLocked ? 'check/quiz' : 'check/predict'); } }),
        ctx.btn(t('check.discard'), { kind: 'ghost', onClick: function () { L.course().check = null; L.touch(); ctx.rerender(); } })) : null,
      h('header.pg-page-head',
        h('div.pg-eyebrow.pg-reveal', t('check.eyebrow'), ' · ', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)),
        h('h1.pg-h1.pg-reveal', t('check.h1')),
        h('p.pg-lede.pg-reveal', t('check.lede'))),
      h('div.pg-steps.is-3.pg-reveal', [['mirror', 'check.s1'], ['bolt', 'check.s2'], ['chart', 'check.s3']].map(function (s, i) {
        return h('div.pg-step', h('div.pg-step-num', '0' + (i + 1)), h('div.pg-step-icon', U.svg(PG.icons[s[0]])), h('h3', t(s[1] + '.title')), h('p', t(s[1] + '.body')));
      })),
      h('h3.pg-h3.pg-reveal', t('check.areas')),
      areas.length < c.skills.filter(function (s) { return s.check; }).length ? h('p.pg-muted.pg-reveal', t('check.noListening')) : null,
      h('div.pg-pick-grid.pg-reveal', picks),
      h('h3.pg-h3.pg-reveal', t('check.length')), h('div.pg-reveal', lenSeg),
      h('div.pg-reveal', placeBox),
      past.length ? h('div.pg-reveal.pg-past-checks', h('small', t('check.past')), past.map(function (p) {
        return h('a.pg-chip', { href: '#/check/results/' + p.id }, U.fmtDate(p.finishedAt) + ' · ' + ctx.bandName(p.overall) + ' ' + ctx.fmtScore(p.overall)); })) : null,
      h('div.pg-setup-foot.pg-reveal', summary, go));
    return { el: el };
  };

  // ============================================================== PREDICT
  PG.views.checkPredict = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, ck = current(ctx);
    if (!ck) { setTimeout(function () { ctx.go('check'); }); return { el: h('div') }; }
    if (ck.selfLocked) { setTimeout(function () { ctx.go('check/quiz'); }); return { el: h('div') }; }
    var lock = ctx.btn(t('check.lock'), { kind: 'primary', size: 'lg', icon: 'lock', onClick: lockIn });
    var cards = ck.areas.map(function (aid, i) {
      var a = c.skill[aid], desc = h('div.pg-rate-desc'), isSet = function (v) { return v !== null && v !== undefined; };
      var seg = h('div.pg-rate-seg.is-10', { role: 'radiogroup', 'aria-label': t('check.rateAria', { area: ctx.ml(a.label) }) },
        Array.apply(null, Array(11)).map(function (_, v) {
          var b = E.band(v);
          var btn = h('button.is-band-' + b.n, { type: 'button', role: 'radio', 'data-v': v, 'aria-checked': String(ck.selfRatings[aid] === v), title: t('band.' + b.key) },
            h('strong', String(v)), h('small', v % 2 ? '' : t('band.' + b.key)));
          btn.addEventListener('mouseenter', function () { showDesc(v, true); });
          btn.addEventListener('focus', function () { showDesc(v, true); });
          btn.addEventListener('mouseleave', function () { showDesc(ck.selfRatings[aid]); });
          btn.addEventListener('click', function () {
            ck.selfRatings[aid] = v; saveCk(ctx, ck); PG.fx.sound.play('select'); PG.fx.haptic();
            U.$$('button', seg).forEach(function (x) { x.setAttribute('aria-checked', String(+x.dataset.v === v)); });
            card.classList.add('is-done'); showDesc(v); check();
          });
          return btn;
        }));
      function showDesc(v, preview) {
        U.clear(desc);
        if (!isSet(v)) { desc.appendChild(h('span.pg-muted', t('check.hover'))); return; }
        var b = E.band(v);
        desc.appendChild(h('span.pg-rate-desc-lv' + (preview ? '.is-preview' : ''), v + ' / 10 · ' + t('band.' + b.key)));
        desc.appendChild(h('span', ctx.ml((c.descriptors[aid] || [])[b.n - 1])));
      }
      var card = h('div.pg-rate-card.pg-reveal' + (isSet(ck.selfRatings[aid]) ? '.is-done' : ''), { style: Object.assign(ctx.skillStyle(aid), { transitionDelay: (i * 50) + 'ms' }) },
        h('div.pg-rate-head', h('span.pg-rate-icon', ctx.skillIcon(aid)), h('div', h('h3', ctx.ml(a.label)), h('p', ctx.ml(a.tagline))), h('span.pg-rate-check', U.svg(PG.icons.check))),
        seg, desc);
      showDesc(ck.selfRatings[aid]);
      return card;
    });
    function check() { lock.disabled = ck.areas.some(function (a) { var v = ck.selfRatings[a]; return v === null || v === undefined; }); }
    function lockIn() {
      ck.selfLocked = true; ck.ratedAt = Date.now(); saveCk(ctx, ck); L.save(true);
      PG.fx.sound.play('streak');
      ctx.transport.checkStart(ck).catch(function () { /* the answers are still saved in the profile */ });
      if (PG.usage) PG.usage.track('check_start', { length: ck.length, placement: !!ck.placement, areas: (ck.areas || []).length });
      ctx.go('check/quiz');
    }
    check();
    var el = h('div.pg-page.pg-calibrate',
      h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('check.step1')), h('h1.pg-h1.pg-reveal', t('check.predictH1')), h('p.pg-lede.pg-reveal', t('check.predictLede'))),
      h('div.pg-rate-list', cards),
      h('div.pg-setup-foot.is-sticky', h('span.pg-muted', t('check.predictFoot', { n: ck.areas.length, q: ck.perArea })), lock));
    return { el: el };
  };

  // ================================================================= QUIZ
  PG.views.checkQuiz = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), ck = current(ctx), T = ctx.transport, disp = PG.Content.disp;
    if (!ck) { setTimeout(function () { ctx.go('check'); }); return { el: h('div') }; }
    if (!ck.selfLocked) { setTimeout(function () { ctx.go('check/predict'); }); return { el: h('div') }; }
    var byId = {}; c.checkBank(co.target).forEach(function (it) { byId[it.id] = it; });
    var el = h('div.pg-quiz.pg-check-quiz'), top = h('div.pg-quiz-top'), stage = h('div.pg-quiz-stage'), dock = h('div.pg-quiz-dock');
    el.appendChild(top); el.appendChild(stage); el.appendChild(dock);
    var cur = null, xpEl;
    function area() { return ck.areas[ck.areaIdx]; }
    function inArea(a) { return ck.responses.filter(function (r) { return r.area === a; }); }
    function paintTop() {
      var a = area(); if (!a) return;
      var st = ctx.skillStyle(a); Object.keys(st).forEach(function (k) { el.style.setProperty(k, st[k]); });
      var rs = inArea(a), k = Math.max(1, Math.min(cur && cur.graded ? rs.length : rs.length + 1, ck.perArea));
      U.clear(top).appendChild(h('div.pg-quiz-top-inner',
        h('button.pg-icon-btn.pg-quiz-exit', { type: 'button', 'aria-label': t('check.pause'), onclick: pause }, U.svg(PG.icons.x)),
        h('div.pg-quiz-cat', h('span.pg-quiz-cat-icon', ctx.skillIcon(a)), h('div', h('strong', ctx.ml(c.skill[a].label)), h('small', t('check.progress', { a: ck.areaIdx + 1, b: ck.areas.length, q: k, n: ck.perArea })))),
        h('div.pg-quiz-segs', Array.apply(null, Array(ck.perArea)).map(function (_, i) {
          var r = rs[i];
          return h('span.pg-seg-pip' + (r ? (r.confidence === 'none' ? '.is-skip' : r.score >= 0.999 ? '.is-good' : r.score > 0 ? '.is-part' : '.is-bad') : i === rs.length ? '.is-now' : ''));
        })),
        h('div.pg-quiz-stats', ctx.muteBtn(),
          h('div.pg-streak' + (ck.streak >= 3 ? '.is-hot' : ''), U.svg(PG.icons.flame), h('span', String(ck.streak))),
          xpEl = h('div.pg-xp', h('strong', String(Math.max(0, ck.xp))), h('small', 'XP')))));
      var total = ck.areas.length * ck.perArea;
      top.appendChild(h('div.pg-quiz-progress', h('i', { style: { width: (100 * ck.responses.length / total) + '%' } })));
    }
    function next() {
      if (ck.areaIdx >= ck.areas.length) return finish();
      var a = area(), rs = inArea(a);
      if (rs.length >= ck.perArea) return ck.positioning ? nextArea() : interstitial(a);
      var item = ck.current && ck.current.area === a ? byId[ck.current.itemId] : null;
      if (!item) {
        item = E.selectNext(poolFor(ctx, a), rs, E.mulberry32(ck.seed + ck.responses.length * 7919));
        if (!item) return ck.positioning ? nextArea() : interstitial(a);
        var rng = E.mulberry32(ck.seed ^ U.hashStr(item.id));
        ck.current = { area: a, itemId: item.id, order: E.shuffle(item.options.map(function (_, i) { return i; }), rng), shownAt: Date.now() };
        saveCk(ctx, ck);
      } else if (!ck.current.shownAt) ck.current.shownAt = Date.now();
      renderItem(item);
    }
    // --------------------------------------------------------- rendering an item
    function optionView(item, o) {
      var k = item.kind, w, s, i;
      if (k === 'vm') { w = c.word[o]; return { text: w.t[co.native], lang: co.native }; }
      if (k === 'vr' || k === 'lw') { w = c.word[o]; return { text: w.t[co.target], lang: co.target, roman: k === 'vr' ? w.roman[co.target] : '' }; }
      if (k === 'lm') { s = c.sentence[o]; return { text: disp(s.t[co.native], co.native), lang: co.native }; }
      if (k === 'im') { i = c.idiom[o]; return { text: ctx.ml(i.meaning, co.native), lang: co.native }; }
      if (k === 'ic') return { text: o, lang: co.target };
      if (k === 'tone') return { tone: +o.charAt(1) };
      if (o.charAt(0) === '@') { w = c.word[o.slice(1)]; return { text: w ? w.t[co.native] : o, lang: co.native }; }
      if (o === '∅') return { text: t('player.nothing'), lang: co.native };
      return { text: o, lang: co.target };
    }
    function promptView(item) {
      var k = item.kind, w, s, i, ex;
      if (k === 'vm') { w = c.word[item.ref]; return { q: t('ex.meaning'), text: w.t[co.target], lang: co.target, roman: w.roman[co.target], audio: w.t[co.target] }; }
      if (k === 'vr') { w = c.word[item.ref]; return { q: t('ex.recall'), text: w.t[co.native], lang: co.native }; }
      if (k === 'vt') { w = c.word[item.ref]; return { q: t(co.target === 'zh' ? 'ex.typeZh' : 'ex.typeWord', { lang: c.langName(co.target) }), text: w.t[co.native], lang: co.native, pic: w.pic }; }
      if (k === 'lw') { w = c.word[item.ref]; return { q: t('ex.listen'), audio: w.t[co.target], big: true }; }
      if (k === 'lm') { s = c.sentence[item.ref]; return { q: t('ex.listenMeaning'), audio: disp(s.t[co.target], co.target), big: true }; }
      if (k === 'im') { i = c.idiom[item.ref]; return { q: t('ex.idiomMeaning'), text: i.text, lang: co.target, roman: i.roman, audio: i.text }; }
      if (k === 'ic') { i = c.idiom[item.ref]; var idx = i.text.lastIndexOf(i.blank); return { q: t('ex.idiomComplete'), gap: i.text.slice(0, idx) + '___' + i.text.slice(idx + i.blank.length), lang: co.target }; }
      ex = c.exercise[item.ref];
      var base = { q: ex.stem ? t('ex.' + ex.stem) : ctx.ml(ex.q) || t({ gap: 'ex.gap', order: 'ex.order', text: 'ex.text', listen: 'ex.listenPick' }[ex.type] || 'ex.gap'), lang: co.target };
      if (ex.type === 'gap' || ex.type === 'text') return Object.assign(base, { gap: ex.prompt, roman: '', hint: ex.type === 'text' && ex.extraRaw.indexOf('=') < 0 ? ex.extraRaw : '' });
      if (ex.type === 'listen') return Object.assign(base, { audio: ex.audio, big: true });
      if (ex.type === 'tone') return Object.assign(base, { text: ex.audio, audio: ex.audio, big: true });
      if (ex.type === 'order') return Object.assign(base, { text: ctx.ml(ex.tr), lang: co.native });
      return Object.assign(base, { audio: ex.audio || '' });
    }
    function renderItem(item) {
      paintTop();
      var p = promptView(item), ord = ck.current.order;
      cur = { item: item, sel: item.type === 'order' ? ord.slice() : null, graded: false, busy: false, text: '' };
      var kids = [h('div.pg-qmeta', h('span.pg-chip.is-mini', item.level), h('span', topicName(item)))];
      kids.push(h('h2.pg-qprompt', p.q));
      var pr = [];
      if (p.pic) pr.push(ctx.photo(p.pic, 'is-prompt'));
      if (p.audio && p.big) pr.push(h('div.pg-audio-prompt', ctx.speakSet(p.audio, co.target, true)));
      var tgl = c.lang[co.target] || {}, tdir = tgl.dir === 'rtl' ? 'rtl' : 'ltr';
      if (p.gap) { var g = disp(p.gap, co.target).split('___'); pr.push(h('div.pg-gap-line', { lang: tgl.bcp47, dir: tdir }, g[0], h('span.pg-gap-slot', '\u00a0'), g.slice(1).join('___'))); }
      else if (p.text) pr.push(h('div.pg-prompt-text' + (p.big ? '.is-big' : ''), ctx.lt(p.text, p.lang), p.audio && !p.big ? ctx.speakBtn(p.audio, co.target) : null));
      if (p.roman) pr.push(h('div.pg-roman.is-prompt', p.roman));
      if (p.hint) pr.push(h('div.pg-qhint', U.svg(PG.icons.info), p.hint));
      if (pr.length) kids.push(h('div.pg-prompt', pr));
      if (p.audio && p.big) setTimeout(function () { PG.speech.speak(p.audio, co.target); }, 300);
      var body;
      if (item.type === 'single') {
        body = h('div.pg-options' + (item.kind === 'tone' ? '.is-tones' : '') + (['lm', 'im'].indexOf(item.kind) >= 0 ? '.is-wide' : ''), { role: 'radiogroup' }, ord.map(function (oi, k) {
          var ov = optionView(item, item.options[oi]);
          var b = h('button.pg-option', { type: 'button', role: 'radio', 'aria-checked': 'false', 'data-oi': oi, style: { '--k': k } },
            h('span.pg-option-key', String.fromCharCode(65 + k)),
            ov.tone !== undefined ? [PG.fx.toneContour(ov.tone, 40), h('span.pg-option-text', t('tone.' + ov.tone))] : h('span.pg-option-text', ctx.lt(ov.text, ov.lang)),
            ov.roman ? h('span.pg-option-roman', ov.roman) : null, h('span.pg-option-mark'));
          b.addEventListener('click', function () { choose(oi); });
          return b;
        }));
      } else if (item.type === 'order') {
        body = h('ol.pg-order'); renderOrder(body);
      } else {
        body = h('input.pg-input.pg-type-input', { type: 'text', autocomplete: 'off', spellcheck: 'false', lang: tgl.bcp47, dir: tdir, placeholder: co.target === 'zh' ? t('player.zhHint') : t('player.typeHere', { lang: c.langName(co.target) }) });
        body.addEventListener('input', function () { cur.text = body.value; renderDock(true); });
        setTimeout(function () { body.focus({ preventScroll: true }); }, 200);
      }
      kids.push(body);
      var cardEl = h('article.pg-qcard', { 'aria-live': 'polite' }, kids);
      U.clear(stage).appendChild(cardEl);
      requestAnimationFrame(function () { cardEl.classList.add('is-in'); });
      renderDock();
    }
    function topicName(item) {
      var tp = c.topic[item.topic]; if (tp) return ctx.ml(tp.title);
      var u = c.unit[item.topic]; return u ? ctx.ml(u.title) : item.topic;
    }
    function renderOrder(list) {
      U.clear(list);
      cur.sel.forEach(function (oi, k) {
        list.appendChild(h('li.pg-order-item', { 'data-oi': oi },
          h('span.pg-order-n', String(k + 1)), h('span.pg-order-text', ctx.lt(cur.item.options[oi], co.target)),
          h('span.pg-order-btns',
            h('button.pg-icon-btn.is-sm', { type: 'button', 'aria-label': t('check.up'), disabled: k === 0 || null, onclick: function () { move(k, k - 1); } }, U.svg(PG.icons.up)),
            h('button.pg-icon-btn.is-sm', { type: 'button', 'aria-label': t('check.down'), disabled: k === cur.sel.length - 1 || null, onclick: function () { move(k, k + 1); } }, U.svg(PG.icons.down)))));
      });
    }
    function move(a, b) { if (cur.graded) return; var o = cur.sel.slice(), x = o.splice(a, 1)[0]; o.splice(b, 0, x); cur.sel = o; cur.moved = true; renderOrder(U.$('.pg-order', stage)); PG.fx.sound.play('select'); }
    function choose(oi) {
      if (cur.graded || cur.busy) return;
      cur.sel = oi;
      U.$$('.pg-option', stage).forEach(function (b) { var on = +b.dataset.oi === oi; b.classList.toggle('is-selected', on); b.setAttribute('aria-checked', String(on)); });
      var ov = optionView(cur.item, cur.item.options[oi]);
      if ((cur.item.kind === 'vr' || cur.item.kind === 'lw') && PG.speech.canSpeak(co.target)) PG.speech.speak(ov.text, co.target);
      PG.fx.sound.play('select'); renderDock(true);
    }
    function hasSel() { return cur && (cur.item.type === 'order' ? true : cur.item.type === 'text' ? !!cur.text.trim() : cur.sel !== null); }
    function renderDock(keep) {
      var ready = hasSel();
      if (keep && U.$('.pg-stakes', dock)) { U.$$('.pg-stake:not(.is-none)', dock).forEach(function (b) { b.disabled = !ready; }); return; }
      U.clear(dock).appendChild(h('div.pg-dock-inner',
        h('div.pg-dock-label', t('check.howSure'), h('small', t('check.stakeHint'))),
        h('div.pg-stakes',
          h('button.pg-stake.is-none', { type: 'button', onclick: function () { submit('none'); } }, h('strong', t('stake.none')), h('small', t('stake.noneSub')), h('kbd', '0')),
          ['low', 'mid', 'high'].map(function (k, i) {
            var cf = E.CONF[k], base = E.LEVEL_XP[cur.item.level] || 2;
            return h('button.pg-stake.is-' + k, { type: 'button', disabled: !ready || null, onclick: function () { submit(k); } },
              h('strong', t('stake.' + k)), h('small', '+' + base * cf.gain + ' / ' + (cf.loss ? base * cf.loss : '0')), h('kbd', 'JKL'.charAt(i)));
          }))));
    }
    function submit(conf) {
      if (!cur || cur.graded || cur.busy) return;
      if (conf !== 'none' && !hasSel()) { PG.ui.toast(t('check.chooseFirst')); return; }
      var it = cur.item;
      var resp = conf === 'none' ? { dontKnow: true } : it.type === 'single' ? { choice: cur.sel } : it.type === 'order' ? { order: cur.sel.slice() } : { text: cur.text.normalize('NFC') };
      var g = E.grade(it, resp), timeMs = Date.now() - (ck.current.shownAt || Date.now());
      ck.streak = g.score >= 0.999 ? ck.streak + 1 : 0; ck.bestStreak = Math.max(ck.bestStreak, ck.streak);
      var xp = E.xpFor(g.score, conf, it.level, ck.streak); ck.xp += xp;
      var rec = { itemId: it.id, area: it.area, kind: it.kind, topic: it.topic, level: it.level, a: it.a, b: it.b, c: it.c,
        response: resp, score: g.score, confidence: conf, xp: xp, timeMs: timeMs, at: Date.now() };
      ck.responses.push(rec); ck.current = null; saveCk(ctx, ck);
      L.log({ xp: Math.max(0, xp), answered: 1, correct: g.correct ? 1 : 0 });
      T.checkAnswer(ck, rec).then(function (srv) { if (srv && Math.abs(srv.score - rec.score) > 1e-6) console.warn('PolyglotR: server graded', it.id, 'as', srv.score); }, function () { /* graded again at the end */ });
      cur.graded = true;
      showFeedback(rec, g);
    }
    function answerText(it) {
      if (it.type === 'single') { var ov = optionView(it, it.options[+it.answer]); return ov.tone !== undefined ? t('tone.' + ov.tone) : ov.text; }
      if (it.type === 'order') return String(it.answer).split('|').map(function (i) { return it.options[+i]; }).join(co.target === 'zh' ? '' : ' ');
      return String(it.answer).split('|')[0];
    }
    function showFeedback(rec, g) {
      var it = cur.item, kind = rec.confidence === 'none' ? 'skip' : rec.score >= 0.999 ? 'good' : rec.score > 0 ? 'part' : 'bad';
      if (it.type === 'single') U.$$('.pg-option', stage).forEach(function (b) { b.disabled = true; if (+b.dataset.oi === +it.answer) b.classList.add('is-correct'); else if (b.classList.contains('is-selected')) b.classList.add('is-wrong'); });
      var head = { good: t('fb.good1'), part: t('check.fbPart'), bad: t('fb.bad'), skip: t('check.fbSkip') }[kind];
      if (kind === 'bad' && rec.confidence === 'high') head = t('check.fbOuch');
      var ex = c.exercise[it.ref], tp = ex ? c.topic[ex.topic] : null, rule = ex && ex.rule && tp ? ctx.ml(tp.rules[ex.rule - 1]) : '';
      var lastInArea = inArea(it.area).length >= ck.perArea;
      var cont = ctx.btn(lastInArea ? t('check.finishArea') : t('player.continue'), { kind: 'primary', icon: 'arrow', iconRight: true, kbd: '↵', onClick: next });
      U.clear(dock).appendChild(h('div.pg-feedback.is-' + kind,
        h('div.pg-feedback-head', h('span.pg-feedback-icon', U.svg(PG.icons[kind === 'good' ? 'check' : kind === 'part' ? 'minus' : kind === 'skip' ? 'info' : 'x'])),
          h('div', h('strong', head), h('small', kind === 'skip' ? t('check.skipSub') : Math.round(rec.score * 100) + '% · ' + t('stake.' + rec.confidence))),
          h('span.pg-xp-delta' + (rec.xp >= 0 ? '.is-pos' : '.is-neg'), (rec.xp > 0 ? '+' : '') + rec.xp + ' XP')),
        kind !== 'good' ? h('div.pg-feedback-ans', h('small', t('fb.answer')), h('span', ctx.lt(answerText(it), co.target))) : null,
        rule ? h('p.pg-feedback-expl', U.svg(PG.icons.bulb), h('span', { html: U.md(rule) })) : null,
        h('div.pg-feedback-foot', cont)));
      setTimeout(function () { cont.focus({ preventScroll: true }); }, 50);
      PG.fx.sound.play(kind === 'good' ? 'correct' : kind === 'part' ? 'partial' : kind === 'bad' ? 'wrong' : 'click');
      paintTop();
      if ([3, 5, 10].indexOf(ck.streak) >= 0 && kind === 'good') { PG.ui.toast(t('fb.combo', { n: ck.streak }), 'fire'); PG.fx.sound.play('streak'); }
    }
    /** The positioning test goes straight on to the next skill (no interstitial: it should feel short). */
    function nextArea() { ck.areaIdx++; ck.current = null; saveCk(ctx, ck); next(); }
    function interstitial(a) {
      var rs = inArea(a), sc = E.scoreOf(rs, ck.selfRatings[a]), s = c.skill[a], isLast = ck.areaIdx >= ck.areas.length - 1, nextA = isLast ? null : c.skill[ck.areas[ck.areaIdx + 1]];
      var ring = PG.fx.ring({ value: sc.score * 10, size: 200, stroke: 14, color: '#ffffff', color2: '#ffffff', label: sc.score, fmt: function (v) { return PG.i18n.num(v, 1); }, sub: t('check.outOf10'), autoplay: false });
      var lvEl = h('div.pg-inter-level', h('small', t('check.measured')), h('strong', t('band.' + sc.band)), h('span', t('check.range', { s: ctx.fmtScore(sc.score), a: ctx.fmtScore(sc.ciLow), b: ctx.fmtScore(sc.ciHigh) })));
      var self = ck.selfRatings[a];
      var cmp = h('div.pg-inter-cmp', h('div', h('small', t('check.predicted')), h('strong', String(self)), h('span', t('band.' + E.band(self).key))),
        h('div.pg-inter-arrow', U.svg(PG.icons.arrow)), h('div', h('small', t('check.measured')), h('strong', ctx.fmtScore(sc.score)), h('span', t('band.' + sc.band))), ctx.gapChip(sc.gap));
      var ov = h('div.pg-inter', { style: ctx.skillStyle(a), role: 'dialog' },
        h('div.pg-inter-inner',
          h('div.pg-eyebrow.is-light', t('check.areaDone', { a: ck.areaIdx + 1, b: ck.areas.length })),
          h('h2.pg-inter-title', ctx.skillIcon(a), ctx.ml(s.label)),
          h('div.pg-inter-main', ring, lvEl), cmp,
          h('div.pg-inter-stats', h('div', h('strong', rs.filter(function (r) { return r.score >= 0.999; }).length + '/' + rs.length), h('small', t('check.correct'))),
            h('div', h('strong', String(rs.reduce(function (x, r) { return x + r.xp; }, 0))), h('small', 'XP'))),
          ctx.btn(isLast ? t('check.seeResults') : t('check.nextArea', { a: ctx.ml(nextA.label) }), { kind: 'white', size: 'lg', icon: 'arrow', iconRight: true, kbd: '↵', onClick: function () {
            if (ov.pgLeaving) return; ov.pgLeaving = true;
            ov.classList.remove('is-in'); ov.classList.add('is-out');
            setTimeout(function () { ov.remove(); ck.areaIdx++; ck.current = null; saveCk(ctx, ck); next(); }, 380);
          } })));
      U.clear(stage); U.clear(dock); el.appendChild(ov);
      requestAnimationFrame(function () {
        ov.classList.add('is-in');
        setTimeout(function () { ring.pgPlay(); }, 350);
        setTimeout(function () { lvEl.classList.add('is-in'); PG.fx.sound.play('levelup'); if (sc.score >= 6 || sc.score >= self) PG.fx.confetti({ colors: [s.color, s.color2, '#ffffff'], y: 0.3 }); }, 1300);
        setTimeout(function () { cmp.classList.add('is-in'); }, 1900);
      });
    }
    function finish() {
      if (PG.usage) PG.usage.track('check_end', { length: ck.length, placement: !!ck.placement, n: ck.responses.length });
      U.clear(stage); U.clear(dock);
      stage.appendChild(h('div.pg-crunch', h('div.pg-crunch-orb'), h('h2', t('check.crunch')), h('p', t('check.crunchSub'))));
      var t0 = Date.now();
      PG.check.finalize(ctx, ck).then(function (res) { setTimeout(function () { ctx.go('check/results/' + res.check.id); }, Math.max(0, 1500 - (Date.now() - t0))); });
    }
    function pause() {
      var m = PG.ui.modal(h('div.pg-modal-body', h('h3', t('check.pauseTitle')), h('p', ctx.transport.persistent ? t('check.pauseServer') : t('check.pauseDevice')),
        h('div.pg-modal-actions', ctx.btn(t('player.keepGoing'), { kind: 'primary', onClick: function () { m.close(); } }),
          ctx.btn(t('check.pauseExit'), { kind: 'ghost', onClick: function () { m.close(); L.save(true); ctx.go(''); } }))));
    }
    function onKey(e) {
      if (U.$('.pg-modal')) return;
      var inter = U.$('.pg-inter.is-in .pg-btn', el), tag = e.target && e.target.tagName;
      if (e.key === 'Enter') {
        if (inter) { e.preventDefault(); inter.click(); return; }
        if (cur && cur.graded) { e.preventDefault(); var b = U.$('.pg-feedback .pg-btn', dock); if (b) b.click(); return; }
        if (cur && hasSel() && !(e.target.classList && e.target.classList.contains('pg-option'))) { e.preventDefault(); submit('mid'); }
        return;
      }
      if (/input|textarea/i.test(tag) || !cur || cur.graded || e.metaKey || e.ctrlKey || e.altKey) return;
      var k = e.key.toLowerCase();
      if (k === 'j') return submit('low'); if (k === 'k') return submit('mid'); if (k === 'l') return submit('high'); if (k === '0' || k === '?') return submit('none');
      var n = /^[1-6]$/.test(k) ? +k - 1 : /^[a-f]$/.test(k) ? k.charCodeAt(0) - 97 : -1;
      if (n >= 0 && cur.item.type === 'single' && n < ck.current.order.length) { e.preventDefault(); choose(ck.current.order[n]); }
    }
    document.addEventListener('keydown', onKey);
    if (window.__PG_TEST__) window.__PG_TEST__.check = { current: function () { return cur && cur.item; }, ck: function () { return ck; } };
    return { el: el, focus: true, mount: next, destroy: function () { document.removeEventListener('keydown', onKey); } };
  };

  // ============================================================= FINALIZE
  PG.check = {
    finalize: function (ctx, ck) {
      var L = ctx.learner, cd = L.course();
      ck.finishedAt = Date.now();
      var summary = E.summarizeCheck(ck);
      var result = { schema: SCHEMA, app: PG.version, curriculum: ctx.content.version, mode: ctx.S.mode, check: ck, summary: summary, learner: { name: L.profile().name } };
      var compact = { id: ck.id, finishedAt: ck.finishedAt, course: ck.course, length: ck.length, placement: ck.placement,
        overall: summary.overall ? summary.overall.score : null, gapMean: summary.overall ? summary.overall.gapMean : null,
        calibration: summary.calibration.label, xp: summary.xp,
        areas: summary.areas.map(function (a) { return { id: a.id, n: a.n, score: a.score, ciLow: a.ciLow, ciHigh: a.ciHigh, level: a.level, selfRating: a.selfRating, gap: a.gap, accuracy: a.accuracy,
          weak: a.byTopic.filter(function (x) { return x.mean < 0.75; }).slice(0, 3).map(function (x) { return x.key; }) }; }) };
      if (ck.positioning) compact.positioning = true;
      cd.checks = (cd.checks || []).concat([compact]);
      cd.check = null;
      if (ck.positioning) { var lvl = PG.objectives.levelFor(compact.overall); L.setPlacement(lvl || 'start', ck.id); compact.placedAt = lvl || 'start'; }
      // badges from the check (QuantSkill's calibration and self-knowledge badges)
      var b = L.profile().badges, now = Date.now(), S = summary;
      if (S.calibration.n >= 10 && Math.abs(S.calibration.overconfidence) <= 0.08) b.calibrated = b.calibrated || now;
      var rated = S.areas.filter(function (a) { return a.selfRating !== null; });
      if (rated.length >= 2 && E.mean(rated.map(function (a) { return Math.abs(a.gap); })) <= 1) b.honest_mirror = b.honest_mirror || now;
      if (S.areas.some(function (a) { return a.n >= 5 && a.accuracy >= 0.9; })) b.sharpshooter = b.sharpshooter || now;
      if (S.areas.some(function (a) { return a.score >= 8; })) b.summit = b.summit || now;
      L.checkBadges(); L.touch(true);
      var hist = U.store.get('checkResults', []).filter(function (r) { return r.check.id !== ck.id; });
      hist.push(result); U.store.set('checkResults', hist.slice(-10));
      return ctx.transport.checkFinish(result).then(function (srv) {
        result.server = srv || null; compact.verified = !!(srv && srv.verified);
        U.store.set('checkResults', U.store.get('checkResults', []).map(function (r) { return r.check.id === ck.id ? result : r; }));
        L.touch(true); return result;
      }, function (err) { result.serverError = err.message; return result; });
    },
    /**
     * The positioning test of the setup (and of the path's "Placement test" button): a short adaptive check
     * of vocabulary, grammar and listening (or sounds without a voice), no self-rating step and no
     * interstitials; the result places the learner on the path (PG.objectives.placementOpen).
     */
    startPositioning: function (ctx) {
      var co = ctx.course(), want = ['vocab', 'grammar', 'listening', 'phonetics'];
      var avail = areasFor(ctx).map(function (a) { return a.id; });
      var areas = want.filter(function (a) { return avail.indexOf(a) >= 0; }).slice(0, 3);
      var ck = { id: 'ck-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), schema: 'polyglotr/check@1', course: co.key, native: co.native, target: co.target,
        areas: areas, length: 'quick', perArea: E.LENGTHS.quick, placement: true, positioning: true, selfRatings: {}, selfLocked: true, responses: [], areaIdx: 0, current: null,
        xp: 0, streak: 0, bestStreak: 0, startedAt: Date.now(), ratedAt: Date.now(), seed: U.hashStr(co.key + Date.now()) };
      saveCk(ctx, ck); ctx.learner.save(true);
      ctx.transport.checkStart(ck).catch(function () { /* the answers are still saved in the profile */ });
      if (PG.usage) PG.usage.track('check_start', { length: ck.length, placement: !!ck.placement, areas: (ck.areas || []).length });
      ctx.go('check/quiz');
    },
    /** The unit to unlock on the path for a measured overall score. */
    placementUnit: function (content, score) {
      var lv = score >= 8 ? 'B2' : score >= 6 ? 'B1' : score >= 4 ? 'A2' : score >= 2.6 ? 'A1+' : null;
      if (!lv) return null;
      var first = function (level) { return content.units.filter(function (u) { return u.level === level; })[0]; };
      if (lv === 'A1+') { var a1 = content.units.filter(function (u) { return u.level === 'A1'; }); return a1[Math.floor(a1.length / 2)]; }
      return first(lv) || null;
    }
  };

  // ============================================================== RESULTS
  PG.views.checkResults = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, cd = L.course(), id = ctx.params[0];
    var full = results().filter(function (r) { return !id || r.check.id === id; }).pop();
    var compact = (cd.checks || []).filter(function (r) { return !id || r.id === id; }).pop();
    if (!full && !compact) return { el: h('div.pg-page.pg-empty', h('h1.pg-h1', t('check.noResults')), h('p.pg-lede', t('check.noResultsSub')),
      ctx.btn(t('check.start'), { kind: 'primary', size: 'lg', onClick: function () { ctx.go('check'); } })) };
    var S = full ? full.summary : null;
    var areas = S ? S.areas : compact.areas, overall = S ? S.overall.score : compact.overall, when = full ? full.check.finishedAt : compact.finishedAt;
    var gapMean = S ? S.overall.gapMean : compact.gapMean, calLabel = S ? S.calibration.label : compact.calibration;
    var verified = full && full.server ? full.server.verified : compact && compact.verified;
    var radar = areas.length >= 3 ? PG.fx.radar({
      axes: areas.map(function (a) { var s = c.skill[a.id]; return { label: ctx.ml(s.short), color: s.color }; }), size: 440, max: 10,
      series: [{ id: 'self', values: areas.map(function (a) { return a.selfRating === null || a.selfRating === undefined ? 0 : a.selfRating; }), color: '#8e8e93', dashed: true, fill: false },
        { id: 'meas', values: areas.map(function (a) { return a.score; }), color: '#6366f1' }]
    }) : null;
    var cards = areas.map(function (a, i) {
      var s = c.skill[a.id], ring = PG.fx.ring({ value: a.score * 10, size: 96, stroke: 9, color: s.color, color2: s.color2, label: ctx.fmtScore(a.score), sub: '/ 10', autoplay: false });
      var band = E.band(a.score);
      var range = h('div.pg-range',
        h('div.pg-range-track', [0, 2, 4, 6, 8, 10].map(function (n) { return h('i', { style: { left: (n * 10) + '%' } }); })),
        h('div.pg-range-band', { style: { left: (a.ciLow * 10) + '%', width: ((a.ciHigh - a.ciLow) * 10) + '%' } }),
        h('div.pg-range-dot', { style: { left: (a.score * 10) + '%' } }),
        a.selfRating !== null && a.selfRating !== undefined ? h('div.pg-range-self', { style: { left: (a.selfRating * 10) + '%' } }) : null,
        h('div.pg-range-labels.is-10', ['Pre-A1', 'A1', 'A2', 'B1', 'B2'].map(function (x) { return h('span', x); })));
      var fa = S ? S.areas[i] : null;
      var details = fa ? h('details.pg-details', h('summary', t('check.byTopic')), h('div.pg-cat-details',
        PG.fx.bars(fa.byTopic.map(function (x) { var tp = c.topic[x.key], u = c.unit[x.key]; return { label: tp ? ctx.ml(tp.title) : u ? ctx.ml(u.title) : x.key, value: x.mean, note: Math.round(x.mean * 100) + '% · ' + x.n, color: s.color }; })))) : null;
      var card = h('article.pg-cat-card.pg-reveal', { style: Object.assign(ctx.skillStyle(a.id), { transitionDelay: (i * 70) + 'ms' }) },
        h('div.pg-cat-card-head', h('span.pg-cat-card-icon', ctx.skillIcon(a.id)),
          h('div', h('h3', ctx.ml(s.label)), h('div.pg-cat-card-level', h('strong', t('band.' + band.key)), h('span', t('check.range', { s: ctx.fmtScore(a.score), a: ctx.fmtScore(a.ciLow), b: ctx.fmtScore(a.ciHigh) })))), ring),
        range,
        h('div.pg-cat-card-foot', ctx.gapChip(a.gap), h('span.pg-chip', t('check.nAnswers', { n: a.n })), h('span.pg-chip', Math.round((a.accuracy || 0) * 100) + '%')),
        h('p.pg-cat-card-desc', ctx.ml((c.descriptors[a.id] || [])[band.n - 1])), details);
      card.pgOnReveal = function () { ring.pgPlay(120); };
      return card;
    });
    var cal = S ? S.calibration : null;
    var calCard = h('div.pg-card.pg-cal.pg-reveal', h('div.pg-eyebrow', t('check.calibration')), h('h3.pg-h3', t('cal.' + calLabel)),
      h('p.pg-muted', cal && cal.n ? t('cal.body', { c: Math.round(cal.meanConfidence * 100), s: Math.round(cal.meanScore * 100) }) + ' ' + t('cal.tip.' + calLabel) : t('cal.tip.' + calLabel)),
      cal ? PG.fx.bars(['low', 'mid', 'high'].map(function (k, i) { var b = cal.buckets[k]; return { label: t('stake.' + k), value: b.n ? b.accuracy : null, note: b.n ? Math.round(b.accuracy * 100) + '% · ' + b.n : '–', color: ['#94a3b8', '#60a5fa', '#6366f1'][i] }; })) : null);
    // focus next: weakest topics -> practice
    var weak = [];
    areas.forEach(function (a) { (a.weak || (S ? (S.areas.filter(function (x) { return x.id === a.id; })[0].byTopic.filter(function (x) { return x.mean < 0.75; }).slice(0, 3).map(function (x) { return x.key; })) : [])).forEach(function (k) { weak.push({ area: a.id, key: k }); }); });
    var focus = h('div.pg-card.pg-focus.pg-reveal', h('div.pg-eyebrow', t('check.focus')), h('h3.pg-h3', weak.length ? t('check.focusTitle') : t('check.noWeak')),
      h('div.pg-focus-list', weak.slice(0, 6).map(function (w) {
        var tp = c.topic[w.key], u = c.unit[w.key];
        return h('button.pg-focus-row', { type: 'button', style: ctx.skillStyle(w.area), onclick: function () { if (tp) ctx.go('lesson/' + tp.unit + ':' + ({ grammar: 'grammar', phonetics: 'sounds', writing: 'writing' }[tp.kind])); else ctx.go('practice/' + ({ vocab: 'smart', listening: 'listening', idioms: 'idioms', writing: 'writing', grammar: 'grammar', phonetics: 'sounds' }[w.area])); } },
          h('span.pg-focus-dot'), h('div', h('strong', tp ? ctx.ml(tp.title) : u ? ctx.ml(u.title) : w.key), h('small', ctx.ml(c.skill[w.area].label))), U.svg(PG.icons.arrow));
      })));
    // placement on the path
    // placement: the level the score suggests, and the unit of the learner's own path (general or objectives) it opens
    var lvl = PG.objectives.levelFor(overall), ps0 = PG.pathState(c, ctx.course(), cd);
    var fr = PG.objectives.placementOpen(c, ps0.ids, lvl).frontier, pu = fr ? c.unit[fr] : null;
    var isPos = !!(compact && compact.positioning), applied = cd.placement && cd.placement.checkId === (compact && compact.id);
    var frLocked = pu && ps0.units.some(function (u) { return u.unit.id === fr && u.status === 'locked'; });
    var place = isPos ? h('div.pg-card.pg-place.is-positioning.pg-reveal', { style: pu ? ctx.unitStyle(pu) : null }, U.svg(PG.icons.compass),
        h('div', h('strong', lvl ? t('check.posTitle', { level: lvl === 'A1+' ? 'A1' : lvl }) : t('check.posStart')),
          h('small', pu && lvl ? t('check.posBody', { unit: ctx.ml(pu.title) }) : t('check.posStartBody'))),
        ctx.btn(t('check.posGo'), { kind: 'primary', icon: 'arrow', iconRight: true, onClick: function () { ctx.go('path'); } }),
        applied && lvl ? ctx.btn(t('check.posUndo'), { kind: 'ghost', size: 'sm', onClick: function () { L.setPlacement('start', compact.id); PG.ui.toast(t('check.posUndone')); ctx.go('path'); } }) : null)
      : pu && frLocked ? h('div.pg-card.pg-place.pg-reveal', { style: ctx.unitStyle(pu) }, U.svg(PG.icons.path),
        h('div', h('strong', t('check.placeTitle', { unit: ctx.ml(pu.title), level: pu.level })), h('small', t('check.placeBody'))),
        ctx.btn(t('check.placeGo'), { kind: 'primary', icon: 'arrow', iconRight: true, onClick: function () { L.setPlacement(lvl, compact && compact.id); PG.ui.toast(t('check.placed'), 'good'); ctx.go('path'); } })) : null;
    var pdfBtn = ctx.btn(t('report.pdf'), { kind: 'primary', size: 'lg', icon: 'download', onClick: function () {
      pdfBtn.disabled = true; pdfBtn.classList.add('is-loading');
      PG.reports.check(full || { check: { id: compact.id, finishedAt: compact.finishedAt, course: compact.course, length: compact.length }, summary: null, compact: compact }, c, L.profile())
        .then(function (blob) { U.download('PolyglotR_check_' + U.slug(L.profile().name) + '_' + new Date(when).toISOString().slice(0, 10) + '.pdf', blob); PG.ui.toast(t('report.done'), 'good'); })
        .catch(function (e) { console.error(e); PG.ui.toast(t('report.failed', { x: e.message }), 'bad'); })
        .then(function () { pdfBtn.disabled = false; pdfBtn.classList.remove('is-loading'); });
    } });
    var status = h('div.pg-save-status', verified ? h('span.pg-chip.is-good', U.svg(PG.icons.lock), t('check.verified')) : full && full.serverError ? h('span.pg-chip.is-bad', t('check.serverFail', { x: full.serverError })) : h('span.pg-chip', t(ctx.transport.persistent ? 'check.savedServer' : 'check.savedDevice')));
    var co = ctx.course();
    var el = h('div.pg-page.pg-results',
      h('header.pg-results-hero',
        h('div.pg-eyebrow.pg-reveal', t('check.resultsEyebrow', { d: U.fmtDate(when) }), ' · ', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)),
        h('h1.pg-display.is-small.pg-reveal', L.profile().name),
        h('div.pg-results-overall.pg-reveal',
          h('div', h('small', t('check.overall')), h('strong.pg-grad', ctx.fmtScore(overall)), h('span', t('check.outOf10') + ' · ' + ctx.bandName(overall))),
          h('div', h('small', t('check.selfVs')), h('strong', gapMean === null || gapMean === undefined ? '–' : (gapMean > 0 ? '+' : '') + PG.i18n.num(gapMean, 1)), h('span', gapMean >= 1 ? t('check.overrated') : gapMean <= -1 ? t('check.underrated') : t('check.wellJudged'))),
          h('div', h('small', t('check.calibration')), h('strong.is-sm', t('cal.' + calLabel)), h('span', cal && cal.n ? t('check.rated', { n: cal.n }) : '')),
          h('div', h('small', 'XP'), h('strong', '+' + PG.i18n.num(S ? S.xp : compact.xp || 0)), h('span', S ? t('check.bestStreak', { n: S.bestStreak }) : ''))),
        h('div.pg-cta.is-center.pg-reveal', pdfBtn,
          full ? ctx.btn(t('check.export'), { kind: 'ghost', icon: 'upload', onClick: function () { U.download('polyglotr_check_' + U.slug(L.profile().name) + '_' + new Date(when).toISOString().slice(0, 10) + '.json', JSON.stringify(full, null, 2), 'application/json'); } }) : null,
          ctx.btn(t('check.retake'), { kind: 'ghost', icon: 'redo', onClick: function () { ctx.go('check'); } })),
        status),
      place,
      radar ? h('section.pg-card.pg-radar-card.pg-reveal', h('div.pg-radar-wrap', radar),
        h('div.pg-radar-side', h('div.pg-eyebrow', t('check.reality')), h('h3.pg-h3', t('check.realityTitle')), h('p.pg-muted', t('check.realityBody')),
          h('div.pg-legend', h('span.is-self', t('check.selfRating')), h('span.is-meas', t('check.measured'))))) : null,
      h('h2.pg-h2.is-left.pg-reveal', t('check.bySkill')),
      h('div.pg-cat-grid', cards),
      h('div.pg-two', calCard, focus),
      h('p.pg-muted.is-small.pg-reveal.pg-disclaimer', t('check.disclaimer')));
    var played = false;
    return { el: el, mount: function () {
      if (radar) setTimeout(function () { radar.pgPlay(); }, 400);
      if (!played && Date.now() - when < 60000) { played = true; setTimeout(function () { PG.fx.confetti({ count: 200 }); PG.fx.sound.play('levelup'); }, 700); }
    } };
  };
})();
