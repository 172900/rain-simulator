// 길가의 나무와 먼 건물. 그림은 켤 때 캔버스에 한 번만 그린다(사진 파일 없음).
import * as THREE from 'three';
import { FOG, LAMPS, SKY } from './chunks.js';
import { rng } from './random.js';

function treeSheet() { // 나무 네 그루. 빨강: 밝기, 알파: 모양
  const S = 512; const c = document.createElement('canvas'); c.width = S * 4; c.height = S; const x = c.getContext('2d'); const r = rng(8);
  for (let k = 0; k < 4; k++) {
    const leaves = [];
    const grow = (px, py, ang, len, w, depth) => {
      const qx = px + Math.cos(ang) * len; const qy = py + Math.sin(ang) * len; const mx = (px + qx) / 2 + (r() - 0.5) * len * 0.22; const my = (py + qy) / 2;
      x.strokeStyle = 'rgb(70,70,70)'; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(mx, my, qx, qy); x.stroke();
      if (depth <= 3) leaves.push([qx, qy, depth]);
      if (!depth) return;
      const n = depth > 4 ? 3 : 2 + (r() < 0.55 ? 1 : 0);
      for (let i = 0; i < n; i++) grow(qx, qy, ang + (i - (n - 1) / 2) * (0.5 + r() * 0.25) + (r() - 0.5) * 0.3 - Math.cos(ang) * 0.05, len * (0.68 + r() * 0.16), w * 0.62, depth - 1);
    };
    x.save(); x.translate(k * S, 0); x.beginPath(); x.rect(6, 0, S - 12, S); x.clip();
    grow(S / 2, S - 2, -Math.PI / 2 + (r() - 0.5) * 0.1, S * 0.2, 15, 6);
    for (const [lx, ly, d] of leaves) for (let i = 0; i < 20 - d * 3; i++) {
      const a = r() * 6.28; const q = Math.sqrt(r()) * 30; const b = 60 + r() * 150; x.fillStyle = `rgba(${b},${b},${b},${0.55 + r() * 0.45})`;
      x.beginPath(); x.ellipse(lx + Math.cos(a) * q, ly + Math.sin(a) * q * 0.8, 1.5 + r() * 3, 1.1 + r() * 1.7, r() * 3.14, 0, 6.28); x.fill();
    }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

function citySheet() { // 먼 건물. 빨강: 불 켜진 창, 알파: 모양
  const W = 2048; const H = 256; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const r = rng(21); let at = -20;
  while (at < W) {
    const w = 34 + r() * 74; const h = 34 + r() ** 2.2 * 180; x.fillStyle = 'rgb(0,0,0)'; x.fillRect(at, H - h, w, h); if (r() < 0.4) x.fillRect(at + w * 0.3, H - h - 9, w * 0.25, 10);
    const on = 0.1 + r() * 0.26; const gx = 5 + Math.round(r() * 2); const gy = 7 + Math.round(r() * 2);
    for (let wy = H - h + 6; wy < H - 8; wy += gy) for (let wx = at + 4; wx < at + w - 5; wx += gx) if (r() < on) { const b = 70 + r() * 185; x.fillStyle = `rgb(${b},${r() < 0.75 ? 190 : 40},0)`; x.fillRect(Math.round(wx), Math.round(wy), 2.4, 3.2); }
    at += w + (r() < 0.3 ? r() * 40 : -4);
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// 자리(x, z), 높이, 몇 번째 그림, 좌우 뒤집기
const TREES = [[-8.4, -10, 8.6, 0, 1], [8.8, -7.5, 9, 1, 1], [-7.6, -19, 8.4, 2, -1], [8.2, -20, 9.4, 3, 1], [-9, -29, 10, 1, -1], [7.9, -31, 8.6, 0, -1], [-7.8, -41, 9.4, 3, 1], [8.8, -44, 10, 2, 1], [-8.8, -55, 10, 0, -1], [8.2, -58, 9.6, 1, -1], [-13.5, -24, 11, 2, 1], [14, -28, 11.5, 0, 1], [-14.5, -46, 12, 3, -1], [14.5, -52, 12, 2, -1], [-20, -62, 13, 1, 1], [20, -66, 13, 3, 1], [-10, -76, 11, 0, 1], [10.5, -80, 11, 1, 1]];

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
        void main(){ vec4 t = texture2D(uMap, vUv); float a = smoothstep(.25, .75, t.a); if (a < .02) discard; vec3 alb = vec3(.052, .062, .040)*(.35 + 1.3*t.r); vec3 c = alb*(uAmbient*(.6 + .6*vUv.y) + uFlashColor*uFlash*.7);
          for (int i = 0; i < ${LAMPS}; i++){ vec3 L = uLampPos[i] - vW; float d2 = dot(L, L); float back = smoothstep(.0, 4., L.z*-1. + 2.); c += uLampColor[i]/(d2 + 2.)*alb*mix(.55, 1.5, back)*(.4 + t.r); }
          gl_FragColor = vec4(fogged(c, length(cameraPosition - vW)), a); }`,
    }));
    trees.frustumCulled = false; trees.renderOrder = 2;
    const p = new THREE.PlaneGeometry(420, 44); p.translate(0, 21, -190);
    const city = new THREE.Mesh(p, new THREE.ShaderMaterial({
      uniforms: { ...shared, uMap: { value: this.textures[1] } }, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }',
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vW; uniform sampler2D uMap; uniform vec3 uAmbient; uniform float uLampOn; ${SKY}${FOG}
        void main(){ vec4 t = texture2D(uMap, vUv); if (t.a < .02) discard; float w = smoothstep(.12, .9, t.r); vec3 warm = mix(vec3(.75, .86, 1.), vec3(1., .72, .4), step(.45, t.g/(t.r + .01)*.6)); vec3 c = vec3(.05, .054, .06)*(uAmbient + uFlashColor*uFlash*.4) + warm*w*1.1*uLampOn;
          gl_FragColor = vec4(fogged(c, 150.), smoothstep(.1, .6, t.a)); }`,
    }));
    city.renderOrder = 1; this.group.add(trees, city);
  }

  dispose() { this.textures.forEach((t) => t.dispose()); }
}
