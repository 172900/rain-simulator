varying float vAlpha;
varying float vAlong;

void main() {
  // Vertical gradient: bright in center, transparent at edges
  float edgeFade = 1.0 - smoothstep(0.0, 1.0, abs(vAlong));

  // Horizontal fade (thin line effect)
  float alpha = edgeFade * vAlpha * 0.30;

  // Rain color: slightly blue-white
  vec3 color = vec3(0.7, 0.8, 1.0);

  gl_FragColor = vec4(color, alpha);
}
