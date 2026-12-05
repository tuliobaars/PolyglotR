// Writes tests/testthat/fixtures/parity.json: inputs and the JavaScript engine's answers for
// everything the R server computes too (names, typed-answer grading, check grading, IRT, the
// 0-10 scale, streaks, profile merging). tests/testthat/test-parity.R checks that R agrees.
//   node dev/tests/make_parity.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const E = require(path.join(root, 'srcjs', 'js', '20-engine.js'));

const names = ['अनीता शर्मा', 'محمد', 'Ana', '  ana   LIMA ', 'José da Silva', '李明', "O'Neil", 'x_y', '_bad', '', 'a'.repeat(31), 'Ana\u00a0Lima', 'Zoë-Ann'];
const texts = ['Você é médico?', 'ni3 hao3', 'NǏ HǍO!', 'xie4xie5', 'lv4 se4', 'Lü3', "it's", 'São  Paulo', '水', '我 是 学生。', 'nü3er2',
  'Straße', 'Œuvre', 'مَدْرَسَة', 'إلى', 'ЁЛКА', 'молоко́', 'शहर', 'ज़रूर', 'שָׁלוֹם', '¿Qué tal?'];
const gradeTexts = [['têm', 'têm'], ['têm', 'tem'], ['têm', 'TÊM!'], ['水|shuǐ', 'shui3'], ['水|shuǐ', 'shui'], ['shuǐ', 'shuí'], ['是', '是'],
  ['I am a student|I\'m a student', 'im a student'], ['good morning', 'Good  morning.'], ['obrigado|obrigada', 'obrigada'], ['coração', 'coracao'], ['café', 'cafe!'],
  ['我是学生', '我 是 学生'], ['', 'x'], ['abc', ''], ['مدرسة', 'مَدْرَسَة'], ['إلى', 'الى'], ['ёлка', 'елка'], ['Straße', 'strasse'], ['ज़रूर', 'जरूर'],
  ['שלום', 'שָׁלוֹם'], ['молоко́', 'молоко']];
const grades = [
  ['single', '2', { choice: 2 }], ['single', '2', { choice: 1 }], ['single', '0', { dontKnow: true }], ['single', '1', { choice: null }],
  ['order', '2|0|1', { order: [2, 0, 1] }], ['order', '2|0|1', { order: [2, 1, 0] }], ['order', '2|0|1', { order: [1, 0, 2] }], ['order', '0|1|2|3', { order: [0, 2, 1, 3] }],
  ['order', '0|1|2|3', { order: [3, 2, 1, 0] }], ['text', 'têm', { text: 'tem' }], ['text', 'têm|tem', { text: 'tem' }], ['text', '你好|nǐ hǎo', { text: 'ni3 hao3' }]];
const item = (a, b, c, score) => ({ a, b, c, score });
const eaps = [
  [], [item(1.5, 0, 0.25, 1)], [item(1.5, 0, 0.25, 0)],
  [item(1.5, -1, 0.25, 1), item(1.5, 0, 0.25, 1), item(1.5, 1, 0.25, 0), item(1.2, 0.5, 0.2, 0.5)],
  [item(1.5, 1.5, 0.25, 1), item(1.5, 1.5, 0.25, 1), item(1.5, 2, 0.25, 1), item(1.5, 2.5, 0, 1), item(1.5, 2.5, 0, 1)],
  [item(1, -2, 0.33, 0), item(1, -1.5, 0.33, 0), item(1, -1, 0.33, 0), item(1, -2, 0, 0), item(1, -2, 0, 0)],
  [item(0.8, 0.25, 0.25, 1), item(1.7, -0.5, 0, 0.667), item(1.3, 1.25, 0.2, 0.333), item(1.5, 0, 0.25, 1), item(1.5, 0.75, 0.25, 0)]];
const thetas = [-3, -2.5, -1.75, -1, -0.5, -0.25, 0, 0.3, 0.8, 1, 1.5, 2, 2.49, 2.5, 4, 0.12345, -0.6789];
const scores = [0, 1.99, 2, 3.5, 4, 5.99, 6, 7.95, 8, 9.9, 10];
const areas = [[eaps[3], 5], [eaps[4], 3], [eaps[5], null], [eaps[6], 7]];
const today = '2026-03-10';
const d = (k, xp) => [E.addDays(today, k), { xp }];
const dayset = arr => Object.fromEntries(arr);
const streaks = [
  dayset([]), dayset([d(0, 10)]), dayset([d(-1, 10), d(-2, 5)]), dayset([d(0, 10), d(-1, 1), d(-2, 3), d(-4, 8)]),
  dayset([d(-2, 10), d(-3, 10)]), dayset([d(0, 0), d(-1, 10)]), dayset([d(0, 5), d(-1, 0), d(-2, 10)])];

// profile merging: two devices, a course reset, cards reviewed on both, checks on both
const P = (o) => Object.assign({ schema: 'polyglotr/profile@2', key: 'ana', name: 'Ana', createdAt: 1000, updatedAt: 2000, xp: 0, settings: {}, days: {}, badges: {}, courses: {}, resets: {} }, o);
const course = (o) => Object.assign({ startedAt: 1000, lessons: {}, cards: {}, skills: {}, topics: {}, mistakes: [], counters: {}, checks: [] }, o);
const merges = [
  [P({ xp: 50, updatedAt: 3000, days: { '2026-03-01': { xp: 20, ms: 1000 } }, badges: { first_lesson: 2500 },
      courses: { 'en>pt': course({ lessons: { 'greetings:words1': { best: 80, stars: 1, done: 1, last: 2000 } },
        cards: { 'w:hello': { due: '2026-03-05', ivl: 3, ease: 2.5, reps: 2, lapses: 0, last: '2026-03-02' } },
        skills: { vocab: { n: 10, ok: 8 } }, counters: { idioms: 2 }, mistakes: [{ ref: 'w:hello', at: 2100, area: 'vocab' }],
        words: { hello: { r: 3, ro: 2, s: 1 } },
        checks: [{ id: 'ck-a', finishedAt: 2200, overall: 4.1 }] }) } }),
   P({ xp: 70, updatedAt: 4000, settings: { goal: 30 }, days: { '2026-03-01': { xp: 15, ms: 5000 }, '2026-03-02': { xp: 30 } }, badges: { first_lesson: 2400, perfect: 3900 },
      courses: { 'en>pt': course({ lessons: { 'greetings:words1': { best: 100, stars: 3, done: 2, last: 3900 }, 'greetings:words2': { best: 90, stars: 2, done: 1, last: 3950 } },
        cards: { 'w:hello': { due: '2026-03-04', ivl: 1, ease: 2.3, reps: 1, lapses: 1, last: '2026-03-03' }, 'w:thanks': { due: '2026-03-06', ivl: 1, ease: 2.5, reps: 1, lapses: 0, last: '2026-03-03' } },
        skills: { vocab: { n: 12, ok: 9 }, grammar: { n: 3, ok: 3 } }, counters: { idioms: 1, traces: 4 }, words: { hello: { r: 1, ro: 1, l: 2, lo: 2 }, thanks: { w: 1, wo: 1 } }, mistakes: [{ ref: 'w:thanks', at: 3000, area: 'vocab' }, { ref: 'w:hello', at: 1500, area: 'vocab' }],
        checks: [{ id: 'ck-b', finishedAt: 3500, overall: 5 }, { id: 'ck-a', finishedAt: 2200, overall: 4.1 }] }),
        'en>zh': course({ startedAt: 3000 }) } })],
  // b reset en>zh after a had progress there: a's old course is dropped
  [P({ xp: 10, updatedAt: 5000, courses: { 'en>zh': course({ startedAt: 1000, lessons: { 'greetings:words1': { best: 70, stars: 0, done: 1, last: 1200 } } }) } }),
   P({ xp: 5, updatedAt: 6000, resets: { 'en>zh': 5500 }, courses: { 'en>zh': course({ startedAt: 5600 }) } })],
  [null, P({ xp: 1 })],
  [P({ xp: 3, updatedAt: 100, edits: [{ id: 'e1', at: 50, kind: 'word', ref: 'hello', field: 't.pt', value: 'oi' }, { id: 'e3', at: 90, kind: 'ui', ref: 'nav.path', field: 'pt', value: 'Caminho' }] }),
   P({ xp: 4, updatedAt: 200, edits: [{ id: 'e2', at: 70, kind: 'word', ref: 'bye', field: 't.pt', value: 'tchau' }, { id: 'e1', at: 50, kind: 'word', ref: 'hello', field: 't.pt', value: 'oi' }] })]
];
const pick = p => p && ({ edits: (p.edits || []).map(e => e.id), xp: p.xp, createdAt: p.createdAt, updatedAt: p.updatedAt, settings: p.settings, days: p.days, badges: p.badges, resets: p.resets,
  courses: Object.fromEntries(Object.entries(p.courses || {}).map(([k, c]) => [k, { startedAt: c.startedAt, lessons: c.lessons, cards: c.cards, skills: c.skills, counters: c.counters, words: c.words,
    mistakes: (c.mistakes || []).map(m => m.ref), checks: (c.checks || []).map(x => x.id) }])) });

const out = {
  generatedBy: 'dev/tests/make_parity.mjs', engine: 'srcjs/js/20-engine.js',
  names: names.map(x => ({ input: x, clean: E.cleanName(x), key: E.nameKey(x), valid: E.validName(x) })),
  fold: texts.map(x => ({ input: x, out: E.fold(x) })),
  pinyin: texts.map(x => ({ input: x, out: E.pinyinMarks(x) })),
  normText: texts.map(x => ({ input: x, out: E.normText(x) })),
  gradeText: gradeTexts.map(([acc, typed]) => ({ accepted: acc, typed, score: E.gradeText(acc, typed).score })),
  grade: grades.map(([type, answer, response]) => ({ type, answer, response, score: E.grade({ type, answer }, response).score })),
  eap: eaps.map(rs => ({ responses: rs, ...E.eap(rs) })),
  score10: thetas.map(t => ({ theta: t, score: E.score10(t) })),
  band: scores.map(s => ({ score: s, band: E.band(s).n, key: E.band(s).key })),
  scoreOf: areas.map(([rs, self]) => ({ responses: rs, self, out: E.scoreOf(rs, self) })),
  streak: streaks.map(days => ({ days, today, n: E.streak(days, today) })),
  merge: merges.map(([a, b]) => ({ a, b, out: pick(E.mergeProfile(a, b)) }))
};
const file = path.join(root, 'tests', 'testthat', 'fixtures', 'parity.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
console.log('parity fixture written:', Object.keys(out).filter(k => Array.isArray(out[k])).map(k => k + ' ' + out[k].length).join(', '));
