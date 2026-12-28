// Send 100 ms of 16 kHz mono PCM at a time, downsampling if hardware sampleRate differs.
const TARGET_RATE = 16000;

class PcmProcessor extends AudioWorkletProcessor {
  frame = new Int16Array(1600);
  length = 0;
  stopped = false;
  ratio = sampleRate / TARGET_RATE;
  phase = 0;
  prevSample = 0;

  constructor() {
    super();
    this.port.onmessage = () => {
      this.stopped = true;
      if (this.length) this.port.postMessage(this.frame.slice(0, this.length).buffer);
      this.port.postMessage(null);
    };
  }

  pushSample(sample) {
    this.frame[this.length++] = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
    if (this.length === this.frame.length) {
      this.port.postMessage(this.frame.buffer);
      this.length = 0;
    }
  }

  process(inputs) {
    if (this.stopped) return false;
    const channel = inputs[0]?.[0];
    if (!channel || channel.length === 0) return true;

    if (this.ratio === 1) {
      for (let i = 0; i < channel.length; i++) {
        this.pushSample(channel[i]);
      }
      return true;
    }

    let pos = this.phase;
    while (pos < channel.length) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = idx === 0 ? this.prevSample : channel[idx - 1];
      const s1 = channel[idx];
      this.pushSample(s0 + (s1 - s0) * frac);
      pos += this.ratio;
    }
    this.phase = pos - channel.length;
    this.prevSample = channel[channel.length - 1];
    return true;
  }
}

registerProcessor('asr-pcm', PcmProcessor);
