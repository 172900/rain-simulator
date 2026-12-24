// 공중의 비. 카메라를 따라다니는 상자 세 겹에 방울을 뿌리고, 움직임은 모두 정점 셰이더가 셈한다.
// 크기 분포(Marshall-Palmer) · 종단 속도 · 노출 시간은 실제 값에서 시작하고, 밝기와 굵기만 연출로 올렸다.
import * as THREE from 'three';
import { FOG, LAMPS, LIGHT, NOISE, SKY } from './chunks.js';
import { rng } from './random.js';

const BOXES = [[5, 9000, 0.5], [14, 38000, 0.72], [38, 80000, 0.8]]; // 상자 크기(m), 가장 셀 때의 방울 수, 진하기

export const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};

// 빛을 받은 물방울의 밝기: 하늘빛 + 가로등(빛을 마주 볼 때 가장 밝다) + 번개
export const DROP_LIGHT = /* glsl */`
uniform vec3 uAmbient, uDropSky;
vec3 dropLight(vec3 p, vec3 dir){
  vec3 L = uDropSky + uFlashColor*uFlash*.55;
  for (int i = 0; i < ${LAMPS}; i++){ vec3 l = uLampPos[i] - p; float d2 = dot(l, l); l /= sqrt(d2); float mu = max(dot(dir, l), 0.); L += uLampColor[i]*smoothstep(-.35, .35, l.y)/(d2 + 1.2)*(.045 + 2.0*pow(mu, 7.)); }
  return L;
}
`;

export class Rain {
  constructor(shared) {
    this.group = new THREE.Group(); this.layers = []; const r = rng(31);
    BOXES.forEach(([size, count, strength], k) => {
      const g = quad(); const s = new Float32Array(count * 4); for (let i = 0; i < s.length; i++) s[i] = r();
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = 0;
      const high = Math.min(size, 13);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { ...shared, uBox: { value: new THREE.Vector3(size, high, size) }, uInner: { value: k ? BOXES[k - 1][0] * 0.36 : 0 }, uStrength: { value: strength } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */`
          attribute vec4 aSeed; uniform vec3 uBox, uWind, uTravel; uniform float uFall, uFallRate, uExposure, uPixel, uLambda, uInner, uStrength, uTime, uGustiness;
          varying vec2 vP; varying vec4 vC; varying vec2 vRipple; ${NOISE}${LIGHT}${SKY}${FOG}${DROP_LIGHT}
          void main(){
            float D = 1. - log(1. - aSeed.w*(1. - exp(-uLambda*4.)))/uLambda;          // 지름 1~5mm. 작은 방울이 많다
            float vt = 9.58*(1. - exp(-pow(D/1.77, 1.147)));                              // 그 크기의 종단 속도(m/s)
            vec3 vel = vec3(uWind.x, -vt*uFallRate, uWind.z);
            vec3 p = aSeed.xyz*uBox + vec3(uTravel.x, -vt*uFall, uTravel.z); p = mod(p - cameraPosition + .5*uBox, uBox) - .5*uBox + cameraPosition;
            float gust = mix(1., .25 + 1.5*smoothstep(.22, .72, fbm(p.xz*.13 - uTravel.xz*.09 + uTime*.05, 2)), uGustiness); // 무리 지어 지나가는 비
            vec4 a = viewMatrix*vec4(p, 1.), b = viewMatrix*vec4(p - vel*uExposure, 1.); float z = max(-a.z, .05);
            vec2 axis = normalize(a.xy/-min(a.z, -.05) - b.xy/-min(b.z, -.05) + vec2(0., -1e-5)); vec2 side = vec2(-axis.y, axis.x);
            float real = D*1.5e-3, px = uPixel*z, blur = max(0., 1./z - .32)*.011*z;                // 눈앞의 방울은 초점이 나가 넓고 옅다
            float wide = max(real + blur, px*1.45);
            vec4 v = mix(a, b, position.y); v.xy += side*position.x*wide*.5; gl_Position = projectionMatrix*v;
            vec3 dv = p - cameraPosition; float dist = length(dv);
            float edge = smoothstep(.5, .36, max(abs(dv.x)/uBox.x, abs(dv.z)/uBox.z))*smoothstep(uInner*.55, uInner + .001, dist + .0001)*smoothstep(.3, 1., z);
            float alpha = uStrength*pow(real/wide, .62)*(.45 + .3*D)*gust*edge*step(0., p.y)*mix(.20, 1., smoothstep(1.2, 6.5, z)); // 눈앞의 방울은 더 옅다
            alpha = clamp(alpha, 0., .5); if (alpha < .004) gl_Position = vec4(2., 2., 2., 1.); // 안 보이는 방울은 그리지 않는다
            vC = vec4(dropLight(p, dv/dist), alpha); vC.rgb = fogged(vC.rgb, dist);
            float r0 = D*.5e-3; vRipple = vec2(sqrt(8.*.0728/(1000.*r0*r0*r0))/6.2832*uExposure, clamp((wide/px - 2.5)*.4, 0., 1.)); // 떨어지며 출렁이는 무늬(가까운 방울만)
            vP = vec2(position.x, position.y);
          }`,
        fragmentShader: /* glsl */`
          varying vec2 vP; varying vec4 vC; varying vec2 vRipple;
          void main(){
            float a = vC.a*sqrt(max(1. - vP.x*vP.x, 0.))*smoothstep(0., .18, vP.y)*smoothstep(1., .62, vP.y);
            float s = 1. + vRipple.y*.45*sin(vP.y*vRipple.x*6.2832 + vP.x*1.5); gl_FragColor = vec4(vC.rgb*s*a, a);
          }`,
      }));
      m.frustumCulled = false; m.renderOrder = 20 + k; this.group.add(m); this.layers.push({ g, count });
    });
  }

  update(w) {
    const amount = w.rate <= 0 ? 0 : Math.min(1, 0.10 + 0.90 * w.density ** 1.25); // 가랑비 26%, 보통비 48%, 굵은비 68%, 장마비 100%
    for (const l of this.layers) l.g.instanceCount = Math.round(l.count * amount);
    this.group.visible = amount > 0;
  }
}
