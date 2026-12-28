// 창가 소리의 후보를 견주는 표. 되풀이 · 좌우 · 음색 · 흔들림 · 튀는 정도를 같은 방법으로 잰다(보통비, 바람 끔, 씨앗 셋으로 30초씩 뽑아 평균. 되풀이는 가장 큰 값).
// 쓰는 법: node tools/sound/window.mjs [--only half,drip] [이름=파일.wav@시작@길이 …]   덧붙인 파일(원본 녹음 따위)도 같은 표에 넣는다
import { readWav } from '../lib/wav.mjs'; import { fft } from '../../src/audio/engine/fft.js'; import { render, PRESETS } from './render.mjs'; import { SR, analyze, repeat } from './stats.mjs';

const ALL = { first: '지금(처음 판)', fresh: '㉠ 처음 판의 음색, 되풀이 없음', full: '㉡ ㉠ + 낮은 울림 + 높은 결', tape: '㉢ 툴롱 창가 녹음', half: '① 방 안과 열린 창의 가운데', drip: '② ① + 물방울', shut: '③ 방 안 쪽 + 물방울', ajar: '④ 열린 창 쪽 + 물방울' };
const args = process.argv.slice(2); const only = args[0] === '--only' ? args.splice(0, 2)[1].split(',') : Object.keys(ALL); const NAMES = Object.fromEntries(only.map((k) => [k, ALL[k]])); const SEC = 30; const SEEDS = [3, 7, 11]; const calm = { wind: 0, drop: 0.5 };
const corr = (a, b) => { let x = 0; let p = 0; let q = 0; for (let i = 0; i < a.length; i++) { x += a[i] * b[i]; p += a[i] * a[i]; q += b[i] * b[i]; } return x / Math.sqrt(p * q + 1e-30); };
// 0.5~15초 어긋난 자기 자신과 가장 닮은 곳 [초, 상관]. 2초가 아닌 다른 간격으로 도는 것도 잡는다
function loop(x) { const N = 2 ** Math.ceil(Math.log2(x.length * 2)); const re = new Float64Array(N); const im = new Float64Array(N); re.set(x); fft(re, im); for (let i = 0; i < N; i++) { re[i] = re[i] ** 2 + im[i] ** 2; im[i] = 0; } fft(re, im, true); let best = [0, 0]; for (let k = SR / 2; k < Math.min(15 * SR, x.length / 2 + 1); k++) { const r = (re[k] / re[0]) * (x.length / (x.length - k)); if (r > best[1]) best = [k / SR, r]; } return best; }
const f = (v, d = 1) => v.toFixed(d).replace(/^-(0\.0*)$/, '$1');

console.log(`| 소리 | 2초 되풀이 | 가장 닮은 어긋남(0.5~15초) | 좌우 상관 | 125Hz | 8kHz | 100ms 흔들림 | 튀는 정도 |\n|---|--:|--:|--:|--:|--:|--:|--:|`);
const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length;
const row = (name, list) => { const a = list.map(([L, R]) => analyze(L, R)); const [at, r] = list.map(([L]) => loop(L)).sort((p, q) => q[1] - p[1])[0]; console.log(`| ${name} | ${f(Math.max(...list.map(([L]) => repeat(L, 2))), 2)} | ${f(r, 2)} (${f(at, 1)}초) | ${f(mean(list.map(([L, R]) => corr(L, R))), 2)} | ${f(mean(a.map((x) => x.shape[1])))}dB | ${f(mean(a.map((x) => x.shape[7])))}dB | ${f(mean(a.map((x) => x.flutter100)), 2)}dB | ${f(mean(a.map((x) => x.burst)))}dB |`); };
for (const [k, name] of Object.entries(NAMES)) row(name, SEEDS.map((seed) => { const { L, R } = render({ scene: 'window', window: k, params: calm, seconds: SEC, seed }); return [L, R]; }));
for (const a of args) { const [name, rest] = a.split('='); const [file, at = 0, sec = 24] = rest.split('@'); const w = readWav(file); const cut = (x) => x.slice(at * SR, (+at + +sec) * SR); row(name, [[cut(w.L), cut(w.R)]]); }

console.log('\n바람만(세기 0.9, 24초): 2초 · 3초 되풀이와 좌우'); let bad = 0;
for (const k of Object.keys(NAMES)) { const { L, R } = render({ scene: 'window', window: k, params: { density: 0, wind: 0.9 }, seconds: 24, seed: 11 }); const r = Math.max(repeat(L, 2), repeat(L, 3)); const c = corr(L, R); const ok = k === 'first' || (r < 0.1 && c < 0.9); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'}  ${k.padEnd(6)} 되풀이 ${f(r, 2)}  좌우 ${f(c, 2)}  ${f(analyze(L, R).lufs)} LUFS`); }

// 딸깍 소리: 12kHz 위만 남겨 가장 큰 한 표본을 재고, 가만히 둘 때와 견준다
console.log('\n창가에서 세기 다섯 · 손잡이 · 끄고 켜기를 0.7초마다 바꿀 때와, 거기에 장면까지 바꿀 때의 딸깍 소리'); const top = ({ L, R }) => Math.max(...[L, R].map((x) => { let m = 0; for (let i = 4; i < x.length; i++) { const v = Math.abs(x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4]); if (!(v <= 9)) return Infinity; if (v > m) m = v; } return m; }));
const P = Object.values(PRESETS); const inside = [...P, { density: 0 }, P[4], P[1], { density: 0, wind: 0 }, P[1], { speed: 3 }, { speed: 0.5 }, { drop: 1 }, P[4], P[0]]; const both = [{ indoor: 0 }, { indoor: 1, ...P[1] }, { indoor: 0, density: 0 }, { ...P[4], indoor: 1 }, { ...P[4], indoor: 0 }, { ...P[1], indoor: 1 }]; const every = (list) => list.map((m, i) => ({ at: 0.7 * (i + 1), ...m }));
for (const k of Object.keys(NAMES)) { const run = (o) => top(render({ scene: 'window', window: k, seconds: 12, seed: 5, ...o })); const still = run({ params: { ...P[4], drop: 1 } }); const out = run({ params: { ...P[4], indoor: 0 } }); const a = run({ moves: every(inside) }); const b = run({ moves: every(both) }); const ok = a < still * 1.4 && b < Math.max(still, out) * 1.4; if (!ok) bad++; const q = (v) => `${f(20 * Math.log10(v))}dB`; console.log(`${ok ? '통과' : '실패'}  ${k.padEnd(6)} 창가: 가만히 ${q(still)}, 바꿀 때 ${q(a)}   장면: 가만히 둔 야외 장마비 ${q(out)}, 바꿀 때 ${q(b)}`); }
process.exitCode = bad ? 1 : 0;
