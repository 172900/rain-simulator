// 자동 맞춤(da)이 아닌 후보 셋을 만든다. 결과는 fit-scenes.mjs 와 같은 꼴의 JSON.
//   keep : 지금 소리의 잡음은 그대로 두고 음역 균형 · 좌우 · 흔들림만 고친다
//   dense: 잔방울이 촘촘히 모여 소리의 결이 된다. 또렷한 방울은 드물고 작다
//   drops: 또렷한 톡톡을 앞에 세운다
// 쓰는 법: nice -n 15 node tools/sound/fit-others.mjs <후보> <결과.json> [장면,장면] [da.json]
import fs from 'node:fs';
import { cma } from '../lib/cma.mjs';
import { distance, fitRow, measure, solveBed, targetOf } from './fit.mjs';
import { compare, misses, rangeOf } from './reference.mjs';

const [kind, out, list = 'rain,monsoon,window,light,heavy', base] = process.argv.slice(2);
const done = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
const RATE = { light: 1600, rain: 4500, heavy: 6500, monsoon: 9000, window: 2600 };
const low = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * q)]; };

function keep(scene) {
  if (scene === 'window') { // 방 안은 처음 판의 먹먹한 모양을 녹음 쪽으로 반만 옮긴다
    const t = targetOf(scene); const was = [-30, -18, -11.2, -3.6, 0, -4.9, -14.4, -23.9, -29.9];
    const target = { ...t, shape: t.shape.map((v, i) => (v + was[i]) / 2) };
    const row = { sway: 0.5, lean: 0.4, bandSway: 0.4, bandFlutter: 0.3, grain: 0.0045, grainRate: 500, grainFar: 8, grainHz: 1100, grainSpread: 0.7, near: 0.035, nearRate: 1.6, nearHz: 1300, tap: 0.75, splash: 0.2, plip: 0, verb: 0.12, nearVerb: 0.2 };
    return { ...row, oct: solveBed(row, scene, target).oct };
  }
  const fixed = { classic: 1, sway: 0.45, lean: 0.4, grainRate: 1400, grainFar: 14, grainHz: 2200, grainSpread: 0.9, near: 0.012, nearRate: 1.5, nearHz: 1300, splash: 0.2, plip: 0.02, verb: 0.08, nearVerb: 0.14 };
  const dec = (x) => ({ ...fixed, grain: 0.012 * 2 ** (x[4] * 2 - 1), eq: { shelfHz: 3200 * 3 ** x[0], shelfDb: -8 * x[1], bodyHz: 300 * 3 ** x[2], bodyDb: 6 * x[3] } });
  const [lo, hi] = [0, 1].map((k) => Array.from({ length: 9 }, (_, i) => rangeOf(scene, 'shape', i)[k]));
  const loss = (x) => { const s = measure(dec(x), scene); let c = 0; for (let i = 1; i < 9; i++) { const v = s.shape[i]; c += (Math.max(0, lo[i] - v) + Math.max(0, v - hi[i])) ** 2 + 0.006 * (v - (lo[i] + hi[i]) / 2) ** 2; } return c + (x[1] ** 2 + x[3] ** 2) * 4; };
  return dec(cma([0.5, 0.45, 0.4, 0.4, 0.5], loss, { evals: 60, seed: 2, sigma: 0.2 }).x);
}

function dense(scene) {
  const t = targetOf(scene); const rows = Object.values(JSON.parse(fs.readFileSync(new URL('./reference.json', import.meta.url), 'utf8'))[scene]);
  const target = { ...t, burst: low(rows.map((o) => o.burst), 0.2), envKurt: low(rows.map((o) => o.envKurt), 0.25) };
  const space = { grain: [0.006, 0.12, 'log', 0.03], grainHz: [700, 7000, 'log', 2600], grainSpread: [0.6, 1.7], grainFar: [8, 60, 'log', 25], bandSway: [0, 1], bandFlutter: [0, 1.2], sway: [0.1, 1.2] };
  return fitRow(scene, target, space, { grainRate: RATE[scene], lean: 0.45, verb: 0.1, nearVerb: 0.16, near: scene === 'window' ? 0.09 : 0.018, nearRate: scene === 'window' ? 2 : 1.3, tap: scene === 'window' ? 0.75 : 0, nearHz: 1400, nearSpread: 0.6, splash: 0.2, plip: 0.03 }, { evals: 60, seed: 4, share: 0.75 }).row;
}

function drops(scene) { // 자동 맞춤에서 시작해 가까운 방울을 자주, 크게. 튀는 정도가 녹음 가운데 가장 튀는 것과 같아질 때까지만 키운다
  const d = JSON.parse(fs.readFileSync(base, 'utf8'))[scene].row; const n = { light: 5, rain: 10, heavy: 13, monsoon: 15, window: 7 }[scene]; const top = rangeOf(scene, 'burst')[1]; const t = targetOf(scene);
  const make = (near) => { const row = { ...d, near, nearRate: Math.max(d.nearRate, n), nearHz: 1350, nearSpread: 0.75, splash: 0.45, plip: scene === 'window' ? 0 : 0.1, grain: d.grain * 0.9 }; return { ...row, oct: solveBed(row, scene, t).oct }; };
  let lo = 0.01; let hi = 0.5; for (let k = 0; k < 7; k++) { const m = Math.sqrt(lo * hi); if (measure(make(m), scene).burst > top) hi = m; else lo = m; }
  return make(lo);
}

for (const scene of list.split(',')) {
  const t0 = performance.now(); const row = { keep, dense, drops }[kind](scene);
  const other = [91, 92].map((s) => { const m = measure(row, scene, s); return { d: +distance(m, targetOf(scene)).toFixed(1), miss: misses(compare(m, scene)) }; });
  done[scene] = { row, other }; fs.writeFileSync(out, JSON.stringify(done, null, 1));
  console.log(kind, scene, JSON.stringify(other), `${((performance.now() - t0) / 1000).toFixed(0)}초`, JSON.stringify(row));
}
