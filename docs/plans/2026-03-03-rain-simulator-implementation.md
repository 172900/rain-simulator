# Rain Simulator Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a high-performance web-based rain simulator with GPU-accelerated rendering, custom shaders, procedural audio, and real-time UI controls.

**Architecture:** Vite project with Three.js InstancedMesh for up to 50k raindrops rendered via custom GLSL shaders. Separate InstancedMesh for ground ripples. Web Audio API generates procedural rain sound. Tweakpane provides real-time parameter control. All systems read from a shared params object updated by UI.

**Tech Stack:** Vite, Three.js, GLSL, Web Audio API, Tweakpane

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `vite.config.js`
- Create: `index.html`
- Create: `src/main.js` (minimal placeholder)

**Step 1: Initialize project and install dependencies**

```bash
cd /Users/jeonjaeung/Documents/rain-simulator
npm init -y
npm install three tweakpane
npm install -D vite vite-plugin-glsl
```

Note: `vite-plugin-glsl` enables importing `.glsl` files directly in JS.

**Step 2: Create vite.config.js**

```js
// vite.config.js
import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
  plugins: [glsl()],
});
```

**Step 3: Create index.html**

```html
<!-- index.html -->
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Rain Simulator</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #000; }
    canvas { display: block; }
  </style>
</head>
<body>
  <script type="module" src="/src/main.js"></script>
</body>
</html>
```

**Step 4: Create minimal src/main.js**

```js
// src/main.js
import * as THREE from 'three';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 8, 15);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

function animate() {
  requestAnimationFrame(animate);
  renderer.render(scene, camera);
}
animate();
```

**Step 5: Verify dev server works**

Run: `npx vite`
Expected: Browser opens with black screen, no errors in console.

**Step 6: Commit**

```bash
git add package.json package-lock.json vite.config.js index.html src/main.js
git commit -m "feat: scaffold Vite + Three.js project"
```

---

### Task 2: Environment Setup (Ground, Fog, Lighting)

**Files:**
- Create: `src/environment/SceneSetup.js`
- Modify: `src/main.js`

**Step 1: Create SceneSetup.js**

```js
// src/environment/SceneSetup.js
import * as THREE from 'three';

export function setupEnvironment(scene) {
  // Ground plane
  const groundGeo = new THREE.PlaneGeometry(100, 100);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.3,
    metalness: 0.6,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  ground.receiveShadow = true;
  scene.add(ground);

  // Fog
  scene.fog = new THREE.FogExp2(0x0a0a1a, 0.015);
  scene.background = new THREE.Color(0x0a0a1a);

  // Ambient light
  const ambient = new THREE.AmbientLight(0x334466, 0.6);
  scene.add(ambient);

  // Directional light (moonlight)
  const dirLight = new THREE.DirectionalLight(0x6688cc, 0.8);
  dirLight.position.set(-5, 15, 5);
  scene.add(dirLight);

  return { ground, fog: scene.fog };
}
```

**Step 2: Update main.js to use SceneSetup**

Replace the minimal main.js with:

```js
// src/main.js
import * as THREE from 'three';
import { setupEnvironment } from './environment/SceneSetup.js';

// Shared params (UI will mutate this)
export const params = {
  rainDensity: 0.5,
  windIntensity: 0.2,
  rainSpeed: 1.0,
};

// Scene
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 8, 15);
camera.lookAt(0, 0, 0);

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

// Environment
const env = setupEnvironment(scene);

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

// Clock
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  const elapsed = clock.getElapsedTime();
  renderer.render(scene, camera);
}
animate();
```

**Step 3: Verify environment renders**

Run: `npx vite`
Expected: Dark ground plane with subtle lighting, blue-ish fog background. No errors.

**Step 4: Commit**

```bash
git add src/environment/SceneSetup.js src/main.js
git commit -m "feat: add environment with ground, fog, and lighting"
```

---

### Task 3: Rain System (InstancedMesh + Custom Shaders)

**Files:**
- Create: `src/rain/rain.vert.glsl`
- Create: `src/rain/rain.frag.glsl`
- Create: `src/rain/RainSystem.js`
- Modify: `src/main.js`

**Step 1: Create vertex shader**

```glsl
// src/rain/rain.vert.glsl
uniform float uTime;
uniform float uSpeed;
uniform float uWindIntensity;
uniform vec2 uWindDirection;

attribute vec3 aOffset;     // per-instance initial position
attribute float aSpeed;     // per-instance speed multiplier
attribute float aPhase;     // per-instance animation phase offset

varying float vAlpha;
varying float vDistFromCenter;

void main() {
  // Animate fall position
  float fallCycle = mod(uTime * uSpeed * aSpeed + aPhase, 1.0);
  float fallHeight = 25.0;
  float y = aOffset.y + fallHeight * (1.0 - fallCycle);

  // Wind displacement
  float windOffsetX = uWindIntensity * uWindDirection.x * fallCycle * 8.0;
  float windOffsetZ = uWindIntensity * uWindDirection.y * fallCycle * 8.0;

  vec3 instancePos = vec3(
    aOffset.x + windOffsetX,
    y,
    aOffset.z + windOffsetZ
  );

  // Billboard: keep quad facing camera but tilt with wind
  vec3 pos = position;

  // Stretch quad vertically based on speed (motion blur effect)
  float stretchFactor = 1.0 + uSpeed * aSpeed * 0.5;
  pos.y *= stretchFactor;

  // Tilt with wind
  float tiltAngle = uWindIntensity * 0.5;
  float cosA = cos(tiltAngle);
  float sinA = sin(tiltAngle);
  vec3 tiltedPos = vec3(
    pos.x * cosA - pos.y * sinA,
    pos.x * sinA + pos.y * cosA,
    pos.z
  );

  // Billboard rotation (face camera)
  vec4 mvPosition = modelViewMatrix * vec4(instancePos, 1.0);
  mvPosition.xyz += tiltedPos;

  gl_Position = projectionMatrix * mvPosition;

  // Alpha based on vertical position in quad and distance
  vDistFromCenter = abs(position.y) / (0.25 * stretchFactor);
  float dist = length(mvPosition.xyz);
  vAlpha = smoothstep(100.0, 5.0, dist) * (1.0 - fallCycle * 0.3);
}
```

**Step 2: Create fragment shader**

```glsl
// src/rain/rain.frag.glsl
varying float vAlpha;
varying float vDistFromCenter;

void main() {
  // Vertical gradient: bright in center, transparent at edges
  float edgeFade = 1.0 - smoothstep(0.0, 1.0, vDistFromCenter);

  // Horizontal fade (thin line effect)
  float alpha = edgeFade * vAlpha * 0.35;

  // Rain color: slightly blue-white
  vec3 color = vec3(0.7, 0.8, 1.0);

  gl_FragColor = vec4(color, alpha);
}
```

**Step 3: Create RainSystem.js**

```js
// src/rain/RainSystem.js
import * as THREE from 'three';
import rainVertexShader from './rain.vert.glsl';
import rainFragmentShader from './rain.frag.glsl';

const MAX_DROPS = 50000;
const SPREAD_X = 40;
const SPREAD_Z = 40;
const BASE_Y = 0;

export class RainSystem {
  constructor(scene) {
    // Elongated quad geometry
    const geometry = new THREE.PlaneGeometry(0.02, 0.5);

    // Per-instance attributes
    const offsets = new Float32Array(MAX_DROPS * 3);
    const speeds = new Float32Array(MAX_DROPS);
    const phases = new Float32Array(MAX_DROPS);

    for (let i = 0; i < MAX_DROPS; i++) {
      offsets[i * 3 + 0] = (Math.random() - 0.5) * SPREAD_X;
      offsets[i * 3 + 1] = BASE_Y;
      offsets[i * 3 + 2] = (Math.random() - 0.5) * SPREAD_Z;
      speeds[i] = 0.5 + Math.random() * 1.0;
      phases[i] = Math.random();
    }

    geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    geometry.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
    geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

    // Shader material
    this.uniforms = {
      uTime: { value: 0 },
      uSpeed: { value: 1.0 },
      uWindIntensity: { value: 0.2 },
      uWindDirection: { value: new THREE.Vector2(1.0, 0.3) },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: rainVertexShader,
      fragmentShader: rainFragmentShader,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // InstancedMesh
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_DROPS);
    this.mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    // Set identity matrix for all instances (positions handled in shader)
    const dummy = new THREE.Object3D();
    for (let i = 0; i < MAX_DROPS; i++) {
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;

    // Start with half density
    this.mesh.count = Math.floor(MAX_DROPS * 0.5);
    this.mesh.frustumCulled = false;

    scene.add(this.mesh);
  }

  update(elapsed, params) {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uSpeed.value = params.rainSpeed;
    this.uniforms.uWindIntensity.value = params.windIntensity;
    this.mesh.count = Math.floor(MAX_DROPS * params.rainDensity);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
```

**Step 4: Integrate into main.js**

Add to `src/main.js` after environment setup:

```js
import { RainSystem } from './rain/RainSystem.js';

// ... after setupEnvironment(scene)
const rainSystem = new RainSystem(scene);

// ... inside animate():
rainSystem.update(elapsed, params);
```

**Step 5: Verify rain renders**

Run: `npx vite`
Expected: Thousands of thin, elongated streaks falling from sky. Slightly blue-white, additive blended, fading with distance.

**Step 6: Commit**

```bash
git add src/rain/
git commit -m "feat: add GPU-accelerated rain system with custom shaders"
```

---

### Task 4: Tweakpane Control Panel

**Files:**
- Create: `src/ui/ControlPanel.js`
- Modify: `src/main.js`

**Step 1: Create ControlPanel.js**

```js
// src/ui/ControlPanel.js
import { Pane } from 'tweakpane';

export function createControlPanel(params) {
  const pane = new Pane({ title: 'Rain Controls' });

  pane.addBinding(params, 'rainDensity', {
    label: 'Rain Density',
    min: 0,
    max: 1,
    step: 0.01,
  });

  pane.addBinding(params, 'windIntensity', {
    label: 'Wind Intensity',
    min: 0,
    max: 1,
    step: 0.01,
  });

  pane.addBinding(params, 'rainSpeed', {
    label: 'Rain Speed',
    min: 0.5,
    max: 3.0,
    step: 0.1,
  });

  return pane;
}
```

**Step 2: Integrate into main.js**

Add to `src/main.js`:

```js
import { createControlPanel } from './ui/ControlPanel.js';

// ... after params declaration
const pane = createControlPanel(params);
```

**Step 3: Verify UI controls work**

Run: `npx vite`
Expected: Tweakpane panel in top-right corner with three sliders. Adjusting "Rain Density" changes number of visible drops. "Wind Intensity" shifts drop angles. "Rain Speed" changes fall speed.

**Step 4: Commit**

```bash
git add src/ui/ControlPanel.js src/main.js
git commit -m "feat: add Tweakpane control panel for rain parameters"
```

---

### Task 5: Ripple System

**Files:**
- Create: `src/ripple/ripple.vert.glsl`
- Create: `src/ripple/ripple.frag.glsl`
- Create: `src/ripple/RippleSystem.js`
- Modify: `src/main.js`

**Step 1: Create ripple vertex shader**

```glsl
// src/ripple/ripple.vert.glsl
attribute vec3 aRipplePos;    // per-instance position on ground
attribute float aStartTime;   // per-instance birth time
attribute float aActive;      // 1.0 = active, 0.0 = inactive

uniform float uTime;
uniform float uRippleDuration;

varying float vLifeProgress;
varying vec2 vUv;

void main() {
  vUv = uv;

  float age = uTime - aStartTime;
  vLifeProgress = clamp(age / uRippleDuration, 0.0, 1.0);

  // Scale ring outward over lifetime
  float scale = mix(0.1, 2.0, vLifeProgress) * aActive;

  vec3 pos = position * scale;
  pos += aRipplePos;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
```

**Step 2: Create ripple fragment shader**

```glsl
// src/ripple/ripple.frag.glsl
varying float vLifeProgress;
varying vec2 vUv;

void main() {
  // Ring shape: fade center, show ring at edge
  float dist = length(vUv - 0.5) * 2.0;
  float ring = smoothstep(0.6, 0.8, dist) * smoothstep(1.0, 0.85, dist);

  // Fade out over lifetime
  float alpha = ring * (1.0 - vLifeProgress) * 0.6;

  vec3 color = vec3(0.5, 0.6, 0.8);
  gl_FragColor = vec4(color, alpha);
}
```

**Step 3: Create RippleSystem.js**

```js
// src/ripple/RippleSystem.js
import * as THREE from 'three';
import rippleVertexShader from './ripple.vert.glsl';
import rippleFragmentShader from './ripple.frag.glsl';

const MAX_RIPPLES = 500;
const RIPPLE_DURATION = 1.5;
const SPREAD_X = 40;
const SPREAD_Z = 40;

export class RippleSystem {
  constructor(scene) {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);

    // Per-instance attributes
    this.positions = new Float32Array(MAX_RIPPLES * 3);
    this.startTimes = new Float32Array(MAX_RIPPLES);
    this.actives = new Float32Array(MAX_RIPPLES);

    // Initialize all as inactive
    for (let i = 0; i < MAX_RIPPLES; i++) {
      this.positions[i * 3 + 1] = 0.01; // just above ground
      this.startTimes[i] = -999;
      this.actives[i] = 0;
    }

    this.posAttr = new THREE.InstancedBufferAttribute(this.positions, 3);
    this.startTimeAttr = new THREE.InstancedBufferAttribute(this.startTimes, 1);
    this.activeAttr = new THREE.InstancedBufferAttribute(this.actives, 1);

    geometry.setAttribute('aRipplePos', this.posAttr);
    geometry.setAttribute('aStartTime', this.startTimeAttr);
    geometry.setAttribute('aActive', this.activeAttr);

    this.uniforms = {
      uTime: { value: 0 },
      uRippleDuration: { value: RIPPLE_DURATION },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: rippleVertexShader,
      fragmentShader: rippleFragmentShader,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_RIPPLES);
    this.mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < MAX_RIPPLES; i++) {
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.frustumCulled = false;

    scene.add(this.mesh);

    this.nextIndex = 0;
    this.spawnAccumulator = 0;
  }

  update(elapsed, delta, params) {
    this.uniforms.uTime.value = elapsed;

    // Spawn rate: proportional to rain density
    const spawnsPerSecond = params.rainDensity * 80;
    this.spawnAccumulator += spawnsPerSecond * delta;

    while (this.spawnAccumulator >= 1) {
      this.spawnRipple(elapsed);
      this.spawnAccumulator -= 1;
    }

    // Deactivate expired ripples
    for (let i = 0; i < MAX_RIPPLES; i++) {
      if (this.actives[i] === 1 && elapsed - this.startTimes[i] > RIPPLE_DURATION) {
        this.actives[i] = 0;
        this.activeAttr.needsUpdate = true;
      }
    }
  }

  spawnRipple(time) {
    const i = this.nextIndex;
    this.positions[i * 3 + 0] = (Math.random() - 0.5) * SPREAD_X;
    this.positions[i * 3 + 1] = 0.01;
    this.positions[i * 3 + 2] = (Math.random() - 0.5) * SPREAD_Z;
    this.startTimes[i] = time;
    this.actives[i] = 1;

    this.posAttr.needsUpdate = true;
    this.startTimeAttr.needsUpdate = true;
    this.activeAttr.needsUpdate = true;

    this.nextIndex = (this.nextIndex + 1) % MAX_RIPPLES;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
```

**Step 4: Integrate into main.js**

Add:

```js
import { RippleSystem } from './ripple/RippleSystem.js';

// ... after rain system
const rippleSystem = new RippleSystem(scene);

// ... inside animate():
rippleSystem.update(elapsed, delta, params);
```

**Step 5: Verify ripples appear on ground**

Run: `npx vite`
Expected: Circular expanding ripples on the ground plane. More ripples when density is high. Ripples fade out after ~1.5s.

**Step 6: Commit**

```bash
git add src/ripple/
git commit -m "feat: add ground ripple system with instance pooling"
```

---

### Task 6: Procedural Rain Audio

**Files:**
- Create: `src/audio/RainAudio.js`
- Modify: `src/main.js`

**Step 1: Create RainAudio.js**

```js
// src/audio/RainAudio.js
export class RainAudio {
  constructor() {
    this.ctx = null;
    this.started = false;
  }

  async start() {
    if (this.started) return;

    this.ctx = new AudioContext();

    // White noise buffer
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Noise source (looping)
    this.noise = this.ctx.createBufferSource();
    this.noise.buffer = buffer;
    this.noise.loop = true;

    // Low-pass filter
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 4000;
    this.filter.Q.value = 0.5;

    // Gain
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0.3;

    // Connect
    this.noise.connect(this.filter);
    this.filter.connect(this.gain);
    this.gain.connect(this.ctx.destination);

    this.noise.start();
    this.started = true;
  }

  update(params) {
    if (!this.started) return;

    const density = params.rainDensity;

    // Filter: light rain = high cutoff (soft), storm = lower cutoff (rumble)
    const cutoff = 800 + (1 - density) * 6000;
    this.filter.frequency.linearRampToValueAtTime(cutoff, this.ctx.currentTime + 0.1);

    // Volume: scale with density
    const volume = 0.1 + density * 0.5;
    this.gain.gain.linearRampToValueAtTime(volume, this.ctx.currentTime + 0.1);
  }

  dispose() {
    if (this.ctx) {
      this.noise.stop();
      this.ctx.close();
    }
  }
}
```

**Step 2: Integrate into main.js**

Add audio init on first user interaction (browser autoplay policy):

```js
import { RainAudio } from './audio/RainAudio.js';

const rainAudio = new RainAudio();

// Start audio on first click (autoplay policy)
document.addEventListener('click', () => rainAudio.start(), { once: true });

// ... inside animate():
rainAudio.update(params);
```

**Step 3: Verify audio works**

Run: `npx vite`
Expected: Click anywhere to start audio. White noise sound plays, changes character when adjusting Rain Density slider. Light rain = soft hiss, heavy rain = louder rumble.

**Step 4: Commit**

```bash
git add src/audio/RainAudio.js src/main.js
git commit -m "feat: add procedural rain audio with density-linked filtering"
```

---

### Task 7: Storm Mode (Fog + Screen Shake)

**Files:**
- Create: `src/utils/ScreenShake.js`
- Modify: `src/environment/SceneSetup.js`
- Modify: `src/main.js`

**Step 1: Create ScreenShake.js**

```js
// src/utils/ScreenShake.js
export class ScreenShake {
  constructor(camera, basePosition) {
    this.camera = camera;
    this.basePosition = basePosition.clone();
  }

  update(elapsed, intensity) {
    // intensity 0-1, maps to shake amplitude
    if (intensity <= 0) {
      this.camera.position.copy(this.basePosition);
      return;
    }

    const amp = intensity * 0.08;
    const freq = 8.0;
    const shakeX = Math.sin(elapsed * freq * 1.1) * amp;
    const shakeY = Math.sin(elapsed * freq * 1.7) * amp * 0.5;

    this.camera.position.set(
      this.basePosition.x + shakeX,
      this.basePosition.y + shakeY,
      this.basePosition.z
    );
  }
}
```

**Step 2: Integrate storm logic into main.js**

Add:

```js
import { ScreenShake } from './utils/ScreenShake.js';

// ... after camera setup
const screenShake = new ScreenShake(camera, camera.position);

// ... inside animate():
// Storm mode: density > 0.8
const stormIntensity = Math.max(0, (params.rainDensity - 0.8) / 0.2);

// Fog density scales with rain
env.fog.density = 0.015 + params.rainDensity * 0.03 + stormIntensity * 0.02;

// Screen shake in storm
screenShake.update(elapsed, stormIntensity);
```

**Step 3: Verify storm mode**

Run: `npx vite`
Expected: Set Rain Density above 0.8 via slider. Fog thickens visibly. Camera shakes subtly. Effect smoothly ramps with density.

**Step 4: Commit**

```bash
git add src/utils/ScreenShake.js src/main.js
git commit -m "feat: add storm mode with dynamic fog and screen shake"
```

---

### Task 8: Final Integration & Polish

**Files:**
- Modify: `src/main.js` (final assembly)

**Step 1: Assemble final main.js**

Ensure the final `src/main.js` imports and connects all systems correctly:

```js
// src/main.js
import * as THREE from 'three';
import { setupEnvironment } from './environment/SceneSetup.js';
import { RainSystem } from './rain/RainSystem.js';
import { RippleSystem } from './ripple/RippleSystem.js';
import { RainAudio } from './audio/RainAudio.js';
import { createControlPanel } from './ui/ControlPanel.js';
import { ScreenShake } from './utils/ScreenShake.js';

// Shared params
const params = {
  rainDensity: 0.5,
  windIntensity: 0.2,
  rainSpeed: 1.0,
};

// Scene
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 8, 15);
camera.lookAt(0, 0, 0);

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

// Systems
const env = setupEnvironment(scene);
const rainSystem = new RainSystem(scene);
const rippleSystem = new RippleSystem(scene);
const rainAudio = new RainAudio();
const screenShake = new ScreenShake(camera, camera.position);

// UI
createControlPanel(params);

// Audio start on first interaction
document.addEventListener('click', () => rainAudio.start(), { once: true });

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

// Animation loop
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = clock.getDelta();
  const elapsed = clock.getElapsedTime();

  // Update all systems
  rainSystem.update(elapsed, params);
  rippleSystem.update(elapsed, delta, params);
  rainAudio.update(params);

  // Storm mode
  const stormIntensity = Math.max(0, (params.rainDensity - 0.8) / 0.2);
  env.fog.density = 0.015 + params.rainDensity * 0.03 + stormIntensity * 0.02;
  screenShake.update(elapsed, stormIntensity);

  renderer.render(scene, camera);
}

animate();
```

**Step 2: Full end-to-end verification**

Run: `npx vite`

Verify all features:
1. Rain drops fall with motion blur effect
2. Tweakpane panel controls all three parameters in real-time
3. Wind tilts and displaces raindrops
4. Ripples appear on ground, frequency scales with density
5. Click to start audio, sound changes with density
6. Density > 0.8 triggers fog thickening + camera shake
7. Window resize works correctly

**Step 3: Final commit**

```bash
git add -A
git commit -m "feat: integrate all rain simulator systems"
```
