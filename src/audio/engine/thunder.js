// 천둥: 구불구불한 번개 길의 조각마다 소리가 다른 때 닿아 우르릉이 된다.
// 길 · 도착 시각 · 거리 감쇠의 얼개는 madpin/hold-please(MIT, © 2026 Thiago Madeira Pinto)를 참고해 3차원으로 새로 썼다.
import { Biquad, OnePole, Reverb, Rng, clamp } from './dsp.js';

const SOUND = 343;
const BIN = 0.02;
const VOICES = 3;

// 번개 길 하나를 만든다. 화면의 번개 줄기도 같은 씨앗으로 같은 길을 그린다.
export function boltPath(seed, distance, azimuth) {
  const rng = new Rng(seed);
  const gx = Math.sin(azimuth) * distance; const gz = Math.cos(azimuth) * distance;
  const top = rng.range(1600, 3200); const points = [];
  let x = gx + rng.normal() * 500; let y = top; let z = gz + rng.normal() * 500;
  const steps = 90;
  let dx = 0; let dz = 0;
  for (let i = 0; i <= steps; i++) {
    points.push({ x, y, z, branch: false });
    const left = steps - i;
    if (!left) break;
    dx = dx * 0.72 + rng.normal() * 13; dz = dz * 0.72 + rng.normal() * 13;
    x += (gx - x) / left + dx * Math.min(1, left / 8); z += (gz - z) / left + dz * Math.min(1, left / 8);
    y = top * (1 - (i + 1) / steps);
  }
  const branches = [];
  const count = 2 + (rng.u32() >>> 8) % 4;
  for (let b = 0; b < count; b++) {
    const from = 12 + ((rng.u32() >>> 8) % 55); const s = points[from]; const list = [{ x: s.x, y: s.y, z: s.z }];
    const n = 8 + ((rng.u32() >>> 8) % 18); const sx = rng.normal() * 16; const sz = rng.normal() * 16; let p = list[0];
    for (let i = 0; i < n; i++) {
      p = { x: p.x + sx + rng.normal() * 11, y: Math.max(60, p.y - top / steps * rng.range(0.4, 1.1)), z: p.z + sz + rng.normal() * 11 };
      list.push(p);
    }
    branches.push(list);
  }
  // 구름 속을 옆으로 달리는 긴 줄기. 눈에는 거의 안 보이지만 오래 끄는 우르릉은 여기서 온다
  const cloud = []; let p = { x: points[0].x, y: top, z: points[0].z }; let turn = rng.range(0, 6.2832); const parts = 26 + ((rng.u32() >>> 8) % 34);
  for (let i = 0; i < parts; i++) {
    cloud.push(p); turn += rng.normal() * 0.42; const step = rng.range(70, 170);
    p = { x: p.x + Math.cos(turn) * step, y: clamp(p.y + rng.normal() * 45, top - 300, top + 900), z: p.z + Math.sin(turn) * step };
  }
  return { points, branches, cloud, top };
}

class Strike {
  constructor(sr) {
    this.sr = sr; this.active = false;
    this.n0 = [new OnePole(100, sr), new OnePole(100, sr)]; this.n1 = [new OnePole(100, sr), new OnePole(100, sr)]; this.sub = [new OnePole(28, sr), new OnePole(28, sr)];
    this.crack = [new Biquad(), new Biquad()];
  }

  start(info, rng) {
    const { distance, azimuth = 0, seed = 1, strokes = [0], power = 1 } = info;
    const path = boltPath(seed, distance, azimuth); const r = new Rng(seed + 77);
    const seg = [];
    const push = (list, w) => {
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1]; const b = list[i];
        const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2; const mz = (a.z + b.z) / 2;
        const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); const d = Math.hypot(mx, my, mz);
        const along = Math.abs((mx * (b.x - a.x) + my * (b.y - a.y) + mz * (b.z - a.z)) / (len * d + 1e-6));
        // 옆을 향한 조각이 크게 들리고, 세기는 몇 군데에 몰린다
        const e = len * w * Math.exp(r.normal() * 1.15) * (0.12 + 0.88 * (1 - along * along)) * (my < 900 ? 1.8 : 1);
        seg.push({ d, e, pan: clamp(mx / (Math.hypot(mx, mz) + 80), -1, 1) });
      }
    };
    push(path.points, 1); for (const b of path.branches) push(b, 0.3); push(path.cloud, 0.7);
    const near = Math.min(...seg.map((s) => s.d)); this.near = near;
    const far = Math.max(...seg.map((s) => s.d));
    const span = (far - near) / SOUND + strokes[strokes.length - 1] + 1.2;
    const bins = Math.ceil(span / BIN) + 4; const el = new Float64Array(bins); const er = new Float64Array(bins); this.claps = [];
    let total = 0;
    strokes.forEach((at, k) => {
      const w = k ? 0.55 * 0.8 ** k : 1;
      for (const s of seg) {
        const t = (s.d - near) / SOUND + at; const e = s.e * w * (near / s.d) ** 2 * 2 ** (-(s.d - near) / 2600);
        const i = t / BIN; const j = Math.floor(i); const f = i - j; const pl = 0.5 * (1 - s.pan * 0.75); const pr = 0.5 * (1 + s.pan * 0.75);
        el[j] += e * pl * (1 - f); el[j + 1] += e * pl * f; er[j] += e * pr * (1 - f); er[j + 1] += e * pr * f;
        total += e; this.claps.push({ t, e, pl, pr });
      }
    });
    // 조각의 소리는 퍼지며 이어진다: 빨리 오르고 0.35초쯤에 걸쳐 준다
    const smear = Math.exp(-BIN / (0.16 + 0.1 * (near / 1000))); let a = 0; let b = 0;
    const tailBins = Math.ceil((2.5 + near / 900) / BIN); this.el = new Float32Array(bins + tailBins); this.er = new Float32Array(bins + tailBins);
    const g = 1 / Math.sqrt(total / 26);
    for (let i = 0; i < this.el.length; i++) {
      a = a * smear + (i < bins ? el[i] : 0); b = b * smear + (i < bins ? er[i] : 0);
      const end = Math.min(1, (this.el.length - 1 - i) / 40);
      this.el[i] = Math.sqrt(a) * g * end; this.er[i] = Math.sqrt(b) * g * end;
    }
    // 가까운 천둥의 「짝」: 센 조각마다 짧은 압력파(N 모양)를 낸다
    this.claps.sort((p, q) => q.e - p.e); const km = near / 1000;
    this.clapGain = 0.9 * clamp(1.15 - km / 2.4, 0, 1) ** 1.6;
    this.claps = this.clapGain > 0 ? this.claps.slice(0, 46).sort((p, q) => p.t - q.t).map((c) => ({ at: c.t, a: Math.sqrt(c.e / total) * 3.2, len: (1.1 + 1.7 * km + r.next() * 1.6) / 1000, pl: Math.sqrt(c.pl), pr: Math.sqrt(c.pr) })) : [];
    this.next = 0; this.live = [];
    this.level = 0.62 * power * ((1 + near / 300) / (1 + 1000 / 300)) ** -0.9;
    this.wait = info.wait ?? near / SOUND; this.t = -this.wait; this.active = true; this.rng = rng;
    for (const f of [...this.n0, ...this.n1, ...this.sub]) f.y = 0;
    this.crack[0].highpass(180, 0.7, this.sr); this.crack[1].highpass(180, 0.7, this.sr);
  }

  // 몇 km 를 지난 소리인가에 따라 높은 소리가 먼저 사라진다(ISO 9613-1 표의 -3dB 주파수에 맞춤)
  static cutoff(km) { return clamp(640 / Math.max(km, 0.12) ** 1.08, 90, 4200); }

  render(L, R, n) {
    const { sr } = this;
    if (this.t + n / sr < 0) { this.t += n / sr; return; }
    const km = (this.near + Math.max(0, this.t) * SOUND) / 1000; const fc = Strike.cutoff(km);
    for (let c = 0; c < 2; c++) { this.n0[c].set(fc, sr); this.n1[c].set(fc * 1.9, sr); }
    const boost = 1.5 * Math.sqrt(900 / (fc + 160)); const lv = this.level;
    for (let i = 0; i < n; i++, this.t += 1 / sr) {
      if (this.t < 0) continue;
      const x = this.t / BIN; const j = x | 0;
      if (j + 1 >= this.el.length) { this.active = false; return; }
      const f = x - j; const el = this.el[j] + (this.el[j + 1] - this.el[j]) * f; const er = this.er[j] + (this.er[j + 1] - this.er[j]) * f;
      const c = this.rng.bi() * 0.75; const a = c + this.rng.bi() * 0.66; const b = c + this.rng.bi() * 0.66;
      const one = (v, k) => { const low = this.n1[k].tick(this.n0[k].tick(v)); return low - this.sub[k].tick(low); };
      let l = one(a, 0) * el * boost; let r = one(b, 1) * er * boost;
      while (this.next < this.claps.length && this.claps[this.next].at <= this.t) this.live.push(this.claps[this.next++]);
      let cl = 0; let cr = 0;
      for (let k = this.live.length - 1; k >= 0; k--) {
        const p = this.live[k]; const u = (this.t - p.at) / p.len;
        if (u >= 1.25) { this.live.splice(k, 1); continue; }
        const w = u < 1 ? 1 - 2 * u : -1 + (u - 1) * 4; // N 모양: 확 올랐다가 곧게 내려가 되돌아온다
        cl += w * p.a * p.pl; cr += w * p.a * p.pr;
      }
      l += this.crack[0].tick(cl) * this.clapGain; r += this.crack[1].tick(cr) * this.clapGain;
      L[i] += l * lv; R[i] += r * lv;
    }
  }
}

export class Thunder {
  constructor(sr, seed) {
    this.rng = new Rng(seed + 9); this.voices = Array.from({ length: VOICES }, () => new Strike(sr));
    this.verb = new Reverb(sr, 23); this.verb.setup(5.5, 380, 2.6, 80); this.quiet = 1e9;
    this.tl = new Float32Array(128); this.tr = new Float32Array(128); this.sr = sr;
  }

  strike(info) {
    const v = this.voices.find((s) => !s.active) ?? this.voices.reduce((a, b) => (a.t > b.t ? a : b));
    v.start(info, this.rng); this.quiet = 0;
  }

  render(L, R, n) {
    const busy = this.voices.some((v) => v.active);
    if (!busy && this.quiet > this.sr * 9) return;
    this.quiet = busy ? 0 : this.quiet + n;
    const { tl, tr, verb } = this; tl.fill(0); tr.fill(0);
    for (const v of this.voices) if (v.active) v.render(tl, tr, n);
    for (let i = 0; i < n; i++) { verb.tick(tl[i], tr[i]); L[i] += tl[i] + verb.l * 0.42; R[i] += tr[i] + verb.r * 0.42; }
  }
}
