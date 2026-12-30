// 자연 모드의 날씨: 비의 양과 천둥이 스스로 천천히 오르내린다. 소리 만드는 법은 건드리지 않고 있는 손잡이 값만 움직인다.
// 사람이 맞춰 둔 값이 가운데이고, 물결 x(-1~1)를 비와 천둥이 함께 따른다. 그래서 비가 굵어질 때 천둥이 잦고 가까워진다.
import { Rng } from './dsp.js';
import { boltPath } from './thunder.js';

export const NIGHT = {
  slow: [70, 180], // x 가 1 만큼 움직이는 데 걸리는 시간(초). 한 번 오르거나 내리는 데 42초~6분이 걸린다
  thunder: 0.3, // 천둥 값의 상한. 손잡이를 끝까지 올려도 이보다 잦아지지 않는다
  near: 2600, // 이보다 가까운 번개는 치지 않는다(m). 「짝」 하는 소리는 2.76km 안에서만 난다
  rest: 20, // 천둥과 천둥 사이의 최소 간격(초)
  gap: 9, // 평균 간격(초) = 최소 간격 + 이 값 / 천둥 값
};

// 비의 양이 움직이는 범위. 보통비까지는 녹음만 쓰는 0.55 를 넘지 않고, 그 위에서는 녹음과 코드 가운데 큰 쪽이 뒤집히는 0.75 를 넘지 않는다(engine.js 의 toCode)
export function reach(c) {
  const [floor, roof] = c <= 0.55 ? [0, 0.55] : c <= 0.75 ? [0, 0.75] : [0.75, 1];
  return [Math.max(floor, c * 0.55), Math.min(roof, c * 1.4)];
}

const closest = ({ points, branches, cloud }) => { let d = Infinity; for (const list of [points, cloud, ...branches]) for (const p of list) d = Math.min(d, Math.hypot(p.x, p.y, p.z)); return d; };

export class Night {
  constructor(seed) { this.rng = new Rng(seed + 83); this.seed = seed; this.n = 0; this.aimRain = 0.5; this.aimThunder = 0; this.start(); }

  // 맞춰 둔 값에서 시작한다
  start() { this.x = 0; this.time = 0; this.since = 0; this.left = this.rng.exp(1); this.leg(); this.apply(); }

  // 사람이 맞춘 값. 비의 양을 움직이면 그 값에서 다시 시작한다
  aim(rain, thunder) {
    if (rain !== this.aimRain) { this.aimRain = rain; this.x = 0; this.leg(); }
    this.aimThunder = thunder; this.apply();
  }

  // 다음에 갈 곳과 걸릴 시간을 뽑는다. 둘 다 제멋대로라 같은 무늬가 되풀이되지 않는다
  leg() {
    const r = this.rng; this.from = this.x; do this.to = r.bi(); while (Math.abs(this.to - this.from) < 0.6);
    this.span = Math.abs(this.to - this.from) * r.range(...NIGHT.slow); this.t = 0;
  }

  apply() {
    const { x, aimRain: c } = this; const [lo, hi] = reach(c); this.density = x > 0 ? c + x * (hi - c) : c + x * (c - lo);
    const t = Math.min(this.aimThunder, NIGHT.thunder / 2); this.thunder = x > 0 ? t * (1 + x) : t * (1 + 0.8 * x);
  }

  // 시간을 dt 만큼 보내고, 번개가 칠 때면 그 번개를 돌려준다
  step(dt) {
    this.time += dt; this.t += dt; const u = Math.min(1, this.t / this.span); this.x = this.from + (this.to - this.from) * u * u * (3 - 2 * u); if (u === 1) this.leg(); this.apply();
    if (this.thunder <= 0.002) return null; this.since += dt; if (this.since < NIGHT.rest) return null;
    this.left -= (dt * this.thunder) / NIGHT.gap; return this.left > 0 ? null : this.strike();
  }

  strike() {
    const r = this.rng; this.since = 0; this.left = r.exp(1); const seed = (this.seed * 137 + ++this.n * 7907) >>> 0; const azimuth = r.next() < 0.66 ? Math.PI + r.bi() * 0.62 : r.bi() * 2.4;
    // 비가 가늘수록 멀다. 구름 속 줄기가 머리 위로 뻗어 오면 더 멀리 놓는다
    let distance = (2800 + 2700 * (1 - this.thunder / NIGHT.thunder)) * r.range(1, 1.6); for (let k = 0; closest(boltPath(seed, distance, azimuth)) < NIGHT.near; k++) { if (k > 12) return null; distance *= 1.15; }
    return { seed, distance, azimuth, strokes: r.next() < 0.5 ? [0] : [0, r.range(0.04, 0.12)], power: r.range(0.7, 0.95) };
  }
}
