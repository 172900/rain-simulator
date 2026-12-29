// 녹음한 비를 이음매 없이 이어 튼다. 몇 초짜리 토막을 무작위 자리에서 골라 겹쳐 잇는다.
import { Biquad, Rng, clamp } from './dsp.js';

const STEP = 0.25; // 토막 고를 때 보는 크기 표의 간격(초)
const unitOf = (x) => (x instanceof Int16Array ? 1 / 32767 : 1); // 브라우저는 메모리를 아끼려고 16비트로 준다

// 토막 고를 때 보는 크기 표(dB). 녹음을 다 훑는 일이라, 소리가 나는 중에 넘길 녹음은 화면 쪽에서 미리 셈해 rms 로 함께 준다
export function levels({ L, R }, sr) {
  const w = Math.round(STEP * sr); const u = unitOf(L); return Float32Array.from({ length: Math.floor(L.length / w) }, (_, k) => { let e = 0; for (let i = k * w; i < (k + 1) * w; i += 4) e += L[i] * L[i] + R[i] * R[i]; return 10 * Math.log10(e * u * u + 1e-9); });
}

export class Tape {
  // L, R 은 -23 LUFS 로 맞춘 소리(실수 또는 16비트), hits 는 녹음 속 가까운 방울이 난 자리 [초, 좌우, 크기]. keep: 피할 요즘 토막 수(녹음이 길면 늘린다)
  constructor(sr, { L, R, hits = [], rms }, seed, keep = 4) {
    this.sr = sr; this.keep = keep; this.L = L; this.R = R; this.hits = hits; this.rng = new Rng(seed + 72); this.len = L.length; this.old = []; this.a = null; this.b = null; this.unit = unitOf(L); this.rms = rms ?? levels({ L, R }, sr);
    this.shelf = [new Biquad(), new Biquad()]; this.tl = new Float32Array(128); this.tr = new Float32Array(128);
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
    this.old.push({ at: best, to: best + size }); if (this.old.length > this.keep) this.old.shift();
    let h = 0; while (h < this.hits.length && this.hits[h][0] * sr < best) h++;
    return { pos: best, end: best + size, fade, in: 0, h };
  }

  // g0, g1: 이번 묶음 첫머리와 끝의 크기. dev: 빗줄기 빠르기가 보통에서 벗어난 만큼(빠르면 조금 밝게)
  render(L, R, n, g0, g1, { dev, events }) {
    const { tl, tr } = this; tl.fill(0); tr.fill(0); this.a ??= this.next(null); if (!this.first) { this.first = true; this.a.in = this.a.fade; }
    if (!this.b && this.a.end - this.a.pos <= this.a.fade + n) { this.b = this.next(this.a.end - this.a.fade); this.b.fade = Math.min(this.b.fade, Math.max(n, this.a.end - this.a.pos - n)); this.out = { left: this.b.fade, of: this.b.fade }; }
    for (const f of [this.a, this.b]) {
      if (!f) continue; const going = f === this.a && this.b; const { L: x, R: y, unit } = this;
      for (let i = 0; i < n; i++) {
        let w = unit; if (going) w *= Math.sin((Math.max(0, this.out.left - i) / this.out.of) * Math.PI * 0.5); else if (f.in < f.fade) { w *= Math.sin((f.in / f.fade) * Math.PI * 0.5); f.in++; }
        const p = f.pos + i; if (p >= this.len) break; tl[i] += x[p] * w; tr[i] += y[p] * w;
      }
      f.pos += n; const now = f.pos / this.sr;
      while (f.h < this.hits.length && this.hits[f.h][0] < now) { const [, pan, amp] = this.hits[f.h++]; if (events && !going && events.length < 32) events.push({ at: 0, pan, dist: 1 + 3.2 * (1 - Math.min(1, amp)), amp: 0.5 + amp }); }
    }
    if (this.b) { this.out.left -= n; if (this.out.left <= 0) { this.a = this.b; this.b = null; } }

    for (let c = 0; c < 2; c++) {
      const s = this.shelf[c]; s.highshelf(3500, clamp(dev * 6, -5, 5), this.sr); const x = c ? tr : tl; const y = c ? R : L;
      for (let i = 0; i < n; i++) y[i] += s.tick(x[i]) * (g0 + ((g1 - g0) * i) / n);
    }
  }
}
