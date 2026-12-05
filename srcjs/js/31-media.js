/* ==========================================================================
   31-media.js: songs and films (no DOM; loaded as is by the Node tests).
     parseLRC / parseSRT / fromPlain   lyrics and subtitles -> timed lines
     align(target, native)             the two languages side by side (by time, else by line)
     ytId / imdbId                     ids from pasted links
     Mixer                             the bilingual reading: each line in the learner's language, in the
                                       language learned, or woven (known words switched into the other
                                       language). The level (0-10, from the learner's level or the
                                       slider) decides how much: the easiest lines switch first.
     sources                           LRCLIB (lyrics), MyMemory (line translation), Wikidata (films and
                                       their IMDb ids), OpenSubtitles (subtitles), noembed (YouTube titles).
                                       Requests go through a fetcher: the browser's fetch in the offline
                                       page and the PWA, the R server in the Shiny app (keys stay there).
   ========================================================================== */
(function (root, factory) {
  var M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.PG.media = M;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------ parsing
  /** '01:02:03,456', '02:03.45', '1:02' -> seconds */
  function parseTime(s) {
    var m = String(s).trim().replace(',', '.').split(':').map(Number);
    if (m.some(isNaN)) return NaN;
    return m.length === 3 ? m[0] * 3600 + m[1] * 60 + m[2] : m.length === 2 ? m[0] * 60 + m[1] : m[0];
  }
  function cleanCue(t) {
    return String(t || '').replace(/\{\\[^}]*\}/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  }
  /** LRC lyrics: '[mm:ss.xx] text' (several stamps per line allowed), tags like [ar:...] kept as meta. */
  function parseLRC(text) {
    var lines = [], meta = {}, any = false;
    String(text || '').replace(/\r/g, '').split('\n').forEach(function (raw) {
      var tag = raw.match(/^\s*\[(ar|ti|al|by|offset|length):([^\]]*)\]\s*$/i);
      if (tag) { meta[tag[1].toLowerCase()] = tag[2].trim(); return; }
      var stamps = [], rest = raw, m;
      while ((m = rest.match(/^\s*\[(\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?)\]/))) { stamps.push(parseTime(m[1].replace(/:(\d{1,3})$/, '.$1'))); rest = rest.slice(m[0].length); }
      var txt = cleanCue(rest.replace(/<\d{1,3}:\d{1,2}(?:\.\d{1,3})?>/g, ''));     // word-level stamps of enhanced LRC
      if (stamps.length) { any = true; stamps.forEach(function (t) { lines.push({ t: t, text: txt }); }); }
      else if (txt) lines.push({ t: null, text: txt });
    });
    var off = +meta.offset || 0;
    if (any) {
      lines = lines.filter(function (l) { return l.t !== null; });
      lines.forEach(function (l) { l.t = Math.max(0, l.t + off / 1000); });
      lines.sort(function (a, b) { return a.t - b.t; });
    }
    lines = lines.filter(function (l) { return l.text; });
    lines.forEach(function (l, i) { l.end = lines[i + 1] && lines[i + 1].t !== null ? lines[i + 1].t : (l.t === null ? null : l.t + 4); });
    return { lines: lines, synced: any, meta: meta };
  }
  /** SRT or WebVTT subtitles -> [{t, end, text}] */
  function parseSRT(text) {
    var out = [];
    String(text || '').replace(/\r/g, '').replace(/^\ufeff/, '').split(/\n{2,}/).forEach(function (block) {
      var ls = block.split('\n').filter(function (l) { return l.trim() !== ''; });
      var k = ls.findIndex(function (l) { return /-->/.test(l); });
      if (k < 0) return;
      var m = ls[k].match(/([\d:.,]+)\s*-->\s*([\d:.,]+)/);
      if (!m) return;
      var txt = cleanCue(ls.slice(k + 1).join('\n'));
      if (txt) out.push({ t: parseTime(m[1]), end: parseTime(m[2]), text: txt });
    });
    return out.filter(function (c) { return !isNaN(c.t); }).sort(function (a, b) { return a.t - b.t; });
  }
  /** Plain lyrics without times: spread over the duration by length (or ~3.5 s a line). */
  function fromPlain(text, duration) {
    var ls = String(text || '').replace(/\r/g, '').split('\n').map(cleanCue).filter(Boolean);
    if (!ls.length) return [];
    var w = ls.map(function (l) { return 4 + l.length; }), tot = w.reduce(function (a, b) { return a + b; }, 0);
    var span = duration > 0 ? duration * 0.92 : ls.length * 3.5, t = duration > 0 ? duration * 0.04 : 0;
    return ls.map(function (l, i) { var d = span * w[i] / tot, c = { t: +t.toFixed(2), end: +(t + d).toFixed(2), text: l }; t += d; return c; });
  }
  /** Pair each target line with the native text: by time overlap when both are timed, else line by line. */
  function align(target, native) {
    native = native || [];
    var timed = target.length && native.length && target.every(function (c) { return c.t !== null && c.t !== undefined; }) &&
      native.every(function (c) { return c.t !== null && c.t !== undefined; }) && native.length !== target.length;
    return target.map(function (c, i) {
      var nt = '';
      if (timed) {
        var a = c.t, b = c.end || (c.t + 3), best = [];
        native.forEach(function (n) {
          var ov = Math.min(b, n.end || n.t + 3) - Math.max(a, n.t);
          if (ov > 0.25 * Math.min(b - a, (n.end || n.t + 3) - n.t)) best.push(n.text);
        });
        if (!best.length) {      // nothing overlaps: the nearest cue within 1.5 s
          var near = native.reduce(function (p, n) { var d = Math.abs(n.t - a); return !p || d < p.d ? { d: d, n: n } : p; }, null);
          if (near && near.d < 1.5) best.push(near.n.text);
        }
        nt = best.join('\n');
      } else nt = native[i] ? native[i].text : '';
      return { t: c.t, end: c.end, tt: c.text, nt: nt };
    });
  }

  // ---------------------------------------------------------------- links
  function ytId(s) {
    s = String(s || '').trim();
    var m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{11}$/.test(s) ? s : '';
  }
  function imdbId(s) { var m = String(s || '').match(/\btt\d{5,10}\b/); return m ? m[0] : ''; }
  /** 'Artist - Title (Official Video) [HD]' -> {artist, title} */
  function splitTitle(s) {
    s = String(s || '').replace(/[([【][^)\]】]*(official|video|audio|lyric|letra|clipe|music|hd|4k|mv|live|remaster)[^)\]】]*[)\]】]/ig, '').replace(/\s+/g, ' ').trim();
    var m = s.split(/\s+[-–—|]\s+/);
    return m.length >= 2 ? { artist: m[0].trim(), title: m.slice(1).join(' - ').trim() } : { artist: '', title: s };
  }

  // ------------------------------------------------------------ the mixer
  var SPACELESS = { zh: 1, ja: 1, th: 1 };
  function foldOf(s) { return String(s || '').toLowerCase().normalize('NFC'); }
  /** Tokens of a line: words and the text between them (spaces, punctuation); Chinese: one per character. */
  function tokenize(text, lang) {
    var out = [], re = SPACELESS[lang] ? /([\u3400-\u9fff])|([^\u3400-\u9fff]+)/g : /([\p{L}\p{M}\p{N}'’-]+)|([^\p{L}\p{M}\p{N}'’-]+)/gu, m;
    while ((m = re.exec(String(text || '')))) out.push({ s: m[0], w: !!m[1] });
    return out;
  }
  /** The lexicon of a language as a phrase index: folded form -> word (main form, alternatives). */
  function lexIndex(words, lang) {
    var map = {}, maxLen = 1;
    words.forEach(function (w) {
      var forms = [w.t[lang]].concat(w.alt[lang] || []).filter(Boolean);
      forms.forEach(function (f) {
        var toks = tokenize(f, lang).filter(function (x) { return x.w; }).map(function (x) { return foldOf(x.s); });
        if (!toks.length || toks.length > 4) return;
        var k = toks.join(' ');
        if (!map[k] || (map[k].pos === 'phrase' && w.pos !== 'phrase')) map[k] = w;
        maxLen = Math.max(maxLen, toks.length);
      });
    });
    return { map: map, maxLen: maxLen, lang: lang };
  }
  /** Word spans of a line: [{i, j, word}] for the longest lexicon matches (i..j token indexes). */
  function spans(toks, idx) {
    var words = [], at = [];
    toks.forEach(function (t, i) { if (t.w) { words.push(foldOf(t.s)); at.push(i); } });
    var out = [];
    for (var k = 0; k < words.length;) {
      var hit = null;
      for (var n = Math.min(idx.maxLen, words.length - k); n >= 1; n--) {
        var w = idx.map[words.slice(k, k + n).join(' ')];
        if (w) { hit = { i: at[k], j: at[k + n - 1], word: w }; k += n; break; }
      }
      if (hit) out.push(hit); else k++;
    }
    return out;
  }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h / 4294967296; }

  /**
   * Mixer(opts): opts.words (the course's words), target, native, known (word id -> true), easy (word id -> true:
   * words low enough to weave in even when not yet studied).
   */
  function Mixer(o) {
    this.o = o;
    this.tIdx = lexIndex(o.words, o.target);
    this.nIdx = lexIndex(o.words, o.native);
  }
  /** How easy a target line is for this learner (0-1): the share of its words the learner knows, a little less for long lines. */
  Mixer.prototype.ease = function (line) {
    var toks = tokenize(line.tt, this.o.target), sp = spans(toks, this.tIdx), known = this.o.known || {};
    var n = toks.filter(function (t) { return t.w; }).length || 1, k = 0;
    sp.forEach(function (s) { if (known[s.word.id]) k += (s.j - s.i) / 2 + 1; else if ((this.o.easy || {})[s.word.id]) k += 0.5; }, this);
    return Math.max(0, Math.min(1, k / n) - Math.min(0.25, n / 200));
  };
  /**
   * The plan for a level (0-10): per line {mode: 'native' | 'target' | 'weave', share}.
   * 0: everything in the learner's language; 10: everything in the language learned. In between, round(level/10)
   * of the lines (the easiest first) are shown in the language learned and the others are woven, with
   * level/10 of their known words switched.
   */
  Mixer.prototype.plan = function (lines, level) {
    level = Math.max(0, Math.min(10, +level || 0));
    var self = this, N = lines.length;
    var order = lines.map(function (l, i) { return { i: i, e: l.tt ? self.ease(l) : -1, h: hash(l.tt) }; })
      .sort(function (a, b) { return b.e - a.e || a.h - b.h; });
    var nTarget = Math.round(N * level / 10), mode = new Array(N);
    order.forEach(function (x, k) { mode[x.i] = k < nTarget ? 'target' : 'weave'; });
    return lines.map(function (l, i) {
      var m = !l.nt ? 'target' : level === 0 ? 'native' : mode[i];
      return { mode: m, share: level / 10 };
    });
  };
  /** A line as segments [{text, lang, word, alt}] for a mode: woven lines switch known native words into the target language. */
  Mixer.prototype.render = function (line, p) {
    var o = this.o;
    if (p.mode === 'target') return [{ text: line.tt, lang: o.target, whole: true }];
    if (p.mode === 'native' || !p.share) return [{ text: line.nt, lang: o.native, whole: true }];
    var toks = tokenize(line.nt, o.native), sp = spans(toks, this.nIdx), out = [], last = 0, known = o.known || {}, easy = o.easy || {};
    var sw = sp.filter(function (s) { return (known[s.word.id] || easy[s.word.id]) && s.word.t[o.target] && (!s.word.langs.length || s.word.langs.indexOf(o.target) >= 0); });
    sw.forEach(function (s) {
      if (hash(line.nt + '|' + s.word.id) >= p.share) return;
      if (s.i > last) out.push({ text: toks.slice(last, s.i).map(function (t) { return t.s; }).join(''), lang: o.native });
      out.push({ text: String(s.word.t[o.target]).replace(/^[¡¿]+|[.!?。！？؟…]+$/g, ''), lang: o.target, word: s.word, alt: toks.slice(s.i, s.j + 1).map(function (t) { return t.s; }).join('') });
      last = s.j + 1;
    });
    if (last < toks.length) out.push({ text: toks.slice(last).map(function (t) { return t.s; }).join(''), lang: o.native });
    return out;
  };
  /** The lexicon word at a place of a target line (for the gloss): the span containing token k. */
  Mixer.prototype.glosses = function (text) {
    var toks = tokenize(text, this.o.target), sp = spans(toks, this.tIdx);
    return { toks: toks, spans: sp };
  };
  /** A learner's level 0-10 from a CEFR-like band: nothing yet 1, A1 2, A2 4, B1 6, B2 8. */
  function levelFor(band) { return { Starter: 1, A1: 2, A2: 4, B1: 6, B2: 8 }[band] || 2; }

  // -------------------------------------------------------------- sources
  /** fetcher(url, {method, headers, body}) -> Promise<{status, text}> (see PG.transport: fetch). */
  function json(fetcher, url, opts) {
    return fetcher(url, opts || {}).then(function (r) {
      if (r.status >= 400) { var e = new Error('HTTP ' + r.status); e.status = r.status; e.body = r.text; throw e; }
      return JSON.parse(r.text);
    });
  }
  var UA = 'PolyglotR';
  var sources = {
    /** LRCLIB: lyrics, often synced (LRC). q: free text, or {artist, title}. */
    lrclib: function (fetcher, q) {
      var u = 'https://lrclib.net/api/search?' + (typeof q === 'string' ? 'q=' + encodeURIComponent(q)
        : 'track_name=' + encodeURIComponent(q.title || '') + (q.artist ? '&artist_name=' + encodeURIComponent(q.artist) : ''));
      return json(fetcher, u, { headers: { 'Lrclib-Client': UA } }).then(function (rows) {
        return [].concat(rows || []).filter(function (r) { return r && !r.instrumental && (r.syncedLyrics || r.plainLyrics); }).map(function (r) {
          return { id: r.id, title: r.trackName || r.name, artist: r.artistName, album: r.albumName, duration: +r.duration || 0,
            synced: !!r.syncedLyrics, lyrics: r.syncedLyrics || r.plainLyrics };
        }).sort(function (a, b) { return (b.synced ? 1 : 0) - (a.synced ? 1 : 0); });
      });
    },
    /** MyMemory: machine translation of lines (repeated lines once), a few requests at a time. */
    translate: function (fetcher, lines, from, to, opts) {
      opts = opts || {};
      var uniq = [], seen = {};
      lines.forEach(function (l) { if (l && !seen[l]) { seen[l] = 1; uniq.push(l); } });
      var out = {}, i = 0, fails = 0;
      function one(l) {
        var u = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(l.slice(0, 480)) + '&langpair=' + encodeURIComponent(from + '|' + to) + (opts.email ? '&de=' + encodeURIComponent(opts.email) : '');
        return json(fetcher, u).then(function (r) {
          var t = r && r.responseData && r.responseData.translatedText;
          if (r && +r.responseStatus >= 400) throw new Error(String(r.responseDetails || t || 'MyMemory error'));
          out[l] = t ? cleanCue(t) : '';
          if (opts.progress) opts.progress(Object.keys(out).length, uniq.length);
        }, function (e) { fails++; out[l] = ''; if (fails > 3 && !Object.keys(out).some(function (k) { return out[k]; })) throw e; });
      }
      function worker() { if (i >= uniq.length) return Promise.resolve(); var l = uniq[i++]; return one(l).then(worker); }
      return Promise.all([worker(), worker(), worker()]).then(function () { return lines.map(function (l) { return l ? out[l] || '' : ''; }); });
    },
    /** Wikidata: films and series by title -> [{qid, label, desc, imdb, year}] (only items with an IMDb id). */
    films: function (fetcher, q, lang) {
      var W = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
      return json(fetcher, W + 'action=wbsearchentities&type=item&limit=15&language=' + encodeURIComponent(lang || 'en') + '&uselang=' + encodeURIComponent(lang || 'en') + '&search=' + encodeURIComponent(q))
        .then(function (r) {
          var hits = (r.search || []).slice(0, 15);
          if (!hits.length) return [];
          return json(fetcher, W + 'action=wbgetentities&props=claims&ids=' + hits.map(function (x) { return x.id; }).join('|')).then(function (d) {
            return hits.map(function (x) {
              var e = (d.entities || {})[x.id] || {}, cl = e.claims || {};
              var v = function (p) { var c = cl[p] && cl[p][0] && cl[p][0].mainsnak && cl[p][0].mainsnak.datavalue; return c ? c.value : null; };
              var imdb = v('P345'), date = v('P577');
              return { qid: x.id, label: x.label || x.id, desc: x.description || '', imdb: typeof imdb === 'string' && /^tt\d+$/.test(imdb) ? imdb : '',
                year: date && date.time ? date.time.slice(1, 5) : '' };
            }).filter(function (x) { return x.imdb; });
          });
        });
    },
    /** OpenSubtitles (REST API, needs a free API key): subtitles of a film in some languages. */
    subtitles: function (fetcher, imdb, langs, key) {
      var u = 'https://api.opensubtitles.com/api/v1/subtitles?imdb_id=' + String(imdb).replace(/^tt0*/, '') + '&languages=' + langs.join(',') + '&order_by=download_count';
      return json(fetcher, u, { headers: osHeaders(key) }).then(function (r) {
        return [].concat(r.data || []).map(function (d) {
          var a = d.attributes || {}, f = (a.files || [])[0] || {};
          return { fileId: f.file_id, name: f.file_name || a.release || '', lang: String(a.language || '').toLowerCase(), downloads: +a.download_count || 0,
            title: a.feature_details ? a.feature_details.movie_name || a.feature_details.title : '' };
        }).filter(function (x) { return x.fileId; });
      });
    },
    subtitleFile: function (fetcher, fileId, key, token) {
      var hd = osHeaders(key); hd['Content-Type'] = 'application/json'; if (token) hd.Authorization = 'Bearer ' + token;
      return json(fetcher, 'https://api.opensubtitles.com/api/v1/download', { method: 'POST', headers: hd, body: JSON.stringify({ file_id: fileId, sub_format: 'srt' }) })
        .then(function (r) {
          if (!r.link) throw new Error(r.message || 'OpenSubtitles gave no download link');
          return fetcher(r.link, {}).then(function (x) { if (x.status >= 400) throw new Error('HTTP ' + x.status); return x.text; });
        });
    },
    /** The title of a YouTube video (noembed: oEmbed with CORS). */
    youtubeTitle: function (fetcher, id) {
      return json(fetcher, 'https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)).then(function (r) {
        return { title: r.title || '', author: r.author_name || '' };
      });
    }
  };
  function osHeaders(key) { var h = { 'X-User-Agent': UA + ' v1', Accept: 'application/json' }; if (key) h['Api-Key'] = key; return h; }
  /** Language codes of OpenSubtitles from a language id (and its BCP 47 tag). */
  function osLang(id, bcp) { return id === 'pt' ? (String(bcp).toLowerCase() === 'pt-pt' ? 'pt-pt' : 'pt-br') : id === 'zh' ? 'zh-cn' : id; }

  return { parseTime: parseTime, parseLRC: parseLRC, parseSRT: parseSRT, fromPlain: fromPlain, align: align, cleanCue: cleanCue,
    ytId: ytId, imdbId: imdbId, splitTitle: splitTitle, tokenize: tokenize, lexIndex: lexIndex, spans: spans, Mixer: Mixer, levelFor: levelFor,
    sources: sources, osLang: osLang, hash: hash };
});
