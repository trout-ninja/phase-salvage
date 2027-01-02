// The band: three drones, a melody voice and the beat. It is told what the record says and plays it.
// The same band plays live and makes the WAV files, so a file is what you heard.
import { makeDrone, DRONE_WAVES } from './jam-drone.js';
import { makeLayers } from './jam-layer.js';
import { makeEngine } from './jam-synth.js';
import { toDrone, toPatch, pulseOf } from './jam-voices.js';
import { droneNotes, midiOf } from './jam-music.js';
import { arpAt } from './jam-arp.js';
const caches = new WeakMap();
function wave(ctx, key, make) { let c = caches.get(ctx); if (!c) caches.set(ctx, c = new Map()); let w = c.get(key); if (!w) c.set(key, w = make()); return w; }
function setWave(o, p) {
  if (p.wave === 'pulse') o.setPeriodicWave(wave(o.context, 'pulse' + p.pw, () => { const n = 128, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) re[k] = 2 / (k * Math.PI) * Math.sin(k * Math.PI * p.pw); return o.context.createPeriodicWave(re, im); }));
  else if (p.wave === 'custom') o.setPeriodicWave(wave(o.context, p.harmonics.join(), () => { const im = new Float32Array(p.harmonics.length + 1); p.harmonics.forEach((v, i) => { im[i + 1] = v; }); return o.context.createPeriodicWave(new Float32Array(im.length), im); }));
  else o.type = p.wave;
}
const layerWave = (o, k) => setWave(o, DRONE_WAVES[k]?.[1] ? { wave: 'custom', harmonics: DRONE_WAVES[k][1] } : { wave: k, pw: .3 });
const EPS = 1e-7;
// A synth with a list of notes still to let go. The melody and the arp each have one of their own.
class Lead {
  constructor(ctx, out, tag) { this.ctx = ctx; this.tag = tag; this.eng = makeEngine(ctx, out); this.sig = ''; this.offs = []; this.n = 0; }
  wear(v, bpm) { const sig = JSON.stringify(v) + bpm; if (sig !== this.sig) { this.sig = sig; this.eng.setPatch(toPatch(v, bpm)); } }
  // A note that is going to end at the same moment as another begins is let go first.
  note(midi, t, end) { const id = this.tag + this.n++; this.quiet(t); this.eng.on(id, midi, { velocity: .9 }, t); this.offs.push({ id, t: end }); }
  quiet(until) { this.offs.sort((a, b) => a.t - b.t); while (this.offs.length && this.offs[0].t <= until) { const o = this.offs.shift(); this.eng.off(o.id, o.t); } }
  cut() { const t = this.ctx.currentTime; for (const o of this.offs) this.eng.off(o.id, t); this.offs = []; }
}
export class Band {
  // only: 0, 1, 2 for one drone, 'tune' for the melody, 'arp' for the arp, null for everyone.
  constructor(ctx, dest, { only = null } = {}) {
    this.ctx = ctx; this.only = only; this.still = typeof ctx.startRendering === 'function'; this.out = ctx.createGain(); this.out.gain.value = .8; this.out.connect(dest);
    this.seats = [null, null, null]; this.leaving = new Set(); this.leads = {}; this.s = null;
    this.clock = { on: false, t: 0, b: 0, from: 0 }; this.bpm = 84; this.done = 0;
  }
  beatAt(t) { return this.clock.b + (t - this.clock.t) * this.bpm / 60; }
  timeAt(b) { return this.clock.t + (b - this.clock.b) * 60 / this.bpm; }
  has(who) { return this.only == null || this.only === who; }
  // Carry on from a beat that was already going.
  join({ on, beat, from, bpm }, t = this.ctx.currentTime) { this.bpm = bpm; this.clock = { on, t, b: beat, from }; this.done = this.beatAt(this.ctx.currentTime); }
  begin(t = this.ctx.currentTime + .05) { if (this.clock.on) return; this.clock = { on: true, t, b: 0, from: 0 }; this.done = 0; }

  // Make the sound match the record.
  apply(s) {
    const was = this.s, now = this.ctx.currentTime; this.s = s;
    if (s.bpm !== this.bpm) { if (this.clock.on) { const b = this.beatAt(now); this.clock.t = now; this.clock.b = b; } this.bpm = s.bpm; }
    const beats = s.tune.on || s.arp.on || s.click || s.drones.some(d => d.on && d.voice.beat > 0);
    if (beats && !this.clock.on) this.begin(); else if (!beats && this.clock.on) this.clock.on = false;
    s.drones.forEach((d, i) => { if (this.has(i)) this.drone(i, d, s); });
    if (this.has('tune')) {
      if (s.tune.on && !was?.tune.on && was) { const b = this.beatAt(now); this.clock.from = b < .02 ? 0 : Math.ceil((b + .02) / 4) * 4; }
      if (!s.tune.on && was?.tune.on) this.leads.tune?.cut();
      if (this.leads.tune || s.tune.on) this.lead('tune', s);
    }
    if (this.has('arp')) { if (!s.arp.on && was?.arp.on) this.leads.arp?.cut(); if (this.leads.arp || s.arp.on) this.lead('arp', s); }
  }
  lead(who, s) { const x = this.leads[who] ||= new Lead(this.ctx, this.out, who); x.wear(s[who].voice, s.bpm); return x; }
  drone(i, d, s) {
    let x = this.seats[i];
    if (!d.on) { if (x) { x.eng.off(); this.seats[i] = null; this.letGo(x); } return; }
    const notes = droneNotes(s, d.step, d.oct, d.voice.chord), sig = JSON.stringify([d.voice, notes, s.bpm]);
    if (!x) { x = { eng: makeDrone(this.ctx, this.out, setWave, () => this.bpm), sig, beat: d.voice.beat }; x.more = makeLayers(this.ctx, x.eng.layersIn, layerWave); this.shape(x, d.voice, notes, 0); x.eng.on(); this.seats[i] = x; return; }
    if (sig === x.sig) return; this.shape(x, d.voice, notes, .3); if (x.beat && !d.voice.beat) x.eng.steady(); x.sig = sig; x.beat = d.voice.beat;
  }
  shape(x, v, notes, glide) { const d = toDrone(v); x.eng.set(d, notes, glide); x.more.set(d.layers, notes, glide, [v.speed, v.move === 'vibrato' ? v.depth * 60 : 0]); }
  letGo(x) { const t = this.ctx.currentTime + x.eng.tail(); if (this.still) return; this.leaving.add(x); setTimeout(() => { x.more.dispose(); x.eng.dispose(.1); this.leaving.delete(x); }, (t - this.ctx.currentTime) * 1000); }

  // Work out everything that starts before this moment.
  tick(until) {
    const s = this.s; if (!s) return; for (const x of Object.values(this.leads)) x.eng.sweep(this.ctx.currentTime);
    if (!this.clock.on) { this.quiet(until); return; }
    const to = this.beatAt(until), at = this.done; if (!(to > at)) { this.quiet(until); return; }
    const each = (div, f) => { for (let k = Math.ceil((at - EPS) / div); k * div < to - EPS; k++) if (k >= 0) f(k * div, k); };
    s.drones.forEach((d, i) => { const x = this.seats[i], v = d.voice; if (!x || !v.beat) return; const p = pulseOf(v); each(v.beat, b => x.eng.pulse(this.timeAt(b), Math.min(1, Math.max(.02, p.gate)) * v.beat * 60 / this.bpm, p)); });
    if (s.click && !this.still) each(1, b => this.tock(this.timeAt(b), b % 4 === 0));
    if (s.tune.on && this.has('tune')) {
      const L = s.tune.bars * 4, from = this.clock.from, due = [];
      for (const n of s.tune.notes) for (let k = Math.max(0, Math.ceil((at - EPS - from - n.t) / L)); from + n.t + k * L < to - EPS; k++) due.push({ b: from + n.t + k * L, n });
      for (const { b, n } of due.sort((x, y) => x.b - y.b)) { this.leads.tune.note(midiOf(s, n.s, s.tune.oct), this.timeAt(b), this.timeAt(b + n.l) - .012); }
    }
    if (s.arp.on && this.has('arp')) { const a = s.arp; each(a.div, (b, k) => { const t = this.timeAt(b + (k % 2 ? a.swing * a.div * .5 : 0)), end = t + Math.max(.03, a.len * a.div * 60 / this.bpm - .008); for (const m of arpAt(s, a, k)) this.leads.arp.note(m, t, end); }); }
    this.done = to; this.quiet(until);
  }
  quiet(until) { for (const x of Object.values(this.leads)) x.quiet(until); }
  // Notes you hold yourself.
  press(id, midi) { if (this.has('tune')) this.lead('tune', this.s).eng.on('p' + id, midi, { velocity: .9 }); }
  lift(id) { this.leads.tune?.eng.off('p' + id); }
  tock(t, one) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = one ? 1900 : 1300; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(one ? .22 : .13, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + .05); o.connect(g).connect(this.out); o.start(t); o.stop(t + .06); o.onended = () => g.disconnect(); }
}
