attribute vec3 aRipplePos;
attribute float aStartTime;
attribute float aActive;

uniform float uTime;
uniform float uRippleDuration;

varying float vLifeProgress;
varying vec2 vUv;

void main() {
  vUv = uv;

  float age = uTime - aStartTime;
  vLifeProgress = clamp(age / uRippleDuration, 0.0, 1.0);

  float scale = mix(0.1, 2.0, vLifeProgress) * aActive;

  vec3 pos = position * scale;
  pos += aRipplePos;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
