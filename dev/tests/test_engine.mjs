// Unit tests of the JavaScript engine (srcjs/js/20-engine.js): the logic that only runs in the
// browser (spaced repetition, lessons and path, streaks, ranks, stakes, calibration, adaptive
// selection, pronunciation match) and a regression check against the R/JS parity fixture.
//   node dev/tests/test_engine.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const E = require(path.join(root, 'srcjs', 'js', '20-engine.js'));

let pass = 0, fail = 0, section = '';
const eq = (a, b, msg) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (ok) pass++; else { fail++; console.log(`  FAIL [${section}] ${msg}: got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`); }
};
const ok = (c, msg) => eq(!!c, true, msg);
const group = s => { section = s; };

group('spaced repetition');
const t = '2026-03-10';
let c = E.newCard(t);
eq([c.reps, c.ivl, c.due], [0, 0, t], 'new card is due today');
const p0 = E.srsPreview(c, t);
eq([p0.again, p0.hard, p0.good, p0.easy], [0, 1, 1, 3], 'first review intervals');
c = E.srsNext(c, 'good', t);
eq([c.reps, c.ivl, c.due], [1, 1, '2026-03-11'], 'good -> tomorrow');
c = E.srsNext(c, 'good', '2026-03-11');
eq([c.reps, c.ivl, c.due], [2, 3, '2026-03-14'], 'good again -> 3 days');
const before = c.ivl;
c = E.srsNext(c, 'good', '2026-03-14');
ok(c.ivl > before && c.ivl === Math.round(before * 2.5), 'intervals grow by the ease factor');
const easy = E.srsNext(c, 'easy', '2026-03-22'), good = E.srsNext(c, 'good', '2026-03-22'), hard = E.srsNext(c, 'hard', '2026-03-22');
ok(easy.ivl > good.ivl && good.ivl > hard.ivl && hard.ivl > c.ivl, 'easy > good > hard > previous interval');
ok(easy.ease > c.ease && hard.ease < c.ease, 'easy raises ease, hard lowers it');
const lapse = E.srsNext(c, 'again', '2026-03-22');
eq([lapse.reps, lapse.ivl, lapse.due, lapse.lapses], [0, 0, '2026-03-22', 1], 'again: back to today, lapse counted');
let low = E.newCard(t); for (let i = 0; i < 20; i++) low = E.srsNext(low, 'again', t);
eq(low.ease, 1.3, 'ease never below 1.3');
let long = E.newCard(t); for (let i = 0; i < 30; i++) long = E.srsNext(long, 'easy', t);
ok(long.ivl <= 365, 'interval capped at a year');
eq(E.strength({ reps: 1, ivl: 4, last: t }, t), 1, 'fresh card strength 1');
eq(E.strength({ reps: 1, ivl: 4, last: t }, '2026-03-14'), 0.5, 'strength halves after one interval');
eq(E.strength(null, t), 0, 'unknown card strength 0');
eq([null, { reps: 1, ivl: 1 }, { reps: 2, ivl: 5 }, { reps: 3, ivl: 20 }, { reps: 5, ivl: 60 }].map(E.mastery), [0, 1, 2, 3, 4], 'mastery levels');
eq(E.addDays('2026-02-28', 1), '2026-03-01', 'addDays across months');
eq(E.addDays('2026-03-29', 1), '2026-03-30', 'addDays across a DST change');
eq(E.daysBetween('2026-01-01', '2026-03-01'), 59, 'daysBetween');

group('lessons and the path');
eq(E.lessonResult(10, 10), { pct: 100, passed: true, stars: 3, xp: 25 }, 'perfect lesson');
eq(E.lessonResult(8, 10), { pct: 80, passed: true, stars: 2, xp: 17 }, 'pass at 80%');
eq(E.lessonResult(7, 10), { pct: 70, passed: false, stars: 1, xp: 16 }, 'below 80% does not pass');
eq(E.lessonResult(0, 0).pct, 0, 'empty lesson');
const ids = ['a', 'b', 'c', 'd'];
eq(E.unitStatus(ids, []), ['open', 'locked', 'locked', 'locked'], 'only the first unit is open');
eq(E.unitStatus(ids, ['a']), ['done', 'open', 'locked', 'locked'], 'passing a review opens the next unit');
eq(E.unitStatus(ids, ['a'], 'c'), ['done', 'open', 'open', 'locked'], 'a check or test-out opens units up to unlockedTo');
eq(E.unitStatus(ids, ['a', 'c']), ['done', 'open', 'done', 'open'], 'done units stay done');

group('streaks, weeks and ranks');
const days = { '2026-03-10': { xp: 5 }, '2026-03-09': { xp: 20 }, '2026-03-08': { xp: 3 }, '2026-03-06': { xp: 9 }, '2026-03-05': { xp: 1 }, '2026-03-04': { xp: 2 }, '2026-03-03': { xp: 2 }, '2026-03-07': { xp: 0 } };
eq(E.streak(days, '2026-03-10'), 3, 'streak up to today');
eq(E.streak(days, '2026-03-11'), 3, 'streak kept until the day is over');
eq(E.streak(days, '2026-03-12'), 0, 'streak lost after a missed day');
eq(E.bestStreak(days), 4, 'best streak');
eq(E.weekStart('2026-03-12'), '2026-03-09', 'weeks start on Monday');
eq(E.weekStart('2026-03-09'), '2026-03-09', 'Monday is its own week start');
eq([0, 99, 100, 2999, 6000, 1e6].map(E.rank), ['tourist', 'tourist', 'traveller', 'storyteller', 'polyglot', 'polyglot'], 'ranks');
eq(E.nextRank(150), { at: 300, key: 'explorer' }, 'next rank');
eq(E.nextRank(7000), null, 'no rank after polyglot');

group('stakes, calibration and the check');
eq(E.xpFor(1, 'high', 'B1', 0), 12, 'right + certain = 3x');
eq(E.xpFor(0, 'high', 'B1', 0), -24, 'wrong + certain loses 6x');
eq(E.xpFor(0, 'low', 'A1', 0), 0, 'a wrong guess costs nothing');
eq(E.xpFor(1, 'none', 'A1', 5), 0, "don't know = 0");
eq(E.xpFor(1, 'mid', 'A2', 3), 7, 'streak bonus');
const resp = (score, confidence, area = 'vocab', level = 'A1', topic = 't') => ({ score, confidence, area, level, topic, a: 1.5, b: 0, c: 0.25, itemId: Math.random().toString(36) });
const well = E.calibration([resp(1, 'high'), resp(1, 'high'), resp(1, 'mid'), resp(0, 'low'), resp(1, 'high')]);
const over = E.calibration([resp(0, 'high'), resp(0, 'high'), resp(1, 'high'), resp(0, 'high'), resp(0, 'mid')]);
const under = E.calibration([resp(1, 'low'), resp(1, 'low'), resp(1, 'low'), resp(1, 'low'), resp(1, 'low')]);
eq(E.calibration([resp(1, 'high'), resp(0, 'high')]).label, 'unknown', 'fewer than 5 rated answers: unknown');
ok(well.label !== over.label && over.label !== under.label, `calibration labels differ (${well.label} / ${over.label} / ${under.label})`);
ok(over.overconfidence > 0 && under.overconfidence < 0, 'over- and under-confidence have opposite signs');
eq(E.calibration([resp(1, 'none')]).label, 'unknown', "only don't-knows: calibration unknown");
const check = { areas: ['vocab', 'grammar'], selfRatings: { vocab: 6, grammar: 2 },
  responses: [resp(1, 'high'), resp(1, 'mid'), resp(0, 'low'), resp(1, 'high', 'grammar'), resp(0.5, 'mid', 'grammar')] };
const S = E.summarizeCheck(check);
eq(S.areas.map(a => a.id), ['vocab', 'grammar'], 'one summary per area');
ok(S.overall && S.overall.score >= 0 && S.overall.score <= 10, 'overall score on 0-10');
eq(S.areas[0].gap, Math.round((6 - S.areas[0].score) * 10) / 10, 'gap = self-rating - score');
const pool = [];
for (const lv of ['A1', 'A2', 'B1']) for (let i = 0; i < 6; i++) pool.push({ id: lv + i, level: lv, topic: 'tp' + (i % 3), a: 1.5, b: { A1: -1.25, A2: 0, B1: 1.25 }[lv], c: 0.25 });
const rng = E.mulberry32(7);
const first = E.selectNext(pool, [], rng);
ok(first && first.level === 'A2', `first item is mid-level (${first && first.level})`);
const strong = [{ itemId: first.id, score: 1, a: 1.5, b: 0, c: 0.25 }, { itemId: 'x', score: 1, a: 1.5, b: 0.5, c: 0.25 }];
ok(E.selectNext(pool, strong, rng).level !== 'A1', 'after right answers the next item is not easier');
eq(E.selectNext(pool, pool.map(p => ({ itemId: p.id, score: 1 })), rng), null, 'no item left');
eq(E.LENGTHS, { quick: 5, standard: 8, deep: 12 }, 'check lengths per area');

group('pronunciation match (first draft vectors)');
const draft = [['Olá!', 'Olá', 100], ['hola', 'ola', 75], ['你好吗', '你好', 67], ['你好，', '你好', 100], ['', '水', 0], ['Água', 'agua', 75], ['abcdefgh', 'abcdefg', 88], ['nǐ\u00a0hǎo', 'nǐhǎo', 100]];
for (const [h, tg, want] of draft) eq(E.pronScore(h, tg), want, `pronScore(${h}, ${tg})`);

group('typed answers in lessons');
ok(E.practiceText(['obrigado', 'obrigada'], 'Obrigada!').ok, 'alternatives and punctuation');
const acc = E.practiceText(['você'], 'voce');
ok(acc.ok && acc.note, 'missing accent accepted in practice, with a note');
const typo = E.practiceText(['computador'], 'computadr');
ok(typo.ok && typo.note, 'one typo accepted with a note');
ok(!E.practiceText(['sim'], 'não').ok, 'wrong word rejected');
ok(E.practiceText(['nǐ hǎo'], 'ni3 hao3').ok, 'pinyin with tone numbers');

group('R/JS parity fixture is up to date');
const fx = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'testthat', 'fixtures', 'parity.json'), 'utf8'));
for (const x of fx.names) eq([E.cleanName(x.input), E.nameKey(x.input), E.validName(x.input)], [x.clean, x.key, x.valid], 'names ' + x.input);
for (const x of fx.normText) eq(E.normText(x.input), x.out, 'normText ' + x.input);
for (const x of fx.gradeText) eq(E.gradeText(x.accepted, x.typed).score, x.score, `gradeText ${x.accepted} / ${x.typed}`);
for (const x of fx.grade) eq(E.grade({ type: x.type, answer: x.answer }, x.response).score, x.score, 'grade ' + x.type);
for (const x of fx.eap) eq(E.eap(x.responses), { theta: x.theta, se: x.se }, 'eap');
for (const x of fx.score10) eq(E.score10(x.theta), x.score, 'score10 ' + x.theta);
for (const x of fx.streak) eq(E.streak(x.days, x.today), x.n, 'streak');

console.log(`\nENGINE TESTS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
