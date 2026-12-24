// 야외: 눈높이에서 본 비 오는 공원길.
import * as THREE from 'three';
import { Backdrop } from './Backdrop.js';
import { FOG, HITS, SKY } from './chunks.js';
import { Ground } from './Ground.js';
import { Lamps, lampUniforms } from './Lamps.js';
import { Lightning } from './Lightning.js';
import { Rain } from './Rain.js';
import { Reflection } from './Reflection.js';
import { Splash } from './Splash.js';

export class OutdoorScene {
  // through: 창 너머로 볼 때. 이층에서 조금 내려다본다
  constructor(sky, { through = false } = {}) {
    this.through = through; this.camera = new THREE.PerspectiveCamera(54, 1, 0.1, 900);
    if (through) { this.camera.position.set(1.1, 4.3, 7.5); this.camera.lookAt(0.2, 2.9, -20); } else { this.camera.position.set(0.55, 1.62, 6.4); this.camera.lookAt(-0.05, 2.35, -20); }
    const s = {
      uTime: { value: 0 }, uFall: { value: 0 }, uFallRate: { value: 1 }, uTravel: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() }, uGust: { value: 0 }, uGustiness: { value: 0.5 },
      uExposure: { value: 1 / 40 }, uPixel: { value: 0.001 }, uLambda: { value: 2.2 }, uSky: { value: sky.target.texture }, uFlash: { value: 0 }, uFlashDir: { value: new THREE.Vector4(0, 0.4, -1, 0) }, uFlashColor: { value: new THREE.Color(0.62, 0.72, 1) },
      uFog: { value: new THREE.Vector4() }, uAmbient: { value: new THREE.Color() }, uDropSky: { value: new THREE.Color() }, uLampOn: { value: 1 }, uHits: { value: Array.from({ length: HITS }, () => new THREE.Vector4()) }, ...lampUniforms(),
    };
    this.shared = s; this.scene = new THREE.Scene(); this.mirrorScene = new THREE.Scene(); this.reflection = new Reflection();
    this.ground = new Ground(s); this.ground.uniforms.uMirror.value = this.reflection.target.texture; this.lamps = new Lamps(s); this.rain = new Rain(s); this.splash = new Splash(s); this.back = new Backdrop(s); this.lightning = new Lightning(s);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24), new THREE.ShaderMaterial({
      uniforms: s, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position, 1.); }',
      fragmentShader: `varying vec3 vD; ${SKY}${FOG} void main(){ vec3 d = normalize(vD); vec3 c = skyColor(vec3(d.x, max(d.y, .0), d.z), 0.); gl_FragColor = vec4(mix(fogged(c, 160.), c, smoothstep(0., .3, d.y)), 1.); }`,
    }));
    dome.frustumCulled = false; dome.renderOrder = -10;
    this.world = new THREE.Group(); this.world.add(dome, this.back.group, this.lamps.group, this.lightning.mesh); // 바닥에도 비치는 것
    this.scene.add(this.ground.mesh, this.rain.group); if (!through) this.scene.add(this.splash.mesh); // 창 너머에서는 튀는 물방울이 안 보인다
  }

  resize(w, h) {
    this.camera.aspect = w / h; this.camera.fov = this.through ? (w < h ? 58 : 42) : w < h ? 68 : 54; this.camera.updateProjectionMatrix(); this.reflection.resize(w, h);
    this.shared.uPixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / h; this.ground.uniforms.uRes.value.set(w, h); this.lightning.uniforms.uAspect.value = w / h;
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)); this.ground.uniforms.uTan.value.set(t * this.camera.aspect, t);
  }

  update(dt, w) {
    const s = this.shared; s.uTime.value = w.time; s.uFall.value = w.fall; s.uFallRate.value = w.fallRate; s.uTravel.value.copy(w.windTravel); s.uWind.value.copy(w.windVec); s.uGust.value = w.gust; s.uGustiness.value = 0.25 + 0.7 * w.wind;
    s.uExposure.value = Math.max(1 / 40, dt); s.uLambda.value = 4.1 * Math.max(1, w.rate) ** -0.21; s.uFog.value.copy(w.fog); s.uLampOn.value = w.lamp;
    s.uAmbient.value.copy(w.zenith).lerp(w.horizon, 0.45).multiplyScalar(1.5); s.uDropSky.value.copy(w.horizon).lerp(w.zenith, 0.2).multiplyScalar(1.15 + 0.35 * Math.min(1, w.light * 2.5)); // 방울은 둘레의 하늘을 모아 비추므로 하늘보다 조금만 밝다
    const amount = w.rate <= 0 ? 0 : Math.min(1, 0.06 + 0.94 * w.density ** 1.6); for (const m of [this.ground, { uniforms: this.splash.mesh.material.uniforms }]) { m.uniforms.uPool.value = w.pool; m.uniforms.uAmount.value = amount; }
    for (const h of s.uHits.value) if (h.w > 0) { h.z += dt; if (h.z > 0.9) h.w = 0; }
    this.lamps.update(w); this.rain.update(w); this.lightning.update(dt, w.light);
  }

  render(renderer, target) {
    this.mirrorScene.add(this.world); this.reflection.render(renderer, this.mirrorScene, this.camera);
    this.scene.add(this.world); renderer.setRenderTarget(target); renderer.clear(); renderer.render(this.scene, this.camera);
  }

  // 소리 쪽에서 온 가까운 방울 [좌우, 거리, 크기]. 들린 방향과 거리에 그대로 떨어뜨린다
  hits(list) {
    for (const [pan, dist, amp] of list) {
      const slot = this.shared.uHits.value[this.next = ((this.next ?? 0) + 1) % HITS]; const z = this.camera.position.z - 1.7 - dist * 1.15; const x = this.camera.position.x + pan * (0.7 + dist * 0.55);
      slot.set(x, z, 0, Math.min(1.6, 0.5 + amp * 0.8));
    }
  }

  strike(info) { this.lightning.strike(info, this.camera.position); }

  get exposure() { return 1 + 0.55 * this.shared.uLampOn.value; }

  dispose() { this.reflection.dispose(); this.back.dispose(); this.splash.mesh.geometry.dispose(); this.splash.mesh.material.dispose(); this.scene.add(this.world); this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
}
