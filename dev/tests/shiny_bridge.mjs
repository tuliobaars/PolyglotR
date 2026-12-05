// A stand-in for the Shiny runtime, for testing the Shiny mode without a local R.
//
// The REAL package code (R/*.R, with jsonlite replaced by dev/tests/mock_json.R) runs in
// webR (R compiled to WebAssembly). This server plays the part of Shiny:
//   GET  /                 the page app_ui() renders (same mount point and assets) plus a tiny
//                          window.Shiny shim: setInputValue('pg_msg', ...) -> POST /msg, and the
//                          reply goes to the 'pg-msg' custom message handler, exactly the path
//                          input$pg_msg -> pg_handle() -> session$sendCustomMessage('pg-msg') takes.
//   POST /msg              one input$pg_msg value; header x-sid = Shiny session (one state each)
//   GET  /archive          the administrators' archive download (pg_archive), when authorised
//   POST /r                (tests only) evaluate R code in the server and return the printed output
// Usage: node dev/tests/shiny_bridge.mjs [--port=8765] [--data=/tmp/pg-bridge] [--admin=teach]
//        [--legacy=user_data/users.json]   (copied in as <data>/users.json before pg_config())
import { WebR } from 'webr';
import http from 'http';
import fs from 'fs';
import path from 'path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const PORT = +arg('port', 8765), ADMIN = arg('admin', 'teach'), LEGACY = arg('legacy', '');
const DATA = '/home/web_user/data';

const webR = new WebR();
await webR.init();
const put = async (rel, dest) => {
  const src = path.join(root, rel); const to = '/home/web_user/' + (dest || rel);
  let cur = ''; for (const d of to.split('/').slice(1, -1)) { cur += '/' + d; try { await webR.FS.mkdir(cur); } catch (e) { /* exists */ } }
  await webR.FS.writeFile(to, new Uint8Array(fs.readFileSync(src)));
};
for (const f of fs.readdirSync(path.join(root, 'R'))) if (f.endsWith('.R')) await put('R/' + f);
for (const f of ['curriculum.json', 'check_keys.tsv']) await put('inst/extdata/' + f);
const picDir = path.join(root, 'inst', 'extdata', 'pictures');              // word photos, served like addResourcePath()
for (const f of fs.existsSync(picDir) ? fs.readdirSync(picDir) : []) if (/\.(jpe?g|png|webp)$/i.test(f)) await put('inst/extdata/pictures/' + f);
await put('dev/tests/mock_json.R');
await put('DESCRIPTION');
if (LEGACY) await put(LEGACY, 'data/users.json');

const shelter = await new webR.Shelter();
const R = async (code) => {
  const res = await shelter.captureR(code, { captureStreams: true, captureConditions: false });
  const out = res.output.filter(o => o.type === 'stdout' || o.type === 'stderr').map(o => o.data).join('\n');
  let val = null; try { val = await res.result.toJs(); } catch (e) { /* not convertible */ }
  return { out, val };
};
// the package code, with jsonlite:: pointed at the stand-in parser
const boot = await R(`
  setwd('/home/web_user'); source('dev/tests/mock_json.R')
  for (f in sort(list.files('R', pattern = '[.]R$', full.names = TRUE)))
    eval(parse(text = gsub('jsonlite::', 'mockjson_', readLines(f, encoding = 'UTF-8'), fixed = TRUE), encoding = 'UTF-8'), envir = globalenv())
  cfg <- pg_config(curriculum_dir = 'inst/extdata', data_dir = '${DATA}', admin_code = '${ADMIN}')
  .states <- new.env()
  .bridge <- function(sid, raw) {
    if (is.null(.states[[sid]])) assign(sid, pg_new_state(), envir = .states)
    out <- pg_handle(raw, .states[[sid]], cfg, user = NULL, token = sid)
    if (is.null(out)) "" else pg_to_json(out)
  }
  cat('PolyglotR server code loaded | curriculum', cfg$version, '| check keys', nrow(cfg$keys), '\n')
  cat('profiles on start:', length(list.files(file.path(cfg$data_dir, 'profiles'))), '\n')
`);
console.log(boot.out.trim());

// one R call at a time (Shiny runs each session's observers in order; webR is single-threaded)
let chain = Promise.resolve();
const serial = fn => (chain = chain.then(fn, fn));
const handle = (sid, raw) => serial(async () => {
  await webR.objs.globalEnv.bind('.sid', sid);
  await webR.objs.globalEnv.bind('.raw', raw);
  const r = await shelter.captureR('.bridge(.sid, .raw)', { captureStreams: true });
  const txt = (await r.result.toJs()).values[0];
  const err = r.output.filter(o => o.type === 'stderr').map(o => o.data).join('\n');
  if (err) console.error('[R]', err);
  return txt;
});

const www = path.join(root, 'inst', 'app', 'www');
const SHIM = `
<script>
/* Shiny stand-in (dev/tests/shiny_bridge.mjs): same calls the real runtime offers the front-end */
(function () {
  var sid = 's' + Math.random().toString(36).slice(2, 10), handlers = {}, connected = true;
  window.__bridge = { sid: sid, sent: [], received: [], drop: function () { connected = false; document.dispatchEvent(new Event('shiny:disconnected')); },
    restore: function () { connected = true; document.dispatchEvent(new Event('shiny:connected')); } };
  window.Shiny = {
    shinyapp: { isConnected: function () { return connected; } },
    addCustomMessageHandler: function (name, fn) { handlers[name] = fn; },
    setInputValue: function (name, value) {
      if (name !== 'pg_msg' || !connected) return;
      window.__bridge.sent.push(JSON.parse(value).kind);
      fetch('/msg', { method: 'POST', headers: { 'x-sid': sid, 'content-type': 'application/json' }, body: value })
        .then(function (r) { return r.text(); })
        .then(function (txt) { if (txt && connected) { window.__bridge.received.push(txt.length); handlers['pg-msg']({ json: txt }); } });
    }
  };
  setTimeout(function () { document.dispatchEvent(new Event('shiny:connected')); }, 30);
})();
</script>`;
// the markup app_ui() produces (R/ui.R), with the shim in place of shiny.js
const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark"><title>PolyglotR · Languages, learned.</title>
<link rel="stylesheet" href="polyglotr-assets/polyglotr.css">${SHIM}</head><body>
<div id="polyglotr" data-mode="shiny"></div>
<div class="pg-hidden-downloads" style="display:none"><a id="pg_archive" class="shiny-download-link" href="/archive" download>Download archive</a></div>
<script src="polyglotr-assets/polyglotr.js"></script></body></html>`;

const admins = new Set();
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
    if (req.method === 'GET' && url.pathname.startsWith('/polyglotr-assets/')) {
      const f = path.join(www, path.basename(url.pathname));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': f.endsWith('.css') ? 'text/css' : 'text/javascript' });
      return res.end(fs.readFileSync(f));
    }
    if (req.method === 'GET' && url.pathname.startsWith('/polyglotr-pictures/')) {
      const f = path.join(picDir, path.basename(decodeURIComponent(url.pathname)));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': f.endsWith('.png') ? 'image/png' : 'image/jpeg' });
      return res.end(fs.readFileSync(f));
    }
    const body = await new Promise(ok => { let b = ''; req.setEncoding('utf8'); req.on('data', c => (b += c)); req.on('end', () => ok(b)); });
    if (req.method === 'POST' && url.pathname === '/msg') {
      const sid = String(req.headers['x-sid'] || 'anon').replace(/[^A-Za-z0-9]/g, '');
      const out = await handle(sid, body);
      try { const m = JSON.parse(body); if (m.kind === 'class' && out.includes('"ok":true')) admins.add(sid); } catch (e) { /* ignore */ }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }); return res.end(out);
    }
    if (req.method === 'POST' && url.pathname === '/r') {
      const r = await serial(() => R(body));
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end(r.out);
    }
    if (req.method === 'GET' && url.pathname === '/archive') {
      if (!admins.size) { res.writeHead(403); return res.end('Not authorised. Open the class dashboard with the admin code first.'); }
      const made = await serial(() => R(`tryCatch({ pg_archive('${DATA}', file = '/home/web_user/archive.tar.gz'); cat('ok') }, error = function(e) cat('R ERROR:', conditionMessage(e)))`));
      if (made.out.trim() !== 'ok') { console.error('[archive]', made.out); res.writeHead(500); return res.end(made.out); }
      const buf = Buffer.from(await webR.FS.readFile('/home/web_user/archive.tar.gz'));
      res.writeHead(200, { 'content-type': 'application/gzip', 'content-disposition': 'attachment; filename="polyglotr-archive.tar.gz"' });
      return res.end(buf);
    }
    res.writeHead(404); res.end();
  } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(500); res.end(String(e)); }
});
server.listen(PORT, () => console.log('bridge listening on http://localhost:' + PORT));
