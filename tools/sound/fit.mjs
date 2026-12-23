// 소리 값을 실제 녹음의 통계에 자동으로 맞춘다.
// 1) 옥타브 세기는 식으로 바로 푼다(바탕 잡음이 알갱이가 못 채운 만큼을 채운다).
// 2) 나머지(알갱이 수 · 크기 · 밝기 · 출렁임)는 CMA-ES 로 찾는다.
import { cma } from '../lib/cma.mjs';
import { REFERENCE } from './reference.mjs';
import { render, SCENES } from './render.mjs';
import { analyze, loudness, OCTAVES } from './stats.mjs';

const SEC = Number(process.env.SEC ?? 11.2);
const pow = (d) => 10 ** (d / 10);
const flat = (o) => ({ out: [{ i: 0, ...o }, { i: 1, ...o }], win: [{ i: 0, ...o }, { i: 1, ...o }] });
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// 녹음 여러 개의 가운데값을 과녁으로 삼는다. weights 로 어떤 녹음을 볼지 고른다
export function targetOf(scene, names) {
  const l = Object.entries(REFERENCE[scene]).filter(([n]) => !names || names.includes(n)).map(([, o]) => o);
  const t = {}; for (const k of ['burst', 'envKurt', 'envCv', 'near', 'far', 'slow', 'flutter100', 'kurt']) t[k] = median(l.map((o) => o[k]));
  // 125Hz 아래와 250Hz 는 거리의 차 소리와 바람이 섞인 녹음이 많다. 조용한 곳에서 잡은 녹음 쪽(아래 넷째 값)을 본다
  const quiet = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * 0.25)]; };
  t.shape = OCTAVES.map((_, i) => (i < 3 ? quiet : median)(l.map((o) => o.shape[i]))); t.modulation = l[0].modulation.map((_, i) => median(l.map((o) => o.modulation[i])));
  return t;
}

const params = (scene) => ({ ...SCENES[scene], wind: 0 });
const measure = (row, scene, seed = 7, solo = null) => { const r = render({ table: flat(row), scene, params: params(scene), seconds: SEC, seed, solo }); return { ...analyze(r.L, r.R), r }; };

let bedMatrix;
function bedPowers() { // 바탕 음역 하나를 켰을 때 각 옥타브에 생기는 세기
  if (bedMatrix) return bedMatrix;
  bedMatrix = OCTAVES.map((_, k) => measure({ oct: OCTAVES.map((__, j) => (j === k ? -30 : -200)), sway: 0, lean: 0, bandSway: 0, bandFlutter: 0, verb: 0 }, 'rain').oct.map((v) => pow(v + 30)));
  return bedMatrix;
}

// 알갱이와 가까운 방울이 만든 세기를 빼고 남은 만큼을 바탕으로 채운다
export function solveBed(row, scene, target, base = -34) {
  const T = target.shape.map((v) => pow(v + base)); const g = measure({ ...row, oct: OCTAVES.map(() => -200), octOff: true }, scene).oct.map(pow);
  const M = bedPowers(); const need = T.map((t, i) => Math.max(t - g[i], t * 0.02)); let x = OCTAVES.map((_, k) => need[k] / M[k][k]);
  for (let it = 0; it < 200; it++) {
    const y = OCTAVES.map((_, i) => x.reduce((a, v, k) => a + v * M[k][i], 0));
    x = x.map((v, k) => { let n = 0; let d = 0; for (let i = 0; i < 9; i++) { const w = 1 / T[i]; n += M[k][i] * need[i] * w * w; d += M[k][i] * y[i] * w * w; } return v * (n / d); });
  }
  const over = g.reduce((a, v, i) => a + Math.max(0, 10 * Math.log10(v / T[i])) ** 2, 0);
  const share = [4, 5, 6, 7].reduce((a, i) => a + Math.min(1, g[i] / T[i]), 0) / 4; // 1~8kHz 를 방울이 채운 몫
  return { oct: x.map((v) => +(10 * Math.log10(Math.max(v, 1e-9))).toFixed(2)), over, share };
}

const SCALE = { burst: 1.6, envKurt: 0.25, envCv: 0.006, near: 0.04, far: 0.03, slow: 0.015, flutter100: 0.15, kurt: 1.5 };
export function distance(s, t) {
  let c = 0; for (const k of ['burst', 'envKurt', 'envCv', 'near', 'far', 'slow', 'flutter100']) { const a = k === 'envKurt' ? Math.log(s[k] / t[k]) / 0.07 : (s[k] - t[k]) / SCALE[k]; c += Math.min(9, a * a); }
  for (let i = 0; i < 8; i++) c += 0.25 * Math.min(9, ((Math.sqrt(s.modulation[i]) - Math.sqrt(t.modulation[i])) / 0.03) ** 2);
  for (let i = 1; i < 9; i++) c += 0.3 * Math.min(16, ((s.shape[i] - t.shape[i]) / 1.5) ** 2);
  return c;
}

export function fitRow(scene, target, space, fixed = {}, { evals = 160, seed = 1, log, share = 0 } = {}) {
  const keys = Object.keys(space); const dec = (x) => { const o = { ...fixed }; keys.forEach((k, i) => { const [a, b, mode] = space[k]; o[k] = mode === 'log' ? a * (b / a) ** x[i] : a + (b - a) * x[i]; }); return o; };
  const x0 = keys.map((k) => { const [a, b, mode, at] = space[k]; const v = at ?? (mode === 'log' ? Math.sqrt(a * b) : (a + b) / 2); return mode === 'log' ? Math.log(v / a) / Math.log(b / a) : (v - a) / (b - a); });
  // 씨앗 하나로만 재면 우연히 잘 나온 소리에 맞춰진다. 둘의 평균을 본다
  const loss = (x) => { const row = dec(x); const b = solveBed(row, scene, target); const full = { ...row, oct: b.oct }; return (distance(measure(full, scene, 7), target) + distance(measure(full, scene, 21), target)) / 2 + b.over * 0.5 + 60 * Math.max(0, share - b.share); };
  const best = cma(x0, loss, { evals, seed, sigma: 0.22, log }); const row = dec(best.x); row.oct = solveBed(row, scene, target).oct;
  return { row, loss: best.f };
}

// 표 한 줄의 크기를 정해진 음량(LUFS)에 맞춘다
export function setLoudness(row, scene, lufs) {
  let level = row.level ?? 0;
  for (let k = 0; k < 2; k++) { const r = render({ table: flat({ ...row, level }), scene, params: params(scene), seconds: SEC, seed: 5 }); level += lufs - loudness(r.L, r.R); }
  return { ...row, level: +level.toFixed(2) };
}

export { flat, measure };
