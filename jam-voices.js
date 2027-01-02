// Every voice is the same plain record, whether a drone or the melody plays it. This file says what can be changed on one, and turns it into what the two sound engines want.
import { DRONES, VOICES } from './jam-sounds.js';
import { DRONE_WAVES } from './jam-drone.js';
import { WAVES } from './jam-waves.js';
import { isTexture, isString } from './jam-textures.js';
import { CHORDS, BEATS, clamp } from './jam-music.js';
const clone = v => JSON.parse(JSON.stringify(v)), pct = v => Math.round(v * 100) + '%', secs = v => v < .1 ? Math.round(v * 1000) + ' ms' : v.toFixed(v < 1 ? 2 : 1) + ' s', hz = v => v < 1000 ? Math.round(v) + ' Hz' : (v / 1000).toFixed(1) + ' kHz';
const line = (a = 0, b = 1) => [v => (v - a) / (b - a), p => a + p * (b - a)], log = (a, b) => [v => Math.log(Math.max(a, v) / a) / Math.log(b / a), p => a * (b / a) ** p], bend = b => [v => Math.cbrt(v / b), p => b * p ** 3];
// [key, name, [value → 0..1, 0..1 → value], how to write it]. Adjust: what you reach for while you play.
export const SHARED = [
  ['vol', 'Volume', line(), pct], ['bright', 'Brightness', log(80, 14000), hz], ['res', 'Resonance', line(.4, 12), v => v.toFixed(1)], ['grit', 'Grit', line(), pct], ['sub', 'Sub', line(), pct],
  ['width', 'Width', line(), pct], ['echo', 'Echo', line(), pct], ['verb', 'Reverb', line(), pct], ['rise', 'Fade in', bend(8), secs], ['fall', 'Fade out', bend(10), secs]];
export const OWN = { drone: [['wander', 'Wander', line(), pct]], voice: [['glide', 'Glide', bend(1.5), secs]] };
export const PICKS = { drone: [['chord', 'Chord', Object.entries(CHORDS).map(([k, c]) => [k, c[0]])], ['beat', 'Beat', BEATS]], voice: [] };
// Build: what the sound is made of. The first part is the same for every voice, too.
export const MOVES = [['none', 'None'], ['filter', 'Brightness'], ['vibrato', 'Pitch'], ['tremolo', 'Volume']], UPS = [[-24, '2 octaves down'], [-12, 'Octave down'], [-5, '4th down'], [0, 'Same note'], [3, 'Minor 3rd up'], [4, 'Major 3rd up'], [5, '4th up'], [7, '5th up'], [12, 'Octave up'], [19, 'Octave + 5th'], [24, '2 octaves up']];
export const MAKE = { blend: ['blend', '2nd wave level', line(), pct], speed: ['speed', 'Movement speed', log(.03, 12), v => v < 1 ? 'every ' + (1 / v).toFixed(1) + ' s' : v.toFixed(1) + ' a second'], depth: ['depth', 'Movement depth', line(), pct] };
export const MAKE_OWN = {
  drone: [['air', 'Air', line(), pct], ['beating', 'Beating', bend(5), v => v.toFixed(2) + ' Hz'], ['room', 'Room size', line(.5, 9), v => v.toFixed(1) + ' s'], ['gate', 'Beat length', line(.03, 1), pct]],
  voice: [['pick', 'Pick noise', line(), pct], ['bell', 'Bell', bend(6), v => v.toFixed(2)], ['decay', 'Dies away in', bend(6), secs], ['hold', 'Then holds at', line(), pct], ['sweep', 'Filter sweep', line(0, 5), v => v.toFixed(1) + ' oct'], ['sweepT', 'Sweep time', bend(3), secs]] };
export const STACK = [[1, 'One'], [2, 'Two'], [3, 'Three']];

/* ---- waves ---- */
// The drone engine had its own word for a plain vowel. Everywhere else “choir” is the crowd of voices.
DRONE_WAVES.vowel = DRONE_WAVES.choir; delete DRONE_WAVES.choir; for (const k of ['ah', 'pulse25', 'pulse12', 'fifths', 'digital', 'sync', 'sync5']) DRONE_WAVES[k] = [WAVES[k].name, WAVES[k].h];
DRONE_WAVES.square = ['Square'];
const LOOPS = Object.keys(WAVES).filter(k => WAVES[k].tex && !isString(k)), extra = { pulse: { name: 'Pulse', h: Array.from({ length: 48 }, (_, i) => Math.sin((i + 1) * Math.PI * .3) / (i + 1)) }, vowel: { name: 'Vowel', h: DRONE_WAVES.vowel[1] } };
export const waveName = k => (WAVES[k] || extra[k])?.name || 'None';
export const wavesFor = kind => kind === 'voice' ? Object.keys(WAVES) : [...Object.keys(WAVES).filter(k => !WAVES[k].tex), 'pulse', 'vowel', ...LOOPS];
// One trip around the wave, for drawing it.
export function shape(k, n = 48) { const w = WAVES[k] || extra[k], out = []; for (let i = 0; i <= n; i++) { const x = i / n; if (w.h) { let y = 0; w.h.slice(0, 24).forEach((a, j) => { y += a * Math.sin(2 * Math.PI * (j + 1) * x); }); out.push(y); } else out.push(k === 'sine' ? Math.sin(2 * Math.PI * x) : k === 'square' ? (x < .5 ? 1 : -1) : k === 'triangle' ? 1 - 4 * Math.abs((x + .25) % 1 - .5) : 1 - 2 * x); } const top = Math.max(...out.map(Math.abs)) || 1; return out.map(y => y / top); }

/* ---- what a built-in sound is made of ---- */
export const builtIn = kind => (kind === 'drone' ? DRONES : VOICES).slice(1);
const droneBase = new Map(DRONES.map(d => [d.name, d])), voiceBase = new Map(VOICES.map(v => [v.name, v.patch]));
const on = p => p.layers.filter(l => l.enabled !== false), pedals = p => [...p.pedals, ...on(p).flatMap(l => l.pedals || [])], find = (p, t) => pedals(p).find(x => x.type === t && x.enabled !== false);
// A built-in sound as a voice, with every control standing where the sound was made.
export function fresh(kind, name) {
  if (kind === 'drone') {
    const d = droneBase.get(name) || DRONES[1]; return { name: d.name, from: d.name, vol: d.level, bright: d.cutoff, res: d.q, grit: d.grit, sub: d.sub, width: d.width, echo: d.echo, verb: d.space, rise: d.swell, fall: d.release, wander: d.wander, chord: d.voicing, beat: d.pulse.on ? d.pulse.div : 0,
      wave: d.wave === 'choir' ? 'vowel' : d.wave, wave2: '', up2: 12, blend: .6, move: d.osc.depth > 0 ? d.osc.type : 'none', speed: d.osc.rate, depth: d.osc.type !== 'none' && d.osc.depth > 0 ? d.osc.depth : .4, air: d.air, stack: d.unison, beating: d.voicing === 'root' ? 0 : d.beat, room: d.size, gate: d.pulse.gate };
  }
  const n = voiceBase.has(name) ? name : VOICES[1].name, p = voiceBase.get(n), [l, m] = on(p), trem = find(p, 'tremolo');
  return { name: n, from: n, vol: .7, bright: clamp(l.cutoff, 80, 14000), res: l.resonance, grit: l.dirt || 0, sub: l.subMix || 0, width: l.spread || 0, echo: find(p, 'delay')?.mix || 0, verb: find(p, 'reverb')?.mix || 0, rise: l.attack, fall: l.release, glide: l.glideMode && l.glideMode !== 'off' ? l.glide : 0,
    wave: l.waveform, wave2: m?.waveform || '', up2: m ? m.offset - l.offset : 12, blend: m ? Math.min(1, m.level / l.level) : .6, move: trem ? 'tremolo' : l.wobble > 0 ? 'filter' : l.vibrato > 0 ? 'vibrato' : 'none', speed: trem ? trem.rate : l.wobble > 0 ? l.wobbleRate || 2 : l.vibrato > 0 ? l.vibratoRate : 4, depth: trem ? trem.depth : l.wobble > 0 ? l.wobble / 4 : l.vibrato > 0 ? l.vibrato / 60 : .3,
    pick: l.noise || 0, bell: l.fm || 0, decay: l.decay, hold: l.sustain, sweep: l.envAmount || 0, sweepT: l.filterDecay || .15 };
}
export const homeOct = (kind, name) => kind === 'drone' ? droneBase.get(name)?.octave ?? 2 : 4;
// Has anything been moved since this sound was picked or saved?
// Controls that do nothing until something else is on.
export const idle = (v, k) => (['speed', 'depth'].includes(k) && v.move === 'none') || (['up2', 'blend'].includes(k) && !v.wave2) || (k === 'gate' && !v.beat) || (k === 'room' && !(v.verb > 0)) || (k === 'sweepT' && !(v.sweep > 0));
export const same = (a, b) => !!a && !!b && Object.keys(fresh(a.chord == null ? 'voice' : 'drone', a.from)).every(k => k === 'name' || a[k] === b[k]);

/* ---- for the engines ---- */
// own: how much of the drone's first wave comes from the engine itself. A crowd or a cloud is not one wave, so that plays as a layer instead.
export function toDrone(v) {
  const d = droneBase.get(v.from) || DRONES[1], tex = isTexture(v.wave), layers = [...(tex ? [{ wave: v.wave, up: 0, level: 1 }] : []), ...(v.wave2 && v.blend > 0 ? [{ wave: v.wave2, up: v.up2, level: v.blend }] : []),
    // A chord beats against itself. One note needs a second copy, a hair off.
    ...(v.chord === 'root' && v.beating > 0 ? [{ wave: v.wave, up: 0, level: .8, off: v.beating }] : [])];
  return { ...d, wave: tex ? 'sine' : v.wave, own: tex ? 0 : 1, unison: v.stack, beat: v.beating, air: v.air, size: v.room, osc: { type: v.move, rate: v.speed, depth: v.move === 'none' ? 0 : v.depth }, level: v.vol, cutoff: v.bright, q: v.res, grit: v.grit, sub: v.sub, width: v.width, echo: v.echo, space: v.verb, swell: v.rise, release: v.fall, wander: v.wander, arp: null, layers };
}
export const pulseOf = v => ({ ...(droneBase.get(v.from) || DRONES[1]).pulse, gate: v.gate });
export function toPatch(v, bpm) {
  const p = clone(voiceBase.get(v.from) || VOICES[1].patch), was = fresh('voice', v.from), first = on(p)[0], moved = (...l) => l.some(k => v[k] !== was[k]);
  p.name = v.from; p.bpm = bpm; p.volume = clamp(p.volume * (v.vol / .7) ** 2, 0, 1.5);
  if (moved('wave')) first.waveform = v.wave;
  if (moved('wave2', 'up2', 'blend')) { const old = on(p)[1]; p.layers[1] = v.wave2 ? { ...clone(old || first), pedals: old?.pedals || [], waveform: v.wave2, offset: first.offset + v.up2, level: first.level * v.blend, enabled: true } : { enabled: false }; }
  for (const l of on(p)) {
    if (moved('bright')) l.cutoff = clamp(l.cutoff * v.bright / was.bright, 60, 16000);
    if (moved('res')) l.resonance = v.res; if (moved('grit')) l.dirt = v.grit; if (moved('sub') && l === first) l.subMix = v.sub;
    if (moved('width')) { l.spread = v.width; l.unison = v.width > 0 ? Math.max(2, l.unison || 1) : 1; l.detune = Math.max(l.detune || 0, 4 + 10 * v.width); }
    if (moved('rise')) l.attack = Math.max(.001, v.rise); if (moved('fall')) l.release = Math.max(.01, v.fall);
    if (moved('glide')) { l.glide = v.glide; l.glideMode = v.glide > .004 ? 'always' : 'off'; if (v.glide > .004) l.mono = true; }
    if (moved('decay')) l.decay = Math.max(.01, v.decay); if (moved('hold')) l.sustain = v.hold; if (moved('bell')) l.fm = v.bell; if (moved('pick') && l === first) l.noise = v.pick; if (moved('sweep')) l.envAmount = v.sweep; if (moved('sweepT')) l.filterDecay = Math.max(.01, v.sweepT);
    if (moved('move', 'speed', 'depth')) { l.wobble = v.move === 'filter' ? v.depth * 4 : 0; l.wobbleRate = v.speed; l.wobbleSync = 0; l.vibrato = v.move === 'vibrato' ? v.depth * 60 : 0; l.vibratoRate = v.speed; l.pedals = (l.pedals || []).filter(x => x.type !== 'tremolo'); }
  }
  if (moved('move', 'speed', 'depth')) { p.pedals = p.pedals.filter(x => x.type !== 'tremolo'); if (v.move === 'tremolo') p.pedals.unshift({ type: 'tremolo', id: 'jam-trem', enabled: true, rate: Math.max(.1, v.speed), depth: v.depth, shape: 0, sync: 0 }); }
  // Echo and reverb use the one the sound came with, or get one.
  const wet = (k, type, made) => { if (!moved(k)) return; const x = find(p, type); if (x) x.mix = v[k]; else if (v[k] > 0) p.pedals.push({ type, id: 'jam-' + type, enabled: true, ...made, mix: v[k] }); };
  wet('echo', 'delay', { time: .3, sync: .75, feedback: .38, mode: 0 }); wet('verb', 'reverb', { room: 1, decay: 2.2, predelay: .019 });
  return p;
}
// A new sound out of nowhere, kept inside what usually works.
export function surprise(kind, had) {
  const r = (a = 1, b = 0) => b + Math.random() * (a - b), one = l => l[Math.random() * l.length | 0], maybe = p => Math.random() < p, lg = (a, b) => a * (b / a) ** Math.random(), v = fresh(kind, 'Blank'), w = wavesFor(kind);
  Object.assign(v, { name: kind === 'drone' ? 'New drone' : 'New sound', wave: one(w), wave2: maybe(.65) ? one(w) : '', up2: one([-12, 0, 7, 12, 12, 19]), blend: r(.8, .25), bright: lg(500, 7000), res: maybe(.3) ? r(6, 2) : r(1.6, .6), grit: maybe(.35) ? r(.5) : 0, sub: maybe(.5) ? r(.6) : 0, width: r(.9), echo: maybe(.4) ? r(.4, .1) : 0, verb: r(.55), move: one(['none', 'filter', 'filter', 'vibrato', 'tremolo']), vol: .6 });
  v.depth = v.move === 'vibrato' ? r(.3, .08) : r(.6, .2); v.speed = v.move === 'vibrato' ? r(6, 3.5) : kind === 'drone' ? lg(.05, 3) : lg(.5, 7);
  if (kind === 'drone') Object.assign(v, { rise: lg(.05, 3), fall: lg(.4, 4), wander: r(.6), chord: had?.chord || 'root', beat: had?.beat || 0, air: maybe(.3) ? r(.4) : 0, stack: one([1, 2, 2, 3]), beating: r(1), room: r(8, 2) });
  else { const plucked = maybe(.5); Object.assign(v, { vol: .7, rise: plucked ? .003 : lg(.01, .3), fall: lg(.08, 1.2), decay: plucked ? lg(.2, 2.5) : .4, hold: plucked ? 0 : r(1, .6), bell: maybe(.35) ? r(2.5, .3) : 0, sweep: maybe(.45) ? r(3, .5) : 0, sweepT: lg(.06, .8), glide: !plucked && maybe(.3) ? lg(.04, .2) : 0 }); }
  return v;
}
