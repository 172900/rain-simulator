// 녹음 범위와 견주기. 「범위 안 = 좋은 소리」가 아니라 「범위 밖 = 무엇이 다른가」를 알려 주는 자다.
import fs from 'node:fs';
import { OCTAVES } from './stats.mjs';

export const KEYS = ['kurt', 'burst', 'envKurt', 'envCv', 'near', 'far', 'slow', 'flutter100', 'flutter1s', 'lrLow', 'lrMid', 'lrHigh'];
export const LABEL = {
  burst: '튀는 정도(5ms 상위 0.5%, dB)', envKurt: '음역마다 튀는 정도(첨도)', envCv: '음역마다 출렁임', near: '이웃 음역이 같이 움직임', far: '먼 음역이 같이 움직임',
  slow: '느린 출렁임 몫(1~4Hz)', flutter100: '100ms 음량 흔들림(dB)', flutter1s: '1초 음량 흔들림(dB)', lrLow: '좌우 상관 60~250Hz', lrMid: '좌우 상관 250~1k', lrHigh: '좌우 상관 1k~8k', kurt: '파형 첨도(500~8k)',
};
const file = new URL('./reference.json', import.meta.url);
export const REFERENCE = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const SLACK = { burst: 0.5, envKurt: 0.05, envCv: 0.002, near: 0.01, far: 0.01, slow: 0.004, flutter100: 0.05, flutter1s: 0.1, kurt: 0.05, lrLow: 0.05, lrMid: 0.05, lrHigh: 0.05 };
const JUDGED = ['burst', 'envKurt', 'envCv', 'near', 'slow', 'flutter100'];

export function rangeOf(scene, key, i) {
  const v = Object.values(REFERENCE[scene]).map((o) => (i === undefined ? o[key] : o[key][i]));
  return [Math.min(...v), Math.max(...v)];
}

export function compare(s, scene) {
  const rows = [];
  for (let i = 1; i < 9; i++) {
    if (i === 4) continue;
    const [a, b] = rangeOf(scene, 'shape', i);
    rows.push({ name: `${OCTAVES[i]}Hz 세기(1kHz 대비 dB)`, value: s.shape[i], lo: a, hi: b, slack: 1, judged: true, digits: 1 });
  }
  for (const k of KEYS) {
    if (k === 'kurt') continue;
    const [a, b] = rangeOf(scene, k);
    rows.push({ name: LABEL[k], key: k, value: s[k], lo: a, hi: b, slack: SLACK[k], judged: JUDGED.includes(k), digits: 2 });
  }
  for (const r of rows) r.off = r.value < r.lo - r.slack ? r.value - r.lo : r.value > r.hi + r.slack ? r.value - r.hi : 0;
  return rows;
}

export const misses = (rows) => rows.filter((r) => r.judged && r.off !== 0).length;

export function table(rows) {
  return rows.map((r) => `  ${r.off === 0 ? '안' : r.off < 0 ? '낮음' : '높음'}\t${r.value.toFixed(r.digits)}\t(녹음 ${r.lo.toFixed(r.digits)} ~ ${r.hi.toFixed(r.digits)})\t${r.name}${r.judged ? '' : ' · 참고'}`).join('\n');
}
