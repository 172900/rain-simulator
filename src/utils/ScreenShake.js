export class ScreenShake {
  constructor(camera) {
    this.camera = camera;
    this.basePosition = camera.position.clone();
    this.wasShaking = false;
  }

  update(elapsed, intensity) {
    if (intensity <= 0) {
      if (this.wasShaking) {
        this.camera.position.copy(this.basePosition);
        this.wasShaking = false;
      }
      return;
    }

    this.wasShaking = true;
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
