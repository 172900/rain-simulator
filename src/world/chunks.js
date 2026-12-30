// 셰이더가 함께 쓰는 조각. 물결 · 하늘 읽기는 새로 쓴 식이다.

// 정수로 섞는 난수(pcg3d, Jarzynski · Olano 2020). 정점과 조각 셰이더가 같은 칸에서 똑같은 값을 얻는다(물결 자리와 튀는 물방울 자리가 맞물린다).
export const HASH = /* glsl */`
uvec3 mix3(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 rand3(ivec2 c, int k){ return vec3(mix3(uvec3(uint(c.x + 40000), uint(c.y + 40000), uint(k + 90000)))) * (1.0/4294967295.0); }
`;

export const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p, int oct){ float s = 0., a = .5; for (int i = 0; i < oct; i++){ s += a*vn(p); p = mat2(.8,-.6,.6,.8)*p*2.03 + 17.1; a *= .5; } return s; }
`;

// 하늘 지도: 가로는 방위, 세로는 높이의 제곱근(지평선 쪽을 촘촘히). rgb 는 구름 색, a 는 구름 두께.
export const SKY = /* glsl */`
uniform sampler2D uSky; uniform float uFlash; uniform vec4 uFlashDir; uniform vec3 uFlashColor;
vec4 skyMap(vec3 d, float lod){ return textureLod(uSky, vec2(atan(d.x, -d.z)*.15915494 + .5, sqrt(clamp(d.y, 0., 1.))), lod); }
// 번개 빛은 구름 뒤에서 온다. 두꺼운 구름은 덜 비치고, 번개 쪽이 가장 밝다. 모양은 그대로 두고 밝기만 바뀐다
vec3 flashSky(vec3 d, float thick){ float a = max(dot(d, uFlashDir.xyz), 0.); float g = .16 + .5*pow(a, 5.) + 1.9*pow(a, 46.); return uFlashColor*uFlash*g*mix(1.25, .3, thick); }
vec3 skyColor(vec3 d, float lod){ vec4 s = skyMap(d, lod); return s.rgb + flashSky(d, s.a); }
`;

export const LAMPS = 6;
export const LIGHT = /* glsl */`
uniform vec3 uLampPos[${LAMPS}]; uniform vec3 uLampColor[${LAMPS}];
`;

export const FOG = /* glsl */`
uniform vec4 uFog; // rgb: 안개 색, a: 1m 마다 짙어지는 정도
vec3 fogged(vec3 c, float dist){ return mix(uFog.rgb + uFlashColor*uFlash*.12, c, exp(-dist*uFog.a)); }
`;

// 큰비에 튀어 올라 바닥에 깔리는 물안개. 바닥과 풀이 함께 쓴다. k: 딱딱한 길 1, 물을 삼키는 잔디 0.45
export const LOW_MIST = /* glsl */`
uniform float uAmount;
vec3 lowMist(vec3 c, vec2 p, float dist, vec3 ambient, float k){ float puff = .7 + .6*vn(p*vec2(.8, .5) + uTime*vec2(1.1, .4)); return mix(c, uFog.rgb*1.15 + ambient*.06, min(.8, uAmount*uAmount*.55*k*smoothstep(1.5, 24., dist)*puff)); }
`;

// 물웅덩이와 튀는 물방울이 함께 쓰는 칸. 칸마다 방울 하나가 제 박자로 떨어진다.
// 돌려주는 값: xy = 떨어진 자리(칸 단위), z = 떨어진 뒤 흐른 몫(0~1), w = 이번 박자에 떨어지는가
export const DROP_CELL = /* glsl */`
vec4 dropCell(ivec2 cell, float t, float period, float amount, int salt){
  float phase = rand3(cell, salt).x; float x = t/period + phase; int n = int(floor(x)); vec3 r = rand3(cell, salt + 7 + n*3);
  return vec4(vec2(cell) + .12 + .76*r.xy, x - floor(x), step(r.z, amount));
}
`;

// 소리로 또렷이 들린 가까운 방울이 떨어진 자리. xy = 바닥 자리(m), z = 떨어진 뒤 흐른 초, w = 크기(0 이면 없음)
export const HITS = 8;
