// 넘어가기 시험: 비의 양과 장면을 도중에 바꿔도 소리가 끊기거나 튀지 않는가. 20ms 마다 음역 다섯의 세기를 재어, 가만히 둘 때의 흔들림과 견준다.
// 쓰는 법: node tools/sound/sweep.mjs [--full]
import { Biquad } from '../../src/audio/engine/dsp.js'; import { render, PRESETS } from './render.mjs';

const SR = 48000; const HOP = 960; const BANDS = [[80, 300], [300, 900], [900, 2500], [2500, 6000], [6000, 14000]]; const db = (p) => 10 * Math.log10(p + 1e-14); const full = process.argv.includes('--full'); let bad = 0;
function bands({ L, R }) { return BANDS.map(([a, b]) => { const n = Math.floor(L.length / HOP); const e = new Float64Array(n); for (const x of [L, R]) { const f = [new Biquad().highpass(a, 0.7, SR), new Biquad().lowpass(b, 0.7, SR)]; for (let i = 0; i < n * HOP; i++) { const y = f[1].tick(f[0].tick(x[i])); e[(i / HOP) | 0] += y * y; } } return Array.from(e, (v) => v / HOP / 2); }); }
const smooth = (e, k) => e.map((_, i) => { let s = 0; let n = 0; for (let j = i; j < Math.min(e.length, i + k); j++) { s += e[j]; n++; } return db(s / n); }); // k 토막을 묶은 세기
const jump = (e, k) => { const s = smooth(e, k); let most = 0; for (let i = 0; i + 2 * k < s.length; i++) most = Math.max(most, Math.abs(s[i + k] - s[i])); return most; }; // 이웃한 두 묶음의 가장 큰 차이
const rain = { ...PRESETS.rain, wind: 0 }; const pour = { ...PRESETS.monsoon, wind: 0 };
const CASES = [['가만히 둔 보통비', rain, []], ['가만히 둔 장마비', pour, []], ['가만히 둔 창가', { ...rain, indoor: 1 }, []], ['보통비 → 장마비(프리셋)', rain, [{ at: 4, ...pour }]], ['장마비 → 보통비(프리셋)', pour, [{ at: 4, ...rain }]], ['비의 양을 10초에 걸쳐 0.25 → 1', { ...rain, density: 0.25 }, Array.from({ length: 101 }, (_, k) => ({ at: 1 + k / 10, density: 0.25 + 0.0075 * k }))], ['야외 → 창가 → 야외(보통비)', rain, [{ at: 3, indoor: 1 }, { at: 8, indoor: 0 }]], ['야외 → 창가 → 야외(장마비)', pour, [{ at: 3, indoor: 1 }, { at: 8, indoor: 0 }]], ['창가에서 보통비 → 장마비', { ...rain, indoor: 1 }, [{ at: 4, ...pour }]], ['바람까지 켜고 야외 → 창가 → 야외', PRESETS.monsoon, [{ at: 3, indoor: 1 }, { at: 8, indoor: 0 }]]];
let calm20 = 0; let calm500 = 0;
for (const [name, params, moves] of CASES) {
  const r = render({ params, moves, seconds: 12, seed: 5 }); const e = bands(r); const all = e[0].map((_, i) => e.reduce((s, b) => s + b[i], 0));
  const quick = jump(all, 1); const half = jump(all, 25); let hole = 0; const s = smooth(all, 5); for (let i = 25; i + 30 < s.length; i++) hole = Math.max(hole, Math.min(s[i - 25], s[i + 25]) - s[i]); // 앞뒤 0.5초보다 꺼진 깊이
  if (!moves.length) { calm20 = Math.max(calm20, quick); calm500 = Math.max(calm500, half); }
  const ok = !moves.length || (quick < calm20 + 1.5 && hole < 2 && half < 6); if (!ok) bad++;
  console.log(`${moves.length ? (ok ? '통과' : '실패') : '기준'}  ${name.padEnd(24)} 20ms 사이 ${quick.toFixed(1)}dB  0.5초 사이 ${half.toFixed(1)}dB  꺼진 깊이 ${hole.toFixed(1)}dB`);
  if (full) for (let i = 0; i < 12; i++) console.log(`   ${i}초  ${[...e, all].map((b) => db(b.slice(i * 50, i * 50 + 50).reduce((q, v) => q + v, 0) / 50).toFixed(1).padStart(7)).join('')}`);
}
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exitCode = bad ? 1 : 0;
