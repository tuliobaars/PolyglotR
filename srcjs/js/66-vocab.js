/* ==========================================================================
   66-vocab.js: the course's reference: words (with mastery and flashcards),
   phrases and dialogues, idioms (with equivalents across languages) and the
   guide (grammar, sounds and writing notes). Everything can be heard.
   ========================================================================== */
PG.views.vocab = function (ctx) {
  'use strict';
  var h = ctx.h, U = ctx.U, E = ctx.E, t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course(), cd = L.course();
  var hasPics = c.pictured().length >= 4;                             // a photo column only when this copy has photos
  var disp = PG.Content.disp, today = U.dayKey(), tab = ctx.params[0] || 'words';
  var ps = PG.pathState(c, co, cd);
  var TABS = [['words', 'book'], ['phrases', 'chat'], ['idioms', 'quote'], ['guide', 'bulb']];
  var state = U.store.get('vocabFilter', { q: '', unit: '', mastery: '', hsk: '' });
  var zh = co.target === 'zh';
  var body = h('div.pg-vocab-body');
  var MCOL = ['#94a3b8', '#f97316', '#eab308', '#22c55e', '#6366f1'];
  function mastery(id) { return E.mastery(cd.cards[id]); }
  function dots(m) { return h('span.pg-mastery', { title: t('mastery.' + m) }, [1, 2, 3, 4].map(function (k) { return h('i' + (k <= m ? '.is-on' : ''), { style: k <= m ? { background: MCOL[m] } : null }); })); }
  function deckBtn(cid) {
    var inDeck = !!cd.cards[cid];
    var b = h('button.pg-icon-btn.is-sm.pg-deck-btn' + (inDeck ? '.is-on' : ''), { type: 'button', 'aria-label': inDeck ? t('vocab.inDeck') : t('vocab.addDeck'), title: inDeck ? t('vocab.inDeck') : t('vocab.addDeck'),
      onclick: function (e) { e.stopPropagation(); if (cd.cards[cid]) return; cd.cards[cid] = E.newCard(today); L.touch(); b.classList.add('is-on'); U.clear(b).appendChild(U.svg(PG.icons.check)); PG.ui.toast(t('vocab.added'), 'good'); } },
      U.svg(PG.icons[inDeck ? 'check' : 'plus']));
    return b;
  }
  /** Four small marks: read, heard, said and written right at least once (see learner.markWord). */
  function skillPips(id) {
    var sk = L.wordSkills(id);
    return h('span.pg-word-skills', { title: t('vocab.skillsTitle') },
      [['read', 'book'], ['listen', 'ear'], ['speak', 'mic'], ['write', 'pen']].map(function (x) {
        return h('i' + (sk[x[0]] ? '.is-on' : ''), { title: t('vocab.skill.' + x[0]) + (sk[x[0]] ? ' ✓' : '') }, U.svg(PG.icons[x[1]]));
      }));
  }
  var fold = function (s) { return E.fold(String(s || '')).replace(/\s+/g, ' '); };
  function wordMatches(w, q) {
    if (!q) return true;
    q = fold(q);
    return [w.t[co.target], w.t[co.native], w.roman[co.target]].concat(w.alt[co.target] || [], w.alt[co.native] || []).some(function (s) { return s && fold(s).indexOf(q) >= 0; });
  }

  function words() {
    var q = h('input.pg-input.is-search', { type: 'search', placeholder: t('vocab.search'), value: state.q, 'aria-label': t('vocab.search') });
    var unitSel = h('select.pg-input.is-sm', { 'aria-label': t('vocab.unit') }, h('option', { value: '' }, t('vocab.allUnits')),
      c.units.map(function (u) { return h('option', { value: u.id, selected: state.unit === u.id || null }, u.level + ' · ' + ctx.ml(u.title)); }));
    var mSel = h('select.pg-input.is-sm', { 'aria-label': t('vocab.mastery') }, h('option', { value: '' }, t('vocab.allMastery')),
      [0, 1, 2, 3, 4].map(function (m) { return h('option', { value: String(m), selected: state.mastery === String(m) || null }, t('mastery.' + m)); }));
    var hskSel = zh && c.hsk.length ? h('select.pg-input.is-sm', { 'aria-label': t('vocab.hsk') }, h('option', { value: '' }, t('vocab.hskAll')),
      ['1', '2'].map(function (l) { return h('option', { value: l, selected: state.hsk === l || null }, 'HSK ' + l); }),
      h('option', { value: 'no', selected: state.hsk === 'no' || null }, t('vocab.hskNone'))) : null;
    var list = h('div.pg-word-list'), count = h('span.pg-muted');
    var dist = [0, 0, 0, 0, 0]; c.words.forEach(function (w) { dist[mastery('w:' + w.id)]++; });
    var painted = null;
    function paint() {
      var hv = hskSel ? hskSel.value : '';
      var key = [q.value, unitSel.value, mSel.value, hv].join('\u0001');
      if (key === painted) return;              // 'change' after 'input' (e.g. the search box losing focus): nothing new
      painted = key;
      state = { q: q.value, unit: unitSel.value, mastery: mSel.value, hsk: hv }; U.store.set('vocabFilter', state);
      var hskOk = function (w) { var lv = c.hskOf[w.id]; return !hv || (hv === 'no' ? !lv : String(lv) === hv); };
      U.clear(list); var n = 0;
      c.units.forEach(function (u) {
        if (state.unit && state.unit !== u.id) return;
        var ws = c.wordsIn(u.id).filter(function (w) { return wordMatches(w, state.q) && (state.mastery === '' || String(mastery('w:' + w.id)) === state.mastery) && (!zh || hskOk(w)); });
        if (!ws.length) return;
        n += ws.length;
        var locked = ps.openUnits.indexOf(u.id) < 0;
        var group = h('section.pg-word-group');                       // one block per unit (rendered lazily off-screen, see CSS)
        list.appendChild(group);
        group.appendChild(h('h3.pg-word-unit', { style: ctx.unitStyle(u) }, ctx.unitIcon(u, 'is-xs'), u.level + ' · ' + ctx.ml(u.title), locked ? h('span.pg-chip.is-mini', U.svg(PG.icons.lock), t('vocab.notYet')) : null));
        ws.forEach(function (w) {
          var g = PG.Content.article(w, co.target);
          var details = null;
          var makeDetails = function () {
          var ex = c.sentences.filter(function (s) { return s.unit === w.unit && disp(s.t[co.target], co.target).toLowerCase().indexOf(String(w.t[co.target]).toLowerCase().replace(/^to /, '')) >= 0; })[0];
          return h('div.pg-word-details',
            (w.alt[co.target] || []).length ? h('p', h('small', t('vocab.also')), ' ', w.alt[co.target].join(' · ')) : null,
            ex ? h('div.pg-guide-phrase', ctx.speakBtn(disp(ex.t[co.target], co.target), co.target),
              h('div', h('strong', ctx.lt(disp(ex.t[co.target], co.target), co.target)), ex.roman[co.target] ? h('small.pg-roman', ex.roman[co.target]) : null, h('span.pg-muted', disp(ex.t[co.native], co.native)))) : null,
            cd.cards['w:' + w.id] ? h('p.pg-muted.is-small', t('vocab.nextReview', { d: cd.cards['w:' + w.id].due })) : null);
          };
          var row = h('div.pg-word-row' + (locked ? '.is-locked' : '') + (hasPics ? '' : '.is-nopic'), { tabindex: '0', role: 'button', 'aria-expanded': 'false' },
            hasPics ? ctx.photo(w.pic, 'is-thumb') || h('span.pg-word-nopic') : null,
            h('div.pg-word-main', h('strong', g ? h('span.pg-article', g) : null, ctx.lt(w.t[co.target], co.target)), w.roman[co.target] ? h('small.pg-roman', w.roman[co.target]) : null,
              zh && c.hskOf[w.id] ? h('span.pg-chip.is-mini.pg-hsk-chip', 'HSK ' + c.hskOf[w.id]) : null),
            h('span.pg-word-tr', ctx.lt(w.t[co.native], co.native)),
            skillPips(w.id), dots(mastery('w:' + w.id)), ctx.speakBtn(w.t[co.target], co.target), deckBtn('w:' + w.id));
          var toggle = function () {
            if (!details) { details = makeDetails(); row.parentNode.insertBefore(details, row.nextSibling); }   // built on first open
            var open = row.classList.toggle('is-open'); row.setAttribute('aria-expanded', String(open));
          };
          row.addEventListener('click', toggle);
          row.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
          group.appendChild(row);
        });
      });
      count.textContent = t('vocab.count', { n: n });
      if (!n) list.appendChild(h('div.pg-empty-state', U.svg(PG.icons.search), h('p', t('vocab.none'))));
    }
    [q, unitSel, mSel].concat(hskSel ? [hskSel] : []).forEach(function (x) { x.addEventListener('input', U.debounce(paint, 120)); x.addEventListener('change', paint); });
    paint();
    return h('div',
      h('div.pg-card.pg-mastery-card.pg-reveal', h('div', h('strong', t('vocab.masteryTitle')), h('small.pg-muted', t('vocab.masteryBody'))),
        PG.fx.stack(dist.map(function (v, m) { return { value: v, color: MCOL[m], label: t('mastery.' + m) }; })),
        h('div.pg-legend.is-cats', dist.map(function (v, m) { return h('span', { style: { '--c': MCOL[m] } }, t('mastery.' + m) + ' ' + v); }))),
      zh && c.hsk.length ? PG.views.hskCard(ctx, { compact: true }) : null,
      h('div.pg-toolbar', q, unitSel, mSel, hskSel, count), list);
  }
  function phrases() {
    var dl = c.dialogues(), out = [];
    c.units.forEach(function (u) {
      var ss = c.sentencesIn(u.id); if (!ss.length) return;
      out.push(h('h3.pg-word-unit', { style: ctx.unitStyle(u) }, ctx.unitIcon(u, 'is-xs'), u.level + ' · ' + ctx.ml(u.title)));
      ss.forEach(function (s) {
        out.push(h('div.pg-phrase-row' + (s.dialogue ? '.is-dialogue' : ''), s.dialogue ? h('span.pg-turn', s.turn % 2 ? 'A' : 'B') : null,
          h('div', h('strong', ctx.lt(disp(s.t[co.target], co.target), co.target)), s.roman[co.target] ? h('small.pg-roman', s.roman[co.target]) : null, h('span.pg-muted', disp(s.t[co.native], co.native))),
          ctx.speakSet(disp(s.t[co.target], co.target), co.target)));
      });
    });
    return h('div', h('p.pg-muted', t('vocab.phrasesLede', { n: c.sentences.length, d: Object.keys(dl).length }), ' ', h('a', { href: '#/speak/dialogues' }, t('vocab.toDialogues'))), out);
  }
  function idioms() {
    var is = c.idiomsFor(co.target);
    return h('div.pg-idiom-grid', is.map(function (i, k) {
      var eq = i.equiv.map(function (x) { return c.idiom[x]; }).filter(Boolean);
      return h('article.pg-idiom-card.pg-reveal', { style: Object.assign(ctx.unitStyle(c.unit[i.unit]), { transitionDelay: (k % 6) * 40 + 'ms' }) },
        h('div.pg-idiom-head', h('strong', ctx.lt(i.text, co.target)), ctx.speakBtn(i.text, co.target), deckBtn('i:' + i.id)),
        i.roman ? h('small.pg-roman', i.roman) : null,
        ctx.ml(i.literal) ? h('p.pg-idiom-lit', h('small', t('player.literally')), ' ', ctx.ml(i.literal)) : null,
        h('p.pg-idiom-mean', ctx.ml(i.meaning)),
        h('p.pg-idiom-ex', h('span', ctx.lt(i.example, co.target)), h('small.pg-muted', ctx.ml(i.exampleTr))),
        eq.length ? h('div.pg-idiom-eq', h('small', t('vocab.equivalents')), eq.map(function (o) { return h('span.pg-chip', ctx.langTile(o.lang, 'is-xs'), ' ', o.text); })) : null,
        h('span.pg-chip.is-mini', c.unit[i.unit].level + ' · ' + ctx.ml(c.unit[i.unit].title)));
    }));
  }
  function guide() {
    var kinds = ['grammar', 'phonetics', 'writing'];
    return h('div', kinds.map(function (k) {
      var tps = c.topicsFor(co.target, null, k).sort(function (a, b) { return c.unit[a.unit].order - c.unit[b.unit].order; });
      return h('section.pg-guide-kind', h('h2.pg-h2.is-left', { style: ctx.skillStyle(k === 'phonetics' ? 'phonetics' : k) }, t('kind.' + k)),
        tps.map(function (tp) {
          var stat = cd.topics[tp.id];
          return h('details.pg-card.pg-guide-item', { style: ctx.skillStyle(k === 'phonetics' ? 'phonetics' : k) },
            h('summary', h('span.pg-chip.is-mini', c.unit[tp.unit].level), h('strong', ctx.ml(tp.title)), h('small.pg-muted', ctx.ml(c.unit[tp.unit].title)),
              stat ? h('span.pg-chip.is-mini' + (stat.ok / stat.n >= 0.8 ? '.is-good' : '.is-warn'), Math.round(100 * stat.ok / stat.n) + '%') : null),
            h('p.pg-guide-note', { html: U.md(ctx.ml(tp.note)) }),
            h('ul.pg-rules', tp.rules.map(function (r, i) { var x = ctx.ml(r); return x ? h('li', h('span.pg-rule-n', String(i + 1)), h('span', { html: U.md(x) })) : null; })),
            h('div.pg-cta', ctx.btn(t('vocab.openLesson'), { kind: 'ghost', size: 'sm', icon: 'play', onClick: function () { ctx.go('lesson/' + tp.unit + ':' + (k === 'phonetics' ? 'sounds' : k)); } })));
        }));
    }));
  }
  var render = { words: words, phrases: phrases, idioms: idioms, guide: guide };
  body.appendChild((render[tab] || words)());
  var el = h('div.pg-page.pg-vocab',
    h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', ctx.langTile(co.target, 'is-sm'), ' ' + c.langName(co.target)), h('h1.pg-h1.pg-reveal', t('vocab.h1')), h('p.pg-lede.pg-reveal', t('vocab.lede'))),
    h('div.pg-tabs', { role: 'tablist' }, TABS.map(function (x) {
      return h('a.pg-tab' + (tab === x[0] ? '.is-on' : ''), { href: '#/vocab/' + x[0], role: 'tab', 'aria-selected': String(tab === x[0]) }, U.svg(PG.icons[x[1]]), t('vocab.tab.' + x[0]));
    })),
    body);
  return { el: el };
};
