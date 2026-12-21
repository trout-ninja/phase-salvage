/* Phase Salvage Academy · effect pedals and pedal chains (native Web Audio nodes only). */
(function () {
'use strict';
const A = window.PSA;
const { clamp } = A.util;
let ctx;
const g = v => A.nodes.gain(v), bq = (t, f, q) => A.nodes.biquad(t, f, q), off = A.nodes.off;
const now = () => ctx.currentTime;
const smooth = (param, v, k = .015) => param.setTargetAtTime(v, now(), k);
const dB = d => Math.pow(10, d / 20);
const SYNC = { free: 0, '1/2': 2, '1/4': 1, '1/4.': 1.5, '1/4T': 2 / 3, '1/8': .5, '1/8.': .75, '1/8T': 1 / 3, '1/16': .25 };
A.SYNC = SYNC;

/* transfer curves */
function curve(fn, n = 4096) { const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = fn(-1 + 2 * i / (n - 1)); return c; }
const CURVES = {};
function soft() { return CURVES.soft || (CURVES.soft = curve(x => Math.tanh(2.5 * x) / Math.tanh(2.5))); }
function rect() { return CURVES.rect || (CURVES.rect = new Float32Array([1, 0, 1])); }
function fuzzCurve(bias) { const k = 'f' + bias.toFixed(2); return CURVES[k] || (CURVES[k] = curve(x => x >= 0 ? Math.min(1, x * 3) : Math.max(-(1 - bias * .75), x * 3))); }
function crushCurve(bits) { const k = 'b' + bits; const L = Math.pow(2, bits - 1); return CURVES[k] || (CURVES[k] = curve(x => Math.round(x * L) / L, 8192)); }
function stepCurve(thr) { return curve(x => x >= thr ? 1 : 0, 2048); }

/* ---------- definitions ----------
   params: key → [label, min, max, step, default, unit, scale|options] */
const P = A.PEDALS = {};
function def(id, o) { P[id] = Object.assign({ id }, o); }

function mixer(input, output, wetNode) {   // dry/wet blend helper
  const dry = g(1), wet = g(0); input.connect(dry).connect(output); wetNode.connect(wet).connect(output);
  return v => { smooth(dry.gain, Math.cos(v * Math.PI / 2)); smooth(wet.gain, Math.sin(v * Math.PI / 2)); };
}

def('drive', { name: 'Overdrive', cat: 'gain', color: '#e8a64c', views: ['transfer', 'scope', 'spectrum'],
  params: { drive: ['Drive', 0, 1, .01, .45], tone: ['Tone', 400, 12000, 10, 4500, 'Hz', 'log'], level: ['Level', 0, 1.5, .01, .8], mix: ['Blend', 0, 1, .01, 1] },
  make() {
    const input = g(), output = g(), pre = g(1), sh = ctx.createWaveShaper(), tone = bq('lowpass', 4500, .7), post = g(.8);
    sh.curve = soft(); sh.oversample = '4x';
    input.connect(pre).connect(sh).connect(tone).connect(post);
    const blend = mixer(input, output, post);
    const self = { input, output, nodes: [tone],
      set(k, v) { if (k === 'drive') smooth(pre.gain, 1 + v * v * 40); if (k === 'tone') smooth(tone.frequency, v); if (k === 'level') smooth(post.gain, v * (1 - .45 * self.p.drive)); if (k === 'mix') blend(v); if (k === 'drive') self.set('level', self.p.level); },
      transfer: x => { const y = clamp(x * (1 + self.p.drive * self.p.drive * 40), -1, 1); return Math.tanh(2.5 * y) / Math.tanh(2.5); } };
    return self;
  } });

def('fuzz', { name: 'Fuzz', cat: 'gain', color: '#d86b4f', views: ['transfer', 'scope', 'spectrum'],
  params: { fuzz: ['Fuzz', 0, 1, .01, .7], bias: ['Bias (asymmetry)', 0, 1, .01, .25], tone: ['Tone', 400, 10000, 10, 3000, 'Hz', 'log'], level: ['Level', 0, 1.5, .01, .55] },
  make() {
    const input = g(), output = g(), pre = g(1), sh = ctx.createWaveShaper(), dc = bq('highpass', 25, .7), tone = bq('lowpass', 3000, .7), post = g(.55);
    sh.oversample = '4x'; input.connect(pre).connect(sh).connect(dc).connect(tone).connect(post).connect(output);
    const self = { input, output, nodes: [tone],
      set(k, v) { if (k === 'fuzz') smooth(pre.gain, 1 + v * 90); if (k === 'bias') sh.curve = fuzzCurve(v); if (k === 'tone') smooth(tone.frequency, v); if (k === 'level') smooth(post.gain, v); },
      transfer: x => { const y = clamp(x * (1 + self.p.fuzz * 90), -1, 1); return y >= 0 ? Math.min(1, y * 3) : Math.max(-(1 - self.p.bias * .75), y * 3); } };
    return self;
  } });

def('octave', { name: 'Octave fuzz', cat: 'gain', color: '#c8578e', views: ['transfer', 'scope', 'spectrum'],
  params: { blend: ['Octave blend', 0, 1, .01, .65], fuzz: ['Fuzz', 0, 1, .01, .35], tone: ['Tone', 500, 10000, 10, 4000, 'Hz', 'log'], level: ['Level', 0, 1.5, .01, .8] },
  make() {
    const input = g(), output = g(), pre = g(1), sh = ctx.createWaveShaper(), rectifier = ctx.createWaveShaper(), dc = bq('highpass', 40, .7), tone = bq('lowpass', 4000, .7), post = g(.8);
    sh.curve = soft(); rectifier.curve = rect(); sh.oversample = rectifier.oversample = '4x';
    // Flipping the bottom half of every cycle upward (|x|) makes two bumps per cycle: twice the frequency.
    input.connect(pre).connect(sh); sh.connect(rectifier).connect(dc);
    const octG = g(0), dryG = g(1); dc.connect(octG).connect(tone); sh.connect(dryG).connect(tone); tone.connect(post).connect(output);
    const self = { input, output, nodes: [tone],
      set(k, v) { if (k === 'blend') { smooth(octG.gain, v * 1.6); smooth(dryG.gain, 1 - v); } if (k === 'fuzz') smooth(pre.gain, 1 + v * 25); if (k === 'tone') smooth(tone.frequency, v); if (k === 'level') smooth(post.gain, v); },
      transfer: x => { const s = clamp(x * (1 + self.p.fuzz * 25), -1, 1), y = Math.tanh(2.5 * s) / Math.tanh(2.5); return (1 - self.p.blend) * y + self.p.blend * (Math.abs(y) * 1.6 - .5); } };
    return self;
  } });

def('crush', { name: 'Bitcrusher', cat: 'gain', color: '#9aa04f', views: ['transfer', 'scope', 'spectrum'],
  params: { bits: ['Bits', 1, 12, 1, 4], mix: ['Blend', 0, 1, .01, 1], level: ['Level', 0, 1.5, .01, .8] },
  make() {
    const input = g(), output = g(), sh = ctx.createWaveShaper(), post = g(.8); input.connect(sh).connect(post);
    const blend = mixer(input, output, post);
    const self = { input, output,
      set(k, v) { if (k === 'bits') sh.curve = crushCurve(v); if (k === 'mix') blend(v); if (k === 'level') smooth(post.gain, v); },
      transfer: x => { const L = Math.pow(2, self.p.bits - 1); return Math.round(x * L) / L; } };
    return self;
  } });

def('comp', { name: 'Compressor', cat: 'dynamics', color: '#6fb6c9', views: ['comp', 'history', 'scope'],
  params: { threshold: ['Threshold', -60, 0, 1, -28, 'dB'], ratio: ['Ratio', 1, 20, .1, 6, ':1'], attack: ['Attack', .001, .2, .001, .01, 's', 'log'], release: ['Release', .02, 1, .01, .2, 's', 'log'], makeup: ['Makeup', 0, 24, .5, 8, 'dB'] },
  make() {
    const input = g(), output = g(), c = ctx.createDynamicsCompressor(), mk = g(1); c.knee.value = 4;
    input.connect(c).connect(mk).connect(output);
    return { input, output, comp: c, reduction: () => c.reduction,
      set(k, v) { if (k === 'makeup') smooth(mk.gain, dB(v)); else c[k].setTargetAtTime(v, now(), .01); } };
  } });

def('gate', { name: 'Noise gate', cat: 'dynamics', color: '#7f9fb0', views: ['history', 'scope'],
  params: { threshold: ['Threshold', -60, -3, 1, -24, 'dB'], release: ['Release', .01, .8, .01, .06, 's', 'log'], key: ['Listens to', 0, 1, 1, 0, '', ['its own input', 'the dry source']] },
  make(chain) {
    const input = g(), output = g(), vca = g(0), r = ctx.createWaveShaper(), follow = bq('lowpass', 40, .5), step = ctx.createWaveShaper(), sm = bq('lowpass', 3, .5);
    r.curve = rect(); input.connect(vca).connect(output);
    // envelope follower → threshold switch → smoothing → the gate's volume knob
    r.connect(follow).connect(step).connect(sm).connect(vca.gain);
    let keySrc = null;
    const self = { input, output,
      set(k, v) {
        if (k === 'threshold') step.curve = stepCurve(dB(v) * .64);
        if (k === 'release') smooth(sm.frequency, 1 / (2 * Math.PI * v));
        if (k === 'key') { if (keySrc) try { keySrc.disconnect(r); } catch (e) { /* not linked */ } keySrc = v && chain.key ? chain.key : input; keySrc.connect(r); }
      },
      threshold: () => dB(self.p.threshold) };
    return self;
  } });

def('eq', { name: 'Three-band EQ', cat: 'filter', color: '#b6d36b', views: ['response', 'spectrum'],
  params: { low: ['Low (200 Hz)', -18, 18, .5, 0, 'dB'], mid: ['Mid', -18, 18, .5, 0, 'dB'], freq: ['Mid frequency', 150, 6000, 10, 900, 'Hz', 'log'], high: ['High (3.2 kHz)', -18, 18, .5, 0, 'dB'] },
  make() {
    const input = g(), output = g(), lo = bq('lowshelf', 200), mid = bq('peaking', 900, .9), hi = bq('highshelf', 3200);
    input.connect(lo).connect(mid).connect(hi).connect(output);
    return { input, output, nodes: [lo, mid, hi],
      set(k, v) { if (k === 'low') smooth(lo.gain, v, .005); if (k === 'mid') smooth(mid.gain, v, .005); if (k === 'freq') smooth(mid.frequency, v, .005); if (k === 'high') smooth(hi.gain, v, .005); } };
  } });

function makeSweepFilter(kind) {
  return function (chain) {
    const input = g(), output = g(), f = bq(kind === 'wah' ? 'bandpass' : 'lowpass', 800, 6), mk = g(kind === 'wah' ? 3.2 : 1.1), dry = g(kind === 'wah' ? .12 : 0);
    const r = ctx.createWaveShaper(), follow = bq('lowpass', 9, .5), sens = g(0), lfo = A.nodes.osc('sine', 1.5), lfoG = g(0), viz = bq(f.type, 800, 6);
    r.curve = rect(); input.connect(f).connect(mk).connect(output); input.connect(dry).connect(output);
    input.connect(r).connect(follow).connect(sens).connect(f.detune); lfo.connect(lfoG).connect(f.detune); lfo.start();
    const t0 = now();
    const self = { input, output, nodes: [viz],
      position() {   // where the filter sits right now (for the picture)
        const p = self.p; let cents = 0;
        if (p.mode === 1) cents = Math.sin(2 * Math.PI * p.rate * (now() - t0)) * p.depth * 1800;
        if (p.mode === 2 || kind === 'env') cents = (self.level || 0) * p.sens * 4800 * (kind === 'env' && p.down ? -1 : 1);
        return clamp(self.base() * Math.pow(2, cents / 1200), 60, 12000);
      },
      base() { return kind === 'wah' ? 350 * Math.pow(7, self.p.pos) : self.p.freq; },
      set(k, v) {
        const p = self.p;
        if (k === 'pos' || k === 'freq') smooth(f.frequency, self.base());
        if (k === 'q') smooth(f.Q, v);
        if (k === 'rate') smooth(lfo.frequency, v);
        const mode = kind === 'env' ? 2 : p.mode;
        smooth(lfoG.gain, mode === 1 ? p.depth * 1800 : 0);
        smooth(sens.gain, mode === 2 ? (p.sens ?? .5) * 4800 * (kind === 'env' && p.down ? -1 : 1) : 0);
        viz.Q.value = p.q;
      },
      dispose() { A.nodes.stopAt(lfo, 0); } };
    return self;
  };
}
def('wah', { name: 'Wah', cat: 'filter', color: '#e3c25a', views: ['response', 'spectrum', 'scope'],
  params: { pos: ['Pedal position (heel → toe)', 0, 1, .01, .45], q: ['Resonance (Q)', 1, 15, .1, 6], mode: ['Who moves it', 0, 2, 1, 0, '', ['your thumb', 'an LFO (auto-wah)', 'how hard you play']], rate: ['LFO rate', .1, 8, .01, 1.6, 'Hz', 'log'], depth: ['LFO depth', 0, 1, .01, .7], sens: ['Sensitivity', 0, 1, .01, .5] },
  make: makeSweepFilter('wah') });
def('env', { name: 'Envelope filter', cat: 'filter', color: '#f08a4b', views: ['response', 'history', 'scope'],
  params: { freq: ['Resting cutoff', 80, 2000, 1, 250, 'Hz', 'log'], q: ['Resonance (Q)', .7, 16, .1, 7], sens: ['Sensitivity', 0, 1, .01, .6], down: ['Sweep', 0, 1, 1, 0, '', ['up', 'down']] },
  make: makeSweepFilter('env') });

function lfoDelay({ base, depth, rate, feedback, stereo }) {
  const input = g(), output = g(), wet = g(1), lfo = A.nodes.osc('sine', rate), lfo2 = A.nodes.osc('sine', rate * 1.07), parts = [];
  const sides = stereo ? [-1, 1] : [0];
  sides.forEach((side, i) => {
    const d = ctx.createDelay(.1), dg = g(depth), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : g(1), fb = g(0);
    d.delayTime.value = base; (i ? lfo2 : lfo).connect(dg).connect(d.delayTime);
    if (pan.pan) pan.pan.value = side * .85;
    input.connect(d); d.connect(pan).connect(wet); d.connect(fb).connect(d);
    parts.push({ d, dg, fb });
  });
  lfo.start(); lfo2.start();
  return { input, output, wet, lfo, lfo2, parts };
}
def('chorus', { name: 'Chorus', cat: 'mod', color: '#7fd1c1', views: ['lfo', 'scope', 'spectrum'],
  params: { rate: ['Rate', .05, 6, .01, .8, 'Hz', 'log'], depth: ['Depth', 0, 1, .01, .55], mix: ['Blend', 0, 1, .01, .5] },
  make() {
    const x = lfoDelay({ base: .018, depth: .003, rate: .8, stereo: true }), blend = mixer(x.input, x.output, x.wet);
    return { input: x.input, output: x.output, delayMs: () => 18,
      set(k, v) { if (k === 'rate') { smooth(x.lfo.frequency, v); smooth(x.lfo2.frequency, v * 1.07); } if (k === 'depth') x.parts.forEach(p => smooth(p.dg.gain, .0065 * v)); if (k === 'mix') blend(v); },
      dispose() { A.nodes.stopAt(x.lfo, 0); A.nodes.stopAt(x.lfo2, 0); } };
  } });
def('flanger', { name: 'Flanger', cat: 'mod', color: '#86b3e6', views: ['comb', 'spectrum', 'scope'],
  params: { rate: ['Rate', .03, 4, .01, .25, 'Hz', 'log'], depth: ['Depth', 0, 1, .01, .8], delay: ['Shortest delay', 3, 12, .1, 3.5, 'ms'], feedback: ['Feedback (regen)', -.92, .92, .01, .6], mix: ['Blend', 0, 1, .01, .5] },
  make() {
    const x = lfoDelay({ base: .004, depth: .002, rate: .25, stereo: false }), blend = mixer(x.input, x.output, x.wet), t0 = now(), p0 = x.parts[0];
    const self = { input: x.input, output: x.output,
      delayNow() { const p = self.p, dep = p.depth * 3; return p.delay + dep * (1 + Math.sin(2 * Math.PI * p.rate * (now() - t0))) / 2; },
      set(k, v) { const p = self.p; if (k === 'rate') smooth(x.lfo.frequency, v); if (k === 'depth' || k === 'delay') { smooth(p0.d.delayTime, (p.delay + p.depth * 1.5) / 1000); smooth(p0.dg.gain, p.depth * .0015); } if (k === 'feedback') smooth(p0.fb.gain, v); if (k === 'mix') blend(v); },
      dispose() { A.nodes.stopAt(x.lfo, 0); A.nodes.stopAt(x.lfo2, 0); } };
    return self;
  } });
def('vibrato', { name: 'Vibrato / vibe', cat: 'mod', color: '#a493e0', views: ['lfo', 'scope', 'spectrum'],
  params: { rate: ['Rate', .1, 10, .01, 5, 'Hz', 'log'], depth: ['Depth', 0, 1, .01, .4], mix: ['Blend (1 = pure vibrato)', 0, 1, .01, 1] },
  make() {
    const x = lfoDelay({ base: .006, depth: .002, rate: 5, stereo: false }), blend = mixer(x.input, x.output, x.wet);
    return { input: x.input, output: x.output,
      set(k, v) { if (k === 'rate') smooth(x.lfo.frequency, v); if (k === 'depth') smooth(x.parts[0].dg.gain, .004 * v); if (k === 'mix') blend(v); },
      dispose() { A.nodes.stopAt(x.lfo, 0); A.nodes.stopAt(x.lfo2, 0); } };
  } });
def('phaser', { name: 'Phaser', cat: 'mod', color: '#e27fb4', views: ['notch', 'spectrum', 'scope'],
  params: { rate: ['Rate', .03, 6, .01, .4, 'Hz', 'log'], depth: ['Depth', 0, 1, .01, .8], freq: ['Centre', 150, 2500, 1, 600, 'Hz', 'log'], feedback: ['Feedback', 0, .85, .01, .3], mix: ['Blend', 0, 1, .01, .5] },
  make() {
    const input = g(), output = g(), wet = g(1), fb = g(.3), lfo = A.nodes.osc('sine', .4), lfoG = g(0), sum = g(1), aps = [], viz = [], t0 = now();
    input.connect(sum); let prev = sum;
    for (let i = 0; i < 6; i++) { const ap = bq('allpass', 600, .6); prev.connect(ap); prev = ap; lfoG.connect(ap.detune); aps.push(ap); viz.push(bq('allpass', 600, .6)); }
    prev.connect(wet); prev.connect(fb).connect(sum); lfo.connect(lfoG); lfo.start();
    const blend = mixer(input, output, wet);
    const self = { input, output, nodes: viz,
      sync() { const p = self.p, cents = Math.sin(2 * Math.PI * p.rate * (now() - t0)) * p.depth * 2400; viz.forEach(v => { v.frequency.value = p.freq; v.detune.value = cents; }); },
      set(k, v) { if (k === 'rate') smooth(lfo.frequency, v); if (k === 'depth') smooth(lfoG.gain, v * 2400); if (k === 'freq') aps.forEach(a => smooth(a.frequency, v)); if (k === 'feedback') smooth(fb.gain, v); if (k === 'mix') blend(v); },
      dispose() { A.nodes.stopAt(lfo, 0); } };
    return self;
  } });
def('tremolo', { name: 'Tremolo', cat: 'mod', color: '#9fd36f', views: ['lfo', 'history', 'scope'],
  params: { rate: ['Rate', .3, 16, .01, 5, 'Hz', 'log'], sync: ['Lock to tempo', 0, 8, 1, 0, '', ['free', '1/2', '1/4', '1/4.', '1/4T', '1/8', '1/8.', '1/8T', '1/16']], depth: ['Depth', 0, 1, .01, .8], shape: ['Shape', 0, 2, 1, 0, '', ['smooth (sine)', 'triangle', 'chop (square)']] },
  make(chain) {
    const input = g(), output = g(), vca = g(1), lfo = A.nodes.osc('sine', 5), sm = bq('lowpass', 60, .5), dg = g(0);
    input.connect(vca).connect(output); lfo.connect(sm).connect(dg).connect(vca.gain); lfo.start();
    const self = { input, output,
      hz() { const p = self.p, key = ['free', '1/2', '1/4', '1/4.', '1/4T', '1/8', '1/8.', '1/8T', '1/16'][p.sync]; return p.sync ? (chain.bpm ? chain.bpm() : 100) / 60 / SYNC[key] : p.rate; },
      set(k, v) { const p = self.p; lfo.type = ['sine', 'triangle', 'square'][p.shape]; smooth(lfo.frequency, self.hz()); smooth(dg.gain, p.depth / 2 * (p.shape === 2 ? .9 : 1)); smooth(vca.gain, 1 - p.depth / 2); },
      dispose() { A.nodes.stopAt(lfo, 0); } };
    return self;
  } });
def('autopan', { name: 'Auto-pan', cat: 'mod', color: '#71c7a0', views: ['lfo', 'scope'],
  params: { rate: ['Rate', .05, 8, .01, .6, 'Hz', 'log'], depth: ['Width', 0, 1, .01, .9] },
  make() {
    const input = g(), output = g(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : g(1), lfo = A.nodes.osc('sine', .6), dg = g(.9);
    input.connect(pan).connect(output); if (pan.pan) lfo.connect(dg).connect(pan.pan); lfo.start();
    return { input, output, set(k, v) { if (k === 'rate') smooth(lfo.frequency, v); if (k === 'depth') smooth(dg.gain, v); }, dispose() { A.nodes.stopAt(lfo, 0); } };
  } });
def('ring', { name: 'Ring modulator', cat: 'mod', color: '#c98bf2', views: ['spectrum', 'scope'],
  params: { freq: ['Carrier', 1, 3000, 1, 30, 'Hz', 'log'], mix: ['Blend', 0, 1, .01, 1] },
  make() {
    const input = g(), output = g(), rm = g(0), car = A.nodes.osc('sine', 30), post = g(1.4);
    // The carrier wiggles this gain between −1 and +1, so the output is input × carrier.
    input.connect(rm).connect(post); car.connect(rm.gain); car.start();
    const blend = mixer(input, output, post);
    return { input, output, carrier: () => car.frequency.value, set(k, v) { if (k === 'freq') smooth(car.frequency, v, .005); if (k === 'mix') blend(v); }, dispose() { A.nodes.stopAt(car, 0); } };
  } });
def('delay', { name: 'Delay', cat: 'time', color: '#58b3d9', views: ['echo', 'history', 'scope'],
  params: { time: ['Time', 20, 1500, 1, 360, 'ms', 'log'], sync: ['Lock to tempo', 0, 9, 1, 0, '', ['free', '1/2', '1/4', '1/4.', '1/4T', '1/8', '1/8.', '1/8T', '1/16']], feedback: ['Feedback (repeats)', 0, .95, .01, .4], tone: ['Repeat tone', 400, 14000, 10, 5000, 'Hz', 'log'], mix: ['Echo level', 0, 1, .01, .45], tape: ['Character', 0, 1, 1, 0, '', ['clean digital', 'worn tape']] },
  make(chain) {
    const input = g(), output = g(), d = ctx.createDelay(4), tone = bq('lowpass', 5000, .6), sat = ctx.createWaveShaper(), fb = g(.4), wet = g(.45), wow = A.nodes.osc('sine', .7), wowG = g(0);
    sat.curve = soft();
    input.connect(output); input.connect(d); d.connect(tone).connect(sat).connect(wet).connect(output); sat.connect(fb).connect(d);
    wow.connect(wowG).connect(d.delayTime); wow.start();
    const self = { input, output,
      seconds() { const p = self.p, key = ['free', '1/2', '1/4', '1/4.', '1/4T', '1/8', '1/8.', '1/8T', '1/16'][p.sync]; return p.sync ? 60 / (chain.bpm ? chain.bpm() : 100) * SYNC[key] : p.time / 1000; },
      set(k, v) { const p = self.p; smooth(d.delayTime, self.seconds(), .03); if (k === 'feedback') smooth(fb.gain, v); if (k === 'tone') smooth(tone.frequency, p.tape ? Math.min(v, 3500) : v); if (k === 'mix') smooth(wet.gain, v); if (k === 'tape') { smooth(wowG.gain, v ? .0012 : 0); smooth(tone.frequency, v ? Math.min(p.tone, 3500) : p.tone); } },
      dispose() { A.nodes.stopAt(wow, 0); } };
    return self;
  } });
def('reverb', { name: 'Reverb', cat: 'time', color: '#8ab0c9', views: ['ir', 'history', 'spectrogram'],
  params: { type: ['Space', 0, 5, 1, 1, '', ['spring', 'room', 'hall', 'plate', 'cistern', 'reverse']], decay: ['Decay', .3, 20, .1, 2.2, 's', 'log'], predelay: ['Pre-delay', 0, 200, 1, 15, 'ms'], tone: ['Tone', 800, 14000, 10, 7000, 'Hz', 'log'], mix: ['Blend', 0, 1, .01, .35] },
  make() {
    const input = g(), output = g(), pre = ctx.createDelay(.5), cv = ctx.createConvolver(), tone = bq('lowpass', 7000, .5), wet = g(1);
    input.connect(pre).connect(cv).connect(tone).connect(wet);
    const blend = mixer(input, output, wet); let timer = 0, sig = '';
    const self = { input, output,
      typeName() { return ['spring', 'room', 'hall', 'plate', 'cistern', 'reverse'][self.p.type]; },
      set(k, v) {
        const p = self.p;
        if (k === 'type' || k === 'decay') { clearTimeout(timer); timer = setTimeout(() => { const s = self.typeName() + p.decay; if (s !== sig) { sig = s; cv.buffer = A.impulse(self.typeName(), self.typeName() === 'spring' ? Math.min(p.decay, 4) : p.decay); } }, sig ? 140 : 0); }
        if (k === 'predelay') smooth(pre.delayTime, v / 1000);
        if (k === 'tone') smooth(tone.frequency, v);
        if (k === 'mix') blend(v);
      } };
    return self;
  } });

A.makePedal = function (type, values, chain) {
  ctx = A.audio();
  const d = P[type]; if (!d) throw new Error('No pedal ' + type);
  const inst = d.make(chain || {});
  inst.type = type; inst.def = d; inst.p = {}; inst.on = true;
  for (const [k, spec] of Object.entries(d.params)) inst.p[k] = values && values[k] != null ? values[k] : spec[4];
  const raw = inst.set;
  inst.set = (k, v) => { inst.p[k] = v; raw.call(inst, k, v); };
  for (const k of Object.keys(d.params)) raw.call(inst, k, inst.p[k]);
  // envelope level estimate for envelope-driven pictures
  return inst;
};

/* ---------- a chain of pedals: input → pedal → pedal → … → output ---------- */
class Chain {
  constructor(dest, opts = {}) {
    ctx = A.audio();
    this.input = g(1); this.head = g(1); this.output = g(1);
    this.input.connect(this.head); this.key = this.input;
    this.output.connect(dest || A.core.bus);
    this.pedals = []; this.bpmValue = opts.bpm || 100; this.bpm = () => this.bpmValue;
    this.levelAn = ctx.createAnalyser(); this.levelAn.fftSize = 1024; this.input.connect(this.levelAn);
    this.lvBuf = new Float32Array(1024);
    this.rewire();
  }
  inputLevel() { this.levelAn.getFloatTimeDomainData(this.lvBuf); let s = 0; for (const v of this.lvBuf) s = Math.max(s, Math.abs(v)); return s; }
  add(type, values, index) { const p = A.makePedal(type, values, this); this.pedals.splice(index ?? this.pedals.length, 0, p); this.rewire(); return p; }
  remove(i) { const [p] = this.pedals.splice(i, 1); this.rewire(); if (p) { p.dispose && p.dispose(); setTimeout(() => { off(p.input); off(p.output); }, 50); } }
  move(i, j) { if (j < 0 || j >= this.pedals.length) return; const [p] = this.pedals.splice(i, 1); this.pedals.splice(j, 0, p); this.rewire(); }
  swap() { this.pedals.reverse(); this.rewire(); }
  toggle(i, on) { const p = this.pedals[i]; if (!p) return; p.on = on ?? !p.on; this.rewire(); }
  clear() { while (this.pedals.length) this.remove(0); }
  rewire() {
    off(this.head); for (const p of this.pedals) off(p.output);
    let prev = this.head;
    for (const p of this.pedals) if (p.on) { prev.connect(p.input); prev = p.output; }
    prev.connect(this.output);
  }
  setBpm(b) { this.bpmValue = b; for (const p of this.pedals) { if ('sync' in p.p) p.set('sync', p.p.sync); } }
  dispose() { this.clear(); off(this.input); off(this.head); off(this.output); }
}
A.Chain = Chain;
})();
