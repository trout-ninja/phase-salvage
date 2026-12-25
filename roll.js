// Phase Salvage · Lab → Smart roll: suggests presets, or rolls new sounds, that fit what is already going on.
import { DRONE_LOCKS, SYNTH_LOCKS, ARP_LOCKS, dronePartials, patchPartials, makeContext, score, choose, reasons, hears, rollDrone, rollSynth, rollArp, dronePace, droneMoves, synthPace, arpPace, nameFor } from './ear.js';
const copy = v => JSON.parse(JSON.stringify(v)), pc = m => ((m % 12) + 12) % 12, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
const btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const LOCK_NAMES = { drone: { notes: 'Notes', sound: 'Sound', movement: 'Movement', rhythm: 'Rhythm', space: 'Space' }, synth: { tone: 'Tone', shape: 'Shape', movement: 'Width', effects: 'Effects' }, arp: { voice: 'Voice', pattern: 'Pattern', feel: 'Feel' } };
const tagsOf = { drone: d => ['w:' + d.wave, 'v:' + d.voicing, 'o:' + d.octave, 'm:' + d.osc.type, d.pulse.on ? 'pulse' : d.arp.on ? 'arp' : 'still', 's:' + d.shift], synth: p => { const l = p.layers[0]; return ['w:' + l.waveform, l.cutoff > 2500 ? 'bright' : l.cutoff > 800 ? 'mid' : 'dark', l.attack > .1 ? 'soft' : 'hard', l.sustain > .5 ? 'held' : 'plucked', l.unison > 1 ? 'wide' : 'thin']; }, arp: a => ['a:' + a.voice, 'p:' + a.pattern, 'c:' + a.chord, 'd:' + a.div] };
const difference = (a, b, tags) => { if (!b) return .5; const x = tags(a), y = tags(b); return x.filter(t => !y.includes(t)).length / x.length; };

export function rollPanel(h, ui) {
  const box = el('div', 'px-editor sr'), kind = typeof ui.who === 'number' ? 'drone' : ui.who, again = () => h.redraw(), rand = Math.random;
  const tabs = el('div', 'px-tabs'); for (const [v, t] of [...h.seats().map(i => [i, 'Drone ' + (i + 1)]), ['synth', 'Synth'], ['arp', 'Arp']]) { const b = btn(t, () => { settle(); h.audition(null); ui.who = v; ui.locks = []; ui.cards = []; again(); }, ui.who === v ? 'on' : ''); b.setAttribute('aria-pressed', String(ui.who === v)); tabs.append(b); }
  const current = () => kind === 'drone' ? h.drone(ui.who) : kind === 'synth' ? h.patch() : h.arp();
  const settle = () => { ui.trying = -1; ui.before = undefined; };
  // Everything that stays while this one sound changes.
  function surroundings() {
    const key = h.key(), song = h.song(), parts = [], root = 36 + key.root; h.drones().forEach((d, i) => { if (d && !(kind === 'drone' && i === ui.who)) { const n = h.notes(d); parts.push({ name: 'drone ' + (i + 1), partials: dronePartials(d, n, h.waves), pcs: [...new Set(n.map(pc))], weight: h.sounding(i) ? 1 : .7 }); } });
    if (kind !== 'synth') parts.push({ name: 'your synth', partials: patchPartials(h.patch(), [root]), pcs: [], weight: .7 }); if (kind !== 'arp' && h.arpOn()) { const a = h.arp(), n = h.chord(root + 12, a.chord); parts.push({ name: 'your arp', partials: patchPartials(h.arpPatch(a), n), pcs: [...new Set(n.map(pc))], weight: .6 }); }
    return makeContext({ key: key.root, scale: key.scale, bpm: h.bpm(), song, played: kind === 'synth' ? null : h.played(), parts });
  }
  function describe(x, now, ctx) {
    if (kind === 'drone') { const n = h.notes(x); return { x, partials: dronePartials(x, n, h.waves), pcs: [...new Set(n.map(pc))], pace: dronePace(x, h.bpm()), far: difference(x, now, tagsOf.drone), tags: tagsOf.drone(x), moves: droneMoves(x) }; }
    if (kind === 'synth') { const pace = synthPace(x), l = x.layers[0]; return { x, partials: patchPartials(x, h.heard().length ? h.heard() : [36 + ctx.key]), pcs: [], pace, far: difference(x, now, tagsOf.synth), tags: tagsOf.synth(x), moves: l.attack > .1 ? 'fades in slowly' : l.sustain < .3 ? 'short and plucked' : 'speaks right away and holds' }; }
    const n = h.chord(48 + ctx.key, x.chord); return { x, partials: patchPartials(h.arpPatch(x), n), pcs: [...new Set(n.map(pc))], pace: arpPace(x), far: difference(x, now, tagsOf.arp), tags: tagsOf.arp(x), moves: 'plays ' + h.rateName(x.div) + ' notes in ' + (x.drawn ? 'a new pattern' : 'the ' + h.patternName(x.pattern) + ' pattern') };
  }
  async function roll(fresh) {
    if (ui.busy) return; ui.busy = true; go.disabled = sug.disabled = true; note.textContent = 'Listening and trying ideas…'; await new Promise(r => setTimeout(r, 30));
    try {
      if (ui.trying >= 0) putBack(true); const ctx = surroundings(), want = { tense: ui.tense, speed: ui.speed, wild: ui.wild }, now = current(), locks = fresh ? ui.locks : [], scale = h.key().scale, list = [], keep = x => { const c = describe(x, now, ctx); if (c.partials.length) list.push(c); };
      if (!fresh) { h.suggestions(kind).forEach(keep); const seen = (ui.seen ||= {})[kind] ||= []; if (list.filter(c => !seen.includes(c.x.name)).length < 3) seen.length = 0; for (let i = list.length - 1; i >= 0; i--) if (seen.includes(list[i].x.name)) list.splice(i, 1); }
      else for (let i = 0; i < 220; i++) { keep(kind === 'drone' ? rollDrone(rand, { presets: h.presets('drone'), now, want, locks, scale, unused: ctx.unused, key: ctx.key }) : kind === 'synth' ? rollSynth(rand, { presets: h.presets('synth'), now, want, locks, pedal: h.pedal }) : rollArp(rand, { themes: h.presets('arp'), voices: h.voices(), now, want, locks, ready: h.ready(), chords: ['triad', 'triad', 'seventh', 'ninth', 'power', 'sus2', 'sus4'], draw: h.draw })); if (i % 40 === 39) await new Promise(r => setTimeout(r, 0)); }
      const best = choose(score(list, ctx, fresh ? want : { ...want, wild: .5 }, h.taste())); ui.cards = []; ui.heard = hears(ctx); const used = new Set();
      for (const c of best) { const x = await h.level(kind, c.x); let name = fresh ? nameFor(rand, c) : x.name; for (let t = 0; t < 9 && used.has(name); t++) name = nameFor(rand, c); used.add(name); x.name = name; ui.cards.push({ x, name, why: reasons(c, ctx), smooth: 1 - c.tension, room: clamp(c.room, 0, 1), pace: c.pace, tags: c.tags, fresh: c.fresh.length }); }
      if (!fresh) ui.seen[kind].push(...best.map(c => c.x.name)); if (!ui.cards.length) note.textContent = 'Nothing fit. Unlock a part or move a slider, then roll again.';
    } finally { ui.busy = false; } again(); h.audition(ui.cards.length ? { items: ui.cards.map(c => ({ name: c.name, why: c.why })), wear: i => tryIt(i), back: () => putBack(), keep: i => leaveOn(i) } : null); if (!ui.cards.length) h.say('Nothing fit this time. Try again.');
  }
  // ✓ on the bar: it stays on, and nothing is saved until you ask.
  function leaveOn(i) { h.audition(null); const name = ui.cards[i]?.name; settle(); again(); h.say((name ? '“' + name + '” is on' : 'It’s on') + '. 💾 saves it for good.'); }
  function tryIt(i) { if (!ui.cards[i]) return; h.mark(i); if (ui.before === undefined) ui.before = copy(current() ?? null); ui.trying = i; h.wear(ui.who, copy(ui.cards[i].x)); again(); }
  function putBack(quiet) { const old = ui.before; settle(); if (old !== undefined) h.wear(ui.who, old, true); if (!quiet) again(); }
  function keepIt(i) { h.audition(null); const c = ui.cards[i]; if (ui.trying !== i) h.wear(ui.who, copy(c.x)); const name = h.save(ui.who, copy(c.x)); h.learn(c.tags, ui.cards.filter((_, k) => k !== i).flatMap(o => o.tags)); settle(); ui.cards = ui.cards.filter((_, k) => k !== i); h.say('Saved “' + name + '”. It’s on now.'); again(); }
  const slide = (label, ends, k) => { const w = el('label', 'px-slider'), t = el('span', 'px-label', label), r = el('input'), e = el('span', 'sr-ends'); r.type = 'range'; r.min = 0; r.max = 1; r.step = .01; r.value = ui[k]; r.setAttribute('aria-label', label); r.oninput = () => { ui[k] = +r.value; h.remember(); }; e.append(el('small', '', ends[0]), el('small', '', ends[1])); w.append(t, r, e); return w; };
  const chips = el('div', 'px-chips'); chips.append(el('span', 'px-label', 'Keep mine')); for (const [k, t] of Object.entries(LOCK_NAMES[kind])) { const on = ui.locks.includes(k), b = btn((on ? '🔒 ' : '') + t, () => { ui.locks = on ? ui.locks.filter(x => x !== k) : [...ui.locks, k]; again(); }, 'chip' + (on ? ' on' : '')); b.setAttribute('aria-pressed', String(on)); chips.append(b); }
  const go = btn('🎲 Roll new ones', () => void roll(true).catch(e => h.say(e.message)), 'primary'), sug = btn(ui.seen?.[kind]?.length ? '💡 Suggest others' : '💡 Suggest presets', () => void roll(false).catch(e => h.say(e.message))), line = el('div', 'px-line dk-bar'); line.append(go, sug); if (ui.trying >= 0) line.append(btn('↶ Put mine back', () => { h.audition(null); putBack(); })); go.disabled = sug.disabled = !!ui.busy;
  const note = el('p', 'px-hint', ui.cards.length ? ui.heard : 'I listen to your key, tempo, the song between B and C, and every other sound you have on. Then I try a couple of hundred ideas and show you the three that fit best.'); note.setAttribute('role', 'status');
  const cards = el('div', 'sr-cards'); ui.cards.forEach((c, i) => { const on = ui.trying === i, card = el('article', 'sr-card' + (on ? ' on' : '')), bars = el('div', 'sr-bars'); for (const [t, v] of [['Smooth', c.smooth], ['Room', c.room], ['Speed', c.pace]]) { const b = el('span'), m = el('i'); const at = Math.round(4 + v * 96) + '%'; m.style.background = 'linear-gradient(90deg,#8fe0bd ' + at + ',#24423d ' + at + ')'; b.append(el('small', '', t), m); b.title = t + ' ' + Math.round(v * 100) + '%'; bars.append(b); }
    const act = el('div', 'px-line'); act.append(btn(on ? '▶ Again' : '▶ Try it', () => tryIt(i), on ? 'on' : ''), btn('✓ Keep and save', () => keepIt(i), 'primary')); card.append(el('b', '', c.name), el('p', '', c.why), bars, act); cards.append(card); });
  const sliders = el('div', 'sr-sliders'); sliders.append(slide('Feel', ['Smooth', 'Tense'], 'tense'), slide('Pace', ['Slow', 'Fast'], 'speed'), slide('Distance from mine', ['Close', 'Wild'], 'wild')); box.append(tabs, sliders, ...(current() ? [chips] : []), line, note, cards); box.suggest = () => roll(false); return box;
}
export { DRONE_LOCKS, SYNTH_LOCKS, ARP_LOCKS };
