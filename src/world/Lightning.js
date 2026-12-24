// 번개의 빛. 하늘 전체는 부드러운 곡선으로 한두 번만 밝아지고, 빠른 깜빡임은 가는 줄기에만 준다.
// 번쩍임 안전 기준(WCAG 2.3.1): 1초에 세 번을 넘지 않는다. 움직임 줄이기 설정이면 한 번만, 어둡고 천천히 밝아진다.
import * as THREE from 'three';
import { boltPath } from '../audio/engine/thunder.js';
import { SKY } from './chunks.js';

const MAX = 900; const FAR = 420; // 마디 수 한도, 줄기를 놓는 거리(m). 방향만 맞으면 되므로 하늘에 붙여 그린다

export class FlashGuard { // 최근 1초 동안 몇 번 번쩍였는지 센다
  constructor(limit = 3) { this.limit = limit; this.times = []; }
  allow(now) { this.times = this.times.filter((t) => now - t < 1); if (this.times.length >= this.limit) return false; this.times.push(now); return true; }
}

export class Lightning {
  constructor(shared) {
    this.shared = shared; this.guard = new FlashGuard(); this.calm = false; this.clock = 0; this.hits = []; this.level = 0; this.bolt = 0;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(MAX * 12); this.dir = new Float32Array(MAX * 12); this.info = new Float32Array(MAX * 12); const idx = new Uint16Array(MAX * 6);
    for (let i = 0; i < MAX; i++) idx.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aTo', new THREE.BufferAttribute(this.dir, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(this.info, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.uniforms = { ...shared, uBolt: { value: 0 }, uBranch: { value: 0 }, uAspect: { value: 1 } };
    const line = (soft) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ // soft: 창 너머에서 초점이 나가 넓고 부드러워진 줄기
      uniforms: { ...this.uniforms, uCloudY: { value: 205 } }, transparent: true, depthWrite: false, depthTest: !soft, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: soft ? THREE.MaxEquation : THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */`attribute vec3 aTo, aInfo; uniform float uPixel, uAspect; varying vec3 vI;
        void main(){ vec4 a = projectionMatrix*viewMatrix*vec4(position, 1.), b = projectionMatrix*viewMatrix*vec4(aTo, 1.); vec2 k = vec2(uAspect, 1.); vec2 d = normalize((b.xy/b.w - a.xy/a.w)*k*(aInfo.z > 1.5 ? -1. : 1.) + 1e-6);
          float wide = (aInfo.y > .5 ? 1.3 + 1.5*(aInfo.y - 1.) : .8 + 2.2*aInfo.y)*1.25*${((soft ? 5 : 1) / 540).toFixed(6)}; vI = vec3(aInfo.x, aInfo.y, position.y); a.xy += vec2(-d.y, d.x)/k*aInfo.x*wide*a.w; gl_Position = a; }`,
      fragmentShader: /* glsl */`varying vec3 vI; uniform float uBolt, uBranch, uCloudY; ${SKY} void main(){ float e = ${soft ? 'exp(-vI.x*vI.x*5.)*.13' : 'pow(max(0., 1. - vI.x*vI.x), 1.5)'}; float hide = pow(1. - smoothstep(.38, 1.0, vI.z/uCloudY), 1.6)*smoothstep(${soft ? '45., 110.' : '4., 38.'}, vI.z); gl_FragColor = vec4(vec3(.72, .8, 1.)*(vI.y > .5 ? uBolt*(26. + 20.*(vI.y - 1.)) : uBranch*44.*vI.y)*e*hide, 1.); }`,
    })); m.frustumCulled = false; m.visible = false; m.renderOrder = 0.5; return m; }; // 먼 건물과 나무 뒤에 그린다
    this.mesh = line(false); this.soft = line(true);
  }

  strike(info, eye) {
    const path = boltPath(info.seed, info.distance, info.azimuth); let n = 0;
    const put = (p) => { const x = p.x - eye.x; const y = p.y - eye.y; const z = p.z - eye.z; const k = FAR / Math.hypot(x, z); return [eye.x + x * k, eye.y + y * k, eye.z + z * k]; };
    const add = (list, main) => { for (let i = 1; i < list.length && n < MAX; i++, n++) { const a = put(list[i - 1]); const b = put(list[i]); [[a, b, -1, 1], [a, b, 1, 1], [b, a, 1, 2], [b, a, -1, 2]].forEach(([p, q, s, w], k) => { const o = (n * 4 + k) * 3; this.pos.set(p, o); this.dir.set(q, o); this.info.set([s, main ? 1 + thick(i) : 0.45 * (1 - i / list.length) ** 0.7, w], o); }); } };
    const thick = (i) => 0.5 + 0.5 * Math.sin(i * 0.37 + info.seed) * Math.sin(i * 0.11 + 1);
    const rough = (list, seed) => { // 화면에서는 소리용 마디보다 잘게 꺾여야 번개답다
      let out = list; let s = seed; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 - 0.5; };
      for (let pass = 0; pass < 2; pass++) { const next = [out[0]]; for (let i = 1; i < out.length; i++) { const a = out[i - 1]; const b = out[i]; const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 0.34; next.push({ x: (a.x + b.x) / 2 + rnd() * l, y: (a.y + b.y) / 2 + rnd() * l * 0.4, z: (a.z + b.z) / 2 + rnd() * l }, b); } out = next; }
      return out;
    };
    const main = rough(path.points, info.seed); add(main, 1); for (const b of path.branches) add(rough(b, info.seed + 5), 0);
    // 소리용 가지는 구름 속 높은 데서 갈라진다. 구름 아래 보이는 데에도 가는 가지를 친다
    let s = info.seed + 11; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; const seen = main.filter((p) => p.y > info.distance * 0.07 && p.y < info.distance * 0.5);
    for (let i = 0; i < 6 && seen.length; i++) { const o = seen[Math.floor(rnd() * seen.length)]; const side = rnd() < 0.5 ? -1 : 1; const ax = Math.cos(info.azimuth) * side; const az = -Math.sin(info.azimuth) * side; const list = [{ ...o }]; const steps = 3 + Math.floor(rnd() * 6); const m = info.distance * (0.012 + 0.014 * rnd()); let p = o; for (let k = 0; k < steps; k++) { const out = m * (0.5 + rnd()); p = { x: p.x + ax * out, y: Math.max(5, p.y - m * (0.5 + rnd() * 1.3)), z: p.z + az * out }; list.push(p); } add(rough(list, info.seed + 20 + i), 0); }
    const g = this.mesh.geometry; for (const k of ['position', 'aTo', 'aInfo']) g.attributes[k].needsUpdate = true; g.setDrawRange(0, n * 6);
    const near = 1 / (1 + (info.distance / 2600) ** 2); const d = new THREE.Vector3(Math.sin(info.azimuth), 0.34 + 0.25 * near, Math.cos(info.azimuth)).normalize();
    this.shared.uFlashDir.value.set(d.x, d.y, d.z, 0);
    const at = this.clock; const sky = []; const line = []; let last = -1;
    info.strokes.forEach((s, i) => {
      if (this.calm && i) return;
      if (!this.guard.allow(at + s)) return; // 1초에 세 번까지만
      line.push({ t: at + s, k: i ? 0.6 * 0.85 ** i : 1 });
      if (last < 0 || s - last > 0.11) { sky.push({ t: at + s, k: i ? 0.55 : 1 }); last = s; } // 하늘 전체는 다시 밝아져도 두세 번에 묶는다
    });
    if (!line.length) return;
    this.hits = [{ sky, line, near, power: (0.35 + 0.95 * near) * info.power }];
  }

  update(dt, light) {
    this.clock += dt; const t = this.clock; const h = this.hits[0]; let sky = 0; let line = 0;
    if (h) {
      const [up, down] = this.calm ? [0.18, 0.7] : [0.012, 0.15];
      for (const s of h.sky) if (t >= s.t) { const a = t - s.t; sky = Math.max(sky, s.k * (1 - Math.exp(-a / up)) * (0.82 * Math.exp(-a / down) + 0.18 * Math.exp(-a / (down * 4)))); }
      for (const s of h.line) if (t >= s.t) { const a = t - s.t; line = Math.max(line, s.k * (this.calm ? (1 - Math.exp(-a / 0.15)) * Math.exp(-a / 0.5) * 0.4 : Math.exp(-a / 0.055))); }
      sky *= h.power * (this.calm ? 0.3 : 1); if (t - h.sky[0].t > 4) this.hits = [];
    }
    this.level = sky; this.bolt = line; const s = this.shared;
    s.uFlash.value = sky * (0.5 + 1.1 * Math.min(1, light * 3)); s.uFlashColor.value.setRGB(0.62, 0.72, 1);
    this.uniforms.uBolt.value = line * (0.5 + 0.5 * (h?.near ?? 0)); this.uniforms.uBranch.value = line ** 1.5 * 0.9; this.mesh.visible = this.soft.visible = line > 0.004;
  }
}
