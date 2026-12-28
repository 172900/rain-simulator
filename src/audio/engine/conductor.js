// 엔진과 번개 시간표를 묶어 돌리고, 화면이 알아야 할 것(번개 · 돌풍 · 가까운 방울)만 알린다.
import { BLOCK, Engine } from './engine.js';
import { Storm } from './storm.js';

export class Conductor {
  constructor(sr, { seed = 1, params, window } = {}, tell = () => {}) {
    this.sr = sr; this.tell = tell; this.engine = new Engine(sr, { seed, window }); this.storm = new Storm(seed); this.thunder = 0; this.quiet = false; this.hits = []; this.wait = 0;
    if (params) this.set(params);
  }

  // thunder: 천둥 손잡이, quiet: 화면이 안 보여 소식을 줄여도 된다, strike: 화면이 정한 번개
  set({ thunder, quiet, strike, tape, windowTape, ...rest }) {
    if (tape) this.engine.setTape(tape); if (windowTape) this.engine.pane.setTape(windowTape);
    if (thunder !== undefined) this.thunder = thunder; if (quiet !== undefined) this.quiet = quiet; if (strike) this.engine.strike(strike);
    this.engine.set(rest);
  }

  render(L, R, n) {
    for (let i = 0; i < n; i += BLOCK) this.block(L.length > BLOCK ? L.subarray(i, i + BLOCK) : L, R.length > BLOCK ? R.subarray(i, i + BLOCK) : R, Math.min(BLOCK, n - i));
  }

  block(L, R, n) {
    const dt = n / this.sr; const s = this.storm.step(dt, this.thunder);
    if (s) { this.engine.strike(s); this.tell({ strike: s }); }
    this.engine.render(L, R, n);
    const ev = this.engine.takeEvents(); if (this.quiet) return;
    for (const e of ev) if (this.hits.length < 24) this.hits.push([e.pan, e.dist, e.amp]);
    this.wait -= dt; if (this.wait > 0) return;
    this.wait = 0.03; this.tell({ gust: this.engine.wind.gust, hits: this.hits.length ? this.hits.splice(0) : undefined }); // 화면 두 장면에 한 번쯤
  }
}
