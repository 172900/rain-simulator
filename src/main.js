import * as THREE from 'three';
import { setupEnvironment } from './environment/SceneSetup.js';
import { RainSystem } from './rain/RainSystem.js';
import { RippleSystem } from './ripple/RippleSystem.js';
import { RainAudio } from './audio/RainAudio.js';
import { createControlPanel, PRESETS, DEFAULT_PRESET } from './ui/ControlPanel.js';
import { ScreenShake } from './utils/ScreenShake.js';
import { WindowScene } from './scenes/WindowScene.js';
import { LightningSystem } from './lightning/LightningSystem.js';

// Shared params
const params = {
  rainDensity: 0.5,
  windIntensity: 0.2,
  rainSpeed: 1.0,
  timeOfDay: new Date().getHours() + new Date().getMinutes() / 60,
  dropVolume: 0.5,
  thunderIntensity: PRESETS[DEFAULT_PRESET].thunderIntensity,
  autoTime: true,
  sceneMode: 'outdoor',
};

// Scene
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);

// Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

// Audio
const rainAudio = new RainAudio();
document.addEventListener('click', () => rainAudio.start(), { once: true });

// Lightning
const lightningSystem = new LightningSystem();
const FLASH_COLOR = new THREE.Color(0x667799);

// --- Scene management ---
let currentMode = null;
let env = null;
let rainSystem = null;
let rippleSystem = null;
let screenShake = null;
let windowScene = null;

function clearScene() {
  // Remove all objects from scene
  while (scene.children.length > 0) {
    const obj = scene.children[0];
    scene.remove(obj);
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      if (obj.material.dispose) obj.material.dispose();
    }
  }
  scene.fog = null;
  scene.background = null;

  if (rainSystem) { rainSystem.dispose(); rainSystem = null; }
  if (rippleSystem) { rippleSystem.dispose(); rippleSystem = null; }
  if (windowScene) { windowScene.dispose(); windowScene = null; }
  env = null;
  screenShake = null;
}

function setupOutdoor() {
  camera.position.set(0, 8, 15);
  camera.lookAt(0, 0, 0);

  env = setupEnvironment(scene);
  rainSystem = new RainSystem(scene);
  rippleSystem = new RippleSystem(scene);
  screenShake = new ScreenShake(camera);
}

function setupWindow() {
  windowScene = new WindowScene(scene, camera);
}

function switchScene(mode) {
  if (mode === currentMode) return;
  clearScene();
  currentMode = mode;

  if (mode === 'outdoor') {
    setupOutdoor();
  } else if (mode === 'window') {
    setupWindow();
  }
}

// Initial scene
switchScene('outdoor');

// UI
createControlPanel(params, switchScene);

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

// Animation loop
const MAX_DELTA = 0.1; // 탭을 숨겼다 돌아와도 한 번에 이만큼만 흐른다
const timer = new THREE.Timer();
timer.connect(document);
let elapsed = 0;

function animate(timestamp) {
  requestAnimationFrame(animate);

  timer.update(timestamp);
  const delta = Math.min(timer.getDelta(), MAX_DELTA);
  elapsed += delta;

  // Check scene mode change
  if (params.sceneMode !== currentMode) {
    switchScene(params.sceneMode);
  }

  // Auto time sync
  if (params.autoTime) {
    const now = new Date();
    params.timeOfDay = now.getHours() + now.getMinutes() / 60;
  }

  // Lightning system update (scene-independent)
  lightningSystem.update(elapsed, params);
  const flash = lightningSystem.flash;

  // Trigger thunder audio
  const thunderEvent = lightningSystem.consumeAudioEvent();
  if (thunderEvent) {
    rainAudio.playThunder(thunderEvent.distance);
  }

  // Update current scene
  if (currentMode === 'outdoor') {
    if (rainSystem) rainSystem.update(delta, params);
    if (rippleSystem) rippleSystem.update(elapsed, delta, params);
    if (env) {
      env.updateTime(params.timeOfDay);
      const stormIntensity = Math.max(0, (params.rainDensity - 0.8) / 0.2);
      env.fog.density = 0.015 + params.rainDensity * 0.03 + stormIntensity * 0.02;
      if (screenShake) screenShake.update(elapsed, stormIntensity);

      // Lightning flash (additive on top of time-of-day)
      if (flash > 0.01) {
        env.ambient.intensity += flash * 3.0;
        env.dirLight.intensity += flash * 5.0;
        scene.background.lerp(FLASH_COLOR, flash * 0.6);
        scene.fog.color.lerp(FLASH_COLOR, flash * 0.6);
      }
    }
  } else if (currentMode === 'window') {
    if (windowScene) windowScene.update(elapsed, delta, params, flash);
  }

  rainAudio.update(params, delta);
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
