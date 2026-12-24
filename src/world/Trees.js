// 나무와 덤불 그림. 켤 때 캔버스에 한 번만 그린다(사진 파일 없음).
// 줄기에서 가지가 갈라지며 자라고 잎은 잔가지 끝에만 달린다. 그래서 윤곽이 들쭉날쭉하고 사이로 하늘이 보인다.
import * as THREE from 'three';
import { rng } from './random.js';

const S = 1024; const UP = Math.PI / 2; const wrap = (a) => Math.max(0, Math.min(1, a));
// 나무 네 그루. 높이 1 안에서: fork 첫 가지 높이, lead 줄기가 뻗는 높이, limbs 굵은 가지 수, spread 가지가 눕는 정도(0 위로 ~ 1 옆으로), reach(h) 그 높이에서 가지 길이, droop 끝이 처지는 정도, leaf 잎 달린 끝마다 잎 수, gap 잎이 빠진 가지 몫
const KINDS = [
  { fork: 0.20, lead: 0.50, limbs: 13, spread: 0.44, reach: (h) => 0.35 - 0.12 * h, droop: 0.10, leaf: 74, gap: 0.05, lean: 0.03, thick: 21 }, // 느티나무: 낮게 갈라져 부채처럼 퍼진다
  { fork: 0.24, lead: 0.72, limbs: 21, spread: 0.60, reach: (h) => 0.25 * Math.sin(Math.PI * (0.25 + 0.62 * h)) + 0.03, droop: 0.06, leaf: 66, gap: 0.06, lean: -0.02, thick: 17 }, // 키 큰 참나무
  { fork: 0.27, lead: 0.62, limbs: 13, spread: 0.50, reach: (h) => 0.31 - 0.10 * h, droop: 0.12, leaf: 62, gap: 0.16, lean: 0.07, thick: 18 }, // 한쪽이 성기고 기운 나무
  { fork: 0.14, lead: 0.95, limbs: 58, spread: 0.84, reach: (h) => 0.20 * (1 - h) ** 0.75 + 0.016, droop: 0.10, leaf: 40, gap: 0.04, lean: 0, thick: 17 }, // 메타세쿼이아: 곧고 뾰족하다
];
const shade = (x, b) => { const v = Math.round(wrap(b) * 255); x.fillStyle = x.strokeStyle = `rgb(${v},${v},${v})`; };

function grow(k, r) { // 가지 토막과 잎 달린 자리를 모은다. 단위는 나무 높이, z 는 보는 이 쪽이 +
  const limbs = []; const tips = []; const phase = r() * 6.283;
  const branch = (p, yaw, pitch, len, w, depth, from = null) => { // 조금씩 휘며 뻗고, 끝과 중간에서 다시 갈라진다
    const steps = 4; let q = p; const at = []; for (let i = 0; i < steps; i++) {
      pitch += (depth ? (0.12 - k.droop * 1.6) : 0.10) * (r() * 0.9 + 0.1) + (r() - 0.5) * 0.30; yaw += (r() - 0.5) * 0.45; const l = len / steps; const c = Math.cos(pitch) * l;
      const n = { x: q.x + Math.cos(yaw) * c, y: q.y + Math.sin(pitch) * l, z: q.z + Math.sin(yaw) * c }; const a = w * (1 - 0.62 * (i / steps)); limbs.push(from = { a: q, b: n, w0: a, w1: w * (1 - 0.62 * ((i + 1) / steps)), from }); q = n; at.push([n, a, pitch, yaw, from]);
    }
    if (depth >= 3 || len < 0.028) { if (r() > k.gap) tips.push({ ...q, r: 0.020 + 0.016 * r(), from }); return; }
    if (r() > k.gap) for (const i of depth > 1 ? [1, 2] : [3]) tips.push({ ...at[i][0], r: 0.018 + 0.014 * r(), from: at[i][4] });
    const kids = depth > 1 ? 3 : 4; for (let i = 0; i < kids; i++) { const [n, a, t, y, f] = at[Math.min(steps - 1, 1 + Math.floor((i / kids) * steps))]; const side = (i % 2 ? 1 : -1) * (0.45 + 0.55 * r()); branch(n, y + side * 1.15, t * 0.6 + (r() - 0.35) * 0.7, len * (0.44 + 0.24 * r()), a * 0.62, depth + 1, f); }
    branch(q, yaw + (r() - 0.5) * 0.5, pitch, len * 0.55, w * 0.38, depth + 1, from);
  };
  const trunk = (h) => ({ x: k.lean * h * h + 0.008 * Math.sin(h * 9 + phase), y: h, z: 0 }); const N = 16;
  for (let i = 0; i < N; i++) { const a = (i / N) * k.lead; const b = ((i + 1) / N) * k.lead; const w = (h) => (k.thick / S) * (1 - 0.86 * (h / k.lead) ** 1.1); limbs.push({ a: trunk(a), b: trunk(b), w0: w(a), w1: w(b), trunk: true }); }
  for (let i = 0; i < k.limbs; i++) { const h = (i + 0.4 * r()) / k.limbs; const y = k.fork + (k.lead - k.fork) * h; branch(trunk(y), i * 2.4 + phase + (r() - 0.5) * 0.7, UP * (1 - k.spread) * (0.65 + 0.7 * h) + (r() - 0.5) * 0.25, k.reach(h) * (0.80 + 0.32 * r()), (k.thick / S) * 0.42 * (1 - 0.5 * h), k.limbs > 30 ? 2 : 1); }
  if (k.limbs <= 30) for (let i = 0; i < 4; i++) branch(trunk(k.lead), i * 1.7 + phase, 0.6 + 0.6 * r(), Math.max(0.15, k.reach(1) * 0.7), (k.thick / S) * 0.2, 2);
  for (let i = tips.length - 1; i >= 0; i--) { const t = tips[i]; if (tips.reduce((n, o) => n + (Math.hypot(o.x - t.x, o.y - t.y) < 0.11 ? 1 : 0), 0) < 15) tips.splice(i, 1); } // 혼자 삐져나온 잎 뭉치는 떠 보인다
  for (const t of tips) for (let o = t.from; o && !o.alive; o = o.from) o.alive = true; // 잎이 하나도 안 남은 가지도 함께 뺀다
  const wide = Math.max(...tips.map((t) => Math.abs(t.x) + t.r * 1.6)); const high = Math.max(...tips.map((t) => t.y + t.r)); const kx = Math.min(1, 0.485 / wide); const ky = 0.975 / high; const fit = (p) => ({ ...p, x: p.x * kx, y: p.y * ky }); // 그림 칸에 꼭 맞춘다
  limbs.forEach((o) => { o.a = fit(o.a); o.b = fit(o.b); }); tips.forEach((t, i) => { tips[i] = fit(t); });
  for (const t of tips) t.sun = Math.exp(-0.075 * tips.reduce((n, o) => n + (o.y > t.y + 0.012 && (o.x - t.x) ** 2 + (o.z - t.z) ** 2 < 0.0052 ? 1 : 0), 0)); // 위에 가린 잎이 적을수록 밝다
  return { limbs: limbs.filter((o) => o.trunk || o.alive), tips };
}

function paint(x, k, r) { // 뒤에서 앞으로. 빨강: 밝기, 알파: 모양
  const { limbs, tips } = grow(k, r); const X = (p) => S / 2 + p.x * S; const Y = (p) => S - p.y * S; x.lineCap = 'round';
  const list = [...limbs.map((o) => ({ z: (o.a.z + o.b.z) / 2, limb: o })), ...tips.map((o) => ({ z: o.z + 0.012, tip: o }))].sort((a, b) => a.z - b.z);
  for (const { z, limb, tip } of list) {
    const front = wrap(0.5 + z * 2.4);
    if (limb) { shade(x, 0.10 + 0.07 * front); x.lineWidth = Math.max(1.1, (limb.w0 + limb.w1) * S); x.beginPath(); x.moveTo(X(limb.a), Y(limb.a)); x.lineTo(X(limb.b), Y(limb.b)); x.stroke(); if (limb.trunk) { shade(x, 0.21); x.lineWidth = Math.max(1, limb.w0 * S * 0.5); x.beginPath(); x.moveTo(X(limb.a) - limb.w0 * S * 0.55, Y(limb.a)); x.lineTo(X(limb.b) - limb.w1 * S * 0.55, Y(limb.b)); x.stroke(); } continue; }
    const cx = X(tip); const cy = Y(tip); const R = tip.r * S; for (let i = 0; i < k.leaf; i++) { // 잎은 옆으로 퍼진 얇은 층을 이루고 끝이 젖어 처진다
      const a = r() * 6.283; const q = Math.sqrt(r()) * (r() < 0.2 ? 1.5 : 1); const u = Math.cos(a) * q; const v = Math.sin(a) * q; const lx = cx + u * R * 1.35; const ly = cy + v * R * 0.62 + u * u * R * 0.42;
      shade(x, (0.10 + 0.62 * tip.sun) * (0.62 + 0.38 * front) * (0.86 - 0.36 * v) + (r() - 0.5) * 0.10 + 0.02); const s = 1.7 + r() * 2.2; x.beginPath(); x.ellipse(lx, ly, s * 1.55, s * 0.72, u * 0.9 + (r() - 0.5) * 1.9, 0, 6.283); x.fill();
    }
  }
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 40; i++) { const px = S / 2 - 40 + r() * 80; const h = 5 + r() * 13; x.beginPath(); x.moveTo(px - 2.5, S); x.lineTo(px + (r() - 0.5) * 5, S - h); x.lineTo(px + 2.5, S); x.fill(); } // 밑동을 풀잎이 가린다
}

// willReadFrequently: 그래픽 카드로 그리면 돌릴 때마다 화소가 1씩 달라져 고정 화면을 견줄 수 없다
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
const texture = (x, n) => { const t = new THREE.CanvasTexture(x.canvas); t.anisotropy = n; return t; };

export function treeSheet() {
  const x = sheet(S * KINDS.length, S); KINDS.forEach((k, n) => { x.save(); x.translate(n * S, 0); x.beginPath(); x.rect(8, 0, S - 16, S); x.clip(); paint(x, k, rng(31 + n * 7)); x.restore(); }); return texture(x, 8);
}

export function tuftSheet() { // 풀 포기 네 가지
  const W = 256; const H = 128; const x = sheet(W * 4, H); const r = rng(5); x.lineCap = 'round'; for (let n = 0; n < 4; n++) {
    x.save(); x.translate(n * W, 0); x.beginPath(); x.rect(4, 0, W - 8, H); x.clip(); for (let i = 0; i < 120; i++) { const u = (r() + r() + r()) / 1.5 - 1; const px = W / 2 + u * W * 0.44; const h = H * (0.25 + 0.68 * r()) * (1 - 0.55 * u * u); const lean = (r() - 0.5) * 46 + u * 22; const z = i / 120; for (let j = 0; j < 5; j++) { const a = j / 5; const b = (j + 1) / 5; shade(x, 0.20 + 0.34 * z * (0.35 + b) + 0.10 * r()); x.lineWidth = 2.9 * (1 - b * 0.75); x.beginPath(); x.moveTo(px + lean * a * a, H - h * a); x.lineTo(px + lean * b * b, H - h * b); x.stroke(); } }
    x.restore(); }
  return texture(x, 4);
}

export function shrubSheet() { // 덤불 네 무더기. 밑은 풀에 섞이게 들쭉날쭉하다
  const W = 512; const H = 256; const x = sheet(W * 4, H); const r = rng(77); for (let n = 0; n < 4; n++) {
    x.save(); x.translate(n * W, 0); x.beginPath(); x.rect(6, 0, W - 12, H); x.clip(); const lumps = Array.from({ length: 34 }, (_, i) => { const u = (r() - 0.5) * 2; const top = (0.86 - 0.3 * r()) * Math.sqrt(Math.max(0.03, 1 - Math.abs(u) ** 2.4)) * (0.72 + 0.28 * Math.sin(u * 5 + n * 2)); return { x: W / 2 + u * W * 0.40, y: H - H * top * (i % 2 ? 0.45 + 0.55 * r() : 0.12 + 0.3 * r()), r: 22 + 26 * r(), z: i / 34 }; });
    for (const g of lumps) for (let i = 0; i < 260; i++) { const a = r() * 6.283; const q = Math.sqrt(r()) * (r() < 0.15 ? 1.5 : 1); const lx = g.x + Math.cos(a) * q * g.r * 1.3; const ly = g.y + Math.sin(a) * q * g.r * 0.8; if (ly > H - 3 - 12 * r()) continue; shade(x, (0.12 + 0.34 * g.z) * (1 - 0.55 * Math.sin(a) * q) * (1.15 - 0.75 * (ly / H)) + (r() - 0.5) * 0.08); const s = 1.4 + r() * 2; x.beginPath(); x.ellipse(lx, ly, s * 1.6, s * 0.8, (r() - 0.5) * 2.4, 0, 6.283); x.fill(); }
    for (let i = 0; i < 90; i++) { const px = W * (0.08 + 0.84 * r()); const h = 8 + r() * 30; shade(x, 0.16 + 0.2 * r()); x.lineWidth = 1.6; x.beginPath(); x.moveTo(px, H); x.quadraticCurveTo(px, H - h * 0.6, px + (r() - 0.5) * 16, H - h); x.stroke(); } // 밑의 긴 풀
    x.restore(); }
  return texture(x, 4);
}
