// 브라우저 쪽 소리: 켜기 · 멈춤 · 취침 타이머 · 화면과 소식 주고받기. 소리 자체는 engine 폴더가 만든다.
import code from './worklet.js?bundle';
import { Conductor } from './engine/conductor.js';
import tapeInfo from './tapes/strasbourg.json';
import tapeUrl from './tapes/strasbourg.m4a?inline'; // 보통비의 바탕이 되는 실제 녹음
import shutInfo from './tapes/malvern.json';
import shutUrl from './tapes/malvern.m4a?inline'; // 창가: 방 안에서 들은 비
import openInfo from './tapes/sherwood.json';
import openUrl from './tapes/sherwood.m4a?inline'; // 창가: 열린 창으로 들은 비
import dropsInfo from './tapes/maribor.json';
import dropsUrl from './tapes/maribor.m4a?inline'; // 창가: 물방울
import { levels } from './engine/tape.js';

const FADE_IN = 1.5; const FADE_OUT = 0.45;
const NAMES = { rainDensity: 'density', rainSpeed: 'speed', windIntensity: 'wind', dropVolume: 'drop', thunderIntensity: 'thunder', volume: 'volume', sleepMode: 'sleep' };

// 아이폰: 무음 스위치를 켜 두어도 음악 앱처럼 들리게 한다. audioSession 이 없는 옛 버전은 소리 없는 음악을 하나 틀어 두어 같은 효과를 낸다
function keepAlive() {
  if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; return null; } catch { /* 아래 방법으로 */ } }
  if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))) return null;
  const n = 8000; const b = new Uint8Array(44 + n); const v = new DataView(b.buffer); const s = (o, t) => [...t].forEach((c, i) => { b[o + i] = c.charCodeAt(0); });
  s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
  const a = document.createElement('audio'); a.loop = true; a.setAttribute('playsinline', ''); a.src = `data:audio/wav;base64,${btoa(String.fromCharCode(...b))}`; return a;
}

// 압축된 녹음을 풀어 16비트로 줄인다(실수로 두면 메모리를 곱으로 쓴다). calm: 소리가 나는 중에는 화면이 멈칫하지 않게 조금씩 나눠서 한다
async function unpack(ctx, { gain, hits, slot, spots }, url, calm) {
  const b = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()); const n = b.length; const STEP = 1 << 18; const rest = () => calm && !document.hidden && new Promise((r) => setTimeout(r)); const t = { hits, slot, spots };
  for (const [c, side] of ['L', 'R'].entries()) { const x = b.getChannelData(Math.min(c, b.numberOfChannels - 1)); const y = t[side] = new Int16Array(n); for (let at = 0; at < n; at += STEP) { await rest(); for (let k = at; k < Math.min(n, at + STEP); k++) y[k] = Math.max(-32768, Math.min(32767, Math.round(x[k] * gain * 32767))); } }
  await rest(); t.rms = levels(t, ctx.sampleRate); return t;
}
const parts = (t) => [t.L.buffer, t.R.buffer]; // 옮겨 줄 메모리. 베끼지 않고 넘긴다

export class RainAudio {
  constructor({ seed = (Math.random() * 1e9) | 0 } = {}) {
    this.seed = seed; this.sent = {}; this.on = false; this.cut = false; this.busy = null; this.gust = 0; this.night = null; this.heard = 0;
    this.onStrike = () => {}; this.onHits = () => {}; this.onChange = () => {}; this.sleepAt = 0;
  }

  // on 은 사람이 켜 두었는가, cut 은 켜 두었는데 브라우저가 멈췄는가(이어폰을 빼거나 전화가 왔을 때)
  get sounding() { return this.on && !this.cut; }

  // 스스로 되살리지는 않는다. 이어폰을 뺐는데 스피커로 소리가 터지면 안 된다. 단추를 「소리 켜기」로 돌려 두고, 사람이 누르거나 브라우저가 이어 줄 때 서서히 다시 커진다
  watch() {
    const cut = this.on && this.ctx.state !== 'running'; if (cut === this.cut) return; this.cut = cut; if (navigator.mediaSession) navigator.mediaSession.playbackState = cut ? 'paused' : 'playing';
    if (cut) { const g = this.gain.gain; const t = this.ctx.currentTime; g.cancelScheduledValues(0); g.setValueAtTime(0, t); g.linearRampToValueAtTime(1, t + FADE_IN); } else this.plan();
    this.onChange();
  }

  // 화면이 소리에서 온 소식(돌풍 · 번개)을 믿어도 되는가
  get live() { return this.on && performance.now() - this.heard < 400; }

  listen(m) {
    this.heard = performance.now(); if (m.gust !== undefined) { this.gust = m.gust; this.night = m.night; } if (m.strike) this.onStrike(m.strike); if (m.hits) this.onHits(m.hits, Math.min(0.4, (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0))); // 소리가 귀에 닿을 때 맞춰 그리게 늦음을 알려 준다
  }

  async build() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); this.ctx = ctx; ctx.onstatechange = () => this.watch();
    this.gain = ctx.createGain(); this.gain.gain.value = 0; this.gain.connect(ctx.destination); const options = { seed: this.seed, params: this.sent };
    try {
      // 파일을 더블클릭해 열면 Blob 주소가 막히므로 글자를 그대로 담은 주소를 먼저 쓴다
      const blob = () => URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(`data:text/javascript;charset=utf-8,${encodeURIComponent(code)}`).catch(() => ctx.audioWorklet.addModule(blob()));
      this.node = new AudioWorkletNode(ctx, 'rain', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: options }); this.node.port.onmessage = (e) => this.listen(e.data); this.post = (m, move) => this.node.port.postMessage(m, move); this.kind = 'worklet';
    } catch { // 소리 전용 스레드를 못 쓰는 곳에서는 화면 스레드에서 돌린다
      const c = new Conductor(ctx.sampleRate, options, (m) => this.listen(m)); this.node = ctx.createScriptProcessor(4096, 0, 2); this.node.onaudioprocess = (e) => c.render(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1), 4096); this.post = (m) => c.set(m); this.kind = 'script';
    }
    await Promise.all([unpack(ctx, tapeInfo, tapeUrl).then((t) => { this.post({ tape: t }, parts(t)); this.tape = true; }, (e) => { this.tape = false; console.info('녹음을 풀지 못해 비를 모두 코드로 만든다', e); }), this.sent.indoor && this.loadPane()]);
    this.node.connect(this.gain); this.prop = keepAlive();
    if (navigator.mediaSession) { // 잠금 화면과 이어폰 단추
      if (window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: '빗소리', artist: 'Rain Simulator' });
      for (const [k, f] of [['play', () => this.play()], ['pause', () => this.pause()], ['stop', () => this.pause()]]) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* 없는 단추는 건너뛴다 */ }
    }
  }

  // 창가의 녹음 셋. 야외 소리를 늦추지 않게 소리가 난 뒤에 풀고, 그 전에 창가로 가면 그때 바로 푼다. 푸는 동안에는 엔진이 코드로 만든 비를 낸다
  loadPane() {
    this.paneBusy ??= (async () => {
      const t = {}; const calm = this.gain.gain.value > 0; for (const [k, info, url] of [['shut', shutInfo, shutUrl], ['open', openInfo, openUrl], ['drops', dropsInfo, dropsUrl]]) t[k] = await unpack(this.ctx, info, url, calm);
      this.post({ windowTape: t }, Object.values(t).flatMap(parts)); this.pane = true;
    })().catch((e) => { this.pane = false; console.info('창가 녹음을 풀지 못해 창가의 비를 코드로 만든다', e); });
    return this.paneBusy;
  }

  ramp(to, sec) { const g = this.gain.gain; const t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + sec); }

  async play() {
    if (this.sounding) return; const back = this.cut; this.on = true; this.onChange();
    this.busy ??= this.build(); await this.busy; if (!this.on) return;
    this.prop?.play().catch(() => {}); await this.ctx.resume(); if (!this.on || back) return; // 끊겼다 이어지는 것은 watch 가 맡는다
    this.ramp(1, FADE_IN); this.plan(); if (navigator.mediaSession) navigator.mediaSession.playbackState = 'playing'; setTimeout(() => this.on && this.loadPane(), FADE_IN * 1000);
  }

  async pause() {
    if (!this.on) return; this.on = false; this.cut = false; this.sleepAt = 0; this.onChange(); await this.busy; this.ramp(0, FADE_OUT); this.prop?.pause(); if (navigator.mediaSession) navigator.mediaSession.playbackState = 'paused';
    clearTimeout(this.off); this.off = setTimeout(() => { if (!this.on) this.ctx.suspend(); }, FADE_OUT * 1000 + 80);
  }

  toggle() { return this.sounding ? this.pause() : this.play(); }

  // 취침 타이머. 줄어드는 곡선을 소리 시계에 미리 걸어 두어 화면이 꺼져도 제때 조용해진다
  sleep(minutes) { this.sleepAt = minutes ? Date.now() + minutes * 60000 : 0; if (this.on && this.busy) this.busy.then(() => { this.ramp(1, 0.3); this.plan(); }); this.onChange(); }

  plan() {
    clearTimeout(this.nap); if (!this.sleepAt) return; const left = Math.max(0.5, (this.sleepAt - Date.now()) / 1000); const fade = Math.min(30, left * 0.5); const t = this.ctx.currentTime; const g = this.gain.gain;
    g.setValueAtTime(1, t + Math.max(FADE_IN, left - fade)); g.linearRampToValueAtTime(0, t + left); this.nap = setTimeout(() => { if (this.sleepAt && Date.now() >= this.sleepAt - 500) this.pause(); }, left * 1000 + 100);
  }

  // 바뀐 값만 보낸다
  set(params) {
    const m = {}; for (const [k, to] of Object.entries(NAMES)) if (params[k] !== undefined && this.sent[to] !== params[k]) m[to] = this.sent[to] = params[k];
    const indoor = params.sceneMode === 'window' ? 1 : 0; if (this.sent.indoor !== indoor) m.indoor = this.sent.indoor = indoor;
    if (this.post && Object.keys(m).length) this.post(m); if (this.post && m.indoor) this.loadPane();
  }

  quiet(v) { this.post?.({ quiet: v }); }
}
