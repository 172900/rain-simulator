uniform float uTime;
uniform float uSpeed;
uniform float uWindIntensity;
uniform vec2 uWindDirection;

attribute vec3 aOffset;
attribute float aSpeed;
attribute float aPhase;

varying float vAlpha;
varying float vDistFromCenter;

void main() {
  // Animate fall position
  float fallCycle = mod(uTime * uSpeed * aSpeed + aPhase, 1.0);
  float fallHeight = 25.0;
  float y = aOffset.y + fallHeight * (1.0 - fallCycle);

  // Wind displacement
  float windOffsetX = uWindIntensity * uWindDirection.x * fallCycle * 8.0;
  float windOffsetZ = uWindIntensity * uWindDirection.y * fallCycle * 8.0;

  vec3 instancePos = vec3(
    aOffset.x + windOffsetX,
    y,
    aOffset.z + windOffsetZ
  );

  // Billboard: keep quad facing camera but tilt with wind
  vec3 pos = position;

  // Stretch quad vertically based on speed (motion blur effect)
  float stretchFactor = 1.0 + uSpeed * aSpeed * 0.5;
  pos.y *= stretchFactor;

  // Tilt with wind
  float tiltAngle = uWindIntensity * 0.5;
  float cosA = cos(tiltAngle);
  float sinA = sin(tiltAngle);
  vec3 tiltedPos = vec3(
    pos.x * cosA - pos.y * sinA,
    pos.x * sinA + pos.y * cosA,
    pos.z
  );

  // Billboard rotation (face camera)
  vec4 mvPosition = modelViewMatrix * vec4(instancePos, 1.0);
  mvPosition.xyz += tiltedPos;

  gl_Position = projectionMatrix * mvPosition;

  // Alpha based on vertical position in quad and distance
  vDistFromCenter = abs(position.y) / (0.25 * stretchFactor);
  float dist = length(mvPosition.xyz);
  vAlpha = smoothstep(100.0, 5.0, dist) * (1.0 - fallCycle * 0.3);
}
