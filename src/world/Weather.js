// 지금 날씨. 손잡이 값을 화면이 쓰는 숫자(비의 양 · 바람 · 안개 · 젖음)로 바꾸고, 시간에 따라 쌓이는 값을 맡는다.
import * as THREE from 'three';
import { skyAt } from './palette.js';

const smooth = (v, to, dt, sec) => v + (to - v) * (1 - Math.exp(-dt / sec));

export class Weather {
  constructor() {
    this.time = 0; this.fall = 0; // 방울이 떨어진 거리(속도 1m/s 로 친 값). 속도를 바꿔도 자리가 튀지 않게 쌓는다
    this.density = 0.5; this.speed = 1; this.wind = 0; this.gust = 0; this.hour = 12; this.ready = false;
    this.windVec = new THREE.Vector3(); this.windTravel = new THREE.Vector3();
    this.zenith = new THREE.Color(); this.horizon = new THREE.Color(); this.fog = new THREE.Vector4(); this.lamp = 1; this.light = 0;
    this.pool = 0.5; // 물웅덩이가 찬 정도
  }

  update(dt, p, gust) {
    const now = !this.ready; this.ready = true;
    const ease = (v, to, sec) => (now ? to : smooth(v, to, dt, sec));
    this.time = (this.time + dt) % 3600; // 오래 켜 두어도 셰이더의 숫자가 거칠어지지 않게 한 시간마다 되돌린다
    this.density = ease(this.density, p.rainDensity, 0.9); this.speed = ease(this.speed, p.rainSpeed, 0.6); this.wind = ease(this.wind, p.windIntensity, 1.2);
    this.gust = ease(this.gust, gust, 0.15); this.hour = p.timeOfDay;
    const d = this.density;
    this.rate = d < 0.004 ? 0 : 0.95 * Math.exp(4.65 * d); // 시간당 mm. 가랑비 3, 보통비 10, 굵은비 25, 장대비 50, 장마비 100
    this.pool = ease(this.pool, d < 0.01 ? 0.3 : 0.36 + 0.5 * d, 9); // 웅덩이는 천천히 차고 천천히 빠진다
    this.fallRate = 0.82 + 0.24 * this.speed; // 실제 속도의 0.95~1.5배
    this.fall = (this.fall + dt * this.fallRate) % 3600;
    const u = 6.8 * this.wind * Math.max(0, 1 + 0.42 * this.gust); // m/s
    this.windVec.set(u, 0, u * 0.22); this.windTravel.addScaledVector(this.windVec, dt);
    if (Math.abs(this.windTravel.x) > 4096) this.windTravel.multiplyScalar(0);

    const s = skyAt(this.hour); const dark = 1 - 0.42 * d * d; // 비가 셀수록 구름이 두껍다
    this.zenith.setRGB(...s.zenith).multiplyScalar(dark); this.horizon.setRGB(...s.horizon).multiplyScalar(dark);
    this.lamp = Math.max(s.lamp, d > 0.8 ? (d - 0.8) * 1.5 * (1 - s.lamp) : 0); this.light = s.light * dark;
    const far = 0.0022 + 0.0002 * this.rate ** 0.95; // 비가 셀수록 먼 데가 하얗게 묻힌다
    this.fog.set(this.horizon.r * 0.92, this.horizon.g * 0.94, this.horizon.b, far);
  }
}
