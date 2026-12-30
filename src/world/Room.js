// 창가 책상: 창틀 · 창턱 · 책상 · 머그와 김 · 스탠드 · 공책. 단위는 m. 유리는 z = 0 에 있고 방은 +z 쪽이다.
import * as THREE from 'three';
import { NOISE } from './chunks.js';
import { rng } from './random.js';

export const PANE = { x0: -0.98, x1: 0.98, y0: 0.86, y1: 2.0 }; // 유리가 차지하는 자리
const DESK = 0.74;

function wood() { // 나뭇결. 켤 때 한 번 그린다
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); const r = rng(77); x.fillStyle = '#7a5233'; x.fillRect(0, 0, 1024, 512);
  for (let p = 0; p < 4; p++) { const y = p * 128; const l = r() * 26 - 13; x.fillStyle = `rgb(${122 + l},${97 + l * 0.8},${76 + l * 0.6})`; x.fillRect(0, y, 1024, 127); x.fillStyle = 'rgba(18,9,4,.75)'; x.fillRect(0, y + 126, 1024, 2);
    for (let i = 0; i < 90; i++) { const a = y + 2 + r() * 122; const h = r() * 5; x.strokeStyle = r() < 0.6 ? `rgba(45,24,12,${0.05 + r() * 0.2})` : `rgba(190,140,92,${0.03 + r() * 0.1})`; x.lineWidth = 0.5 + r() * 1.6; x.beginPath(); x.moveTo(0, a); for (let q = 0; q <= 1024; q += 64) x.lineTo(q, Math.min(y + 125, Math.max(y + 1, a + Math.sin(q * 0.006 + i) * h + (r() - 0.5) * 1.4))); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

export class Room {
  constructor() {
    this.scene = new THREE.Scene(); this.textures = [wood()]; const s = this.scene;
    const std = (color, roughness, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
    const paint = std(0x8d8378, 0.55); const wall = std(0x6d645a, 0.95); const top = std(0xffffff, 0.34, { map: this.textures[0] }); this.textures[0].repeat.set(1.15, 0.9);
    const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; s.add(o); return o; };
    const { x0, x1, y0, y1 } = PANE; const W = x1 - x0; const H = y1 - y0; const cy = (y0 + y1) / 2;
    box(3, 3, 0.12, x0 - 1.5 - 0.05, 1.4, 0.05, wall); box(3, 3, 0.12, x1 + 1.5 + 0.05, 1.4, 0.05, wall); box(W + 0.1, 0.8, 0.12, 0, y0 - 0.45, 0.05, wall);
    box(0.055, H + 0.1, 0.07, x0, cy, 0.025, paint); box(0.055, H + 0.1, 0.07, x1, cy, 0.025, paint); box(W, 0.05, 0.07, 0, y0, 0.025, paint); box(W, 0.05, 0.07, 0, y1, 0.025, paint);
    box(0.05, H, 0.065, 0.31, cy, 0.022, paint); // 세로 창살은 가운데를 비켜 둔다
    box(0.012, 0.075, 0.02, 0.285, 1.16, 0.066, std(0x9a8f80, 0.35, { metalness: 0.7 }));
    box(W + 0.22, 0.026, 0.17, 0, y0 - 0.028, 0.085, paint); // 창턱
    box(2.6, 0.034, 0.86, 0, DESK - 0.017, 0.62, top);

    // 머그
    const cup = std(0xd8dcd4, 0.25); const pts = [[0.001, 0.004], [0.033, 0.004], [0.036, 0.0], [0.0395, 0.006], [0.041, 0.03], [0.0415, 0.088], [0.0405, 0.0915], [0.0385, 0.09], [0.038, 0.03], [0.034, 0.012], [0.001, 0.011]].map(([a, b]) => new THREE.Vector2(a, b));
    this.mug = new THREE.Group(); const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), cup); const curve = new THREE.CatmullRomCurve3([[0.039, 0.072], [0.058, 0.074], [0.069, 0.06], [0.068, 0.04], [0.056, 0.024], [0.039, 0.022]].map(([a, b]) => new THREE.Vector3(a, b, 0)));
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.0382, 40).rotateX(-Math.PI / 2), std(0x2a1409, 0.08)); coffee.position.y = 0.079;
    this.mug.add(body, new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.0056, 10), cup), coffee); this.mug.children.forEach((o) => { o.castShadow = o.receiveShadow = true; }); this.mug.position.set(-0.17, DESK, 0.4); this.mug.rotation.y = 0.5; s.add(this.mug);

    // 펼친 공책과 연필, 책 두 권
    const page = std(0xd9d0bd, 0.9); for (const k of [-1, 1]) { const g = new THREE.PlaneGeometry(0.15, 0.21, 10, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getX(i) * k + 0.075) / 0.15; p.setZ(i, 0.011 * Math.sin(Math.min(1, t * 1.5) * Math.PI) * (1 - t * 0.6) + 0.004); } g.computeVertexNormals(); g.rotateX(-Math.PI / 2); g.translate(k * 0.075, 0, 0); const m = new THREE.Mesh(g, page); m.receiveShadow = m.castShadow = true; const h = this.book ??= new THREE.Group(); h.add(m); }
    const lines = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.15).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position + vec3(0., .0118, 0.), 1.); }', fragmentShader: `varying vec2 u; ${NOISE} void main(){ float l = u.y*13.; float row = floor(l), f = fract(l); float end = .55 + .45*h21(vec2(row, 3.)); float ink = smoothstep(.17, .08, abs(f - .45 - .13*sin(u.x*90. + row*5.)*vn(vec2(u.x*40., row))))*step(u.x, end)*step(.16, vn(vec2(u.x*26., row*7.)))*step(3.5, row); gl_FragColor = vec4(vec3(.008, .01, .02), ink*.55); }` })); lines.position.set(-0.075, 0, 0);
    this.book.add(lines); this.book.position.set(0.13, DESK + 0.001, 0.47); this.book.rotation.y = -0.16; s.add(this.book);
    const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.15, 6).rotateZ(Math.PI / 2), std(0x9c6a1f, 0.5)); pencil.position.set(0.2, DESK + 0.016, 0.47); pencil.rotation.y = 0.75; pencil.castShadow = true; s.add(pencil);
    const b1 = box(0.2, 0.028, 0.145, -0.55, DESK + 0.014, 0.27, std(0x3b4b57, 0.8)); b1.rotation.y = 0.2; const b2 = box(0.18, 0.022, 0.13, -0.545, DESK + 0.039, 0.27, std(0x7d4436, 0.8)); b2.rotation.y = 0.07;

    // 스탠드
    const metal = std(0x2c3230, 0.4, { metalness: 0.4 }); const L = this.lampAt = new THREE.Vector3(0.55, DESK + 0.4, 0.34); const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); s.add(o); return o; };
    add(new THREE.CylinderGeometry(0.075, 0.08, 0.016, 40), metal, 0.63, DESK + 0.008, 0.33).castShadow = true; const arm = new THREE.CatmullRomCurve3([[0.63, DESK, 0.33], [0.65, DESK + 0.2, 0.33], [0.64, DESK + 0.4, 0.332], [0.595, DESK + 0.47, 0.336], [0.555, DESK + 0.46, 0.34]].map((p) => new THREE.Vector3(...p))); add(new THREE.TubeGeometry(arm, 40, 0.0045, 8), metal, 0, 0, 0);
    this.shade = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uOn: { value: 1 } }, vertexShader: 'varying vec3 n, v; varying float y; void main(){ y = uv.y; n = normalMatrix*normal; vec4 p = modelViewMatrix*vec4(position, 1.); v = -p.xyz; gl_Position = projectionMatrix*p; }', fragmentShader: 'varying vec3 n, v; varying float y; uniform float uOn; void main(){ bool inside = !gl_FrontFacing; float f = abs(dot(normalize(n), normalize(v))); vec3 c = inside ? vec3(1., .7, .4)*(1.2 + 2.4*(1. - y))*uOn : vec3(.05, .046, .04) + vec3(1., .60, .30)*(.13 + .42*exp(-(y - .28)*(y - .28)/.1764))*(.55 + .45*f)*uOn*(1. - .55*smoothstep(.95, .985, y) - .55*smoothstep(.05, .015, y)); gl_FragColor = vec4(c, 1.); }' });
    add(new THREE.CylinderGeometry(0.034, 0.105, 0.1, 40, 1, true), this.shade, L.x, L.y + 0.02, L.z); this.bulb = new THREE.MeshBasicMaterial({ color: 0xffffff }); add(new THREE.SphereGeometry(0.022, 16, 12), this.bulb, L.x, L.y + 0.0, L.z);

    // 빛: 스탠드(그림자), 방으로 새는 빛, 창에서 드는 하늘빛
    this.spot = new THREE.SpotLight(0xffc08a, 1, 3, 1.32, 0.8, 2); this.spot.position.copy(L).add(new THREE.Vector3(0, 0.02, 0)); this.spot.target.position.set(0.4, 0, 0.42); this.spot.castShadow = true; this.spot.shadow.mapSize.set(1024, 1024); this.spot.shadow.camera.near = 0.03; this.spot.shadow.bias = -0.0006; this.spot.shadow.normalBias = 0.004; this.spot.shadow.radius = 3;
    this.fill = new THREE.PointLight(0xffba80, 1, 4, 2); this.fill.position.set(0.5, 1.45, 0.8);
    this.day = new THREE.DirectionalLight(0xffffff, 1); this.day.position.set(-0.7, 2.1, -1.5); this.day.target.position.set(0.05, 0.74, 0.4); this.day.castShadow = true; this.day.shadow.mapSize.set(2048, 2048); Object.assign(this.day.shadow.camera, { left: -1.1, right: 1.1, top: 1.1, bottom: -1.1, near: 0.1, far: 5 }); this.day.shadow.radius = 2; this.day.shadow.bias = -0.0012; this.day.shadow.normalBias = 0.004;
    this.sky = new THREE.HemisphereLight(0xffffff, 0x2a1c12, 1); s.add(this.spot, this.spot.target, this.fill, this.day, this.day.target, this.sky);

    // 김: 세로 판 하나에 위로 흐르는 잡음
    this.steam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime: { value: 0 }, uLight: { value: new THREE.Color() } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: `varying vec2 u; uniform float uTime; uniform vec3 uLight; ${NOISE}
        void main(){ float t = uTime, y = u.y; float bend = (fbm(vec2(y*1.1 - t*.13, t*.04), 3) - .47)*1.1*y; float x = (u.x - .5 + bend*.8)/mix(.27, .5, y); // 커피 면 전체에서 올라온다
          vec2 q = vec2(x*1.1, y*1.7 - t*.2); q += .55*(vec2(fbm(q + t*.03, 3), fbm(q + 7.3, 3)) - .47); float n = fbm(q*1.5 + 2., 4); float n2 = fbm(q*vec2(3.4, 1.9) + 11. - t*.05, 3); float curl = smoothstep(.40, .74, n)*smoothstep(.30, .62, n2)*smoothstep(1., .1, abs(x)); float a = curl*smoothstep(0., .12, y)*pow(max(0., 1. - y), 1.9)*.55; gl_FragColor = vec4(uLight*a*1.15, a*.45); }` }); // 김은 가리기보다 빛을 흩뜨린다
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.40).translate(0, 0.20, 0), this.steam); st.position.set(-0.17, DESK + 0.082, 0.4); st.renderOrder = 10; s.add(st); this.mist = st;
  }

  update(w, flash) {
    const lamp = 0.35 + 0.65 * w.lamp; const day = w.light; // 비 오는 낮에도 스탠드는 약하게 켜 둔다
    this.shade.uniforms.uOn.value = lamp; this.bulb.color.setRGB(1, 0.75, 0.45).multiplyScalar(26 * lamp); this.spot.intensity = 2.3 * lamp; this.fill.intensity = 0.3 * lamp;
    this.day.color.copy(w.horizon).multiplyScalar(4.2).add(new THREE.Color(0.62, 0.72, 1).multiplyScalar(flash * 5.5)); this.day.intensity = 1;
    this.sky.color.copy(w.horizon).multiplyScalar(1.6).addScalar(flash * 0.4); this.sky.groundColor.setRGB(0.5, 0.36, 0.25).multiplyScalar(0.05 + day * 0.35); this.sky.intensity = 1;
    this.steam.uniforms.uTime.value = w.time; this.steam.uniforms.uLight.value.setRGB(0.34 * lamp + day * 0.55 + flash * 0.8, 0.25 * lamp + day * 0.57 + flash * 0.9, 0.19 * lamp + day * 0.6 + flash * 1.05);
  }

  dispose() { this.textures.forEach((t) => t.dispose()); this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); o.shadow?.map?.dispose(); }); }
}
