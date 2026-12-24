// 다 만든 파일을 더블클릭한 것처럼(file://) 열고 사람이 하는 대로 눌러 본다. 소리는 음소거로 돌려 바깥으로 나가지 않는다.
import { pathToFileURL } from 'node:url'; import path from 'node:path';
import { launch, launchWebkit, SILENT } from './lib/browser.mjs';

// window.__gap 에 ms 를 넣으면 브라우저가 화면 갱신을 그 간격으로 늦춘 것처럼 된다(초점 없는 탭은 83ms 로 늦추는 곳이 있다)
const PACED = `{ const raf = window.requestAnimationFrame.bind(window); let last = 0; window.__gap = 0; window.requestAnimationFrame = (f) => raf(function wait(t) { if (window.__gap && t !== last && t - last < window.__gap - 2) return raf(wait); last = t; f(t); }); }`;
const file = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/rain-simulator.html'); const safari = process.argv.includes('--webkit'); let bad = 0;
const ok = (name, pass, more = '') => { if (!pass) bad++; console.log(`${pass ? '통과' : '실패'}  ${name}${more ? `  (${more})` : ''}`); };
const browser = await (safari ? launchWebkit() : launch()); const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); await ctx.addInitScript(SILENT); await ctx.addInitScript(PACED); const page = await ctx.newPage(); const errors = []; const outside = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text().slice(0, 200)); }); page.on('pageerror', (e) => errors.push(e.message));
page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) outside.push(r.url()); });
await page.goto(pathToFileURL(file).href + '?seed=5'); await page.waitForFunction('window.rain?.scene'); await page.waitForTimeout(600);
const get = (f) => page.evaluate(f); const row = (label) => page.locator('.tp-lblv', { hasText: label }).first(); const wait = (ms) => page.waitForTimeout(ms);

ok('처음에는 소리가 꺼져 있다', !(await get('rain.audio.on')));
await page.mouse.click(300, 400); await wait(2400);
ok('화면을 누르면 소리가 켜진다', await get('rain.audio.on && rain.audio.ctx.state === "running"')); ok('소리는 전용 스레드에서 돈다', (await get('rain.audio.kind')) === 'worklet', await get('rain.audio.kind')); ok('화면이 소리의 돌풍을 따른다', await get('rain.audio.live && Number.isFinite(rain.weather.gust) && Number.isFinite(rain.weather.windTravel.x)'));
const level = () => page.evaluate(async () => { const a = rain.audio; const an = a.ctx.createAnalyser(); an.fftSize = 32768; a.gain.connect(an); await new Promise((r) => setTimeout(r, 900)); const b = new Float32Array(an.fftSize); an.getFloatTimeDomainData(b); a.gain.disconnect(an); return 20 * Math.log10(Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length) + 1e-9); });
const rain = await level(); ok('빗소리가 실제로 나온다', rain > -45 && rain < -8, `${rain.toFixed(1)} dBFS`);

for (const [name, density] of [['가랑비', 0.25], ['굵은비', 0.7], ['장대비', 0.85], ['장마비', 1], ['보통비', 0.5]]) { await row('비 종류').locator('select').selectOption({ label: name }); await wait(250); ok(`비 종류: ${name}`, Math.abs((await get('rain.params.rainDensity')) - density) < 1e-6, `${await get('rain.params.rainDensity')}`); }
await row('비 종류').locator('select').selectOption({ label: '장마비' }); await wait(1500); const heavy = await level(); ok('장마비가 보통비보다 크게 들린다', heavy > rain + 2, `${rain.toFixed(1)} → ${heavy.toFixed(1)} dBFS`);
for (const [label, key] of [['비의 양', 'rainDensity'], ['빗줄기 빠르기', 'rainSpeed'], ['바람', 'windIntensity'], ['천둥', 'thunderIntensity'], ['방울 소리', 'dropVolume'], ['음량', 'volume'], ['시각', 'timeOfDay']]) {
  const r = label === '시각' ? page.locator('.tp-lblv', { hasText: /^시각/ }).first() : row(label); const box = await r.locator('.tp-sldv').boundingBox(); const before = await get(`rain.params.${key}`);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 4 }); await page.mouse.up(); await wait(120); const after = await get(`rain.params.${key}`); ok(`손잡이: ${label}`, before !== after, `${(+before).toFixed(2)} → ${(+after).toFixed(2)}`);
}
ok('시각을 움직이면 「지금 시각」이 꺼진다', !(await get('rain.params.autoTime')));
await row('장면').locator('select').selectOption({ label: '창가 책상' }); await wait(1500); ok('창가로 바뀐다', await get('rain.params.sceneMode === "window" && !!rain.scene.drops'));
const n0 = await get('rain.scene.drops.list.length'); await wait(700); ok('유리 방울이 쌓인다', n0 > 50, `${n0}개`);
const hits = await page.evaluate(async () => { let n = 0; const f = rain.scene.hits.bind(rain.scene); rain.scene.hits = (l, d) => { n += l.length; f(l, d); }; await new Promise((r) => setTimeout(r, 4000)); return n; }); ok('들린 방울이 유리에 붙는다', hits > 0, `4초에 ${hits}개`);
await page.evaluate(() => rain.strike({ seed: 3, distance: 800, azimuth: 3, strokes: [0, 0.07], power: 1 })); await wait(40); ok('번개가 치면 밝아진다', (await get('rain.scene.lightning.level')) > 0.05);
const storm = await page.evaluate(async () => { const g = rain.scene.lightning; let ups = 0; let was = 0; const end = performance.now() + 1000; let i = 0; while (performance.now() < end) { rain.strike({ seed: ++i, distance: 700, azimuth: 3, strokes: [0, 0.05, 0.1], power: 1 }); await new Promise((r) => requestAnimationFrame(r)); if (g.bolt > was + 0.05) ups++; was = g.bolt; } return ups; });
ok('번개를 쏟아부어도 1초에 세 번까지만 번쩍인다', storm <= 3, `${storm}번`);
// 화면 스레드를 2초 동안 멈춰 두고, 그동안 소리 스레드에서 끊긴 토막이 있는지 센다
const gap = await page.evaluate(async () => { const c = rain.audio.ctx; const code = 'registerProcessor("rec", class extends AudioWorkletProcessor{constructor(){super();this.n=0;this.q=0;this.port.onmessage=()=>this.port.postMessage([this.n,this.q])}process(i){const x=i[0][0];let s=0;if(x)for(const v of x)s+=v*v;this.n++;if(s<1e-9)this.q++;return true}})'; await c.audioWorklet.addModule('data:text/javascript,' + encodeURIComponent(code)); const n = new AudioWorkletNode(c, 'rec', { numberOfOutputs: 0 }); rain.audio.gain.connect(n); await new Promise((r) => setTimeout(r, 100)); const t = performance.now(); while (performance.now() - t < 2000); const r = await new Promise((k) => { n.port.onmessage = (e) => k(e.data); n.port.postMessage(0); }); rain.audio.gain.disconnect(n); return [(r[0] * 128) / c.sampleRate, r[1]]; });
ok('화면이 2초 멈춰도 소리는 끊기지 않는다', gap[0] > 1.9 && gap[1] === 0, `${gap[0].toFixed(1)}초 동안 빈 토막 ${gap[1]}개`);
await page.emulateMedia({ reducedMotion: 'reduce' }); await wait(1200); await page.evaluate(() => rain.strike({ seed: 9, distance: 700, azimuth: 3, strokes: [0, 0.07, 0.14], power: 1 })); let most = 0; for (let i = 0; i < 12; i++) { await wait(50); most = Math.max(most, await get('rain.scene.lightning.level')); } ok('움직임 줄이기 설정이면 번개가 어둡고 느리다', most > 0.01 && most < 0.35, `가장 밝을 때 ${most.toFixed(2)}`); await page.emulateMedia({ reducedMotion: 'no-preference' });
await page.keyboard.press('m'); await wait(900); ok('M 을 누르면 멈춘다', await get('!rain.audio.on && rain.audio.ctx.state === "suspended"'));
await page.getByRole('button', { name: '소리 켜기' }).click(); await wait(500); ok('단추로 다시 켠다', await get('rain.audio.on'));
await row('취침 타이머').locator('select').selectOption({ label: '15분' }); await wait(100); ok('취침 타이머가 걸린다', await get('Math.abs(rain.audio.sleepAt - Date.now() - 15 * 60000) < 3000'));
await page.evaluate(() => rain.audio.sleep(0.03)); await wait(2600); ok('시간이 되면 저절로 꺼진다', await get('!rain.audio.on'));
await row('장면').locator('select').selectOption({ label: '야외' }); await wait(600); await page.setViewportSize({ width: 420, height: 800 }); await wait(500); ok('좁은 화면에서도 그린다', await get('rain.renderer.domElement.clientWidth === 420'));
// 화질: 브라우저가 갱신만 늦췄을 때는 그대로, 그리기가 정말 버거울 때만 낮아지고, 여유가 생기면 돌아온다
await page.setViewportSize({ width: 1280, height: 800 }); await wait(1700); const q0 = await get('rain.quality'); await get('window.__gap = 1000 / 12'); await wait(10500);
const rate = await page.evaluate(() => new Promise((k) => { let n = 0; const t0 = performance.now(); const f = () => { if (performance.now() - t0 < 1000) { n++; requestAnimationFrame(f); } else k(n); }; requestAnimationFrame(f); })); const q1 = await get('rain.quality'); await get('window.__gap = 0'); await wait(500); const q2 = await get('rain.quality');
ok('갱신이 12fps 로 늦춰져도 화질은 100% 다', q0 === 1 && q1 === 1 && q2 === 1 && rate < 15, `${rate}fps 로 11.5초: ${Math.round(q1 * 100)}% → 풀고 나서 ${Math.round(q2 * 100)}%`);
const load = await page.evaluate(async () => { // 화소마다 헛계산을 시켜 그래픽 카드를 정말로 버겁게 만든다. 원래 크기에서 한 장에 45ms 쯤 되게 맞춘다
  const gl = rain.renderer.getContext(); const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); return o; }; const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p*2. - 1., 0., 1.); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform int n; out vec4 c; void main(){ float x = gl_FragCoord.x*.01; for (int i = 0; i < n; i++) x = sin(x*1.7 + float(i))*1.3; c = vec4(x*1e-9); }')); gl.linkProgram(pr); const at = gl.getUniformLocation(pr, 'n'); const px = new Uint8Array(4); const wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const burn = (n) => { rain.renderer.setRenderTarget(null); gl.useProgram(pr); gl.uniform1i(at, n); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLES, 0, 3); rain.renderer.resetState(); };
  const cost = (n) => { rain.renderer.setRenderTarget(null); const t = []; for (let i = 0; i < 5; i++) { wait(); const a = performance.now(); burn(n); wait(); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[2]; };
  let n = 50; while (cost(n) < 45 && n < 400000) n = Math.ceil(n * 1.4); const r = rain.post.render.bind(rain.post); window.__burn = n; rain.post.render = (k) => { r(k); if (window.__burn) burn(window.__burn); };
  window.__seen = []; let was = rain.quality; const t0 = performance.now(); setInterval(() => { if (rain.quality !== was) { was = rain.quality; window.__seen.push([Math.round(performance.now() - t0) / 1000, was]); } }, 30); return cost(n); });
await wait(9000); const low = await get('rain.quality'); const down = await get('window.__seen.splice(0)'); await get('window.__burn = 0'); await wait(9000); const back = await get('rain.quality'); const up = await get('window.__seen'); const say = (l) => l.map(([t, q]) => `${t.toFixed(1)}초 ${Math.round(q * 100)}%`).join(', ');
ok('그리기가 정말 버거우면 화질을 낮춘다', low < 0.9, `한 장 ${load.toFixed(0)}ms: ${say(down) || '그대로'}`); ok('버거울 때 화질이 오르내리지 않는다', down.every(([, q], i) => q < (down[i - 1]?.[1] ?? 1)));
ok('여유가 생기면 화질이 100% 로 돌아온다', back === 1 && up.length <= 2, say(up) || '그대로');
ok('콘솔 오류가 없다', !errors.length, errors.slice(0, 3).join(' / ')); ok('바깥 요청이 없다', !outside.length, outside[0] ?? '');
await browser.close(); console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
