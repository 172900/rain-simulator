attribute float aLife;
attribute float aSeed;

uniform float uTime;

varying float vAlpha;

void main() {
  float age = mod(uTime * 0.3 + aSeed, 1.0);

  // Rise and spread
  vec3 pos = position;
  pos.y += age * 1.2;
  pos.x += sin(age * 6.0 + aSeed * 10.0) * 0.08;
  pos.z += cos(age * 5.0 + aSeed * 7.0) * 0.05;

  // Fade in then out
  vAlpha = smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.4, 1.0, age)) * 0.35;

  // Scale up as it rises
  float scale = 0.02 + age * 0.06;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = scale * 300.0 / -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
