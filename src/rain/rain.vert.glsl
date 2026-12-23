uniform float uFall;
uniform float uSpeed;
uniform float uWindIntensity;
uniform vec2 uWindDirection;

attribute vec3 aOffset;
attribute float aSpeed;
attribute float aPhase;

varying float vAlpha;
varying float vAlong;

void main() {
  // Animate fall position
  float fallCycle = fract(uFall * aSpeed + aPhase);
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
  // 25m 떨어지는 동안 옆으로 8m x 바람만큼 밀린다. 그 방향으로 기울인다
  float tiltAngle = atan(uWindIntensity * uWindDirection.x * 8.0, fallHeight);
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
  // 부호를 살려 -1~1 로 넘겨야 판 안에서 이어진다(절댓값이면 네 꼭짓점이 같은 값이 된다)
  vAlong = position.y / 0.25;
  float dist = length(mvPosition.xyz);
  vAlpha = (1.0 - smoothstep(5.0, 100.0, dist)) * (1.0 - fallCycle * 0.3);
  // 카메라 코앞의 굵은 띠를 지운다
  vAlpha *= smoothstep(0.8, 3.0, dist);
}
