// Play-screen extras: up to 3 drone buttons, up to 4 chord presets, pedal preset slots,
// a metronome and a small kick/snare/hat beat machine. Sounds come from the Academy engine
// (academy-engine.js, academy-pedals.js), attached to the instrument's own AudioContext.
import { makePedal } from './engine.js';

const A = window.PSA;
const clone = v => JSON.parse(JSON.stringify(v));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full */ } };
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const mtof = m => 440 * 2 ** ((m - 69) / 12);
const noteName = m => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
// Harmony comes from a seven-note scale; pentatonic, blues and chromatic keys borrow the nearest one.
const HARMONY = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10] };
const harmonyOf = scale => HARMONY[scale] || (/minor|blues/.test(scale) ? HARMONY.minor : HARMONY.major);
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const DIVS = [['1 beat', 1], ['½ beat', .5], ['⅓ beat', 1 / 3], ['¼ beat', .25], ['dotted ½', .75], ['2 beats', 2]];

/* ---------- presets ---------- */
const DRONE_PRESETS = {
  'Root and fifth': { voices: [0, 7], wave: 'sawtooth', unison: 2, beat: .5, cutoff: 900, q: 1.5, osc: { type: 'filter', rate: .12, depth: .4 } },
  'Tanpura': { voices: [-5, 0, 0, -12], wave: 'sawtooth', unison: 1, beat: .35, cutoff: 1500, q: 2, osc: { type: 'filter', rate: .25, depth: .25 } },
  'Octave hum': { voices: [0, 12], wave: 'triangle', unison: 1, beat: .8, cutoff: 2400, q: .8, osc: { type: 'tremolo', rate: .3, depth: .25 } },
  'Pulsing fifths': { voices: [0, 7, 12], wave: 'pulse', unison: 2, beat: .2, cutoff: 1300, q: 3, osc: { type: 'none', rate: 1, depth: 0 }, pulse: { on: true, div: .5, gate: .45, attack: .005, decay: .18, depth: 1 } },
  'Dark cloud': { voices: [0, 3, 7, 10], wave: 'sawtooth', unison: 3, beat: .9, cutoff: 600, q: 1, osc: { type: 'filter', rate: .07, depth: .8 }, third: true },
  'Hurdy-gurdy buzz': { voices: [0, 7, 12], wave: 'pulse', unison: 2, beat: .4, cutoff: 2200, q: 4, osc: { type: 'vibrato', rate: 5.5, depth: .15 } }
};
const droneBase = (name = 'Drone') => ({
  name, follow: true, octave: 2, note: 40, voices: [0, 7], third: false, wave: 'sawtooth', unison: 2, beat: .5, cutoff: 900, q: 1.5,
  swell: 1.2, release: 1.6, osc: { type: 'filter', rate: .12, depth: .4 },
  pulse: { on: false, div: .5, gate: .5, attack: .01, decay: .15, depth: 1 }, level: .45, space: .35
});
const CHORD_SOUNDS = {
  epiano: ['E-piano', { wave: 'sine', fmRatio: 1, fmIndex: .9, fmEnv: 2.2, a: .002, d: 1.3, s: .25, r: .45, cutoff: 7000, level: .34, keytrack: 0 }],
  pad: ['Warm pad', { wave: 'sawtooth', unison: 2, uniDetune: 10, cutoff: 1800, q: .8, a: .35, d: .6, s: .85, r: .9, level: .26, keytrack: .3 }],
  organ: ['Organ', { wave: 'custom', harmonics: [1, 1, .6, .7, 0, .4, 0, .5], a: .006, d: .05, s: 1, r: .07, cutoff: 9000, lfoRate: 6.5, lfoPitch: 5, level: .22, keytrack: 0 }],
  strings: ['Strings', { wave: 'sawtooth', unison: 3, uniDetune: 14, cutoff: 3200, a: .55, d: .4, s: .9, r: 1.2, lfoRate: 5, lfoPitch: 6, level: .22, keytrack: .2 }],
  brass: ['Synth brass', { wave: 'sawtooth', unison: 2, uniDetune: 6, cutoff: 650, q: 2, envAmt: 2.2, fa: .06, fd: .35, fs: .3, a: .04, d: .3, s: .8, r: .25, level: .26 }],
  glass: ['Glass bells', { wave: 'sine', fmRatio: 3.5, fmIndex: 1.4, fmEnv: 2, a: .002, d: 1.6, s: 0, r: 1.2, cutoff: 9000, level: .3, keytrack: 0 }],
  pluck: ['Plucked guitar', null]
};
const CHORD_PRESETS = {
  'Pop strum': { type: 'triad', sound: 'pluck', style: 'strum', octave: 3 },
  'Neo-soul 7ths': { type: 'seventh', sound: 'epiano', style: 'hold', octave: 3 },
  'Arp machine': { type: 'triad', sound: 'glass', style: 'arp', rate: .25, arp: 'updown', arpOct: 2, octave: 4 },
  'Pulse pad': { type: 'triad', sound: 'pad', style: 'pulse', rate: .5, gate: .45, octave: 3 },
  'Power stabs': { type: 'power', sound: 'brass', style: 'stab', octave: 3 },
  'Four-chord loop': { type: 'triad', sound: 'epiano', style: 'strum', octave: 3, seq: { on: true, degrees: [1, 5, 6, 4], beats: 4 } }
};
const chordBase = (name = 'Chords') => ({
  name, type: 'triad', sound: 'epiano', octave: 3, smooth: true, style: 'hold', rate: .5, arp: 'up', arpOct: 1, gate: .55, strumMs: 28,
  zone: 'top', withBass: false, seq: { on: false, degrees: [1, 5, 6, 4], beats: 4 }, level: .8, space: .3
});
const BEAT_PRESETS = {
  'Rock': { meter: 4, res: 8, kick: [1, 0, 0, 0, 1, 1, 0, 0], snare: [0, 0, 1, 0, 0, 0, 1, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1] },
  'Four on the floor': { meter: 4, res: 8, kick: [1, 0, 1, 0, 1, 0, 1, 0], snare: [0, 0, 1, 0, 0, 0, 1, 0], hat: [0, 1, 0, 1, 0, 1, 0, 1] },
  'Funk': { meter: 4, res: 16, kick: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  'Half-time': { meter: 4, res: 8, kick: [1, 0, 0, 0, 0, 1, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1] },
  'Boom bap': { meter: 4, res: 16, kick: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1] },
  'One drop': { meter: 4, res: 8, kick: [0, 0, 0, 0, 1, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0], hat: [0, 1, 0, 1, 0, 1, 0, 1] },
  'Waltz 3/4': { meter: 3, res: 8, kick: [1, 0, 0, 0, 0, 0], snare: [0, 0, 1, 0, 1, 0], hat: [1, 1, 1, 1, 1, 1] },
  'Empty': { meter: 4, res: 8, kick: [0, 0, 0, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 0, 0, 0, 0], hat: [0, 0, 0, 0, 0, 0, 0, 0] }
};
const PEDAL_STARTERS = {
  'Dub echo': [['delay', { sync: .75, feedback: .55, mix: .45 }], ['reverb', { room: 1, decay: 2.4, mix: .28 }]],
  'Fuzz growl': [['drive', { amount: .78, mode: 1, tone: 2600, mix: .8 }]],
  'Auto-wah funk': [['filter', { cutoff: 800, resonance: 7, env: .85 }]],
  'Space chorus': [['chorus', { rate: .5, depth: .7, mix: .5 }], ['reverb', { room: 1, decay: 3.4, mix: .34 }]],
  'Surf tremolo': [['tremolo', { rate: 6, depth: .75 }], ['reverb', { room: 0, decay: 1.6, mix: .35 }]],
  'Tight and punchy': [['compressor', { threshold: -30, ratio: 6, attack: .005, release: .12, output: 6 }], ['eq', { low: 4, mid: -3, freq: 700, high: 2 }]],
  'Reverse wash': [['delay', { mode: 1, time: .5, feedback: .4, mix: .5 }], ['reverb', { room: 1, decay: 4, mix: .4 }]]
};

/* ---------- small DOM helpers ---------- */
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function button(text, onClick, cls = '') { const b = el('button', cls, text); b.type = 'button'; if (onClick) b.onclick = onClick; return b; }
function slider(label, min, max, step, value, onInput, fmt = v => String(+(+v).toFixed(3))) {
  const wrap = el('label', 'px-slider'), head = el('span', 'px-label', label), out = el('output', '', fmt(value)), input = el('input');
  input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = value;
  input.oninput = () => { out.textContent = fmt(input.value); onInput(+input.value); };
  head.append(out); wrap.append(head, input); return wrap;
}
function choice(label, options, value, onChange) {
  const wrap = el('label', 'px-choice'), s = el('select');
  wrap.append(el('span', 'px-label', label), s);
  for (const [v, t] of options) { const o = new Option(t, v); if (String(v) === String(value)) o.selected = true; s.add(o); }
  s.onchange = () => onChange(s.value); return wrap;
}
function toggle(label, value, onChange) {
  const wrap = el('label', 'px-toggle'), c = el('input'); c.type = 'checkbox'; c.checked = !!value;
  c.onchange = () => onChange(c.checked); wrap.append(c, ' ' + label); return wrap;
}
function longPress(btn, onLong, ms = 550) {
  let timer = 0, fired = false;
  btn.addEventListener('pointerdown', () => { fired = false; timer = setTimeout(() => { fired = true; onLong(); }, ms); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => clearTimeout(timer));
  btn.addEventListener('click', e => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}

export function setupPlayExtras({ api, rowHost, labHost, slotsHost, takes }) {
  let drones = read('phase:drones', [null, null, null]);
  let chords = read('phase:chord-presets', [null, null, null, null]);
  let beats = Object.assign(clone(BEAT_PRESETS.Rock), { name: 'Rock', swing: 0, level: .75, click: .6 }, read('phase:beats', {}));
  let pedalSlots = read('phase:pedal-slots', [null, null, null, null]);
  if (!Array.isArray(drones) || drones.length !== 3) drones = [null, null, null];
  if (!Array.isArray(chords) || chords.length !== 4) chords = [null, null, null, null];
  if (!Array.isArray(pedalSlots) || pedalSlots.length !== 4) pedalSlots = [null, null, null, null];
  const save = () => { write('phase:drones', drones); write('phase:chord-presets', chords); write('phase:beats', beats); write('phase:pedal-slots', pedalSlots); };
  const key = () => api.getKey();
  const bpm = () => clamp(Number(api.songTempo?.()) || 96, 30, 300);

  /* ---------- audio graph: everything here runs on the instrument's context ---------- */
  let core = null;
  async function sound() {
    if (core) { if (api.ctx()?.state !== 'running') await api.audio(); return core; }
    await api.audio(); const ctx = api.ctx(); A.attach(ctx);
    const out = A.nodes.gain(1); out.connect(A.core.bus);
    const droneFx = new A.Chain(out, { bpm: bpm() }); const droneVerb = droneFx.add('reverb', { type: 2, decay: 5, mix: .35 });
    const chordFx = new A.Chain(out, { bpm: bpm() }); const chordVerb = chordFx.add('reverb', { type: 1, decay: 2.2, mix: .3 });
    const beatBus = A.nodes.gain(1); beatBus.connect(out);
    // The metronome is for your ears only, so it skips the bus that takes and bounces capture.
    const clickBus = A.nodes.gain(1); clickBus.connect(A.core.bus);
    core = { ctx, out, droneFx, droneVerb, chordFx, chordVerb, beatBus, clickBus };
    return core;
  }
  const now = () => api.ctx()?.currentTime ?? 0;
  const holdParam = (p, t) => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); } };
  function gatePulse(g, t, len, cfg) {
    const floor = 1 - cfg.depth; holdParam(g, t); g.setValueAtTime(floor, t);
    g.linearRampToValueAtTime(1, t + Math.min(Math.max(.002, cfg.attack), len));
    g.setValueAtTime(1, t + Math.max(len, cfg.attack)); g.setTargetAtTime(floor, t + Math.max(len, cfg.attack), Math.max(.004, cfg.decay / 4));
  }

  /* ---------- drones ---------- */
  const live = [null, null, null];   // running drone voices
  function droneNotes(d) {
    const k = key(), sc = harmonyOf(k.scale), minorKey = sc[2] === 3;
    const root = d.follow ? 12 * (d.octave + 1) + k.root : d.note;
    return d.voices.map(st => root + (d.third && (st === 3 || st === 4) ? (minorKey ? 3 : 4) : st));
  }
  function synthParams(d) {
    const o = d.osc || {}, depth = o.type === 'none' ? 0 : o.depth;
    return { wave: d.wave, pw: .3, unison: d.unison, uniDetune: 8, cutoff: d.cutoff, q: d.q, keytrack: 0, a: d.swell, d: .5, s: 1, r: d.release, level: d.level,
      lfoRate: o.rate || .1, lfoShape: 'sine', lfoPitch: o.type === 'vibrato' ? depth * 40 : 0, lfoCut: o.type === 'filter' ? depth * 2 : 0,
      lfoAmp: o.type === 'tremolo' ? depth : 0, lfoPan: o.type === 'pan' ? depth : 0 };
  }
  async function droneOn(i) {
    const d = drones[i]; if (!d || live[i]) return;
    const c = await sound(); if (live[i]) return;
    const pg = A.nodes.gain(1); pg.connect(c.droneFx.input);
    const syn = new A.Synth(pg, synthParams(d));
    const notes = droneNotes(d), ids = notes.map((n, j) => syn.noteOn(0, { freq: mtof(n) + (j ? d.beat * j : 0) }));
    const run = { syn, pg, ids, notes, next: now() + .05, i: 0 };
    run.stopClock = A.clock.add((t0, horizon) => {
      const cur = drones[i]; if (!cur?.pulse?.on) { if (run.pulsing) { run.pulsing = false; holdParam(pg.gain, t0); pg.gain.setTargetAtTime(1, t0, .05); } return; }
      run.pulsing = true; const T = 60 / bpm() * cur.pulse.div;
      if (run.next < t0 - .2) run.next = t0;
      while (run.next < horizon) { gatePulse(pg.gain, Math.max(run.next, t0), clamp(cur.pulse.gate, .02, 1) * T, cur.pulse); run.next += T; }
    });
    live[i] = run; c.droneVerb.set('mix', d.space); renderRow();
    api.status?.('Drone "' + d.name + '" on · ' + notes.map(noteName).join(' '));
  }
  function droneOff(i) {
    const run = live[i]; if (!run) return; live[i] = null;
    run.stopClock(); run.ids.forEach(id => run.syn.noteOff(id));
    const d = drones[i]; setTimeout(() => { run.syn.dispose(); A.nodes.off(run.pg); }, ((d?.release || 2) * 1.8 + .5) * 1000);
    renderRow();
  }
  function droneRefresh(i) {   // apply edits or a key change to a running drone
    const run = live[i], d = drones[i]; if (!run || !d) return;
    run.syn.set(synthParams(d)); core?.droneVerb.set('mix', d.space);
    const notes = droneNotes(d);
    if (notes.length !== run.notes.length) { droneOff(i); setTimeout(() => droneOn(i), 60); return; }
    notes.forEach((n, j) => run.syn.retune(run.ids[j], 0, { freq: mtof(n) + (j ? d.beat * j : 0), glide: .35 }));
    run.notes = notes;
  }

  /* ---------- chord presets ---------- */
  let activeChord = -1, chordSyn = null, chordGate = null, lastVoicing = null;
  const chordHeld = new Map();   // pad id → {ids, notes}
  function chordIntervals(rootMidi, d, k = key()) {
    const sc = harmonyOf(k.scale), pc = ((rootMidi - k.root) % 12 + 12) % 12, deg = sc.indexOf(pc);
    if (d.type === 'power') return [0, 7, 12];
    if (d.type === 'sus4') return [0, 5, 7];
    if (d.type === 'sus2') return [0, 2, 7];
    if (deg < 0) return d.type === 'seventh' || d.type === 'ninth' ? [0, 4, 7, 10] : [0, 4, 7];
    const at = i => sc[(deg + i) % 7] + 12 * Math.floor((deg + i) / 7), r = at(0);
    const take = d.type === 'seventh' ? [0, 2, 4, 6] : d.type === 'ninth' ? [0, 2, 4, 6, 8] : d.type === 'add9' ? [0, 2, 4, 8] : [0, 2, 4];
    return take.map(i => at(i) - r);
  }
  function chordName(rootMidi, iv) {
    const has = x => iv.includes(x), pc = ((rootMidi % 12) + 12) % 12;
    let s = has(3) && !has(4) ? 'm' : '';
    if (has(6) && !has(7) && has(3)) s = has(10) ? 'm7♭5' : has(9) ? '°7' : '°';
    else if (has(11)) s += 'maj7'; else if (has(10)) s += '7';
    if (has(14)) s = s.includes('7') ? s.replace('7', '9') : s + 'add9';
    if (iv.join() === '0,7,12') s = '5'; if (iv.join() === '0,5,7') s = 'sus4'; if (iv.join() === '0,2,7') s = 'sus2';
    return NAMES[pc] + s;
  }
  function voiceChord(rootMidi, d) {
    const iv = chordIntervals(rootMidi, d), pc = ((rootMidi % 12) + 12) % 12, base = 12 * (d.octave + 1) + pc;
    const build = (inv, sh) => { const n = iv.map(i => base + i + sh).sort((a, b) => a - b); for (let k = 0; k < inv; k++) n.push(n.shift() + 12); return n.sort((a, b) => a - b); };
    let notes = build(0, 0);
    if (d.smooth && lastVoicing) {
      let best = Infinity; const centre = 12 * (d.octave + 1) + 6;
      for (let inv = 0; inv < iv.length; inv++) for (const sh of [-12, 0, 12]) {
        const cand = build(inv, sh), mean = cand.reduce((a, b) => a + b, 0) / cand.length;
        if (Math.abs(mean - centre) > 9) continue;
        const cost = cand.reduce((s, x) => s + Math.min(...lastVoicing.map(l => Math.abs(l - x))), 0);
        if (cost < best) { best = cost; notes = cand; }
      }
    }
    lastVoicing = notes; return { notes, name: chordName(rootMidi, iv), iv };
  }
  function playChordNotes(notes, t, dur, style, d) {
    const gap = style === 'strum' ? d.strumMs / 1000 : 0;
    if (!chordSyn) { notes.forEach((n, j) => A.pluck(n, t + j * (gap || .012), chordGate, { dur: dur || 2.2, velocity: .55 })); return []; }
    if (dur) { notes.forEach((n, j) => chordSyn.play(n, Math.max(.05, dur - j * gap), { time: t + j * gap, velocity: .8 })); return []; }
    return notes.map((n, j) => chordSyn.noteOn(n, { time: t + j * gap, velocity: .8 }));
  }
  async function chordActivate(i) {
    if (activeChord === i) { chordDeactivate(); return; }
    chordDeactivate(); const d = chords[i]; if (!d) return;
    const c = await sound(); activeChord = i; lastVoicing = null;
    chordGate = A.nodes.gain(1); chordGate.connect(c.chordFx.input);
    const s = CHORD_SOUNDS[d.sound]; chordSyn = s && s[1] ? new A.Synth(chordGate, Object.assign({}, s[1], { level: s[1].level * d.level * 1.25 })) : null;
    c.chordVerb.set('mix', d.space);
    if (d.seq?.on && d.seq.degrees?.length) seqStart(); else seq.on = false;
    renderRow();
    api.status?.('Chords "' + d.name + '" · ' + (d.seq?.on ? 'playing the progression' : d.zone === 'top' ? 'top rows play chords, bottom row plays bass' : 'every pad plays a chord'));
  }
  function chordDeactivate() {
    if (activeChord < 0) return;
    seq.on = false; for (const id of [...chordHeld.keys()]) chordUp(id);
    const syn = chordSyn, g = chordGate; chordSyn = null; chordGate = null; activeChord = -1;
    syn?.allOff(); setTimeout(() => { syn?.dispose(); if (g) A.nodes.off(g); }, 2500);
    renderRow();
  }
  // Pads call these while a chord preset is active.
  let lastTouch = -1;
  function chordDown(id, midi) {
    lastTouch = now();
    const d = chords[activeChord]; if (!d || !chordGate) return;
    chordUp(id);
    const v = voiceChord(midi, d), t = now(), entry = { ids: [], notes: v.notes, next: t, i: 0 };
    if (d.style === 'stab') playChordNotes(v.notes, t, .2, 'stab', d);
    else if (d.style !== 'arp') entry.ids = playChordNotes(v.notes, t, chordSyn ? null : 2.4, d.style === 'strum' ? 'strum' : 'hold', d);
    chordHeld.set(id, entry); api.status?.(v.name + ' · ' + v.notes.map(noteName).join(' '));
  }
  function chordUp(id) {
    const e = chordHeld.get(id); if (!e) return; chordHeld.delete(id);
    e.ids.forEach(x => chordSyn?.noteOff(x));
    if (!chordHeld.size && chordGate && !seq.on) { holdParam(chordGate.gain, now()); chordGate.gain.setTargetAtTime(1, now(), .03); }
  }
  // Live arpeggio and pulse while pads are held; the chord progression when a preset has one.
  const seq = { on: false, next: 0, step: 0, pulse: 0, nextPulse: 0, notes: [] };
  function seqStart() { seq.on = true; seq.step = 0; seq.pulse = 0; seq.next = seq.nextPulse = now() + .08; lastVoicing = null; }
  function arpNote(notes, i, d) {
    const list = []; for (let o = 0; o < d.arpOct; o++) notes.forEach(n => list.push(n + 12 * o));
    const L = list.length; if (!L) return null;
    if (d.arp === 'down') return list[L - 1 - (i % L)];
    if (d.arp === 'updown') { const p = i % Math.max(1, 2 * L - 2); return list[p < L ? p : 2 * L - 2 - p]; }
    if (d.arp === 'random') return list[Math.floor(Math.random() * L)];
    return list[i % L];
  }
  function degreeChord(deg, d) {
    const k = key(), sc = harmonyOf(k.scale), pc = (k.root + sc[(deg - 1 + 7) % 7]) % 12;
    return voiceChord(12 * (d.octave + 1) + pc, d);
  }
  const clockOff = [];
  function startClock() {
    clockOff.push(A.clock.add((t0, horizon) => {
      const d = chords[activeChord]; if (!d || !chordGate) return;
      const pulseT = 60 / bpm() * d.rate;
      if (seq.on) {
        const stepT = 60 / bpm() * (d.seq.beats || 4), degs = d.seq.degrees;
        if (seq.next < t0 - .2) seq.next = t0;
        while (seq.next < horizon) {
          const deg = degs[seq.step % degs.length], v = degreeChord(deg, d), t = Math.max(seq.next, t0);
          seq.notes = v.notes;
          if (d.style === 'hold' || d.style === 'strum' || d.style === 'pulse') playChordNotes(v.notes, t, stepT * .96, d.style === 'strum' ? 'strum' : 'hold', d);
          else if (d.style === 'stab') playChordNotes(v.notes, t, .22, 'stab', d);
          const label = ROMAN[(deg - 1 + 7) % 7] + ' · ' + v.name;
          setTimeout(() => { if (seq.on) seqLabel(label); }, Math.max(0, (t - t0) * 1000));
          seq.step++; seq.next += stepT;
        }
      }
      const pulsing = d.style === 'pulse' || d.style === 'arp';
      const held = [...chordHeld.values()].pop(), notes = seq.on ? seq.notes : held?.notes;
      if (!pulsing || !notes?.length) return;
      if (seq.nextPulse < t0 - .2) seq.nextPulse = t0;
      while (seq.nextPulse < horizon) {
        const t = Math.max(seq.nextPulse, t0);
        if (d.style === 'pulse') { if (chordSyn) gatePulse(chordGate.gain, t, pulseT * d.gate, { attack: .005, decay: .12, depth: 1 }); else playChordNotes(notes, t, pulseT * d.gate * 2, 'strum', d); }
        else { const n = arpNote(notes, seq.pulse, d); if (n != null) { if (chordSyn) chordSyn.play(n, Math.max(.05, pulseT * d.gate), { time: t, velocity: .8 }); else A.pluck(n, t, chordGate, { dur: pulseT * 2, velocity: .6 }); } }
        seq.pulse++; seq.nextPulse += pulseT;
      }
    }));
  }

  /* ---------- metronome and beats ---------- */
  const beatRun = { click: false, beat: false, next: 0, step: 0 };
  const stepsPerBeat = () => beats.res === 16 ? 4 : 2;
  const stepsPerBar = () => beats.meter * stepsPerBeat();
  function fitPattern() {
    const n = stepsPerBar();
    for (const r of ['kick', 'snare', 'hat']) { const a = Array.isArray(beats[r]) ? beats[r] : []; beats[r] = Array.from({ length: n }, (_, i) => a[i] ? 1 : 0); }
  }
  fitPattern();
  async function beatsToggle(which) {
    beatRun[which] = !beatRun[which];
    if (beatRun[which]) { await sound(); if (!beatRun.click || !beatRun.beat) { beatRun.next = now() + .06; beatRun.step = 0; } }
    renderRow(); api.status?.(which === 'click' ? (beatRun.click ? 'Metronome on · ' + Math.round(bpm()) + ' BPM' : 'Metronome off') : (beatRun.beat ? 'Beat "' + beats.name + '" on · ' + Math.round(bpm()) + ' BPM' : 'Beat off'));
  }
  clockOff.push(A.clock.add((t0, horizon) => {
    if (!core || (!beatRun.click && !beatRun.beat)) return;
    const stepT = 60 / bpm() / stepsPerBeat(), spb = stepsPerBeat(), bar = stepsPerBar();
    if (beatRun.next < t0 - .2) beatRun.next = t0;
    while (beatRun.next < horizon) {
      const s = beatRun.step % bar, swing = s % 2 ? beats.swing * stepT * .5 : 0, t = Math.max(beatRun.next, t0) + swing;
      if (beatRun.click && s % spb === 0) A.drum('rim', t, core.clickBus, { level: (s === 0 ? .75 : .38) * beats.click });
      if (beatRun.beat) {
        if (beats.kick[s]) A.drum('kick', t, core.beatBus, { level: .9 * beats.level });
        if (beats.snare[s]) A.drum('snare', t, core.beatBus, { level: .7 * beats.level });
        if (beats.hat[s]) A.drum('hat', t, core.beatBus, { level: (s % spb ? .32 : .45) * beats.level });
      }
      beatRun.step++; beatRun.next += stepT;
    }
  }));
  // The loop starts a pass: beats, clicks and chord progressions restart on its downbeat.
  window.addEventListener('phase-pass', e => {
    const t = e.detail?.time; if (!Number.isFinite(t) || t < now() - .05) return;
    if (beatRun.click || beatRun.beat) { beatRun.next = t; beatRun.step = 0; }
    if (seq.on) { seq.next = seq.nextPulse = t; seq.step = 0; seq.pulse = 0; }
  });
  window.addEventListener('phase-key', () => {
    live.forEach((_, i) => droneRefresh(i)); lastVoicing = null;
    const on = live.map((r, i) => r && drones[i]).filter(Boolean);
    if (on.length) api.status?.('Drone follows the key: ' + on.map(d => droneNotes(d).map(noteName).join(' ')).join(' · '));
  });

  /* ---------- Play row ---------- */
  const row = el('div', 'px-row'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Drones, chords, metronome and beats');
  const seqText = el('span', 'px-seqlabel');
  function seqLabel(t) { seqText.textContent = t; }
  function openLab(section) { api.view('lab'); requestAnimationFrame(() => { const d = labHost.querySelector('details[data-px="' + section + '"]'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }); }
  function renderRow() {
    row.replaceChildren();
    const droneBox = el('div', 'px-group'), chordBox = el('div', 'px-group');
    drones.forEach((d, i) => {
      if (!d) return;
      const on = !!live[i], b = button('∿ ' + d.name, () => on ? droneOff(i) : droneOn(i), 'px-drone' + (on ? ' on' : ''));
      b.setAttribute('aria-pressed', String(on)); b.title = 'Drone: tap to start or stop · hold to edit in Lab';
      if (on && d.pulse?.on) b.style.setProperty('--px-period', (60 / bpm() * d.pulse.div).toFixed(3) + 's');
      if (on && d.pulse?.on) b.classList.add('pulsing');
      longPress(b, () => openLab('drones')); droneBox.append(b);
    });
    chords.forEach((d, i) => {
      if (!d) return;
      const on = activeChord === i, b = button('♯ ' + d.name, () => chordActivate(i), 'px-chord' + (on ? ' on' : ''));
      b.setAttribute('aria-pressed', String(on)); b.title = 'Chords: tap to turn the pads into chords · hold to edit in Lab';
      longPress(b, () => openLab('chords')); chordBox.append(b);
    });
    if (!droneBox.children.length && !chordBox.children.length) droneBox.append(button('＋ Add drones & chords (Lab)', () => openLab('drones'), 'px-empty'));
    if (activeChord >= 0 && chords[activeChord]?.seq?.on) chordBox.append(seqText);
    const click = button('♩ Click', () => beatsToggle('click'), 'px-beat' + (beatRun.click ? ' on' : '')); click.setAttribute('aria-pressed', String(beatRun.click));
    const beat = button('▦ ' + beats.name, () => beatsToggle('beat'), 'px-beat' + (beatRun.beat ? ' on' : '')); beat.setAttribute('aria-pressed', String(beatRun.beat));
    longPress(beat, () => openLab('beats')); beat.title = 'Beat machine: tap to start or stop · hold to edit in Lab';
    const nav = el('div', 'px-nav');
    for (const [v, t] of [['lab', 'Lab'], ['takes', 'Takes'], ['learn', 'Learn'], ['manual', '?']]) nav.append(button(t, () => api.view(v)));
    row.append(droneBox, chordBox, el('div', 'px-spacer'), el('div', 'px-group px-beats'), nav);
    row.querySelector('.px-beats').append(click, beat);
    // Portrait hides an empty row to give the pads room; Take mode keeps the metronome and beat in reach.
    row.classList.toggle('idle', !drones.some(Boolean) && !chords.some(Boolean) && !beatRun.click && !beatRun.beat);
    const host = document.getElementById('px-dialog-beats');
    if (host) {
      const c2 = button('♩ Metronome', () => beatsToggle('click'), beatRun.click ? 'on' : ''); c2.setAttribute('aria-pressed', String(beatRun.click));
      const b2 = button('▦ Beat: ' + beats.name, () => beatsToggle('beat'), beatRun.beat ? 'on' : ''); b2.setAttribute('aria-pressed', String(beatRun.beat));
      const l2 = button('∿ Drones, chords & beats in Lab', () => { document.getElementById('transport-setup-dialog')?.close(); openLab('drones'); });
      host.replaceChildren(c2, b2, l2);
    }
  }
  rowHost.after(row); renderRow();

  /* ---------- pedal preset slots beside the keys ---------- */
  const slotBox = el('div', 'px-slots'); slotBox.setAttribute('role', 'group'); slotBox.setAttribute('aria-label', 'Pedal preset slots');
  let slotActive = -1, slotBefore = null;
  const chainsOf = p => ({ a: clone(p.layers[0].pedals || []), b: clone(p.layers[1].pedals || []), mix: clone(p.pedals || []), linkedDelay: !!p.linkedDelay });
  const pedalNames = s => [...(s.a || []), ...(s.b || []), ...(s.mix || [])].map(x => x.type).filter((x, i, a) => a.indexOf(x) === i).join(' + ') || 'no pedals';
  function applyChains(s) {
    const p = api.getPatch(); p.layers[0].pedals = clone(s.a); p.layers[1].pedals = clone(s.b); p.pedals = clone(s.mix); p.linkedDelay = !!s.linkedDelay; api.setPatch(p);
  }
  function starterChains(name) {
    const p = api.getPatch(), mix = PEDAL_STARTERS[name].map(([type, over]) => { const fx = makePedal(type); for (const [k, v] of Object.entries(over)) if (k in fx) fx[k] = v; return fx; });
    return { a: clone(p.layers[0].pedals || []), b: clone(p.layers[1].pedals || []), mix, linkedDelay: !!p.linkedDelay, starter: name };
  }
  function useSlot(i) {
    const s = pedalSlots[i]; if (!s) { slotDialog(i); return; }
    if (slotActive === i && slotBefore) { applyChains(slotBefore); slotActive = -1; slotBefore = null; renderSlots(); api.status?.('Pedals back to how they were'); return; }
    if (slotActive < 0) slotBefore = chainsOf(api.getPatch());
    const chainsNow = s.starter ? Object.assign(chainsOf(api.getPatch()), { mix: clone(s.mix) }) : s;
    applyChains(chainsNow); slotActive = i; renderSlots(); api.status?.('Pedals: ' + s.name + ' · tap again to go back');
  }
  function renderSlots() {
    slotBox.replaceChildren(...pedalSlots.map((s, i) => {
      const b = button('', () => useSlot(i), 'px-slot' + (s ? '' : ' empty') + (slotActive === i ? ' on' : ''));
      if (s) { b.append(el('b', '', s.name)); b.title = s.name + ' · ' + pedalNames(s) + ' · tap to apply, tap again to undo, hold to change'; }
      else { const hint = el('small', '', '');hint.append(el('span', 'mt-long', 'tap to fill'), el('span', 'mt-short', '＋'));b.append(el('b', '', 'FX' + (i + 1)), hint); b.title = 'Empty pedal slot ' + (i + 1) + ': tap to fill it with your pedals or a preset'; }
      b.setAttribute('aria-pressed', String(slotActive === i)); longPress(b, () => slotDialog(i)); return b;
    }));
  }
  const dialog = el('dialog', 'px-dialog'); document.body.append(dialog);
  function slotDialog(i) {
    const s = pedalSlots[i]; dialog.replaceChildren();
    const head = el('div', 'dialog-title'); head.append(el('h2', '', 'Pedal slot ' + (i + 1) + (s ? ' · ' + s.name : ' · empty')), button('×', () => dialog.close()));
    const nameIn = el('input'); nameIn.placeholder = 'Name (optional)'; nameIn.maxLength = 24; nameIn.value = s?.name || '';
    const body = el('div', 'px-dialog-body');
    body.append(el('p', '', 'Save the pedals you have on now (all three chains), or fill the slot with a starter preset. Starter presets replace only the After-mix chain.'), nameIn,
      button('Save my current pedals here', () => { const c = chainsOf(api.getPatch()); pedalSlots[i] = Object.assign(c, { name: (nameIn.value.trim() || pedalNames(c)).slice(0, 24) }); save(); renderSlots(); dialog.close(); api.status?.('Saved your pedals in slot ' + (i + 1)); }, 'primary'));
    const starters = el('div', 'px-starters');
    for (const name of Object.keys(PEDAL_STARTERS)) starters.append(button(name, () => { pedalSlots[i] = Object.assign(starterChains(name), { name: (nameIn.value.trim() || name).slice(0, 24) }); save(); renderSlots(); dialog.close(); api.status?.('Slot ' + (i + 1) + ' holds ' + name); }));
    body.append(el('h3', '', 'Starter presets'), starters);
    if (s) body.append(button('Clear this slot', () => { pedalSlots[i] = null; if (slotActive === i) { slotActive = -1; slotBefore = null; } save(); renderSlots(); dialog.close(); }, 'danger'));
    dialog.append(head, body); dialog.showModal();
  }
  slotsHost.after(slotBox); renderSlots();

  /* ---------- Lab dropdowns ---------- */
  const ui = { drone: 0, chord: 0, auditionDrone: -1 };
  function fold(id, title, sub, builder) {
    const d = el('details', 'px-fold'); d.dataset.px = id;
    const s = el('summary'); s.append(el('b', '', title), el('small', '', sub)); d.append(s, builder());
    d.addEventListener('toggle', () => { if (d.open) labHost.querySelectorAll('details.px-fold').forEach(o => { if (o !== d) o.open = false; }); });
    return d;
  }
  function slotTabs(list, cur, label, onPick) {
    const r = el('div', 'px-tabs');
    list.forEach((x, i) => { const b = button(label + ' ' + (i + 1) + (x ? ' · ' + x.name : ' · empty'), () => onPick(i), cur === i ? 'on' : ''); b.setAttribute('aria-pressed', String(cur === i)); r.append(b); });
    return r;
  }
  function droneEditor() {
    const box = el('div', 'px-editor'), i = ui.drone, d = drones[i];
    box.append(slotTabs(drones, i, 'Drone', j => { ui.drone = j; renderLab(); }));
    if (!d) {
      let pick = 'Root and fifth';
      box.append(el('p', 'px-hint', 'Start from a recipe. You can change everything after.'), choice('Recipe', Object.keys(DRONE_PRESETS).map(n => [n, n]), pick, v => pick = v),
        button('Create drone ' + (i + 1), () => { drones[i] = Object.assign(droneBase(pick), clone(DRONE_PRESETS[pick]), { pulse: Object.assign(droneBase().pulse, clone(DRONE_PRESETS[pick].pulse || {})) }); save(); renderLab(); renderRow(); }, 'primary'));
      return box;
    }
    const upd = (fn, restart) => { fn(d); save(); if (restart && live[i]) { droneOff(i); setTimeout(() => droneOn(i), 80); } else droneRefresh(i); renderRow(); };
    // A pulse or movement control always does something: touching one switches its section on.
    const show = () => setTimeout(renderLab, 0);
    const pulse = fn => { const was = d.pulse.on; upd(x => { fn(x.pulse); x.pulse.on = true; }); if (!was) lateShow(); };
    const move = fn => { const was = d.osc.type; upd(x => { if (x.osc.type === 'none') x.osc.type = 'filter'; if (!x.osc.depth) x.osc.depth = .5; fn(x.osc); }); if (was === 'none') lateShow(); };
    // Redraw after the finger lifts, so a slider isn't replaced in the middle of a drag.
    let late = false; const lateShow = () => { if (late) return; late = true; const go = () => { late = false; show(); }; addEventListener('pointerup', go, { once: true }); };
    const nameIn = el('input'); nameIn.value = d.name; nameIn.maxLength = 18; nameIn.onchange = () => upd(x => x.name = nameIn.value.trim() || 'Drone');
    const voices = el('div', 'px-chips');
    const drawVoices = () => { voices.replaceChildren(el('span', 'px-label', 'Voices (semitones from the root)'), ...d.voices.map((st, j) => button((st > 0 ? '+' : '') + st + ' ✕', () => { if (d.voices.length > 1) { d.voices.splice(j, 1); upd(() => {}, true); drawVoices(); } }, 'chip')));
      const add = el('select'); add.append(new Option('＋ add voice', ''), ...[[-12, 'octave below'], [-5, '4th below'], [0, 'unison'], [3, 'minor 3rd'], [4, 'major 3rd'], [5, '4th'], [7, '5th'], [10, '♭7'], [12, 'octave'], [19, '5th above octave'], [24, '2 octaves']].map(([v, t]) => new Option(t + ' (' + v + ')', v)));
      add.onchange = () => { if (add.value !== '' && d.voices.length < 4) { d.voices.push(+add.value); upd(() => {}, true); drawVoices(); } }; voices.append(add); };
    drawVoices();
    const aud = button(live[i] ? '■ Stop drone' : '▶ Hear drone', () => { live[i] ? droneOff(i) : droneOn(i); setTimeout(renderLab, 120); }, 'primary');
    box.append(el('div', 'px-line', ''), (() => { const l = el('label', 'px-choice'); l.append(el('span', 'px-label', 'Button name'), nameIn); return l; })(), aud,
      toggle('Follow the key (root moves when you change key)', d.follow, v => upd(x => x.follow = v)),
      d.follow ? choice('Octave of the root', [[1, '1 · deep'], [2, '2 · bass'], [3, '3 · middle'], [4, '4 · high']], d.octave, v => upd(x => x.octave = +v))
        : choice('Fixed root note', Array.from({ length: 37 }, (_, k) => [24 + k, noteName(24 + k)]), d.note, v => upd(x => x.note = +v)),
      voices, toggle('3rd follows the key (minor or major)', d.third, v => upd(x => x.third = v)),
      choice('Wave', [['sine', 'Sine'], ['triangle', 'Triangle'], ['pulse', 'Pulse'], ['sawtooth', 'Saw']], d.wave, v => upd(x => x.wave = v)),
      choice('Unison (stacked copies)', [[1, '1'], [2, '2'], [3, '3']], d.unison, v => upd(x => x.unison = +v)),
      slider('Beat between voices (Hz)', 0, 4, .01, d.beat, v => upd(x => x.beat = v)),
      slider('Brightness · cutoff (Hz)', 80, 8000, 1, d.cutoff, v => upd(x => x.cutoff = v), v => Math.round(v)),
      slider('Resonance', .5, 14, .1, d.q, v => upd(x => x.q = v)),
      slider('Swell in (s) · heard when it starts', .01, 8, .01, d.swell, v => upd(x => x.swell = v)), slider('Fade out (s) · heard when it stops', .05, 8, .01, d.release, v => upd(x => x.release = v)),
      el('h4', '', 'Oscillation'),
      choice('Moves', [['none', 'Still'], ['filter', 'Filter sweep'], ['vibrato', 'Vibrato (pitch)'], ['tremolo', 'Tremolo (volume)'], ['pan', 'Pan left-right']], d.osc.type, v => { upd(x => { x.osc.type = v; if (v !== 'none' && !x.osc.depth) x.osc.depth = .5; }); show(); }),
      slider('Oscillation rate (Hz)', .02, 12, .01, d.osc.rate, v => move(o => o.rate = v)), slider('Oscillation depth', 0, 1, .01, d.osc.depth, v => move(o => o.depth = v)),
      el('h4', '', 'Pulse'),
      toggle('Pulse in time with the song tempo', d.pulse.on, v => upd(x => x.pulse.on = v)),
      choice('Pulse every', DIVS.map(([t, v]) => [v, t]), d.pulse.div, v => { pulse(q => q.div = +v); show(); }),
      slider('Gate · lower = bigger gap', .05, 1, .01, d.pulse.gate, v => pulse(q => q.gate = v)),
      slider('Pulse attack (s)', .001, .6, .001, d.pulse.attack, v => pulse(q => q.attack = v)), slider('Pulse decay (s)', .005, 1.5, .005, d.pulse.decay, v => pulse(q => q.decay = v)),
      slider('Pulse depth', 0, 1, .01, d.pulse.depth, v => pulse(q => q.depth = v)),
      el('h4', '', 'Level'), slider('Volume', 0, 1, .01, d.level, v => upd(x => x.level = v)), slider('Space (reverb)', 0, 1, .01, d.space, v => upd(x => x.space = v)),
      button('Delete drone ' + (i + 1), () => { if (!confirm('Delete "' + d.name + '"?')) return; droneOff(i); drones[i] = null; save(); renderLab(); renderRow(); }, 'danger'));
    return box;
  }
  function chordEditor() {
    const box = el('div', 'px-editor'), i = ui.chord, d = chords[i];
    box.append(slotTabs(chords, i, 'Chords', j => { ui.chord = j; renderLab(); }));
    if (!d) {
      let pick = 'Neo-soul 7ths';
      box.append(el('p', 'px-hint', 'A chord preset turns the pads into chords in your key: each pad plays the chord built on its note. Start from a recipe.'),
        choice('Recipe', Object.keys(CHORD_PRESETS).map(n => [n, n]), pick, v => pick = v),
        button('Create chord preset ' + (i + 1), () => { const r = clone(CHORD_PRESETS[pick]); chords[i] = Object.assign(chordBase(pick), r, { seq: Object.assign(chordBase().seq, r.seq || {}) }); save(); renderLab(); renderRow(); }, 'primary'));
      return box;
    }
    const upd = (fn, rebuild) => { fn(d); save(); if (activeChord === i && rebuild) { chordDeactivate(); chordActivate(i); } renderRow(); };
    const nameIn = el('input'); nameIn.value = d.name; nameIn.maxLength = 18; nameIn.onchange = () => upd(x => x.name = nameIn.value.trim() || 'Chords');
    const degs = el('div', 'px-chips');
    const drawDegs = () => { degs.replaceChildren(el('span', 'px-label', 'Progression (scale degrees)'), ...d.seq.degrees.map((g, j) => button(ROMAN[g - 1] + ' ✕', () => { if (d.seq.degrees.length > 1) { d.seq.degrees.splice(j, 1); upd(() => {}); drawDegs(); } }, 'chip')));
      const add = el('select'); add.append(new Option('＋ add chord', ''), ...ROMAN.map((r, k) => new Option(r, k + 1)));
      add.onchange = () => { if (add.value && d.seq.degrees.length < 16) { d.seq.degrees.push(+add.value); upd(() => {}); drawDegs(); } }; degs.append(add); };
    drawDegs();
    const lab = (t, n) => { const l = el('label', 'px-choice'); l.append(el('span', 'px-label', t), n); return l; };
    box.append(lab('Button name', nameIn), button(activeChord === i ? '■ Turn off on Play' : '▶ Use on Play', () => { chordActivate(i); renderLab(); }, 'primary'),
      choice('Chord type', [['triad', 'Triads'], ['seventh', '7ths'], ['ninth', '9ths'], ['add9', 'add9'], ['sus2', 'sus2'], ['sus4', 'sus4'], ['power', 'Power (root + 5th)']], d.type, v => upd(x => x.type = v)),
      choice('Sound', Object.entries(CHORD_SOUNDS).map(([k, v]) => [k, v[0]]), d.sound, v => upd(x => x.sound = v, true)),
      choice('Octave', [[2, '2 · low'], [3, '3 · middle'], [4, '4 · high'], [5, '5 · bright']], d.octave, v => upd(x => x.octave = +v)),
      toggle('Smooth voice leading (each chord moves as little as possible)', d.smooth, v => upd(x => x.smooth = v)),
      choice('Which pads play chords', [['top', 'Top rows: chords · bottom row: bass'], ['all', 'Every pad']], d.zone, v => upd(x => x.zone = v)),
      toggle('Every chord pad also plays its bass note', d.withBass, v => upd(x => x.withBass = v)),
      choice('Style', [['hold', 'Hold'], ['strum', 'Strum'], ['stab', 'Stab'], ['pulse', 'Pulse'], ['arp', 'Arpeggiator']], d.style, v => upd(x => x.style = v)),
      choice('Pulse / arpeggio rate', DIVS.map(([t, v]) => [v, t]), d.rate, v => upd(x => x.rate = +v)),
      choice('Arpeggio pattern', [['up', 'Up'], ['down', 'Down'], ['updown', 'Up-down'], ['random', 'Random']], d.arp, v => upd(x => x.arp = v)),
      choice('Arpeggio octaves', [[1, '1'], [2, '2'], [3, '3']], d.arpOct, v => upd(x => x.arpOct = +v)),
      slider('Gate (note length)', .1, 1, .01, d.gate, v => upd(x => x.gate = v)), slider('Strum speed (ms between strings)', 5, 120, 1, d.strumMs, v => upd(x => x.strumMs = v), v => Math.round(v)),
      el('h4', '', 'Sequence'),
      toggle('Play a progression by itself when the button is on', d.seq.on, v => upd(x => x.seq.on = v, true)), degs,
      choice('Each chord lasts', [[1, '1 beat'], [2, '2 beats'], [4, '1 bar (4 beats)'], [8, '2 bars']], d.seq.beats, v => upd(x => x.seq.beats = +v)),
      el('h4', '', 'Level'), slider('Volume', 0, 1, .01, d.level, v => upd(x => x.level = v, true)), slider('Space (reverb)', 0, 1, .01, d.space, v => { d.space = v; save(); if (activeChord === i) core?.chordVerb.set('mix', v); }),
      button('Delete chord preset ' + (i + 1), () => { if (!confirm('Delete "' + d.name + '"?')) return; if (activeChord === i) chordDeactivate(); chords[i] = null; save(); renderLab(); renderRow(); }, 'danger'));
    return box;
  }
  function beatEditor() {
    const box = el('div', 'px-editor');
    const upd = (fn, refit) => { fn(); if (refit) fitPattern(); save(); renderRow(); };
    const grid = el('div', 'px-grid');
    const drawGrid = () => {
      const n = stepsPerBar(), spb = stepsPerBeat(); grid.style.setProperty('--px-steps', n); grid.replaceChildren();
      for (const r of ['hat', 'snare', 'kick']) {
        grid.append(el('span', 'px-label', r === 'hat' ? 'Hat' : r === 'snare' ? 'Snare' : 'Kick'));
        beats[r].forEach((v, s) => { const c = button('', () => { beats[r][s] = beats[r][s] ? 0 : 1; save(); drawGrid(); }, 'px-cell' + (v ? ' on' : '') + (s % spb === 0 ? ' beat' : '')); c.setAttribute('aria-label', r + ' step ' + (s + 1)); c.setAttribute('aria-pressed', String(!!v)); grid.append(c); });
      }
    };
    drawGrid();
    box.append(el('p', 'px-hint', 'The metronome and the beat follow the song tempo (BPM in Takes). When a loop or recording is running they restart on every pass, so they stay lined up with A.'),
      choice('Pattern', Object.keys(BEAT_PRESETS).map(n => [n, n]), beats.name, v => { Object.assign(beats, clone(BEAT_PRESETS[v]), { name: v }); fitPattern(); save(); renderLab(); renderRow(); }),
      grid,
      choice('Steps', [[8, 'Eighth notes'], [16, 'Sixteenth notes']], beats.res, v => upd(() => { const old = clone(beats), spbOld = old.res === 16 ? 4 : 2; beats.res = +v; const spbNew = +v === 16 ? 4 : 2; for (const r of ['kick', 'snare', 'hat']) beats[r] = Array.from({ length: beats.meter * spbNew }, (_, i) => (i * spbOld) % spbNew === 0 ? old[r][(i * spbOld) / spbNew] || 0 : 0); drawGrid(); }, false)),
      choice('Beats per bar', [[3, '3'], [4, '4'], [6, '6']], beats.meter, v => upd(() => { beats.meter = +v; }, true) || drawGrid()),
      slider('Swing', 0, .6, .01, beats.swing, v => upd(() => beats.swing = v)), slider('Beat volume', 0, 1, .01, beats.level, v => upd(() => beats.level = v)), slider('Click volume', 0, 1, .01, beats.click, v => upd(() => beats.click = v)),
      (() => { const r = el('div', 'px-line'); r.append(button(beatRun.beat ? '■ Stop beat' : '▶ Play beat', () => beatsToggle('beat').then(renderLab), 'primary'), button(beatRun.click ? '■ Stop click' : '♩ Click', () => beatsToggle('click').then(renderLab))); return r; })());
    return box;
  }
  const labBox = el('div', 'px-lab');
  // Hear a take while editing: its notes play through the voice you are changing.
  function livePanel() {
    const bar = el('div', 'px-live'), rec = takes?.(), list = rec?.takeList?.() || [];
    const pick = el('select'); pick.setAttribute('aria-label', 'Take to loop while you edit');
    if (!list.length) pick.append(new Option('No takes yet: record one in Play', ''));
    for (const t of list) pick.append(new Option(t.name, t.id));
    bar.append(el('span', 'px-label', 'Edit while a take plays'), pick,
      button('▶ Loop it', async () => { try { await rec.playLiveTake(pick.value); } catch (e) { api.status?.(e.message); } }, 'primary'),
      button('■ Stop', () => rec?.stopTransport?.()));
    bar.title = 'The take loops with the guitar, and its notes play through the voice you are editing, so every change is heard right away.';
    return bar;
  }
  window.addEventListener('phase-tab', e => { if (e.detail === 'lab') renderLab(); });
  function renderLab() {
    const open = [...labBox.querySelectorAll('details.px-fold')].find(x => x.open)?.dataset.px;
    const nd = drones.filter(Boolean).length, nc = chords.filter(Boolean).length;
    labBox.replaceChildren(livePanel(),
      fold('drones', 'Drones', nd + ' of 3 made · they appear as ∿ buttons on Play', droneEditor),
      fold('chords', 'Chords', nc + ' of 4 made · they appear as ♯ buttons on Play', chordEditor),
      fold('beats', 'Beats & metronome', beats.name + ' · ▦ and ♩ buttons on Play', beatEditor));
    if (open) { const d = labBox.querySelector('details[data-px="' + open + '"]'); if (d) d.open = true; }
  }
  labHost.append(labBox); renderLab();
  startClock();

  return {
    chordActive: () => activeChord >= 0 && !chords[activeChord]?.seq?.on,
    chordZone: fromBottom => { const d = chords[activeChord]; return !!d && (d.zone === 'all' || fromBottom > 0); },
    chordWithBass: () => !!chords[activeChord]?.withBass,
    chordDown, chordUp, chordHeld: id => chordHeld.has(id),
    output: async () => (await sound()).out,
    // True when drones, chords or the beat could have been heard since time t0 (AudioContext seconds).
    sounding: t0 => !!core && (live.some(Boolean) || beatRun.beat || activeChord >= 0 || lastTouch >= t0 - .05),
    stopAll() { live.forEach((_, i) => droneOff(i)); chordDeactivate(); beatRun.click = beatRun.beat = false; renderRow(); },
    refresh() { renderRow(); renderSlots(); renderLab(); }
  };
}
