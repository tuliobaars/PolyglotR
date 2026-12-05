// Generates every lesson of every unit and every practice mode, for all ninety courses
// (ten languages, each learning the other nine), with several random seeds, and checks that
// each exercise can be answered: the answer is among the options, options are distinct,
// build tiles contain the answer, typed answers have accepted forms, and so on.
// Runs the real front-end files (srcjs/js) in a Node vm with minimal browser stubs.
// Courses taught from English, Portuguese or Chinese get three seeds with and without a microphone; the
// others (the learner's language only changes glosses and explanations) one seed, unless PG_FULL_LESSONS=1.
//   node dev/tests/test_lessons.mjs
import fs from 'fs';
import path from 'path';
import vm from 'vm';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const bundle = JSON.parse(fs.readFileSync(path.join(root, 'inst', 'extdata', 'curriculum.json'), 'utf8'));

const noop = () => {};
const el = () => ({ setAttribute: noop, appendChild: noop, style: {}, classList: { add: noop, remove: noop, toggle: noop } });
const sandbox = { console, Intl, Math, Date, JSON, Object, Array, String, Number, RegExp, Error, setTimeout, clearTimeout, Promise,
  document: { documentElement: el(), createElement: el, createElementNS: el, createTextNode: noop, getElementById: () => null, addEventListener: noop, body: el() },
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop }, navigator: {}, matchMedia: () => ({ matches: false }), addEventListener: noop };
sandbox.window = sandbox; sandbox.self = sandbox;
vm.createContext(sandbox);
for (const f of ['00-core.js', '05-i18n.js', '10-content.js', '20-engine.js', '25-lessons.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'srcjs', 'js', f), 'utf8'), sandbox, { filename: path.join(root, 'srcjs', 'js', f) });
}
const PG = sandbox.PolyglotR;
PG.speech = { canSpeak: () => true, canListen: () => true };
// The shipped copy may have no photos yet: check a copy where every photographable word (pictures.tsv) has one,
// as after data-raw/fetch_pictures.py, and a copy without any (picture exercises simply do not appear).
const picRows = fs.readFileSync(path.join(root, 'inst', 'extdata', 'content', 'pictures.tsv'), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).slice(1).map(l => l.split('\t'));
const NoPics = new PG.Content(Object.assign({}, bundle, { pictures: [] }));
PG.Content.pictureBase = 'pictures/';
const C = new PG.Content(Object.assign({}, bundle, { pictures: picRows.map(r => ({ id: r[0], file: r[0] + '.jpg', creator: 'Test', license: 'cc0', provider: 'test' })) }));

PG.i18n.load(C.ui);
const E = PG.engine;

let fails = 0, checked = 0;
const counts = {};
const fail = (where, msg) => { fails++; if (fails <= 4000) console.log('  FAIL', where, '-', msg); };
const uniq = a => new Set(a).size === a.length;
const norm = s => E.normText(String(s));

function checkExercise(ex, where, course) {
  checked++;
  counts[ex.type] = (counts[ex.type] || 0) + 1;
  if (!ex.type) return fail(where, 'no type');
  if (!ex.noScore && ex.type !== 'intro' && ex.type !== 'note' && !C.skill[ex.area]) fail(where, `unknown area ${ex.area}`);
  if (ex.ref && !/^(w|s|e|i):/.test(ex.ref)) fail(where, `bad ref ${ex.ref}`);
  if (ex.instruction && !PG.i18n.has(ex.instruction)) fail(where, `missing ui string ${ex.instruction}`);
  // words taught only in some courses (Chinese particles, measure words...) never show up elsewhere
  const wrongCourse = id => { const w = C.word[id]; return w && w.langs.length && !w.langs.includes(course.target); };
  if (ex.ref && ex.ref.startsWith('w:') && ex.ref.slice(2).split(',').some(wrongCourse)) fail(where, `course-specific word ${ex.ref} in ${course.key}`);
  if (ex.options && ex.options.some(o => o.id && C.word[o.id] && wrongCourse(o.id))) fail(where, `course-specific word among the options in ${course.key}`);
  switch (ex.type) {
    case 'intro': if (!ex.word && !ex.idiom) fail(where, 'intro without word or idiom'); break;
    case 'note': if (!C.topic[ex.topicId]) fail(where, `note of unknown topic ${ex.topicId}`); break;
    case 'pick': {
      const ids = ex.options.map(o => o.id);
      if (ex.options.length < 2) fail(where, 'fewer than 2 options');
      if (!ids.includes(ex.answer)) fail(where, `answer ${ex.answer} not in options`);
      if (!uniq(ids)) fail(where, 'duplicate option ids');
      const shown = ex.options.map(o => o.tone !== undefined ? 'T' + o.tone : (o.pic ? o.pic.id : '') + '|' + String(o.text || '').trim() + '|' + (o.roman || ''));
      if (!uniq(shown)) fail(where, `two options look the same: ${shown.join(' / ')}`);
      if (!ex.question && !ex.instruction) fail(where, 'pick without a question');
      break;
    }
    case 'match': {
      if (!ex.pairs || ex.pairs.length < 3) { fail(where, 'match with fewer than 3 pairs'); break; }
      const L = ex.pairs.map(p => (p.left.pic ? p.left.pic.id : '') + String(p.left.text || '').trim()), R = ex.pairs.map(p => (p.right.pic ? p.right.pic.id : '') + String(p.right.text || '').trim());
      if (!uniq(L) || !uniq(R)) fail(where, `ambiguous match pairs: ${L.join('/')} :: ${R.join('/')}`);
      break;
    }
    case 'build': {
      if (!ex.answers || !ex.answers.length || !ex.answers[0].length) { fail(where, 'build without answer'); break; }
      const bank = ex.tiles.map(norm);
      for (const tk of ex.answers[0]) { const i = bank.indexOf(norm(tk)); if (i < 0) { fail(where, `tile "${tk}" missing from ${ex.tiles.join(' ')}`); break; } bank.splice(i, 1); }
      break;
    }
    case 'type': {
      if (!ex.accepted || !ex.accepted.filter(Boolean).length) fail(where, 'type without accepted answers');
      else if (!E.practiceText(ex.accepted, ex.accepted[0]).ok) fail(where, `own answer rejected: ${ex.accepted[0]}`);
      if (!ex.solution) fail(where, 'type without solution');
      break;
    }
    case 'speak': if (!ex.text) fail(where, 'speak without text'); break;
    case 'trace': if (!/^[\u4e00-\u9fff]$/.test(ex.char || '')) fail(where, `trace of "${ex.char}"`); break;
    case 'free': if (!ex.task || !ex.words || !ex.words.length || !(ex.min > 0) || !ex.model) fail(where, 'incomplete writing task'); break;
    default: fail(where, `unknown type ${ex.type}`);
  }
}

const langs = C.enabled, courses = [];
for (const n of langs) for (const t of langs) if (n !== t) courses.push({ native: n, target: t, key: n + '>' + t });
let lessons = 0;
const kinds = {};
for (const co of courses) {
  PG.i18n.set(co.native);
  const cat = PG.lessons.catalog(C, co);
  for (const u of cat) {
    if (!u.lessons.some(l => l.kind === 'review')) fail(co.key + ' ' + u.unit.id, 'unit without review');
    for (const l of u.lessons) {
      kinds[l.kind] = (kinds[l.kind] || 0) + 1;
      if (/^words\d+$/.test(l.kind) && (l.n < 3 || l.n > 9)) fail(`${co.key} ${l.id}`, `words lesson with ${l.n} words (expected 3 to 9)`);
      const full = process.env.PG_FULL_LESSONS === '1' || ['en', 'pt', 'zh'].includes(co.native);
      for (const seed of full ? [1, 2, 3] : [1]) {
        for (const mic of full ? [true, false] : [true]) {
          let s;
          try { s = PG.lessons.build(C, co, l.id, { seed: 'test' + seed, mic, known: {} }); } catch (e) { fail(`${co.key} ${l.id}`, 'build threw ' + e.message); continue; }
          lessons++;
          const scored = s.exercises.filter(x => !x.noScore && x.type !== 'intro' && x.type !== 'note');
          if (scored.length < 4) fail(`${co.key} ${l.id}`, `only ${scored.length} scored exercises`);
          s.exercises.forEach((ex, i) => checkExercise(ex, `${co.key} ${l.id} #${i} (${ex.type})`, co));
        }
      }
    }
  }
  // practice modes, with every unit open and a few cards and mistakes
  const units = C.units.map(u => u.id), cards = {}, mistakes = [];
  C.words.slice(0, 40).forEach((w, i) => { cards['w:' + w.id] = { due: i % 2 ? '2000-01-01' : '2999-01-01', ivl: 1, ease: 2.5, reps: 1, lapses: 0, last: '2000-01-01' }; });
  mistakes.push({ ref: 'w:' + C.words[3].id }, { ref: 's:' + C.sentences[2].id });
  for (const mode of ['smart', 'mistakes', 'listening', 'speaking', 'grammar', 'sounds', 'idioms', 'writing', 'pictures', 'speed']) {
    for (const seed of [1, 2]) {
      let s;
      try { s = PG.lessons.practice(C, co, mode, { units, cards, mistakes, today: '2026-03-10' }, { seed: 'p' + seed, mic: true }); } catch (e) { fail(`${co.key} practice ${mode}`, 'threw ' + e.message); continue; }
      if (!s.exercises.length) fail(`${co.key} practice ${mode}`, 'empty session');
      s.exercises.forEach((ex, i) => checkExercise(ex, `${co.key} practice:${mode} #${i} (${ex.type})`, co));
    }
  }
  // a brand-new learner (only the first unit open) still gets every practice mode
  for (const mode of ['smart', 'grammar', 'sounds', 'idioms', 'writing', 'pictures', 'speed']) {
    const s = PG.lessons.practice(C, co, mode, { units: [C.units[0].id], cards: {}, mistakes: [], today: '2026-03-10' }, { seed: 'new', mic: false });
    if (!s.exercises.length) fail(`${co.key} practice ${mode} (first unit only)`, 'empty session');
  }
}
// without photos: no picture exercise anywhere, an empty picture round, and every other mode still works
{
  const co = { native: 'en', target: 'pt', key: 'en>pt' }, units = NoPics.units.map(u => u.id);
  let pics = 0;
  for (const u of PG.lessons.catalog(NoPics, co)) for (const l of u.lessons) PG.lessons.build(NoPics, co, l.id, { seed: 'np', mic: false, known: {} }).exercises.forEach(ex => {
    if (ex.instruction === 'ex.picture' || (ex.prompt && ex.prompt.pic) || (ex.options || []).some(o => o.pic) || (ex.pairs || []).some(p => p.right.pic)) pics++;
    checkExercise(ex, `no photos ${l.id}`, co);
  });
  if (pics) fail('no photos', `${pics} exercises show a photo`);
  if (C.pictured().length !== picRows.length || C.pictured()[0].pic.src !== 'pictures/' + encodeURIComponent(C.pictured()[0].id + '.jpg')) fail('photos', 'photos are not attached to their words');
  if (PG.lessons.practice(NoPics, co, 'pictures', { units, cards: {}, mistakes: [], today: '2026-03-10' }, { seed: 'np' }).exercises.length) fail('no photos', 'the picture round is not empty');
  if (!PG.lessons.practice(NoPics, co, 'smart', { units, cards: {}, mistakes: [], today: '2026-03-10' }, { seed: 'np' }).exercises.length) fail('no photos', 'empty smart practice');
  const withPics = PG.lessons.practice(C, co, 'pictures', { units, cards: {}, mistakes: [], today: '2026-03-10' }, { seed: 'p', mic: false });
  if (!withPics.exercises.some(ex => ex.instruction === 'ex.picture')) fail('photos', 'the picture round has no picture exercise');
  console.log(`photos: ${C.pictured().length} words with a photo in the test copy; without photos ${NoPics.pictured().length}`);
}
// HSK 2.0 levels 1-2: every word is taught (mapped to a lexicon word)
const hskMissing = C.hsk.filter(x => !x.word);
if (C.hsk.length < 290) fail('hsk', `only ${C.hsk.length} HSK words listed`);
if (hskMissing.length) fail('hsk', `not taught: ${hskMissing.map(x => x.zh).join(' ')}`);
console.log(`HSK: ${C.hsk.length} words (${C.hsk.filter(x => x.level === 1).length} level 1, ${C.hsk.filter(x => x.level === 2).length} level 2), ${C.hsk.length - hskMissing.length} taught`);
console.log(`lessons: ${lessons} generated (${Object.entries(kinds).map(([k, v]) => k + ' ' + v).join(', ')})`);
console.log(`exercises checked: ${checked} (${Object.entries(counts).map(([k, v]) => k + ' ' + v).join(', ')})`);
console.log(`LESSON TESTS: ${fails} failed`);
process.exit(fails ? 1 : 0);
