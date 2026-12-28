// 실행본에 들어가는 녹음을 풀어 엔진이 쓰는 모양으로 준다. 맥의 afconvert 나 ffmpeg 가 있어야 한다.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { SILLS } from '../../src/audio/engine/sill.js'; import { readWav } from '../lib/wav.mjs';

const dir = new URL('../../src/audio/tapes/', import.meta.url); const kept = {};

// 창가 후보마다 엔진에 넘길 녹음. 녹음을 쓰지 않는 후보는 null
export const windowTape = (name) => (name === 'tape' ? productTape('toulon') : SILLS[name] ? { shut: productTape('malvern'), open: productTape('sherwood'), drops: productTape('maribor') } : null);

// name: src/audio/tapes 의 녹음 이름. strasbourg 는 야외 보통비, 나머지는 창가 후보가 쓴다
export function productTape(name = 'strasbourg') {
  if (kept[name]) return kept[name]; const { gain, hits, slot, spots } = JSON.parse(fs.readFileSync(new URL(`${name}.json`, dir), 'utf8')); const from = new URL(`${name}.m4a`, dir).pathname; const to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tape-')), 'a.wav');
  try { execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEF32', from, to]); } catch { execFileSync('ffmpeg', ['-v', 'error', '-i', from, '-c:a', 'pcm_f32le', to]); }
  const w = readWav(to); fs.rmSync(path.dirname(to), { recursive: true }); return (kept[name] = { hits, slot, spots, L: w.L.map((v) => v * gain), R: w.R.map((v) => v * gain) });
}
