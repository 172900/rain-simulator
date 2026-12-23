// 장면마다 소리 값을 녹음 통계에 맞춰 JSON 으로 남긴다. 한 번에 하나씩 돌고, 장면 하나에 2~3분 걸린다.
// 쓰는 법: nice -n 15 node tools/sound/fit-scenes.mjs <결과.json> [장면,장면] [몇 번]
import fs from 'node:fs';
import { distance, fitRow, measure, targetOf } from './fit.mjs';
import { compare, misses } from './reference.mjs';

const [out, list = 'rain,monsoon,window,light,heavy', evals = '72'] = process.argv.slice(2);
const SPACE = {
  grain: [0.003, 0.09, 'log', 0.012], grainRate: [200, 9000, 'log', 1500], grainFar: [3, 60, 'log', 20], grainHz: [600, 8000, 'log', 2500], grainSpread: [0.4, 1.6],
  near: [0.004, 0.25, 'log', 0.05], nearRate: [0.6, 20, 'log', 4], nearHz: [700, 3500, 'log', 1300], bandSway: [0, 1.2], bandFlutter: [0, 1.6], sway: [0.05, 1.4],
};
const FIXED = { lean: 0.4, verb: 0.1, nearVerb: 0.16, nearSpread: 0.7, splash: 0.3, plip: 0.04 };
const done = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
for (const scene of list.split(',')) {
  const t = targetOf(scene); const t0 = performance.now(); let last = 0;
  const own = scene === 'window' ? { near: [0.01, 0.5, 'log', 0.12], nearRate: [1, 14, 'log', 4] } : {};
  const { row, loss } = fitRow(scene, t, { ...SPACE, ...own }, { ...FIXED, ...(scene === 'window' ? { tap: 0.75, plip: 0 } : {}) }, { evals: +evals, seed: 3, log: (u, f) => { if (u - last >= 60) { last = u; console.log(scene, u, f.toFixed(2)); } } });
  const other = [91, 92].map((s) => { const m = measure(row, scene, s); return { d: +distance(m, t).toFixed(1), miss: misses(compare(m, scene)) }; });
  done[scene] = { row, loss, other }; fs.writeFileSync(out, JSON.stringify(done, null, 1));
  console.log(scene, '끝', loss.toFixed(2), JSON.stringify(other), `${((performance.now() - t0) / 1000).toFixed(0)}초`, JSON.stringify(row));
}
