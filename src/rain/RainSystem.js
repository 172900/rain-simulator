import * as THREE from 'three';
import rainVertexShader from './rain.vert.glsl';
import rainFragmentShader from './rain.frag.glsl';
import { SPREAD_X, SPREAD_Z } from '../utils/constants.js';

const MAX_DROPS = 50000;
const BASE_Y = 0;

export class RainSystem {
  constructor(scene) {
    const geometry = new THREE.PlaneGeometry(0.02, 0.5);

    const offsets = new Float32Array(MAX_DROPS * 3);
    const speeds = new Float32Array(MAX_DROPS);
    const phases = new Float32Array(MAX_DROPS);

    for (let i = 0; i < MAX_DROPS; i++) {
      offsets[i * 3 + 0] = (Math.random() - 0.5) * SPREAD_X;
      offsets[i * 3 + 1] = BASE_Y;
      offsets[i * 3 + 2] = (Math.random() - 0.5) * SPREAD_Z;
      speeds[i] = Math.round((0.5 + Math.random()) * 64) / 64;
      phases[i] = Math.random();
    }

    geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    geometry.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
    geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

    this.uniforms = {
      uFall: { value: 0 },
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

    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_DROPS);
    this.mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < MAX_DROPS; i++) {
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.count = Math.floor(MAX_DROPS * 0.5);
    this.mesh.frustumCulled = false;

    scene.add(this.mesh);
  }

  update(delta, params) {
    // 시간 x 속도가 아니라 떨어진 거리를 쌓는다. 속도를 바꿔도 방울이 순간 이동하지 않는다.
    // aSpeed 를 1/64 눈금으로 뽑아 두었으므로 64 에서 되감아도 이어진다(오래 켜 두어도 정밀도 유지)
    this.uniforms.uFall.value = (this.uniforms.uFall.value + delta * params.rainSpeed) % 64;
    this.uniforms.uSpeed.value = params.rainSpeed;
    this.uniforms.uWindIntensity.value = params.windIntensity;
    this.mesh.count = Math.floor(MAX_DROPS * params.rainDensity);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
