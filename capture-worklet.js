// Clock every PCM chunk from the render thread, on the same sample timeline as note events.
// Below .7 nothing changes. Above it the top rounds off, so a loud moment never gets chopped flat.
const round = v => { const a = v < 0 ? -v : v; if (!(a > .7)) return v || 0; const y = .7 + .295 * Math.tanh((a - .7) / .295); return v < 0 ? -y : y; };
class PhaseTakeCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.session = 0;
    this.frameCount = 0;
    this.nextFrame = 0;
    this.blockFrames = 2048;
    this.awaiting = [];
    this.port.onmessage = ({data}) => {
      if (data.op === 'start') {
        this.finishSession();
        this.session = data.session;
        this.reply(data);
      } else if (data.session !== this.session) {
        this.reply(data);
      } else if (data.op === 'stop') {
        this.finishSession();
        this.reply(data);
      } else if (data.op === 'flush') {
        if (data.end <= this.nextFrame) {
          this.flushBlock();
          this.reply(data);
        } else this.awaiting.push(data);
      }
    };
  }
  reply(message) {
    this.port.postMessage({op:'ack', session:message.session, request:message.request});
  }
  flushBlock() {
    if (!this.frameCount) return;
    // Transfer the backing store rather than copying several thousand samples.
    this.port.postMessage({op:'pcm', session:this.session, frame:this.firstFrame,
      count:this.frameCount, pcm:this.pcm}, [this.pcm.buffer]);
    this.frameCount = 0;
    this.pcm = null;
  }
  finishSession() {
    this.flushBlock();
    this.awaiting.forEach(message => this.reply(message));
    this.awaiting.length = 0;
    this.session = 0;
    this.nextFrame = 0;
  }
  process(inputs, outputs) {
    if (!this.session) return true;
    const channels = inputs[0];
    const left = channels?.[0], right = channels?.[1] || left;
    const length = outputs[0]?.[0]?.length || left?.length || 128;
    if (this.frameCount && currentFrame !== this.nextFrame) this.flushBlock();
    for (let i = 0; i < length; i++) {
      if (!this.frameCount) {
        this.pcm = new Int16Array(2 * this.blockFrames);
        this.firstFrame = currentFrame + i;
      }
      const pos = 2 * this.frameCount;
      const l = round(left?.[i]);
      const r = round(right?.[i]);
      this.pcm[pos] = Math.round(l * (l < 0 ? 32768 : 32767));
      this.pcm[pos+1] = Math.round(r * (r < 0 ? 32768 : 32767));
      if (++this.frameCount === this.blockFrames) this.flushBlock();
    }
    this.nextFrame = currentFrame + length;
    if (this.awaiting.length) {
      const ready = this.awaiting.filter(message => message.end <= this.nextFrame);
      if (ready.length) {
        this.flushBlock();
        for (const message of ready) this.reply(message);
        this.awaiting = this.awaiting.filter(message => message.end > this.nextFrame);
      }
    }
    // Leave the output zero-filled. The synth already has its own audible route.
    return true;
  }
}
registerProcessor('phase-take-capture', PhaseTakeCapture);
