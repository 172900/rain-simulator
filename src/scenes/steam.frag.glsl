varying float vAlpha;

void main() {
  // Soft circle
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float circle = 1.0 - smoothstep(0.3, 1.0, d);

  vec3 color = vec3(0.9, 0.88, 0.85);
  gl_FragColor = vec4(color, circle * vAlpha);
}
