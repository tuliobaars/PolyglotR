/* ==========================================================================
   74-media.js: Songs & films. A song from YouTube with its lyrics (LRCLIB)
   and their translation (MyMemory, or pasted), or a film's subtitles in both
   languages (OpenSubtitles, or .srt files), read as a bilingual text whose
   mix follows the learner's level or a slider: the easiest lines switch to
   the language learned first, the others are woven (known words switched).
   The library lives in this browser (media:<learner>), not in the profile.
   Routes: #/media (add and library), #/media/films, #/play/<id>.
   ========================================================================== */
(function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine, M = PG.media;
  var MAX_ITEMS = 24;

  function libKey(L) { var p = L.profile(); return 'media:' + (p ? p.key : '_'); }
  function library(L) { return U.store.get(libKey(L), []); }
  function saveLibrary(L, list) {
    list = list.slice(0, MAX_ITEMS);
    for (;;) {                                   // full storage: drop the oldest items
      try { U.store.set(libKey(L), list); return list; } catch (e) { if (list.length <= 1) throw e; list = list.slice(0, -1); }
    }
  }
  function addItem(L, item) {
    item.id = item.id || U.uid('m');
    item.added = Date.now();
    var list = library(L).filter(function (x) { return x.id !== item.id; });
    list.unshift(item);
    saveLibrary(L, list);
    if (PG.usage) PG.usage.track('media_add', { kind: item.kind, source: item.source || '', mt: !!item.mt });
    return item;
  }
  function keys() { return U.store.get('mediaKeys', { os: '', osUser: '', osPass: '', mmEmail: '' }); }
  /** Fetch through the transport (the R server in Shiny, the browser otherwise). */
  function fetcher(ctx) { return function (url, o) { return ctx.transport.fetch(url, o || {}); }; }
  function bcp(c, l) { return (c.lang[l] && c.lang[l].bcp47) || l; }
  function mtLang(c, l) { var b = bcp(c, l); return l === 'zh' ? 'zh-CN' : l === 'pt' ? b : l; }

  /** The learner's level for the mixer: the level of the path's current unit (Starter before anything is done). */
  function learnerLevel(ctx) {
    var c = ctx.content, co = ctx.course(), cd = ctx.learner.course(), ps = PG.pathState(c, co, cd);
    var band = !ps.doneUnits.length && !cd.placement ? 'Starter' : ps.current ? ps.current.unit.level : 'A1';
    return { band: band, level: M.levelFor(band), ps: ps };
  }
  function mixerFor(ctx, item) {
    var c = ctx.content, cd = ctx.learner.course(), known = {}, easy = {};
    var ps = learnerLevel(ctx).ps, opened = {};
    (ps.openUnits || []).forEach(function (u) { opened[u] = 1; });
    Object.keys(cd.cards || {}).forEach(function (k) { if (k.indexOf('w:') === 0 && E.mastery(cd.cards[k]) >= 1) known[k.slice(2)] = true; });
    c.allWords.forEach(function (w) { if (opened[w.unit] || w.level === 'A1') easy[w.id] = true; });
    return new M.Mixer({ words: c.allWords, target: item.target, native: item.native, known: known, easy: easy });
  }

  // ------------------------------------------------------------------ samples
  /** Scenes built from the course's dialogues: offline, in both languages, for any course. */
  function samples(ctx) {
    var c = ctx.content, co = ctx.course(), d = c.dialogues();
    return Object.keys(d).slice(0, 40).map(function (k) {
      var t = 1.5, lines = d[k].map(function (s) {
        var tt = PG.Content.disp(s.t[co.target], co.target), dur = 2.2 + tt.length * 0.07, l = { t: +t.toFixed(2), end: +(t + dur).toFixed(2), tt: tt, nt: PG.Content.disp(s.t[co.native], co.native) };
        t += dur + 0.6; return l;
      });
      return { id: 'scene:' + co.native + '>' + co.target + ':' + k, kind: 'scene', title: ctx.t('speak.dialogue.' + k), target: co.target, native: co.native, lines: lines, synced: true, source: 'course' };
    });
  }

  // ------------------------------------------------------------------- library
  PG.views.media = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), f = fetcher(ctx);
    var tab = ['music', 'films', 'library'].indexOf(ctx.params[0]) >= 0 ? ctx.params[0] : 'music';
    var lv = learnerLevel(ctx), tgName = c.langName(co.target), ntName = c.langName(co.native);
    var body = h('div.pg-media-body');
    function busy(btn, on) { btn.disabled = !!on; btn.classList.toggle('is-loading', !!on); }
    function err(el, e) { el.textContent = (e && e.message) ? t('media.err', { msg: e.message }) : t('media.errGeneric'); el.classList.add('is-bad'); }
    function open(item) { ctx.go('play/' + encodeURIComponent(item.id)); }

    // --- music
    function music() {
      var yt = h('input.pg-input.pg-media-yt', { type: 'url', placeholder: t('media.ytPlaceholder'), 'aria-label': t('media.ytLabel') });
      var q = h('input.pg-input.pg-media-q', { type: 'search', placeholder: t('media.songPlaceholder', { lang: tgName }), 'aria-label': t('media.songLabel') });
      var mt = h('input', { type: 'checkbox', checked: true });
      var msg = h('p.pg-media-msg', { role: 'status' }), results = h('div.pg-media-results');
      var go = ctx.btn(t('media.findLyrics'), { kind: 'primary', icon: 'search', onClick: find });
      yt.addEventListener('change', function () {
        var id = M.ytId(yt.value); if (!id || q.value) return;
        M.sources.youtubeTitle(f, id).then(function (r) { var s = M.splitTitle(r.title); if (!q.value) q.value = (s.artist ? s.artist + ' - ' : '') + s.title; }, function () { /* no title: the learner types it */ });
      });
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter') find(); });
      function find() {
        var text = q.value.trim(); if (!text) { q.focus(); return; }
        busy(go, true); msg.textContent = t('media.searching'); msg.classList.remove('is-bad'); U.clear(results);
        var s = M.splitTitle(text);
        M.sources.lrclib(f, s.artist ? s : text).then(function (rows) {
          busy(go, false);
          msg.textContent = rows.length ? t('media.pickSong') : t('media.noLyrics');
          rows.slice(0, 12).forEach(function (r) {
            results.appendChild(h('button.pg-media-result', { type: 'button', onclick: function () { take(r); } },
              U.svg(PG.icons.music), h('span', h('strong', r.title), h('small', [r.artist, r.album].filter(Boolean).join(' · ') + (r.duration ? ' · ' + fmt(r.duration) : ''))),
              h('span.pg-chip.is-mini' + (r.synced ? '.is-good' : ''), r.synced ? t('media.synced') : t('media.plain'))));
          });
        }, function (e) { busy(go, false); err(msg, e); });
      }
      function take(r) {
        var p = M.parseLRC(r.lyrics), lines = p.synced ? p.lines : M.fromPlain(r.lyrics, r.duration);
        var item = { kind: 'song', title: r.title, artist: r.artist, yt: M.ytId(yt.value), target: co.target, native: co.native, synced: p.synced, source: 'lrclib',
          lines: lines.map(function (l) { return { t: l.t, end: l.end, tt: l.text, nt: '' }; }) };
        if (!mt.checked) { open(addItem(L, item)); return; }
        msg.textContent = t('media.translating'); msg.classList.remove('is-bad'); U.clear(results);
        M.sources.translate(f, item.lines.map(function (l) { return l.tt; }), mtLang(c, co.target), mtLang(c, co.native),
          { email: keys().mmEmail, progress: function (a, b) { msg.textContent = t('media.translatingN', { a: a, b: b }); } })
          .then(function (tr) { item.lines.forEach(function (l, i) { l.nt = tr[i]; }); item.mt = true; open(addItem(L, item)); },
            function (e) { msg.textContent = t('media.mtFailed', { msg: e.message }); msg.classList.add('is-bad'); open(addItem(L, item)); });
      }
      // pasted lyrics
      var pT = h('textarea.pg-input.pg-media-paste-t', { rows: 7, placeholder: t('media.pasteTarget', { lang: tgName }), lang: bcp(c, co.target), dir: 'auto' });
      var pN = h('textarea.pg-input.pg-media-paste-n', { rows: 7, placeholder: t('media.pasteNative', { lang: ntName }), lang: bcp(c, co.native), dir: 'auto' });
      var pTitle = h('input.pg-input', { type: 'text', placeholder: t('media.titlePlaceholder'), 'aria-label': t('media.titlePlaceholder') });
      var paste = h('details.pg-media-paste', h('summary', t('media.pasteSummary')),
        h('p.pg-muted.is-small', t('media.pasteHelp')), pTitle, h('div.pg-media-two', pT, pN),
        h('div.pg-cta', ctx.btn(t('media.add'), { kind: 'primary', icon: 'plus', onClick: function () {
          if (!pT.value.trim()) { pT.focus(); return; }
          var a = M.parseLRC(pT.value), b = M.parseLRC(pN.value);
          var tl = a.synced ? a.lines : M.fromPlain(pT.value, 0), nl = b.synced ? b.lines : M.fromPlain(pN.value, 0);
          var lines = a.synced && b.synced ? M.align(tl, nl) : tl.map(function (l, i) { return { t: l.t, end: l.end, tt: l.text, nt: nl[i] ? nl[i].text : '' }; });
          open(addItem(L, { kind: 'song', title: pTitle.value.trim() || t('media.untitled'), yt: M.ytId(yt.value), target: co.target, native: co.native, synced: a.synced, source: 'paste', lines: lines }));
        } })));
      return h('div.pg-media-pane',
        h('section.pg-card.pg-media-card',
          h('h3.pg-h3', U.svg(PG.icons.music), t('media.musicTitle', { lang: tgName })),
          h('p.pg-muted', t('media.musicLede', { target: tgName, native: ntName })),
          h('label.pg-media-field', h('span', t('media.ytLabel')), yt),
          h('label.pg-media-field', h('span', t('media.songLabel')), h('div.pg-media-row', q, go)),
          h('label.pg-media-check', mt, h('span', t('media.autoTranslate', { lang: ntName }))),
          msg, results, paste));
    }

    // --- films
    function films() {
      var q = h('input.pg-input.pg-media-film-q', { type: 'search', placeholder: t('media.filmPlaceholder'), 'aria-label': t('media.filmLabel') });
      var msg = h('p.pg-media-msg', { role: 'status' }), results = h('div.pg-media-results'), subs = h('div.pg-media-subs');
      var go = ctx.btn(t('media.findFilm'), { kind: 'primary', icon: 'search', onClick: find });
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter') find(); });
      function find() {
        var text = q.value.trim(); if (!text) { q.focus(); return; }
        U.clear(results); U.clear(subs); msg.classList.remove('is-bad');
        var imdb = M.imdbId(text);
        if (imdb) { pick({ label: text.indexOf('imdb.com') >= 0 ? imdb : text, imdb: imdb, year: '' }); return; }
        busy(go, true); msg.textContent = t('media.searching');
        M.sources.films(f, text, PG.i18n.get()).then(function (rows) {
          busy(go, false);
          msg.textContent = rows.length ? t('media.pickFilm') : t('media.noFilm');
          rows.forEach(function (r) {
            results.appendChild(h('button.pg-media-result', { type: 'button', onclick: function () { U.clear(results); pick(r); } },
              U.svg(PG.icons.film), h('span', h('strong', r.label + (r.year ? ' (' + r.year + ')' : '')), h('small', [r.desc, r.imdb].filter(Boolean).join(' · ')))));
          });
        }, function (e) { busy(go, false); err(msg, e); });
      }
      function pick(film) {
        msg.textContent = ''; U.clear(subs);
        var k = keys(), server = !!(ctx.transport.features || {}).opensubtitles;
        subs.appendChild(h('h4', film.label + (film.year ? ' (' + film.year + ')' : '') + ' · ' + film.imdb));
        var fileT = h('input', { type: 'file', accept: '.srt,.vtt,text/plain', 'aria-label': t('media.srtTarget', { lang: tgName }) });
        var fileN = h('input', { type: 'file', accept: '.srt,.vtt,text/plain', 'aria-label': t('media.srtNative', { lang: ntName }) });
        var upMsg = h('p.pg-media-msg', { role: 'status' });
        var upload = h('div.pg-media-upload',
          h('p.pg-muted.is-small', t('media.srtHelp')),
          h('label.pg-media-field', h('span', t('media.srtTarget', { lang: tgName })), fileT),
          h('label.pg-media-field', h('span', t('media.srtNative', { lang: ntName })), fileN),
          h('div.pg-cta', ctx.btn(t('media.add'), { kind: 'primary', icon: 'upload', onClick: function () {
            if (!fileT.files[0]) { upMsg.textContent = t('media.needSrt'); return; }
            Promise.all([readFile(fileT.files[0]), fileN.files[0] ? readFile(fileN.files[0]) : Promise.resolve('')]).then(function (x) {
              saveFilm(film, M.parseSRT(x[0]), M.parseSRT(x[1]), 'upload');
            });
          } })), upMsg);
        if (!k.os && !server) {
          subs.appendChild(h('p.pg-media-note', U.svg(PG.icons.info), h('span', t('media.noKey'))));
          subs.appendChild(upload); return;
        }
        var list = h('div.pg-media-sublist'), smsg = h('p.pg-media-msg', { role: 'status' }, t('media.searchingSubs'));
        subs.appendChild(smsg); subs.appendChild(list);
        var langs = [M.osLang(co.target, bcp(c, co.target)), M.osLang(co.native, bcp(c, co.native))];
        M.sources.subtitles(f, film.imdb, langs, k.os).then(function (rows) {
          var pickBest = function (lg) { return rows.filter(function (r) { return r.lang === lg; }).sort(function (a, b) { return b.downloads - a.downloads; }); };
          var tr = pickBest(langs[0]), nr = pickBest(langs[1]);
          smsg.textContent = t('media.subsFound', { a: tr.length, b: nr.length, target: tgName, native: ntName });
          if (!tr.length) { subs.appendChild(upload); return; }
          var selT = h('select.pg-input.is-sm', tr.slice(0, 8).map(function (r) { return h('option', { value: r.fileId }, r.name + ' · ' + r.downloads); }));
          var selN = h('select.pg-input.is-sm', [h('option', { value: '' }, t('media.noNative'))].concat(nr.slice(0, 8).map(function (r, i) { return h('option', { value: r.fileId, selected: i === 0 || null }, r.name + ' · ' + r.downloads); })));
          var get = ctx.btn(t('media.getSubs'), { kind: 'primary', icon: 'download', onClick: function () {
            busy(get, true); smsg.textContent = t('media.downloading');
            var dl = function (id) { return id ? M.sources.subtitleFile(f, +id, k.os, k.token) : Promise.resolve(''); };
            Promise.all([dl(selT.value), dl(selN.value)]).then(function (x) { saveFilm(film, M.parseSRT(x[0]), M.parseSRT(x[1]), 'opensubtitles'); },
              function (e) { busy(get, false); err(smsg, e); subs.appendChild(upload); });
          } });
          list.appendChild(h('label.pg-media-field', h('span', t('media.srtTarget', { lang: tgName })), selT));
          list.appendChild(h('label.pg-media-field', h('span', t('media.srtNative', { lang: ntName })), selN));
          list.appendChild(h('div.pg-cta', get));
        }, function (e) { err(smsg, e); subs.appendChild(upload); });
      }
      function saveFilm(film, tl, nl, source) {
        if (!tl.length) { msg.textContent = t('media.emptySrt'); msg.classList.add('is-bad'); return; }
        open(addItem(L, { kind: 'film', title: film.label, year: film.year, imdb: film.imdb, target: co.target, native: co.native, synced: true, source: source, lines: M.align(tl, nl) }));
      }
      return h('div.pg-media-pane',
        h('section.pg-card.pg-media-card',
          h('h3.pg-h3', U.svg(PG.icons.film), t('media.filmsTitle')),
          h('p.pg-muted', t('media.filmsLede', { target: tgName, native: ntName })),
          h('label.pg-media-field', h('span', t('media.filmLabel')), h('div.pg-media-row', q, go)),
          msg, results, subs),
        keysCard());
    }
    function keysCard() {
      var k = keys(), server = ctx.transport.features || {};
      var os = h('input.pg-input.is-sm', { type: 'password', value: k.os || '', autocomplete: 'off', 'aria-label': t('media.osKey') });
      var mm = h('input.pg-input.is-sm', { type: 'email', value: k.mmEmail || '', autocomplete: 'email', 'aria-label': t('media.mmEmail') });
      return h('details.pg-card.pg-media-keys', h('summary', U.svg(PG.icons.gear), t('media.keysTitle')),
        h('p.pg-muted.is-small', server.opensubtitles ? t('media.keysServer') : t('media.keysLede')),
        h('label.pg-media-field', h('span', t('media.osKey')), os), h('label.pg-media-field', h('span', t('media.mmEmail')), mm),
        h('div.pg-cta', ctx.btn(t('media.saveKeys'), { kind: 'ghost', icon: 'check', onClick: function () {
          U.store.set('mediaKeys', Object.assign(keys(), { os: os.value.trim(), mmEmail: mm.value.trim() })); PG.ui.toast(t('settings.saved'), 'good');
        } })));
    }
    function readFile(file) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result)); }; r.onerror = rej; r.readAsText(file); }); }

    // --- library and samples
    function lib() {
      var list = library(L).filter(function (x) { return x.target === co.target && x.native === co.native; });
      var sm = samples(ctx);
      var row = function (x, sample) {
        var n = x.lines.length;
        return h('div.pg-media-item', { 'data-id': x.id },
          h('span.pg-media-item-icon', U.svg(PG.icons[x.kind === 'song' ? 'music' : x.kind === 'film' ? 'film' : 'chat'])),
          h('button.pg-media-item-main', { type: 'button', onclick: function () { if (sample) addItem(L, x); open(x); } },
            h('strong', x.title + (x.artist ? ' · ' + x.artist : '') + (x.year ? ' (' + x.year + ')' : '')),
            h('small', t('media.lines', { n: n }) + (x.mt ? ' · ' + t('media.mtShort') : '') + (x.yt ? ' · YouTube' : ''))),
          sample ? null : h('button.pg-icon-btn.is-sm', { type: 'button', 'aria-label': t('media.remove'), title: t('media.remove'), onclick: function () {
            saveLibrary(L, library(L).filter(function (y) { return y.id !== x.id; })); ctx.rerender();
          } }, U.svg(PG.icons.trash)));
      };
      return h('div.pg-media-pane',
        h('section.pg-card', h('h3.pg-h3', t('media.libTitle')),
          list.length ? h('div.pg-media-list', list.map(function (x) { return row(x, false); })) : h('p.pg-muted', t('media.libEmpty'))),
        h('section.pg-card', h('h3.pg-h3', U.svg(PG.icons.chat), t('media.samplesTitle')), h('p.pg-muted', t('media.samplesLede')),
          h('div.pg-media-list', sm.slice(0, 12).map(function (x) { return row(x, true); }))));
    }
    var TABS = [['music', 'music'], ['films', 'film'], ['library', 'book']];
    var page = h('div.pg-page.pg-media',
      h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', U.svg(PG.icons.music), t('media.eyebrow')), h('h1.pg-h1.pg-reveal', t('media.h1')),
        h('p.pg-lede.pg-reveal', t('media.lede', { target: tgName, native: ntName, level: lv.band }))),
      h('div.pg-tabs', { role: 'tablist' }, TABS.map(function (x) {
        return h('a.pg-tab' + (x[0] === tab ? '.is-on' : ''), { href: '#/media/' + x[0], role: 'tab', 'aria-selected': String(x[0] === tab) }, U.svg(PG.icons[x[1]]), h('span', t('media.tab.' + x[0])));
      })), body);
    body.appendChild(tab === 'films' ? films() : tab === 'library' ? lib() : music());
    return { el: page };
  };
  function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

  // ------------------------------------------------------------------ player
  var ytLoading = null;
  function loadYT() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (ytLoading) return ytLoading;
    ytLoading = new Promise(function (res, rej) {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) prev(); res(window.YT); };
      var s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
      s.onerror = function () { ytLoading = null; rej(new Error('YouTube could not be loaded')); };
      document.head.appendChild(s);
      setTimeout(function () { if (!(window.YT && window.YT.Player)) { ytLoading = null; rej(new Error('YouTube did not answer')); } }, 15000);
    });
    return ytLoading;
  }
  /** A clock for lyrics without a video (films: start it with the film). */
  function localClock() {
    var base = 0, at = 0, on = false;
    var now = function () { return on ? base + (performance.now() - at) / 1000 : base; };
    return { kind: 'clock', now: now, playing: function () { return on; }, play: function () { if (!on) { at = performance.now(); on = true; } },
      pause: function () { base = now(); on = false; }, seek: function (s) { base = Math.max(0, s); at = performance.now(); } };
  }

  PG.views.mediaPlay = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), id = decodeURIComponent(ctx.params[0] || '');
    var item = library(L).filter(function (x) { return x.id === id; })[0] || samples(ctx).filter(function (x) { return x.id === id; })[0];
    if (!item) return { el: h('div.pg-page', h('h1.pg-h1', t('media.notFound')), ctx.btn(t('media.back'), { kind: 'primary', icon: 'back', onClick: function () { ctx.go('media/library'); } })) };
    var cd = L.course(), today = U.dayKey();
    var lv = learnerLevel(ctx), mixer = mixerFor(ctx, item);
    var prefs = U.store.get('mediaPrefs', { under: true, gap: false, offset: {} });
    var level = item.level === undefined ? lv.level : item.level;
    var flipped = {};                     // lines the learner tapped to see in the other language
    var clock = localClock(), yt = null, timer = null, active = -1;
    var offset = +(prefs.offset[item.id] || 0);
    var tgL = c.lang[item.target] || {}, ntL = c.lang[item.native] || {};

    // --- lines
    var list = h('ol.pg-lyrics', { 'aria-live': 'off' });
    var stat = h('p.pg-muted.is-small.pg-lyrics-stat');
    function segsEl(segs, line, i) {
      return segs.map(function (s) {
        var L2 = c.lang[s.lang] || {};
        if (s.whole && s.lang === item.target) return targetText(s.text, i);
        if (s.word) return h('button.pg-lyric-word.is-switched', { type: 'button', lang: L2.bcp47, title: s.alt, onclick: function (e) { e.stopPropagation(); gloss(e.currentTarget, s.word, s.alt); } }, s.text);
        return h('span', { lang: L2.bcp47, dir: L2.dir === 'rtl' ? 'rtl' : null }, s.text);
      });
    }
    /** A target-language line: its known words can be tapped for a gloss; gap mode hides one of them. */
    function targetText(text, i) {
      var g = mixer.glosses(text), toks = g.toks, out = [], k = 0;
      var hideAt = prefs.gap && g.spans.length ? g.spans[Math.floor(M.hash(text) * g.spans.length)] : null;
      g.spans.forEach(function (sp) {
        if (sp.i > k) out.push(h('span', toks.slice(k, sp.i).map(function (x) { return x.s; }).join('')));
        var txt = toks.slice(sp.i, sp.j + 1).map(function (x) { return x.s; }).join('');
        if (sp === hideAt) out.push(h('button.pg-lyric-gap', { type: 'button', 'aria-label': t('media.reveal'), onclick: function (e) { e.stopPropagation(); e.currentTarget.replaceWith(h('span.pg-lyric-word.is-revealed', txt)); } }, '＿'.repeat(Math.min(6, Math.max(2, Array.from(txt).length)))));
        else out.push(h('button.pg-lyric-word', { type: 'button', onclick: function (e) { e.stopPropagation(); gloss(e.currentTarget, sp.word, txt); } }, txt));
        k = sp.j + 1;
      });
      if (k < toks.length) out.push(h('span', toks.slice(k).map(function (x) { return x.s; }).join('')));
      return h('span', { lang: tgL.bcp47, dir: tgL.dir === 'rtl' ? 'rtl' : null }, out);
    }
    var pop = null;
    function gloss(anchor, w, shown) {
      if (pop) pop.remove();
      var inDeck = !!cd.cards['w:' + w.id];
      pop = h('div.pg-lyric-pop', { role: 'dialog' },
        h('strong', { lang: tgL.bcp47 }, PG.Content.disp(w.t[item.target] || shown, item.target)), w.roman[item.target] ? h('small', w.roman[item.target]) : null,
        h('span', { lang: ntL.bcp47 }, PG.Content.disp(w.t[item.native] || '', item.native)),
        h('div.pg-lyric-pop-actions', ctx.speakBtn(w.t[item.target], item.target),
          h('button.pg-btn.is-sm.is-ghost', { type: 'button', disabled: inDeck || null, onclick: function (e) {
            cd.cards['w:' + w.id] = E.newCard(today); L.touch(); e.currentTarget.disabled = true; PG.ui.toast(t('vocab.added'), 'good'); } },
            U.svg(PG.icons[inDeck ? 'check' : 'plus']), h('span', inDeck ? t('vocab.inDeck') : t('vocab.addDeck'))),
          h('button.pg-icon-btn.is-sm', { type: 'button', 'aria-label': t('edit.close'), onclick: function () { pop.remove(); pop = null; } }, U.svg(PG.icons.x))));
      anchor.closest('.pg-lyric').appendChild(pop);
    }
    function paintLines() {
      var plan = mixer.plan(item.lines, level), nT = 0;
      U.clear(list);
      item.lines.forEach(function (line, i) {
        var p = plan[i];
        if (flipped[i]) p = { mode: p.mode === 'target' ? 'native' : 'target', share: p.share };
        if (p.mode === 'target') nT++;
        var main = segsEl(mixer.render(line, p), line, i);
        var under = prefs.under && line.nt && p.mode === 'target' ? h('div.pg-lyric-under', { lang: ntL.bcp47, dir: ntL.dir === 'rtl' ? 'rtl' : null }, line.nt)
          : prefs.under && p.mode !== 'target' && line.tt ? h('div.pg-lyric-under.is-target', { lang: tgL.bcp47, dir: tgL.dir === 'rtl' ? 'rtl' : null }, targetText(line.tt, i)) : null;
        list.appendChild(h('li.pg-lyric.is-' + p.mode + (i === active ? '.is-active' : ''), { 'data-i': i, 'data-mode': p.mode, onclick: function () { seekTo(line); } },
          line.t !== null && line.t !== undefined ? h('small.pg-lyric-time', fmt(line.t)) : null,
          h('div.pg-lyric-main', main), under,
          h('button.pg-icon-btn.is-sm.pg-lyric-flip', { type: 'button', 'aria-label': t('media.flip'), title: t('media.flip'), onclick: function (e) { e.stopPropagation(); flipped[i] = !flipped[i]; paintLines(); } }, U.svg(PG.icons.translate)),
          h('button.pg-icon-btn.is-sm.pg-lyric-say', { type: 'button', 'aria-label': t('media.sayLine'), title: t('media.sayLine'), onclick: function (e) { e.stopPropagation(); PG.speech.speak(line.tt, item.target, { explicit: true }); } }, U.svg(PG.icons.sound))));
      });
      stat.textContent = t('media.mixStat', { a: nT, b: item.lines.length, lang: c.langName(item.target) });
    }

    // --- level
    var slider = h('input.pg-range.pg-media-level', { type: 'range', min: 0, max: 10, step: 1, value: level, 'aria-label': t('media.level') });
    var lvOut = h('output.pg-media-level-out');
    function lvText() { lvOut.textContent = level === 0 ? t('media.level0', { lang: c.langName(item.native) }) : level === 10 ? t('media.level10', { lang: c.langName(item.target) }) : t('media.levelN', { n: level * 10, lang: c.langName(item.target) }); }
    slider.addEventListener('input', function () {
      level = +slider.value; lvText(); paintLines(); item.level = level;
      var lib0 = library(L), k = lib0.map(function (x) { return x.id; }).indexOf(item.id); if (k >= 0) { lib0[k].level = level; saveLibrary(L, lib0); }
    });
    lvText();

    // --- sync
    function now() { return (yt && yt.getCurrentTime ? yt.getCurrentTime() : clock.now()) + offset; }
    function seekTo(line) {
      if (line.t === null || line.t === undefined) return;
      if (yt && yt.seekTo) { yt.seekTo(Math.max(0, line.t - offset), true); if (yt.playVideo) yt.playVideo(); } else { clock.seek(Math.max(0, line.t - offset)); clock.play(); }
      tick(true);
    }
    function tick(force) {
      var s = now(), k = -1;
      for (var i = 0; i < item.lines.length; i++) { var tt = item.lines[i].t; if (tt !== null && tt !== undefined && tt <= s) k = i; }
      timeEl.textContent = fmt(Math.max(0, s));
      playBtn.classList.toggle('is-on', playing());
      if (k === active && !force) return;
      var prev = U.$('.pg-lyric.is-active', list); if (prev) prev.classList.remove('is-active');
      active = k;
      var el = U.$('.pg-lyric[data-i="' + k + '"]', list);
      if (el) { el.classList.add('is-active'); if (autoScroll.checked) el.scrollIntoView({ block: 'center', behavior: U.reducedMotion() ? 'auto' : 'smooth' }); }
    }
    function playing() { return yt && yt.getPlayerState ? yt.getPlayerState() === 1 : clock.playing(); }
    var timeEl = h('span.pg-media-time', '0:00');
    var playBtn = ctx.btn(t('media.playPause'), { kind: 'primary', icon: 'play', cls: 'pg-media-play', onClick: function () {
      if (yt && yt.getPlayerState) { if (playing()) yt.pauseVideo(); else yt.playVideo(); } else if (clock.playing()) clock.pause(); else clock.play();
      setTimeout(function () { tick(true); }, 60);
    } });
    function nudge(d) { offset = Math.round((offset + d) * 10) / 10; prefs.offset[item.id] = offset; U.store.set('mediaPrefs', prefs); offEl.textContent = t('media.offset', { s: (offset > 0 ? '+' : '') + offset.toFixed(1) }); tick(true); }
    var offEl = h('small.pg-muted', t('media.offset', { s: (offset > 0 ? '+' : '') + offset.toFixed(1) }));
    var autoScroll = h('input', { type: 'checkbox', checked: true });
    var underBox = h('input', { type: 'checkbox', checked: prefs.under || null });
    var gapBox = h('input', { type: 'checkbox', checked: prefs.gap || null });
    underBox.addEventListener('change', function () { prefs.under = underBox.checked; U.store.set('mediaPrefs', prefs); paintLines(); });
    gapBox.addEventListener('change', function () { prefs.gap = gapBox.checked; U.store.set('mediaPrefs', prefs); paintLines(); });

    // --- video
    var stage = h('div.pg-media-stage');
    if (item.yt && location.protocol !== 'file:') {
      var holder = h('div.pg-media-yt-frame', h('div', { id: 'pg-yt-' + item.yt.replace(/[^A-Za-z0-9_-]/g, '') }));
      stage.appendChild(holder);
      loadYT().then(function (YT) {
        if (!document.body.contains(holder)) return;
        yt = new YT.Player(holder.firstChild, { videoId: item.yt, width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: location.origin },
          events: { onStateChange: function () { tick(true); }, onError: function () { fallback(t('media.ytError')); } } });
      }, function (e) { fallback(e.message); });
    } else if (item.yt) fallback(t('media.ytFile'));
    else stage.appendChild(h('div.pg-media-clock', U.svg(PG.icons[item.kind === 'song' ? 'music' : 'film']), h('p', t(item.kind === 'song' ? 'media.clockSong' : 'media.clockFilm'))));
    function fallback(why) {
      yt = null; U.clear(stage);
      stage.appendChild(h('div.pg-media-clock', U.svg(PG.icons.music), h('p', why),
        h('a.pg-btn.is-ghost', { href: 'https://www.youtube.com/watch?v=' + item.yt, target: '_blank', rel: 'noopener' }, U.svg(PG.icons.play), h('span', t('media.openYt')))));
    }
    timer = setInterval(tick, 200);

    var level0 = lv.level;
    var page = h('div.pg-page.pg-media-player',
      h('header.pg-page-head',
        h('a.pg-eyebrow', { href: '#/media/library' }, U.svg(PG.icons.back), t('media.back')),
        h('h1.pg-h1', { dir: 'auto' }, item.title), item.artist || item.year ? h('p.pg-lede', { dir: 'auto' }, [item.artist, item.year].filter(Boolean).join(' · ')) : null,
        item.mt ? h('p.pg-media-note', U.svg(PG.icons.info), h('span', t('media.mtNote'))) : null),
      h('div.pg-media-grid',
        h('div.pg-media-side',
          stage,
          h('div.pg-media-controls', playBtn, timeEl,
            h('button.pg-btn.is-sm.is-ghost', { type: 'button', onclick: function () { nudge(-0.5); }, title: t('media.earlier') }, '−0.5 s'),
            h('button.pg-btn.is-sm.is-ghost', { type: 'button', onclick: function () { nudge(0.5); }, title: t('media.later') }, '+0.5 s'), offEl),
          h('div.pg-card.pg-media-mix',
            h('label', h('strong', t('media.level')), h('small.pg-muted', ' ' + t('media.suggested', { n: level0, band: lv.band }))),
            h('div.pg-media-level-row', h('span.pg-chip.is-mini', ntL.tile || item.native), slider, h('span.pg-chip.is-mini', tgL.tile || item.target)),
            lvOut,
            h('div.pg-media-level-steps', ctx.btn(t('media.stepDown'), { kind: 'ghost', size: 'sm', icon: 'minus', onClick: function () { slider.value = Math.max(0, level - 1); slider.dispatchEvent(new Event('input')); } }),
              ctx.btn(t('media.stepUp'), { kind: 'ghost', size: 'sm', icon: 'plus', onClick: function () { slider.value = Math.min(10, level + 1); slider.dispatchEvent(new Event('input')); } }),
              ctx.btn(t('media.mine'), { kind: 'ghost', size: 'sm', icon: 'target', onClick: function () { slider.value = level0; slider.dispatchEvent(new Event('input')); } })),
            h('label.pg-media-check', underBox, h('span', t('media.under'))),
            h('label.pg-media-check', gapBox, h('span', t('media.gap'))),
            h('label.pg-media-check', autoScroll, h('span', t('media.follow'))),
            h('p.pg-muted.is-small', t('media.howMix')))),
        h('div.pg-media-text', stat, list)));
    paintLines();
    return { el: page, destroy: function () { clearInterval(timer); if (yt && yt.destroy) try { yt.destroy(); } catch (e) { /* gone */ } } };
  };
  PG.mediaLib = { library: library, addItem: addItem, samples: samples, learnerLevel: learnerLevel };
})();
