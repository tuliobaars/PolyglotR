/* ==========================================================================
   68-speak.js: Speak & listen. Listening lab (hear first, read later),
   pronunciation studio (speech recognition score with a character diff, or
   record and compare), role-play dialogues, and the Mandarin tone chart.
   ========================================================================== */
PG.views.speak = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course(), st = L.settings();
  var disp = PG.Content.disp, tab = ctx.params[0] || 'listen', ps = PG.pathState(c, co, cd);
  var voice = PG.speech.canSpeak(co.target), canSR = PG.speech.canListen(), canRec = PG.speech.canRecord();
  var TABS = [['listen', 'ear'], ['speak', 'mic'], ['dialogues', 'chat']].concat(co.target === 'zh' ? [['tones', 'wave']] : []);
  var prefs = U.store.get('speakPrefs', { unit: ps.openUnits[ps.openUnits.length - 1] || c.units[0].id, kind: 'words' });
  if (ps.openUnits.indexOf(prefs.unit) < 0) prefs.unit = ps.openUnits[0] || c.units[0].id;
  var savePrefs = function () { U.store.set('speakPrefs', prefs); };
  function say(text, o) { return PG.speech.speak(text, co.target, Object.assign({ explicit: true }, o || {})); }

  function voiceCard() {
    var v = PG.speech.voiceFor(co.target);
    return h('div.pg-card.pg-voice-card' + (v ? '' : '.is-warn'), U.svg(PG.icons[v ? 'sound' : 'info']),
      h('div', h('strong', v ? t('speak.voice', { name: v.name }) : t('speak.noVoice', { lang: c.langName(co.target) })),
        h('small', v ? t('speak.voiceHint') : t('speak.installVoice'))),
      h('div', ctx.speedBtn(co.target), h('span.pg-chip' + (canSR ? '.is-good' : ''), U.svg(PG.icons.mic), canSR ? t('speak.srYes') : t('speak.srNo')),
        h('span.pg-chip' + (canRec ? '.is-good' : ''), U.svg(PG.icons.record), canRec ? t('speak.recYes') : t('speak.recNo'))));
  }
  function unitSelect(onChange) {
    return h('select.pg-input.is-sm', { 'aria-label': t('vocab.unit'), onchange: function (e) { prefs.unit = e.target.value; savePrefs(); onChange(); } },
      c.units.filter(function (u) { return ps.openUnits.indexOf(u.id) >= 0; }).map(function (u) { return h('option', { value: u.id, selected: prefs.unit === u.id || null }, u.level + ' · ' + ctx.ml(u.title)); }));
  }

  // ------------------------------------------------------------------ listen
  function listen() {
    var list = h('div.pg-lab-list');
    function paint() {
      U.clear(list);
      c.sentencesIn(prefs.unit).forEach(function (s) {
        var txt = disp(s.t[co.target], co.target), shown = false;
        var reveal = h('div.pg-lab-text', h('span.pg-lab-hidden', t('speak.hidden')));
        var row = h('div.pg-lab-row',
          h('div.pg-lab-play', ctx.speakSet(txt, co.target, true)),
          reveal,
          h('button.pg-icon-btn', { type: 'button', 'aria-label': t('speak.reveal'), onclick: function () {
            shown = !shown; U.clear(reveal).appendChild(shown ? h('div', h('strong', ctx.lt(txt, co.target)), s.roman[co.target] ? h('small.pg-roman', s.roman[co.target]) : null, h('span.pg-muted', disp(s.t[co.native], co.native))) : h('span.pg-lab-hidden', t('speak.hidden'))); } },
            U.svg(PG.icons.eye)));
        list.appendChild(row);
      });
    }
    paint();
    return h('div',
      h('div.pg-two',
        h('button.pg-practice-card.is-hero', { type: 'button', disabled: !voice || null, style: ctx.skillStyle('listening'), onclick: function () { ctx.go('practice/listening'); } },
          h('span.pg-practice-icon', U.svg(PG.icons.ear)), h('div', h('h3', t('practice.listening.title')), h('p', t('practice.listening.body'))), h('span.pg-bento-go', U.svg(PG.icons.arrow))),
        voiceCard()),
      h('h2.pg-h2.is-left', t('speak.lab')), h('p.pg-muted', t('speak.labLede')),
      h('div.pg-toolbar', unitSelect(paint)), list);
  }

  // ------------------------------------------------------------------- speak
  /** Character alignment of what was heard with the target: matched characters are green. */
  function diff(target, heard) {
    var a = Array.from(target), b = Array.from(E.fold(heard).replace(/[^\p{L}\p{M}\p{N}]/gu, ''));
    var A = a.map(function (ch) { return E.fold(ch); }), n = A.length, m = b.length, D = [];
    for (var i = 0; i <= n; i++) { D.push([i]); for (var j = 1; j <= m; j++) D[i].push(i ? 0 : j); }
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (A[i - 1] === b[j - 1] ? 0 : 1));
    var ok = new Array(n).fill(false); i = n; j = m;
    while (i > 0 && j > 0) { if (A[i - 1] === b[j - 1] && D[i][j] === D[i - 1][j - 1]) { ok[i - 1] = true; i--; j--; } else if (D[i][j] === D[i - 1][j] + 1) i--; else if (D[i][j] === D[i][j - 1] + 1) j--; else { i--; j--; } }
    return h('div.pg-diff', a.map(function (ch, k) { return h('span' + (/[\p{L}\p{M}\p{N}]/u.test(ch) ? (ok[k] ? '.is-ok' : '.is-miss') : ''), ch); }));
  }
  function speak() {
    var items = function () {
      return prefs.kind === 'phrases' ? c.sentencesIn(prefs.unit).map(function (s) { return { id: 's:' + s.id, text: disp(s.t[co.target], co.target), roman: s.roman[co.target] || '', tr: disp(s.t[co.native], co.native) }; })
        : c.wordsIn(prefs.unit).map(function (w) { return { id: 'w:' + w.id, text: w.t[co.target], roman: w.roman[co.target] || '', tr: w.t[co.native], pic: w.pic }; });
    };
    var picker = h('div.pg-speak-picker'), studio = h('div.pg-card.pg-studio'), cur = null, history = [], recHandle = null, myAudio = null;
    function paintPicker() {
      U.clear(picker);
      var list = items(); if (!cur || !list.some(function (x) { return x.id === cur.id; })) cur = list[0];
      list.forEach(function (x) { picker.appendChild(h('button.pg-preset' + (cur && x.id === cur.id ? '.is-on' : ''), { type: 'button', onclick: function () { cur = x; history = []; myAudio = null; paintPicker(); paintStudio(); } }, x.text)); });
    }
    var result = h('div.pg-speak-result');
    function paintStudio() {
      U.clear(studio);
      if (!cur) return;
      var sr = ctx.btn(t('speak.sayIt'), { kind: 'primary', size: 'lg', icon: 'mic', disabled: !canSR, onClick: function () {
        sr.disabled = true; sr.classList.add('is-listening'); U.clear(result).appendChild(h('span.pg-muted', t('speak.listening')));
        PG.speech.listen(co.target).then(function (r) {
          sr.disabled = false; sr.classList.remove('is-listening');
          var zh = co.target === 'zh', cmp = zh ? PG.tones.bestCompare(r.alternatives || [r.text], cur.text, cur.roman) : null;
          var score = zh ? cmp.score : PG.speech.match(r, cur.text); history.unshift(score); history = history.slice(0, 6);
          if (cur.id.indexOf('w:') === 0) L.markWord(cur.id.slice(2), 'speak', score >= 80);
          var c0 = L.course(); c0.speak = c0.speak || { n: 0, ok: 0, best: 0 }; c0.speak.n++; c0.speak.best = Math.max(c0.speak.best || 0, score);
          if (PG.usage) PG.usage.track('speak', { score: score, kind: prefs.kind, where: 'studio' });
          if (score >= 80) { c0.speak.ok++; L.count('speakOk'); var key = 'spk:' + cur.id + ':' + U.dayKey(); if (!U.store.get(key, false)) { U.store.set(key, true); L.log({ xp: 3 }); } }
          L.touch(); L.checkBadges();
          U.clear(result).appendChild(h('div', h('div.pg-speak-score.is-' + (score >= 80 ? 'good' : score >= 50 ? 'part' : 'bad'), h('strong', score + '%'), h('span', t('speak.heard', { x: zh ? cmp.text : r.text }))), zh ? PG.tones.feedback(ctx, cmp) : diff(cur.text, r.text),
            h('p.pg-muted.is-small', t(zh ? (score >= 80 ? 'tones.great' : score >= 50 ? 'tones.close' : 'tones.again') : (score >= 80 ? 'speak.great' : score >= 50 ? 'speak.close' : 'speak.again')))));
          paintHistory();
        }, function (e) { sr.disabled = false; sr.classList.remove('is-listening'); U.clear(result).appendChild(h('p.pg-form-error', t('speak.error.' + (['not-allowed', 'no-speech', 'network', 'unsupported'].indexOf(e.code) >= 0 ? e.code : 'other')))); });
      } });
      var recBtn = ctx.btn(t('speak.record'), { kind: 'ghost', icon: 'record', disabled: !canRec, onClick: function () {
        if (recHandle) { var hd = recHandle; recHandle = null; recBtn.querySelector('span').textContent = t('speak.record'); hd.stop().then(function (url) { myAudio = url; paintMine(); }); return; }
        PG.speech.record().then(function (hd) { recHandle = hd; recBtn.querySelector('span').textContent = t('speak.stop'); recBtn.classList.add('is-listening'); },
          function () { U.clear(result).appendChild(h('p.pg-form-error', t('speak.error.not-allowed'))); });
      } });
      var mine = h('div.pg-mine');
      function paintMine() { U.clear(mine); recBtn.classList.remove('is-listening'); if (myAudio) mine.appendChild(h('div.pg-self-check', h('small', t('speak.yours')), h('audio', { controls: true, src: myAudio }), h('small', t('speak.compareModel')), ctx.speakBtn(cur.text, co.target))); }
      var hist = h('div.pg-history');
      function paintHistory() { U.clear(hist); if (history.length) hist.appendChild(h('small', t('speak.attempts'))); history.forEach(function (s) { hist.appendChild(h('span.pg-chip.is-' + (s >= 80 ? 'good' : s >= 50 ? 'warn' : 'bad'), s + '%')); }); }
      studio.appendChild(h('div.pg-studio-target', { style: ctx.skillStyle('speaking') },
        ctx.photo(cur.pic, 'is-prompt'),
        h('div.pg-prompt-text.is-big', ctx.lt(cur.text, co.target)), cur.roman ? h('div.pg-roman', cur.roman) : null, h('div.pg-muted', cur.tr),
        h('div.pg-audio-prompt', ctx.speakSet(cur.text, co.target, true))));
      studio.appendChild(h('div.pg-speak-actions', sr, recBtn));
      if (!canSR) studio.appendChild(h('p.pg-muted.is-small', t('speak.noSR')));
      studio.appendChild(result); studio.appendChild(mine); studio.appendChild(hist);
      if (co.target === 'zh') studio.appendChild(h('details.pg-coach-box', { ontoggle: function (e) {
        var d = e.target; if (d.open && !d.querySelector('.pg-coach')) d.appendChild(PG.tones.coach(ctx, cur)); } },
        h('summary', U.svg(PG.icons.wave), t('tones.coachTitle'), h('small.pg-muted', t('tones.coachShort')))));
      paintHistory(); paintMine();
    }
    var kindSeg = h('div.pg-seg.is-small', ['words', 'phrases'].map(function (k) {
      return h('button' + (prefs.kind === k ? '.is-on' : ''), { type: 'button', onclick: function () { prefs.kind = k; savePrefs(); U.$$('button', kindSeg).forEach(function (b, i) { b.classList.toggle('is-on', ['words', 'phrases'][i] === k); }); cur = null; paintPicker(); paintStudio(); } }, t('speak.kind.' + k));
    }));
    paintPicker(); paintStudio();
    var sp = cd.speak || { n: 0, ok: 0, best: 0 };
    return h('div',
      h('div.pg-toolbar', unitSelect(function () { cur = null; paintPicker(); paintStudio(); }), kindSeg,
        h('span.pg-muted', t('speak.stats', { n: sp.n || 0, ok: sp.ok || 0, best: sp.best || 0 }))),
      picker, studio, voiceCard());
  }

  // -------------------------------------------------------------- dialogues
  function dialogues() {
    var dl = c.dialogues();
    return h('div.pg-dialogues', Object.keys(dl).map(function (k) {
      var lines = dl[k], u = c.unit[lines[0].unit], role = null, showTr = false, playing = false;
      var box = h('div.pg-chat');
      function paint(active) {
        U.clear(box);
        lines.forEach(function (s, i) {
          var who = s.turn % 2 ? 'A' : 'B', txt = disp(s.t[co.target], co.target);
          box.appendChild(h('div.pg-bubble.is-' + who + (active === i ? '.is-active' : '') + (role === who ? '.is-me' : ''),
            h('span.pg-turn', who), h('div', h('strong', ctx.lt(txt, co.target)), s.roman[co.target] ? h('small.pg-roman', s.roman[co.target]) : null,
              showTr ? h('small.pg-muted', disp(s.t[co.native], co.native)) : null), ctx.speakBtn(txt, co.target)));
        });
      }
      function run(asRole) {
        if (playing) return; playing = true; role = asRole || null;
        if (PG.usage) PG.usage.track('dialogue', { id: k, role: asRole || 'listen' });
        var i = 0;
        (function step() {
          if (i >= lines.length) { playing = false; role = null; paint(); return; }
          var s = lines[i], who = s.turn % 2 ? 'A' : 'B', txt = disp(s.t[co.target], co.target);
          paint(i);
          if (role === who) {
            var go = function () { i++; step(); };
            var actions = h('div.pg-cta', canSR ? ctx.btn(t('speak.sayIt'), { kind: 'primary', icon: 'mic', onClick: function () {
              PG.speech.listen(co.target).then(function (r) { var sc = PG.speech.match(r, txt); PG.ui.toast(sc + '% · ' + r.text, sc >= 70 ? 'good' : 'bad'); if (sc >= 70) L.count('speakOk'); go(); }, function () { go(); }); } }) : null,
              ctx.btn(t('speak.next'), { kind: 'ghost', icon: 'arrow', onClick: go }));
            box.appendChild(actions);
          } else say(txt, { pitch: who === 'A' ? 1 : 1.2 }).then(function () { i++; setTimeout(step, 350); });
        })();
      }
      paint();
      return h('section.pg-card.pg-dialogue.pg-reveal', { style: ctx.unitStyle(u) },
        h('div.pg-dialogue-head', ctx.unitIcon(u), h('div', h('div.pg-eyebrow', u.level + ' · ' + ctx.ml(u.title)), h('h3.pg-h3', t('speak.dialogue.' + k))),
          h('div.pg-cta',
            ctx.btn(t('speak.playAll'), { kind: 'primary', size: 'sm', icon: 'play', disabled: !voice, onClick: function () { run(null); } }),
            ctx.btn(t('speak.beA'), { kind: 'ghost', size: 'sm', disabled: !voice, onClick: function () { run('A'); } }),
            ctx.btn(t('speak.beB'), { kind: 'ghost', size: 'sm', disabled: !voice, onClick: function () { run('B'); } }),
            ctx.btn(t('speak.translation'), { kind: 'ghost', size: 'sm', icon: 'translate', onClick: function () { showTr = !showTr; paint(); } }))),
        box);
    }));
  }

  // ------------------------------------------------------------------ tones
  function tones() {
    var rows = [['妈', '麻', '马', '骂', 'ma'], ['汤', '糖', '躺', '烫', 'tang'], ['诗', '十', '使', '是', 'shi'], ['一', '姨', '椅', '亿', 'yi'], ['八', '拔', '把', '爸', 'ba']];
    var marks = { ma: ['mā', 'má', 'mǎ', 'mà'], tang: ['tāng', 'táng', 'tǎng', 'tàng'], shi: ['shī', 'shí', 'shǐ', 'shì'], yi: ['yī', 'yí', 'yǐ', 'yì'], ba: ['bā', 'bá', 'bǎ', 'bà'] };
    var chart = h('div.pg-tone-chart', [1, 2, 3, 4, 0].map(function (tn) {
      return h('div.pg-tone-card.pg-reveal', PG.fx.toneContour(tn, 72), h('strong', t('tone.' + tn)), h('small', t('tone.desc' + tn)));
    }));
    var grid = h('table.pg-tone-grid', h('tbody', rows.map(function (r) {
      return h('tr', r.slice(0, 4).map(function (ch, i) {
        return h('td', h('button.pg-tone-cell', { type: 'button', disabled: !voice || null, onclick: function () { say(ch); } }, h('strong', { lang: 'zh-CN' }, ch), h('small', marks[r[4]][i]), PG.fx.toneContour(i + 1, 26)));
      }));
    })));
    // tone coach: pick a word, hear it (voice, syllables, hum), record, see the pitch
    var coachHost = h('div.pg-card.pg-coach-card'), picks = h('div.pg-speak-picker'), curItem = null, coachEl = null;
    var pool = [{ text: '妈', roman: 'mā', tr: '' }, { text: '麻', roman: 'má', tr: '' }, { text: '马', roman: 'mǎ', tr: '' }, { text: '骂', roman: 'mà', tr: '' }]
      .concat(c.wordsIn(prefs.unit).filter(function (w) { return w.t.zh && PG.tones.textSyllables(w.t.zh).length >= 1 && PG.tones.textSyllables(w.t.zh).length <= 4; })
        .map(function (w) { return { text: w.t.zh, roman: w.roman.zh || '', tr: w.t[co.native], id: w.id }; }));
    function pickCoach(it) {
      curItem = it; if (coachEl && coachEl.destroy) coachEl.destroy();
      U.$$('.pg-preset', picks).forEach(function (b, i) { b.classList.toggle('is-on', pool[i] === it); });
      coachEl = PG.tones.coach(ctx, it, { onResult: function (score) { if (it.id) L.markWord(it.id, 'speak', score >= 80); L.count('toneCoach'); L.touch(); } });
      U.clear(coachHost).appendChild(coachEl);
    }
    pool.forEach(function (it) { picks.appendChild(h('button.pg-preset', { type: 'button', onclick: function () { pickCoach(it); } }, h('span', { lang: 'zh-CN' }, it.text), ' ', h('small.pg-muted', it.roman))); });
    pickCoach(pool[0]);
    return h('div',
      h('p.pg-lede', t('speak.tonesLede')), chart,
      h('h2.pg-h2.is-left', t('tones.coachTitle')), h('p.pg-muted', t('tones.coachLede')),
      h('div.pg-toolbar', unitSelect(function () { ctx.rerender(); })), picks, coachHost,
      h('h2.pg-h2.is-left', t('speak.tonePairs')), h('p.pg-muted', voice ? t('speak.toneTap') : t('speak.noVoice', { lang: c.langName('zh') })), grid,
      h('div.pg-cta', ctx.btn(t('speak.toneDrill'), { kind: 'primary', icon: 'wave', onClick: function () { ctx.go('practice/sounds'); } })));
  }

  var render = { listen: listen, speak: speak, dialogues: dialogues, tones: tones };
  var el = h('div.pg-page.pg-speak-page',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', t('nav.speak')), h('h1.pg-h1.pg-reveal', t('speak.h1')), h('p.pg-lede.pg-reveal', t('speak.lede'))),
    h('div.pg-tabs', { role: 'tablist' }, TABS.map(function (x) { return h('a.pg-tab' + (tab === x[0] ? '.is-on' : ''), { href: '#/speak/' + x[0], role: 'tab' }, U.svg(PG.icons[x[1]]), t('speak.tab.' + x[0])); })),
    (render[tab] || listen)());
  return { el: el, destroy: function () { PG.speech.stop(); U.$$('.pg-coach', el).forEach(function (x) { if (x.destroy) x.destroy(); }); } };
};
