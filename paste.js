// Phase Salvage · Paste a sound: settings written as text become a sound you can play. Only settings the synth knows get in, and only within reach.
import { makeFactoryPatch, presets } from './engine.js';
import { WAVE_LIST } from './waves.js';
const RANGE = { level: [0, .9], attack: [.001, 6], decay: [.02, 12], sustain: [0, 1], release: [.02, 8], cutoff: [60, 14000], resonance: [.4, 14], envAmount: [0, 5], filterDecay: [.01, 6], glide: [0, 2], unison: [1, 7], detune: [0, 60], spread: [0, 1], pan: [-1, 1], offset: [-24, 24], subMix: [0, 1], subOctave: [-2, -1], noise: [0, 1], fm: [0, 6], fmRatio: [.25, 14], fmHold: [0, 1], vibrato: [0, 80], vibratoRate: [.1, 12], pitchEnv: [-48, 48], pitchTime: [.005, 4], wobble: [0, 5], wobbleSync: [0, 8], wobbleRate: [.05, 20], dirt: [0, 1], snarl: [0, 1], pwm: [0, 1], pwmRate: [.05, 12], pw: [.05, .95], morph: [0, 1], morphTime: [.01, 8], slope: [12, 24], trim: [.05, 3] };
const waves = new Set(WAVE_LIST.map(w => w[0])), PICK = { waveform: waves, waveB: waves, subWaveform: new Set(['sine', 'triangle', 'square', 'sawtooth']), glideMode: new Set(['off', 'legato', 'always']) }, FLAG = ['mono', 'legato'];
// Every {…} in the text, whatever is written around it.
function blocks(text) {
  const out = []; let deep = 0, from = 0, quote = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (deep && c === '"' && text[i - 1] !== '\\') quote = !quote; if (quote) continue; if (c === '{') { if (!deep++) from = i; } else if (c === '}' && deep && !--deep) { try { out.push(JSON.parse(text.slice(from, i + 1))); } catch { /* not settings */ } } } return out;
}
export function readSounds(text, bpm) {
  const out = []; for (const b of blocks(String(text).slice(0, 60000).replace(/[“”„″]/g, '"').replace(/\u00a0/g, ' '))) {
    if (b.phase !== 1 || typeof b.name !== 'string' || !presets.some(p => p.name === b.from) || !b.change || typeof b.change !== 'object') continue;
    const p = makeFactoryPatch(b.from, bpm), l = p.layers[0]; for (const [k, v] of Object.entries(b.change)) { if (Object.hasOwn(RANGE, k) && Number.isFinite(v)) l[k] = Math.min(RANGE[k][1], Math.max(RANGE[k][0], v)); else if (Object.hasOwn(PICK, k) && PICK[k].has(v)) l[k] = v; else if (FLAG.includes(k) && typeof v === 'boolean') l[k] = v; }
    p.name = b.name.trim().slice(0, 40) || 'Pasted sound'; if (presets.some(x => x.name === p.name)) p.name += ' (pasted)'; l.name = p.name; delete p.voiceOrigin; out.push(p); if (out.length === 12) break;
  } return out;
}
export function setupPaste({ api, extras, status }) {
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, box = el('dialog', 'approve-dialog paste-box'), area = el('textarea'), told = el('p', 'lib-note'), line = el('div', 'px-line'), go = el('button', 'tape-yes', '▶ Use it'), out = el('button', '', 'Close');
  box.setAttribute('aria-label', 'Paste a sound'); area.rows = 5; area.placeholder = 'Hold your finger here and choose Paste'; area.setAttribute('aria-label', 'Sound settings'); told.setAttribute('role', 'status'); go.type = out.type = 'button'; line.append(go, out); box.append(el('h2', '', 'Paste a sound'), area, told, line); document.body.append(box); out.onclick = () => box.close();
  let shut = null; function use(text) {
    const list = readSounds(text, api.songTempo?.() || 100); if (!list.length) return false; const before = api.getPatch(); api.newStep?.(); api.setPatch(list[0]);
    const kept = list.map((p, i) => { const { bpm: _b, ...x } = JSON.parse(JSON.stringify(p)); return api.palette?.add('synth', { name: p.name, why: 'You pasted it.', quiet: true, ...(i ? { x, fresh: true } : {}) }); }).every(Boolean); box.close(); shut?.(); extras().paint.play('synth');
    extras().nudge('“' + list[0].name + '” is on your synth.' + (!kept ? ' Your palette is full, so not all of them fit.' : list.length > 1 ? ' The other ' + (list.length - 1) + (list.length > 2 ? ' are' : ' is') + ' in your palette.' : ''), [...(list.length > 1 ? [['🎨 Try them', () => api.palette.toggle()]] : []), ['↶ Go back', () => { api.newStep?.(); api.setPatch(before); }]], 20000); return true;
  }
  go.onclick = () => { if (!use(area.value)) told.textContent = area.value.trim() ? 'There are no sound settings in that text. Copy the whole block, from { to }.' : 'Nothing is pasted yet.'; };
  return async (close) => { shut = close; let text = ''; try { text = await navigator.clipboard.readText(); } catch { /* it asks you to paste by hand */ } if (text && use(text)) return; area.value = ''; told.textContent = ''; if (!box.open) box.showModal(); };
}
