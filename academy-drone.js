/* Phase Salvage Academy · Drone Lab: drone voices, a pulse shaper with ramps, and a drum memory of up to 64 s. */
(function () {
'use strict';
const A = window.PSA, UI = A.ui, V = A.viz, { h, btn } = UI, { clamp, mtof, noteName } = A.util;
const app = () => A.app;

/* settings survive leaving the tab (and are saved on the device) */
const STORE = 'psa:drone:v1';
const JUST = { 0: 1, 1: 16 / 15, 2: 9 / 8, 3: 6 / 5, 4: 5 / 4, 5: 4 / 3, 6: 45 / 32, 7: 3 / 2, 8: 8 / 5, 9: 5 / 3, 10: 9 / 5, 11: 15 / 8 };
const ratio = (st, just) => just ? Math.pow(2, Math.floor(st / 12)) * JUST[((st % 12) + 12) % 12] : Math.pow(2, st / 12);
const voiceDefault = (st, on) => ({ on, st, wave: 'sawtooth', pw: .3, cutoff: 900, q: 1.5, level: .5, pan: 0, drift: .4, beat: 0, pulse: false, unison: 1 });
const SYNCS = [['1/1', 4], ['1/2', 2], ['1/4', 1], ['1/8', .5], ['1/16', .25], ['1/4T', 2 / 3], ['1/8T', 1 / 3], ['free', 0]];
const DEF = {
  root: 38, just: false, bpm: 90, master: .8, verb: .45, verbDecay: 6, echo: .25,
  voices: [voiceDefault(0, true), voiceDefault(7, true), voiceDefault(12, false), voiceDefault(19, false)],
  pulse: { sync: 3, hz: 4, gate: .5, attack: .01, decay: .15, depth: 1, ramp: 'none', rampTo: .1, rampOver: 16, rampMode: 'bounce', euclid: false, k: 5, n: 8, rot: 0, prob: 1, source: 'clock' },
  drums: { hits: [], length: 10.667, quant: 2, click: true, wash: .2, meter: 4, kit: ['kick', 'snare', 'hat', 'openhat', 'clap', 'tom', 'boom', 'tamb'], passSerial: 0 }
};
let D; try { D = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { D = null; }
D = Object.assign(JSON.parse(JSON.stringify(DEF)), D || {});
D.pulse = Object.assign({}, DEF.pulse, D.pulse); D.drums = Object.assign({}, DEF.drums, D.drums);
let saveT = 0; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(D)); } catch (e) { UI.toast('Storage full: pattern not saved.'); } }, 300); };
const PRESETS = [
  ['Root · 5th', [0, 7], 'The power-chord drone: bagpipes, hurdy-gurdy, doom metal.'],
  ['Tanpura', [-5, 0, 0, -12], 'Indian classical drone: fifth below (Pa), then the tonic (Sa) twice and its low octave.'],
  ['Hurdy-gurdy', [0, 7, 12], 'Two drone strings (root and fifth) plus the octave buzzing above.'],
  ['Open octaves', [0, 12, 24], 'Pure octaves: the most stable drone there is.'],
  ['Minor cloud', [0, 3, 7, 10], 'Minor seventh stack: dark and floating.'],
  ['Beating unison', [0, 0], 'Two voices on one note: use Beat (Hz) to make it pulse by itself.']
];

A.drone = {};
A.drone.screen = function () {
  A.audio();
  const ctx = A.core.ctx, S = app().S;
  const out = A.nodes.gain(D.master); out.connect(A.core.bus);
  const an = ctx.createAnalyser(); an.fftSize = 8192; out.connect(an);
  const fx = new A.Chain(out, { bpm: D.bpm }); fx.add('delay', { sync: 6, feedback: .5, mix: D.echo, tape: 1 }); fx.add('reverb', { type: 2, decay: D.verbDecay, mix: D.verb });
  const voiceBus = A.nodes.gain(1); voiceBus.connect(fx.input);
  const drumBus = A.nodes.gain(.9), drumDry = A.nodes.gain(1), drumWash = A.nodes.gain(D.drums.wash);
  drumBus.connect(drumDry).connect(out); drumBus.connect(drumWash).connect(fx.input);
  const disposers = [];
  /* ---- voices ---- */
  const voices = D.voices.map(v => {
    const pg = A.nodes.gain(1); pg.connect(voiceBus);
    const syn = new A.Synth(pg, { wave: v.wave, pw: v.pw, cutoff: v.cutoff, q: v.q, level: v.level, pan: v.pan, a: 1.2, d: .5, s: 1, r: 1.6, lfoRate: .09 + Math.random() * .08, lfoCut: v.drift, keytrack: 0, unison: v.unison, uniDetune: 7 });
    return { v, syn, pg, id: null };
  });
  const hold = (param, t = ctx.currentTime) => { if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t); else { const v = param.value; param.cancelScheduledValues(t); param.setValueAtTime(v, t); } };
  const freqOf = (v) => mtof(D.root) * ratio(v.st, D.just) + v.beat;
  function applyVoice(x) {
    const v = x.v;
    x.syn.set({ wave: v.wave, pw: v.pw, cutoff: v.cutoff, q: v.q, level: v.level, pan: v.pan, lfoCut: v.drift, unison: v.unison });
    if (playing && v.on && !x.id) x.id = x.syn.noteOn(0, { freq: freqOf(v) });
    else if ((!playing || !v.on) && x.id) { x.syn.noteOff(x.id); x.id = null; }
    else if (x.id) x.syn.retune(x.id, 0, { freq: freqOf(v), glide: .3 });
    if (!v.pulse || P.sourceIsSteady()) { hold(x.pg.gain); x.pg.gain.setTargetAtTime(1, ctx.currentTime, .05); }
    save();
  }
  let playing = false;
  const playBtn = UI.holdButton('◉ Drone', () => { playing = true; voices.forEach(applyVoice); startPulses(); }, () => { playing = false; voices.forEach(applyVoice); });

  /* ---- pulse shaper ---- */
  const P = {
    sourceIsSteady: () => D.pulse.source === 'off',
    next: 0, i: 0,
    period(i) { const p = D.pulse, sy = SYNCS[p.sync]; let hz = sy[1] ? D.bpm / 60 / sy[1] : p.hz; if (p.ramp === 'rate') hz = lerpRamp(i, hz, p.rampTo); return 1 / Math.max(.05, hz); },
    shape(i) { const p = D.pulse; return { gate: p.ramp === 'gate' ? lerpRamp(i, p.gate, p.rampTo) : p.gate, attack: p.ramp === 'attack' ? lerpRamp(i, p.attack, p.rampTo) : p.attack, decay: p.ramp === 'decay' ? lerpRamp(i, p.decay, p.rampTo) : p.decay }; },
    fires(i) { const p = D.pulse; if (p.euclid) { const n = Math.max(1, p.n), step = ((i + p.rot) % n + n) % n; if (Math.floor((step * p.k) / n) === Math.floor(((step - 1) * p.k) / n)) return false; } return Math.random() < p.prob; }
  };
  function lerpRamp(i, from, to) {
    const p = D.pulse, N = Math.max(1, p.rampOver); let f;
    if (p.rampMode === 'once') f = Math.min(1, i / N); else if (p.rampMode === 'loop') f = (i % N) / N; else { const c = i % (2 * N); f = c < N ? c / N : 2 - c / N; }
    return from + (to - from) * f;
  }
  function firePulse(t, i, T) {
    const p = D.pulse, s = P.shape(i), floor = 1 - p.depth, on = clamp(s.gate, .02, 1) * T;
    for (const x of voices) if (x.v.pulse && x.v.on) {
      const g = x.pg.gain; hold(g, t); g.setValueAtTime(floor, t);
      g.linearRampToValueAtTime(1, t + Math.min(Math.max(.002, s.attack), on));
      g.setValueAtTime(1, t + Math.max(on, Math.min(s.attack, on)));
      g.setTargetAtTime(floor, t + on, Math.max(.003, s.decay / 4));
    }
    plan.push({ t, T, on, a: s.attack, d: s.decay, floor });
    while (plan.length > 64) plan.shift();
  }
  let plan = [];
  function startPulses() { P.next = ctx.currentTime + .05; P.i = 0; plan = []; }
  disposers.push(A.clock.add((now, horizon) => {
    if (!playing || D.pulse.source !== 'clock') return;
    while (P.next < horizon) { const T = P.period(P.i); if (P.fires(P.i)) firePulse(Math.max(P.next, now), P.i, T); P.i++; P.next += T; }
  }));

  /* ---- drum memory ---- */
  const DR = D.drums;
  const liveHits = new WeakMap();   // hits just played by hand: don't double them in the same pass
  let loopStart = 0, drumsOn = false, recording = false, pass = 0, nextScan = 0, undo = [], redo = [];
  const loopLen = () => clamp(DR.length, 1, 64);
  const posAt = t => ((t - loopStart) % loopLen() + loopLen()) % loopLen();
  const quantStep = () => { const q = [0, 1 / 2, 1 / 4, 1 / 6, 1 / 8][DR.quant]; return q ? 60 / D.bpm * q : 0; };
  const snapshot = () => JSON.stringify(DR.hits);
  const remember = () => { undo.push(snapshot()); if (undo.length > 60) undo.shift(); redo = []; };
  function hitDrum(name, t, level = .9) {
    A.drum(name, t, drumBus, { level, twirl: name === 'tamb' && D.tambTwirl });
    if (D.pulse.source === 'drums:' + name && playing) { const i = P.i++; firePulse(t, i, P.period(i)); }
  }
  disposers.push(A.clock.add((now, horizon) => {
    if (!drumsOn) return;
    const L = loopLen(); if (nextScan < now - .05) nextScan = now;
    const from = Math.max(nextScan, loopStart), to = horizon;
    if (to <= from) return;
    // schedule every hit whose loop position falls in [from, to)
    for (const hit of DR.hits) {
      const base = loopStart + Math.floor((from - loopStart) / L) * L;
      for (const cycleStart of [base, base + L]) { const t = cycleStart + hit.t; if (t >= from && t < to && !(liveHits.has(hit) && t - liveHits.get(hit) < L * .5)) hitDrum(hit.d, t, hit.v || .9); }
    }
    if (DR.click && recording) { const beat = 60 / D.bpm, b0 = Math.ceil((from - loopStart) / beat); for (let b = b0; loopStart + b * beat < to; b++) { const t = loopStart + b * beat; if (t >= from) A.drum('rim', t, out, { level: Math.round((t - loopStart) / beat) % (DR.meter || 4) === 0 ? .5 : .25 }); } }
    nextScan = to;
  }));
  function drumsStart() { if (drumsOn) return; drumsOn = true; loopStart = ctx.currentTime + .06; nextScan = ctx.currentTime; }
  function drumsStop() { drumsOn = false; setRec(false); }
  function setRec(on) { if (on === recording) return; recording = on; recBtn.setAttribute('aria-pressed', String(on)); if (on) { remember(); pass = ++DR.passSerial; drumsStart(); UI.toast('Recording pass ' + pass + '. Tap the pads; the loop keeps going.'); } else save(); }
  const kitPads = UI.pads({ notes: DR.kit.map((_, i) => i), labels: DR.kit.map(k => A.DRUM_NAMES[k]), cls: 'kit',
    onDown: (pid, i) => {
      const name = DR.kit[i], t = ctx.currentTime;
      hitDrum(name, t);
      if (recording) {
        let pos = posAt(t + .005); const q = quantStep(); if (q) pos = (Math.round(pos / q) * q) % loopLen();
        const hit = { d: name, t: pos, v: .9, pass }; DR.hits.push(hit); liveHits.set(hit, t);
      }
    } });

  /* ---- layout ---- */
  const el = h('div', { class: 'screen drone' });
  el.append(h('section', { class: 'hero' }, h('h1', null, 'Drone Lab'),
    h('p', null, 'Build drones from up to four voices, make them breathe with the pulse shaper (gap, attack and decay that change over time), and record up to 64 seconds of drums to loop underneath or to trigger the pulses. Listen for the beating between voices: it is the life of a drone.')));
  const scope = h('canvas', { class: 'cv' }), spec = h('canvas', { class: 'cv' }), pulseCv = h('canvas', { class: 'cv' }), tl = h('canvas', { class: 'cv tall timeline' });
  disposers.push(V.add(V.scope(scope, () => an, { ms: 60 })), V.add(V.spectrum(spec, () => an, { fundamental: () => playing ? mtof(D.root) : 0 })));
  const pulsePlot = V.plot(pulseCv, (c, w, hh) => {
    V.grid(c, w, hh, 8, 2); const now = ctx.currentTime, span = 4;
    c.strokeStyle = V.C.amber; c.lineWidth = 2; c.beginPath();
    let started = false;
    for (let x = 0; x <= w; x++) {
      const t = now - 1 + x / w * span; let v = D.pulse.source === 'off' || !voices.some(z => z.v.pulse) ? 1 : 1 - D.pulse.depth;
      for (const pl of plan) { if (t < pl.t) continue; const e = t - pl.t; if (e < pl.on) v = pl.floor + (1 - pl.floor) * Math.min(1, e / Math.max(.002, pl.a)); else v = pl.floor + (1 - pl.floor) * Math.exp(-(e - pl.on) / Math.max(.003, pl.d / 4)); }
      const y = hh - 6 - v * (hh - 16); started ? c.lineTo(x, y) : (c.moveTo(x, y), started = true);
    }
    c.stroke(); const nx = w / span; c.strokeStyle = V.C.mint; c.beginPath(); c.moveTo(nx, 0); c.lineTo(nx, hh); c.stroke();
    V.label(c, 'pulse shape · 1 s ago ← now → planned', 6, 12);
  }); pulsePlot.live = true; disposers.push(V.add(pulsePlot));
  const tlPlot = V.plot(tl, (c, w, hh) => {
    const rows = DR.kit.length, L = loopLen(), rh = hh / rows; c.fillStyle = V.C.bg; c.fillRect(0, 0, w, hh);
    const beat = 60 / D.bpm; c.strokeStyle = V.C.grid; for (let b = 0; b * beat < L; b++) { const x = b * beat / L * w; c.lineWidth = b % (DR.meter || 4) ? 1 : 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); }
    DR.kit.forEach((k, r) => { V.label(c, A.DRUM_NAMES[k], 4, r * rh + rh / 2 + 3, V.C.dim); });
    for (const hit of DR.hits) { const r = DR.kit.indexOf(hit.d); if (r < 0) continue; c.fillStyle = hit.pass === pass && recording ? V.C.amber : V.C.mint; c.fillRect(hit.t / L * w - 2, r * rh + 3, 4, rh - 6); }
    if (drumsOn) { const x = posAt(ctx.currentTime) / L * w; c.strokeStyle = V.C.red; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); }
    V.label(c, L.toFixed(1) + ' s loop · ' + DR.hits.length + ' hits · tap a row to add or remove', w - 6, hh - 4, V.C.text, 'right');
  }); tlPlot.live = true; disposers.push(V.add(tlPlot));
  tl.addEventListener('pointerdown', e => {
    const r = tl.getBoundingClientRect(), row = Math.floor((e.clientY - r.top) / r.height * DR.kit.length), L = loopLen();
    let t = (e.clientX - r.left) / r.width * L; const q = quantStep(); if (q) t = Math.round(t / q) * q % L;
    const name = DR.kit[row]; if (!name) return; remember();
    const near = DR.hits.findIndex(x => x.d === name && Math.abs(x.t - t) < Math.max(.06, L / 200));
    if (near >= 0) DR.hits.splice(near, 1); else { DR.hits.push({ d: name, t, v: .9, pass: 0 }); hitDrum(name, ctx.currentTime); }
    save();
  });
  el.append(h('div', { class: 'views two' }, h('figure', { class: 'view' }, scope, h('figcaption', null, 'Oscilloscope · 60 ms')), h('figure', { class: 'view' }, spec, h('figcaption', null, 'Spectrum · amber line = the root'))));
  const beatInfo = h('p', { class: 'readout' });
  const updBeat = () => {
    const on = D.voices.filter(v => v.on);
    if (on.length < 2) { beatInfo.textContent = 'Turn on two or more voices to see how they beat.'; return; }
    const f0 = mtof(D.root), out2 = [];
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
      const a = f0 * ratio(on[i].st, D.just) + on[i].beat, b = f0 * ratio(on[j].st, D.just) + on[j].beat;
      // beating comes from the nearest pair of harmonics: find small whole numbers m·a ≈ n·b
      let best = null; for (let m = 1; m <= 6; m++) for (let n = 1; n <= 6; n++) { const d = Math.abs(m * a - n * b); if (!best || d < best.d) best = { d, m, n }; }
      out2.push(noteName(D.root + on[i].st) + '–' + noteName(D.root + on[j].st) + ': ' + (best.d < .01 ? 'locked (no beating)' : best.d.toFixed(2) + ' beats/s'));
    }
    beatInfo.textContent = out2.join(' · ');
  };
  el.append(beatInfo);

  // root + tuning
  const rootSel = h('select', { 'aria-label': 'Root note', on: { change: e => { D.root = +e.target.value; voices.forEach(applyVoice); updBeat(); } } }, ...Array.from({ length: 25 }, (_, i) => 26 + i).map(n => h('option', { value: n, selected: n === D.root }, noteName(n) + ' · ' + mtof(n).toFixed(1) + ' Hz')));
  const just = UI.segmented({ label: 'Tuning', options: [['eq', 'Equal (piano)'], ['just', 'Just (pure ratios)']], value: D.just ? 'just' : 'eq', onInput: v => { D.just = v === 'just'; voices.forEach(applyVoice); updBeat(); } });
  const presetRow = h('div', { class: 'row wrap' }, ...PRESETS.map(([n, sts, why]) => btn(n, () => { D.voices.forEach((v, i) => { v.on = i < sts.length; if (i < sts.length) v.st = sts[i]; v.beat = n === 'Beating unison' && i === 1 ? .7 : 0; }); voices.forEach(applyVoice); renderVoices(); updBeat(); UI.toast(why, 3500); }, 'chip')));
  el.append(h('section', { class: 'panel' }, h('h2', null, 'Drone'), h('div', { class: 'row' }, h('label', { class: 'ctl' }, h('span', { class: 'lbl' }, 'Root'), rootSel), just), presetRow,
    h('p', { class: 'hint' }, 'Equal tuning shades every interval slightly off the pure ratio, so equal-tempered fifths and thirds beat slowly. Just tuning locks them. Switch and listen to the beating stop.')));
  const vbox = h('div', { class: 'voices' });
  function renderVoices() {
    vbox.replaceChildren(...voices.map((x, i) => {
      const v = x.v;
      const upd = (k, val) => { v[k] = val; applyVoice(x); updBeat(); };
      const head = h('div', { class: 'vhead' },
        btn(v.on ? 'On' : 'Off', e => { upd('on', !v.on); e.target.textContent = v.on ? 'On' : 'Off'; e.target.setAttribute('aria-pressed', String(v.on)); }, 'mini stomp', { 'aria-pressed': String(v.on) }),
        h('b', null, 'Voice ' + (i + 1)), h('span', { class: 'vnote' }, noteName(D.root + v.st)),
        btn('−', () => { upd('st', v.st - 1); renderVoices(); }, 'mini', { 'aria-label': 'Down a semitone' }), btn('+', () => { upd('st', v.st + 1); renderVoices(); }, 'mini', { 'aria-label': 'Up a semitone' }),
        btn('8va', () => { upd('st', v.st + 12); renderVoices(); }, 'mini'), btn('8vb', () => { upd('st', v.st - 12); renderVoices(); }, 'mini'),
        btn(v.pulse ? 'Pulsed' : 'Steady', e => { upd('pulse', !v.pulse); e.target.textContent = v.pulse ? 'Pulsed' : 'Steady'; e.target.setAttribute('aria-pressed', String(v.pulse)); }, 'mini', { 'aria-pressed': String(v.pulse) }));
      return h('details', { class: 'stomp' }, h('summary', null, head), h('div', { class: 'knobs' },
        UI.segmented({ label: 'Wave', options: [['sine', 'Sine'], ['triangle', 'Tri'], ['pulse', 'Pulse'], ['sawtooth', 'Saw']], value: v.wave, onInput: w => upd('wave', w) }),
        UI.slider({ label: 'Pulse width', min: .03, max: .5, step: .01, value: v.pw, unit: '%', onInput: w => upd('pw', w) }),
        UI.slider({ label: 'Beat (detune in Hz)', min: -5, max: 5, step: .01, value: v.beat, unit: 'Hz', onInput: w => upd('beat', w) }),
        UI.segmented({ label: 'Unison', options: [[1, '1'], [2, '2'], [3, '3']], value: v.unison, onInput: w => upd('unison', +w) }),
        UI.slider({ label: 'Cutoff', min: 60, max: 8000, step: 1, value: v.cutoff, unit: 'Hz', log: true, onInput: w => upd('cutoff', w) }),
        UI.slider({ label: 'Resonance', min: .5, max: 18, step: .1, value: v.q, onInput: w => upd('q', w) }),
        UI.slider({ label: 'Slow drift (filter wander)', min: 0, max: 2, step: .01, value: v.drift, unit: 'oct', onInput: w => upd('drift', w) }),
        UI.slider({ label: 'Level', min: 0, max: 1, step: .01, value: v.level, unit: '%', onInput: w => upd('level', w) }),
        UI.slider({ label: 'Pan', min: -1, max: 1, step: .01, value: v.pan, onInput: w => upd('pan', w) })));
    }));
  }
  renderVoices(); updBeat();
  el.append(vbox);

  // pulse shaper panel
  const p = D.pulse;
  const RAMPS = { gate: [.02, 1, '%', false, .1, 'Gate moves toward'], attack: [.001, 2, 's', true, .6, 'Attack moves toward'], decay: [.005, 3, 's', true, 1.5, 'Decay moves toward'], rate: [.1, 30, 'Hz', true, 12, 'Rate moves toward'] };
  const rampBox = h('div');
  const renderRampTo = () => { const r = RAMPS[p.ramp]; rampBox.replaceChildren(r ? UI.slider({ label: r[5], min: r[0], max: r[1], step: r[2] === '%' ? .01 : .001, unit: r[2], log: r[3], value: clamp(p.rampTo, r[0], r[1]), onInput: v => { p.rampTo = v; save(); } }) : h('p', { class: 'hint' }, 'Pick a setting to ramp: it will travel from its slider value toward a target over the number of pulses below.')); };
  renderRampTo();
  // Shaping a pulse does nothing while every voice is Steady, so the first touch sets the sounding voices to Pulsed.
  const wake = () => { if (p.source === 'off' || voices.some(x => x.v.pulse && x.v.on)) return; for (const x of voices) if (x.v.on) x.v.pulse = true; voices.forEach(applyVoice); renderVoices(); UI.toast('The voices that are on now pulse. Set one back to Steady above.'); };
  const EUCLID = { k: 1, n: 1, rot: 1 };
  const pctl = (label, k, min, max, step, unit, log) => UI.slider({ label, min, max, step, unit, log, value: p[k], onInput: v => { p[k] = v; if (!EUCLID[k] || p.euclid) wake(); save(); } });
  el.append(h('section', { class: 'panel' }, h('h2', null, 'Pulse shaper'),
    h('p', { class: 'hint' }, 'Set a voice to "Pulsed", then shape each pulse. Gate is how much of each cycle is on, so lowering it widens the gap. A ramp slowly moves one setting over many pulses: the gap growing, attacks softening, decays stretching, or the rate speeding up.'),
    h('figure', { class: 'view' }, pulseCv),
    UI.segmented({ label: 'What triggers the pulses', options: [['clock', 'Clock'], ['drums:kick', 'Kick hits'], ['drums:snare', 'Snare hits'], ['drums:hat', 'Hat hits'], ['off', 'Off (steady)']], value: p.source, onInput: v => { p.source = v; if (v !== 'off') wake(); voices.forEach(applyVoice); save(); } }),
    UI.segmented({ label: 'Rate (locked to tempo)', options: SYNCS.map(([n], i) => [i, n]), value: p.sync, onInput: v => { p.sync = +v; wake(); save(); } }),
    pctl('Free rate (when "free")', 'hz', .1, 30, .01, 'Hz', true), pctl('Gate (on-time) · lower = bigger gap', 'gate', .02, 1, .01, '%'),
    pctl('Attack', 'attack', .001, 2, .001, 's', true), pctl('Decay into the gap', 'decay', .005, 3, .005, 's', true), pctl('Depth', 'depth', 0, 1, .01, '%'),
    UI.segmented({ label: 'Ramp this setting', options: [['none', 'None'], ['gate', 'Gap/gate'], ['attack', 'Attack'], ['decay', 'Decay'], ['rate', 'Rate']], value: p.ramp, onInput: v => { p.ramp = v; const r = RAMPS[v]; if (r && (p.rampTo < r[0] || p.rampTo > r[1])) p.rampTo = r[4]; renderRampTo(); save(); } }),
    rampBox, pctl('Ramp over (pulses)', 'rampOver', 2, 128, 1, ''),
    UI.segmented({ label: 'Ramp shape', options: [['once', 'Once'], ['loop', 'Loop (saw)'], ['bounce', 'Bounce']], value: p.rampMode, onInput: v => { p.rampMode = v; save(); } }),
    UI.segmented({ label: 'Euclidean pattern (spread k hits over n steps)', options: [[0, 'Off'], [1, 'On']], value: p.euclid ? 1 : 0, onInput: v => { p.euclid = !!+v; wake(); save(); } }),
    pctl('k hits', 'k', 1, 16, 1, ''), pctl('n steps', 'n', 2, 16, 1, ''), pctl('Rotate', 'rot', 0, 15, 1, ''), pctl('Chance each pulse plays', 'prob', 0, 1, .01, '%')));

  // drum memory panel
  const lenCtl = UI.slider({ label: 'Loop length (up to 64 s)', min: 1, max: 64, step: .01, unit: 's', value: DR.length, onInput: v => { DR.length = v; save(); } });
  const bars = UI.segmented({ label: 'Or set it in bars at the tempo', options: [[1, '1 bar'], [2, '2'], [4, '4'], [8, '8'], [12, '12'], [16, '16']], value: 0, onInput: v => { DR.length = Math.min(64, +v * (DR.meter || 4) * 60 / D.bpm); lenCtl.setValue(DR.length); save(); } });
  const meterSeg = UI.segmented({ label: 'Beats per bar', options: [[3, '3 (waltz, 3/4)'], [4, '4'], [6, '6 (6/8 feel)']], value: DR.meter || 4, onInput: v => { DR.meter = +v; save(); } });
  const recBtn = btn('● Rec', () => setRec(!recording), 'btn rec', { 'aria-pressed': 'false' });
  const drumPlay = UI.holdButton('▶ Drums', drumsStart, drumsStop);
  const histBtns = h('div', { class: 'row' },
    btn('↶ Undo', () => { const s = undo.pop(); if (!s) return UI.toast('Nothing to undo'); redo.push(snapshot()); DR.hits = JSON.parse(s); save(); UI.toast('Undid the last pass or edit'); }, 'mini'),
    btn('↷ Redo', () => { const s = redo.pop(); if (!s) return UI.toast('Nothing to redo'); undo.push(snapshot()); DR.hits = JSON.parse(s); save(); }, 'mini'),
    btn('Quantize all', () => { const q = quantStep(); if (!q) return UI.toast('Choose a grid first'); remember(); DR.hits.forEach(x => { x.t = Math.round(x.t / q) * q % loopLen(); }); save(); }, 'mini'),
    btn('Clear', () => { remember(); DR.hits = []; save(); UI.toast('Cleared. ↶ Undo brings it back.'); }, 'mini danger'));
  const slots = h('div', { class: 'row wrap' });
  const renderSlots = () => slots.replaceChildren(...Array.from({ length: 6 }, (_, i) => { const sl = S.drumSlots[i]; return h('span', { class: 'slot' }, btn((sl ? '▣ ' : '□ ') + (i + 1), () => { if (!sl) return UI.toast('Empty slot. Tap Save first.'); remember(); DR.hits = JSON.parse(JSON.stringify(sl.hits)); DR.length = sl.length; D.bpm = sl.bpm; lenCtl.setValue(DR.length); save(); UI.toast('Loaded pattern ' + (i + 1)); }, 'mini'), btn('Save', () => { S.drumSlots[i] = { hits: JSON.parse(JSON.stringify(DR.hits)), length: DR.length, bpm: D.bpm }; app().save(); renderSlots(); UI.toast('Saved in slot ' + (i + 1)); }, 'mini')); }));
  renderSlots();
  el.append(h('section', { class: 'panel' }, h('h2', null, 'Drum memory'),
    h('p', { class: 'hint' }, 'Play the pads live, or tap ● Rec and play: each pass layers on top (overdub) while the loop repeats. ↶ Undo removes the last pass. Tap the timeline to add or remove single hits. "Wash" sends the drums into the drone\'s echo and reverb so they melt into the drone.'),
    h('figure', { class: 'view' }, tl), lenCtl, meterSeg, bars,
    UI.slider({ label: 'Tempo', min: 40, max: 200, step: 1, unit: 'BPM', value: D.bpm, onInput: v => { D.bpm = v; fx.setBpm(v); save(); } }),
    UI.segmented({ label: 'Snap new hits to', options: [[0, 'Off'], [1, '1/8'], [2, '1/16'], [3, '1/16T'], [4, '1/32']], value: DR.quant, onInput: v => { DR.quant = +v; save(); } }),
    UI.segmented({ label: 'Click while recording', options: [[1, 'On'], [0, 'Off']], value: DR.click ? 1 : 0, onInput: v => { DR.click = !!+v; save(); } }),
    UI.segmented({ label: 'Tambourine', options: [[0, 'Single'], [1, 'Twirl']], value: D.tambTwirl ? 1 : 0, onInput: v => { D.tambTwirl = !!+v; save(); } }),
    UI.slider({ label: 'Wash (drums into echo + reverb)', min: 0, max: 1, step: .01, unit: '%', value: DR.wash, onInput: v => { DR.wash = v; drumWash.gain.setTargetAtTime(v, ctx.currentTime, .05); save(); } }),
    histBtns, h('h3', null, 'Pattern slots'), slots));

  // master + record
  let recTimer = 0;
  const wavBtn = btn('● Record WAV', () => {
    if (window.PSA_STANDALONE) return UI.toast('WAV recording works in the Phase Salvage app (Learn → Drone Lab). This preview can\'t download files.', 4000);
    if (!A.recorder.rec) { A.recorder.start(600); wavBtn.textContent = '■ Stop & save WAV'; wavBtn.setAttribute('aria-pressed', 'true'); recTimer = setInterval(() => { wavBtn.textContent = '■ Stop & save WAV · ' + A.recorder.seconds().toFixed(0) + ' s'; }, 500); }
    else { clearInterval(recTimer); const blob = A.recorder.stop(); wavBtn.textContent = '● Record WAV'; wavBtn.setAttribute('aria-pressed', 'false'); if (blob) { const a = h('a', { href: URL.createObjectURL(blob), download: 'drone-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.wav' }); document.body.append(a); a.click(); a.remove(); UI.toast('WAV saved: ready for Ardour.'); } }
  }, 'btn');
  disposers.push(() => { clearInterval(recTimer); if (A.recorder.rec) A.recorder.stop(); });
  el.append(h('section', { class: 'panel' }, h('h2', null, 'Space & output'),
    UI.slider({ label: 'Reverb blend', min: 0, max: 1, step: .01, unit: '%', value: D.verb, onInput: v => { D.verb = v; fx.pedals[1].set('mix', v); save(); } }),
    UI.slider({ label: 'Reverb decay', min: .5, max: 20, step: .1, unit: 's', log: true, value: D.verbDecay, onInput: v => { D.verbDecay = v; fx.pedals[1].set('decay', v); save(); } }),
    UI.slider({ label: 'Echo (dotted 1/8, worn tape)', min: 0, max: 1, step: .01, unit: '%', value: D.echo, onInput: v => { D.echo = v; fx.pedals[0].set('mix', v); save(); } }),
    UI.slider({ label: 'Master volume', min: 0, max: 1, step: .01, unit: '%', value: D.master, onInput: v => { D.master = v; out.gain.setTargetAtTime(v, ctx.currentTime, .05); save(); } }),
    wavBtn, app().listenList([
      { who: 'Éliane Radigue', song: 'Trilogie de la Mort', year: 1993, what: 'Three hour-long drones from an ARP 2500 modular; changes so slow you notice them only after they have happened.' },
      { who: 'Brian Eno', song: 'Discreet Music', year: 1975, what: 'Two synth loops through a tape-delay system that kept recycling them: a drone that plays itself.' },
      { who: 'The Velvet Underground (John Cale)', song: 'Venus in Furs', year: 1967, what: 'Cale\'s droning electric viola, brought from La Monte Young\'s Theatre of Eternal Music.' },
      { who: 'Pauline Oliveros, Stuart Dempster & Panaiotis', song: 'Deep Listening', year: 1989, what: 'Played in a cistern with a 45-second reverb: the room itself becomes the drone.' }])));
  const dockEl = h('div', { class: 'dock' });
  const fold = btn('▾ Pads', e => { const c = dockEl.classList.toggle('compact'); e.target.textContent = c ? '▸ Pads' : '▾ Pads'; }, 'btn fold');
  dockEl.append(h('div', { class: 'row transport' }, playBtn, drumPlay, recBtn, fold), kitPads);
  el.append(h('div', { class: 'dock-wrap' }, dockEl));
  return { el, dispose() { disposers.forEach(f => { try { f(); } catch (e) { /* */ } }); playing = false; drumsOn = false; voices.forEach(x => { if (x.id) x.syn.noteOff(x.id); x.syn.dispose(); }); setTimeout(() => { fx.dispose(); [out, voiceBus, drumBus, drumDry, drumWash].forEach(A.nodes.off); }, 2500); save(); } };
};
})();
