// fit-texture.mjs 로 맞춘 장면들을 한 목소리로 묶어 src/audio/engine/tables.js 에 넣는다. 장면마다 음량도 여기서 맞춘다.
// 쓰는 법: nice -n 15 node tools/sound/add-voice.mjs <이름> <결과.json …> [--keep 남길,목소리]
import fs from 'node:fs';
import { TABLES } from '../../src/audio/engine/tables.js';
import { PRESETS, render } from './render.mjs';
import { loudness } from './stats.mjs';

const OUT = { 0.25: ['light', -26], 0.5: ['rain', -21], 0.7: ['heavy', -18], 1: ['monsoon', -15] }; // 비의 양: 장면, 음량(LUFS)
const WIN = { 0.25: ['light', -32], 0.5: ['rain', -27], 0.7: ['heavy', -24.5], 1: ['monsoon', -21.5] };
const args = process.argv.slice(2); const k = args.indexOf('--keep'); const keep = k < 0 ? Object.keys(TABLES) : args.splice(k, 2)[1].split(','); const [name, ...files] = args; const fits = files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const round = (v) => (typeof v === 'number' ? +v.toPrecision(4) : Array.isArray(v) ? v.map((x) => +x.toFixed(1)) : Object.fromEntries(Object.entries(v).map(([q, x]) => [q, round(x)])));
const out = fits.filter((f) => f.place === 'out').sort((a, b) => a.i - b.i); const win = fits.find((f) => f.place === 'win'); const shape = round({ out: out.find((f) => f.i === 0.5).shape, win: win.shape });
function level(row, [preset, lufs], indoor) { let l = 0; for (let n = 0; n < 2; n++) { let sum = 0; for (const seed of [5, 7, 11]) { const one = { ...row, level: l }; const r = render({ table: { out: [one], win: [one], shape }, params: { ...PRESETS[preset], wind: 0, indoor }, seconds: 8, seed }); sum += loudness(r.L, r.R); } l += lufs - sum / 3; } return +l.toFixed(1); }
const near = { near: 0, nearRate: 1.3, nearHz: 1400, nearSpread: 0.6, tap: 0 }; // 바깥에서 눈에 보이는 가까운 방울. 크기는 아래에서 비의 크기에 맞춘다
const peakOf = (row, [preset]) => { const r = render({ table: { out: [row], win: [row], shape }, params: { ...PRESETS[preset], wind: 0, indoor: 0 }, seconds: 20, seed: 5, solo: ['near'] }); let m = 0; for (const x of r.L) m = Math.max(m, Math.abs(x)); return 20 * Math.log10(m); };
const rows = out.map((f) => { const to = OUT[f.i]; const row = { ...f.row, ...near, near: 0.01 }; row.level = level({ ...row, near: 0 }, to, 0); row.near *= 10 ** ((to[1] + 5 - peakOf(row, to)) / 20); return { ...round(row), i: f.i, level: level(row, to, 0) }; }); // 가장 큰 방울의 봉우리가 비의 크기보다 5dB 위
const wins = Object.entries(WIN).map(([i, to]) => { const m = (+i / 0.5); const row = { ...win.row, grainRate: win.row.grainRate * m ** 1.2, nearRate: win.row.nearRate * m ** 1.1 }; return { ...round(row), i: +i, level: level(row, to, 1) }; }); // 창가 녹음은 보통비 하나라, 다른 세기는 방울 수만 바꾼다
wins.sort((a, b) => a.i - b.i);
const all = Object.fromEntries(Object.entries(TABLES).filter(([n]) => keep.includes(n))); all[name] = { shape, out: rows, win: wins };
const line = (l) => l.map((r) => `      ${JSON.stringify({ ...r, i: +r.i })},`).join('\n'); const text = Object.entries(all).map(([n, t]) => `  ${n}: {\n${t.shape ? `    shape: ${JSON.stringify(t.shape)},\n` : ''}    out: [\n${line(t.out)}\n    ],\n    win: [\n${line(t.win)}\n    ],\n  },`).join('\n');
fs.writeFileSync(new URL('../../src/audio/engine/tables.js', import.meta.url), `// 자동으로 만든 값(tools/sound/add-voice.mjs). 손으로 고치지 말고 다시 맞춘다.\n// i 는 비의 세기(밀도). out 은 바깥, win 은 창가. 값의 뜻은 voices.js 의 BASE 와 docs/소리.md 를 본다.\nexport const TABLES = {\n${text}\n};\n`);
console.log(name, '바깥', rows.map((r) => r.level).join(' '), '창가', wins.map((r) => r.level).join(' '));
