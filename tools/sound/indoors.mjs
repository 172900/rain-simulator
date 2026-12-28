// 바깥에서 녹음한(또는 엔진이 낸 야외) 비를 방 안에서 듣는 소리로 바꾼다. 방향을 고르는 듣기 비교에 쓴다. 엔진은 쓰지 않는다.
//   바깥 비 -> 유리와 벽(닫힌 창) ┐
//           -> 열린 틈 ──────────┴-> 창에서 귀까지 곧장 온 소리 + 벽 · 천장 · 바닥에 되튄 소리 + 꼬리 울림
import { Biquad, Rng, clamp } from '../../src/audio/engine/dsp.js'; import { fft } from '../../src/audio/engine/fft.js';

const SR = 48000; const N = 4096; const HZ = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
// 창을 지나며 옥타브마다 주는 크기(dB, 1kHz 를 0 으로). 유리는 무거워서 높은 소리를 옥타브마다 조금씩 더 막는다. 한 자리에서 뚝 자르지 않는다
const GLASS = [6, 6, 4, 2, 0, -2, -4.5, -8, -12];
// 열린 틈으로는 높은 소리가 그대로 들어오고, 틈보다 물결이 긴 낮은 소리는 덜 들어온다
const GAP = [-5, -4, -3, -1.5, 0, 0.5, 0.5, 0, -1];
// 가구와 커튼이 있는 방: 높은 소리일수록 되튈 때마다 더 많이 먹는다
const ROOM = { size: [4.2, 3.4, 2.5], window: [2.1, 0, 1.4], ear: [2.4, 1.1, 1.2], ears: 0.18, rt: [0.5, 0.5, 0.48, 0.44, 0.4, 0.36, 0.3, 0.24, 0.17], same: [0.95, 0.9, 0.7, 0.4, 0.15, 0, 0, 0, 0] }; // same: 꼬리에서 두 귀가 같이 듣는 몫. 물결이 머리보다 길면 두 귀가 같은 소리를 듣는다

const at = (curve, hz) => { const p = clamp(Math.log2(Math.max(hz, 1) / HZ[0]), 0, HZ.length - 1); const k = Math.min(HZ.length - 2, Math.floor(p)); return curve[k] + (curve[k + 1] - curve[k]) * (p - k); };
// 옥타브마다의 크기를 최소 위상 필터로 만든다. 앞에 울림이 생기지 않는다
function shape(curve) {
  const re = new Float64Array(N); const im = new Float64Array(N); for (let k = 0; k <= N / 2; k++) { const v = (at(curve, (k * SR) / N) / 20) * Math.LN10; re[k] = v; if (k && k < N / 2) re[N - k] = v; }
  fft(re, im, true); for (let i = 1; i < N / 2; i++) { re[i] *= 2; re[N - i] = 0; } im.fill(0); fft(re, im); for (let k = 0; k < N; k++) { const a = Math.exp(re[k]); const p = im[k]; re[k] = a * Math.cos(p); im[k] = a * Math.sin(p); } fft(re, im, true); return Float64Array.from(re.subarray(0, 1024), (v, i) => v * (i < 768 ? 1 : Math.cos(((i - 768) / 256) * Math.PI * 0.5) ** 2));
}
export function convolve(x, h) { const n = 2 ** Math.ceil(Math.log2(x.length + h.length)); const re = new Float64Array(n); const im = new Float64Array(n); re.set(x); im.set(h); fft(re, im); const ar = new Float64Array(n); const ai = new Float64Array(n); for (let k = 0; k < n; k++) { const j = (n - k) % n; const xr = (re[k] + re[j]) / 2; const xi = (im[k] - im[j]) / 2; const hr = (im[k] + im[j]) / 2; const hi = (re[j] - re[k]) / 2; ar[k] = xr * hr - xi * hi; ai[k] = xr * hi + xi * hr; } fft(ar, ai, true); return ar.subarray(0, x.length); }

// 창에서 두 귀까지의 울림. 처음 60ms 는 벽에 비친 창을 따라 셈하고, 그 뒤는 음역마다 다른 빠르기로 스러지는 잡음이다
function room(seed) {
  const { size, window: w, ear, ears, rt, same } = ROOM; const len = Math.round(0.6 * SR); const out = [0, 1].map(() => new Float64Array(len)); const rng = new Rng(seed); const early = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -2; k <= 2; k++) {
    const order = Math.abs(i) + Math.abs(j) + Math.abs(k); if (order > 4) continue; const img = [i, j, k].map((q, a) => 2 * Math.ceil(q / 2) * size[a] + (q % 2 ? -1 : 1) * w[a]); const wobble = order ? 1 + rng.bi() * 0.02 : 1; // 진짜 방은 꼭 네모나지 않다
    const g = 0.72 ** order; early.push({ order, g, d: [-1, 1].map((s) => Math.hypot(img[0] - ear[0] - (s * ears) / 2, img[1] - ear[1], img[2] - ear[2]) * wobble), side: (img[0] - ear[0]) / (Math.hypot(img[0] - ear[0], img[1] - ear[1]) + 1e-6) });
  }
  for (const { g, d, side, order } of early) d.forEach((m, c) => { const k = Math.round((m / 343) * SR); const soft = 0.1 * order; let y = (g / m) * (1 + (c ? 1 : -1) * side * 0.35) * (1 - soft); for (let q = k; q < Math.min(k + 24, len); q++) { out[c][q] += y; y *= soft; } }); // 되튈 때마다 높은 소리가 조금씩 무뎌진다
  const tail = HZ.map((hz, b) => { const [one, l, r] = [0, 1, 2].map(() => { const q = new Biquad().bandpass(hz, 1.41, SR); return Float32Array.from({ length: len }, (_, i) => q.tick(rng.bi()) * 10 ** ((-3 * i) / (rt[b] * SR))); }); return [l, r].map((x) => x.map((v, i) => one[i] * Math.sqrt(same[b]) + v * Math.sqrt(1 - same[b]))); });
  const from = Math.round(0.012 * SR); const full = Math.round(0.05 * SR); for (const t of tail) for (let c = 0; c < 2; c++) for (let i = from; i < len; i++) out[c][i] += t[c][i] * 0.055 * Math.min(1, (i - from) / (full - from));
  return out;
}

// open: 열린 틈으로 들어온 소리가 유리를 지난 소리보다 얼마나 큰가(dB). null 이면 닫힌 창
export function indoors({ L, R }, { open = null, seed = 5 } = {}) {
  const glass = shape(GLASS); const h = open === null ? glass : shape(GAP).map((v, i) => v * 10 ** (open / 20) + glass[i]);
  const mid = convolve(L.map((v, i) => (v + R[i]) / 2), h); const thin = new Biquad().highpass(300, 0.6, SR); const side = convolve(L.map((v, i) => thin.tick((v - R[i]) / 2)), h); // 낮은 소리는 어느 쪽에서 왔는지 알 수 없다
  const [ml, mr] = room(seed); const [sl, sr] = room(seed + 9); // 좌우로 퍼진 몫은 창의 다른 자리로 들어와 다르게 되튄다
  const ear = (a, b, sign) => { const x = convolve(mid, a); const y = convolve(side, b); return Float32Array.from(x, (v, i) => v + sign * 0.8 * y[i]); };
  return { L: ear(ml, sl, 1), R: ear(mr, sr, -1) };
}
