// 바람: 세기 곡선 하나가 저음 · 중음 · 틈새 소리를 조금씩 늦게 흔든다. 비와 빗줄기 기울기도 같은 곡선을 따른다.
import { Biquad, Drift, OnePole, Rng, clamp } from './dsp.js';

const HISTORY = 1024;

export class Wind {
  constructor(sr, seed) {
    this.sr = sr; this.rng = new Rng(seed + 3);
    const d = new Rng(seed + 5);
    this.slow = new Drift(d, 7); this.mid = new Drift(d, 2.2); this.fast = new Drift(d, 0.45);
    this.hist = new Float32Array(HISTORY); this.at = 0;
    const two = (f) => [f(), f()];
    this.low = two(() => new Biquad()); this.low2 = two(() => new Biquad()); this.air = two(() => new Biquad()); this.gap = new Biquad();
    this.rumble = two(() => new OnePole(120, sr));
    this.g = new Float64Array(6);
    this.gust = 0; this.speed = 0;
  }

  // 지금 바람 세기(0~1쯤)와 돌풍(-1~1쯤)을 정한다
  step(wind, dt) {
    const g = clamp(this.slow.step(dt) * 0.6 + this.mid.step(dt) * 0.45 + this.fast.step(dt) * 0.22, -1.6, 2);
    this.gust = g;
    this.speed = Math.max(0, wind * (1 + 0.42 * g));
    this.at = (this.at + 1) & (HISTORY - 1); this.hist[this.at] = this.speed;
    return g;
  }

  past(blocks) { return this.hist[(this.at - blocks) & (HISTORY - 1)]; }

  render(L, R, n) {
    const { sr, rng, g } = this; const per = sr / n; // 1초에 몇 블록인가
    const ul = this.past(0); const ur = this.past(Math.round(per * 0.35)); const ua = this.past(Math.round(per * 0.8));
    if (ul + ur + ua < 0.01) return;
    const lvl = (u) => 0.5 * (u / 0.5) ** 1.2; // 세기 두 배에 약 +7dB. 장마비에서도 비보다 6dB 쯤 작게 둔다
    const w = [0.2 * lvl(ul), 0.2 * lvl(ur), 0.05 * lvl(ua), 0.05 * lvl(ul), 0.012 * Math.max(0, ua - 0.7) ** 2 * 8];
    for (let c = 0; c < 2; c++) {
      const u = c ? ur : ul;
      this.low[c].lowpass(110 + 230 * u, 0.7, sr); this.low2[c].highpass(45, 0.7, sr);
      this.air[c].bandpass(420 + 700 * u, 0.55, sr);
    }
    this.gap.bandpass(480 + 260 * ua, 14, sr);
    for (let i = 0; i < n; i++) {
      const t = (i + 1) / n; const c = rng.bi() * 0.55; const a = rng.bi() * 0.83; const b = rng.bi() * 0.83;
      const at = (k) => g[k] + (w[k] - g[k]) * t;
      const xl = c + a; const xr = c + b;
      const gap = this.gap.tick(xl) * at(4);
      L[i] += this.low2[0].tick(this.low[0].tick(xl)) * at(0) * 3 + this.air[0].tick(xl) * at(2) + gap;
      R[i] += this.low2[1].tick(this.low[1].tick(xr)) * at(1) * 3 + this.air[1].tick(xr) * at(3) + gap * 0.6;
    }
    for (let k = 0; k < 5; k++) g[k] = w[k];
  }
}
