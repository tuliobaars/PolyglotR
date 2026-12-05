/* ==========================================================================
   45-speech.js: listening and speaking with the browser's own speech engines.
     speak(text, lang, opts)   text-to-speech with the best installed voice for the language
                               opts: {explicit} the learner pressed a speaker button (plays even when muted),
                                     {slow} the turtle button, {rate} an exact rate
     speakSyllables(text, lang) one syllable at a time (Chinese tone drills)
     listen(lang)              speech recognition (Chrome/Edge/Safari; Chrome needs a network)
     record()                  record yourself and play it back (works offline)
     muted / speed             the nav mute button silences automatic speech and sound effects;
                               speed (1, 0.75, 0.5) is kept per language (Chinese starts slower)
   Everything degrades gracefully: without a voice for a language, audio-only
   exercises are left out; without recognition, speaking falls back to
   "record, listen and compare".
   ========================================================================== */
PG.speech = (function () {
  'use strict';
  var synth = window.speechSynthesis || null, voices = [], loaded = false, waiters = [];
  var BCP = { en: 'en-US', pt: 'pt-BR', zh: 'zh-CN', es: 'es-ES', fr: 'fr-FR', hi: 'hi-IN', ar: 'ar-SA', de: 'de-DE', ru: 'ru-RU', he: 'he-IL' };
  var SPEEDS = [1, 0.75, 0.5];
  var DEFAULT_SPEED = { zh: 0.75 };        // tones are easier to hear a little slower
  var prefs = {};          // lang -> voiceURI chosen in settings
  var speeds = {};         // lang -> 1 | 0.75 | 0.5
  var listeners = [];
  var gen = 0;             // bumped by stop(): cancels syllable-by-syllable playback

  function loadVoices() {
    if (!synth) { loaded = true; return; }
    var v = synth.getVoices();
    if (v && v.length) { voices = v; loaded = true; waiters.splice(0).forEach(function (f) { f(); }); }
  }
  if (synth) {
    loadVoices();
    if (synth.addEventListener) synth.addEventListener('voiceschanged', loadVoices);
    else synth.onvoiceschanged = loadVoices;
  }
  /** Resolves when the voice list is known (or after a short wait: some browsers never announce it). */
  function ready() {
    return new Promise(function (res) {
      if (loaded || !synth) return res();
      waiters.push(res);
      setTimeout(function () { loadVoices(); loaded = true; res(); }, 1200);
    });
  }
  function code(lang) { return (PG.app && PG.app.state.content && PG.app.state.content.lang[lang] && PG.app.state.content.lang[lang].bcp47) || BCP[lang] || lang; }
  function norm(l) { return String(l || '').toLowerCase().replace('_', '-'); }
  /**
   * Voice quality score (higher is better): the exact regional variant, then the natural / neural /
   * premium / enhanced voices that modern systems ship, then well-known good voices, then offline ones.
   * Novelty and whisper voices are pushed down.
   */
  function voiceScore(v, bcp) {
    var name = String(v.name || ''), s = 0;
    if (norm(v.lang) === bcp) s += 8;
    if (/natural|neural|premium|wavenet|studio|journey/i.test(name)) s += 8;
    else if (/enhanced|online|siri/i.test(name)) s += 6;
    if (/^google|microsoft .*(online)|siri/i.test(name)) s += 3;
    if (/espeak|mbrola|festival|pico|flite|\bdesktop\b/i.test(name)) s -= 6;
    if (/xiaoxiao|yunxi|tingting|meijia|lili|yaoyao|huihui|francisca|luciana|thiago|ava|samantha|jenny|aria|guy/i.test(name)) s += 2;
    if (v.localService) s += 1;
    if (/compact|whisper|novelty|bad news|bells|boing|bubbles|cellos|jester|organ|trinoids|zarvox|albert|fred|junior|ralph|kathy|superstar|wobble/i.test(name)) s -= 12;
    return s;
  }
  function voicesFor(lang) {
    var bcp = norm(code(lang)), base = bcp.split('-')[0];
    var list = voices.filter(function (v) { return norm(v.lang).split('-')[0] === base; });
    if (base === 'zh') list = list.filter(function (v) { return !/hk|yue|tw|canton/i.test(v.lang + v.name) || list.length === 1; });
    return list.map(function (v, i) { return { v: v, s: voiceScore(v, bcp), i: i }; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return x.v; });
  }
  function voiceFor(lang) {
    var list = voicesFor(lang);
    if (prefs[lang]) { var v = list.filter(function (x) { return x.voiceURI === prefs[lang]; })[0]; if (v) return v; }
    return list[0] || null;
  }
  /** How natural a device voice is likely to sound: natural (neural) | enhanced | standard | basic. */
  function voiceTier(v) {
    if (!v) return 'none';
    var n = String(v.name || '');
    if (/natural|neural|premium|wavenet|studio|journey/i.test(n)) return 'natural';
    if (/enhanced|siri|online|^google/i.test(n)) return 'enhanced';
    if (/espeak|mbrola|festival|pico|flite|compact/i.test(n)) return 'basic';
    return 'standard';
  }
  function canSpeak(lang) { return natural.has(lang) || (!!synth && !!voiceFor(lang)); }

  // ------------------------------------------------- natural voice service
  /**
   * A neural voice from a speech service (any OpenAI-compatible /v1/audio/speech endpoint, e.g. Kokoro-FastAPI
   * or dev/tts_server.py): set in Settings (URL, key, on) or provided by the Shiny server (POLYGLOTR_TTS_URL).
   * Audio is cached; a failure falls back to the device voice for a minute.
   */
  var natural = (function () {
    var cache = {}, order = [], failedAt = 0, audio = null;
    function conf() { return PG.util.store.get('naturalVoice', { on: false, url: '', key: '', voices: {} }); }
    function server() { var T = PG.app && PG.app.state.transport; return T && T.mode === 'shiny' && T.features && [].concat(T.features.tts || []); }
    var DEFAULT = { en: 'af_heart', pt: 'pf_dora', es: 'ef_dora', fr: 'ff_siwis', hi: 'hf_alpha', zh: 'zf_xiaoxiao' };
    function has(lang) {
      if (Date.now() - failedAt < 60000) return false;
      var c = conf(), sv = server();
      if (c.off) return false;
      if (sv && sv.length) return sv.indexOf(lang) >= 0;
      return !!(c.on && c.url && ((c.voices || {})[lang] || DEFAULT[lang]));
    }
    function fetchAudio(text, lang, speed) {
      var k = lang + '|' + speed + '|' + text;
      if (cache[k]) return Promise.resolve(cache[k]);
      var T = PG.app && PG.app.state.transport, sv = server(), p;
      if (sv && sv.length) p = T.tts(text, lang, speed).then(function (r) { return 'data:' + (r.mime || 'audio/mpeg') + ';base64,' + r.b64; });
      else {
        var c = conf(), hd = { 'Content-Type': 'application/json' };
        if (c.key) hd.Authorization = 'Bearer ' + c.key;
        p = window.fetch(String(c.url).replace(/\/+$/, '') + '/audio/speech', { method: 'POST', headers: hd,
          body: JSON.stringify({ model: c.model || 'kokoro', input: text, voice: (c.voices || {})[lang] || DEFAULT[lang], response_format: 'mp3', speed: speed, lang_code: lang }) })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function (b) { return URL.createObjectURL(b); });
      }
      return p.then(function (url) { cache[k] = url; order.push(k); if (order.length > 200) { var o = order.shift(); if (/^blob:/.test(cache[o])) URL.revokeObjectURL(cache[o]); delete cache[o]; } return url; });
    }
    function play(text, lang, speed) {
      return fetchAudio(text, lang, speed).then(function (url) {
        return new Promise(function (res) {
          stopAudio();
          audio = new Audio(url); var a = audio, done = false, fin = function (ok) { if (!done) { done = true; if (audio === a) audio = null; res(ok); } };
          a.onended = function () { fin(true); }; a.onerror = function () { fin(false); };
          a.play().catch(function () { fin(false); });
        });
      }, function (e) { failedAt = Date.now(); throw e; });
    }
    function stopAudio() { if (audio) { try { audio.pause(); } catch (e) { /* gone */ } audio = null; } }
    function test(c) {
      var hd = { 'Content-Type': 'application/json' }; if (c.key) hd.Authorization = 'Bearer ' + c.key;
      return window.fetch(String(c.url).replace(/\/+$/, '') + '/audio/speech', { method: 'POST', headers: hd,
        body: JSON.stringify({ model: c.model || 'kokoro', input: 'Hello!', voice: (c.voices || {}).en || DEFAULT.en, response_format: 'mp3', lang_code: 'en' }) })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function (b) { return b.size; });
    }
    return { has: has, play: play, stop: stopAudio, conf: conf, server: server, test: test, DEFAULT: DEFAULT, reset: function () { failedAt = 0; } };
  })();

  /** Text as it should be read: no gaps or alternatives, a full stop after a lone word so voices end it naturally. */
  function speakable(text, lang) {
    var s = String(text || '').replace(/_{2,}/g, lang === 'zh' ? '，' : ', ').replace(/\s*\|\s*/g, lang === 'zh' ? '，' : ', ').replace(/\s+/g, ' ').trim();
    if (s && !/[.!?。！？…:;؟]$/.test(s) && s.split(' ').length <= 4) s += lang === 'zh' ? '。' : lang === 'ar' ? '.' : lang === 'hi' ? '।' : '.';
    return s;
  }
  /** Long text in sentences (some engines stop after about 15 seconds of one utterance). */
  function chunks(s) {
    if (s.length <= 180) return [s];
    var parts = s.match(/[^.!?。！？؟।]+[.!?。！？؟।]*\s*/g) || [s], out = [], cur = '';
    parts.forEach(function (p) { if ((cur + p).length > 180 && cur) { out.push(cur.trim()); cur = p; } else cur += p; });
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  // ------------------------------------------------------------ mute and speed
  function isMuted() { return !!PG.util.store.get('muted', false); }
  function setMuted(v) {
    PG.util.store.set('muted', !!v);
    if (v) stop();
    listeners.forEach(function (f) { f('muted', !!v); });
    return !!v;
  }
  function speedFor(lang) { var v = +speeds[lang]; return SPEEDS.indexOf(v) >= 0 ? v : (DEFAULT_SPEED[lang] || 1); }
  function setSpeed(lang, v) { speeds[lang] = +v; listeners.forEach(function (f) { f('speed', { lang: lang, speed: +v }); }); return +v; }
  function nextSpeed(lang) { var i = SPEEDS.indexOf(speedFor(lang)); return setSpeed(lang, SPEEDS[(i + 1) % SPEEDS.length]); }
  function on(f) { listeners.push(f); }
  function rateFor(lang, opts) {
    var r = opts.rate ? +opts.rate : speedFor(lang);
    return opts.slow ? Math.max(0.4, Math.round(r * 0.7 * 100) / 100) : r;
  }

  var current = null;
  function speak(text, lang, opts) {
    opts = opts || {};
    if (!text) return Promise.resolve(false);
    // muted: only what the learner explicitly asked to hear is spoken
    if (isMuted() && !opts.explicit) return Promise.resolve(false);
    var clean = opts.raw ? String(text) : speakable(text, lang);      // raw: syllable drills say just the syllable
    if (natural.has(lang) && !opts.device) {
      if (!opts.queue) { natural.stop(); if (synth) try { synth.cancel(); } catch (e) { /* ignore */ } }
      return natural.play(clean, lang, rateFor(lang, opts)).catch(function () { return speakDevice(clean, lang, opts); });
    }
    var parts = chunks(clean);
    if (parts.length === 1) return speakDevice(clean, lang, opts);
    var my = ++gen;
    return parts.reduce(function (p, part, i) { return p.then(function (ok) { return my !== gen ? false : speakDevice(part, lang, Object.assign({}, opts, { queue: i > 0 })); }); }, Promise.resolve(true));
  }
  function speakDevice(text, lang, opts) {
    return new Promise(function (res) {
      if (!synth || !text) return res(false);
      if (!opts.queue) try { synth.cancel(); } catch (e) { /* ignore */ }
      var u = new SpeechSynthesisUtterance(String(text));
      var v = voiceFor(lang);
      u.lang = v ? v.lang : code(lang);
      if (v) u.voice = v;
      u.rate = rateFor(lang, opts);
      if (opts.pitch) u.pitch = opts.pitch;
      var done = false, finish = function (ok) { if (!done) { done = true; current = null; res(ok); } };
      u.onend = function () { finish(true); }; u.onerror = function () { finish(false); };
      current = u;
      synth.speak(u);
      setTimeout(function () { finish(true); }, (2000 + String(text).length * 250) / Math.min(1, u.rate));
    });
  }
  /** Chinese: the syllables (characters) of a word one at a time, with a pause, so each tone can be heard. */
  function syllables(text, lang) {
    var s = String(text || '');
    if (lang === 'zh') return Array.from(s).filter(function (ch) { return /[\u3400-\u9fff]/.test(ch); });
    return s.split(/[\s\-\u00b7]+/).filter(Boolean);
  }
  function speakSyllables(text, lang, opts) {
    opts = opts || {};
    var parts = syllables(text, lang), my = ++gen, i = 0;
    return new Promise(function (res) {
      (function next() {
        if (my !== gen || i >= parts.length) return res(i >= parts.length);
        speak(parts[i++], lang, Object.assign({}, opts, { queue: i > 1, raw: true })).then(function (ok) {
          if (!ok && isMuted() && !opts.explicit) return res(false);
          setTimeout(next, opts.gap || 380);
        });
      })();
    });
  }
  function stop() { gen++; natural.stop(); if (synth) try { synth.cancel(); } catch (e) { /* ignore */ } }
  // ------------------------------------------------------------ recognition
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  function canListen() { return !!SR; }
  /** Resolves {text, alternatives} or rejects with an Error whose .code is the recognition error. */
  function listen(lang, opts) {
    opts = opts || {};
    return new Promise(function (res, rej) {
      if (!SR) { var e0 = new Error('unsupported'); e0.code = 'unsupported'; return rej(e0); }
      var r = new SR(); r.lang = code(lang); r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
      var got = false;
      r.onresult = function (ev) {
        got = true;
        var alts = []; for (var i = 0; i < ev.results[0].length; i++) alts.push(ev.results[0][i].transcript);
        res({ text: alts[0] || '', alternatives: alts });
      };
      r.onerror = function (ev) { var e = new Error(ev.error || 'error'); e.code = ev.error || 'error'; rej(e); };
      r.onend = function () { if (!got) { var e = new Error('no-speech'); e.code = 'no-speech'; rej(e); } };
      try { r.start(); } catch (e) { e.code = 'busy'; rej(e); }
      if (opts.onStart) opts.onStart(function () { try { r.stop(); } catch (e) { /* ignore */ } });
    });
  }
  /** Best match among the recogniser's alternatives (0-100). */
  function match(result, target) {
    return (result.alternatives || [result.text]).reduce(function (best, a) { return Math.max(best, PG.engine.pronScore(a, target)); }, 0);
  }

  // --------------------------------------------------------------- recording
  function canRecord() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
  /** Start recording; resolves a handle with stop() -> Promise<url>. */
  function record() {
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var chunks = [], rec = new MediaRecorder(stream);
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.start();
      return {
        stop: function () {
          return new Promise(function (res) {
            rec.onstop = function () {
              stream.getTracks().forEach(function (tk) { tk.stop(); });
              res(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })));
            };
            rec.stop();
          });
        }
      };
    });
  }

  /** configure({voices: {lang: voiceURI}, speed: {lang: 1|0.75|0.5}}) from the learner's settings. */
  function configure(o) { if (o.voices) prefs = o.voices; if (o.speed) speeds = o.speed; }
  return { natural: natural, voiceTier: voiceTier, speakable: speakable, chunks: chunks, ready: ready, voicesFor: voicesFor, voiceFor: voiceFor, voiceScore: voiceScore, canSpeak: canSpeak, speak: speak, stop: stop,
    speakSyllables: speakSyllables, syllables: syllables, SPEEDS: SPEEDS, speedFor: speedFor, setSpeed: setSpeed, nextSpeed: nextSpeed, rateFor: rateFor,
    isMuted: isMuted, setMuted: setMuted, on: on,
    canListen: canListen, listen: listen, match: match, canRecord: canRecord, record: record, configure: configure, code: code };
})();
