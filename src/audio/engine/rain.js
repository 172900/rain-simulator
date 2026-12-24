// 빗소리: 먼 비(바탕) + 잔방울(알갱이) + 가까운 방울.
// 방울 하나의 모양(음역 · 길이 · 크기 분포)은 실제 녹음에서 잰 값을 따른다. docs/소리.md 참고.
import { Biquad, Drift, Rng, TAU, clamp, dbToGain } from './dsp.js';

export const OCT = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const CLASSES = 11; // 어두운 방울 350Hz 부터 밝은 방울 11kHz 까지 반 옥타브 간격
const CLASS_LOW = 350;
const VARIANTS = 20;
const LEN = 1536; // 32ms

// 방울 하나하나의 파형을 미리 만들어 둔다. 비가 오면 이것을 겹쳐 놓는다.
// shape: rise 부딪는 순간이 커지는 시간(초), hit 넓은 「딱」의 양, short 울림 길이 배수, dark 위쪽을 깎는 정도(먼 방울)
export function buildGrains(sr, seed = 99, { rise: up = 0.00012, hit: click = 1, short = 1, dark = 0 } = {}) {
  const rng = new Rng(seed);
  const bank = [];
  for (let c = 0; c < CLASSES; c++) {
    const list = [];
    for (let v = 0; v < VARIANTS; v++) {
      const fc = CLASS_LOW * 2 ** (c / 2 + rng.range(-0.25, 0.25));
      const g = new Float32Array(LEN);
      // 부딪는 순간: 짧고 넓은 소리. 몸통: 표면이 잠깐 떨리는 소리
      const tau = short * (0.0016 + 0.0042 * rng.next() ** 1.5 * clamp(1200 / fc, 0.35, 1.6));
      const hit = 0.00025 + 0.0006 * rng.next();
      const bp = new Biquad().bandpass(fc, 0.75 + 0.5 * rng.next(), sr);
      const bp2 = new Biquad().bandpass(fc * rng.range(1.5, 2.6), 0.8, sr);
      const lp = new Biquad().lowpass(Math.min(fc * 3.2, sr * 0.45), 0.7, sr);
      const wide = rng.range(0.15, 0.5);
      const tail = rng.range(0.05, 0.22); // 뒤따르는 잔물보라
      const tailTau = short * rng.range(0.006, 0.011); const top = [0, 1].map(() => new Biquad().lowpass(Math.min(fc * 1.7, sr * 0.45), 0.7, sr));
      let e = 0;
      for (let i = 0; i < LEN; i++) {
        const t = i / sr;
        const rise = 1 - Math.exp(-t / up);
        const n = rng.bi();
        const x = n * rise * (Math.exp(-t / tau) + tail * Math.exp(-t / tailTau));
        const k = click * rng.bi() * rise * Math.exp(-t / hit);
        const fade = i > LEN - 256 ? (LEN - i) / 256 : 1;
        const y = bp.tick(x) + wide * bp2.tick(x + k) + 0.35 * lp.tick(k); g[i] = (dark ? top[1].tick(top[0].tick(y)) : y) * fade;
        e += g[i] * g[i];
      }
      const s = 1 / Math.sqrt(e);
      let n = LEN;
      for (let i = 0; i < LEN; i++) g[i] *= s;
      while (n > 64 && Math.abs(g[n - 1]) < 4e-4) n--; // 안 들리는 끝은 자른다
      list.push(g.subarray(0, n));
    }
    bank.push(list);
  }
  return bank;
}

// 물웅덩이에 떨어진 방울의 「퐁」. 기포가 울리는 소리라 음높이가 조금 올라가며 사라진다.
function buildPlips(sr, seed = 5) {
  const rng = new Rng(seed); const list = [];
  for (let v = 0; v < 24; v++) {
    const f0 = 700 * 2 ** (rng.next() * 1.7); const d = 0.043 * f0 + 0.0014 * f0 ** 1.5;
    const g = new Float32Array(2400); let ph = 0; let e = 0;
    for (let i = 0; i < g.length; i++) {
      const t = i / sr; ph += (TAU * f0 * (1 + 0.08 * d * t)) / sr;
      g[i] = Math.sin(ph) * Math.exp(-d * t) * (1 - Math.exp(-t / 0.0006)) * Math.min(1, (g.length - i) / 200);
      e += g[i] * g[i];
    }
    for (let i = 0; i < g.length; i++) g[i] /= Math.sqrt(e);
    list.push(g);
  }
  return list;
}

// 유리를 두드리는 「톡」. 창 녹음 셋을 재 보니 창마다 울리는 높이가 하나로 정해져 있고 5~10ms 에 사라진다.
function buildTaps(sr, seed = 17) {
  const rng = new Rng(seed); const list = [];
  for (let v = 0; v < 24; v++) {
    const f = 790 * 2 ** (rng.normal() * 0.09); const g = new Float32Array(2400); let e = 0;
    const modes = [[f, 1, rng.range(0.0045, 0.0085)], [f * rng.range(1.75, 2.1), rng.range(0.15, 0.35), 0.0035], [f * rng.range(0.3, 0.4), rng.range(0.2, 0.5), rng.range(0.008, 0.015)]].map(([a, b, c]) => [a, b, c, rng.next() * TAU]);
    const bp = new Biquad().bandpass(2800 * 2 ** rng.bi(), 0.8, sr); const hit = rng.range(0.15, 0.5);
    for (let i = 0; i < g.length; i++) {
      const t = i / sr; let y = 0; for (const [a, b, c, ph] of modes) y += b * Math.sin(TAU * a * t + ph) * Math.exp(-t / c);
      g[i] = (y * (1 - Math.exp(-t / 0.00025)) + hit * 3 * bp.tick(rng.bi() * Math.exp(-t / 0.0006))) * Math.min(1, (g.length - i) / 200); e += g[i] * g[i];
    }
    for (let i = 0; i < g.length; i++) g[i] /= Math.sqrt(e);
    list.push(g);
  }
  return list;
}

const RING = 8192;
const NEAR_SCALE = 12; // near 가 1 이면 코앞의 방울이 최대 크기쯤 된다

// 알갱이를 시간 위에 겹쳐 놓는 판
export class Ring {
  constructor() { this.l = new Float32Array(RING); this.r = new Float32Array(RING); this.pos = 0; }

  add(g, offset, gl, gr, lag) {
    const p = this.pos + offset; const m = RING - 1; const { l, r } = this; const n = g.length;
    const pl = lag > 0 ? p + lag : p; const pr = lag < 0 ? p - lag : p;
    for (let i = 0; i < n; i++) { const x = g[i]; l[(pl + i) & m] += x * gl; r[(pr + i) & m] += x * gr; }
  }
}

// 옥타브마다 크기를 정할 수 있는 잡음. 낮은 데는 좌우가 비슷하고 위로 갈수록 다르다.
class OctaveBed {
  constructor(sr, seed) {
    this.rng = new Rng(seed);
    this.f = OCT.map((c) => [0, 1].map(() => [new Biquad().bandpass(c, 1.1, sr), new Biquad().bandpass(c, 1.1, sr)]));
    this.g = new Float64Array(OCT.length);
    this.common = [0.95, 0.9, 0.75, 0.5, 0.3, 0.2, 0.15, 0.1, 0.1];
    this.mix = this.common.map((c) => [Math.sqrt(c), Math.sqrt(1 - c)]);
  }

  // gl, gr: 음역마다의 크기(흔들림 포함). 블록 안에서는 앞 값에서 새 값으로 이어 간다
  render(L, R, n, gl, gr, pl, pr) {
    const { rng, f, mix } = this; const B = OCT.length;
    for (let i = 0; i < n; i++) {
      const c = rng.bi(); const a = rng.bi(); const b = rng.bi(); const t = (i + 1) / n;
      let l = 0; let r = 0;
      for (let k = 0; k < B; k++) {
        const [mc, mo] = mix[k]; const fl = f[k][0]; const fr = f[k][1];
        l += fl[1].tick(fl[0].tick(c * mc + a * mo)) * (pl[k] + (gl[k] - pl[k]) * t);
        r += fr[1].tick(fr[0].tick(c * mc + b * mo)) * (pr[k] + (gr[k] - pr[k]) * t);
      }
      L[i] += l; R[i] += r;
    }
    for (let k = 0; k < B; k++) { pl[k] = gl[k]; pr[k] = gr[k]; }
  }
}

// 처음 판의 세 겹 잡음. 필터와 크기는 그대로 두고 좌우와 흔들림, 음역 균형만 고친다.
class ClassicBed {
  constructor(sr, seed) {
    this.sr = sr; this.rng = new Rng(seed); this.phase = 0;
    const two = () => [new Biquad(), new Biquad()];
    this.hi = two(); this.mid = two(); this.lo = two(); this.shelf = two(); this.body = two();
    this.gh = 0; this.gm = 0; this.gl = 0; this.ready = false;
  }

  render(L, R, n, d, spN, eq, ml, mr) {
    this.phase += n / this.sr; const p = this.phase; const { sr, rng } = this;
    const slow = Math.sin(p * 0.3) * 0.5 + Math.sin(p * 0.17) * 0.5; const fast = Math.sin(p * 0.8) * 0.3 + Math.sin(p * 1.3) * 0.2;
    for (let c = 0; c < 2; c++) {
      this.hi[c].bandpass(5000 + spN * 3000 + slow * 800, 0.4, sr); this.mid[c].bandpass(2000 - d * 1000 + fast * 300, 0.3, sr);
      this.lo[c].lowpass(400, 1.06, sr); this.shelf[c].highshelf(eq.shelfHz, eq.shelfDb, sr); this.body[c].peak(eq.bodyHz, 0.6, eq.bodyDb, sr);
    }
    const gh = d * 0.2 * (1 + spN * 0.5); const gm = d * 0.35; const gl = Math.max(0, (d - 0.5 + spN * 0.3) * 0.5);
    if (!this.ready) { this.gh = gh; this.gm = gm; this.gl = gl; this.ready = true; }
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / n; const a = this.gh + (gh - this.gh) * t; const b = this.gm + (gm - this.gm) * t; const e = this.gl + (gl - this.gl) * t;
      const h0 = rng.bi() * 0.39; const hl = rng.bi() * 0.92 + h0; const hr = rng.bi() * 0.92 + h0;
      const m0 = rng.bi() * 0.63; const mdl = rng.bi() * 0.78 + m0; const mdr = rng.bi() * 0.78 + m0; // 층마다 다른 잡음이어야 서로 겹쳐 커지지 않는다
      const lw = rng.bi(); // 낮은 층은 좌우가 같아야 한쪽으로 쏠리지 않는다
      L[i] += this.shelf[0].tick(this.body[0].tick(this.hi[0].tick(hl) * a + this.mid[0].tick(mdl) * b + this.lo[0].tick(lw) * e)) * ml;
      R[i] += this.shelf[1].tick(this.body[1].tick(this.hi[1].tick(hr) * a + this.mid[1].tick(mdr) * b + this.lo[1].tick(lw) * e)) * mr;
    }
    this.gh = gh; this.gm = gm; this.gl = gl;
  }
}

export class Rain {
  constructor(sr, seed, shape) {
    this.sr = sr;
    this.rng = new Rng(seed + 11);
    // 먼 방울은 「딱」이 없고 위쪽이 깎여 있다
    const set = (o) => { const bank = buildGrains(sr, 99, o); return { bank, far: o ? buildGrains(sr, 98, { ...o, hit: 0, dark: 1 }) : bank }; };
    this.sets = [set(shape?.out ?? shape)]; this.sets.push(shape?.win ? set(shape.win) : this.sets[0]); this.plips = buildPlips(sr); this.taps = buildTaps(sr);
    this.ring = new Ring(); this.nearRing = new Ring();
    this.octave = new OctaveBed(sr, seed + 21); this.classic = new ClassicBed(sr, seed + 31);
    const dr = new Rng(seed + 41);
    this.sway = [new Drift(dr, 6), new Drift(dr, 2.2), new Drift(dr, 0.7), new Drift(dr, 0.16)]; // 비 전체의 느린 출렁임
    this.side = [new Drift(dr, 3), new Drift(dr, 0.9)]; // 좌우로 쓸고 가는 결
    this.bandDrift = OCT.map(() => [new Drift(dr, 0.35), new Drift(dr, 0.05), new Drift(dr, 0.35), new Drift(dr, 0.05)]);
    this.grainLeft = this.rng.exp(1); this.nearLeft = this.rng.exp(1);
    this.gl = new Float64Array(9); this.gr = new Float64Array(9); this.pl = new Float64Array(9); this.pr = new Float64Array(9);
    this.events = [];
    this.first = true;
  }

  // 방울의 밝기 갈래를 고른다
  pick(center, spread, bank = this.sets[0].bank) {
    const f = center * 2 ** (this.rng.normal() * spread);
    const c = clamp(Math.round(2 * Math.log2(f / CLASS_LOW)), 0, CLASSES - 1);
    return bank[c][(this.rng.u32() >>> 8) % VARIANTS];
  }

  // v: 지금 쓸 소리 값 한 벌. L, R 에 바탕과 잔방울을, NL, NR 에 가까운 방울을 더한다
  render(L, R, NL, NR, n, v, gust) {
    const { sr, rng } = this; const dt = n / sr; const { bank, far: farBank } = this.sets[v.inside > 0.5 ? 1 : 0]; // 유리를 지난 방울은 모양이 다르다
    const s = this.sway; const slow = s[0].step(dt) * 0.55 + s[1].step(dt) * 0.6 + s[2].step(dt) * 0.45 + s[3].step(dt) * 0.35;
    const lean = this.side[0].step(dt) * 0.7 + this.side[1].step(dt) * 0.7;
    const sway = v.sway * slow + gust * v.gustDb;
    const ml = dbToGain(sway + lean * v.lean); const mr = dbToGain(sway - lean * v.lean);

    if (v.classic > 0.001) this.classic.render(L, R, n, v.density, v.spN, v.eq, ml * v.classic, mr * v.classic);
    if (v.octaveOn) {
      for (let k = 0; k < 9; k++) {
        const b = this.bandDrift[k]; const q = v.bandSway; const w = v.bandFlutter;
        const x = b[0].step(dt) * q; const y = b[1].step(dt) * w; const x2 = b[2].step(dt) * q; const y2 = b[3].step(dt) * w;
        const g = dbToGain(v.oct[k]);
        this.gl[k] = g * ml * dbToGain(x + y); this.gr[k] = g * mr * dbToGain(0.5 * x + 0.86 * x2 + y2);
      }
      if (this.first) { this.pl.set(this.gl); this.pr.set(this.gr); }
      this.octave.render(L, R, n, this.gl, this.gr, this.pl, this.pr);
    }
    this.first = false;

    // 잔방울: 바닥에 고르게 떨어진다. 멀수록 많고, 멀수록 작다(크기의 제곱에 반비례해 드물어진다)
    const rate = v.grainRate * dbToGain(sway * 0.5);
    if (rate > 0 && v.grain > 1e-6) {
      const per = sr / rate; const far = v.grainFar; const r2 = far * far - 1;
      const norm = (v.grain * Math.sqrt(sr)) / Math.sqrt((rate * 2 * Math.log(far)) / r2); // 몇 개가 떨어지든 전체 세기는 같다
      while (this.grainLeft < n) {
        const d = Math.sqrt(1 + rng.next() * r2);
        const a = (norm / d) * (v.heavy > 0 ? Math.exp(Math.min(2.8, rng.normal()) * v.heavy - v.heavy * v.heavy) : 0.55 + 0.9 * rng.next());
        const near = 1 / d; // heavy: 큰 방울이 드물게 섞이는 정도, air: 멀수록 높은 소리가 먼저 사라지는 정도
        const pan = rng.bi(); const g = v.air > 0 ? this.pick(v.grainHz * d ** -v.air, v.grainSpread, d > 2.2 ? farBank : bank) : this.pick(v.grainHz * (1 - 0.25 * (1 - near)), v.grainSpread, bank);
        const sg = rng.next() < 0.5 ? -a : a;
        this.ring.add(g, this.grainLeft | 0, sg * Math.sqrt(0.5 * (1 - pan * 0.85)) * Math.SQRT2 * ml, sg * Math.sqrt(0.5 * (1 + pan * 0.85)) * Math.SQRT2 * mr, Math.round(pan * 26));
        this.grainLeft += rng.exp(1) * per;
      }
      this.grainLeft -= n;
    }

    // 가까운 방울: 하나하나 들리는 것
    const nr = v.nearRate * dbToGain(sway * 0.4);
    if (nr > 0 && v.near > 1e-6) {
      const per = sr / nr;
      if (this.nearLeft > per * 12) this.nearLeft = rng.exp(1) * per; // 비가 갑자기 세졌을 때 오래 기다리지 않는다
      while (this.nearLeft < n) {
        const d = Math.sqrt(1 + rng.next() * 15); const a = ((v.near * NEAR_SCALE) / d) * Math.exp(rng.normal() * 0.35);
        const pan = rng.bi() * 0.9; const lag = Math.round(pan * 28);
        const gl = a * Math.sqrt(1 - pan * 0.8); const gr = a * Math.sqrt(1 + pan * 0.8);
        const at = this.nearLeft | 0; const sg = rng.next() < 0.5 ? -1 : 1;
        this.nearRing.add(rng.next() < v.tap ? this.taps[(rng.u32() >>> 8) % 24] : this.pick(v.nearHz, v.nearSpread, bank), at, sg * gl, sg * gr, lag);
        if (rng.next() < v.splash) this.nearRing.add(this.pick(v.nearHz * 1.8, 0.5, bank), at + Math.round(sr * rng.range(0.004, 0.018)), gl * 0.4, gr * 0.4, lag);
        if (rng.next() < v.plip) this.nearRing.add(this.plips[(rng.u32() >>> 8) % 24], at + Math.round(sr * rng.range(0.012, 0.03)), gl * 0.5, gr * 0.5, lag);
        if (this.events.length < 32 && (nr < 2.5 || rng.next() < 2.5 / nr)) this.events.push({ at, pan, dist: d, amp: a }); // 화면에는 1초에 두셋만 알린다
        this.nearLeft += rng.exp(1) * per;
      }
      this.nearLeft -= n;
    }
    this.take(this.ring, L, R, n); this.take(this.nearRing, NL, NR, n);
  }

  take(ring, L, R, n) {
    const m = RING - 1;
    for (let i = 0; i < n; i++) {
      const p = (ring.pos + i) & m;
      L[i] += ring.l[p]; R[i] += ring.r[p]; ring.l[p] = 0; ring.r[p] = 0;
    }
    ring.pos = (ring.pos + n) & m;
  }
}
