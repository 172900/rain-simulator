// 화면(또는 그림) 전체를 셰이더 하나로 채운다.
import * as THREE from 'three';

const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export class FullScreen {
  constructor(material) {
    const g = new THREE.BufferGeometry(); // 큰 삼각형 하나가 사각형 둘보다 이음매가 없고 싸다
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.material = material;
  }

  render(renderer, target, material = this.material) {
    this.mesh.material = material;
    const old = renderer.getRenderTarget(); const auto = renderer.autoClear; renderer.autoClear = false;
    renderer.setRenderTarget(target); renderer.render(this.scene, camera); renderer.setRenderTarget(old); renderer.autoClear = auto;
  }

  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}
