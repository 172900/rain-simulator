// 조작판. 손잡이 이름과 프리셋, 켜 두기 단추.
import { Pane } from 'tweakpane';
import strasbourg from '../audio/tapes/strasbourg.json';
import toulon from '../audio/tapes/toulon.json';
import { WINDOW } from '../audio/window.js';

export const DEFAULT_PRESET = 'rain';
export const PRESETS = {
  lightRain: { label: '가랑비', rainDensity: 0.25, windIntensity: 0.1, rainSpeed: 0.8, thunderIntensity: 0 },
  rain: { label: '보통비', rainDensity: 0.5, windIntensity: 0.2, rainSpeed: 1.0, thunderIntensity: 0.1 },
  heavyRain: { label: '굵은비', rainDensity: 0.7, windIntensity: 0.4, rainSpeed: 1.5, thunderIntensity: 0.3 },
  downpour: { label: '장대비', rainDensity: 0.85, windIntensity: 0.6, rainSpeed: 2.0, thunderIntensity: 0.6 },
  monsoon: { label: '장마비', rainDensity: 1.0, windIntensity: 0.9, rainSpeed: 2.8, thunderIntensity: 0.9 },
};
const KNOBS = ['rainDensity', 'windIntensity', 'rainSpeed', 'thunderIntensity'];

// 쓴 녹음의 이름 · 만든 이 · 출처 · 라이선스. 창가 녹음은 창가에서 그 녹음을 낼 때만 적는다
const TAPES = WINDOW === 'tape' ? [strasbourg, toulon] : [strasbourg];
function openCredits() {
  const box = document.createElement('dialog'); box.id = 'credits'; const row = (name, text, href) => { const p = document.createElement('p'); const b = document.createElement('b'); b.textContent = name; let t = document.createTextNode(text); if (href) { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.append(t); t = a; } p.append(b, t); box.append(p); };
  const h = document.createElement('h2'); h.textContent = '쓴 녹음'; const what = document.createElement('p'); what.textContent = WINDOW === 'tape' ? '야외의 보통비와 창가의 비는 아래 녹음을 이어 붙인 것입니다. 장마비 · 바람 · 천둥은 코드로 만듭니다.' : '야외의 보통비는 아래 녹음을 이어 붙인 것입니다. 장마비 · 창가의 비 · 바람 · 천둥은 코드로 만듭니다.'; box.append(h, what);
  for (const t of TAPES) { row('제목', t.title); row('녹음', t.creator); row('출처', t.page, t.page); row('라이선스', t.license, t.licenseUrl); row('고친 점', t === strasbourg ? '50초를 잘라 음량을 고르게 하고 압축했습니다.' : '52초를 잘라 튀는 방울을 눕히고 음량을 고르게 한 뒤 압축했습니다.'); }
  const close = document.createElement('button'); close.textContent = '닫기'; close.onclick = () => box.close(); box.append(close); box.onclose = () => box.remove(); box.onclick = (e) => { if (e.target === box) box.close(); }; document.body.append(box); box.showModal();
}

export function createPanel(params, audio, { onReset } = {}) {
  const pane = new Pane({ title: '비 조절' }); const list = (o) => Object.entries(o).map(([value, text]) => ({ text, value }));
  let refreshing = false; // refresh 도 change 를 부른다. 사람이 움직인 것과 가려야 「지금 시각」이 저절로 꺼지지 않는다
  const refresh = () => { refreshing = true; pane.refresh(); refreshing = false; };

  const power = pane.addButton({ title: '소리 켜기' }); power.on('click', () => audio.toggle());
  pane.addBinding(params, 'volume', { label: '음량', min: 0, max: 1, step: 0.01 });
  const nap = { minutes: 0 }; const sleep = pane.addBinding(nap, 'minutes', { label: '취침 타이머', options: { 끔: 0, '15분': 15, '30분': 30, '1시간': 60, '2시간': 120 } });
  sleep.on('change', (e) => { if (refreshing) return; audio.sleep(e.value); if (e.value && !audio.sounding) audio.play(); });
  audio.onChange = () => { power.title = audio.sounding ? '소리 멈춤' : '소리 켜기'; if (!audio.sleepAt && nap.minutes) { nap.minutes = 0; refresh(); } };
  pane.addBlade({ view: 'separator' });

  pane.addBlade({ view: 'list', label: '장면', options: list({ outdoor: '야외', window: '창가 책상' }), value: params.sceneMode }).on('change', (e) => { params.sceneMode = e.value; });
  pane.addBlade({ view: 'list', label: '비 종류', options: list(Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, v.label]))), value: DEFAULT_PRESET }).on('change', (e) => { for (const k of KNOBS) params[k] = PRESETS[e.value][k]; refresh(); });
  pane.addBinding(params, 'rainDensity', { label: '비의 양', min: 0, max: 1, step: 0.01 });
  pane.addBinding(params, 'rainSpeed', { label: '빗줄기 빠르기', min: 0.5, max: 3, step: 0.1 });
  pane.addBinding(params, 'windIntensity', { label: '바람', min: 0, max: 1, step: 0.01 });
  pane.addBinding(params, 'thunderIntensity', { label: '천둥', min: 0, max: 1, step: 0.01 });
  pane.addBinding(params, 'dropVolume', { label: '방울 소리', min: 0, max: 1, step: 0.01 });
  pane.addBlade({ view: 'separator' });

  pane.addBinding(params, 'autoTime', { label: '지금 시각' });
  const clock = (v) => { const m = Math.round(v * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  pane.addBinding(params, 'timeOfDay', { label: '시각', min: 0, max: 24, step: 0.25, format: clock }).on('change', () => { if (refreshing || !params.autoTime) return; params.autoTime = false; refresh(); });
  pane.addBinding(params, 'saver', { label: '절전 (30fps)' });
  pane.addButton({ title: '쓴 녹음' }).on('click', openCredits);
  if (matchMedia('(max-width: 720px), (max-height: 480px)').matches) pane.expanded = false;
  return { pane, refresh, onReset };
}
