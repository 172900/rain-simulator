// 코드로 만드는 비의 값. 비의 양마다 한 벌씩 두고 사이는 이어서 쓴다. 장면마다의 음량 줄도 여기에 있다.
import { clamp, lerp } from './dsp.js';
import { TABLE } from './tables.js';

const NUM = ['sway', 'lean', 'gustDb', 'bandSway', 'bandFlutter', 'grain', 'grainRate', 'grainFar', 'grainHz', 'grainSpread', 'near', 'nearRate', 'nearHz', 'nearSpread', 'splash', 'plip', 'verb', 'nearVerb', 'level', 'air', 'heavy'];
const LOG = new Set(['grainRate', 'grainHz', 'nearRate', 'nearHz', 'grainFar']); // 곱으로 이어야 자연스러운 값

const BASE = {
  sway: 0.5, lean: 0.3, gustDb: 1.5, bandSway: 0.3, bandFlutter: 0.3,
  grain: 0, grainRate: 1500, grainFar: 12, grainHz: 1400, grainSpread: 0.8,
  near: 0, nearRate: 4, nearHz: 1200, nearSpread: 0.7, splash: 0.3, plip: 0.04,
  verb: 0.12, nearVerb: 0.2, level: 0, air: 0, heavy: 0, tone: new Array(16).fill(0),
  oct: [-60, -60, -60, -60, -60, -60, -60, -60, -60],
};

export const line = (p, x) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return lerp(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p[p.length - 1][1]; };
export const FEW = 0.25; // 이보다 비가 적으면 조용해지며 드물어진다
const few = (d) => (d < FEW ? 14 * Math.log10(Math.max(d / FEW, 1e-3)) : 0);
// 비의 양에 따른 음량(LUFS)
export const loudOut = (d) => line([[0.25, -26], [0.5, -21], [0.7, -18], [1, -15]], d) + few(d);
export const loudWin = (d) => line([[0.25, -32], [0.5, -27], [0.7, -24.5], [1, -21.5]], d) + few(d);

// 프리셋이 비의 양과 함께 정하는 속도(0~1). 손잡이로 여기서 벗어난 만큼만 음색이 바뀐다
export const usualSpeed = (d) => line([[0, 0.1], [0.25, 0.12], [0.5, 0.2], [0.7, 0.4], [0.85, 0.6], [1, 0.92]], d);

const make = () => ({ ...BASE, oct: new Float64Array(9), tone: new Float64Array(16), octaveOn: true });
const OUT = make(); const full = new WeakMap();
const fill = (row) => { let f = full.get(row); if (!f) { f = { ...BASE, ...row }; full.set(row, f); } return f; };

function blend(a, b, t, o) {
  for (const k of NUM) o[k] = LOG.has(k) && a[k] > 0 && b[k] > 0 ? a[k] * (b[k] / a[k]) ** t : lerp(a[k], b[k], t);
  for (let k = 0; k < 9; k++) o.oct[k] = 10 * Math.log10(lerp(10 ** (a.oct[k] / 10), 10 ** (b.oct[k] / 10), t) + 1e-12); // 한쪽이 꺼져 있어도 사이가 푹 꺼지지 않게 세기로 섞는다
  for (let k = 0; k < 16; k++) o.tone[k] = lerp(a.tone[k], b.tone[k], t);
}

// at: 표의 어느 자리를 쓰는가. 녹음과 섞을 때는 비의 양과 상관없이 장마비 자리만 쓰고 음량만 비의 양을 따른다
export function voiceAt(table, density, spN, wind, drop, at = density) {
  const { rows } = table ?? TABLE; let k = 1; while (k < rows.length - 1 && rows[k].i < at) k++;
  const a = rows[k - 1]; const b = rows[k] ?? a; const o = OUT; blend(fill(a), fill(b), a === b ? 0 : clamp((at - a.i) / (b.i - a.i), 0, 1), o);
  o.level += loudOut(density) - loudOut(Math.max(at, FEW)); const q = Math.min(1, density / FEW); o.grainRate *= q; o.nearRate *= q;
  const dev = spN - usualSpeed(density); o.grainRate *= 2 ** dev; o.grainHz *= 2 ** (0.45 * dev); o.nearHz *= 2 ** (0.3 * dev);
  for (let i = 5; i < 9; i++) o.oct[i] += dev * (i - 4) * 1.1;
  const g = (clamp(drop, 0, 1) / 0.5) ** 1.4; o.near *= g; o.grain *= lerp(0.55, 1, Math.min(1, g)) * (g > 1 ? 1 + (g - 1) * 0.25 : 1);
  o.sway *= 1 + wind * 0.4; o.octaveOn = o.oct.some((x) => x > -90);
  return o;
}
