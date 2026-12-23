// 번개가 언제, 어디에, 몇 번 치는가. 소리 쪽(워클릿)과 화면 쪽이 같은 코드를 쓰고, 정한 것을 서로 넘겨 같은 번개를 듣고 본다.
import { Rng, clamp } from './dsp.js';

export class Storm {
  constructor(seed) { this.rng = new Rng(seed + 61); this.left = this.rng.range(3, 7); this.was = 0; this.n = 0; this.seed = seed; }

  // 번개 사이의 평균 간격(초): 세기 0.1 이면 26초, 0.9 이면 4초쯤
  static gap(v) { return 27 * (1 - v) ** 2 + 3.6; }

  step(dt, intensity) {
    if (!(intensity > 0.005)) { this.was = 0; this.left = Math.max(this.left, 2); return null; }
    if (Math.abs(intensity - this.was) > 0.02) { this.was = intensity; this.left = Math.min(this.left, Storm.gap(intensity) * this.rng.range(0.15, 1)); } // 손잡이를 올렸는데 옛 간격이 남아 한참 기다리는 일을 막는다
    this.left -= dt;
    return this.left > 0 ? null : this.make(intensity);
  }

  make(intensity) {
    const r = this.rng; this.left = Math.max(1.6, -Math.log(1 - r.next() * 0.95) * Storm.gap(intensity) * 0.75 + Storm.gap(intensity) * 0.25);
    const near = Math.max(260, 3000 - 2850 * intensity); const far = 9000 - 5800 * intensity;
    const distance = near * (far / near) ** (r.next() ** 0.8);
    const strokes = [0]; const count = r.next() < 0.32 ? 1 : 2 + ((r.u32() >>> 8) % 3); // 셋에 하나는 한 번만 친다
    for (let i = 1; i < count; i++) strokes.push(strokes[i - 1] + clamp(Math.exp(Math.log(0.062) + 0.6 * r.normal()), 0.033, 0.3));
    // 셋에 둘은 보고 있는 쪽 하늘에 친다. 나머지는 등 뒤라 구름만 밝아진다
    const azimuth = r.next() < 0.66 ? Math.PI + r.bi() * 0.62 : r.bi() * 2.4;
    return { seed: (this.seed * 131 + ++this.n * 7919) >>> 0, distance, azimuth, strokes, power: r.range(0.75, 1.15) };
  }
}
