/* PolyglotR promo stage (from QuantSkill): a tiny deterministic motion-graphics engine.
   Everything on screen is a pure function of t (seconds): render(t) is called
   once per output frame by render.py, which then screenshots the page. */
(function () {
  'use strict';
  var FPS = 30;
  var E = {
    lin: function (x) { return x; },
    in: function (x) { return x * x * x; },
    out: function (x) { return 1 - Math.pow(1 - x, 3); },
    out5: function (x) { return 1 - Math.pow(1 - x, 5); },
    io: function (x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
    io2: function (x) { return x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; },
    expo: function (x) { return x === 1 ? 1 : 1 - Math.pow(2, -10 * x); },
    back: function (x) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
    spring: function (x) { return x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(11 * x); }
  };
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var prog = function (t, a, b, ease) { var p = clamp((t - a) / Math.max(1e-6, b - a), 0, 1); return ease ? (E[ease] || ease)(p) : p; };
  var lerp = function (a, b, p) { return a + (b - a) * p; };
  /* keyframes: [[t, value(s), ease-into-this-key], ...]; values can be numbers or objects of numbers */
  function kf(t, keys) {
    if (t <= keys[0][0]) return keys[0][1];
    for (var i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        var a = keys[i - 1], b = keys[i], p = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
        p = (E[b[2] || 'io'] || b[2])(p);
        if (typeof a[1] === 'number') return lerp(a[1], b[1], p);
        var o = {}; for (var k in b[1]) o[k] = lerp(a[1][k] !== undefined ? a[1][k] : b[1][k], b[1][k], p);
        for (var k2 in a[1]) if (o[k2] === undefined) o[k2] = a[1][k2];
        return o;
      }
    }
    return keys[keys.length - 1][1];
  }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  var root = document.getElementById('stage');
  var layers = [], clips = [];
  var MAN = window.SHOTS || {};           // shot -> frame count (written by render.py)
  var SHOT_DIR = window.SHOT_DIR || 'shots/';

  function add(layer) { layers.push(layer); if (layer.el) { layer.el.classList.add('hidden'); (layer.parent || root).appendChild(layer.el); } return layer; }

  /* ---------------------------------------------------------------- background */
  function bg(o) {
    var e = el('div', 'L bg ' + (o.theme || 'dark'));
    var glows = (o.glows || []).map(function (g) { var d = el('div', 'glow'); d.style.background = 'radial-gradient(circle, ' + g.c + ' 0%, transparent 62%)'; d.style.opacity = g.o || 0.5; e.appendChild(d); return [d, g]; });
    return add({ el: e, t0: o.t0 || 0, t1: o.t1 || 1e9, z: o.z || 0, update: function (lt, t) {
      glows.forEach(function (p) { var g = p[1]; var x = g.x + Math.sin(t * (g.sx || .21) + (g.ph || 0)) * (g.ax || 160), y = g.y + Math.cos(t * (g.sy || .17) + (g.ph || 0)) * (g.ay || 120);
        p[0].style.transform = 'translate(' + (x - 700) + 'px,' + (y - 700) + 'px) scale(' + (g.s || 1) + ')'; });
      if (o.fade) e.style.opacity = o.fade(lt, t);
    } });
  }

  /* ---------------------------------------------------------------- app footage */
  var LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>';
  function clip(o) {
    var full = o.mode === 'full';
    var W = o.w || (full ? 1920 : 1560), H = full ? 1080 : Math.round(W * 9 / 16);
    var bar = full || o.bar === false ? 0 : 44;
    var e = el('div', 'L' + (full ? ' full' : ''));
    var win = el('div', 'win' + (o.onLight ? ' on-light' : '') + (o.dark ? ' dark' : ''));
    win.style.width = W + 'px'; win.style.height = (H + bar) + 'px'; win.style.marginLeft = (-W / 2) + 'px'; win.style.marginTop = (-(H + bar) / 2) + 'px';
    if (full) { win.style.borderRadius = (o.radius || 0) + 'px'; win.style.boxShadow = 'none'; }
    if (bar) { var b = el('div', 'bar', '<i></i><i></i><i></i><div class="url">' + LOCK + (o.url || '<b>polyglotr.html</b>') + '</div>'); win.appendChild(b); }
    var view = el('div', 'view'); view.style.top = bar + 'px'; view.style.height = H + 'px';
    var img = el('img'); img.decoding = 'sync'; img.style.width = W + 'px'; img.style.height = H + 'px';
    view.appendChild(img); win.appendChild(view); e.appendChild(win);
    var n = MAN[o.shot] || 1, last = '';
    clips.push({ shot: o.shot, t0: o.t0, t1: o.t1, from: (o.from || 0) / FPS, speed: o.speed || 1 });
    e.style.perspective = '2400px';
    return add({ el: e, t0: o.t0, t1: o.t1, z: o.z || 10, update: function (lt, t) {
      var fi = o.frameAt ? o.frameAt(lt) : Math.floor((o.from || 0) + lt * FPS * (o.speed || 1) + 1e-6);
      fi = clamp(fi, 0, n - 1);
      var src = SHOT_DIR + o.shot + '/f' + String(fi).padStart(5, '0') + '.jpg';
      if (src !== last) { img.src = src; last = src; }
      var c = o.cam ? (typeof o.cam === 'function' ? o.cam(lt) : kf(lt, o.cam)) : { s: 1, x: .5, y: .5 };
      var s = c.s || 1, fx = c.x == null ? .5 : c.x, fy = c.y == null ? .5 : c.y;
      // focus point (fx, fy) of the source lands at the view centre, clamped to the edges
      var tx = clamp(W / 2 - fx * W * s, W - W * s, 0), ty = clamp(H / 2 - fy * H * s, H - H * s, 0);
      img.style.transform = 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + s.toFixed(4) + ')';
      var p = o.pose ? (typeof o.pose === 'function' ? o.pose(lt) : kf(lt, o.pose)) : {};
      win.style.transform = 'translate3d(' + (p.x || 0) + 'px,' + (p.y || 0) + 'px,' + (p.z || 0) + 'px) rotateX(' + (p.rx || 0) + 'deg) rotateY(' + (p.ry || 0) + 'deg) rotateZ(' + (p.rz || 0) + 'deg) scale(' + (p.s == null ? 1 : p.s) + ')';
      var op = p.o == null ? 1 : p.o;
      var fin = o.fadeIn ? prog(lt, 0, o.fadeIn, 'out') : 1, fout = o.fadeOut ? 1 - prog(lt, (o.t1 - o.t0) - o.fadeOut, o.t1 - o.t0, 'in') : 1;
      e.style.opacity = op * fin * fout;
      if (o.filter) e.style.filter = o.filter(lt); 
      return img;
    } });
  }

  /* ---------------------------------------------------------------- kinetic type */
  function text(o) {
    var e = el('div', 'L');
    var box = el('div', 'T ' + (o.size || 'lg') + ' ' + (o.cls || ''));
    box.style.top = (o.y == null ? 540 : o.y) + 'px'; box.style.transform = 'translateY(-50%)';
    var rtl = o.dir === 'rtl';
    if (rtl) box.dir = 'rtl';
    // 'left' means the start side: the right edge in a right-to-left film
    if (o.align === 'left' && rtl) { box.style.alignItems = 'flex-start'; box.style.textAlign = 'right'; box.style.left = '0'; box.style.right = (o.x || 160) + 'px'; }
    else if (o.align === 'left') { box.style.alignItems = 'flex-start'; box.style.textAlign = 'left'; box.style.left = (o.x || 160) + 'px'; }
    if (o.color) box.style.color = o.color;
    var words = [];
    (o.lines || [o.text]).forEach(function (line, li) {
      var ln = el('span', 'ln');
      var parts = typeof line === 'string' ? [[line, '']] : line;          // [[text, class], ...]
      parts.forEach(function (pc) {
        var toks = o.by === 'char' ? pc[0].split('') : pc[0].split(/(\s+)/).filter(function (x) { return x.length; });
        toks.forEach(function (tk) { var w = el('span', 'w ' + (pc[1] || ''), tk.replace(/&/g, '&amp;').replace(/</g, '&lt;')); ln.appendChild(w); if (/\S/.test(tk)) words.push({ el: w, line: li }); });
      });
      box.appendChild(ln);
    });
    e.appendChild(box);
    var stag = o.stagger == null ? 0.06 : o.stagger, dur = o.dur || 0.55, anim = o.anim || 'rise';
    var times = o.times;                                                     // explicit per-word times (beat sync)
    return add({ el: e, t0: o.t0, t1: o.t1, z: o.z || 50, update: function (lt) {
      var len = o.t1 - o.t0;
      words.forEach(function (w, i) {
        var st = times ? times[Math.min(i, times.length - 1)] - o.t0 : (o.delay || 0) + i * stag + (o.lineGap || 0) * w.line;
        var p = clamp((lt - st) / dur, 0, 1), q;
        var tr = '', op = 1, bl = 0;
        if (anim === 'rise') { q = E.out5(p); tr = 'translateY(' + ((1 - q) * 0.55).toFixed(3) + 'em)'; op = E.out(p); bl = (1 - E.out(p)) * 14; }
        else if (anim === 'pop') { q = E.back(p); tr = 'scale(' + lerp(.4, 1, q).toFixed(3) + ')'; op = clamp(p * 3, 0, 1); }
        else if (anim === 'slam') { q = E.out5(p); tr = 'scale(' + lerp(1.9, 1, q).toFixed(3) + ')'; op = clamp(p * 4, 0, 1); bl = (1 - q) * 18; }
        else if (anim === 'blur') { q = E.out(p); op = q; bl = (1 - q) * 24; tr = 'scale(' + lerp(1.08, 1, q) + ')'; }
        else if (anim === 'type') { op = lt >= st ? 1 : 0; }
        if (o.out !== 'none') {
          var ot = len - (o.outDur || 0.3);
          var po = clamp((lt - ot) / (o.outDur || 0.3), 0, 1);
          if (po > 0) {
            if (o.out === 'up') { tr += ' translateY(' + (-E.in(po) * 0.4).toFixed(3) + 'em)'; op *= 1 - E.in(po); }
            else if (o.out === 'scale') { tr += ' scale(' + lerp(1, 1.25, E.in(po)) + ')'; op *= 1 - po; bl += po * 16; }
            else op *= 1 - po;
          }
        }
        w.el.style.transform = tr; w.el.style.opacity = op.toFixed(3); w.el.style.filter = bl > 0.3 ? 'blur(' + bl.toFixed(1) + 'px)' : 'none';
      });
      if (o.boxMove) box.style.transform = 'translateY(-50%) ' + o.boxMove(lt);
    } });
  }

  /* ---------------------------------------------------------------- generic custom layer */
  function custom(o) {
    var e = el('div', 'L'); if (o.build) o.build(e);
    return add({ el: e, t0: o.t0, t1: o.t1, z: o.z || 40, update: function (lt, t) { return o.update && o.update(e, lt, t); } });
  }

  /* ---------------------------------------------------------------- camera punches & flashes */
  var punches = [], flashes = [];
  function punch(times, amt, dur) { times.forEach(function (t) { punches.push([t, amt || 0.025, dur || 0.35]); }); }
  var flashEl = el('div', 'L'); flashEl.style.zIndex = 999; flashEl.style.background = '#fff'; flashEl.style.opacity = 0; document.body.appendChild(flashEl);
  function flash(t, dur, color, peak) { flashes.push([t, dur || 0.25, color || '#fff', peak == null ? 0.85 : peak]); }

  /* ---------------------------------------------------------------- render */
  function render(t) {
    var imgs = [];
    layers.sort(function (a, b) { return (a.z || 0) - (b.z || 0); });
    layers.forEach(function (L, i) {
      if (L.el) L.el.style.zIndex = L.z || 0;
      var on = t >= L.t0 && t < L.t1;
      if (L.el) L.el.classList.toggle('hidden', !on);
      if (on) { var r = L.update(t - L.t0, t); if (r && r.tagName === 'IMG') imgs.push(r); }
    });
    var s = 1;
    punches.forEach(function (p) { if (t >= p[0] && t < p[0] + p[2]) s += p[1] * Math.pow(1 - (t - p[0]) / p[2], 2); });
    root.style.transform = s !== 1 ? 'scale(' + s.toFixed(4) + ')' : '';
    var fo = 0, fc = '#fff';
    flashes.forEach(function (f) { if (t >= f[0] && t < f[0] + f[1]) { fo = Math.max(fo, f[3] * (1 - (t - f[0]) / f[1])); fc = f[2]; } });
    flashEl.style.opacity = fo; flashEl.style.background = fc;
    return Promise.all(imgs.map(function (im) { return im.complete && im.naturalWidth ? Promise.resolve() : im.decode().catch(function () {}); }))
      .then(function () { return document.fonts.ready; })
      // two animation frames: the new images are painted before the screenshot (CPU rendering lags otherwise)
      .then(function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { r(true); }); }); }); });
  }

  window.Stage = { E: E, kf: kf, prog: prog, clamp: clamp, lerp: lerp, el: el, bg: bg, clip: clip, text: text, custom: custom, punch: punch, flash: flash, render: render, root: root, FPS: FPS, clips: clips };
})();
