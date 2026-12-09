/* Runs on the audio thread and hands the microphone samples to lib/voice.ts. */

class PcmWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(2048);
    this.length = 0;
  }

  process(inputs) {
    // the first channel of the first input; empty once the microphone is released
    const channel = inputs[0]?.[0];
    if (!channel) return true;

    for (const sample of channel) {
      this.samples[this.length++] = sample;
      if (this.length === this.samples.length) {
        this.port.postMessage(this.samples.slice());
        this.length = 0;
      }
    }
    return true;
  }
}

registerProcessor("pcm", PcmWorklet);
