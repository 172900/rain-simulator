// 바닥에 닿는 방울. 물결을 만드는 것과 같은 칸 · 같은 박자를 써서, 떨어지는 줄기 → 튀는 물방울 → 퍼지는 물결이 한 자리에서 이어진다.
import * as THREE from 'three';
import { DROP_CELL, FOG, HASH, HITS, LIGHT, NOISE, SKY } from './chunks.js';
import { DROP_LIGHT, quad } from './Rain.js';
import { PUDDLE, RINGS } from './Ground.js';

const LAYERS = [{ scale: RINGS[0][0], shift: 0 }, { scale: RINGS[1][0], shift: 5.3 }];
const CROWN = 16; // 소리로 들린 방울 하나가 튀기는 알의 수
const PER = 6; // 방울 하나에 떨어지는 줄기 1 + 튀는 알 5

export class Splash {
  constructor(shared, { x = [-4, 4.6], z = [-6, 4.4] } = {}) {
    const cells = [];
    LAYERS.forEach((l, k) => {
      for (let cx = Math.floor((x[0] + l.shift) * l.scale); cx <= (x[1] + l.shift) * l.scale; cx++) for (let cz = Math.floor((z[0] + l.shift) * l.scale); cz <= (z[1] + l.shift) * l.scale; cz++) for (let i = 0; i < PER; i++) cells.push(cx, cz, i, k);
    });
    for (let k = 0; k < HITS; k++) for (let i = 0; i < CROWN; i++) cells.push(k, i, 0, 2);
    const g = quad(); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 4)); g.instanceCount = cells.length / 4;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...shared },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        attribute vec4 aCell; uniform vec3 uWind; uniform float uTime, uExposure, uPixel, uPool, uAmount, uFallRate; uniform vec4 uHits[${HITS}]; varying vec2 vP; varying vec4 vC;
        ${HASH}${NOISE}${LIGHT}${SKY}${FOG}${DROP_LIGHT}${DROP_CELL}${PUDDLE}
        void main(){
          bool one = aCell.w < .5; float scale = one ? ${RINGS[0][0].toFixed(2)} : ${RINGS[1][0].toFixed(2)}, period = one ? ${RINGS[0][1].toFixed(2)} : ${RINGS[1][1].toFixed(2)}, shift = one ? 0. : 5.3, amount = one ? uAmount : uAmount*.9; int salt = one ? 1 : 2;
          ivec2 cell = ivec2(aCell.xy); bool falling = aCell.z < .5; vec4 d = dropCell(cell, falling ? uTime + period : uTime, period, amount, salt);
          vec2 at = d.xy/scale - shift; float pool = puddleAt(at, uPool); vec3 p, vel; float size, alpha = d.w;
          if (aCell.w > 1.5){                                           // 들린 방울: 왕관처럼 한꺼번에 튄다
            vec4 h = uHits[int(aCell.x)]; vec3 r = rand3(ivec2(aCell.xy), int(h.x*977.)); float t = h.z, up = radians(52. + 24.*r.x), az = 6.2832*(aCell.y + r.y*.7)/${CROWN}.;
            vec3 v = vec3(cos(az)*cos(up), sin(up), sin(az)*cos(up))*(1. + .75*r.z)*(.7 + .4*h.w); falling = false; p = vec3(h.x, .004, h.y) + v*t - vec3(0., 4.9*t*t, 0.); vel = v - vec3(0., 9.8*t, 0.); size = 2.4e-3*(.6 + .8*r.x); alpha = step(.001, h.w)*step(0., p.y)*smoothstep(.42, .16, t)*.95;
          } else if (falling){                                                 // 이 자리에 곧 닿을 방울
            float left = (1. - d.z)*period; float vt = 7.6*uFallRate; vel = vec3(uWind.x, -vt, uWind.z); p = vec3(at.x, 0., at.y) - vel*left; size = 2.6e-3; alpha *= step(left, .3)*.5;
          } else {                                                      // 튀어 오르는 알. 웅덩이에서는 위로, 아스팔트에서는 낮고 넓게
            vec3 r = rand3(cell*7 + ivec2(int(aCell.z)), int(floor(uTime/period + rand3(cell, salt).x)) + salt*50); float t = d.z*period; float up = radians(mix(28., 58., pool) + 26.*r.x), az = 6.2832*(r.y + aCell.z*.2);
            float speed = (.75 + 1.05*r.z)*mix(.85, 1.2, pool); vec3 v = vec3(cos(az)*cos(up), sin(up), sin(az)*cos(up))*speed + vec3(uWind.x, 0., uWind.z)*.06;
            p = vec3(at.x, .004, at.y) + v*t - vec3(0., 4.9*t*t, 0.); vel = v - vec3(0., 9.8*t, 0.); size = 1.5e-3*(.6 + r.x); alpha *= step(0., p.y)*.75*smoothstep(.34, .1, t);
          }
          vec4 a = viewMatrix*vec4(p, 1.), b = viewMatrix*vec4(p - vel*uExposure*(falling ? 1. : .35), 1.); vec2 axis = normalize(a.xy - b.xy + vec2(0., 1e-5)), side = vec2(-axis.y, axis.x); float z = max(-a.z, .05), wide = max(size, uPixel*z*1.5);
          vec4 q = mix(a, b, position.y); q.xy += side*position.x*wide*.5; gl_Position = projectionMatrix*q;
          alpha *= pow(size/wide, .55)*smoothstep(11., 6., z)*smoothstep(.5, 1.3, z); if (alpha < .004) gl_Position = vec4(2., 2., 2., 1.);
          vec3 dv = p - cameraPosition; vC = vec4(dropLight(p, normalize(dv))*1.25, alpha); vP = position.xy;
        }`,
      fragmentShader: 'varying vec2 vP; varying vec4 vC; void main(){ float a = vC.a*sqrt(max(1. - vP.x*vP.x, 0.))*smoothstep(0., .2, vP.y)*smoothstep(1., .6, vP.y); gl_FragColor = vec4(vC.rgb*a, a); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 15;
  }
}
