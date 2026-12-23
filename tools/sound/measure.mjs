// 소리 파일을 재서 녹음 범위와 견준다. 장면: light rain heavy monsoon window
// 쓰는 법: node tools/sound/measure.mjs 파일.wav [--scene rain] [--json]
import { readWav } from '../lib/wav.mjs';
import { analyze, repeat, OCTAVES } from './stats.mjs';
import { compare, misses, table } from './reference.mjs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const files = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--'));
for (const f of files) {
  const { L, R, rate } = readWav(f);
  if (rate !== 48000) throw new Error(`48kHz 파일만 잰다: ${f} (${rate})`);
  const s = analyze(L, R);
  if (args.includes('--json')) {
    console.log(JSON.stringify({ file: path.basename(f), ...s, repeat2: repeat(L, 2), repeat3: repeat(L, 3) }));
    continue;
  }
  console.log(`\n${path.basename(f)}  음량 ${s.lufs.toFixed(1)} LUFS · 최대 ${s.peakDb.toFixed(1)} dBFS · 2초 되풀이 ${repeat(L, 2).toFixed(3)}`);
  const scene = opt('scene');
  if (scene) { const r = compare(s, scene); console.log(table(r)); console.log(`  범위 밖 ${misses(r)}개 / 따지는 항목 ${r.filter((x) => x.judged).length}개`); }
  else console.log(OCTAVES.map((c, i) => `${c}:${s.shape[i].toFixed(1)}`).join(' '));
}
