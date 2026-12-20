// Passes raw mic samples to the main thread in 512-sample blocks, stamped
// with the audio-clock frame of their first sample, so hit times share the
// AudioContext clock that the backing track is scheduled on.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(512);
    this.n = 0;
    this.frame = 0;
  }

  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    if (this.n === 0) this.frame = currentFrame;
    this.buf.set(ch, this.n);
    this.n += ch.length;
    if (this.n + ch.length > this.buf.length) {
      this.port.postMessage({ frame: this.frame, samples: this.buf.slice(0, this.n) });
      this.n = 0;
    }
    return true;
  }
}

registerProcessor("capture", Capture);
