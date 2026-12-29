// 주인이 듣고 고른 소리에서 벗어나지 않았는지 본다. 견주는 값은 2차 듣기 페이지에서 실제로 들은 조각을 잰 chosen.json 이다.
// 창가만 다르다: 주인이 앱에서 듣고 한 말에 맞춰 고친 값(src/audio/window.js, 2026-12-29)으로 만든 실행본의 소리를 잰 것이다.
// 쓰는 법: node tools/sound/chosen.mjs [--app dist/rain-simulator.html] [--save 폴더]
//   --app 을 주면 엔진 대신 실행본을 열어 나오는 소리를 받아 잰다(음소거). --learn <조각.json> 은 적어 준 소리의 값만 chosen.json 에서 바꾼다
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { readWav, writeWav } from '../lib/wav.mjs'; import { crackle } from './crackle.mjs'; import { render } from './render.mjs'; import { analyze, corr } from './stats.mjs';

const args = process.argv.slice(2); const opt = (k) => { const i = args.indexOf(`--${k}`); return i < 0 ? null : args[i + 1]; }; const file = new URL('./chosen.json', import.meta.url); const SR = 48000; const SEC = 24;
const STRIKE = (distance) => ({ distance, azimuth: 0.4, seed: 12, strokes: [0, 0.07, 0.16], power: 1 }); const still = { wind: 0, thunder: 0, drop: 0.5, volume: 1 };
export const JOBS = { rain: { name: '보통비', p: { density: 0.5, speed: 1, indoor: 0 } }, monsoon: { name: '장마비', p: { density: 1, speed: 2.8, indoor: 0 } }, window: { name: '창가', p: { density: 0.5, speed: 1, indoor: 1 }, sec: 45, give: 2 }, near: { name: '가까운 천둥(700m)', p: { density: 0, speed: 1, indoor: 0 }, strike: STRIKE(700), from: 1 }, far: { name: '먼 천둥(3km)', p: { density: 0, speed: 1, indoor: 0 }, strike: STRIKE(3000), from: 7 } }; // from: 번개가 친 뒤 몇 초부터 재나, sec · give: 물방울이 드문드문 떨어져, 더 길게 재고 순간의 값은 두 배까지 봐 준다

const db = (p) => 10 * Math.log10(p + 1e-12); const power = (x, a, n) => { let s = 0; for (let i = a; i < a + n; i++) s += x[i] * x[i]; return s / n; };
export function sheet(L, R, thunder) {
  const a = analyze(L, R); const base = { lufs: a.lufs, peak: a.peakDb, shape: a.shape };
  if (thunder) return { ...base, curve: Array.from({ length: Math.floor(L.length / SR) }, (_, k) => db((power(L, k * SR, SR) + power(R, k * SR, SR)) / 2)) };
  const c = crackle(L, R, 0, L.length / SR); return { ...base, side: corr(L, R), burst: a.burst, envKurt: a.envKurt, flutter100: a.flutter100, flutter1s: a.flutter1s, pops: c.bands.slice(1).map((b) => b.rate[0]), share: c.bands.map((b) => b.share * 100) };
}
const show = (v, d = 2) => (Array.isArray(v) ? v.map((x) => x.toFixed(1)).join(' ') : v.toFixed(d));

// 실행본을 열어 소리를 받는다. 브라우저 하나에 작은 탭 다섯을 띄워 한꺼번에 받는다
async function fromApp(app) {
  const { launch } = await import('../lib/browser.mjs'); const b = await launch(); const out = {};
  await Promise.all(Object.entries(JOBS).map(async ([key, { p, strike, from = 0, sec = SEC }]) => {
    const page = await b.newPage({ viewport: { width: 240, height: 160 } }); await page.goto(`${pathToFileURL(path.resolve(app)).href}?seed=3`); await page.waitForFunction('window.rain?.scene');
    const got = await page.evaluate(async ({ p, still, strike, sec }) => {
      Object.assign(rain.params, { rainDensity: p.density, rainSpeed: p.speed, windIntensity: still.wind, thunderIntensity: 0, dropVolume: still.drop, volume: 1, sceneMode: p.indoor ? 'window' : 'outdoor', saver: true }); await rain.audio.play(); const a = rain.audio; const c = a.ctx;
      await c.audioWorklet.addModule('data:text/javascript,' + encodeURIComponent('registerProcessor("tap", class extends AudioWorkletProcessor{process(i){const x=i[0];if(x[0])this.port.postMessage([x[0].slice(),(x[1]??x[0]).slice()]);return true}})')); await new Promise((r) => setTimeout(r, 4000));
      const tap = new AudioWorkletNode(c, 'tap', { numberOfOutputs: 0 }); const parts = []; tap.port.onmessage = (e) => parts.push(e.data); a.gain.connect(tap); if (strike) a.post({ strike }); const need = Math.ceil((sec * c.sampleRate) / 128); while (parts.length < need) await new Promise((r) => setTimeout(r, 200)); a.gain.disconnect(tap);
      const join = (k) => { const f = new Float32Array(need * 128); for (let i = 0; i < need; i++) f.set(parts[i][k], i * 128); const u = new Uint8Array(f.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }; return { rate: c.sampleRate, tape: a.tape, L: join(0), R: join(1) };
    }, { p, still, strike, sec: from + sec + 0.2 });
    if (got.rate !== SR) throw new Error(`소리 장치가 ${got.rate}Hz 라 견줄 수 없다`); const f = (s) => new Float32Array(new Uint8Array(Buffer.from(s, 'base64')).buffer); out[key] = { L: f(got.L), R: f(got.R), tape: got.tape };
  }));
  await b.close(); return out;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (opt('learn')) { const src = JSON.parse(fs.readFileSync(opt('learn'), 'utf8')); const out = JSON.parse(fs.readFileSync(file, 'utf8')); for (const [k, { wav, start }] of Object.entries(src)) { const w = readWav(wav); const cut = (x) => x.slice(start * SR, (start + (JOBS[k].sec ?? SEC)) * SR); out[k] = JSON.parse(JSON.stringify(sheet(cut(w.L), cut(w.R), !!JOBS[k].strike), (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v))); } fs.writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`); process.exit(); }
  const want = JSON.parse(fs.readFileSync(file, 'utf8')); const app = opt('app'); const got = app ? await fromApp(app) : Object.fromEntries(Object.entries(JOBS).map(([k, { p, strike, from = 0, sec = SEC }]) => [k, render({ params: { ...still, ...p }, seconds: from + sec, seed: 3, strikes: strike ? [{ at: 0, ...strike }] : [] })])); let bad = 0; const rows = {};
  for (const [k, { name, from = 0, strike, sec = SEC, give = 1 }] of Object.entries(JOBS)) {
    const cut = (x) => x.slice(from * SR, (from + sec) * SR); const L = cut(got[k].L); const R = cut(got[k].R); if (opt('save')) { fs.mkdirSync(opt('save'), { recursive: true }); writeWav(path.join(opt('save'), `${k}.wav`), L, R); } const s = sheet(L, R, !!strike); const w = want[k]; const gap = s.shape.map((v, i) => v - w.shape[i]); const octave = Math.max(...gap.slice(strike ? 0 : 1).map((v, i) => ((strike ? w.shape[i] : 0) < -40 ? 0 : Math.abs(v)))); rows[k] = s;
    let ok; let more;
    if (strike) { const lift = s.lufs - w.lufs; const heard = w.curve.map((v, i) => [v, s.curve[i] - lift]).filter(([v]) => v > Math.max(...w.curve) - 40); const off = Math.max(...heard.map(([a, b]) => Math.abs(a - b))); ok = octave < 1.5 && off < 2; more = `1초마다의 세기가 가장 다른 곳 ${off.toFixed(1)}dB`; }
    else { const d = (q) => s[q] - w[q]; ok = octave < 1.5 && Math.abs(d('burst')) < 1 * give && Math.abs(d('envKurt')) < 0.3 * give && Math.abs(d('flutter100')) < 0.2 && Math.abs(s.share[3] - w.share[3]) < 8 && (w.side === undefined || Math.abs(d('side')) < 0.1); more = ['burst', 'envKurt', 'flutter100', 'flutter1s'].map((q) => `${{ burst: '튀는 정도', envKurt: '첨도', flutter100: '100ms 흔들림', flutter1s: '1초 흔들림' }[q]} ${show(w[q])} → ${show(s[q])}`).join('  ') + `  8~16kHz 몰린 몫 ${show(w.share[3], 1)}% → ${show(s.share[3], 1)}%${w.side === undefined ? '' : `  좌우 상관 ${show(w.side)} → ${show(s.side)}`}`; }
    if (!ok) bad++; console.log(`${ok ? '통과' : '실패'}  ${name}${got[k].tape === false ? ' (녹음을 못 풀었다)' : ''}\n      음색: 음역마다의 차이 ${gap.map((v) => v.toFixed(1)).join(' ')} dB (가장 큰 곳 ${octave.toFixed(1)})\n      세기: ${show(w.lufs, 1)} → ${show(s.lufs, 1)} LUFS\n      순간: ${more}`);
  }
  if (opt('save')) fs.writeFileSync(path.join(opt('save'), 'sheet.json'), JSON.stringify(rows, null, 1)); console.log(bad ? `\n${bad}개가 고른 소리와 다르다` : '\n모두 고른 소리와 같다'); process.exitCode = bad ? 1 : 0;
}
