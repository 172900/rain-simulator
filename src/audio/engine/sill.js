// 창가 후보: 실제 녹음 둘을 섞어 「방 안」과 「활짝 열린 창」의 사이를 내고, 그 뒤에 물방울을 드문드문 얹는다. 코드로 만든 비는 없다.
//   방 안 녹음(shut) ─ 음색을 가운데로 ─┐
//   열린 창 녹음(open) ─ 음색을 가운데로 ┼-> 출력
//   물방울 하나하나(drops) ────────────┘
// 두 녹음은 옥타브마다 같은 몫으로 섞는다. 어느 음역에서도 한쪽이 튀어나오지 않아야 비 하나로 들린다. 바람은 panes.js 의 것을 그대로 쓴다.
import { Biquad, Drift, Rng, clamp, dbToGain } from './dsp.js';
import { NewPane } from './panes.js';
import { Tape } from './tape.js';
import { line, loudWin } from './voices.js';

const TAPE_LUFS = -23; // 녹음을 맞춰 둔 음량
const DROP_DB = -14; // 오려 둔 방울의 가장 센 5ms
const BED_DB = -3.4; // 섞은 비의 5ms 세기에서 음량(LUFS)을 뺀 것. 재서 맞췄고, 방울 크기를 비와 견주는 데 쓴다
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
// 열린 창 녹음의 음색에서 방 안 녹음의 음색을 뺀 것. 방 안 쪽에는 open 배, 열린 쪽에는 open - 1 배를 걸면 둘의 음색이 그 사이 한 곳에서 만난다
const GAP = [[5127, 0, 11.1], [68, 1.19, 8.9], [236, 1.42, -5.4], [2140, 0.42, -4.8]]; // [Hz, Q, dB]. Q 가 0 이면 그 위를 통째로

// open: 0 은 방 안, 1 은 활짝 열린 창. drip: 물방울의 가장 센 5ms 가 비보다 몇 dB 큰가(null 이면 물방울 없음). trim: 음량 줄에 맞추는 보정
export const SILLS = {
  half: { open: 0.5, drip: null, trim: [[0, 0.28]], move: 1 },
  drip: { open: 0.5, drip: 7, trim: [[0, 0.28]], move: 1 },
  shut: { open: 0.25, drip: 7, trim: [[0, 0.21]], move: 1 },
  ajar: { open: 0.75, drip: 7, trim: [[0, 0.28]], move: 1 },
};
const RATE = [[0, 0], [0.02, 0.12], [0.25, 0.4], [0.5, 0.55], [1, 0.95]]; // 비의 양마다 1초에 떨어지는 물방울 수
const SPOTS = [{ share: 0.5, pan: -0.3, db: 0 }, { share: 0.32, pan: 0.35, db: -1 }, { share: 0.18, pan: 0.05, db: -2 }]; // 물이 떨어지는 자리 셋

// 물방울. 자리마다 제 박자로 떨어지되 고르지 않고, 뜸할 때와 잦을 때가 천천히 바뀐다
class Drips {
  constructor(sr, { L, slot, spots }, seed) {
    this.sr = sr; this.x = L; this.unit = (L instanceof Int16Array ? 1 / 32767 : 1) * dbToGain(-DROP_DB); this.size = Math.round(slot * sr); this.live = []; const rng = this.rng = new Rng(seed);
    this.spots = SPOTS.map((s, k) => ({ ...s, list: spots[k], old: [-1, -1], left: rng.exp(0.3), mood: new Drift(rng, 6) }));
  }

  // bed: 비의 크기(dB), over: 물방울이 비보다 얼마나 큰가(dB)
  render(L, R, n, g0, g1, rate, bed, over) {
    const { rng, sr, live, x, size } = this; const dt = n / sr;
    for (const s of this.spots) {
      const hurry = clamp(1 + 0.6 * s.mood.step(dt), 0.25, 2.2); s.left -= dt * rate * s.share * hurry; if (s.left > 0) continue; s.left = 0.08 + 0.92 * rng.exp(1);
      let k; do k = s.list[(rng.u32() >>> 8) % s.list.length]; while (s.old.includes(k)); s.old = [s.old[1], k]; const g = this.unit * dbToGain(bed + over + s.db + clamp(rng.normal() * 1.7, -3, 3)); const a = ((clamp(s.pan + rng.bi() * 0.08, -1, 1) + 1) * Math.PI) / 4;
      live.push({ at: k * size - ((rng.next() * n) | 0), from: k * size, to: (k + 1) * size - 2, step: 2 ** (rng.bi() * 0.07), l: g * Math.cos(a), r: g * Math.sin(a) });
    }
    for (let q = live.length - 1; q >= 0; q--) {
      const v = live[q]; for (let i = 0; i < n && v.at < v.to; i++, v.at += v.step) { if (v.at < v.from) continue; const p = v.at | 0; const y = (x[p] + (x[p + 1] - x[p]) * (v.at - p)) * (g0 + ((g1 - g0) * i) / n); L[i] += y * v.l; R[i] += y * v.r; }
      if (v.at >= v.to) live.splice(q, 1);
    }
  }
}

export class Sill extends NewPane {
  constructor(sr, seed, kind) {
    super(sr, seed, kind, SILLS[kind]); const { open } = this.set; const b = () => new Float32Array(128);
    this.sides = [['shut', open, Math.sqrt(1 - open)], ['open', open - 1, Math.sqrt(open)]].map(([name, by, share]) => ({ name, share, l: b(), r: b(), eq: [0, 1].map(() => GAP.map(([hz, q, db]) => (q ? new Biquad().peak(hz, q, db * by, sr) : new Biquad().highshelf(hz, db * by, sr)))) }));
  }

  // shut, open: 녹음 { L, R, hits }, drops: { L, slot, spots }
  setTape(t) { this.sides.forEach((s, k) => { s.readers = [0, 1].map((j) => ({ tape: new Tape(this.sr, t[s.name], this.seed + 300 + 29 * k + 17 * j, 11), g: 0 })); }); this.drips = new Drips(this.sr, t.drops, this.seed + 401); this.readers = this.sides; }

  // 보통비까지는 녹음마다 한 자리, 더 세지면 같은 녹음의 다른 자리를 겹쳐 빗줄기를 늘린다
  play(L, R, n, g0, g1, d, dev, fit, events) {
    const w = [1, ease((d - 0.5) / 0.4)]; const rain = Math.min(1, d / 0.01) * fit; const all = (rain * dbToGain(loudWin(d) - TAPE_LUFS)) / Math.hypot(...w);
    for (const s of this.sides) {
      s.l.fill(0); s.r.fill(0); let any = false; s.readers.forEach((r, k) => { const to = w[k] * all * s.share; const from = r.g; r.g = to; if (from * g0 + to * g1 > 1e-6) { any = true; r.tape.render(s.l, s.r, n, from * g0, to * g1, { dev, events: k === 0 && g1 > 0.35 && d > 0.02 ? events : null }); } });
      const [a, b] = s.eq; if (any || a[0].z1) for (let i = 0; i < n; i++) { let x = s.l[i]; let y = s.r[i]; for (const f of a) x = f.tick(x); for (const f of b) y = f.tick(y); L[i] += x; R[i] += y; } if (!any) for (const f of [...a, ...b]) f.flush();
    }
    if (this.set.drip !== null) this.drips.render(L, R, n, g0, g1, rain > 0 ? line(RATE, d) : 0, loudWin(d) + BED_DB, this.set.drip);
  }
}
