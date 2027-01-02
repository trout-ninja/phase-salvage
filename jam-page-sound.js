// Sound: one voice at a time. Adjust has what you reach for while playing, Build has what the sound is made of.
// On both, the controls every voice shares come first, in the same place, whichever voice you picked.
import { h, btn, tile, choice, sheet, keepIt } from './jam-ui.js';
import { store } from './jam-store.js';
import { live } from './jam-live.js';
import { SHARED, OWN, PICKS, MAKE, MAKE_OWN, MOVES, UPS, STACK, builtIn, fresh, homeOct, same, idle, wavesFor, waveName, shape, surprise } from './jam-voices.js';
import { PATTERNS, SPEEDS, ARP_CHORDS, RANGES, ARPS, arpSays, cleanArp } from './jam-arp.js';
import { cleanArpSave } from './jam-store.js';
import { dronePads, tunePads } from './jam-pads.js';
import { droneFile, tuneFile } from './jam-files.js';
let side = 'adjust';
export const kindOf = w => typeof w === 'string' ? 'voice' : 'drone';
const seat = (s, w) => typeof w === 'string' ? s[w] : s.drones[w], cls = w => w === 'tune' ? 'vt' : w === 'arp' ? 'va' : 'v' + w, title = w => w === 'tune' ? 'Melody' : w === 'arp' ? 'Arp' : 'Drone ' + (w + 1);
// The sound as it was before you moved anything: your saved one, or the built-in.
const origin = (kind, v) => store.named(kind, v.name)?.data || fresh(kind, v.from);
export const edited = (kind, v) => !same(v, origin(kind, v));
const pattern = a => JSON.stringify(cleanArp(a));
// An arp is its sound and its pattern. Either one can have been changed.
const arpEdited = a => { const x = store.named('arp', a.name)?.data, b = ARPS.find(q => q.name === a.name), want = x || (b && { ...b, voice: fresh('voice', b.from) }); return want ? !same(a.voice, want.voice) || pattern(a) !== pattern(want) : edited('voice', a.voice); };
export function soundPage(s, go, who) {
  const kind = kindOf(who), v = seat(s, who).voice, arp = who === 'arp', home = origin(kind, v), dim = (k, n) => { n.classList.toggle('idle', idle(v, k)); return n; };
  const set = (k, name) => x => store.change(n => { seat(n, who).voice[k] = x; }, { undo: name.toLowerCase() + ' on ' + v.name, key: who + k, why: 'drag' });
  const put = (k, name, x, drag) => store.change(n => { n.arp[k] = x; }, { undo: 'arp ' + name.toLowerCase(), key: drag ? 'arp' + k : '', why: drag ? 'drag' : '' }), line = (a, b) => [v => (v - a) / (b - a), p => a + p * (b - a)], pct = v => Math.round(v * 100) + '%';
  const tiles = l => l.map(([k, name, curve, write]) => dim(k, tile(name, curve, write, () => seat(store.now, who).voice[k], set(k, name), () => home[k])));
  const pick = (k, name, list) => dim(k, choice(name, list, v[k], x => store.change(n => { seat(n, who).voice[k] = x; }, { undo: name.toLowerCase() + ' on ' + v.name })));
  const only = h('h3', { text: kind === 'drone' ? 'Drones only' : arp ? (side === 'adjust' ? 'Arp only' : 'Arp and melody') : side === 'adjust' ? 'Melody only' : 'Melody and arp' }), mode = (k, text) => btn(text, () => { side = k; go(); }, { class: side === k ? 'on' : '', pressed: side === k ? 'yes' : 'no' });
  const adjust = () => [h('div', { class: 'tiles' }, tiles(SHARED)), only, h('div', { class: 'tiles' }, arp && [h('button', { class: 'pick wave', onclick: () => pickPattern(), label: 'Pattern: ' + PATTERNS[s.arp.pattern][0] }, h('span', { text: 'Pattern' }), h('b', { text: PATTERNS[s.arp.pattern][0] })), choice('Speed', SPEEDS, s.arp.div, x => put('div', 'Speed', x)), choice('Chord', ARP_CHORDS, s.arp.chord, x => put('chord', 'Chord', x)), choice('Goes up', RANGES, s.arp.range, x => put('range', 'Range', x)), tile('Note length', line(.05, 2), pct, () => store.now.arp.len, x => put('len', 'Note length', x, true), () => .7), tile('Swing', line(0, 1), pct, () => store.now.arp.swing, x => put('swing', 'Swing', x, true), () => 0)], tiles(OWN[kind]), PICKS[kind].map(([k, name, list]) => pick(k, name, list))),
    who === 'tune' && btn('Turn this into the arp', () => { store.change(n => { n.arp.voice = { ...n.tune.voice }; n.arp.oct = n.tune.oct; }, { undo: 'arp sound' }); hearIt('arp'); go('sound', 'arp'); }, { class: 'wide va' })].filter(Boolean);
  const build = () => [h('div', { class: 'tiles' }, waveTile(who, 'wave', 'Wave', v), waveTile(who, 'wave2', '2nd wave', v), pick('up2', '2nd wave plays', UPS), tiles([MAKE.blend]), pick('move', 'What moves', MOVES), tiles([MAKE.speed, MAKE.depth]), kind === 'drone' ? pick('stack', 'Copies of the wave', STACK) : tiles([MAKE_OWN.voice[0]])), only, h('div', { class: 'tiles' }, tiles(kind === 'drone' ? MAKE_OWN.drone : MAKE_OWN.voice.slice(1))),
    h('div', { class: 'bar' }, btn('Start blank', () => { wear(who, { ...fresh(kind, 'Blank'), name: kind === 'drone' ? 'New drone' : 'New sound' }); hearIt(who); }, { class: 'wide' }), btn('🎲 Surprise me', () => { wear(who, surprise(kind, v)); hearIt(who); }, { class: 'wide' }))];
  return [h('section', { class: 'voice grow shape ' + cls(who) }, h('div', { class: 'tabs', role: 'group', label: 'Voice' }, [0, 1, 2, 'arp', 'tune'].map(w => btn(title(w), () => go('sound', w), { class: cls(w) + (w === who ? ' on' : ''), pressed: w === who ? 'yes' : 'no' }))),
    h('div', { class: 'bar' }, btn(v.name, () => pickSound(who), { class: 'who big', label: v.name + '. Choose another sound' }), h('span', { class: 'dot' + ((arp ? arpEdited(s.arp) : edited(kind, v)) ? ' on' : ''), title: 'Changed since it was saved' }), btn('Save', () => saveVoice(who), { class: 'small' }), btn('WAV', () => who === 'tune' ? tuneFile() : droneFile(who), { class: 'small' })),
    h('div', { class: 'tabs', role: 'group', label: 'Controls' }, mode('adjust', 'Adjust'), mode('build', 'Build')), side === 'adjust' ? adjust() : build(), who === 'tune' ? tunePads(s, 2) : dronePads(s, who))];
}
const draw = k => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 48 22'); s.setAttribute('aria-hidden', 'true'); if (k) p.setAttribute('d', 'M' + shape(k).map((y, i) => i + ' ' + (11 - y * 9).toFixed(1)).join('L')); s.append(p); return s; };
function waveTile(who, key, name, v) { const b = btn('', () => pickWave(who, key, name), { class: 'pick wave', label: name + ': ' + waveName(v[key]) }); b.append(h('span', { text: name }), h('b', { text: waveName(v[key]) }), draw(v[key])); return b; }
// Play the voice so a change can be heard: a drone comes on, the melody plays one note.
let n = 0;
export function hearIt(who) { live.wake(); if (who !== 'tune') { if (!seat(store.now, who).on) store.change(s => { seat(s, who).on = true; }); } else if (!store.now.tune.on) { const id = 'a' + ++n; live.hear(id, 0); setTimeout(() => live.hush(id), 700); } }
function pickWave(who, key, name) {
  const kind = kindOf(who), list = [...(key === 'wave2' ? [''] : []), ...wavesFor(kind)], sh = sheet(name, () => h('div', { class: 'waves' }, list.map(k => { const on = seat(store.now, who).voice[key] === k, b = btn('', () => { store.change(s => { seat(s, who).voice[key] = k; }, { undo: 'wave on ' + seat(store.now, who).voice.name }); hearIt(who); sh.draw(); }, { class: on ? 'on' : '', label: waveName(k), pressed: on ? 'yes' : 'no' }); b.append(draw(k), h('span', { text: waveName(k) })); return b; })), { done: 'Done' }); sh.box.classList.add(cls(who));
}
// What is kept of an arp, and putting one on.
export function wearArp(x, name) { store.change(n => { const a = cleanArpSave(x); Object.assign(n.arp, a, { name }); }, { undo: 'arp “' + name + '”' }); }
const keepArp = () => { const a = store.now.arp; keepIt('arp', 'Save this arp', store.named('arp', a.name) ? a.name : store.free('arp', a.voice.name), cleanArpSave(a), x => store.change(n => { n.arp.name = x.name; })); };
function pickPattern() {
  const sh = sheet('Pattern', () => {
    const a = store.now.arp, set = (f, undo = 'arp pattern') => { store.change(n => f(n.arp), { undo }); hearIt('arp'); sh.draw(); }, n = a.own.length, block = from => h('div', { class: 'draw' }, Array.from({ length: 6 }, (_, r) => Array.from({ length: 8 }, (_, c) => { const k = from + c, v = 5 - r, on = a.own[k] === v; return btn('', () => set(x => { x.own[k] = on ? null : v; x.pattern = 'own'; }, 'arp step'), { class: (on ? 'on' : '') + (c % 4 ? '' : ' beat'), label: 'Step ' + (k + 1) + ', note ' + (v + 1), pressed: on ? 'yes' : 'no' }); })).flat());
    return [h('div', { class: 'scales' }, Object.entries(PATTERNS).map(([k, [name]]) => btn(name, () => set(x => { x.pattern = k; }), { class: k === a.pattern ? 'on' : '', pressed: k === a.pattern ? 'yes' : 'no' }))), h('div', { class: 'bar' }, h('h3', { text: 'Draw your own' }), h('span', { class: 'hint', text: 'Bottom row is the root.' }), btn(n === 8 ? '8 steps' : '16 steps', () => set(x => { x.own = n === 8 ? [...x.own, ...x.own] : x.own.slice(0, 8); x.pattern = 'own'; }), { class: 'small', label: n + ' steps. Change' }), btn('Clear', () => set(x => { x.own = x.own.map(() => null); x.pattern = 'own'; }), { class: 'small' })), block(0), n > 8 ? block(8) : null].filter(Boolean);
  }, { done: 'Done' }); sh.box.classList.add('va');
}
export function saveVoice(who) { if (who === 'arp') { keepArp(); return; } const kind = kindOf(who), v = seat(store.now, who).voice, mine = store.named(kind, v.name); keepIt(kind, kind === 'drone' ? 'Save this drone' : 'Save this sound', mine ? v.name : store.free(kind, v.name), v, x => store.change(n => { seat(n, who).voice.name = x.name; })); }
export function wear(who, v, what = 'sound') { const kind = kindOf(who); store.change(n => { const d = seat(n, who); d.voice = { ...v }; if (kind === 'drone') d.oct = homeOct(kind, v.from); }, { undo: what + ' “' + v.name + '”' }); }
// Tap a sound and it is on, so you hear it with everything else.
function pickSound(who) {
  const kind = kindOf(who), arp = who === 'arp', was = seat(store.now, who);
  const hear = () => hearIt(who);
  const back = () => { store.change(s => { Object.assign(seat(s, who), { voice: was.voice, oct: was.oct, ...(arp ? { name: was.name, ...cleanArp(was) } : {}) }); }, { undo: 'sound put back' }); sh.draw(); };
  const sh = sheet(kind === 'drone' ? 'Sound for drone ' + (who + 1) : arp ? 'Arps and their sounds' : 'Sound for the melody', () => {
    const now = seat(store.now, who).voice, row = v => btn('', () => { wear(who, v); hear(); sh.draw(); }, { class: 'line' + (now.name === v.name && now.from === v.from ? ' on' : ''), label: v.name }), fill = (b, name, about) => { b.append(h('b', { text: name }), h('span', { text: about })); return b; }, mine = store.kept(kind);
    const aRow = (x, name) => { const b = btn('', () => { wearArp(x, name); hear(); sh.draw(); }, { class: 'line' + (seat(store.now, who).name === name ? ' on' : ''), label: name }); return fill(b, name, x.voice.name + ' · ' + arpSays(x) + (x.range > 1 ? ' · ' + x.range + ' octaves' : '')); }, arps = arp ? store.kept('arp') : [];
    return [h('div', { class: 'bar' }, h('span', { class: 'hint', text: 'Tap one to hear it. It stays on.' }), now.name !== was.voice.name && btn('Back to ' + was.voice.name, back, { class: 'small' })), btn('＋ Make your own', () => { side = 'build'; sh.close(); wear(who, { ...fresh(kind, 'Blank'), name: kind === 'drone' ? 'New drone' : 'New sound' }); hear(); }, { class: 'main wide' }), ...(arp ? [...(arps.length ? [h('h3', { text: 'Your arps' })] : []), ...arps.map(x => aRow(x.data, x.name)), h('h3', { text: 'Ready-made arps' }), ...ARPS.map(x => aRow({ ...x, voice: fresh('voice', x.from) }, x.name)), h('h3', { text: 'Or keep the pattern and change only the sound' })] : []), mine.length ? h('h3', { text: 'Yours' }) : null, ...mine.map(x => fill(row({ ...x.data, name: x.name }), x.name, x.data.from === 'Blank' ? 'Built from scratch' : 'From ' + x.data.from)), h('h3', { text: 'Built in' }), ...builtIn(kind).map(b => fill(row(fresh(kind, b.name)), b.name, b.about))].filter(Boolean);
  }, { done: 'Done' });
}
