// Notes, keys and scales. A note is a step of the scale counted from the root, so a change of key moves everything along.
export const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const SCALES = {
  major: ['Major', [0, 2, 4, 5, 7, 9, 11]], minor: ['Minor', [0, 2, 3, 5, 7, 8, 10]], dorian: ['Dorian', [0, 2, 3, 5, 7, 9, 10]], mixolydian: ['Mixolydian', [0, 2, 4, 5, 7, 9, 10]],
  lydian: ['Lydian', [0, 2, 4, 6, 7, 9, 11]], phrygian: ['Phrygian', [0, 1, 3, 5, 7, 8, 10]], harmonic: ['Harmonic minor', [0, 2, 3, 5, 7, 8, 11]],
  majorpent: ['Major pentatonic', [0, 2, 4, 7, 9]], minorpent: ['Minor pentatonic', [0, 3, 5, 7, 10]], blues: ['Blues', [0, 3, 5, 6, 7, 10]]
};
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const sizeOf = scale => SCALES[scale][1].length;
export const semis = (scale, step) => { const s = SCALES[scale][1], n = s.length, o = Math.floor(step / n); return 12 * o + s[step - o * n]; };
export const midiOf = (key, step, oct) => 12 * (oct + 1) + key.root + semis(key.scale, step);
export const noteName = m => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
// The step of another scale that is closest in pitch.
export function restep(step, from, to) {
  if (from === to || sizeOf(from) === sizeOf(to)) return step;
  const want = semis(from, step), n = sizeOf(to), near = Math.floor(want / 12) * n; let best = near;
  for (let k = near - 1; k <= near + n + 1; k++) if (Math.abs(semis(to, k) - want) < Math.abs(semis(to, best) - want)) best = k;
  return best;
}
// What a drone plays on top of its note. Numbers are half steps. A word is built from the scale, so it always fits the key.
export const CHORDS = { root: ['One note', [0]], octaves: ['Octaves', [0, 12, 24]], fifth: ['Root + 5th', [0, 7]], power: ['Power chord', [0, 7, 12]], triad: ['Chord in key', [0, 2, 4]], seventh: ['7th in key', [0, 2, 4, 6]], cloud: ['9th in key', [0, 2, 4, 6, 8]], sus2: ['Sus 2', [0, 7, 14]], fourths: ['Stacked 4ths', [0, 5, 10, 15]], tanpura: ['Tanpura', [0, 0, -5, -12]] };
export function droneNotes(key, step, oct, chord) {
  const c = CHORDS[chord] || CHORDS.root, low = midiOf(key, step, oct);
  return ['triad', 'seventh', 'cloud'].includes(chord) ? c[1].map(x => midiOf(key, step + x, oct)) : c[1].map(x => low + x);
}
export const BEATS = [[0, 'Off'], [2, '1/2'], [1, '1/4'], [.75, '1/8 dotted'], [.5, '1/8'], [1 / 3, '1/8 triplet'], [.25, '1/16']];
