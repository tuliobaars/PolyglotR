/* ==========================================================================
   60-app.js: application shell: router, navigation, course switcher, learner
   chips (streak, XP, daily goal, saving), theme, sound and shared view helpers.
   (Structure adapted from QuantSkill's shell.)
   ========================================================================== */
PG.views = {};
PG.app = (function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine, L = PG.learner, t = PG.i18n.t, ml = PG.i18n.ml;

  var S = { root: null, content: null, transport: null, mode: 'html', view: null, route: '', params: [] };

  // [pattern, view, {login, focus}]
  var ROUTES = [
    [/^$/, 'home'], [/^welcome$/, 'setup', { login: true }], [/^setup(?:\/(course))?$/, 'setup', { login: true }],
    [/^path$/, 'path', { login: true }], [/^lesson\/(.+)$/, 'player', { login: true, focus: true }],
    [/^practice$/, 'practice', { login: true }], [/^practice\/(\w+)$/, 'player', { login: true, focus: true }],
    [/^vocab(?:\/(\w+))?$/, 'vocab', { login: true }], [/^cards$/, 'cards', { login: true }],
    [/^speak(?:\/(\w+))?$/, 'speak', { login: true }], [/^progress$/, 'progress', { login: true }],
    [/^check$/, 'checkSetup', { login: true }], [/^check\/predict$/, 'checkPredict', { login: true }],
    [/^check\/quiz$/, 'checkQuiz', { login: true, focus: true }], [/^check\/results(?:\/(.+))?$/, 'checkResults', { login: true }],
    [/^class$/, 'class'], [/^settings$/, 'settings', { login: true }], [/^about$/, 'about'],
    [/^edit(?:\/(\w+))?$/, 'editor', { login: true }], [/^media(?:\/(\w+))?$/, 'media', { login: true }], [/^play\/(.+)$/, 'mediaPlay', { login: true }]
  ];
  var NAV = [['path', 'nav.path', 'path'], ['vocab', 'nav.vocab', 'book'], ['cards', 'nav.cards', 'cards'],
    ['practice', 'nav.practice', 'bolt'], ['speak', 'nav.speak', 'mic'], ['progress', 'nav.progress', 'chart'], ['media', 'nav.media', 'music']];

  // ------------------------------------------------------------------ helpers
  function btn(label, opts) {
    opts = opts || {};
    var b = h('button.pg-btn' + (opts.kind ? '.is-' + opts.kind : '') + (opts.size ? '.is-' + opts.size : '') + (opts.cls ? '.' + opts.cls : ''),
      { type: 'button', onclick: opts.onClick, disabled: opts.disabled || null, title: opts.title || null, 'aria-label': opts.aria || null, id: opts.id || null },
      opts.icon && !opts.iconRight ? U.svg(PG.icons[opts.icon]) : null, label ? h('span', label) : null, opts.icon && opts.iconRight ? U.svg(PG.icons[opts.icon]) : null,
      opts.kbd ? h('kbd', opts.kbd) : null);
    if (opts.magnetic) PG.fx.magnetic(b);
    return b;
  }
  function styleOf(c, c2) {
    c2 = c2 || c;
    return { '--cat': c, '--cat2': c2, '--cat-soft': U.mix(c, '#ffffff', 0.86), '--cat-ink': U.inkFor(c), '--cat-fill': U.fillFor(c), '--cat2-fill': U.fillFor(c2) };
  }
  function skillStyle(id) { var s = S.content.skill[id] || { color: '#0071e3', color2: '#7c3aed' }; return styleOf(s.color, s.color2); }
  function skillIcon(id) { var s = S.content.skill[id]; return U.svg(PG.icons[(s && s.icon) || 'sparkle']); }
  function unitStyle(u) { return styleOf(u.color, u.color2); }
  function objStyle(o) { return styleOf(o.color, o.color2); }
  /** A unit's or an objective's icon on its colour gradient (line icons: the interface uses no emoji). */
  function unitIcon(u, cls) { return h('span.pg-unit-icon' + (cls ? '.' + cls : ''), { style: unitStyle(u), 'aria-hidden': 'true' }, U.svg(PG.icons[u.icon] || PG.icons.book)); }
  function objIcon(o, cls) { return h('span.pg-obj-icon' + (cls ? '.' + cls : ''), { style: objStyle(o), title: ml(o.title) }, U.svg(PG.icons[o.icon] || PG.icons.target)); }
  var LICENSE = { cc0: 'CC0', pdm: 'Public domain', by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nc': 'CC BY-NC', 'by-nc-sa': 'CC BY-NC-SA', pexels: 'Pexels License', pixabay: 'Pixabay Content License', unsplash: 'Unsplash License' };
  function licenseName(code) { return code === 'own' ? t('photo.own') : LICENSE[code] || code; }
  /** One line of credit for a photo: creator, licence, collection. */
  function photoCredit(p) { return [p.creator, licenseName(p.license), p.provider].filter(Boolean).join(' · '); }
  /** A word's photo (4:3, cropped to fill its box); null without one. */
  function photo(p, cls) {
    if (!p) return null;
    var img = h('img', { src: p.src, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
    var box = h('span.pg-photo' + (cls ? '.' + cls : ''), { title: photoCredit(p) }, img);
    img.addEventListener('error', function () { box.classList.add('is-broken'); });
    return box;
  }
  function langStyle(id) { var l = S.content.lang[id] || {}; return styleOf(l.color || '#0071e3', l.color2); }
  function langTile(id, cls) { var l = S.content.lang[id] || { tile: id }; return h('span.pg-lang-tile' + (cls ? '.' + cls : ''), { style: langStyle(id), title: S.content.langName(id) }, l.tile); }
  function fmtScore(v) { return v === null || v === undefined || isNaN(v) ? '–' : PG.i18n.num(+v, 1); }
  function bandName(score) { return t('band.' + E.band(U.clamp(+score || 0, 0, 10)).key); }
  function gapChip(gap) {
    if (gap === null || gap === undefined) return h('span.pg-chip', t('check.noSelf'));
    gap = Math.round(gap * 10) / 10;
    if (gap >= 1) return h('span.pg-chip.is-bad', U.svg(PG.icons.up), t('check.over', { x: '+' + gap.toFixed(1) }));
    if (gap <= -1) return h('span.pg-chip.is-info', U.svg(PG.icons.down), t('check.under', { x: gap.toFixed(1) }));
    return h('span.pg-chip.is-good', U.svg(PG.icons.check), t('check.accurate'));
  }
  function section(cls, kids) { return h('section.pg-section' + (cls ? '.' + cls : ''), kids); }
  function course() { var st = L.settings(); return { native: st.native, target: st.target, key: L.courseKey() }; }
  /** Text in a given language, tagged so the browser uses the right font and direction. */
  function lt(text, lang, cls) {
    var l = S.content.lang[lang] || {}, sc = +l.scale || 1;
    // non-Latin scripts (Chinese, and later Hindi, Arabic...) are drawn larger so their characters are easy to tell apart
    // the direction is always set, so that e.g. "Tudo bem?" keeps its question mark at the end on a right-to-left page
    return h('span' + (cls ? '.' + cls : '') + (sc !== 1 ? '.pg-lt.is-scaled' : ''), { lang: l.bcp47 || lang, dir: l.dir === 'rtl' ? 'rtl' : 'ltr',
      style: sc !== 1 ? { '--lt': sc } : null }, text);
  }
  function speakBtn(text, lang, opts) {
    opts = opts || {};
    if (!text || !PG.speech.canSpeak(lang)) return null;
    var b = h('button.pg-speak' + (opts.big ? '.is-big' : '') + (opts.slow ? '.is-slow' : '') + (opts.syll ? '.is-syll' : ''), { type: 'button',
      'aria-label': opts.syll ? t('a11y.listenSyll') : opts.slow ? t('a11y.listenSlow') : t('a11y.listen'), title: opts.syll ? t('a11y.listenSyll') : null,
      onclick: function (e) {
        e.stopPropagation(); b.classList.add('is-playing');
        var o = { slow: opts.slow, explicit: true };
        (opts.syll ? PG.speech.speakSyllables(text, lang, o) : PG.speech.speak(text, lang, o)).then(function () { b.classList.remove('is-playing'); });
        if (PG.usage) PG.usage.track('audio', { what: opts.syll ? 'syllables' : opts.slow ? 'slow' : 'play' });
      } },
      U.svg(PG.icons[opts.syll ? 'grip' : opts.slow ? 'turtle' : 'sound']));
    return b;
  }
  /** Speaker buttons of a prompt: normal, slow and (Chinese, several syllables) one syllable at a time. */
  function speakSet(text, lang, big) {
    var many = lang === 'zh' && PG.speech.syllables(text, lang).length > 1;
    return [speakBtn(text, lang, { big: big }), speakBtn(text, lang, { slow: true }), many ? speakBtn(text, lang, { syll: true }) : null];
  }
  /** Interface language: the learner's choice, otherwise the language they speak (or the device's before sign-in). */
  function uiLang() {
    var p = L.profile(), st = p ? L.settings() : null;
    return (st && st.uiLang) || (st && st.native) || U.store.get('uiLang', 'en');
  }
  function applyUiLang() { if (PG.i18n.get() !== uiLang()) PG.i18n.set(uiLang()); }
  function setUiLang(l) {
    var p = L.profile();
    if (p) { var st = L.settings(); if (l && l !== st.native) st.uiLang = l; else delete st.uiLang; L.touch(); }
    var eff = l || uiLang();
    U.store.set('uiLang', eff); U.store.set('uiLangPicked', !!l);
    PG.i18n.set(eff);
    if (PG.usage) PG.usage.track('ui_lang', { lang: PG.i18n.get() });
    var banner = U.$('.pg-offline', S.root);
    if (banner) { banner.querySelector('strong').textContent = t('offline.title'); banner.querySelector('strong + span').textContent = t('offline.body'); banner.querySelector('.pg-btn span').textContent = t('offline.reload'); }
    paintNav(); render();
  }
  /** Globe menu: every interface language, by its own name. */
  function uiLangBtn() {
    var cur = PG.i18n.get();
    var b = h('button.pg-icon-btn.pg-uilang-btn', { type: 'button', 'aria-label': t('nav.uiLang'), title: t('nav.uiLang') }, U.svg(PG.icons.globe),
      h('span.pg-uilang-code', cur.toUpperCase()));
    return menu(b, [{ head: t('nav.uiLang') }].concat(PG.i18n.available().map(function (l) {
      var lg = S.content.lang[l] || { endonym: l };
      return { label: lg.endonym, on: l === cur, tile: langTile(l, 'is-sm'), onClick: function () { setUiLang(l); } };
    })), 'pg-uilang-menu');
  }
  /** One switch for everything that plays by itself: spoken prompts, autoplay and sound effects (nav bar and lesson bar). */
  function muteBtn() {
    var muted = PG.speech.isMuted();
    var b = h('button.pg-icon-btn.pg-sound-btn' + (muted ? '.is-muted' : ''), { type: 'button', 'aria-pressed': String(muted),
      'aria-label': muted ? t('nav.unmute') : t('nav.mute'), title: muted ? t('nav.unmuteTitle') : t('nav.muteTitle'),
      onclick: function (e) {
        e.stopPropagation();
        var m = PG.speech.setMuted(!PG.speech.isMuted());
        PG.ui.toast(m ? t('nav.mutedToast') : t('nav.unmutedToast'), m ? null : 'good', 2200);
        if (!m) PG.fx.sound.play('click');
        if (PG.usage) PG.usage.track('mute', { on: m });
        U.$$('.pg-sound-btn').forEach(function (x) { x.parentNode.replaceChild(muteBtn(), x); });
      } }, U.svg(muted ? PG.icons.mute : PG.icons.sound));
    return b;
  }
  /** Speed pill (1x, 0.75x, 0.5x) for the voice of a language; the choice is saved with the learner's settings. */
  function speedBtn(lang) {
    if (!PG.speech.canSpeak(lang)) return null;
    var label = function () { var v = PG.speech.speedFor(lang); return (v === 1 ? '1' : PG.i18n.num(v, String(v).length - 2)) + '×'; };
    var b = h('button.pg-speed-btn', { type: 'button', title: t('speed.title'), 'aria-label': t('speed.title'),
      onclick: function (e) {
        e.stopPropagation();
        var v = PG.speech.nextSpeed(lang), st = L.settings();
        st.speed = Object.assign({}, st.speed || {}); st.speed[lang] = v; L.touch();
        U.$$('.pg-speed-btn').forEach(function (x) { x.lastChild.textContent = label(); x.classList.toggle('is-slow', v < 1); });
        PG.speech.speak(S.content.word.thanks ? S.content.word.thanks.t[lang] : '', lang, { explicit: true });
        if (PG.usage) PG.usage.track('speed', { lang: lang, v: v });
      } }, U.svg(PG.icons.timer), h('span', label()));
    b.classList.toggle('is-slow', PG.speech.speedFor(lang) < 1);
    return b;
  }

  // -------------------------------------------------------------- routing
  function parse() {
    var hsh = decodeURIComponent((location.hash || '').replace(/^#\/?/, '').split('?')[0]);
    for (var i = 0; i < ROUTES.length; i++) { var m = hsh.match(ROUTES[i][0]); if (m) return { path: hsh, view: ROUTES[i][1], opts: ROUTES[i][2] || {}, params: m.slice(1) }; }
    return { path: '', view: 'home', opts: {}, params: [] };
  }
  function go(path) {
    var target = '#/' + path;
    if (location.hash === target || (!location.hash && path === '')) render(); else location.hash = target;
  }
  function render() {
    var r = parse();
    if (r.opts.login && !L.profile()) { r = { path: '', view: 'home', opts: {}, params: [] }; if (location.hash && location.hash !== '#/') history.replaceState(null, '', '#/'); }
    if (r.view === 'home' && !L.profile()) r.view = 'landing';
    // the one-time setup comes first (new learners), and a course never set up opens with its own setup
    var need = L.profile() ? L.needsSetup() : null;
    if (need && r.view !== 'setup' && (need === 'full' ? ['settings', 'about', 'class'].indexOf(r.view) < 0 && r.view.indexOf('check') !== 0 : ['home', 'path'].indexOf(r.view) >= 0)) {
      r = { path: need === 'full' ? 'setup' : 'setup/course', view: 'setup', opts: { login: true }, params: need === 'full' ? [] : ['course'] };
      history.replaceState(null, '', '#/' + r.path);
    }
    var viewFn = PG.views[r.view];
    if (!viewFn) return;
    S.route = r.path; S.params = r.params;
    var main = U.$('.pg-main', S.root);
    var swap = function () {
      if (S.view && S.view.destroy) try { S.view.destroy(); } catch (e) { /* ignore */ }
      PG.speech.stop();
      U.clear(main);
      var v = viewFn(ctx()) || {};
      S.view = v;
      main.appendChild(v.el || h('div'));
      S.root.classList.toggle('is-focus', !!(r.opts.focus || v.focus));
      document.documentElement.classList.toggle('pg-focus', !!(r.opts.focus || v.focus));   // toasts move to the top, away from the answer dock
      S.root.setAttribute('data-route', r.view);
      if (PG.usage) PG.usage.setView(r.view);
      paintNav();
      if (!v.keepScroll) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (v.mount) v.mount();
      PG.fx.reveal(main);
      var nav = NAV.filter(function (n) { return r.path.split('/')[0] === n[0]; })[0];
      document.title = 'PolyglotR · ' + (nav ? t(nav[1]) : t('app.tagline'));
    };
    var done = false, first = !S.view, t0 = PG.perf.now();
    var safe = function () {
      if (done) return; done = true;
      try {
        swap();
        requestAnimationFrame(function () { requestAnimationFrame(function () { afterView(r.view, PG.perf.now() - t0, first); }); });
      } catch (err) {
        console.error('PolyglotR view error (' + r.view + '):', err);
        U.clear(main).appendChild(h('div.pg-page.pg-empty', h('h1.pg-h1', t('app.errorTitle')), h('p.pg-lede', err.message),
          btn(t('app.backHome'), { kind: 'primary', onClick: function () { go(''); } })));
      }
    };
    if (document.startViewTransition && !U.reducedMotion() && !PG.perf.lite() && S.view && !S.vt && !document.hidden) {
      try {
        var vt = S.vt = document.startViewTransition(safe);
        var clr = function () { if (S.vt === vt) S.vt = null; };
        vt.finished.then(clr, clr);
        if (vt.ready) vt.ready.catch(function () { /* skipped */ });
        setTimeout(safe, 400);
      } catch (e) { S.vt = null; safe(); }
    } else {
      main.classList.remove('pg-enter'); safe();
      requestAnimationFrame(function () { main.classList.add('pg-enter'); });   // no forced reflow: the entrance restarts on the next frame
    }
  }
  /** Telemetry: render time of every view, a frame-rate sample after start-up and after effect-heavy views. */
  var SAMPLED = { landing: 1, home: 1, path: 1, progress: 1, checkResults: 1 };
  function afterView(view, ms, first) {
    PG.perf.view(view, ms);
    if (first) {
      PG.perf.mark('firstView');
      setTimeout(function () {
        PG.perf.sample('idle', 2000).then(function (s) {
          PG.perf.tune(s);
          var rep = PG.perf.remember();
          if (S.transport.telemetry) S.transport.telemetry('boot', rep).catch(function () { /* best effort */ });
        });
      }, 700);
    } else if (SAMPLED[view]) setTimeout(function () { PG.perf.sample('view:' + view, 1200).then(PG.perf.tune); }, 350);
  }
  function ctx() {
    return { S: S, go: go, content: S.content, transport: S.transport, learner: L, h: h, U: U, E: E, t: t, ml: ml, btn: btn, skillStyle: skillStyle,
      skillIcon: skillIcon, unitStyle: unitStyle, objStyle: objStyle, unitIcon: unitIcon, objIcon: objIcon, photo: photo, photoCredit: photoCredit, licenseName: licenseName, langStyle: langStyle, langTile: langTile, styleOf: styleOf, fmtScore: fmtScore, bandName: bandName,
      gapChip: gapChip, section: section, course: course, lt: lt, speakBtn: speakBtn, speakSet: speakSet, speedBtn: speedBtn, muteBtn: muteBtn, setUiLang: setUiLang, uiLang: uiLang, rerender: render, params: S.params };
  }

  // ----------------------------------------------------------------- theme
  function applyTheme(th) {
    var dark = th === 'auto' ? !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) : th === 'dark';
    S.root.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.documentElement.classList.toggle('pg-dark', dark);
  }
  /** Theme: 'auto' (follows the system), 'light' or 'dark'; remembered on this device. */
  function setTheme(th) { U.store.set('theme', th); applyTheme(th); paintNav(); }
  function toggleTheme() { var cur = S.root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; U.store.set('theme', cur); applyTheme(cur); paintNav(); }

  // ------------------------------------------------------------------ shell
  var navEls = {};
  function shell() {
    var nav = h('header.pg-nav',
      h('div.pg-nav-inner',
        h('a.pg-brand', { href: '#/', 'aria-label': 'PolyglotR' }, h('span.pg-brand-logo', { html: PG.icons.logo }), h('span', 'PolyglotR')),
        navEls.links = h('nav.pg-nav-links', { 'aria-label': 'Main' }),
        navEls.actions = h('div.pg-nav-actions')));
    navEls.sheet = h('nav.pg-menu-sheet', { 'aria-label': 'Mobile' });
    nav.appendChild(navEls.sheet);
    var bg = h('div.pg-bg', { 'aria-hidden': 'true' }, h('div.pg-blob.b1'), h('div.pg-blob.b2'), h('div.pg-blob.b3'), h('div.pg-grain'));
    var main = h('main.pg-main', { id: 'pg-main', tabindex: '-1' });
    navEls.foot = h('footer.pg-footer');
    navEls.tabbar = h('nav.pg-tabbar', { 'aria-label': t('nav.tabs') });
    U.clear(S.root);
    S.root.classList.add('pg');
    S.root.appendChild(bg); S.root.appendChild(nav); S.root.appendChild(main); S.root.appendChild(navEls.foot); S.root.appendChild(navEls.tabbar);
    var banner = h('div.pg-offline', { role: 'alert' },
      h('span.pg-offline-dot'),
      h('div', h('strong', t('offline.title')), h('span', t('offline.body'))),
      btn(t('offline.reload'), { kind: 'white', size: 'sm', icon: 'redo', onClick: function () { window.location.reload(); } }));
    S.root.appendChild(banner);
    S.transport.on('offline', function () { banner.classList.add('is-on'); });
    S.transport.on('online', function () { banner.classList.remove('is-on'); PG.ui.toast(t('offline.back'), 'good'); L.save(true); });
    var lastSent = 0;
    document.addEventListener('visibilitychange', function () {
      document.documentElement.classList.toggle('pg-hidden', document.hidden);    // pauses background animations
      if (document.hidden && S.transport.telemetry && Date.now() - lastSent > 60000) { lastSent = Date.now(); S.transport.telemetry('session', PG.perf.report()).catch(function () { /* best effort */ }); }
    });
    var onScroll = function () { S.root.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    document.addEventListener('click', function (e) { if (!e.target.closest('.pg-menu-wrap')) U.$$('.pg-menu-wrap.is-open', S.root).forEach(function (m) { m.classList.remove('is-open'); }); });
  }
  function menu(trigger, items, cls) {
    var wrap = h('div.pg-menu-wrap' + (cls ? '.' + cls : ''));
    var pop = h('div.pg-popover', { role: 'menu' }, items.map(function (it) {
      if (it === '-') return h('hr');
      if (it.head) return h('div.pg-popover-head', it.head);
      return h('button.pg-popover-item' + (it.on ? '.is-on' : ''), { type: 'button', role: 'menuitem', onclick: function () { wrap.classList.remove('is-open'); it.onClick(); } },
        it.tile || (it.icon ? U.svg(PG.icons[it.icon]) : null), h('span', it.label), it.note ? h('small', it.note) : null);
    }));
    trigger.addEventListener('click', function (e) { e.stopPropagation(); var open = !wrap.classList.contains('is-open'); U.$$('.pg-menu-wrap.is-open', S.root).forEach(function (m) { m.classList.remove('is-open'); }); wrap.classList.toggle('is-open', open); });
    wrap.appendChild(trigger); wrap.appendChild(pop);
    return wrap;
  }
  function paintNav() {
    if (!navEls.links) return;
    var p = L.profile(), path = S.route.split('/')[0];
    U.clear(navEls.links); U.clear(navEls.sheet); U.clear(navEls.actions); U.clear(navEls.tabbar);
    S.root.classList.toggle('has-tabbar', !!p);
    document.documentElement.classList.toggle('pg-tabbar-on', !!p);
    if (p) NAV.forEach(function (n) {
      var on = path === n[0] || (n[0] === 'practice' && S.route.indexOf('lesson/') === 0 && false);
      navEls.links.appendChild(h('a.pg-nav-link' + (on ? '.is-active' : ''), { href: '#/' + n[0] }, t(n[1])));
      // phones: a bottom tab bar within thumb reach (the top links are hidden there)
      navEls.tabbar.appendChild(h('a.pg-tab-item' + (on ? '.is-active' : ''), { href: '#/' + n[0], 'aria-current': on ? 'page' : null }, U.svg(PG.icons[n[2]]), h('span', t('tab.' + n[0]))));
      navEls.sheet.appendChild(h('a.pg-nav-link' + (on ? '.is-active' : ''), { href: '#/' + n[0], onclick: function () { S.root.classList.remove('is-menu'); } }, U.svg(PG.icons[n[2]]), t(n[1])));
    });
    var A = navEls.actions;
    if (p) {
      var c = course(), st = L.settings();
      var courseBtn = h('button.pg-course-pill', { type: 'button', 'aria-label': t('nav.course') }, langTile(c.native, 'is-sm'), U.svg(PG.icons.arrow), langTile(c.target, 'is-sm'));
      var items = [{ head: t('nav.learning') }];
      S.content.enabled.filter(function (l) { return l !== c.native; }).forEach(function (l) {
        items.push({ tile: langTile(l, 'is-sm'), label: S.content.langName(l), on: l === c.target, onClick: function () { L.setCourse(null, l); if (L.needsSetup()) go('setup/course'); else render(); } });
      });
      items.push('-', { head: t('nav.ispeak') });
      S.content.enabled.forEach(function (l) {
        items.push({ tile: langTile(l, 'is-sm'), label: S.content.langName(l, l), on: l === c.native, onClick: function () { L.setCourse(l, null); if (L.needsSetup()) go('setup/course'); else render(); } });
      });
      var soon = S.content.languages.filter(function (l) { return !l.enabled; });
      if (soon.length) items.push('-', { head: t('nav.soon') + ': ' + soon.map(function (l) { return l.endonym; }).join(' · ') });
      A.appendChild(menu(courseBtn, items, 'pg-course-menu'));
      var goal = st.goal || 20, today = L.todayXp();
      var ring = PG.fx.ring({ value: Math.min(100, 100 * today / goal), size: 26, stroke: 3.5, color: '#f97316', color2: '#f43f5e', label: '', autoplay: true });
      A.appendChild(h('a.pg-chip.pg-streak-chip' + (L.goalMet() ? '.is-done' : ''), { href: '#/progress', title: t('nav.streakTitle', { n: L.streak(), x: today, goal: goal }) },
        ring, U.svg(PG.icons.flame), h('strong', String(L.streak()))));
      A.appendChild(h('a.pg-chip.pg-xp-chip', { href: '#/progress', title: t('nav.xpTitle') }, U.svg(PG.icons.gem), h('strong', PG.i18n.num(p.xp || 0))));
      A.appendChild(h('span.pg-save-dot.is-' + L.status(), { title: t('save.' + L.status()) }));
      var avatar = h('button.pg-avatar', { type: 'button', 'aria-label': t('nav.account') }, (p.name || '?').charAt(0).toUpperCase());
      A.appendChild(menu(avatar, [
        { head: p.name },
        { icon: 'compass', label: t('nav.check'), onClick: function () { go('check'); } },
        { icon: 'school', label: t('nav.class'), onClick: function () { go('class'); } },
        { icon: 'gear', label: t('nav.settings'), onClick: function () { go('settings'); } },
        { icon: 'pen', label: t('nav.edit'), onClick: function () { go('edit'); } },
        { icon: 'info', label: t('nav.about'), onClick: function () { go('about'); } },
        '-',
        { icon: 'logout', label: t('nav.logout'), onClick: function () { L.logout(); go(''); } }
      ], 'pg-account-menu'));
    }
    A.appendChild(h('button.pg-icon-btn.pg-menu-btn', { type: 'button', 'aria-label': t('nav.menu'), onclick: function () { S.root.classList.toggle('is-menu'); } }, U.svg(PG.icons.grip)));
    A.appendChild(uiLangBtn());
    A.appendChild(muteBtn());
    // theme switch: the icon and a small word say which mode a click turns on (sun: light, moon: dark)
    var isDark = S.root.getAttribute('data-theme') === 'dark';
    A.appendChild(h('button.pg-icon-btn.pg-theme-btn', { type: 'button', 'aria-label': t(isDark ? 'nav.themeToLight' : 'nav.themeToDark'),
      title: t(isDark ? 'nav.themeToLight' : 'nav.themeToDark'), 'data-mode': isDark ? 'dark' : 'light', onclick: toggleTheme },
      U.svg(isDark ? PG.icons.sun : PG.icons.moon), h('span.pg-theme-label', t(isDark ? 'nav.themeLight' : 'nav.themeDark'))));
    U.clear(navEls.foot).appendChild(h('div.pg-footer-inner',
      h('div', h('strong', 'PolyglotR'), ' · ' + t('app.tagline') + ' · v' + PG.version),
      h('div', t('footer.mode.' + S.mode) + ' · ' + t('footer.curriculum', { v: S.content.version, w: S.content.words.length, s: S.content.sentences.length, i: S.content.checkCount() }))));
  }

  // ------------------------------------------------------------------- boot
  function boot(root) {
    S.root = root;
    S.transport = PG.transport.create(root);
    S.mode = S.transport.mode;
    PG.usage.init(S.transport);
    PG.pwa.register(S.mode);
    document.documentElement.classList.toggle('pg-standalone', PG.pwa.standalone());
    document.documentElement.classList.add('pg-host', 'pg-host-' + S.mode);
    applyTheme(U.store.get('theme', 'auto'));
    if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { applyTheme(U.store.get('theme', 'auto')); paintNav(); });
    PG.perf.mark('boot');
    PG.perf.initEffects();
    root.classList.add('pg', 'is-loading');
    root.innerHTML = '<div class="pg-boot"><div class="pg-boot-logo">' + PG.icons.logo + '</div><div class="pg-boot-text">PolyglotR</div></div>';
    // the voice list is not awaited (some devices take a second or never announce it): views that need a voice repaint when it arrives
    var voiceBefore = null;
    PG.speech.ready().then(function () {
      if (!S.content || !L.profile()) return;
      var c = course(), now = PG.speech.canSpeak(c.target);
      if (now !== voiceBefore && !S.root.classList.contains('is-focus') && ['speak', 'practice', 'cards', 'home', 'vocab'].indexOf(S.root.getAttribute('data-route')) >= 0) render();
    });
    return S.transport.ready().then(function (content) {
      S.content = content;
      PG.perf.mark('content');
      PG.i18n.load(S.content.ui, S.content.languages);
      // first visit: the browser's languages (navigator.languages) give the first guess; a language picked once is kept
      var forced = (location.search.match(/[?&](?:lang|ui)=([a-z]{2})/) || [])[1];
      S.detected = PG.i18n.detect();
      PG.i18n.set(forced && PG.i18n.available().indexOf(forced) >= 0 ? forced : U.store.get('uiLang', S.detected));
      if (forced) { U.store.set('uiLang', PG.i18n.get()); U.store.set('uiLangPicked', true); }
      L.init(S.transport, S.content);
      L.on(function (ev, data) {
        if ((ev === 'login' || ev === 'course') && L.profile()) S.content.setTarget(L.settings().target);
        if (ev === 'status' || ev === 'xp' || ev === 'course' || ev === 'login' || ev === 'logout') paintNav();
        if (ev === 'badges') data.forEach(function (b, i) { setTimeout(function () { PG.ui.toast(t('badge.earned', { name: t('ach.' + b) }), 'good', 3600); PG.fx.sound.play('levelup'); }, 600 + i * 900); });
        if (ev === 'goal') { PG.ui.toast(t('goal.met', { n: data }), 'fire', 4000); PG.fx.confetti({ count: 120, y: 0.2 }); }
        if (ev === 'login') {
          var st = L.settings(); PG.speech.configure({ speed: st.speed || {}, voices: st.voices || {} }); applyScriptSize(st.scriptSize || 1);
          if (!st.uiLang && U.store.get('uiLangPicked', false) && U.store.get('uiLang', '') !== st.native) { st.uiLang = U.store.get('uiLang'); L.touch(); }
        }
        if (ev === 'login' || ev === 'logout' || ev === 'edits') S.content.applyEdits(ev === 'logout' ? [] : L.edits());
        if (ev === 'edits') paintNav();             // corrected interface texts show at once
        if (ev === 'login' || ev === 'course') applyUiLang();
      });
      root.classList.remove('is-loading');
      shell();
      window.addEventListener('hashchange', render);
      var auto = S.transport.user || U.store.get('lastLearner', null);   // signed-in user (Connect), or the last learner on this device until they log out
      var first = function () { voiceBefore = L.profile() ? PG.speech.canSpeak(course().target) : null; render(); return S; };
      if (auto) return L.login(auto).then(first, first);
      first();
      return S;
    }).catch(function (err) {
      console.error(err);
      root.classList.remove('is-loading');
      root.innerHTML = '<div class="pg-boot is-error"><div class="pg-boot-logo">' + PG.icons.logo + '</div><h2>PolyglotR could not start</h2><p>' + U.esc(err.message) + '</p></div>';
    });
  }

  /** Extra size of non-Latin scripts (Settings > Character size), on top of each language's own scale. */
  function applyScriptSize(v) { document.documentElement.style.setProperty('--pg-script-boost', String(+v || 1)); }
  return { boot: boot, go: go, render: render, state: S, paintNav: paintNav, ctx: ctx, btn: btn, applyScriptSize: applyScriptSize, setUiLang: setUiLang, uiLang: uiLang, setTheme: setTheme };
})();
