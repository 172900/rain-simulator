// 길가의 나무와 먼 건물. 그림은 켤 때 캔버스에 한 번만 그린다(사진 파일 없음).
import * as THREE from 'three';
import { FOG, LAMPS, SKY } from './chunks.js';
import { rng } from './random.js';

// 나무 네 그루의 생김새: 잎 뭉치가 놓일 타원(가로 · 세로 반지름, 가운데 높이)과 뭉치 수, 줄기가 갈라지는 높이
const KINDS = [
  { rx: 0.40, ry: 0.27, cy: 0.62, n: 74, fork: 0.30, lean: 0.02 }, // 옆으로 퍼진 느티나무
  { rx: 0.29, ry: 0.33, cy: 0.56, n: 74, fork: 0.24, lean: -0.03 }, // 둥글고 키 큰 나무
  { rx: 0.35, ry: 0.30, cy: 0.61, n: 58, fork: 0.27, lean: 0.05 }, // 한쪽이 성긴 나무
  { rx: 0.21, ry: 0.36, cy: 0.53, n: 64, fork: 0.18, lean: 0.0 }, // 위로 뻗은 메타세쿼이아 같은 나무
];
// willReadFrequently: 그래픽 카드로 그리면 돌릴 때마다 화소가 1씩 달라져 고정 화면을 견줄 수 없다
function treeSheet() { // 빨강: 밝기, 알파: 모양. 잎은 뭉치마다 속이 어둡고 위쪽이 밝다
  const S = 1024; const c = document.createElement('canvas'); c.width = S * 4; c.height = S; const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(8);
  const limb = (ax, ay, bx, by, w0, w1, b) => { // 가늘어지며 휘는 가지
    const mx = (ax + bx) / 2 + (by - ay) * 0.10 * (r() - 0.5); const my = (ay + by) / 2 + Math.abs(bx - ax) * 0.16; x.strokeStyle = `rgb(${b},${b},${b})`; x.lineCap = 'round'; let px = ax; let py = ay;
    for (let i = 1; i <= 12; i++) { const t = i / 12; const u = 1 - t; const qx = u * u * ax + 2 * u * t * mx + t * t * bx; const qy = u * u * ay + 2 * u * t * my + t * t * by; x.lineWidth = w0 + (w1 - w0) * t; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; }
  };
  KINDS.forEach((k, n) => {
    x.save(); x.translate(n * S, 0); x.beginPath(); x.rect(8, 0, S - 16, S); x.clip(); const foot = S / 2; const top = [foot + k.lean * S, S * (1 - k.fork)];
    // 잎 뭉치 자리. 겉으로 갈수록 작고, 서로 조금씩 겹친다
    const clumps = []; for (let i = 0; i < k.n; i++) { const a = r() * 6.283; const q = Math.sqrt((i + 0.5) / k.n); const lump = 1 + 0.07 * Math.sin(a * 3 + n * 2.1) + 0.08 * Math.sin(a * 5 + n) + 0.05 * (r() - 0.5); clumps.push({ x: foot + k.lean * S + Math.cos(a) * q * k.rx * lump * S * 0.86, y: S * (1 - k.cy) + Math.sin(a) * q * k.ry * lump * S * 0.86, r: S * (0.040 + 0.045 * r()) * (1.3 - 0.55 * q), z: q > 0.62 ? 0.25 + 0.75 * r() : r() }); } // 바깥 뭉치는 늘 앞 잎을 갖는다. 아니면 검은 공처럼 떠 보인다
    // 뒤쪽 잎: 어둡고 성기다. 그 앞에 줄기와 굵은 가지, 다시 앞쪽 잎
    const leaves = (g, count, lo, hi, spread) => { for (let i = 0; i < count; i++) {
      const a = r() * 6.283; const q = Math.sqrt(r()) * (r() < 0.12 ? spread * 1.25 : spread); const lx = g.x + Math.cos(a) * q * g.r * 1.25; const ly = g.y + Math.sin(a) * q * g.r * 0.86; if (ly > S * (1 - k.fork * 0.72)) continue;
      const up = 0.5 - (ly - g.y) / (g.r * 1.8); const all = 1 - (ly / S - (1 - k.cy - k.ry)) / (2 * k.ry); const b = Math.max(12, Math.min(250, (lo + (hi - lo) * Math.max(0, Math.min(1, 0.15 + 0.7 * up + 0.25 * (r() - 0.5)))) * (0.55 + 0.6 * all))); x.fillStyle = `rgb(${b | 0},${b | 0},${b | 0})`;
      const s = 2 + r() * 2.6; x.beginPath(); x.ellipse(lx, ly, s * 1.5, s * 0.72, 0.9 + (r() - 0.5) * 2.2, 0, 6.283); x.fill(); } };
    for (const g of clumps) if (g.z < 0.5) leaves({ ...g, r: g.r * 1.15 }, 240, 24, 62, 1.05);
    x.fillStyle = 'rgb(44,44,44)'; x.beginPath(); x.moveTo(foot - 27, S); x.quadraticCurveTo(foot - 17, S - 22, foot - 15, S - 90); x.lineTo(top[0] - 12, top[1]); x.lineTo(top[0] + 12, top[1]); x.lineTo(foot + 16, S - 90); x.quadraticCurveTo(foot + 17, S - 20, foot + 30, S); x.fill(); // 밑동은 넓어지며 땅에 묻힌다
    for (let i = 0; i < 9; i++) { const y = S - 90 - r() * 130; const on = (S - 90 - y) / (S - 90 - top[1]); x.fillRect(foot - 9 + r() * 16 + (top[0] - foot) * on, y, 2, 34); }
    if (n === 3) limb(top[0], top[1], foot, S * (1 - k.cy - k.ry * 0.8), 22, 3, 40); for (const g of clumps.filter((_, i) => i % 3 === 0)) { const h = n === 3 ? Math.min(top[1], g.y + S * 0.05) : top[1]; limb(n === 3 ? top[0] + (foot - top[0]) * 0.5 : top[0], h, g.x, g.y, n === 3 ? 6 : 9 + 7 * r(), 2, 34 + 16 * r()); }
    for (const g of clumps) if (g.z > 0.2) leaves(g, 330, 30 + 26 * g.z, 96 + 62 * g.z, 1.12);
    for (const g of clumps) if (g.z > 0.55) leaves({ ...g, y: g.y - g.r * 0.3, r: g.r * 1.1 }, 130, 70, 215, 1.15); // 위에서 빛을 받는 잎
    for (let i = 0; i < 26; i++) { const g = clumps[(r() * clumps.length) | 0]; if (g.y < S * (1 - k.cy)) continue; let px = g.x + (r() - 0.5) * g.r * 1.6; let py = g.y + g.r * 0.6; for (let j = 0; j < 9; j++) { px += (r() - 0.5) * 5; py += 6; const b = 40 + r() * 60; x.fillStyle = `rgb(${b | 0},${b | 0},${b | 0})`; x.beginPath(); x.ellipse(px, py, 4.5, 2, 1.2 + (r() - 0.5), 0, 6.283); x.fill(); } } // 젖어 처진 잔가지
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 46; i++) { const px = foot - 40 + r() * 80; const h = 5 + r() * 15; x.beginPath(); x.moveTo(px - 2.5, S); x.lineTo(px + (r() - 0.5) * 5, S - h); x.lineTo(px + 2.5, S); x.fill(); } // 밑동을 풀잎이 가린다
    x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

function citySheet() { // 먼 건물. 빨강: 불 켜진 창, 알파: 모양
  const W = 2048; const H = 256; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); const r = rng(21); let at = -20;
  while (at < W) {
    const w = 34 + r() * 74; const h = 34 + r() ** 2.2 * 180; x.fillStyle = 'rgb(0,0,0)'; x.fillRect(at, H - h, w, h); if (r() < 0.4) x.fillRect(at + w * 0.3, H - h - 9, w * 0.25, 10);
    const on = 0.1 + r() * 0.26; const gx = 5 + Math.round(r() * 2); const gy = 7 + Math.round(r() * 2);
    for (let wy = H - h + 6; wy < H - 8; wy += gy) for (let wx = at + 4; wx < at + w - 5; wx += gx) if (r() < on) { const b = 70 + r() * 185; x.fillStyle = `rgb(${b},${r() < 0.75 ? 190 : 40},0)`; x.fillRect(Math.round(wx), Math.round(wy), 2.4, 3.2); }
    at += w + (r() < 0.3 ? r() * 40 : -4);
  }
  // 건물 밑을 가리는 먼 나무와 덤불. 땅과 건물이 자로 그은 듯 만나지 않게 한다
  x.fillStyle = 'rgb(0,0,0)'; for (let i = 0; i < 520; i++) { const px = r() * W; const big = 0.5 + 0.5 * Math.sin(px * 0.011) * Math.sin(px * 0.0043 + 2); const h = 7 + big * 21 + r() * 7; for (let j = 0; j < 9; j++) { x.beginPath(); x.ellipse(px + (r() - 0.5) * 22, H - r() * h, 4 + r() * 6, 3 + r() * 4, 0, 0, 6.283); x.fill(); } } x.fillRect(0, H - 6, W, 6);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// 자리(x, z), 높이, 몇 번째 그림, 좌우 뒤집기
const TREES = [[-8.4, -10, 8.6, 0, 1], [8.8, -7.5, 9, 1, 1], [-7.6, -19, 8.4, 2, -1], [8.2, -20, 9.4, 3, 1], [-9, -29, 10, 1, -1], [7.9, -31, 8.6, 0, -1], [-7.8, -41, 9.4, 3, 1], [8.8, -44, 10, 2, 1], [-8.8, -55, 10, 0, -1], [8.2, -58, 9.6, 1, -1], [-13.5, -24, 11, 2, 1], [14, -28, 11.5, 0, 1], [-14.5, -46, 12, 3, -1], [14.5, -52, 12, 2, -1], [-20, -62, 13, 1, 1], [20, -66, 13, 3, 1], [-10, -76, 11, 0, 1], [10.5, -80, 11, 1, 1]];

{ const r = rng(52); for (let i = 0; i < 34; i++) { const side = i % 2 ? 1 : -1; TREES.push([side * (9 + r() ** 1.3 * 95), -92 - r() * 46, 4.5 + r() * 5.5, (r() * 3) | 0, r() < 0.5 ? 1 : -1]); } } // 먼 숲 줄: 잔디 끝이 자로 그은 선으로 보이지 않게 한다

export class Backdrop {
  constructor(shared) {
    this.group = new THREE.Group(); this.textures = [treeSheet(), citySheet()];
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const order = [...TREES].sort((a, b) => a[1] - b[1]); // 먼 나무부터 그려야 가장자리가 깨끗하다
    g.setAttribute('aTree', new THREE.InstancedBufferAttribute(new Float32Array(order.flatMap(([x, z, h]) => [x, z, h])), 3)); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(order.flatMap(([, , , k, f]) => [k, f])), 2)); g.instanceCount = order.length;
    const trees = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...shared, uMap: { value: this.textures[0] } }, transparent: true, side: THREE.DoubleSide,
      vertexShader: /* glsl */`attribute vec3 aTree; attribute vec2 aKind; uniform vec3 uWind; uniform float uTime, uGust; varying vec2 vUv; varying vec3 vW;
        void main(){ vUv = vec2((aKind.x + .5 + position.x*aKind.y*.98)*.25, position.y); float h = position.y; float sway = (uWind.x*.022*(1. + .5*uGust) + sin(uTime*1.7 + aTree.x)*.012*uWind.x)*h*h;
          vW = vec3(aTree.x + position.x*aTree.z + sway*aTree.z*.35, h*aTree.z - .05, aTree.y); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`,
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vW; uniform sampler2D uMap; uniform vec3 uAmbient, uLampPos[${LAMPS}], uLampColor[${LAMPS}]; ${SKY}${FOG}
        void main(){ vec4 t = texture2D(uMap, vUv); float a = smoothstep(.3, .7, t.a); if (a < .02) discard; vec3 alb = vec3(.050, .062, .038)*(.18 + 1.65*t.r); vec3 c = alb*(uAmbient*(.6 + .6*vUv.y) + uFlashColor*uFlash*.7);
          for (int i = 0; i < ${LAMPS}; i++){ vec3 L = uLampPos[i] - vW; float d2 = dot(L, L); float back = smoothstep(.0, 4., L.z*-1. + 2.); c += uLampColor[i]/(d2 + 2.)*alb*mix(.55, 1.5, back)*(.4 + t.r); }
          gl_FragColor = vec4(fogged(c, length(cameraPosition - vW)), a); }`,
    }));
    trees.frustumCulled = false; trees.renderOrder = 2;
    const p = new THREE.PlaneGeometry(420, 44); p.translate(0, 21, -190);
    const city = new THREE.Mesh(p, new THREE.ShaderMaterial({
      uniforms: { ...shared, uMap: { value: this.textures[1] } }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }',
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vW; uniform sampler2D uMap; uniform vec3 uAmbient; uniform float uLampOn; ${SKY}${FOG}
        void main(){ vec4 t = texture2D(uMap, vUv); if (t.a < .02) discard; float w = smoothstep(.12, .9, t.r); vec3 warm = mix(vec3(.75, .86, 1.), vec3(1., .72, .4), step(.45, t.g/(t.r + .01)*.6)); vec3 c = vec3(.05, .054, .06)*(uAmbient + uFlashColor*uFlash*.4) + warm*w*1.1*uLampOn*exp(-uFog.a*110.); // 큰비에서는 창문 불빛이 건물보다 먼저 묻힌다
          gl_FragColor = vec4(fogged(c, 150.), smoothstep(.1, .6, t.a)); }`,
    }));
    city.renderOrder = 1; this.group.add(trees, city);
  }

  dispose() { this.textures.forEach((t) => t.dispose()); }
}
