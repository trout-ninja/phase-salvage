/* Phase Salvage Academy · UI building blocks: elements, controls, pads, the lesson bench. */
(function () {
'use strict';
const A = window.PSA, V = A.viz, { clamp, mtof, ftom, noteName } = A.util;
const UI = A.ui = {};

/* ---------- tiny DOM helper ---------- */
const h = UI.h = function (tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
};
UI.btn = (text, fn, cls, attrs) => h('button', Object.assign({ type: 'button', class: cls || 'btn', on: { click: fn } }, attrs || {}), text);
const fmt = UI.fmt = (v, unit) => {
  if (unit === 'Hz') return v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 1 : 2) + ' kHz' : (v >= 100 ? Math.round(v) : v.toFixed(v < 10 ? 2 : 1)) + ' Hz';
  if (unit === 's') return v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s';
  if (unit === 'ms') return Math.round(v) + ' ms';
  if (unit === 'dB') return (v > 0 ? '+' : '') + v.toFixed(1) + ' dB';
  if (unit === '¢') return Math.round(v) + ' ¢';
  if (unit === 'st') return Math.round(v) + ' st';
  if (unit === 'oct') return v.toFixed(2) + ' oct';
  if (unit === ':1') return v.toFixed(1) + ':1';
  if (unit === '%') return Math.round(v * 100) + '%';
  if (unit === 'BPM') return Math.round(v) + ' BPM';
  return Math.abs(v) >= 100 ? Math.round(v) + (unit ? ' ' + unit : '') : (+v.toFixed(2)) + (unit ? ' ' + unit : '');
};
// In-page dialogs: browsers inside frames (and the claude.ai preview) block prompt() and confirm().
UI.ask = function (title, value = '', { okText = 'OK', text = false } = {}) {
  return new Promise(resolve => {
    const field = text ? h('textarea', { class: 'ask-text', readonly: true, rows: 8 }) : h('input', { type: 'text', class: 'ask-input', maxlength: 60, 'aria-label': title });
    field.value = value;
    const done = v => { box.remove(); resolve(v); };
    const box = h('div', { class: 'ask', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('form', { on: { submit: e => { e.preventDefault(); done(text ? true : field.value.trim() || null); } } },
        h('p', null, title), field,
        h('div', { class: 'row end' }, text ? null : UI.btn('Cancel', () => done(null), 'btn'), h('button', { type: 'submit', class: 'btn primary' }, okText))));
    document.body.append(box); setTimeout(() => { field.focus(); if (!text) field.select(); }, 30);
  });
};
UI.sure = (message, okText = 'Yes') => new Promise(resolve => {
  const done = v => { box.remove(); resolve(v); };
  const box = h('div', { class: 'ask', role: 'dialog', 'aria-modal': 'true', 'aria-label': message }, h('form', { on: { submit: e => { e.preventDefault(); done(true); } } }, h('p', null, message), h('div', { class: 'row end' }, UI.btn('Cancel', () => done(false), 'btn'), h('button', { type: 'submit', class: 'btn danger' }, okText))));
  document.body.append(box);
});
UI.toast = function (msg, ms = 2200) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, ms);
};

/* ---------- slider with nudge buttons (thumb friendly) ---------- */
UI.slider = function ({ label, min, max, step = .01, value, unit = '', log = false, onInput, onCommit }) {
  const toPos = v => log ? Math.log(v / min) / Math.log(max / min) * 1000 : v;
  const fromPos = p => log ? min * Math.pow(max / min, p / 1000) : +p;
  const q = v => { v = clamp(v, min, max); return step ? +(Math.round(v / step) * step).toFixed(6) : v; };
  const out = h('output', { class: 'val' }), range = h('input', { type: 'range', min: log ? 0 : min, max: log ? 1000 : max, step: log ? 1 : step, 'aria-label': label });
  let cur = q(value);
  const show = () => { range.value = toPos(cur); out.textContent = fmt(cur, unit); };
  const set = (v, commit) => { cur = q(v); show(); onInput && onInput(cur); if (commit && onCommit) onCommit(cur); };
  range.addEventListener('input', () => set(fromPos(+range.value)));
  range.addEventListener('change', () => onCommit && onCommit(cur));
  const nudge = dir => () => { const s = log ? cur * (dir > 0 ? 1.0145 : 1 / 1.0145) : cur + dir * (step || (max - min) / 200); set(log && step ? (Math.abs(s - cur) < step ? cur + dir * step : s) : s, true); };
  const el = h('div', { class: 'ctl' }, h('div', { class: 'ctl-head' }, h('span', { class: 'lbl' }, label), out),
    h('div', { class: 'ctl-row' }, UI.btn('−', nudge(-1), 'nudge', { 'aria-label': 'Lower ' + label }), range, UI.btn('+', nudge(1), 'nudge', { 'aria-label': 'Raise ' + label })));
  show();
  el.setValue = v => { cur = q(v); show(); };
  el.getValue = () => cur;
  return el;
};
UI.segmented = function ({ label, options, value, onInput }) {
  const wrap = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const btns = options.map(([v, text]) => {
    const b = UI.btn(text, () => { set(v); onInput && onInput(v); }, 'seg-b');
    b.dataset.v = v; return b;
  });
  const set = v => btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v == String(v))));
  wrap.append(...btns); set(value);
  const el = h('div', { class: 'ctl' }, h('div', { class: 'ctl-head' }, h('span', { class: 'lbl' }, label)), wrap);
  el.setValue = set; return el;
};

/* ---------- scales and the two-thumb pad dock ---------- */
const SCALES = UI.SCALES = { chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], minorpent: [0, 3, 5, 7, 10], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], blues: [0, 3, 5, 6, 7, 10] };
UI.scaleNotes = (name, base, count) => { const s = SCALES[name] || SCALES.chromatic, out = []; for (let i = 0; out.length < count; i++) out.push(base + 12 * Math.floor(i / s.length) + s[i % s.length]); return out; };
// Pads split into a left-thumb and a right-thumb block; low notes on the left.
UI.pads = function ({ notes, labels, onDown, onUp, onSlide, cls }) {
  const dock = h('div', { class: 'pads ' + (cls || '') }), half = Math.ceil(notes.length / 2);
  const sides = [h('div', { class: 'pad-side left' }), h('div', { class: 'pad-side right' })];
  const els = notes.map((n, i) => {
    const b = h('button', { type: 'button', class: 'pad', 'data-i': i }, h('b', null, labels ? labels[i] : noteName(n)));
    sides[i < half ? 0 : 1].append(b); return b;
  });
  dock.append(...sides);
  const active = new Map();
  const press = (pid, i) => { const prev = active.get(pid); if (prev === i) return; if (prev != null) { els[prev].classList.remove('on'); if (onSlide) { onSlide(pid, i, prev); active.set(pid, i); els[i].classList.add('on'); return; } onUp && onUp(pid, prev); } active.set(pid, i); els[i].classList.add('on'); onDown && onDown(pid, i, prev != null); };
  const release = pid => { const i = active.get(pid); if (i == null) return; active.delete(pid); els[i].classList.remove('on'); onUp && onUp(pid, i); };
  dock.addEventListener('pointerdown', e => { const p = e.target.closest('.pad'); if (!p) return; e.preventDefault(); try { dock.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } A.audio(); press(e.pointerId, +p.dataset.i); });
  dock.addEventListener('pointermove', e => { if (!active.has(e.pointerId)) return; const p = document.elementFromPoint(e.clientX, e.clientY)?.closest('.pad'); if (p && dock.contains(p)) press(e.pointerId, +p.dataset.i); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) dock.addEventListener(ev, e => release(e.pointerId));
  dock.addEventListener('contextmenu', e => e.preventDefault());
  dock.flash = (i, ms = 220, cls2 = 'on') => { const el = els[i]; if (!el) return; el.classList.add(cls2); setTimeout(() => el.classList.remove(cls2), ms); };
  dock.els = els;
  return dock;
};
UI.holdButton = function (label, onDown, onUp, { toggle = true } = {}) {
  let on = false;
  const b = h('button', { type: 'button', class: 'hold', 'aria-pressed': 'false' }, label);
  const set = v => { if (v === on) return; on = v; b.setAttribute('aria-pressed', String(on)); on ? onDown() : onUp(); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); A.audio(); set(toggle ? !on : true); });
  if (!toggle) for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => set(false));
  b.set = set; b.isOn = () => on;
  return b;
};

/* ---------- the control registry used by lessons ---------- */
const P = (param, label, min, max, step, unit, log) => ({ param, label, min, max, step, unit, log });
UI.CONTROLS = {
  level: P('level', 'Volume', 0, 1, .01, '%'),
  wave4: { param: 'wave', label: 'Waveform', options: [['sine', 'Sine'], ['triangle', 'Tri'], ['square', 'Square'], ['sawtooth', 'Saw']] },
  pw: P('pw', 'Pulse width (duty)', .02, .5, .005, '%'),
  noiseColor: { param: 'noiseColor', label: 'Noise colour', options: [['white', 'White'], ['pink', 'Pink'], ['brown', 'Brown']], retrigger: true },
  filterType: { param: 'filterType', label: 'Filter type', options: [['lowpass', 'Low-pass'], ['highpass', 'High-pass'], ['bandpass', 'Band-pass'], ['notch', 'Notch']] },
  cutoff: P('cutoff', 'Cutoff', 40, 16000, 1, 'Hz', true),
  q: P('q', 'Resonance (Q)', .5, 25, .1),
  decay: P('d', 'Decay', .02, 3, .01, 's', true),
  attack: P('a', 'Attack', .001, 3, .001, 's', true),
  sustain: P('s', 'Sustain level', 0, 1, .01, '%'),
  release: P('r', 'Release', .01, 4, .01, 's', true),
  unison: { param: 'unison', label: 'Unison voices', options: [[1, '1'], [2, '2'], [3, '3']] },
  uniDetune: P('uniDetune', 'Detune spread', 0, 60, 1, '¢'),
  sub: P('sub', 'Sub level', 0, 1, .01, '%'),
  subOct: { param: 'subOct', label: 'Sub octave', options: [[-1, '−1 oct'], [-2, '−2 oct']] },
  envAmt: P('envAmt', 'Filter env amount', 0, 6, .05, 'oct'),
  fdecay: P('fd', 'Filter / FM decay', .02, 2, .01, 's', true),
  pitchEnv: P('pitchEnv', 'Pitch envelope', 0, 60, 1, 'st'),
  pitchDecay: P('pitchDecay', 'Pitch fall time', .005, .6, .005, 's', true),
  lfoRate: P('lfoRate', 'LFO rate', .05, 20, .01, 'Hz', true),
  lfoShape: { param: 'lfoShape', label: 'LFO shape', options: [['sine', 'Sine'], ['triangle', 'Tri'], ['square', 'Square'], ['sawtooth', 'Saw']] },
  lfoPitch: P('lfoPitch', 'LFO → pitch', 0, 200, 1, '¢'),
  lfoAmp: P('lfoAmp', 'LFO → volume', 0, 1, .01, '%'),
  lfoCut: P('lfoCut', 'LFO → cutoff', 0, 4, .05, 'oct'),
  glide: P('glide', 'Glide time', 0, .8, .005, 's'),
  ringRatio: P('ringRatio', 'Ring ratio (carrier ÷ note)', .05, 6, .01),
  ringMix: P('ringMix', 'Ring mix', 0, 1, .01, '%'),
  fmRatio: P('fmRatio', 'FM ratio (mod ÷ carrier)', .25, 8, .01),
  fmIndex: P('fmIndex', 'FM index', 0, 10, .05),
  fmEnv: P('fmEnv', 'FM envelope (extra index)', 0, 10, .05),
  freq: { special: 'freq', label: 'Frequency', min: 20, max: 4000, step: .1, unit: 'Hz', log: true },
  beatHz: { special: 'beatHz', label: 'Second tone offset', min: -30, max: 30, step: .01, unit: 'Hz' },
  bpm: { special: 'bpm', label: 'Tempo', min: 50, max: 180, step: 1, unit: 'BPM' },
  seqEcho: { special: 'seqEcho', label: 'Echo (1/8 at tempo)', options: [[0, 'Off'], [1, 'On']] },
  bright: { special: 'bright', label: 'String brightness', min: 0, max: 1, step: .01, unit: '%' }
};

/* ---------- the bench: audio graph + pictures + controls for one lesson ---------- */
UI.bench = function (cfg, hooks = {}) {
  A.audio();
  const ctx = A.core.ctx, s = { p: null, freq: cfg.freq || 110, held: false, played: 0, distinct: 0, waves: new Set(), legato: 0, flags: hooks.flags || {}, best: hooks.best || {}, bpm: cfg.bpm || 100, stepEdits: 0, typesTried: 0, maxGR: 0, beatHz: 0 };
  const disposers = [];
  const out = A.nodes.gain(1); out.connect(A.core.bus);
  const wet = ctx.createAnalyser(); wet.fftSize = 8192; wet.smoothingTimeConstant = .5; out.connect(wet);
  const dry = ctx.createAnalyser(); dry.fftSize = 8192;
  let chain = null, synth = null, synth2 = null, voiceId = null, voice2 = null;
  const pedalMode = cfg.mode === 'pedal';
  if (pedalMode) { chain = new A.Chain(out, { bpm: cfg.bpm || 100 }); chain.input.connect(dry); (cfg.pedals || []).forEach(([t, v]) => chain.add(t, v)); }
  const synthDest = chain ? chain.input : out;
  if (cfg.mode !== 'pluck' && cfg.mode !== 'link') { synth = new A.Synth(synthDest, Object.assign({}, cfg.patch || {})); s.p = synth.p; }
  if (cfg.mode === 'beats') synth2 = new A.Synth(synthDest, Object.assign({}, cfg.patch || {}));
  s.p = s.p || { };
  s.pedal = i => chain ? chain.pedals[i] : null;
  const notesSeen = new Set(), octaveCheck = new Set();

  const root = h('div', { class: 'bench' });
  const views = h('div', { class: 'views' }), controls = h('div', { class: 'controls' }), dock = h('div', { class: 'dock' });
  root.append(views, controls);

  /* --- views --- */
  const curFreq = () => cfg.mode === 'tone' || cfg.mode === 'beats' ? s.freq : s.lastFreq || 0;
  const canvas = (cls, title) => { const c = h('canvas', { class: 'cv ' + (cls || '') }); const box = h('figure', { class: 'view' }, c, title ? h('figcaption', null, title) : null); views.append(box); return c; };
  const drawers = [];
  const add = d => { drawers.push(d); disposers.push(V.add(d)); return d; };
  for (const v of cfg.views || []) {
    if (v === 'scope') add(V.scope(canvas('', pedalMode ? 'Oscilloscope · green = after the pedals, amber dashes = before' : 'Oscilloscope · time →'), () => wet, { ms: cfg.ms || 20, overlay: pedalMode ? () => dry : null }));
    else if (v === 'spectrum') add(V.spectrum(canvas('', cfg.recipe ? 'Spectrum · green = measured, amber bars = theory\'s recipe' : 'Spectrum · low ← frequency → high'), () => wet, { fundamental: curFreq, recipe: cfg.recipe ? k => A.recipe(s.p, k) : null }));
    else if (v === 'history') add(V.history(canvas('tall', 'Loudness over time'), () => wet, { seconds: cfg.seconds || 3 }));
    else if (v === 'spectrogram') add(V.spectrogram(canvas('tall', 'Spectrogram · frequency ↑, time →, brighter = louder'), () => wet));
    else if (v === 'readout') { const r = h('div', { class: 'readout' }); views.append(r); add({ canvas: r, draw() { const f = curFreq(); if (!f) { r.textContent = 'Play a note'; return; } r.innerHTML = '<b>' + fmt(f, 'Hz') + '</b> · ' + noteName(ftom(f)) + ' · period ' + (1000 / f).toFixed(2) + ' ms' + (cfg.mode === 'beats' ? ' · beating ' + Math.abs(s.beatHz).toFixed(2) + ' per second' : ''); } }); }
    else if (v === 'harmonics') views.append(drawbars());
    else if (v === 'adsr') views.append(adsrEditor());
    else if (v === 'filter') { const viz = A.nodes.biquad('lowpass', 1000, 1); const d = add(V.plot(canvas('', 'Filter response · the curve the harmonics pass through'), (c, w, hh) => { viz.type = s.p.filterType; viz.frequency.value = s.p.cutoff * (synth ? Math.pow(curFreq() / 110 || 1, s.p.keytrack) : 1); viz.Q.value = s.p.q; V.response(c, w, hh, [viz]); V.label(c, 'cutoff ' + fmt(viz.frequency.value, 'Hz'), 6, 12, V.C.amber); })); d.live = true; }
    else if (v === 'lfo') { const t0 = performance.now(); const d = add(V.plot(canvas('', 'The LFO · two seconds of its movement'), (c, w, hh) => { const p = s.p, sh = { sine: x => Math.sin(2 * Math.PI * x), triangle: x => 1 - 4 * Math.abs(((x + .25) % 1) - .5), square: x => (x % 1) < .5 ? 1 : -1, sawtooth: x => 2 * (x % 1) - 1 }[p.lfoShape] || (x => Math.sin(2 * Math.PI * x)); V.grid(c, w, hh, 4, 2); V.curve(c, w, hh, x => sh(x * 2 * p.lfoRate) * .8, { xmin: 0, xmax: 1, color: V.C.amber }); const ph = ((performance.now() - t0) / 1000 % 2) / 2; c.fillStyle = V.C.mint; c.beginPath(); c.arc(ph * w, hh / 2 - sh(ph * 2 * p.lfoRate) * .8 * hh / 2, 5, 0, 7); c.fill(); V.label(c, p.lfoRate.toFixed(2) + ' Hz · ' + (p.lfoRate * 60).toFixed(0) + ' per minute', 6, 12); })); d.live = true; }
    else if (pedalMode) addPedalView(v);
  }
  function addPedalView(v) {
    const P0 = () => chain.pedals.find(p => p.def.views.includes(v)) || chain.pedals[0];
    if (v === 'transfer') { const d = add(V.plot(canvas('', 'Transfer curve · input level → output level'), (c, w, hh) => { const p = P0(); if (!p || !p.transfer) return; V.grid(c, w, hh, 4, 4); V.curve(c, w, hh, x => x, { xmin: -1, xmax: 1, color: V.C.dim, width: 1, dash: [4, 4] }); V.curve(c, w, hh, x => p.transfer(x), { xmin: -1, xmax: 1, color: p.def.color }); const lv = Math.min(1, chain.inputLevel()); c.fillStyle = '#ffffff22'; c.fillRect(w / 2 - lv * w / 2, 0, lv * w, hh); V.label(c, 'dashed = no change · shaded = how loud the input is now', 6, hh - 5); })); d.live = true; }
    else if (v === 'comp') { const d = add(V.plot(canvas('', 'Compressor · input dB → output dB, and gain reduction now'), (c, w, hh) => { const p = P0(); if (!p || !p.comp) return; const th = p.p.threshold, r = p.p.ratio; V.grid(c, w, hh, 6, 6); V.curve(c, w, hh, x => x, { xmin: -60, xmax: 0, ymin: -60, ymax: 0, color: V.C.dim, width: 1, dash: [4, 4] }); V.curve(c, w, hh, x => x < th ? x : th + (x - th) / r, { xmin: -60, xmax: 0, ymin: -60, ymax: 0, color: p.def.color }); const gr = -p.reduction(); s.maxGR = Math.max(s.maxGR, gr); c.fillStyle = V.C.red; c.fillRect(w - 18, 0, 14, Math.min(hh, gr / 24 * hh)); V.label(c, 'GR ' + gr.toFixed(1) + ' dB', w - 22, hh - 5, V.C.red, 'right'); })); d.live = true; }
    else if (v === 'response') { const d = add(V.plot(canvas('', 'Frequency response'), (c, w, hh) => { const p = P0(); if (!p || !p.nodes) return; if (p.position) { p.level = chain.inputLevel(); p.nodes[0].frequency.value = p.position(); p.nodes[0].Q.value = p.p.q; } V.response(c, w, hh, p.nodes, { color: p.def.color }); })); d.live = true; }
    else if (v === 'notch') { const d = add(V.plot(canvas('', 'Phaser notches · dry + phase-shifted copy'), (c, w, hh) => { const p = P0(); if (!p || !p.sync) return; p.sync(); V.response(c, w, hh, p.nodes, { color: p.def.color, phaseNotch: true, dbMin: -30, dbMax: 6 }); })); d.live = true; }
    else if (v === 'comb') { const d = add(V.plot(canvas('', 'Comb filter · notches from a short delay'), (c, w, hh) => { const p = P0(); if (!p || !p.delayNow) return; const tau = p.delayNow() / 1000, fb = p.p.feedback, lo = 20, hi = 20000; c.strokeStyle = p.def.color; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= w; i++) { const f = lo * Math.pow(hi / lo, i / w), ph = 2 * Math.PI * f * tau; const re = Math.cos(ph), im = -Math.sin(ph); const dr = 1 - fb * re, di = -fb * im, d2 = dr * dr + di * di; const wr = (re * dr + im * di) / d2, wi = (im * dr - re * di) / d2; const mag = Math.hypot(.5 + .5 * wr, .5 * wi); const db = 20 * Math.log10(Math.max(1e-4, mag)), y = hh - (clamp(db, -30, 12) + 30) / 42 * hh; i ? c.lineTo(i, y) : c.moveTo(i, y); } c.stroke(); V.label(c, 'delay ' + (tau * 1000).toFixed(2) + ' ms → notches every ' + Math.round(1 / tau) + ' Hz', 6, 12, V.C.amber); })); d.live = true; }
    else if (v === 'echo') { const d = add(V.plot(canvas('', 'Echo timeline · each repeat\'s level over 4 seconds'), (c, w, hh) => { const p = P0(); if (!p || !p.seconds) return; const T = p.seconds(), span = 4, beat = 60 / chain.bpm(); V.grid(c, w, hh, 1, 4); c.strokeStyle = V.C.grid2; for (let b = 0; b * beat < span; b++) { const x = b * beat / span * w; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); } c.fillStyle = V.C.mint; c.fillRect(0, 0, 4, hh); for (let k = 1; k * T < span && k < 80; k++) { const a = p.p.mix * Math.pow(p.p.feedback, k - 1); if (a < .01) break; c.fillStyle = p.def.color; c.fillRect(k * T / span * w - 2, hh - a * hh, 4, a * hh); } V.label(c, 'gridlines = beats at ' + chain.bpm() + ' BPM · ' + Math.round(T * 1000) + ' ms per echo', 8, 12); })); d.live = true; }
    else if (v === 'ir') { let key = ''; const d = add(V.plot(canvas('', 'Impulse response · how the space answers one click'), (c, w, hh) => { const p = P0(); if (!p || !p.typeName) return; key = p.typeName() + p.p.decay; const ir = A.impulse(p.typeName(), p.typeName() === 'spring' ? Math.min(p.p.decay, 4) : p.p.decay), dd = ir.getChannelData(0), n = dd.length, step = Math.max(1, Math.floor(n / w)); V.grid(c, w, hh, 4, 2); c.fillStyle = p.def.color; let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(dd[i])); for (let x = 0; x < w; x++) { let pk = 0; for (let i = x * step; i < Math.min(n, (x + 1) * step); i++) pk = Math.max(pk, Math.abs(dd[i])); const y = pk / (mx || 1) * (hh - 14); c.fillRect(x, hh - y, 1, y); } V.label(c, p.typeName() + ' · ' + (n / ctx.sampleRate).toFixed(1) + ' s shown', 6, 12, V.C.amber); })); const iv = setInterval(() => { const p = P0(); if (p && p.typeName && key !== p.typeName() + p.p.decay) d.mark(); }, 400); disposers.push(() => clearInterval(iv)); }
    else if (v === 'lfo') { /* handled above for synth; pedals use history */ }
  }
  // additive drawbars
  function drawbars() {
    const n = 8, wrap = h('div', { class: 'drawbars', 'aria-label': 'Harmonic drawbars' });
    const bars = [];
    for (let i = 0; i < n; i++) {
      const fill = h('i'), bar = h('div', { class: 'bar' }, fill, h('span', null, (i + 1) + '×'));
      bars.push({ bar, fill }); wrap.append(bar);
    }
    const show = () => bars.forEach(({ fill }, i) => { fill.style.height = (s.p.harmonics[i] || 0) * 100 + '%'; });
    const setFrom = (e, i) => { const r = bars[i].bar.getBoundingClientRect(); const v = clamp(1 - (e.clientY - r.top) / (r.height - 16), 0, 1); const hh = s.p.harmonics.slice(); hh[i] = Math.round(v * 20) / 20; synth.set('harmonics', hh); show(); changed(); };
    wrap.addEventListener('pointerdown', e => { const b = e.target.closest('.bar'); if (!b) return; e.preventDefault(); wrap.setPointerCapture(e.pointerId); wrap._drag = true; setFrom(e, bars.findIndex(x => x.bar === b)); });
    wrap.addEventListener('pointermove', e => { if (!wrap._drag) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.bar'); const i = bars.findIndex(x => x.bar === el); if (i >= 0) setFrom(e, i); });
    wrap.addEventListener('pointerup', () => { wrap._drag = false; });
    show();
    const presets = h('div', { class: 'row' }, ...[['Sine', [1, 0, 0, 0, 0, 0, 0, 0]], ['Square-ish', [1, 0, .33, 0, .2, 0, .14, 0]], ['Saw-ish', [1, .5, .33, .25, .2, .17, .14, .12]], ['Organ', [1, 1, .6, .7, 0, .4, 0, .5]]].map(([t, hv]) => UI.btn(t, () => { synth.set('harmonics', hv); show(); changed(); }, 'chip')));
    return h('figure', { class: 'view' }, wrap, presets, h('figcaption', null, 'Drag each bar: harmonic number × the note. This is a Hammond drawbar.'));
  }
  // draggable envelope
  function adsrEditor() {
    const c = h('canvas', { class: 'cv adsr' });
    const geo = (w, hh) => { const tot = 4, X = t => 8 + t / tot * (w - 16), Y = v => hh - 8 - v * (hh - 22); const p = s.p, hold = .6; return { X, Y, pts: [[X(0), Y(0)], [X(p.a), Y(1)], [X(p.a + p.d), Y(p.s)], [X(p.a + p.d + hold), Y(p.s)], [X(p.a + p.d + hold + p.r), Y(0)]], tot, hold }; };
    const d = add(V.plot(c, (cx, w, hh) => { const g = geo(w, hh); V.grid(cx, w, hh, 8, 4); cx.strokeStyle = V.C.amber; cx.lineWidth = 2.2; cx.beginPath(); g.pts.forEach(([x, y], i) => i ? cx.lineTo(x, y) : cx.moveTo(x, y)); cx.stroke(); [1, 2, 4].forEach(i => { cx.fillStyle = V.C.mint; cx.beginPath(); cx.arc(g.pts[i][0], g.pts[i][1], 9, 0, 7); cx.fill(); }); V.label(cx, 'A ' + fmt(s.p.a, 's') + '   D ' + fmt(s.p.d, 's') + '   S ' + Math.round(s.p.s * 100) + '%   R ' + fmt(s.p.r, 's'), 8, 13); }));
    d.live = true;
    let grab = -1;
    c.addEventListener('pointerdown', e => { const r = c.getBoundingClientRect(), g = geo(r.width, r.height), x = e.clientX - r.left, y = e.clientY - r.top; let best = 1e9; [1, 2, 4].forEach(i => { const dd = Math.hypot(g.pts[i][0] - x, g.pts[i][1] - y); if (dd < best) { best = dd; grab = i; } }); if (best > 40) grab = -1; else { e.preventDefault(); c.setPointerCapture(e.pointerId); } });
    c.addEventListener('pointermove', e => { if (grab < 0) return; const r = c.getBoundingClientRect(), g = geo(r.width, r.height), x = e.clientX - r.left, y = e.clientY - r.top; const t = clamp((x - 8) / (r.width - 16) * g.tot, 0, g.tot), v = clamp((r.height - 8 - y) / (r.height - 22), 0, 1), p = s.p; if (grab === 1) synth.set('a', clamp(+t.toFixed(3), .001, 3)); if (grab === 2) { synth.set('d', clamp(+(t - p.a).toFixed(3), .01, 3)); synth.set('s', +v.toFixed(2)); } if (grab === 4) synth.set('r', clamp(+(t - p.a - p.d - g.hold).toFixed(3), .01, 4)); sync(); changed(); });
    c.addEventListener('pointerup', () => { grab = -1; });
    return h('figure', { class: 'view' }, c, h('figcaption', null, 'Drag the green dots: attack, decay + sustain, release'));
  }

  /* --- controls --- */
  const ctlEls = [];
  const changed = () => { hooks.onChange && hooks.onChange(s); };
  function sync() { for (const { el, def } of ctlEls) if (def.param && el.setValue) el.setValue(s.p[def.param]); }
  for (const key of cfg.controls || []) {
    const def = UI.CONTROLS[key]; if (!def) continue;
    let el;
    if (def.special === 'freq') el = UI.slider({ label: def.label, min: def.min, max: def.max, step: def.step, unit: 'Hz', log: true, value: s.freq, onInput: v => { s.freq = v; retuneTone(); changed(); } });
    else if (def.special === 'beatHz') el = UI.slider({ label: def.label, min: def.min, max: def.max, step: def.step, unit: 'Hz', value: 0, onInput: v => { s.beatHz = v; retuneTone(); changed(); } });
    else if (def.special === 'bpm') el = UI.slider({ label: def.label, min: def.min, max: def.max, step: 1, unit: 'BPM', value: s.bpm, onInput: v => { s.bpm = v; if (chain) chain.setBpm(v); changed(); } });
    else if (def.special === 'seqEcho') el = UI.segmented({ label: def.label, options: def.options, value: 0, onInput: v => { setSeqEcho(+v); changed(); } });
    else if (def.special === 'bright') el = UI.slider({ label: def.label, min: 0, max: 1, step: .01, unit: '%', value: .5, onInput: v => { s.bright = v; s.brightChanged = true; changed(); } });
    else if (def.options) el = UI.segmented({ label: def.label, options: def.options, value: s.p[def.param], onInput: v => { const val = typeof def.options[0][0] === 'number' ? +v : v; synth.set(def.param, val); if (def.param === 'filterType') s.cutoffSwept = false; if (def.retrigger && s.held) { stopTone(); startTone(); } changed(); } });
    else el = UI.slider({ label: def.label, min: def.min, max: def.max, step: def.step, unit: def.unit, log: def.log, value: s.p[def.param], onInput: v => { synth.set(def.param, v); if (def.param === 'cutoff') { s.cutoffMoves = (s.cutoffMoves || 0) + 1; if (s.cutoffMoves > 12) s.cutoffSwept = true; if (v < 360 && v > 240) s.visited300 = true; if (v > 800 && v < 1050) s.visited900 = true; } changed(); } });
    ctlEls.push({ el, def }); controls.append(el);
  }
  // pedal knobs
  if (pedalMode) controls.append(pedalBoard());
  function pedalBoard() {
    const box = h('div', { class: 'board' });
    const render = () => {
      box.replaceChildren();
      chain.pedals.forEach((p, i) => {
        const knobs = Object.entries(p.def.params).map(([k, spec]) => {
          const [label, min, max, step, , unit, extra] = spec;
          if (Array.isArray(extra)) return UI.segmented({ label, options: extra.map((t, j) => [min + j, t]), value: p.p[k], onInput: v => { p.set(k, +v); if (p.type === 'reverb' && k === 'type') { s.types = s.types || new Set(); s.types.add(+v); s.typesTried = s.types.size; } drawers.forEach(d => d.mark && d.mark()); changed(); } });
          return UI.slider({ label, min, max, step, unit: unit || '', log: extra === 'log', value: p.p[k], onInput: v => { p.set(k, v); drawers.forEach(d => d.mark && d.mark()); changed(); } });
        });
        const head = h('div', { class: 'stomp-head' },
          h('span', { class: 'stomp-name', style: '--c:' + p.def.color }, (i + 1) + ' · ' + p.def.name),
          chain.pedals.length > 1 ? UI.btn('↑', () => { chain.move(i, i - 1); render(); changed(); }, 'mini', { 'aria-label': 'Move earlier', disabled: i === 0 }) : null,
          chain.pedals.length > 1 ? UI.btn('↓', () => { chain.move(i, i + 1); render(); changed(); }, 'mini', { 'aria-label': 'Move later', disabled: i === chain.pedals.length - 1 }) : null,
          UI.btn(p.on ? 'On' : 'Bypassed', () => { chain.toggle(i); render(); changed(); }, 'mini stomp', { 'aria-pressed': String(p.on) }));
        box.append(h('details', { class: 'stomp', open: chain.pedals.length < 3 || i === 0 }, h('summary', null, head), h('div', { class: 'knobs' }, knobs)));
      });
      if (chain.pedals.length === 2) box.append(UI.btn('⇅ Swap order', () => { chain.swap(); s.swapped = (s.swapped || 0) + 1; render(); changed(); }, 'btn wide'));
      box.append(h('div', { class: 'flow' }, ['source', ...chain.pedals.map(p => p.on ? p.def.name : '(' + p.def.name + ')'), 'speaker'].join('  →  ')));
    };
    render(); box.rerender = render; return box;
  }

  /* --- playing: tone, pads, beats, sequencer, plucks, pedal sources --- */
  function retuneTone() {
    if (!s.held) return;
    if (synth && voiceId) synth.retune(voiceId, 0, { freq: s.freq, glide: 0 });
    if (synth2 && voice2) synth2.retune(voice2, 0, { freq: s.freq + s.beatHz, glide: 0 });
  }
  function startTone() { s.held = true; voiceId = synth.noteOn(0, { freq: s.freq }); if (synth2) voice2 = synth2.noteOn(0, { freq: s.freq + s.beatHz }); s.played++; s.waves.add(s.p.wave); changed(); }
  function stopTone() { s.held = false; if (voiceId) synth.noteOff(voiceId); if (voice2) synth2.noteOff(voice2); voiceId = voice2 = null; changed(); }
  let seq = null;
  function setSeqEcho(on) { if (!seq) return; seq.echo.gain.setTargetAtTime(on ? .45 : 0, ctx.currentTime, .02); }
  if (cfg.mode === 'tone' || cfg.mode === 'beats') {
    dock.append(UI.holdButton(cfg.mode === 'beats' ? '◉ Hold both tones' : '◉ Hold tone', startTone, stopTone));
  } else if (cfg.mode === 'pads' || cfg.mode === 'pluck') {
    const notes = UI.scaleNotes(cfg.pads || 'minorpent', cfg.base || 45, cfg.pads === 'chromatic' ? 12 : 10);
    const held = new Map();
    const pads = UI.pads({ notes,
      onDown: (pid, i) => {
        const n = notes[i]; s.lastFreq = mtof(n) * Math.pow(2, s.p.octave || 0); s.played++; notesSeen.add(n); s.distinct = notesSeen.size; s.waves.add(s.p.wave);
        octaveCheck.add(n); if ([...octaveCheck].some(m => octaveCheck.has(m + 12) && (m % 12 === 4))) s.octavePlayed = true;
        if (cfg.mode === 'pluck') { A.pluck(n, ctx.currentTime, out, { bright: s.bright ?? .5 }); }
        else { if (synth.p.mono && held.size) s.legato++; held.set(pid, synth.noteOn(n, { legato: synth.p.mono && held.size > 0 })); }
        changed();
      },
      onUp: pid => { const id = held.get(pid); if (id) { synth.noteOff(id); held.delete(pid); } },
      onSlide: cfg.mode === 'pads' ? (pid, i) => { const id = held.get(pid); const n = notes[i]; s.lastFreq = mtof(n); notesSeen.add(n); s.distinct = notesSeen.size; if (id && synth.p.mono) { synth.noteOn(n, { legato: true, id }); s.legato++; } else { if (id) synth.noteOff(id); held.set(pid, synth.noteOn(n)); } changed(); } : null });
    dock.append(pads);
    if (cfg.drumButtons) dock.prepend(h('div', { class: 'row drumrow' }, ...cfg.drumButtons.map(d => UI.btn(A.DRUM_NAMES[d], () => { A.drum(d, ctx.currentTime, out, { level: .9 }); s.played++; changed(); }, 'chip'))));
  } else if (cfg.mode === 'seq') {
    seq = { steps: (cfg.steps || [33, 45, 33, 45, 31, 43, 31, 43]).slice(), pos: 0, next: 0, running: false, sel: -1 };
    seq.echo = A.nodes.gain(0); const del = ctx.createDelay(2), fb = A.nodes.gain(.35); synth.out.connect(del); del.connect(seq.echo).connect(out); del.connect(fb).connect(del);
    const leds = seq.steps.map((n, i) => UI.btn(noteName(n), () => { seq.sel = i; renderPicker(); }, 'step'));
    const picker = h('div', { class: 'row picker' });
    const renderPicker = () => { leds.forEach((b, i) => { b.textContent = noteName(seq.steps[i]); b.classList.toggle('sel', i === seq.sel); }); picker.replaceChildren(...(seq.sel < 0 ? [h('span', { class: 'hint' }, 'Tap a step to change its note')] : UI.scaleNotes('minor', 28, 15).map(n => UI.btn(noteName(n), () => { if (seq.steps[seq.sel] !== n) s.stepEdits++; seq.steps[seq.sel] = n; renderPicker(); changed(); }, 'chip' + (seq.steps[seq.sel] === n ? ' on' : ''))))); };
    const tick = (now, horizon) => { if (!seq.running) return; while (seq.next < horizon) { const i = seq.pos % 8, t = Math.max(seq.next, now); synth.play(seq.steps[i], 60 / s.bpm / 4 * .7, { time: t }); s.lastFreq = mtof(seq.steps[i]); const li = i; setTimeout(() => { leds.forEach((b, j) => b.classList.toggle('lit', j === li)); del.delayTime.value = 60 / s.bpm / 2; }, Math.max(0, (t - now) * 1000)); seq.pos++; seq.next += 60 / s.bpm / 4; } };
    disposers.push(A.clock.add(tick));
    const play = UI.holdButton('▶ Run sequencer', () => { seq.running = true; s.seqRunning = true; seq.next = ctx.currentTime + .05; changed(); }, () => { seq.running = false; s.seqRunning = false; changed(); });
    dock.append(h('div', { class: 'steps' }, ...leds), picker, play); renderPicker();
  } else if (pedalMode) {
    dock.append(sourcePlayer());
  } else if (cfg.mode === 'link') {
    dock.append(UI.btn(cfg.label, () => hooks.go && hooks.go(cfg.to), 'btn big'));
  }

  /* pedal-school sources */
  function sourcePlayer() {
    const SRC = [['guitar', 'Guitar riff'], ['chords', 'Strummed chords'], ['bass', 'Synth bass'], ['drums', 'Drums'], ['pad', 'Held drone'], ['tone', 'Test tone'], ['mic', 'Your mic']];
    let src = cfg.source || 'guitar', running = false, next = 0, beat = 0, micStream = null, micNode = null;
    const bass = new A.Synth(chain.input, { wave: 'sawtooth', cutoff: 600, q: 5, envAmt: 2.2, fd: .14, a: .003, d: .22, s: .35, r: .08, level: .65 });
    const padSyn = new A.Synth(chain.input, { wave: 'sawtooth', unison: 2, uniDetune: 9, cutoff: 1500, a: .4, d: .5, s: .9, r: .8, level: .45 });
    disposers.push(() => { bass.dispose(); padSyn.dispose(); });
    let padIds = [], toneId = null;
    const demo = A.DEMO;
    const tick = (now, horizon) => {
      if (!running || src === 'pad' || src === 'tone' || src === 'mic') return;
      const d = demo[src], bpm = cfg.bpm || chain.bpm() || d.bpm, spb = 60 / bpm, len = src === 'chords' ? 8 : 4;
      while (next < horizon) {
        const t0 = next, b0 = beat;
        if (src === 'guitar') d.notes.forEach(([n, b, l]) => { if (b >= b0 && b < b0 + .25) A.pluck(n, t0 + (b - b0) * spb, chain.input, { dur: l * spb * 1.6, velocity: .7 }); });
        if (src === 'bass') d.notes.forEach(([n, b, l]) => { if (b >= b0 && b < b0 + .25) bass.play(n, l * spb, { time: t0 + (b - b0) * spb }); });
        if (src === 'drums') d.hits.forEach(([dr, b]) => { if (b >= b0 && b < b0 + .25) A.drum(dr, t0 + (b - b0) * spb, chain.input, { level: .8 }); });
        if (src === 'chords') d.chords.forEach(([notes, b]) => { if (b >= b0 && b < b0 + .25) notes.forEach((n, k) => A.pluck(n, t0 + (b - b0) * spb + k * .018, chain.input, { dur: spb * 1.9, velocity: .45 })); });
        next += spb / 4; beat = (beat + .25) % len;
      }
    };
    disposers.push(A.clock.add(tick));
    const stopHeld = () => { padIds.forEach(id => padSyn.noteOff(id)); padIds = []; if (toneId) synth.noteOff(toneId); toneId = null; if (micNode) { micNode.disconnect(); micNode = null; } if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; } };
    disposers.push(stopHeld);
    const start = async () => {
      running = true; next = ctx.currentTime + .06; beat = 0; s.played++;
      if (src === 'pad') padIds = demo.pad.chord.map(n => padSyn.noteOn(n));
      if (src === 'tone') toneId = synth.noteOn(0, { freq: s.freq });
      if (src === 'mic') {
        try { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); micNode = ctx.createMediaStreamSource(micStream); micNode.connect(chain.input); UI.toast('Mic on. Use headphones to avoid feedback.'); }
        catch (e) { UI.toast('Microphone not available: ' + e.message); play.set(false); }
      }
      changed();
    };
    const stop = () => { running = false; stopHeld(); changed(); };
    const play = UI.holdButton('▶ Play source', start, stop);
    const picker = h('select', { 'aria-label': 'What plays into the pedals', on: { change: e => { const was = play.isOn(); if (was) play.set(false); src = e.target.value; if (was) play.set(true); } } }, ...SRC.map(([v, t]) => h('option', { value: v, selected: v === src }, t)));
    return h('div', { class: 'srcbox' }, h('label', { class: 'srcpick' }, h('span', { class: 'lbl' }, 'Source'), picker), play);
  }

  /* --- life cycle --- */
  root.dock = dock;
  root.state = s; root.synth = synth; root.chain = chain; root.sync = sync; root.drawers = drawers;
  root.patchSnapshot = () => ({ p: JSON.parse(JSON.stringify(synth ? synth.p : {})), pedals: chain ? chain.pedals.map(p => [p.type, Object.assign({}, p.p), p.on]) : [] });
  root.restore = snap => { if (synth && snap.p) { synth.set(snap.p); sync(); } if (chain && snap.pedals) { chain.pedals.forEach((p, i) => { const sp = snap.pedals[i]; if (sp && sp[0] === p.type) { for (const [k, v] of Object.entries(sp[1])) p.set(k, v); } }); controls.querySelector('.board')?.rerender(); } };
  root.dispose = () => {
    disposers.forEach(f => { try { f(); } catch (e) { /* ignore */ } });
    if (s.held) stopTone();
    synth && synth.dispose(); synth2 && synth2.dispose();
    setTimeout(() => { chain && chain.dispose(); A.nodes.off(out); }, 1500);
  };
  return root;
};
})();
