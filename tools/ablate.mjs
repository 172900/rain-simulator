// 끄기 시험: 효과를 하나씩 껐을 때 화면과 소리가 실제로 바뀌는지 본다. 꺼도 그대로인 효과는 있으나 마나 하거나 고장 난 것이다.
// 쓰는 법: npm run ablate [-- --view | --sound]
import { analyze } from './sound/stats.mjs'; import { render } from './sound/render.mjs'; import { open } from './shots.mjs';

const only = process.argv.includes('--view') ? 'view' : process.argv.includes('--sound') ? 'sound' : null; let bad = 0;
const say = (name, pass, text) => { if (!pass) bad++; console.log(`${pass ? '통과' : '실패'}  ${name}  ${text}`); };
const bolt = { seed: 5, distance: 1400, azimuth: 3.0, strokes: [0], power: 1 }; const M = { rainDensity: 0.85, windIntensity: 0.4, rainSpeed: 1.6 }; const W = { ...M, sceneMode: 'window' };

// [이름, 손잡이, 선택, 끄는 코드(s = 장면, r = window.rain)]
const VIEW = [
  ['빗줄기', M, {}, 's.rain.group.visible = false'], ['튀는 물방울', M, {}, 's.splash.mesh.visible = false'], ['빗방울 물결', M, {}, 's.ground.uniforms.uAmount.value = 0'], ['젖은 바닥 반사', M, {}, 's.ground.uniforms.uMirror.value = null'],
  ['들린 방울의 고리', M, { hits: [[0.2, 1.2, 1.2], [-0.4, 2, 1]] }, 's.shared.uHits.value.forEach((h) => { h.w = 0; })'], ['구름', { timeOfDay: 13 }, {}, 's.shared.uSky.value = null'], ['나무와 도시', M, {}, 's.back.group.visible = false'], ['가로등', M, {}, 's.lamps.group.visible = false; s.shared.uLampOn.value = 0; s.shared.uLampColor.value.forEach((c) => c.set?.(0, 0, 0))'],
  ['안개', M, {}, 's.shared.uFog.value.w = 0'], ['번개의 빛', M, { bolt }, 's.shared.uFlash.value = 0'], ['번개 줄기', M, { bolt }, 's.lightning.mesh.visible = false'], ['번짐', M, {}, 'r.post.last.uniforms.uBloom.value = 0'],
  ['유리 방울', W, {}, 's.uniforms.tDrops.value = null'], ['작은 방울', W, {}, 's.uniforms.tMist.value = null'], ['물길', W, { warm: 200 }, 's.uniforms.tTrail.value = null'], ['김 서림', W, {}, 's.fogMap.image.data.fill(0); s.fogMap.needsUpdate = true'], ['흐린 불빛 원', W, {}, 's.bokeh.visible = false'], ['김', W, {}, 's.room.steam.visible = false'], ['스탠드 빛', W, {}, 's.room.spot.intensity = 0'], ['그림자', W, {}, 's.room.spot.castShadow = s.room.day.castShadow = false'],
];
if (only !== 'sound') {
  const { browser, page } = await open([960, 620]);
  const diff = (p, o, off) => page.evaluate(([p, o, off]) => {
    const r = rain; const gl = r.renderer.getContext(); const w = gl.drawingBufferWidth; const h = gl.drawingBufferHeight; const shot = (code) => {
      const bloom = r.post.last.uniforms.uBloom.value; r.still(p, { ...o, before: (s) => { if (!code) return; const f = new Function('s', 'r', code); const g = s.render.bind(s); s.render = (...a) => { f(s, r); g(...a); }; } });
      r.renderer.setRenderTarget(null); const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); r.post.last.uniforms.uBloom.value = bloom; return b; };
    const a = shot(null); const b = shot(off); let sum = 0; let n = 0; let most = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); sum += d; if (d > 6) n++; if (d > most) most = d; } return [sum / (w * h), (n / (w * h)) * 100, most];
  }, [p, o, off]);
  const same = await diff(M, {}, null); say('화면 · 아무것도 안 끔', same[2] === 0, `차이 ${same[2]}`);
  for (const [name, p, o, off] of VIEW) { const [mean, part, most] = await diff({ rainDensity: 0.5, ...p }, o, off); say(`화면 · ${name}`, part > 0.02 && most > 12, `바뀐 화소 ${part.toFixed(2)}%  평균 ${mean.toFixed(2)}  최대 ${most}`); }
  await browser.close();
}
if (only !== 'view') {
  const ALL = ['tape', 'bed', 'grain', 'near', 'wind']; const db = (x) => 20 * Math.log10(Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) + 1e-9);
  const cut = (name, scene, part, params = {}) => { const full = render({ scene, seconds: 8, params }); const off = render({ scene, seconds: 8, params, solo: ALL.filter((x) => x !== part) }); const one = render({ scene, seconds: 8, params, solo: [part] }); const a = analyze(full.L, full.R); const b = analyze(off.L, off.R); const gap = Math.max(...a.shape.map((v, i) => Math.abs(v + a.lufs - b.shape[i] - b.lufs)));
    const top = 20 * Math.log10(one.L.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9)) - db(full.L); // 드물게 나는 방울은 평균이 아니라 순간 크기로 본다
    say(`소리 · ${name}`, gap > 0.5 || top > -6, `혼자 ${(db(one.L) - db(full.L)).toFixed(1)}dB(순간 ${top.toFixed(1)}dB)  가장 바뀐 음역 ${gap.toFixed(1)}dB  튀는 정도 ${a.burst.toFixed(1)} → ${b.burst.toFixed(1)}`); };
  cut('녹음(보통비)', 'rain', 'tape'); cut('가까운 방울(보통비)', 'rain', 'near'); cut('바탕(장마비)', 'monsoon', 'bed'); cut('잔방울(장마비)', 'monsoon', 'grain'); cut('바람(장마비)', 'monsoon', 'wind'); cut('녹음(창가)', 'window', 'tape'); cut('물방울(창가)', 'window', 'near'); cut('바람(창가 장마비)', 'monsoon', 'wind', { indoor: 1 });
  const q = { density: 0, wind: 0 }; const th = render({ scene: 'rain', seconds: 14, params: q, strikes: [{ at: 0.1, seed: 5, distance: 900, azimuth: 1, strokes: [0], power: 1 }] }); const none = render({ scene: 'rain', seconds: 14, params: q }); const tail = db(th.L.subarray(48000 * 10, 48000 * 11)); say('소리 · 천둥', db(th.L) > db(none.L) + 20 && tail > -80, `켬 ${db(th.L).toFixed(1)}dB  끔 ${db(none.L).toFixed(1)}dB  10초 뒤 여운 ${tail.toFixed(1)}dB`);
}
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
