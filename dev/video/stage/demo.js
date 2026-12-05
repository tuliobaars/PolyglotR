/* PolyglotR demo film: 60 s with voice-over (vo_script.json). Every section starts with its sentence
   (the timing comes from vo.py, window.VO), so the cut follows whatever voice is used. */
(function () {
  'use strict';
  var S = Stage, prog = S.prog, el = S.el, P = window.PGV, M = P.M, cut = P.cut, pill = P.pill;
  window.DURATION = 60;
  var seg = {}; ((window.VO || {}).segments || []).forEach(function (s) { seg[s.id] = s; });
  var DEF = { s1: 1, s2: 5.1, s3: 13.3, s4: 20.7, s5: 26.7, s6: 30.1, s7: 35.6, s8: 42.5, s9: 47.6, s10: 53 };
  var T = function (id) { return seg[id] ? seg[id].start - 0.25 : DEF[id] - 0.25; };
  var W = { onLight: true };
  function o(extra) { var r = {}; for (var k in W) r[k] = W[k]; for (var k2 in extra) r[k2] = extra[k2]; return r; }

  S.bg({ t0: 0, t1: 60, theme: 'light', glows: [
    { c: 'rgba(6,182,212,.30)', x: 250, y: 150, s: 1.2, o: .7, ph: 0 },
    { c: 'rgba(99,102,241,.28)', x: 1650, y: 250, s: 1.1, o: .7, ph: 2 },
    { c: 'rgba(236,72,153,.22)', x: 1000, y: 1050, s: 1.3, o: .6, ph: 4 }] });

  /* s1: the landing page */
  S.text({ t0: 0.0, t1: 1.6, size: 'lg', lines: [[['Polyglot', ''], ['R', 'grad']]], stagger: 0.06, dur: 0.5, out: 'up', outDur: 0.25 });
  cut('hero', 1.4, T('s2'), o({ from: 0.2, speed: 1.0, w: 1500,
    pose: [[0, { s: .86, y: 120, rx: 18, o: 1 }], [1.0, { s: 1, y: 0, rx: 0 }, 'out5'], [4, { s: 1.04 }, 'lin']] }));

  /* s2: three languages taught, ten interface languages */
  var mn = M('langs', 'menu', 1.7), zh = M('langs', 'zh', 11.6);
  var d2 = T('s3') - T('s2');
  cut('langs', T('s2'), T('s3'), o({ from: mn - 0.4, speed: Math.max(1, (zh + 0.8 - (mn - 0.4)) / d2), w: 1560,
    pose: [[0, { s: 1.03 }], [0.4, { s: 1 }, 'out5']], cam: P.rtl ? [[0, { s: 1.04, x: .5, y: .35 }], [d2, { s: 1.02, x: .5, y: .4 }, 'io']] : [[0, { s: 1.12, x: .4, y: .3 }], [d2, { s: 1.05, x: .48, y: .4 }, 'io']] }));
  pill(T('s2') + 0.4, T('s3'), P.t('demo.langs', 'English  ·  中文  ·  Português  ·  interface in 10 languages'), 835, true);   // above the burned-in captions (two lines)

  /* s3: objectives shape the path */
  var ln = M('setup', 'lang_next', 5), pth = M('setup', 'path', 18.7);
  var d3 = T('s4') - T('s3');
  cut('setup', T('s3'), T('s4'), o({ from: ln - 0.2, speed: (pth + 1.6 - ln) / d3, w: 1560, pose: [[0, { s: 1.03 }], [0.4, { s: 1 }, 'out5']] }));

  /* s4: a lesson (two moments) */
  var p0 = M('lesson', 'pick0', 0.6), p4 = M('lesson', 'pick4', 21);
  var mid4 = T('s4') + (T('s5') - T('s4')) / 2;
  cut('lesson', T('s4'), mid4, o({ from: p0 - 0.3, speed: 1.1, mode: 'full', cam: [[0, { s: 1.35, x: .34, y: .32 }], [1.5, { s: 1.3, x: .34, y: .4 }, 'io'], [2.8, { s: 1.25, x: .3, y: .7 }, 'io']] }));
  cut('lesson', mid4, T('s5'), o({ from: p4 - 0.3, speed: 1.1, mode: 'full', cam: [[0, { s: 1.35, x: .36, y: .35 }], [2.8, { s: 1.3, x: .3, y: .7 }, 'io']] }));

  /* s5: speed and mute */
  var sp = M('speed', 'speed', 5.4), mu = M('speed', 'mute', 10.3);
  var d5 = T('s6') - T('s5');
  cut('speed', T('s5'), T('s6'), o({ from: sp - 0.5, speed: (mu + 1.1 - (sp - 0.5)) / d5, mode: 'full',
    cam: [[0, { s: 1.9, x: .6, y: .06 }], [d5 * 0.7, { s: 1.9, x: .6, y: .06 }], [d5, { s: 1.6, x: .55, y: .12 }, 'io']] }));

  /* s6: flashcards */
  var sh0 = M('cards', 'show0', 1.8), rt2 = M('cards', 'rate2', 9.6);
  var d6 = T('s7') - T('s6');
  cut('cards', T('s6'), T('s7'), o({ from: sh0 - 0.4, speed: (rt2 + 0.6 - (sh0 - 0.4)) / d6, w: 1560, pose: [[0, { s: 1.03 }], [0.4, { s: 1 }, 'out5']],
    cam: [[0, { s: 1.2, x: .45, y: .45 }], [d6, { s: 1.25, x: .48, y: .48 }, 'io']] }));

  /* s7: the tone coach, then HSK */
  var pk = M('tones', 'pick', 0.9), st = M('tones', 'stop', 6.5), hk = M('hsk', 'hsk', 1.8);
  var d7 = T('s8') - T('s7'), split = T('s7') + d7 * 0.62;
  var dT = split - T('s7');
  cut('tones', T('s7'), split, o({ from: st - dT * 0.45, speed: 1.0, mode: 'full',
    cam: [[0, { s: 1.3, x: .45, y: .5 }], [dT * 0.4, { s: 1.35, x: .45, y: .55 }], [dT, { s: 1.55, x: .4, y: .68 }, 'io']] }));
  cut('hsk', split, T('s8'), o({ from: hk - 0.4, speed: 1.0, mode: 'full', cam: [[0, { s: 1.35, x: .5, y: .25 }], [3, { s: 1.3, x: .5, y: .3 }, 'io']] }));
  pill(split + 0.1, T('s8'), P.t('demo.hsk', 'HSK 1 and 2: read · heard · said · written'), 835, true);   // above the burned-in captions (two lines)

  /* s8: progress */
  var rd = M('progress', 'radar', 2.9);
  var d8 = T('s9') - T('s8');
  cut('progress', T('s8'), T('s9'), o({ from: 0.2, speed: (rd + 1.2) / d8, w: 1560,
    pose: [[0, { s: .92, ry: -10, x: 30 }], [0.6, { s: .98, ry: -4, x: 0 }, 'out5'], [d8, { s: 1, ry: 0 }, 'lin']] }));

  /* s9: phone + Shiny */
  var d9 = T('s10') - T('s9');
  P.phone(T('s9'), T('s10'), { from: 0.1, speed: Math.max(1, (P.len('phone') - 0.5) / d9), x: P.rtl ? 640 : 1280 });
  S.text({ t0: T('s9') + 0.2, t1: T('s10'), size: 'md', align: 'left', x: 170, y: 420, dir: P.dir, lines: [[[P.t('demo.phone1', 'Installs on a phone.'), '']], [[P.t('demo.phone2', 'Works offline.'), 'grad']]], stagger: 0.1, dur: 0.45, out: 'fade', outDur: 0.25 });
  S.custom({ t0: T('s9') + 1.6, t1: T('s10'), z: 60, build: function (e) {
    var c = el('div', 'chips'); c.style.top = '700px'; c.style.justifyContent = 'flex-start';
    if (P.rtl) { c.dir = 'rtl'; c.style.left = 'auto'; c.style.right = '170px'; } else c.style.left = '170px';
    [P.t('chip.shiny', 'Shiny app'), P.t('chip.html', 'Offline page'), P.t('chip.app', 'Installable app')].forEach(function (t) { c.appendChild(el('span', 'chip light', t)); });
    e.appendChild(c);
  }, update: function (e, lt) { var kids = e.firstChild.children; for (var i = 0; i < kids.length; i++) { var q = prog(lt, i * 0.15, i * 0.15 + 0.45, 'back'); kids[i].style.transform = 'scale(' + (0.6 + 0.4 * q) + ')'; kids[i].style.opacity = Math.min(1, q * 2); } } });

  /* s10: end card */
  P.endCard(T('s10') + 0.1, 60, { y: 250 });
})();
