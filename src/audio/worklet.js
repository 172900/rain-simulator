// 소리 전용 스레드에서 도는 부분. 화면이 멈추거나 다른 탭으로 가도 방울과 천둥이 그대로 이어진다.
import { Conductor } from './engine/conductor.js';

class RainProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super(); this.c = new Conductor(sampleRate, options.processorOptions, (m) => this.port.postMessage(m));
    this.port.onmessage = (e) => this.c.set(e.data);
  }

  process(_, outputs) {
    const [L, R] = outputs[0]; this.c.render(L, R ?? L, L.length); return true;
  }
}
registerProcessor('rain', RainProcessor);
