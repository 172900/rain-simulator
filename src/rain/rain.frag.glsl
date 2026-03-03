varying float vAlpha;
varying float vDistFromCenter;

void main() {
  // Vertical gradient: bright in center, transparent at edges
  float edgeFade = 1.0 - smoothstep(0.0, 1.0, vDistFromCenter);

  // Horizontal fade (thin line effect)
  float alpha = edgeFade * vAlpha * 0.35;

  // Rain color: slightly blue-white
  vec3 color = vec3(0.7, 0.8, 1.0);

  gl_FragColor = vec4(color, alpha);
}
