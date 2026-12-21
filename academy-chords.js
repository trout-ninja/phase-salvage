/* Phase Salvage Academy · Chord Grid: tap chords in any key, split with single notes, and a chord sequencer that cycles, steps or pulses. */
(function () {
'use strict';
const A = window.PSA, UI = A.ui, V = A.viz, { h, btn, fmt } = UI, { clamp, mtof, noteName } = A.util;
const app = () => A.app;

/* ---------- chord qualities: intervals in semitones above the root ---------- */
const Q = {};
const q = (id, sym, iv, group, why, ref) => { Q[id] = { id, sym, iv, group, why, ref }; };
q('maj', '', [0, 4, 7], 'Basics', 'Major: root, major 3rd, 5th. Bright and settled; the 3rd and 5th line up with the root\'s own harmonics 5 and 3.');
q('min', 'm', [0, 3, 7], 'Basics', 'Minor: the 3rd drops a semitone. Darker, because the minor 3rd doesn\'t match a low harmonic of the root.');
q('5', '5', [0, 7, 12], 'Basics', 'Power chord: no 3rd, so neither major nor minor. Distortion loves it because a 5th\'s harmonics mostly line up.');
q('sus2', 'sus2', [0, 2, 7], 'Basics', 'The 3rd is swapped for the 2nd: open and airy, waiting to decide.');
q('sus4', 'sus4', [0, 5, 7], 'Basics', 'The 4th leans on the 3rd below it and wants to fall to it: built-in suspense.');
q('dim', '°', [0, 3, 6], 'Basics', 'Diminished: two minor 3rds. The 5th is flat, forming a tritone with the root: tense, wants to move.');
q('aug', '+', [0, 4, 8], 'Basics', 'Augmented: two major 3rds. It divides the octave in three equal parts, so it has no "home" note: dreamy, unresolved.');
q('7', '7', [0, 4, 7, 10], 'Sevenths', 'Dominant 7th: blues and rock. The 3rd and ♭7 form a tritone that pulls toward the next chord.');
q('maj7', 'maj7', [0, 4, 7, 11], 'Sevenths', 'Major 7th: the 7th sits a semitone below the octave. Soft, wistful, expensive-sounding.');
q('m7', 'm7', [0, 3, 7, 10], 'Sevenths', 'Minor 7th: mellow and soulful; minor without the gloom.');
q('m7b5', 'm7♭5', [0, 3, 6, 10], 'Sevenths', 'Half-diminished: aching and unresolved. The usual "ii" chord in minor-key jazz.');
q('dim7', '°7', [0, 3, 6, 9], 'Sevenths', 'Fully diminished: stacked minor 3rds, perfectly symmetrical. Silent-film villain, and a pivot that can lead anywhere.');
q('mMaj7', 'm(maj7)', [0, 3, 7, 11], 'Sevenths', 'Minor triad with a major 7th: the semitone between the 7th and the octave makes minor sound mysterious.');
q('7sus4', '7sus4', [0, 5, 7, 10], 'Sevenths', 'A suspended dominant: soul and gospel. It floats instead of pulling.');
q('6', '6', [0, 4, 7, 9], 'Sevenths', 'Major 6th: sweet and vintage, the swing-band ending.');
q('m6', 'm6', [0, 3, 7, 9], 'Sevenths', 'Minor 6th: film noir and spy music.');
q('add9', 'add9', [0, 4, 7, 14], 'Colour', 'Major with a 9th on top: shimmering.');
q('madd9', 'madd9', [0, 3, 7, 14], 'Colour', 'The 9th against the minor 3rd: bittersweet.');
q('9', '9', [0, 4, 7, 10, 14], 'Colour', 'Dominant 9th: funk and soul.');
q('maj9', 'maj9', [0, 4, 7, 11, 14], 'Colour', 'Lush neo-soul and city-pop.');
q('m9', 'm9', [0, 3, 7, 10, 14], 'Colour', 'Smooth R&B minor.');
q('69', '6/9', [0, 4, 7, 9, 14], 'Colour', 'No semitone clashes at all: the calm jazz ending chord.');
q('13', '13', [0, 4, 10, 14, 21], 'Colour', 'Big-band and funk horns: a dominant stacked up to the 13th (the 5th is usually left out).');
q('maj7s11', 'maj7♯11', [0, 4, 7, 11, 18], 'Colour', 'The Lydian chord: the raised 4th floats. Film-score wonder.');
q('7s9', '7♯9', [0, 4, 7, 10, 15], 'Weird & wonderful', 'Major 3rd and minor 3rd at the same time, so it is happy and bluesy at once.', 'The "Hendrix chord": Jimi Hendrix, "Purple Haze" (1967).');
q('mMaj9', 'm(maj9)', [0, 3, 7, 11, 14], 'Weird & wonderful', 'Minor, plus a major 7th and a 9th. Dangerous and unresolved.', 'The "James Bond chord": the James Bond Theme (1962) ends on E minor major 9.');
q('mu', 'μ', [0, 2, 4, 7], 'Weird & wonderful', 'Major with the 2nd squeezed right next to the 3rd: a gentle rub that makes major sound grown-up.', 'Steely Dan\'s "mu major": Fagen and Becker described it as a major chord with an added 2nd ("Peg", "Deacon Blues").');
q('sowhat', 'So What', [0, 5, 10, 15, 19], 'Weird & wonderful', 'Three perfect 4ths with a major 3rd on top: open and modern, no clear major or minor.', 'Bill Evans\'s voicing on Miles Davis\'s "So What" (1959).');
q('quartal', '4ths', [0, 5, 10, 15], 'Weird & wonderful', 'Stacked 4ths instead of 3rds: the sound of modal jazz (McCoy Tyner with John Coltrane).');
q('tristan', ' Tristan', [0, 6, 10, 15], 'Weird & wonderful', 'A half-diminished chord voiced wide: tritone plus 4th. Yearning that never settles.', 'Wagner\'s "Tristan chord", Tristan und Isolde (1859).');
q('7b9', '7♭9', [0, 4, 7, 10, 13], 'Weird & wonderful', 'Dominant with a flat 9th: dark, Spanish and flamenco flavour.');
q('alt', '7alt', [0, 4, 10, 13, 15, 20], 'Weird & wonderful', 'Every tension at once (♭9, ♯9, ♭13): pure pull toward the next chord.');
q('ms5', 'm♯5', [0, 3, 8], 'Weird & wonderful', 'A minor chord with a raised 5th: the creeping middle chord of the spy-theme line.');
q('maj7s5', 'maj7♯5', [0, 4, 8, 11], 'Weird & wonderful', 'Augmented with a major 7th: shimmering, a little seasick.');
q('cluster', 'cluster', [0, 1, 2], 'Weird & wonderful', 'Three neighbouring notes: pure crunch. Henry Cowell played these with his forearm.');
const GROUPS = ['Basics', 'Sevenths', 'Colour', 'Weird & wonderful'];

/* ---------- scales and keys ---------- */
const SCALES = { major: ['Major', [0, 2, 4, 5, 7, 9, 11]], minor: ['Minor', [0, 2, 3, 5, 7, 8, 10]], dorian: ['Dorian', [0, 2, 3, 5, 7, 9, 10]], mixolydian: ['Mixolydian', [0, 2, 4, 5, 7, 9, 10]], harmonic: ['Harmonic minor', [0, 2, 3, 5, 7, 8, 11]], phrygian: ['Phrygian', [0, 1, 3, 5, 7, 8, 10]], lydian: ['Lydian', [0, 2, 4, 6, 7, 9, 11]] };
const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ROWS = [['tri', 'Triads'], ['sev', '7ths'], ['nin', '9ths'], ['sus', 'sus4'], ['add', 'add9'], ['spice', 'Borrowed & spicy']];
// borrowed / chromatic chords relative to the key root
const SPICE = {
  major: [[10, 'maj', '♭VII', 'borrowed from minor: rock\'s favourite'], [8, 'maj', '♭VI', 'borrowed from minor: epic'], [5, 'min', 'iv', 'minor four: instant nostalgia'], [2, '7', 'V/V', 'the 5th\'s own dominant: lifts toward V'], [1, 'maj', '♭II', 'Neapolitan: dramatic, classical'], [4, '7', 'V/vi', 'pulls toward the relative minor'], [11, 'dim7', 'vii°7', 'diminished passing chord']],
  minor: [[7, '7', 'V7', 'harmonic-minor dominant: strong pull home'], [5, 'maj', 'IV', 'Dorian major four: brighter'], [1, 'maj', '♭II', 'Neapolitan'], [0, 'maj', 'I', 'Picardy third: end a minor song in major'], [10, '7', '♭VII7', 'rock/soul dominant'], [0, 'mMaj9', 'i(maj9)', 'the spy chord'], [11, 'dim7', 'vii°7', 'diminished leading chord']]
};
// famous progressions, as semitones above the key root + quality (work in any key)
const PROGS = [
  ['Pop axis  I–V–vi–IV', [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']], 'Thousands of pop songs use these four chords in some rotation.'],
  ['50s doo-wop  I–vi–IV–V', [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']], 'The "Stand By Me" / "Earth Angel" era.'],
  ['Pachelbel  I–V–vi–iii–IV–I–IV–V', [[0, 'maj'], [7, 'maj'], [9, 'min'], [4, 'min'], [5, 'maj'], [0, 'maj'], [5, 'maj'], [7, 'maj']], 'Pachelbel\'s Canon in D (c. 1700): falling bass, endlessly reused.'],
  ['12-bar blues', [[0, '7'], [0, '7'], [0, '7'], [0, '7'], [5, '7'], [5, '7'], [0, '7'], [0, '7'], [7, '7'], [5, '7'], [0, '7'], [7, '7']], 'The blues: all dominant 7ths, so even the home chord itches.'],
  ['Jazz  ii7–V7–Imaj7', [[2, 'm7'], [7, '7'], [0, 'maj7'], [0, 'maj7']], 'The basic move of jazz harmony: each chord\'s root falls a 5th.'],
  ['Royal Road  IVmaj7–V7–iii7–vi', [[5, 'maj7'], [7, '7'], [4, 'm7'], [9, 'min']], 'The "Royal Road" progression that runs through J-pop and anime themes.'],
  ['Neo-soul  ii9–V13–Imaj9–vi9', [[2, 'm9'], [7, '13'], [0, 'maj9'], [9, 'm9']], 'Extended chords moving smoothly: the 9ths and 13ths barely move between chords.'],
  ['Andalusian  i–♭VII–♭VI–V', [[0, 'min'], [10, 'maj'], [8, 'maj'], [7, 'maj']], 'Flamenco\'s descending cadence ("Hit the Road Jack", "Walk Don\'t Run"). Set the key to the minor tonic.'],
  ['Aeolian rock  i–♭VI–♭VII–i', [[0, 'min'], [8, 'maj'], [10, 'maj'], [0, 'min']], 'Minor-key rock anthem motion.'],
  ['Spy line  i–i♯5–i6–i♯5 → i(maj9)', [[0, 'min'], [0, 'ms5'], [0, 'm6'], [0, 'ms5'], [0, 'min'], [0, 'ms5'], [0, 'm6'], [0, 'mMaj9']], 'One voice creeps 5 → ♯5 → 6 → ♯5 over a minor chord, then the Bond chord. Try it in E.'],
  ['Drone shift  I–♭VII–IV–I', [[0, '5'], [10, '5'], [5, '5'], [0, '5']], 'Power chords for a hurdy-gurdy drone feel.']
];
const PULSES = { straight: ['Straight', [1]], offbeat: ['Off-beats (skank)', [0, 1]], tresillo: ['Tresillo 3-3-2', [1, 0, 0, 1, 0, 0, 1, 0]], charleston: ['Charleston', [1, 0, 0, 1, 0, 0, 0, 0]], gallop: ['Gallop', [1, 0, 1, 1]], stutter: ['Stutter', [1, 1, 0, 1, 1, 0, 1, 0]], halftime: ['Half-time', [1, 0, 0, 0]] };
const RATES = [['1/4', 1], ['1/8', .5], ['1/8T', 1 / 3], ['1/16', .25], ['1/8.', .75]];
const STEPLEN = [['1/8', .5], ['1/4', 1], ['1/2', 2], ['1 bar', 4], ['2 bars', 8]];

/* ---------- voices ---------- */
const CHORD_VOICES = {
  pad: ['Warm pad', { wave: 'sawtooth', unison: 2, uniDetune: 10, cutoff: 1800, q: .8, a: .35, d: .6, s: .85, r: .9, level: .32, keytrack: .3 }],
  epiano: ['E-piano', { wave: 'sine', fmRatio: 1, fmIndex: .9, fmEnv: 2.2, a: .002, d: 1.3, s: .25, r: .45, cutoff: 7000, level: .38, keytrack: 0 }],
  organ: ['Organ', { wave: 'custom', harmonics: [1, 1, .6, .7, 0, .4, 0, .5], a: .006, d: .05, s: 1, r: .07, cutoff: 9000, lfoRate: 6.5, lfoPitch: 5, level: .26, keytrack: 0 }],
  strings: ['Strings', { wave: 'sawtooth', unison: 3, uniDetune: 14, cutoff: 3200, a: .55, d: .4, s: .9, r: 1.2, lfoRate: 5, lfoPitch: 6, level: .27, keytrack: .2 }],
  brass: ['Synth brass', { wave: 'sawtooth', unison: 2, uniDetune: 6, cutoff: 650, q: 2, envAmt: 2.2, fa: .06, fd: .35, fs: .3, a: .04, d: .3, s: .8, r: .25, level: .3 }],
  glass: ['Glass bells', { wave: 'sine', fmRatio: 3.5, fmIndex: 1.4, fmEnv: 2, a: .002, d: 1.6, s: 0, r: 1.2, cutoff: 9000, level: .34, keytrack: 0 }],
  guitar: ['Guitar (plucked)', null]
};
const NOTE_VOICES = {
  bass: ['Bass', { wave: 'sawtooth', cutoff: 700, q: 4, envAmt: 1.8, fd: .2, a: .003, d: .3, s: .6, r: .12, level: .6, keytrack: .5, mono: true, glide: .03 }],
  sub: ['Sub', { wave: 'sine', sub: .5, a: .005, d: .1, s: 1, r: .15, cutoff: 900, level: .75, keytrack: 0 }],
  lead: ['Lead', { wave: 'pulse', pw: .3, cutoff: 3000, q: 1.5, a: .01, d: .2, s: .8, r: .2, lfoRate: 5.5, lfoPitch: 12, mono: true, glide: .06, level: .45 }],
  flute: ['Flute', { wave: 'triangle', noise: .14, noiseColor: 'pink', a: .06, d: .2, s: .9, r: .25, lfoRate: 5, lfoPitch: 8, cutoff: 5000, level: .5 }],
  pluck: ['Pluck', null],
  same: ['Same as chords', 'same']
};

const STORE = 'psa:chords:v1';
const DEF = { key: 0, scale: 'major', mode: 'key', rows: ['tri', 'sev', 'spice'], anyRoot: 0, voice: 'epiano', octave: 0, inv: 0, spread: 'close', lead: true, bass: true,
  live: 'hold', strumMs: 28, rate: 1, pattern: 'straight', gate: .55, attack: .01, decay: .12, depth: 1, arpPat: 'up', arpOct: 1,
  bpm: 96, split: false, swap: false, nvoice: 'bass', noct: 0, nkey: true, balance: .5, chorus: .25, verb: .3, echo: .15,
  seq: [], seqLen: 4, stepLen: 3, seqStyle: 'hold' };
let C; try { C = Object.assign({}, DEF, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { C = Object.assign({}, DEF); }
let saveT = 0; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(C)); } catch (e) { /* full */ } }, 250); };

const PARENT = { major: 0, minor: 3, harmonic: 3, dorian: 10, phrygian: 8, mixolydian: 5, lydian: 7 };   // semitones up to the parent major key
const useFlats = () => [5, 10, 3, 8, 1, 6].includes((C.key + PARENT[C.scale]) % 12);
const pcName = pc => (useFlats() ? FLAT : SHARP)[((pc % 12) + 12) % 12];
// letter-based spelling: chromatic chords take the letter of the scale degree they alter (♭VII in C is B♭, not A♯)
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], NATURAL = [0, 2, 4, 5, 7, 9, 11];
const DEG_OF = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];       // semitone offset → scale-degree letter step
const IV_DEG = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6, 12: 0, 13: 1, 14: 1, 15: 2, 17: 3, 18: 3, 19: 2, 20: 5, 21: 5 };
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };
function spellAt(letter, pc) { let d = ((pc - NATURAL[letter]) % 12 + 12) % 12; if (d > 6) d -= 12; return LETTERS[letter] + (ACC[d] ?? ''); }
const keyLetter = () => LETTERS.indexOf(pcName(C.key)[0]);
const rootLetter = st => (keyLetter() + DEG_OF[((st % 12) + 12) % 12]) % 7;
const spellRoot = st => spellAt(rootLetter(st), C.key + st);
const spellTones = c => { const L = rootLetter(c.st), r = C.key + c.st; return chordIv(c).map(i => spellAt((L + (IV_DEG[i] ?? 0)) % 7, r + i)); };
const INTNAME = { 0: 'R', 1: '♭2', 2: '2', 3: '♭3', 4: '3', 5: '4', 6: '♭5', 7: '5', 8: '♯5', 9: '6', 10: '♭7', 11: '7', 12: '8', 13: '♭9', 14: '9', 15: '♯9', 17: '11', 18: '♯11', 19: '3', 20: '♭13', 21: '13' };
// name any stack of intervals that isn't in the table (used for diatonic 9ths)
function genericSym(iv) {
  const has = x => iv.includes(x);
  const third = has(3) ? 'm' : has(4) ? '' : has(5) ? 'sus4' : has(2) ? 'sus2' : '';
  const fifth = has(6) && !has(7) ? '♭5' : has(8) && !has(7) ? '♯5' : '';
  const seventh = has(11) ? 'maj7' : has(10) ? '7' : '';
  const ninth = has(14) ? '9' : has(13) ? '♭9' : has(15) ? '♯9' : '';
  if (third.startsWith('sus')) return seventh + third + (ninth ? 'add' + ninth : '');
  if (seventh && ninth === '9') return third + (seventh === 'maj7' ? (third === 'm' ? '(maj9)' : 'maj9') : '9') + fifth;
  if (seventh) return third + (seventh === 'maj7' && third === 'm' ? '(maj7)' : seventh) + fifth + ninth;
  if (third === 'm' && fifth === '♭5') return '°' + (ninth ? 'add' + ninth : '');
  return third + fifth + (ninth ? 'add' + ninth : '');
}
function matchQuality(iv) { const key = iv.join(','); for (const k in Q) if (Q[k].iv.join(',') === key) return k; return null; }
function diatonic(deg, kind) {
  const sc = SCALES[C.scale][1], at = i => sc[i % 7] + 12 * Math.floor(i / 7), r = at(deg);
  const take = kind === 'tri' ? [0, 2, 4] : kind === 'sev' ? [0, 2, 4, 6] : kind === 'nin' ? [0, 2, 4, 6, 8] : kind === 'add' ? [0, 2, 4, 8] : [0, 2, 4];
  let iv = take.map(i => at(deg + i) - r);
  if (kind === 'sus') iv = [0, 5, 7];
  const qid = matchQuality(iv);
  return { st: sc[deg], q: qid || ('x:' + iv.join(',')), iv, sym: qid ? Q[qid].sym : genericSym(iv) };
}
const chordIv = c => c.q.startsWith('x:') ? c.q.slice(2).split(',').map(Number) : Q[c.q].iv;
const chordSym = c => c.q.startsWith('x:') ? genericSym(chordIv(c)) : Q[c.q].sym;
const chordName = c => spellRoot(c.st) + chordSym(c);
function roman(deg, iv, sym) {
  const minor = iv.includes(3) && !iv.includes(4), dim = iv.includes(6) && !iv.includes(7) && iv.includes(3), aug = iv.includes(8) && !iv.includes(7) && iv.includes(4);
  const r = minor ? ROMAN[deg].toLowerCase() : ROMAN[deg];
  if (dim) return r + (iv.includes(10) ? 'ø7' : iv.includes(9) ? '°7' : '°') + (iv.includes(13) ? '♭9' : '');
  if (aug) return r + '+' + (iv.includes(11) ? 'maj7' : '');
  return r + sym.replace(/^m(?!aj)/, '');
}
A.chords = {};
A.chords.screen = function () {
  A.audio();
  const ctx = A.core.ctx, disposers = [];
  const out = A.nodes.gain(1); out.connect(A.core.bus);
  const an = ctx.createAnalyser(); an.fftSize = 4096; out.connect(an);
  // chord path: synth → pulse gate → chorus → reverb ; notes path: synth → echo → reverb
  const chordFx = new A.Chain(out, { bpm: C.bpm }); const chorusP = chordFx.add('chorus', { rate: .6, depth: .5, mix: C.chorus }); const cVerb = chordFx.add('reverb', { type: 2, decay: 2.6, mix: C.verb });
  const noteFx = new A.Chain(out, { bpm: C.bpm }); const echoP = noteFx.add('delay', { sync: 6, feedback: .35, mix: C.echo }); const nVerb = noteFx.add('reverb', { type: 1, decay: 1.4, mix: C.verb * .7 });
  const chordBus = A.nodes.gain(1 - Math.max(0, C.balance - .5) * 1.6), gate = A.nodes.gain(1); chordBus.connect(gate).connect(chordFx.input);
  const noteBus = A.nodes.gain(1 - Math.max(0, .5 - C.balance) * 1.6); noteBus.connect(noteFx.input);
  let csyn = null, nsyn = null;
  const makeChordSynth = () => { if (csyn) { const o = csyn; o.allOff(); setTimeout(() => o.dispose(), 2500); } const v = CHORD_VOICES[C.voice]; csyn = v[1] ? new A.Synth(chordBus, v[1]) : null; };
  const makeNoteSynth = () => { if (nsyn) { const o = nsyn; o.allOff(); setTimeout(() => o.dispose(), 2500); } const v = NOTE_VOICES[C.nvoice]; nsyn = v[1] === 'same' ? (CHORD_VOICES[C.voice][1] ? new A.Synth(noteBus, Object.assign({}, CHORD_VOICES[C.voice][1], { level: .5 })) : null) : v[1] ? new A.Synth(noteBus, v[1]) : null; };
  makeChordSynth(); makeNoteSynth();
  const holdParam = (p, t) => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); } };
  const gateOpen = (t = ctx.currentTime) => { holdParam(gate.gain, t); gate.gain.setTargetAtTime(1, t, .01); };

  /* ---- voicing ---- */
  let lastVoicing = null;
  function voicing(c) {
    const iv = chordIv(c), rootPc = ((C.key + c.st) % 12 + 12) % 12, root = 48 + 12 * C.octave + rootPc - (rootPc > 6 ? 12 : 0);
    const build = (inv, shift) => {
      let n = iv.map(i => root + i + shift).sort((a, b) => a - b);
      for (let k = 0; k < inv; k++) { n.push(n.shift() + 12); }
      n.sort((a, b) => a - b);
      if (C.spread === 'open' && n.length >= 4) { n[n.length - 2] -= 12; n.sort((a, b) => a - b); }
      if (C.spread === 'wide' && n.length >= 3) { n[1] += 12; n.sort((a, b) => a - b); }
      return n;
    };
    let notes = build(C.inv % iv.length, 0);
    if (C.lead && lastVoicing) {
      let best = Infinity;
      for (let inv = 0; inv < iv.length; inv++) for (const sh of [-12, 0, 12]) {
        const cand = build(inv, sh); const mean = cand.reduce((a, b) => a + b, 0) / cand.length;
        if (mean < 45 + 12 * C.octave || mean > 72 + 12 * C.octave) continue;
        const cost = cand.reduce((s, x) => s + Math.min(...lastVoicing.map(l => Math.abs(l - x))), 0) + lastVoicing.reduce((s, l) => s + Math.min(...cand.map(x => Math.abs(l - x))), 0) * .5;
        if (cost < best) { best = cost; notes = cand; }
      }
    }
    while (notes[notes.length - 1] > 88) notes = notes.map(x => x - 12);
    while (notes[0] < 40) notes = notes.map(x => x + 12);
    lastVoicing = notes.slice();
    const bassNote = C.bass ? root - 12 + (root - 12 < 31 ? 12 : 0) : null;
    return { notes, bass: bassNote, rootPc, pcs: iv.map(i => (rootPc + i) % 12) };
  }

  /* ---- sounding chords ---- */
  const sounding = new Map();  // pointerId → {ids, c, v}
  let display = null;         // last chord shown
  let strumDown = true;
  function startChord(c, t = ctx.currentTime, dur = null, style = C.live) {
    const v = voicing(c), all = v.bass != null ? [v.bass, ...v.notes] : v.notes.slice();
    show(c, v);
    const order = style === 'strum' && !strumDown ? all.slice().reverse() : all;
    if (style === 'strum') strumDown = !strumDown;
    const gap = style === 'strum' ? C.strumMs / 1000 : C.voice === 'guitar' ? .018 : 0;
    if (!csyn) { order.forEach((n, i) => A.pluck(n, t + i * gap, chordBus, { dur: dur || 2.5, velocity: .55 })); return { ids: [], v, c }; }
    if (style === 'stab') dur = dur || .18;
    if (dur) { order.forEach((n, i) => csyn.play(n, Math.max(.05, dur - i * gap), { time: t + i * gap, velocity: .8 })); return { ids: [], v, c }; }
    return { ids: order.map((n, i) => csyn.noteOn(n, { time: t + i * gap, velocity: .8 })), v, c };
  }
  function stopChord(s, t = ctx.currentTime) { if (s && csyn) s.ids.forEach(id => csyn.noteOff(id, { time: t + .01 })); }

  /* ---- display: name, notes, intervals, keyboard, tension ---- */
  const nameEl = h('div', { class: 'cg-name' }, '—'), subEl = h('div', { class: 'cg-sub' }, 'Tap a chord'), whyEl = h('p', { class: 'cg-why' });
  const tensionEl = h('div', { class: 'meter cg-tension' }, h('i'));
  const kb = h('canvas', { class: 'cv cg-kb' });
  const heldNotes = new Set();
  const kbPlot = V.plot(kb, (c2, w, hh) => {
    const lo = 36, hi = 84, whites = []; for (let m = lo; m <= hi; m++) if (![1, 3, 6, 8, 10].includes(m % 12)) whites.push(m);
    const ww = w / whites.length, on = new Set(display ? display.all : []);
    c2.fillStyle = '#071818'; c2.fillRect(0, 0, w, hh);
    whites.forEach((m, i) => { c2.fillStyle = on.has(m) ? '#ffc060' : heldNotes.has(m) ? '#76f9bf' : '#dfe8e2'; c2.fillRect(i * ww + 1, 0, ww - 2, hh - 2); if (m % 12 === 0) V.label(c2, 'C' + (m / 12 - 1), i * ww + 2, hh - 5, '#3a5550'); });
    for (let m = lo; m <= hi; m++) if ([1, 3, 6, 8, 10].includes(m % 12)) { const i = whites.findIndex(x => x > m); c2.fillStyle = on.has(m) ? '#e09a2c' : heldNotes.has(m) ? '#3fc98f' : '#10201f'; c2.fillRect(i * ww - ww * .32, 0, ww * .64, hh * .6); }
  });
  disposers.push(V.add(kbPlot));
  const sc = h('canvas', { class: 'cv short' }); disposers.push(V.add(V.scope(sc, () => an, { ms: 30 })));
  function show(c, v) {
    const iv = chordIv(c), all = v.bass != null ? [v.bass, ...v.notes] : v.notes;
    display = { c, all };
    nameEl.textContent = chordName(c); miniName.textContent = chordName(c) + '  ' + spellTones(c).join(' ');
    subEl.textContent = spellTones(c).join(' ') + '  ·  ' + iv.map(i => INTNAME[i] ?? i).join(' ');
    const qd = Q[c.q];
    whyEl.innerHTML = (qd ? qd.why : 'Built from the scale: stack every other note.') + (qd && qd.ref ? '<br><b>Heard in:</b> ' + qd.ref : '');
    // tension: semitones and tritones rub; whole tones a little
    let ten = 0; const pcs = [...new Set(v.pcs)];
    for (let i = 0; i < pcs.length; i++) for (let j = i + 1; j < pcs.length; j++) { const d = Math.min((pcs[i] - pcs[j] + 12) % 12, (pcs[j] - pcs[i] + 12) % 12); ten += d === 1 ? 3 : d === 6 ? 2.2 : d === 2 ? 1 : 0; }
    tensionEl.firstChild.style.width = Math.min(100, ten * 12) + '%'; tensionEl.title = 'Tension ' + ten.toFixed(1);
    kbPlot.mark(); markTones(v.pcs, v.rootPc);
  }

  /* ---- the chord grid ---- */
  const gridEl = h('div', { class: 'cg-grid' });
  function cells() {
    if (C.mode === 'any') return GROUPS.map(g => ({ label: g, items: Object.values(Q).filter(x => x.group === g).map(x => ({ st: ((C.anyRoot - C.key) % 12 + 12) % 12, q: x.id, small: x.ref ? '★' : '' })) }));
    return ROWS.filter(([id]) => C.rows.includes(id)).map(([id, label]) => {
      if (id === 'spice') return { label, items: SPICE[['minor', 'dorian', 'phrygian', 'harmonic'].includes(C.scale) ? 'minor' : 'major'].map(([st, qq, rn, why]) => ({ st, q: qq, small: rn, why })) };
      return { label, items: [0, 1, 2, 3, 4, 5, 6].map(d => { const dc = diatonic(d, id); return { st: dc.st, q: dc.q, small: roman(d, dc.iv, dc.sym) }; }) };
    });
  }
  function renderGrid() {
    gridEl.replaceChildren(...cells().map(row => h('div', { class: 'cg-row' + (C.mode === 'any' ? ' any' : '') }, h('div', { class: 'cg-rowlabel' }, row.label),
      h('div', { class: 'cg-cells' }, ...row.items.map(it => { const nm = chordName(it), b = h('button', { type: 'button', class: 'chord' + (nm.length > 7 ? ' xlong' : nm.length > 5 ? ' long' : ''), 'data-c': JSON.stringify({ st: it.st, q: it.q }), title: it.why || '' }, h('b', null, nm), h('small', null, it.small || '')); return b; })))));
  }
  // multi-touch: press, hold, slide between chords
  const active = new Map();
  const pressChord = (pid, el) => {
    if (active.get(pid)?.el === el) return;
    release(pid);
    const c = JSON.parse(el.dataset.c); el.classList.add('on');
    if (writing) writeStep(c);
    let s;
    if (C.live === 'arp') { const v = voicing(c); show(c, v); s = { ids: [], v, c }; }
    else s = startChord(c, ctx.currentTime, null, C.live === 'pulse' ? 'hold' : C.live);
    active.set(pid, { el, s, c });
    if (C.live === 'pulse' || C.live === 'arp') startLiveClock();
  };
  const release = pid => { const a = active.get(pid); if (!a) return; a.el.classList.remove('on'); stopChord(a.s); active.delete(pid); if (!active.size) { liveClock.on = false; if (!seq.playing) gateOpen(); markTones([], -1); } };
  gridEl.addEventListener('pointerdown', e => { const el = e.target.closest('.chord'); if (!el) return; e.preventDefault(); try { gridEl.setPointerCapture(e.pointerId); } catch (x) { /* */ } A.audio(); pressChord(e.pointerId, el); });
  gridEl.addEventListener('pointermove', e => { if (!active.has(e.pointerId)) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.chord'); if (el && gridEl.contains(el)) pressChord(e.pointerId, el); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) gridEl.addEventListener(ev, e => release(e.pointerId));
  gridEl.addEventListener('contextmenu', e => e.preventDefault());

  /* ---- single-note side ---- */
  const notesBox = h('div', { class: 'cg-notes' });
  let notePads = null, padNotes = [];
  const nheld = new Map();
  function renderNotes() {
    const base = (C.nvoice === 'bass' || C.nvoice === 'sub' ? 36 : 60) + 12 * C.noct + C.key;
    const sc = SCALES[C.scale][1];
    padNotes = C.nkey ? Array.from({ length: 14 }, (_, i) => base + sc[i % 7] + 12 * Math.floor(i / 7)) : Array.from({ length: 12 }, (_, i) => base + i);
    notePads = UI.pads({ notes: padNotes, labels: padNotes.map(n => pcName(n) + (Math.floor(n / 12) - 1)), cls: 'single' + (C.nkey ? ' inkey' : ''),
      onDown: (pid, i) => { const n = padNotes[i]; heldNotes.add(n); kbPlot.mark(); if (!nsyn) A.pluck(n, ctx.currentTime, noteBus, { dur: 1.6, velocity: .8 }); else nheld.set(pid, { id: nsyn.noteOn(n, { legato: nsyn.p.mono && nheld.size > 0 }), n }); },
      onUp: (pid, i) => { const x = nheld.get(pid); heldNotes.delete(padNotes[i]); kbPlot.mark(); if (x) { nsyn.noteOff(x.id); nheld.delete(pid); } },
      onSlide: (pid, i, prev) => { const n = padNotes[i]; heldNotes.delete(padNotes[prev]); heldNotes.add(n); kbPlot.mark(); const x = nheld.get(pid); if (!nsyn) { A.pluck(n, ctx.currentTime, noteBus, { dur: 1.6 }); return; } if (x && nsyn.p.mono) nsyn.noteOn(n, { legato: true, id: x.id }); else { if (x) nsyn.noteOff(x.id); nheld.set(pid, { id: nsyn.noteOn(n), n }); } } });
    const half = Math.ceil(padNotes.length / 2);
    notePads.querySelectorAll('.pad-side').forEach(s => { s.style.gridTemplateColumns = 'repeat(' + half + ', minmax(0, 1fr))'; });
    notesBox.replaceChildren(h('div', { class: 'cg-notes-head' }, h('b', null, 'Notes · ' + NOTE_VOICES[C.nvoice][0]), h('span', { class: 'hint' }, 'green rims = notes in the chord')), notePads);
  }
  function markTones(pcs, rootPc) { if (!notePads) return; notePads.els.forEach((el, i) => { const pc = ((padNotes[i] % 12) + 12) % 12; el.classList.toggle('tone', pcs.includes(pc)); el.classList.toggle('root', pc === rootPc); }); }

  /* ---- pulses & arpeggios (live and in the sequencer) ---- */
  const beat = () => 60 / C.bpm;
  const pulseDur = () => beat() * C.rate;
  function gatePulse(t, on) {
    const g = gate.gain, floor = 1 - C.depth, len = pulseDur() * C.gate;
    holdParam(g, t); g.setValueAtTime(g.value, t);
    if (!on) { g.setTargetAtTime(floor, t, .008); return; }
    g.setValueAtTime(floor, t); g.linearRampToValueAtTime(1, t + Math.min(Math.max(.002, C.attack), len)); g.setValueAtTime(1, t + Math.max(len, C.attack)); g.setTargetAtTime(floor, t + Math.max(len, C.attack), Math.max(.004, C.decay / 4));
  }
  let arpI = 0;
  function arpNote(notes, i) {
    const list = []; for (let o = 0; o < C.arpOct; o++) notes.forEach(n => list.push(n + 12 * o));
    const L = list.length; if (!L) return null;
    if (C.arpPat === 'up') return list[i % L];
    if (C.arpPat === 'down') return list[L - 1 - (i % L)];
    if (C.arpPat === 'updown') { const p = i % Math.max(1, 2 * L - 2); return list[p < L ? p : 2 * L - 2 - p]; }
    if (C.arpPat === 'converge') { const k = i % L, half = k >> 1; return k % 2 ? list[L - 1 - half] : list[half]; }
    return list[Math.floor(Math.random() * L)];
  }
  const pat = () => PULSES[C.pattern][1];
  const liveClock = { on: false, next: 0, i: 0 };
  function startLiveClock() { if (liveClock.on) return; liveClock.on = true; liveClock.i = 0; liveClock.next = ctx.currentTime + .01; }
  function playArp(notes, t) { const n = arpNote(notes, arpI++); if (n == null) return; const d = Math.max(.05, pulseDur() * C.gate); csyn ? csyn.play(n, d, { time: t, velocity: .8 }) : A.pluck(n, t, chordBus, { dur: d * 2, velocity: .7 }); }
  disposers.push(A.clock.add((now, horizon) => {
    // live held chords
    if (liveClock.on && active.size && !seq.playing) {
      while (liveClock.next < horizon) {
        const t = Math.max(liveClock.next, now), p = pat(), on = !!p[liveClock.i % p.length], last = [...active.values()].pop();
        if (C.live === 'pulse') { if (csyn) gatePulse(t, on); else if (on) startChord(last.c, t, pulseDur() * C.gate * 2, 'strum'); }
        if (C.live === 'arp' && on) playArp(last.s.v.notes, t);
        liveClock.i++; liveClock.next += pulseDur();
      }
    }
    if (seq.playing) seqTick(now, horizon);
  }));

  /* ---- chord sequencer: cycle a progression, step your own, pulse through it ---- */
  const seq = { playing: false, start: 0, nextStep: 0, step: 0, nextPulse: 0, pulse: 0 };
  if (!Array.isArray(C.seq)) C.seq = [];
  const stepDur = () => beat() * STEPLEN[C.stepLen][1];
  const stepAt = i => C.seq[((i % C.seqLen) + C.seqLen) % C.seqLen] ?? null;
  function chordAtStep(i) { for (let k = 0; k < C.seqLen; k++) { const s = stepAt(i - k); if (s && s !== 'tie') return s; if (s === null || s === undefined) return null; } return null; }
  const markStep = (ci, at, c, v) => setTimeout(() => { if (!seq.playing) return; strip.querySelectorAll('.stepchip').forEach((ch, j) => ch.classList.toggle('now', j === ci)); if (c && v) show(c, v); }, Math.max(0, (at - ctx.currentTime) * 1000));
  function seqTick(now, horizon) {
    while (seq.nextStep < horizon) {
      const t = Math.max(seq.nextStep, now), i = seq.step, s = stepAt(i), ci = ((i % C.seqLen) + C.seqLen) % C.seqLen;
      if (s && s !== 'tie') {
        let ties = 0; while (ties < C.seqLen - 1 && stepAt(i + 1 + ties) === 'tie') ties++;
        const dur = stepDur() * (1 + ties) - .03;
        const v = C.seqStyle === 'arp' ? (() => { const vv = voicing(s); voiceCache.set(i + ':' + s.st + s.q, vv.notes); return vv; })() : startChord(s, t, dur, C.seqStyle === 'strum' ? 'strum' : 'hold').v;
        markStep(ci, t, s, v);
      } else markStep(ci, t);
      seq.step++; seq.nextStep += stepDur();
    }
    if (C.seqStyle === 'pulse' || C.seqStyle === 'arp') {
      while (seq.nextPulse < horizon) {
        const t = Math.max(seq.nextPulse, now), p = pat(), on = !!p[seq.pulse % p.length];
        const si = Math.floor((seq.nextPulse - seq.start + 1e-4) / stepDur()), cur = chordAtStep(si);
        if (C.seqStyle === 'pulse') { if (csyn) gatePulse(t, on && !!cur); else if (on && cur) startChord(cur, t, pulseDur() * C.gate * 2, 'strum'); }
        if (C.seqStyle === 'arp' && on && cur) playArp(voicingFor(cur, si), t);
        seq.pulse++; seq.nextPulse += pulseDur();
      }
    }
  }
  const voiceCache = new Map();
  const voicingFor = (c, si) => { const k = si + ':' + c.st + c.q; if (!voiceCache.has(k)) { voiceCache.set(k, voicing(c).notes); if (voiceCache.size > 64) voiceCache.delete(voiceCache.keys().next().value); } return voiceCache.get(k); };
  function seqPlay() { seq.playing = true; seq.step = 0; seq.pulse = 0; seq.start = seq.nextStep = seq.nextPulse = ctx.currentTime + .08; lastVoicing = null; voiceCache.clear(); if (C.seqStyle !== 'pulse') gateOpen(); if (!C.seq.slice(0, C.seqLen).some(s => s && s !== 'tie')) UI.toast('The sequence is empty: pick a progression or tap ✎ Write and press chords.', 3200); }
  function seqStop() { seq.playing = false; csyn && csyn.allOff(); gateOpen(); strip.querySelectorAll('.stepchip').forEach(ch => ch.classList.remove('now')); }
  // editing
  let writing = false, sel = 0;
  const hist = [];
  const remember = () => { hist.push(JSON.stringify([C.seq, C.seqLen])); if (hist.length > 60) hist.shift(); };
  function writeStep(c) { remember(); C.seq[sel] = { st: c.st, q: c.q }; sel = (sel + 1) % C.seqLen; save(); renderStrip(); }
  const strip = h('div', { class: 'cg-strip' });
  function renderStrip() {
    strip.replaceChildren(...Array.from({ length: C.seqLen }, (_, i) => { const s = C.seq[i]; return h('button', { type: 'button', class: 'stepchip' + (i === sel && writing ? ' sel' : '') + (s === 'tie' ? ' tie' : !s ? ' rest' : ''), on: { click: () => { sel = i; if (!writing) { writing = true; writeBtn.setAttribute('aria-pressed', 'true'); } renderStrip(); if (s && s !== 'tie') { lastVoicing = null; const r = startChord(s, ctx.currentTime, .6, 'strum'); } } } }, h('small', null, i + 1), h('b', null, s === 'tie' ? '⌒' : s ? chordName(s) : '—')); }));
  }
  const writeBtn = btn('✎ Write', () => { writing = !writing; writeBtn.setAttribute('aria-pressed', String(writing)); renderStrip(); if (writing) UI.toast('Tap a step, then tap chords to fill it. It moves on by itself.'); }, 'btn', { 'aria-pressed': 'false' });
  const progSel = h('select', { 'aria-label': 'Fill with a famous progression', on: { change: e => { const p = PROGS[+e.target.value]; if (!p) return; remember(); C.seq = p[1].map(([st, qq]) => ({ st, q: qq })); C.seqLen = C.seq.length; if (C.stepLen < 3) C.stepLen = 3; stepLenSeg.setValue(C.stepLen); lenCtl.setValue(C.seqLen); sel = 0; save(); renderStrip(); progWhy.textContent = p[2]; e.target.value = ''; } } },
    h('option', { value: '' }, 'Fill with a famous progression…'), ...PROGS.map((p, i) => h('option', { value: i }, p[0])));
  const progWhy = h('p', { class: 'hint' });
  const lenCtl = UI.slider({ label: 'Steps', min: 1, max: 16, step: 1, value: C.seqLen, onInput: v => { C.seqLen = v; sel = Math.min(sel, v - 1); save(); renderStrip(); } });
  const stepLenSeg = UI.segmented({ label: 'Each step lasts', options: STEPLEN.map(([n], i) => [i, n]), value: C.stepLen, onInput: v => { C.stepLen = +v; save(); } });

  /* ---- layout ---- */
  const el = h('div', { class: 'screen chords' });
  const keySel = h('select', { 'aria-label': 'Key', on: { change: e => { C.key = +e.target.value; lastVoicing = null; save(); renderAll(); } } }, ...SHARP.map((n, i) => h('option', { value: i, selected: i === C.key }, n === FLAT[i] ? n : n + '/' + FLAT[i])));
  const scaleSel = h('select', { 'aria-label': 'Scale', on: { change: e => { C.scale = e.target.value; save(); renderAll(); } } }, ...Object.entries(SCALES).map(([k, [n]]) => h('option', { value: k, selected: k === C.scale }, n)));
  const voiceSel = h('select', { 'aria-label': 'Chord voice', on: { change: e => { C.voice = e.target.value; makeChordSynth(); if (C.nvoice === 'same') makeNoteSynth(); save(); } } }, ...Object.entries(CHORD_VOICES).map(([k, [n]]) => h('option', { value: k, selected: k === C.voice }, n)));
  const modeSeg = UI.segmented({ label: 'Chords', options: [['key', 'In key'], ['any', 'Any chord (all the weird ones)']], value: C.mode, onInput: v => { C.mode = v; save(); renderAll(); } });
  const anyRootRow = h('div', { class: 'cg-roots' });
  const renderRoots = () => { anyRootRow.hidden = C.mode !== 'any'; anyRootRow.replaceChildren(...SHARP.map((n, i) => btn(spellRoot(((i - C.key) % 12 + 12) % 12), () => { C.anyRoot = i; save(); renderAll(); }, 'mini seg-b', { 'aria-pressed': String(i === C.anyRoot) }))); };
  const rowToggles = h('div', { class: 'row wrap' });
  const renderRowToggles = () => { rowToggles.hidden = C.mode !== 'key'; rowToggles.replaceChildren(h('span', { class: 'lbl' }, 'Rows:'), ...ROWS.map(([id, label]) => btn(label, () => { C.rows = C.rows.includes(id) ? C.rows.filter(x => x !== id) : ROWS.map(r => r[0]).filter(r => C.rows.includes(r) || r === id); if (!C.rows.length) C.rows = ['tri']; save(); renderAll(); }, 'chip' + (C.rows.includes(id) ? ' on' : '')))); };
  const mini = h('div', { class: 'cg-mini' });
  const miniName = h('b', null, '—');
  const setImmersive = on => { el.classList.toggle('immersive', on); document.body.classList.toggle('immersive', on); if (on) window.scrollTo(0, 0); };
  mini.append(miniName, h('span', { class: 'grow' }), btn('▶ / ■ Sequence', () => seqBtn.set(!seqBtn.isOn()), 'mini'), btn('✕ Exit full screen', () => setImmersive(false), 'mini'));
  const layoutSeg = UI.segmented({ label: 'Layout', options: [[0, 'Chords only'], [1, 'Split: chords + notes']], value: C.split ? 1 : 0, onInput: v => { C.split = !!+v; save(); applyLayout(); } });
  const play = h('div', { class: 'cg-play' }, gridEl, notesBox);
  const applyLayout = () => { play.classList.toggle('split', C.split); play.classList.toggle('swap', C.swap); notesBox.hidden = !C.split; splitOpts.hidden = !C.split; };
  const liveSeg = UI.segmented({ label: 'When you press a chord', options: [['hold', 'Hold'], ['strum', 'Strum'], ['stab', 'Stab'], ['pulse', 'Pulse'], ['arp', 'Arpeggio']], value: C.live, onInput: v => { C.live = v; save(); gateOpen(); } });
  const head = h('section', { class: 'cg-head' },
    h('div', { class: 'cg-selects' }, h('label', null, h('span', { class: 'lbl' }, 'Key'), keySel), h('label', null, h('span', { class: 'lbl' }, 'Scale'), scaleSel), h('label', null, h('span', { class: 'lbl' }, 'Voice'), voiceSel)),
    h('div', { class: 'cg-info' }, h('div', { class: 'cg-namebox' }, nameEl, subEl, h('div', { class: 'cg-tlabel' }, h('span', { class: 'lbl' }, 'tension'), tensionEl)), h('figure', { class: 'view cg-scope' }, sc)),
    h('figure', { class: 'view' }, kb), whyEl);
  const splitOpts = h('div', { class: 'panel cg-splitopts' },
    h('h3', null, 'Notes side'),
    UI.segmented({ label: 'Notes voice', options: Object.entries(NOTE_VOICES).map(([k, [n]]) => [k, n]), value: C.nvoice, onInput: v => { C.nvoice = v; makeNoteSynth(); renderNotes(); save(); } }),
    UI.segmented({ label: 'Notes', options: [[1, 'In key (2 octaves)'], [0, 'Chromatic']], value: C.nkey ? 1 : 0, onInput: v => { C.nkey = !!+v; renderNotes(); save(); } }),
    UI.segmented({ label: 'Octave', options: [[-1, '−1'], [0, '0'], [1, '+1']], value: C.noct, onInput: v => { C.noct = +v; renderNotes(); save(); } }),
    UI.segmented({ label: 'Sides', options: [[0, 'Chords first'], [1, 'Notes first']], value: C.swap ? 1 : 0, onInput: v => { C.swap = !!+v; applyLayout(); save(); } }),
    UI.slider({ label: 'Balance (chords ← → notes)', min: 0, max: 1, step: .01, value: C.balance, onInput: v => { C.balance = v; chordBus.gain.setTargetAtTime(1 - Math.max(0, v - .5) * 1.6, ctx.currentTime, .03); noteBus.gain.setTargetAtTime(1 - Math.max(0, .5 - v) * 1.6, ctx.currentTime, .03); save(); } }),
    UI.slider({ label: 'Echo on notes', min: 0, max: 1, step: .01, unit: '%', value: C.echo, onInput: v => { C.echo = v; echoP.set('mix', v); save(); } }));
  const s = (k, label, min, max, step, unit, log, after) => UI.slider({ label, min, max, step, unit, log, value: C[k], onInput: v => { C[k] = v; after && after(v); save(); } });
  const voicingPanel = h('details', { class: 'panel cg-more' }, h('summary', null, h('b', null, 'Voicing, strum, pulse & arpeggio')),
    UI.segmented({ label: 'Inversion (which note is lowest)', options: [[0, 'Root'], [1, '1st'], [2, '2nd'], [3, '3rd']], value: C.inv, onInput: v => { C.inv = +v; lastVoicing = null; save(); } }),
    UI.segmented({ label: 'Spread', options: [['close', 'Close'], ['open', 'Open (drop-2)'], ['wide', 'Wide']], value: C.spread, onInput: v => { C.spread = v; save(); } }),
    UI.segmented({ label: 'Smooth voice leading (each chord moves as little as possible)', options: [[1, 'On'], [0, 'Off']], value: C.lead ? 1 : 0, onInput: v => { C.lead = !!+v; lastVoicing = null; save(); } }),
    UI.segmented({ label: 'Bass note (root an octave down)', options: [[1, 'On'], [0, 'Off']], value: C.bass ? 1 : 0, onInput: v => { C.bass = !!+v; save(); } }),
    UI.segmented({ label: 'Chord octave', options: [[-1, '−1'], [0, '0'], [1, '+1']], value: C.octave, onInput: v => { C.octave = +v; lastVoicing = null; save(); } }),
    s('strumMs', 'Strum speed (gap between strings)', 5, 120, 1, 'ms'),
    UI.segmented({ label: 'Pulse / arpeggio rate', options: RATES.map(([n], i) => [RATES[i][1], n]), value: C.rate, onInput: v => { C.rate = +v; save(); } }),
    UI.segmented({ label: 'Pulse pattern', options: Object.entries(PULSES).map(([k, [n]]) => [k, n]), value: C.pattern, onInput: v => { C.pattern = v; save(); } }),
    s('gate', 'Gate (how long each pulse stays open)', .05, 1, .01, '%'), s('attack', 'Pulse attack', .001, .5, .001, 's', true), s('decay', 'Pulse decay', .005, 1.5, .005, 's', true), s('depth', 'Pulse depth', 0, 1, .01, '%'),
    UI.segmented({ label: 'Arpeggio pattern', options: [['up', 'Up'], ['down', 'Down'], ['updown', 'Up-down'], ['converge', 'Outside-in'], ['random', 'Random']], value: C.arpPat, onInput: v => { C.arpPat = v; save(); } }),
    UI.segmented({ label: 'Arpeggio octaves', options: [[1, '1'], [2, '2'], [3, '3']], value: C.arpOct, onInput: v => { C.arpOct = +v; save(); } }),
    s('chorus', 'Chorus on chords', 0, 1, .01, '%', false, v => chorusP.set('mix', v)), s('verb', 'Reverb', 0, 1, .01, '%', false, v => { cVerb.set('mix', v); nVerb.set('mix', v * .7); }));
  const seqPanel = h('section', { class: 'panel cg-seq' }, h('h3', null, 'Chord sequencer: cycle, step or pulse'),
    h('p', { class: 'hint' }, 'Cycle a famous progression, write your own steps (⌒ holds the chord before it, — is silence), then choose how it moves: held, strummed, pulsed in a rhythm, or arpeggiated. Melody on the notes side plays over it.'),
    progSel, progWhy, strip,
    h('div', { class: 'row wrap' }, writeBtn,
      btn('— Rest', () => { remember(); C.seq[sel] = null; sel = (sel + 1) % C.seqLen; save(); renderStrip(); }, 'mini'),
      btn('⌒ Hold previous', () => { remember(); C.seq[sel] = 'tie'; sel = (sel + 1) % C.seqLen; save(); renderStrip(); }, 'mini'),
      btn('↶ Undo', () => { const x = hist.pop(); if (!x) return UI.toast('Nothing to undo'); [C.seq, C.seqLen] = JSON.parse(x); lenCtl.setValue(C.seqLen); save(); renderStrip(); }, 'mini'),
      btn('Clear', () => { remember(); C.seq = []; sel = 0; save(); renderStrip(); UI.toast('Cleared. ↶ Undo brings it back.'); }, 'mini danger')),
    lenCtl, stepLenSeg,
    UI.segmented({ label: 'How the sequence moves', options: [['hold', 'Hold (cycle)'], ['strum', 'Strum'], ['pulse', 'Pulse'], ['arp', 'Arpeggio']], value: C.seqStyle, onInput: v => { C.seqStyle = v; if (v !== 'pulse') gateOpen(); save(); } }),
    s('bpm', 'Tempo', 40, 200, 1, 'BPM', false, v => { chordFx.setBpm(v); noteFx.setBpm(v); }),
    h('p', { class: 'hint' }, 'Pulse uses the pattern, rate, gate, attack and decay in "Voicing, strum, pulse & arpeggio" above.'));
  const theory = h('details', { class: 'panel' }, h('summary', null, h('b', null, 'Why chords sound the way they do')),
    h('p', null, 'A chord is several notes whose vibrations add together. When their frequencies make simple ratios (a 5th is 3:2, a major 3rd is about 5:4) many harmonics line up and the sum sounds smooth. A semitone (16:15) or a tritone (45:32) lines up badly: their harmonics beat against each other, and that roughness is what you hear as tension.'),
    h('p', null, 'Major and minor differ by one note: the 3rd. Sevenths add a fourth note a 7th above the root. A ♭7 with a major 3rd makes a tritone, which is why dominant 7ths "want" to resolve. Extensions (9, 11, 13) keep stacking 3rds: the higher you go, the more colour and the less clear the root.'),
    h('p', null, 'The tension meter counts rubbing pairs: semitones count most, tritones next, whole tones a little. Watch it while you press 6/9 (no rubs), then 7♯9 or a cluster.'));
  el.append(mini, head, h('div', { class: 'cg-modes' }, modeSeg, anyRootRow, rowToggles, h('div', { class: 'row wrap' }, btn('⤢ Full-screen play', () => setImmersive(true), 'btn primary'), h('span', { class: 'hint' }, 'Hides everything but the chords (and notes). Best sideways.')), layoutSeg, liveSeg), play, splitOpts, seqPanel, voicingPanel, theory);
  const seqBtn = UI.holdButton('▶ Sequence', seqPlay, seqStop);
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock row' }, seqBtn, btn('Stop all', () => { seqBtn.set(false); csyn && csyn.allOff(); nsyn && nsyn.allOff(); gateOpen(); }, 'btn'))));
  function renderAll() { renderGrid(); renderRoots(); renderRowToggles(); renderNotes(); renderStrip(); }
  renderAll(); applyLayout();
  return { el, dispose() { setImmersive(false); seq.playing = false; liveClock.on = false; disposers.forEach(f => { try { f(); } catch (e) { /* */ } }); csyn && csyn.allOff(); nsyn && nsyn.allOff(); setTimeout(() => { csyn && csyn.dispose(); nsyn && nsyn.dispose(); chordFx.dispose(); noteFx.dispose(); [out, chordBus, noteBus, gate].forEach(A.nodes.off); }, 2500); save(); } };
};
A.chords.Q = Q; A.chords.PROGS = PROGS;
})();
