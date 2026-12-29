// 소리 결을 숫자로 잰다. 녹음과 우리 소리를 언제나 같은 자로 잰다.
import { fft } from '../../src/audio/engine/fft.js';

export const SR = 48000;
export const OCTAVES = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const SEG = 1 << 18; // 5.46초
const SUB = 1 << 15; // 대역마다 6kHz 로 낮춘다
const SUB_RATE = (SR * SUB) / SEG;
const ENV_RATE = 400;
export const BANDS = 30;
const erb = (f) => 9.265 * Math.log(1 + f / (24.7 * 9.265));
const ierb = (e) => 24.7 * 9.265 * (Math.exp(e / 9.265) - 1);
const EDGE = Array.from({ length: BANDS + 2 }, (_, i) => erb(60) + ((erb(16000) - erb(60)) * i) / (BANDS + 1));
export const CENTER = EDGE.slice(1, -1).map(ierb);
const MOD = [0.75, 1.5, 3, 6, 12, 24, 48, 96]; // 음량이 1초에 몇 번 출렁이나

const db = (p) => 10 * Math.log10(Math.max(p, 1e-20));
const mean = (a) => { let s = 0; for (const v of a) s += v; return s / a.length; };
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function moments(a) {
  const m = mean(a);
  let v = 0; let t = 0; let q = 0;
  for (const x of a) { const d = x - m; v += d * d; t += d * d * d; q += d * d * d * d; }
  v /= a.length;
  return { m, sd: Math.sqrt(v), skew: t / a.length / (v ** 1.5 + 1e-30), kurt: q / a.length / (v * v + 1e-30) };
}

export function corr(a, b) {
  const ma = mean(a); const mb = mean(b);
  let ab = 0; let aa = 0; let bb = 0;
  for (let i = 0; i < a.length; i++) { const x = a[i] - ma; const y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
  return ab / Math.sqrt(aa * bb + 1e-30);
}

const filters = [];
for (let b = 0; b < BANDS; b++) {
  const w = EDGE[1] - EDGE[0];
  const k0 = Math.floor((ierb(EDGE[b]) * SEG) / SR);
  const h = new Float64Array(SUB);
  for (let k = 0; k < SUB; k++) {
    const x = (erb(((k0 + k) * SR) / SEG) - EDGE[b + 1]) / w;
    if (Math.abs(x) < 1) h[k] = Math.cos((x * Math.PI) / 2);
  }
  filters.push({ k0, h });
}

// 한 조각(5.46초)의 결 통계
function segment(L, R, at) {
  const lr = new Float64Array(SEG); const li = new Float64Array(SEG);
  for (let i = 0; i < SEG; i++) { lr[i] = L[at + i]; li[i] = R[at + i]; }
  fft(lr, li); // 좌우를 한 번에 바꾼다: X = FL + i·FR
  const N = SEG;
  const pow = (k) => {
    const j = (N - k) % N;
    const ar = (lr[k] + lr[j]) / 2; const ai = (li[k] - li[j]) / 2; // 왼쪽
    const br = (li[k] + li[j]) / 2; const bi = (lr[j] - lr[k]) / 2; // 오른쪽
    return [ar, ai, br, bi];
  };
  const oct = OCTAVES.map((c) => {
    let p = 0;
    const lo = Math.ceil((c / Math.SQRT2) * N / SR); const hi = Math.min(N / 2 - 1, Math.floor((c * Math.SQRT2 * N) / SR));
    for (let k = lo; k <= hi; k++) { const [a, b2, c2, d] = pow(k); p += a * a + b2 * b2 + c2 * c2 + d * d; }
    return db(p / (N * N));
  });
  const lrc = [[60, 250], [250, 1000], [1000, 8000]].map(([a, b2]) => {
    let x = 0; let pl = 0; let pr = 0;
    for (let k = Math.ceil((a * N) / SR); k < (b2 * N) / SR; k++) {
      const [ar, ai, br, bi] = pow(k);
      x += ar * br + ai * bi; pl += ar * ar + ai * ai; pr += br * br + bi * bi;
    }
    return x / Math.sqrt(pl * pr + 1e-30);
  });
  // 왼쪽 귀만으로 결을 잰다(좌우를 더하면 넓은 소리의 튀는 정도가 줄어 불공평하다)
  const envs = []; const level = []; const cv = []; const kurt = []; const skew = []; const mod = [];
  const dec = Math.round(SUB_RATE / ENV_RATE);
  for (const { k0, h } of filters) {
    const re = new Float64Array(SUB); const im = new Float64Array(SUB);
    for (let k = 0; k < SUB; k++) if (h[k]) { const [a, b2] = pow(k0 + k); re[k] = a * h[k]; im[k] = b2 * h[k]; }
    fft(re, im, true);
    const e = []; let p = 0;
    for (let i = 0; i + dec <= SUB; i += dec) {
      let s = 0;
      for (let j = i; j < i + dec; j++) { const q = re[j] * re[j] + im[j] * im[j]; p += q; s += q ** 0.15; } // 크기의 0.3제곱(귀의 눌림)
      e.push(s / dec);
    }
    const cut = e.slice(16, -16);
    const m = moments(cut);
    envs.push(cut); level.push(db(p / SUB)); cv.push(m.sd / m.m); kurt.push(m.kurt); skew.push(m.skew);
    const M = 1024; const wr = new Float64Array(M); const wi = new Float64Array(M);
    for (let i = 0; i < M; i++) wr[i] = (cut[i] - m.m) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / M));
    for (let i = M; i < cut.length; i++) wi[i - M] = 0;
    fft(wr, wi);
    const f = ENV_RATE / M; let tot = 0; const bins = MOD.map(() => 0);
    for (let k = 1; k < M / 2; k++) {
      const q = wr[k] * wr[k] + wi[k] * wi[k]; tot += q;
      const i = MOD.findIndex((c) => k * f >= c / Math.SQRT2 && k * f < c * Math.SQRT2);
      if (i >= 0) bins[i] += q;
    }
    mod.push(bins.map((v) => v / (tot + 1e-30)));
  }
  const near = []; const far = [];
  for (let a = 0; a < BANDS; a++) for (let b = a + 2; b < BANDS; b++) {
    if (level[a] < Math.max(...level) - 45 || level[b] < Math.max(...level) - 45) continue;
    const c = corr(envs[a], envs[b]);
    if (b - a <= 4) near.push(c); else if (b - a >= 8) far.push(c);
  }
  return { oct, lrc, level, cv, kurt, skew, mod, near: near.length ? mean(near) : 0, far: far.length ? mean(far) : 0 };
}

function biquad(x, b0, b1, b2, a1, a2) {
  const y = new Float64Array(x.length); let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
const kWeight = (x) => biquad(
  biquad(x, 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585),
  1, -2, 1, -1.99004745483398, 0.99007225036621);

// 음량(LUFS). BS.1770 의 K 가중과 문턱을 48kHz 계수로 쓴다
export function loudness(L, R) {
  const a = kWeight(L); const b = kWeight(R);
  const hop = 4800; const w = 19200; const blocks = [];
  for (let i = 0; i + w <= a.length; i += hop) {
    let s = 0; for (let j = i; j < i + w; j++) s += a[j] * a[j] + b[j] * b[j];
    blocks.push(s / w);
  }
  if (!blocks.length) return -Infinity;
  const l = (z) => -0.691 + 10 * Math.log10(z + 1e-20);
  const g = blocks.filter((z) => l(z) > -70);
  if (!g.length) return -Infinity;
  const rel = l(mean(g)) - 10;
  return l(mean(g.filter((z) => l(z) > rel)));
}

function bandpass(x, lo, hi) {
  const hp = (y, f) => { const w = (2 * Math.PI * f) / SR; const al = Math.sin(w) / Math.SQRT2; const c = Math.cos(w); const a0 = 1 + al; return biquad(y, (1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, (-2 * c) / a0, (1 - al) / a0); };
  const lp = (y, f) => { const w = (2 * Math.PI * f) / SR; const al = Math.sin(w) / Math.SQRT2; const c = Math.cos(w); const a0 = 1 + al; return biquad(y, (1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, (-2 * c) / a0, (1 - al) / a0); };
  return lp(hp(x, lo), hi);
}

function flutter(x, win) {
  const n = Math.round(win * SR); const v = [];
  for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += x[j] * x[j]; v.push(db(s / n)); }
  return v;
}

export function analyze(L, R) {
  const segs = [];
  for (let at = 0; at + SEG <= L.length; at += SEG) segs.push(segment(L, R, at));
  if (!segs.length) throw new Error('5.5초보다 짧아 잴 수 없다');
  const avg = (f) => f(segs[0]).map((_, i) => mean(segs.map((s) => f(s)[i])));
  const oct = avg((s) => s.oct); const level = avg((s) => s.level);
  const top = Math.max(...level);
  const act = level.map((v, i) => i).filter((i) => level[i] > top - 45 && CENTER[i] > 200);
  const mid = bandpass(L, 500, 8000); const wide = bandpass(L, 120, 14000);
  const e100 = flutter(wide, 0.1); const e1 = flutter(wide, 1); const e5 = flutter(mid, 0.005);
  const s5 = [...e5].sort((a, b) => a - b);
  let peak = 0; for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const cv = avg((s) => s.cv); const ku = avg((s) => s.kurt); const sk = avg((s) => s.skew);
  const mod = MOD.map((_, m) => mean(act.map((b) => mean(segs.map((s) => s.mod[b][m])))));
  const lrc = avg((s) => s.lrc);
  // 옆 차분으로 느린 추세를 빼고 100ms 흔들림만 본다
  let d2 = 0; for (let i = 1; i < e100.length; i++) d2 += (e100[i] - e100[i - 1]) ** 2;
  return {
    lufs: loudness(L, R), peakDb: 20 * Math.log10(peak + 1e-12),
    oct, bandLevel: level, bandCv: cv, bandKurt: ku, bandSkew: sk, modulation: mod,
    shape: oct.map((v) => v - oct[4]),
    flutter100: Math.sqrt(d2 / (e100.length - 1) / 2), flutter1s: moments(e1).sd,
    kurt: moments(mid).kurt, burst: s5[Math.floor(s5.length * 0.995)] - median(e5),
    envCv: mean(act.map((b) => cv[b])), envKurt: median(act.map((b) => ku[b])), envSkew: median(act.map((b) => sk[b])),
    slow: mod[1] + mod[2], near: mean(segs.map((s) => s.near)), far: mean(segs.map((s) => s.far)),
    lrLow: lrc[0], lrMid: lrc[1], lrHigh: lrc[2],
    segments: segs.length,
  };
}

// 몇 초 뒤의 자기와 얼마나 같은가(되풀이 찾기)
export function repeat(x, sec) {
  const k = Math.round(sec * SR); let best = 0;
  for (let j = -1; j <= 1; j++) {
    let ab = 0; let aa = 0; let bb = 0;
    for (let i = 1; i + k + j < x.length; i++) { const a = x[i]; const b = x[i + k + j]; ab += a * b; aa += a * a; bb += b * b; }
    best = Math.max(best, ab / Math.sqrt(aa * bb + 1e-30));
  }
  return best;
}
