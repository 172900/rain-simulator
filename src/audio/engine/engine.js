// 소리 전체. 워클릿과 Node 가 같은 코드를 쓴다. 장면마다 주인이 듣고 고른 소리를 낸다(2차 듣기, 2026-12-28).
//   야외: 녹음한 비(보통비까지) ⇄ 코드로 만든 비(장마비) + 가까운 방울 + 바람 ┐
//   창가: 처음 판의 비와 바람(pane.js) ───────────────────────────┼-> 세기 -> 막이 -> 출력
//   천둥: 창가면 유리 필터와 방 울림을 거친다 ───────────────────────┘
import { Biquad, Limiter, OnePole, Reverb, Smooth, clamp, dbToGain } from './dsp.js';
import { Pane } from './pane.js';
import { NewPane } from './panes.js';
import { Rain } from './rain.js';
import { SILLS, Sill } from './sill.js';
import { TABLE } from './tables.js';
import { Tape } from './tape.js';
import { Thunder } from './thunder.js';
import { loudOut, usualSpeed, voiceAt } from './voices.js';
import { Wind } from './wind.js';

export const BLOCK = 128;
export const TONE = Array.from({ length: 16 }, (_, k) => 100 * 2 ** (k / 2)); // 음색 다듬기: 100Hz 부터 반 옥타브 간격
const TAPE_LUFS = -23; // 녹음을 맞춰 둔 음량
const OVER_TAPE = -3.5; // 녹음 위에 얹는 가까운 방울은 코드로 만든 비에 얹을 때보다 이만큼 작다(dB)
// 비가 굵어질수록 녹음에서 코드로 넘어간다. 0 은 녹음만, 1 은 코드만. 보통비(0.5)는 녹음, 장마비(1)는 코드다
const toCode = (d) => { const t = clamp((d - 0.55) / 0.4, 0, 1); return t * t * (3 - 2 * t); };

export class Engine {
  // table: 코드로 만드는 비의 값을 바꿔 시험할 때만 준다. tape: 녹음. 없으면 비를 모두 코드로 만든다. window: 창가 소리(src/audio/window.js)
  constructor(sr, { seed = 1, table, tape, window = 'first', windowTape } = {}) {
    this.sr = sr; this.seed = seed; this.table = table; this.tape = null; if (tape) this.setTape(tape);
    this.rain = new Rain(sr, seed, (table ?? TABLE).shape); this.pane = window === 'first' ? new Pane(sr, seed) : SILLS[window] ? new Sill(sr, seed, window) : new NewPane(sr, seed, window); if (windowTape) this.pane.setTape(windowTape); this.wind = new Wind(sr, seed); this.thunder = new Thunder(sr, seed);
    this.verb = new Reverb(sr, 3); this.limiter = new Limiter(sr, -1);
    const S = (v, t) => new Smooth(v, t);
    this.p = { density: S(0.5, 0.25), speed: S(1, 0.25), wind: S(0.2, 0.4), drop: S(0.5, 0.15), indoor: S(0, 0.22), volume: S(1, 0.08) };
    this.mix = S(0, 0.7); this.g = { tape: 0, code: 0, pane: 0, near: 0, out: 0, vol: 0 }; this.glass = [0, 1].map(() => ({ lp: new OnePole(330, sr), pk: new Biquad().peak(3600, 1, 12, sr) }));
    const b = () => new Float32Array(BLOCK);
    this.ol = b(); this.or = b(); this.nl = b(); this.nr = b(); this.wl = b(); this.wr = b(); this.tl = b(); this.tr = b(); this.dl = b(); this.dr = b();
    this.tone = TONE.map(() => [new Biquad(), new Biquad()]);
    this.solo = null; this.started = false; this.room = -1;
  }

  setTape(t) { this.tape = new Tape(this.sr, t, this.seed); }

  set(p, now = false) {
    for (const k of Object.keys(this.p)) if (p[k] !== undefined) { this.p[k].to = p[k]; if (now || !this.started) this.p[k].v = p[k]; }
    if (now || !this.started) this.mix.jump(toCode(this.p.density.v));
  }

  strike(info) { this.thunder.strike(info); }

  // L, R 길이는 128 이하
  render(L, R, n = L.length) {
    this.started = true; const dt = n / this.sr; const { p, g, solo, tape } = this; for (const k in p) p[k].step(dt); const on = (k) => !solo || solo.includes(k);
    const d = p.density.v; const wind = p.wind.v; const spN = (p.speed.v - 0.5) / 2.5; const inside = p.indoor.v < 0.001 ? 0 : p.indoor.v > 0.999 ? 1 : p.indoor.v; const out = Math.cos(inside * Math.PI * 0.5); const inn = Math.sin(inside * Math.PI * 0.5);
    const { ol, or, nl, nr, wl, wr, tl, tr, dl, dr } = this; ol.fill(0); or.fill(0); nl.fill(0); nr.fill(0); wl.fill(0); wr.fill(0); tl.fill(0); tr.fill(0); dl.fill(0); dr.fill(0);
    this.mix.to = toCode(d); const mix = tape ? this.mix.step(dt) : 1; const part = (x) => (x < 0.002 ? 0 : x > 0.998 ? 1 : x); const rain = d > 0.002 ? 1 : 0;
    const v = voiceAt(this.table, d, spN, wind, p.drop.v, tape ? 1 : d); const gust = this.wind.step(wind, dt) * wind;

    // 야외의 비. 녹음과 코드는 서로 다른 소리라 세기의 합이 늘 같게 섞는다
    const rl = dbToGain(v.level); const dev = spN - usualSpeed(d); // 크기는 앞 묶음이 끝난 값에서 이어 간다. 안 그러면 넘어갈 때 계단이 진다
    const tapeShare = tape && on('tape') ? rain * part(Math.cos(mix * Math.PI * 0.5)) * out : 0; const tapeTo = tapeShare * dbToGain(loudOut(d) - TAPE_LUFS + gust * 1.5 + dev * 2); const codeTo = rain * part(Math.sin(mix * Math.PI * 0.5)) * out * rl;
    if (tapeTo + g.tape > 1e-5) tape.render(ol, or, n, g.tape, tapeTo, { dev, events: tapeShare > 0.35 && d > 0.02 ? this.rain.events : null });
    if (!on('bed') || codeTo + g.code < 1e-5) v.octaveOn = false; if (!on('grain') || codeTo + g.code < 1e-5) v.grain = 0; if (!on('near') || out < 1e-3) v.near = 0; if (tape) v.near *= dbToGain(OVER_TAPE * (1 - mix));
    if (rain && out > 1e-3) this.rain.render(tl, tr, nl, nr, n, v, gust);
    if (codeTo + g.code > 1e-5) for (let k = 0; k < TONE.length; k++) { const q = v.tone[k]; if (Math.abs(q) < 0.05 || TONE[k] > this.sr * 0.45) continue; const [a, b] = this.tone[k]; a.peak(TONE[k], 2.8, q, this.sr); b.peak(TONE[k], 2.8, q, this.sr); for (let i = 0; i < n; i++) { tl[i] = a.tick(tl[i]); tr[i] = b.tick(tr[i]); } }

    // 창가의 비와 바람. 바람은 비가 없어도 분다
    if (inn + g.pane > 1e-4) this.pane.render(ol, or, n, g.pane, inn, { density: d, speed: p.speed.v, wind, drop: p.drop.v }, this.rain.events, solo);
    if (on('wind') && out > 1e-3) this.wind.render(wl, wr, n); this.thunder.render(dl, dr, n);

    const { glass, verb } = this; if (this.room !== Math.round(inside * 20)) { this.room = Math.round(inside * 20); verb.setup(0.55 - 0.13 * inside, 3400, 1.1 - 0.35 * inside, 14 - 10 * inside); }
    const vol0 = g.vol; const vol = p.volume.v; const open = 1 - inside; const nearTo = out * rl;
    for (let i = 0; i < n; i++) {
      let a = dl[i]; let b = dr[i];
      if (inside > 0) { const ga = glass[0].pk.tick(glass[0].lp.tick(a)) * 0.6; const gb = glass[1].pk.tick(glass[1].lp.tick(b)) * 0.6; const m = (ga + gb) * 0.3; a = a * open + (ga * 0.7 + m) * inside; b = b * open + (gb * 0.7 + m) * inside; }
      const t = i / n; const cg = g.code + (codeTo - g.code) * t; const ng = g.near + (nearTo - g.near) * t; const og = g.out + (out - g.out) * t; const vg = vol0 + (vol - vol0) * t; const fl = tl[i] * cg; const fr = tr[i] * cg; const cl = nl[i] * ng; const cr = nr[i] * ng;
      verb.tick(fl * v.verb + cl * v.nearVerb + a * inside * 0.25, fr * v.verb + cr * v.nearVerb + b * inside * 0.25);
      L[i] = (ol[i] + fl + cl + wl[i] * og + a + verb.l) * vg; R[i] = (or[i] + fr + cr + wr[i] * og + b + verb.r) * vg;
    }
    g.tape = tapeTo; g.code = codeTo; g.pane = inn; g.near = nearTo; g.out = out; g.vol = vol; this.limiter.process(L, R, n);
  }

  // 화면이 쓸 방울 사건(가까운 방울이 난 자리)
  takeEvents() { const e = this.rain.events; if (!e.length) return e; this.rain.events = []; return e; }
}
