// CMA-ES: 값을 여러 벌 뿌려 보고 좋은 쪽으로 무리를 옮기며 맞춘다. 값은 모두 0~1 로 묶는다.
import { Rng } from '../../src/audio/engine/dsp.js';

function eigen(A) { // 대칭 행렬(야코비 회전)
  const n = A.length; const a = A.map((r) => [...r]); const v = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 40; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-15) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]); const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)); const c = 1 / Math.sqrt(t * t + 1); const s = t * c;
      for (let k = 0; k < n; k++) { const x = a[k][p]; const y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = a[p][k]; const y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = v[k][p]; const y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
  }
  return { d: a.map((r, i) => Math.sqrt(Math.max(r[i], 1e-14))), v };
}

export function cma(x0, loss, { sigma = 0.2, evals = 200, seed = 1, pop = 0, log } = {}) {
  const n = x0.length; const rng = new Rng(seed); const lam = pop || 4 + Math.floor(3 * Math.log(n)); const mu = lam >> 1;
  let w = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)); const sw = w.reduce((a, b) => a + b); w = w.map((x) => x / sw);
  const mueff = 1 / w.reduce((a, b) => a + b * b, 0); const cc = (4 + mueff / n) / (n + 4 + (2 * mueff) / n); const cs = (mueff + 2) / (n + mueff + 5);
  const c1 = 2 / ((n + 1.3) ** 2 + mueff); const cmu = Math.min(1 - c1, (2 * (mueff - 2 + 1 / mueff)) / ((n + 2) ** 2 + mueff)); const damps = 1 + 2 * Math.max(0, Math.sqrt((mueff - 1) / (n + 1)) - 1) + cs;
  const chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
  let m = [...x0]; let C = x0.map((_, i) => x0.map((__, j) => (i === j ? 1 : 0))); let pc = x0.map(() => 0); let ps = x0.map(() => 0); let s = sigma; let best = { f: Infinity, x: [...x0] };
  const clip = (x) => x.map((v) => Math.min(1, Math.max(0, v)));
  for (let used = 0, g = 0; used < evals; g++) {
    const { d, v } = eigen(C); const P = [];
    for (let k = 0; k < lam; k++) {
      const z = x0.map(() => rng.normal()); const y = x0.map((_, i) => v[i].reduce((a, vij, j) => a + vij * d[j] * z[j], 0));
      const x = m.map((q, i) => q + s * y[i]); const c = clip(x); const pen = x.reduce((a, q, i) => a + (q - c[i]) ** 2, 0);
      const f = loss(c, g) + 10 * pen; used++;
      P.push({ y, x: c, f }); if (f < best.f) best = { f, x: c };
    }
    P.sort((a, b) => a.f - b.f); const yw = x0.map((_, i) => w.reduce((a, wk, k) => a + wk * P[k].y[i], 0)); m = m.map((q, i) => q + s * yw[i]);
    const vt = x0.map((_, j) => v.reduce((a, r, i) => a + r[j] * yw[i], 0) / d[j]); const ci = x0.map((_, i) => v[i].reduce((a, vij, j) => a + vij * vt[j], 0));
    ps = ps.map((q, i) => (1 - cs) * q + Math.sqrt(cs * (2 - cs) * mueff) * ci[i]); const np = Math.hypot(...ps); const h = np / Math.sqrt(1 - (1 - cs) ** (2 * (g + 1))) / chi < 1.4 + 2 / (n + 1) ? 1 : 0;
    pc = pc.map((q, i) => (1 - cc) * q + h * Math.sqrt(cc * (2 - cc) * mueff) * yw[i]);
    C = C.map((r, i) => r.map((q, j) => (1 - c1 - cmu) * q + c1 * (pc[i] * pc[j] + (1 - h) * cc * (2 - cc) * q) + cmu * w.reduce((a, wk, k) => a + wk * P[k].y[i] * P[k].y[j], 0)));
    s *= Math.exp((cs / damps) * (np / chi - 1)); s = Math.min(s, 0.5);
    log?.(used, best.f, s);
  }
  return best;
}
