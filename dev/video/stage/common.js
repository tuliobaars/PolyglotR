/* Shared pieces of the PolyglotR films: footage cuts, caption pills, the phone frame and the end card. */
(function () {
  'use strict';
  var S = Stage, E = S.E, prog = S.prog, el = S.el, FPS = S.FPS;
  var MK = window.MARKS || {}, MAN = window.SHOTS || {};
  var P = window.PGV = {};
  /* words on screen in the film language (film_lang.py writes window.L10N); English defaults in the timelines */
  var L10N = window.L10N || { lang: 'en', dir: 'ltr', t: {} };
  P.lang = L10N.lang; P.dir = L10N.dir; P.rtl = L10N.dir === 'rtl';
  P.t = function (key, dflt) { var v = (L10N.t || {})[key]; return v == null || v === '' ? dflt : v; };
  /* a marker of a recorded shot, in seconds of that shot */
  P.M = function (shot, name, dflt) { var m = MK[shot] || {}; return m[name] != null ? m[name] / FPS : (dflt || 0); };
  P.len = function (shot) { return (MAN[shot] || 1) / FPS; };
  /* a footage cut: source starts at `from` seconds of the shot */
  P.cut = function (shot, t0, t1, o) {
    o = o || {};
    // a right-to-left film mirrors the app, so the camera looks at the mirrored spot (the Arabic shot is right to left in every
    // film; the language shot switches between directions, so its timelines give it a centred camera in right-to-left films)
    if (P.rtl && shot !== 'rtl' && shot !== 'langs' && Array.isArray(o.cam)) o.cam = o.cam.map(function (k) { var v = {}; for (var q in k[1]) v[q] = k[1][q]; if (v.x != null) v.x = 1 - v.x; return [k[0], v, k[2]]; });
    var pose = o.pose || [[0, { s: 1.045, o: 1 }], [0.35, { s: 1, o: 1 }, 'out5']];
    return S.clip({ shot: shot, t0: t0, t1: t1, mode: o.mode || 'window', w: o.mode === 'full' ? 1920 : (o.w || 1560), url: o.url || '<b>polyglotr.html</b>',
      speed: o.speed || 1, from: (o.from || 0) * FPS, cam: o.cam, pose: pose, fadeIn: o.fadeIn, fadeOut: o.fadeOut, z: o.z, onLight: o.onLight });
  };
  P.pill = function (t0, t1, txt, y, light) {
    return S.custom({ t0: t0, t1: t1, z: 80, build: function (e) { var p = el('div', 'pill' + (light ? ' light' : ''), txt); if (P.rtl) p.dir = 'rtl'; p.style.top = (y || 930) + 'px'; e.appendChild(p); },
      update: function (e, lt) { var q = prog(lt, 0, 0.35, 'out5'), o = 1 - prog(lt, t1 - t0 - 0.15, t1 - t0, 'in');
        e.firstChild.style.transform = 'translateX(-50%) translateY(' + ((1 - q) * 30) + 'px) scale(' + (0.94 + 0.06 * q) + ')'; e.style.opacity = q * o; } });
  };
  /* the phone footage in a phone frame */
  P.phone = function (t0, t1, o) {
    o = o || {};
    var n = MAN.phone || 1, last = '';
    return S.custom({ t0: t0, t1: t1, z: o.z || 30, build: function (e) {
      var d = el('div', 'phone'); d.style.left = (o.x || 960) + 'px';
      var img = el('img'); img.decoding = 'sync'; d.appendChild(img); d.appendChild(el('div', 'notch'));
      e.appendChild(d);
    }, update: function (e, lt) {
      var d = e.firstChild, img = d.firstChild;
      var fi = Math.max(0, Math.min(n - 1, Math.floor((o.from || 0) * FPS + lt * FPS * (o.speed || 1))));
      var src = (window.SHOT_DIR || 'shots/') + 'phone/f' + String(fi).padStart(5, '0') + '.jpg';
      if (src !== last) { img.src = src; last = src; }
      var q = prog(lt, 0, 0.8, 'out5'), out = o.out === false ? 0 : prog(lt, t1 - t0 - 0.35, t1 - t0, 'in');
      d.style.transform = 'translate(-50%,-50%) translateY(' + ((1 - q) * 500 + out * 40) + 'px) rotateZ(' + ((1 - q) * -6 + (o.rz || 0)) + 'deg) scale(' + (0.9 + 0.1 * q) + ')';
      e.style.opacity = 1 - out;
      return img;
    } });
  };
  var LOGO = '<svg viewBox="0 0 32 32"><path d="M7.5 8.5h11a3 3 0 0 1 3 3v4.2a3 3 0 0 1-3 3h-5.6l-4 3.3v-3.3H7.5a3 3 0 0 1-3-3v-4.2a3 3 0 0 1 3-3z" fill="#fff"/>'
    + '<path d="M23.6 13.2h.9a3 3 0 0 1 3 3v3.6a3 3 0 0 1-3 3h-.9v2.6l-3.3-2.6h-2.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>'
    + '<circle cx="9.6" cy="13.6" r="1.3" fill="#6366F1"/><circle cx="13" cy="13.6" r="1.3" fill="#6366F1"/><circle cx="16.4" cy="13.6" r="1.3" fill="#6366F1"/></svg>';
  /* end card: logo, name, tagline, a line of small print */
  P.endCard = function (t0, t1, o) {
    o = o || {};
    S.custom({ t0: t0, t1: t1, z: 70, build: function (e) {
      var lg = el('div', 'logo', LOGO); lg.style.position = 'absolute'; lg.style.left = '885px'; lg.style.top = (o.y || 300) + 'px'; e.appendChild(lg);
    }, update: function (e, lt) { var q = prog(lt, 0, 0.7, 'back'); e.firstChild.style.transform = 'scale(' + (0.3 + 0.7 * q) + ') rotate(' + ((1 - q) * -18) + 'deg)'; e.style.opacity = Math.min(1, lt * 4); } });
    S.text({ t0: t0 + 0.25, t1: t1, size: 'lg', cls: o.dark ? 'on-dark' : '', y: (o.y || 300) + 290, lines: [[['Polyglot', ''], ['R', 'grad']]], stagger: 0.05, dur: 0.55, anim: 'rise', out: 'fade', outDur: 0.6 });
    S.text({ t0: t0 + 0.7, t1: t1, size: 'sm', cls: 'muted', y: (o.y || 300) + 400, dir: P.dir, lines: [[[P.t('tagline', 'Languages, learned.'), '']]], stagger: 0.05, dur: 0.5, anim: 'blur', out: 'fade', outDur: 0.6 });
    S.text({ t0: t0 + 1.3, t1: t1, size: 'eyebrow', cls: 'muted', y: (o.y || 300) + 480, dir: P.dir, lines: [[[o.small || P.t('small', 'English  ·  中文  ·  Português  ·  Shiny app, offline page and installable app  ·  MIT licence'), '']]], stagger: 0.015, dur: 0.5, anim: 'blur', out: 'fade', outDur: 0.6 });
  };
})();
