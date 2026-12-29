// 창가의 비와 바람. 비는 녹음 둘과 물방울(sill.js)이고, 바람은 처음 판(커밋 2193abc)의 음색에서 되풀이와 좌우가 똑같은 것만 없앤 것이다.
// 녹음을 풀지 못했거나 아직 푸는 중이면, 같은 처음 판의 음색으로 코드가 만든 비를 대신 낸다. 도중에 녹음이 오면 서서히 넘어간다.
//   잡음 여섯 겹(대신 내는 비 셋 · 바람 셋) + 방울 -> 1200Hz 저역통과(유리) ┐
//                                                └-> 0.4초 방 울림 ───┼-> 출력
//   녹음한 비 ────────────────────────────────────────────────────┘
import { Biquad, Drift, Rng, clamp, dbToGain } from './dsp.js';
import { fft } from './fft.js';
import { Sill } from './sill.js';
import { FEW, line, loudWin, usualSpeed } from './voices.js';

const FRAME = 1 / 60; // 처음 판은 화면 한 장(60Hz)마다 음색을 흔들고 방울을 떨어뜨렸다
const PUSH = 10 ** (9.83 / 20); // 처음 판의 눌림틀(문턱 -24dB, 비율 6)이 문턱 아래 소리를 키우는 양. 방울은 문턱에 닿지 않는다
const HALL = 0.15; const HALL_SEC = 0.4;
const PART = 512; const SIZE = PART * 2; // 울림을 토막 내어 셈하는 길이
const LONGEST = 3072;
const TAKE = 0.5; // 대신 내던 비에서 녹음으로 넘어가는 시간(초)
const FIT = dbToGain(-0.1); // 대신 내는 비를 음량 줄에 맞추는 보정
// 처음 판이 창가에서 내던 음량(LUFS). 음색은 두고 크기만 다른 장면과 견줄 때의 음량 줄에 맞춘다
const lift = (d) => loudWin(d) - (line([[0.25, -34.56], [0.5, -28.34], [0.7, -25.07], [1, -21.46]], d) + (d < FEW ? 20 * Math.log10(Math.max(d / FEW, 1e-3)) : 0));
const ALIKE = [0.25, 0.4, 0.75, 0.8, 0.5, 0.2]; // 겹마다 좌우가 닮은 정도(비 셋 · 바람 셋). 낮은 데는 비슷하고 위로 갈수록 다르다

// 좌우 두 울림을 한꺼번에 입힌다. 결과는 PART 만큼(11ms) 늦는다
class Hall {
  constructor(sr, rng) {
    const n = Math.floor(sr * HALL_SEC); const ir = [0, 1].map(() => Float64Array.from({ length: n }, (_, i) => rng.bi() * (1 - i / n) ** 2.5));
    let e = 0; for (const c of ir) for (const v of c) e += v * v; const k = (0.00125 / Math.sqrt(e / (2 * n))) * (44100 / sr) * HALL; // 브라우저가 울림의 크기를 고르게 맞추는 식
    this.parts = Math.ceil(n / PART); this.h = Array.from({ length: this.parts }, (_, p) => { const re = new Float64Array(SIZE); const im = new Float64Array(SIZE); for (let i = 0; i < PART; i++) { re[i] = (ir[0][p * PART + i] ?? 0) * k; im[i] = (ir[1][p * PART + i] ?? 0) * k; } fft(re, im); return [re, im]; });
    this.x = this.h.map(() => [new Float64Array(SIZE), new Float64Array(SIZE)]); this.at = 0; this.n = 0; const b = () => new Float64Array(PART); this.il = b(); this.ir = b(); this.ol = b(); this.or = b(); this.tl = b(); this.tr = b(); this.re = new Float64Array(SIZE); this.im = new Float64Array(SIZE);
  }

  tick(l, r) { const i = this.n; this.il[i] = l; this.ir[i] = r; this.l = this.ol[i]; this.r = this.or[i]; if (++this.n === PART) { this.n = 0; this.turn(); } }

  // 왼쪽을 실수부에, 오른쪽을 허수부에 담으면 한 번의 변환으로 둘을 얻는다
  turn() {
    this.at = (this.at + this.parts - 1) % this.parts; const [xr, xi] = this.x[this.at]; xr.fill(0); xi.fill(0); xr.set(this.il); xi.set(this.ir); fft(xr, xi); const { re, im } = this; re.fill(0); im.fill(0);
    for (let p = 0; p < this.parts; p++) {
      const [ar, ai] = this.x[(this.at + p) % this.parts]; const [br, bi] = this.h[p];
      for (let k = 0; k <= PART; k++) {
        const j = (SIZE - k) % SIZE; const lr = ar[k] + ar[j]; const li = ai[k] - ai[j]; const rr = ai[k] + ai[j]; const ri = ar[j] - ar[k]; const pr = br[k] + br[j]; const pi = bi[k] - bi[j]; const qr = bi[k] + bi[j]; const qi = br[j] - br[k];
        const ur = (lr * pr - li * pi) / 4; const ui = (lr * pi + li * pr) / 4; const vr = (rr * qr - ri * qi) / 4; const vi = (rr * qi + ri * qr) / 4; re[k] += ur - vi; im[k] += ui + vr; if (j !== k) { re[j] += ur + vi; im[j] += vr - ui; }
      }
    }
    fft(re, im, true); for (let i = 0; i < PART; i++) { this.ol[i] = re[i] + this.tl[i]; this.or[i] = im[i] + this.tr[i]; this.tl[i] = re[i + PART]; this.tr[i] = im[i + PART]; }
  }
}

export class Pane {
  // set: src/audio/window.js 의 값
  constructor(sr, seed, set) {
    this.sr = sr; this.seed = seed; this.set = set; this.rain = null; this.take = 0; const rng = this.rng = new Rng(seed + 91); this.short = [0, 1, 2, 3].map(() => Float32Array.from({ length: Math.floor(sr * 0.08) }, () => rng.bi()));
    const b = () => new Float32Array(128); this.bl = b(); this.br = b(); this.one = new Float32Array(LONGEST); this.dl = new Float32Array(8192); this.dr = new Float32Array(8192); this.pos = 0;
    this.glass = [0, 1].map(() => new Biquad().lowpass(1200, 10 ** (0.5 / 20), sr)); this.hall = new Hall(sr, rng); this.phase = 0; this.left = 0; this.nx = new Rng(seed + 95); this.wait = this.nx.exp(1);
    this.layers = ALIKE.map((c) => ({ same: Math.sqrt((1 + c) / 2), other: Math.sqrt((1 - c) / 2), f: [new Biquad(), new Biquad()], l: null, r: null })); // 두 잡음을 더하고 빼면 좌우가 c 만큼 닮은 한 쌍이 된다
    const d = new Rng(seed + 96); const D = (sec) => new Drift(d, sec); this.wave = [D(4), D(0.25)]; this.own = [0, 1, 2].map(() => [D(0.2), D(0.2), D(0.05), D(0.05)]);
  }

  // 녹음 { shut, open, drops }. 이미 대신 내는 비가 나고 있으면 TAKE 초에 걸쳐 넘어간다
  setTape(t) { this.rain = new Sill(this.sr, this.seed, t, this.set); this.take = this.heard ? 0 : 1; }

  // 화면 한 장마다: 음색이 흔들리고, 대신 내는 비의 방울이 서로 상관없이 떨어진다
  frame(d, speed, wind, events) {
    this.phase += FRAME; const p = this.phase; const slow = Math.sin(p * 0.3) * 0.5 + Math.sin(p * 0.17) * 0.5; const fast = Math.sin(p * 0.8) * 0.3 + Math.sin(p * 1.3) * 0.2; const tune = (k, kind, hz, q) => { for (const f of this.layers[k].f) f[kind](hz, q, this.sr); };
    tune(0, 'bandpass', 6000 + slow * 800, 0.4); tune(1, 'bandpass', 2000 - d * 1000 + fast * 300, 0.3); tune(2, 'lowpass', 400, 10 ** (0.5 / 20)); tune(3, 'bandpass', 200 + wind * 150, 0.5); tune(4, 'bandpass', 600 + wind * 500, 0.8); tune(5, 'bandpass', 3000, 1.5);
    const rate = d * d * 90 * (0.6 + (speed / 3) * 0.8); if (rate <= 0 || this.take === 1) return; for (this.wait -= rate * FRAME; this.wait <= 0; this.wait += this.nx.exp(1)) this.drop((speed - 0.5) / 2.5, rate, events, (this.nx.next() * FRAME * this.sr) | 0);
  }

  // late: 이번 장의 첫머리에서 몇 표본 늦게 떨어지나
  drop(spN, rate, events, late) {
    const { rng, sr } = this; const kind = rng.next(); let n;
    if (kind < 0.5) n = this.burst(1.2 + rng.next() * 0.8, new Biquad().bandpass((4000 + rng.next() * 2000) * (1 + spN * 0.2), 8 + rng.next() * 6, sr), 0.02 + rng.next() * 0.025, (0.008 + rng.next() * 0.015) / (0.8 + spN * 0.4)); // 유리를 톡
    else if (kind < 0.85) n = this.burst((0.8 + rng.next() * 0.8) * (1 + spN * 0.4), new Biquad().bandpass(1500 + rng.next() * 3000 + spN * 1500, 0.6 + rng.next() * 0.8, sr), (0.03 + rng.next() * 0.04) * (0.8 + spN * 0.5), (0.015 + rng.next() * 0.025) / (0.8 + spN * 0.6)); // 바닥에 투둑
    else n = this.ping((4000 + rng.next() * 5000) * (1 + spN * 0.3), 10 ** ((2 + rng.next() * 3) / 20), (0.015 + rng.next() * 0.02) * (0.8 + spN * 0.5), (0.005 + rng.next() * 0.012) / (0.8 + spN * 0.5)); // 양철에 틱
    const pan = rng.bi() * (kind < 0.5 ? 0.5 : kind < 0.85 ? 0.7 : 0.8); const a = ((pan + 1) * Math.PI) / 4; const gl = Math.cos(a); const gr = Math.sin(a); const { one, dl, dr } = this; const pos = this.pos + late; for (let i = 0; i < n; i++) { const k = (pos + i) & 8191; dl[k] += one[i] * gl; dr[k] += one[i] * gr; }
    if (events.length < 32 && rng.next() < 2.5 / rate) events.push({ at: 0, pan, dist: 1 + 3 * rng.next(), amp: 0.5 + 0.8 * rng.next() }); // 화면에는 1초에 두셋만 알린다
  }

  // 짧은 잡음 하나. 크기는 vol 에서 0.001 까지 sec 초 동안 고른 비율로 준다
  burst(rate, f, vol, sec) { const { one, sr } = this; const x = this.short[this.rng.u32() & 3]; const n = Math.min(LONGEST, Math.floor((sec + 0.01) * sr), Math.floor((x.length - 1) / rate)); for (let i = 0; i < n; i++) { const p = i * rate; const k = p | 0; one[i] = f.tick(x[k] + (x[k + 1] - x[k]) * (p - k)) * fall(vol, i / sr / sec); } return n; }

  ping(freq, q, vol, sec) { const { one, sr } = this; const f = new Biquad().highpass(3000, q, sr); const n = Math.min(LONGEST, Math.floor((sec + 0.005) * sr)); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr / sec; ph += (freq * 0.5 ** Math.min(1, t)) / sr; const u = ph - Math.floor(ph); one[i] = f.tick(u < 0.25 ? 4 * u : u < 0.75 ? 2 - 4 * u : 4 * u - 4) * fall(vol, t); } return n; }

  // 비의 크기가 움직이는 양(좌우의 배수): 비 전체가 함께 느리게, 겹마다 좌우 따로 빠르게. 빗소리는 방울이 몰릴 때 솟을 뿐 뚝 꺼지지는 않으므로 줄 때는 절반만 움직인다
  sway(dt) {
    const up = (x) => dbToGain((x > 0 ? 1.2 * x : 0.6 * x) - 0.2); const all = 0.2 * this.wave[0].step(dt) + 0.3 * this.wave[1].step(dt);
    return this.own.map((o) => { const [a, b, c, e] = o.map((x) => x.step(dt)); return [up(all + 0.4 * a + c), up(all + 0.2 * a + 0.35 * b + 0.5 * c + 0.87 * e)]; });
  }

  // 잡음 한 겹. 크기는 묶음 안에서 앞 값에서 새 값으로 이어 간다
  hiss(o, n, l, r) {
    const l0 = o.l ?? l; const r0 = o.r ?? r; o.l = l; o.r = r; if (l0 + l + r0 + r < 1e-6) return; const { nx, bl, br } = this; const [f, g] = o.f;
    for (let i = 0; i < n; i++) { const t = i / n; const a = nx.bi() * o.same; const b = nx.bi() * o.other; bl[i] += f.tick(a + b) * (l0 + (l - l0) * t); br[i] += g.tick(a - b) * (r0 + (r - r0) * t); }
  }

  // L, R 에 더한다. g0, g1: 이번 묶음 첫머리와 끝의 크기
  render(L, R, n, g0, g1, { density: d, speed, wind, drop }, events, part = null) {
    const { bl, br, dl, dr, hall, glass } = this; const dt = n / this.sr; const on = (k) => !part || part.includes(k); const dev = (speed - 0.5) / 2.5 - usualSpeed(d); this.heard = true;
    const t0 = this.take; if (this.rain && t0 < 1) this.take = Math.min(1, t0 + dt / TAKE); const t1 = this.take; const code = t1 < 1 ? Math.cos(t1 * Math.PI * 0.5) * dbToGain(lift(d)) * FIT : 0; const tape = (t) => (t < 1 ? Math.sin(t * Math.PI * 0.5) : 1);
    for (this.left -= dt; this.left <= 0; this.left += FRAME) this.frame(d, speed, wind, events);

    const k = on('bed') ? code : 0; const w = on('wind') ? dbToGain(lift(Math.max(d, FEW))) : 0; const move = this.sway(dt); bl.fill(0); br.fill(0);
    [d * 0.2 * (1 + dev * 0.5) * k, d * 0.35 * k, Math.max(0, (d - 0.5 + dev * 0.3) * 0.5) * k, wind * 0.25 * w, Math.max(0, (wind - 0.2) * 0.3) * w, Math.max(0, (wind - 0.5) * 0.15) * w].forEach((to, q) => { const [l, r] = move[q] ?? [1, 1]; this.hiss(this.layers[q], n, to * l, to * r); });
    if (this.rain) this.rain.render(L, R, n, g0 * tape(t0), g1 * tape(t1), d, dev, events, on);

    const dg = on('near') ? clamp(drop, 0, 1) * PUSH * code : 0;
    for (let i = 0; i < n; i++) { const p = (this.pos + i) & 8191; const l = bl[i] + dl[p] * dg; const r = br[i] + dr[p] * dg; dl[p] = 0; dr[p] = 0; hall.tick(l, r); const g = g0 + ((g1 - g0) * i) / n; L[i] += (glass[0].tick(l) + hall.l) * g; R[i] += (glass[1].tick(r) + hall.r) * g; }
    this.pos = (this.pos + n) & 8191;
  }
}
function fall(vol, t) { return vol * (0.001 / vol) ** Math.min(1, t); }
