// 녹음에서 쓸 구간만 잘라 크기를 맞추고, 가까운 방울이 난 자리를 찾아 둔다. src/audio/tapes 의 두 파일(<이름>.m4a · <이름>.json)이 이렇게 나왔다. 원본 녹음은 저장소에 없다.
// 쓰는 법: node tools/sound/build-tape.mjs <설정.json> <결과 폴더>
// 설정: { kbps, tapes: [{ name, wav, ranges: [[시작, 끝], …], title, creator, license, licenseUrl, page }] }
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { Biquad } from '../../src/audio/engine/dsp.js'; import { readWav, writeWav } from '../lib/wav.mjs'; import { loudness } from './stats.mjs';

const [conf, out] = process.argv.slice(2); const C = JSON.parse(fs.readFileSync(conf, 'utf8')); const SR = 48000; const JOIN = Math.round(1.2 * SR); fs.mkdirSync(out, { recursive: true });

// 떨어진 구간은 1.2초씩 겹쳐 하나로 잇는다
function cut({ wav, ranges }) {
  const w = readWav(wav); if (w.rate !== SR) throw new Error(`48kHz 가 아니다: ${wav}`); const parts = ranges.map(([a, b]) => [w.L, w.R].map((x) => x.slice(Math.round(a * SR), Math.min(w.frames, Math.round(b * SR)))));
  return parts.reduce((acc, p) => acc.map((x, c) => { const y = p[c]; const o = new Float32Array(x.length + y.length - JOIN); o.set(x); for (let i = 0; i < y.length; i++) { const at = x.length - JOIN + i; if (i < JOIN) { const t = (i / JOIN) * Math.PI * 0.5; o[at] = x[at] * Math.cos(t) + y[i] * Math.sin(t); } else o[at] = y[i]; } return o; }));
}
function clean(chs) { return chs.map((x) => { const a = new Biquad().highpass(45, 0.7, SR); const b = new Biquad().highpass(45, 0.7, SR); return x.map((v) => b.tick(a.tick(v))); }); } // 녹음기의 아주 낮은 떨림을 뺀다
// 5초보다 느린 음량 변화만 절반쯤 편다. 결은 건드리지 않는다
function level(chs, half = 0.6) {
  const w = Math.round(SR * 0.5); const n = Math.ceil(chs[0].length / w); const e = Float64Array.from({ length: n }, (_, k) => { let s = 0; for (const x of chs) for (let i = k * w; i < Math.min(x.length, (k + 1) * w); i++) s += x[i] * x[i]; return 10 * Math.log10(s / w + 1e-12); });
  const slow = e.map((_, k) => { let s = 0; let m = 0; for (let j = -6; j <= 6; j++) if (e[k + j] !== undefined) { const g = Math.exp(-((j / 4) ** 2)); s += e[k + j] * g; m += g; } return s / m; }); const mid = [...slow].sort((a, b) => a - b)[n >> 1];
  return chs.map((x) => x.map((v, i) => { const p = i / w - 0.5; const k = Math.max(0, Math.min(n - 1, Math.floor(p))); const t = Math.max(0, Math.min(1, p - k)); const s = slow[k] + ((slow[k + 1] ?? slow[k]) - slow[k]) * t; return v * 10 ** ((-(s - mid) * half) / 20); }));
}
// 유난히 큰 방울만 그 순간(6ms)에 눕힌다. 그대로 두면 틀 때 막이가 비 전체를 눌러 숨 쉬는 소리가 난다
function tame(chs, top = 0.42) {
  const n = chs[0].length; const w = 144; const m = Math.ceil(n / w) + 2; const pk = new Float32Array(m); for (const x of chs) for (let i = 0; i < n; i++) { const k = (i / w | 0) + 1; const v = Math.abs(x[i]); if (v > pk[k]) pk[k] = v; }
  const need = Array.from(pk, (v) => (v > top ? (top / v) ** 0.85 : 1)); const low = need.map((_, k) => Math.min(need[k - 1] ?? 1, need[k], need[k + 1] ?? 1)); let hit = 0; for (const v of need) if (v < 1) hit++;
  return [chs.map((x) => x.map((v, i) => { const q = i / w + 0.5; const k = Math.floor(q); const t = q - k; return v * (low[k] + ((low[k + 1] ?? 1) - low[k]) * (t * t * (3 - 2 * t))); })), hit];
}
// 가까운 방울: 1~6kHz 의 1ms 크기가 둘레보다 11dB 넘게 솟은 자리
function onsets([L, R]) {
  const env = [L, R].map((x) => { const a = new Biquad().highpass(1000, 0.7, SR); const b = new Biquad().lowpass(6000, 0.7, SR); const m = Math.floor(x.length / 48); const o = new Float64Array(m); let k = 0; for (let j = 0; j < m; j++) { let s = 0; for (let i = 0; i < 48; i++) { const y = b.tick(a.tick(x[k++])); s += y * y; } o[j] = s; } return o; });
  const sum = env[0].map((v, i) => v + env[1][i]); const list = []; let last = -999;
  for (let i = 60; i < sum.length - 60; i++) { if (sum[i] < sum[i - 1] || sum[i] <= sum[i + 1] || i - last < 40) continue; const near = Array.from(sum.subarray(i - 60, i + 60)).sort((a, b) => a - b)[60]; const d = 10 * Math.log10(sum[i] / near); if (d < 11) continue; last = i; const pan = Math.max(-1, Math.min(1, (10 * Math.log10(env[1][i] / env[0][i])) / 14)); list.push([i / 1000, +pan.toFixed(2), +Math.min(1.5, (d - 9) / 12).toFixed(2)]); }
  const most = Math.round((L.length / SR) * 5); return list.length <= most ? list : list.sort((a, b) => b[2] - a[2]).slice(0, most).sort((a, b) => a[0] - b[0]);
}

let bytes = 0;
for (const t of C.tapes) {
  let x = level(clean(cut(t))); const g = 10 ** ((-23 - loudness(...x)) / 20); x = x.map((c) => c.map((v) => v * g)); const hits = onsets(x); let bent; [x, bent] = tame(x); const peak = x.reduce((m, c) => c.reduce((q, v) => Math.max(q, Math.abs(v)), m), 0); const room = Math.min(1, 0.98 / peak); // 담을 때만 줄이고 틀 때 되돌린다
  writeWav(`${out}/${t.name}.wav`, ...x.map((c) => c.map((v) => v * room))); execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String((C.kbps ?? 160) * 1000), '-q', '127', '-s', '2', `${out}/${t.name}.wav`, `${out}/${t.name}.m4a`]); const size = fs.statSync(`${out}/${t.name}.m4a`).size; bytes += size;
  const info = { title: t.title, creator: t.creator, license: t.license, licenseUrl: t.licenseUrl, page: t.page, ranges: t.ranges, seconds: +(x[0].length / SR).toFixed(2), gain: +(1 / room).toFixed(4), hits }; fs.writeFileSync(`${out}/${t.name}.json`, `{\n${Object.entries(info).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
  console.log(`${t.name.padEnd(14)}  ${(x[0].length / SR).toFixed(1)}초  올린 크기 ${(20 * Math.log10(g)).toFixed(1)}dB  최대 ${(20 * Math.log10(peak)).toFixed(1)}dBFS  방울 ${(hits.length / (x[0].length / SR)).toFixed(1)}개/초  눕힌 순간 ${bent}곳  ${(size / 1024).toFixed(0)}KB`);
}
console.log(`모두 ${(bytes / 1048576).toFixed(2)}MB (HTML 에 넣으면 ${((bytes * 4) / 3 / 1048576).toFixed(2)}MB)`);
