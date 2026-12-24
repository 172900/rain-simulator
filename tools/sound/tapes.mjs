// build-tapes.mjs 가 만든 폴더를 엔진이 쓰는 모양으로 읽는다
import fs from 'node:fs'; import path from 'node:path'; import { readWav } from '../lib/wav.mjs';

export function loadTapes(dir) { return JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).map((t) => { const w = readWav(path.join(dir, `${t.name}.wav`)); return { ...t, L: w.L.map((v) => v * t.gain), R: w.R.map((v) => v * t.gain) }; }); }
