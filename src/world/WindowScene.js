// 창가 책상: 방 안에서 비 맞는 유리와 그 너머의 공원길을 본다. 창밖은 야외 장면을 그대로 그려 비춘다.
import * as THREE from 'three';
import { LAMPS, NOISE } from './chunks.js';
import { Drops } from './Drops.js';
import { FullScreen } from './FullScreen.js';
import { OutdoorScene } from './OutdoorScene.js';
import { blurDown, blurUp } from './Post.js';
import { quad } from './Rain.js';
import { rng } from './random.js';
import { PANE, Room } from './Room.js';

const W = PANE.x1 - PANE.x0; const H = PANE.y1 - PANE.y0; const MAP = [2048, Math.round((2048 * H) / W)];
const CITY = 46; // 먼 건물의 흐린 불빛 수
const FOG = [160, Math.round((160 * H) / W)]; // 유리에 서린 김을 적어 두는 칸

export class WindowScene {
  constructor(sky, seed = 1) {
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.03, 20); this.camera.position.set(0.0, 1.2, 1.52); this.camera.lookAt(0.03, 1.08, 0);
    this.out = new OutdoorScene(sky, { through: true }); this.lightning = this.out.lightning; this.drops = new Drops(...MAP, seed); this.room = new Room(); this.rand = rng(seed + 3); this.wet = false; this.tap = 0.4; this.clock = 0; this.told = -9; this.shakes = [];
    const t = (n) => Array.from({ length: n }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.sharp = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.down = t(5); this.soft = t(1)[0]; this.mid = t(1)[0]; this.heavy = t(1)[0]; this.pass = new FullScreen(blurDown()); this.up = blurUp(); this.up.uniforms.uMix.value = 1; this.up.blending = THREE.NoBlending;

    // 흐린 불빛 원: 가로등과 먼 창은 초점이 나가 동그랗게 퍼진다
    const g = quad(); const r = rng(5); const at = []; const col = [];
    for (let i = 0; i < LAMPS; i++) { at.push(0, 0, 0, i); col.push(1, 1, 1); }
    for (let i = 0; i < CITY; i++) { const c = i < CITY * 0.7 ? 62 : 230; at.push((r() - 0.5) * c, 2 + r() ** 1.8 * 26, -190, -1); const w = r(); const k = 0.25 + r() * 0.75; col.push(...(w < 0.74 ? [1, 0.66, 0.34] : w < 0.92 ? [0.75, 0.86, 1] : [1, 0.24, 0.16]).map((v) => v * k)); }
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(col), 3)); g.instanceCount = LAMPS + CITY; const s = this.out.shared;
    this.bokeh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uLampPos: s.uLampPos, uLampColor: s.uLampColor, uLampOn: s.uLampOn, uFog: s.uFog, uAspect: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aAt; attribute vec3 aCol; uniform vec3 uLampPos[${LAMPS}], uLampColor[${LAMPS}]; uniform float uAspect, uLampOn; uniform vec4 uFog; varying vec2 q; varying vec3 c; void main(){ q = vec2(position.x, position.y*2. - 1.); vec3 p = aAt.w < 0. ? aAt.xyz : uLampPos[int(aAt.w + .5)]; vec4 v = viewMatrix*vec4(p, 1.); float d = -v.z; c = aAt.w < 0. ? aCol*uLampOn*(.07 + .16*fract(aAt.y*5.17)) : uLampColor[int(aAt.w + .5)]*.05*exp(-d*uFog.a); float r = aAt.w < 0. ? .013 + .021*fract(aAt.x*7.31) : mix(.062, .036, smoothstep(5., 60., d)); vec4 k = projectionMatrix*v; k.xy += q*r*vec2(1./uAspect, 1.)*k.w; gl_Position = k; }`,
      fragmentShader: 'varying vec2 q; varying vec3 c; void main(){ float r = length(q); gl_FragColor = vec4(c*smoothstep(1., .62, r)*(.85 + .25*smoothstep(.4, .75, r)), 1.); }' }));
    this.bokeh.frustumCulled = false; this.lights = new THREE.Scene(); this.lights.add(this.bokeh, this.lightning.soft); // 번개 줄기는 초점이 나간 채로 그린다. 풍경과 함께 흐리면 흰 커튼이 된다
    this.out.world.remove(this.lightning.mesh); this.mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });

    this.fog = new Float32Array(FOG[0] * FOG[1]); this.fogData = new Uint8Array(FOG[0] * FOG[1]); this.fogMap = new THREE.DataTexture(this.fogData, ...FOG, THREE.RedFormat); this.fogMap.minFilter = this.fogMap.magFilter = THREE.LinearFilter; this.fogMap.needsUpdate = true;
    this.uniforms = { tLens: { value: this.down[0].texture }, tRoom: { value: this.mirror.texture }, tSoft: { value: this.soft.texture }, tMid: { value: this.mid.texture }, tHeavy: { value: this.heavy.texture }, tDrops: { value: this.drops.map.texture }, tMist: { value: this.drops.mist.texture }, tFog: { value: this.fogMap }, tTrail: { value: this.drops.trail.texture }, uRes: { value: new THREE.Vector2() }, uLamp: { value: 1 }, uFlash: s.uFlash, uFlashX: { value: 0 }, uFilm: { value: 0 }, uTime: { value: 0 }, uTexel: { value: new THREE.Vector2(1 / MAP[0], 1 / MAP[1]) } };
    const pane = new THREE.PlaneGeometry(W, H); pane.translate((PANE.x0 + PANE.x1) / 2, (PANE.y0 + PANE.y1) / 2, 0);
    this.glass = new THREE.Mesh(pane, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform sampler2D tLens, tRoom, tSoft, tMid, tHeavy, tDrops, tMist, tFog, tTrail; uniform vec2 uRes, uTexel; uniform float uLamp, uFlash, uFlashX, uFilm, uTime; ${NOISE}
        // 물길은 굵기가 고르지 않고, 옅어질수록 군데군데 끊겨 방울로 남는다
        float wetAt(vec2 p){ float w = texture2D(tTrail, p).a; return clamp(w*1.7 - (1. - w)*(.25 + 1.5*vn(p*vec2(150., 62.))), 0., 1.); }
        void main(){
          vec2 sc = gl_FragCoord.xy/uRes; vec4 d = texture2D(tDrops, vUv), m = texture2D(tMist, vUv); float cd = smoothstep(.32, .60, d.a), cm = smoothstep(.34, .6, m.a);
          vec2 n = mix(m.a > .01 ? m.rg/m.a*2. - 1. : vec2(0.), d.a > .01 ? d.rg/d.a*2. - 1. : vec2(0.), cd); float cover = max(cd, cm*.7), nl = dot(n, n), big = cd*clamp(d.b/max(d.a, .01)*40./8., 0., 1.);
          float wt = wetAt(vUv); vec2 bend = vec2(0.); for (int i = 0; i < 2; i++){ vec2 e = uTexel*(i == 0 ? 3. : 6.5); bend += vec2(wetAt(vUv + vec2(e.x, 0.)) - wetAt(vUv - vec2(e.x, 0.)), wetAt(vUv + vec2(0., e.y)) - wetAt(vUv - vec2(0., e.y)))*.42; }
          vec2 fp = vec2(vUv.x*26., vUv.y*3.2 + uTime*.55); float film = uFilm*(vn(fp) + .5*vn(fp*vec2(2.1, 1.7) + vec2(3., uTime*.4)) - .75); float film2 = uFilm*(vn(fp + vec2(.35, 0.)) + .5*vn((fp + vec2(.35, 0.))*vec2(2.1, 1.7) + vec2(3., uTime*.4)) - .75); bend.x = bend.x*.42 + (film2 - film)*1.5; // 물막은 세로로 흐르는 결이다
          vec2 sw = clamp(sc + bend*vec2(.045, .02), .002, .998); float trail = smoothstep(.05, .75, wt), fog = clamp(texture2D(tFog, vUv).r, 0., 1.)*(1. - .88*trail); // 물길은 김을 걷어 낸다
          vec3 far = mix(texture2D(tSoft, sw).rgb, texture2D(tHeavy, sw).rgb, max(fog*.92, min(.75, length(bend)*1.6))); /* 많이 휘는 데는 넓게 뭉개진다. 밝은 줄기가 톱니처럼 갈라지지 않는다 */ far *= 1. + .10*clamp(bend.x*3., -1., 1.); far = far*(1. - .12*fog) + fog*(vec3(.012, .0125, .014) + vec3(.05, .032, .018)*uLamp*smoothstep(.2, 1., vUv.x));
          // 방울은 볼록 렌즈라 바깥 풍경을 통째로 거꾸로 모아 보여 준다
          vec2 lens = vec2(.5, .47) + (sc - .5)*.22 - n*vec2(.36, .46)*(.72 + .55*nl); lens = clamp(lens, .01, .99); vec3 L = min(mix(texture2D(tSoft, lens).rgb, texture2D(tLens, lens).rgb, .25 + .6*big), vec3(4.));
          L *= (1.12 + .7*uFlash)*(1. - .72*smoothstep(.45, 1.05, sqrt(nl))); // 가장자리는 옆을 비춰 어둡다
          vec2 h = n - vec2(.42, .34); L += vec3(1., .68, .38)*uLamp*exp(-dot(h, h)/.012)*.30*big; // 방 안 스탠드가 방울에 맺힌 점
          vec2 e = n - vec2(-uFlashX*.5, -.62); L += vec3(.62, .72, 1.)*uFlash*exp(-dot(e, e)/.08)*.7*cover; // 번개 때 아래쪽에 생기는 밝은 초승달
          float shade = texture2D(tDrops, vUv + vec2(-1.5, 3.)*uTexel).a; far *= 1. - .22*smoothstep(.4, .9, shade)*(1. - cd); // 방울 밑 옅은 그림자
          vec3 tiny = far*(1. + .55*n.y*-1. - .25*nl) + L*.10; // 아주 작은 방울은 안이 보이지 않는다. 뒤 풍경을 조금 밝고 어둡게 할 뿐이다. 그러지 않으면 밤에 별밭처럼 반짝인다
          vec3 c = mix(mix(far, tiny, cm*(1. - cd)), L, cd);
          c += min(texture2D(tRoom, sc).rgb, vec3(3.))*.085*(1. - .6*cd); // 유리에 비친 방
          gl_FragColor = vec4(c, 1.);
        }` }));
    this.room.scene.add(this.glass); this.ray = new THREE.Raycaster(); this.touch = null; this.move = (e) => this.finger(e); addEventListener('pointermove', this.move); addEventListener('pointerdown', this.move); this.lift = () => { this.touch = null; }; addEventListener('pointerup', this.lift);
    for (let i = 0; i < this.fog.length; i++) this.fog[i] = this.haze(i);
  }

  // 김이 서리는 자리: 유리 아래쪽과 모서리
  haze(i) { const x = (i % FOG[0]) / FOG[0]; const y = Math.floor(i / FOG[0]) / FOG[1]; const e = 0.3 + Math.max(0, 1 - y / 0.3) ** 1.4 * 0.5 + Math.max(0, Math.abs(x - 0.5) * 2 - 0.72) * 1.3 + Math.max(0, y - 0.86) * 1.5; return Math.min(0.85, e * (0.8 + 0.2 * Math.sin(x * 21) * Math.sin(y * 13 + x * 5))); }

  // 손가락이나 마우스로 누른 채 문지르면 김이 닦인다
  finger(e) {
    if (e.buttons !== 1 || e.target?.tagName !== 'CANVAS') { this.touch = null; return; }
    this.ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), this.camera); const hit = this.ray.intersectObject(this.glass)[0]; if (!hit) { this.touch = null; return; }
    const p = [hit.uv.x * FOG[0], hit.uv.y * FOG[1]]; const q = this.touch ?? p; this.touch = p; const n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 1.2) + 1;
    for (let k = 0; k <= n; k++) { const cx = q[0] + ((p[0] - q[0]) * k) / n; const cy = q[1] + ((p[1] - q[1]) * k) / n; for (let y = Math.max(0, cy - 4 | 0); y < Math.min(FOG[1], cy + 5); y++) for (let x = Math.max(0, cx - 4 | 0); x < Math.min(FOG[0], cx + 5); x++) if ((x - cx) ** 2 + (y - cy) ** 2 < 11) this.fog[y * FOG[0] + x] = -0.9; }
  }

  resize(w, h) {
    this.size = [w, h]; this.camera.aspect = w / h; this.camera.fov = w < h ? 58 : 42; this.camera.updateProjectionMatrix(); this.uniforms.uRes.value.set(w, h); this.bokeh.material.uniforms.uAspect.value = w / h;
    const a = Math.max(4, w >> 1); const b = Math.max(4, h >> 1); this.out.resize(a, b); this.sharp.setSize(a, b); const half = (k) => [Math.max(2, a >> k), Math.max(2, b >> k)]; this.down.forEach((t, i) => t.setSize(...half(i + 1))); this.soft.setSize(a, b); this.mirror.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1)); this.mid.setSize(...half(3)); this.heavy.setSize(...half(2));
  }

  update(dt, w) {
    this.clock += dt; this.shakes = this.shakes.filter((e) => { if (e.at > this.clock) return true; this.drops.shake = Math.max(this.drops.shake, e.k); return false; });
    this.out.update(dt, w); const flash = this.out.shared.uFlash.value; this.room.update(w, flash); this.uniforms.uLamp.value = 0.35 + 0.65 * w.lamp; this.uniforms.uFlashX.value = this.out.shared.uFlashDir.value.x; this.weather = w; this.uniforms.uTime.value = w.time % 600; this.uniforms.uFilm.value = Math.max(0, w.density - 0.55) * 1.6;
    this.amount = w.rate <= 0 ? 0 : Math.min(1, 0.1 + 0.9 * w.density ** 1.5);
    // 소리가 꺼져 있을 때는 화면이 스스로 굵은 방울을 떨어뜨린다
    this.tap -= dt * this.amount * 5; if (this.tap < 0 && this.clock - this.told > 1.5) { this.tap = -Math.log(1 - this.rand() * 0.98); this.drops.land(this.rand(), 0.12 + this.rand() * 0.86, 4.5 + this.rand() * 4); }
    for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 1 / 30) this.drops.step(Math.min(left, 1 / 30), this.amount, w.wind * (1 + 0.4 * w.gust));
    this.haze2(dt);
  }

  haze2(dt) { this.turn = ((this.turn ?? 0) + 1) % 4; if (this.turn) return; const k = Math.min(1, dt * 4 * 0.05); for (let i = 0; i < this.fog.length; i++) { const to = this.haze0?.[i] ?? 0; this.fog[i] += (to - this.fog[i]) * k; this.fogData[i] = Math.max(0, this.fog[i]) * 255; } this.haze0 ??= Float32Array.from(this.fog, (_, i) => this.haze(i)); this.fogMap.needsUpdate = true; }

  // 들린 「톡」 하나가 유리에 붙는 방울 하나다. 왼쪽에서 들리면 왼쪽에 붙는다
  hits(list, delay = 0) { this.told = this.clock; for (const [pan, dist, amp] of list) this.drops.land(0.5 + pan * 0.5, 0.1 + this.rand() * 0.86, Math.min(9.5, 4 + 3 * amp + 2 / dist), delay); }

  strike(info) { this.out.strike(info); if (info.distance < 1600) this.shakes.push({ at: this.clock + info.distance / 343, k: Math.min(1, 700 / info.distance) }); } // 가까운 천둥에 창이 떨리면 버티던 방울이 우수수 흐른다

  blur(renderer, from, to, material) { material.uniforms.tMap.value = from.texture; material.uniforms.uPx.value.set(1 / from.width, 1 / from.height); this.pass.render(renderer, to, material); }

  render(renderer, target) {
    if (!this.wet) { this.wet = true; this.drops.soak(renderer, Math.max(0.05, this.amount), this.weather.wind); }
    this.out.render(renderer, this.sharp); let from = this.sharp; for (const t of this.down) { this.blur(renderer, from, t, this.pass.material); from = t; }
    const [d1, d2, d3, d4, d5] = this.down; void d1; this.blur(renderer, d2, this.soft, this.up); this.blur(renderer, d5, d4, this.up); this.blur(renderer, d4, this.mid, this.up); this.blur(renderer, this.mid, this.heavy, this.up); void d3;
    renderer.setRenderTarget(this.soft); renderer.render(this.lights, this.out.camera); this.drops.render(renderer);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setClearColor(0, 1); const room = this.room.scene;
    this.glass.visible = this.room.mist.visible = false; room.scale.z = -1; renderer.setRenderTarget(this.mirror); renderer.clear(); renderer.render(room, this.camera); room.scale.z = 1; this.glass.visible = this.room.mist.visible = true; // 유리(z = 0)를 거울로 삼아 방을 뒤집어 그린다
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(room, this.camera);
  }

  get exposure() { return 1.15 + 0.5 * this.out.shared.uLampOn.value; }

  dispose() { removeEventListener('pointermove', this.move); removeEventListener('pointerdown', this.move); removeEventListener('pointerup', this.lift); this.out.dispose(); this.drops.dispose(); this.room.dispose(); this.pass.dispose(); this.up.dispose(); for (const t of [this.mirror, this.sharp, this.soft, this.mid, this.heavy, ...this.down]) t.dispose(); this.fogMap.dispose(); this.bokeh.geometry.dispose(); this.bokeh.material.dispose(); }
}
