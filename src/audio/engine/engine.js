// 소리 전체. 워클릿과 Node 가 같은 코드를 쓴다.
//   바깥(비 · 바람 · 천둥) -> 창가면 유리 필터 ┐
//   유리에 닿는 방울(필터를 거치지 않는다) ────┴-> 울림 -> 세기 -> 막이 -> 출력
import { Biquad, Limiter, OnePole, Reverb, Smooth, clamp, dbToGain } from './dsp.js';
import { Rain } from './rain.js';
import { Thunder } from './thunder.js';
import { Wind } from './wind.js';
import { Tapes } from './tape.js';
import { DEFAULT_VOICE, TABLES, usualSpeed, voiceAt } from './voices.js';

export const BLOCK = 128;
export const TONE = Array.from({ length: 16 }, (_, k) => 100 * 2 ** (k / 2)); // 음색 다듬기: 100Hz 부터 반 옥타브 간격

export class Engine {
  constructor(sr, { seed = 1, voice, table, tapes, shape } = {}) {
    this.sr = sr; this.seed = seed; this.voice = voice; this.table = table;
    this.rain = new Rain(sr, seed, shape ?? (table ?? TABLES[voice ?? DEFAULT_VOICE])?.shape); this.wind = new Wind(sr, seed); this.thunder = new Thunder(sr, seed);
    this.verb = new Reverb(sr, 3); this.limiter = new Limiter(sr, -1);
    const S = (v, t) => new Smooth(v, t);
    this.p = { density: S(0.5, 0.25), speed: S(1, 0.25), wind: S(0.2, 0.4), drop: S(0.5, 0.15), indoor: S(0, 0.22), volume: S(1, 0.08) };
    this.glass = [0, 1].map(() => ({ lp: new OnePole(330, sr), pk: new Biquad().peak(3600, 1, 12, sr) }));
    const b = () => new Float32Array(BLOCK);
    this.ol = b(); this.or = b(); this.nl = b(); this.nr = b(); this.wl = b(); this.wr = b();
    this.tone = TONE.map(() => [new Biquad(), new Biquad()]);
    this.solo = null; this.started = false; this.room = -1; this.tapes = null; if (tapes) this.setTapes(tapes);
  }

  // 녹음이 있으면 비의 바탕을 녹음으로 바꾸고, 코드는 가까운 방울 · 바람 · 천둥만 맡는다
  setTapes(list) { this.tapes = new Tapes(this.sr, list, this.seed); this.near = 1; }

  set(p, now = false) {
    for (const k of Object.keys(this.p)) if (p[k] !== undefined) { this.p[k].to = p[k]; if (now || !this.started) this.p[k].v = p[k]; }
  }

  strike(info) { this.thunder.strike(info); }

  // L, R 길이는 128 이하
  render(L, R, n = L.length) {
    this.started = true;
    const dt = n / this.sr; const p = this.p; for (const k in p) p[k].step(dt);
    const inside = p.indoor.v; const spN = (p.speed.v - 0.5) / 2.5;
    const { ol, or, nl, nr, wl, wr } = this; ol.fill(0); or.fill(0); nl.fill(0); nr.fill(0); wl.fill(0); wr.fill(0);
    const v = voiceAt(this.table ?? this.voice, p.density.v, spN, p.wind.v, p.drop.v, inside);
    if (this.solo) { if (!this.solo.includes('bed')) { v.classic = 0; v.octaveOn = false; } if (!this.solo.includes('grain')) v.grain = 0; if (!this.solo.includes('near')) v.near = 0; }
    const gust = this.wind.step(p.wind.v, dt);
    if (this.tapes) { v.classic = 0; v.octaveOn = false; v.grain = 0; v.near *= this.near * (1.6 - 1.1 * inside); /* 방울의 봉우리가 녹음의 크기보다 4dB 쯤 위 */ if (!this.solo || this.solo.includes('tape')) this.tapes.render(ol, or, n, { density: p.density.v, dev: spN - usualSpeed(p.density.v), inside, sway: gust * p.wind.v * 1.5 - v.level, events: this.rain.events }); }
    const tap = inside > 0.5 && !this.tapes; // 창가에서는 가까운 방울도 유리를 지나므로 같은 음색 다듬기를 거친다
    if (p.density.v > 0.002) this.rain.render(ol, or, tap ? ol : nl, tap ? or : nr, n, v, gust * p.wind.v);
    if (!this.solo || this.solo.includes('wind')) this.wind.render(wl, wr, n);
    this.thunder.render(wl, wr, n);

    if (!this.tapes) for (let k = 0; k < TONE.length; k++) { const g = v.tone[k]; if (Math.abs(g) < 0.05 || TONE[k] > this.sr * 0.45) continue; const [a, b] = this.tone[k]; a.peak(TONE[k], 2.8, g, this.sr); b.peak(TONE[k], 2.8, g, this.sr); for (let i = 0; i < n; i++) { ol[i] = a.tick(ol[i]); or[i] = b.tick(or[i]); } }

    // 바람과 천둥은 유리를 지난다. 비는 값 표가 이미 방 안에서 들리는 모양이라 그대로 둔다
    const open = 1 - inside; const { glass, verb } = this;
    if (this.room !== Math.round(inside * 20)) { this.room = Math.round(inside * 20); verb.setup(0.55 - 0.13 * inside, 3400, 1.1 - 0.35 * inside, 14 - 10 * inside); }
    const send = v.verb; const nearSend = v.nearVerb; const vol = p.volume.v; const rl = dbToGain(v.level); // 표의 음량은 비에만 곱한다
    for (let i = 0; i < n; i++) {
      let a = wl[i]; let b = wr[i];
      if (inside > 0.001) {
        const ga = glass[0].pk.tick(glass[0].lp.tick(a)) * 0.6; const gb = glass[1].pk.tick(glass[1].lp.tick(b)) * 0.6;
        const m = (ga + gb) * 0.3; a = a * open + (ga * 0.7 + m) * inside; b = b * open + (gb * 0.7 + m) * inside;
      }
      const fl = ol[i] * rl; const fr = or[i] * rl; const cl = nl[i] * rl; const cr = nr[i] * rl; const dl = fl + cl; const dr = fr + cr;
      verb.tick((this.tapes ? 0 : fl * send) + cl * nearSend + a * inside * 0.25, (this.tapes ? 0 : fr * send) + cr * nearSend + b * inside * 0.25);
      L[i] = (dl + a + verb.l) * vol; R[i] = (dr + b + verb.r) * vol;
    }
    this.limiter.process(L, R, n);
  }

  // 화면이 쓸 방울 사건(가까운 방울이 난 자리)
  takeEvents() { const e = this.rain.events; if (!e.length) return e; this.rain.events = []; return e; }
}

export { clamp };
