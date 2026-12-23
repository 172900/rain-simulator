// 다 만든 파일을 더블클릭한 것처럼(file://) 열고 사람이 하는 대로 눌러 본다. 소리는 음소거로 돌려 바깥으로 나가지 않는다.
import { pathToFileURL } from 'node:url'; import path from 'node:path';
import { launch } from './lib/browser.mjs';

const file = path.resolve(process.argv[2] ?? 'dist/rain-simulator.html'); let bad = 0;
const ok = (name, pass, more = '') => { if (!pass) bad++; console.log(`${pass ? '통과' : '실패'}  ${name}${more ? `  (${more})` : ''}`); };
const browser = await launch(); const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); const errors = []; const outside = [];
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
await page.keyboard.press('m'); await wait(900); ok('M 을 누르면 멈춘다', await get('!rain.audio.on && rain.audio.ctx.state === "suspended"'));
await page.getByRole('button', { name: '소리 켜기' }).click(); await wait(500); ok('단추로 다시 켠다', await get('rain.audio.on'));
await row('취침 타이머').locator('select').selectOption({ label: '15분' }); await wait(100); ok('취침 타이머가 걸린다', await get('Math.abs(rain.audio.sleepAt - Date.now() - 15 * 60000) < 3000'));
await page.evaluate(() => rain.audio.sleep(0.03)); await wait(2600); ok('시간이 되면 저절로 꺼진다', await get('!rain.audio.on'));
await row('장면').locator('select').selectOption({ label: '야외' }); await wait(600); await page.setViewportSize({ width: 420, height: 800 }); await wait(500); ok('좁은 화면에서도 그린다', await get('rain.renderer.domElement.clientWidth === 420'));
ok('콘솔 오류가 없다', !errors.length, errors.slice(0, 3).join(' / ')); ok('바깥 요청이 없다', !outside.length, outside[0] ?? '');
await browser.close(); console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
