// 재는 도구부터 시험한다: 나쁜 예를 나쁘다고 하고, 진짜 녹음은 대체로 통과시키는가.
import { Rng } from '../../src/audio/engine/dsp.js';
import { compare, misses, REFERENCE } from './reference.mjs';
import { render } from './render.mjs';
import { analyze, SR } from './stats.mjs';

let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? '통과' : '실패'}  ${text}`); };
const n = SR * 11.2; const rng = new Rng(4);
const noise = () => Float32Array.from({ length: n }, () => rng.normal() * 0.1);

// 1. 가우스 잡음을 불합격시키는가. 음역 세기를 녹음과 똑같이 맞춰 주어도 결이 다르다고 해야 한다
const g = analyze(noise(), noise());
for (const scene of Object.keys(REFERENCE)) {
  const r = compare(g, scene); const texture = r.filter((x) => x.judged && x.key && x.off !== 0).length;
  say(misses(r) >= 6 && texture >= 2, `가우스 잡음 · ${scene}: 범위 밖 ${misses(r)}개(결 항목 ${texture}개)`);
}

// 2. 녹음 하나를 빼고 남은 것으로 만든 범위에 그 녹음을 넣으면 대체로 안에 드는가
let inside = 0; let all = 0;
for (const [scene, list] of Object.entries(REFERENCE)) for (const name of Object.keys(list)) {
  const keep = REFERENCE[scene]; const { [name]: one, ...rest } = keep; REFERENCE[scene] = rest;
  const r = compare(one, scene).filter((x) => x.judged); inside += r.filter((x) => x.off === 0).length; all += r.length; REFERENCE[scene] = keep;
}
say(inside / all > 0.7, `녹음 하나씩 빼고 재기: 항목의 ${((inside / all) * 100).toFixed(0)}%가 남은 녹음의 범위 안`);

// 3. 방울을 끈 판을 잡아내는가
const one = { i: 0, oct: [-44, -46, -48, -46, -46, -50, -52, -57, -61], sway: 0.4, bandSway: 0.2, bandFlutter: 0.3, grain: 0.011, grainRate: 1200, grainFar: 25, grainHz: 1800, near: 0.1, nearRate: 3.5 };
const table = { out: [one, { ...one, i: 1 }], win: [one, { ...one, i: 1 }] }; // 방울이 들어 있는 시험용 표
const on = render({ table, scene: 'rain', seconds: 11.2 }); const off = render({ table, scene: 'rain', seconds: 11.2, solo: ['bed', 'wind'] });
const a = analyze(on.L, on.R); const b = analyze(off.L, off.R);
say(a.burst - b.burst > 1 && a.envKurt > b.envKurt, `방울 끄기: 튀는 정도 ${a.burst.toFixed(2)} → ${b.burst.toFixed(2)}dB, 첨도 ${a.envKurt.toFixed(2)} → ${b.envKurt.toFixed(2)}`);

// 4. 음량만 바꾼 판에는 결 값이 흔들리지 않는가
const half = analyze(on.L.map((x) => x / 2), on.R.map((x) => x / 2));
say(Math.abs(half.lufs - a.lufs + 6.02) < 0.05 && Math.abs(half.envKurt - a.envKurt) < 0.01, `6dB 줄이기: 음량 ${(half.lufs - a.lufs).toFixed(2)}LU, 결은 그대로`);

// 5. 씨앗이 같으면 똑같은 소리가 나는가
const again = render({ table, scene: 'rain', seconds: 11.2 });
say(again.L.every((x, i) => x === on.L[i]), '같은 씨앗은 표본 하나까지 같다');
process.exitCode = bad ? 1 : 0;
