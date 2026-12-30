import * as THREE from 'three';
import { RainAudio } from './audio/RainAudio.js';
import { Wind } from './audio/engine/wind.js';
import { Night } from './audio/engine/night.js';
import { Storm } from './audio/engine/storm.js';
import { createPanel, DEFAULT_PRESET, PRESETS } from './ui/Panel.js';
import { OutdoorScene } from './world/OutdoorScene.js';
import { Post } from './world/Post.js';
import { Quality } from './world/Quality.js';
import { SkyMap } from './world/SkyMap.js';
import { Weather } from './world/Weather.js';
import { WindowScene } from './world/WindowScene.js';

const query = new URLSearchParams(location.search);
const seed = Number(query.get('seed') ?? Math.floor(Math.random() * 1e9)); // ?seed=숫자 를 주면 언제나 같은 비가 온다
const hours = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

const { label, ...start } = PRESETS[DEFAULT_PRESET];
const params = { ...start, dropVolume: 0.5, volume: 0.8, timeOfDay: hours(), autoTime: true, sceneMode: 'outdoor', saver: false, sleepMode: false };

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.autoClear = false; document.body.prepend(renderer.domElement);
const sky = new SkyMap(); const weather = new Weather(); const post = new Post(renderer); const calm = matchMedia('(prefers-reduced-motion: reduce)');

// 소리가 켜져 있으면 돌풍과 번개, 자연 모드의 날씨는 소리 쪽이 정하고, 꺼져 있으면 화면이 같은 코드로 정한다
const audio = new RainAudio({ seed }); const wind = new Wind(48000, seed); const storm = new Storm(seed + 1); const night = new Night(seed + 1);
const scenes = {}; let scene = null; let mode = null;
const strike = (info) => { if (!document.hidden) scene.strike(info); };
audio.onStrike = strike; audio.onHits = (list, late) => { if (!document.hidden) scene.hits(list, late); };

const quality = new Quality(); // 느린 기기에서는 스스로 낮춘다
function resize() {
  const w = innerWidth; const h = innerHeight; const most = Math.min(devicePixelRatio, Math.sqrt(3.2e6 / (w * h)), 2); renderer.setPixelRatio(Math.max(0.5, most * quality.value)); renderer.setSize(w, h);
  const s = renderer.getDrawingBufferSize(new THREE.Vector2()); post.resize(s.x, s.y); scene?.resize(s.x, s.y);
}
function show(next) {
  mode = next; scene = scenes[next] ??= next === 'window' ? new WindowScene(sky, seed) : new OutdoorScene(sky); scene.lightning.calm = calm.matches; quality.clear(1.5); resize();
}
calm.addEventListener('change', () => { scene.lightning.calm = calm.matches; }); addEventListener('resize', resize);

const { refresh } = createPanel(params, audio); show(params.sceneMode);

// 처음 한 번은 화면 아무 데나 누르면 소리가 켜진다(브라우저가 저절로 켜는 것을 막는다)
const hint = document.getElementById('hint');
const first = (e) => { if (e.type === 'keydown' && !['Enter', ' '].includes(e.key)) return; removeEventListener('pointerdown', first); removeEventListener('keydown', first); hint.classList.add('gone'); if (!e.target.closest?.('.tp-dfwv')) audio.play(); };
addEventListener('pointerdown', first); addEventListener('keydown', first);
addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') audio.toggle(); });
document.addEventListener('visibilitychange', () => audio.quiet(document.hidden)); // 안 보일 때는 그림을 멈추고 소리만 잇는다

const MAX_DELTA = 0.1; // 탭을 숨겼다 돌아와도 한 번에 이만큼만 흐른다
const timer = new THREE.Timer(); timer.connect(document); let frames = 0; let shown = 0; let minute = -1;

function frame(now) {
  requestAnimationFrame(frame); if (frozen) return;
  if (params.saver && now - shown < 1000 / 30 - 3) return; shown = now;
  timer.update(now); const dt = Math.min(Math.max(0, timer.getDelta()), MAX_DELTA); // 첫 장면에서는 시간이 거꾸로 올 수 있다
  if (params.sceneMode !== mode) show(params.sceneMode);
  if (params.autoTime) { params.timeOfDay = hours(); const m = new Date().getMinutes(); if (m !== minute) { minute = m; refresh(); } }

  const own = wind.step(params.windIntensity, dt); const live = audio.live;
  if (!live) { night.aim(params.rainDensity, params.thunderIntensity); const s = params.sleepMode ? night.step(dt) : storm.step(dt, params.thunderIntensity); if (s) strike(s); }
  const felt = params.sleepMode ? { ...params, rainDensity: ((live && audio.night) || night).density } : params;
  audio.set(params); weather.update(dt, felt, live ? audio.gust : own); scene.update(dt, weather);
  const timed = quality.due; if (timed) finish(); const began = performance.now();
  draw(frames % 997, frames === 0); frames++;
  if (timed) finish(); if (quality.step(dt, params.saver ? 1 / 30 : 1 / 60, timed ? (performance.now() - began) / 1000 : undefined)) resize();
}
// 시험용: 씨앗과 시간을 고정해 언제나 같은 한 장을 그린다(npm run shots · npm run ablate)
function still(p = {}, { warm = 90, bolt = null, after = 0.03, hits = null, before } = {}) {
  frozen = true; Object.assign(params, { ...start, autoTime: false, timeOfDay: 22, sceneMode: 'outdoor' }, p); scenes[params.sceneMode]?.dispose(); delete scenes[params.sceneMode]; show(params.sceneMode); Object.assign(weather, new Weather(), { time: 100 }); before?.(scene);
  const go = (dt) => { weather.update(dt, params, 0); scene.update(dt, weather); }; for (let i = 0; i < warm; i++) go(1 / 60);
  if (hits) { scene.hits(hits); go(0.07); } if (bolt) { scene.strike(bolt); go(after); } draw(3, true);
}
// 그래픽 카드가 밀린 일을 끝낼 때까지 기다린다. gl.finish 는 기다리지 않는 브라우저가 있어 화소 하나를 읽는다
const pixel = new Uint8Array(4); function finish() { const gl = renderer.getContext(); renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); }
function draw(n, whole) { sky.update(renderer, weather, whole); scene.render(renderer, post.main); post.last.uniforms.uExposure.value = scene.exposure; post.render(n); }
let frozen = false;
const step = (dt) => { weather.update(dt, params, 0); scene.update(dt, weather); draw(3); };
window.rain = { still, step, params, audio, weather, renderer, get scene() { return scene; }, get quality() { return quality.value; }, post, strike };
requestAnimationFrame(frame);
