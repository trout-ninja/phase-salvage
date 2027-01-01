// Phase Salvage · The synth's knobs for any sound, wherever it lives: a sound stacked in a drone, or the voice of a drone's arp.
import { CONTROLS } from './synth-screen.js';
import { WAVE_LIST } from './waves.js';
import { PULSES, HOPS, VOWELS } from './engine.js';
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), copy = x => JSON.parse(JSON.stringify(x));
const FIRST = ['cutoff', 'resonance', 'attack', 'release', 'dirt', 'wobble', 'thick', 'sustain'];
const words = o => Object.entries(o).map(([k, v]) => [k, v[0]]), BEATS = [[8, '8 beats'], [4, '4 beats'], [2, '2 beats'], [1, '1 beat'], [.5, '½ beat'], [1 / 3, 'Triplet'], [.25, '¼ beat'], [.125, '⅛ beat']];
const REST = [
  ['Tone', ['envAmount', 'filterDecay', 'subMix', 'noise', 'track'], [['Filter type', 'filterType', [['lowpass', 'Keep lows'], ['bandpass', 'Keep middle'], ['highpass', 'Keep highs']], 'lowpass'], ['Filter slope', 'slope', [[12, 'Gentle'], [24, 'Steep']], 12]]],
  ['Movement', ['decay', 'vibrato', 'vibratoRate', 'pulse', 'pulseCut', 'morph', 'morphTime', 'talk', 'talkTime', 'pwm', 'pwmRate', 'pw'], [['Wobble speed', 'wobbleSync', BEATS, 1], ['Vibrato lock', 'vibratoSync', [[0, 'Its own speed'], ...BEATS.slice(3)], 0], ['Rhythm', 'pulseShape', words(PULSES), 'chop'], ['Rhythm step', 'pulseStep', BEATS.slice(3), .25], ['Pitch jumps', 'hop', words(HOPS), 'none'], ['Turns into', 'waveB', WAVE_LIST, 'square'], ['Morph speed', 'morphSync', [[0, 'Once a note'], [1, '1 beat'], [2, '2 beats'], [4, '4 beats'], [8, '8 beats']], 0], ['Says first', 'vowelA', words(VOWELS), 'ah'], ['Then says', 'vowelB', words(VOWELS), 'oo'], ['Talk speed', 'talkSync', [[0, 'Once a note'], [.25, '¼ beat'], [.5, '½ beat'], [1, '1 beat'], [2, '2 beats']], 0]]],
  ['Bite, drops and place', ['snarl', 'fm', 'fmRatio', 'fmHold', 'pitchEnv', 'pitchTime', 'pan', 'altPan'], []]
];
const open = {};
// get(): the sound as it is. put(p): the changed one, many times a second while a finger moves. done(): the finger is up. id: remembers what you had open.
// names: other words for some knobs, where the page already has one with that name.
export function synthKnobs({ get, put, done, id, names = {}, tell = '' }) {
  const box = el('div', 'sk'), layers = p => p.layers[1]?.enabled !== false && p.layers[1] ? p.layers : [p.layers[0]];
  const slider = k => { const c = CONTROLS[k][1], name = names[k] || CONTROLS[k][0], l = el('label'), top = el('span'), r = el('input'), out = el('output'); let from = null; r.type = 'range'; r.min = 0; r.max = 1; r.step = .005; r.value = c.at(get().layers[0]); out.textContent = c.fmt(get().layers[0]); r.setAttribute('aria-label', name); top.append(el('b', '', name), out); l.append(top, r);
    r.oninput = () => { from ||= copy(get()); const p = copy(from), was = c.at(p.layers[0]); layers(p).forEach((y, i) => c.put(y, i ? clamp(c.at(y) + +r.value - was, 0, 1) : +r.value)); put(p); out.textContent = c.fmt(p.layers[0]); }; r.onchange = () => { from = null; done(); }; return l; };
  const menu = ([label, k, list, d]) => { const w = el('label', 'sy-pick'), s = el('select'), now = get().layers[0][k] ?? d, same = v => typeof v === 'number' ? Math.abs(v - now) < .002 : String(v) === String(now); w.append(el('small', '', label), s); s.setAttribute('aria-label', label); list.forEach(([v, t], i) => s.add(new Option(t, i, false, same(v)))); if (!list.some(([v]) => same(v))) s.prepend(new Option('Its own', '', true, true)); s.onchange = () => { if (s.value === '') return; const p = copy(get()); layers(p).forEach(y => { y[k] = list[+s.value][0]; }); put(p); done(); }; return w; };
  const grid = (keys, menus) => { const g = el('div', 'sy-sliders'), m = el('div', 'sy-picks'); g.append(...keys.map(slider)); m.append(...menus.map(menu)); return [g, ...(menus.length ? [m] : [])]; };
  if (tell) box.append(el('p', 'px-hint', tell)); box.append(...grid(FIRST, [['Wave', 'waveform', WAVE_LIST, 'sine']])); const n = REST.reduce((s, x) => s + x[1].length + x[2].length, 0), more = el('details', 'sy-group'); more.append(el('summary', '', 'More of its knobs · ' + n)); more.open = !!open[id]; const fill = () => { if (more.childElementCount < 2) for (const [t, k, m] of REST) more.append(el('h4', '', t), ...grid(k, m)); }; if (more.open) fill(); more.ontoggle = () => { if (!more.isConnected) return; open[id] = more.open; if (more.open) fill(); }; box.append(more); return box;
}
