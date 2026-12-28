// 녹음에서 홀로 떨어진 물방울을 하나씩 오려 같은 크기로 맞추고 한 줄로 늘어놓는다. src/audio/tapes 의 maribor.m4a · maribor.json 이 이렇게 나왔다. 원본 녹음은 저장소에 없다.
// 쓰는 법: node tools/sound/build-drops.mjs <설정.json> <결과 폴더>
// 설정: { name, wav, kbps, title, creator, license, licenseUrl, page, spots: [[방울이 난 초, …], …] }  spots 는 물이 떨어지는 자리마다 쓸 방울들
import { execFileSync } from 'node:child_process'; import fs from 'node:fs';
import { Biquad } from '../../src/audio/engine/dsp.js'; import { readWav, writeWav } from '../lib/wav.mjs';

const [conf, out] = process.argv.slice(2); const C = JSON.parse(fs.readFileSync(conf, 'utf8')); const SR = 48000; const SLOT = 0.32; const LEAD = 0.05; const LONG = 0.2; const LEVEL = -14; fs.mkdirSync(out, { recursive: true });
const w = readWav(C.wav); if (w.rate !== SR) throw new Error('48kHz 가 아니다'); const cut = (x) => { const f = [new Biquad().highpass(250, 0.54, SR), new Biquad().highpass(250, 1.31, SR)]; return x.map((v) => f[1].tick(f[0].tick(v))); }; const ch = [cut(w.L), cut(w.R)]; // 바탕의 낮은 소리를 뺀다
const power = (x, a, n) => { let s = 0; for (let i = a; i < a + n; i++) s += x[i] * x[i]; return s / n; };

// 한 칸: 앞 50ms 는 빈 자리(압축이 앞뒤로 밀려도 잘리지 않게), 방울, 그 뒤 빈 자리. 방울 뒤에 남은 바탕 빗소리는 서서히 지운다
function one(sec) {
  const at = Math.round(sec * SR); const x = power(ch[0], at, 1440) > power(ch[1], at, 1440) ? ch[0] : ch[1]; const from = at - 192; const n = Math.round(LONG * SR); const y = new Float32Array(SLOT * SR); let top = 0; for (let i = 0; i < 1440; i += 48) top = Math.max(top, power(x, from + i, 240)); const g = 10 ** (LEVEL / 20) / Math.sqrt(top);
  for (let i = 0; i < n; i++) { const t = i / SR; const rise = Math.min(1, i / 96); const fall = t < 0.04 ? 1 : 10 ** (-(t - 0.04) * 8) * Math.cos(((t - 0.04) / (LONG - 0.04)) * Math.PI * 0.5); y[Math.round(LEAD * SR) + i] = x[from + i] * g * rise * fall; } return y;
}
let k = 0; const parts = []; const spots = C.spots.map((s) => s.map((sec) => { parts.push(one(sec)); return k++; })); const x = new Float32Array(k * SLOT * SR); parts.forEach((p, i) => x.set(p, i * SLOT * SR)); const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0); const room = Math.min(1, 0.98 / peak);
writeWav(`${out}/${C.name}.wav`, x.map((v) => v * room), x.map((v) => v * room)); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${out}/${C.name}.wav`, '-ac', '1', '-c:a', 'pcm_f32le', `${out}/${C.name}-1.wav`]); execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String((C.kbps ?? 80) * 1000), '-q', '127', '-s', '2', `${out}/${C.name}-1.wav`, `${out}/${C.name}.m4a`]);
const info = { title: C.title, creator: C.creator, license: C.license, licenseUrl: C.licenseUrl, page: C.page, from: C.spots, gain: +(1 / room).toFixed(4), slot: SLOT, spots }; fs.writeFileSync(`${out}/${C.name}.json`, `{\n${Object.entries(info).map(([q, v]) => `  ${JSON.stringify(q)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
console.log(`${C.name}  방울 ${k}개  최대 ${(20 * Math.log10(peak)).toFixed(1)}dBFS  ${(fs.statSync(`${out}/${C.name}.m4a`).size / 1024).toFixed(0)}KB`);
