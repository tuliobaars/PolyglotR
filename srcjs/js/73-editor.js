/* ==========================================================================
   73-editor.js: Edit content. Every learner can correct the course for
   themselves: a translation, a sentence, an idiom, a grammar note, an
   exercise or an interface text. Corrections are saved in their profile
   (profile.edits, applied by Content.applyEdits on sign-in), change nothing
   for other learners, and cannot be undone: a dialog says so before the
   editor opens and again before each save. Teachers and course authors see
   every correction with pg_content_edits() in R.
   ========================================================================== */
(function () {
  'use strict';
  var U = PG.util, h = U.h, E = PG.engine;
  var accepted = false;                 // the warning dialog, once per page load

  var KINDS = [['word', 'book'], ['sentence', 'chat'], ['idiom', 'quote'], ['topic', 'bulb'], ['exercise', 'puzzle'], ['ui', 'globe'], ['mine', 'pen']];

  /** The fields of an item, per language (langs: the languages shown). */
  function fieldsOf(c, kind, item, langs) {
    var f = [], romanLangs = c.languages.filter(function (l) { return l.roman; }).map(function (l) { return l.id; });
    if (kind === 'word' || kind === 'sentence') {
      langs.forEach(function (l) {
        if (kind === 'word' && item.langs.length && item.langs.indexOf(l) < 0 && !item.t[l]) return;
        f.push({ field: 't.' + l, lang: l, label: 'text' });
        f.push({ field: 'alt.' + l, lang: l, label: 'alt', list: true });
        if (romanLangs.indexOf(l) >= 0) f.push({ field: 'roman.' + l, lang: l, label: 'roman' });
      });
    } else if (kind === 'idiom') {
      f.push({ field: 'text', lang: item.lang, label: 'text' });
      if (romanLangs.indexOf(item.lang) >= 0) f.push({ field: 'roman', lang: item.lang, label: 'roman' });
      f.push({ field: 'example', lang: item.lang, label: 'example', long: true });
      langs.filter(function (l) { return l !== item.lang; }).forEach(function (l) {
        f.push({ field: 'meaning.' + l, lang: l, label: 'meaning', long: true });
        f.push({ field: 'literal.' + l, lang: l, label: 'literal' });
        f.push({ field: 'exampleTr.' + l, lang: l, label: 'exampleTr', long: true });
      });
    } else if (kind === 'topic') {
      langs.forEach(function (l) {
        f.push({ field: 'title.' + l, lang: l, label: 'title' });
        f.push({ field: 'note.' + l, lang: l, label: 'note', long: true });
        [0, 1, 2].forEach(function (i) { f.push({ field: 'rules.' + i + '.' + l, lang: l, label: 'rule', n: i + 1, long: true }); });
      });
    } else if (kind === 'exercise') {
      f.push({ field: 'prompt', lang: item.lang, label: 'prompt', long: true });
      f.push({ field: 'options', lang: item.lang, label: 'options', list: true });
      if (romanLangs.indexOf(item.lang) >= 0) f.push({ field: 'roman', lang: item.lang, label: 'roman' });
      langs.filter(function (l) { return l !== item.lang; }).forEach(function (l) {
        f.push({ field: 'q.' + l, lang: l, label: 'question', long: true });
        f.push({ field: 'tr.' + l, lang: l, label: 'translation', long: true });
      });
    } else if (kind === 'ui') {
      langs.forEach(function (l) { f.push({ field: l, lang: l, label: 'text', long: true }); });
    }
    return f;
  }

  /** Items of a kind matching a search (at most 60), each with a title line and a second line. */
  function search(c, kind, q, co) {
    var f = function (s) { return E.fold(String(s || '')); }, qq = f(q).trim();
    var has = function (vals) { return !qq || vals.some(function (v) { return v && f(v).indexOf(qq) >= 0; }); };
    var vals = function (o) { return Object.keys(o || {}).map(function (k) { var v = o[k]; return Array.isArray(v) ? v.join(' ') : v; }); };
    var out = [];
    function add(id, item, a, b) { if (out.length < 60) out.push({ id: id, item: item, a: a, b: b }); }
    if (kind === 'word') c.allWords.forEach(function (w) { if (has([w.id].concat(vals(w.t), vals(w.alt), vals(w.roman)))) add(w.id, w, w.t[co.target] || w.t.en, w.t[co.native] || w.t.en); });
    if (kind === 'sentence') c.sentences.forEach(function (s) { if (has([s.id].concat(vals(s.t)))) add(s.id, s, PG.Content.disp(s.t[co.target] || s.t.en, co.target), PG.Content.disp(s.t[co.native] || s.t.en, co.native)); });
    if (kind === 'idiom') c.idioms.forEach(function (i) { if (has([i.id, i.text, i.example].concat(vals(i.meaning), vals(i.literal)))) add(i.id, i, i.text, PG.i18n.ml(i.meaning, co.native)); });
    if (kind === 'topic') c.topics.forEach(function (tp) { if (has([tp.id].concat(vals(tp.title), vals(tp.note)))) add(tp.id, tp, PG.i18n.ml(tp.title, co.native), c.langName(tp.lang) + ' · ' + tp.kind + ' · ' + tp.level); });
    if (kind === 'exercise') c.exercises.forEach(function (e) { if (has([e.id, e.prompt].concat(e.options, vals(e.q), vals(e.tr)))) add(e.id, e, e.prompt || PG.i18n.ml(e.q, co.native), e.options.join(' · ')); });
    if (kind === 'ui') {
      var ui = c.ui, keys = Object.keys(ui.en || {}), cur = PG.i18n.get();
      keys.forEach(function (k) { if (has([k, ui.en[k], (ui[cur] || {})[k]])) add(k, { id: k }, (ui[cur] || {})[k] || ui.en[k], k); });
    }
    return out;
  }

  /** The warning dialog. cb(true) when the learner accepts. */
  function warn(ctx, cb) {
    var t = ctx.t;
    var box = h('input', { type: 'checkbox', id: 'pg-edit-ok' });
    var go = ctx.btn(t('edit.gate.go'), { kind: 'primary', icon: 'pen', disabled: true, onClick: function () { accepted = true; m.close(); cb(true); } });
    box.addEventListener('change', function () { go.disabled = !box.checked; });
    var m = PG.ui.modal(h('div.pg-edit-gate',
      h('div.pg-edit-gate-icon', U.svg(PG.icons.info)),
      h('h2.pg-h3.pg-edit-title', t('edit.gate.title')),
      h('ul.pg-edit-gate-list', ['only', 'final', 'others', 'authors'].map(function (k) { return h('li', t('edit.gate.' + k)); })),
      h('label.pg-edit-gate-check', box, h('span', t('edit.gate.check'))),
      h('div.pg-cta', ctx.btn(t('edit.gate.cancel'), { kind: 'ghost', onClick: function () { m.close(); cb(false); } }), go)),
      { dismissable: false });
  }

  /** The dialog before saving: the changes, old and new, and the reminder that they are final. */
  function confirmSave(ctx, changes, done) {
    var t = ctx.t;
    var box = h('input', { type: 'checkbox' });
    var ok = ctx.btn(t('edit.confirm.save'), { kind: 'danger', icon: 'check', disabled: true, onClick: function () { m.close(); done(); } });
    box.addEventListener('change', function () { ok.disabled = !box.checked; });
    var m = PG.ui.modal(h('div.pg-edit-confirm',
      h('h2.pg-h3.pg-edit-title', t('edit.confirm.title', { n: changes.length })),
      h('p.pg-muted', t('edit.confirm.body')),
      h('div.pg-edit-diff', changes.map(function (ch) {
        return h('div.pg-edit-diff-row', h('small', ch.label),
          h('del', { dir: 'auto' }, ch.old || '∅'), h('ins', { dir: 'auto' }, ch.value || '∅'));
      })),
      h('label.pg-edit-gate-check', box, h('span', t('edit.confirm.check'))),
      h('div.pg-cta', ctx.btn(t('edit.gate.cancel'), { kind: 'ghost', onClick: function () { m.close(); } }), ok)), { wide: true });
  }

  PG.views.editor = function (ctx) {
    var t = ctx.t, c = ctx.content, L = ctx.learner, co = ctx.course();
    var kind = ctx.params[0] && KINDS.some(function (k) { return k[0] === ctx.params[0]; }) ? ctx.params[0] : 'word';
    var st = U.store.get('editFilter', { q: '', all: false });
    var body = h('div.pg-edit-body');
    var open = null;
    function langsShown() {
      var base = kind === 'ui' ? [PG.i18n.get(), 'en'] : [co.target, co.native, 'en'];
      var all = kind === 'ui' ? PG.i18n.available() : c.enabled;
      return st.all ? all : base.filter(function (l, i, a) { return a.indexOf(l) === i && all.indexOf(l) >= 0; });
    }
    function langTag(l) { var lg = c.lang[l]; return h('span.pg-chip.is-mini', { style: ctx.langStyle(l) }, lg ? lg.tile : l); }
    function label(fd) {
      var k = 'edit.field.' + fd.label;
      return (fd.n ? t(k, { n: fd.n }) : t(k)) + (fd.lang ? ' · ' + c.langName(fd.lang) : '');
    }
    function isEdited(ref, field) { return L.edits().some(function (e) { return e.kind === kind && e.ref === ref && e.field === field; }); }

    function form(r) {
      var fields = fieldsOf(c, kind, r.item, langsShown());
      var inputs = fields.map(function (fd) {
        var v = c.editValue(kind, r.id, fd.field);
        var lg = c.lang[fd.lang] || {};
        var attrs = { 'data-field': fd.field, lang: lg.bcp47 || fd.lang || null, dir: lg.dir === 'rtl' ? 'rtl' : 'auto', 'aria-label': label(fd) };
        var inp = fd.long || String(v).length > 60 ? h('textarea.pg-input.pg-edit-input', Object.assign({ rows: Math.min(6, 1 + Math.ceil(String(v).length / 70)) }, attrs), v)
          : h('input.pg-input.pg-edit-input', Object.assign({ type: 'text', value: v }, attrs));
        inp.pgOld = v;
        return h('label.pg-edit-field' + (isEdited(r.id, fd.field) ? '.is-edited' : ''),
          h('span.pg-edit-label', fd.lang ? langTag(fd.lang) : null, label(fd), fd.list ? h('small.pg-muted', ' ' + t('edit.listHint')) : null,
            isEdited(r.id, fd.field) ? h('span.pg-chip.is-mini.is-info', t('edit.edited')) : null), inp);
      });
      var save = ctx.btn(t('edit.save'), { kind: 'primary', icon: 'check', onClick: function () {
        var changes = [];
        U.$$('.pg-edit-input', wrap).forEach(function (inp) {
          var v = inp.value.replace(/\s+$/, '').replace(/^\s+/, '');
          if (v !== inp.pgOld) {
            var fd = fields.filter(function (x) { return x.field === inp.getAttribute('data-field'); })[0];
            changes.push({ kind: kind, ref: r.id, field: fd.field, value: v, old: inp.pgOld, label: label(fd) });
          }
        });
        if (!changes.length) { PG.ui.toast(t('edit.nothing')); return; }
        if (kind === 'exercise' && changes.some(function (ch) { return ch.field === 'options' && U_split(ch.value).length < 1; })) { PG.ui.toast(t('edit.badOptions'), 'bad'); return; }
        confirmSave(ctx, changes, function () {
          L.addEdits(changes);
          if (PG.usage) PG.usage.track('content_edit', { kind: kind, n: changes.length });
          PG.ui.toast(t('edit.saved', { n: changes.length }), 'good', 3200);
          open = r.id; paint();
        });
      } });
      var wrap = h('div.pg-edit-form', h('div.pg-edit-fields', inputs),
        h('div.pg-cta', ctx.btn(t('edit.close'), { kind: 'ghost', onClick: function () { open = null; paint(); } }), save));
      return wrap;
    }
    function U_split(v) { return String(v || '').split('|').map(function (x) { return x.trim(); }).filter(Boolean); }

    function mine() {
      var list = L.edits().slice().reverse();
      if (!list.length) return h('p.pg-muted.pg-edit-empty', t('edit.mineEmpty'));
      return h('div',
        h('div.pg-cta', ctx.btn(t('edit.export'), { kind: 'ghost', icon: 'download', onClick: function () {
          U.download('polyglotr_content_edits_' + U.dayKey() + '.json', JSON.stringify({ schema: 'polyglotr/edits@1', curriculum: c.version, at: new Date().toISOString(), edits: L.edits() }, null, 1), 'application/json');
        } })),
        h('p.pg-muted.is-small', t('edit.mineLede', { n: list.length })),
        h('div.pg-edit-log', list.map(function (e) {
          return h('div.pg-edit-log-row', h('small', new Date(+e.at).toLocaleString(PG.i18n.locale()) + ' · ' + t('edit.kind.' + e.kind) + ' · ' + e.ref + ' · ' + e.field),
            h('del', { dir: 'auto' }, e.old || '∅'), h('ins', { dir: 'auto' }, e.value || '∅'));
        })));
    }

    var q = h('input.pg-input.is-search.pg-edit-search', { type: 'search', placeholder: t('edit.search'), value: st.q, 'aria-label': t('edit.search') });
    var allBox = h('input', { type: 'checkbox', checked: st.all || null });
    var tools = h('div.pg-edit-tools', q, h('label.pg-edit-all', allBox, h('span', t('edit.allLangs'))));
    q.addEventListener('input', U.debounce ? U.debounce(function () { st.q = q.value; U.store.set('editFilter', st); paint(); }, 180) : function () { st.q = q.value; paint(); });
    allBox.addEventListener('change', function () { st.all = allBox.checked; U.store.set('editFilter', st); paint(); });

    function paint() {
      U.clear(body);
      tools.style.display = kind === 'mine' ? 'none' : '';
      if (kind === 'mine') { body.appendChild(mine()); return; }
      var res = search(c, kind, st.q, co);
      body.appendChild(h('p.pg-muted.is-small', res.length >= 60 ? t('edit.more') : t('edit.found', { n: res.length })));
      body.appendChild(h('div.pg-edit-list', res.map(function (r) {
        var edited = L.edits().some(function (e) { return e.kind === kind && e.ref === r.id; });
        var row = h('button.pg-edit-row' + (open === r.id ? '.is-open' : ''), { type: 'button', 'data-ref': r.id, onclick: function () { open = open === r.id ? null : r.id; paint(); } },
          h('strong', { dir: 'auto' }, String(r.a || r.id)), h('span.pg-muted', { dir: 'auto' }, String(r.b || '')),
          edited ? h('span.pg-chip.is-mini.is-info', t('edit.edited')) : null, h('small.pg-muted.pg-edit-id', r.id));
        return open === r.id ? h('div.pg-edit-item', row, form(r)) : row;
      })));
    }
    var tabs = h('div.pg-tabs.pg-edit-tabs', { role: 'tablist' }, KINDS.map(function (k) {
      return h('a.pg-tab' + (k[0] === kind ? '.is-on' : ''), { href: '#/edit/' + k[0], role: 'tab', 'aria-selected': String(k[0] === kind) },
        U.svg(PG.icons[k[1]]), h('span', t('edit.tab.' + k[0])), k[0] === 'mine' && L.edits().length ? h('span.pg-chip.is-mini', String(L.edits().length)) : null);
    }));
    var page = h('div.pg-page.pg-editor',
      h('header.pg-page-head', h('div.pg-eyebrow.pg-reveal', U.svg(PG.icons.pen), t('edit.eyebrow')), h('h1.pg-h1.pg-reveal', t('edit.h1')), h('p.pg-lede.pg-reveal', t('edit.lede'))),
      h('div.pg-edit-warn.pg-card', U.svg(PG.icons.info), h('div', h('strong', t('edit.warnTitle')), h('p', t('edit.warnBody')))),
      tabs, tools, body);
    if (accepted) paint();
    else {
      body.appendChild(h('p.pg-muted', t('edit.gate.waiting')));
      setTimeout(function () { warn(ctx, function (ok) { if (ok) paint(); else ctx.go('settings'); }); }, 0);
    }
    return { el: page };
  };
  PG.editor = { fieldsOf: fieldsOf, search: search, reset: function () { accepted = false; } };
})();
