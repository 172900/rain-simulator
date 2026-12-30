// 조작판. 손잡이 이름과 프리셋, 항목마다 붙는 설명.
import { Pane } from 'tweakpane';
import { createTips } from './tips.js';

export const DEFAULT_PRESET = 'rain';
export const PRESETS = {
  lightRain: { label: '가랑비', rainDensity: 0.25, windIntensity: 0.1, rainSpeed: 0.8, thunderIntensity: 0 },
  rain: { label: '보통비', rainDensity: 0.5, windIntensity: 0.2, rainSpeed: 1.0, thunderIntensity: 0.1 },
  heavyRain: { label: '굵은비', rainDensity: 0.7, windIntensity: 0.4, rainSpeed: 1.5, thunderIntensity: 0.3 },
  downpour: { label: '장대비', rainDensity: 0.85, windIntensity: 0.6, rainSpeed: 2.0, thunderIntensity: 0.6 },
  monsoon: { label: '장마비', rainDensity: 1.0, windIntensity: 0.9, rainSpeed: 2.8, thunderIntensity: 0.9 },
};
const KNOBS = ['rainDensity', 'windIntensity', 'rainSpeed', 'thunderIntensity'];

// 마우스를 올리면 나오는 설명. 무엇이 달라지는지(소리 · 화면)를 적는다
const TIPS = {
  power: '빗소리와 천둥 소리를 켜고 끕니다. 화면의 비는 그대로 내립니다. M 키로도 됩니다.',
  volume: '모든 소리의 크기를 바꿉니다. 0이면 들리지 않습니다. 화면은 그대로입니다.',
  nature: '켜 두면 비의 양과 천둥이 맞춰 둔 값 둘레에서 스스로 천천히 오르내립니다. 소리와 화면이 함께 바뀌고, 큰 천둥이 가까이에서 치지 않습니다.',
  sleep: '고른 시간이 되면 소리가 서서히 작아지다 꺼집니다. 화면은 그대로입니다. 걸면 소리와 자연 모드가 함께 켜집니다.',
  scene: '비 오는 공원길과 창가 책상 가운데 고릅니다. 화면과 소리가 함께 바뀝니다.',
  kind: '가랑비부터 장마비까지 고릅니다. 비의 양, 빗줄기 빠르기, 바람, 천둥이 한 번에 맞춰지고 소리와 화면이 함께 바뀝니다.',
  density: '비가 얼마나 많이 내리는지 정합니다. 올리면 빗소리가 커지고 화면에도 비가 많아집니다. 0이면 비가 그칩니다.',
  speed: '화면의 빗줄기가 떨어지는 빠르기를 바꿉니다. 올리면 빗소리도 조금 세집니다.',
  wind: '바람의 세기를 정합니다. 올리면 바람 소리가 커지고 화면의 빗줄기가 더 기웁니다. 창가에서는 유리에 물방울이 더 많이 맺힙니다.',
  thunder: '번개와 천둥이 얼마나 자주, 가까이 치는지 정합니다. 소리와 화면이 함께 바뀝니다. 0이면 치지 않습니다.',
  drop: '야외에서 가까이 떨어지는 빗방울 소리의 크기를 바꿉니다. 화면에서 그 방울이 튀는 모습도 조금 달라집니다. 창가의 소리는 그대로입니다.',
  now: '켜 두면 화면의 하늘과 불빛이 지금 시각을 따라갑니다. 소리는 그대로입니다.',
  clock: '화면의 시각을 직접 정합니다. 하늘빛과 가로등이 바뀌고 소리는 그대로입니다. 움직이면 「지금 시각」이 꺼집니다.',
  saver: '화면을 1초에 30장까지만 그려 배터리를 아낍니다. 움직임이 덜 매끄러워지고 소리는 그대로입니다.',
  fold: '누르면 조작판을 접거나 폅니다. 소리와 화면은 그대로입니다.',
};

export function createPanel(params, audio, { onReset } = {}) {
  const pane = new Pane({ title: '비 조절' }); const list = (o) => Object.entries(o).map(([value, text]) => ({ text, value }));
  const tips = createTips(pane.element); const tell = (blade, key) => { tips.add(blade.element, TIPS[key]); return blade; };
  let refreshing = false; // refresh 도 change 를 부른다. 사람이 움직인 것과 가려야 「지금 시각」이 저절로 꺼지지 않는다
  const refresh = () => { refreshing = true; pane.refresh(); refreshing = false; };

  const power = tell(pane.addButton({ title: '소리 켜기' }), 'power'); power.on('click', () => audio.toggle());
  tell(pane.addBinding(params, 'volume', { label: '음량', min: 0, max: 1, step: 0.01 }), 'volume');
  // 자연 모드: 비의 양과 천둥이 스스로 천천히 오르내린다. 취침 타이머를 걸면 함께 켜지고, 따로 끌 수 있다
  tell(pane.addBinding(params, 'sleepMode', { label: '자연 모드' }), 'nature').on('change', (e) => { if (!refreshing && e.value && !audio.sounding) audio.play(); });
  const nap = { minutes: 0 }; const sleep = tell(pane.addBinding(nap, 'minutes', { label: '취침 타이머', options: { 끔: 0, '15분': 15, '30분': 30, '1시간': 60, '2시간': 120 } }), 'sleep');
  sleep.on('change', (e) => { if (refreshing) return; if (e.value) { params.sleepMode = true; refresh(); } audio.sleep(e.value); if (e.value && !audio.sounding) audio.play(); });
  audio.onChange = () => { power.title = audio.sounding ? '소리 멈춤' : '소리 켜기'; if (!audio.sleepAt && nap.minutes) { nap.minutes = 0; refresh(); } };
  pane.addBlade({ view: 'separator' });

  tell(pane.addBlade({ view: 'list', label: '장면', options: list({ outdoor: '야외', window: '창가 책상' }), value: params.sceneMode }), 'scene').on('change', (e) => { params.sceneMode = e.value; });
  tell(pane.addBlade({ view: 'list', label: '비 종류', options: list(Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, v.label]))), value: DEFAULT_PRESET }), 'kind').on('change', (e) => { for (const k of KNOBS) params[k] = PRESETS[e.value][k]; refresh(); });
  tell(pane.addBinding(params, 'rainDensity', { label: '비의 양', min: 0, max: 1, step: 0.01 }), 'density');
  tell(pane.addBinding(params, 'rainSpeed', { label: '빗줄기 빠르기', min: 0.5, max: 3, step: 0.1 }), 'speed');
  tell(pane.addBinding(params, 'windIntensity', { label: '바람', min: 0, max: 1, step: 0.01 }), 'wind');
  tell(pane.addBinding(params, 'thunderIntensity', { label: '천둥', min: 0, max: 1, step: 0.01 }), 'thunder');
  tell(pane.addBinding(params, 'dropVolume', { label: '방울 소리', min: 0, max: 1, step: 0.01 }), 'drop');
  pane.addBlade({ view: 'separator' });

  tell(pane.addBinding(params, 'autoTime', { label: '지금 시각' }), 'now');
  const clock = (v) => { const m = Math.round(v * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  tell(pane.addBinding(params, 'timeOfDay', { label: '시각', min: 0, max: 24, step: 0.25, format: clock }), 'clock').on('change', () => { if (refreshing || !params.autoTime) return; params.autoTime = false; refresh(); });
  tell(pane.addBinding(params, 'saver', { label: '절전 (30fps)' }), 'saver');
  tips.add(pane.element.querySelector('.tp-rotv_b'), TIPS.fold);
  if (matchMedia('(max-width: 720px), (max-height: 480px)').matches) pane.expanded = false;
  return { pane, refresh, onReset };
}
