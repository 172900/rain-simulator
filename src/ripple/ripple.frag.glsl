varying float vLifeProgress;
varying vec2 vUv;

void main() {
  float dist = length(vUv - 0.5) * 2.0;
  float ring = smoothstep(0.6, 0.8, dist) * smoothstep(1.0, 0.85, dist);

  float alpha = ring * (1.0 - vLifeProgress) * 0.6;

  vec3 color = vec3(0.5, 0.6, 0.8);
  gl_FragColor = vec4(color, alpha);
}
