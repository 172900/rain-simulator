// 장면마다 엔진 소리를 뽑아 실제 녹음들의 범위와 견준다. 참고로만 본다: 주인은 창가에서 범위 밖이 가장 많은 소리를 골랐다. 고른 소리 그대로인지는 chosen.mjs 가 본다.
// 쓰는 법: node tools/sound/report.mjs [--scene rain,window] [--full]
import { analyze } from './stats.mjs';
import { compare, misses, table } from './reference.mjs';
import { render } from './render.mjs';

const args = process.argv.slice(2); const opt = (k, d) => { const i = args.indexOf(`--${k}`); return (i >= 0 ? args[i + 1] : d).split(','); };
const scenes = opt('scene', 'light,rain,heavy,monsoon,window'); const NAME = { light: '가랑비', rain: '보통비', heavy: '굵은비', monsoon: '장마비', window: '창가' };
for (const scene of scenes) {
  const { L, R } = render({ scene, seconds: 24, seed: 7, params: { wind: 0 } }); const s = analyze(L, R); const r = compare(s, scene); const n = misses(r);
  console.log(`${NAME[scene]}: 범위 밖 ${n} / ${r.filter((x) => x.judged).length}  음량 ${s.lufs.toFixed(1)} LUFS  최대 ${s.peakDb.toFixed(1)} dB  모양 ${s.shape.map((v) => v.toFixed(0)).join(' ')}`);
  if (args.includes('--full')) console.log(table(r));
}
