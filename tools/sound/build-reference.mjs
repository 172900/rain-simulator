// 녹음 폴더에서 장면마다 통계 범위를 뽑아 reference.json 으로 남긴다. 녹음 파일은 저장소에 넣지 않는다.
// 쓰는 법: node tools/sound/build-reference.mjs <녹음 폴더>   (폴더 안에 sources.json, windows.json 이 있어야 한다)
import fs from 'node:fs';
import path from 'node:path';
import { readWav } from '../lib/wav.mjs';
import { analyze, SR } from './stats.mjs';
import { KEYS } from './reference.mjs';

const dir = process.argv[2];
const plan = JSON.parse(fs.readFileSync(path.join(dir, 'scenes.json'), 'utf8')); // { 장면: { 녹음 이름: 갈래 } }
const src = JSON.parse(fs.readFileSync(path.join(dir, 'sources.json'), 'utf8'));
const win = JSON.parse(fs.readFileSync(path.join(dir, 'windows.json'), 'utf8'));
const r = (v, n = 3) => (Array.isArray(v) ? v.map((x) => +x.toFixed(n)) : +v.toFixed(n));
const noMail = (v) => String(v ?? '').replace(/\s*<?[\w.+-]+@[\w.…-]*>?/g, '').trim(); // 만든 사람 칸에 섞인 메일 주소는 남기지 않는다
const out = {};
for (const [scene, list] of Object.entries(plan)) {
  out[scene] = {};
  for (const [name, kind] of Object.entries(list)) {
    const w = readWav(path.join(dir, `${name}.wav`)); const a = win[name].start * SR; const b = Math.min(w.frames, a + win[name].len * SR);
    const s = analyze(w.L.subarray(a, b), w.R.subarray(a, b));
    const o = { kind, title: src[name].title, creator: noMail(src[name].creator), license: src[name].lic, page: src[name].page, start: (src[name].start ?? 0) + win[name].start, seconds: win[name].len };
    for (const k of KEYS) o[k] = r(s[k]);
    o.shape = r(s.shape, 1); o.modulation = r(s.modulation); o.bandCv = r(s.bandCv);
    out[scene][name] = o;
  }
}
fs.writeFileSync(new URL('./reference.json', import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
for (const [s, l] of Object.entries(out)) console.log(s, Object.keys(l).length, Object.entries(l).map(([n, o]) => `${n}(${o.kind})`).join(' '));
