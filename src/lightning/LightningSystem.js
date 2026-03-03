export class LightningSystem {
  constructor() {
    this.nextStrikeTime = 5;
    this.flashIntensity = 0;
    this.activeStrike = null;
    this._pendingAudio = null;
  }

  update(elapsed, params) {
    const intensity = params.thunderIntensity || 0;

    if (intensity <= 0) {
      this.flashIntensity = 0;
      this.activeStrike = null;
      return;
    }

    if (!this.activeStrike && elapsed >= this.nextStrikeTime) {
      this._triggerStrike(elapsed, intensity);
    }

    if (this.activeStrike) {
      this._updateFlash(elapsed);
    }
  }

  get flash() {
    return this.flashIntensity;
  }

  consumeAudioEvent() {
    const event = this._pendingAudio;
    this._pendingAudio = null;
    return event;
  }

  _triggerStrike(elapsed, intensity) {
    // Distance in meters (200m ~ 5000m)
    // High intensity = closer strikes possible
    const minDist = Math.max(200, 3000 - intensity * 2800);
    const maxDist = 5000 - intensity * 3000;
    const distance = minDist + Math.random() * (maxDist - minDist);

    // Close = more pulses (return strokes)
    const pulseCount = distance < 1000
      ? 2 + Math.floor(Math.random() * 3)
      : 1 + Math.floor(Math.random() * 2);

    this.activeStrike = {
      startTime: elapsed,
      distance,
      pulseCount,
      totalDuration: 0.06 + pulseCount * 0.12,
    };

    this._pendingAudio = { distance };

    // Next strike interval
    const baseInterval = 30 * Math.pow(1 - intensity, 2) + 2;
    const jitter = baseInterval * 0.4 * (Math.random() * 2 - 1);
    this.nextStrikeTime = elapsed + Math.max(2, baseInterval + jitter);
  }

  _updateFlash(elapsed) {
    const strike = this.activeStrike;
    const age = elapsed - strike.startTime;

    if (age > strike.totalDuration) {
      this.flashIntensity = 0;
      this.activeStrike = null;
      return;
    }

    let intensity = 0;
    for (let i = 0; i < strike.pulseCount; i++) {
      const pulseStart = i * 0.12;
      const pulseAge = age - pulseStart;
      if (pulseAge >= 0 && pulseAge < 0.1) {
        const attack = Math.min(1, pulseAge / 0.002);
        const decay = Math.exp(-pulseAge * 30);
        const pulseBright = 1 - i * 0.15;
        intensity = Math.max(intensity, attack * decay * pulseBright);
      }
    }

    // Distance attenuation: 200m→1.0, 1000m→0.5, 3000m→0.1
    const distKm = strike.distance / 1000;
    const distFactor = 1 / (1 + distKm * distKm * 0.8);
    this.flashIntensity = intensity * distFactor;
  }
}
