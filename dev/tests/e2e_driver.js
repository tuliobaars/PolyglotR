// Injected helper: answers the current player exercise. mode: 'right' | 'wrong'
window.__PG_TEST__ = window.__PG_TEST__ || {};
window.__pgStep = async function (mode) {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const dockBtn = () => $('.pg-quiz-dock .pg-btn.is-primary, .pg-quiz-dock .pg-btn.is-danger');
  if ($('.pg-end')) return 'end';
  if ($('.pg-empty-state')) return 'empty';
  const P = window.__PG_TEST__.player; if (!P) return 'noplayer';
  const ex = P.current(); if (!ex) return 'noex';
  const fb = $('.pg-feedback .pg-btn'); if (fb && !$('.pg-rubric')) { fb.click(); await sleep(80); return 'continued'; }
  const type = ex.type;
  const check = async () => { const b = $('.pg-check-btn'); if (b && !b.disabled) { b.click(); await sleep(80); return true; } return false; };
  if (type === 'intro' || type === 'note') { dockBtn().click(); await sleep(60); return type; }
  if (type === 'pick') {
    let id = ex.answer; if (mode === 'wrong') id = ex.options.find(o => o.id !== ex.answer).id;
    $$('.pg-option').find(b => b.dataset.id === id).click(); await sleep(30); await check(); return 'pick';
  }
  if (type === 'match') {
    for (const p of ex.pairs) { $$('.pg-match-btn[data-side=left]').find(b => b.dataset.id === p.id).click(); await sleep(20); $$('.pg-match-btn[data-side=right]').find(b => b.dataset.id === p.id).click(); await sleep(20); }
    await sleep(500); return 'match';
  }
  if (type === 'build') {
    const norm = s => s.normalize('NFC').toLowerCase().replace(/[.,!?;:。，！？、“”"'’]/g, '').trim();
    const ans = mode === 'wrong' ? ex.answers[0].slice().reverse() : ex.answers[0];
    for (const tok of ans) {
      const b = $$('.pg-tiles .pg-tile:not(.is-used)').find(x => norm(x.textContent) === norm(tok));
      if (!b) return 'build-miss:' + tok + ' | tiles=' + $$('.pg-tiles .pg-tile').map(x => x.textContent).join('/');
      b.click(); await sleep(15);
    }
    await check(); return 'build';
  }
  if (type === 'type') {
    const inp = $('.pg-type-input'); inp.value = mode === 'wrong' ? 'zzz' : (ex.accepted[0] || ex.solution); inp.dispatchEvent(new Event('input'));
    await check(); return 'type';
  }
  if (type === 'speak') {
    const mic = $('.pg-speak-actions .pg-btn');
    if (window.__spoken && mic && mode !== 'wrong') { mic.click(); await sleep(250); return 'speak-said'; }   // simulated recognition
    $$('.pg-quiz-dock .pg-btn').pop().click(); await sleep(60); return 'speak-skip';
  }
  if (type === 'trace') { const s = $('.pg-quiz-dock .pg-dock-left .pg-btn'); s.click(); await sleep(60); return 'trace-skip'; }
  if (type === 'free') {
    const ta = $('.pg-free-input');
    if (!$('.pg-rubric')) { ta.value = (ex.words || []).join(' ') + ' ' + ex.model; ta.dispatchEvent(new Event('input')); await check(); return 'free-check'; }
    $$('.pg-rubric-btn')[4].click(); await sleep(60); return 'free-rated';
  }
  return 'unknown:' + type;
};
// Check driver: answers correctly with probability p (deterministic via counter)
window.__pgCheckStep = async function (p) {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  if (!/check\/quiz/.test(location.hash)) return 'left:' + location.hash;
  const inter = $('.pg-inter.is-in .pg-btn'); if (inter) { inter.click(); await sleep(600); return 'inter'; }
  if ($('.pg-inter') || $('.pg-crunch')) { await sleep(200); return 'wait'; }
  const fb = $('.pg-feedback .pg-btn'); if (fb) { fb.click(); await sleep(80); return 'next'; }
  const C = window.__PG_TEST__.check; if (!C) return 'nocheck';
  const it = C.current(); if (!it) { await sleep(200); return 'wait'; }
  window.__pgN = (window.__pgN || 0) + 1;
  const right = ((window.__pgN * 0.618) % 1) < p;
  if (it.type === 'single') {
    const ans = +it.answer; const b = $$('.pg-option').find(x => right ? +x.dataset.oi === ans : +x.dataset.oi !== ans); b.click();
  } else if (it.type === 'text') {
    const inp = $('.pg-type-input'); inp.value = right ? String(it.answer).split('|')[0] : 'xyz'; inp.dispatchEvent(new Event('input'));
  } else if (it.type === 'order') {
    // move items into the right order using up buttons
    if (right) {
      const target = String(it.answer).split('|').map(Number);
      for (let k = 0; k < target.length; k++) {
        let items = $$('.pg-order-item'); let pos = items.findIndex(x => +x.dataset.oi === target[k]);
        while (pos > k) { items[pos].querySelectorAll('.pg-icon-btn')[0].click(); await sleep(10); items = $$('.pg-order-item'); pos--; }
      }
    }
  }
  await sleep(30);
  const stake = right ? $('.pg-stake.is-high') : ((window.__pgN % 3) ? $('.pg-stake.is-low') : $('.pg-stake.is-none'));
  stake.click(); await sleep(60); return it.type + (right ? '+' : '-');
};
