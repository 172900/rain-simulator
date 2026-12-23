// 엔진 소리를 WAV 로 뽑는다. 쓰는 법: node tools/sound/render-wav.mjs <결과.wav> --voice keep --scene rain [--sec 30] [--wind 0] [--seed 7]
import { writeWav } from '../lib/wav.mjs';
import { render } from './render.mjs';

const [out, ...rest] = process.argv.slice(2); const o = {};
for (let i = 0; i < rest.length; i += 2) o[rest[i].slice(2)] = rest[i + 1];
const params = o.wind === undefined ? {} : { wind: +o.wind };
const r = render({ voice: o.voice, scene: o.scene ?? 'rain', seconds: +(o.sec ?? 30), seed: +(o.seed ?? 7), params });
writeWav(out, r.L, r.R);
