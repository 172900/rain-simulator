// 길을 따라 늘어선 가로등. 기둥 · 갓 · 불빛의 번짐.
import * as THREE from 'three';
import { FOG, LAMPS, SKY } from './chunks.js';

// 자리(x, z)와 빛의 색. 셋째만 낡은 흰 등이다
const LIST = [[-3.95, -4.5, [1, 0.56, 0.22]], [4.05, -12, [1, 0.6, 0.27]], [-4.0, -21, [0.74, 0.86, 1]], [4.05, -32, [1, 0.57, 0.24]], [-4.0, -46, [1, 0.6, 0.28]], [4.1, -64, [1, 0.58, 0.25]]];
export const LAMP_FEET = LIST.map(([x, z]) => [x, z]);
const HEIGHT = 4.3; const REACH = 0.75;

export const lampUniforms = () => ({
  uLampPos: { value: LIST.map(([x, z]) => new THREE.Vector3(x - Math.sign(x) * REACH, HEIGHT - 0.12, z)) },
  uLampColor: { value: LIST.map(([, , c]) => new THREE.Color(...c)) },
});

export class Lamps {
  constructor(shared) {
    this.shared = shared; this.group = new THREE.Group(); const parts = [];
    const add = (g, x, y, z, rz = 0) => { g.rotateZ(rz); g.translate(x, y, z); parts.push(g); };
    for (const [x, z] of LIST) {
      const s = Math.sign(x);
      add(new THREE.CylinderGeometry(0.045, 0.07, HEIGHT, 8), x, HEIGHT / 2, z); add(new THREE.CylinderGeometry(0.11, 0.13, 0.5, 8), x, 0.25, z);
      add(new THREE.CylinderGeometry(0.028, 0.035, REACH, 6), x - s * REACH * 0.5, HEIGHT + 0.03, z, Math.PI / 2); add(new THREE.CylinderGeometry(0.09, 0.24, 0.16, 12, 1, true), x - s * REACH, HEIGHT - 0.02, z);
    }
    const pos = []; const nor = [];
    for (const g of parts) { const n = g.toNonIndexed(); pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    this.group.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: shared, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vW, vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }',
      fragmentShader: /* glsl */`varying vec3 vW, vN; uniform vec3 uAmbient; uniform vec3 uLampPos[${LAMPS}], uLampColor[${LAMPS}]; ${SKY}${FOG}
        void main(){ vec3 V = normalize(cameraPosition - vW), N = normalize(vN); vec3 c = vec3(.03, .033, .036)*(uAmbient + uFlashColor*uFlash*.5);
          float rim = pow(1. - abs(dot(N, V)), 3.); c += rim*uAmbient*.35; // 젖은 쇠의 가장자리
          for (int i = 0; i < ${LAMPS}; i++){ vec3 L = uLampPos[i] - vW; float d2 = dot(L, L); L /= sqrt(d2); float nl = max(dot(N, L), 0.); c += uLampColor[i]/(d2 + .4)*(.010 + nl*.05 + .5*pow(max(dot(N, normalize(L + V)), 0.), 50.)); }
          gl_FragColor = vec4(fogged(c, length(cameraPosition - vW)), 1.); }`,
    })));
    // 불빛: 갓 밑의 밝은 알과, 빗속에서 둥글게 번지는 빛
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    q.setAttribute('aId', new THREE.InstancedBufferAttribute(new Float32Array(LAMPS).map((_, i) => i), 1)); q.instanceCount = LAMPS;
    const glow = new THREE.Mesh(q, new THREE.ShaderMaterial({
      uniforms: { ...shared, uMist: { value: 0.5 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */`attribute float aId; uniform vec3 uLampPos[${LAMPS}], uLampColor[${LAMPS}]; varying vec2 vP; varying vec3 vC; varying float vD;
        void main(){ int i = int(aId + .5); vC = uLampColor[i]; vP = position.xy*3.; vec4 v = viewMatrix*vec4(uLampPos[i], 1.); vD = -v.z; v.xy += vP; v.z += .35; gl_Position = projectionMatrix*v; }`,
      fragmentShader: /* glsl */`varying vec2 vP; varying vec3 vC; varying float vD; uniform float uMist; ${SKY}${FOG}
        void main(){ float r = length(vP); vec2 b = vP*vec2(1., 2.1); float core = smoothstep(.17, .08, length(b))*4.5;
          float halo = (.012/(r*r + .03) + .05*exp(-r*1.5))*smoothstep(3., 1.2, r)*(.06 + 1.1*uMist*uMist)*mix(.5, 1., smoothstep(.7, -.5, vP.y)); // 빗방울에 흩어진 빛. 갓이 위를 가려 아래가 밝다
          float down = max(0., -vP.y), side = vP.x/(.22 + down*.8); halo += step(0., -vP.y)*exp(-side*side*1.6)*exp(-down*.8)*smoothstep(3., 1.6, r)*.075*uMist;
          gl_FragColor = vec4(vC*(core + halo*.5)*exp(-vD*uFog.a*.8), 1.); }`,
    }));
    glow.frustumCulled = false; glow.renderOrder = 5; this.glow = glow; this.group.add(glow);
  }

  update(w) {
    this.shared.uLampColor.value.forEach((c, i) => c.setRGB(...LIST[i][2]).multiplyScalar(15 * w.lamp)); this.glow.visible = w.lamp > 0.01;
    this.glow.material.uniforms.uMist.value = 0.25 + 0.75 * w.density;
  }
}
