// 1km 를 기준으로 한 천둥 크기. 식의 모양은 hold-please(MIT) 를 따랐다
function thunderLevel(dist) {
  return Math.pow((1 + dist / 300) / (1 + 1000 / 300), -0.9);
}

const LIMITER_RANGE = 4; // 막이가 받아 주는 최대 크기(+12dBFS)
const DROP_LOOKAHEAD = 0.12; // 방울을 몇 초 앞서 예약하나

function createLimiterCurve() {
  const n = 4097;
  const curve = new Float32Array(n);
  const knee = 0.5;
  const ceil = 0.944; // -0.5dBFS
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * LIMITER_RANGE;
    const a = Math.abs(x);
    const y = a <= knee ? a : knee + (ceil - knee) * Math.tanh((a - knee) / (ceil - knee));
    curve[i] = Math.sign(x) * y;
  }
  return curve;
}

export class RainAudio {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.prevDensity = -1;
    this.prevWind = -1;
    this.prevDropVol = -1;
    this.prevSpeed = -1;
    this.prevScene = null;
    this.nextDropAt = 0;
    this.lfoPhase = 0;
    this.currentSpeed = 1.0;
  }

  async start() {
    if (this.started) return;

    this.ctx = new AudioContext();
    const sr = this.ctx.sampleRate;

    // ============================================================
    //  Master bus: occlusion filter for indoor/outdoor switching
    // ============================================================
    this.masterGain = this.ctx.createGain();
    // 첫 소리가 갑자기 나지 않게 1.5초에 걸쳐 키운다
    this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
    this.masterGain.gain.linearRampToValueAtTime(1, this.ctx.currentTime + 1.5);

    // 출력 막이: -6dB 까지는 그대로 두고 그 위만 tanh 로 눌러 -0.5dBFS 를 넘지 않게 한다
    this.limiterIn = this.ctx.createGain();
    this.limiterIn.gain.value = 1 / LIMITER_RANGE;
    this.limiter = this.ctx.createWaveShaper();
    this.limiter.curve = createLimiterCurve();
    this.limiterIn.connect(this.limiter);
    this.limiter.connect(this.ctx.destination);

    // Low-pass filter simulating sound through glass/walls
    this.occlusionFilter = this.ctx.createBiquadFilter();
    this.occlusionFilter.type = 'lowpass';
    this.occlusionFilter.frequency.value = 20000; // wide open (outdoor)
    this.occlusionFilter.Q.value = 0.5;

    // Short reverb for indoor resonance
    this.indoorConvolver = this.ctx.createConvolver();
    this.indoorConvolver.buffer = this.createReverbIR(sr, 0.4);
    this.indoorReverbGain = this.ctx.createGain();
    this.indoorReverbGain.gain.value = 0; // off by default (outdoor)

    // Master routing: masterGain -> occlusionFilter -> destination
    //                 masterGain -> convolver -> reverbGain -> destination
    this.masterGain.connect(this.occlusionFilter);
    this.occlusionFilter.connect(this.limiterIn);
    this.masterGain.connect(this.indoorConvolver);
    this.indoorConvolver.connect(this.indoorReverbGain);
    this.indoorReverbGain.connect(this.limiterIn);

    // ============================================================
    //  Rain noise layers (routed to masterGain)
    // ============================================================

    // === Layer 1: High — light patter ===
    const highBuf = this.createNoiseBuffer(sr * 2);
    this.highNoise = this.ctx.createBufferSource();
    this.highNoise.buffer = highBuf;
    this.highNoise.loop = true;

    this.highFilter = this.ctx.createBiquadFilter();
    this.highFilter.type = 'bandpass';
    this.highFilter.frequency.value = 6000;
    this.highFilter.Q.value = 0.4;

    this.highGain = this.ctx.createGain();
    this.highGain.gain.value = 0.15;

    this.highNoise.connect(this.highFilter);
    this.highFilter.connect(this.highGain);
    this.highGain.connect(this.masterGain);

    // === Layer 2: Mid — rain body ===
    const midBuf = this.createNoiseBuffer(sr * 2);
    this.midNoise = this.ctx.createBufferSource();
    this.midNoise.buffer = midBuf;
    this.midNoise.loop = true;

    this.midFilter = this.ctx.createBiquadFilter();
    this.midFilter.type = 'bandpass';
    this.midFilter.frequency.value = 1500;
    this.midFilter.Q.value = 0.3;

    this.midGain = this.ctx.createGain();
    this.midGain.gain.value = 0.2;

    this.midNoise.connect(this.midFilter);
    this.midFilter.connect(this.midGain);
    this.midGain.connect(this.masterGain);

    // === Layer 3: Low — rumble ===
    const lowBuf = this.createNoiseBuffer(sr * 2);
    this.lowNoise = this.ctx.createBufferSource();
    this.lowNoise.buffer = lowBuf;
    this.lowNoise.loop = true;

    this.lowFilter = this.ctx.createBiquadFilter();
    this.lowFilter.type = 'lowpass';
    this.lowFilter.frequency.value = 400;
    this.lowFilter.Q.value = 0.5;

    this.lowGain = this.ctx.createGain();
    this.lowGain.gain.value = 0;

    this.lowNoise.connect(this.lowFilter);
    this.lowFilter.connect(this.lowGain);
    this.lowGain.connect(this.masterGain);

    // ============================================================
    //  Wind layers (routed to masterGain)
    // ============================================================

    // === Wind layer 1: low whoosh ===
    const windLowBuf = this.createNoiseBuffer(sr * 3);
    this.windLowNoise = this.ctx.createBufferSource();
    this.windLowNoise.buffer = windLowBuf;
    this.windLowNoise.loop = true;

    this.windLowFilter = this.ctx.createBiquadFilter();
    this.windLowFilter.type = 'bandpass';
    this.windLowFilter.frequency.value = 250;
    this.windLowFilter.Q.value = 0.5;

    this.windLowGain = this.ctx.createGain();
    this.windLowGain.gain.value = 0;

    this.windLowNoise.connect(this.windLowFilter);
    this.windLowFilter.connect(this.windLowGain);
    this.windLowGain.connect(this.masterGain);

    // === Wind layer 2: mid howl ===
    const windMidBuf = this.createNoiseBuffer(sr * 3);
    this.windMidNoise = this.ctx.createBufferSource();
    this.windMidNoise.buffer = windMidBuf;
    this.windMidNoise.loop = true;

    this.windMidFilter = this.ctx.createBiquadFilter();
    this.windMidFilter.type = 'bandpass';
    this.windMidFilter.frequency.value = 800;
    this.windMidFilter.Q.value = 0.8;

    this.windMidGain = this.ctx.createGain();
    this.windMidGain.gain.value = 0;

    this.windMidNoise.connect(this.windMidFilter);
    this.windMidFilter.connect(this.windMidGain);
    this.windMidGain.connect(this.masterGain);

    // === Wind layer 3: high whistle ===
    const windHighBuf = this.createNoiseBuffer(sr * 3);
    this.windHighNoise = this.ctx.createBufferSource();
    this.windHighNoise.buffer = windHighBuf;
    this.windHighNoise.loop = true;

    this.windHighFilter = this.ctx.createBiquadFilter();
    this.windHighFilter.type = 'bandpass';
    this.windHighFilter.frequency.value = 3000;
    this.windHighFilter.Q.value = 1.5;

    this.windHighGain = this.ctx.createGain();
    this.windHighGain.gain.value = 0;

    this.windHighNoise.connect(this.windHighFilter);
    this.windHighFilter.connect(this.windHighGain);
    this.windHighGain.connect(this.masterGain);

    // ============================================================
    //  Granular drop impact bus (with stereo panning)
    // ============================================================
    this.dropGain = this.ctx.createGain();
    this.dropGain.gain.value = 0.5;

    this.dropCompressor = this.ctx.createDynamicsCompressor();
    this.dropCompressor.threshold.value = -24;
    this.dropCompressor.ratio.value = 6;
    this.dropCompressor.knee.value = 10;

    this.dropGain.connect(this.dropCompressor);
    this.dropCompressor.connect(this.masterGain);

    // Pre-generate short noise buffers for drop impacts
    this.shortNoiseBufs = [];
    for (let i = 0; i < 4; i++) {
      this.shortNoiseBufs.push(this.createNoiseBuffer(Math.floor(sr * 0.08)));
    }

    // Pre-generate thunder noise buffers
    this.thunderBodyBuf = this.createNoiseBuffer(Math.floor(sr * 3));
    this.thunderTailBuf = this.createPinkNoiseBuffer(Math.floor(sr * 10));

    // Outdoor reverb IR (moderate decay for open-air thunder echo)
    this.thunderReverbBuf = this.createThunderReverbIR(sr, 2.0);

    // ============================================================
    //  Start all continuous layers
    // ============================================================
    this.highNoise.start();
    this.midNoise.start();
    this.lowNoise.start();
    this.windLowNoise.start();
    this.windMidNoise.start();
    this.windHighNoise.start();
    this.started = true;
  }

  createNoiseBuffer(length) {
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // Pink noise buffer (1/f spectrum — more natural rumble)
  createPinkNoiseBuffer(length) {
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  // Long outdoor reverb IR for thunder (open-air echo, slow decay)
  createThunderReverbIR(sampleRate, duration) {
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Multi-stage decay: fast initial, slow tail
        const earlyDecay = Math.exp(-t * 3);
        const lateDecay = Math.exp(-t * 0.8) * 0.3;
        const envelope = earlyDecay + lateDecay;
        // Sparse reflections (random gaps simulate open landscape)
        const sparse = Math.random() < (0.3 + t * 0.7) ? 1 : 0;
        data[i] = (Math.random() * 2 - 1) * envelope * sparse;
      }
    }
    return buffer;
  }

  // Generate simple reverb impulse response
  createReverbIR(sampleRate, duration) {
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        // Exponential decay with random noise = simple room reverb
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.5);
      }
    }
    return buffer;
  }

  // ============================================================
  //  Granular drop spawning — 3 types
  // ============================================================

  spawnDrop(at) {
    const isIndoor = this.currentScene === 'window';
    if (isIndoor) {
      // Indoor: glass taps + surface drops
      const r = Math.random();
      if (r < 0.5) {
        this.spawnGlassTap(at);
      } else if (r < 0.85) {
        this.spawnSurfaceDrop(at);
      } else {
        this.spawnTinDrop(at);
      }
    } else {
      // Outdoor: surface + tin
      if (Math.random() < 0.7) {
        this.spawnSurfaceDrop(at);
      } else {
        this.spawnTinDrop(at);
      }
    }
  }

  // Surface impact — noise burst "팟팟"
  spawnSurfaceDrop(now) {
    const ctx = this.ctx;
    const sp = this.currentSpeed; // 0.5 ~ 3.0
    const spN = (sp - 0.5) / 2.5; // normalized 0~1
    const duration = (0.015 + Math.random() * 0.025) / (0.8 + spN * 0.6);

    const buf = this.shortNoiseBufs[Math.floor(Math.random() * this.shortNoiseBufs.length)];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = (0.8 + Math.random() * 0.8) * (1 + spN * 0.4);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1500 + Math.random() * 3000 + spN * 1500;
    filter.Q.value = 0.6 + Math.random() * 0.8;

    const env = ctx.createGain();
    const vol = (0.03 + Math.random() * 0.04) * (0.8 + spN * 0.5);
    env.gain.setValueAtTime(vol, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    // Stereo panning — spread drops across left/right
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 1.4;

    src.connect(filter);
    filter.connect(env);
    env.connect(pan);
    pan.connect(this.dropGain);

    src.start(now);
    src.stop(now + duration + 0.01);
  }

  // Hard surface — sharp "틱틱"
  spawnTinDrop(now) {
    const ctx = this.ctx;
    const sp = this.currentSpeed;
    const spN = (sp - 0.5) / 2.5;

    const freq = (4000 + Math.random() * 5000) * (1 + spN * 0.3);
    const duration = (0.005 + Math.random() * 0.012) / (0.8 + spN * 0.5);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, now + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3000;
    filter.Q.value = 2 + Math.random() * 3;

    const env = ctx.createGain();
    const vol = (0.015 + Math.random() * 0.02) * (0.8 + spN * 0.5);
    env.gain.setValueAtTime(vol, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 1.6;

    osc.connect(filter);
    filter.connect(env);
    env.connect(pan);
    pan.connect(this.dropGain);
    osc.start(now);
    osc.stop(now + duration + 0.005);
  }

  // Glass tap — resonant clear "딱딱" (indoor only)
  spawnGlassTap(now) {
    const ctx = this.ctx;
    const spN = (this.currentSpeed - 0.5) / 2.5;

    const freq = (4000 + Math.random() * 2000) * (1 + spN * 0.2);
    const duration = (0.008 + Math.random() * 0.015) / (0.8 + spN * 0.4);

    // Noise burst through narrow resonant bandpass = glassy tap
    const buf = this.shortNoiseBufs[Math.floor(Math.random() * this.shortNoiseBufs.length)];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1.2 + Math.random() * 0.8;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 8 + Math.random() * 6; // narrow Q = glassy resonance

    const env = ctx.createGain();
    const vol = 0.02 + Math.random() * 0.025;
    env.gain.setValueAtTime(vol, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 1.0;

    src.connect(filter);
    filter.connect(env);
    env.connect(pan);
    pan.connect(this.dropGain);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  // ============================================================
  //  Per-frame update
  // ============================================================

  update(params, dt) {
    if (!this.started) return;

    const density = params.rainDensity;
    this.currentScene = params.sceneMode;

    // --- Scene occlusion (indoor vs outdoor) ---
    if (params.sceneMode !== this.prevScene) {
      this.prevScene = params.sceneMode;
      const now = this.ctx.currentTime;
      const t = now + 0.5; // slow crossfade

      if (params.sceneMode === 'window') {
        // Indoor: muffle through glass, add room reverb
        this.occlusionFilter.frequency.cancelScheduledValues(now);
        this.occlusionFilter.frequency.setValueAtTime(this.occlusionFilter.frequency.value, now);
        this.occlusionFilter.frequency.linearRampToValueAtTime(1200, t);

        this.indoorReverbGain.gain.cancelScheduledValues(now);
        this.indoorReverbGain.gain.setValueAtTime(this.indoorReverbGain.gain.value, now);
        this.indoorReverbGain.gain.linearRampToValueAtTime(0.15, t);
      } else {
        // Outdoor: open filter, no reverb
        this.occlusionFilter.frequency.cancelScheduledValues(now);
        this.occlusionFilter.frequency.setValueAtTime(this.occlusionFilter.frequency.value, now);
        this.occlusionFilter.frequency.linearRampToValueAtTime(20000, t);

        this.indoorReverbGain.gain.cancelScheduledValues(now);
        this.indoorReverbGain.gain.setValueAtTime(this.indoorReverbGain.gain.value, now);
        this.indoorReverbGain.gain.linearRampToValueAtTime(0, t);
      }
    }

    // --- LFO: organic modulation on mid/high layers ---
    this.lfoPhase += dt;
    const lfoSlow = Math.sin(this.lfoPhase * 0.3) * 0.5 + Math.sin(this.lfoPhase * 0.17) * 0.5;
    const lfoFast = Math.sin(this.lfoPhase * 0.8) * 0.3 + Math.sin(this.lfoPhase * 1.3) * 0.2;

    const speed = params.rainSpeed;
    const spN = (speed - 0.5) / 2.5; // 0~1
    this.currentSpeed = speed;

    // 빠른 비일수록 높은 층이 밝다. 흔들림은 그 위에 얹는다
    this.highFilter.frequency.value = 5000 + spN * 3000 + lfoSlow * 800;
    this.midFilter.frequency.value = (2000 - density * 1000) + lfoFast * 300;

    // --- 밀도나 속도가 바뀌면 세 층의 크기를 한 곳에서 다시 정한다 ---
    if (Math.abs(density - this.prevDensity) >= 0.001 || Math.abs(speed - this.prevSpeed) >= 0.01) {
      this.prevDensity = density;
      this.prevSpeed = speed;
      this._ramp(this.highGain.gain, density * 0.2 * (1 + spN * 0.5), 0.15);
      this._ramp(this.midGain.gain, density * 0.35, 0.15);
      this._ramp(this.lowGain.gain, Math.max(0, (density - 0.5 + spN * 0.3) * 0.5), 0.15);
    }

    // --- Update wind layers on wind change ---
    const wind = params.windIntensity;
    if (Math.abs(wind - this.prevWind) >= 0.001) {
      this.prevWind = wind;
      const now2 = this.ctx.currentTime;
      const t2 = now2 + 0.2;

      const windLowVol = wind * 0.25;
      this.windLowGain.gain.cancelScheduledValues(now2);
      this.windLowGain.gain.setValueAtTime(this.windLowGain.gain.value, now2);
      this.windLowGain.gain.linearRampToValueAtTime(windLowVol, t2);

      const windLowFreq = 200 + wind * 150;
      this.windLowFilter.frequency.cancelScheduledValues(now2);
      this.windLowFilter.frequency.setValueAtTime(this.windLowFilter.frequency.value, now2);
      this.windLowFilter.frequency.linearRampToValueAtTime(windLowFreq, t2);

      const windMidVol = Math.max(0, (wind - 0.2) * 0.3);
      this.windMidGain.gain.cancelScheduledValues(now2);
      this.windMidGain.gain.setValueAtTime(this.windMidGain.gain.value, now2);
      this.windMidGain.gain.linearRampToValueAtTime(windMidVol, t2);

      const windMidFreq = 600 + wind * 500;
      this.windMidFilter.frequency.cancelScheduledValues(now2);
      this.windMidFilter.frequency.setValueAtTime(this.windMidFilter.frequency.value, now2);
      this.windMidFilter.frequency.linearRampToValueAtTime(windMidFreq, t2);

      const windHighVol = Math.max(0, (wind - 0.5) * 0.15);
      this.windHighGain.gain.cancelScheduledValues(now2);
      this.windHighGain.gain.setValueAtTime(this.windHighGain.gain.value, now2);
      this.windHighGain.gain.linearRampToValueAtTime(windHighVol, t2);
    }

    // --- Update drop volume ---
    const dropVol = params.dropVolume !== undefined ? params.dropVolume : 0.5;
    if (Math.abs(dropVol - this.prevDropVol) >= 0.001) {
      this.prevDropVol = dropVol;
      const now3 = this.ctx.currentTime;
      const t3 = now3 + 0.15;
      this.dropGain.gain.cancelScheduledValues(now3);
      this.dropGain.gain.setValueAtTime(this.dropGain.gain.value, now3);
      this.dropGain.gain.linearRampToValueAtTime(dropVol, t3);
    }

    // --- 방울: 오디오 시계로 앞서 예약한다. 간격은 -ln(U)/rate (서로 상관없이 오는 사건의 간격) ---
    const speedMult = 0.6 + (speed / 3.0) * 0.8; // 0.5→0.73, 1.0→0.87, 3.0→1.4
    const dropsPerSecond = density * density * 90 * speedMult;
    const now = this.ctx.currentTime;
    if (this.nextDropAt < now) this.nextDropAt = now; // 멈췄다 돌아오면 밀린 방울은 버린다
    if (dropsPerSecond > 0) {
      while (this.nextDropAt < now + DROP_LOOKAHEAD) {
        this.spawnDrop(this.nextDropAt);
        this.nextDropAt += -Math.log(1 - Math.random()) / dropsPerSecond;
      }
    }
  }

  _ramp(param, value, seconds) {
    const now = this.ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + seconds);
  }

  // ============================================================
  //  Line Source Propagation Model Thunder
  //  Lightning channel = 20-25 segments, each emitting sound
  //  that arrives at the listener with distance-based delay,
  //  frequency absorption, and amplitude attenuation.
  // ============================================================

  playThunder(distance) {
    if (!this.started) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const distNorm = Math.min(distance / 5000, 1);

    // Stereo base position for this strike
    const basePan = (Math.random() - 0.5) * 1.4;

    // Outdoor reverb bus for this event
    const reverb = ctx.createConvolver();
    reverb.buffer = this.thunderReverbBuf;
    const reverbGain = ctx.createGain();
    // Low-pass the reverb tail for outdoor spaciousness
    const reverbLP = ctx.createBiquadFilter();
    reverbLP.type = 'lowpass';
    reverbLP.frequency.value = 300;
    reverbLP.Q.value = 0.3;
    reverbGain.gain.value = 0.2 + distNorm * 0.4;
    reverb.connect(reverbLP);
    reverbLP.connect(reverbGain);
    reverbGain.connect(this.masterGain);

    // --- Line source: 12-18 segments along the lightning channel ---
    const segCount = 12 + Math.floor(Math.random() * 7);
    // Lightning channel length: 400-1200m (compact for realistic 3-6s thunder)
    const channelLen = 400 + Math.random() * 800;

    for (let i = 0; i < segCount; i++) {
      const segT = i / (segCount - 1); // 0 (nearest point) → 1 (farthest)

      // Each segment's distance from listener
      // Nearest segment = base distance, farthest = base + channelLen
      const segDist = distance + segT * channelLen;
      const segDelay = segDist / 343; // arrival time
      const segStart = now + segDelay;
      const segDistNorm = Math.min(segDist / 8000, 1);

      // --- Physical air absorption filter per segment ---
      const absFilter = ctx.createBiquadFilter();
      if (segDist < 500) {
        // Very close: preserve highs, add presence
        absFilter.type = 'highshelf';
        absFilter.frequency.value = 2000;
        absFilter.gain.value = 4 * (1 - segDist / 500);
      } else {
        // Air absorbs highs: ~6dB/km above 1kHz
        absFilter.type = 'lowpass';
        const cutoff = Math.max(150, 2000 - (segDist / 1000) * 600);
        absFilter.frequency.value = cutoff;
        absFilter.Q.value = 0.4;
      }

      // Sub-bass emphasis for distant segments (25-150Hz weight)
      const subBoost = ctx.createBiquadFilter();
      subBoost.type = 'lowshelf';
      subBoost.frequency.value = 150;
      subBoost.gain.value = segDistNorm * 8; // up to +8dB bass boost

      // Per-segment panner: slight spread around base
      const segPan = ctx.createStereoPanner();
      segPan.pan.value = Math.max(-1, Math.min(1,
        basePan + (Math.random() - 0.5) * 0.4
      ));

      // Routing: source → absFilter → subBoost → segPan → masterGain
      //                                           segPan → reverb
      absFilter.connect(subBoost);
      subBoost.connect(segPan);
      segPan.connect(this.masterGain);
      segPan.connect(reverb);

      // All segments: body punch
      this._spawnThunderBody(ctx, segStart, segDist, segDistNorm, segT, absFilter);

      // Later segments (> 30%): rolling rumble tail
      if (segT > 0.3) {
        this._spawnThunderTail(ctx, segStart, segDist, segDistNorm, segT, absFilter);
      }
    }
  }

  // Segment body: 100-400Hz punch
  _spawnThunderBody(ctx, startTime, dist, distNorm, segT, output) {
    const src = ctx.createBufferSource();
    src.buffer = this.thunderBodyBuf;
    src.playbackRate.value = 0.25 + Math.random() * 0.2;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 80 + Math.random() * 120;
    bp.Q.value = 0.35;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400 - distNorm * 200;
    lp.Q.value = 0.5;

    const decay = 1.6 + distNorm * 0.8;
    const vol = (1.8 / (1 + distNorm * 1.5)) / Math.sqrt(20) * thunderLevel(dist);
    const attackTime = segT < 0.1 ? 0.08 + Math.random() * 0.04 : 0.03 + segT * 0.02;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(vol, startTime + attackTime);
    env.gain.setValueAtTime(vol, startTime + attackTime + 0.05);
    env.gain.linearRampToValueAtTime(vol * 0.6, startTime + decay * 0.3);
    env.gain.linearRampToValueAtTime(vol * 0.25, startTime + decay * 0.5);
    env.gain.linearRampToValueAtTime(vol * 0.08, startTime + decay * 0.7);
    env.gain.linearRampToValueAtTime(vol * 0.02, startTime + decay * 0.85);
    env.gain.linearRampToValueAtTime(vol * 0.003, startTime + decay * 0.95);
    env.gain.linearRampToValueAtTime(0.0001, startTime + decay);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(env);
    env.connect(output);
    src.start(startTime);
    src.stop(startTime + decay + 0.1);
  }

  // Segment tail: pink noise rumble with LFO amplitude modulation
  _spawnThunderTail(ctx, startTime, dist, distNorm, segT, output) {
    const src = ctx.createBufferSource();
    src.buffer = this.thunderTailBuf;
    // Random offset into buffer so segments don't sound identical
    const bufDur = this.thunderTailBuf.duration;
    src.playbackRate.value = 0.12 + Math.random() * 0.12;
    // Start from random position in buffer
    const offset = Math.random() * bufDur * 0.5;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 200 - distNorm * 80;
    lp.Q.value = 0.3;

    // LFO: 0.5-2Hz amplitude modulation (atmospheric surging)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.5 + Math.random() * 1.5;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.35;

    const tailDecay = 4.0 + Math.random() * 2.0 + Math.min(dist / 1000, 5) * 1.2; // 멀수록 길게 끈다
    const vol = (0.8 / (1 + distNorm * 0.6)) / Math.sqrt(14) * thunderLevel(dist);
    const env = ctx.createGain();
    const fadeIn = 0.2 + segT * 0.3;
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(vol, startTime + fadeIn);
    env.gain.linearRampToValueAtTime(vol * 0.75, startTime + tailDecay * 0.2);
    env.gain.linearRampToValueAtTime(vol * 0.45, startTime + tailDecay * 0.35);
    env.gain.linearRampToValueAtTime(vol * 0.2, startTime + tailDecay * 0.5);
    env.gain.linearRampToValueAtTime(vol * 0.08, startTime + tailDecay * 0.65);
    env.gain.linearRampToValueAtTime(vol * 0.025, startTime + tailDecay * 0.8);
    env.gain.linearRampToValueAtTime(vol * 0.005, startTime + tailDecay * 0.9);
    env.gain.linearRampToValueAtTime(vol * 0.001, startTime + tailDecay * 0.97);
    env.gain.linearRampToValueAtTime(0.0001, startTime + tailDecay);

    // 떨림은 음량에 더하지 않고 곱한다. 더하면 꼬리가 사라지지 않고 뚝 끊긴다
    const trem = ctx.createGain();
    trem.gain.value = 1;
    lfo.connect(lfoDepth);
    lfoDepth.connect(trem.gain);

    src.connect(lp);
    lp.connect(env);
    env.connect(trem);
    trem.connect(output);

    src.start(startTime, offset);
    src.stop(startTime + tailDecay + 0.2);
    lfo.start(startTime);
    lfo.stop(startTime + tailDecay + 0.2);
  }

  dispose() {
    if (this.ctx) {
      this.highNoise.stop();
      this.midNoise.stop();
      this.lowNoise.stop();
      this.windLowNoise.stop();
      this.windMidNoise.stop();
      this.windHighNoise.stop();
      this.ctx.close();
      this.started = false;
    }
  }
}
