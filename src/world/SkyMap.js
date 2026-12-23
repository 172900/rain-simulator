// 구름 하늘을 작은 그림 한 장에 그려 둔다. 하늘 · 바닥 반사 · 창밖이 이것을 읽으므로 구름 계산은 한 번이면 된다.
import * as THREE from 'three';
import { NOISE } from './chunks.js';
import { FullScreen } from './FullScreen.js';

export class SkyMap {
  constructor() {
    this.target = new THREE.WebGLRenderTarget(1024, 384, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.uniforms = { uTime: { value: 0 }, uDrift: { value: new THREE.Vector2() }, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uHeavy: { value: 0 }, uGlow: { value: 0 } };
    this.pass = new FullScreen(new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vUv; uniform float uTime, uHeavy, uGlow; uniform vec2 uDrift; uniform vec3 uZenith, uHorizon; ${NOISE}
        void main(){
          float az = (vUv.x - .5)*6.2831853, y = vUv.y*vUv.y; float c = sqrt(max(1. - y*y, 0.));
          vec3 d = vec3(sin(az)*c, y, -cos(az)*c); vec2 q = d.xz/(y + .13);
          vec2 m = uDrift; float warp = fbm(q*.8 - m*.5 + 3.1, 3);
          float big = fbm(q*.55 + m + warp*1.1, 6), small = fbm(q*1.9 + m*1.7 + warp*.7 + 9., 5);
          float thick = smoothstep(.26, .78, big*.72 + small*.34);
          // 아래쪽이 늘어진 비구름: 두꺼운 곳은 어둡고, 갈라진 틈과 지평선 쪽은 밝다
          vec3 base = mix(uHorizon, uZenith, smoothstep(0., .62, sqrt(y)));
          vec3 col = base*mix(1.75, .5, thick)*(1. - .16*uHeavy*thick);
          col = mix(col, uHorizon, smoothstep(.13, 0., y)*(.55 + .35*uHeavy));
          // 도시 불빛이 낮은 구름 밑에 옅게 비친다(밤)
          col += vec3(1., .62, .36)*uGlow*exp(-y*7.)*(.35 + .9*thick)*(.6 + .4*cos(az));
          gl_FragColor = vec4(col, thick);
        }`,
    }));
    this.tick = 0;
  }

  update(renderer, w, force) {
    this.uniforms.uDrift.value.set(-w.windTravel.x * 0.0016 - w.time * 0.0045, w.time * 0.0021);
    this.uniforms.uZenith.value.copy(w.zenith); this.uniforms.uHorizon.value.copy(w.horizon); this.uniforms.uHeavy.value = w.density; this.uniforms.uGlow.value = 0.06 * w.lamp;
    if (!force && this.tick++ % 3) return; // 구름은 느려서 세 장면에 한 번이면 된다
    this.pass.render(renderer, this.target);
  }

  dispose() { this.target.dispose(); this.pass.dispose(); }
}
