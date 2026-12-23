// 맞춘 결과(JSON)를 모아 엔진이 읽는 src/audio/engine/tables.js 를 쓴다. 장면마다 음량도 여기서 맞춘다.
// 쓰는 법: nice -n 15 node tools/sound/build-tables.mjs 이름=결과.json [이름=결과.json …]
import fs from 'node:fs';
import { solveBed, targetOf } from './fit.mjs';
import { PRESETS, render } from './render.mjs';
import { loudness } from './stats.mjs';

const OUT = [['light', 0.25, -26], ['rain', 0.5, -21], ['heavy', 0.7, -18], ['monsoon', 1, -15]]; // 장면, 밀도, 음량(LUFS)
const WIN = [['light', 0.25, -32], ['rain', 0.5, -27], ['heavy', 0.7, -24.5], ['monsoon', 1, -21.5]];
const round = (v) => (typeof v === 'number' ? +v.toPrecision(4) : Array.isArray(v) ? v.map((x) => +x.toFixed(1)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])));

function level(row, preset, indoor, lufs) {
  let l = 0;
  for (let k = 0; k < 2; k++) {
    const one = { ...row, level: l }; const flat = [{ i: 0, ...one }, { i: 1, ...one }];
    const r = render({ table: { out: flat, win: flat }, params: { ...PRESETS[preset], wind: 0, indoor }, seconds: 8, seed: 5 }); l += lufs - loudness(r.L, r.R);
  }
  return +l.toFixed(1);
}

const tables = {};
for (const arg of process.argv.slice(2)) {
  const [name, file] = arg.split('='); const fit = JSON.parse(fs.readFileSync(file, 'utf8')); if (name !== 'keep') for (const s of Object.keys(fit)) fit[s].row.oct = solveBed(fit[s].row, s, targetOf(s)).oct; const have = OUT.filter(([s]) => fit[s]);
  const out = have.map(([s, i, lufs]) => ({ i, ...round(fit[s].row), level: level(fit[s].row, s, 0, lufs) }));
  const mid = fit.rain.row; const w = fit.window.row;
  // 창가는 보통비 녹음만 있다. 다른 세기는 바깥에서 방울 수와 밝기가 바뀌는 비율을 그대로 따른다
  const win = WIN.filter(([s]) => fit[s]).map(([s, i, lufs]) => {
    const o = fit[s].row; const q = (k, p) => ((o[k] || 1) / (mid[k] || 1)) ** p;
    const row = { ...w, grainRate: w.grainRate * Math.min(4, Math.max(0.3, q('grainRate', 0.8))), nearRate: w.nearRate * Math.min(3, Math.max(0.4, (i / 0.5) ** 1.2)), grainHz: w.grainHz * Math.min(1.3, Math.max(0.75, q('grainHz', 0.3))) };
    return { i, ...round(row), level: level(row, s, 1, lufs) };
  });
  tables[name] = { out, win }; console.log(name, '바깥', out.map((r) => r.level).join(' '), '창가', win.map((r) => r.level).join(' '));
}
const line = (rows) => rows.map((r) => `      ${JSON.stringify(r)},`).join('\n');
const text = Object.entries(tables).map(([n, t]) => `  ${n}: {\n    out: [\n${line(t.out)}\n    ],\n    win: [\n${line(t.win)}\n    ],\n  },`).join('\n');
fs.writeFileSync(new URL('../../src/audio/engine/tables.js', import.meta.url), `// 자동으로 만든 값(tools/sound/build-tables.mjs). 손으로 고치지 말고 다시 맞춘다.\n// i 는 비의 세기(밀도). out 은 바깥, win 은 창가. 값의 뜻은 voices.js 의 BASE 와 docs/소리.md 를 본다.\nexport const TABLES = {\n${text}\n};\n`);
