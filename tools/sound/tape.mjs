// 실행본에 들어가는 녹음을 풀어 엔진이 쓰는 모양으로 준다. 맥의 afconvert 나 ffmpeg 가 있어야 한다.
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { readWav } from '../lib/wav.mjs';

const dir = new URL('../../src/audio/tapes/', import.meta.url); let kept;

export function productTape() {
  if (kept) return kept; const { gain, hits } = JSON.parse(fs.readFileSync(new URL('strasbourg.json', dir), 'utf8')); const from = new URL('strasbourg.m4a', dir).pathname; const to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tape-')), 'a.wav');
  try { execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEF32', from, to]); } catch { execFileSync('ffmpeg', ['-v', 'error', '-i', from, '-c:a', 'pcm_f32le', to]); }
  const w = readWav(to); fs.rmSync(path.dirname(to), { recursive: true }); return (kept = { hits, L: w.L.map((v) => v * gain), R: w.R.map((v) => v * gain) });
}
