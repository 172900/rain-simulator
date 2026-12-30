// 화면에 숫자가 아닌 값(NaN)이나 끝없이 큰 값이 있는지 센다. 있으면 그 화소는 검게, 둘레는 하얗게 번진다. 가장자리 화소에서만 나는 일이 있어 창 크기를 바꿔 가며 본다.
import { open } from './shots.mjs';

const SIZES = [[1440, 810], [1660, 1080], [1280, 800], [1366, 768], [1920, 1080], [1101, 703], [390, 844], [844, 390]]; let bad = 0; const { browser, page } = await open();
for (const [w, h] of SIZES) {
  await page.setViewportSize({ width: w, height: h }); const said = [];
  for (const sceneMode of ['outdoor', 'window']) for (const timeOfDay of [13, 22]) {
    const n = await page.evaluate(([p, bolt]) => { rain.still(p, { warm: 4, bolt }); const t = rain.post.main; const b = new Uint16Array(t.width * t.height * 4); rain.renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); let k = 0; for (const v of b) if ((v & 0x7c00) === 0x7c00) k++; return k; }, [{ sceneMode, timeOfDay, rainDensity: 0.7 }, { seed: 5, distance: 1400, azimuth: 3, strokes: [0], power: 1 }]);
    if (n) said.push(`${sceneMode} ${timeOfDay}시 ${n}개`);
  }
  if (said.length) bad++; console.log(`${said.length ? '실패' : '통과'}  ${w}×${h}${said.length ? `  ${said.join(', ')}` : ''}`);
}
await browser.close(); console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
