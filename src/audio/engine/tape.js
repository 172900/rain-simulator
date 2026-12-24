// 녹음한 비를 이음매 없이 이어 튼다. 층마다 몇 초짜리 토막을 무작위 자리에서 골라 겹쳐 잇고, 비의 양에 따라 이웃한 두 층을 섞는다.
import { Biquad, Rng, clamp, dbToGain, lerp } from './dsp.js';

const STEP = 0.25; // 토막 고를 때 보는 크기 표의 간격(초)
const NEED = 0.35; // 이만큼 이상 들리는 층의 방울만 화면에 알린다
// 비의 양에 따른 음량(LUFS). 코드로 만든 비와 같은 줄을 쓴다
const LOUD = { out: [[0.25, -26], [0.5, -21], [0.7, -18], [1, -15]], win: [[0.25, -32], [0.5, -27], [0.7, -24.5], [1, -21.5]] };
const line = (p, x) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return lerp(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p[p.length - 1][1]; };

// 녹음 하나. L, R 은 -23 LUFS 로 맞춘 소리, hits 는 녹음 속 가까운 방울이 난 자리 [초, 좌우, 크기]
export class Tape {
  constructor(sr, { L, R, hits = [] }, rng) {
    this.sr = sr; this.L = L; this.R = R; this.hits = hits; this.rng = rng; this.len = L.length; this.old = []; this.a = null; this.b = null; this.unit = L instanceof Int16Array ? 1 / 32767 : 1; // 브라우저는 메모리를 아끼려고 16비트로 준다
    const w = Math.round(STEP * sr); this.rms = new Float32Array(Math.floor(this.len / w)); for (let k = 0; k < this.rms.length; k++) { let e = 0; for (let i = k * w; i < (k + 1) * w; i += 4) e += L[i] * L[i] + R[i] * R[i]; this.rms[k] = 10 * Math.log10(e * this.unit * this.unit + 1e-9); }
  }

  level(at) { const k = clamp(Math.floor(at / this.sr / STEP), 0, this.rms.length - 1); let s = 0; let n = 0; for (let i = k; i < Math.min(this.rms.length, k + 5); i++) { s += this.rms[i]; n++; } return s / n; }

  // 다음 토막: 요즘 튼 자리와 덜 겹치고, 지금 소리와 크기가 비슷한 곳에서 시작한다
  next(from) {
    const { sr, rng } = this; const fade = Math.round(rng.range(1.2, 2) * sr); const size = Math.min(this.len, Math.round(rng.range(5, 9.5) * sr)); let best = 0; let score = Infinity;
    for (let k = 0; k < 20; k++) {
      const at = Math.floor(rng.next() * (this.len - size + 1)); let s = from === null ? 0 : Math.abs(this.level(at) - this.level(from)) * 0.5;
      this.old.forEach((o, i) => { const over = Math.max(0, Math.min(at + size, o.to) - Math.max(at, o.at)) / sr; const near = Math.max(0, 1.5 - Math.abs(at - o.at) / sr); s += (over * 0.5 + near * 4) * (i + 1) / this.old.length; });
      if (s < score) { score = s; best = at; }
    }
    this.old.push({ at: best, to: best + size }); if (this.old.length > 4) this.old.shift();
    let h = 0; while (h < this.hits.length && this.hits[h][0] * sr < best) h++;
    return { pos: best, end: best + size, fade, in: 0, h };
  }

  // gl, gr: 이번 묶음 첫머리와 끝의 크기 둘씩
  render(L, R, n, g0, g1, events, heard) {
    this.a ??= this.next(null); if (!this.first) { this.first = true; this.a.in = this.a.fade; }
    if (!this.b && this.a.end - this.a.pos <= this.a.fade + n) { this.b = this.next(this.a.end - this.a.fade); this.b.fade = Math.min(this.b.fade, Math.max(n, this.a.end - this.a.pos - n)); this.out = { left: this.b.fade, of: this.b.fade }; }
    for (const f of [this.a, this.b]) {
      if (!f) continue; const going = f === this.a && this.b; const { L: x, R: y, unit } = this;
      for (let i = 0; i < n; i++) {
        let w = 1; if (going) { const t = Math.max(0, this.out.left - i) / this.out.of; w = Math.sin(t * Math.PI * 0.5); } else if (f.in < f.fade) { w = Math.sin((f.in / f.fade) * Math.PI * 0.5); f.in++; }
        const p = f.pos + i; if (p >= this.len) break; const g = (g0 + ((g1 - g0) * i) / n) * w * unit; L[i] += x[p] * g; R[i] += y[p] * g;
      }
      f.pos += n; const now = f.pos / this.sr;
      while (f.h < this.hits.length && this.hits[f.h][0] < now) { const [, pan, amp] = this.hits[f.h++]; if (heard && !going && events.length < 32) events.push({ at: 0, pan, dist: 1 + 3.2 * (1 - Math.min(1, amp)), amp: 0.5 + amp }); }
    }
    if (this.b) { this.out.left -= n; if (this.out.left <= 0) { this.a = this.b; this.b = null; } }
  }
}

export class Tapes {
  // list: [{ place: 'out' | 'win', i, L, R, hits }]. i 는 그 녹음이 맡는 비의 양
  constructor(sr, list, seed) {
    this.sr = sr; const rng = new Rng(seed + 71); this.group = { out: [], win: [] }; for (const t of list) this.group[t.place].push({ i: t.i, tape: new Tape(sr, t, new Rng(seed + 72 + rng.u32() % 9999)), g: 0 });
    for (const k of ['out', 'win']) this.group[k].sort((a, b) => a.i - b.i); this.shelf = [new Biquad(), new Biquad()]; this.tl = new Float32Array(128); this.tr = new Float32Array(128);
  }

  // dev: 빗줄기 빠르기가 그 비의 보통 빠르기에서 벗어난 만큼. 빠르면 조금 밝고 크게
  render(L, R, n, { density, dev, inside, sway, events }) {
    const { tl, tr } = this; tl.fill(0); tr.fill(0);
    for (const place of ['out', 'win']) {
      const list = this.group[place]; const room = place === 'win' ? Math.sin(inside * Math.PI * 0.5) : Math.cos(inside * Math.PI * 0.5); const low = density < 0.25 ? 14 * Math.log10(Math.max(density / 0.25, 1e-3)) : 0; const gain = density < 0.002 ? 0 : room * dbToGain(line(LOUD[place], density) + 23 + low + sway + dev * 2);
      let k = 1; while (k < list.length - 1 && list[k].i < density) k++; const t = list.length < 2 ? 0 : clamp((density - list[k - 1].i) / (list[k].i - list[k - 1].i), 0, 1);
      list.forEach((o, j) => { const w = list.length < 2 ? 1 : j === k - 1 ? Math.cos(t * Math.PI * 0.5) : j === k ? Math.sin(t * Math.PI * 0.5) : 0; const g = w < 1e-3 ? 0 : w * gain; if (g > 1e-5 || o.g > 1e-5) o.tape.render(tl, tr, n, o.g, g, events, w * room > NEED && density > 0.02); o.g = g; });
    }
    for (let c = 0; c < 2; c++) { const s = this.shelf[c]; s.highshelf(3500, clamp(dev * 6, -5, 5), this.sr); const x = c ? tr : tl; const y = c ? R : L; for (let i = 0; i < n; i++) y[i] += s.tick(x[i]); }
  }
}
