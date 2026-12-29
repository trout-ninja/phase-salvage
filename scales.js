// Phase Salvage · Scales: the one list every screen reads.
export const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11],
  'minor pentatonic': [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10],
  'major pentatonic': [0, 2, 4, 7, 9], 'major blues': [0, 2, 3, 4, 7, 9],
  'bebop dominant': [0, 2, 4, 5, 7, 9, 10, 11], 'melodic minor': [0, 2, 3, 5, 7, 9, 11], 'lydian dominant': [0, 2, 4, 6, 7, 9, 10],
  altered: [0, 1, 3, 4, 6, 8, 10], 'half-whole diminished': [0, 1, 3, 4, 6, 7, 9, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
};
export const GROUPS = [
  ['Basic', ['minor', 'major']],
  ['Funk', ['minor pentatonic', 'blues', 'dorian', 'mixolydian', 'major pentatonic', 'major blues']],
  ['Jazz', ['bebop dominant', 'melodic minor', 'lydian dominant', 'altered', 'half-whole diminished']],
  ['Everything', ['chromatic']]
];
export const SHORT = { minor: 'm', major: '', dorian: ' Dor', mixolydian: ' Mix', 'minor pentatonic': ' mPen', blues: ' Bl', chromatic: ' Chr', 'major pentatonic': ' MPen', 'major blues': ' MBl', 'bebop dominant': ' Bop', 'melodic minor': ' Mel', 'lydian dominant': ' LyD', altered: ' Alt', 'half-whole diminished': ' Dim' };
export function fillScales(select) { for (const [label, list] of GROUPS) { const g = document.createElement('optgroup'); g.label = label; for (const s of list) g.append(new Option(s, s)); select.append(g); } }

// Chords come from a full scale. The five and six note ones borrow the nearest; bebop's extra note is only for passing through.
const HARMONY = { 'major pentatonic': 'major', 'major blues': 'major', 'minor pentatonic': 'minor', blues: 'minor', 'bebop dominant': 'mixolydian', chromatic: 'major' };
export const harmonyOf = scale => SCALES[HARMONY[scale] || scale] || SCALES.major;
// These two hold a minor and a major third at once, so counting up every other note misses the chord. Look for its tones by size instead.
const BY_SIZE = new Set(['altered', 'half-whole diminished']), TONES = { 2: [4, 3], 4: [7, 6, 8], 6: [10, 9, 11], 8: [14, 13, 15] };
export const homeThird = scale => BY_SIZE.has(scale) ? 4 : harmonyOf(scale)[2];
// How far up chord tone n is (2 third, 4 fifth, 6 seventh, 8 ninth) from a scale note, or null when the root is outside the scale.
export function toneUp(scale, rel, n) {
  const sc = harmonyOf(scale), at = sc.indexOf(rel); if (at < 0) return null; if (!n) return 0;
  if (BY_SIZE.has(scale)) return TONES[n].find(x => sc.includes((rel + x) % 12)) ?? TONES[n][0];
  return sc[(at + n) % sc.length] + 12 * Math.floor((at + n) / sc.length) - sc[at];
}
