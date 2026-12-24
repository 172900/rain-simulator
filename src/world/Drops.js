// 유리 위의 물방울. 붙고, 자라고, 이웃을 삼키고, 무거워지면 갑자기 흘러내리며 작은 방울을 남긴다.
// 크기 숫자는 실제 값(흘러내리기 직전 지름 4~5mm, 남는 방울 1mm)을 4배쯤 키운 것이다. 부피(반지름의 세제곱)를 지킨다.
// 움직임의 얼개는 Hixly/rain-on-glass(MIT, © 2026 Matthew Hixon)와 Cratez/RainyDesktop(MIT)의 설명을 참고해 새로 썼다.
import * as THREE from 'three';
import { FullScreen } from './FullScreen.js';
import { quad } from './Rain.js';
import { rng } from './random.js';

const MAX = 2600; const CELL = 30; const HOLD = 10.5; // 이 반지름(그림 화소)을 넘으면 미끄러진다
const MIST = 1400; // 한 번에 찍을 수 있는 아주 작은 방울

// 방울 하나를 그림에 찍는다. 빨강 · 초록은 볼록한 면의 기울기, 알파는 두께
const DOT_FRAG = /* glsl */`
varying vec2 vQ; varying vec4 vI; // vI: 늘어난 정도, 씨앗, 크기, 진하기
void main(){
  float run = clamp((vI.x - 1.15)*3., 0., 1.), big = smoothstep(3., 9., vI.z);
  vec2 q = vQ; q.x /= mix(1., .78, smoothstep(-.2, 1., q.y)*run); // 흐르는 방울은 위쪽이 조금 가늘고 아래가 둥글다
  float an = vI.y*1.7, st = (.10 + .22*big)*fract(vI.y*3.77)*(1. - .7*run); vec2 e = vec2(cos(an)*q.x + sin(an)*q.y, cos(an)*q.y - sin(an)*q.x)*vec2(1. - st, 1. + st); // 저마다 다른 쪽으로 눌렸다
  float a = atan(q.y, q.x), bump = (.6*cos(2.*a + vI.y) + .5*cos(3.*a + vI.y*2.3) + .25*cos(5.*a + vI.y*4.1))*mix(.06, .17, big)*(1. - .6*run) - .05; // 멈춘 방울은 클수록 많이 찌그러졌다
  float r = length(e)/(1. + bump); if (r > 1.) discard; float cap = (1. - r*r*r*r)*vI.w; vec2 n = q*(.22 + .78*r*r); // 가운데는 납작하고 가장자리가 가파르다
  gl_FragColor = vec4((n*.5 + .5)*cap, cap*clamp(vI.z/40., 0., 1.), cap);
}`;
const DOT_VERT = /* glsl */`
attribute vec4 aDrop, aMore; uniform vec2 uSize; varying vec2 vQ; varying vec4 vI; // aDrop: 자리, 반지름, 늘어남. aMore: 씨앗, 진하기, 비스듬히 흐르며 눕는 정도. 1.32 는 찌그러진 모양이 네모 칸에 잘리지 않게 넉넉히 둔 것
void main(){ vQ = vec2(position.x, position.y*2. - 1.)*1.32; vI = vec4(aDrop.w, aMore.x, aDrop.z, aMore.y); vec2 p = aDrop.xy + vQ*aDrop.z*vec2(1., aDrop.w) + vec2(-aMore.z*(vQ.y + 1.)*aDrop.z*aDrop.w, (aDrop.w - 1.)*aDrop.z); gl_Position = vec4(p/uSize*2. - 1., 0., 1.); }`;

function dots(size, count, erase) {
  const g = quad(); const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); const b = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aDrop', a); g.setAttribute('aMore', b); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({ uniforms: { uSize: { value: size } }, vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: erase ? THREE.ZeroFactor : THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh);
  return { g, a, b, scene, n: 0, put(x, y, r, s, seed, k, tilt = 0) { if (this.n >= count) return; a.array.set([x, y, r, s], this.n * 4); b.array[this.n * 4] = seed; b.array[this.n * 4 + 1] = k; b.array[this.n * 4 + 2] = tilt; this.n++; }, done() { g.instanceCount = this.n; a.needsUpdate = true; b.needsUpdate = true; } };
}
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export class Drops {
  constructor(width, height, seed) {
    this.w = width; this.h = height; this.r = rng(seed); this.list = []; this.shake = 0; this.wait = 0; this.queue = []; this.clock = 0;
    this.big = 0; const size = new THREE.Vector2(width, height); const o = { type: THREE.UnsignedByteType, depthBuffer: false };
    this.map = new THREE.WebGLRenderTarget(width, height, o); this.mist = new THREE.WebGLRenderTarget(width, height, o); this.cols = Math.ceil(width / CELL) + 2; this.grid = new Map();
    this.dots = dots(size, MAX); this.fine = dots(size, MIST); this.wipe = dots(size, 1500, true);
    this.dry = new FullScreen(new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0., 0., 0., .012); }', depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    // 흐른 자리. 김을 걷어 내고 십여 초에 걸쳐 도로 서린다
    this.trail = new THREE.WebGLRenderTarget(width >> 1, height >> 1, o); this.path = dots(size, 1500);
    this.fade = new FullScreen(new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform float uK; void main(){ gl_FragColor = vec4(uK); }', depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); this.faded = 0;
    this.dryAt = 0; this.fresh = true;
  }

  add(x, y, r) { if (this.list.length < MAX - 4) this.list.push({ x, y, r, v: 0, dir: 0, turn: 0, go: false, stop: 0, left: 0, long: 1, hold: 0.86 + this.r() * 0.36, seed: this.r() * 6.28, age: 0 }); }

  // 소리와 짝을 이루는 굵은 방울. u, v 는 유리 안 자리(0~1)
  land(u, v, r, delay = 0) { this.queue.push({ at: this.clock + delay, x: u * this.w, y: v * this.h, r }); }

  step(dt, wet, wind) {
    const { r, list, w, h } = this; this.clock += dt; this.fine.n = 0; this.wipe.n = 0; this.path.n = 0; this.faded += dt * 24;
    // 새로 붙는 방울. 바람이 있어야 비가 창에 들이친다
    const rate = wet * (0.3 + 0.9 * wind); this.wait += dt * 190 * rate;
    while (this.wait > 1) { this.wait--; const q = r(); this.add(r() * w, r() * h, q < 0.74 ? 1.6 + r() * 2.0 : 3 + r() ** 2.0 * 8.2); } // 작은 것이 훨씬 많고 큰 것은 드물다
    const fine = Math.min(MIST - 20, dt * 1700 * rate); for (let i = 0; i < fine; i++) this.fine.put(r() * w, r() * h, 1.1 + r() ** 3 * 1.5, 1, r() * 6, 1);
    this.queue = this.queue.filter((q) => { if (q.at > this.clock) return true; this.add(q.x, q.y, q.r); for (let i = 0; i < 5; i++) { const a = r() * 6.28; const d = q.r * (1.4 + r() * 2.4); this.fine.put(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, 0.8 + r() * 0.9, 1, a, 1); } return false; });
    this.shake = Math.max(0, this.shake - dt * 1.6);

    const g = this.grid; g.clear(); for (const d of list) { const k = ((d.x / CELL) | 0) + ((d.y / CELL) | 0) * this.cols; const c = g.get(k); if (c) c.push(d); else g.set(k, [d]); }
    for (const d of list) {
      if (d.r <= 0) continue; d.age += dt; const hold = HOLD * d.hold * (1 - 0.4 * this.shake);
      if (!d.go) { d.r += dt * (0.2 * wet - 0.012) * (d.seed > 2 ? 1 : 0.3); d.long += (1 - d.long) * Math.min(1, dt * 5); if (d.r * (1 + 0.1 * wind) > hold && d.y > 0) { d.go = true; d.left = 4; d.stop = 0; } }
      if (d.go) {
        if (d.stop > 0) { d.stop -= dt; d.v *= Math.exp(-dt * 14); } else {
          const want = Math.min(820, 60 + 460 * Math.max(0, (d.r / (hold * 0.8)) ** 2 - 1)); d.v += (want - d.v) * Math.min(1, dt * 7);
          if (r() < dt * 1.5) d.stop = 0.06 + r() * 0.5; // 멈칫
          if (r() < dt * 6) d.turn = (r() - 0.5) * 1.0 + wind * 0.10; d.dir += (d.turn - d.dir) * Math.min(1, dt * 9);
        }
        const m = d.v * dt; d.y -= m; d.x += m * d.dir * 0.55; d.left -= m; d.long += (1 + Math.min(0.75, d.v / 260) - d.long) * Math.min(1, dt * 9);
        for (let q = 0; q <= m; q += d.r * 0.4) { this.wipe.put(d.x - q * d.dir * 0.55, d.y + q, d.r * 1.08, 1, 0, 1); this.path.put(d.x - q * d.dir * 0.55, d.y + q + d.r, d.r * (0.42 + 0.30 * Math.sin((d.y + q) * 0.045 + d.seed) * Math.sin((d.y + q) * 0.021 + d.seed * 2) + 0.12 * Math.sin((d.y + q) * 0.17)), 1, 0, 1); } // 지나간 길의 잔방울을 쓸어 간다
        if (d.left <= 0) { const b = d.r * (0.13 + r() * 0.24); if (b > 1.1) { list.push({ x: d.x + (r() - 0.5) * d.r * 0.5, y: d.y + d.r * (1.3 + d.long), r: b, v: 0, dir: 0, go: false, stop: 0, left: 0, long: 1.25, hold: 1 + r() * 0.2, seed: r() * 6.28, age: 0, skip: d }); d.r = Math.cbrt(Math.max(0.1, d.r ** 3 - b ** 3)); } d.left = 9 + r() * 30; }
        if (d.r < hold * 0.7) { d.go = false; d.v = 0; }
      }
      const cx = (d.x / CELL) | 0; const cy = (d.y / CELL) | 0;
      if (d.go || d.age < 0.1) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const c = g.get(cx + i + (cy + j) * this.cols); if (!c) continue;
        for (const e of c) { if (e === d || e.r <= 0 || d.r <= 0 || e.skip === d) continue; const s = (e.r + d.r) * 0.9; if ((e.x - d.x) ** 2 + (e.y - d.y) ** 2 > s * s) continue; const [a, b] = d.go || d.r >= e.r ? [d, e] : [e, d]; a.r = Math.min(16, Math.cbrt(a.r ** 3 + b.r ** 3)); if (!a.go) { const t = b.r ** 3 / (a.r ** 3 + 1e-6); a.x += (b.x - a.x) * t; a.y += (b.y - a.y) * t; } b.r = 0; }
      }
      if (d.y < -20 || d.r < 1) d.r = 0;
    }
    this.list = list.filter((d) => d.r > 0); if (this.list.length > MAX - 60) this.list = this.list.filter((d, i) => d.go || i % 6); // 너무 많으면 멈춘 것부터 줄인다
    this.dots.n = 0; for (const d of this.list) { const hit = d.age < 0.4 && !d.skip ? 0.7 * Math.exp(-d.age * 16) : 0; this.dots.put(d.x, d.y, d.r * (1 + hit), d.long, d.seed, Math.min(1, d.age * 14 + 0.3), d.go ? d.dir * 0.55 : 0); } // 부딪힌 순간에는 넓게 퍼졌다가 오므라든다
  }

  render(renderer) {
    const old = renderer.getRenderTarget(); for (const d of [this.dots, this.fine, this.wipe, this.path]) d.done();
    renderer.setRenderTarget(this.mist); if (this.fresh) { renderer.setClearColor(0, 0); renderer.clear(); renderer.setRenderTarget(this.trail); renderer.clear(); renderer.setRenderTarget(this.mist); this.fresh = false; }
    if (this.clock - this.dryAt > 0.5) { this.dryAt = this.clock; this.dry.render(renderer, this.mist); renderer.setRenderTarget(this.mist); } // 아주 작은 방울은 천천히 마른다
    if (this.wipe.n) renderer.render(this.wipe.scene, cam); renderer.render(this.fine.scene, cam);
    if (this.faded >= 1) { const k = Math.floor(this.faded); this.faded -= k; this.fade.material.uniforms.uK.value = k / 255; this.fade.render(renderer, this.trail); } if (this.path.n) { renderer.setRenderTarget(this.trail); renderer.render(this.path.scene, cam); }
    renderer.setRenderTarget(this.map); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(this.dots.scene, cam); renderer.setRenderTarget(old);
  }

  // 켜자마자 마른 유리가 보이지 않게 미리 비를 맞혀 둔다
  soak(renderer, wet, wind, seconds = 26) { for (let t = 0; t < seconds; t += 0.05) { this.step(0.05, wet, wind); this.render(renderer); } }

  dispose() { this.map.dispose(); this.mist.dispose(); this.trail.dispose(); this.fade.dispose(); for (const d of [this.dots, this.fine, this.wipe, this.path]) { d.g.dispose(); d.scene.children[0].material.dispose(); } this.dry.dispose(); }
}
