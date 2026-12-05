// Unit tests of Mandarin pronunciation with tones (srcjs/js/46-tones.js) and of the speech helpers
// (srcjs/js/45-speech.js: voice ranking, speed, mute): pinyin parsing and alignment on the whole
// curriculum, tone sandhi, recogniser-text comparison (segments and tones), YIN pitch tracking and
// tone classification on synthetic voices (several speakers, speeds and noise levels).
//   node dev/tests/test_tones.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const T = require(path.join(root, 'srcjs', 'js', '46-tones.js'));
const content = p => fs.readFileSync(path.join(root, 'inst', 'extdata', 'content', p), 'utf8');

let pass = 0, fail = 0, section = '';
const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) pass++; else { fail++; console.log(`  FAIL [${section}] ${msg}: got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`); } };
const ok = (c, msg) => eq(!!c, true, msg);
const group = s => { section = s; };
let seed = 12345; const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

group('character table');
const n = T.loadTable(content('zh_pinyin.tsv'));
ok(n >= 4000, `table has ${n} characters`);
eq(T.readings('好').map(r => r.base + r.tone), ['hao3', 'hao4'], 'readings of 好 (most common first)');
eq(T.readings('吗')[0], { base: 'ma', tone: 5 }, 'neutral tone is 5');
eq(T.readings('𠀀'), [], 'unknown character has no reading');

group('pinyin');
eq(T.parseSyllable('mā'), { base: 'ma', tone: 1 }, 'tone mark');
eq(T.parseSyllable('lǜ'), { base: 'lv', tone: 4 }, 'ü with a mark');
eq(T.parseSyllable('lv4'), { base: 'lv', tone: 4 }, 'tone number');
eq(T.parseSyllable('ma'), { base: 'ma', tone: 5 }, 'no mark = neutral');
eq(['ma1', 'hao3', 'xue2', 'liu4', 'gui4', 'lv4', 'er2', 'zhong1'].map(s => { const p = T.parseNumbered(s); return T.mark(p.base, p.tone); }),
  ['mā', 'hǎo', 'xué', 'liù', 'guì', 'lǜ', 'ér', 'zhōng'], 'marks go on the right vowel');
const sp = s => T.splitPinyin(s).map(x => x.base + x.tone);
eq(sp("Nǐ hǎo! zàijiàn"), ['ni3', 'hao3', 'zai4', 'jian4'], 'words are split into syllables');
eq(sp("Xī'ān"), ['xi1', 'an1'], 'apostrophe separates syllables');
eq(sp('xiān'), ['xian1'], 'without apostrophe: one syllable');
eq(sp('bàngōngshì'), ['ban4', 'gong1', 'shi4'], 'no syllable starts with a vowel inside a word');
eq(sp('kěnéng'), ['ke3', 'neng2'], 'kěnéng, not ken-eng');
eq(sp('nǎr'), ['na3'], 'erhua ends a syllable');
eq(T.splitPinyin('nǎr')[0].erhua, true, 'erhua flagged');
eq(sp('dì-yī'), ['di4', 'yi1'], 'hyphen');
eq(sp("nǚ'ér"), ['nv3', 'er2'], 'ü and apostrophe');
eq([T.numToZh(5), T.numToZh(10), T.numToZh(12), T.numToZh(20), T.numToZh(105), T.numToZh(1000)], ['五', '十', '十二', '二十', '一百零五', '一千'], 'numbers in characters');

group('alignment of the whole curriculum');
const rd = f => { const L = content(f).trim().split('\n').filter(l => !l.startsWith('#')); const h = L[0].split('\t');
  return L.slice(1).map(l => { const v = l.split('\t'); const o = {}; h.forEach((k, i) => { o[k] = v[i] || ''; }); return o; }); };
let items = 0, unaligned = [], wrongBase = [];
for (const [f, tc, rc] of [['lexicon.tsv', 'zh', 'zh_roman'], ['sentences.tsv', 'zh', 'zh_roman'], ['idioms.tsv', 'text', 'roman'], ['idioms.tsv', 'example', 'example_roman']]) {
  for (const r of rd(f)) {
    if (f === 'idioms.tsv' && r.lang !== 'zh') continue;
    items++;
    const ts = T.targetSyllables(r[tc], r[rc]);
    if (!ts.aligned) { unaligned.push(r.id); continue; }
    ts.forEach(x => { if (x.options.length && x.base !== 'er' && !x.options.some(o => o.base === x.base)) wrongBase.push(r.id + ':' + x.ch + x.base); });
  }
}
ok(items > 800, `${items} Chinese words, sentences and idioms checked`);
eq(unaligned, [], 'every curated pinyin has one syllable per character (erhua and digit-by-digit numbers included)');
eq(wrongBase, [], 'every curated syllable is a reading of its character');
const room = T.targetSyllables('您的房间是305。', 'Nín de fángjiān shì sān líng wǔ.');
eq(room.map(x => x.ch).join(''), '您的房间是三零五', 'room numbers read digit by digit');

group('tone sandhi');
const sur = (t, r) => T.sandhi(T.targetSyllables(t, r));
eq(sur('你好', 'nǐ hǎo'), [2, 3], '3 + 3 -> 2 + 3');
eq(sur('我很好', 'wǒ hěn hǎo'), [2, 2, 3], 'a chain of third tones');
eq(sur('不是', 'bù shì'), [2, 4], '不 before a 4th tone');
eq(sur('不好', 'bù hǎo'), [4, 3], '不 before other tones stays 4');
eq(sur('一起', 'yī qǐ'), [4, 3], '一 before a 3rd tone -> 4');
eq(sur('一个', 'yī gè'), [2, 4], '一 before a 4th tone -> 2');
eq(T.accepted(T.targetSyllables('谢谢', 'xièxie'))[1], [1, 2, 3, 4, 5], 'a neutral tone accepts anything');

group('recogniser text in pinyin space');
const c1 = T.compare('你好', '你好', 'nǐ hǎo');
eq([c1.score, c1.segments, c1.tones], [100, 100, 100], 'perfect');
const c2 = T.compare('你号', '你好', 'nǐ hǎo');
eq([c2.segments, c2.tones, c2.syllables[1].toneOk, c2.syllables[1].heardPinyin], [100, 50, false, 'hào'], 'right sounds, wrong tone (号 hào for 好 hǎo)');
const c3 = T.compare('我好', '你好', 'nǐ hǎo');
eq([c3.segments, c3.syllables[0].seg], [50, false], 'wrong syllable');
const c4 = T.compare('你好你好', '你好', 'nǐ hǎo');
ok(c4.score < 100 && c4.syllables.every(s => s.seg), 'extra syllables lower the score');
eq(T.compare('', '你好', 'nǐ hǎo').score, 0, 'nothing heard');
eq(T.compare('我有2个', '我有两个', 'wǒ yǒu liǎng ge').segments, 75, 'digits are read as characters (二 is not 两)');
eq(T.compare('行', '行', 'xíng').score, 100, 'a polyphonic character heard as itself');
const best = T.bestCompare(['我号', '我好'], '我好', 'wǒ hǎo');
eq([best.text, best.score], ['我好', 100], 'best of the recogniser alternatives');

group('pitch tracking (YIN)');
for (const f of [100, 180, 260, 380]) {
  const sr = 16000, x = new Float32Array(800);
  for (let i = 0; i < x.length; i++) x[i] = Math.sin(2 * Math.PI * f * i / sr) + 0.4 * Math.sin(4 * Math.PI * f * i / sr);
  const est = T.yin(x, sr);
  ok(Math.abs(est - f) / f < 0.02, `${f} Hz estimated as ${est.toFixed(1)} Hz`);
}
const noise = new Float32Array(800).map(() => rng() * 2 - 1);
eq(T.yin(noise, 16000), 0, 'white noise is unvoiced');
const sil = T.analyze(new Float32Array(16000), 16000, 1);
eq([sil.ok, sil.reason], [false, 'silence'], 'silence is reported');

group('tone classification (synthetic voices)');
const confusion = {}; let right = 0, total = 0;
for (let it = 0; it < 240; it++) {
  const len = 1 + Math.floor(rng() * 4), seq = Array.from({ length: len }, () => 1 + Math.floor(rng() * 4));
  const base = 95 + rng() * 190, range = 0.65 + rng() * 0.7, noiseLv = rng() * 0.02, dur = 0.22 + rng() * 0.18;
  const s = T.synth(seq, { base, noise: noiseLv, rng, range, dur, sr: rng() < 0.5 ? 16000 : 48000 });
  const a = T.analyze(s.samples, s.sr, seq.length, rng() < 0.5 ? { ref: base } : {});
  seq.forEach((t, i) => { const g = a.syllables[i] ? a.syllables[i].tone : 0; total++; if (g === t) right++; confusion[t + '>' + g] = (confusion[t + '>' + g] || 0) + 1; });
}
const acc = right / total;
ok(acc >= 0.9, `syllable accuracy ${(100 * acc).toFixed(1)}% on ${total} synthetic syllables (95-285 Hz voices, fast and slow, with noise)`);
for (const t of [1, 2, 3, 4]) {
  const n0 = Object.keys(confusion).filter(k => k.startsWith(t + '>')).reduce((a, k) => a + confusion[k], 0);
  ok((confusion[t + '>' + t] || 0) / n0 >= 0.8, `tone ${t}: ${confusion[t + '>' + t] || 0} of ${n0} right`);
}
const four = T.synth([1, 2, 3, 4], { base: 210, rng });
eq(T.analyze(four.samples, four.sr, 4).syllables.map(x => x.tone), [1, 2, 3, 4], 'mā má mǎ mà');
const two = T.synth([4], { base: 120, rng, pad: 0.3 });
const looped = new Float32Array(two.samples.length * 3); for (let k = 0; k < 3; k++) looped.set(two.samples, k * two.samples.length);
eq(T.analyze(looped, two.sr, 1).syllables.map(x => x.tone), [4], 'a repeated recording keeps one whole syllable');
const miss = T.analyze(T.synth([1, 4], { base: 200, rng }).samples, 16000, 5);
ok(!miss.ok && miss.reason === 'count', 'too few syllables is reported');

group('judging a recording');
const nh = T.synth([2, 3], { base: 200, rng });            // nǐ hǎo said with the 3-3 sandhi
const jn = T.judge(T.analyze(nh.samples, nh.sr, 2), '你好', 'nǐ hǎo');
eq([jn.score, jn.rows.map(r => r.expected)], [100, [2, 3]], '你好 with sandhi is right');
const bad = T.synth([4, 1], { base: 200, rng });
ok(T.judge(T.analyze(bad.samples, bad.sr, 2), '你好', 'nǐ hǎo').score === 0, '你好 said 4-1 is wrong');
const xx = T.synth([4, 1], { base: 200, rng });
eq(T.judge(T.analyze(xx.samples, xx.sr, 2), '谢谢', 'xièxie').score, 100, 'neutral syllables are not scored');

group('speech: voices, speed, mute');
const store = {};
const spoken = [];
const voices = [
  { name: 'Microsoft Huihui - Chinese (Simplified, PRC)', lang: 'zh-CN', voiceURI: 'hh', localService: true },
  { name: 'Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)', lang: 'zh-CN', voiceURI: 'xx', localService: false },
  { name: 'Sin-ji', lang: 'zh-HK', voiceURI: 'hk', localService: true },
  { name: 'Fred', lang: 'en-US', voiceURI: 'fred', localService: true },
  { name: 'Samantha (Enhanced)', lang: 'en-US', voiceURI: 'sam', localService: true },
  { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'gb', localService: false }];
const sandbox = { console, Math, Date, JSON, Object, Array, String, Number, RegExp, Error, Promise, setTimeout, clearTimeout,
  speechSynthesis: { getVoices: () => voices, speak: u => { spoken.push([u.text, u.rate]); setTimeout(() => u.onend && u.onend(), 1); }, cancel: () => spoken.push(['<cancel>']), addEventListener() {} },
  SpeechSynthesisUtterance: function (t) { this.text = t; },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
  navigator: {}, document: { addEventListener() {}, documentElement: { setAttribute() {}, classList: { add() {} } }, createElement: () => ({}) } };
sandbox.window = sandbox; sandbox.self = sandbox;
vm.createContext(sandbox);
for (const f of ['00-core.js', '45-speech.js']) vm.runInContext(fs.readFileSync(path.join(root, 'srcjs', 'js', f), 'utf8'), sandbox, { filename: f });
const S = sandbox.PolyglotR.speech;
eq(S.voicesFor('zh').map(v => v.voiceURI), ['xx', 'hh'], 'Chinese: natural voice first, Cantonese (HK) left out');
eq(S.voicesFor('en')[0].voiceURI, 'sam', 'English: enhanced en-US voice first');
eq(S.voicesFor('en').slice(-1)[0].voiceURI, 'fred', 'novelty voices last');
eq([S.speedFor('zh'), S.speedFor('en')], [0.75, 1], 'Chinese starts slower');
eq([S.nextSpeed('en'), S.nextSpeed('en'), S.nextSpeed('en')], [0.75, 0.5, 1], 'speed cycles 1 -> 0.75 -> 0.5 -> 1');
eq([S.rateFor('en', {}), S.rateFor('zh', { slow: true }), S.rateFor('en', { rate: 0.5, slow: true })], [1, 0.52, 0.4], 'slow button is 70% of the speed, never below 0.4');
eq(S.syllables('你好吗？', 'zh'), ['你', '好', '吗'], 'syllables of a Chinese phrase');
await S.speak('hello', 'en');
ok(spoken.some(s => s[0] === 'hello.'), 'speaks when sound is on (a lone word gets a full stop, so voices end it naturally)');
S.setMuted(true);
ok(spoken.slice(-1)[0][0] === '<cancel>', 'muting stops what is playing');
const before = spoken.length;
eq(await S.speak('automatic', 'en'), false, 'muted: automatic speech is silent');
eq(spoken.length, before, 'muted: nothing reached the synthesiser');
eq(await S.speak('tap', 'en', { explicit: true }), true, 'muted: a speaker button still plays');
eq(await S.speakSyllables('你好', 'zh'), false, 'muted: syllable drill is not automatic');
S.setMuted(false);
eq(await S.speakSyllables('你好', 'zh', { gap: 1 }), true, 'syllable by syllable');
ok(spoken.slice(-2).map(s => s[0].replace(/。$/, '')).join('') === '你好' && spoken.slice(-1)[0][1] === 0.75, 'each syllable spoken at the Chinese speed');

console.log(`\nTONE TESTS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
