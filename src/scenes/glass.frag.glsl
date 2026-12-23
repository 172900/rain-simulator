uniform float uTime;
uniform float uDensity;
uniform float uWind;
uniform vec3 uBgColor;
uniform float uLightningFlash;

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float hash1(float n) {
  return fract(sin(n) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Flowing drop with thin trail
vec2 flowDrop(vec2 uv, float seed, float time, float wind) {
  float x = hash1(seed) * 0.85 + 0.075;
  float speed = 0.03 + hash1(seed + 1.0) * 0.05;
  float startOff = hash1(seed + 2.0) * 30.0;

  float t = mod(time * speed + startOff, 1.4);
  float y = 1.05 - t;
  // Wobble path
  float wobble = sin(t * 15.0 + seed * 3.0) * 0.008 +
                 sin(t * 7.0 + seed * 11.0) * 0.005;
  x += wobble + wind * t * 0.08;

  vec2 center = vec2(x, y);

  // Drop head
  float radius = 0.004 + hash1(seed + 3.0) * 0.004;
  float d = length(uv - center);
  float drop = 1.0 - smoothstep(radius * 0.15, radius, d);

  // Thin trail behind
  vec2 diff = uv - center;
  float trailLen = 0.02 + t * 0.08;
  float trailWidth = radius * 1.2;
  float trail = (1.0 - smoothstep(0.0, trailWidth, abs(diff.x))) *
                smoothstep(0.0, trailLen * 0.2, diff.y) *
                (1.0 - smoothstep(trailLen * 0.5, trailLen, diff.y)) * 0.4;

  float shape = max(drop, trail);
  float distort = drop * radius * 5.0;

  return vec2(distort, shape);
}

// Static small droplet
vec2 staticDrop(vec2 uv, float seed) {
  vec2 center = vec2(hash1(seed), hash1(seed + 1.0));
  float radius = 0.001 + hash1(seed + 2.0) * 0.003;

  // Very slow slide
  center.y -= mod(hash1(seed + 4.0) * 0.5 + 0.001, 0.05);

  float d = length(uv - center);
  float drop = 1.0 - smoothstep(radius * 0.1, radius, d);

  float distort = drop * radius * 4.0;
  return vec2(distort, drop * 0.5);
}

void main() {
  vec2 uv = vUv;
  vec2 totalDistort = vec2(0.0);
  float totalAlpha = 0.0;

  // --- Large flowing drops ---
  float numLarge = 8.0 + uDensity * 18.0;
  for (float i = 0.0; i < 26.0; i++) {
    if (i >= numLarge) break;
    vec2 r = flowDrop(uv, i * 7.31, uTime, uWind);
    vec2 seed_center = vec2(hash1(i * 7.31), 1.05 - mod(uTime * (0.03 + hash1(i * 7.31 + 1.0) * 0.05) + hash1(i * 7.31 + 2.0) * 30.0, 1.4));
    totalDistort += r.x * normalize(seed_center - uv + 0.001) * 0.5;
    totalAlpha = max(totalAlpha, r.y);
  }

  // --- Small static droplets ---
  float numSmall = 40.0 + uDensity * 120.0;
  for (float i = 0.0; i < 160.0; i++) {
    if (i >= numSmall) break;
    vec2 r = staticDrop(uv, i * 13.71 + 200.0);
    totalDistort += r.x * vec2(hash1(i * 3.0) - 0.5, hash1(i * 3.0 + 1.0) - 0.5) * 0.3;
    totalAlpha = max(totalAlpha, r.y);
  }

  // --- Edge condensation fog ---
  float edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  float fogAmount = uDensity * 0.55;
  float fog = (1.0 - smoothstep(0.0, 0.2 + fogAmount * 0.15, edgeDist)) * fogAmount;
  fog *= (0.7 + noise(uv * 10.0 + uTime * 0.08) * 0.3);

  // --- Background with distortion ---
  vec2 dUv = uv + totalDistort;
  float bgGrad = dUv.y * 0.35 + 0.35;
  vec3 bgColor = uBgColor * bgGrad;
  bgColor += noise(dUv * 4.0 + vec2(uTime * 0.015, 0.0)) * 0.04;

  // Glass tint
  vec3 glassTint = vec3(0.7, 0.78, 0.88);

  // Droplet highlight (bright edge catch)
  vec3 highlight = vec3(0.9, 0.93, 1.0) * totalAlpha * 0.5;

  // Compose
  vec3 color = bgColor;
  color = mix(color, glassTint * bgColor, 0.15);
  color += highlight;
  color = mix(color, vec3(0.6, 0.65, 0.72), fog);

  // Lightning flash: blue-white wash through glass
  vec3 flashColor = vec3(0.7, 0.75, 0.9);
  color = mix(color, flashColor, uLightningFlash * 0.7);
  // Droplets catch extra specular during flash
  color += totalAlpha * uLightningFlash * vec3(0.5, 0.55, 0.7);

  // Subtle overall glass reflection
  color += 0.02;

  gl_FragColor = vec4(color, 0.93 + fog * 0.07);
}
