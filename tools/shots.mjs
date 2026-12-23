// 고정 화면 10장. 씨앗과 시간을 묶어 언제 돌려도 같은 그림이 나온다. 쓰는 법: npm run shots [-- <폴더>] [--check]
// --check: 지난번 그림과 견줘 얼마나 달라졌는지 말한다(폴더에 이미 그림이 있을 때)
import { pathToFileURL } from 'node:url'; import path from 'node:path'; import fs from 'node:fs'; import crypto from 'node:crypto';
import { launch } from './lib/browser.mjs';

const bolt = { seed: 5, distance: 1400, azimuth: 3.0, strokes: [0], power: 1 };
const P = { light: { rainDensity: 0.25, windIntensity: 0.1, rainSpeed: 0.8 }, rain: {}, heavy: { rainDensity: 0.7, windIntensity: 0.4, rainSpeed: 1.5 }, down: { rainDensity: 0.85, windIntensity: 0.6, rainSpeed: 2 }, monsoon: { rainDensity: 1, windIntensity: 0.9, rainSpeed: 2.8 } };
const W = { sceneMode: 'window' };
export const SHOTS = [
  ['01-야외-가랑비-밤', P.light], ['02-야외-보통비-밤', P.rain], ['03-야외-장마비-밤', P.monsoon], ['04-야외-굵은비-낮', { ...P.heavy, timeOfDay: 13 }], ['05-야외-보통비-해질녘', { ...P.rain, timeOfDay: 18.7 }],
  ['06-야외-장대비-번개', P.down, { bolt }], ['07-창가-보통비-밤', { ...P.rain, ...W }], ['08-창가-장마비-밤', { ...P.monsoon, ...W }, { warm: 240 }], ['09-창가-보통비-낮', { ...P.rain, ...W, timeOfDay: 13 }], ['10-창가-장대비-번개', { ...P.down, ...W }, { bolt }],
];
export async function open(size = [1660, 1080]) {
  const browser = await launch(); const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } }); page.on('pageerror', (e) => console.log('오류', e.message));
  await page.goto(pathToFileURL(path.resolve('dist/rain-simulator.html')).href + '?seed=5'); await page.waitForFunction('window.rain?.scene');
  await page.addStyleTag({ content: '#hint, .tp-dfwv { display: none !important; }' }); return { browser, page };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const dir = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/shots'; fs.mkdirSync(dir, { recursive: true }); const { browser, page } = await open(); let changed = 0;
  for (const [name, params, opt] of SHOTS) {
    await page.evaluate(([p, o]) => rain.still(p, o ?? {}), [params, opt]); const file = path.join(dir, `${name}.png`); const old = fs.existsSync(file) ? crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex') : null; const png = await page.screenshot(); const now = crypto.createHash('md5').update(png).digest('hex');
    if (old && old !== now) changed++; fs.writeFileSync(file, png); console.log(name, old ? (old === now ? '그대로' : '달라짐') : '새로 만듦');
  }
  await browser.close(); if (process.argv.includes('--check') && changed) { console.log(`${changed}장이 지난번과 다르다`); process.exit(1); }
}
