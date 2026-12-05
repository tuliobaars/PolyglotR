/* PolyglotR teaser: 30 s, 120 BPM (beat = 0.5 s), music only. Cuts land on beats; the music
   (music.py teaser()) drops at 4 s, breaks at 18-20 s and ends on a hit at 26 s. */
(function () {
  'use strict';
  var S = Stage, prog = S.prog, el = S.el, P = window.PGV, M = P.M, cut = P.cut, pill = P.pill;
  window.DURATION = 30;

  S.bg({ t0: 0, t1: 30, theme: 'dark', glows: [
    { c: 'rgba(6,182,212,.5)', x: 300, y: 200, s: 1.1, o: .55, ph: 0 },
    { c: 'rgba(99,102,241,.55)', x: 1600, y: 300, s: 1.0, o: .5, ph: 2 },
    { c: 'rgba(236,72,153,.38)', x: 1000, y: 1000, s: 1.2, o: .4, ph: 4 }] });

  /* 0-2  Hello. Olá. 你好。 */
  var HI = P.t('hello', ['Hello. ', 'Olá. ', '你好。']);
  S.text({ t0: 0, t1: 1.98, size: 'xl', cls: 'on-dark', dir: P.dir, lines: [[[HI[0], ''], [HI[1], 'grad'], [HI[2], /[\u3400-\u9fff]/.test(HI[2]) ? 'cjk' : 'grad2']]],
    times: [0.02, 0.5, 1.0], anim: 'slam', dur: 0.3, out: 'scale', outDur: 0.22 });
  S.punch([0.02, 0.5, 1.0], 0.02, 0.3);

  /* 2-4  the landing page swings in */
  cut('hero', 2.0, 4.0, { from: 0.4, speed: 1.0, w: 1500,
    pose: [[0, { s: .82, y: 160, rx: 26, o: 1 }], [1.0, { s: 1, y: 0, rx: 0 }, 'out5'], [2, { s: 1.03 }, 'lin']] });
  pill(2.3, 4.0, 'English  ·  中文  ·  Português');

  /* 4-7.5  drop: the interface in ten languages (Spanish, Arabic right to left, Chinese) */
  S.flash(4.0, 0.35, '#fff', 0.8); S.punch([4.0], 0.05, 0.5);
  var mn = M('langs', 'menu', 1.7);
  cut('langs', 4.0, 7.5, { from: mn - 0.3, speed: 2.6, mode: 'full', cam: P.rtl ? [[0, { s: 1.06, x: .5, y: .4 }], [3.5, { s: 1.02, x: .5, y: .45 }, 'io']] : [[0, { s: 1.22, x: .36, y: .36 }], [3.5, { s: 1.1, x: .42, y: .42 }, 'io']] });
  pill(4.3, 7.5, P.t('teaser.langs', 'Ten interface languages. Right to left too.'));

  /* 7.5-9.5  your goals shape your path */
  var ot = M('setup', 'obj_travel', 7);
  cut('setup', 7.5, 9.5, { from: ot - 0.6, speed: 1.5, mode: 'full', cam: [[0, { s: 1.3, x: .42, y: .55 }], [2, { s: 1.4, x: .45, y: .55 }, 'io']] });
  pill(7.7, 9.5, P.t('teaser.goals', 'Your goals shape your path.'));

  /* 9.5-12  a lesson: pick, check, correct */
  var p1 = M('lesson', 'pick1', 6);
  cut('lesson', 9.5, 12.0, { from: p1 - 0.5, speed: 1.5, mode: 'full', cam: [[0, { s: 1.5, x: .32, y: .3 }], [1.4, { s: 1.45, x: .35, y: .4 }, 'io'], [2.5, { s: 1.35, x: .3, y: .75 }, 'io']] });

  /* 12-13.5  slow it down */
  var sp = M('speed', 'speed', 5);
  cut('speed', 12.0, 13.5, { from: sp - 0.6, speed: 1.2, mode: 'full', cam: [[0, { s: 2.1, x: .62, y: .05 }], [1.5, { s: 2.2, x: .62, y: .05 }, 'lin']] });
  pill(12.15, 13.5, '1×  ·  0.75×  ·  0.5×');

  /* 13.5-15.5  flashcards */
  var sh = M('cards', 'show0', 1.8);
  cut('cards', 13.5, 15.5, { from: sh - 0.3, speed: 1.7, mode: 'full', cam: [[0, { s: 1.45, x: .42, y: .5 }], [2, { s: 1.5, x: .42, y: .55 }, 'io']] });
  pill(13.65, 15.5, P.t('teaser.cards', 'Back just before you forget.'));

  /* 15.5-18  the tone coach */
  var rc = M('tones', 'stop', 6.5);
  cut('tones', 15.5, 18.0, { from: rc - 0.5, speed: 1.0, mode: 'full', cam: [[0, { s: 1.45, x: .45, y: .62 }], [2.5, { s: 1.6, x: .4, y: .7 }, 'io']] });
  pill(15.65, 18.0, P.t('teaser.tones', 'See the pitch of your tones.'));

  /* 18-20  break: read it, hear it, say it */
  S.text({ t0: 18.0, t1: 19.98, size: 'lg', cls: 'on-dark', dir: P.dir, lines: (function (r) { return [[[r[0], ''], [r[1], 'grad'], [r[2], 'grad2']]]; })(P.t('teaser.rhs', ['Read it. ', 'Hear it. ', 'Say it.'])),
    times: [18.02, 18.5, 19.0], anim: 'rise', dur: 0.4, out: 'up', outDur: 0.22 });

  /* 20-22  progress */
  var rd = M('progress', 'radar', 2.9);
  cut('progress', 20.0, 22.0, { from: rd - 1.0, speed: 1.1, w: 1560,
    pose: [[0, { s: .9, ry: -14, x: 40 }], [0.6, { s: .96, ry: -6, x: 0 }, 'out5'], [2, { s: 1, ry: 0 }, 'lin']] });

  /* 22-24  on a phone, offline */
  P.phone(22.0, 24.0, { from: 0.2, speed: 1.6, x: P.rtl ? 620 : 1300 });
  S.text({ t0: 22.2, t1: 24.0, size: 'md', cls: 'on-dark', align: 'left', x: 150, y: 470, dir: P.dir, lines: [[[P.t('teaser.phone1', 'Installs.'), '']], [[P.t('teaser.phone2', 'Works offline.'), 'grad']]], stagger: 0.12, dur: 0.45, out: 'fade', outDur: 0.2 });

  /* 24-26  Arabic path, then the three ways to run it */
  cut('rtl', 24.0, 25.0, { from: 0.3, speed: 1.3, mode: 'full', cam: [[0, { s: 1.15, x: .6, y: .4 }], [1, { s: 1.2, x: .62, y: .42 }, 'lin']] });
  S.text({ t0: 25.0, t1: 26.0, size: 'lg', cls: 'on-dark', lines: [[['Shiny', ''], ['  ·  ', 'muted'], ['HTML', ''], ['  ·  ', 'muted'], ['App', 'grad']]],
    times: [25.0, 25.17, 25.33, 25.5, 25.67], anim: 'slam', dur: 0.2, out: 'fade', outDur: 0.1 });
  S.punch([25.0, 25.33, 25.67], 0.02, 0.25);

  /* 26-30  end card */
  S.flash(26.0, 0.4, '#fff', 0.3); S.punch([26.0], 0.04, 0.6);
  P.endCard(26.0, 30.0, { dark: true, y: 250 });
})();
