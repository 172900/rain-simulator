// 그리는 크기를 스스로 정한다. 장 사이 간격만 보고 정하면 안 된다. 초점 없는 탭이나 배터리 절약 때문에 브라우저가 갱신을 늦춰도 간격은 벌어진다.
// 그래서 느려 보일 때만 한 장을 그리는 데 정말 걸린 시간을 재고, 그 시간이 버거울 때만 낮춘다. 낮춘 뒤에도 가끔 재서 여유가 생기면 되돌린다.
const STEPS = [1, 0.85, 0.72, 0.61, 0.52];
const HEAVY = 0.84; const FIT = 0.7; const EASY = 0.6; // 한 장에 쓸 수 있는 시간의 몇 배를 넘으면 버거운가 · 낮출 때와 되돌릴 때 노리는 몫. 사이를 벌려 둬야 오르내리지 않는다
const SAMPLES = 5;

export class Quality {
  constructor() { this.at = 0; this.rest = 3; this.age = 0; this.clear(1.5); }

  get value() { return STEPS[this.at]; }

  // 크기나 장면이 바뀌면 처음 몇 장은 느린 것이 정상이라 잠시 보지 않는다
  clear(wait = 0.6) { this.wait = wait; this.slow = 0; this.since = 0; this.costs = []; }

  // 이번 장의 시간을 재야 하나. 재는 일은 그래픽 카드를 기다리게 하므로 필요할 때만 한다
  get due() { return this.wait <= 0 && this.since > (this.slow > 0.5 ? 0.1 : 0.6) && (this.slow > 0.5 || this.at > 0); }

  // dt: 지난 장부터 흐른 시간(초), frame: 한 장에 쓸 수 있는 시간(초), cost: 이번에 잰 시간(초, 안 쟀으면 없음). 크기를 바꿔야 하면 true
  step(dt, frame, cost) {
    this.age += dt; this.since += dt; if ((this.wait -= dt) > 0) return false;
    this.slow = dt > frame * 1.2 ? Math.min(2, this.slow + dt) : Math.max(0, this.slow - dt / 2);
    if (cost === undefined) return false;
    this.since = 0; this.costs.push(cost); if (this.costs.length > SAMPLES) this.costs.shift(); if (this.costs.length < SAMPLES) return false;
    const mid = [...this.costs].sort((a, b) => a - b)[SAMPLES >> 1]; const fit = (room) => { const i = STEPS.findIndex((s) => mid * (s / this.value) ** 2 <= frame * room); return i < 0 ? STEPS.length - 1 : i; };
    if (this.slow > 1.2) {
      if (mid <= frame * HEAVY) { this.clear(3); return false; } // 그리기는 가볍다. 브라우저가 늦춘 것이니 그대로 둔다
      const to = Math.max(fit(FIT), Math.min(this.at + 1, STEPS.length - 1)); if (to === this.at) return false;
      if (this.raised && this.age < 20) this.rest = Math.min(120, this.rest * 2); // 되돌리자마자 다시 버거웠으면 다음에는 더 오래 기다린다
      return this.move(to, false);
    }
    const to = fit(EASY); return to < this.at && this.age > this.rest ? this.move(to, true) : false;
  }

  move(to, raised) { this.at = to; this.raised = raised; this.age = 0; this.clear(); return true; }
}
