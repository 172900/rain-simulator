import * as THREE from 'three';

// Time-of-day color presets (hour → color/intensity)
// Interpolated smoothly between keyframes
const TIME_KEYS = [
  // hour, bgColor,    fogColor,   ambientColor, ambientInt, dirColor,   dirInt
  [  0,  0x05050f,   0x05050f,   0x1a1a33,     0.3,        0x334488,   0.3  ], // midnight
  [  5,  0x0a0a1a,   0x0a0a1a,   0x222244,     0.4,        0x445588,   0.4  ], // pre-dawn
  [  6,  0x2a1a2a,   0x2a1a2a,   0x664433,     0.5,        0xcc8855,   0.6  ], // dawn
  [  7,  0x4a3535,   0x4a3535,   0x886655,     0.6,        0xddaa66,   0.8  ], // sunrise
  [  9,  0x3a3a4a,   0x3a3a4a,   0x667788,     0.7,        0x99aabb,   1.0  ], // morning
  [ 12,  0x404855,   0x404855,   0x778899,     0.8,        0xaabbcc,   1.2  ], // noon
  [ 15,  0x3a3a4a,   0x3a3a4a,   0x667788,     0.7,        0x99aabb,   1.0  ], // afternoon
  [ 17,  0x4a3030,   0x4a3030,   0x885544,     0.6,        0xdd8844,   0.8  ], // sunset
  [ 18,  0x2a1525,   0x2a1525,   0x553344,     0.5,        0xaa5566,   0.5  ], // dusk
  [ 20,  0x0a0a1a,   0x0a0a1a,   0x334466,     0.4,        0x6688cc,   0.4  ], // evening
  [ 24,  0x05050f,   0x05050f,   0x1a1a33,     0.3,        0x334488,   0.3  ], // midnight (wrap)
];

function hexToVec(hex) {
  return new THREE.Color(hex);
}

function lerpColor(c1, c2, t) {
  const a = hexToVec(c1);
  const b = hexToVec(c2);
  return a.lerp(b, t);
}

function getTimeValues(hour) {
  // Find the two keyframes to interpolate between
  for (let i = 0; i < TIME_KEYS.length - 1; i++) {
    const curr = TIME_KEYS[i];
    const next = TIME_KEYS[i + 1];
    if (hour >= curr[0] && hour <= next[0]) {
      const t = (hour - curr[0]) / (next[0] - curr[0]);
      return {
        bgColor: lerpColor(curr[1], next[1], t),
        fogColor: lerpColor(curr[2], next[2], t),
        ambientColor: lerpColor(curr[3], next[3], t),
        ambientIntensity: curr[4] + (next[4] - curr[4]) * t,
        dirColor: lerpColor(curr[5], next[5], t),
        dirIntensity: curr[6] + (next[6] - curr[6]) * t,
      };
    }
  }
  // Fallback
  return {
    bgColor: hexToVec(0x0a0a1a),
    fogColor: hexToVec(0x0a0a1a),
    ambientColor: hexToVec(0x334466),
    ambientIntensity: 0.6,
    dirColor: hexToVec(0x6688cc),
    dirIntensity: 0.8,
  };
}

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

  // Directional light
  const dirLight = new THREE.DirectionalLight(0x6688cc, 0.8);
  dirLight.position.set(-5, 15, 5);
  scene.add(dirLight);

  return {
    ground,
    fog: scene.fog,
    ambient,
    dirLight,
    updateTime(hour) {
      const v = getTimeValues(hour);
      scene.background.copy(v.bgColor);
      scene.fog.color.copy(v.fogColor);
      ambient.color.copy(v.ambientColor);
      ambient.intensity = v.ambientIntensity;
      dirLight.color.copy(v.dirColor);
      dirLight.intensity = v.dirIntensity;
    },
  };
}
