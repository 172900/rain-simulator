// 소리 값 표. 세기(밀도) 지점마다 한 벌씩 두고 사이는 이어서 쓴다. 바깥(out)과 창가(win)를 따로 둔다.
import { clamp, lerp } from './dsp.js';
import { TABLES } from './tables.js';

export const DEFAULT_VOICE = 'fine'; // fine: 지직거림을 없앤 판, dense: 1차 듣기 비교의 「나」(원인을 견줘 볼 때 쓴다)
export { TABLES };

const NUM = ['classic', 'sway', 'lean', 'gustDb', 'bandSway', 'bandFlutter', 'grain', 'grainRate', 'grainFar', 'grainHz', 'grainSpread', 'near', 'nearRate', 'nearHz', 'nearSpread', 'splash', 'plip', 'tap', 'verb', 'nearVerb', 'level', 'air', 'heavy'];
const LOG = new Set(['grainRate', 'grainHz', 'nearRate', 'nearHz', 'grainFar']); // 곱으로 이어야 자연스러운 값
const EQ = ['shelfHz', 'shelfDb', 'bodyHz', 'bodyDb'];

export const BASE = {
  classic: 0, sway: 0.5, lean: 0.3, gustDb: 1.5, bandSway: 0.3, bandFlutter: 0.3,
  grain: 0, grainRate: 1500, grainFar: 12, grainHz: 1400, grainSpread: 0.8,
  near: 0, nearRate: 4, nearHz: 1200, nearSpread: 0.7, splash: 0.3, plip: 0.04, tap: 0,
  verb: 0.12, nearVerb: 0.2, level: 0, air: 0, heavy: 0, tone: new Array(16).fill(0),
  oct: [-60, -60, -60, -60, -60, -60, -60, -60, -60],
  eq: { shelfHz: 5000, shelfDb: 0, bodyHz: 500, bodyDb: 0 },
};

// 프리셋이 밀도와 함께 정하는 속도(0~1). 손잡이로 여기서 벗어난 만큼만 음색이 바뀐다
const USUAL = [[0, 0.1], [0.25, 0.12], [0.5, 0.2], [0.7, 0.4], [0.85, 0.6], [1, 0.92]];
export function usualSpeed(d) {
  for (let k = 1; k < USUAL.length; k++) if (d <= USUAL[k][0]) return lerp(USUAL[k - 1][1], USUAL[k][1], (d - USUAL[k - 1][0]) / (USUAL[k][0] - USUAL[k - 1][0]));
  return USUAL[USUAL.length - 1][1];
}

const make = () => ({ ...BASE, oct: new Float64Array(9), tone: new Float64Array(16), eq: { ...BASE.eq }, octaveOn: true, density: 0, spN: 0 });
const A = make(); const B = make(); const OUT = make();

function blend(a, b, t, o) {
  for (const k of NUM) o[k] = LOG.has(k) && a[k] > 0 && b[k] > 0 ? a[k] * (b[k] / a[k]) ** t : lerp(a[k], b[k], t);
  for (let k = 0; k < 9; k++) o.oct[k] = 10 * Math.log10(lerp(10 ** (a.oct[k] / 10), 10 ** (b.oct[k] / 10), t) + 1e-12); // 한쪽이 꺼져 있어도 사이가 푹 꺼지지 않게 세기로 섞는다
  for (let k = 0; k < 16; k++) o.tone[k] = lerp(a.tone[k], b.tone[k], t);
  for (const k of EQ) o.eq[k] = lerp(a.eq[k], b.eq[k], t);
}

const full = new WeakMap();
const fill = (row) => {
  let f = full.get(row);
  if (!f) { f = { ...BASE, ...row, eq: { ...BASE.eq, ...row.eq }, oct: row.oct ?? BASE.oct }; full.set(row, f); }
  return f;
};

function at(rows, i, o) {
  let k = 1; while (k < rows.length - 1 && rows[k].i < i) k++;
  const a = rows[k - 1]; const b = rows[k] ?? a;
  blend(fill(a), fill(b), a === b ? 0 : clamp((i - a.i) / (b.i - a.i), 0, 1), o);
}

export function voiceAt(voice, density, spN, wind, drop, inside) {
  const t = typeof voice === 'object' ? voice : TABLES[voice] ?? TABLES[DEFAULT_VOICE];
  if (inside < 0.001) at(t.out, density, OUT); else if (inside > 0.999) at(t.win, density, OUT); else { at(t.out, density, A); at(t.win, density, B); blend(A, B, inside, OUT); }
  const o = OUT; const dev = spN - usualSpeed(density);
  // 표의 가장 여린 지점보다 비가 적으면 조용해지며 드물어진다
  const low = t.out[0].i;
  if (density < low) { const q = density / low; o.level += 20 * Math.log10(Math.max(q, 1e-3)) * 0.7; o.grainRate *= q; o.nearRate *= q; }
  o.grainRate *= 2 ** dev; o.grainHz *= 2 ** (0.45 * dev); o.nearHz *= 2 ** (0.3 * dev);
  for (let k = 5; k < 9; k++) o.oct[k] += dev * (k - 4) * 1.1;
  o.eq.shelfDb += dev * 1.5;
  const g = (clamp(drop, 0, 1) / 0.5) ** 1.4; o.near *= g; o.grain *= lerp(0.55, 1, Math.min(1, g)) * (g > 1 ? 1 + (g - 1) * 0.25 : 1);
  o.gustDb *= 1; o.sway *= 1 + wind * 0.4;
  o.octaveOn = o.oct.some((x) => x > -90) && o.classic < 0.999; o.density = density; o.spN = spN; o.inside = inside;
  return o;
}
