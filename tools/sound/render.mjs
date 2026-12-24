// 엔진을 Node 에서 돌려 소리를 뽑는다. 브라우저도 스피커도 쓰지 않는다.
import { BLOCK, Engine } from '../../src/audio/engine/engine.js';

export const PRESETS = {
  light: { density: 0.25, wind: 0.1, speed: 0.8 },
  rain: { density: 0.5, wind: 0.2, speed: 1.0 },
  heavy: { density: 0.7, wind: 0.4, speed: 1.5 },
  downpour: { density: 0.85, wind: 0.6, speed: 2.0 },
  monsoon: { density: 1.0, wind: 0.9, speed: 2.8 },
};
export const SCENES = { ...PRESETS, window: { ...PRESETS.rain, indoor: 1 } };

export function render({ scene = 'rain', params = {}, seconds = 12, seed = 7, voice, table, tapes, shape, solo = null, near, strikes = [], warm = 1, onEvents } = {}) {
  const sr = 48000; const e = new Engine(sr, { seed, voice, table, tapes, shape }); if (near !== undefined) e.near = near;
  e.solo = solo; e.set({ drop: 0.5, indoor: 0, volume: 1, ...SCENES[scene], ...params }, true);
  const n = Math.ceil((seconds * sr) / BLOCK) * BLOCK; const w = Math.ceil((warm * sr) / BLOCK) * BLOCK;
  const L = new Float32Array(n); const R = new Float32Array(n); const a = new Float32Array(BLOCK); const b = new Float32Array(BLOCK);
  const list = [...strikes].sort((x, y) => x.at - y.at);
  for (let i = -w; i < n; i += BLOCK) {
    while (list.length && list[0].at * sr <= i) e.strike(list.shift());
    e.render(a, b, BLOCK);
    if (onEvents) onEvents(e.takeEvents(), i / sr); else e.takeEvents();
    if (i >= 0) { L.set(a, i); R.set(b, i); }
  }
  return { L, R };
}
