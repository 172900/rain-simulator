// 젖은 아스팔트 길. 웅덩이는 거울처럼, 나머지는 거칠게 비친다. 물결은 칸마다 방울 하나씩 떨어뜨려 만든다.
import * as THREE from 'three';
import { DROP_CELL, FOG, HASH, HITS, LAMPS, LIGHT, LOW_MIST, NOISE, SKY } from './chunks.js';

// 물결 두 겹: 1m 마다 칸 수, 한 박자(초). 튀는 물방울도 같은 값을 쓴다
export const RINGS = [[5.6, 0.85], [8.1, 0.62]];
// 길은 멀리서 왼쪽으로 굽어 나무 뒤로 사라진다. 그 자리(z)에서 길 가운데의 x
export const roadX = (z) => -9 * (Math.max(0, -z - 58) / 40) ** 2;
export const PUDDLE = /* glsl */`
// 물이 고인 정도(0~1). 잔디에는 고이지 않는다. 물결과 튀는 물방울이 같은 식으로 웅덩이를 안다
float puddleEdge(vec2 p, float pool, float lo, float hi){ float h = fbm(p*.34 + 4., 4) + .10*vn(p*2.1); float crown = .16*smoothstep(1.2, 3.4, abs(p.x)); return smoothstep(lo, hi, pool*.62 + .2 + crown*step(abs(p.x), 3.62) - h - 2.*step(3.62, abs(p.x))); }
float puddleAt(vec2 p, float pool){ return puddleEdge(p, pool, -.022, .03); }
`;

export class Ground {
  constructor(shared) {
    this.uniforms = { ...shared, uMirror: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTan: { value: new THREE.Vector2(1, 1) }, uFwd: { value: new THREE.Vector2(0, -1) } };
    const g = new THREE.PlaneGeometry(500, 500); g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: 'varying vec3 vW; void main(){ vec4 p = modelMatrix*vec4(position, 1.); vW = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }',
      fragmentShader: /* glsl */`
        varying vec3 vW; uniform sampler2D uMirror; uniform vec2 uRes, uTan, uFwd; uniform float uPool, uTime; uniform vec3 uAmbient; uniform vec4 uHits[${HITS}];
        ${HASH}${NOISE}${LIGHT}${SKY}${FOG}${LOW_MIST}${DROP_CELL}${PUDDLE}
        // 방울이 떨어진 자리에서 퍼지는 물결의 기울기. 지름 10cm 쯤 퍼지고 사라진다
        vec2 rings(vec2 p, float scale, float period, float amount, int salt){
          p *= scale; ivec2 c = ivec2(floor(p)); vec2 s = vec2(0.);
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
            vec4 d = dropCell(c + ivec2(x, y), uTime, period, amount, salt); vec2 o = p - d.xy; float r = length(o) + 1e-4;
            float k = (r - d.z*1.0)*10.; float e = exp(-k*k*.55); float fade = (1. - d.z)*(1. - d.z)*smoothstep(0., .05, d.z);
            s += o/r*sin(k*2.2)*e*fade*d.w;
          }
          return s;
        }
        void main(){
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; vec2 p = vW.xz; float turn = max(0., -p.y - 58.)/40.; p.x += 9.*turn*turn; // roadX
          float path = 1. - step(3.5, abs(p.x)); float curb = step(3.5, abs(p.x))*(1. - step(3.72, abs(p.x)));
          float near = 1. - smoothstep(7., 20., dist); // 멀리서는 물결이 화소보다 작아 자글거린다. 그 전에 없앤다
          float mid = 1. - smoothstep(18., 60., dist);
          float water = puddleAt(p, uPool)*(1. - curb), damp = puddleEdge(p, uPool, -.13, .10)*(1. - curb); /* damp: 웅덩이 둘레로 차츰 젖어 드는 정도 */ float grass = step(3.72, abs(p.x));

          // 바탕: 젖으면 어두워진다. 잔디 쪽은 더 어둡고 덜 비친다
          float fine = 1. - smoothstep(5., 26., dist); float grain = mix(.5, .45*vn(p*46.) + .55*h21(floor(p*120.)), fine)*.6 + .4*fbm(p*1.7, 3); vec3 alb = mix(vec3(.064, .064, .068)*(.4 + 1.1*grain), mix(vec3(.036, .056, .027), vec3(.056, .066, .034), smoothstep(.42, .68, fbm(p*.13 + 20., 4)))*(.25 + 1.1*fbm(p*vec2(1.1, .7), 3) + mix(.30, .9*vn(p*vec2(74., 17.)) - .15*vn(p*31.), fine)), grass); // 잔디는 얼룩지고, 가까이서는 결이 보인다
          float side = abs(p.x); alb = mix(alb, vec3(.078, .078, .078)*(.45 + .9*grain), curb); alb *= 1. - .75*smoothstep(.05, .0, abs(side - 3.5))*mid - .5*smoothstep(.10, .0, side - 3.72)*step(3.72, side)*mid; // 연석과 길이 만나는 어두운 틈
          vec2 rough2 = (vec2(vn(p*61.), vn(p*61. + 19.)) - .5)*fine + (vec2(vn(p*3.1), vn(p*3.1 + 7.)) - .5)*.16*mid;
          vec2 bump = rough2*mix(.13, .45, grass)*(1. - .55*curb); bump += (vec2(vn(p*38. + uTime*vec2(5.1, 3.7)), vn(p*38. - uTime*vec2(4.3, 5.9) + 9.)) - .5)*.07*uAmount*fine*(1. - grass); // 비를 맞는 얇은 물막은 가만히 있지 않는다
          vec2 wave = vec2(0.), tap = vec2(0.);
          if (near > 0. && uAmount > .001){ wave = (rings(p, ${RINGS[0].map((v) => v.toFixed(2)).join(', ')}, uAmount, 1) + .8*rings(p + 5.3, ${RINGS[1].map((v) => v.toFixed(2)).join(', ')}, uAmount*.9, 2))*near; }
          if (near > 0.) for (int i = 0; i < ${HITS}; i++){ vec4 h = uHits[i]; if (h.w <= 0.) continue; vec2 o = p - h.xy; float r = length(o) + 1e-4, k = (r - h.z*.36)*32.; tap += o/r*sin(k*2.)*exp(-k*k*.35)*max(0., 1. - h.z*1.4)*smoothstep(0., .03, h.z)*h.w*2.2; } // 들린 방울은 굵어서 고리가 조금 더 크다
          vec2 wind = (vec2(vn(p*6. + uTime*vec2(1.6, .7)), vn(p*6. - uTime*vec2(.9, 1.3) + 8.)) - .5)*.02*mid; // 바람에 이는 잔물결
          vec2 n2 = mix(bump + wave*.05 + tap*.10, (wave + tap)*.21 + wind, water); vec3 N = normalize(vec3(n2.x, 1., n2.y));
          float rough = mix(mix(.27 - .05*uAmount, .6, grass), .03 + .07*(1. - near), water); alb *= 1. - .35*uAmount*(1. - grass); // 비가 셀수록 더 젖어 어둡고 번들거린다

          // 반사: 비친 그림을 물결만큼 밀어 읽고, 거칠면 위아래로 길게 번지게 읽는다
          float nv = max(dot(N, V), 0.); float fr = .02 + .98*pow(1. - nv, 5.); vec2 uv = gl_FragCoord.xy/uRes;
          vec2 right = vec2(-uFwd.y, uFwd.x); vec2 tilt = vec2(dot(n2, right), dot(n2, uFwd)); vec2 push = tilt/uTan*vec2(.75, .9);
          float spread = rough*rough*2.4 + rough*.09; float lod = max(0., log2(rough*rough*uRes.y*.10)); vec3 mir = vec3(0.); float ws = 0.;
          for (int i = -3; i <= 3; i++){ float t = float(i)/3.; float w = exp(-t*t*1.5); vec2 q = uv + push + vec2(0., t*spread); q = clamp(q, .002, .998); mir += textureLod(uMirror, q, lod).rgb*w; ws += w; }
          mir /= ws; mir = min(mir, vec3(20.));
          vec3 col = alb*(uAmbient + uFlashColor*uFlash*.5) + mir*fr*mix(mix(1.15, .16, grass), 1.25, water);

          // 가로등이 젖은 바닥을 비춘다
          for (int i = 0; i < ${LAMPS}; i++){
            vec3 L = uLampPos[i] - vW; float d2 = dot(L, L); L /= sqrt(d2); vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.), nl = max(dot(N, L), 0.);
            float lr = mix(rough, .17 + .12*uAmount, damp); float a = max(lr*lr, .012), a2 = a*a, q = nh*nh*(a2 - 1.) + 1.; float D = a2/(3.1416*q*q), vis = .25/max(mix(nl*nv, .5*(nl + nv), a), .03);
            float cone = smoothstep(-.1, .55, L.y); // 갓이 위와 옆을 가린다. 물 위(water)에서는 출렁이는 면들이 빛을 길게 늘인다
            if (grass > 0.) col += uLampColor[i]*cone/(d2 + .6)*step(.988, h21(floor(p*62.)))*fine*(.25 + vn(p*62. + uTime*1.3))*.5; // 풀 끝에 맺힌 물방울
            col += uLampColor[i]*cone/(d2 + .6)*nl*(alb*mix(1.7, 2.1, max(grass, curb)) + mix(1., .75, damp)*mix(1., .15, grass)*min(D*vis*fr, 5.));
          }
          gl_FragColor = vec4(fogged(lowMist(col, p, dist, uAmbient, mix(1., .45, grass)), dist), 1.);
        }`,
    }));
    this.mesh.frustumCulled = false;
  }
}
