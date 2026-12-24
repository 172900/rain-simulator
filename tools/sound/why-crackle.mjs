// 지직거림의 원인을 하나씩 끄고 켜서 찾는다. 스트라스부르 녹음(주인이 고른 것)과의 거리가 얼마나 줄어드는지 본다.
// 쓰는 법: node tools/sound/why-crackle.mjs <녹음.wav@초> [voice=dense]
import { readWav } from '../lib/wav.mjs'; import { crackle } from './crackle.mjs'; import { render } from './render.mjs'; import { TABLES } from '../../src/audio/engine/tables.js';

const [ref, voice = 'dense'] = process.argv.slice(2); const [f, t] = ref.split('@'); const w = readWav(f); const target = crackle(w.L, w.R, +(t ?? 0), 24); const row = TABLES[voice].out.find((r) => r.i === 0.5);
const say = (name, c) => console.log(name.padEnd(30), [1, 2, 3].map((b) => `${(c.bands[b].share * 100).toFixed(1).padStart(5)}% ${c.bands[b].rate[1].toFixed(1).padStart(5)}`).join('  |'), '  | 6~16k', (c.spec.slice(18, 23).reduce((a, v) => a + v, 0) / 5 - c.spec[10]).toFixed(1).padStart(6), 'dB  | 4~8k 사라짐', c.bands[2].fall10.toFixed(1), 'ms');
console.log(''.padEnd(30), '2~4k 몫 튐/초 | 4~8k 몫 튐/초 | 8~16k 몫 튐/초'); say('녹음', target);
const run = (name, change = {}, opt = {}) => { const r = render({ table: { out: [{ ...row, ...change }], win: [{ ...row, ...change }] }, scene: 'rain', seconds: 17, params: { wind: 0 }, ...opt }); const L = r.L; const R = opt.mono ? r.L : r.R; say(name, crackle(L, R, 0, 17)); };
const cut = (from) => row.oct.map((v, k) => (k >= from ? -99 : v));
run('그대로'); run('높은 바탕 잡음 끔(4k~)', { oct: cut(6) }); run('바탕 잡음 모두 끔', { oct: cut(0) }); run('잔방울 끔', { grain: 0 }); run('잔방울 수 1/8', { grainRate: row.grainRate / 8 }); run('잔방울 수 1/40', { grainRate: row.grainRate / 40 }); run('잔방울 수 8배', { grainRate: row.grainRate * 8 });
run('시작을 부드럽게(0.6ms)', {}, { shape: { rise: 0.0006 } }); run('「딱」 소리 끔', {}, { shape: { hit: 0 } }); run('울림 절반', {}, { shape: { short: 0.5 } }); run('좌우 같게', {}, { mono: true });
run('먼 방울의 높은 소리 줄임', { air: 0.25 }, { shape: {} }); run('+ 높은 바탕 끔', { oct: cut(6), air: 0.25 }, { shape: {} }); run('+ 울림 절반', { oct: cut(6), air: 0.25 }, { shape: { short: 0.5 } }); run('+ 드물게 큰 방울', { oct: cut(6), air: 0.25, heavy: 0.4 }, { shape: { short: 0.5 } });
