// 「지직거림」을 숫자로 본다. 높은 소리의 짧은 튐을 0.5ms 단위로 재어, 녹음과 우리 소리의 방울 하나가 어떻게 다르게 시작하고 사라지는지 견준다.
// 쓰는 법: node tools/sound/crackle.mjs 이름=파일.wav@시작초 …
import { fft } from '../../src/audio/engine/fft.js'; import { readWav } from '../lib/wav.mjs';

const SR = 48000; const N = 1 << 17; const HOP = 24; // 0.5ms
export const BAND = [[1000, 2000], [2000, 4000], [4000, 8000], [8000, 16000]];
const db = (p) => 10 * Math.log10(p + 1e-30); const q = (s, p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];

// 좌우를 한 번에 바꾸고, 대역마다 0.5ms 토막의 세기를 낸다
function envelopes(L, R, at) {
  const re = new Float64Array(N); const im = new Float64Array(N); for (let i = 0; i < N; i++) { const w = Math.min(1, i / 2400, (N - 1 - i) / 2400); re[i] = L[at + i] * w; im[i] = R[at + i] * w; } fft(re, im);
  const spec = new Float64Array(24); // 1/3 옥타브마다의 세기(왼쪽+오른쪽)
  for (let k = 1; k < N / 2; k++) { const f = (k * SR) / N; const b = Math.round(3 * Math.log2(f / 100)); if (b >= 0 && b < 24) spec[b] += re[k] ** 2 + im[k] ** 2 + re[N - k] ** 2 + im[N - k] ** 2; }
  return { spec, bands: BAND.map(([a, b]) => {
    const x = new Float64Array(N); const y = new Float64Array(N); for (const [lo, hi] of [[a, b], [SR - b, SR - a]]) for (let k = Math.ceil((lo * N) / SR); k < (hi * N) / SR; k++) { x[k] = re[k]; y[k] = im[k]; } fft(x, y, true); // 실수부가 왼쪽, 허수부가 오른쪽
    const n = (N / HOP) | 0; const l = new Float64Array(n); const r = new Float64Array(n); const c = new Float64Array(n); for (let i = 0; i < n; i++) { let p = 0; let s = 0; let z = 0; for (let j = i * HOP; j < (i + 1) * HOP; j++) { p += x[j] * x[j]; s += y[j] * y[j]; z += x[j] * y[j]; } l[i] = p; r[i] = s; c[i] = z; } return { l, r, c }; }) };
}

export function crackle(L, R, start = 0, sec = 16) {
  const segs = []; for (let at = Math.round(start * SR); at + N <= Math.min(L.length, (start + sec) * SR); at += N) segs.push(envelopes(L, R, at)); const spec = new Float64Array(24); for (const s of segs) s.spec.forEach((v, i) => { spec[i] += v; });
  const out = { spec: Array.from(spec, db), bands: [] };
  for (let b = 0; b < BAND.length; b++) {
    const shape = new Float64Array(100); let n = 0; const count = [0, 0, 0]; let time = 0; const share = []; const wide = [0, 0, 0, 0]; let side = 0; let coh = 0;
    for (const s of segs) {
      const { l, r, c } = s.bands[b]; const m = l.length; const cut = 110; const mid = q(Float64Array.from(l.subarray(cut, m - cut)).sort(), 0.5); time += ((m - 2 * cut) * HOP) / SR;
      let all = 0; let top = 0; const sorted = Float64Array.from(l.subarray(cut, m - cut)).sort(); const t1 = q(sorted, 0.99); for (const v of sorted) { all += v; if (v > t1) top += v; } share.push(top / all);
      for (let i = cut; i < m - cut; i++) { const v = l[i]; if (v < 10 * mid) continue; let peak = true; for (let j = -12; j <= 12; j++) if (l[i + j] > v) { peak = false; break; } if (!peak) continue; // 앞뒤 6ms 에서 가장 큰 자리
        count[0]++; if (v > 20 * mid) count[1]++; if (v > 40 * mid) count[2]++; if (v < 14 * mid) continue; n++; for (let j = -20; j < 80; j++) shape[j + 20] += l[i + j] / v; for (let k = 0; k < 4; k++) { const o = s.bands[k].l; let base = 0; for (let j = 20; j < 60; j++) base += o[i - j]; wide[k] += db(o[i] / (base / 40)); } side += Math.abs(db(l[i] / (r[i] + 1e-30))); coh += Math.abs(c[i]) / Math.sqrt(l[i] * r[i] + 1e-30); }
    }
    const floor = shape.slice(0, 12).reduce((a, v) => a + v, 0) / 12; const e = shape.map((v) => (v - floor) / (shape[20] - floor)); const fall = (d) => { let i = 20; while (i < 99 && e[i] > 10 ** (-d / 10)) i++; return (i - 20) * 0.5; };
    out.bands.push({ rate: count.map((c) => c / time), share: share.reduce((a, v) => a + v, 0) / share.length, n, pre: [db(Math.max(1e-6, e[18])), db(Math.max(1e-6, e[19]))], fall6: fall(6), fall10: fall(10), fall15: fall(15), fall20: fall(20), wide: wide.map((v) => v / Math.max(1, n)), side: side / Math.max(1, n), coh: coh / Math.max(1, n) });
  }
  return out;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const NAME = ['1~2k', '2~4k', '4~8k', '8~16k']; const rows = [];
  for (const a of process.argv.slice(2)) { const [name, rest] = a.split('='); const [f, t] = rest.split('@'); const w = readWav(f); rows.push([name, crackle(w.L, w.R, +(t ?? 0))]); }
  const p = (v, d = 1, n = 6) => v.toFixed(d).padStart(n);
  console.log('세기(1/3옥타브, 1kHz=0)'.padEnd(22), [500, 630, 800, 1000, 1260, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12700, 16000].map((f) => String(f).padStart(6)).join(''));
  for (const [n, r] of rows) console.log(n.padEnd(24), r.spec.slice(7, 23).map((v) => p(v - r.spec[10])).join(''));
  for (let b = 0; b < 4; b++) { console.log(`\n${NAME[b]}Hz`.padEnd(24), '  튐/초 +10dB +13dB +16dB | 상위1% 몫 | 앞 1ms  0.5ms | 사라짐 6dB 10dB 15dB 20dB(ms) | 같이 뜀 1~2k 2~4k 4~8k 8~16k | 좌우차 상관'); for (const [n, { bands }] of rows) { const o = bands[b]; console.log(n.padEnd(24), '     ', o.rate.map((v) => p(v)).join(''), '  |', p(o.share * 100), '%   |', p(o.pre[0]), p(o.pre[1]), ' |', p(o.fall6), p(o.fall10), p(o.fall15), p(o.fall20), '     |', o.wide.map((v) => p(v)).join(''), '      |', p(o.side), p(o.coh, 2)); } }
}
