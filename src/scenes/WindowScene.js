import * as THREE from 'three';
import glassVertShader from './glass.vert.glsl';
import glassFragShader from './glass.frag.glsl';
import steamVertShader from './steam.vert.glsl';
import steamFragShader from './steam.frag.glsl';

export class WindowScene {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.objects = [];

    this.build();
  }

  build() {
    const scene = this.scene;

    // === Background: dark rainy outdoor ===
    scene.background = new THREE.Color(0x0a0f1a);
    scene.fog = new THREE.FogExp2(0x0a0f1a, 0.02);

    // Background plane (blurry outdoor scene)
    const bgGeo = new THREE.PlaneGeometry(30, 20);
    const bgMat = new THREE.MeshBasicMaterial({ color: 0x0e1520 });
    const bgPlane = new THREE.Mesh(bgGeo, bgMat);
    bgPlane.position.set(0, 5, -8);
    scene.add(bgPlane);
    this.objects.push(bgPlane);

    // === Ambient outdoor rain particles (behind glass) ===
    const rainCount = 3000;
    const rainGeo = new THREE.BufferGeometry();
    const rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 20;
      rainPositions[i * 3 + 1] = Math.random() * 15;
      rainPositions[i * 3 + 2] = -3 - Math.random() * 5;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0x6688aa,
      size: 0.05,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bgRain = new THREE.Points(rainGeo, rainMat);
    scene.add(this.bgRain);
    this.objects.push(this.bgRain);
    this.bgRainPositions = rainPositions;

    // === Midground: Glass window with water droplets ===
    const glassGeo = new THREE.PlaneGeometry(12, 8);
    this.glassUniforms = {
      uTime: { value: 0 },
      uDensity: { value: 0.5 },
      uWind: { value: 0.2 },
      uBgColor: { value: new THREE.Vector3(0.12, 0.16, 0.22) },
      uLightningFlash: { value: 0.0 },
    };
    const glassMat = new THREE.ShaderMaterial({
      vertexShader: glassVertShader,
      fragmentShader: glassFragShader,
      uniforms: this.glassUniforms,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.set(0, 4, -1);
    scene.add(glass);
    this.objects.push(glass);

    // === Window frame (dark silhouette) ===
    const frameMat = new THREE.MeshBasicMaterial({ color: 0x1a1510 });

    // Vertical divider
    const vDiv = new THREE.Mesh(new THREE.BoxGeometry(0.12, 8.2, 0.15), frameMat);
    vDiv.position.set(0, 4, -0.9);
    scene.add(vDiv);
    this.objects.push(vDiv);

    // Horizontal divider
    const hDiv = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.12, 0.15), frameMat);
    hDiv.position.set(0, 4, -0.9);
    scene.add(hDiv);
    this.objects.push(hDiv);

    // Frame borders
    const borderGeo = [
      { size: [0.2, 8.4, 0.2], pos: [-6.1, 4, -0.9] },  // left
      { size: [0.2, 8.4, 0.2], pos: [6.1, 4, -0.9] },   // right
      { size: [12.4, 0.2, 0.2], pos: [0, 8.1, -0.9] },   // top
      { size: [12.4, 0.3, 0.2], pos: [0, -0.05, -0.9] },  // bottom (sill)
    ];
    for (const b of borderGeo) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...b.size), frameMat);
      mesh.position.set(...b.pos);
      scene.add(mesh);
      this.objects.push(mesh);
    }

    // Window sill (wider ledge)
    const sillMat = new THREE.MeshStandardMaterial({ color: 0x2a2015, roughness: 0.8 });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(13, 0.15, 1.5), sillMat);
    sill.position.set(0, -0.15, -0.2);
    scene.add(sill);
    this.objects.push(sill);

    // === Foreground: Desk ===
    const deskMat = new THREE.MeshStandardMaterial({
      color: 0x3d2b1a,
      roughness: 0.7,
      metalness: 0.1,
    });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(14, 0.12, 6), deskMat);
    desk.position.set(0, -0.5, 2.5);
    scene.add(desk);
    this.objects.push(desk);

    // === Mug ===
    const mugMat = new THREE.MeshStandardMaterial({
      color: 0xd4c5a9,
      roughness: 0.4,
      metalness: 0.1,
    });
    // Mug body (cylinder)
    const mugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.2, 0.45, 16),
      mugMat
    );
    mugBody.position.set(1.6, -0.215, 1.8);
    scene.add(mugBody);
    this.objects.push(mugBody);

    // Mug handle (torus)
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0xd4c5a9,
      roughness: 0.4,
    });
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.03, 8, 12, Math.PI),
      handleMat
    );
    handle.position.set(1.82, -0.215, 1.8);
    handle.rotation.y = Math.PI / 2;
    handle.rotation.z = Math.PI / 2;
    scene.add(handle);
    this.objects.push(handle);

    // Dark liquid inside mug
    const liquid = new THREE.Mesh(
      new THREE.CircleGeometry(0.19, 16),
      new THREE.MeshBasicMaterial({ color: 0x2a1a0a })
    );
    liquid.position.set(1.6, 0.005, 1.8);
    liquid.rotation.x = -Math.PI / 2;
    scene.add(liquid);
    this.objects.push(liquid);

    // === Steam particles from mug ===
    const steamCount = 40;
    const steamPositions = new Float32Array(steamCount * 3);
    const steamLifes = new Float32Array(steamCount);
    const steamSeeds = new Float32Array(steamCount);
    for (let i = 0; i < steamCount; i++) {
      steamPositions[i * 3] = 1.6 + (Math.random() - 0.5) * 0.15;
      steamPositions[i * 3 + 1] = 0.035;
      steamPositions[i * 3 + 2] = 1.8 + (Math.random() - 0.5) * 0.15;
      steamLifes[i] = Math.random();
      steamSeeds[i] = Math.random();
    }
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3));
    steamGeo.setAttribute('aLife', new THREE.BufferAttribute(steamLifes, 1));
    steamGeo.setAttribute('aSeed', new THREE.BufferAttribute(steamSeeds, 1));

    this.steamUniforms = { uTime: { value: 0 } };
    const steamMat = new THREE.ShaderMaterial({
      vertexShader: steamVertShader,
      fragmentShader: steamFragShader,
      uniforms: this.steamUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const steam = new THREE.Points(steamGeo, steamMat);
    scene.add(steam);
    this.objects.push(steam);

    // === Lighting ===
    // Cool ambient (outdoor influence)
    this.ambient = new THREE.AmbientLight(0x1a2233, 0.4);
    scene.add(this.ambient);
    this.objects.push(this.ambient);

    // Warm indoor light (desk lamp feel, right side)
    this.warmLight = new THREE.PointLight(0xff9944, 1.5, 12);
    this.warmLight.position.set(4, 1.5, 3);
    scene.add(this.warmLight);
    this.objects.push(this.warmLight);

    // Subtle fill from left
    const fillLight = new THREE.PointLight(0x334466, 0.3, 10);
    fillLight.position.set(-4, 2, 2);
    scene.add(fillLight);
    this.objects.push(fillLight);

    // Lightning flash light (behind glass, off by default)
    this.lightningLight = new THREE.PointLight(0xccddff, 0, 20);
    this.lightningLight.position.set(0, 6, -4);
    scene.add(this.lightningLight);
    this.objects.push(this.lightningLight);

    // Camera: first person at desk
    this.camera.position.set(0, 1.2, 4.5);
    this.camera.lookAt(0, 1.2, -1);
  }

  update(elapsed, delta, params, lightningFlash) {
    this.glassUniforms.uTime.value = elapsed;
    this.glassUniforms.uDensity.value = params.rainDensity;
    this.glassUniforms.uWind.value = params.windIntensity;
    this.steamUniforms.uTime.value = elapsed;

    // Lightning flash
    const flash = lightningFlash || 0;
    this.lightningLight.intensity = flash * 8.0;
    this.glassUniforms.uLightningFlash.value = flash;

    // Animate background rain falling
    for (let i = 0; i < this.bgRainPositions.length / 3; i++) {
      this.bgRainPositions[i * 3 + 1] -= 4.8 * params.rainSpeed * delta;
      if (this.bgRainPositions[i * 3 + 1] < -1) {
        this.bgRainPositions[i * 3 + 1] = 15;
      }
    }
    this.bgRain.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    for (const obj of this.objects) {
      this.scene.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (obj.material.dispose) obj.material.dispose();
      }
    }
    this.objects = [];
  }
}
