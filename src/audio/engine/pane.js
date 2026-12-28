// 창가의 비와 바람. 처음 판(커밋 2193abc)이 브라우저 부품으로 내던 소리를 그대로 옮겼다.
// 주인이 2차 듣기에서 창가는 처음 판이 가장 비 같다고 골랐다. 녹음과 숫자가 달라도 맞추지 않는다. 2초마다 도는 잡음과 고른 방울 간격도 그 소리의 일부라 남겼다.
//   잡음 여섯 겹(비 셋 · 바람 셋) + 방울 -> 1200Hz 저역통과(유리) ┐
//                                      └-> 0.4초 방 울림 ───────┴-> 출력
import { Biquad, Rng, clamp, dbToGain } from './dsp.js';
import { fft } from './fft.js';
import { FEW, line, loudWin, usualSpeed } from './voices.js';

export const FRAME = 1 / 60; // 처음 판은 화면 한 장(60Hz)마다 값을 고치고 방울을 떨어뜨렸다
export const PUSH = 10 ** (9.83 / 20); // 처음 판의 눌림틀(문턱 -24dB, 비율 6)이 문턱 아래 소리를 키우는 양. 방울은 문턱에 닿지 않는다
const HALL = 0.15; const HALL_SEC = 0.4;
const PART = 512; const SIZE = PART * 2; // 울림을 토막 내어 셈하는 길이
const LONGEST = 3072;
// 처음 판이 창가에서 내던 음량(LUFS). 음색은 두고 크기만 다른 장면과 견줄 때의 음량 줄에 맞춘다
export const lift = (d) => loudWin(d) - (line([[0.25, -34.56], [0.5, -28.34], [0.7, -25.07], [1, -21.46]], d) + (d < FEW ? 20 * Math.log10(Math.max(d / FEW, 1e-3)) : 0));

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
  // loops: 겹마다 2~3초짜리 잡음을 만들어 돌린다. 새 후보(panes.js)는 돌리지 않으므로 만들지 않는다
  constructor(sr, seed, loops = true) {
    this.sr = sr; const rng = this.rng = new Rng(seed + 91); const noise = (sec) => Float32Array.from({ length: Math.floor(sr * sec) }, () => rng.bi()); const layer = (sec) => ({ x: loops ? noise(sec) : null, at: 0, f: new Biquad(), g: 0 });
    this.hi = layer(2); this.mid = layer(2); this.lo = layer(2); this.wl = layer(3); this.wm = layer(3); this.wh = layer(3); this.all = [this.hi, this.mid, this.lo, this.wl, this.wm, this.wh];
    this.short = [0, 1, 2, 3].map(() => noise(0.08)); this.one = new Float32Array(LONGEST); this.dl = new Float32Array(8192); this.dr = new Float32Array(8192); this.pos = 0;
    this.glass = [new Biquad().lowpass(1200, 10 ** (0.5 / 20), sr), new Biquad().lowpass(1200, 10 ** (0.5 / 20), sr)]; this.hall = new Hall(sr, rng); this.phase = 0; this.left = 0; this.owed = 0; this.ready = false; this.to = new Float64Array(6); this.bed = new Float32Array(128);
  }

  // 화면 한 장마다: 음색이 흔들리고 방울이 떨어진다
  frame(d, speed, wind, events) {
    const { sr } = this; this.phase += FRAME; const p = this.phase; const slow = Math.sin(p * 0.3) * 0.5 + Math.sin(p * 0.17) * 0.5; const fast = Math.sin(p * 0.8) * 0.3 + Math.sin(p * 1.3) * 0.2;
    this.hi.f.bandpass(6000 + slow * 800, 0.4, sr); this.mid.f.bandpass(2000 - d * 1000 + fast * 300, 0.3, sr); this.lo.f.lowpass(400, 10 ** (0.5 / 20), sr); this.wl.f.bandpass(200 + wind * 150, 0.5, sr); this.wm.f.bandpass(600 + wind * 500, 0.8, sr); this.wh.f.bandpass(3000, 1.5, sr);
    const rate = d * d * 90 * (0.6 + (speed / 3) * 0.8); this.shed(rate, (speed - 0.5) / 2.5, events);
  }

  // 이번 장에 떨어질 방울. 처음 판은 고른 간격으로 떨어뜨린다
  shed(rate, spN, events) { this.owed += rate * FRAME; for (; this.owed >= 1; this.owed--) this.drop(spN, rate, events); }

  // late: 이번 장의 첫머리에서 몇 표본 늦게 떨어지나
  drop(spN, rate, events, late = 0) {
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

  // 겹마다의 크기: 비 셋 · 바람 셋. k, w: 비와 바람을 음량 줄에 맞추는 배수
  amounts(d, dev, wind, k, w) {
    const { to } = this; to[0] = d * 0.2 * (1 + dev * 0.5) * k; to[1] = d * 0.35 * k; to[2] = Math.max(0, (d - 0.5 + dev * 0.3) * 0.5) * k; to[3] = wind * 0.25 * w; to[4] = Math.max(0, (wind - 0.2) * 0.3) * w; to[5] = Math.max(0, (wind - 0.5) * 0.15) * w; return to;
  }

  // L, R 에 gain 배로 더한다. g0, g1: 이번 묶음 첫머리와 끝의 크기
  render(L, R, n, g0, g1, { density: d, speed, wind, drop }, events, part = null) {
    for (this.left -= n / this.sr; this.left <= 0; this.left += FRAME) this.frame(d, speed, wind, events);
    const dev = (speed - 0.5) / 2.5 - usualSpeed(d); const k = part && !part.includes('bed') ? 0 : dbToGain(lift(d)); const w = part && !part.includes('wind') ? 0 : dbToGain(lift(Math.max(d, FEW))); const to = this.amounts(d, dev, wind, k, w);
    const { bed, dl, dr, hall, glass } = this; bed.fill(0);
    for (let q = 0; q < 6; q++) { const o = this.all[q]; const end = to[q]; const from = this.ready ? o.g : end; o.g = end; if (from < 1e-6 && end < 1e-6) continue; const { x, f } = o; for (let i = 0; i < n; i++) { bed[i] += f.tick(x[o.at]) * (from + ((end - from) * i) / n); if (++o.at === x.length) o.at = 0; } } this.ready = true;
    const dg = part && !part.includes('near') ? 0 : clamp(drop, 0, 1) * PUSH * dbToGain(lift(d));
    for (let i = 0; i < n; i++) { const p = (this.pos + i) & 8191; const l = bed[i] + dl[p] * dg; const r = bed[i] + dr[p] * dg; dl[p] = 0; dr[p] = 0; hall.tick(l, r); const g = g0 + ((g1 - g0) * i) / n; L[i] += (glass[0].tick(l) + hall.l) * g; R[i] += (glass[1].tick(r) + hall.r) * g; }
    this.pos = (this.pos + n) & 8191;
  }
}
function fall(vol, t) { return vol * (0.001 / vol) ** Math.min(1, t); }
