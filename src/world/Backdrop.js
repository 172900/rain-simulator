// 길가의 나무와 덤불, 먼 건물. 그림은 켤 때 캔버스에 한 번만 그린다(사진 파일 없음).
import * as THREE from 'three';
import { FOG, HASH, LAMPS, LOW_MIST, NOISE, SKY } from './chunks.js';
import { rng } from './random.js';
import { roadX } from './Ground.js';
import { LAMP_FEET } from './Lamps.js';
import { shrubSheet, treeSheet, tuftSheet } from './Trees.js';

function citySheet() { // 먼 건물. 빨강: 불 켜진 창, 알파: 모양
  const W = 2048; const H = 256; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(21); let at = -20;
  while (at < W) {
    const w = 34 + r() * 74; const h = 34 + r() ** 2.2 * 180; x.fillStyle = 'rgb(0,0,0)'; x.fillRect(at, H - h, w, h); if (r() < 0.4) x.fillRect(at + w * 0.3, H - h - 9, w * 0.25, 10); // 파랑: 불 꺼진 창
    const on = 0.1 + r() * 0.26; const gx = 5 + Math.round(r() * 2); const gy = 7 + Math.round(r() * 2);
    for (let wy = H - h + 6; wy < H - 8; wy += gy) for (let wx = at + 4; wx < at + w - 5; wx += gx) if (r() >= on) { x.fillStyle = 'rgb(0,0,150)'; x.fillRect(Math.round(wx), Math.round(wy), 2.4, 3.2); } else { const b = 70 + r() * 185; x.fillStyle = `rgb(${b},${r() < 0.75 ? 190 : 40},0)`; x.fillRect(Math.round(wx), Math.round(wy), 2.4, 3.2); }
    at += w + (r() < 0.3 ? r() * 40 : -4);
  }
  // 건물 밑을 가리는 먼 나무와 덤불. 땅과 건물이 자로 그은 듯 만나지 않게 한다
  x.fillStyle = 'rgb(0,0,0)'; for (let i = 0; i < 520; i++) { const px = r() * W; const big = 0.5 + 0.5 * Math.sin(px * 0.011) * Math.sin(px * 0.0043 + 2); const h = 7 + big * 21 + r() * 7; for (let j = 0; j < 9; j++) { x.beginPath(); x.ellipse(px + (r() - 0.5) * 22, H - r() * h, 4 + r() * 6, 3 + r() * 4, 0, 0, 6.283); x.fill(); } } x.fillRect(0, H - 6, W, 6);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// 자리(x, z), 높이, 몇 번째 그림, 좌우 뒤집기
const TREES = [[-8.4, -10, 8.6, 0, 1], [8.8, -7.5, 9, 1, 1], [-7.6, -19, 8.4, 2, -1], [8.2, -20, 9.4, 3, 1], [-9, -29, 10, 1, -1], [7.9, -31, 8.6, 0, -1], [-7.8, -41, 9.4, 3, 1], [8.8, -44, 10, 2, 1], [-8.8, -55, 10, 0, -1], [8.2, -58, 9.6, 1, -1], [-13.5, -24, 11, 2, 1], [14, -28, 11.5, 0, 1], [-14.5, -46, 12, 3, -1], [14.5, -52, 12, 2, -1], [-20, -62, 13, 1, 1], [20, -66, 13, 3, 1], [-10, -76, 11, 0, 1], [10.5, -80, 11, 1, 1]];

// 덤불도 같은 꼴이다. 자리와 깊이가 제각각이라 잔디 끝이 자로 그은 선으로 보이지 않는다. 길은 숲 앞에서 굽어 사라지는 것처럼 끝을 가린다
const SHRUBS = []; const TUFTS = [];
const FEET = [...TREES.map(([x, z]) => [x, z, 0.95]), ...LAMP_FEET.map(([x, z]) => [x, z, 0.42])]; // 밑동 둘레의 그늘진 흙
{ const r = rng(52); const side = (i) => (i % 2 ? 1 : -1);
  for (let i = 0; i < 40; i++) TREES.push([side(i) * (10 + r() ** 1.4 * 100), -88 - r() * 62, 6 + r() * 7, (r() * 4) | 0, r() < 0.5 ? 1 : -1]);
  for (let i = 0; i < 9; i++) TREES.push([(i - 4) * 3.4 + r() * 2, -128 - r() * 16, 8 + r() * 6, (r() * 4) | 0, r() < 0.5 ? 1 : -1]);
  for (let i = 0; i < 90; i++) { const z = -44 - r() ** 0.8 * 100; SHRUBS.push([side(i) * (7 + r() ** 1.3 * -z * 0.95), z, 1.1 + r() * 1.7, i % 4, r() < 0.5 ? 1 : -1]); }
  for (let i = 0; i < 16; i++) SHRUBS.push([(i - 7.5) * 1.5, -112 - r() * 14, 1.8 + r() * 1.6, i % 4, 1]);
  for (const list of [TREES, SHRUBS]) for (let i = list.length - 1; i >= 18 * (list === TREES); i--) if (Math.abs(list[i][0] - roadX(list[i][1])) < 6) list.splice(i, 1); // 길 위에는 자라지 않는다
  for (let i = 0; i < 520; i++) { const z = 5.2 - 46 * r() ** 1.6; const x = 3.9 + r() ** 1.3 * (5 + (6.4 - z) * 0.75); const big = 0.6 + 0.6 * r(); for (let j = 0; j < 6; j++) TUFTS.push([side(i) * Math.max(3.84, x + (r() + r() - 1) * 0.55), z + (r() + r() - 1) * 0.4, (0.05 + 0.10 * r() ** 2) * big, (i + j) % 4, r() < 0.5 ? 1 : -1]); } // 풀은 무리 지어 자란다
  for (const [x, z, s] of FEET.filter((f) => f[1] > -50)) for (let i = 0; i < 16; i++) { const a = r() * 6.283; const d = s * (0.16 + 0.34 * r()); const tx = x + Math.cos(a) * d; if (Math.abs(tx) > 3.8) TUFTS.push([tx, z + Math.sin(a) * d, 0.13 + 0.15 * r(), i % 4, 1]); } }

export class Backdrop {
  constructor(shared) {
    this.group = new THREE.Group(); this.textures = [treeSheet(), citySheet(), shrubSheet(), tuftSheet()];
    const plants = (list, map, wide, order, grass = false) => { // wide: 그림 한 칸의 너비가 높이의 몇 배인가
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
      const far = [...list].sort((a, b) => a[1] - b[1]); // 먼 것부터 그려야 가장자리가 깨끗하다
      g.setAttribute('aTree', new THREE.InstancedBufferAttribute(new Float32Array(far.flatMap(([x, z, h]) => [x, z, h])), 3)); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(far.flatMap(([, , , k, f]) => [k, f])), 2)); g.instanceCount = far.length;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { ...shared, uMap: { value: map }, uWide: { value: wide }, uSink: { value: grass ? 0.008 : 0.05 } }, transparent: true, side: THREE.DoubleSide,
        vertexShader: /* glsl */`attribute vec3 aTree; attribute vec2 aKind; uniform vec3 uWind; uniform float uTime, uGust, uWide, uSink; varying vec2 vUv; varying vec3 vW; varying float vTint;
          void main(){ vUv = vec2((aKind.x + .5 + position.x*aKind.y*.98)*.25, position.y); vTint = fract(aTree.x*3.71 + aTree.y*1.37); float h = position.y; float sway = (uWind.x*.022*(1. + .5*uGust) + sin(uTime*1.7 + aTree.x)*.012*uWind.x)*h*h;
            vW = vec3(aTree.x + (position.x*uWide + sway*.35)*aTree.z, h*aTree.z - uSink, aTree.y); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`,
        fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vW; varying float vTint; uniform sampler2D uMap; uniform float uTime; uniform vec3 uAmbient, uLampPos[${LAMPS}], uLampColor[${LAMPS}]; ${HASH}${NOISE}${SKY}${FOG}${LOW_MIST}
          void main(){ vec4 t = texture2D(uMap, vUv); float a = smoothstep(.3, .7, t.a)${grass ? '*smoothstep(.0, .22, vUv.y)' : ''}; if (a < .02) discard;
            vec3 leaf = mix(vec3(.046, .062, .034), vec3(.066, .066, .034), vTint); vec3 alb = mix(vec3(.050, .045, .040), leaf, smoothstep(.17, .26, t.r))*(.10 + 1.55*t.r); // 어두운 데는 나무껍질
            ${grass ? 'alb = mix(vec3(.038, .060, .027), vec3(.056, .068, .033), vTint)*(.45 + 2.*t.r);' : ''}
            vec3 c = alb*(uAmbient*(.55 + 1.7*t.r)*(.7 + .5*vUv.y) + uFlashColor*uFlash*.7);
            for (int i = 0; i < ${LAMPS}; i++){ vec3 L = uLampPos[i] - vW; float d2 = dot(L, L); float back = smoothstep(.0, 4., L.z*-1. + 2.); c += uLampColor[i]/(d2 + 2.)*alb*${grass ? '1.5' : 'mix(.55, 1.5, back)*(.4 + t.r)'}; }
            float dist = length(cameraPosition - vW); ${grass ? 'c = lowMist(c, vW.xz, dist, uAmbient, .45);' : ''} gl_FragColor = vec4(fogged(c, dist), a); }`,
      })); m.frustumCulled = false; m.renderOrder = order; return m; };
    const trees = plants(TREES, this.textures[0], 1, 2); const shrubs = plants(SHRUBS, this.textures[2], 2, 1.5); const tufts = plants(TUFTS, this.textures[3], 2, 2.2, true);
    const f = new THREE.InstancedBufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); f.setIndex([0, 1, 2, 0, 2, 3]); f.setAttribute('aFoot', new THREE.InstancedBufferAttribute(new Float32Array(FEET.flat()), 3)); f.instanceCount = FEET.length;
    const feet = new THREE.Mesh(f, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, // 바닥을 곱해 어둡게 한다. 거울 카메라(y < 0)에서는 그리지 않는다
      vertexShader: 'attribute vec3 aFoot; varying vec2 q; void main(){ q = position.xz; vec4 p = projectionMatrix*viewMatrix*vec4(aFoot.x + q.x*aFoot.z, .012, aFoot.y + q.y*aFoot.z, 1.); gl_Position = cameraPosition.y < 0. ? vec4(2., 2., 2., 1.) : p; }',
      fragmentShader: 'varying vec2 q; void main(){ float r = length(q); gl_FragColor = vec4(vec3(1. - .7*smoothstep(1., .1, r)), 1.); }' })); feet.frustumCulled = false; feet.renderOrder = 0.2;
    const p = new THREE.PlaneGeometry(420, 44); p.translate(0, 21, -190);
    const city = new THREE.Mesh(p, new THREE.ShaderMaterial({
      uniforms: { ...shared, uMap: { value: this.textures[1] } }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }',
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vW; uniform sampler2D uMap; uniform vec3 uAmbient; uniform float uLampOn; ${SKY}${FOG}
        void main(){ vec4 t = texture2D(uMap, vUv); if (t.a < .02) discard; float w = smoothstep(.12, .9, t.r); vec3 warm = mix(vec3(.75, .86, 1.), vec3(1., .72, .4), step(.45, t.g/(t.r + .01)*.6)); vec3 c = vec3(.05, .054, .06)*(1. + 1.6*t.b)*(uAmbient + uFlashColor*uFlash*.4) + warm*w*1.1*uLampOn*exp(-uFog.a*110.); // 큰비에서는 창문 불빛이 건물보다 먼저 묻힌다
          gl_FragColor = vec4(fogged(c, 150.), smoothstep(.1, .6, t.a)); }`,
    }));
    city.renderOrder = 1; this.group.add(trees, shrubs, tufts, feet, city);
  }

  dispose() { this.textures.forEach((t) => t.dispose()); }
}
