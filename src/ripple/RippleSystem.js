import * as THREE from 'three';
import rippleVertexShader from './ripple.vert.glsl';
import rippleFragmentShader from './ripple.frag.glsl';
import { SPREAD_X, SPREAD_Z } from '../utils/constants.js';

const MAX_RIPPLES = 500;
const RIPPLE_DURATION = 1.5;

export class RippleSystem {
  constructor(scene) {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);

    this.positions = new Float32Array(MAX_RIPPLES * 3);
    this.startTimes = new Float32Array(MAX_RIPPLES);
    this.actives = new Float32Array(MAX_RIPPLES);

    for (let i = 0; i < MAX_RIPPLES; i++) {
      this.positions[i * 3 + 1] = 0.01;
      this.startTimes[i] = -999;
      this.actives[i] = 0;
    }

    this.posAttr = new THREE.InstancedBufferAttribute(this.positions, 3);
    this.startTimeAttr = new THREE.InstancedBufferAttribute(this.startTimes, 1);
    this.activeAttr = new THREE.InstancedBufferAttribute(this.actives, 1);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.startTimeAttr.setUsage(THREE.DynamicDrawUsage);
    this.activeAttr.setUsage(THREE.DynamicDrawUsage);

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
    this.dirty = false;
  }

  update(elapsed, delta, params) {
    this.uniforms.uTime.value = elapsed;

    const spawnsPerSecond = params.rainDensity * 320;
    this.spawnAccumulator += spawnsPerSecond * delta;
    this.dirty = false;

    while (this.spawnAccumulator >= 1) {
      this.spawnRipple(elapsed, params.windIntensity);
      this.spawnAccumulator -= 1;
    }

    for (let i = 0; i < MAX_RIPPLES; i++) {
      if (this.actives[i] === 1 && elapsed - this.startTimes[i] > RIPPLE_DURATION) {
        this.actives[i] = 0;
        this.dirty = true;
      }
    }

    if (this.dirty) {
      this.posAttr.needsUpdate = true;
      this.startTimeAttr.needsUpdate = true;
      this.activeAttr.needsUpdate = true;
    }
  }

  spawnRipple(time, wind) {
    const i = this.nextIndex;
    // 빗방울이 바람에 밀려 떨어지는 자리와 같은 곳에 낸다
    this.positions[i * 3 + 0] = (Math.random() - 0.5) * SPREAD_X + wind * 8.0;
    this.positions[i * 3 + 1] = 0.01;
    this.positions[i * 3 + 2] = (Math.random() - 0.5) * SPREAD_Z + wind * 0.3 * 8.0;
    this.startTimes[i] = time;
    this.actives[i] = 1;
    this.dirty = true;

    this.nextIndex = (this.nextIndex + 1) % MAX_RIPPLES;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
