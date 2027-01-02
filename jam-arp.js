// The arp: which note of the chord comes at which step. Nothing here makes sound.
import { droneNotes, CHORDS } from './jam-music.js';
// Always the same “random”, so a WAV has the notes you heard.
const dice = k => { let x = Math.imul(k + 11, 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return ((x ^ x >>> 13) >>> 0) / 4294967296; };
// (step in the bar, how many notes, step since the start) → a note, a list of notes, or null for a rest.
export const PATTERNS = {
  up: ['Up', (i, n) => i % n], down: ['Down', (i, n) => n - 1 - i % n], updown: ['Up & down', (i, n) => { const c = Math.max(1, 2 * n - 2), x = i % c; return x < n ? x : c - x; }],
  root: ['Root between', (i, n) => i % 2 ? 1 + (i >> 1) % Math.max(1, n - 1) : 0], broken: ['Broken chord', (i, n) => [0, 2, 1, 2][i % 4] % Math.max(n, 1)], inout: ['Outside in', (i, n) => { const x = i % n; return x % 2 ? n - 1 - (x >> 1) : x >> 1; }],
  gallop: ['Gallop', (i, n) => i % 4 === 1 ? null : (i % 4 ? i % 4 - 1 : 0) % n], lean: ['Five in eight', (i, n) => { const at = [0, 2, 3, 5, 6].indexOf(i % 8); return at < 0 ? null : (at + 5 * (i >> 3)) % n; }],
  random: ['Random', (i, n, k) => Math.floor(dice(k) * n)], stabs: ['Chord off the beat', (i, n) => i % 2 ? Array.from({ length: n }, (_, k) => k) : null], own: ['Drawn by you', null]
};
export const SPEEDS = [[1, '1/4'], [.75, '1/8 dotted'], [.5, '1/8'], [1 / 3, '1/8 triplet'], [.25, '1/16'], [1 / 6, '1/16 triplet'], [.125, '1/32']];
export const ARP_CHORDS = Object.entries(CHORDS).filter(([k]) => k !== 'tanpura').map(([k, c]) => [k, c[0]]), RANGES = [[1, '1 octave'], [2, '2 octaves'], [3, '3 octaves']];
export const speedName = v => SPEEDS.find(s => Math.abs(s[0] - v) < .001)?.[1] || '1/8';
export const arpSays = a => speedName(a.div) + ' · ' + PATTERNS[a.pattern][0];
const OWN = [0, null, 1, 2, null, 1, 3, null];
export const arpBase = () => ({ chord: 'triad', pattern: 'updown', div: .5, range: 1, len: .7, swing: 0, own: [...OWN] });
export function cleanArp(a) {
  const b = arpBase(), num = (x, lo, hi, d) => Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
  return { chord: ARP_CHORDS.some(c => c[0] === a?.chord) ? a.chord : b.chord, pattern: Object.hasOwn(PATTERNS, a?.pattern) ? a.pattern : b.pattern, div: SPEEDS.find(s => Math.abs(s[0] - a?.div) < .001)?.[0] ?? b.div, range: num(a?.range, 1, 3, 1) | 0, len: num(a?.len, .05, 2, b.len), swing: num(a?.swing, 0, 1, 0), own: Array.isArray(a?.own) && [8, 16].includes(a.own.length) ? a.own.map(x => Number.isFinite(x) ? Math.min(6, Math.max(0, x | 0)) : null) : b.own };
}
// The MIDI notes at step k. It starts over on every bar, so it never drifts away from the beat.
export function arpAt(key, a, k) {
  const chord = [...new Set(droneNotes(key, a.step, a.oct, a.chord))].sort((x, y) => x - y), per = Math.round(4 / a.div), i = a.div === .75 ? k : k % per;
  if (a.pattern === 'own') { const n = a.own.length, x = a.own[per % n && n % per && a.div !== .75 ? i % n : k % n]; return x == null ? [] : [chord[x % chord.length] + 12 * Math.floor(x / chord.length)]; }
  // Octaves of a chord that already spans them would repeat a note.
  const all = [...new Set(Array.from({ length: a.range }, (_, o) => chord.map(m => m + 12 * o)).flat())].sort((x, y) => x - y), r = PATTERNS[a.pattern][1](i, all.length, k); return (Array.isArray(r) ? r : r == null ? [] : [r]).map(x => all[x]);
}
// Ready-made: a sound and a pattern that suit each other.
export const ARPS = [
  ['Porch light', 'Porch Nylon', 4, { pattern: 'updown', div: .5 }], ['Clockwork', 'Music Box', 3, { pattern: 'up', div: .25, range: 2, len: .5 }], ['Stepping stones', 'Thumb Piano', 4, { pattern: 'root', div: .25, chord: 'seventh' }], ['Long road', 'Cedar and Wire', 3, { pattern: 'broken', div: .5, chord: 'seventh', len: 1 }], ['Gallop', 'Round Bass', 2, { pattern: 'gallop', div: .25, chord: 'octaves', len: .6 }],
  ['Night bus', 'Ghost Vibes', 3, { pattern: 'inout', div: 1 / 3, chord: 'cloud', len: 1 }], ['Loose change', 'Tine Keys', 4, { pattern: 'random', div: .25, chord: 'seventh', range: 2, len: .6 }], ['Front pew', 'Velvet Organ', 4, { pattern: 'stabs', div: .5, len: .35 }], ['Undertow', 'Barn Upright', 2, { pattern: 'lean', div: .5, chord: 'power', len: .9 }], ['Far choir', 'Morning Choir', 4, { pattern: 'down', div: 1, chord: 'seventh', len: 1.4 }]
].map(([name, from, oct, x]) => ({ name, from, oct, ...arpBase(), ...x }));
