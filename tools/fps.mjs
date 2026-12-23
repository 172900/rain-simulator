// 초당 장면 수. 실제로 화면에 나온 간격(60Hz 화면 기준)과, 한 장을 그리는 데 드는 시간(그래픽 장치가 끝낼 때까지)을 함께 잰다.
import { launch } from './lib/browser.mjs'; import { pathToFileURL } from 'node:url'; import path from 'node:path';

const url = process.argv[2] ?? pathToFileURL(path.resolve('dist/rain-simulator.html')).href; const SEC = 3;
const M = { rainDensity: 1, windIntensity: 0.9, rainSpeed: 2.8 }; const R = { rainDensity: 0.5, windIntensity: 0.2, rainSpeed: 1 };
const browser = await launch();
for (const scale of [1, 2]) {
  const page = await browser.newPage({ viewport: { width: 1660, height: 1080 }, deviceScaleFactor: scale }); await page.goto(`${url}?seed=5`); await page.waitForFunction('window.rain?.scene'); await page.mouse.click(400, 500);
  for (const [name, p] of [['야외 · 보통비', { ...R, sceneMode: 'outdoor' }], ['야외 · 장마비', { ...M, sceneMode: 'outdoor' }], ['창가 · 보통비', { ...R, sceneMode: 'window' }], ['창가 · 장마비', { ...M, sceneMode: 'window' }]]) {
    const r = await page.evaluate(async ([p, sec]) => {
      Object.assign(rain.params, p, { timeOfDay: 22, autoTime: false }); await new Promise((k) => setTimeout(k, 900)); const gaps = []; let last = 0; await new Promise((done) => { const end = performance.now() + sec * 1000; const f = (t) => { if (last) gaps.push(t - last); last = t; if (performance.now() < end) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
      const gl = rain.renderer.getContext(); const px = new Uint8Array(4); const cost = []; for (let i = 0; i < 90; i++) { const a = performance.now(); rain.step(1 / 60); rain.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); cost.push(performance.now() - a); if (i % 15 === 14) await new Promise((k) => setTimeout(k)); }
      const sort = (x) => [...x].sort((a, b) => a - b); const g = sort(gaps); const c = sort(cost); const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length; const worst = g.slice(-Math.max(1, Math.floor(g.length / 100))); const size = [gl.drawingBufferWidth, gl.drawingBufferHeight]; return { fps: 1000 / avg, low: 1000 / (worst.reduce((a, b) => a + b, 0) / worst.length), long: g.at(-1), mid: c[45], slow: c[85], size, q: rain.quality };
    }, [p, SEC]);
    console.log(`${name}  화소 배율 ${scale} (${r.size.join('×')})  평균 ${r.fps.toFixed(1)}fps  느린 1% ${r.low.toFixed(1)}fps  가장 긴 간격 ${r.long.toFixed(1)}ms  한 장 ${r.mid.toFixed(1)}ms(느린 5% ${r.slow.toFixed(1)}ms)  화질 ${Math.round(r.q * 100)}%`);
  }
  await page.close();
}
await browser.close();
