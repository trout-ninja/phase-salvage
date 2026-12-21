/* Phase Salvage Academy · audio engine.
   A classic script (no imports) so the page also works as one self-contained file.
   Everything hangs off window.PSA. Times are seconds, pitch is MIDI or Hz. */
(function () {
'use strict';
const A = window.PSA = window.PSA || {};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const ftom = f => 69 + 12 * Math.log2(f / 440);
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const noteName = m => { m = Math.round(m); return NAMES[(m % 12 + 12) % 12] + (Math.floor(m / 12) - 1); };
A.util = { clamp, mtof, ftom, noteName, NAMES };

let ctx = null;
const core = A.core = {};
function gain(v = 1) { const g = ctx.createGain(); g.gain.value = v; return g; }
function osc(type = 'sine', f = 440) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
function biquad(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; }
function off(n) { try { n.disconnect(); } catch (e) { /* already gone */ } }
function stopAt(n, t) { try { n.stop(t); } catch (e) { /* never started */ } }
A.nodes = { gain: (...a) => gain(...a), osc: (...a) => osc(...a), biquad: (...a) => biquad(...a), off, stopAt };

/* ---------- context, master bus, safety limiter ---------- */
function build(c) {
    ctx = c;
    core.ctx = ctx;
    core.bus = gain(1);               // everything the student hears
    core.analyser = ctx.createAnalyser(); core.analyser.fftSize = 8192; core.analyser.smoothingTimeConstant = .55;
    core.limiter = ctx.createDynamicsCompressor();
    core.limiter.threshold.value = -4; core.limiter.knee.value = 2; core.limiter.ratio.value = 20;
    core.limiter.attack.value = .002; core.limiter.release.value = .15;
    core.master = gain(.8);
    core.bus.connect(core.analyser);
    core.bus.connect(core.limiter).connect(core.master).connect(ctx.destination);
    buildNoise();
}
A.audio = function audio() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) throw new Error('Web Audio is not available in this browser.');
    // Let iPhone play through the ringer switch (iOS 17+).
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older iOS */ }
    build(new C({ latencyHint: 'interactive' }));
  }
  if (ctx.state !== 'running') ctx.resume();
  return ctx;
};
// The instrument (index.html) shares its own AudioContext so drones, chords and beats run on the same clock as the bass.
A.attach = function attach(c) { if (!ctx) build(c); return ctx; };
A.now = () => (ctx ? ctx.currentTime : 0);
A.ready = () => !!ctx;

/* ---------- noise colours ---------- */
const noiseBufs = {};
function buildNoise() {
  const len = ctx.sampleRate * 3;
  for (const kind of ['white', 'pink', 'brown']) {
    const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let seed = 20231, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const w = seed / 2147483648 - 1;
      if (kind === 'white') d[i] = w * .5;
      else if (kind === 'pink') { // Paul Kellet's filter: equal energy per octave
        b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852;
        b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .09; b6 = w * .115926;
      } else { last = (last + .02 * w) / 1.02; d[i] = last * 3.2; }
    }
    noiseBufs[kind] = b;
  }
}
A.noiseBuffer = kind => noiseBufs[kind] || noiseBufs.white;

/* ---------- waveforms ---------- */
const waveCache = new Map();
function pulseWave(pw) {
  const key = 'p' + Math.round(pw * 200);
  if (waveCache.has(key)) return waveCache.get(key);
  const n = 128, re = new Float32Array(n), im = new Float32Array(n);
  // A pulse of duty d has cosine terms (2/(kπ))·sin(kπd): every harmonic k where k·d is whole goes missing.
  for (let k = 1; k < n; k++) re[k] = 2 / (k * Math.PI) * Math.sin(k * Math.PI * pw);
  const w = ctx.createPeriodicWave(re, im); waveCache.set(key, w); return w;
}
function harmonicWave(h) {
  const key = 'h' + h.map(v => v.toFixed(2)).join(',');
  if (waveCache.has(key)) return waveCache.get(key);
  const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1);
  h.forEach((v, i) => { im[i + 1] = v; });
  const w = ctx.createPeriodicWave(re, im, { disableNormalization: false }); waveCache.set(key, w); return w;
}
function setWave(o, p) {
  if (p.wave === 'pulse') o.setPeriodicWave(pulseWave(clamp(p.pw, .02, .5)));
  else if (p.wave === 'custom') o.setPeriodicWave(harmonicWave(p.harmonics && p.harmonics.length ? p.harmonics : [1]));
  else o.type = p.wave;
}
A.setWave = (o, p) => setWave(o, p);
// Fourier recipe of each wave: amplitude of harmonic k (1-based) for the Spectrum "recipe" bars.
A.recipe = function (p, k) {
  switch (p.wave) {
    case 'sine': return k === 1 ? 1 : 0;
    case 'triangle': return k % 2 ? 1 / (k * k) : 0;
    case 'square': return k % 2 ? 1 / k : 0;
    case 'sawtooth': return 1 / k;
    case 'pulse': return Math.abs(Math.sin(k * Math.PI * p.pw)) / k / Math.max(.05, Math.sin(Math.PI * p.pw));
    case 'custom': return (p.harmonics || [])[k - 1] || 0;
  }
  return 0;
};

/* ---------- the synth voice ---------- */
const DEFAULTS = {
  wave: 'sawtooth', osc: 1, pw: .5, harmonics: [1, .5, .33, .25, .2, .16, .14, .12],
  octave: 0, detune: 0, unison: 1, uniDetune: 12, level: .7,
  sub: 0, subOct: -1, subWave: 'sine', noise: 0, noiseColor: 'white',
  fmRatio: 1, fmIndex: 0, fmEnv: 0, ringRatio: 2.5, ringMix: 0,
  filterType: 'lowpass', cutoff: 2400, q: .8, keytrack: .5, envAmt: 0,
  a: .005, d: .25, s: .75, r: .18, fa: .003, fd: .22, fs: 0, fr: .2,
  pitchEnv: 0, pitchDecay: .06,
  lfoRate: 5, lfoShape: 'sine', lfoPitch: 0, lfoCut: 0, lfoAmp: 0, lfoPan: 0,
  glide: 0, mono: false, pan: 0, velocity: 1
};
A.DEFAULTS = DEFAULTS;
const REBUILD_KEYS = new Set(['unison']);

class Synth {
  constructor(dest, params) {
    A.audio();
    this.p = Object.assign({}, DEFAULTS, params || {});
    this.dest = dest || core.bus;
    this.out = gain(1);
    this.trem = gain(1);
    this.panner = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1);
    this.out.connect(this.trem).connect(this.panner).connect(this.dest);
    this.lfo = osc(this.p.lfoShape, this.p.lfoRate);
    this.lfoSmooth = biquad('lowpass', 80, .5); // keeps a square LFO from clicking
    this.lfoPitch = gain(0); this.lfoCut = gain(0); this.lfoAmp = gain(0); this.lfoPan = gain(0);
    this.lfo.connect(this.lfoSmooth);
    for (const g of [this.lfoPitch, this.lfoCut, this.lfoAmp, this.lfoPan]) this.lfoSmooth.connect(g);
    this.lfoAmp.connect(this.trem.gain);
    if (this.panner.pan) this.lfoPan.connect(this.panner.pan);
    this.lfo.start();
    this.voices = new Map(); this.seq = 0; this.lastFreq = null; this.stack = [];
    this.applyGlobal();
  }
  applyGlobal() {
    const p = this.p, t = ctx.currentTime;
    this.lfo.type = p.lfoShape === 'random' ? 'square' : p.lfoShape;
    this.lfo.frequency.setTargetAtTime(Math.max(.01, p.lfoRate), t, .02);
    this.lfoPitch.gain.setTargetAtTime(p.lfoPitch, t, .02);             // cents
    this.lfoCut.gain.setTargetAtTime(p.lfoCut * 1200, t, .02);           // octaves → cents
    this.lfoAmp.gain.setTargetAtTime(p.lfoAmp / 2, t, .02);
    this.trem.gain.setTargetAtTime(1 - p.lfoAmp / 2, t, .02);
    this.lfoPan.gain.setTargetAtTime(p.lfoPan, t, .02);
    if (this.panner.pan) this.panner.pan.setTargetAtTime(p.pan, t, .02);
    this.out.gain.setTargetAtTime(p.level, t, .02);
  }
  set(k, v) {
    if (typeof k === 'object') { for (const [kk, vv] of Object.entries(k)) this.set(kk, vv); return; }
    this.p[k] = v;
    this.applyGlobal();
    for (const vo of this.voices.values()) this.updateVoice(vo, REBUILD_KEYS.has(k));
  }
  cutoffFor(freq) {
    const p = this.p;
    // Key tracking: the filter follows the played note by this fraction (0 = fixed, 1 = moves with pitch).
    return clamp(p.cutoff * Math.pow(freq / 110, p.keytrack), 20, 20000);
  }
  makeVoice(freq, t, vel) {
    const p = this.p, v = { freq, t0: t, vel, oscs: [], subs: [], all: [] };
    v.pre = gain(1);       // the oscillators meet here
    v.dry = gain(1); v.ringNode = gain(0); v.ringWet = gain(0);
    v.mix = gain(1);
    v.filter = biquad(p.filterType, this.cutoffFor(freq), p.q);
    v.vca = gain(0);
    v.pre.connect(v.dry).connect(v.mix);
    v.pre.connect(v.ringNode).connect(v.ringWet).connect(v.mix);
    v.mix.connect(v.filter).connect(v.vca).connect(this.out);
    this.lfoCut.connect(v.filter.detune);
    // Three unison oscillators always exist; unused ones sit at zero gain so live edits never click.
    for (let i = 0; i < 3; i++) {
      const o = osc('sine', freq); setWave(o, p);
      const g = gain(0);
      o.connect(g).connect(v.pre); this.lfoPitch.connect(o.detune);
      v.oscs.push({ o, g }); v.all.push(o);
    }
    const s = osc(p.subWave, freq * Math.pow(2, p.subOct)); v.subG = gain(0); s.connect(v.subG).connect(v.mix);
    this.lfoPitch.connect(s.detune); v.sub = s; v.all.push(s);
    const n = ctx.createBufferSource(); n.buffer = A.noiseBuffer(p.noiseColor); n.loop = true;
    n.loopStart = Math.random() * 2; v.noiseG = gain(0); n.connect(v.noiseG).connect(v.mix); v.noise = n; v.all.push(n);
    const m = osc('sine', freq * p.fmRatio); v.fmG = gain(0);
    m.connect(v.fmG); for (const { o } of v.oscs) v.fmG.connect(o.frequency); v.mod = m; v.all.push(m);
    const r = osc('sine', freq * p.ringRatio); r.connect(v.ringNode.gain); v.ring = r; v.all.push(r);
    this.updateVoice(v, true, t);
    for (const node of v.all) node.start(t);
    return v;
  }
  updateVoice(v, structural, at) {
    const p = this.p, t = at || ctx.currentTime, n = clamp(p.unison | 0, 1, 3);
    const spread = n === 1 ? [0, 0, 0] : n === 2 ? [-1, 1, 0] : [-1, 0, 1];
    v.oscs.forEach(({ o, g }, i) => {
      if (!at) setWave(o, p);
      o.detune.setTargetAtTime(p.detune + spread[i] * p.uniDetune, t, .01);
      g.gain.setTargetAtTime(i < n ? .55 * p.osc / Math.sqrt(n) : 0, t, .01);
    });
    v.sub.type = p.subWave;
    v.subG.gain.setTargetAtTime(p.sub * .55, t, .01);
    v.noiseG.gain.setTargetAtTime(p.noise * .9, t, .01);
    if (v.noise.buffer !== A.noiseBuffer(p.noiseColor)) { /* colour applies to the next note */ }
    v.dry.gain.setTargetAtTime(1 - p.ringMix, t, .01);
    v.ringWet.gain.setTargetAtTime(p.ringMix, t, .01);
    if (v.filter.type !== p.filterType) v.filter.type = p.filterType;
    v.filter.Q.setTargetAtTime(p.q, t, .01);
    this.retuneVoice(v, v.freq, t, 0);
    if (!at && !v.released) {   // a held drone also follows envelope sustain edits
      v.vca.gain.setTargetAtTime(p.s * v.vel * .9, t, .05);
    }
  }
  retuneVoice(v, freq, t, glide) {
    const p = this.p, set = (param, val) => glide > 0 ? param.setTargetAtTime(val, t, glide / 3) : param.setTargetAtTime(val, t, .004);
    v.freq = freq;
    for (const { o } of v.oscs) set(o.frequency, freq);
    set(v.sub.frequency, freq * Math.pow(2, p.subOct));
    set(v.mod.frequency, freq * p.fmRatio);
    // FM depth: peak deviation = index × modulator frequency.
    set(v.fmG.gain, p.fmIndex * freq * p.fmRatio);
    set(v.ring.frequency, freq * p.ringRatio);
    set(v.filter.frequency, this.cutoffFor(freq));
  }
  envValue(v, t) {
    const p = this.p, e = t - v.t0, peak = .9 * v.vel;
    if (e < p.a) return peak * e / Math.max(.001, p.a);
    return p.s * peak + (peak - p.s * peak) * Math.exp(-(e - p.a) / Math.max(.001, p.d / 4));
  }
  trigger(v, t, retrig) {
    const p = this.p, peak = .9 * v.vel, g = v.vca.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(retrig ? this.envValue(v, t) : 0, t);
    g.linearRampToValueAtTime(peak, t + Math.max(.001, p.a));
    g.setTargetAtTime(p.s * peak, t + p.a, Math.max(.001, p.d / 4));
    v.t0 = t;
    // Filter envelope moves cutoff by envAmt octaves and settles to fs of that.
    const fd = v.filter.detune, amt = p.envAmt * 1200;
    fd.cancelScheduledValues(t); fd.setValueAtTime(0, t);
    if (amt) { fd.linearRampToValueAtTime(amt, t + Math.max(.001, p.fa)); fd.setTargetAtTime(amt * p.fs, t + p.fa, Math.max(.001, p.fd / 4)); }
    // FM envelope: extra modulation index at the strike that fades away (bells, e-pianos, plucks).
    if (p.fmEnv) {
      const mg = v.fmG.gain, unit = v.freq * p.fmRatio;
      mg.cancelScheduledValues(t); mg.setValueAtTime((p.fmIndex + p.fmEnv) * unit, t);
      mg.setTargetAtTime(p.fmIndex * unit, t, Math.max(.005, p.fd / 4));
    }
    // Pitch envelope: start pitchEnv semitones away and fall to the note (kick drums, lasers, plucks).
    if (p.pitchEnv) for (const o of [...v.oscs.map(x => x.o), v.sub]) {
      const base = o.detune.value;
      o.detune.cancelScheduledValues(t); o.detune.setValueAtTime(base + p.pitchEnv * 100, t);
      o.detune.setTargetAtTime(base, t, Math.max(.002, p.pitchDecay / 3));
    }
  }
  noteOn(note, opts = {}) {
    A.audio();
    const t = opts.time ?? ctx.currentTime, p = this.p;
    const freq = (opts.freq || mtof(note)) * Math.pow(2, p.octave);
    const vel = opts.velocity ?? 1, id = opts.id ?? ('v' + (++this.seq));
    if (p.mono && this.voices.size) {
      const v = [...this.voices.values()][this.voices.size - 1];
      this.voices.clear(); this.voices.set(id, v); v.released = false;
      this.stack.push({ id, freq });
      this.retuneVoice(v, freq, t, p.glide);
      if (!opts.legato) this.trigger(v, t, true);
      return id;
    }
    const v = this.makeVoice(this.lastFreq && p.glide ? this.lastFreq : freq, t, vel);
    if (this.lastFreq && p.glide) this.retuneVoice(v, freq, t, p.glide);
    this.trigger(v, t, false);
    this.voices.set(id, v); this.stack.push({ id, freq }); this.lastFreq = freq;
    return id;
  }
  retune(id, note, opts = {}) {
    const v = this.voices.get(id); if (!v) return;
    const freq = (opts.freq || mtof(note)) * Math.pow(2, this.p.octave);
    this.retuneVoice(v, freq, opts.time ?? ctx.currentTime, opts.glide ?? this.p.glide);
  }
  noteOff(id, opts = {}) {
    const t = opts.time ?? ctx.currentTime, p = this.p;
    this.stack = this.stack.filter(s => s.id !== id);
    const v = this.voices.get(id); if (!v) return;
    if (p.mono && this.stack.length) {         // fall back to the note still held
      const prev = this.stack[this.stack.length - 1];
      this.voices.delete(id); this.voices.set(prev.id, v);
      this.retuneVoice(v, prev.freq, t, p.glide); return;
    }
    this.voices.delete(id); v.released = true;
    const g = v.vca.gain, now = this.envValue(v, t);
    g.cancelScheduledValues(t); g.setValueAtTime(now, t); g.setTargetAtTime(0, t, Math.max(.003, p.r / 4));
    const fd = v.filter.detune; fd.cancelScheduledValues(t); fd.setTargetAtTime(p.envAmt * 1200 * p.fs * 0, t, Math.max(.003, p.fr / 4));
    const end = t + p.r * 1.6 + .08;
    for (const node of v.all) stopAt(node, end);
    v.all[0].onended = () => { [v.pre, v.dry, v.ringNode, v.ringWet, v.mix, v.filter, v.vca, v.subG, v.noiseG, v.fmG, ...v.oscs.map(x => x.g), ...v.all].forEach(off); };
  }
  play(note, dur, opts = {}) {          // a scheduled note of known length
    const t = opts.time ?? A.now();
    const id = this.noteOn(note, Object.assign({}, opts, { time: t }));
    this.noteOff(id, { time: t + dur });
    return id;
  }
  allOff() { for (const id of [...this.voices.keys()]) this.noteOff(id); this.stack = []; }
  dispose() { this.allOff(); setTimeout(() => { stopAt(this.lfo, 0); [this.out, this.trem, this.panner, this.lfo, this.lfoSmooth, this.lfoPitch, this.lfoCut, this.lfoAmp, this.lfoPan].forEach(off); }, 2500); }
}
A.Synth = Synth;

/* ---------- plucked string (Karplus–Strong) for guitar-ish pedal demos ---------- */
const pluckCache = new Map();
A.pluckBuffer = function (midi, opts = {}) {
  A.audio();
  const bright = opts.bright ?? .5, key = midi + '/' + bright;
  if (pluckCache.has(key)) return pluckCache.get(key);
  const sr = ctx.sampleRate, f = mtof(midi), len = Math.floor(sr * 2.2), N = Math.max(2, Math.round(sr / f));
  const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0), line = new Float32Array(N);
  let seed = midi * 7919 + 13;
  for (let i = 0; i < N; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; line[i] = seed / 2147483648 - 1; }
  // A short delay line fed back through a gentle average: the string's loss makes high harmonics die first.
  const decay = .996 - (1 - bright) * .004, mixA = .5 + bright * .3;
  let idx = 0, prev = 0;
  for (let i = 0; i < len; i++) {
    const cur = line[idx];
    const next = decay * (mixA * cur + (1 - mixA) * prev);
    prev = cur; line[idx] = next; d[i] = cur * .5;
    idx = (idx + 1) % N;
  }
  pluckCache.set(key, buf); return buf;
};
A.pluck = function (midi, t, dest, opts = {}) {
  const src = ctx.createBufferSource(); src.buffer = A.pluckBuffer(midi, opts);
  const g = gain(opts.velocity ?? .8), len = opts.dur ?? 1.6;
  src.connect(g).connect(dest || core.bus);
  g.gain.setValueAtTime(opts.velocity ?? .8, t + len); g.gain.setTargetAtTime(0, t + len, .06);
  src.start(t); src.stop(t + len + .4); src.onended = () => { off(src); off(g); };
};

/* ---------- drum voices (analog-style) ---------- */
function env(g, t, peak, decay, attack = .001) {
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setTargetAtTime(0, t + attack, decay / 4);
}
function noiseSrc(t, dur, color = 'white') {
  const n = ctx.createBufferSource(); n.buffer = A.noiseBuffer(color); n.loop = true;
  n.start(t, Math.random() * 2); n.stop(t + dur); return n;
}
function cleanup(nodes, at) { setTimeout(() => nodes.forEach(off), Math.max(0, (at - ctx.currentTime) * 1000) + 300); }
const hatFreqs = [205.3, 304.4, 369.6, 522.7, 540, 800]; // six detuned squares: the classic analog-hat recipe
const DRUMS = {
  kick(t, d, o) {   // a sine that starts high and falls: the punch is the pitch drop
    const pitch = o.pitch ?? 50, dec = o.decay ?? .55, o1 = osc('sine', pitch * 5), g = gain(0);
    o1.frequency.setValueAtTime(pitch * (o.sweep ?? 5), t);
    o1.frequency.exponentialRampToValueAtTime(pitch, t + (o.sweepTime ?? .045));
    o1.connect(g).connect(d); env(g, t, (o.level ?? 1) * 1.1, dec);
    const c = noiseSrc(t, .02), cg = gain(0), hp = biquad('highpass', 2500);
    c.connect(hp).connect(cg).connect(d); env(cg, t, (o.click ?? .3) * .6, .015);
    o1.start(t); o1.stop(t + dec * 1.6 + .1); cleanup([o1, g, c, cg, hp], t + dec * 1.6 + .2);
  },
  // The bridged-T idea: a resonant filter that rings when it gets a short kick of voltage, then dies on its own.
  ping(t, d, o) {
    const f = o.pitch ?? 55, decay = o.decay ?? .4, Q = Math.max(2, decay * Math.PI * f);
    const len = Math.max(8, Math.round(ctx.sampleRate / (4 * f)));
    const b = ctx.createBuffer(1, len, ctx.sampleRate); b.getChannelData(0).fill(1);
    const s = ctx.createBufferSource(); s.buffer = b;
    const bp = biquad('bandpass', f, Q), g = gain((o.level ?? 1) * .75 * 2 * Q / Math.PI);
    s.connect(bp).connect(g).connect(d); s.start(t);
    if (o.click) { const c = noiseSrc(t, .01), cg = gain(0), hp = biquad('highpass', 3000); c.connect(hp).connect(cg).connect(d); env(cg, t, o.click * .5, .01); }
    cleanup([s, bp, g], t + decay * 4 + .2);
  },
  snare(t, d, o) {
    const dec = o.decay ?? .2, lv = o.level ?? 1;
    const t1 = osc('triangle', o.pitch ?? 185), t2 = osc('triangle', (o.pitch ?? 185) * 1.78), tg = gain(0);
    t1.connect(tg); t2.connect(tg); tg.connect(d); env(tg, t, .45 * lv, .08);
    const n = noiseSrc(t, dec * 2), bp = biquad('highpass', 1200), ng = gain(0);
    n.connect(bp).connect(ng).connect(d); env(ng, t, .55 * lv * (o.snappy ?? 1), dec);
    [t1, t2].forEach(x => { x.start(t); x.stop(t + .3); }); cleanup([t1, t2, tg, n, bp, ng], t + dec * 2);
  },
  hat(t, d, o) {
    const dec = o.decay ?? .05, sum = gain(.18), bp = biquad('bandpass', 10000, .8), hp = biquad('highpass', 7000), g = gain(0);
    const os = hatFreqs.map(f => { const x = osc('square', f * (o.tune ?? 1)); x.connect(sum); x.start(t); x.stop(t + dec * 4 + .05); return x; });
    sum.connect(bp).connect(hp).connect(g).connect(d); env(g, t, (o.level ?? 1) * .5, dec);
    cleanup([...os, sum, bp, hp, g], t + dec * 4 + .1);
  },
  openhat(t, d, o) { DRUMS.hat(t, d, Object.assign({ decay: .42 }, o)); },
  clap(t, d, o) {
    const n = noiseSrc(t, .5), bp = biquad('bandpass', 1300, 1.1), g = gain(0), lv = o.level ?? 1;
    n.connect(bp).connect(g).connect(d);
    g.gain.setValueAtTime(0, t);
    [0, .011, .022, .034].forEach((dt, i) => { g.gain.setValueAtTime(.7 * lv, t + dt); g.gain.setTargetAtTime(i === 3 ? 0 : .08, t + dt + .001, i === 3 ? .045 : .003); });
    cleanup([n, bp, g], t + .5);
  },
  tom(t, d, o) { DRUMS.kick(t, d, Object.assign({ pitch: 98, decay: .4, sweep: 1.6, sweepTime: .09, click: .15 }, o)); },
  boom(t, d, o) { DRUMS.kick(t, d, Object.assign({ pitch: 44, decay: 1.6, sweep: 1.4, sweepTime: .14, click: .05 }, o)); },
  rim(t, d, o) {
    const x = osc('square', 1700), bp = biquad('bandpass', 1700, 9), g = gain(0);
    x.connect(bp).connect(g).connect(d); env(g, t, (o.level ?? 1) * .9, .022);
    x.start(t); x.stop(t + .08); cleanup([x, bp, g], t + .1);
  },
  shaker(t, d, o) {
    const n = noiseSrc(t, .2), hp = biquad('highpass', 6500), g = gain(0);
    n.connect(hp).connect(g).connect(d); env(g, t, (o.level ?? 1) * .45, .06, .012);
    cleanup([n, hp, g], t + .25);
  },
  tamb(t, d, o) {   // noise plus a few bright jingles; "twirl" plays a fast roll
    const hits = o.twirl ? 6 : 1;
    for (let i = 0; i < hits; i++) {
      const tt = t + i * .045, lv = (o.level ?? 1) * (o.twirl ? .5 + .5 * Math.sin(i / hits * Math.PI) : 1);
      const n = noiseSrc(tt, .25), hp = biquad('highpass', 7500), g = gain(0);
      n.connect(hp).connect(g).connect(d); env(g, tt, lv * .4, .12, .003);
      const j = osc('square', 6200 + i * 130), jb = biquad('bandpass', 6500, 6), jg = gain(0);
      j.connect(jb).connect(jg).connect(d); env(jg, tt, lv * .08, .08);
      j.start(tt); j.stop(tt + .2); cleanup([n, hp, g, j, jb, jg], tt + .3);
    }
  },
  crash(t, d, o) {
    const dec = o.decay ?? 1.8, n = noiseSrc(t, dec * 1.5), hp = biquad('highpass', 4000), g = gain(0);
    n.connect(hp).connect(g).connect(d); env(g, t, (o.level ?? 1) * .45, dec, .002);
    DRUMS.hat(t, d, { decay: dec * .7, level: .6 * (o.level ?? 1), tune: 1.4 });
    cleanup([n, hp, g], t + dec * 1.5);
  },
  pew(t, d, o) {   // a laser: one oscillator diving in pitch
    const x = osc(o.wave || 'square', o.from ?? 2200), g = gain(0), lp = biquad('lowpass', 5000);
    x.frequency.setValueAtTime(o.from ?? 2200, t);
    x.frequency.exponentialRampToValueAtTime(o.to ?? 90, t + (o.time ?? .25));
    x.connect(lp).connect(g).connect(d); env(g, t, (o.level ?? 1) * .35, (o.time ?? .25) * 1.2);
    x.start(t); x.stop(t + (o.time ?? .25) * 2); cleanup([x, g, lp], t + (o.time ?? .25) * 2 + .1);
  }
};
A.DRUM_NAMES = { kick: 'Kick', snare: 'Snare', hat: 'Hat', openhat: 'Open hat', clap: 'Clap', tom: 'Tom', boom: 'Boom', rim: 'Rim', shaker: 'Shaker', tamb: 'Tambourine', crash: 'Crash', pew: 'Laser', ping: 'Ping kick' };
A.drum = function (name, t, dest, opts = {}) { A.audio(); (DRUMS[name] || DRUMS.kick)(t ?? ctx.currentTime, dest || core.bus, opts); };

/* ---------- impulse responses for the reverb pedal ---------- */
const irCache = new Map();
A.impulse = function (type, seconds) {
  const sec = clamp(seconds, .2, type === 'cistern' ? 20 : 8);
  const key = type + '/' + sec.toFixed(1);
  if (irCache.has(key)) return irCache.get(key);
  const sr = ctx.sampleRate, len = Math.ceil(sr * sec), buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let seed = 991 + ch * 4441, lp = 0;
    const dark = { spring: .5, room: .55, hall: .3, plate: .85, cistern: .16, reverse: .35 }[type] ?? .4;
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const w = seed / 2147483648 - 1, tt = i / sr;
      lp += dark * (w - lp);                             // darker tail = more smoothing
      let v = lp * Math.exp(-6.9 * tt / sec);              // −60 dB at the decay time
      if (type === 'plate') v *= Math.min(1, tt / .004);
      if (type === 'room' && tt < .06) v *= .4;
      if (type === 'hall' || type === 'cistern') v *= Math.min(1, tt / .03);
      d[i] = v;
    }
    if (type === 'room') for (const [ms, a] of [[7, .7], [13, .5], [19, .45], [29, .35], [37, .3], [47, .22]]) {
      const i = Math.round(ms * (ch ? 1.07 : 1) * sr / 1000); if (i < len) d[i] += a * (ch ? -1 : 1);
    }
    if (type === 'spring') {   // springs disperse: each return arrives as a little falling chirp
      for (let k = 0; k * .034 < sec; k++) {
        const start = Math.round((k * .034 + .006 + ch * .002) * sr), amp = .55 * Math.exp(-3.2 * k * .034 / (sec * .5));
        for (let j = 0; j < sr * .02 && start + j < len; j++) {
          const tt = j / sr, f = 3200 - 2600 * (tt / .02);
          d[start + j] += amp * Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt * 120);
        }
      }
    }
    if (type === 'reverse') d.reverse();
    let peak = 0; for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
    const norm = .9 / (peak || 1); for (let i = 0; i < len; i++) d[i] *= norm * (type === 'reverse' ? .5 : .35);
  }
  if (irCache.size > 12) irCache.delete(irCache.keys().next().value);
  irCache.set(key, buf); return buf;
};

/* ---------- WAV recorder (captures the master output) ---------- */
A.recorder = {
  rec: null,
  start(maxSeconds = 300) {
    A.audio();
    if (this.rec) return;
    const proc = ctx.createScriptProcessor(4096, 2, 2), L = [], R = [];
    let frames = 0; const limit = maxSeconds * ctx.sampleRate;
    proc.onaudioprocess = e => {
      if (frames > limit) return;
      L.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      R.push(new Float32Array(e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : e.inputBuffer.getChannelData(0)));
      frames += e.inputBuffer.length;
    };
    const silent = gain(0);
    core.master.connect(proc); proc.connect(silent).connect(ctx.destination);
    this.rec = { proc, silent, L, R, started: ctx.currentTime };
  },
  seconds() { return this.rec ? ctx.currentTime - this.rec.started : 0; },
  stop() {
    const r = this.rec; if (!r) return null; this.rec = null;
    off(r.proc); off(r.silent); try { core.master.disconnect(r.proc); } catch (e) { /* gone */ }
    const n = r.L.reduce((s, a) => s + a.length, 0), sr = ctx.sampleRate;
    const out = new DataView(new ArrayBuffer(44 + n * 4));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
    out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true);
    str(36, 'data'); out.setUint32(40, n * 4, true);
    let o = 44;
    for (let c = 0; c < r.L.length; c++) for (let i = 0; i < r.L[c].length; i++) {
      out.setInt16(o, clamp(r.L[c][i], -1, 1) * 32767, true); out.setInt16(o + 2, clamp(r.R[c][i], -1, 1) * 32767, true); o += 4;
    }
    return new Blob([out], { type: 'audio/wav' });
  }
};

/* ---------- lookahead clock shared by sequencers ---------- */
const subs = new Set();
let timer = 0;
A.clock = {
  add(fn) { subs.add(fn); if (!timer) timer = setInterval(() => { if (!ctx) return; const now = ctx.currentTime; for (const f of [...subs]) f(now, now + .14); }, 25); return () => A.clock.remove(fn); },
  remove(fn) { subs.delete(fn); if (!subs.size && timer) { clearInterval(timer); timer = 0; } }
};

/* ---------- tiny event bus for "something just played" (visuals, tasks) ---------- */
const listeners = new Set();
A.on = fn => { listeners.add(fn); return () => listeners.delete(fn); };
A.emit = ev => listeners.forEach(f => { try { f(ev); } catch (e) { console.error(e); } });
})();
