// 이름을 숨기고 바꿔 듣는 비교 페이지를 HTML 하나로 만든다. 녹음이 들어가므로 결과는 저장소 밖에 둔다.
// 쓰는 법: node tools/sound/listening-page.mjs <설정.json> <결과.html>
// 설정: { round, page?: 페이지 틀(보통 listen.html, 한 장면을 놓고 고를 때는 direction.html), intro?·image?: direction.html 의 안내 글과 맨 위 그림(JPEG), credits, loop?: 되풀이 길이(초, 보통 24), why?: 그 길이로 정한 까닭, off?: 무엇을 껐는지(보통 「바람과 천둥은 껐습니다.」), scenes: [{ label, what?: '천둥', real?: { wav, start, note }, clips: [{ name, wav, start }] }] }  (wav 는 48kHz)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readWav, writeWav } from '../lib/wav.mjs';
import { loudness } from './stats.mjs';

const [conf, out] = process.argv.slice(2);
const C = JSON.parse(fs.readFileSync(conf, 'utf8')); const SR = 48000;
const LOOP = C.loop ?? 24; const FADE = 2; const PAD = 0.4; const LUFS = -28;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'listen-'));

// 끝 2초를 처음과 섞어 이음매 없이 되풀이되게 하고, 앞뒤에 0.4초씩 덧대 압축이 만드는 앞뒤 틈을 피한다
function loop({ wav, start = 0 }) {
  const w = readWav(wav); const a = Math.round(start * SR); const n = LOOP * SR; const f = FADE * SR; const p = Math.round(PAD * SR);
  if (a + n + f > w.frames) throw new Error(`${wav}: ${start}초부터 ${LOOP + FADE}초가 안 된다`);
  return [w.L, w.R].map((x) => {
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / f; y[i] = t < 1 ? x[a + i] * Math.sin((t * Math.PI) / 2) + x[a + n + i] * Math.cos((t * Math.PI) / 2) : x[a + i]; }
    return Float32Array.from({ length: n + 2 * p }, (_, i) => y[(i - p + n) % n]);
  });
}
const peakOf = (c) => c.reduce((m, x) => x.reduce((q, v) => Math.max(q, Math.abs(v)), m), 0);

const data = { round: C.round, credits: C.credits ?? '', pad: PAD, loop: LOOP, why: C.why, off: C.off, intro: C.intro, image: C.image && `data:image/jpeg;base64,${fs.readFileSync(C.image, 'base64')}`, scenes: [] };
for (const s of C.scenes) {
  const all = [...(s.real ? [s.real] : []), ...s.clips].map((c) => ({ c, x: loop(c) }));
  for (const o of all) { const l = loudness(...o.x); const g = 10 ** ((LUFS - l) / 20); o.x = o.x.map((x) => x.map((v) => v * g)); o.lufs = l; o.peak = 20 * Math.log10(peakOf(o.x)); }
  const over = Math.max(0, ...all.map((o) => o.peak + 1.5)); // 하나라도 넘치면 장면 전체를 같은 만큼 줄인다
  if (over) for (const o of all) o.x = o.x.map((x) => x.map((v) => v * 10 ** (-over / 20)));
  const enc = all.map((o, i) => {
    const f = path.join(tmp, `${data.scenes.length}-${i}`); writeWav(`${f}.wav`, ...o.x);
    execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '256000', '-q', '127', '-s', '0', `${f}.wav`, `${f}.m4a`]);
    console.log(`${s.label}\t${o.c.name ?? `실제 ${s.what ?? '비'}: ${o.c.note}`}\t원래 ${o.lufs.toFixed(1)} LUFS\t맞춘 뒤 ${loudness(...o.x).toFixed(1)} LUFS\t최대 ${(o.peak - over).toFixed(1)} dBFS`);
    return fs.readFileSync(`${f}.m4a`).toString('base64');
  });
  const real = s.real && { note: s.real.note, data: enc.shift() }; data.scenes.push({ label: s.label, what: s.what, real, clips: s.clips.map((c, i) => ({ name: c.name, data: enc[i] })) });
}
fs.rmSync(tmp, { recursive: true });
const html = fs.readFileSync(new URL(C.page ?? 'listen.html', import.meta.url), 'utf8').replace('/*DATA*/', () => JSON.stringify(data));
fs.writeFileSync(out, html); console.log(path.basename(out), `${(html.length / 1e6).toFixed(1)}MB`);
