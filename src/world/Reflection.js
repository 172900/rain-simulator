// 바닥에 비친 풍경. 땅을 거울로 삼아 한 번 더 그린다(가로 · 세로 절반 크기). 거친 바닥은 흐린 단계를 읽어 번지게 한다.
import * as THREE from 'three';

const FLIP = new THREE.Matrix4().makeScale(1, -1, 1);

export class Reflection {
  constructor() {
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.camera = new THREE.PerspectiveCamera(); this.camera.matrixAutoUpdate = false; this.camera.matrixWorldAutoUpdate = false;
  }

  resize(w, h) { this.target.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1)); }

  render(renderer, scene, camera) {
    const c = this.camera; camera.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse); c.near = camera.near; c.far = camera.far;
    c.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, FLIP); c.matrixWorld.multiplyMatrices(FLIP, camera.matrixWorld);
    const old = renderer.getRenderTarget(); renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(old);
  }

  dispose() { this.target.dispose(); }
}
