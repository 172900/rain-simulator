// 소리 엔진의 부품. 브라우저 기능을 쓰지 않아 워클릿과 Node 에서 똑같이 돈다.

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dbToGain = (d) => 10 ** (d / 20);

// 씨앗이 있는 난수(xorshift32). 같은 씨앗이면 언제나 같은 소리가 난다.
export class Rng {
  constructor(seed) {
    let s = (seed ^ 0x9e3779b9) >>> 0;
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b) >>> 0;
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b) >>> 0;
    this.s = (s ^ (s >>> 16)) >>> 0 || 0x1234567;
  }

  u32() {
    let s = this.s;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    this.s = s >>> 0;
    return this.s;
  }

  next() { return this.u32() / 4294967296; } // 0~1
  bi() { return this.u32() / 2147483648 - 1; } // -1~1
  range(a, b) { return a + (b - a) * this.next(); }
  exp(rate) { return -Math.log(1 - this.next()) / rate; } // 서로 상관없이 오는 사건의 간격
  normal() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(TAU * this.next()); }
}

// 2차 필터(전치 직접형 II). Q 는 언제나 보통 값이다(Web Audio 처럼 dB 로 읽지 않는다).
export class Biquad {
  constructor() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.z1 = 0; this.z2 = 0; }

  set(b0, b1, b2, a0, a1, a2) {
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }

  bandpass(f, q, sr) {
    const w = (TAU * Math.min(f, sr * 0.49)) / sr; const al = Math.sin(w) / (2 * q);
    return this.set(al, 0, -al, 1 + al, -2 * Math.cos(w), 1 - al);
  }

  lowpass(f, q, sr) {
    const w = (TAU * Math.min(f, sr * 0.49)) / sr; const al = Math.sin(w) / (2 * q); const c = Math.cos(w);
    return this.set((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al);
  }

  highpass(f, q, sr) {
    const w = (TAU * Math.min(f, sr * 0.49)) / sr; const al = Math.sin(w) / (2 * q); const c = Math.cos(w);
    return this.set((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al);
  }

  peak(f, q, gainDb, sr) {
    const a = 10 ** (gainDb / 40); const w = (TAU * Math.min(f, sr * 0.49)) / sr; const al = Math.sin(w) / (2 * q); const c = Math.cos(w);
    return this.set(1 + al * a, -2 * c, 1 - al * a, 1 + al / a, -2 * c, 1 - al / a);
  }

  highshelf(f, gainDb, sr) {
    const a = 10 ** (gainDb / 40); const w = (TAU * Math.min(f, sr * 0.49)) / sr; const c = Math.cos(w); const al = Math.sin(w) / Math.SQRT2; const s = 2 * Math.sqrt(a) * al;
    return this.set(a * (a + 1 + (a - 1) * c + s), -2 * a * (a - 1 + (a + 1) * c), a * (a + 1 + (a - 1) * c - s),
      a + 1 - (a - 1) * c + s, 2 * (a - 1 - (a + 1) * c), a + 1 - (a - 1) * c - s);
  }

  tick(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }

  // 필터를 지나며 0 에 가까워진 값이 계산을 느리게 하지 않게 지운다
  flush() { if (Math.abs(this.z1) < 1e-15) this.z1 = 0; if (Math.abs(this.z2) < 1e-15) this.z2 = 0; }
}

// 1차 저역통과
export class OnePole {
  constructor(f, sr) { this.y = 0; this.set(f, sr); }
  set(f, sr) { this.a = 1 - Math.exp((-TAU * f) / sr); return this; }
  tick(x) { this.y += this.a * (x - this.y); return this.y; }
}

// 손잡이 값을 부드럽게 따라가는 값(블록마다 한 번)
export class Smooth {
  constructor(v, seconds) { this.v = v; this.to = v; this.sec = seconds; }
  step(dt) { this.v += (this.to - this.v) * (1 - Math.exp(-dt / this.sec)); return this.v; }
  jump(v) { this.v = v; this.to = v; }
}

// 천천히 떠도는 값. 평균 0, 흩어짐 1. sec 는 한 번 출렁이는 데 걸리는 시간쯤.
export class Drift {
  constructor(rng, sec) { this.rng = rng; this.sec = sec; this.a = rng.normal(); this.v = this.a; }

  step(dt) {
    const k = Math.exp(-dt / this.sec);
    this.a = this.a * k + this.rng.normal() * Math.sqrt(Math.max(0, 1 - k * k));
    this.v += (this.a - this.v) * (1 - Math.exp(-dt / (this.sec * 0.35)));
    return this.v * 1.16;
  }
}

// 지연선 여덟 개를 섞어 되먹이는 잔향. 방 울림과 바깥 되울림에 쓴다.
export class Reverb {
  constructor(sr, seed = 7) {
    const base = [1123, 1327, 1523, 1777, 1999, 2281, 2633, 3089];
    this.n = base.map((b) => Math.round((b * sr) / 48000));
    this.max = 8192;
    this.buf = this.n.map(() => new Float32Array(this.max));
    this.lp = new Float64Array(8);
    this.g = new Float64Array(8);
    this.pos = 0;
    this.sr = sr;
    this.size = 1;
    const r = new Rng(seed);
    this.sign = this.n.map(() => (r.next() < 0.5 ? -1 : 1));
    this.pre = new Float32Array(16384);
    this.preN = 1;
    this.setup(0.6, 4000, 1, 0);
    this.t = new Float64Array(8);
  }

  // rt: 소리가 1000분의 1로 줄 때까지의 초, damp: 이 위의 소리는 더 빨리 준다(Hz)
  setup(rt, damp, size, preMs) {
    this.size = size;
    this.len = this.n.map((n) => Math.min(this.max - 1, Math.round(n * size)));
    for (let i = 0; i < 8; i++) this.g[i] = 10 ** ((-3 * this.len[i]) / (rt * this.sr));
    this.d = 1 - Math.exp((-TAU * damp) / this.sr);
    this.preN = Math.min(16383, Math.max(1, Math.round((preMs / 1000) * this.sr)));
  }

  // 결과는 this.l, this.r 에 둔다
  tick(xl, xr) {
    const p = this.pos; const m = this.max - 1; const t = this.t;
    const pp = p & 16383;
    const x = this.pre[(pp - this.preN) & 16383];
    this.pre[pp] = (xl + xr) * 0.5;
    let sum = 0;
    for (let i = 0; i < 8; i++) {
      const o = this.buf[i][(p - this.len[i]) & m];
      this.lp[i] += this.d * (o - this.lp[i]);
      t[i] = this.lp[i] * this.g[i];
      sum += t[i];
    }
    sum *= 0.25; // 하우스홀더 섞기
    this.l = t[0] - t[2] + t[4] - t[6];
    this.r = t[1] - t[3] + t[5] - t[7];
    for (let i = 0; i < 8; i++) this.buf[i][p & m] = x * this.sign[i] + t[i] - sum;
    this.pos = (p + 1) & 0x3fffffff;
  }
}

// 출력 막이. 미리 2.5ms 를 내다보고 눌러 찢어지지 않게 한다.
export class Limiter {
  constructor(sr, ceilingDb = -1) {
    this.n = Math.round(sr * 0.0025);
    this.bl = new Float32Array(this.n); this.br = new Float32Array(this.n);
    this.pos = 0; this.ceil = dbToGain(ceilingDb);
    this.gain = 1; this.hold = 0;
    this.att = 1 - Math.exp(-1 / (sr * 0.0006)); this.rel = 1 - Math.exp(-1 / (sr * 0.25));
    this.holdN = this.n + Math.round(sr * 0.01);
    this.need = 1;
  }

  process(L, R, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      const want = a > this.ceil ? this.ceil / a : 1;
      if (want <= this.need) { this.need = want; this.hold = this.holdN; } else if (this.hold > 0) this.hold--; else this.need += (1 - this.need) * this.rel;
      this.gain += (this.need - this.gain) * (this.need < this.gain ? this.att : this.rel);
      const l = this.bl[this.pos] * this.gain; const r = this.br[this.pos] * this.gain;
      this.bl[this.pos] = L[i]; this.br[this.pos] = R[i];
      this.pos = this.pos + 1 === this.n ? 0 : this.pos + 1;
      L[i] = clamp(l, -this.ceil, this.ceil); R[i] = clamp(r, -this.ceil, this.ceil);
    }
  }
}
