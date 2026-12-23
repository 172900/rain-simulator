import { Pane } from 'tweakpane';

export const DEFAULT_PRESET = 'rain';

export const PRESETS = {
  lightRain:  { rainDensity: 0.25, windIntensity: 0.1,  rainSpeed: 0.8, thunderIntensity: 0 },
  rain:       { rainDensity: 0.5,  windIntensity: 0.2,  rainSpeed: 1.0, thunderIntensity: 0.1 },
  heavyRain:  { rainDensity: 0.7,  windIntensity: 0.4,  rainSpeed: 1.5, thunderIntensity: 0.3 },
  downpour:   { rainDensity: 0.85, windIntensity: 0.6,  rainSpeed: 2.0, thunderIntensity: 0.6 },
  monsoon:    { rainDensity: 1.0,  windIntensity: 0.9,  rainSpeed: 2.8, thunderIntensity: 0.9 },
};

const PRESET_LABELS = {
  lightRain: '가랑비',
  rain:      '보통비',
  heavyRain: '굵은비',
  downpour:  '장대비',
  monsoon:   '장마비',
};

export function createControlPanel(params, onSceneChange) {
  const pane = new Pane({ title: 'Rain Controls' });
  // refresh 도 change 를 부른다. 사람이 시간을 움직인 것과 가려야 Auto Time 이 꺼지지 않는다
  let refreshing = false;

  // --- Scene Mode ---
  pane.addBlade({
    view: 'list',
    label: 'Scene',
    options: [
      { text: '야외', value: 'outdoor' },
      { text: '창가 책상', value: 'window' },
    ],
    value: 'outdoor',
  }).on('change', (ev) => {
    params.sceneMode = ev.value;
  });

  pane.addBlade({ view: 'separator' });

  // --- Rain Type ---
  pane.addBlade({
    view: 'list',
    label: 'Rain Type',
    options: Object.keys(PRESETS).map((key) => ({
      text: PRESET_LABELS[key],
      value: key,
    })),
    value: DEFAULT_PRESET,
  }).on('change', (ev) => {
    const preset = PRESETS[ev.value];
    params.rainDensity = preset.rainDensity;
    params.windIntensity = preset.windIntensity;
    params.rainSpeed = preset.rainSpeed;
    params.thunderIntensity = preset.thunderIntensity;
    refreshing = true;
    pane.refresh();
    refreshing = false;
  });

  pane.addBlade({ view: 'separator' });

  pane.addBinding(params, 'rainDensity', {
    label: 'Rain Density',
    min: 0,
    max: 1,
    step: 0.01,
  });

  pane.addBinding(params, 'windIntensity', {
    label: 'Wind Intensity',
    min: 0,
    max: 1,
    step: 0.01,
  });

  pane.addBinding(params, 'rainSpeed', {
    label: 'Rain Speed',
    min: 0.5,
    max: 3.0,
    step: 0.1,
  });

  pane.addBinding(params, 'dropVolume', {
    label: 'Drop Sound',
    min: 0,
    max: 1,
    step: 0.01,
  });

  pane.addBinding(params, 'thunderIntensity', {
    label: 'Thunder',
    min: 0,
    max: 1,
    step: 0.01,
  });

  // --- Time of Day ---
  pane.addBlade({ view: 'separator' });

  pane.addBinding(params, 'autoTime', {
    label: 'Auto Time',
  });

  const timeBinding = pane.addBinding(params, 'timeOfDay', {
    label: 'Time',
    min: 0,
    max: 24,
    step: 0.5,
    format: (v) => {
      const h = Math.floor(v);
      const m = Math.round((v - h) * 60);
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    },
  });

  timeBinding.on('change', () => {
    if (refreshing) return;
    params.autoTime = false;
    refreshing = true;
    pane.refresh();
    refreshing = false;
  });

  return pane;
}
