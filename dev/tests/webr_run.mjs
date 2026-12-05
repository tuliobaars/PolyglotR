// Run an R script in webR (R compiled to WebAssembly) with project files mounted.
// Usage: node dev/tests/webr_run.mjs <script.R> [file|dir ...] [--out=file] [--outdir=dir] [--env=KEY=VALUE]
// Paths are relative to the package root; directories are mounted recursively.
import { WebR } from 'webr';
import fs from 'fs';
import path from 'path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
let argv = process.argv.slice(2), outs = [], outdirs = [], envs = [];
argv = argv.filter(a => {
  if (a.startsWith('--out=')) { outs.push(a.slice(6)); return false; }
  if (a.startsWith('--outdir=')) { outdirs.push(a.slice(9)); return false; }
  if (a.startsWith('--env=')) { envs.push(a.slice(6)); return false; }
  return true;
});
const [script, ...inputs] = argv;
const files = [];
const walk = p => { const full = path.join(root, p); if (fs.statSync(full).isDirectory()) fs.readdirSync(full).forEach(f => { if (f !== 'node_modules' && f !== '_shots') walk(path.join(p, f)); }); else files.push(p); };
[script, ...inputs].forEach(walk);
const webR = new WebR();
await webR.init();
const made = new Set();
const mk = async p => { let cur = ''; for (const d of p.split('/').slice(0, -1)) { cur += '/' + d; if (!made.has(cur)) { made.add(cur); try { await webR.FS.mkdir('/home/web_user' + cur); } catch (e) {} } } };
for (const f of files) { await mk(f); await webR.FS.writeFile('/home/web_user/' + f, new Uint8Array(fs.readFileSync(path.join(root, f)))); }
const shelter = await new webR.Shelter();
const setenv = envs.map(e => { const i = e.indexOf('='); return `Sys.setenv(${JSON.stringify(e.slice(0, i))} = ${JSON.stringify(e.slice(i + 1))}); `; }).join('');
const res = await shelter.captureR(`setwd('/home/web_user'); ${setenv}tryCatch(source('${script}', echo = FALSE), error = function(e) cat('R ERROR:', conditionMessage(e), '\n'))`, { captureStreams: true, captureConditions: true });
for (const o of res.output) {
  if (o.type === 'stdout') console.log(o.data);
  else if (o.type === 'stderr') console.error(o.data);
  else if (o.type === 'warning' || o.type === 'error') {
    let m = '';
    try { const msg = await o.data.get('message'); m = (await msg.toJs()).values.join(' '); } catch (e) { m = '(condition)'; }
    console.error(o.type.toUpperCase() + ':', m);
  }
}
const pull = async (p) => {
  const node = await webR.FS.lookupPath('/home/web_user/' + p);
  if (node.isFolder) { for (const name of Object.keys(node.contents || {})) await pull(p + '/' + name); }
  else { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), Buffer.from(await webR.FS.readFile('/home/web_user/' + p))); }
};
for (const o of [...outs, ...outdirs]) { try { await pull(o); } catch (e) { console.error('could not export', o, e.message); } }
shelter.purge();
process.exit(0);
