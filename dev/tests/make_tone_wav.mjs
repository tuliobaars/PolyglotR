// Writes a WAV file of a synthetic voice saying syllables with the given tones (46-tones.js synth), used as
// Chromium's fake microphone in the tone-coach test:  node dev/tests/make_tone_wav.mjs out.wav 4 [base Hz]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const T = require(path.join(root, 'srcjs', 'js', '46-tones.js'));
const [out, tones, base] = process.argv.slice(2);
let s = 7; const rng = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const syn = T.synth(String(tones || '4').split('').map(Number), { base: +base || 190, sr: 48000, pad: 0.35, noise: 0.002, rng });
const x = syn.samples, sr = syn.sr, buf = Buffer.alloc(44 + x.length * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + x.length * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28);
buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(x.length * 2, 40);
for (let i = 0; i < x.length; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767 * 1.6))), 44 + i * 2);
fs.writeFileSync(out, buf);
console.log(out, (x.length / sr).toFixed(2) + ' s');
