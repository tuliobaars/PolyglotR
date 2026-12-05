/* ==========================================================================
   72-settings.js: settings (languages, goal, audio, lesson options, data) and
   the About page (how PolyglotR teaches and measures).
   ========================================================================== */
PG.views.settings = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, p = L.profile(), st = L.settings(), co = ctx.course();
  function changed(msg) { L.touch(); PG.ui.toast(msg || t('settings.saved'), 'good', 1600); }
  function row(label, hint, control) { return h('div.pg-setting', h('div', h('strong', label), hint ? h('small', hint) : null), control); }
  function toggle(key, def, after) {
    var on = st[key] === undefined ? def : !!st[key];
    var b = h('button.pg-switch' + (on ? '.is-on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: function () {
      on = !on; st[key] = on; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); if (after) after(on); changed(); } }, h('i'));
    return b;
  }
  function seg(values, cur, labels, onPick) {
    var s = h('div.pg-seg.is-small', values.map(function (v, i) {
      return h('button' + (v === cur ? '.is-on' : ''), { type: 'button', onclick: function () { U.$$('button', s).forEach(function (b, k) { b.classList.toggle('is-on', values[k] === v); }); onPick(v); } }, labels[i]);
    }));
    return s;
  }
  var langSel = function (val, list, onPick) {
    return h('select.pg-input.is-sm', { onchange: function (e) { onPick(e.target.value); } }, list.map(function (l) { return h('option', { value: l, selected: l === val || null }, c.langName(l, l === val ? null : null)); }));
  };
  var voices = PG.speech.voicesFor(co.target);
  var voiceSel = h('select.pg-input.is-sm', { disabled: !voices.length || null, onchange: function (e) { st.voices = st.voices || {}; st.voices[co.target] = e.target.value; PG.speech.configure({ voices: st.voices }); PG.speech.speak(c.word.hello.t[co.target], co.target, { explicit: true }); changed(); } },
    voices.length ? voices.map(function (v) { return h('option', { value: v.voiceURI, selected: (st.voices || {})[co.target] === v.voiceURI || null }, v.name + ' (' + v.lang + ')'); }) : h('option', t('settings.noVoices')));
  // how natural the device voice is, and how to get a better one
  var tier = PG.speech.voiceTier(PG.speech.voiceFor(co.target));
  var tierInfo = h('div.pg-voice-tier',
    h('span.pg-chip.is-mini.is-tier-' + tier, t('voice.tier.' + tier)),
    h('details.pg-voice-help', h('summary', t('voice.help')), h('ul', ['mac', 'ios', 'win', 'android', 'edge'].map(function (k) { return h('li', t('voice.help.' + k)); }))));
  // the natural (neural) voice service
  var nv = PG.speech.natural, nc = nv.conf(), sv = nv.server();
  var nvBox = (function () {
    if (sv && sv.length) {
      var on = !nc.off;
      var b = h('button.pg-switch' + (on ? '.is-on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': t('voice.natural'), onclick: function () {
        on = !on; var c2 = nv.conf(); c2.off = !on; U.store.set('naturalVoice', c2); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on));
        PG.speech.speak(c.word.hello.t[co.target], co.target, { explicit: true }); changed(); } }, h('i'));
      return h('div.pg-natural-box', b, h('small.pg-muted', t('voice.serverLangs', { langs: sv.map(function (l) { return c.langName(l); }).join(', ') })));
    }
    var url = h('input.pg-input.is-sm.pg-natural-url', { type: 'url', value: nc.url || '', placeholder: 'http://localhost:8880/v1', 'aria-label': t('voice.url') });
    var key = h('input.pg-input.is-sm', { type: 'password', value: nc.key || '', autocomplete: 'off', placeholder: t('voice.keyOptional'), 'aria-label': t('voice.key') });
    var onBox = h('input', { type: 'checkbox', checked: nc.on || null, 'aria-label': t('voice.use') });
    var msg = h('small.pg-muted.pg-natural-msg', { role: 'status' });
    var save = function () { U.store.set('naturalVoice', Object.assign(nv.conf(), { url: url.value.trim(), key: key.value.trim(), on: onBox.checked, off: false })); nv.reset(); };
    return h('div.pg-natural-box',
      h('div.pg-media-row', url, key),
      h('label.pg-media-check', onBox, h('span', t('voice.use'))),
      h('div.pg-cta', ctx.btn(t('voice.test'), { kind: 'ghost', size: 'sm', icon: 'sound', onClick: function () {
        save(); msg.textContent = t('voice.testing');
        nv.test(nv.conf()).then(function (n) { msg.textContent = t('voice.testOk', { kb: Math.max(1, Math.round(n / 1024)) }); PG.speech.speak(c.word.hello.t[co.target], co.target, { explicit: true }); },
          function (e) { msg.textContent = t('voice.testFail', { msg: e.message }); });
      } }), ctx.btn(t('media.saveKeys'), { kind: 'ghost', size: 'sm', icon: 'check', onClick: function () { save(); changed(); } })), msg);
  })();
  var speedSeg = seg(PG.speech.SPEEDS, PG.speech.speedFor(co.target), PG.speech.SPEEDS.map(function (v) { return v + '×'; }), function (v) {
    st.speed = Object.assign({}, st.speed || {}); st.speed[co.target] = v; PG.speech.setSpeed(co.target, v);
    PG.speech.speak(c.word.thanks.t[co.target], co.target, { explicit: true }); changed(); });
  var fxToggle = (function () {
    var on = PG.fx.sound.on();
    var b = h('button.pg-switch' + (on ? '.is-on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: function () {
      on = PG.fx.sound.set(!on); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); changed(); } }, h('i'));
    return b;
  })();
  var muteToggle = (function () {
    var on = PG.speech.isMuted();
    var b = h('button.pg-switch' + (on ? '.is-on' : ''), { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: function () {
      on = PG.speech.setMuted(!on); b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); PG.app.paintNav(); changed(); } }, h('i'));
    return b;
  })();
  var importIn = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: function () {
    var f = importIn.files[0]; if (!f) return;
    U.readFile(f).then(function (txt) {
      var j = JSON.parse(txt), q = j.profile || j;
      if (!q || !q.courses) throw new Error(t('settings.importBad'));
      var merged = E.mergeProfile(p, Object.assign({}, q, { key: p.key, name: p.name }));
      Object.keys(merged).forEach(function (k) { p[k] = merged[k]; });
      L.touch(true); PG.ui.toast(t('settings.imported'), 'good'); ctx.rerender();
    }).catch(function (e) { PG.ui.toast(e.message || t('settings.importBad'), 'bad'); });
    importIn.value = '';
  } });
  // ------------------------------------------------------------ you and your goals
  var cd = L.course(), info = L.info(), plan = cd.plan || {}, objs = L.objectives().map(function (id) { return c.objective[id]; }).filter(Boolean);
  var about = h('section.pg-card.pg-about-you.pg-reveal', h('h3.pg-h3', t('settings.you')),
    row(t('settings.youName'), t('settings.youSince', { d: U.fmtDate(p.createdAt) }), h('strong', p.name)),
    row(t('settings.youObjectives', { lang: c.langName(co.target) }), objs.length ? objs.map(function (o) { return ctx.ml(o.goal); }).join(' ') : t('setup.generalBody'),
      h('div.pg-cta.is-tight', objs.map(function (o) { return h('span.pg-chip.pg-obj-chip', { style: ctx.objStyle(o) }, U.svg(PG.icons[o.icon] || PG.icons.target), ctx.ml(o.title)); }),
        ctx.btn(t('settings.change'), { kind: 'ghost', size: 'sm', icon: 'target', onClick: function () { ctx.go('setup/course'); } }))),
    row(t('settings.youLevel'), plan.deadline ? t('settings.youDeadline', { d: U.fmtDate(plan.deadline + 'T12:00:00') }) : t('settings.youNoDeadline'),
      h('span.pg-chip', t('setup.level' + (plan.level || 0)))),
    row(t('settings.youPlacement'), t('settings.youPlacementHint'),
      h('div.pg-cta.is-tight', cd.placement && cd.placement.level && cd.placement.level !== 'start' ? h('span.pg-chip.is-info', cd.placement.level === 'A1+' ? 'A1' : cd.placement.level) : h('span.pg-chip', t('settings.youNotPlaced')),
        ctx.btn(t('path.placement'), { kind: 'ghost', size: 'sm', icon: 'compass', onClick: function () { PG.check.startPositioning(ctx); } }))));

  // ------------------------------------------------------------------ performance
  var perfBody = h('div.pg-perf');
  function paintPerf() {
    var r = PG.perf.report(), log = U.store.get('perfLog', []);
    var kv = function (k, v) { return h('div.pg-kv', h('span', k), h('strong', v === null || v === undefined ? '–' : String(v))); };
    U.clear(perfBody).appendChild(h('div.pg-perf-grid',
      h('div', kv(t('perf.firstView'), r.boot.firstView !== null ? r.boot.firstView + ' ms' : null), kv(t('perf.boot'), r.boot.contentToFirstView !== null ? r.boot.contentToFirstView + ' ms' : null),
        kv(t('perf.views'), r.views.medianMs !== null ? t('perf.viewsVal', { m: r.views.medianMs, x: r.views.maxMs }) : null), kv(t('perf.longTasks'), t('perf.longTasksVal', { n: r.longTasks.n, ms: r.longTasks.totalMs }))),
      h('div', kv(t('perf.fps'), r.fps.idle !== null ? r.fps.idle + ' fps' : null), kv(t('perf.fpsViews'), r.fps.medianAfterViews !== null ? r.fps.medianAfterViews + ' fps' : null),
        kv(t('perf.effects'), t('perf.mode.' + r.effects) + ' · ' + r.effectsReason), kv(t('perf.device'), r.device.browser + (r.device.cores ? ' · ' + r.device.cores + ' ' + t('perf.cores') : '')))),
      log.length > 1 ? h('div.pg-perf-trend', h('small', t('perf.trend', { n: log.length })), PG.fx.sparkline(log.map(function (x) { return x.fps || 0; }), { width: 160, height: 28 })) : null);
  }
  paintPerf();
  var perf = h('section.pg-card.pg-reveal', h('h3.pg-h3', t('perf.title')), h('p.pg-muted', t('perf.lede')),
    row(t('perf.effectsLabel'), t('perf.effectsHint'), seg(['auto', 'full', 'lite'], PG.perf.pref(), [t('perf.mode.auto'), t('perf.mode.full'), t('perf.mode.lite')], function (v) { PG.perf.setEffects(v); paintPerf(); changed(t('perf.applied')); })),
    perfBody,
    h('div.pg-cta',
      ctx.btn(t('perf.measure'), { kind: 'ghost', icon: 'timer', onClick: function () {
        PG.fx.confetti({ count: 140 });
        PG.perf.sample('measure', 2500).then(function (x) { paintPerf(); if (x) PG.ui.toast(t('perf.measured', { n: x.fps }), 'good'); });
      } }),
      ctx.btn(t('perf.download'), { kind: 'ghost', icon: 'download', onClick: function () {
        U.download('polyglotr_performance_' + U.dayKey() + '.json', JSON.stringify({ schema: 'polyglotr/perf@1', at: new Date().toISOString(), report: PG.perf.report(), history: U.store.get('perfLog', []) }, null, 2), 'application/json'); } })));

  // -------------------------------------------------------------- your usage (this device's usage log)
  var usageBody = h('div.pg-usage');
  function paintUsage() {
    var sm = PG.usage.summary(null, null), VIEW = { home: 'usage.home', landing: 'usage.home', setup: 'usage.setup', path: 'nav.path', vocab: 'nav.vocab', cards: 'nav.cards', practice: 'nav.practice', speak: 'nav.speak', progress: 'nav.progress',
      player: 'usage.lessons', settings: 'nav.settings', checkSetup: 'nav.check', checkPredict: 'nav.check', checkQuiz: 'nav.check', checkResults: 'nav.check', class: 'nav.class', about: 'nav.about' };
    var vs = Object.keys(sm.views).map(function (k) { return { k: k, ms: sm.views[k].ms }; }).sort(function (a, b) { return b.ms - a.ms; }).slice(0, 6), maxMs = vs.length ? vs[0].ms : 1;
    var lk = Object.keys(sm.lessons).sort(function (a, b) { return sm.lessons[b].started - sm.lessons[a].started; }).slice(0, 6);
    U.clear(usageBody).appendChild(h('div.pg-usage-grid',
      h('div', h('div.pg-kv', h('span', t('usage.sessions')), h('strong', String(sm.sessions))), h('div.pg-kv', h('span', t('usage.days')), h('strong', String(sm.days))),
        h('div.pg-kv', h('span', t('usage.minutes')), h('strong', String(sm.minutes))), h('div.pg-kv', h('span', t('usage.events')), h('strong', String(sm.events)))),
      h('div', h('small.pg-eyebrow', t('usage.timePerView')), vs.length ? PG.fx.bars(vs.map(function (v) {
        return { label: VIEW[v.k] ? t(VIEW[v.k]) : v.k, value: v.ms / maxMs, note: Math.max(1, Math.round(v.ms / 60000)) + ' min', color: '#6366f1' }; })) : h('p.pg-muted.is-small', t('usage.none'))),
      h('div', h('small.pg-eyebrow', t('usage.lessons')), lk.length ? PG.fx.bars(lk.map(function (k) {
        var l = sm.lessons[k], nm = k.indexOf('practice:') === 0 ? t('practice.' + k.slice(9) + '.title') : t('lesson.' + (k === 'words' ? 'words1' : k));
        return { label: nm, value: l.started ? l.finished / l.started : 0, note: t('usage.finished', { a: l.finished, b: l.started }), color: '#10b981' }; })) : h('p.pg-muted.is-small', t('usage.none')))));
  }
  var usageCard = h('section.pg-card.pg-reveal', h('h3.pg-h3', t('usage.title')), h('p.pg-muted', ctx.transport.persistent ? t('usage.ledeServer') : t('usage.ledeDevice')),
    row(t('settings.usage'), t('settings.usageHint'), toggle('usage', true, function (on) { if (PG.usage) PG.usage.track('usage_toggle', { on: on }); })),
    usageBody,
    h('div.pg-cta',
      ctx.btn(t('usage.download'), { kind: 'ghost', icon: 'download', onClick: function () {
        U.download('polyglotr_usage_' + U.dayKey() + '.json', JSON.stringify({ schema: 'polyglotr/usage@1', at: new Date().toISOString(), summary: PG.usage.summary(), events: PG.usage.log() }, null, 1), 'application/json'); } }),
      ctx.btn(t('usage.clear'), { kind: 'ghost', icon: 'trash', onClick: function () { PG.usage.clear(); paintUsage(); changed(t('usage.cleared')); } })));
  paintUsage();

  var el = h('div.pg-page.pg-settings',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', p.name), h('h1.pg-h1.pg-reveal', t('settings.h1'))),
    about,
    h('section.pg-card.pg-reveal', h('h3.pg-h3', t('settings.languages')),
      row(t('settings.native'), t('settings.nativeHint'), langSel(st.native, c.enabled, function (l) { L.setCourse(l, null); if (L.needsSetup()) ctx.go('setup/course'); else ctx.rerender(); })),
      row(t('settings.target'), t('settings.targetHint'), langSel(st.target, c.enabled.filter(function (l) { return l !== st.native; }), function (l) { L.setCourse(null, l); if (L.needsSetup()) ctx.go('setup/course'); else ctx.rerender(); })),
      row(t('settings.uiLang'), t('settings.uiLangHint'), h('select.pg-input.is-sm.pg-uilang-select', { 'aria-label': t('settings.uiLang'), onchange: function (e) { PG.app.setUiLang(e.target.value || null); } },
        h('option', { value: '', selected: !st.uiLang || null }, t('settings.uiLangSame', { lang: c.lang[st.native] ? c.lang[st.native].endonym : st.native })),
        PG.i18n.available().map(function (l) { return h('option', { value: l, selected: st.uiLang === l || null }, (c.lang[l] || { endonym: l }).endonym); }))),
      row(t('settings.roman'), t('settings.romanHint'), toggle('romanFront', true)),
      row(t('settings.scriptSize'), t('settings.scriptSizeHint'), seg([1, 1.15, 1.3], st.scriptSize || 1, [t('settings.size1'), t('settings.size2'), t('settings.size3')], function (v) {
        st.scriptSize = v; PG.app.applyScriptSize(v); changed(); })),
      row(t('settings.theme'), t('settings.themeHint'), h('div.pg-theme-seg', seg(['auto', 'light', 'dark'], U.store.get('theme', 'auto'), [t('settings.themeAuto'), t('nav.themeLight'), t('nav.themeDark')], function (v) {
        PG.app.setTheme(v); PG.ui.toast(t('settings.saved'), 'good', 1600); })))),
    h('section.pg-card.pg-reveal', h('h3.pg-h3', t('settings.goals')),
      row(t('settings.goal'), t('settings.goalHint'), seg(E.GOALS, st.goal || 20, E.GOALS.map(function (g, i) { return t('goal.name' + i) + ' · ' + g; }), function (v) { st.goal = v; changed(); })),
      row(t('settings.newPerDay'), t('settings.newPerDayHint'), seg([5, 10, 15, 20, 30], st.newPerDay || 10, ['5', '10', '15', '20', '30'], function (v) { st.newPerDay = v; changed(); })),
      row(t('settings.leaderboard'), t('settings.leaderboardHint'), toggle('leaderboard', true))),
    h('section.pg-card.pg-reveal', h('h3.pg-h3', t('settings.audio')),
      row(t('settings.voice', { lang: c.langName(co.target) }), voices.length ? t('settings.voiceHint') : t('speak.installVoice'), h('div.pg-voice-cell', voiceSel, tierInfo)),
      row(t('voice.natural'), t(sv && sv.length ? 'voice.naturalServer' : 'voice.naturalHint'), nvBox),
      row(t('settings.speed', { lang: c.langName(co.target) }), t('settings.speedHint'), speedSeg),
      row(t('settings.fx'), t('settings.fxHint'), fxToggle),
      row(t('settings.muted'), t('settings.mutedHint'), muteToggle),
      row(t('settings.autoplay'), t('settings.autoplayHint'), toggle('autoplay', true)),
      row(t('settings.speakLessons'), PG.speech.canListen() ? t('settings.speakLessonsHint') : t('speak.srNo'), toggle('speakInLessons', true)),
      row(t('settings.immersion'), t('settings.immersionHint'), toggle('immersion', false))),
    h('section.pg-card.pg-reveal.pg-settings-content', h('h3.pg-h3', t('edit.h1')),
      h('p.pg-muted', t('edit.settingsLede', { n: L.edits().length })),
      h('div.pg-cta', ctx.btn(t('edit.open'), { kind: 'ghost', icon: 'pen', onClick: function () { ctx.go('edit'); } }))),
    h('section.pg-card.pg-reveal', h('h3.pg-h3', t('settings.data')),
      row(t('settings.install'), PG.pwa.standalone() ? t('settings.installed') : PG.pwa.canInstall() ? t('settings.installHint') : PG.pwa.ios() ? t('settings.installIos') : t('settings.installHow'),
        PG.pwa.standalone() ? h('span.pg-chip.is-good', U.svg(PG.icons.check), t('settings.installed').split(':')[0])
          : ctx.btn(t('settings.installGo'), { kind: 'ghost', size: 'sm', icon: 'download', disabled: !PG.pwa.canInstall(), onClick: function () { PG.pwa.install().then(function () { ctx.rerender(); }); } })),
      h('p.pg-muted', ctx.transport.persistent ? t('settings.whereServer') : t('settings.whereDevice')),
      h('div.pg-cta',
        ctx.btn(t('prog.export'), { kind: 'ghost', icon: 'upload', onClick: function () { U.download('polyglotr_progress_' + U.slug(p.name) + '_' + U.dayKey() + '.json', JSON.stringify({ schema: 'polyglotr/export@1', exportedAt: new Date().toISOString(), profile: p }, null, 2), 'application/json'); } }),
        ctx.btn(t('settings.import'), { kind: 'ghost', icon: 'download', onClick: function () { importIn.click(); } }), importIn,
        ctx.btn(t('settings.reset', { lang: c.langName(co.target) }), { kind: 'ghost', icon: 'trash', onClick: function () {
          var m = PG.ui.modal(h('div.pg-modal-body', h('h3', t('settings.resetTitle')), h('p', t('settings.resetBody', { lang: c.langName(co.target) })),
            h('div.pg-modal-actions', ctx.btn(t('app.cancel'), { kind: 'ghost', onClick: function () { m.close(); } }),
              ctx.btn(t('settings.resetGo'), { kind: 'danger', onClick: function () { m.close(); L.resetCourse(); PG.ui.toast(t('settings.resetDone')); ctx.go('path'); } })))); } }),
        !ctx.transport.persistent ? ctx.btn(t('settings.delete'), { kind: 'ghost', icon: 'trash', onClick: function () {
          var m = PG.ui.modal(h('div.pg-modal-body', h('h3', t('settings.deleteTitle', { name: p.name })), h('p', t('settings.deleteBody')),
            h('div.pg-modal-actions', ctx.btn(t('app.cancel'), { kind: 'ghost', onClick: function () { m.close(); } }),
              ctx.btn(t('settings.deleteGo'), { kind: 'danger', onClick: function () { m.close(); var k = p.key; L.logout(); ctx.transport.remove(k); ctx.go(''); } })))); } }) : null)),
    usageCard,
    perf,
    h('p.pg-muted.is-small', t('settings.version', { v: PG.version, c: c.version })));
  return { el: el };
};

PG.views.about = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, t = ctx.t, c = ctx.content, E = ctx.E;
  var levels = h('div.pg-level-table', E.BANDS.map(function (b, i) {
    return h('div.pg-level-row.pg-reveal', h('span.pg-level-n', (2 * i) + '–' + (2 * i + 2)), h('strong', t('band.' + b.key)), h('span.pg-muted', t('about.band' + (i + 1))));
  }));
  var cards = [['path', 'about.c1'], ['cards', 'about.c2'], ['translate', 'about.c3'], ['mic', 'about.c4'], ['compass', 'about.c5'], ['mirror', 'about.c6'], ['chart', 'about.c7'], ['shield', 'about.c8']]
    .map(function (x, i) { return h('div.pg-step.pg-reveal', { style: { transitionDelay: (i * 50) + 'ms' } }, h('div.pg-step-icon', U.svg(PG.icons[x[0]])), h('h3', t(x[1] + '.title')), h('p', t(x[1] + '.body'))); });
  var el = h('div.pg-page.pg-method',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('nav.about')), h('h1.pg-h1.pg-reveal', t('about.h1')), h('p.pg-lede.pg-reveal', t('about.lede'))),
    h('div.pg-steps.is-3', cards),
    h('div.pg-two',
      h('div.pg-card.pg-reveal', h('div.pg-eyebrow', t('about.scale')), h('h3.pg-h3', t('about.scaleTitle')), levels, h('p.pg-muted.is-small', t('about.scaleBody'))),
      h('div.pg-card.pg-reveal', h('div.pg-eyebrow', t('about.content')), h('h3.pg-h3', t('about.contentTitle')),
        h('p', t('about.contentBody', { w: c.words.length, s: c.sentences.length, g: c.topics.length, e: c.exercises.length, i: c.idioms.length, k: c.checkCount() })),
        h('p.pg-muted', t('about.extend')))),
    photoCredits());
  /** Credits of the word photos (their licences ask for attribution); the list opens on demand. */
  function photoCredits() {
    var ps = c.pictures || [], lang = PG.i18n.get();
    var head = [h('div.pg-eyebrow', t('about.photos')), h('h3.pg-h3', t('about.photosTitle'))];
    if (!ps.length) return h('section.pg-card.pg-credits.pg-reveal', head, h('p.pg-muted', t('about.photosNone')));
    var list = h('div.pg-credit-list');
    var details = h('details.pg-credit-details', h('summary', t('about.photosShow', { n: ps.length })), list);
    details.addEventListener('toggle', function () {
      if (!details.open || list.firstChild) return;                      // built on first open
      ps.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (p) {
        var w = c.word[p.id];
        list.appendChild(h('div.pg-credit-row', ctx.photo(p, 'is-thumb'),
          h('div', h('strong', w.t[lang] || w.t.en || p.id), h('small', (p.title ? '“' + p.title + '” · ' : '') + ctx.photoCredit(p))),
          p.source ? h('a.pg-credit-link', { href: p.source, target: '_blank', rel: 'noopener noreferrer' }, t('about.photoSource')) : null));
      });
    });
    return h('section.pg-card.pg-credits.pg-reveal', head, h('p', t('about.photosBody', { n: ps.length })), details);
  }
  return { el: el };
};
