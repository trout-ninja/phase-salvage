// Records several voices at once, each by itself, on the same clock as everything else. Silent stretches cost nothing.
const FRAMES = 4096;
// Below .7 nothing changes. Above it the top rounds off, so a loud moment never gets chopped flat.
const round = v => { const a = v < 0 ? -v : v; if (!(a > .7)) return v || 0; const y = .7 + .295 * Math.tanh((a - .7) / .295); return v < 0 ? -y : y; };
class PhaseStems extends AudioWorkletProcessor {
  constructor() { super(); this.session = 0; this.next = 0; this.parts = []; this.waiting = [];
    this.port.onmessage = ({ data }) => { if (data.op === 'start') { this.flush(); this.session = data.session; this.next = 0; this.ack(data); } else if (data.op === 'stop') { this.flush(); this.session = 0; this.waiting.splice(0).forEach(m => this.ack(m)); this.ack(data); } else if (data.op === 'flush') { if (!this.session || data.end <= this.next) { this.flush(); this.ack(data); } else this.waiting.push(data); } }; }
  ack(m) { this.port.postMessage({ op: 'ack', request: m.request }); }
  send(i) { const p = this.parts[i]; if (!p || !p.n) return; const pcm = p.pcm, n = p.n, loud = p.loud; p.pcm = null; p.n = 0; p.loud = false; if (loud) this.port.postMessage({ op: 'pcm', session: this.session, part: i, frame: p.frame, count: n, pcm }, [pcm.buffer]); }
  flush() { for (let i = 0; i < this.parts.length; i++) this.send(i); }
  process(inputs) {
    if (!this.session) return true; if (currentFrame !== this.next) this.flush();
    for (let i = 0; i < inputs.length; i++) { const ch = inputs[i], p = this.parts[i] ||= { pcm: null, n: 0, frame: 0, loud: false }; if (!ch.length && !p.n) continue; const L = ch[0], R = ch[1] || L; if (!p.n) { p.pcm = new Int16Array(FRAMES * 2); p.frame = currentFrame; }
      if (L) for (let k = 0, at = p.n * 2; k < 128; k++) { const l = round(L[k]), r = round(R[k]), a = Math.round(l * 32767), b = Math.round(r * 32767); p.pcm[at++] = a; p.pcm[at++] = b; if (a || b) p.loud = true; } p.n += 128; if (p.n >= FRAMES) this.send(i); }
    this.next = currentFrame + 128; if (this.waiting.length) { const ready = this.waiting.filter(m => m.end <= this.next); if (ready.length) { this.flush(); ready.forEach(m => this.ack(m)); this.waiting = this.waiting.filter(m => m.end > this.next); } } return true;
  }
}
registerProcessor('phase-stems', PhaseStems);
