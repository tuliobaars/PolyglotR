/* ==========================================================================
   61-landing.js: the product page with sign-in (learners enter a name, as in
   the first PolyglotR draft) and the first-run welcome (languages, daily goal,
   placement).
   ========================================================================== */
(function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine;

  function nameForm(ctx, opts) {
    var t = ctx.t, L = ctx.learner;
    var input = h('input.pg-input.pg-name-input', { type: 'text', placeholder: t('login.placeholder'), autocomplete: 'given-name', maxlength: 30, 'aria-label': t('login.name'), value: opts && opts.value || '' });
    var err = h('p.pg-form-error', { role: 'alert' });
    var go = ctx.btn(t('login.go'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, onClick: submit });
    function submit() {
      var nm = input.value;
      if (!E.validName(nm)) { err.textContent = t('login.badName'); input.classList.add('is-invalid'); input.focus(); return; }
      go.disabled = true; go.classList.add('is-loading'); err.textContent = '';
      var seen = PG.i18n.get();
      L.login(nm).then(function (r) {
        if (r.status === 'new' && seen !== L.settings().native && !L.settings().uiLang) ctx.setUiLang(seen);
        PG.ui.toast(r.status === 'new' ? t('login.welcomeNew', { name: r.profile.name }) : t('login.welcomeBack', { name: r.profile.name }), 'good', 3200);
        var need = L.needsSetup();
        ctx.go(need === 'full' ? 'setup' : need === 'course' ? 'setup/course' : '');
      }, function (e) {
        go.disabled = false; go.classList.remove('is-loading');
        err.textContent = e.message === 'bad_name' ? t('login.badName') : e.message;
      });
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    input.addEventListener('input', function () { input.classList.remove('is-invalid'); err.textContent = ''; });
    var recent = ctx.transport.list().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }).slice(0, 5);
    return h('div.pg-login.pg-reveal',
      h('label.pg-login-row', input, go),
      err,
      recent.length ? h('div.pg-login-recent', h('small', t('login.recent')), recent.map(function (p) {
        return h('button.pg-preset', { type: 'button', onclick: function () { input.value = p.name; submit(); } }, p.name);
      })) : null,
      h('p.pg-login-note', U.svg(PG.icons[ctx.transport.persistent ? 'lock' : 'doc']), ctx.transport.persistent ? t('login.noteServer') : t('login.noteDevice')));
  }

  /** The interface language, first thing on the product page: every interface language by its own name.
      The browser's languages give the first guess (PG.i18n.detect); a pick is remembered on this device. */
  function uiLangPicker(ctx) {
    var t = ctx.t, c = ctx.content, cur = PG.i18n.get(), picked = U.store.get('uiLangPicked', false);
    var auto = !picked && ctx.S.detected === cur;
    return h('div.pg-hero-langs.pg-reveal', { role: 'group', 'aria-label': t('landing.uiLang') },
      h('div.pg-hero-langs-head', U.svg(PG.icons.globe), h('strong', t('landing.uiLang')),
        h('small.pg-hero-langs-note', auto ? t('landing.uiLangDetected') : t('landing.uiLangHint'))),
      h('div.pg-hero-langs-list', PG.i18n.available().map(function (l) {
        var lg = c.lang[l] || { endonym: l, bcp47: l };
        return h('button.pg-uilang-pill' + (l === cur ? '.is-on' : ''), { type: 'button', lang: lg.bcp47 || l, dir: lg.dir === 'rtl' ? 'rtl' : null,
          'aria-pressed': String(l === cur), 'data-lang': l, title: c.langName(l, cur),
          onclick: function () { if (l !== PG.i18n.get() || !U.store.get('uiLangPicked', false)) ctx.setUiLang(l); } }, lg.endonym);
      })));
  }

  // =============================================================== LANDING
  PG.views.landing = function (ctx) {
    var t = ctx.t, c = ctx.content, cleanups = [];
    // the wheel: "hello" in each of the ten interface languages, in its own script and direction
    var HELLO = { en: 'Hello', pt: 'Olá', zh: '你好', es: '¡Hola!', fr: 'Bonjour', de: 'Hallo', hi: 'नमस्ते', ar: 'مرحبا', ru: 'Привет', he: 'שלום' };
    var greet = c.languages.filter(function (l) { return HELLO[l.id]; });
    var orbit = h('div.pg-orbit.is-dense.is-ten', { 'aria-hidden': 'true' }, greet.map(function (l, i) {
      return h('div.pg-orbit-slot', { style: { '--i': i, '--n': greet.length } },
        h('div.pg-orbit-tile.is-word', { style: ctx.langStyle(l.id), 'data-lang': l.id },
          h('strong', { lang: l.bcp47 || l.id, dir: l.dir === 'rtl' ? 'rtl' : 'ltr' }, HELLO[l.id]), h('span', l.tile)));
    }));
    var hero = h('section.pg-hero',
      h('div.pg-hero-copy',
        uiLangPicker(ctx),
        h('div.pg-eyebrow.pg-reveal', h('span.pg-dot'), c.enabled.map(function (l) { return c.lang[l].endonym; }).join(' · ')),
        h('h1.pg-display.pg-reveal', h('span', t('landing.h1a')), h('span.pg-grad', t('landing.h1b'))),
        h('p.pg-lede.pg-reveal', t('landing.lede')),
        nameForm(ctx)),
      h('div.pg-hero-visual', orbit, h('div.pg-hero-glow')));

    // skills bento
    var counts = {
      vocab: t('landing.count.vocab', { n: c.words.length }),
      grammar: t('landing.count.grammar', { n: c.topics.filter(function (x) { return x.kind === 'grammar'; }).length }),
      phonetics: t('landing.count.phonetics', { n: c.topics.filter(function (x) { return x.kind === 'phonetics'; }).length }),
      listening: t('landing.count.listening', { n: c.sentences.length }),
      idioms: t('landing.count.idioms', { n: c.idioms.length }),
      writing: t('landing.count.writing', { n: c.exercises.filter(function (e) { return e.kind === 'writing'; }).length }),
      speaking: t('landing.count.speaking')
    };
    var bento = h('div.pg-bento', c.skills.map(function (s, i) {
      return PG.fx.tilt(h('div.pg-bento-card.pg-reveal', { style: Object.assign(ctx.skillStyle(s.id), { transitionDelay: (i * 60) + 'ms' }) },
        h('div.pg-bento-glow'), h('div.pg-bento-icon', ctx.skillIcon(s.id)),
        h('div.pg-bento-body', h('h3', ctx.ml(s.label)), h('p', ctx.ml(s.tagline)), h('div.pg-bento-meta', h('span', counts[s.id] || '')))), 6);
    }));
    var how = h('div.pg-steps', [['01', 'landing.step1', 'path'], ['02', 'landing.step2', 'cards'], ['03', 'landing.step3', 'compass']].map(function (s, i) {
      return h('div.pg-step.pg-reveal', { style: { transitionDelay: (i * 90) + 'ms' } },
        h('div.pg-step-num', s[0]), h('div.pg-step-icon', U.svg(PG.icons[s[2]])), h('h3', t(s[1] + '.title')), h('p', t(s[1] + '.body')));
    }));
    // forgetting-curve illustration for spaced repetition
    var curve = (function () {
      var W = 460, H = 200, s = PG.fx.svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pg-curve', role: 'img', 'aria-label': t('landing.srs.aria') });
      var reviews = [0, 1, 4, 11, 30], xs = function (d) { return 20 + d * 13.5; };
      var path = '', prevX = null;
      reviews.forEach(function (d, i) {
        var next = reviews[i + 1] === undefined ? 32 : reviews[i + 1], hl = [1, 2.2, 5, 12, 30][i];
        for (var x = d; x <= next; x += 0.25) { var y = 170 - 140 * Math.pow(2, -(x - d) / hl); path += (path ? ' L' : 'M') + xs(x).toFixed(1) + ',' + y.toFixed(1); }
        if (prevX !== null) path += ' L' + xs(next).toFixed(1) + ',30';
        prevX = next;
      });
      s.appendChild(PG.fx.svgEl('path', { d: path, class: 'pg-curve-line' }));
      reviews.slice(1).forEach(function (d, i) { var c0 = PG.fx.svgEl('circle', { cx: xs(d), cy: 30, r: 5, class: 'pg-curve-dot' }); c0.style.animationDelay = (0.6 + i * 0.25) + 's'; s.appendChild(c0); });
      s.appendChild(PG.fx.svgEl('line', { x1: 20, x2: W - 10, y1: 172, y2: 172, class: 'pg-curve-axis' }));
      var lab = PG.fx.svgEl('text', { x: W - 12, y: 190, class: 'pg-curve-lab', 'text-anchor': 'end' }); lab.textContent = t('landing.srs.days'); s.appendChild(lab);
      return s;
    })();
    var nums = [[c.words.length, 'landing.num.words'], [c.sentences.length, 'landing.num.sentences'],
      [c.topics.length, 'landing.num.topics'], [c.exercises.length + c.idioms.length, 'landing.num.exercises']];
    var numbers = h('div.pg-numbers', nums.map(function (n) {
      var v = h('strong', '0'), el = h('div.pg-number.pg-reveal', v, h('span', t(n[1])));
      el.pgOnReveal = function () { PG.fx.countUp(v, n[0], 1400); };
      return el;
    }));
    var langs = h('div.pg-lang-grid', c.languages.map(function (l, i) {
      return h('div.pg-lang-card.pg-reveal' + (l.enabled ? '' : '.is-soon'), { style: Object.assign(ctx.langStyle(l.id), { transitionDelay: (i * 40) + 'ms' }) },
        ctx.langTile(l.id), h('strong', { lang: l.bcp47, dir: l.dir === 'rtl' ? 'rtl' : null }, l.endonym), h('small', c.langName(l.id)),
        h('span.pg-chip.is-mini' + (l.enabled ? '.is-good' : ''), l.enabled ? t('landing.lang.ready') : t('landing.lang.soon')));
    }));
    var modes = h('div.pg-modes', [['html', 'doc'], ['shiny', 'lock']].map(function (m) {
      return h('div.pg-mode.pg-reveal' + (ctx.S.mode === m[0] ? '.is-current' : ''), U.svg(PG.icons[m[1]]), h('h4', t('landing.mode.' + m[0] + '.title')),
        h('p', t('landing.mode.' + m[0] + '.body')), ctx.S.mode === m[0] ? h('span.pg-chip.is-good', t('landing.mode.here')) : null);
    }));
    var el = h('div.pg-landing',
      hero,
      ctx.section('is-center', [h('div.pg-eyebrow.pg-reveal', t('landing.skills.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.skills.h2a'), h('br'), h('span.pg-muted', t('landing.skills.h2b'))), bento]),
      ctx.section('is-center', [h('div.pg-eyebrow.pg-reveal', t('landing.how.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.how.h2')), how]),
      ctx.section('is-split', [
        h('div.pg-split-copy', h('div.pg-eyebrow.pg-reveal', t('landing.srs.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.srs.h2')), h('p.pg-lede.pg-reveal', t('landing.srs.body'))),
        h('div.pg-card.pg-curve-card.pg-reveal', curve, h('div.pg-legend', h('span.is-meas', t('landing.srs.memory')), h('span.is-dot', t('landing.srs.review'))))]),
      ctx.section('is-center.is-tight', [numbers]),
      ctx.section('is-center', [h('div.pg-eyebrow.pg-reveal', t('landing.langs.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.langs.h2')), h('p.pg-lede.pg-reveal', t('landing.langs.body')), langs]),
      ctx.section('is-center', [h('div.pg-eyebrow.pg-reveal', t('landing.modes.eyebrow')), h('h2.pg-h2.pg-reveal', t('landing.modes.h2')), modes]),
      ctx.section('is-center.is-final', [h('h2.pg-display.is-small.pg-reveal', t('landing.final')),
        h('div.pg-cta.is-center.pg-reveal', ctx.btn(t('landing.start'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, magnetic: true,
          onClick: function () { window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(function () { var i = U.$('.pg-name-input'); if (i) i.focus(); }, 500); } }))]));
    // long headline words (aprendidos., нелегко...) shrink the headline instead of running under the wheel
    function fitDisplay() {
      var d = U.$('.pg-hero .pg-display', el); if (!d) return;
      d.style.fontSize = '';
      var room = d.clientWidth, widest = 0;
      U.$$('span', d).forEach(function (s) { var r = document.createRange(); r.selectNodeContents(s); widest = Math.max(widest, r.getBoundingClientRect().width); });
      if (room > 0 && widest > room * 0.98) d.style.fontSize = (parseFloat(getComputedStyle(d).fontSize) * room * 0.96 / widest).toFixed(1) + 'px';
    }
    window.addEventListener('resize', fitDisplay);
    cleanups.push(function () { window.removeEventListener('resize', fitDisplay); });
    return { el: el, mount: function () { fitDisplay(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitDisplay); var i = U.$('.pg-name-input', el); if (i && window.innerWidth > 720) i.focus({ preventScroll: true }); }, destroy: function () { cleanups.forEach(function (f) { f(); }); } };
  };

  // ================================================================= SETUP
  /**
   * The one-time setup of a new learner (and of each new course): languages, objectives, a little about the
   * learner (experience, deadline, daily goal), then the plan and the choice between the positioning test
   * and the beginning of the path. Each step is saved at once, so a learner who leaves comes back to it.
   * Route 'setup' (all steps) or 'setup/course' (a course: objectives, about, plan).
   */
  PG.views.setup = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, st = L.settings(), info = L.info();
    var courseMode = ctx.params[0] === 'course' || ctx.S.route === 'setup/course';
    var STEPS = courseMode ? ['objectives', 'about', 'plan'] : ['languages', 'objectives', 'about', 'plan'];
    var step = Math.max(0, Math.min(STEPS.length - 1, courseMode ? 0 : STEPS.indexOf(info.setupStep || 'languages')));
    var pl = L.plan();
    var sel = { native: st.native, target: st.target, goal: st.goal || 20, objectives: L.objectives().slice(), level: pl.level === undefined ? null : pl.level,
      horizon: pl.horizon || 'none' };
    var HORIZONS = [['none', 0], ['1m', 1], ['3m', 3], ['6m', 6], ['1y', 12]];
    var body = h('div.pg-setup-body');
    var pickTarget = function () { if (sel.target === sel.native) sel.target = L.defaultTarget(sel.native, c.enabled); };

    function langTiles(kind) {
      var list = kind === 'native' ? c.enabled : c.enabled.filter(function (l) { return l !== sel.native; });
      return h('div.pg-pick-grid.is-langs', list.map(function (l) {
        return h('button.pg-pick' + (sel[kind] === l ? '.is-on' : ''), { type: 'button', style: ctx.langStyle(l), 'aria-pressed': String(sel[kind] === l),
          onclick: function () { sel[kind] = l; pickTarget(); if (kind === 'native' && !st.uiLang) PG.i18n.set(l); paint(); } },
          h('span.pg-pick-check', U.svg(PG.icons.check)), h('span.pg-pick-icon', c.lang[l].tile),
          h('span.pg-pick-label', { lang: c.lang[l].bcp47 }, kind === 'native' ? c.langName(l, l) : c.langName(l)), h('span.pg-pick-meta', c.lang[l].endonym));
      }));
    }
    function objectiveCards() {
      var cards = c.objectives.map(function (o) {
        var on = sel.objectives.indexOf(o.id) >= 0;
        return h('button.pg-obj-card' + (on ? '.is-on' : ''), { type: 'button', style: ctx.objStyle(o), 'aria-pressed': String(on),
          onclick: function () {
            if (on) sel.objectives = sel.objectives.filter(function (x) { return x !== o.id; });
            else if (sel.objectives.length < 3) sel.objectives.push(o.id);
            else PG.ui.toast(t('setup.maxObjectives'));
            paint();
          } },
          h('span.pg-pick-check', U.svg(PG.icons.check)), ctx.objIcon(o, 'is-lg'),
          h('strong', ctx.ml(o.title)), h('span.pg-obj-tagline', ctx.ml(o.tagline)), h('small', ctx.ml(o.goal)));
      });
      var general = h('button.pg-obj-card.is-general' + (!sel.objectives.length ? '.is-on' : ''), { type: 'button', 'aria-pressed': String(!sel.objectives.length),
        onclick: function () { sel.objectives = []; paint(); } },
        h('span.pg-pick-check', U.svg(PG.icons.check)), h('span.pg-obj-icon.is-lg.is-general', U.svg(PG.icons.path)), h('strong', t('setup.general')), h('span.pg-obj-tagline', t('setup.generalTag')), h('small', t('setup.generalBody')));
      return h('div.pg-obj-grid', cards.concat([general]));
    }
    function pathPreview() {
      var ord = PG.objectives.order(c, sel.objectives), first = ord.ids.slice(0, Math.max(5, Math.min(8, ord.nFocus)));
      return h('div.pg-path-preview', first.map(function (id, i) {
        var u = c.unit[id];
        return h('span.pg-preview-unit' + (u.kind === 'mission' ? '.is-mission' : ''), { style: ctx.unitStyle(u) }, h('i', String(i + 1)), U.svg(PG.icons[u.icon] || PG.icons.book), ctx.ml(u.title));
      }), ord.ids.length > first.length ? h('span.pg-muted', t('setup.andMore', { n: ord.ids.length - first.length })) : null);
    }
    function deadline() {
      var m = HORIZONS.filter(function (x) { return x[0] === sel.horizon; })[0];
      if (!m || !m[1]) return null;
      var d = new Date(); d.setMonth(d.getMonth() + m[1]); return U.dayKey(d);
    }
    function planText() {
      var ord = PG.objectives.order(c, sel.objectives), n = ord.nFocus || ord.ids.length, dl = deadline();
      if (!dl) return t('setup.paceFree', { n: n, xp: sel.goal });
      var weeks = Math.max(1, E.daysBetween(U.dayKey(), dl) / 7), per = Math.max(0.5, Math.round(10 * n / weeks) / 10);
      return t('setup.paceDeadline', { n: n, d: U.fmtDate(dl + 'T12:00:00'), w: PG.i18n.num(per, per % 1 ? 1 : 0) });
    }
    function save(nextStep) {
      var nm = STEPS[step];
      if (nm === 'languages') { st.goal = st.goal || 20; L.setCourse(sel.native, sel.target); }
      if (nm === 'objectives') L.setObjectives(sel.objectives);
      if (nm === 'about') { st.goal = sel.goal; L.setPlan({ level: sel.level === null ? 0 : sel.level, horizon: sel.horizon, deadline: deadline() }); }
      if (!courseMode && nextStep !== undefined) L.info().setupStep = STEPS[nextStep];
      if (PG.usage) {
        PG.usage.track('setup', { step: nm, course: courseMode || undefined });
        if (nm === 'objectives') PG.usage.track('objectives', { ids: sel.objectives.slice() });
      }
      L.touch(true);
    }
    function nav(to) { save(to); step = to; paint(); window.scrollTo({ top: 0, behavior: 'instant' }); }
    function stepView() {
      var nm = STEPS[step], lang = c.langName(sel.target);
      if (nm === 'languages') return [
        h('h1.pg-h1', t('setup.langH1', { name: L.profile().name })), h('p.pg-lede', t('setup.langLede')),
        h('h3.pg-h3', t('welcome.speak')), langTiles('native'), h('h3.pg-h3', t('welcome.learn')), langTiles('target')];
      if (nm === 'objectives') return [
        h('h1.pg-h1', t('setup.objH1', { lang: lang })), h('p.pg-lede', t('setup.objLede')),
        objectiveCards(),
        h('div.pg-card.pg-preview-card', h('div.pg-eyebrow', t('setup.previewTitle')), pathPreview())];
      if (nm === 'about') return [
        h('h1.pg-h1', t('setup.aboutH1')), h('p.pg-lede', t('setup.aboutLede', { lang: lang })),
        h('h3.pg-h3', t('setup.levelQ', { lang: lang })),
        h('div.pg-level-picks', [0, 1, 2, 3].map(function (v) {
          return h('button.pg-level-pick' + (sel.level === v ? '.is-on' : ''), { type: 'button', 'aria-pressed': String(sel.level === v), onclick: function () { sel.level = v; paint(); } },
            h('span.pg-level-bars', [0, 1, 2, 3].map(function (k) { return h('i' + (k <= v ? '.is-on' : '')); })),
            h('strong', t('setup.level' + v)), h('small', t('setup.level' + v + '.desc', { lang: lang })));
        })),
        h('h3.pg-h3', t('setup.horizonQ')),
        h('div.pg-seg.is-lg.is-5', HORIZONS.map(function (x) {
          return h('button' + (sel.horizon === x[0] ? '.is-on' : ''), { type: 'button', onclick: function () { sel.horizon = x[0]; paint(); } }, h('strong', t('setup.horizon.' + x[0])));
        })),
        h('h3.pg-h3', t('welcome.goal')),
        h('div.pg-seg.is-lg.is-4', E.GOALS.map(function (g, i) {
          return h('button' + (sel.goal === g ? '.is-on' : ''), { type: 'button', onclick: function () { sel.goal = g; paint(); } }, h('strong', t('goal.name' + i)), h('small', t('goal.xp', { n: g })));
        }))];
      // plan
      var objs = sel.objectives.map(function (id) { return c.objective[id]; });
      var recommend = (sel.level || 0) >= 1;
      return [
        h('h1.pg-h1', t('setup.planH1')), h('p.pg-lede', t('setup.planLede', { lang: lang })),
        h('div.pg-plan-card.pg-card',
          h('div.pg-plan-row', ctx.langTile(sel.native, 'is-sm'), ' → ', ctx.langTile(sel.target, 'is-sm'), h('strong', lang),
            objs.length ? objs.map(function (o) { return h('span.pg-chip.pg-obj-chip', { style: ctx.objStyle(o) }, U.svg(PG.icons[o.icon] || PG.icons.target), ctx.ml(o.title)); }) : h('span.pg-chip', t('setup.general'))),
          objs.length ? h('ul.pg-plan-goals', objs.map(function (o) { return h('li', ctx.objIcon(o, 'is-xs'), h('span', ctx.ml(o.goal))); })) : null,
          h('div.pg-eyebrow', t('setup.previewTitle')), pathPreview(),
          h('p.pg-plan-pace', U.svg(PG.icons.timer), planText())),
        h('div.pg-plan-choices',
          h('button.pg-plan-choice' + (recommend ? '.is-recommended' : ''), { type: 'button', onclick: function () { save(); L.finishSetup(); if (PG.usage) PG.usage.track('setup', { step: 'done', choice: 'positioning' }); PG.check.startPositioning(ctx); } },
            U.svg(PG.icons.compass), h('strong', t('setup.placeTitle')), h('span', t('setup.placeBody', { lang: lang })), recommend ? h('span.pg-chip.is-mini.is-info', t('setup.recommended')) : null),
          h('button.pg-plan-choice' + (!recommend ? '.is-recommended' : ''), { type: 'button', onclick: function () { save(); L.finishSetup(); if (PG.usage) PG.usage.track('setup', { step: 'done', choice: 'path' }); ctx.go('path'); } },
            U.svg(PG.icons.play), h('strong', t('setup.startTitle')), h('span', t('setup.startBody')), !recommend ? h('span.pg-chip.is-mini.is-info', t('setup.recommended')) : null))];
    }
    function paint() {
      var nm = STEPS[step];
      U.clear(body).appendChild(h('div',
        h('div.pg-setup-steps', { 'aria-label': t('setup.stepOf', { a: step + 1, b: STEPS.length }) }, STEPS.map(function (x, i) {
          return h('span.pg-setup-step' + (i === step ? '.is-now' : i < step ? '.is-done' : ''), h('i', i < step ? U.svg(PG.icons.check) : String(i + 1)), h('small', t('setup.step.' + x)));
        })),
        h('header.pg-page-head.is-setup', h('div.pg-eyebrow', courseMode ? t('setup.courseEyebrow', { lang: c.langName(sel.target) }) : t('welcome.eyebrow', { name: L.profile().name })), stepView()),
        nm !== 'plan' ? h('div.pg-setup-foot',
          step > 0 ? ctx.btn(t('setup.back'), { kind: 'ghost', icon: 'back', onClick: function () { nav(step - 1); } }) : h('span.pg-muted', t('setup.changeLater')),
          ctx.btn(t('setup.next'), { kind: 'primary', size: 'lg', icon: 'arrow', iconRight: true, disabled: nm === 'about' && sel.level === null, onClick: function () { nav(step + 1); } }))
          : h('div.pg-setup-foot', ctx.btn(t('setup.back'), { kind: 'ghost', icon: 'back', onClick: function () { nav(step - 1); } }), h('span.pg-muted', t('setup.changeLater')))));
    }
    paint();
    return { el: h('div.pg-page.pg-welcome.pg-setup-page', body) };
  };
  PG.views.welcome = PG.views.setup;
  PG.views.nameForm = nameForm;
})();
