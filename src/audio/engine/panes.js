// 창가 소리의 새 후보 셋. 처음 판(pane.js)에서 2초마다 도는 잡음, 좌우가 똑같은 것, 고른 방울 간격을 없앴다.
//   fresh: 음색은 처음 판 그대로. 크기만 녹음처럼 조금 움직인다
//   full:  fresh + 낮은 울림 + 유리의 잔잔한 높은 결
//   tape:  실제 창가 녹음을 이어 붙인 것. 비가 세지면 같은 녹음의 다른 자리를 겹쳐 방울을 늘린다. 코드 방울은 없다
// 바람은 셋 다 처음 판의 음색에서 되풀이와 좌우가 같은 것만 없앴다. 무엇을 쓸지는 src/audio/window.js 에서 고른다.
import { Biquad, Drift, Rng, clamp, dbToGain } from './dsp.js';
import { FRAME, PUSH, Pane, lift } from './pane.js';
import { Ring, buildGrains } from './rain.js';
import { Tape } from './tape.js';
import { FEW, line, loudWin, usualSpeed } from './voices.js';

const TAPE_LUFS = -23; // 녹음을 맞춰 둔 음량
const alike = (c) => [Math.sqrt((1 + c) / 2), Math.sqrt((1 - c) / 2)]; // 두 잡음을 더하고 빼서 좌우 상관이 c 인 한 쌍을 얻는 몫
const LAYERS = [0.25, 0.4, 0.75, 0.8, 0.5, 0.2].map(alike); const RUMBLE = alike(0.8); // 비 셋 · 바람 셋 · 낮은 울림. 낮은 데는 좌우가 비슷하고 위로 갈수록 다르다
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

// 고른 뒤 다듬을 값은 모두 여기 있다. [비의 양, dB] 로 적은 것은 음량 줄(loudWin)에서의 dB 다
//   trim: 다 더한 소리를 음량 줄에 맞추는 보정, move: 비의 크기가 움직이는 정도(배)
//   low: 낮은 울림, fine: 높은 결의 크기. hz · spread · rate · far: 결을 이루는 잔방울의 높이(Hz) · 퍼진 정도(옥타브) · 1초에 나는 수 · 가장 큰 것과 작은 것의 비
export const KINDS = {
  fresh: { trim: [[0, -0.1]], move: 1 },
  full: { trim: [[0, -1]], move: 1, low: [[0, 10.5]], fine: [[0, -13.5]], hz: 4200, spread: 0.6, rate: 5000, far: 3 },
  tape: { trim: [[0, 0.25]], move: 1 },
};

// 좌우가 조금 다른 잡음을 필터에 넣어 더한다. 크기는 묶음 안에서 앞 값(o.l, o.r)에서 새 값으로 이어 간다
function hiss(L, R, n, rng, [same, other], o, l, r) {
  const l0 = o.l ?? l; const r0 = o.r ?? r; o.l = l; o.r = r; if (l0 + l + r0 + r < 1e-6) return;
  for (let i = 0; i < n; i++) { const t = i / n; const a = rng.bi() * same; const b = rng.bi() * other; let x = a + b; let y = a - b; for (const f of o.fl) x = f.tick(x); for (const f of o.fr) y = f.tick(y); L[i] += x * (l0 + (l - l0) * t); R[i] += y * (r0 + (r - r0) * t); }
}
const follow = (to, from) => { to.b0 = from.b0; to.b1 = from.b1; to.b2 = from.b2; to.a1 = from.a1; to.a2 = from.a2; };

export class NewPane extends Pane {
  constructor(sr, seed, kind, set = KINDS[kind]) {
    super(sr, seed, false); this.seed = seed; this.set = set; this.kind = kind; this.readers = null; this.nx = new Rng(seed + 95); this.wait = this.nx.exp(1); const d = new Rng(seed + 96); const D = (sec) => new Drift(d, sec); const b = () => new Float32Array(128);
    this.pair = this.all.map(({ f }) => ({ fl: [f], fr: [new Biquad()] })); this.wave = [D(4), D(0.25)]; this.own = [0, 1, 2].map(() => [D(0.2), D(0.2), D(0.05), D(0.05)]); this.bl = b(); this.br = b(); this.xl = b(); this.xr = b();
    if (set.low) { const f = () => [new Biquad().lowpass(260, 0.7, sr), new Biquad().highpass(75, 0.7, sr)]; this.rumble = { fl: f(), fr: f() }; this.bank = buildGrains(sr, 97, { short: 0.8, rise: 0.0004, hit: 0.15, dark: 1 }); this.ring = new Ring(); this.next = 0; this.fine = [0, 0]; }
  }

  setTape(t) { if (this.kind === 'tape') this.readers = [0, 1, 2].map((k) => ({ tape: new Tape(this.sr, t, this.seed + 200 + 17 * k), g: 0 })); }

  // 방울은 서로 상관없이 떨어진다. 녹음에는 이미 방울이 있으니 만들지 않는다
  shed(rate, spN, events) { if (rate <= 0 || this.readers) return; for (this.wait -= rate * FRAME; this.wait <= 0; this.wait += this.nx.exp(1)) this.drop(spN, rate, events, (this.nx.next() * FRAME * this.sr) | 0); }

  // 비의 크기가 움직이는 양(좌우의 배수): 비 전체가 함께 느리게, 겹마다 좌우 따로 빠르게. 빗소리는 방울이 몰릴 때 솟을 뿐 뚝 꺼지지는 않으므로 줄 때는 절반만 움직인다
  sway(dt) {
    const up = (x) => dbToGain(this.set.move * (x > 0 ? 1.2 * x : 0.6 * x) - 0.2 * this.set.move); const all = 0.2 * this.wave[0].step(dt) + 0.3 * this.wave[1].step(dt);
    return this.own.map((o) => { const [a, b, c, e] = o.map((x) => x.step(dt)); return [up(all + 0.4 * a + c), up(all + 0.2 * a + 0.35 * b + 0.5 * c + 0.87 * e)]; });
  }

  render(L, R, n, g0, g1, { density: d, speed, wind, drop }, events, part = null) {
    const { sr, set, nx, bl, br, xl, xr, dl, dr, hall, glass } = this; const dt = n / sr; const on = (k) => !part || part.includes(k); const dev = (speed - 0.5) / 2.5 - usualSpeed(d); const code = !this.readers;
    for (this.left -= dt; this.left <= 0; this.left += FRAME) this.frame(d, speed, wind, events);
    const fit = dbToGain(line(set.trim, d)); const to = this.amounts(d, dev, wind, code && on('bed') ? dbToGain(lift(d)) * fit : 0, on('wind') ? dbToGain(lift(Math.max(d, FEW))) : 0); const move = this.sway(dt); bl.fill(0); br.fill(0); xl.fill(0); xr.fill(0);
    this.pair.forEach((o, q) => { const [ml, mr] = move[q] ?? [1, 1]; follow(o.fr[0], o.fl[0]); hiss(bl, br, n, nx, LAYERS[q], o, to[q] * ml, to[q] * mr); });
    if (set.low && code) this.more(n, d, dev, move, fit, on); else if (!code) this.play(L, R, n, g0, g1, d, dev, on('tape') ? fit : 0, events);

    const dg = code && on('near') ? clamp(drop, 0, 1) * PUSH * dbToGain(lift(d)) * fit : 0;
    for (let i = 0; i < n; i++) { const p = (this.pos + i) & 8191; const l = bl[i] + dl[p] * dg; const r = br[i] + dr[p] * dg; dl[p] = 0; dr[p] = 0; hall.tick(l, r); const g = g0 + ((g1 - g0) * i) / n; L[i] += (glass[0].tick(l) + hall.l + xl[i]) * g; R[i] += (glass[1].tick(r) + hall.r + xr[i]) * g; }
    this.pos = (this.pos + n) & 8191;
  }

  // 낮은 울림은 비를 받는 벽과 지붕의 소리라 비와 함께 움직인다. 높은 결은 유리에 닿는 아주 잔 방울들이다
  more(n, d, dev, move, fit, on) {
    const { set, nx, xl, xr, sr, ring, bank } = this; const base = Math.min(1, d / 0.01) * dbToGain(loudWin(d)) * fit; const low = on('bed') ? base * dbToGain(line(set.low, d)) : 0; hiss(xl, xr, n, nx, RUMBLE, this.rumble, low * move[2][0], low * move[2][1]);
    const rate = set.rate * (Math.max(d, 0.02) / 0.5) ** 0.7 * 2 ** dev; const r2 = set.far ** 2 - 1; const size = (on('grain') ? base * dbToGain(line(set.fine, d)) : 0) * Math.sqrt((sr * r2) / (rate * 2 * Math.log(set.far))); const per = sr / rate; const [ml, mr] = move[0];
    if (size > 0) for (; this.next < n; this.next += nx.exp(1) * per) {
      const a = (size / Math.sqrt(1 + nx.next() * r2)) * (nx.next() < 0.5 ? -1 : 1); const pan = nx.bi(); const c = clamp(Math.round(2 * Math.log2((set.hz * 2 ** (nx.normal() * set.spread + 0.45 * dev)) / 350)), 0, 10);
      ring.add(bank[c][(nx.u32() >>> 8) % bank[c].length], this.next | 0, a * Math.sqrt(1 - pan * 0.85) * ml, a * Math.sqrt(1 + pan * 0.85) * mr, Math.round(pan * 26));
    }
    this.next = Math.max(0, this.next - n); for (let i = 0; i < n; i++) { const p = (ring.pos + i) & 8191; xl[i] += ring.l[p]; xr[i] += ring.r[p]; ring.l[p] = 0; ring.r[p] = 0; } ring.pos = (ring.pos + n) & 8191;
  }

  // 녹음. 보통비까지는 한 자리, 굵은비부터 두 자리, 장마비는 세 자리를 겹친다
  play(L, R, n, g0, g1, d, dev, fit, events) {
    const w = [1, ease((d - 0.5) / 0.2), ease((d - 0.75) / 0.25)]; const all = (Math.min(1, d / 0.01) * dbToGain(loudWin(d) - TAPE_LUFS) * fit) / Math.hypot(...w);
    this.readers.forEach((r, k) => { const to = w[k] * all; const from = r.g; r.g = to; if (from * g0 + to * g1 > 1e-6) r.tape.render(L, R, n, from * g0, to * g1, { dev, events: k === 0 && g1 > 0.35 && d > 0.02 ? events : null }); });
  }
}
