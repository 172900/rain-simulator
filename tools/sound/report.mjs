// 장면마다 엔진 소리를 뽑아 실제 녹음 범위와 견준다. 쓰는 법: node tools/sound/report.mjs [--voice dense,keep] [--scene rain,window] [--full]
import { analyze } from './stats.mjs';
import { compare, misses, table } from './reference.mjs';
import { render } from './render.mjs';
import { DEFAULT_VOICE } from '../../src/audio/engine/voices.js';

const args = process.argv.slice(2); const opt = (k, d) => { const i = args.indexOf(`--${k}`); return (i >= 0 ? args[i + 1] : d).split(','); };
const voices = opt('voice', DEFAULT_VOICE); const scenes = opt('scene', 'light,rain,heavy,monsoon,window'); const NAME = { light: '가랑비', rain: '보통비', heavy: '굵은비', monsoon: '장마비', window: '창가' };
let bad = 0;
for (const scene of scenes) for (const voice of voices) {
  const { L, R } = render({ voice, scene, seconds: 24, seed: 7, params: { wind: 0 } }); const s = analyze(L, R); const r = compare(s, scene); const n = misses(r); bad = Math.max(bad, n);
  console.log(`${NAME[scene]} · ${voice}: 범위 밖 ${n} / ${r.filter((x) => x.judged).length}  음량 ${s.lufs.toFixed(1)} LUFS  최대 ${s.peakDb.toFixed(1)} dB  모양 ${s.shape.map((v) => v.toFixed(0)).join(' ')}`);
  if (args.includes('--full')) console.log(table(r));
}
if (args.includes('--check') && bad > 4) { console.error(`범위 밖이 ${bad}개인 장면이 있다`); process.exit(1); }
