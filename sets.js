// Phase Salvage · three full sets for a song: one arp and the drones under it, fitted to each other and to what is playing.
import { dronePartials, patchPartials, makeContext, score, choose, dronePace, droneMoves, arpPace, nameFor, rollSynth } from './ear.js';
const pc = m => ((m % 12) + 12) % 12, copy = v => JSON.parse(JSON.stringify(v)), uniq = l => [...new Set(l)];
const MOODS = [
  { name: .15, title: 'Slow and open', tense: .1, speed: .32, arp: a => a >= .3, still: true },
  { name: .45, title: 'Steady and warm', tense: .35, speed: .72, arp: a => a >= .16 && a <= .6 },
  { name: .9, title: 'Dark and driving', tense: .6, speed: .95, arp: a => a <= .34, pulse: true }
];
const DRUMMY = /kick|drum|snare|hat|808/i;
// A synth made for this arp and this song: a hundred tries, scored against everything else that sounds.
async function voiceFor(h, feel, mood, context, taken) {
  const key = h.key(), beat = 60 / h.bpm(), step = feel.div * beat, notes = h.chord(48 + key.root, feel.chord), presets = h.presets('synth').filter(p => !DRUMMY.test(p.name) && !taken.has(p.layers[0].waveform)), list = [];
  for (let i = 0; i < 110; i++) {
    const p = rollSynth(Math.random, { presets, now: null, want: { tense: mood.tense, speed: Math.max(.5, mood.speed), wild: .42 }, locks: [], pedal: h.pedal }), from = p.name;
    for (const l of p.layers) { l.mono = false; l.glide = Math.min(l.glide || 0, .02); l.pulse = l.pulseCut = l.wobble = 0; l.hop = 'none'; l.unison = Math.min(l.unison || 1, 3); l.pitchEnv = Math.max(-2, Math.min(2, l.pitchEnv || 0)); l.attack = +Math.min(l.attack || .003, step * .25).toFixed(3); l.release = +Math.max(.06, Math.min(l.release || .1, step * 2.5)).toFixed(3); l.noise = Math.min(l.noise || 0, .12); }
    p.pedals = []; const partials = patchPartials(p, notes), top = p.layers[0]; if (!partials.length) continue; list.push({ x: p, from, partials, pcs: uniq(notes.map(pc)), pace: Math.min(1, .5 + (1 - top.sustain) * .5), far: .5, tags: ['w:' + top.waveform, top.cutoff > 2500 ? 'bright' : top.cutoff > 800 ? 'mid' : 'dark'] }); if (i % 25 === 24) await new Promise(r => setTimeout(r, 0));
  }
  const got = choose(score(list, context(), { tense: mood.tense, speed: .85, wild: .5 }, h.taste()), 3)[Math.floor(Math.random() * 2)]; taken.add(got.x.layers[0].waveform); await h.level('synth', got.x); return got;
}
const called = (mood, sets) => { let n = ''; for (let i = 0; i < 12; i++) { n = nameFor(Math.random, { tension: mood.name > .8 ? .8 : mood.tense, pace: mood.name }); if (!sets.some(s => s.name === n)) break; } return n; };
// Three synths to arp over the drones you already have.
export async function makeArps(h, used, parts) {
  const key = h.key(), beat = 60 / h.bpm(), sets = [], waves = new Set(), feels = h.presets('arp').filter(a => !DRUMMY.test(String(a.voice)) && a.div * beat >= .1), context = () => makeContext({ key: key.root, scale: key.scale, bpm: h.bpm(), song: h.song(), played: h.played(), parts });
  for (const mood of MOODS) {
    let list = feels.filter(a => mood.arp(a.div) && !used.includes(a.name) && !sets.some(s => s.feel === a.name)); if (!list.length) list = feels.filter(a => !sets.some(s => s.feel === a.name)); const feel = copy(list[Math.floor(Math.random() * list.length)]), v = await voiceFor(h, feel, mood, context, waves), name = called(mood, sets);
    v.x.name = name; const arp = await h.level('arp', { ...feel, name, voice: 'copy', copy: v.x }); sets.push({ name, feel: feel.name, arp, why: mood.title + ' · a new synth, started from ' + v.from + ' · ' + h.rateName(arp.div) });
  }
  return sets;
}
// used: names from earlier rounds, so asking again brings new ones. many: how many drones go under the arp.
export async function makeSets(h, used, many = 3) {
  const key = h.key(), root = 36 + key.root, song = h.song(), bpm = h.bpm(), sets = [], waves = new Set(), pause = () => new Promise(r => setTimeout(r, 0));
  const beat = 60 / bpm, arps = h.arps().filter(a => a.voice !== 'synth' && !DRUMMY.test(String(a.voice))).map(a => { const x = copy(a); while (x.div * beat < .1) x.div *= 2; return x; });
  const all = h.presets('drone').filter(d => !d.arp.on && !/drum/i.test(d.name) && d.osc.type !== 'vibrato'), scale = key.scale, fits = pcs => pcs.every(n => scale.includes(pc(n - key.root)));
  for (const mood of MOODS) {
    const mine = new Set([...used, ...sets.flatMap(s => [s.feel, ...s.drones.map(d => d.name)])]), fresh = l => { const f = l.filter(x => !mine.has(x.name)); return f.length > 2 ? f : l.filter(x => !sets.some(s => s.feel === x.name || s.drones.some(d => d.name === x.name))); };
    const want = { tense: mood.tense, speed: mood.speed, wild: .5 }, parts = [], context = () => makeContext({ key: key.root, scale, bpm, song, played: h.played(), parts });
    const best = (list, ctx, w = want) => { const good = score(list.filter(c => c.partials.length), ctx, w, h.taste()); return choose(good, 3)[Math.floor(Math.random() ** 2 * Math.min(3, good.length))] || good[0]; };
    const arpOf = x => { const n = h.chord(root + 12, x.chord); return { x, partials: patchPartials(h.arpPatch(x), n), pcs: uniq(n.map(pc)), pace: arpPace(x), far: .5, tags: ['a:' + x.voice, 'p:' + x.pattern] }; };
    const droneOf = x => { const n = h.notes(x); return { x, partials: dronePartials(x, n, h.waves), pcs: uniq(n.map(pc)), pace: dronePace(x, bpm), far: .5, tags: ['w:' + x.wave, 'v:' + x.voicing], moves: droneMoves(x) }; };
    let list = fresh(arps.filter(a => mood.arp(a.div))); if (!list.length) list = fresh(arps); const lead = best(list.map(arpOf), context()); parts.push({ name: 'the arp', partials: lead.partials, pcs: lead.pcs, weight: .8 }); await pause();
    // Underneath: one low, one in the middle, one quiet on top. Only one of them may pulse, or the rhythms fight.
    const drones = []; let pulsing = !mood.pulse;
    for (const seat of [{ from: 0, to: .4, low: 1, high: 2, level: 1 }, { from: .25, to: .75, low: 2, high: 3, level: .78 }, { from: .5, to: 1, low: 3, high: 4, level: .6 }].slice(0, many)) {
      const taken = drones.map(d => d.name), here = all.filter(d => { const at = h.height(d.name); return at >= seat.from && at <= seat.to; }), pool = fresh(here).filter(d => !taken.includes(d.name)).flatMap(d => [0, ...(seat.level < 1 ? [7, 2, 4].map(j => j === 7 ? 7 : scale[j]) : [])].map(shift => { const x = copy(d); x.octave = Math.min(seat.high, Math.max(seat.low, x.octave)); x.shift = shift; if (seat.level < 1) x.voicing = 'root'; if (pulsing || seat.level === 1) x.pulse.on = false; x.follow = true; x.ride = false; return x; }));
      let c = pool.map(droneOf); const inKey = c.filter(x => fits(x.pcs)); if (inKey.length > 3) c = inKey; const got = best(c, context(), { ...want, speed: seat.level < 1 && mood.pulse ? .55 : .15 }); if (!got) continue;
      const d = await h.level('drone', got.x); d.level = +(d.level * seat.level).toFixed(2); d.space = Math.min(d.space, .45); d.arp.on = false; d.chase = true; drones.push(d); if (d.pulse.on) pulsing = true;
      parts.push({ name: d.name, partials: got.partials, pcs: got.pcs, weight: .8 * seat.level }); await pause();
    }
    // Last, the arp gets a synth of its own, made to sit over these drones and this song. An arp you saved keeps the sound you gave it.
    parts.shift(); let arp = copy(lead.x), sound = 'your own sound'; const name = called(mood, sets), feel = arp.name; if (!arp.when && h.ready(feel)) { const v = await voiceFor(h, arp, mood, context, waves); v.x.name = name; arp = { ...arp, voice: 'copy', copy: v.x }; sound = 'new synth from ' + v.from; } arp = await h.level('arp', arp); arp.name = name === feel ? feel : (feel + ' · ' + name).slice(0, 40);
    sets.push({ name, arp, feel, drones, why: mood.title + ' · ' + feel + ', ' + h.rateName(arp.div) + ', ' + sound + ' · ' + drones.map(d => d.name).join(', ') });
  }
  return sets;
}
