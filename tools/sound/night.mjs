// 자연 모드 시험. 듣지 않고 셈으로 본다.
//   1. 날씨 계획을 8시간치 빨리 돌려 범위 · 빠르기 · 천둥 상한을 본다
//   2. 소리를 실제로 뽑아 갑자기 커지는 순간이 없는지 본다(일꾼 넷이 나눠 한다). 쓰는 법: node tools/sound/night.mjs [--minutes 10]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Conductor } from '../../src/audio/engine/conductor.js'; import { BLOCK } from '../../src/audio/engine/engine.js'; import { NIGHT, Night, reach } from '../../src/audio/engine/night.js'; import { Thunder } from '../../src/audio/engine/thunder.js';
import { loudOut } from '../../src/audio/engine/voices.js'; import { corr, loudness } from './stats.mjs'; import { PRESETS } from './render.mjs'; import { productTape, windowTapes } from './tape.mjs';

const SR = 48000;
function play({ sleep, thunder, density, indoor }, minutes) {
  const c = new Conductor(SR, { seed: 11, params: { ...PRESETS.rain, density, thunder, indoor, drop: 0.5, volume: 1, sleep } }); c.set({ tape: productTape(), windowTape: windowTapes(), quiet: true });
  const hop = Math.round((SR * 0.4) / BLOCK) * BLOCK; const L = new Float32Array(hop); const R = new Float32Array(hop); const out = []; const rain = [];
  for (let t = 0; t < minutes * 60; t += hop / SR) { c.render(L, R, hop); let e = 0; for (let k = 0; k < hop; k++) e += L[k] * L[k] + R[k] * R[k]; out.push(10 * Math.log10(e / hop + 1e-12)); rain.push(c.engine.p.density.v); }
  let rise = 0; let quick = 0; for (let k = 8; k < out.length; k++) { const m = out.slice(k - 8, k - 1).sort((a, b) => a - b)[3]; rise = Math.max(rise, out[k] - m); if (k > 8) quick = Math.max(quick, out[k] - out[k - 1]); } return { rise, quick, peak: Math.max(...out.slice(8)), least: Math.min(...rain.slice(8)), most: Math.max(...rain) };
}
if (!isMainThread) { parentPort.on('message', (m) => { if (!m) return parentPort.close(); parentPort.postMessage([m[0], play(m[1], workerData.minutes)]); }); } else {
let bad = 0; const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? '통과' : '실패'}  ${text}`); }; const HOURS = 8; const DT = 0.05;
const THUNDER = { light: 0, rain: 0.1, heavy: 0.3, downpour: 0.6, monsoon: 0.9 }; const NAME = { light: '가랑비', rain: '보통비', heavy: '굵은비', downpour: '장대비', monsoon: '장마비' };

console.log(`계획: ${HOURS}시간, 비 종류마다 씨앗 다섯`);
for (const [k, { density: c }] of Object.entries(PRESETS)) {
  const [lo, hi] = reach(c); let least = 9; let most = 0; let fast = 0; let loud = 0; let top = 0; let n = 0; let tight = 1e9; let near = 1e9; let power = 0; let busy = 0; const heavy = [0, 0]; const thin = [0, 0]; let turns = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const w = new Night(seed); w.aim(c, THUNDER[k]); w.start(); let was = w.density; let last = -1e9; const times = [];
    for (let t = 0; t < HOURS * 3600; t += DT) {
      const leg = w.to; const s = w.step(DT); if (w.to !== leg) turns++; const d = w.density; least = Math.min(least, d); most = Math.max(most, d); fast = Math.max(fast, Math.abs(d - was) / DT); loud = Math.max(loud, Math.abs(loudOut(d) - loudOut(was)) / DT); top = Math.max(top, w.thunder); was = d;
      const side = w.x > 0.3 ? heavy : w.x < -0.3 ? thin : null; if (side) side[1] += DT;
      if (s) { n++; tight = Math.min(tight, t - last); last = t; times.push(t); while (times[0] < t - 60) times.shift(); busy = Math.max(busy, times.length); power = Math.max(power, s.power); const v = new Thunder(48000, 1); v.strike(s); near = Math.min(near, v.voices[0].near); if (side) side[0]++; }
    }
  }
  const per = (q) => (q[0] / q[1]) * 600; const th = THUNDER[k] > 0;
  say(least >= lo - 1e-9 && most <= hi + 1e-9 && most - least > (hi - lo) * 0.9 && fast < ((1.5 / NIGHT.slow[0]) * Math.max(hi - c, c - lo)) * 1.01 && loud < 0.15, `${NAME[k]}(${c}): 비 ${least.toFixed(2)}~${most.toFixed(2)}(허락 ${lo.toFixed(2)}~${hi.toFixed(2)}), 음량은 빨라도 1초에 ${loud.toFixed(2)}dB, 방향은 평균 ${((HOURS * 5 * 60) / turns).toFixed(1)}분마다 바뀐다`);
  say(th ? top <= NIGHT.thunder && tight > NIGHT.rest - DT * 1.5 && near >= NIGHT.near - 60 && per(heavy) > per(thin) * 1.5 : n === 0, th ? `  천둥 값 ${THUNDER[k]} → 최대 ${top.toFixed(2)}, 10분에 비가 굵을 때 ${per(heavy).toFixed(1)}번 · 가늘 때 ${per(thin).toFixed(1)}번, 1분에 많아야 ${busy}번, 간격 ${tight.toFixed(0)}초 넘음, 가장 가까운 줄기 ${(near / 1000).toFixed(2)}km` : '  천둥을 0 으로 두면 치지 않는다');
}
{ // 같은 무늬가 되풀이되는가: 10초마다 뽑은 8시간치를 스스로와 밀어 견준다
  const w = new Night(3); w.aim(0.5, 0.1); w.start(); const x = []; for (let t = 0; t < HOURS * 3600; t += 1) { w.step(1); if (t % 10 === 0) x.push(w.x); } let most = 0; let at = 0; for (let lag = 60; lag < x.length / 2; lag++) { const r = corr(x.slice(0, -lag), x.slice(lag)); if (r > most) { most = r; at = lag / 6; } } say(most < 0.45, `되풀이: 10분 넘게 밀어 견준 상관은 가장 커도 ${most.toFixed(2)}(${at.toFixed(0)}분)`);
}

const i = process.argv.indexOf('--minutes'); const minutes = i < 0 ? 10 : Number(process.argv[i + 1]); console.log(`\n소리: ${minutes}분씩 뽑아 0.4초마다 잰 음량. 앞 3초의 가운데값보다 얼마나 솟는가`);
const line = (n, r) => `${n}: 솟음 ${r.rise.toFixed(1)}dB, 0.4초 사이 ${r.quick.toFixed(1)}dB, 가장 클 때 ${r.peak.toFixed(1)}dBFS, 비 ${r.least.toFixed(2)}~${r.most.toFixed(2)}`;
const CASES = [['야외 보통비', { density: 0.5, thunder: 0.1, indoor: 0 }], ['야외 보통비, 천둥 손잡이 끝까지', { density: 0.5, thunder: 1, indoor: 0 }], ['창가 보통비, 천둥 손잡이 끝까지', { density: 0.5, thunder: 1, indoor: 1 }], ['야외 가랑비, 천둥 손잡이 끝까지', { density: 0.25, thunder: 1, indoor: 0 }], ['야외 장마비', { density: 1, thunder: 0.9, indoor: 0 }]]; const jobs = CASES.flatMap(([, q]) => [{ ...q, sleep: false }, { ...q, sleep: true }]); const done = []; let next = 0;
await Promise.all([0, 1, 2, 3].map(() => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { minutes } }); const give = () => { if (next < jobs.length) w.postMessage([next, jobs[next++]]); else w.postMessage(null); }; w.on('message', ([k, r]) => { done[k] = r; give(); }); w.on('error', no); w.on('exit', ok); give(); })));
CASES.forEach(([name], k) => { const [off, on] = [done[2 * k], done[2 * k + 1]]; console.log(`      ${line(`${name} · 자연 모드 끔`, off)}`); say(on.rise < 9 && on.quick < 6, line(`${name} · 자연 모드`, on)); });
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exitCode = bad ? 1 : 0;
}
