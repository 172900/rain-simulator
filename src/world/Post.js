// 마무리: 밝은 데의 번짐, 필름 같은 밝기 눌림, 가장자리 어둠, 그리고 어두운 하늘의 계단 무늬를 없애는 아주 작은 잡음.
import * as THREE from 'three';
import { FullScreen } from './FullScreen.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const LEVELS = 6;
const mat = (uniforms, fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, ...more });

// 반으로 줄이며 흐리기, 두 배로 늘리며 흐리기
export const blurDown = () => mat({ tMap: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, /* glsl */`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uFirst;
      vec3 s(float x, float y){ vec3 c = min(texture2D(tMap, vUv + vec2(x, y)*uPx).rgb, vec3(60.)); return uFirst > .5 ? c/(1. + max(c.r, max(c.g, c.b))*.06) : c; }
      void main(){ vec3 c = s(0., 0.)*.125; c += (s(-2.,-2.) + s(2.,-2.) + s(-2.,2.) + s(2.,2.))*.03125; c += (s(0.,-2.) + s(-2.,0.) + s(2.,0.) + s(0.,2.))*.0625; c += (s(-1.,-1.) + s(1.,-1.) + s(-1.,1.) + s(1.,1.))*.125; gl_FragColor = vec4(c, 1.); }`);
export const blurUp = () => mat({ tMap: { value: null }, uPx: { value: new THREE.Vector2() }, uMix: { value: 0.6 } }, /* glsl */`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uMix;
      vec3 s(float x, float y){ return texture2D(tMap, vUv + vec2(x, y)*uPx).rgb; }
      void main(){ vec3 c = s(0., 0.)*4. + (s(-1.,0.) + s(1.,0.) + s(0.,-1.) + s(0.,1.))*2. + s(-1.,-1.) + s(1.,-1.) + s(-1.,1.) + s(1.,1.); gl_FragColor = vec4(c/16., uMix); }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor });

export class Post {
  constructor(renderer) {
    this.renderer = renderer; const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.chain = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, o));
    this.down = blurDown(); this.up = blurUp();
    this.last = mat({ tMap: { value: null }, tBloom: { value: null }, uBloom: { value: 0.05 }, uExposure: { value: 1 }, uSeed: { value: 0 }, uAspect: { value: 1 }, uVignette: { value: 0.3 } }, /* glsl */`varying vec2 vUv; uniform sampler2D tMap, tBloom; uniform float uBloom, uExposure, uSeed, uAspect, uVignette;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
      vec3 film(vec3 c){ const mat3 A = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c = A*c; c = (c*(c + .0245786) - .000090537)/(c*(.983729*c + .4329510) + .238081); return clamp(B*c, 0., 1.); }
      void main(){ vec3 c = texture2D(tMap, vUv).rgb; c += texture2D(tBloom, vUv).rgb*uBloom; vec2 q = (vUv - .5)*vec2(min(uAspect, 1.7)/1.7, 1.); c *= 1. - uVignette*smoothstep(.12, .62, dot(q, q)*1.5); c = film(c*uExposure);
        c = mix(c*12.92, 1.055*pow(max(c, vec3(0.)), vec3(1./2.4)) - .055, step(.0031308, c));
        vec2 p = gl_FragCoord.xy + uSeed; vec3 n = vec3(h(p) + h(p + 57.3), h(p + 11.7) + h(p + 91.1), h(p + 29.9) + h(p + 143.7)) - 1.; gl_FragColor = vec4(c + n/255., 1.); }`);
    this.pass = new FullScreen(this.last);
  }

  resize(w, h) {
    this.main.setSize(w, h); let a = w; let b = h; for (const t of this.chain) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); }
    this.last.uniforms.uAspect.value = w / h;
  }

  render(seed) {
    const { renderer, chain, down, up, last, pass } = this; let from = this.main;
    chain.forEach((t, i) => { down.uniforms.tMap.value = from.texture; down.uniforms.uPx.value.set(1 / from.width, 1 / from.height); down.uniforms.uFirst.value = i ? 0 : 1; pass.render(renderer, t, down); from = t; });
    for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.tMap.value = chain[i].texture; up.uniforms.uPx.value.set(1 / chain[i].width, 1 / chain[i].height); pass.render(renderer, chain[i - 1], up); }
    last.uniforms.tMap.value = this.main.texture; last.uniforms.tBloom.value = chain[0].texture; last.uniforms.uSeed.value = seed; pass.render(renderer, null, last);
  }

  dispose() { this.main.dispose(); this.chain.forEach((t) => t.dispose()); for (const m of [this.down, this.up, this.last]) m.dispose(); }
}
