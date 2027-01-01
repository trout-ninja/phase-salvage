// Play-screen extras: up to 4 drone buttons, up to 4 chord presets, pedal preset slots,
// a metronome and a small kick/snare/hat beat machine. Sounds come from the Academy engine
// (academy-engine.js, academy-pedals.js), attached to the instrument's own AudioContext.
import { harmonyOf, homeThird, toneUp } from './scales.js';
import { isString } from './textures.js';
import { used, remember } from './tidy.js';
import { lost, ready as vaultReady } from './vault.js';
import { GIFT, GIFT_DRONES, GIFT_ARPS, GIFT_DESKS } from './gifts.js';
import { songRefs, songPlace, fitsHere, fitSig, SONG } from './forsong.js';
import { stamp, dated, whenText, newest, JUST, inOrder } from './dates.js';
import { accentsOf, barQuarters, signatureOf, signatureOptions } from './meter.js';
import { makeDrone, droneFreq, DRONE_WAVES, ARP_SOUNDS, setShared } from './drone-engine.js';
import { lockDrone, lockPatch, freeDrone, freePatch, unfree, nameOf as lengthName, part, MOTIONS } from './onbeat.js';
import { makePedal, makeEngine, moveLine, setThin, setTame, setWet, wetNow, makeFactoryPatch, presets, tailDuration, voiceFamilies, voiceFamily, isRetired, onShelf, markedName } from './engine.js';
import { picksOf, setPicks } from './picks.js';
import { savedVoices, copyName, replaceVoices } from './voice-storage.js';
import { heatUp } from './heat.js';
import { openMaker } from './pattern-maker.js';
import { synthKnobs } from './synth-knobs.js';
import { MAX_STEPS, ARP_THEMES, READY, cleanPattern, plainPattern, newPattern, copyPattern, playStep } from './arp-maker.js';
import { differ } from './undo.js';
import { setupBeatClock } from './beatclock.js';
import { askSwitch, inBuild } from './switch.js';
import { rollPanel } from './roll.js';
import { BANDS, bandAt, bandOf, barChords, dronePartials, listen, patchPartials, roughness, toBands, makeContext, score, choose, arpPace } from './ear.js';
import { hearSong } from './bass-fit.js';
import { makeArps, makeSets } from './sets.js';
import { setupAsk } from './ask.js';
import { PARTS as CPARTS, tones, assign, placeChord, linkSheet } from './link.js';
import { WAVE_LIST } from './waves.js';
import { spectrumStrip } from './spectrum.js';
import { soundLab } from './sound-lab.js';
import { makeControls, cleanMoves, laneAt, before, getPath, setPath, movesPanel } from './moves.js';

const A = window.PSA;
const clone = v => JSON.parse(JSON.stringify(v));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { if (performance.now() > fullAt) { fullAt = performance.now() + 60000; dispatchEvent(new Event('phase-full')); } return false; } }; let fullAt = 0;
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const mtof = m => 440 * 2 ** ((m - 69) / 12);
const noteName = m => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
// One list of speeds for everything that keeps time: pulses, arps, chords and echoes.
const DIVS = [['½ note', 2], ['¼ note', 1], ['dotted ⅛', .75], ['⅛', .5], ['⅛ triplet', 1 / 3], ['1/16', .25], ['1/16 triplet', 1 / 6], ['1/32', .125]];

/* ---------- presets ---------- */
const DRONE_PRESETS = {
  'Reactor': { about: 'Saws, grit and a deep sub. It throbs.', voicing: 'fifth', wave: 'sawtooth', unison: 3, beat: .4, cutoff: 520, q: 4, sub: .75, grit: .5, air: .08, width: .8, wander: .5, swell: .5, release: 1.4, osc: { type: 'filter', rate: .16, depth: .45 }, space: .3, size: 3, level: 0.51 },
  'Cathedral': { about: 'Pipe organ in a huge stone room.', voicing: 'power', wave: 'organ', unison: 2, beat: .25, cutoff: 3200, q: 1, sub: .5, grit: .05, air: .12, width: .7, wander: .25, swell: 1.4, release: 2.6, osc: { type: 'none', rate: .2, depth: 0 }, space: .75, size: 7.5, level: 0.53 },
  'War pulse': { about: 'A chopped, growling engine locked to the beat.', voicing: 'octaves', wave: 'pulse', unison: 3, beat: .3, cutoff: 900, q: 6, sub: .8, grit: .65, air: .1, width: .7, wander: .4, swell: .05, release: .5, osc: { type: 'filter', rate: .25, depth: .4 }, pulse: { on: true, div: .5, gate: .45, attack: .004, decay: .2, depth: 1 }, space: .25, size: 2, echo: .25, echoDiv: .75, level: 0.59 },
  'Star arp': { about: 'A glass arpeggio over a soft bed.', voicing: 'seventh', wave: 'choir', unison: 2, beat: .3, cutoff: 1500, q: 1, sub: .4, grit: .05, air: .15, width: .9, wander: .5, swell: 1, release: 2, osc: { type: 'filter', rate: .09, depth: .4 }, arp: { on: true, div: .25, pattern: 'updown', oct: 2, gate: .6, level: .75, only: false, sound: 'glass' }, space: .6, size: 5, echo: .45, echoDiv: .75, level: 0.5 },
  'Night drive': { about: 'A rolling sequence, no pad. Open it up with Intensity.', voicing: 'fifth', wave: 'sawtooth', unison: 2, beat: .2, cutoff: 700, q: 5, sub: .5, grit: .3, air: 0, width: .6, wander: .6, swell: .02, release: .4, osc: { type: 'filter', rate: .06, depth: .5 }, arp: { on: true, div: .25, pattern: 'up', oct: 3, gate: .4, level: .95, only: true, sound: 'pluck' }, space: .35, size: 3, echo: .4, echoDiv: .75, level: 0.87 },
  'Swarm': { about: 'Wide, restless and beating against itself.', voicing: 'cloud', wave: 'sawtooth', unison: 3, beat: 1.1, cutoff: 1400, q: 2, sub: .4, grit: .25, air: .2, width: 1, wander: 1, swell: 2, release: 2.5, osc: { type: 'pan', rate: .11, depth: .5 }, space: .5, size: 5, level: 0.52 },
  'Root and fifth': { about: 'The power-chord drone.', voicing: 'fifth', wave: 'sawtooth', unison: 2, beat: .5, cutoff: 900, q: 1.5, osc: { type: 'filter', rate: .12, depth: .4 }, level: 0.56 },
  'Tanpura': { about: 'The Indian classical drone: fifth, root, root, low root.', voicing: 'tanpura', wave: 'reed', unison: 2, beat: .35, cutoff: 1900, q: 3, sub: .3, wander: .45, osc: { type: 'filter', rate: .25, depth: .35 }, space: .45, level: 0.73 },
  'Hurdy-gurdy buzz': { about: 'A reedy medieval buzz.', voicing: 'power', wave: 'reed', unison: 2, beat: .4, cutoff: 2600, q: 4, grit: .35, osc: { type: 'vibrato', rate: 5.5, depth: .15 }, level: 0.66 },
  'Deep hum': { about: 'Soft and low. Leaves room for your bass.', voicing: 'octaves', wave: 'triangle', unison: 2, beat: .6, cutoff: 700, q: .8, sub: .6, grit: .1, osc: { type: 'tremolo', rate: .3, depth: .25 }, duck: .4, level: 0.52 },
  'Synth shadow': { about: 'No pad. An arp in your synth’s own voice that follows the notes you play.', voicing: 'triad', chase: true, wave: 'triangle', unison: 1, beat: 0, cutoff: 1200, q: 1, sub: 0, grit: 0, air: 0, width: .3, wander: 0, swell: .02, release: 1.2, glide: 0, osc: { type: 'none', rate: .1, depth: 0 }, arp: { on: true, div: .25, pattern: 'updown', oct: 2, gate: .5, level: .8, only: true, sound: 'synth' }, space: .3, size: 3, echo: .25, echoDiv: .75, level: 0.8 },
  // v0.23
  'Monks': { about: 'Low voices holding one vowel in stone.', voicing: 'octaves', wave: 'oh', unison: 3, beat: .15, cutoff: 1700, q: 1.6, sub: .3, grit: .05, air: 0, width: .6, wander: .25, swell: 1.8, release: 2.4, osc: { type: 'vibrato', rate: 3.1, depth: .1 }, space: .6, size: 7, echo: 0, level: 0.46 },
  'Bowed low': { about: 'One long bow on a big string.', voicing: 'root', wave: 'string', unison: 2, beat: .3, cutoff: 2300, q: 1.8, sub: .5, grit: .3, air: 0, width: .3, wander: .55, swell: 1.4, release: 1.2, osc: { type: 'vibrato', rate: 4.6, depth: .16 }, space: .25, size: 2.5, echo: 0, level: 0.75 },
  'Brass dawn': { about: 'Horns stacked in fourths, slowly opening.', voicing: 'fourths', wave: 'brass', unison: 2, beat: .4, cutoff: 700, q: 1.2, sub: .4, grit: .12, air: 0, width: .8, wander: .3, swell: 3, release: 2.5, osc: { type: 'filter', rate: .05, depth: .6 }, space: .4, size: 4, echo: 0, level: 0.64 },
  'Glass harp': { about: 'Wet fingers on wine glasses. Clear and still.', voicing: 'sus2', wave: 'glass', octave: 3, unison: 2, beat: .5, cutoff: 9000, q: .6, sub: 0, grit: 0, air: 0, width: .9, wander: .15, swell: 1.6, release: 3, osc: { type: 'tremolo', rate: .4, depth: .3 }, space: .55, size: 5, echo: .2, echoDiv: 1.5, level: 0.63 },
  'Didgeridoo': { about: 'One buzzing note with a mouth that never stops moving.', voicing: 'root', wave: 'reed', unison: 1, beat: 0, cutoff: 480, q: 9, sub: .6, grit: .35, air: 0, width: .1, wander: .3, swell: .15, release: .4, osc: { type: 'filter', rate: 1.7, depth: .5 }, space: .12, size: 1.5, echo: 0, level: 0.49 },
  'Power grid': { about: 'Mains hum turned up until it bites.', voicing: 'root', wave: 'power', unison: 2, beat: .8, cutoff: 1300, q: 1, sub: .7, grit: .85, air: 0, width: .5, wander: .15, swell: .03, release: .3, osc: { type: 'none', rate: .1, depth: 0 }, space: .1, size: 1.5, echo: 0, level: 0.69 },
  'Storm front': { about: 'A half step rubbing under a wall of saws.', voicing: 'rub', wave: 'sawtooth', unison: 3, beat: 1.7, cutoff: 420, q: 3, sub: .9, grit: .7, air: 0, width: 1, wander: 1, swell: 2.5, release: 3, osc: { type: 'filter', rate: .07, depth: .6 }, space: .45, size: 6, echo: 0, level: 0.61 },
  'Pipework': { about: 'Struck metal humming long after the hit.', voicing: 'fifth', wave: 'metal', unison: 3, beat: 1.3, cutoff: 2600, q: 2, sub: .55, grit: .1, air: 0, width: 1, wander: .8, swell: 1, release: 3.5, osc: { type: 'pan', rate: .07, depth: .6 }, space: .6, size: 7, echo: .15, echoDiv: 1, level: 0.49 },
  'Slow heart': { about: 'A soft thump on every beat. Nothing else.', voicing: 'root', wave: 'triangle', unison: 1, beat: 0, cutoff: 330, q: 1, sub: 1, grit: .3, air: 0, width: 0, wander: 0, swell: .01, release: .3, osc: { type: 'none', rate: .1, depth: 0 }, pulse: { on: true, div: 1, gate: .14, attack: .006, decay: .35, depth: 1 }, space: .1, size: 1.5, echo: 0, level: 0.6 },
  'Gallop': { about: 'Five hits spread over eight steps. It leans forward.', voicing: 'fifth', wave: 'brass', unison: 2, beat: .2, cutoff: 1000, q: 3, sub: .6, grit: .4, air: 0, width: .5, wander: .2, swell: .01, release: .3, osc: { type: 'filter', rate: .1, depth: .35 }, pulse: { on: true, div: .25, gate: .5, attack: .003, decay: .12, depth: 1, euclid: true, k: 5, n: 8, rot: 0 }, space: .15, size: 2, echo: 0, level: 0.7 },
  'Chopped choir': { about: 'Voices cut into eighths with an echo between.', voicing: 'triad', wave: 'choir', octave: 3, unison: 2, beat: .4, cutoff: 3200, q: 1, sub: .1, grit: .1, air: 0, width: .9, wander: .3, swell: .02, release: .6, osc: { type: 'none', rate: .1, depth: 0 }, pulse: { on: true, div: .5, gate: .4, attack: .01, decay: .14, depth: 1 }, space: .35, size: 3, echo: .35, echoDiv: .75, level: 0.74 },
  'Drum roll': { about: 'A growl that speeds up over sixteen hits, then lets go.', voicing: 'root', wave: 'reed', unison: 2, beat: .5, cutoff: 800, q: 4, sub: .8, grit: .55, air: 0, width: .4, wander: .3, swell: .01, release: .3, osc: { type: 'none', rate: .1, depth: 0 }, pulse: { on: true, div: .5, gate: .5, attack: .003, decay: .1, depth: 1, ramp: 'rate', to: 4, over: 16, mode: 'loop' }, space: .2, size: 2, echo: 0, level: 0.68 },
  'Music box': { about: 'No held sound. Small glass notes climbing your chord.', voicing: 'seventh', wave: 'glass', octave: 3, unison: 1, beat: 0, cutoff: 4000, q: 1, sub: 0, grit: 0, air: 0, width: .4, wander: 0, swell: .02, release: 1, osc: { type: 'none', rate: .1, depth: 0 }, arp: { on: true, div: .5, pattern: 'up', oct: 2, gate: .7, level: .85, only: true, sound: 'glass' }, space: .4, size: 3, echo: .2, echoDiv: .75, level: 0.5 },
  'Rain on wires': { about: 'Random plucked strings with an echo behind them.', voicing: 'cloud', wave: 'string', octave: 3, unison: 2, beat: .2, cutoff: 1300, q: 1.5, sub: 0, grit: 0, air: 0, width: .7, wander: .5, swell: .02, release: 1, osc: { type: 'pan', rate: .3, depth: .6 }, arp: { on: true, div: 1 / 3, pattern: 'random', oct: 3, gate: .4, level: .9, only: true, sound: 'wave' }, space: .5, size: 5, echo: .5, echoDiv: .75, level: 0.74 },
  'Engine idle': { about: 'A needle-thin motor ticking over, very low.', voicing: 'root', wave: 'pulse8', octave: 1, unison: 3, beat: .6, cutoff: 1100, q: 2, sub: .5, grit: .5, air: 0, width: .5, wander: .5, swell: .3, release: .8, osc: { type: 'tremolo', rate: 6.5, depth: .55 }, space: .15, size: 2, echo: 0, level: 0.93 },
  // v0.27: built from synth voices
  'Saw cathedral': { about: 'A chainsaw under a choir, in a stone room.', layers: [{ ref: 'f:Chainsaw', up: 0, level: 0.6, pan: 0 }, { ref: 'f:Morning Choir', up: 7, level: 0.6, pan: -0.3 }, { ref: 'f:Silk Strings', up: 12, level: 0.5, pan: 0.4 }], voicing: 'root', wave: 'triangle', octave: 2, own: 0, sub: 0, grit: 0, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 2600, q: 0.7, swell: 1.6, release: 2.6, osc: { type: 'filter', rate: .09, depth: .5 }, space: 0.65, size: 7, echo: 0, level: 0.55 },
  'Iron monks': { about: 'Low monks with metal breathing behind them.', layers: [{ ref: 'f:Low Monks', up: 0, level: 0.8, pan: 0 }, { ref: 'f:Humming', up: 12, level: 0.5, pan: -0.4 }, { ref: 'f:Rust Bloom', up: 7, level: 0.4, pan: 0.4 }], voicing: 'root', wave: 'triangle', octave: 2, own: 0, sub: 0, grit: 0.25, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 8000, q: 0.7, swell: 1.2, release: 1.8, osc: { type: 'none', rate: .1, depth: 0 }, space: 0.5, size: 6, echo: 0, level: 0.54 },
  'Beast asleep': { about: 'A growl that breathes in and out.', layers: [{ ref: 'f:Snarling Dog', up: 0, level: 0.7, pan: 0 }, { ref: 'f:Heartbeat Sub', up: 0, level: 0.6, pan: 0 }, { ref: 'f:Soft Breather', up: 12, level: 0.4, pan: 0.3 }], voicing: 'root', wave: 'triangle', octave: 1, own: 0, sub: 0, grit: 0.35, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 1500, q: 2, swell: 0.6, release: 1.8, osc: { type: 'tremolo', rate: .25, depth: .55 }, space: 0.2, size: 2.5, echo: 0, level: 0.74 },
  'Ladder to heaven': { about: 'Seven saws stacked in fifths, opening slowly.', layers: [{ ref: 'f:Fat Ladder', up: 0, level: 0.6, pan: 0 }, { ref: 'f:Seven Saws', up: 7, level: 0.45, pan: -0.5 }, { ref: 'f:Seven Saws', up: 12, level: 0.4, pan: 0.5 }, { ref: 'f:Morning Choir', up: 19, level: 0.35, pan: 0 }], voicing: 'root', wave: 'triangle', octave: 2, own: 0, sub: 0, grit: 0, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 1800, q: 0.7, swell: 2, release: 3, osc: { type: 'filter', rate: .09, depth: .5 }, space: 0.5, size: 6, echo: 0, level: 0.68 },
  'Campfire': { about: 'Real strings struck once a bar over a soft organ.', layers: [{ ref: 'f:Real Upright', up: 0, level: 0.7, pan: 0, every: 4 }, { ref: 'f:Nylon Guitar', up: 12, level: 0.6, pan: -0.4, every: 2 }, { ref: 'f:Velvet Organ', up: 0, level: 0.3, pan: 0.2 }], voicing: 'root', wave: 'triangle', octave: 2, own: 0, sub: 0, grit: 0, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 8000, q: 0.7, swell: 0.05, release: 1.8, osc: { type: 'none', rate: .1, depth: 0 }, space: 0.25, size: 2, echo: 0, level: 0.95 },
  'Desert road': { about: 'A sitar every two beats with a steady low reed.', layers: [{ ref: 'f:Real Sitar', up: 0, level: 0.7, pan: 0.3, every: 2 }, { ref: 'f:Melodica', up: 0, level: 0.35, pan: -0.2 }, { ref: 'f:Pipe Bass', up: -12, level: 0.4, pan: 0 }], voicing: 'root', wave: 'triangle', octave: 3, own: 0, sub: 0, grit: 0, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.3, cutoff: 8000, q: 0.7, swell: 0.2, release: 1.8, osc: { type: 'none', rate: .1, depth: 0 }, space: 0.45, size: 5, echo: 0, level: 0.95 },
  'Night train': { about: 'Chopped saws and a chugging low end.', layers: [{ ref: 'f:Reese Bass', up: 0, level: 0.7, pan: 0 }, { ref: 'f:Trance Gate', up: 12, level: 0.4, pan: 0.4 }, { ref: 'f:Slow Tide', up: 7, level: 0.4, pan: -0.4 }], voicing: 'root', wave: 'triangle', octave: 2, own: 0, sub: 0, grit: 0, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 2200, q: 2, swell: 0.1, release: 0.8, osc: { type: 'filter', rate: .09, depth: .5 }, space: 0.35, size: 4, echo: 0.25, level: 0.74, echoDiv: 0.75, pulse: { on: true, div: .5, gate: .6, attack: .006, decay: .15, depth: .7 } },
  'Frozen lake': { about: 'Ice, frost and breath a long way up.', layers: [{ ref: 'f:Ice Field', up: 0, level: 0.6, pan: -0.4 }, { ref: 'f:Paper Kite', up: 7, level: 0.5, pan: 0.4 }, { ref: 'f:Morning Choir', up: -12, level: 0.35, pan: 0 }], voicing: 'root', wave: 'triangle', octave: 3, own: 0, sub: 0, grit: 0, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 8000, q: 0.7, swell: 1.8, release: 3, osc: { type: 'pan', rate: .12, depth: .6 }, space: 0.7, size: 8, echo: 0, level: 0.62 },
  'Bad signal': { about: 'A broken speaker arguing with a morse key.', layers: [{ ref: 'f:Broken Speaker', up: 0, level: 0.65, pan: 0 }, { ref: 'f:Morse', up: 12, level: 0.3, pan: 0.5 }, { ref: 'f:Buzz Bomb', up: 0, level: 0.45, pan: -0.3 }], voicing: 'root', wave: 'triangle', octave: 2, own: 0, sub: 0, grit: 0.3, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 3000, q: 0.7, swell: 0.05, release: 0.5, osc: { type: 'none', rate: .1, depth: 0 }, space: 0.2, size: 2, echo: 0, level: 0.62 },
  'Glass engine': { about: 'A deep motor with glass running over it.', layers: [{ ref: 'f:Bulldozer', up: 0, level: 0.6, pan: 0 }, { ref: 'f:Scatter Glass', up: 12, level: 0.45, pan: 0.3 }, { ref: 'f:Dub Sub', up: 0, level: 0.6, pan: 0 }], voicing: 'fifth', wave: 'triangle', octave: 2, own: 0, sub: 0, grit: 0, air: 0, beat: 0, unison: 1, width: 0.4, wander: 0.15, cutoff: 3400, q: 0.7, swell: 0.6, release: 1.8, osc: { type: 'none', rate: .1, depth: 0 }, space: 0.4, size: 4, echo: 0.3, level: 0.43, arp: { on: true, div: .25, pattern: 'updown', oct: 2, gate: .5, level: .5, only: false, sound: 'glass' }, echoDiv: 0.75 },
};
// How the ready-made drones are listed.
Object.assign(DRONE_PRESETS, GIFT_DRONES);
const DRONE_KINDS = [[GIFT, Object.keys(GIFT_DRONES)], ['Built from synths, low to high', ['Beast asleep', 'Glass engine', 'Night train', 'Iron monks', 'Campfire', 'Bad signal', 'Saw cathedral', 'Ladder to heaven', 'Desert road', 'Frozen lake']], ['Deepest', ['Slow heart', 'Deep hum', 'Drum roll', 'Engine idle', 'Bowed low']], ['Low', ['Storm front', 'Cathedral', 'Tanpura', 'Star arp', 'Reactor']], ['Low middle', ['Didgeridoo', 'Gallop', 'War pulse', 'Power grid', 'Hurdy-gurdy buzz']], ['Middle', ['Brass dawn', 'Night drive', 'Swarm', 'Glass harp', 'Root and fifth', 'Music box']], ['High', ['Monks', 'Pipework', 'Chopped choir', 'Rain on wires']], ['Follows your synth', ['Synth shadow']]];
// [name, semitones from the root]. Scale voicings are worked out from the key instead.
const DRONE_VOICINGS = {
  fifth: ['Root + 5th', [0, 7]], root: ['Root only', [0]], octaves: ['Octaves', [0, 12, 24]], power: ['Power', [0, 7, 12]], triad: ['Chord in key', 'triad'], seventh: ['7th in key', 'seventh'], cloud: ['9th cloud', 'ninth'],
  sus2: ['Sus2', [0, 7, 14]], sus4: ['Sus4', [0, 5, 7, 12]], fourths: ['Stacked 4ths', [0, 5, 10, 15]], tanpura: ['Tanpura', [-5, 0, 0, -12]], rub: ['Half-step rub', [0, 1, 7]], own: ['My own', null]
};
const ARP_PATTERNS = [['up', 'Up'], ['down', 'Down'], ['updown', 'Up-down'], ['random', 'Random'], ['pedal', 'Root between'], ...READY.map(p => [p.id, p.name])];
const ARP_DIVS = DIVS;
const ARP_FIXED = ARP_PATTERNS.length;   // the ones you draw come after these
const NO_SHAPE = { bright: 0, res: 0, attack: 0, release: 0, echo: 0, verb: 0, heat: 0 };
const ARP_BLANK = { name: '', on: false, latch: false, div: .25, pattern: 'up', oct: 1, gate: .55, fill: true, chord: 'triad', swing: 0, barLock: true, fade: 1.5, voice: '', level: 1, shape: NO_SHAPE, copy: null, octave: 0 };   // voice '': nothing in it yet, so it makes no sound
const divName = v => (ARP_DIVS.find(x => Math.abs(x[1] - v) < .001) || DIVS.find(x => Math.abs(x[1] - v) < .001) || ['?'])[0].replace(' note', '').replace(' triplet', 'T').replace('dotted ', '').replace(/^⅛$/, '⅛') + (Math.abs(v - .75) < .001 ? '.' : '');
const nextDiv = v => { const list = DIVS.map(x => x[1]), i = list.findIndex(x => Math.abs(x - v) < .001); return list[(i + 1) % list.length]; };
const droneBase = (name = 'Drone') => ({
  name, follow: true, chase: false, ride: false, shift: 0, octave: 2, note: 40, voicing: 'fifth', voices: [0, 7], third: false, wave: 'sawtooth', unison: 2, beat: .5, cutoff: 900, q: 1.5,
  sub: .45, grit: .2, air: .08, width: .6, wander: .35, glide: .3, intensity: .5, duck: 0, barLock: true,
  swell: 1.2, release: 1.6, osc: { type: 'filter', rate: .12, depth: .4 },
  pure: false, pulse: { on: false, div: .5, gate: .5, attack: .01, decay: .15, depth: 1, trig: 'clock', ramp: 'none', to: .1, over: 16, mode: 'bounce', euclid: false, k: 5, n: 8, rot: 0, chance: 1 },
  arp: { on: false, div: .25, pattern: 'up', oct: 2, gate: .5, level: .7, only: false, sound: 'pluck' },
  level: .65, space: .35, size: 4, echo: .12, echoDiv: .75
});
// Fill in whatever an older drone was made without. Its own notes, sound and level stay.
// What a pulse ramp can move: [name, lowest, highest, step, where it heads to begin with].
const RAMPS = { none: ['Nothing'], gate: ['The gap', .02, 1, .01, .08], attack: ['The attack (s)', .001, .6, .001, .4], decay: ['The decay (s)', .005, 1.5, .005, 1], rate: ['The speed (× faster)', .25, 8, .05, 4] };
// The settings of pulse number i, or null when that pulse is skipped.
function pulseAt(p, i, slot = i) {
  const n = Math.max(1, p.over | 0), c = i % (2 * n), f = p.mode === 'once' ? Math.min(1, i / n) : p.mode === 'loop' ? i % n / n : c < n ? c / n : 2 - c / n, mix = (a, b) => a + (b - a) * f;
  const out = { gate: p.gate, attack: p.attack, decay: p.decay, depth: p.depth, speed: 1, plays: true };
  if (p.ramp === 'rate') out.speed = mix(1, p.to); else if (p.ramp !== 'none') out[p.ramp] = mix(p[p.ramp], p.to);
  if (p.hits?.length) out.plays = !!p.hits[(slot % p.hits.length + p.hits.length) % p.hits.length];
  else if (p.euclid) { const N = Math.max(1, p.n | 0), k = Math.min(p.k | 0, N), s = ((slot + (p.rot | 0)) % N + N) % N; out.plays = Math.floor(s * k / N) !== Math.floor((s - 1) * k / N); }
  if (p.chance < 1 && Math.random() >= p.chance) out.plays = false; return out;
}
// The synth sounds that live inside a drone's arp, by their id.
const owned = new Map(), packSound = p => { const s = JSON.stringify({ ...p, bpm: 0 }); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; const id = h.toString(36); owned.set(id, p); return { sound: 'o:' + id, own: p }; };
// at: the tempo its old speeds in Hz are read at. told: hears about a speed that was put on the beat.
let told = null; const lockAt = { bpm: 100 };
function fullDrone(d, at = lockAt.bpm) {
  if (!d) return null; const b = droneBase(d.name), old = !d.voicing;
  const out = Object.assign(b, d, { osc: Object.assign(b.osc, { sync: 0 }, d.osc), pulse: Object.assign(b.pulse, d.pulse), arp: Object.assign(b.arp, d.arp) });
  if (out.arp.own && out.arp.sound?.[0] === 'o') owned.set(out.arp.sound.slice(2), out.arp.own); if (old) { out.voicing = 'own'; out.level = Math.min(1, Math.sqrt(Math.max(0, d.level ?? .45)) * .97); } return lockDrone(out, at, told ? (hz, len) => told(out, hz, len) : null);
}
// The drone you last had in the old Drone Lab, as one of these.
function oldLabDrone() {
  const D = read('psa:drone:v1', null), on = (D?.voices || []).filter(v => v.on); if (!on.length) return null;
  const a = on[0], p = D.pulse || {}, div = { 0: 4, 1: 2, 2: 1, 3: .5, 4: .25, 5: 2 / 3, 6: 1 / 3 }[p.sync] || .5, pulsed = on.some(v => v.pulse) && p.source !== 'off';
  return fullDrone(Object.assign(droneBase('My old drone'), { follow: false, note: clamp(D.root || 38, 24, 60), voicing: 'own', voices: on.slice(0, 5).map(v => v.st), wave: a.wave || 'sawtooth', unison: a.unison || 1, cutoff: a.cutoff || 900, q: a.q || 1.5, pure: !!D.just, beat: Math.abs(on.find(v => v.beat)?.beat || 0), wander: clamp((a.drift || 0) / 1.5, 0, 1), sub: .2, grit: .05, swell: 1.2, release: 1.6,
    osc: { type: 'none', rate: .1, depth: 0 }, space: clamp(D.verb ?? .45, 0, 1), size: clamp(D.verbDecay || 6, 1, 9), echo: clamp(D.echo ?? .25, 0, 1),
    pulse: { on: pulsed, div, gate: p.gate ?? .5, attack: clamp(p.attack ?? .01, .001, .6), decay: clamp(p.decay ?? .15, .005, 1.5), depth: p.depth ?? 1, trig: (p.source || 'clock').replace('drums:', ''), ramp: p.ramp || 'none', to: p.ramp === 'rate' ? 4 : p.rampTo ?? .1, over: clamp(p.rampOver || 16, 2, 64), mode: p.rampMode || 'bounce', euclid: !!p.euclid, k: p.k || 5, n: p.n || 8, rot: p.rot || 0, chance: p.prob ?? 1 } }));
}
const madeFrom = name => { if (name === 'My old drone') return oldLabDrone(); const { about, ...p } = clone(DRONE_PRESETS[name]); return fullDrone(Object.assign(droneBase(name), p), 100); };
// Three drones that belong together, or fight on purpose. shift: semitones above the key's root; 'third' picks the third that fits the key.
const DRONE_SETS = {
  'Stone chapel': { about: 'Hum on the root, organ on the fifth, voices on the third.', kind: 'good', drones: [['Deep hum', { octave: 2 }], ['Cathedral', { voicing: 'root', shift: 7, level: .42 }], ['Cathedral', { name: 'Choir third', wave: 'choir', voicing: 'root', octave: 3, shift: 'third', level: .4 }]] },
  'Engine room': { about: 'A growl, a chopped pulse and a wide shimmer on the octave.', kind: 'good', drones: [['Reactor', { voicing: 'root' }], ['War pulse', { voicing: 'root', shift: 7 }], ['Swarm', { voicing: 'fifth', octave: 3, level: .3 }]] },
  'Raga morning': { about: 'Tanpura, a reed on the fifth and slow glass.', kind: 'good', drones: [['Tanpura', {}], ['Hurdy-gurdy buzz', { voicing: 'root', shift: 7, level: .4 }], ['Star arp', { voicing: 'fifth', octave: 3, level: .4 }]] },
  'Night highway': { about: 'A soft floor, a rolling sequence and air on top.', kind: 'good', drones: [['Deep hum', {}], ['Night drive', { level: .7 }], ['Swarm', { voicing: 'root', octave: 3, shift: 7, level: .3 }]] },
  'Open sky': { about: 'Root, fifth and ninth. Wide and undecided.', kind: 'good', drones: [['Root and fifth', { voicing: 'root' }], ['Cathedral', { voicing: 'root', shift: 7, level: .42 }], ['Star arp', { voicing: 'root', octave: 3, shift: 2, level: .45, arp: { on: false } }]] },
  'Monastery': { about: 'Low voices, a bowed fifth and glass above.', kind: 'good', drones: [['Monks', {}], ['Bowed low', { shift: 7, level: .5 }], ['Glass harp', { voicing: 'root', shift: 'third' }]] },
  'Machine shop': { about: 'Mains hum, a galloping fifth and small glass notes.', kind: 'good', drones: [['Power grid', {}], ['Gallop', { voicing: 'root', shift: 7 }], ['Music box', {}]] },
  'Horn line': { about: 'Brass on the root and third over a heartbeat.', kind: 'good', drones: [['Slow heart', {}], ['Brass dawn', { voicing: 'root', shift: 7 }], ['Brass dawn', { name: 'Brass third', voicing: 'root', octave: 3, shift: 'third', level: .4 }]] },
  'Bad weather': { about: 'A storm, a pipe a tritone up and strings falling through it.', kind: 'rub', drones: [['Storm front', {}], ['Pipework', { voicing: 'root', shift: 6 }], ['Rain on wires', { voicing: 'root' }]] },
  'Half-step grind': { about: 'Two saws one half step apart. Tense and ugly.', kind: 'rub', drones: [['Reactor', { voicing: 'root' }], ['Root and fifth', { name: 'Half step up', voicing: 'root', shift: 1 }], ['Deep hum', { octave: 1 }]] },
  'Devil’s interval': { about: 'Root against tritone, with a pulse in between.', kind: 'rub', drones: [['Cathedral', { voicing: 'root' }], ['Hurdy-gurdy buzz', { name: 'Tritone buzz', voicing: 'root', shift: 6, level: .45 }], ['War pulse', { voicing: 'root', level: .4 }]] },
  'Haunted cluster': { about: 'Three neighbours crowding one note.', kind: 'rub', drones: [['Swarm', { voicing: 'root' }], ['Cathedral', { name: 'Ghost above', wave: 'choir', voicing: 'root', octave: 3, shift: 1, level: .4 }], ['Tanpura', { name: 'Ghost below', voicing: 'root', octave: 2, shift: 11, level: .5 }]] },
  'Seasick twins': { about: 'The same note three times, beating at three speeds.', kind: 'rub', drones: [['Root and fifth', { name: 'Twin 1', voicing: 'own', voices: [0, 0], beat: 1.2 }], ['Reactor', { name: 'Twin 2', voicing: 'own', voices: [0, 0], beat: 3.1 }], ['Deep hum', { name: 'Twin 3', voicing: 'own', voices: [0, 0], octave: 3, beat: 3.9 }]] }
};
const setFrom = name => DRONE_SETS[name].drones.map(([n, x]) => { const d = madeFrom(n), { arp, ...rest } = x; Object.assign(d, rest); if (arp) Object.assign(d.arp, arp); return d; });
// A sound without its name, for telling whether it has been saved.
const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v;
const sig = o => { const { name, saved, when, ...rest } = o || {}; return JSON.stringify(sortKeys(rest)); };
const CHORD_SOUNDS = {
  epiano: ['E-piano', { wave: 'sine', fmRatio: 1, fmIndex: .9, fmEnv: 2.2, a: .002, d: 1.3, s: .25, r: .45, cutoff: 7000, level: .34, keytrack: 0 }],
  pad: ['Warm pad', { wave: 'sawtooth', unison: 2, uniDetune: 10, cutoff: 1800, q: .8, a: .35, d: .6, s: .85, r: .9, level: .26, keytrack: .3 }],
  organ: ['Organ', { wave: 'custom', harmonics: [1, 1, .6, .7, 0, .4, 0, .5], a: .006, d: .05, s: 1, r: .07, cutoff: 9000, lfoRate: 6.5, lfoPitch: 5, level: .22, keytrack: 0 }],
  strings: ['Strings', { wave: 'sawtooth', unison: 3, uniDetune: 14, cutoff: 3200, a: .55, d: .4, s: .9, r: 1.2, lfoRate: 5, lfoPitch: 6, level: .22, keytrack: .2 }],
  brass: ['Synth brass', { wave: 'sawtooth', unison: 2, uniDetune: 6, cutoff: 650, q: 2, envAmt: 2.2, fa: .06, fd: .35, fs: .3, a: .04, d: .3, s: .8, r: .25, level: .26 }],
  glass: ['Glass bells', { wave: 'sine', fmRatio: 3.5, fmIndex: 1.4, fmEnv: 2, a: .002, d: 1.6, s: 0, r: 1.2, cutoff: 9000, level: .3, keytrack: 0 }],
  pluck: ['Plucked guitar', null]
};
const CHORD_PRESETS = {
  'Pop strum': { type: 'triad', sound: 'pluck', style: 'strum', octave: 3 },
  'Neo-soul 7ths': { type: 'seventh', sound: 'epiano', style: 'hold', octave: 3 },
  'Arp machine': { type: 'triad', sound: 'glass', style: 'arp', rate: .25, arp: 'updown', arpOct: 2, octave: 4 },
  'Pulse pad': { type: 'triad', sound: 'pad', style: 'pulse', rate: .5, gate: .45, octave: 3 },
  'Power stabs': { type: 'power', sound: 'brass', style: 'stab', octave: 3 },
  'One-pad band': { type: 'seventh', sound: 'epiano', style: 'hold', octave: 3, smooth: false, each: true, parts: [{ sound: 'f:Dub Sub', level: .9, octave: -1, mode: 'pulse', div: 1, gate: .8 }, { mode: 'hold', level: .8 }, { sound: 'f:Nylon Pluck', mode: 'pulse', div: .5, wait: .5, gate: .5, pan: -.5 }, { sound: 'f:Glass Bell', octave: 1, mode: 'pulse', div: .75, gate: .3, level: .6, pan: .5 }] },
  'Four-chord loop': { type: 'triad', sound: 'epiano', style: 'strum', octave: 3, seq: { on: true, degrees: [1, 5, 6, 4], beats: 4 } }
};
const chordBase = (name = 'Chords') => ({
  name, type: 'triad', sound: 'epiano', octave: 3, smooth: true, style: 'hold', rate: .5, arp: 'up', arpOct: 1, gate: .55, strumMs: 28,
  each: false, parts: [], zone: 'top', withBass: false, seq: { on: false, degrees: [1, 5, 6, 4], beats: 4 }, level: .8, space: .3
});
const BEAT_PRESETS = {
  'Rock': { meter: 4, res: 8, kick: [1, 0, 0, 0, 1, 1, 0, 0], snare: [0, 0, 1, 0, 0, 0, 1, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1] },
  'Four on the floor': { meter: 4, res: 8, kick: [1, 0, 1, 0, 1, 0, 1, 0], snare: [0, 0, 1, 0, 0, 0, 1, 0], hat: [0, 1, 0, 1, 0, 1, 0, 1] },
  'Funk': { meter: 4, res: 16, kick: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  'Half-time': { meter: 4, res: 8, kick: [1, 0, 0, 0, 0, 1, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1] },
  'Boom bap': { meter: 4, res: 16, kick: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1] },
  'One drop': { meter: 4, res: 8, kick: [0, 0, 0, 0, 1, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0], hat: [0, 1, 0, 1, 0, 1, 0, 1] },
  'Waltz 3/4': { meter: 3, res: 8, kick: [1, 0, 0, 0, 0, 0], snare: [0, 0, 1, 0, 1, 0], hat: [1, 1, 1, 1, 1, 1] },
  '6/8 roll': { meter: 3, res: 8, kick: [1, 0, 0, 0, 0, 1], snare: [0, 0, 0, 1, 0, 0], hat: [1, 1, 1, 1, 1, 1] },
  '12/8 blues': { meter: 6, res: 8, kick: [1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0], snare: [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0], hat: [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1] },
  '7/8 drive': { meter: 3.5, res: 8, kick: [1, 0, 0, 0, 1, 0, 0], snare: [0, 0, 1, 0, 0, 0, 1], hat: [1, 1, 1, 1, 1, 1, 1] },
  '5/4 stomp': { meter: 5, res: 8, kick: [1, 0, 0, 1, 0, 0, 1, 0, 0, 0], snare: [0, 0, 1, 0, 0, 0, 0, 0, 1, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  'Empty': { meter: 4, res: 8, kick: [0, 0, 0, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 0, 0, 0, 0], hat: [0, 0, 0, 0, 0, 0, 0, 0] }
};
const PEDAL_STARTERS = {
  'Dub echo': [['delay', { sync: .75, feedback: .55, mix: .45 }], ['reverb', { room: 1, decay: 2.4, mix: .28 }]],
  'Fuzz growl': [['drive', { amount: .78, mode: 1, tone: 2600, mix: .8 }]],
  'Auto-wah funk': [['filter', { cutoff: 800, resonance: 7, env: .85 }]],
  'Space chorus': [['chorus', { rate: .5, depth: .7, mix: .5 }], ['reverb', { room: 1, decay: 3.4, mix: .34 }]],
  'Surf tremolo': [['tremolo', { rate: 6, depth: .75 }], ['reverb', { room: 0, decay: 1.6, mix: .35 }]],
  'Tight and punchy': [['compressor', { threshold: -30, ratio: 6, attack: .005, release: .12, output: 6 }], ['eq', { low: 4, mid: -3, freq: 700, high: 2 }]],
  'Reverse wash': [['delay', { mode: 1, time: .5, feedback: .4, mix: .5 }], ['reverb', { room: 1, decay: 4, mix: .4 }]]
};

/* ---------- small DOM helpers ---------- */
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function button(text, onClick, cls = '') { const b = el('button', cls, text); b.type = 'button'; if (onClick) b.onclick = onClick; return b; }
function slider(label, min, max, step, value, onInput, fmt = v => String(+(+v).toFixed(3))) {
  const wrap = el('label', 'px-slider'), head = el('span', 'px-label', label), out = el('output', '', fmt(value)), input = el('input');
  input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = value;
  input.oninput = () => { out.textContent = fmt(input.value); onInput(+input.value); };
  head.append(out); wrap.append(head, input); return wrap;
}
function choice(label, options, value, onChange) {
  const wrap = el('label', 'px-choice'), s = el('select');
  wrap.append(el('span', 'px-label', label), s);
  for (const [v, t] of options) { const o = new Option(t, v); if (String(v) === String(value)) o.selected = true; s.add(o); }
  s.onchange = () => onChange(s.value); return wrap;
}
function toggle(label, value, onChange) {
  const wrap = el('label', 'px-toggle'), c = el('input'); c.type = 'checkbox'; c.checked = !!value;
  c.onchange = () => onChange(c.checked); wrap.append(c, ' ' + label); return wrap;
}
// Grey a control that can't do anything right now, and say what it is waiting for.
function dim(node, idle, why) { if (idle) { node.classList.add('px-idle'); node.append(el('small', 'px-why', why)); } return node; }
function longPress(btn, onLong, ms = 550) {
  let timer = 0, fired = false;
  btn.addEventListener('pointerdown', () => { fired = false; timer = setTimeout(() => { fired = true; onLong(); }, ms); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => clearTimeout(timer));
  btn.addEventListener('click', e => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}

// Scenes read from storage or an older file: keep what makes sense.
const MAX_SCENES = 6;
const cleanScenes = list => (Array.isArray(list) ? list : []).filter(s => s && typeof s.name === 'string' && s.patch?.layers?.length === 2 && Array.isArray(s.drones) && s.keyArp && s.beats?.kick).slice(0, MAX_SCENES).map(s => ({ ...s, name: s.name.slice(0, 16), at: (Array.isArray(s.at) ? s.at : []).filter(Number.isFinite) }));
export function setupPlayExtras({ api, playArp, rowHost, labHost, slotsHost, takes }) {
  const SEATS = [0, 1, 2, 3];   // four drones
  let drones = read('phase:drones', []);
  let chords = read('phase:chord-presets', [null, null, null, null]);
  let beats = Object.assign(clone(BEAT_PRESETS.Rock), { name: 'Rock', swing: 0, level: .75, click: .6 }, read('phase:beats', {}));
  let pedalSlots = read('phase:pedal-slots', [null, null, null, null]);
  if (!Array.isArray(drones)) drones = []; drones = SEATS.map(i => drones[i] || null);
  if (!Array.isArray(chords) || chords.length !== 4) chords = [null, null, null, null];
  // Sounds whose old speed in Hz was put on the beat, so you can see which and take any of them back.
  let snaps = read('phase:on-beat', null); const firstSnaps = !snaps; snaps = Array.isArray(snaps) ? snaps : []; const noteSnap = (kind, name, hz, len) => { if (!snaps.some(x => x.kind === kind && x.name === name)) snaps.push({ kind, name, hz: +(+hz).toFixed(3), len }); };
  if (firstSnaps) told = (d, hz, len) => noteSnap('drone', d.name, hz, len); drones = drones.map(x => fullDrone(x)); told = null;
  const splitState = () => ({ lead: split.lead ?? null, chord: split.chord || '', arpToo: !!split.arpToo, v51: true, when: split.when, follows: split.follows, before: split.before, on: split.on, sel: split.sel, hold: split.hold, act: split.act, sung: split.sung, own: split.own, link: split.link, auto: split.auto, group: split.group, picked: split.picked, roots: split.roots, octs: split.octs });
  const split = Object.assign({ on: false, sel: 0, hold: false, own: true, link: 'exact', roots: [] }, read('phase:drone-split', {}));
  // Before v0.22 a ×3 switch chose between one drone and all of them, and a second one said how they move.
  const LINK_NAMES = ['fit', 'exact', 'same', 'key', 'chord', 'major', 'minor', 'seventh', 'sus4', 'sus2', 'power'], oldSplit = () => { if (!Array.isArray(split.act)) split.act = SEATS.map(i => split.three && split.link !== 'off' ? !!drones[i] : i === split.sel); delete split.three; if (!Array.isArray(split.sung)) split.sung = []; if (!split.v51) { split.v51 = true; if ((split.when || 'each') === 'each' && !drones.some(d => d?.chase || d?.ride) && !Object.values(split.follows || {}).some(Boolean)) split.when = 'fit'; } if (![1, 2, 3].includes(split.group)) split.group = Math.min(3, Math.max(1, split.act.filter((on, i) => on && drones[i]).length)); if (!Array.isArray(split.picked)) split.picked = SEATS.filter(i => split.act[i]); if (!LINK_NAMES.includes(split.link)) split.link = 'exact'; }; oldSplit();
  // roots: the note you gave each drone, or null while it follows the key. octs: its octave setting at that moment.
  // Notes saved before v0.20 weren't always ones you picked, so those start over.
  split.roots = SEATS.map(i => split.octs && Number.isFinite(split.roots?.[i]) ? split.roots[i] : null); split.octs = SEATS.map(i => split.octs?.[i] ?? null);
  const place = (i, m) => { split.roots[i] = m; split.octs[i] = drones[i]?.octave ?? null; };
  const keyArp = Object.assign({}, { ...ARP_BLANK, ...read('phase:key-arp', {}) });
  // Putting a whole arp on: the second arp comes along only if that one had a second arp. Before v0.81 an arp nobody had touched played your synth; now it is empty.
  const untouched = a => a.voice === 'synth' && !a.name && !a.on && !a.latch && sig({ ...a, voice: '', second: undefined }) === sig(ARP_BLANK);
  function fillArp(a) { delete keyArp.second; Object.assign(keyArp, clone(ARP_BLANK), a?.voice == null && a?.pattern ? { voice: 'synth' } : {}, a || {}); if (!keyArp.second) delete keyArp.second; }
  function settleArp() { if (untouched(keyArp)) keyArp.voice = ''; if (!keyArp.second) delete keyArp.second; }
  if (!read('phase:arp-v81', false)) { write('phase:arp-v81', true); settleArp(); }
  keyArp.shape = { ...NO_SHAPE, ...keyArp.shape };
  // Patterns you drew. Both kinds of arp and Moves can use them.
  let patterns = (read('phase:arp-patterns', []) || []).map(cleanPattern).filter(Boolean);
  // Beats you drew for a drone are here too, so one pattern works in every menu. On an arp, each hit takes the next note.
  let beatsMine = (read('phase:beat-patterns', []) || []).filter(b => b && typeof b.name === 'string' && Array.isArray(b.hits) && b.hits.length); const saveBeats = () => { write('phase:beat-patterns', beatsMine); listPatterns(); };
  const beatAsPattern = b => { let k = 0; return cleanPattern({ id: 'm:b' + b.id.slice(2), name: b.name, n: b.hits.length, s: b.hits.map(h => ({ r: h ? [k++ % 3] : [], o: 0, a: 0, t: 0 })) }); }, beatPats = () => beatsMine.filter(b => !patterns.some(p => p.id === 'm:b' + b.id.slice(2))).map(beatAsPattern).filter(Boolean);
  const hitsOf = p => p.s.slice(0, p.n).map(x => +!!x.r.length);
  // Yours lead every list, the newest first.
  let readyPats = null; function listPatterns() { readyPats ||= ARP_PATTERNS.slice(0, ARP_FIXED); ARP_PATTERNS.splice(0, Infinity, ...[...patterns].reverse().map(p => [p.id, '✎ ' + p.name]), ...beatPats().reverse().map(p => [p.id, '✎ ' + p.name]), ...readyPats); } listPatterns();
  /* A saved sound knows its pattern by name tag. So a pattern you change gets a new tag, and the old one stays on this shelf: what you saved keeps playing what you saved. */
  let shelf = (read('phase:pattern-shelf', []) || []).map(cleanPattern).filter(Boolean);
  const patBody = p => JSON.stringify([p.n, p.s.slice(0, p.n)]), patTag = p => { let h = 5381; const s = patBody(p); for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return 'm:v' + h.toString(36) + p.n; };
  function shelve(p) { if (!p || !p.s.slice(0, p.n).some(x => x.r.length)) return; const b = patBody(p); if (shelf.some(x => x.id === p.id && patBody(x) === b)) return; shelf = [clone(p), ...shelf].slice(0, 150); write('phase:pattern-shelf', shelf.map(x => ({ ...x, s: x.s.slice(0, x.n) }))); }
  const patternOf = id => patterns.find(p => p.id === id) || shelf.find(p => p.id === id) || READY.find(p => p.id === id) || beatPats().find(p => p.id === id), ownPat = id => typeof id === 'string' && id.startsWith('m:') ? patternOf(id) : null, knowsPat = id => ARP_PATTERNS.some(p => p[0] === id) || !!ownPat(id);
  const patUsers = () => [keyArp, keyArp.second, ...drones.map(d => d?.arp)].filter(Boolean);
  const savePatterns = () => { write('phase:arp-patterns', patterns); listPatterns(); };
  if (!Array.isArray(pedalSlots) || pedalSlots.length !== 4) pedalSlots = [null, null, null, null];
  // Putting an earlier state back on, for undo. Where a drone is playing, it carries on.
  function wearDrones(next) {
    const old = drones, on = live.map(Boolean); SEATS.forEach(i => { if (JSON.stringify(old[i]) !== JSON.stringify(next[i]) && on[i] && (!next[i] || next[i].name !== old[i]?.name)) droneOff(i, true); });
    drones = SEATS.map(i => fullDrone(next[i])); SEATS.forEach(i => { if (drones[i] && on[i] && JSON.stringify(old[i]) !== JSON.stringify(next[i])) void droneOn(i, null, true); if (!drones[i]) split.act[i] = false; });
    if (!drones[split.sel]) split.sel = Math.max(0, drones.findIndex(Boolean)); save(); renderRow(); drawKeys(); renderLab(); renderScreen();
  }
  const undoDrones = () => api.undo();
  const arpData = () => { const { on, latch, ...rest } = keyArp; return rest; };
  function wearArpData(a) { a = clone(a); for (const [x, y] of [[a, keyArp], [a.second, keyArp.second]]) if (x?.voice === 'synth' && y?.voice === 'copy' && y.copy?.lent) { x.voice = 'copy'; x.copy = clone(y.copy); } const { on, latch } = keyArp; for (const k of Object.keys(keyArp)) delete keyArp[k]; Object.assign(keyArp, clone(ARP_BLANK), clone(a), { on, latch }); if (!keyArp.second) delete keyArp.second; keyArp.shape = { ...NO_SHAPE, ...a.shape }; for (const x of [keyArp, keyArp.second]) if (x && !knowsPat(x.pattern)) x.pattern = 'up'; if (arpOwn) arpOwn.gain.value = keyArp.level; if (arpOwn2) { if (keyArp.second) arpOwn2.gain.value = keyArp.second.level; else { arpOwn2.mute(); last2 = null; } } forget(); arpNext = next2 = -1; save(); renderRow(); renderLab(); api.redrawSynth?.(); }
  const ARP_SAYS = [['Pattern', a => ARP_PATTERNS.find(p => p[0] === a.pattern)?.[1] || 'another'], ['Speed', a => divName(a.div)], ['Chord', a => a.chord], ['Octaves', a => a.oct], ['Octave', a => (a.octave > 0 ? '+' : '') + (a.octave || 0)], ['Note length', a => Math.round(a.gate * 100) + '%'], ['Volume', a => Math.round(100 * Math.sqrt(a.level ?? 1)) + '%'], ['Swing', a => Math.round((a.swing || 0) * 100) + '%'], ...[['bright', 'Brightness'], ['res', 'Resonance'], ['attack', 'Fade in'], ['release', 'Fade out'], ['echo', 'Echo'], ['verb', 'Reverb'], ['heat', 'Intensity']].map(([k, n]) => [n, a => Math.round((a.shape?.[k] || 0) * 100) + '%']), ['Sound', a => JSON.stringify([a.voice, a.voice === 'copy' ? a.copy : 0])]];
  function sayArp(a, b) {
    const one = (x, y) => (x.name || '') !== (y.name || '') ? (x.name || 'Plain arp') + ' → ' + (y.name || 'plain arp') : differ(ARP_SAYS, x, y).replace(/^Sound \[.*$/, 'Sound'), first = one(a, b); if (first) return first;
    const x = a.second, y = b.second; if (!x !== !y) return y ? 'added arp 2' : 'removed arp 2'; return x ? 'arp 2 ' + (one(x, y) || (!!x.mute !== !!y.mute ? y.mute ? 'off' : 'on' : 'setting')) : 'a setting';
  }
  function sayDrones(a, b) {
    const i = SEATS.find(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])), x = a[i], y = b[i], n = b.filter(Boolean).length > 1 ? i + 1 + ': ' : ''; if (SEATS.filter(k => a[k]?.name !== b[k]?.name).length > 1) return b.some(Boolean) ? 'a whole set' : 'cleared'; if (!x) return n + 'Added ' + y.name; if (!y) return n + 'Removed ' + x.name; if (x.name !== y.name) return n + x.name + ' → ' + y.name;
    return n + (differ(Object.values(QUICK).map(([name, c]) => [name, null, c]).map(([name, , c]) => [name, d => { const k = Object.keys(QUICK).find(q => QUICK[q][1] === c), v = c.get ? c.get(d) : d[k]; if (c.options) return typeof c.options === 'function' ? v : c.options.find(o => String(o[0]) === String(v))?.[1] ?? v; return (c.fmt || (z => Math.round(z * 100) + '%'))(+v); }]), x, y) || 'a setting');
  }
  const undoParts = {
    arp: { name: 'Arp', get: arpData, put: wearArpData, say: sayArp, keep(a) { for (const x of [a, a.second]) if (x && needsSave('arp', x)) keepArp(x); }, swapped(a, b) { for (const [x, y] of [[a, b], [a.second, b.second]]) if (x && x.name !== y?.name && needsSave('arp', x)) keepArp(x); } },
    drones: { name: 'Drone', get: () => drones, put: wearDrones, say: sayDrones, keep(l) { for (const d of l) if (d && needsSave('drone', d)) remember('drone', d); }, swapped(a, b) { SEATS.forEach(i => { if (a[i] && a[i].name !== b[i]?.name && needsSave('drone', a[i])) remember('drone', a[i]); }); } }
  };
  // Each drone, each arp, the chords and the beat pass a point of their own, so each can be recorded by itself.
  const taps = new Map(), tap = (key, dest) => { let g = taps.get(key); if (!g || g.context !== core.ctx) { g = core.ctx.createGain(); g.connect(dest); taps.set(key, g); } return g; };
  const save = () => { write('phase:drones', drones); write('phase:chord-presets', chords); write('phase:beats', beats); write('phase:pedal-slots', pedalSlots); write('phase:drone-split', splitState()); write('phase:key-arp', keyArp); api.undoNote?.('arp'); api.undoNote?.('drones'); };
  const key = () => api.getKey();
  const bpm = () => clamp(Number(api.songTempo?.()) || 96, 30, 300);

  /* ---------- audio graph: everything here runs on the instrument's context ---------- */
  let core = null, building = null, core0 = null, round = null;
  // Taming: limiters, room for the synth, and turning drones down as you add more. Off, nothing is held back: what you set is what you hear.
  // Either way everything meets at one soft ceiling (masterOut), so parts that are fine alone don't break up when they add together.
  let tame = read('phase:tame', false) === true; setTame(tame); setWet(+read('phase:wet', 1) || 0);
  function ceiling() { if (!core0 || !round) return; const { bus, limiter, master } = core0, end = api.masterOut(); for (const [a, b] of [[bus, limiter], [bus, round]]) try { a.disconnect(b); } catch { /* not joined */ } master.disconnect(); round.disconnect(); if (tame) { bus.connect(limiter); master.connect(end); } else bus.connect(round).connect(end); }
  function setTaming(v) { tame = !!v; write('phase:tame', tame); setTame(tame); ceiling(); roomClear(); balance(); api.status?.(tame ? 'Taming is on: loud moments are pulled down for you.' : 'Taming is off. Nothing is held back.'); }
  let wetLater = 0; function setWetness(v) { setWet(v); live.forEach((r, i) => { if (r) droneRefresh(i, .05); }); clearTimeout(wetLater); wetLater = setTimeout(() => write('phase:wet', wetNow()), 250); }
  async function sound() {
    if (core) { if (api.ctx()?.state !== 'running') await api.audio(); return core; }
    // Only ever one of these: a second one would leave takes listening to the wrong one.
    return building ||= buildSound().finally(() => { building = null; });
  }
  async function buildSound() {
    await api.audio(); const ctx = api.ctx(); A.attach(ctx); core0 = A.core; round = ctx.createGain(); round.gain.value = 1.04; ceiling();
    // Takes capture this before its level, so the Drone slider never changes a recording.
    const out = A.nodes.gain(1), loud = A.nodes.gain(api.droneVolume?.() ?? 1); out.connect(loud).connect(A.core.bus);
    const droneOut = A.nodes.gain(1);
    // Room for the synth: these three step the drones back only where the synth's note lives. The rest of the drone stays up.
    const eq = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = 0; return b; };
    const room = { low: eq('lowshelf', 160, 1), mid: eq('peaking', 330, .6), top: eq('highshelf', 1500, 1) }; droneOut.connect(room.low).connect(room.mid).connect(room.top).connect(out);
    const chordFx = new A.Chain(out, { bpm: bpm() }); const chordVerb = chordFx.add('reverb', { type: 1, decay: 2.2, mix: .3 }); let chordLine = true;
    // The chord reverb only runs while chords are in play.
    const chordOn = on => { if (on !== chordLine) { chordLine = on; if (on) chordFx.output.connect(out); else chordFx.output.disconnect(out); } }; chordOn(false);
    const beatBus = A.nodes.gain(1); beatBus.connect(out);
    // The metronome is for your ears only, so it skips the bus that takes and bounces capture.
    const clickBus = A.nodes.gain(1); clickBus.connect(A.core.bus);
    core = { ctx, out, loud, droneOut, room, chordFx, chordVerb, chordOn, beatBus, clickBus };
    if (fit.always) roomMove(1, 45, ctx.currentTime);
    api.warmIdeas?.();
    return core;
  }
  /* room for the synth */
  const fit = Object.assign({ room: .6, always: false }, read('phase:fit', {})), roomHeld = new Map(); let roomNote = 45;
  function roomMove(amount, midi, t) {
    if (!core) return; const r = tame ? clamp(+fit.room || 0, 0, 1) * amount : 0, f = 440 * 2 ** ((midi - 69) / 12), tc = amount ? .012 : .16, put = (p, v, c) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, c); };
    if (amount) { roomNote = midi; put(core.room.low.frequency, clamp(f * 1.7, 90, 320), .012); put(core.room.mid.frequency, clamp(f * 3.5, 220, 1400), .012); }
    /* only a low note needs the low end: a high arp leaves the drones' bass alone */ put(core.room.low.gain, -15 * r * clamp(1 - Math.log2(f / 110) / 1.2, 0, 1), tc); put(core.room.mid.gain, -8 * r, tc); put(core.room.top.gain, 2 * r, tc);
  }
  function noteStruck(id, midi, at = null, len = 0) {
    live.forEach((x, i) => { if (x && drones[i]?.duck) x.eng.dip(drones[i].duck); }); if (!core || !Number.isFinite(midi)) return;
    if (at == null) { chase(midi, 'synth'); roomHeld.set(id, midi); roomMove(1, midi, now()); return; }
    roomMove(1, midi, Math.max(at, now())); if (!fit.always && !roomHeld.size) for (const p of [core.room.low.gain, core.room.mid.gain, core.room.top.gain]) p.setTargetAtTime(0, Math.max(at, now()) + len + .06, .16);
  }
  // Drones that follow the synth take their root from the note you play, in their own octave.
  // "When I play" decides for all drones at once; one drone can have its own answer in split.follows.
  let chasedAt = -999, chasedTo = null; const WHEN = { fit: '🔗 Drones make the chord', low: 'Drone 1 stays, others follow', all: 'Everyone follows', stay: 'All drones stay', each: 'As set in Build' };
  const FOLLOWS = { '': 'Same as the menu', note: 'The note I play, synth or arp', chord: 'The chord I play, synth or arp', key: 'The song’s key', stay: 'Stays put', p0: 'Chord: root', p1: 'Chord: 3rd', p2: 'Chord: 5th', p3: 'Chord: 7th', p4: 'Chord: 9th' };
  /* A drone can also follow one thing only: the synth, the arp, or another drone. Saved with the rest as 'synth:note', 'd0:chord' and so on. */
  const OWN_LEAD = /^(synth|arp|d[0-3]):(note|chord)$/, whoOf = i => OWN_LEAD.exec(split.follows?.[i] || '')?.[1] || '', lastFrom = {}, tapped = [], ledT = [];
  const leadName = w => w[0] === 'd' ? 'Drone ' + (+w[1] + 1) : w === 'arp' ? 'Arp' : 'Synth';
  // Would drone i end up following itself?
  const circles = (i, who) => { for (let n = 0; n < 5 && who[0] === 'd'; n++) { if (+who[1] === i) return true; who = whoOf(+who[1]); } return false; };
  function leadChoices(i) { return ['synth', 'arp', ...made().filter(j => j !== i).map(j => 'd' + j)].filter(w => !circles(i, w)).map(w => ['Only ' + (w[0] === 'd' ? leadName(w).toLowerCase() : 'the ' + w), [[w + ':note', leadName(w) + ': same note'], [w + ':chord', leadName(w) + ': in harmony']]]); }
  const followShort = v => { const m = OWN_LEAD.exec(v || ''); return m ? leadName(m[1]).replace('Drone', 'Dr') + (m[2] === 'chord' ? ' ♫' : '') : FOLLOW_SHORT[v || '']; };
  const tracks = v => v === 'note' || v === 'chord' || !!CPARTS[v] || /^(synth|arp):/.test(v || ''), followsArp = () => made().some(i => tracks(split.follows?.[i])) || (split.when === 'each' || !split.when ? made().some(i => drones[i].chase) : split.when !== 'stay' && !droneLed());
  function followArp(on) {
    if (on) { const b = split.before || {}; split.when = b.when && !['stay', 'each'].includes(b.when) ? b.when : 'fit'; split.follows = { ...(b.follows || {}) }; split.lead = null; delete split.before; save(); showWhen(); if (keyArpHeld.size) chase([...keyArpHeld.values()].pop(), 'arp'); }
    else { if (followsArp() || Object.values(split.follows || {}).includes('key')) split.before = { when: split.when, follows: clone(split.follows || {}) }; split.when = 'stay'; split.lead = null; split.follows = Object.fromEntries(Object.entries(split.follows || {}).filter(([, v]) => v !== 'key' && !tracks(v))); clearTimeout(relinkT); save(); showWhen(); }
    renderRow(); renderScreen(); api.drawLive?.(); api.status?.(on ? 'The drones follow what you play.' : 'The drones stay put. Their own buttons still play notes and chords.');
  }
  function setFollow(i, v) { split.follows = { ...split.follows, [i]: v }; if (split.lead === i && !inLink(i)) split.lead = null; if (!whoOf(i)) split.sung[i] = false; save(); showWhen(); relink(); }
  // who moved to midi: bring along the drones that follow only that. In harmony, its note is the root and they share out the rest of the chord.
  function follow(who, midi) {
    const list = SEATS.filter(i => live[i] && drones[i] && live[i].mine == null && whoOf(i) === who && !circles(i, who)); if (!list.length) return;
    const same = list.filter(i => split.follows[i].endsWith('note')), chord = list.filter(i => !same.includes(i)), go = [];
    for (const i of same) { let m = raised(12 * Math.floor(homeOf(i) / 12) + ((midi % 12) + 12) % 12); if (m - homeOf(i) > 7 && m - 12 >= lowest()) m -= 12; split.sung[i] = false; go.push([i, m]); }
    if (chord.length) { const type = split.chord || 'triad', seats = [{ i: 'lead', lead: true, reg: midi }, ...chord.map(i => ({ i, reg: homeRoot(drones[i]), part: null }))], fixed = [...go.map(x => x[1]), ...SEATS.filter(i => live[i] && !list.includes(i) && 'd' + i !== who).map(i => live[i].root)];
      for (const i of chord) split.sung[i] = true; go.push(...placeChord(seats, assign(seats, type), tones(t => chordIntervals(midi, { type: t }), type), midi, { low: Math.max(24, lowest()), fixed }).filter(x => x[0] !== 'lead')); }
    moveTo(go);
  }
  const catchUp = who => { if (who[0] !== 'd') { if (lastFrom[who] != null) follow(who, lastFrom[who]); return; } const run = live[+who[1]]; if (run) follow(who, run.turn?.root ?? run.root); };
  // Drone k has a new note. A drone started by itself also looks for the one it follows.
  function ledBy(k, fresh = false) { clearTimeout(ledT[k]); ledT[k] = setTimeout(() => { catchUp('d' + k); }, 0); if (fresh && whoOf(k) && performance.now() - (tapped[k] ?? -1e9) > 400) setTimeout(() => catchUp(whoOf(k)), 0); }
  // together: the arp's octave buttons take arp 2 and the drones along. range: a drone that follows stays in the octave its buttons show.
  const octs = { together: false, range: true, ...read('phase:octaves', {}) };
  function setOcts(k, on) { octs[k] = !!on; write('phase:octaves', octs); if (k === 'range') relink(); renderRow(); renderScreen(); api.drawArp?.(); api.drawLive?.(true); api.status?.(k === 'together' ? on ? 'The arp takes arp 2 and the drones along when it changes octave.' : 'Every octave button moves only its own part.' : on ? 'Drones stay in their own octave while they follow.' : 'Drones go to the nearest note, in any octave.'); }
  // The same note, inside the octave that starts at base.
  const foldIn = (m, base) => raised(base + (((m - base) % 12) + 12) % 12);
  function inRange(i, m, own = false) { if (!octs.range) return m; const h = homeRoot(drones[i]), p = own ? null : placedOn(i); return foldIn(m, p == null ? h : h + 12 * Math.floor((p - h) / 12)); }
  const homeOf = i => placedOn(i) ?? homeRoot(drones[i]), roughly = (a, b) => { const lo = Math.min(a, b), d = Math.abs(a - b), c = d % 12; return !d ? 4 : (lo < 50 && d < 7 ? 5 : lo < 60 && d < 3 ? 5 : 0) + (!c ? 2 : c < 3 || c > 9 ? 1.5 : 0); };
  // The nearest notes of the chord for these drones, together: little movement, no mud, no two on the same note, and never far from home.
  function settle(list, tones, fixed, root = 0) {
    const picks = list.map(i => { const home = raised(homeOf(i)), was = live[i]?.root ?? home, out = []; for (let m = Math.max(24, lowest(), home - 7); m <= Math.min(88, Math.max(home + 7, root ? root + 19 : 0)); m++) { const t = tones.indexOf(m % 12); if (t >= 0) out.push([m, [0, .6, 1, 2, 2, 2][t] + Math.abs(m - was) * .12 + fixed.reduce((s, x) => s + roughly(m, x), 0) + (m < root ? 4 : 0)]); } return out.length ? out : [[home, 9]]; });
    let best = null, low = 1e9; const walk = (k, got, c) => { if (c >= low) return; if (k === picks.length) { low = c; best = [...got]; return; } for (const [m, own] of picks[k]) walk(k + 1, [...got, m], c + own + got.reduce((s, x) => s + roughly(m, x), 0)); }; walk(0, [], 0); return list.map((i, k) => [i, best[k]]);
  }
  const tonesOf = (midi, type) => { const pc = [...new Set(chordIntervals(midi, { type }).map(x => (midi + x) % 12))]; return [pc[0], ...(pc[2] != null ? [pc[2]] : []), ...pc.slice(1).filter((_, n) => n !== 1)]; };
  /* linked drones: see link.js. In "fit" the notes you play lead, or the drone in split.lead does. */
  const droneLed = () => split.when === 'fit' && Number.isInteger(split.lead) && !!drones[split.lead], inLink = i => { const r = split.follows?.[i] || ''; return !r || r === 'chord' || !!CPARTS[r]; }, linkType = () => split.chord || keyArp.chord || 'triad'; let linkNow = null, typeWas = null;
  // list: the drones of the chord. held: the first one leads and has exactly this note.
  function formChord(midi, list, held = false, fixed = []) {
    const type = linkType(), T = tones(t => chordIntervals(midi, { type: t }), type), seats = list.map((i, n) => ({ i, lead: held && !n, reg: homeRoot(drones[i]), part: CPARTS[split.follows?.[i]] ? +split.follows[i][1] : null })), parts = assign(seats, type);
    linkNow = { root: midi, type, parts }; for (const i of list) split.sung[i] = list.length > 1; return placeChord(seats, parts, T, midi, { low: Math.max(24, lowest()), fixed });
  }
  function moveTo(list) { chasedAt = performance.now(); for (const [i, to] of list) if (live[i]) { const m = droneLed() && i === split.lead ? to : inRange(i, to); if (raised(m) !== live[i].root) void droneOn(i, m, true).catch(e => api.status?.(e.message)); else droneRefresh(i, .1); } }
  // src: 'synth' or 'arp', whichever you played. Null when everyone just takes their places again.
  function chase(midi, src = null) {
    if (src) { lastFrom[src] = midi; if (!Object.values(split.follows || {}).some(v => OWN_LEAD.test(v))) { chaseAll(midi); return; } chaseAll(midi); follow(src, midi); } else chaseAll(midi);
  }
  function chaseAll(midi) {
    chasedTo = midi; const own = split.follows || {}; if ((split.when || 'each') === 'each' && !Object.values(own).some(Boolean)) { chaseOld(midi); return; }
    const run = SEATS.filter(i => live[i] && drones[i] && live[i].mine == null && !(drones[i].ride && rideNow)), first = run[0], led = droneLed(), rule = i => own[i] || { fit: 'chord', all: 'note', stay: 'stay', low: i === first ? 'stay' : 'chord' }[split.when] || (drones[i].chase ? 'note' : 'stay'); const go = [], still = [], chord = [];
    for (const i of run) { const r = rule(i); if (whoOf(i)) { still.push(live[i].root); continue; } if (r === 'chord' || CPARTS[r]) { if (!led) chord.push(i); continue; } if (led && i === split.lead) continue; let m = live[i].root; if (r === 'key') m = raised(12 * (Math.floor(homeOf(i) / 12)) + key().root); if (r === 'note') { m = raised(12 * Math.floor(homeOf(i) / 12) + midi % 12); if (m - homeOf(i) > 7 && m - 12 >= lowest()) m -= 12; } still.push(m); if (r !== 'stay') { split.sung[i] = false; go.push([i, m]); } }
    if (chord.length) go.push(...formChord(midi, chord, false, still)); moveTo(go);
  }
  // Take your places again: after a start, a new key, or another kind of chord.
  function relink() {
    for (const w of new Set(SEATS.map(whoOf).filter(Boolean))) setTimeout(() => catchUp(w), 0);
    if (!['fit', 'low'].includes(split.when) && !Object.values(split.follows || {}).some(Boolean) || !live.some(Boolean)) return;
    if (droneLed()) { const l = answering().filter(i => live[i]); if (l[0] === split.lead) moveTo(formChord(live[l[0]].root, l, true)); return; } chase(chasedTo ?? 48 + key().root);
  }
  let relinkT = 0; const relinkSoon = (ms = 60) => { clearTimeout(relinkT); relinkT = setTimeout(relink, ms); };
  function openLink() {
    if (!split.on && made().length) setSplit(true); if (split.when !== 'fit') { split.when = 'fit'; } if (!inLink(split.lead)) split.lead = null; save(); showWhen(); relink();
    const after = () => { apart.who = ''; save(); showWhen(); relink(); renderRow(); api.drawLive?.(true); }, arpToo = () => { if (split.arpToo && split.chord && keyArp.chord !== split.chord) arpSet(1, 'chord', split.chord); };
    linkSheet({
      drones: () => made().map(i => ({ i, name: drones[i].name, own: split.follows?.[i] || '' })), lead: () => droneLed() ? split.lead : null, type: () => split.chord || '', arpToo: () => !!split.arpToo,
      setLead(i) { split.lead = i; if (i != null) { split.follows = { ...split.follows, [i]: '' }; split.act = SEATS.map(k => k === i || !!drones[k] && inLink(k)); split.sel = i; split.group = Math.min(3, Math.max(1, made().length)); } after(); }, setType(k) { split.chord = k; arpToo(); after(); }, more: i => leadChoices(i), setPart(i, v) { split.follows = { ...split.follows, [i]: v }; after(); }, setArpToo(v) { split.arpToo = v; arpToo(); after(); },
      playing: () => live.some(Boolean), async toggle() { if (live.some(Boolean)) { live.forEach((_, i) => droneOff(i)); return; } split.hold = true; await sound(); for (const i of made()) await droneOn(i, null, true); relink(); save(); renderRow(); },
      state() { const at = {}, on = made().filter(i => live[i]); for (const i of made()) at[i] = live[i] ? noteName(live[i].root) + (linkNow?.parts[i] != null && inLink(i) ? ' · ' + Object.values(CPARTS)[linkNow.parts[i]].toLowerCase() : '') : 'off'; const l = linkNow; return { at, text: !on.length ? 'The drones are off. Tap ▶ to hear the chord.' : l && on.some(i => l.parts[i] != null) ? 'Now: ' + chordName(l.root, l.type === 'power' ? [0, 7, 12] : chordIntervals(l.root, { type: l.type })) + ' · ' + on.map(i => noteName(live[i].root)).join(' ') : '' }; }, done: () => { renderScreen(); renderRow(); }
    });
  }
  function chaseOld(midi) {
    const free = i => { const run = live[i], d = drones[i]; return run && d && run.mine == null; }, lead = SEATS.filter(i => free(i) && drones[i].chase); if (!lead.length) return;
    const goal = i => { const d = drones[i]; return 12 * (d.follow ? d.octave + 1 : Math.floor(d.note / 12)) + ((midi % 12) + 12) % 12; }, list = lead.map(i => [i, goal(i)]);
    // The ones picked on Play go along with the first that follows, by the same rule as the drone keys.
    const group = answering(), head = group.find(i => lead.includes(i)); if (group.length > 1 && head != null) { const set = [head, ...group.filter(i => i !== head && !drones[i].ride)]; for (const [j, m] of spread(goal(head), set, noteFor)) { if (!free(j)) continue; const at = list.findIndex(x => x[0] === j); if (at >= 0) list[at][1] = m; else list.push([j, m]); } }
    for (const [i, m] of list) if (raised(m) !== live[i].root) void droneOn(i, m, true);
  }

  function noteEnded(id) { if (!roomHeld.delete(id)) return; if (roomHeld.size) roomMove(1, [...roomHeld.values()].pop(), now()); else roomMove(fit.always ? 1 : 0, roomNote, now() + .04); }
  function roomClear() { roomHeld.clear(); if (core) roomMove(fit.always ? 1 : 0, roomNote, now()); }
  function setFit(fn) { fn(); write('phase:fit', fit); if (core) roomMove(roomHeld.size || fit.always ? 1 : 0, roomNote, now()); }
  const now = () => api.ctx()?.currentTime ?? 0;
  const holdParam = (p, t) => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); } };
  function gatePulse(g, t, len, cfg) {
    const floor = 1 - cfg.depth; holdParam(g, t); g.setValueAtTime(floor, t);
    g.linearRampToValueAtTime(1, t + Math.min(Math.max(.002, cfg.attack), len));
    g.setValueAtTime(1, t + Math.max(len, cfg.attack)); g.setTargetAtTime(floor, t + Math.max(len, cfg.attack), Math.max(.004, cfg.decay / 4));
  }

  const DRONE_VOICE = 2.2;   // how loud a synth voice sits against a drone's own plucks

  /* ---------- scenes: waiting for the bar line ---------- */
  // While a scene waits, nothing is scheduled past its bar line, so the new sounds take over exactly on it.
  let scenes = cleanScenes(read('phase:scenes', [])), sceneNow = -1, waiting = null;   // waiting: {i, at}
  const capped = h => waiting ? Math.min(h, waiting.at - .002) : h, onClock = fn => A.clock.add((t0, h) => fn(t0, capped(h)));

  /* ---------- the shared beat grid ---------- */
  // Pulses and arpeggios line up with the song while it runs, and with each other when it doesn't.
  const ui = { drone: 0, chord: 0, morePulse: false, step: { drone: 0, arp: 0 }, touched: new Set(), sets: null, part: 0, roll: { who: 0, tense: .25, speed: .35, wild: .55, ...read('phase:roll', {}), locks: [], cards: [], trying: -1, before: undefined, busy: false, heard: '' } };
  Object.defineProperty(ui, 'sound', { get: () => ui.drone, set(i) { ui.drone = i; } });   // the drone in view is the same one in Lab, on Sounds and on Play
  let gridAt = -1, gridBar = 0;   // where a bar line falls on the clock, and how long a bar is
  const songInfo = () => takes?.()?.trackInfo?.() || {}, songRuns = () => !!songInfo().playing;
  const barLen = () => 60 / bpm() * barQuarters(songInfo());
  const barStart = t => gridAt + Math.floor((t - gridAt + .002) / gridBar) * gridBar;
  // A new tempo or signature carries on from the last bar line.
  function keepBar(t) { const b = barLen(); if (gridBar && gridAt >= 0 && Math.abs(b - gridBar) > 1e-6) { const to = barStart(t); barsGone += Math.round((to - gridAt) / gridBar); gridAt = to; gridBar = b; lineMoved(); } gridBar = b; }
  // Every movement that follows the beat hears about a new bar line, so nothing keeps an old one.
  let gridTurn = 0; function lineMoved() { gridTurn++; const c = api.ctx?.() || core?.ctx; if (c) moveLine(c, gridAt); }
  // Is something keeping time? but: leave this drone out.
  const going = (t, but = -1) => gridAt >= 0 && gridBar > 0 && (songRuns() || beatRun.beat || beatRun.click || live.some((r, k) => r && k !== but && (r.next > t - .3 || r.arpNext > t - .3 || (r.mo && r.since < t - .3))) || keyArpHeld.size > 1 || arpNext > t - .3 || next2 > t - .3);
  // How far now is from the nearest sixteenth, in seconds. Late is more than nothing.
  function offBeat(t = now()) { if (!core || !going(t)) return 0; const q = 15 / bpm(), x = (t - gridAt) / q; return +((x - Math.round(x)) * q).toFixed(5); }
  // lock: start again on every bar line. Steps longer than a bar just keep counting.
  const locks = (step, lock) => lock !== false && step < gridBar - .002;
  function onGrid(step, t, lock) {
    keepBar(t); if (!going(t)) { gridAt = t; barsGone = 0; lineMoved(); return t; }
    return gridPoint(step, t, lock);
  }
  function gridPoint(step, t, lock) {
    if (!locks(step, lock)) return gridAt + Math.ceil((t - gridAt) / step - .06) * step;
    const s = barStart(t), n = s + Math.ceil((t - s) / step - .06) * step; return n > s + gridBar - .002 ? s + gridBar : n;
  }
  function after(x, step, lock) { const n = x + step; if (!locks(step, lock)) return n; const line = barStart(x) + gridBar; return n > line - .002 ? line : n; }
  // Which step of the bar this is, so patterns begin on beat 1.
  // n: how many steps the pattern has. One longer than a bar runs through all its bars before it starts again, so nothing in it goes unheard.
  let barsGone = 0; const inBar = step => Math.ceil(gridBar / step - .02);
  const slotAt = (x, step, lock, n = 0) => { if (!locks(step, lock)) return Math.max(0, Math.round((x - gridAt) / step)); const line = barStart(x), per = inBar(step), bars = Math.max(1, Math.ceil(n / per - .001)), bar = Math.round((line - gridAt) / gridBar) + barsGone; return ((bar % bars) + bars) % bars * per + Math.max(0, Math.round((x - line) / step)); };
  const lenOf = id => patternOf(id)?.n || 0;
  // The song has started, jumped or looped: everything that keeps time finds the bar line again.
  window.addEventListener('phase-grid', e => {
    const { time, into, bar, at, loop, rec } = e.detail || {}; if (!Number.isFinite(time) || !(bar > 0)) return;
    if (Number.isFinite(at)) { passes = [...passes.filter(p => p.time < time - .001), { time, at, loop, rec }].slice(-5); if (!core && moves().lanes.length) void sound(); }
    let past = ((into % bar) + bar) % bar; if (bar - past < .003) past = 0; const line = time - past, off = gridBar ? Math.abs(((line - gridAt) / bar) - Math.round((line - gridAt) / bar)) * bar : 1, same = gridAt >= 0 && Math.abs(bar - gridBar) < 1e-6 && off < .004;
    barsGone = same ? barsGone + Math.round((line - gridAt) / bar) : 0; gridAt = line; gridBar = bar; if (same) return; lineMoved();
    const T = q => 60 / bpm() * q; live.forEach((x, i) => { const d = drones[i]; if (!x || !d) return; if (x.next >= 0) { x.next = gridPoint(T(d.pulse.div), time, d.barLock); x.i = 0; } if (x.arpNext >= 0) x.arpNext = gridPoint(T(d.arp.div), time, d.barLock); if (x.rolls) x.rolls.length = 0; for (const l of x.layers || []) if (l?.every) l.next = gridPoint(T(l.every), time, true); syncMotion(i, time); });
    // Both arps move to the new bar line, and repeats still waiting on the old one are dropped.
    rolls1.length = rolls2.length = 0; { const s = secondOn(); if (next2 >= 0 && s) next2 = gridPoint(T(s.div), time, s.barLock); }
    if (arpNext >= 0) arpNext = gridPoint(T(keyArp.div), time, keyArp.barLock); if (beatRun.click || beatRun.beat) beatRun.next = gridPoint(60 / bpm() / stepsPerBeat(), time);
  });
  // Movement that follows the beat: its wave starts on a bar line and lasts a set number of beats or bars.
  const motionLen = s => typeof s === 'string' && s.startsWith('bar') ? barLen() * (+s.slice(3) || 1) : 60 / bpm() * (+s || 1);
  // Light mode: same notes, fewer oscillators, for when the phone falls behind.
  let light = read('phase:light', false); const lite = () => light;
  setThin(light); setShared(light);
  function setLight(v) {
    if (light === !!v) return; light = !!v; setThin(light); setShared(light); write('phase:light', light); rooms.length = 0;
    // Drones that are on start again on the same note, in the new room.
    live.forEach((r, i) => { if (!r) return; const root = r.mine ?? r.root; tapped[i] = performance.now(); if (!handOver(i)) droneOff(i, true); void droneOn(i, root, true); });
  }
  const voiced = d => light ? { ...voiced0(d), unison: 1 } : voiced0(d), voiced0 = d => d.osc.sync && d.osc.sync !== '0' ? { ...d, osc: { ...d.osc, rate: 1 / motionLen(d.osc.sync) } } : d;
  function syncMotion(i, t = now()) {
    const d = drones[i], run = live[i]; if (!run || !d) return; const o = d.osc, len = o.sync; if (!len || len === '0' || o.type === 'none') { run.mo = ''; return; }
    if (run.mo == null && !going(t, i)) { gridAt = t + .02; gridBar = barLen(); barsGone = 0; lineMoved(); } keepBar(t);
    const key = [o.type, len, bpm().toFixed(4), gridBar.toFixed(5), gridTurn].join(); if (run.mo === key) return; run.mo = key;
    run.eng.set(voiced(d), ordered(run.notes, run.root), .05); setLayers(run, d, run.root); const T = motionLen(len), at = now() + .012;
    // A quick throb is loudest on the beat. Longer swells rise from it.
    run.eng.align(at, part((at - gridAt) / T + (o.type === 'tremolo' && T <= 60 / bpm() + .001 ? .25 : 0)));
  }

  /* ---------- moves: controls that change by themselves at set moments of the song ---------- */
  const controls = makeControls({ rates: DIVS, arpRates: ARP_DIVS, patterns: ARP_PATTERNS, voicings: Object.entries(DRONE_VOICINGS).map(([k, [n]]) => [k, n]) });
  let passes = [], movesNow = null, touchNow = null; const autoWant = SEATS.map(() => null), autoOn = SEATS.map(() => false), helped = { drone: -1, note: null, ran: 0 };
  function moves() { const m = takes?.()?.getMoves?.(); if (!m) return movesNow ||= { off: false, lanes: [] }; if (m !== movesNow) { movesNow = cleanMoves(m, controls); takes().setMoves(movesNow); } return movesNow; }
  // Where the song is at a moment on the clock. Nothing while it is stopped or during a free run.
  const passAt = t => { let p = null; for (const x of passes) if (x.time <= t + .001) p = x; return p; };
  function songAt(t) { const i = songInfo(); if (!i.playing || i.free || i.practice) return null; const p = passAt(t); return p ? p.at + (p.loop ? Math.max(0, t - p.time) % p.loop : t - p.time) : null; }
  const lanesFor = who => moves().lanes.filter(l => l.who === who && l.pts.length && !movesNow.off), stepped = l => !!controls(l.who)[l.key].step;
  const held = (who, key, t) => touchNow && touchNow.who === who && touchNow.key === key && !(touchNow.until != null && songAt(t) >= touchNow.until);
  // A copy of the settings with every move for that moment applied. Choices change exactly on time; sliders are read a little ahead because they glide.
  function movedFrom(obj, who, t, stepT = t) {
    const at = songAt(t), list = at == null ? [] : lanesFor(who), hand = touchNow?.who === who && at != null; if (!list.length && !hand) return obj;
    const out = clone(obj), put = (key, v) => { const c = controls(who)[key]; if (c.put) c.put(out, +v); else if (c.path) setPath(out, c.path, c.into ? c.into(v) : typeof getPath(out, c.path) === 'number' ? +v : v); else out['_' + key] = v; };
    for (const l of list) { const st = stepped(l), v = laneAt(l, st ? at + stepT - t : at, st); if (v != null && !held(who, l.key, t)) put(l.key, v); }
    if (hand && held(who, touchNow.key, t)) put(touchNow.key, touchNow.v); return out;
  }
  const moved = (i, t, stepT) => drones[i] && movedFrom(drones[i], i, t, stepT);
  // The next step, unless the rate changes before it comes.
  function nextStep(who, key, t, n, lock) {
    const l = lanesFor(who).find(x => x.key === key), at = songAt(t); if (!l || at == null) return n;
    const p = l.pts[before(l.pts, at + .001) + 1]; if (!p || p.t >= at + n - t - .002) return n;
    return Math.max(t + .002, gridPoint(60 / bpm() * +p.v, t + p.t - at, lock));
  }
  // Drones and the arp may start by themselves in Lab and while recording, but not over a finished song.
  const drawingMoves = () => !!labBox.isConnected && !!labBox.closest('.deep.moves'), mayStart = t => drawingMoves() || !!passAt(t)?.rec && !!songInfo().recording;
  window.addEventListener('phase-song', () => { if (moves().lanes.some(l => l.pts.length) !== !!row.querySelector('.px-moves')) renderRow(); });
  // The synth's own moves: worked out a moment ahead and sent to the instrument about twenty times a second.
  let synthSent = '', synthAt = -1;
  function synthTick(t0) {
    const on = songAt(t0 + .02) != null && (lanesFor('synth').length || touchNow?.who === 'synth');
    if (!on) { if (synthSent) { synthSent = ''; api.movePatch(null); } return; }
    if (t0 - synthAt < .045 && t0 >= synthAt) return; const p = movedFrom(api.getPatch(), 'synth', t0 + .02), sig = JSON.stringify(p); if (sig === synthSent) return; synthSent = sig; synthAt = t0; api.movePatch(p);
  }
  let rhythmAt = -1;   // when something last kept time
  function autoTick(t0) {
    synthTick(t0);
    if (songRuns() || beatRun.beat || beatRun.click || keyArpHeld.size || live.some(r => r && (r.next >= 0 || r.arpNext >= 0))) rhythmAt = t0;
    const at = songAt(t0 + .02), go = at != null && mayStart(t0 + .02);
    if (at != null) helped.ran = t0; else if (helped.ran && t0 > helped.ran + .15) { helped.ran = 0; touchNow = null; if (helped.drone >= 0) droneOff(helped.drone); helped.drone = -1; helped.note = null; }
    for (const i of SEATS) {
      const l = go && drones[i] && lanesFor(i).find(x => x.key === 'on'), hand = go && held(i, 'on', t0), want = hand ? +touchNow.v : l ? laneAt(l, at, true) ?? 0 : null;
      if (want === autoWant[i]) continue; autoWant[i] = want;
      if (want === 1) { if (!live[i]) { autoOn[i] = true; void droneOn(i, null, true); } } else if (want === 0) { autoOn[i] = false; if (live[i]) droneOff(i); } else if (autoOn[i]) { autoOn[i] = false; droneOff(i); }
    }
    const soon = songAt(t0 + .05) != null && mayStart(t0 + .05);   // the first note may land right on the start
    if (!keyArpHeld.size && soon && (helped.note || lanesFor('arp').some(l => l.key === 'note') || held('arp', 'note', t0))) arpTick(t0, t0 + .11, true); else if (!keyArpHeld.size) arpNext = -1;
  }

  /* ---------- voices for the arps ---------- */
  // An arp's sound is 'synth' (whatever your keys are set to), 'f:' plus a factory voice, 's:' plus one you saved, or one of a drone's own plucks.
  let patches = new Map(); const forget = () => { patches = new Map(); };
  api.subscribePatch(forget); window.addEventListener('phase-library', forget);
  // The arps and the synth are separate. An arp that started from your synth's sound keeps that sound when the synth changes.
  let synthWas = api.getPatch(); const bare = p => { const { bpm: _b, tuning: _t, ...x } = p; return JSON.stringify(x); };
  api.subscribePatch(p => {
    const was = synthWas; synthWas = p; const list = [keyArp, keyArp.second].filter(a => a?.voice === 'synth'); if (!list.length || !(keyArp.on || keyArpHeld.size || document.body.dataset.view === 'live') || bare(was) === bare(p)) return;
    for (const a of list) { a.voice = 'copy'; a.copy = { ...clone(was), lent: true }; if (a === keyArp) a.shape = { ...NO_SHAPE }; } forget(); api.undoHush?.('arp'); save(); if (keyArpHeld.size) { void sound(); api.warmExtras?.(); }
    setTimeout(() => { renderRow(); api.drawLive?.(true); }, 0);
  });
  function patchOf(ref, shape = null, poly = false) {
    if (typeof ref !== 'string' || (ref !== 'synth' && ref !== 'copy' && ref !== 'copy2' && ref[1] !== ':')) return null; const id = ref + '|' + Math.round(bpm() * 100) + (shape ? JSON.stringify(shape) : '') + poly; if (patches.has(id)) return patches.get(id);
    const name = ref.slice(2), p = ref === 'synth' ? api.getPatch() : ref === 'copy' ? clone(keyArp.copy) : ref === 'copy2' ? clone(keyArp.second?.copy || api.getPatch()) : ref[0] === 'o' ? clone(owned.get(name) || null) : ref[0] === 'f' ? presets.some(v => v.name === name) ? makeFactoryPatch(name, bpm()) : null : clone(savedVoices().find(v => v.name === name) || lost('synth', name));
    if (p) { p.bpm = bpm(); lockPatch(p, p.bpm); if (shape) bend(p, shape); if (poly) p.layers.forEach(l => { l.mono = false; }); } if (patches.size > 60) patches.clear(); patches.set(id, p); return p;
  }
  // Your fine tuning on top of a voice. All zeros leaves it as it was.
  function bend(p, s) {
    if (s.heat) p.layers.forEach(l => heatUp(l, s.heat));
    for (const l of p.layers) { l.cutoff = clamp((l.cutoff || 2000) * 2 ** (s.bright * 3), 40, 16000); l.resonance = clamp((l.resonance || .7) + s.res * 10, .1, 18); l.attack = (l.attack || .005) + s.attack * .4; l.release = (l.release || .08) + s.release * 1.5; }
    p.pedals = [...(p.pedals || [])]; if (s.echo > 0) p.pedals.push({ ...makePedal('delay'), id: 'arp-echo', sync: .75, feedback: .42, mix: s.echo * .6 }); if (s.verb > 0) p.pedals.push({ ...makePedal('reverb'), id: 'arp-verb', room: 1, decay: 2.6, mix: s.verb * .7 });
  }
  // A sound with a long release, played fast, would stack dozens of notes and choke the phone. So a note rings for a few steps, not more.
  function cutTails(p, T) {
    const on = p.layers.filter(l => l.enabled !== false), weight = on.reduce((n, l) => n + (l.unison || 1) + (l.subMix > 0 ? .5 : 0), 0), most = Math.max(.12, T * (lite() ? 2.5 : weight > 3 ? 3 : weight > 1.6 ? 5 : 8) * (tame || lite() ? 1 : 2)); if (on.every(l => (l.release || 0) <= most)) return p;
    return { ...p, layers: p.layers.map(l => (l.release || 0) > most ? { ...l, release: +most.toFixed(3) } : l) };
  }
  // One extra synth for an arp. It is only built once an arp needs it.
  function arpSynth(ctx, dest, trim = 1) {
    const g = ctx.createGain(); g.gain.value = trim; g.connect(dest); const e = makeEngine(ctx, g); let was = null, wasT = 0;
    return { ...e, gain: g.gain, use(p, T = 0) { T = Math.round(T * 50) / 50; if (p !== was || T !== wasT) { was = p; wasT = T; e.setPatch(T ? cutTails(p, T) : p); } }, tail: () => was ? tailDuration(was) : 0, dispose() { e.dispose(); g.disconnect(); } };
  }
  // Every speed at once.
  function speedMenu(now, pick) { const s = el('select', 'px-rate'); for (const [t, v] of DIVS) s.add(new Option(t, v, false, Math.abs(v - now) < .001)); s.title = 'Speed'; s.onchange = () => pick(+s.value); return s; }
  const soundName = (ref, a = keyArp) => !ref ? 'Nothing yet' : ref === 'copy' ? a?.copy?.name || 'Copy of my synth' : ref === 'synth' ? 'same as synth' : ref?.[0] === 'o' && ref[1] === ':' ? (owned.get(ref.slice(2))?.name || 'My synth') + ' · its own copy' : ARP_SOUNDS[ref] || String(ref).slice(2);
  // The menu both arps share. Drones also have their own four plucks.
  function soundMenu(value, plucks, onChange, first = null, a = keyArp) {
    const s = el('select'), group = (label, list) => { if (!list.length) return; const g = el('optgroup'); g.label = label; for (const [v, t] of list) g.append(new Option(t, v, false, v === value)); s.append(g); };
    const saved = savedVoices().map(v => ['s:' + v.name, dated(v)]);
    if (first) s.append(new Option(first[1], first[0], false, first[0] === value)); group(JUST, newest(savedVoices()).map(([v]) => ['s:' + v.name, dated(v)])); group(SONG, songRefs('synth').filter(([r]) => r[0] === 'f' ? presets.some(v => v.name === r.slice(2)) : savedVoices().some(v => v.name === r.slice(2)))); group('Your synth', [...(plucks ? [['now', 'My synth, as it sounds now'], ...(value?.[0] === 'o' ? [[value, soundName(value)]] : [])] : []), ['synth', plucks ? 'Whatever my synth is set to' : 'My synth, as it sounds now'], ...(value === 'copy' ? [['copy', soundName('copy', a) + ' · its own']] : [])]); if (plucks) group('Drone plucks', Object.entries(ARP_SOUNDS)); for (const f of voiceFamilies) group(f, onShelf(f).map(v => ['f:' + v.name, markedName(v.name)])); group('Your saved sounds', saved);
    if (![...s.options].some(o => o.selected && o.value === value)) s.prepend(new Option(soundName(value) + (!value ? '' : value[0] === 'f' && presets.some(v => v.name === value.slice(2)) ? '' : value[0] === 's' && lost('synth', value.slice(2)) ? ' (its own copy)' : ' (gone)'), value, false, true));
    s.onchange = () => { const v = s.value, name = r => r === 'synth' ? api.getPatch().name : soundName(r).replace(' · its own copy', ''); if (!inBuild() || v === value || !value) { onChange(v); return; } void askSwitch({ what: 'Switch this voice?', from: s.dataset.from || name(value), to: v === 'now' ? 'your synth, as it is now' : name(v) }).then(ok => { if (ok) onChange(v); else s.value = value; }); }; return s;
  }
  function soundChoice(label, value, plucks, onChange, first = null) { const w = el('label', 'px-choice'); w.append(el('span', 'px-label', label), soundMenu(value, plucks, onChange, first)); return w; }
  // One drone arp note, in a pluck or in a synth voice.
  // A step that repeats: the first hit is played as usual, the rest wait here until their moment comes.
  const splitHits = (hits, rep, last) => hits.map(({ rep: _, ...x }) => ({ ...x, tie: last && x.tie, accent: false, loud: false })), dueHits = (list, t0, until) => { for (let k = 0; k < list.length;) { const x = list[k]; if (x.t >= until - .0005) { k++; continue; } list.splice(k, 1); if (x.t > t0 - .05) x.play(Math.max(x.t, t0)); } };
  // Plays the first of the repeats and queues the others. play(hits, at, T)
  function repeatHits(list, hits, t, T, play) { const rep = hits[0]?.rep || 1; if (rep < 2) return play(hits, t, T); for (let k = 1; k < rep; k++) { const h = splitHits(hits, rep, k === rep - 1); list.push({ t: t + k * T / rep, play: at => play(h, at, T / rep) }); } return play(hits.map(x => ({ ...x, tie: false })), t, T / rep); }
  function sing(run, n, t, len, sound, accent, fade = 0, poly = false, x = {}) {
    const p = patchOf(sound, null, poly); if (!p) { run.said = null; run.eng.pluck(n, t, len, ARP_SOUNDS[sound] ? sound : 'pluck', accent, fade, x.soft ?? 1); return; }
    run.voice ||= arpSynth(core.ctx, run.eng.voiceIn, DRONE_VOICE); run.voice.use(p, run.arpT || 0); const id = 'da' + (run.count = (run.count || 0) + 1);
    run.voice.on(id, n, { ...(x.loud ? { accent: true } : {}), ...(x.soft ? { soft: x.soft } : {}) }, t); run.voice.off(id, t + len, fade || null); run.said = { id, end: t + len, rung: !!fade };
  }
  /* a drone built from synth voices: each layer is one of them, holding one note */
  let heldOnes = new Map(); window.addEventListener('phase-library', () => { heldOnes = new Map(); });
  const LAYER = 7, strikes = p => p.layers.filter(l => l.enabled !== false).every(l => isString(l.waveform) || (l.sustain ?? 1) < .06);
  function heldPatch(l) {
    const id = l.ref + '|' + (l.patch ? JSON.stringify(l.patch) : '') + '|' + Math.round(bpm() * 100) + lite(); if (heldOnes.has(id)) return heldOnes.get(id);
    const name = String(l.ref).slice(2), src = l.patch ? clone(l.patch) : l.ref?.[0] === 'f' ? presets.some(v => v.name === name) ? makeFactoryPatch(name, bpm()) : null : clone(savedVoices().find(v => v.name === name) || lost('synth', name)); let out = null;
    if (src?.layers?.length) { src.bpm = bpm(); lockPatch(src, src.bpm); const hit = strikes(src), dry = l => (l || []).filter(p => p.type !== 'reverb'); if (Array.isArray(src.pedals)) src.pedals = dry(src.pedals); for (const y of src.layers) { if (Array.isArray(y.pedals)) y.pedals = dry(y.pedals); if (lite() && y.unison > 2) y.unison = 2; y.mono = false; if (!hit) { y.sustain = Math.max(y.sustain ?? 0, .8); y.release = Math.max(y.release || 0, .3); } } out = { p: src, hit }; }
    if (heldOnes.size > 40) heldOnes.clear(); heldOnes.set(id, out); return out;
  }
  // The third is the one that fits your key.
  const upOf = (l, root) => l.up === 'third' ? (() => { const k = keyAt(root); return toneUp(k.scale, ((root - k.root) % 12 + 12) % 12, 2) ?? 3; })() : +l.up || 0;
  function strike(x, t) { if (x.id) x.synth.off(x.id, t, x.every ? .5 : Math.max(.25, blend)); x.id = 'ly' + (x.n = (x.n || 0) + 1); x.synth.on(x.id, x.note, { late: x.every || !going(t) ? 0 : t - gridAt }, t); }
  function dropLayers(run) { for (const x of run.layers || []) if (x) { x.synth.dispose(); x.g.disconnect(); x.pan.disconnect(); } run.layers = []; }
  function setLayers(run, d, root, c = core.ctx, t = c.currentTime + .012) {
    const want = Array.isArray(d.layers) ? d.layers.slice(0, 4) : [], all = run.layers ||= []; const drop = x => { if (!x) return; x.g.gain.setTargetAtTime(0, c.currentTime, .05); setTimeout(() => { x.synth.dispose(); x.g.disconnect(); x.pan.disconnect(); }, 500); };
    while (all.length > want.length) drop(all.pop());
    want.forEach((l, n) => {
      const h = heldPatch(l); let x = all[n]; if (x && (!h || x.ref !== l.ref)) { drop(x); x = all[n] = null; } if (!h) { all[n] = null; return; }
      if (!x) { const g = c.createGain(), pan = c.createStereoPanner(); g.gain.value = 0; g.connect(pan).connect(run.eng.layersIn); x = all[n] = { ref: l.ref, g, pan, synth: arpSynth(c, g), id: '', note: null, next: -1, p: h.p }; x.synth.use(h.p); }
      else if (x.p !== h.p) { x.p = h.p; x.synth.use(h.p); if (x.note != null) strike(x, t); }
      const lv = clamp(l.level ?? .7, 0, 1), every = l.every ?? (h.hit ? 4 : 0); if (x.every !== every) { x.every = every; x.next = -1; }
      x.g.gain.setTargetAtTime(lv * lv * LAYER / Math.sqrt(want.length), t, .02); x.pan.pan.setTargetAtTime(clamp(l.pan || 0, -1, 1), t, .03);
      let m = root + upOf(l, root); while (m > 100) m -= 12; while (m < 21) m += 12; if (m !== x.note) { x.note = m; strike(x, t); }
    });
  }
  const singing = run => run.said ? now() < run.said.end + .08 : run.eng.speaking();
  function ringOut(run, s) { if (run.said) { if (!run.said.rung) { run.said.rung = true; run.voice.ring(run.said.id, s); } } else run.eng.ring(s); }

  /* ---------- drones ---------- */
  const currentView = () => document.body.dataset.view, droneSlot = () => { const i = drawingMoves() ? ui.drone : split.sel; return drones[i] ? i : drones[split.sel] ? split.sel : drawingMoves() ? i : drones.findIndex(Boolean); };
  // Minor or major at a tap. 'key' leaves it to the song. The root stays; only the notes above it change.
  let qual = ['min', 'maj'].includes(read('phase:quality', 'key')) ? read('phase:quality', 'key') : 'key';
  const keyAt = root => qual === 'key' ? key() : { root: ((root % 12) + 12) % 12, scale: qual === 'min' ? 'minor' : 'major' };
  const live = SEATS.map(() => null);   // running drones: {eng, notes, root}
  const shiftOf = d => d.shift === 'third' ? qual === 'min' ? 3 : qual === 'maj' ? 4 : homeThird(key().scale) : +d.shift || 0;
  const homeRoot = d => d.follow ? 12 * (d.octave + 1) + key().root + shiftOf(d) : d.note;
  // In a chord each drone sings one note of it. Its own fifths and thirds would blur the chord, so only its octaves stay.
  const inChord = i => i >= 0 && !!split.sung[i];
  function droneNotes(d, root, minor = null, seatNo = drones.indexOf(d)) {
    let v = DRONE_VOICINGS[d.voicing]?.[1]; if (inChord(seatNo)) return [...new Set([0, ...(Array.isArray(v) ? v : typeof v === 'string' ? [] : d.voices).filter(st => st % 12 === 0)])].sort((a, b) => a - b).map(st => root + st);
    if (typeof v === 'string') return chordIntervals(root, { type: v }).map((x, i) => root + (i && x < 5 && root < 45 ? x + 12 : x)).sort((a, b) => a - b);
    const minorKey = minor ?? (qual === 'key' ? homeThird(key().scale) === 3 : qual === 'min');
    return (v || d.voices).map(st => root + (!v && d.third && (st === 3 || st === 4) ? (minorKey ? 3 : 4) : st));
  }
  // Root first: it carries the sub and the beating is measured from it.
  const ordered = (notes, root) => [root, ...notes.filter((n, i) => n !== root || notes.indexOf(n) !== i)].slice(0, notes.includes(root) ? 5 : 1).concat(notes.includes(root) ? [] : notes).slice(0, 5);
  let hush = false, droneTouch = -1; const asked = [];
  // Several drones together get turned down a little, so they stay clear instead of piling up.
  function balance() { const n = live.filter(Boolean).length; core?.droneOut.gain.setTargetAtTime(!tame ? 1.3 : n > 3 ? .58 : n > 2 ? .68 : n > 1 ? .82 : 1, now(), .12); }
  // Drones that follow your chords move to each chord's root, in their own octave, on the moment it changes.
  let rideNow = null;
  const thirdOf = v => v.iv.find(x => x === 3 || x === 4) ?? null;
  const rideRoot = (d, v = rideNow) => 12 * (d.octave + 1) + ((v.root % 12) + 12) % 12 + (d.shift === 'third' ? thirdOf(v) ?? homeThird(key().scale) : +d.shift || 0);
  // The one rule for where a drone goes: the note you gave it, or else the note its settings say. Every button that starts one asks here.
  const placedOn = i => { const d = drones[i], m = split.roots[i]; if (!d || m == null) return null; let r = m + (d.follow && Number.isInteger(split.octs[i]) ? 12 * (d.octave - split.octs[i]) : 0); while (r > 88) r -= 12; while (r < 24) r += 12; return r; };
  const noteFor = i => drones[i].ride && rideNow ? rideRoot(drones[i]) : placedOn(i) ?? homeRoot(drones[i]);
  function ride(v, t) {
    rideNow = v; live.forEach((run, i) => {
      const d = drones[i]; if (!run || !d?.ride || run.mine != null) return; const root = rideRoot(d, v), third = thirdOf(v), minor = third == null ? null : third === 3; if (root === (run.turn?.root ?? run.root) && minor === (run.turn?.minor ?? run.minor ?? null)) return;
      const turn = run.turn = { t, root, minor, notes: droneNotes(d, root, minor) };
      const go = () => { if (live[i] !== run || run.turn !== turn) return; run.turn = null; run.root = root; run.minor = minor; run.notes = turn.notes; run.sig = run.sig ? '-' : ''; run.eng.set(voiced(drones[i]), ordered(run.notes, root), drones[i].glide); setLayers(run, drones[i], root); lightKeys(); renderChips(); ledBy(i); };
      const wait = (t - now()) * 1000 - 6; if (wait > 4) setTimeout(go, wait); else go();
    });
  }
  function rideHome() { rideNow = null; live.forEach((run, i) => { const d = drones[i]; if (run && d?.ride) { run.turn = null; run.minor = null; const m = noteFor(i); if (m !== run.root) void droneOn(i, m, true); } }); }
  function renderChips() { row.querySelectorAll('.px-drone').forEach(b => { const s = b.querySelector('.px-at'), i = +b.dataset.i; if (s && live[i]) s.textContent = ' ' + noteName(live[i].root); }); lightKeys(); }
  // How long one drone or arp takes to hand over to the next, in seconds.
  let blend = clamp(+read('phase:blend', .8), 0, 6); const setBlend = v => { blend = clamp(+v, 0, 6); write('phase:blend', blend); };
  const swaps = [], rooms = [], fading = [[], [], [], []];   // when each slot last handed over, its reverb, and the notes still fading
  // At most one old note per drone fades at its leisure. An older one leaves quickly.
  function hurry(i, keep) { const list = fading[i]; while (list.length > keep) list.shift().hurry(); }
  // Built from synths alone: its layers fade into the next note by themselves, inside one drone.
  const melts = d => !!d.layers?.length && !(d.own > 0) && !d.arp.on;
  // The old note fades out while the new one comes up, each with its own drone.
  function handOver(i) { if (!(blend > 0) || now() - (swaps[i] ?? -9) < .12) return false; swaps[i] = now(); const run = live[i]; live[i] = null; hurry(i, 0); endRun(i, run, false, blend); return true; }
  const raised = m => { while (m < lowest()) m += 12; return m; };
  async function droneOn(i, root = null, quietly = false) {
    if (hush) { hush = false; core?.loud.gain.setTargetAtTime(api.droneVolume?.() ?? 1, now(), .02); }
    const d = drones[i]; if (!d) return; used('drone', droneRefOf(d)); keepPlayed(); const want = raised(root ?? noteFor(i));
    const token = asked[i] = (asked[i] || 0) + 1; const c = await sound(); if (asked[i] !== token) return;
    const notes = droneNotes(d, want);
    const swap = !!live[i] && live[i].root !== want && !drones[i].chase && !melts(drones[i]) && performance.now() - chasedAt > 120 && handOver(i);
    if (live[i]) { const run = live[i]; run.root = want; run.mine = null; run.turn = null; run.sig = run.sig ? '-' : ''; run.notes = notes; run.eng.set(voiced(d), ordered(notes, want), d.glide); setLayers(run, d, want); lightKeys(); ledBy(i); return; }
    api.warmExtras?.();
    const eng = makeDrone(c.ctx, tap('d' + i, c.droneOut), A.setWave, bpm, rooms[i]); rooms[i] = eng.fx; const run = { eng, root: want, notes, div: d.pulse.div, adiv: d.arp.div, next: -1, arpNext: -1, i: 0, step: 0, since: now(), mo: null };
    live[i] = run; eng.set(voiced(d), ordered(notes, want)); setLayers(run, d, want); eng.on(swap ? Math.max(.05, blend) : undefined); syncMotion(i, now());
    run.stopClock = onClock((t0, horizon) => {
      const d = drones[i]; if (!d || live[i] !== run) return; keepBar(t0); syncMotion(i);
      const cur = moved(i, t0 + .04, t0 + .012), soon = cur === d ? d : moved(i, horizon), notesOf = (c, t) => c === d ? run.turn && t >= run.turn.t - .006 ? run.turn.notes : run.notes : droneNotes(c, c._root || run.mine || run.root, null, i), beatsOut = c => c.pulse.on && c.pulse.trig === 'clock';
      if (cur !== d) {
        const sig = JSON.stringify(cur); if (sig !== run.sig) { const root = +cur._root || run.mine || run.root, slide = root !== run.root ? d.glide : .05; if (cur._root && run.mine == null) run.mine = run.root; if (!cur._root && run.mine != null) { run.mine = null; } run.sig = sig; const turn = root !== run.root; run.root = root; run.notes = droneNotes(cur, root, null, i); run.eng.set(voiced(cur), ordered(run.notes, root), slide); setLayers(run, cur, root); if (turn) { lightKeys(); ledBy(i); } }
      } else if (run.sig) { run.sig = ''; if (run.mine != null) { run.root = run.mine; run.mine = null; ledBy(i); } droneRefresh(i, .15); lightKeys(); }
      if (!cur.pulse.on || (cur.pulse.trig !== 'clock' && !beatRun.beat)) { if (run.pulsing) { run.pulsing = false; eng.steady(); } } else run.pulsing = true;
      if (!beatsOut(cur) && !beatsOut(soon)) run.next = -1;
      else {
        // Following a drum: the beat machine fires the pulses instead (see drumHit).
        const T0 = 60 / bpm() * cur.pulse.div; keepBar(t0); if (run.next < t0 - .2 || run.next > t0 + T0 * 4 + .2) { run.next = onGrid(T0, t0 + .01, cur.barLock); run.i = 0; }
        while (run.next < horizon) {
          const t = run.next, c = moved(i, t), T = 60 / bpm() * c.pulse.div, lock = c.barLock, p = pulseAt(c.pulse, run.i, c.pulse.ramp === 'rate' ? run.i : slotAt(t, T, lock, c.pulse.hits?.length || 0)), len = T / Math.max(.1, p.speed); run.i++;
          makerStep('p' + i, c.pulse.ramp === 'rate' ? run.i - 1 : slotAt(t, T, lock, c.pulse.hits?.length || 0), t - t0); if (p.plays && beatsOut(c)) eng.pulse(Math.max(t, t0), clamp(p.gate, .02, 1) * len, p); run.next = nextStep(i, 'pulseDiv', t, after(t, len, lock), lock);
        }
      }
      for (const x of run.layers || []) { if (!x?.every) continue; const T = 60 / bpm() * x.every; keepBar(t0); if (x.next < t0 - .2 || x.next > t0 + T + .2) x.next = onGrid(T, t0 + .01, true); while (x.next < horizon) { strike(x, Math.max(x.next, t0)); x.next += T; } }
      if (!cur.arp.on && !soon.arp.on) { if (run.arpNext >= 0) ringOut(run, cur.release); run.arpNext = -1; run.step = 0; }
      else {
        const T0 = 60 / bpm() * cur.arp.div; keepBar(t0); if (run.arpNext < t0 - .2 || run.arpNext > t0 + T0 + .2) run.arpNext = onGrid(T0, t0 + .01, cur.barLock);
        while (run.arpNext < horizon) {
          const t = run.arpNext, c = moved(i, t), T = 60 / bpm() * c.arp.div, lock = c.barLock; run.step = slotAt(t, T, lock, lenOf(c.arp.pattern)); makerStep('a' + i, run.step, t - t0); run.arpT = T; const at = run.turn && t >= run.turn.t - .006 ? run.turn.root : run.root, hits = c.arp.on ? arpStep(arpKeysIn(c.arp, notesOf(c, t), at), run.step, c.arp) : [], late = run.step % 2 ? (c.arp.swing || 0) * T * .5 : 0;
          run.rolls ||= []; dueHits(run.rolls, t0, t); const strong = run.step % 4 === 0;
          if (hits.length) repeatHits(run.rolls, hits, t + late, T, (l, at, len) => { for (const x of l) sing(run, x.n, Math.max(at, t0), Math.max(.04, len * (x.tie ? 1 + c.arp.gate : c.arp.gate)), c.arp.sound, x.accent ?? strong, 0, l.length > 1, x); }); run.arpNext = nextStep(i, 'arpDiv', t, after(t, T, lock), lock);
        }
        if (run.rolls) dueHits(run.rolls, t0, horizon);
      }
    });
    balance(); renderRow(); lightKeys(); ledBy(i, true);
    if (!quietly) api.status?.(d.name + ' on · ' + notes.map(noteName).join(' '));
  }
  function drumHit(name, t) {
    live.forEach((run, i) => { const p = drones[i]?.pulse; if (!run || !p?.on || p.trig !== name) return;
      const v = pulseAt({ ...p, ramp: p.ramp === 'rate' ? 'none' : p.ramp }, run.i++); if (v.plays) run.eng.pulse(t, clamp(v.gate, .02, 1) * 60 / bpm() * p.div, v); });
  }
  // cut: no closing note, for a switch or a stop
  function droneOff(i, cut = false) {
    asked[i] = (asked[i] || 0) + 1; const run = live[i]; if (!run) return; live[i] = null; endRun(i, run, cut, cut ? 0 : blend); balance(); renderRow(); lightKeys();
  }
  function endRun(i, run, cut, over) {
    lastTouch = droneTouch = now();   // a take that heard it still carries it
    run.stopClock(); const d = moved(i, now()) || drones[i], own = d?.release ?? .05, s = Math.max(own, over || 0), extra = s - own, t = now(), soon = x => x > t && x < t + 1; let from = 0, wait = 0;
    // The last arp note or pulse fades out. If it stopped in a gap, one more comes on the next step and fades instead.
    if (s >= .3 && d && !singing(run) && d.arp.on && !cut && soon(run.arpNext)) { const [x] = arpStep(arpKeysIn(d.arp, droneNotes(d, run.root, null, i), run.root), slotAt(run.arpNext, 60 / bpm() * d.arp.div, d.barLock, lenOf(d.arp.pattern)), d.arp); if (x) sing(run, x.n, run.arpNext, 60 / bpm() * d.arp.div * d.arp.gate, d.arp.sound, false, s); wait = run.arpNext - t; }
    else ringOut(run, s);
    if (s >= .3 && d && run.pulsing && !run.eng.open() && !cut && soon(run.next)) { from = run.next; wait = Math.max(wait, from - t); }
    run.eng.off(from, s); const full = run.eng.tail(), gone = Math.max(s * 1.6 + .4, run.voice ? run.voice.tail() + s * 1.7 : 0) + wait, me = { hurry() { clearTimeout(timer); run.eng.off(0, .12); timer = setTimeout(end, 260); } };
    const end = () => { const k = fading[i].indexOf(me); if (k >= 0) fading[i].splice(k, 1); run.voice?.dispose(); dropLayers(run); run.eng.dispose(full); }; let timer = setTimeout(end, gone * 1000); fading[i].push(me);
  }
  function droneRefresh(i, glide = .05) {   // apply edits or a key change to a running drone
    const run = live[i], d = drones[i]; if (!run || !d) return; keepPlayed(); run.sig = run.sig ? '-' : '';
    // A new rate starts on the grid again.
    if (run.div !== d.pulse.div) { run.div = d.pulse.div; run.next = -1; } if (run.adiv !== d.arp.div) { run.adiv = d.arp.div; run.arpNext = -1; }
    run.notes = droneNotes(d, run.root, d.ride ? run.minor : null); run.eng.set(voiced(d), ordered(run.notes, run.root), glide); setLayers(run, d, run.root);
  }
  // The notes of step i: usually one, none for a rest, several for a chord.
  function arpStep(notes, i, a) { return arpSteps(notes, i, a).map(x => x.n < lowest() ? { ...x, n: raised(x.n) } : x); }
  function arpSteps(notes, i, a) {
    const set = [...new Set(notes)].sort((x, y) => x - y), list = [], own = patternOf(a.pattern);
    if (own) { const up = Math.floor(i / own.n) % Math.max(1, a.oct); return playStep(own, set, i).map(x => ({ ...x, n: x.n + 12 * up })); }
    const n = arpLine(set, list, i, a); return n == null ? [] : [{ n }];
  }
  function arpLine(set, list, i, a) {
    for (let o = 0; o < a.oct; o++) set.forEach(n => { if (!list.includes(n + 12 * o)) list.push(n + 12 * o); }); list.sort((x, y) => x - y);
    const L = list.length; if (!L) return null;
    if (a.pattern === 'down') return list[L - 1 - i % L];
    if (a.pattern === 'updown') { const p = i % Math.max(1, 2 * L - 2); return list[p < L ? p : 2 * L - 2 - p]; }
    if (a.pattern === 'random') return list[Math.floor(Math.random() * L)];
    if (a.pattern === 'pedal') return i % 2 && L > 1 ? list[1 + (i >> 1) % (L - 1)] : list[0];
    return list[i % L];
  }

  /* ---------- arpeggiator for the synth keys ---------- */
  // It plays real notes through your synth voice, so takes record them and you can edit them later.
  // With a voice of its own it is captured as sound with the drones instead.
  let arpOwn = null;
  // The arp has a synth of its own unless it simply plays yours, at yours' volume.
  const arpAlone = () => keyArp.voice !== 'synth' || keyArp.latch || Math.abs((keyArp.level ?? 1) - 1) > .01;
  // Nothing in either arp: say so and offer the two ways on, instead of playing the synth.
  let emptyNote = null; const filled = () => { if (emptyNote && emptyNote === nudgeBox) { nudgeBox = null; emptyNote.remove(); } emptyNote = null; };
  function arpEmpty() {
    if (keyArp.voice || secondOn()) return false; nudge('Your arp is empty.', [['My synth', () => mySynth(1)], ['Pick an arp', () => { arpWho = 1; api.view('arp'); }]]); emptyNote = nudgeBox; return true;
  }
  function mySynth(w) { arpSet(w, 'voice', 'synth'); if (!keyArp.on) setKeyArp(true); renderRow(); renderLab(); api.redrawSynth?.(); api.drawArp?.(); api.drawLive?.(true); api.status?.('Arp ' + w + ' plays your synth, ' + api.getPatch().name + '.'); }
  function arpPlay(n, at, len, fade = null, accent = false, poly = false, soft = null) {
    if (!keyArp.voice || keyArp.mute) return null;
    const p = !arpAlone() ? null : patchOf(keyArp.voice, keyArp.voice === 'synth' ? null : keyArp.shape, poly || blend > 0); if (!p) return playArp(n, at, len, fade, null, accent, soft); if (!core) return null;
    arpOwn ||= arpSynth(core.ctx, tap('arp', core.out), keyArp.level); arpOwn.use(p, 60 / bpm() * keyArp.div); const note = playArp(n, at, len, fade, arpOwn, accent, soft); if (note) { lastTouch = Math.max(lastTouch, note.end); droneTouch = Math.max(droneTouch, note.end); } return note;
  }
  /* ---------- a second arp on the same keys ---------- */
  // It always has a synth of its own, so the two never cut each other off. It is recorded as sound, beside the drones.
  let arpOwn2 = null, next2 = -1, last2 = null; const rolls1 = [], rolls2 = [];
  // Match arp 1: the pattern, the rhythm and the volume of the second arp can be tied to the first. Change either one and both change.
  const MATCH = { pattern: ['pattern', 'oct'], beat: ['div', 'swing'], level: ['level'] }, matched = k => (keyArp.second?.match || []).some(m => MATCH[m]?.includes(k));
  // secondSeat: arp 2 is switched on, maybe still empty. secondOn: and it has a sound.
  const secondOn = () => keyArp.second?.voice ? secondSeat() : null;
  function secondSeat() { const s = keyArp.second; if (!s?.pattern) return null; for (const m of s.match || []) for (const k of MATCH[m] || []) if (s[k] !== keyArp[k]) { s[k] = keyArp[k]; if (k === 'level') arpOwn2?.gain.setTargetAtTime(s.level ?? 1, now(), .02); if (k === 'div') next2 = -1; } return s; }
  const MATCHES = [['', 'Off'], ['pattern,beat,level', 'Pattern, rhythm, volume'], ['pattern,beat', 'Pattern and rhythm'], ['pattern', 'Pattern only'], ['beat', 'Rhythm only'], ['level', 'Volume only']];
  function setMatch(v) { if (!keyArp.second) return; keyArp.second.match = v ? v.split(',') : []; secondOn(); save(); renderRow(); renderLab(); api.drawArp?.(); api.status?.(v ? 'Arp 2 now goes with arp 1: ' + MATCHES.find(x => x[0] === v)[1].toLowerCase() + '. Change one and both change.' : 'Arp 2 is on its own again.'); }
  function setSecond(a) {
    if (!a) { delete keyArp.second; delete keyArp.mute; arpOwn2?.mute(); last2 = null; } else { const { drawn, when, on, latch, second, ...rest } = clone(a); if (drawn) mergePatterns([drawn], rest); keyArp.second = { ...clone(ARP_BLANK), octave: keyArp.second?.octave ?? 0, match: keyArp.second?.match || [], ...rest, shape: { ...NO_SHAPE, ...rest.shape } }; forget(); next2 = -1; if (arpOwn2) arpOwn2.gain.value = keyArp.second.level; void sound(); api.warmExtras?.(); if (hush) { hush = false; core?.loud.gain.setTargetAtTime(api.droneVolume?.() ?? 1, now(), .02); } }
    save(); renderRow(); renderLab(); api.redrawSynth?.(); api.drawLive?.(true); api.status?.(a ? a.voice === '' ? 'Arp 2 is empty until you pick something.' : 'Second arp · ' + keyArp.second.name : 'One arp');
  }
  function secondNotes(s) { const held = [...new Set(keyArpHeld.values())], up = 12 * ((s.octave || 0) + (keyArp.octave || 0)); if (held.length === 1 && s.fill) { const r = held[0], iv = chordIntervals(r, { type: s.chord }).map(x => r + x); return raise((iv.includes(r + 12) ? iv : [...iv, r + 12]).map(n => n + up)); } return raise(held.map(n => n + up)); }
  function secondHits(s, hits, at, T, fade = null, soft = null) { if (!core) return null; const p = patchOf(s.voice === 'copy' ? 'copy2' : s.voice, s.shape, hits.length > 1 || blend > 0); if (!p) return null; arpOwn2 ||= arpSynth(core.ctx, tap('arp2', core.out), s.level); arpOwn2.use(p, T); const made = hits.map(x => playArp(x.n, at, Math.max(.03, T * (x.tie ? 1 + s.gate : s.gate)), fade, arpOwn2, !!x.accent, soft ?? x.soft ?? null)).filter(Boolean); if (!made.length) return null; const end = Math.max(...made.map(x => x.end)); lastTouch = Math.max(lastTouch, end); droneTouch = Math.max(droneTouch, end); return { end, ring: f => made.forEach(x => x.ring(f)) }; }
  function secondTick(t0, horizon) {
    const s = secondOn(); if (!s || s.mute) return; const T = 60 / bpm() * s.div; if (next2 < t0 - .2 || next2 > t0 + T + .2) { next2 = -1; next2 = onGrid(T, t0 + .008, s.barLock); }
    while (next2 < horizon) { const t = next2, i = slotAt(t, T, s.barLock, lenOf(s.pattern)), hits = arpStep(secondNotes(s), i, s); makerStep('2', i, t - t0); dueHits(rolls2, t0, t); if (hits.length) last2 = repeatHits(rolls2, hits, Math.max(t, t0) + (i % 2 ? (s.swing || 0) * T * .5 : 0), T, (l, at, len) => { const x = secondHits(s, l, at, len); if (x) last2 = x; return x; }) || last2; next2 = after(t, T, s.barLock); }
    dueHits(rolls2, t0, horizon);
  }
  // Every note of one step, as one thing that can end or fade.
  function arpHits(hits, at, T, gate, fade = null, soft = null) { const made = hits.map(x => arpPlay(x.n, at, Math.max(.03, T * (x.tie ? 1 + gate : gate)), fade, !!x.accent, hits.length > 1, soft ?? x.soft ?? null)).filter(Boolean); return made.length ? { end: Math.max(...made.map(x => x.end)), ring: s => made.forEach(x => x.ring(s)) } : null; }
  // One sound, carried on: synth to arp, arp to drone. Each gets its own copy, so changing one never changes the others.
  function putArps(was) { arpCut(); fillArp(was); keyArp.shape = { ...NO_SHAPE, ...was.shape }; forget(); showLatched(); redrawAll(); }
  // It lands as an arp of its own, in a plain pattern, and plays alone, so you hear what you just made. An empty place is used first. With both taken, one question: which one makes room.
  async function carryArp(then) {
    const p = clone(api.getPatch()), one = keyArp.voice ? arpTitle(1) : '', two = secondOn() ? arpTitle(2) : ''; delete p.lent;
    const w = !one ? 1 : !two ? 2 : await askWhichArp(p.name, one, two); if (!w) return;
    if (api.edited?.()) p.name = copyName(p.name || 'My synth', [...savedVoices().map(v => v.name), ...presets.map(v => v.name)]).slice(0, 40);   // changed since it was picked: a new sound, so a new name
    const was = clone(keyArp), old = w === 1 ? one : two; if (old) leaveArp(w); if (w === 2 && !secondSeat()) setSecond(clone(ARP_BLANK)); if (api.keptNow?.()) api.dropKept();
    const a = w === 2 ? keyArp.second : keyArp, { on, latch, ...plain } = clone(ARP_BLANK); Object.assign(a, plain, { name: p.name, copy: p }); delete a.mute; if (w === 2) a.match = [];
    a.octave = clamp(Math.round(((api.synthLow?.() ?? 36 + key().root) - holdKey()) / 12), arpLeast(), 3) - (w === 2 ? keyArp.octave || 0 : 0);   // it starts where you heard the synth
    lastKeys = null; arpWho = w; arpSet(w, 'level', 1); arpSet(w, 'voice', 'copy'); pickArps(w); if (!keyArp.on) setKeyArp(true); renderRow(); renderLab(); then();
    const other = w === 1 ? two : one; setTimeout(() => nudge((other ? 'Arp ' + w + ' is “' : 'Your arp is “') + p.name + '”' + (other ? ', playing alone. Tap Both to add “' + other + '”.' : '.') + (old ? ' “' + old + '” is in the menu under ↩.' : ''), [['↶ Undo', () => putArps(was)]], 12000), 0);
  }
  const holdKey = () => { const r = key().root; return 48 + r - (r > 6 ? 12 : 0); };
  const arpTitle = w => { const a = arpAt(w); return a.name || (a.voice === 'synth' ? api.getPatch().name : a.voice === 'copy' ? a.copy?.name || 'your sound' : soundName(a.voice)); };
  function askArp(title, fill) { return new Promise(done => { const d = el('dialog', 'approve-dialog arp-ask'), h = el('h2', 'free-title', title), end = v => { d.close(); d.remove(); done(v); }; h.tabIndex = -1; h.autofocus = true; d.addEventListener('cancel', e => { e.preventDefault(); end(0); }); d.append(h); fill(d, end); d.append(button('Never mind', () => end(0))); document.body.append(d); d.showModal(); }); }
  const askWhichArp = (name, one, two) => askArp('Which arp should “' + name + '” replace?', (d, end) => { d.append(button('Arp 1 · ' + one, () => end(1)), button('Arp 2 · ' + two, () => end(2))); });
  // Everything an arp is, for the arp inside a drone: pattern, speed, chord, octave, swing, sound and effects.
  // The octave an arp starts in, as the C below its lowest key. held: the drone moves there, so its buttons and the arp agree.
  const arpFloor = w => holdKey() - key().root + 12 * ((keyArp.octave || 0) + (w === 2 ? arpAt(2).octave || 0 : 0));
  function wholeInto(d, w, held = false) {
    const s = arpAt(w), p = clone(patchOf(w === 2 && s.voice === 'copy' ? 'copy2' : s.voice, s.voice === 'synth' ? null : s.shape)); if (!p) return null; const same = k => w === 2 && matched(k) ? keyArp : s; if (held) d.octave = clamp(arpFloor(w) / 12 - 1, 1, 4);
    d.arp = { ...d.arp, on: true, only: false, div: same('div').div, pattern: same('pattern').pattern, oct: same('oct').oct, gate: s.gate, swing: same('swing').swing || 0, level: clamp(DRONE_ARP * Math.sqrt(s.level ?? 1), .05, 1), keys: { fill: !!s.fill, type: s.chord, up: arpFloor(w) / 12 - 1 - d.octave } };
    d.barLock = s.barLock !== false; delete d.arp.preset; arpWears(d.arp, '', p); return p;
  }
  const DRONE_ARP = .8;
  // The keys that arp would hold for this drone's note.
  function arpKeysIn(a, notes, root) { if (!a.keys) return notes; const r = root + 12 * a.keys.up, iv = a.keys.fill ? chordIntervals(root, { type: a.keys.type }).map(x => r + x) : [r]; return raise(!a.keys.fill || iv.includes(r + 12) ? iv : [...iv, r + 12]); }
  function carryDrone(then, at = null) {
    const w = arpWho === 2 && secondOn() ? 2 : 1, s = arpAt(w), d = Object.assign(blankBuilt(), { octave: 2 }), p = wholeInto(d, w, true), at0 = d.octave; if (!p) { api.status?.('That arp’s sound is gone. Pick another one first.'); return; }
    const sound = String(s.voice[1] === ':' ? s.voice.slice(2) : p.name || 'My synth'), name = s.name || sound, ref = s.voice[1] === ':' ? s.voice : (presets.some(v => v.name === sound) ? 'f:' : 's:') + sound, wet = (p.pedals || []).find(x => x.type === 'reverb' && x.enabled !== false);
    Object.assign(d.arp, { voice: 0, linked: d.arp.sound }); ui.card = 'v0'; ui.vtab = 'arp'; ui.adding = false;
    d.name = name.slice(0, 40); d.layers = [{ level: .5, pan: 0, up: d.octave > 1 ? -12 : 0, ref, patch: clone(p) }]; d.space = wet ? .25 : .08; if (wet) d.size = clamp(wet.decay || 3, 1, 9);
    const put = i => { const old = drones[i] && clone(drones[i]); useSound(i, d); split.roots[i] = null; if (d.octave !== at0 || live[i]) { d.octave = at0; if (live[i]) void droneOn(i, null, true); } if (!split.on) setSplit(true); ui.sound = i; save(); then(); setTimeout(() => nudge('Drone ' + (i + 1) + ' has the whole arp, with its note held under it.', [['↶ Undo', () => { if (old) useSound(i, fullDrone(old)); else { clearSlot(i); api.palette?.draw?.(); } }]], 12000), 0); };
    const free = at ?? [0, 1, 2].find(i => !drones[i]); if (free != null) { put(free); return; }
    nudge('All full. Replace which drone?', [0, 1, 2].map(i => [String(i + 1), () => put(i)])); nudgeBox?.querySelectorAll('button').forEach((b, i) => { if (i < 3) b.setAttribute('aria-label', 'Replace drone ' + (i + 1) + ', ' + drones[i].name); });
  }
  function setArpVoice(v) { filled(); delete keyArp.mute; keyArp.voice = v; save(); renderRow(); if (v !== 'synth') { void sound(); api.warmExtras?.(); } }
  // Latch: the chord stays when you let go, so you can switch to the synth and play over it. The next chord you tap replaces it.
  const arpFingers = new Set(), arpRuns = () => keyArp.latch && keyArpHeld.size > 0;
  // What a held synth does while you play the arp, and a held arp while you play the synth.
  const WAYS = { synth: ['Held synth, when I play the arp', { stay: 'Synth stays put', follow: 'Synth follows the arp', turn: 'Synth turns into the arp' }], arp: ['Held arp, when I play the synth', { stay: 'Arp stays put', follow: 'Arp follows the synth' }] };
  const ways = { synth: 'stay', arp: 'stay', ...read('phase:hold-ways', {}) }; let arpHome = null;
  function setWay(who, v) { ways[who] = v; write('phase:hold-ways', ways); document.querySelectorAll('.when-menu').forEach(fillWays); api.status?.(WAYS[who][1][v] + '.' + (keyArp.latch ? '' : ' Turn on Hold to use it.')); }
  function fillWays(m) { m.querySelectorAll('.ways').forEach(g => g.remove()); for (const [who, [t, list]] of Object.entries(WAYS)) { const g = el('optgroup', 'ways'); g.label = t; for (const [k, n] of Object.entries(list)) g.append(new Option((ways[who] === k ? '✓ ' : '') + n, 'way:' + who + ':' + k)); m.append(g); } }
  // You played a note on the synth: a held arp that follows moves to it, in its own octave.
  function synthPlayed(midi) { if (ways.arp !== 'follow' || !arpRuns() || arpFingers.size) return; const low = Math.min(...keyArpHeld.values()); arpHome ??= low; const by = api.nearHome(arpHome, midi) - low; if (!by) return; for (const [k, m] of [...keyArpHeld]) keyArpHeld.set(k, m + by); lastFrom.arp = low + by; follow('arp', low + by); showLatched(); save(); }
  // Press and hold the Hold button: the same choices, as buttons.
  function openHold() {
    const d = el('dialog', 'approve-dialog link-box hold-box'), h = el('h2', 'free-title', 'When something is held'); h.tabIndex = -1; h.autofocus = true; d.addEventListener('close', () => d.remove()); d.onclick = e => { if (e.target === d) d.close(); };
    const draw = () => { d.replaceChildren(h); for (const [who, [t, list]] of Object.entries(WAYS)) { const r = el('div', 'hold-row'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', t); for (const [k, n] of Object.entries(list)) { const b = button(n, () => { setWay(who, k); draw(); }); b.setAttribute('aria-pressed', String(ways[who] === k)); r.append(b); } d.append(el('h3', '', t), r); } { const row = (t, list, now, pick) => { const r = el('div', 'hold-row'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', t); for (const [k, n] of list) { const b = button(n, () => { pick(k); draw(); }); b.setAttribute('aria-pressed', String(now === k)); r.append(b); } d.append(el('h3', '', t), r); };
      if (made().length) row('Held drones, when I play', [['stay', 'Drones stay put'], ['fit', 'Drones make the chord I play'], ['all', 'Drones follow my note']], split.when || 'each', k => { if (k === 'stay') { followArp(false); return; } split.when = k; if (k === 'fit') split.lead = null; save(); showWhen(); if (k !== 'stay') relink(); api.drawLive?.(); });
      row('When the song starts', [['never', 'Held notes keep going'], ['play', 'Held notes let go on ▶']], read('phase:let-go', 'never') === 'never' ? 'never' : 'play', k => write('phase:let-go', k)); }
      d.append(el('p', 'px-hint', 'Turn on Hold, play one and let go. Then switch with Arp and Synth, and play the other.'), button('Done', () => d.close(), 'tape-yes')); };
    draw(); document.body.append(d); d.showModal();
  }
  // From v0.56, what is on Hold keeps going when the song starts. The Hold choices can change that.
  if (!read('phase:hold-v56', false)) { write('phase:hold-v56', true); write('phase:let-go', 'never'); }
  function setLatch(on) {
    if (!on) keepKeys(); keyArp.latch = on; if (!on) { for (const id of [...keyArpHeld.keys()]) if (!arpFingers.has(id) && keyArpHeld.size > 1) keyArpHeld.delete(id); const id = [...keyArpHeld.keys()][0]; if (id != null && !arpFingers.has(id)) keyArpUp(id, true); }
    else { void sound(); api.warmExtras?.(); } if (!on) api.dropKept?.(); save(); showLatched(); renderRow(); if (on && !read('phase:hold-told', false)) { write('phase:hold-told', true); nudge('Hold is on. ' + WAYS.synth[1][ways.synth] + ' and ' + WAYS.arp[1][ways.arp].toLowerCase() + '.', [['Change that', openHold]], 9000); } else api.status?.(on ? 'Hold is on. ' + WAYS.synth[1][ways.synth] + ', ' + WAYS.arp[1][ways.arp].toLowerCase() + '.' : 'Hold is off.');
  }
  function showLatched() { const on = arpRuns() ? new Set(arpSounds()) : new Set(); document.querySelectorAll('#pads .pad').forEach(p => p.classList.toggle('latched', on.has(+p.dataset.midi))); flip.classList.toggle('running', arpRuns()); api.liveLights?.(); }
  // Notes too low to hear move up to the first octave that works: the whole arp chord together, so its shape stays.
  let lowOn = read('phase:low-guard', true) !== false; let lowTo = +read('phase:low-to', 0) || 0; const lowest = () => lowOn ? lowTo || (api.onSpeaker?.() ? 36 : 28) : 21;
  const raise = l => { let up = 0; const m = Math.min(...l); while (l.length && m + up < lowest()) up += 12; return up ? l.map(n => n + up) : l; };
  const arpSounds = () => [...keyArpHeld.values()].map(m => raised(m + 12 * (keyArp.octave || 0)));
  const keyArpHeld = new Map(); let arpNext = -1, arpCount = 0, arpOff = null;
  const arpChord = r => { const iv = chordIntervals(r, { type: keyArp.chord }).map(x => r + x); return iv.includes(r + 12) ? iv : [...iv, r + 12]; };
  function keyArpNotes() {
    const held = [...new Set(keyArpHeld.values())], up = 12 * (keyArp.octave || 0), put = l => up ? l.map(n => clamp(n + up, 12, 108)) : l;
    if (held.length === 1 && keyArp.fill) return raise(put(arpChord(held[0])));
    return raise(put(held));
  }
  // What the arp was holding when it went off. Turned on again in the same key, it picks up there, and the drones with it, instead of going back to the home note.
  let lastKeys = null; const keySig = () => { const k = key(); return k.root + ' ' + k.scale; }, keepKeys = () => { if (keyArp.latch && keyArpHeld.size) lastKeys = { key: keySig(), notes: [...new Set(keyArpHeld.values())] }; };
  function holdAgain() { const notes = lastKeys?.key === keySig() ? lastKeys.notes : [holdKey()]; notes.forEach((n, i) => keyArpDown('hold' + (i || ''), n)); notes.forEach((_, i) => arpFingers.delete('hold' + (i || ''))); }
  function keyArpDown(id, midi) {
    if (arpEmpty()) return;
    keepPlayed(); if (keyArp.name) used('arp', (savedArps().some(a => a.name === keyArp.name) ? 's:' : 'f:') + keyArp.name);
    const first = !keyArpHeld.size; if (keyArp.latch && !arpFingers.size) keyArpHeld.clear(); arpFingers.add(id); keyArpHeld.set(id, midi); if (keyArp.latch) { const was = holdB?.classList.contains('live'); showLatched(); if (!was) renderRow(); }
    if (!/^(demo|second|again|scene)/.test(id)) { arpHome = null; api.arpWent?.(midi); }
    if (!first) { chase(midi, 'arp'); return; } next2 = -1; if (secondOn()) api.warmExtras?.(); arpCount = 0; arpNext = closing > now() ? closing + 60 / bpm() * keyArp.div : -1; closing = 0;
    chase(midi, 'arp'); if (arpAlone()) { api.warmExtras?.(); if (hush) { hush = false; core?.loud.gain.setTargetAtTime(api.droneVolume?.() ?? 1, now(), .02); } }
    if (!core) void sound();   // the clock needs the shared audio, even if no drone or beat has played yet
    arpOff ||= onClock((t0, h) => { if (keyArpHeld.size) arpTick(t0, Math.min(h, t0 + .11)); }); arpTick(now(), now() + .11);   // far enough ahead to ride out a busy moment on the phone
  }
  // auto: a move or the Lab panel holds the key instead of a finger.
  function arpTick(t0, horizon, auto = false) {
    horizon = capped(horizon); if (!auto) secondTick(t0, horizon);
    const at0 = movedFrom(keyArp, 'arp', t0), T0 = 60 / bpm() * at0.div;
    if (arpNext < t0 - .2 || arpNext > t0 + T0 + .2) { arpNext = -1; arpNext = onGrid(T0, t0 + .008, at0.barLock); } keepBar(t0);
    while (arpNext < horizon) {
      const t = arpNext, c = movedFrom(keyArp, 'arp', t), T = 60 / bpm() * c.div, own = auto && mayStart(t) ? +(c._note ?? helped.note ?? 0) : 0, notes = auto ? own ? keyArp.fill ? arpChord(own) : [own] : [] : keyArpNotes();
      arpCount = slotAt(t, T, c.barLock, lenOf(c.pattern)); const hits = notes.length ? arpStep(notes, arpCount, c) : []; const next = nextStep('arp', 'div', t, after(t, T, c.barLock), c.barLock);
      // When moves play the keys, the end is known ahead: the note before silence is the last one.
      const last = auto && own && keyArp.fade > 0 && !(+(movedFrom(keyArp, 'arp', next)._note ?? helped.note ?? 0));
      const late = arpCount % 2 ? (c.swing || 0) * T * .5 : 0; if (notes.length) { makerStep('1', arpCount, t + late - t0); }
      dueHits(rolls1, t0, t); if (hits.length) lastArp = repeatHits(rolls1, hits, Math.max(t, t0) + late, T, (l, at, len) => { const x = arpHits(l, at, len, c.gate, last ? keyArp.fade : null); if (x) lastArp = x; return x; }) || lastArp; arpNext = next;
    }
    dueHits(rolls1, t0, horizon);
  }
  // The last key is up. The note that is sounding fades out; if it had already ended, one more lands on the next step and fades.
  let lastArp = null, closing = 0;
  function trailOff(off = false) {   // off: the arp itself was switched off, so nothing comes after it
    const t = now(), steps = T => Math.min(24, Math.floor(blend / T)), soft = (k, n) => (1 - (k + 1) / (n + 1)) ** 1.4;
    // One voice at a time can't trail off under the next note, so an arp in your own synth sound only rings.
    const own = off || arpAlone(), c = movedFrom(keyArp, 'arp', t), T = 60 / bpm() * c.div, notes = keyArpNotes();
    if (own && notes.length && arpNext > t - T && arpNext < t + 1) { let at = arpNext; const n = steps(T); for (let k = 0; k < n; k++) { const hits = arpStep(notes, slotAt(at, T, c.barLock, lenOf(c.pattern)), c); if (hits.length && at > t) arpHits(hits, at, T, c.gate, null, soft(k, n)); at = after(at, T, c.barLock); } if (n) lastArp = null; }
    const s2 = secondOn(); if (s2 && !s2.mute && next2 > 0) { const T2 = 60 / bpm() * s2.div, n = steps(T2), list = secondNotes(s2); let at = next2; for (let k = 0; k < n; k++) { const hits = arpStep(list, slotAt(at, T2, s2.barLock, lenOf(s2.pattern)), s2); if (hits.length && at > t) secondHits(s2, hits, at, T2, null, soft(k, n)); at = after(at, T2, s2.barLock); } if (n) { last2 = null; next2 = -1; } }
  }
  function keyArpUp(id, force = false) {
    arpFingers.delete(id); if (keyArp.latch && !force) { if (id === 'demo') keyArpHeld.delete(id); return; }
    // The last key is up: the pattern carries on for a few steps, each softer than the one before.
    if (blend > 0 && keyArpHeld.size === 1 && keyArpHeld.has(id) && core) trailOff();
    if (keyArpHeld.size === 1 && keyArpHeld.has(id) && last2) { if (keyArp.second?.fade > 0 && last2.end > now()) last2.ring(keyArp.second.fade); last2 = null; next2 = -1; }
    const notes = keyArpHeld.size === 1 && keyArpHeld.has(id) ? keyArpNotes() : null; keyArpHeld.delete(id); if (!notes || !(keyArp.fade > 0) || !lastArp) return;
    const t = now(), c = movedFrom(keyArp, 'arp', t); if (lastArp.end > t) { lastArp.ring(keyArp.fade); lastArp = null; return; } lastArp = null;
    if (!(arpNext > t && arpNext < t + 1)) return; const T = 60 / bpm() * c.div, hits = arpStep(notes, slotAt(arpNext, T, c.barLock, lenOf(c.pattern)), c); if (hits.length && arpHits(hits.slice(0, 1), arpNext, T, c.gate, keyArp.fade)) closing = arpNext;
  }
  // Switched off: it drifts away like a drone does, over the same time, instead of stopping dead.
  function arpDrift() {
    keepKeys();
    if (!core || !(blend > 0) || !keyArpHeld.size) { arpCut(); return; }
    trailOff(true); const t = now(); for (const x of [lastArp, last2]) if (x?.end > t) x.ring(Math.max(.3, blend)); rolls1.length = rolls2.length = 0; keyArpHeld.clear(); arpFingers.clear(); lastArp = last2 = null; closing = 0; arpNext = next2 = -1; showLatched();
  }
  // A latched arp is like a drone: the end of a take leaves it alone, and Mute only silences it while you hold Mute.
  function arpCut(why = '') { const stays = why && arpRuns(); if (stays && why === 'pass') return; rolls1.length = rolls2.length = 0; if (!stays) { keepKeys(); keyArpHeld.clear(); arpFingers.clear(); showLatched(); } lastArp = null; last2 = null; closing = 0; arpOwn?.mute(); arpOwn2?.mute(); }

  /* ---------- chord presets ---------- */
  let activeChord = -1, chordSyn = null, chordGate = null, lastVoicing = null;
  const chordHeld = new Map();   // pad id → {ids, notes}
  function chordIntervals(rootMidi, d, k = keyAt(rootMidi)) {
    const pc = ((rootMidi - k.root) % 12 + 12) % 12;
    if (d.type === 'power') return [0, 7, 12];
    if (d.type === 'sus4') return [0, 5, 7];
    if (d.type === 'sus2') return [0, 2, 7];
    if (toneUp(k.scale, pc, 0) == null) return d.type === 'seventh' || d.type === 'ninth' ? [0, 4, 7, 10] : [0, 4, 7];
    const take = d.type === 'seventh' ? [0, 2, 4, 6] : d.type === 'ninth' ? [0, 2, 4, 6, 8] : d.type === 'add9' ? [0, 2, 4, 8] : [0, 2, 4];
    return take.map(i => toneUp(k.scale, pc, i));
  }
  function chordName(rootMidi, iv) {
    const has = x => iv.includes(x), pc = ((rootMidi % 12) + 12) % 12;
    let s = has(3) && !has(4) ? 'm' : '';
    if (has(6) && !has(7) && has(3)) s = has(10) ? 'm7♭5' : has(9) ? '°7' : '°';
    else if (has(11)) s += 'maj7'; else if (has(10)) s += '7';
    if (has(6) && !has(7) && has(4)) s += '♭5';
    if (has(14)) s = s.includes('7') ? s.replace('7', '9') : s + 'add9';
    if (iv.join() === '0,7,12') s = '5'; if (iv.join() === '0,5,7') s = 'sus4'; if (iv.join() === '0,2,7') s = 'sus2';
    return NAMES[pc] + s;
  }
  function voiceChord(rootMidi, d) {
    const iv = chordIntervals(rootMidi, d), pc = ((rootMidi % 12) + 12) % 12, base = 12 * (d.octave + 1) + pc;
    const build = (inv, sh) => { const n = iv.map(i => base + i + sh).sort((a, b) => a - b); for (let k = 0; k < inv; k++) n.push(n.shift() + 12); return n.sort((a, b) => a - b); };
    let notes = build(0, 0);
    if (d.smooth && lastVoicing) {
      let best = Infinity; const centre = 12 * (d.octave + 1) + 6;
      for (let inv = 0; inv < iv.length; inv++) for (const sh of [-12, 0, 12]) {
        const cand = build(inv, sh), mean = cand.reduce((a, b) => a + b, 0) / cand.length;
        if (Math.abs(mean - centre) > 9) continue;
        const cost = cand.reduce((s, x) => s + Math.min(...lastVoicing.map(l => Math.abs(l - x))), 0);
        if (cost < best) { best = cost; notes = cand; }
      }
    }
    lastVoicing = notes; return { notes, name: chordName(rootMidi, iv), iv, root: rootMidi };
  }
  function playChordNotes(notes, t, dur, style, d) {
    const gap = style === 'strum' ? d.strumMs / 1000 : 0;
    if (!chordSyn) { notes.forEach((n, j) => A.pluck(n, t + j * (gap || .012), chordGate, { dur: dur || 2.2, velocity: .55 })); return []; }
    if (dur) { notes.forEach((n, j) => chordSyn.play(n, Math.max(.05, dur - j * gap), { time: t + j * gap, velocity: .8 })); return []; }
    return notes.map((n, j) => chordSyn.noteOn(n, { time: t + j * gap, velocity: .8 }));
  }
  /* each note of the chord as its own little instrument */
  const PART_NAMES = { triad: ['Root', '3rd', '5th'], seventh: ['Root', '3rd', '5th', '7th'], ninth: ['Root', '3rd', '5th', '7th', '9th'], add9: ['Root', '3rd', '5th', '9th'], sus2: ['Root', '2nd', '5th'], sus4: ['Root', '4th', '5th'], power: ['Root', '5th', 'Octave'] };
  const partOf = (d, j) => ({ sound: '', level: .8, octave: 0, mode: 'hold', div: .5, gate: .6, wait: 0, pan: 0, ...d.parts?.[j] });
  const each = { made: new Map(), chords: [], on: false, count: 0 };
  function partVoice(j, d) {
    const p = partOf(d, j), ref = p.sound || 'chord:' + d.sound; let m = each.made.get(j);
    if (!m) { m = { g: A.nodes.gain(1), pan: core.ctx.createStereoPanner(), held: null, next: -1, ref: '' }; m.g.connect(m.pan).connect(chordGate); each.made.set(j, m); }
    m.g.gain.setTargetAtTime(p.level * (p.sound ? 1.3 : 1), now(), .02); m.pan.pan.setTargetAtTime(p.pan, now(), .02);
    if (m.ref !== ref) { const old = m.voice; if (old) { partStop(m, now()); setTimeout(() => old.end(), 2500); } m.ref = ref; m.voice = p.sound ? synthPart(m.g) : chordPart(m.g, d); }
    m.voice.use?.(p.sound); return m;
  }
  const synthPart = dest => { const e = arpSynth(core.ctx, dest); let k = 0; return { use(ref) { e.use(patchOf(ref) || patchOf('synth')); }, on(n, t) { const id = 'c' + ++k; e.on(id, n, {}, t); return id; }, off(id, t) { e.off(id, t); }, play(n, t, len) { const id = 'c' + ++k; e.on(id, n, {}, t); e.off(id, t + len); }, end: () => e.dispose() }; };
  function chordPart(dest, d) {
    const s = CHORD_SOUNDS[d.sound], syn = s?.[1] ? new A.Synth(dest, Object.assign({}, s[1], { level: s[1].level * d.level * 1.25 })) : null; if (!syn) return { on(n, t) { A.pluck(n, t, dest, { dur: 2.4, velocity: .6 }); }, off() {}, play(n, t, len) { A.pluck(n, t, dest, { dur: len * 2, velocity: .6 }); }, end() {} };
    return { on: (n, t) => syn.noteOn(n, { time: t, velocity: .8 }), off: (id, t) => syn.noteOff(id, { time: t }), play(n, t, len) { syn.play(n, Math.max(.05, len), { time: t, velocity: .8 }); }, end: () => syn.dispose() };
  }
  function partStop(m, t) { if (m.held) { m.voice.off(m.held.id, Math.max(t, m.held.t + .03)); m.held = null; } }
  // Which chord note is which: inversions move them around, so go by interval.
  function eachStart(v, d, t) {
    const left = [...v.notes], tones = v.iv.map(iv => { const k = left.findIndex(n => ((n - v.root - iv) % 12 + 12) % 12 === 0); return k < 0 ? null : left.splice(k, 1)[0]; });
    each.chords = [...each.chords.filter(c => c.t > t - 1 && c.t < t), { t, tones }].slice(-4); const beat = 60 / bpm(), fresh = !each.on; each.on = true;
    tones.forEach((n, j) => { const p = partOf(d, j), m = partVoice(j, d); partStop(m, t); if (n == null) return; const at = t + p.wait * beat, note = n + 12 * p.octave;
      if (p.mode === 'hold') { const id = m.voice.on(note, at); m.held = { id, t: at }; } else if (p.mode === 'once') m.voice.play(note, at, beat * p.gate); else if (p.mode === 'pulse' && (fresh || m.next < 0)) m.next = onGrid(beat * p.div, t, true); });
    for (const [j, m] of each.made) if (j >= tones.length) partStop(m, t);
  }
  function eachStop(t = now()) { each.on = false; each.chords = []; for (const m of each.made.values()) { partStop(m, t); m.next = -1; } }
  function eachTick(d, t0, horizon) {
    if (!each.on) return; const beat = 60 / bpm();
    for (const [j, m] of each.made) { const p = partOf(d, j); if (p.mode !== 'pulse') { m.next = -1; continue; } const T = beat * p.div; if (m.next < t0 - .2 || m.next > t0 + T + .3) m.next = onGrid(T, t0 + .01, true);
      while (m.next < horizon) { const t = Math.max(m.next, t0), n = each.chords.filter(c => c.t <= t + .004).pop()?.tones[j]; if (n != null) m.voice.play(n + 12 * p.octave, t + p.wait * beat, Math.max(.04, T * p.gate)); m.next = after(m.next, T, true); } }
  }
  async function chordActivate(i) {
    if (activeChord === i) { chordDeactivate(); return; }
    chordDeactivate(); const d = chords[i]; if (!d) return;
    const c = await sound(); activeChord = i; lastVoicing = null;
    c.chordOn(true); chordGate = A.nodes.gain(1); chordGate.connect(c.chordFx.input);
    const s = CHORD_SOUNDS[d.sound]; chordSyn = s && s[1] ? new A.Synth(chordGate, Object.assign({}, s[1], { level: s[1].level * d.level * 1.25 })) : null;
    c.chordVerb.set('mix', d.space);
    if (d.seq?.on && d.seq.degrees?.length) seqStart(); else seq.on = false;
    renderRow();
    api.status?.('Chords "' + d.name + '" · ' + (d.seq?.on ? 'playing the progression' : d.zone === 'top' ? 'top rows play chords, bottom row plays bass' : 'every pad plays a chord'));
  }
  function chordDeactivate() {
    if (activeChord < 0) return;
    seq.on = false; for (const id of [...chordHeld.keys()]) chordUp(id); rideHome();
    const syn = chordSyn, g = chordGate; chordSyn = null; chordGate = null; activeChord = -1;
    eachStop(); const parts = [...each.made.values()]; each.made.clear();
    syn?.allOff(); setTimeout(() => { for (const m of parts) { m.voice?.end(); m.g.disconnect(); m.pan.disconnect(); } syn?.dispose(); if (g) A.nodes.off(g); }, 2500); setTimeout(() => { if (activeChord < 0) core?.chordOn(false); }, 8000);
    renderRow();
  }
  // Pads call these while a chord preset is active.
  let lastTouch = -1;
  function chordDown(id, midi) {
    lastTouch = now();
    const d = chords[activeChord]; if (!d || !chordGate) return;
    chordUp(id);
    const v = voiceChord(midi, d), t = now(), entry = { ids: [], notes: v.notes, next: t, i: 0 }; ride(v, t);
    if (d.each) { entry.v = v; eachStart(v, d, t); }
    else if (d.style === 'stab') playChordNotes(v.notes, t, .2, 'stab', d);
    else if (d.style !== 'arp') entry.ids = playChordNotes(v.notes, t, chordSyn ? null : 2.4, d.style === 'strum' ? 'strum' : 'hold', d);
    chordHeld.set(id, entry); api.status?.(v.name + ' · ' + v.notes.map(noteName).join(' '));
  }
  function chordUp(id) {
    const e = chordHeld.get(id); if (!e) return; chordHeld.delete(id);
    e.ids.forEach(x => chordSyn?.noteOff(x));
    if (e.v && !seq.on) { const last = [...chordHeld.values()].pop(), d = chords[activeChord]; if (last?.v && d) eachStart(last.v, d, now()); else eachStop(); }
    if (!chordHeld.size && chordGate && !seq.on) { holdParam(chordGate.gain, now()); chordGate.gain.setTargetAtTime(1, now(), .03); }
  }
  // Live arpeggio and pulse while pads are held; the chord progression when a preset has one.
  const seq = { on: false, next: 0, step: 0, pulse: 0, nextPulse: 0, notes: [] };
  function seqStart() { seq.on = true; seq.step = 0; seq.pulse = 0; seq.next = seq.nextPulse = now() + .08; lastVoicing = null; }
  function arpNote(notes, i, d) {
    const list = []; for (let o = 0; o < d.arpOct; o++) notes.forEach(n => list.push(n + 12 * o));
    const L = list.length; if (!L) return null;
    if (d.arp === 'down') return list[L - 1 - (i % L)];
    if (d.arp === 'updown') { const p = i % Math.max(1, 2 * L - 2); return list[p < L ? p : 2 * L - 2 - p]; }
    if (d.arp === 'random') return list[Math.floor(Math.random() * L)];
    return list[i % L];
  }
  function degreeChord(deg, d) {
    const k = key(), sc = harmonyOf(k.scale), pc = (k.root + sc[(deg - 1 + 7) % 7]) % 12;
    return voiceChord(12 * (d.octave + 1) + pc, d);
  }
  const clockOff = [];
  function startClock() {
    clockOff.push(A.clock.add(sceneTick)); clockOff.push(A.clock.add(autoTick));
    clockOff.push(onClock((t0, horizon) => {
      const d = chords[activeChord]; if (!d || !chordGate) return;
      const pulseT = 60 / bpm() * d.rate;
      if (seq.on) {
        const stepT = 60 / bpm() * (d.seq.beats || 4), degs = d.seq.degrees;
        if (seq.next < t0 - .2) seq.next = t0;
        while (seq.next < horizon) {
          const deg = degs[seq.step % degs.length], v = degreeChord(deg, d), t = Math.max(seq.next, t0);
          seq.notes = v.notes; ride(v, t);
          if (d.each) eachStart(v, d, t);
          else if (d.style === 'hold' || d.style === 'strum' || d.style === 'pulse') playChordNotes(v.notes, t, stepT * .96, d.style === 'strum' ? 'strum' : 'hold', d);
          else if (d.style === 'stab') playChordNotes(v.notes, t, .22, 'stab', d);
          const label = ROMAN[(deg - 1 + 7) % 7] + ' · ' + v.name;
          setTimeout(() => { if (seq.on) seqLabel(label); }, Math.max(0, (t - t0) * 1000));
          seq.step++; seq.next += stepT;
        }
      }
      if (d.each) { eachTick(d, t0, horizon); return; }
      const pulsing = d.style === 'pulse' || d.style === 'arp';
      const held = [...chordHeld.values()].pop(), notes = seq.on ? seq.notes : held?.notes;
      if (!pulsing || !notes?.length) return;
      if (seq.nextPulse < t0 - .2) seq.nextPulse = t0;
      while (seq.nextPulse < horizon) {
        const t = Math.max(seq.nextPulse, t0);
        if (d.style === 'pulse') { if (chordSyn) gatePulse(chordGate.gain, t, pulseT * d.gate, { attack: .005, decay: .12, depth: 1 }); else playChordNotes(notes, t, pulseT * d.gate * 2, 'strum', d); }
        else { const n = arpNote(notes, seq.pulse, d); if (n != null) { if (chordSyn) chordSyn.play(n, Math.max(.05, pulseT * d.gate), { time: t, velocity: .8 }); else A.pluck(n, t, chordGate, { dur: pulseT * 2, velocity: .6 }); } }
        seq.pulse++; seq.nextPulse += pulseT;
      }
    }));
  }

  /* ---------- metronome and beats ---------- */
  const beatRun = { click: false, beat: false, next: 0, step: 0 };
  const stepsPerBeat = () => beats.res === 16 ? 4 : 2;
  const stepsPerBar = () => Math.max(1, Math.round(barQuarters(songInfo()) * stepsPerBeat()));
  // A pattern shorter than the bar repeats to fill it. Longer ones keep their extra steps for when you change back.
  function fitPattern() {
    const n = stepsPerBar();
    for (const r of ['kick', 'snare', 'hat']) { const a = Array.isArray(beats[r]) && beats[r].length ? beats[r] : [0]; beats[r] = Array.from({ length: Math.max(n, a.length) }, (_, i) => a[i % a.length] ? 1 : 0); }
  }
  const cell = (r, s) => beats[r][s % Math.max(1, beats[r].length)];
  async function beatsToggle(which) {
    beatRun[which] = !beatRun[which];
    if (beatRun[which]) { await sound(); if (!beatRun.click || !beatRun.beat) { beatRun.next = -1; } }
    renderRow(); api.status?.(which === 'click' ? (beatRun.click ? 'Metronome on · ' + Math.round(bpm()) + ' BPM' : 'Metronome off') : (beatRun.beat ? 'Beat "' + beats.name + '" on · ' + Math.round(bpm()) + ' BPM' : 'Beat off'));
  }
  clockOff.push(onClock((t0, horizon) => {
    if (!core || (!beatRun.click && !beatRun.beat)) return;
    const stepT = 60 / bpm() / stepsPerBeat(), spb = stepsPerBeat(), info = songInfo(), unit = info.note === 8 ? spb / 2 : spb, accents = accentsOf({ meter: info.meter || 4, note: info.note || 4 });
    keepBar(t0); if (beatRun.next < t0 - .2) { const was = [beatRun.click, beatRun.beat]; beatRun.click = beatRun.beat = false; const at = onGrid(stepT, t0 + .05); [beatRun.click, beatRun.beat] = was; beatRun.next = at; }
    while (beatRun.next < horizon) {
      const s = slotAt(beatRun.next, stepT), swing = s % 2 ? beats.swing * stepT * .5 : 0, t = Math.max(beatRun.next, t0) + swing;
      if (beatRun.click && s % unit === 0) A.drum('rim', t, core.clickBus, { level: [info.note === 8 ? .22 : .38, .5, .75][accents[s / unit] ?? 0] * beats.click });
      if (beatRun.beat) {
        if (cell('kick', s)) drumHit('kick', t), A.drum('kick', t, core.beatBus, { level: .9 * beats.level });
        if (cell('snare', s)) drumHit('snare', t), A.drum('snare', t, core.beatBus, { level: .7 * beats.level });
        if (cell('hat', s)) drumHit('hat', t), A.drum('hat', t, core.beatBus, { level: (s % spb ? .32 : .45) * beats.level });
      }
      beatRun.next = after(beatRun.next, stepT);
    }
  }));
  // The loop starts a pass: beats, clicks and chord progressions restart on its downbeat.
  window.addEventListener('phase-pass', e => {
    const t = e.detail?.time; if (!Number.isFinite(t) || t < now() - .05) return;
    if (seq.on) { seq.next = seq.nextPulse = t; seq.step = 0; seq.pulse = 0; }
  });
  window.addEventListener('phase-key', () => {
    live.forEach((x, i) => { if (x) { const d = drones[i]; if (d.follow && !d.ride && !d.chase && placedOn(i) == null) x.root = homeRoot(d); droneRefresh(i, .35); } }); lastVoicing = null; relink(); lightKeys();
    const on = live.map((r, i) => r && drones[i]).filter(Boolean);
    { const went = live.map((x, i) => x && drones[i].follow && !drones[i].ride && !drones[i].chase && placedOn(i) == null && drones[i].name + ' ' + noteName(x.root)).filter(Boolean); if (went.length) api.status?.('Following the key: ' + went.join(' · ')); }
  });

  /* ---------- scenes ---------- */
  const saveScenes = () => write('phase:scenes', scenes), sceneOpt = Object.assign({ wait: '1' }, read('phase:scene-opt', {}));
  const beatKeeps = () => songRuns() || beatRun.beat || beatRun.click || keyArpHeld.size > 0 || live.some(r => r && (r.next >= 0 || r.arpNext >= 0));
  // Everything that makes the sound right now. The mix sliders stay out of it.
  function takeScene(name, at = []) {
    const { latch, on, ...arp } = clone(keyArp);
    return { name, at, patch: api.getPatch(), drones: clone(drones), live: live.map(r => r ? r.mine ?? r.root : null), roots: [...split.roots], octs: [...split.octs], act: [...split.act], sung: [...split.sung], link: split.link, chords: clone(chords), chord: activeChord, beats: clone(beats), beat: beatRun.beat, click: beatRun.click, keyArp: { ...arp, on, latch }, latched: arpRuns() ? [...keyArpHeld.values()] : [], pedalSlots: clone(pedalSlots), patterns: clone([...new Set(patUsers().map(a => ownPat(a.pattern)))].filter(Boolean)) };
  }
  // The sounds alone, for noticing that you changed a scene since you saved it.
  const sceneSig = s => { const { bpm: _, tuning, ...patch } = s.patch, { on, latch, ...arp } = s.keyArp; return JSON.stringify(sortKeys({ patch, drones: s.drones, chords: s.chords, beats: s.beats, arp })); };
  const autoName = () => { const used = scenes.map(s => s.name), part = songInfo().sectionName; for (const n of [part && !/^bar/i.test(part) ? part.slice(0, 16) : '', 'Verse', 'Chorus', 'Bridge', 'Intro', 'Outro', 'Break']) if (n && !used.includes(n)) return n; return 'Scene ' + (scenes.length + 1); };
  function addScene() { if (scenes.length >= MAX_SCENES) return; scenes.push(takeScene(autoName())); sceneNow = scenes.length - 1; saveScenes(); renderRow(); renderLab(); api.status?.('Saved “' + scenes[sceneNow].name + '”. Change the sound, then save another to switch to.'); }
  function updateScene(i) { const { name, at } = scenes[i]; scenes[i] = takeScene(name, at); sceneNow = i; saveScenes(); renderRow(); renderLab(); api.status?.('“' + name + '” now has what you hear.'); }
  function askScene(i, at = null) {
    if (!scenes[i]) return; if (at == null && waiting?.i === i) { waiting = null; renderRow(); api.status?.('Staying here.'); return; }
    const t = now(); let line = at;
    if (line == null && sceneOpt.wait !== '0' && core) {
      if (beatKeeps()) { keepBar(t); const len = gridBar * (+sceneOpt.wait || 1); if (gridAt >= 0 && len) line = gridAt + Math.ceil((t + .1 - gridAt) / len) * len; }
      else if (seq.on) line = seq.next > t + .05 ? seq.next : seq.next + 60 / bpm() * (chords[activeChord]?.seq.beats || 4);
    }
    if (line == null || line <= t + .02) { void playScene(i, null); return; }
    waiting = { i, at: line }; renderRow(); if (at == null) api.status?.('“' + scenes[i].name + '” comes in on the ' + (+sceneOpt.wait > 1 && beatKeeps() ? 'next ' + sceneOpt.wait + '-bar line.' : beatKeeps() ? 'next bar.' : 'next chord.'));
  }
  let sceneAt = null;   // where the song was, for scenes that come in by themselves
  function sceneTick(t0) {
    if (waiting && t0 >= waiting.at - .032) { const { i, at } = waiting; waiting = null; void playScene(i, at); }
    const info = songInfo(), here = scenes.some(s => s.at.length) && !info.songPlaying ? songAt(t0 + .13) : null; if (here == null) { sceneAt = null; return; }
    if (waiting && waiting.at > t0) { sceneAt = here; return; }
    // The latest section start at or before this moment decides which scene belongs here.
    const from = sceneAt; sceneAt = here; let best = null; scenes.forEach((s, i) => s.at.forEach(a => { if (a <= here + .002 && (!best || a > best.a)) best = { i, a }; }));
    if (!best || best.i === sceneNow && from != null && here >= from) return;
    if (from == null || here < from || from < best.a - .001) { if (best.i !== sceneNow) askScene(best.i, t0 + .13 - (here - best.a)); }
  }
  async function playScene(i, at, given = null) {
    let s = given || scenes[i]; if (!s) return; s = { ...s, keyArp: clone(s.keyArp), drones: clone(s.drones) }; mergePatterns(s.patterns, s); const old = sceneNow >= 0 && scenes[sceneNow] && sceneNow !== i ? { i: sceneNow, name: scenes[sceneNow].name, was: sceneSig(scenes[sceneNow]), mine: takeScene(scenes[sceneNow].name, scenes[sceneNow].at) } : null;
    sceneNow = i; if (s.live.some(v => v != null) || s.beat || s.click || s.chord >= 0 || s.keyArp.on) { if (!core) await sound(); }
    const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b)), { bpm: x1, tuning: x2, ...patchNow } = api.getPatch(), { bpm: x3, tuning: x4, ...patchNext } = s.patch;
    if (!same(patchNow, patchNext)) api.setPatch({ ...clone(s.patch), bpm: bpm() }); pedalSlots = clone(s.pedalSlots || pedalSlots);
    // The arp: its sound, whether the pads play it, and the chord it holds by itself.
    const flipTo = !!s.keyArp.on, latched = s.latched || [], change = () => { const div = keyArp.div; fillArp(clone(s.keyArp)); keyArp.shape = { ...NO_SHAPE, ...keyArp.shape }; if (!knowsPat(keyArp.pattern)) keyArp.pattern = 'up'; if (keyArp.div !== div) arpNext = -1; };
    if (flipTo !== keyArp.on) api.swapHeld(change); else change(); if (arpOwn) arpOwn.gain.setTargetAtTime(keyArp.level, now(), .02); forget();
    for (const id of [...keyArpHeld.keys()]) if (!arpFingers.has(id)) { if (keyArpHeld.size === 1 && !latched.length) keyArpUp(id, true); else keyArpHeld.delete(id); }
    latched.forEach((m, k) => keyArpHeld.set('scene' + k, m)); if (latched.length) arpOff ||= onClock((t0, h) => { if (keyArpHeld.size) arpTick(t0, Math.min(h, t0 + .11)); });
    // Drones in both scenes glide to their new sound and note. Others fade out or swell in.
    const next = SEATS.map(k => fullDrone(s.drones[k])), roots = s.live; live.forEach((run, k) => { if (run && (!next[k] || roots[k] == null)) droneOff(k); }); drones = next; if (s.roots) { split.roots = SEATS.map(k => s.roots[k] ?? null); split.octs = SEATS.map(k => s.octs?.[k] ?? null); if (Array.isArray(s.act)) { split.act = [...s.act]; split.sung = [...(s.sung || [])]; if (LINKS[s.link]) split.link = s.link; } }
    SEATS.forEach(k => { if (roots[k] == null || !drones[k]) return; const m = s.roots ? drones[k].chase ? roots[k] : noteFor(k) : drones[k].ride && rideNow ? rideRoot(drones[k]) : roots[k]; if (live[k]) { live[k].div = drones[k].pulse.div; live[k].adiv = drones[k].arp.div; } void droneOn(k, m, true).then(() => { if (live[k]) syncMotion(k, now()); }); });
    if (split.on && !drones[split.sel]) split.sel = Math.max(0, drones.findIndex(Boolean));
    // Chords carry on if they are the same ones.
    const keep = s.chord === activeChord && same(chords[s.chord] || null, s.chords[s.chord] || null); if (!keep && activeChord >= 0) chordDeactivate(); chords = [0, 1, 2, 3].map(k => clone(s.chords[k] || null));
    if (!keep && s.chord >= 0 && chords[s.chord]) await chordActivate(s.chord).then(() => { if (seq.on && at) seq.next = seq.nextPulse = Math.max(at, now()); });
    beats = clone(s.beats); fitPattern(); const starts = (s.beat || s.click) && !beatRun.beat && !beatRun.click; beatRun.beat = !!s.beat; beatRun.click = !!s.click; if (starts) beatRun.next = -1;
    if (hush && s.live.some(v => v != null)) { hush = false; core?.loud.gain.setTargetAtTime(api.droneVolume?.() ?? 1, now(), .02); }
    if (arpRuns()) chasedTo = [...keyArpHeld.values()].pop(); if (arpRuns() || droneLed()) relinkSoon(200); save(); showFlip(); showLatched(); renderRow(); renderSlots(); drawKeys(); if (labBox.isConnected) renderLab(); api.status?.(s.name);
    if (old && sceneSig(old.mine) !== old.was) { const k = scenes.findIndex(v => v.name === old.name), before = k >= 0 && scenes[k]; if (before) { scenes[k] = { ...old.mine, at: before.at }; saveScenes(); renderLab(); nudge('“' + old.name + '” kept what you changed.', [['↶ Put its old sound back', () => { const j = scenes.findIndex(v => v.name === old.name); if (j >= 0) { scenes[j] = { ...before, at: scenes[j].at }; saveScenes(); renderLab(); } }]]); } }
  }
  // What was running, so a closed or crashed app can pick up where it was. The sounds themselves are saved already.
  const running = () => ({ live: live.map(r => r ? r.mine ?? r.root : null), latched: arpRuns() ? [...keyArpHeld.values()] : [], chord: activeChord, beat: beatRun.beat, click: beatRun.click, scene: sceneNow });
  const lastRun = read('phase:running', null); let runSaved = '', runReady = false, wantBack = null;
  if (Number.isInteger(lastRun?.scene) && scenes[lastRun.scene]) sceneNow = lastRun.scene;
  // Turn the same things on again. If a scene was switched since, go back to the one it was.
  async function bringBack(b) {
    const other = b.scene !== sceneNow && scenes[b.scene], s = other ? clone(scenes[b.scene]) : takeScene('Again');
    await playScene(other ? b.scene : sceneNow, null, { ...s, live: SEATS.map(k => Number.isFinite(b.live?.[k]) ? b.live[k] : null), latched: (b.latched || []).filter(Number.isFinite), chord: s.chords[b.chord] ? b.chord : -1, beat: !!b.beat, click: !!b.click });
  }
  const noteRunning = () => { if (!runReady || document.hidden || wantBack) return; const r = running(), s = JSON.stringify(r); if (s !== runSaved) { runSaved = s; write('phase:running', r); } };
  setInterval(noteRunning, 1000);
  function offerBack() {
    const r = lastRun, on = [...(Array.isArray(r?.live) ? r.live : []).map((v, k) => v != null && drones[k]?.name).filter(Boolean), r?.latched?.length && 'the arp', r?.chord >= 0 && chords[r.chord]?.name, r?.beat && 'the beat', r?.click && 'the click'].filter(Boolean);
    runReady = true; if (!on.length || live.some(Boolean) || beatRun.beat) return; wantBack = r;
    const show = () => { if (!wantBack) return; nudge('Still set up from last time: ' + on.join(', ') + '.', [['▶ Bring it back', () => { const b = wantBack; wantBack = null; void bringBack({ ...b, scene: sceneNow }); }]]); const left = () => { if (nudgeBox && !nudgeBox.isConnected) nudgeBox = null; }; setTimeout(() => { left(); wantBack = null; }, 15000); };
    // A rescued take is told first.
    const wait = () => nudgeBox?.isConnected ? setTimeout(wait, 500) : show(); wait();
  }
  window.addEventListener('phase-song', () => setTimeout(offerBack, 300), { once: true });
  function sceneChips() {
    const box = el('div', 'px-scenes'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Scenes');
    scenes.forEach((s, i) => { const next = waiting?.i === i, b = button(s.name, () => askScene(i), 'px-scene' + (i === sceneNow ? ' on' : '') + (next ? ' next' : '')); b.setAttribute('aria-pressed', String(i === sceneNow)); b.title = 'Scene: tap to switch · hold to edit in Build'; longPress(b, () => openLab('scenes')); box.append(b); });
    if (scenes.length < MAX_SCENES) { const b = button(scenes.length ? '＋' : '＋ Scene', addScene, 'px-scene add'); b.setAttribute('aria-label', 'Save what is on now as a scene'); b.title = 'Save what is on now as a scene'; box.append(b); } return box;
  }
  function scenesEditor() {
    const box = el('div', 'px-editor'); box.append(el('p', 'px-hint', 'A scene remembers your synth, drones, arp, chords and beat, and which of them are on. Save one for the verse and one for the chorus, then switch with the orange buttons on Play.'),
      choice('Switch', [['1', 'On the next bar'], ['2', 'On the next 2-bar line'], ['4', 'On the next 4-bar line'], ['0', 'Right away']], sceneOpt.wait, v => { sceneOpt.wait = v; write('phase:scene-opt', sceneOpt); }));
    const parts = songInfo().sections || [];
    scenes.forEach((s, i) => {
      const card = el('div', 'scene-card' + (i === sceneNow ? ' on' : '')), nameIn = el('input'), on = s.drones.map((d, k) => d && s.live[k] != null && d.name).filter(Boolean), line = el('div', 'px-line'); nameIn.type = 'text'; nameIn.value = s.name; nameIn.maxLength = 16; nameIn.setAttribute('aria-label', 'Scene name'); nameIn.onchange = () => { s.name = nameIn.value.trim() || 'Scene ' + (i + 1); saveScenes(); renderRow(); };
      const has = ['Synth: ' + s.patch.name, on.length ? 'Drones: ' + on.join(', ') : 'No drones', (s.keyArp.on || s.latched.length) && 'Arp: ' + (s.keyArp.name || 'plain') + (s.latched.length ? ' (latched)' : ''), s.chord >= 0 && s.chords[s.chord] && 'Chords: ' + s.chords[s.chord].name, s.beat && 'Beat: ' + s.beats.name].filter(Boolean).join(' · ');
      line.append(button('▶ Switch to it', () => askScene(i), 'primary'), button('Update with what’s on now', () => updateScene(i)), button('Delete', () => { if (!confirm('Delete the scene “' + s.name + '”?')) return; scenes.splice(i, 1); waiting = null; sceneNow = sceneNow === i ? -1 : sceneNow > i ? sceneNow - 1 : sceneNow; saveScenes(); renderRow(); renderLab(); }, 'danger')); card.append(nameIn, el('p', 'px-hint', has));
      if (parts.length > 1) { const chips = el('div', 'px-chips'); chips.append(el('span', 'px-label', 'Comes in by itself at')); for (const p of parts) { const yes = s.at.some(a => Math.abs(a - p.a) < .02), b = button(p.name, () => { scenes.forEach(o => { o.at = o.at.filter(a => Math.abs(a - p.a) >= .02); }); if (!yes) s.at.push(p.a); saveScenes(); renderLab(); }, 'chip' + (yes ? ' on' : '')); b.setAttribute('aria-pressed', String(yes)); chips.append(b); } card.append(chips); }
      card.append(line); box.append(card);
    });
    if (scenes.length < MAX_SCENES) box.append(button('＋ Save what’s on now as a scene', addScene, 'primary')); if (scenes.length && parts.length < 2) box.append(el('p', 'px-hint', 'Split the song into sections in Takes, and scenes can come in by themselves.')); return box;
  }

  /* ---------- Play row ---------- */
  const row = el('div', 'px-row'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Drones, chords, metronome and beats');
  const seqText = el('span', 'px-seqlabel');
  function seqLabel(t) { seqText.textContent = t; }
  // Lab is gone. Whatever used to open there opens where you use it now.
  function openLab(section) { if (['chords', 'beats', 'scenes', 'moves'].includes(section)) { songMore = section; api.view('song'); api.drawSong?.(); setTimeout(() => document.querySelector('.song-more details[open]')?.scrollIntoView({ block: 'start' }), 60); return; } if (section === 'soundlab') { api.view('synth'); api.showApart?.(); return; } { if (section === 'drones') { openSound(ui.drone, 'all'); return; } if (section === 'arp') { arpMore = 'all'; api.view('arp'); renderLab(); return; } if (section === 'roll') { api.view('synth'); void api.suggest?.('synth'); return; } } api.view('lab'); requestAnimationFrame(() => { const d = labHost.querySelector('details[data-px="' + section + '"]'); if (d) { labHost.querySelectorAll('details.px-fold').forEach(o => { if (o !== d) o.open = false; }); d.open = true; d.scrollIntoView({ block: 'start' }); } }); }
  // Starts whichever drones are still off. It only stops them once every one of them is playing.
  const allOn = () => drones.some(Boolean) && drones.every((d, i) => !d || live[i]);
  let togetherB = null; const showTogether = () => { if (togetherB?.isConnected) togetherB.textContent = allOn() ? '■ Stop all' : '▶ Hear all together'; };
  function togetherNow() { if (allOn()) live.forEach((_, i) => droneOff(i)); else drones.forEach((d, i) => { if (d && !live[i]) droneOn(i, null, true).catch(e => api.status?.(e.message)); }); }
  // Shown once there is something to take back.
  let undoB = null; const showUndo = () => { if (!undoB) return; const n = takes?.()?.stepName?.() || ''; undoB.hidden = !n; undoB.title = n ? 'Undo ' + n : ''; undoB.setAttribute('aria-label', n ? 'Undo ' + n : 'Nothing to undo'); }; setInterval(() => { if (currentView() === 'play' && !document.hidden) showUndo(); }, 400);
  const linkB = button('🔗', () => openLink(), 'px-link'); let holdB = null; const holding = () => keyArp.latch || !!api.keptNow?.();
  const drawHold = () => { if (!holdB) return; holdB.classList.toggle('on', holding()); holdB.classList.toggle('live', arpRuns() || !!api.keptNow?.()); holdB.setAttribute('aria-pressed', String(holding())); };
  function holdButton() { holdB = button('Hold', () => setLatch(!holding()), 'px-latch'); holdB.setAttribute('aria-label', 'Hold the arp and synth after you let go'); holdB.title = 'The arp and synth keep going when you let go'; drawHold(); longPress(holdB, openHold); return holdB; }
  // Upright, one line you never have to swipe: the arp, the sound, save and Hold. Sideways the same things lead the top row.
  const homeLine = el('div', 'px-home'), arpPick = () => dressed(arpMenu(false, true), 'Arp', keyArp.name || (keyArp.on ? 'Your own arp' : 'Pick an arp'), 'px-arp'), heard = () => keyArp.on && keyArp.voice !== 'synth' ? soundName(keyArp.voice) : api.getPatch().name; let homeName = '';
  function drawHome() {
    if (wide.matches) { homeLine.replaceChildren(); return; } homeLine.classList.toggle('in-row', split.on); homeName = heard(); const keep = button('💾', () => keyArp.on ? quickSaveArp() : api.library?.('synth'), 'px-keep'); keep.setAttribute('aria-label', keyArp.on ? 'Save this arp with its sound' : 'Save this sound'); const snd = keyArp.on ? soundMenu(keyArp.voice, false, v => { setArpVoice(v); forget(); drawHome(); }) : synthMenu(); snd.setAttribute('aria-label', keyArp.on ? 'Sound the arp plays' : 'Sound'); homeLine.replaceChildren(arpPick(), dressed(snd, keyArp.on ? 'Arp sound' : 'Sound', homeName, 'px-snd'), keep, holdButton());
  }
  const homeSoon = () => setTimeout(() => { if (!wide.matches && !homeLine.contains(document.activeElement)) drawHome(); }, 0); api.subscribePatch(() => { if (heard() !== homeName) homeSoon(); }); for (const n of ['phase-picks', 'phase-for-song']) addEventListener(n, homeSoon); addEventListener('phase-library', () => setTimeout(() => { renderRow(); renderScreen(); }, 0));
  // Which beat you are on, whenever something keeps time: the song, an arp, the click, the beat or a pulsing drone.
  const beatAt = () => { const info = songInfo(), of = info.meter || 4, run = gridAt >= 0 && gridBar > 0 && (songRuns() || keyArpHeld.size > 0 || beatRun.click || beatRun.beat || live.some((r, i) => r && drones[i] && (drones[i].pulse.on || drones[i].arp.on))); if (!run) return { beat: -1, of }; const t = now() - (Math.min(.3, api.ctx?.()?.outputLatency || 0)); return { beat: Math.floor((((t - gridAt) % gridBar + gridBar) % gridBar) / gridBar * of + .02) % of, of }; };
  const beatClock = setupBeatClock({ open: () => api.tempoPanel?.(), tempo: () => bpm(), at: beatAt }); api.beatClock = beatClock;
  let tempoB = null; const tempoNow = () => String(+bpm().toFixed(2)); window.addEventListener('phase-tempo', () => { if (!tempoB?.isConnected) return; });
  // Saving touches many things at once. Each part of the screen then redraws once, one after the other, so the arps and drones get their turn in between.
  let batch = null; function atOnce(fn) { if (batch) return fn(); batch = new Set(); try { return fn(); } finally { const l = [...batch]; batch = null; l.forEach((f, i) => setTimeout(f, 60 + i * 60)); } }
  function renderRow() { if (batch) { batch.add(renderRow); return; } setTimeout(() => { api.drawArp?.(); api.drawLive?.(); }, 0); if (typeWas !== (typeWas = linkType()) && !split.chord) relinkSoon(); linkB.hidden = !made().length;
    if (aqDrag) { aqDrag = 2; return; }   // a finger is on an arp slider
    const place0 = [row.scrollLeft, row.querySelector('.dk-b')?.scrollLeft || 0], tops = []; for (let n = row.parentElement; n; n = n.parentElement) if (n.scrollTop) tops.push([n, n.scrollTop]);
    showTogether();
    const speed = beatClock('px-tempo'); tempoB = speed;
    row.replaceChildren(); row.classList.toggle('split', split.on); document.body.classList.toggle('drones-on', live.some(Boolean)); document.body.classList.toggle('drone-split', split.on);
    if (split.on) row.append(splitTools()); else knobHost.replaceChildren(); const sceneBar = sceneChips(); if (split.on) row.querySelector('.dk-b')?.prepend(sceneBar); else row.append(sceneBar);
    if (moves().lanes.some(l => l.pts.length)) { const b = button('〜 Moves', () => { moves().off = !moves().off; takes?.()?.saveMoves(); renderRow(); api.status?.(moves().off ? 'Moves are off for this song' : 'Moves are on for this song'); }, 'px-moves' + (moves().off ? '' : ' on')); b.setAttribute('aria-pressed', String(!moves().off)); b.title = 'Recorded control moves for this song · hold to edit in Build'; longPress(b, () => openLab('moves')); row.append(b); }
    const droneBox = el('div', 'px-group'), chordBox = el('div', 'px-group');
    // While the arp is on, its quick controls lead the row: a whole arp, its speed, its pattern, its voice.
    if (!split.on && !wide.matches) playLine.after(homeLine); drawHome(); const lead = wide.matches ? [holdButton(), arpPick()] : [];
    if (!keyArp.on && lead.length) { if (split.on) row.querySelector('.dk-b')?.prepend(...lead); else row.append(...lead); }
    if (split.on) row.querySelector('.dk-a')?.firstElementChild?.after(speed); else row.prepend(speed);
    const homeIn = () => { if (split.on && !wide.matches) row.querySelector('.dk-b')?.prepend(homeLine); };
    { const u = api.undoLine(true); u.classList.toggle('mini', split.on); speed.after(u); } undoB = button('⌫ Undo take', () => { const r = takes?.(); if (r) void r.undoLast().then(showUndo).catch(e => api.status?.(e.message)); }, 'px-undo'); if (split.on) row.querySelector('.dk-b')?.prepend(undoB); else speed.after(undoB); showUndo(); if (api.loadChip) speed.after(api.loadChip);
    if (keyArp.on) {
      const pick2 = arpMenu(true);
      const arpRate = speedMenu(keyArp.div, v => { keyArp.div = v; arpNext = -1; save(); renderRow(); }); arpRate.setAttribute('aria-label', 'Synth arpeggio rate');
      const pat = el('select', 'px-voice'); pat.setAttribute('aria-label', 'Arp pattern'); for (const [v, t] of ARP_PATTERNS) pat.add(new Option(t, v, false, v === keyArp.pattern)); pat.onchange = () => { keyArp.pattern = pat.value; save(); renderRow(); };
      const v = soundMenu(keyArp.voice, false, setArpVoice); v.className = 'px-voice'; v.setAttribute('aria-label', 'Synth arp voice');
      const adjust = button('⚙ Adjust', () => { aq.open = true; renderRow(); }, 'px-adjust'); adjust.title = 'Change the arps while they play'; const keepArp = button('💾 Save arp', quickSaveArp, 'px-savearp'); keepArp.title = 'One tap keeps this arp with the sound you hear'; keepArp.setAttribute('aria-label', 'Save this arp'); const bits = wide.matches ? [...lead, pick2, keepArp] : [pick2]; if (split.on) row.querySelector('.dk-b')?.prepend(...bits); else { const box = el('div', 'px-group'); box.append(...bits); row.append(box); }
    }
    if (!split.on) { droneBox.append(button('∿ Drone + Synth', () => setSplit(true), 'px-split')); if (live.some(Boolean)) droneBox.append(button('■ Drones', () => live.forEach((r, i) => { if (r) droneOff(i); }), 'px-alldrones on')); }
    chords.forEach((d, i) => {
      if (!d) return;
      const on = activeChord === i, b = button('♯ ' + d.name, () => chordActivate(i), 'px-chord' + (on ? ' on' : ''));
      b.setAttribute('aria-pressed', String(on)); b.title = 'Chords: tap to turn the pads into chords · hold to edit in Build';
      longPress(b, () => openLab('chords')); chordBox.append(b);
    });
    if (!split.on) droneBox.append(button('● Free play', () => void api.justPlay?.(), 'px-song px-just'));
    if (activeChord >= 0 && chords[activeChord]?.seq?.on) chordBox.append(seqText);
    const click = button('♩ Click', () => beatsToggle('click'), 'px-beat' + (beatRun.click ? ' on' : '')); click.setAttribute('aria-pressed', String(beatRun.click));
    const beat = button('▦ ' + beats.name, () => beatsToggle('beat'), 'px-beat' + (beatRun.beat ? ' on' : '')); beat.setAttribute('aria-pressed', String(beatRun.beat));
    longPress(beat, () => openLab('beats')); beat.title = 'Beat machine: tap to start or stop · hold to edit in Build';
    const nav = el('div', 'px-nav');
    for (const [v, t] of [['live', 'Live'], ['takes', 'Takes'], ['learn', 'Learn'], ['manual', '?']]) nav.append(button(t, () => api.view(v)));
    row.append(droneBox, chordBox, el('div', 'px-spacer'), el('div', 'px-group px-beats'), nav);
    row.querySelector('.px-beats').append(click, beat);
    homeIn(); document.body.classList.toggle('arp-adjust', !!(aq.open && keyArp.on)); if (aq.open && keyArp.on) (split.on && row.querySelector('.dk-b') || row).replaceChildren(arpQuick('bar'));
    { const b = row.querySelector('.dk-b'); if (b) b.scrollLeft = place0[1]; row.scrollLeft = place0[0]; for (const [n, t] of tops) if (n.scrollTop !== t) n.scrollTop = t; }
    const host = document.getElementById('px-dialog-beats');
    if (host) {
      const c2 = button('♩ Metronome', () => beatsToggle('click'), beatRun.click ? 'on' : ''); c2.setAttribute('aria-pressed', String(beatRun.click));
      const b2 = button('▦ Beat: ' + beats.name, () => beatsToggle('beat'), beatRun.beat ? 'on' : ''); b2.setAttribute('aria-pressed', String(beatRun.beat));
      const l2 = button('▦ Beats & metronome', () => { document.getElementById('transport-setup-dialog')?.close(); openLab('beats'); });
      host.replaceChildren(c2, b2, l2);
    }
  }

  /* ---------- Drone + Synth: the keys split between a drone and your voice ---------- */
  const deck = document.querySelector('.playdeck'), panel = el('div', 'dk-panel'), keyBox = el('div', 'dk-keys'), fingers = new Map();
  keyBox.setAttribute('role', 'group'); keyBox.setAttribute('aria-label', 'Drone keys'); panel.append(keyBox);
  const cur = () => drones[split.sel] || drones.find(Boolean);
  function setKeyArp(on) { if (on && arpEmpty()) return; keyArp.on = on; if (!on) { if (keyArpHeld.size) arpDrift(); api.releaseArp?.(); } save(); showFlip(); renderRow(); api.status?.(on ? 'Arp on · hold one key for its chord, or several keys' : 'Arp off'); }
  // The switch beside the pads. A tap changes over and stays; pressing and holding changes over only until you let go.
  const flip = document.getElementById('arp-switch');
  const showFlip = () => { flip.setAttribute('aria-pressed', String(keyArp.on)); flip.setAttribute('aria-label', keyArp.on ? 'Playing the arp. Tap for the synth' : 'Playing the synth. Tap for the arp'); flip.classList.toggle('arp', keyArp.on); api.regrid?.(); };
  function flipArp() { const on = !keyArp.on; if (on && arpEmpty()) return; api.swapHeld(() => { keyArp.on = on; }); showFlip(); requestAnimationFrame(() => { save(); renderRow(); showLatched(); }); api.status?.(on ? 'Arp' + (keyArp.name ? ' · ' + keyArp.name : '') : 'Synth'); }
  let flipAt = 0, flipId = null; flip.title = 'Tap to switch between synth and arp · hold for just a moment of the other';
  flip.onpointerdown = e => { if (flipId != null || (e.pointerType === 'mouse' && e.button !== 0)) return; e.preventDefault(); try { flip.setPointerCapture(e.pointerId); } catch { /* the touch has ended */ } flipId = e.pointerId; flipAt = performance.now(); flipArp(); };
  flip.onpointerup = flip.onpointercancel = flip.onlostpointercapture = e => { if (e.pointerId !== flipId) return; flipId = null; if (performance.now() - flipAt > 450) flipArp(); };
  flip.onclick = e => { if (e.detail === 0 && !e.pointerType) flipArp(); };
  function setSplit(on) {
    split.on = on; fingers.clear();
    if (on && !drones.some(Boolean)) drones = drones.map((d, i) => i ? d : madeFrom('Deep hum'));
    if (on && !cur()) split.sel = drones.findIndex(Boolean);
    // Going in leaves everything playing. Coming out keeps it playing if Hold is on.
    if (on && live.some(Boolean)) split.hold = true; if (!on && !split.hold) live.forEach((_, i) => droneOff(i));
    save(); renderRow(); drawKeys(); if (on) api.status?.('Drone keys: hold one to drone. Turn on Hold to keep it going.');
  }
  /* several drones on one key */
  // act: which drones the keys play. link: how they spread out when there is more than one.
  const LINKS = { fit: ['Fit together', 'Each one finds the octave where they all have room, in notes that agree.'], exact: ['Together', 'They move together and keep their distance.'], same: ['Same note', 'They all go to the key you tap, each in its own octave.'], key: ['Together, in key', 'They move together, and the others land on notes of your key.'],
    chord: ['Chord in your key', 'The key you tap is the root. The others add the third and fifth that fit your key.'], major: ['Major chord', 'Root, major third and fifth.'], minor: ['Minor chord', 'Root, minor third and fifth.'], sus4: ['Sus4 chord', 'Root, fourth and fifth. Open and waiting.'], sus2: ['Sus2 chord', 'Root, second and fifth. Airy.'], power: ['Power chord', 'Root, fifth and octave.'], seventh: ['Seventh chord', 'Root, third and seventh that fit your key.'] };
  const CHORDY = { major: [4, 7], minor: [3, 7], sus4: [5, 7], sus2: [2, 7], power: [7, 12] }, isChord = k => k === 'chord' || k === 'seventh' || !!CHORDY[k];
  const made = () => SEATS.filter(i => drones[i]);
  // The notes above the root, most telling first, so two drones still say which chord it is.
  function chordAbove(k, root) {
    if (CHORDY[k]) return CHORDY[k]; const kk = keyAt(root), sc = harmonyOf(kk.scale), at = sc.indexOf((((root - kk.root) % 12) + 12) % 12), up = n => toneUp(kk.scale, sc[at], n);
    if (at < 0 || sc.length < 7) { const third = sc.includes((((root + 3 - kk.root) % 12) + 12) % 12) && !sc.includes((((root + 4 - kk.root) % 12) + 12) % 12) ? 3 : 4; return k === 'seventh' ? [third, 10] : [third, 7]; } return k === 'seventh' ? [up(2), up(6)] : [up(2), up(4)];
  }
  // Fit together. How far apart they stand is noted once, so the notes never wander while you play.
  let apart = { who: '', iv: [] };
  function agree(iv, midi) {   // the nearest note of the key that sits well over the lead
    const k = keyAt(midi), sc = harmonyOf(k.scale), at = (((midi - k.root) % 12) + 12) % 12, inKey = x => sc.includes((at + x) % 12), good = [0, 7, 5, 4, 3, 9, 8], gap = (a, b) => Math.min((a - b + 12) % 12, (b - a + 12) % 12), list = good.filter(inKey); let best = 0, low = 99;
    for (const g of list.length ? list : [0, 7]) { const c = gap(g, iv) + good.indexOf(g) * .01; if (c < low) { low = c; best = g; } } return best;
  }
  function fitted(midi, list, from) {
    const who = list.join(); if (apart.who !== who) apart = { who, iv: list.map(j => (((from(j) - from(list[0])) % 12) + 12) % 12) };
    const out = [[list[0], midi]], reg = i => drones[i].follow ? 12 * (drones[i].octave + 1) + 6 : drones[i].note, rough = (a, b) => { const lo = Math.min(a, b), d = Math.abs(a - b); return !d ? .7 : lo < 50 && d < 7 ? 5 : lo < 60 && d < 3 ? 5 : 0; };
    list.slice(1).map((j, n) => [j, agree(apart.iv[n + 1], midi)]).sort((a, b) => reg(a[0]) - reg(b[0])).forEach(([j, iv]) => { let best = null, low = 99; for (let m = raised(24 + ((midi + iv) % 12)); m <= 79; m += 12) { let c = Math.abs(m - reg(j)) / 12 + (m < 31 ? 2 : 0); for (const [, o] of out) c += rough(m, o); if (c < low) { low = c; best = m; } } out.push([j, best]); });
    list.forEach((j, n) => { split.sung[j] = n > 0; }); return out;
  }
  // list[0] gets the tapped note. from: where everyone was, for the modes that keep their distance.
  function spread(midi, list, from) {
    midi = raised(midi); if (droneLed() && list[0] === split.lead) return list.length > 1 ? formChord(midi, list, true) : [[list[0], midi]];
    if (split.link === 'fit' && list.length > 1) return fitted(midi, list, from);
    const lead = list[0], k = split.link, tidy = m => { while (m > 88) m -= 12; while (m < 24) m += 12; return raised(m); };
    const above = isChord(k) && list.length > 1 ? chordAbove(k, midi) : null, octave = i => drones[i].follow ? drones[i].octave : Math.floor(drones[i].note / 12) - 1;
    for (const j of list) split.sung[j] = !!above;
    return list.map((j, n) => {
      if (!n) return [j, midi]; if (above) { const iv = above[(n - 1) % above.length] + (n > above.length ? 12 : 0); let m = midi + iv + 12 * Math.max(0, octave(j) - octave(lead)); if (m < 50 && iv > 0 && iv < 5) m += 12; return [j, tidy(m)]; }   // a low third turns to mud, so it goes up an octave
      if (k === 'same') return [j, 12 * (octave(j) + 1) + ((midi % 12) + 12) % 12]; const m = from(j) + midi - from(lead); return [j, tidy(k === 'key' ? intoKey(m) : m)];
    });
  }
  function setQuality(q) {
    if (q === qual) return; qual = q; if (!momentary) write('phase:quality', qual); lastVoicing = null; const list = answering(), linked = list.length > 1 && (isChord(split.link) || split.link === 'fit') && list.some(i => live[i]);
    live.forEach((x, i) => { if (!x || linked && list.includes(i)) return; const d = drones[i]; if (d.shift === 'third' && d.follow && !d.ride && !d.chase && placedOn(i) == null) x.root = homeRoot(d); droneRefresh(i, .06); });
    if (['fit', 'low'].includes(split.when)) relink(); else if (linked && split.when !== 'all') sendTo(seat(list[0])); lightKeys(); showQuality();
  }
  let momentary = false; const qBtn = button('', null, 'q-switch'); qBtn.id = 'quality';
  // What a tap brings: first the opposite of what the song's key has, then the other, then back to the key.
  const songMinor = () => homeThird(key().scale) === 3, nextQual = () => { const flip = songMinor() ? 'maj' : 'min'; return qual === 'key' ? flip : qual === flip ? songMinor() ? 'min' : 'maj' : 'key'; }, opposite = () => qual === 'maj' || qual === 'key' && !songMinor() ? 'min' : 'maj';
  function showQuality() { if (!qBtn.childElementCount) for (const [k, t] of [['min', 'MIN'], ['maj', 'MAJ']]) { const s = el('span', '', t); s.dataset.q = k; qBtn.append(s); } for (const s of qBtn.children) s.classList.toggle('on', s.dataset.q === qual); qBtn.classList.toggle('forced', qual !== 'key'); qBtn.setAttribute('aria-label', { key: 'Chords fit the key', min: 'Every chord is minor', maj: 'Every chord is major' }[qual] + '. Tap MIN or MAJ, tap again for the key, hold for a moment'); }
  { let from = null, was = 'key', at = 0; const up = e => { if (from !== e.pointerId) return; from = null; qBtn.classList.remove('down'); if (performance.now() - at > 260) { setQuality(was); momentary = false; return; } momentary = false; write('phase:quality', qual); api.status?.({ key: 'Chords fit your key again.', min: 'Every chord is minor now.', maj: 'Every chord is major now.' }[qual]); };
    qBtn.onpointerdown = e => { if (from != null || e.pointerType === 'mouse' && e.button) return; e.preventDefault(); try { qBtn.setPointerCapture(e.pointerId); } catch { /* already up */ } from = e.pointerId; at = performance.now(); was = qual; momentary = true; qBtn.classList.add('down'); const to = e.target.closest?.('[data-q]')?.dataset.q || opposite(); setQuality(to === qual ? 'key' : to); }; qBtn.onpointerup = qBtn.onpointercancel = up; qBtn.onclick = e => { if (e.detail === 0 && !e.pointerType) setQuality(nextQual()); };
    document.getElementById('arp-switch').after(qBtn); api.quality = qBtn; api.qualityHome = () => { const s = document.getElementById('arp-switch'); if (s.nextElementSibling !== qBtn) s.after(qBtn); }; showQuality(); window.addEventListener('phase-key', showQuality); }
  function setLink(k) { split.lead = null; split.link = k; apart.who = ''; fingers.clear(); const list = answering(); if (list.length > 1 && k !== 'exact' && list.some(i => live[i])) sendTo(seat(list[0])); else for (const i of list) { split.sung[i] = false; droneRefresh(i, .2); } save(); renderRow(); drawKeys(); renderScreen(); api.status?.(LINKS[k][1]); }
  // Where each drone is, or will start.
  const seat = i => !drones[i] ? 0 : live[i] ? live[i].turn?.root ?? live[i].root : noteFor(i);
  function intoKey(m) { const k = key(), sc = harmonyOf(k.scale), ok = x => sc.includes((((x - k.root) % 12) + 12) % 12); return ok(m) ? m : ok(m - 1) ? m - 1 : m + 1; }
  // Every drone that should answer a key, and the note each one goes to.
  function targets(midi) { const list = answering().filter((j, n) => !n || !whoOf(j)), from = moveFrom || SEATS.map(i => drones[i] ? seat(i) : 0); return spread(midi, list, j => from[j]); }
  // While a finger slides, distances are measured from where the slide began, so rounding never adds up.
  let moveFrom = null;
  function sendTo(midi) { const list = targets(midi); for (const [j, m] of list) place(j, m);   // one that is off still keeps its place
    for (const [j, m] of list) { void droneOn(j, m, true).catch(e => api.status?.(e.message)); } save(); }
  const answering = () => { if (droneLed()) return [split.lead, ...made().filter(i => i !== split.lead && inLink(i))]; const list = made().filter(i => split.act[i]); return list.length ? list : [split.sel].filter(i => drones[i]); };
  // Start or stop the ones you picked.
  const chosenOn = () => answering().every(i => live[i]);
  function playChosen() { const list = answering(); if (chosenOn()) { list.forEach(i => droneOff(i)); return; } split.hold = true; save(); startThese(list); renderRow(); }
  // Several starting at once take their places in the chord, around the first one.
  function startThese(list) { const on = list.filter(i => live[i]), set = answering(); if (split.when === 'fit' && !droneLed() && set.length > 1) { void Promise.all(list.filter(i => !live[i]).map(i => droneOn(i, null, true))).then(relink).catch(e => api.status?.(e.message)); return; } if (set.length > 1 && (droneLed() || split.link !== 'exact')) { for (const [i, m] of spread(seat(set[0]), set, seat)) { place(i, m); if (list.includes(i) || live[i]) droneOn(i, m, true).catch(e => api.status?.(e.message)); } return; } for (const i of list) if (!on.includes(i)) droneOn(i, null, true).catch(e => api.status?.(e.message)); }
  /* 1× 2× 3×: how many drones go together. Choosing never starts anything, unless one of them is already playing. */
  const together = list => list.map(k => k + 1).join(' + ');
  function setGroup(list, say = '') {
    list = list.filter(i => drones[i]); if (!list.length) return; const was = answering(); split.act = SEATS.map(i => list.includes(i)); split.picked = list; split.sel = ui.drone = list[0]; fingers.clear();
    for (const i of made()) if (split.sung[i] && (list.length < 2 || !list.includes(i))) { split.sung[i] = false; droneRefresh(i, .3); }
    const join = list.length > 1 && list.some(i => live[i]) ? list.filter(i => !live[i]) : []; if (join.length) { split.hold = true; startThese(join); } else if (list.length > 1 && was.join() !== list.join() && list.every(i => live[i]) && split.link !== 'exact') startThese(list);
    save(); renderRow(); drawKeys(); renderScreen(); api.status?.(say || (list.length > 1 ? together(list) + ' go together · ' + LINKS[split.link][0].toLowerCase() : drones[list[0]].name + ' is on the keys') + (list.some(i => live[i]) ? '' : '. ▶ starts ' + (list.length > 1 ? 'them.' : 'it.')));
  }
  function voiceGroup(n, lead) {
    if (n < 2) return; const rest = made().filter(i => i !== lead), plain = rest.every(j => (placedOn(j) == null || split.sung[j]) && ((shiftOf(drones[j]) % 12) + 12) % 12 === 0);
    if (split.auto && ['power', 'chord'].includes(split.link) || split.link === 'exact' && plain) { split.auto = true; split.link = n === 2 ? 'power' : 'chord'; apart.who = ''; } else split.auto = false;
  }
  function pair(n) {
    split.lead = null; showWhen();
    const all = made(), now = answering(); if (!now.length) return; const lead = now.find(i => live[i]) ?? now[0];
    if (n > all.length) { nudge(n + '× needs ' + (n === 2 ? 'a second' : 'a third') + ' drone. You have ' + (all.length === 1 ? 'one' : 'two') + '.', [['＋ Add one', () => { const i = [0, 1, 2].find(k => !drones[k]); if (i == null) return; split.group = n; stage.find(i); if (made().length < n) return; setGroup([lead, ...made().filter(k => k !== lead)].slice(0, n)); }]], 9000); return; }
    split.group = n; voiceGroup(n, lead); if (n === 2) { const two = now.length > 1 ? [lead, now.find(i => i !== lead)] : [lead, ...all.filter(i => i !== lead).sort((x, y) => !!live[y] - !!live[x])].slice(0, 2); if (two.length === 2) for (const i of all) if (live[i] && !two.includes(i)) droneOff(i); if (now.length < 2 && two.length === 2) { setGroup(two); return; } }
    if (n === 1) { setGroup([lead]); return; } if (n >= all.length) { setGroup([lead, ...all.filter(i => i !== lead)]); return; }
    if (now.length > 1) setGroup([lead, now.find(i => i !== lead)]); else { save(); renderRow(); api.status?.('Now tap the number of the drone to put with ' + drones[lead].name + '.'); }
  }
  function toggleSlot(i) {
    if (!drones[i]) return; const now = answering();
    if (split.act[i] && now.includes(i)) {   // one you picked already: stop it, or bring it in with the others
      if (live[i]) { droneOff(i); renderScreen(); api.status?.(drones[i].name + ' is off.'); } else if (now.some(k => live[k])) startThese([i]); else api.status?.(drones[i].name + ' is picked. ▶ starts it.'); return;
    }
    if (split.group < 2) { setGroup([i]); return; } if (split.group > 2) { setGroup([...now, i]); return; }
    // Two at a time: the one you tap joins the one that leads. With both already sounding, the older one steps out and keeps its note.
    const lead = now.length > 1 ? now.at(-1) : now[0]; setGroup(lead == null ? [i] : [lead, i]);
  }
  // Three background drones. A fourth from v0.14 stays until you delete it.
  const seen = () => SEATS.filter(i => i < 3 || drones[i]);
  // How you left a sound in a spot. Go to another one and back, and it is still the way you set it.
  let left = read('phase:left', {}); const leftKey = (i, d) => i + (droneRefOf(d) || 'n:' + d.name);
  function stash(i) { const d = drones[i], k = d && leftKey(i, d); if (!k) return; if (needsSave('drone', d)) { delete left[k]; left[k] = clone(d); const all = Object.keys(left); if (all.length > 24) delete left[all[0]]; } else delete left[k]; write('phase:left', left); }
  // The ones you changed in this place, ready to come back. They sit at the top of its menu.
  const leftHere = i => Object.keys(left).filter(k => k[0] === String(i) && k !== (drones[i] && leftKey(i, drones[i]))).reverse().slice(0, 6), leftMenu = (p, i) => { const l = leftHere(i); if (!l.length) return; const o = el('optgroup'); o.label = 'The way you left it'; for (const k of l) o.append(new Option('↩ ' + left[k].name, 'left:' + k)); p.append(o); }, takeLeft = (i, v) => { if (!v.startsWith('left:')) return false; const x = left[v.slice(5)]; if (x) useSound(i, fullDrone(clone(x))); return true; };
  function useLeft(i, d) {
    const k = leftKey(i, d), mine = left[k] && drones[i] && leftKey(i, drones[i]) !== k ? fullDrone(clone(left[k])) : null;
    if (mine && d.saved) { useSound(i, d); nudge('“' + d.name + '” is on, as you saved it. You had changed it since.', [['↩ Use my changes', () => useSound(i, mine)]], 15000); return; } useSound(i, mine || d);
    if (mine) nudge('“' + d.name + '” is back the way you left it.', [['↺ Start it fresh', () => { delete left[k]; write('phase:left', left); useSound(i, fullDrone(clone(d)), true); }]]);
  }
  // Put another sound in a slot. It keeps its note, and keeps playing if it was.
  function useSound(i, d, fresh = false) {
    if (!fresh) stash(i);
    const old = drones[i] && clone(drones[i]), run = live[i], root = run?.root, wasIn = split.act[i]; if (run) droneOff(i, true); if (old) { if (run || !d.saved) d.octave = d.follow && old.follow ? old.octave : d.octave; } drones[i] = d; split.act[i] = wasIn; if (!drones[split.sel]) split.sel = i; if (run && noteFor(i) !== root) place(i, root);
    save(); renderRow(); drawKeys(); renderLab(); renderScreen(); if (run) void droneOn(i, root, true); else if (!old) { if (made().length === 1) setGroup([i]); else toggleSlot(i); }
    if (old && needsSave('drone', old)) nudge('“' + old.name + '” is kept the way you had it, at the top of this menu.', [['↶ Go back', () => { const on = live[i]; if (on) droneOff(i, true); drones[i] = fullDrone(old); save(); renderRow(); drawKeys(); renderLab(); renderScreen(); if (on) void droneOn(i, null, true); }]]);
  }
  function clearSlot(i) { stash(i); const old = clone(drones[i]); droneOff(i); drones[i] = null; split.act[i] = false; split.sel = made()[0] ?? 0; if (split.on && !made().length) setSplit(false); save(); renderRow(); drawKeys(); renderLab(); renderScreen(); nudge('Cleared “' + old.name + '”. Saved drones stay saved.', [['↶ Undo', () => { drones[i] = fullDrone(old); save(); renderRow(); drawKeys(); renderLab(); renderScreen(); }]]); }
  let hearFor = null;
  const droneRefOf = d => { if (!d) return ''; const n = d.saved || d.name; return read('phase:drone-presets', []).some(x => x.name === n) ? 's:' + n : DRONE_PRESETS[d.name] ? 'f:' + d.name : ''; };
  // ☆ in a menu: puts what you have on now at the top of it, or takes it out.
  const starred = (kind, ref) => picksOf(kind).includes(ref), starText = (kind, ref) => starred(kind, ref) ? '★ Take “' + ref.slice(2) + '” out of favorites' : '☆ Make “' + ref.slice(2) + '” a favorite', flipStar = (kind, ref) => { const on = starred(kind, ref); setPicks(kind, on ? picksOf(kind).filter(r => r !== ref) : [...picksOf(kind), ref]); api.status?.(on ? '“' + ref.slice(2) + '” is out of your favorites.' : '★ “' + ref.slice(2) + '” is at the top of the menu now.'); };
  /* each drone on Play has a short list of its own, so its menu fits on the screen */
  let lists = read('phase:slot-lists', {}); const STARTERS = [['Deep hum', 'Beast asleep', 'Reactor', 'Bowed low', 'Iron monks', 'Engine idle'], ['Monks', 'Saw cathedral', 'Night train', 'Tanpura', 'Brass dawn', 'Cathedral'], ['Glass harp', 'Frozen lake', 'Desert road', 'Star arp', 'Rain on wires', 'Music box']];
  const knownDrone = r => r[0] === 'f' ? !!DRONE_PRESETS[r.slice(2)] : read('phase:drone-presets', []).some(x => x.name === r.slice(2));
  const shortList = i => { const own = lists[i]; if (Array.isArray(own)) return own.filter(knownDrone); const used = Object.entries(read('phase:used', {}).drone || {}).sort((a, b) => b[1].at - a[1].at).map(x => x[0]).slice(0, 4), mine = inOrder(read('phase:drone-presets', []), 'drone', 'new').slice(0, 3).map(([x]) => 's:' + x.name); return [...new Set([...picksOf('drone'), ...mine, ...used, ...STARTERS[Math.min(i, 2)].map(n => 'f:' + n)])].filter(knownDrone).slice(0, 10); };
  function shortPick(i) {
    if (lists.all) return soundPick(i); const d = drones[i], p = el('select', 'dk-sound'); p.setAttribute('aria-label', d ? 'Sound of drone ' + (i + 1) : 'Add drone ' + (i + 1)); p.add(new Option(d ? d.name : '＋ Drone', '', true, true)); leftMenu(p, i);
    { const l = newest(read('phase:drone-presets', [])); if (l.length) { const g = el('optgroup'); g.label = JUST; for (const [x] of l) g.append(new Option(dated(x), 's:' + x.name)); p.append(g); } }
    { const g = el('optgroup'); g.label = SONG; for (const [r, t] of songRefs('drone')) if (droneRef(r)) g.append(new Option(t, r)); if (g.children.length) p.append(g); } const pairNow = d?.arp.on ? d.arp : null; if (d) { pairOptions(p, pairNow); if (pairNow) p.lastChild.append(new Option('■ Arp off', 'arpoff')); } const o = el('optgroup'), m = el('optgroup'); o.label = 'Drone ' + (i + 1) + '’s list'; for (const r of shortList(i)) o.append(new Option(r.slice(2), r)); m.label = 'More'; m.append(new Option('✎ Choose what’s in this list…', 'list'), new Option('📁 Hear every drone…', 'browse')); if (d) m.append(new Option('🎛 Open on its Build page', 'edit'), new Option('✕ Clear this drone', 'x')); else m.append(new Option('🧱 Build one from my synths', 'build')); p.append(o, m);
    p.onchange = () => { const v = p.value; p.value = ''; if (takeLeft(i, v) || takePair(v, pairNow, x => dronePair(i, x))) return; if (v === 'arpoff') { d.arp.on = false; droneRefresh(i, .1); ui.touched.add(i); save(); renderRow(); renderScreen(); return; } if (v === 'list') chooseList(i); else if (v === 'browse') { hearFor = i; api.sounds?.('drone'); } else if (v === 'edit') openSound(i); else if (v === 'build') { useSound(i, blankBuilt()); openSound(i, 'built'); } else if (v === 'x') clearSlot(i); else if (v) { const x = droneRef(v); if (x) useLeft(i, x); } }; return p;
  }
  function chooseList(i) {
    const box = el('dialog', 'approve-dialog quick-pick list-pick'), h = el('h2', 'free-title', 'Drone ' + (i + 1) + '’s list'), on = new Set(shortList(i)), body = el('div', 'list-body'), told = el('p', ''); h.tabIndex = -1; h.autofocus = true; const tell = () => { told.textContent = 'Tick the ones you want in its menu on Play. ' + on.size + ' picked.'; }; tell();
    const group = (label, refs) => { if (!refs.length) return; const g = el('div', 'quick-grid'); for (const [r, t] of refs) { const l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = on.has(r); c.onchange = () => { c.checked ? on.add(r) : on.delete(r); tell(); }; l.append(c, el('span', '', t)); g.append(l); } body.append(el('h3', '', label), g); };
    group('Yours', inOrder(read('phase:drone-presets', []), 'drone').map(([x]) => ['s:' + x.name, x.name])); for (const [t, names] of DRONE_KINDS) group(t, names.map(n => ['f:' + n, n]));
    const done = f => () => { f?.(); write('phase:slot-lists', lists); box.close(); box.remove(); renderRow(); }, line = el('div', 'approve-actions'); line.append(button('Done', done(() => { delete lists.all; if (on.size) lists[i] = [...on]; else delete lists[i]; }), 'tape-yes'), button('Same list for all drones', done(() => { delete lists.all; if (on.size) for (const k of seen()) lists[k] = [...on]; })), button('Let it fill itself', done(() => { delete lists[i]; delete lists.all; })), button('Show every drone in the menu', done(() => { lists.all = true; })));
    box.append(h, told, body, line); box.addEventListener('cancel', e => { e.preventDefault(); done()(); }); document.body.append(box); box.showModal();
  }
  function openSound(i, tab = '') { if (ui.sound !== i) { ui.card = null; ui.adding = false; } ui.sound = i; if (tab) ui.card = OLDTAB[tab] || tab; api.view('drones'); renderScreen(); if (tab) { const k = OLDTAB[tab] || tab; jumpTo(k); setTimeout(() => jumpTo(k), 60); } }
  const blankBuilt = () => Object.assign(fullDrone({ ...droneBase('My build'), voicing: 'root', wave: 'triangle', octave: 2, sub: 0, grit: 0, air: 0, beat: 0, unison: 1, width: .4, wander: .15, cutoff: 8000, q: .7, swell: .5, release: 1.6, osc: { type: 'none', rate: .12, depth: .4 }, space: .3, echo: 0, level: .6, own: 0 }), { layers: [layerFrom(api.refNow?.() || '', 0)] });
  // A layer keeps its own copy of a sound you made, so tidying up later never changes the drone.
  function layerFrom(ref, up = 0, was = {}) { const mine = ref[0] === 's' ? savedVoices().find(v => v.name === ref.slice(2)) : ref ? null : api.getPatch(), name = mine?.name || 'My synth'; const { every, patch, ...rest } = was; return { level: .7, pan: 0, ...rest, up, ref: ref || 's:' + name, ...(mine ? { patch: clone(mine) } : {}) }; }
  // Every sound you could put in a slot, in one menu.
  function saveDrone(i) { const all = read('phase:drone-presets', []), d = drones[i], name = copyName(d.name, all.map(x => x.name)); if (!write('phase:drone-presets', [{ ...clone(d), saved: undefined, name, when: Date.now() }, ...all])) return false; api.status?.('Saved “' + name + '”.'); return true; }
  function soundPick(i) {
    const d = drones[i], mine = read('phase:drone-presets', []), p = el('select', 'dk-sound'); p.setAttribute('aria-label', d ? 'Sound of drone ' + (i + 1) : 'Add drone ' + (i + 1)); p.add(new Option(d ? d.name : '＋ Drone', '', true, true)); const mineRef = droneRefOf(d); if (mineRef) p.add(new Option(starText('drone', mineRef), 'star')); leftMenu(p, i);
    const g = (label, names, tag) => { if (!names.length) return; const o = el('optgroup'); o.label = label; names.forEach((n, k) => o.append(new Option(n, tag + k))); p.append(o); }, ready = Object.keys(DRONE_PRESETS);
    { const l = newest(mine); if (l.length) { const o = el('optgroup'); o.label = JUST; for (const [x, k] of l) o.append(new Option(dated(x), 'm' + k)); p.append(o); } }
    { const o = el('optgroup'); o.label = SONG; for (const [r, t] of songRefs('drone')) { const k = r[0] === 'f' ? ready.indexOf(r.slice(2)) : mine.findIndex(x => x.name === r.slice(2)); if (k >= 0) o.append(new Option(t, (r[0] === 'f' ? 'r' : 'm') + k)); } if (o.children.length) p.append(o); }
    const picks = picksOf('drone').map(r => r[0] === 'f' ? [r.slice(2), 'r' + ready.indexOf(r.slice(2))] : [r.slice(2), 'm' + mine.findIndex(x => x.name === r.slice(2))]).filter(x => !x[1].endsWith('-1')); if (picks.length) { const o = el('optgroup'); o.label = '⭐ Favorites'; for (const [n, v] of picks) o.append(new Option(n, v)); p.append(o); } for (const [label, names] of DRONE_KINDS) { const o = el('optgroup'); o.label = label; for (const n of names) o.append(new Option(n, 'r' + ready.indexOf(n))); p.append(o); } if (mine.length) { const o = el('optgroup'); o.label = 'Drones you saved'; for (const [x, k] of inOrder(mine, 'drone')) o.append(new Option(dated(x), 'm' + k)); p.append(o); } if (d) { const o = el('optgroup'); o.label = 'This drone'; o.append(new Option('🎛 Open on its Build page', 'edit'), new Option('Save or load…', 'library'), new Option('📁 Browse sounds…', 'browse'), new Option('✕ Clear this drone', 'x')); p.append(o); } else { const o = el('optgroup'); o.label = 'Or'; o.append(new Option('📁 Browse sounds…', 'browse'), new Option('🎛 Build one', 'edit')); p.append(o); }
    p.onchange = () => { if (p.value === 'star') { flipStar('drone', mineRef); renderRow(); renderScreen(); return; }  const v = p.value, k = +v.slice(1), text = (v[0] === 'm' ? mine[k]?.name : v[0] === 'r' ? ready[k] : left[v.slice(5)]?.name) || '', same = v[0] !== 'l' && text === (d?.saved || d?.name); p.value = ''; if (!p.sure && d && inBuild() && (v.startsWith('left:') || /^[mr]\d/.test(v))) { p.selectedIndex = 0; if (same && !needsSave('drone', d)) return; if (same) { p.sure = true; p.value = v; p.onchange(); p.sure = false; return; } void askSwitch({ what: 'Switch drone ' + (i + 1) + '?', from: d.name, to: text, save: needsSave('drone', d) ? () => saveDrone(i) : null }).then(ok => { if (!ok) return; p.sure = true; p.value = v; p.onchange(); p.sure = false; }); return; } if (takeLeft(i, v)) return; if (v === 'browse') { hearFor = i; api.sounds?.('drone'); } else if (v === 'edit') { ui.drone = i; ui.step.drone = d ? Math.max(1, ui.step.drone) : 0; openLab('drones'); renderLab(); } else if (v === 'library') { split.sel = i; api.library?.('drone'); } else if (v === 'x') clearSlot(i); else if (v[0] === 'm') { const { when, ...rest } = clone(mine[k]); useLeft(i, Object.assign(fullDrone(rest), { name: mine[k].name.slice(0, 40), saved: mine[k].name })); } else if (v[0] === 'r') useLeft(i, madeFrom(ready[k])); };
    return p;
  }
  function slot(i) {
    const d = drones[i], box = el('div', 'dk-slot c' + (i + 1) + (d ? split.act[i] ? ' in' : live[i] ? ' stay' : '' : ' empty') + (live[i] ? ' live' : '')); box.dataset.i = i; if (!d) { box.append(shortPick(i)); return box; }
    const b = button(String(i + 1) + (live[i] && !split.act[i] ? '📌' : ''), () => toggleSlot(i), 'dk-num'); b.setAttribute('aria-pressed', String(!!split.act[i])); b.setAttribute('aria-label', 'Drone ' + (i + 1) + ', ' + d.name + (split.act[i] ? ', on the keys' : live[i] ? ', staying on its note' : ', not on the keys')); longPress(b, () => openSound(i)); box.append(b, shortPick(i)); return box;
  }
  /* quick adjustments: one menu, one control, and you choose what is in the menu */
  const pc100 = v => Math.round(v * 100) + '%', two = v => +(+v).toFixed(2), DIVS_PICK = DIVS.map(([t, v]) => [v, t]);
  // Vibrato keeps its own speed. Everything else a drone does over and over follows the beat.
  function setOsc(d, v) { const o = d.osc, was = o.type; o.type = v; if (v !== 'none' && !o.depth) o.depth = .5; if (v === 'vibrato' && was !== 'vibrato') { o.sync = 0; if (!(o.rate >= 2)) o.rate = 5; } else if (v !== 'vibrato') lockDrone(d, bpm()); }
  const QUICK = {
    intensity: ['Intensity', { lo: 0, hi: 1 }], level: ['Volume', { lo: 0, hi: 1, get: d => d.level ** (1 / .6), set: (d, v) => { d.level = v ** .6; } }], cutoff: ['Brightness', { lo: 0, hi: 1, step: .001, get: d => Math.log(d.cutoff / 80) / Math.log(100), set: (d, v) => { d.cutoff = Math.round(80 * 100 ** v); }, fmt: v => Math.round(80 * 100 ** v) + ' Hz' }], q: ['Resonance', { lo: .5, hi: 14, step: .1, fmt: two }], sub: ['Sub', { lo: 0, hi: 1, get: d => Math.sqrt(d.sub), set: (d, v) => { d.sub = v * v; } }], grit: ['Grit', { lo: 0, hi: 1 }], air: ['Air', { lo: 0, hi: 1 }],
    wave: ['Wave', { options: Object.entries(DRONE_WAVES).map(([k, [n]]) => [k, n]) }], voicing: ['Voicing', { options: Object.entries(DRONE_VOICINGS).map(([k, [n]]) => [k, n]) }], unison: ['Thickness', { options: [[1, '1'], [2, '2'], [3, '3']], num: 1 }], width: ['Width', { lo: 0, hi: 1 }], beat: ['Beating', { lo: 0, hi: 4, fmt: v => two(v) + ' Hz' }], wander: ['Wander', { lo: 0, hi: 1 }],
    osc: ['Oscillation', { options: [['none', 'Still'], ['filter', 'Filter sweep'], ['vibrato', 'Vibrato'], ['tremolo', 'Tremolo'], ['pan', 'Pan left-right']], get: d => d.osc.type, set: setOsc }], oscLen: ['Oscillation lasts', { options: [...MOTIONS, ['0', 'Its own speed']], get: d => String(d.osc.sync || 0), set: (d, v) => { d.osc.sync = v; delete d.osc.free; delete d.osc.snap; if (v === '0' && d.osc.type !== 'vibrato') d.osc.free = true; if (d.osc.type === 'none') setOsc(d, 'tremolo'); } }], oscDepth: ['Oscillation depth', { lo: 0, hi: 1, get: d => d.osc.depth, set: (d, v) => { d.osc.depth = v; } }],
    pulse: ['Pulse', { options: [['0', 'Off'], ...DIVS_PICK], get: d => d.pulse.on ? d.pulse.div : '0', set: (d, v) => { d.pulse.on = v !== '0'; if (d.pulse.on) d.pulse.div = +v; } }], gate: ['Pulse length', { lo: .05, hi: 1, get: d => d.pulse.gate, set: (d, v) => { d.pulse.gate = v; } }], arp: ['Arp', { options: [['0', 'Off'], ...DIVS_PICK], get: d => d.arp.on ? d.arp.div : '0', set: (d, v) => { d.arp.on = v !== '0'; if (d.arp.on) { d.arp.div = +v; delete d.arp.preset; } } }],
    space: ['Reverb', { lo: 0, hi: 1 }], echo: ['Echo', { lo: 0, hi: 1 }], echoDiv: ['Echo time', { options: DIVS_PICK, num: 1 }], duck: ['Duck under synth', { lo: 0, hi: 1 }], glide: ['Glide', { lo: 0, hi: 3, fmt: v => two(v) + ' s' }], swell: ['Fade in', { lo: .01, hi: 8, step: .01, fmt: v => two(v) + ' s' }], release: ['Fade out', { lo: .05, hi: 8, step: .01, fmt: v => two(v) + ' s' }]
  };
  // Gives a drone's arp a sound. Your synth as it is now is copied in, so changing the synth later leaves the drone alone.
  function arpWears(a, v, patch = null) { delete a.own; if (v === 'now' || patch) Object.assign(a, packSound(clone(patch || api.getPatch()))); else a.sound = v; void api.warmExtras?.(); }
  QUICK.arpvoice = ['Arp sound', { options: () => [['off', 'Arp off'], ['now', 'My synth, as it sounds now'], ['synth', 'Whatever my synth is set to'], ...Object.entries(ARP_SOUNDS), ...picksOf('synth').map(r => [r, '⭐ ' + r.slice(2)]), ...savedVoices().filter(v => !picksOf('synth').includes('s:' + v.name)).map(v => ['s:' + v.name, dated(v)])], get: d => d.arp.on ? d.arp.sound : 'off', set: (d, v) => { if (v === 'off') { d.arp.on = false; return; } d.arp.on = true; delete d.arp.preset; arpWears(d.arp, v); } }];
  // From the synth's page: this sound becomes the arp inside a drone.
  function droneArpFrom(i) { const d = drones[i]; if (!d) return; d.arp.on = true; delete d.arp.preset; arpWears(d.arp, 'now'); if (d.arp.level < .3) d.arp.level = .6; ui.touched.add(i); droneRefresh(i, .1); save(); renderRow(); renderLab(); renderScreen(); if (!live[i]) { split.hold = true; void droneOn(i, null, true); } nudge('“' + api.getPatch().name + '” is now the arp in drone ' + (i + 1) + ', ' + d.name + '.', [['↶ Undo', undoDrones]]); }
  QUICK.arpset = ['Arp preset', { options: () => [['off', 'Arp off'], ...Object.keys(leftArps).filter(k => k[0] === 'd').reverse().slice(0, 6).map(k => ['left:' + k, '↩ ' + k.slice(1)]), ...picksOf('arp').filter(arpRef).map(r => [r, '⭐ ' + r.slice(2)]), ...inOrder(savedArps(), 'arp').map(([a]) => ['s:' + a.name, dated(a)]), ...Object.keys(ARP_THEMES).map(n => ['f:' + n, n])], get: d => d.arp.on ? d.arp.preset || 'own' : 'off', set: (d, v) => { delete d.arp.keys; if (v === 'off') { d.arp.on = false; return; } if (v.startsWith('left:') && !leftArps[v.slice(5)]) return; if (d.arp.on && !d.arp.preset) { const n = d.name + ' · ' + patName(d.arp.pattern); leftArps['d' + n] = clone(d.arp); const mine = Object.keys(leftArps).filter(k => k[0] === 'd'); if (mine.length > 8) delete leftArps[mine[0]]; saveLeft(); } if (v.startsWith('left:')) { d.arp = clone(leftArps[v.slice(5)]); return; } const a = arpRef(v); if (!a) return; if (a.drawn) mergePatterns([a.drawn]); d.arp = { ...d.arp, on: true, preset: v, div: a.div, pattern: a.pattern, oct: a.oct, gate: a.gate }; if (a.voice === 'copy' && a.copy) arpWears(d.arp, '', a.copy); else arpWears(d.arp, a.voice === 'synth' ? 'now' : a.voice); } }];
  /* Twist: one knob, wired to whatever you like */
  const twistable = Object.keys(QUICK).filter(k => QUICK[k][1].lo != null), unit = (d, k) => { const c = QUICK[k][1]; return clamp(((c.get || (x => x[k]))(d) - c.lo) / (c.hi - c.lo), 0, 1); };
  const twistMap = d => (Array.isArray(d.twist?.map) ? d.twist.map : unit(d, 'cutoff') > .9 ? [['cutoff', -.5], ['intensity', .5]] : TWISTS['Open up']).filter(x => QUICK[x[0]]);
  function twistTo(d, v) {
    const t = d.twist = { at: 0, base: {}, ...d.twist, map: twistMap(d).map(x => [...x]) };
    for (const [k, a] of t.map) { const c = QUICK[k][1], here = unit(d, k), due = t.base[k] == null || !Number.isFinite(t.base[k]) ? null : clamp(t.base[k] + a * t.at, 0, 1); if (due == null || Math.abs(due - here) > .003) t.base[k] = here - a * t.at;   // you moved that one by hand meanwhile
      const to = c.lo + (c.hi - c.lo) * clamp(t.base[k] + a * v, 0, 1); (c.set || ((x, y) => { x[k] = y; }))(d, +to.toFixed(4)); } t.at = +(+v).toFixed(3);
  }
  function rewire(d, fn) { const at = d.twist?.at || 0; twistTo(d, 0); fn(d.twist); d.twist.base = {}; twistTo(d, at); }
  const TWISTS = { 'Open up': [['cutoff', .6], ['intensity', .35]], 'Get dirty': [['grit', .8], ['q', .3], ['cutoff', .15]], 'Go under': [['cutoff', -.55], ['sub', .5], ['grit', -.3]], 'Drift away': [['space', .7], ['echo', .5], ['cutoff', -.15]], 'Get seasick': [['wander', .8], ['beat', .5], ['width', .5]], 'Breathe': [['oscDepth', .8]], 'Go nuts': [['grit', .7], ['oscDepth', .7], ['echo', .5], ['wander', .5]] };
  const twistName = d => d.twist?.name || (d.twist?.map ? 'My own' : 'Open up');
  function setTwist(d, name) { const at = d.twist?.at || 0; if (d.twist) twistTo(d, 0); d.twist = { at: 0, base: {}, name, map: TWISTS[name].map(x => [...x]) }; if (TWISTS[name].some(x => x[0] === 'oscDepth') && d.osc.type === 'none') { d.osc.type = name === 'Breathe' ? 'tremolo' : 'filter'; d.osc.depth = 0; } if (d.cutoff > 5500 && name === 'Open up') d.twist.map = [['cutoff', -.5], ['intensity', .5]]; if (at) twistTo(d, at); }
  QUICK.twist = ['🎛 Twist', { lo: 0, hi: 1, get: d => d.twist?.at || 0, set: twistTo }];
  const quick = Object.assign({ list: ['intensity', 'cutoff', 'pulse', 'space', 'voicing', 'sub', 'arpset'], pick: [] }, read('phase:drone-quick', {})); if (!quick.v) { quick.v = 1; if (!quick.list.includes('arpset')) quick.list.push('arpset'); } if (quick.v < 2) { quick.v = 2; quick.list = ['twist', ...quick.list.filter(k => k !== 'twist')]; quick.pick = {}; } if (quick.v < 3) { quick.v = 3; for (const k of ['swell', 'release']) if (!quick.list.includes(k)) quick.list.push(k); } quick.list = quick.list.filter(k => QUICK[k]); if (!quick.list.length) quick.list = ['intensity'];
  const saveQuick = () => write('phase:drone-quick', quick);
  // who(): the drones it changes. The first one is what it shows; the others keep their difference.
  function quickBox(place, who) {
    const box = el('div', 'dk-quick'), menu = el('select'), k = quick.list.includes(quick.pick[place]) ? quick.pick[place] : quick.list[0], [, c] = QUICK[k], d = drones[who()[0]]; if (!d) return box; const get = c.get || (x => x[k]), set = c.set || ((x, v) => { x[k] = v; });
    menu.setAttribute('aria-label', 'Quick adjustment'); const tg = el('optgroup'), og = el('optgroup'); tg.label = '🎛 Twist'; og.label = 'One thing'; const tn = twistName(d); for (const n of [...Object.keys(TWISTS), ...(TWISTS[tn] ? [] : [tn])]) tg.append(new Option(n, 'tw:' + n, false, k === 'twist' && n === tn)); for (const q of quick.list) if (q !== 'twist') og.append(new Option(QUICK[q][0], q, false, q === k)); og.append(new Option('Choose what’s here…', 'choose')); tg.append(new Option('Make my own…', 'wire')); menu.append(tg, og); menu.onchange = () => { if (menu.value.startsWith('tw:')) { const n = menu.value.slice(3); if (TWISTS[n]) for (const i of who()) { setTwist(drones[i], n); droneRefresh(i, .1); } quick.pick[place] = 'twist'; saveQuick(); save(); renderRow(); renderScreen(); return; } if (menu.value === 'wire') { ui.tune = true; openSound(who()[0], 'twist'); return; } if (menu.value === 'choose') { renderRow(); chooseQuick(); return; } quick.pick[place] = menu.value; saveQuick(); place === 'bar' ? renderRow() : renderScreen(); };
    const done = () => { who().forEach(i => ui.touched.add(i)); save(); renderLab(); if (place === 'bar') renderScreen(); };
    if (c.options) { const o = el('select', 'dk-value'); o.setAttribute('aria-label', QUICK[k][0]); const list = typeof c.options === 'function' ? c.options() : c.options; for (const [v, t] of list) o.add(new Option(t, v, false, String(v) === String(get(d)))); if (!list.some(([v]) => String(v) === String(get(d)))) o.prepend(new Option('Its own arp', 'own', false, true)); o.onchange = () => { for (const i of who()) { set(drones[i], c.num ? +o.value : o.value); droneRefresh(i, .2); } done(); if (place === 'bar' && ['pulse', 'arp', 'voicing'].includes(k)) renderRow(); }; box.append(menu, o); }
    else { const r = el('input'), out = el('output'), fmt = c.fmt || pc100, from = new Map(who().map(i => [i, +get(drones[i])])), base = +get(d); r.type = 'range'; r.min = c.lo; r.max = c.hi; r.step = c.step || .01; r.value = base; out.textContent = fmt(base); r.setAttribute('aria-label', QUICK[k][0]); r.oninput = () => { who().forEach((i, n) => { set(drones[i], n ? clamp((from.get(i) ?? base) + +r.value - base, c.lo, c.hi) : +r.value); droneRefresh(i); }); out.textContent = fmt(+r.value); }; r.onchange = done; box.append(menu, r, out); }
    return box;
  }

  /* ---------- quick adjustments for the arps, on Play and the Synth screen ---------- */
  // own: it shapes the arp's sound, so the arp needs a sound of its own. two: only the second arp has it.
  const shp = (label, k, lo = 0) => [label, { lo, hi: 1, own: 1, get: a => a.shape?.[k] || 0, set: (a, v) => { a.shape = { ...NO_SHAPE, ...a.shape, [k]: v }; } }], secs = v => v ? two(v) + ' s' : 'off';
  const ONE_KEY = [['none', 'Just that note'], ['power', 'Root, 5th, octave'], ['triad', 'Triad in key'], ['seventh', '7th in key'], ['ninth', '9th in key'], ['sus2', 'Sus2'], ['sus4', 'Sus4']];
  const ARPQ = {
    preset: ['Arp preset', { menu: 1 }], gate: ['Note length', { lo: .1, hi: 1 }], div: ['Speed', { options: DIVS_PICK, num: 1, grid: 1 }], pattern: ['Pattern', { options: () => ARP_PATTERNS }], oct: ['Climb octaves', { options: [[1, '1'], [2, '2'], [3, '3']], num: 1 }],
    octave: ['Octave', { two: 1, options: [[-1, 'One down'], [0, 'Same'], [1, 'One up'], [2, 'Two up']], num: 1, get: a => a.octave || 0 }], swing: ['Swing', { lo: 0, hi: .6 }], fade: ['Fade out', { lo: 0, hi: 6, step: .05, fmt: secs }], chord: ['One key plays', { options: ONE_KEY, get: a => a.fill ? a.chord : 'none', set: (a, v) => { a.fill = v !== 'none'; if (a.fill) a.chord = v; } }],
    level: ['Volume', { lo: 0, hi: 1.5, own: 1 }], bright: shp('Brightness', 'bright', -1), echo: shp('Echo', 'echo'), verb: shp('Reverb', 'verb'), heat: ((q) => { q[1].fmt = v => Math.round((v + 1) * 50) + '%'; return q; })(shp('Intensity', 'heat', -1)), res: shp('Resonance', 'res'), attack: shp('Fade in', 'attack'), release: shp('Longer tail', 'release'), voice: ['Voice', { voice: 1 }]
  };
  const aq = Object.assign({ list: ['preset', 'gate', 'div', 'pattern', 'oct', 'octave', 'swing', 'level', 'bright', 'echo'], pick: 'gate', who: 1 }, read('phase:arp-quick', {})); aq.list = aq.list.filter(k => ARPQ[k]); if (!aq.list.length) aq.list = ['gate']; aq.open = false;
  const saveAq = () => write('phase:arp-quick', { list: aq.list, pick: aq.pick, who: aq.who }), arpAt = w => w === 2 ? secondSeat() : keyArp;
  function arpSet(w, k, v) {   // change one thing on one arp, while it plays
    if (w === 2 && matched(k)) w = 1; const a = arpAt(w), c = ARPQ[k][1]; if (!a) return; (c.set || ((x, y) => { x[k] = y; }))(a, c.num ? +v : v); if (c.grid) { if (w === 2) next2 = -1; else arpNext = -1; }
    if (k === 'level') (w === 2 ? arpOwn2 : arpOwn)?.gain.setTargetAtTime(+v, now(), .02); if (k === 'voice') { filled(); forget(); if (v !== 'synth') { void sound(); api.warmExtras?.(); } } if (w === 1) ui.touched.add('arp'); save();
  }
  // Both arps as one: the louder one sets the number and the other keeps its share, even through zero.
  let share = null; const bothLevel = () => Math.max(keyArp.level ?? 1, secondOn()?.level ?? 0);
  function setBoth(v) { const s = secondOn(); if (!s) return; const top = bothLevel(); if (top > .001) share = [(keyArp.level ?? 1) / top, (s.level ?? 1) / top]; share ||= [1, 1]; const [a, b] = share; arpSet(1, 'level', +(v * a).toFixed(5)); arpSet(2, 'level', +(v * b).toFixed(5)); }
  const mixAgain = () => setTimeout(() => { renderRow(); api.drawMix?.(); }, 60);
  function ownSound() { keyArp.copy = api.getPatch(); forget(); setArpVoice('copy'); ui.touched.add('arp'); save(); renderLab(); api.redrawSynth?.(); api.status?.('Arp 1 has its own copy of your synth now. It’s recorded as sound, beside your drones.'); }
  let aqDrag = 0; const aqDone = () => { if (!aqDrag) return; const late = aqDrag === 2; aqDrag = 0; if (late) renderRow(); }; for (const t of ['pointerup', 'pointercancel', 'touchend', 'touchcancel']) addEventListener(t, e => { if (aqDrag && e.target?.closest?.('.aq')) setTimeout(aqDone, 0); }, true);
  function arpQuick(place) {
    const redraw = () => { renderRow(); api.redrawSynth?.(); }, w = aq.who, a = arpAt(w), keys = aq.list.filter(k => w === 2 || !ARPQ[k][1].two), k = keys.includes(aq.pick) ? aq.pick : keys[0] || 'gate', [name, c] = ARPQ[k], box = el('div', 'dk-quick aq'), who = el('div', 'aq-who'), menu = el('select'); who.setAttribute('role', 'group'); who.setAttribute('aria-label', 'Which arp');
    for (const n of [1, 2]) { const b = button(String(n), () => { aq.who = n; saveAq(); redraw(); }, n === w ? 'on' : ''); b.setAttribute('aria-pressed', String(n === w)); b.setAttribute('aria-label', 'Arp ' + n); who.append(b); }
    box.append(who); const shut = place === 'bar' ? button('✕', () => { aq.open = false; redraw(); }, 'aq-x') : null; shut?.setAttribute('aria-label', 'Close arp adjustments');
    if (!a) { const m = arpMenu(true); m.classList.add('dk-value'); box.append(m); if (shut) box.append(shut); return box; }
    menu.setAttribute('aria-label', 'Arp adjustment'); for (const q of keys) menu.add(new Option(ARPQ[q][0], q, false, q === k)); menu.add(new Option('Choose what’s here…', 'choose')); menu.onchange = () => { if (menu.value === 'choose') { menu.value = k; chooseQuick(ARPQ, aq, () => { saveAq(); redraw(); }, 'Tick what you want in the arp’s quick menu, on Play and on the Synth screen. Everything is in Build too.'); return; } aq.pick = menu.value; saveAq(); redraw(); }; box.append(menu);
    const get = c.get || (x => x[k]), done = () => { renderLab(); if (place === 'bar') api.redrawSynth?.(); else renderRow(); };
    if (c.own && w === 1 && keyArp.voice === 'synth') box.append(button('Give it its own sound', ownSound, 'dk-value aq-own'));
    else if (c.menu) { const m = arpMenu(w === 2); m.classList.add('dk-value'); box.append(m); }
    else if (c.voice) { const m = soundMenu(a.voice, false, v => { arpSet(w, k, v); done(); redraw(); }); m.className = 'dk-value'; m.setAttribute('aria-label', name); box.append(m); }
    else if (c.options) { const o = el('select', 'dk-value'); o.setAttribute('aria-label', name); for (const [v, t] of typeof c.options === 'function' ? c.options() : c.options) o.add(new Option(t, v, false, String(v) === String(get(a)))); o.onchange = () => { arpSet(w, k, o.value); done(); }; box.append(o); }
    else { const r = el('input'), out = el('output'), fmt = c.fmt || pc100; r.type = 'range'; r.min = c.lo; r.max = c.hi; r.step = c.step || .01; r.value = get(a); out.textContent = fmt(+r.value); r.setAttribute('aria-label', name + ', arp ' + w); r.addEventListener('pointerdown', () => { aqDrag = 1; }); r.oninput = () => { arpSet(w, k, +r.value); out.textContent = fmt(+r.value); }; r.onchange = () => { aqDone(); done(); }; box.append(r, out); }
    if (shut) { const sv = button('💾', () => saveArpBox(w), 'aq-x'); sv.setAttribute('aria-label', 'Save arp ' + w); box.append(sv, shut); } return box;
  }
  // Every control of the second arp, for Lab.
  function secondControls(s, show) {
    const list = []; for (const [k, [name, c]] of Object.entries(ARPQ)) { if (c.menu) continue; const get = c.get || (x => x[k]);
      if (c.voice) list.unshift(soundChoice('Second arp voice', s.voice, false, v => { arpSet(2, k, v); show(); }));
      else if (c.options) list.push(choice(k === 'octave' ? 'Octave' : name, typeof c.options === 'function' ? c.options() : c.options, get(s), v => { arpSet(2, k, v); }));
      else list.push(slider(k === 'level' ? 'Second arp volume' : name, c.lo, c.hi, c.step || .01, get(s), v => arpSet(2, k, v), c.fmt || pc100)); }
    const line = el('div', 'px-line'); line.append(button('💾 Save this arp', () => saveArpBox(2)));
    list.unshift(choice('Match arp 1', MATCHES, (s.match || []).join(), v => { setMatch(v); show(); }));
    return [...list, line];
  }
  function chooseQuick(table = QUICK, store = quick, after = () => { saveQuick(); renderRow(); renderScreen(); }, text = 'Tick what you want in the quick menu, on Play and on the Drones screen. Everything else is in Build.') {
    const box = el('dialog', 'approve-dialog quick-pick'), grid = el('div', 'quick-grid'), close = () => { box.close(); box.remove(); after(); }; const h = el('h2', 'free-title', 'Quick adjustments'); h.tabIndex = -1; h.autofocus = true;
    for (const [k, [n]] of Object.entries(table)) { const l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = store.list.includes(k); c.onchange = () => { const on = new Set(store.list); c.checked ? on.add(k) : on.delete(k); if (!on.size) { on.add(k); c.checked = true; } store.list = Object.keys(table).filter(x => on.has(x)); }; l.append(c, el('span', '', n)); grid.append(l); }
    const line = el('div', 'approve-actions'); line.append(button('Done', close, 'tape-yes')); box.append(h, el('p', '', text), grid, line); box.addEventListener('cancel', e => { e.preventDefault(); close(); }); document.body.append(box); box.showModal();
  }
  function octaves(n) {
    const list = answering().filter(i => drones[i]), can = i => { const d = drones[i]; return d.follow ? d.octave + n >= 1 && d.octave + n <= 5 : seat(i) + 12 * n >= 24 && seat(i) + 12 * n <= 76; };
    const linked = list.length > 1, go = linked && split.link !== 'same' && !list.every(can) ? [] : list.filter(can);
    if (!go.length) { const stuck = list.find(i => !can(i)); api.status?.((drones[stuck]?.name || 'The drone') + ' is already as ' + (n > 0 ? 'high' : 'low') + ' as it goes' + (linked && list.length > 1 ? ', so they all stay to keep their distance.' : '.')); return; }
    const went = {}; for (const i of go) { homeOct(i); delete missed[i]; const d = drones[i], was = seat(i); went[i] = raised(was + 12 * n); if (d.follow) d.octave += n; else place(i, was + 12 * n); if (live[i]) void droneOn(i, was + 12 * n, true); }
    save(); renderRow(); drawKeys(); if (ui.drone >= 0) renderLab(); api.status?.(go.map(i => drones[i].name + ' ' + (live[i] ? '→ ' : 'will start on ') + noteName(went[i])).join(' · '));
  }
  // Follow the synth, for every drone the keys move. Turning it off sends them back to their own notes.
  function followSynth() {
    const list = answering().filter(i => drones[i]), on = !list.every(i => drones[i].chase); for (const i of list) { drones[i].chase = on; if (on) drones[i].ride = false; ui.touched.add(i); if (!on && live[i]) void droneOn(i, null, true); }
    save(); renderRow(); renderLab(); api.status?.(on ? list.map(i => drones[i].name).join(', ') + (list.some(i => live[i]) ? ': now play the pads.' : ': start the drone, then play the pads.') : 'Back to their own notes.');
  }
  // Sideways the drone's knob sits with the other sliders, where there is room for it.
  const wide = matchMedia('(orientation:landscape) and (max-height:590px)'), knobHost = el('div', 'dk-knob'); wide.addEventListener('change', () => renderRow()); setTimeout(() => { document.querySelector('.rails')?.prepend(knobHost); renderRow(); }, 0);
  function splitTools() {
    const box = el('div', 'dk-tools'), d = cur(); if (!d) return box;
    const press = (b, v) => { b.setAttribute('aria-pressed', String(!!v)); b.classList.toggle('on', !!v); return b; };
    // Every control here works on the drones whose numbers are lit.
    const change = (fn, glide) => { for (const i of answering()) { fn(drones[i]); ui.touched.add(i); droneRefresh(i, glide); } save(); renderRow(); }, every = fn => change(fn);
    const hold = press(button('∿Hold', () => { split.hold = !split.hold; save(); if (!split.hold && !fingers.size) live.forEach((_, i) => droneOff(i)); renderRow(); }, 'dk-hold'), split.hold);
    // The octave buttons move every drone the keys move, and always say what happened.
    const oct = (n, t) => { const b = button(t, () => octaves(n), 'dk-oct'); b.setAttribute('aria-label', 'Drone octave ' + (n > 0 ? 'up' : 'down')); return b; };
    const x = button('✕', () => setSplit(false), 'dk-x'), a = el('div', 'dk-a'), b = el('div', 'dk-b'); x.setAttribute('aria-label', 'Leave Drone + Synth');
    const play = press(button(chosenOn() ? '■' : '▶', playChosen, 'dk-all'), chosenOn()), mode = el('select', 'dk-mode'), many = answering().length > 1, seg = el('div', 'dk-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'How many drones go together'); for (const n of [1, 2, 3]) { const g = press(button(['Lone', 'Pair', 'Triad'][n - 1], () => pair(n)), Math.min(split.group, Math.max(1, made().length)) === n); g.setAttribute('aria-label', n === 1 ? 'One drone at a time' : n + ' drones together'); if (made().length < n && n > 1) g.classList.add('faint'); seg.append(g); } play.setAttribute('aria-label', chosenOn() ? 'Stop the drones you picked' : 'Start the drones you picked');
    mode.setAttribute('aria-label', 'How the drones move'); linkMenu(mode, many && !droneLed() ? split.link : 'own', droneLed() ? '🔗 Drone ' + (split.lead + 1) + ' leads' : many ? '' : 'Together…'); mode.onchange = () => { const v = mode.value; if (v === 'own') return; split.auto = false; if (!many) { const lead = answering()[0], all = [lead, ...made().filter(i => i !== lead)]; split.group = all.length; split.link = v; setGroup(all); } setLink(v); };
    const slots = el('div', 'dk-slots'); slots.append(...seen().map(slot)); a.append(x, hold, play, seg); mode.hidden = made().length < 2; b.append(mode, button('🎛 Sounds ›', () => openSound(answering()[0] ?? 0), 'dk-screen')); knobHost.replaceChildren(); box.append(a, slots, b); return box;
  }
  function whenMenu() {
    const m = el('select', 'when-menu'), now = split.when || 'each'; m.setAttribute('aria-label', 'When I play'); const g = el('optgroup'); g.label = 'When I play'; for (const [k, t] of Object.entries(WHEN)) g.append(new Option(t, k, false, k === now)); m.append(g); m.append(new Option('🔗 Set up the link…', 'link')); fillWays(m);
    m.onchange = () => { if (m.value.startsWith('way:')) { const [, who, k] = m.value.split(':'); m.value = split.when || 'each'; setWay(who, k); return; } if (m.value === 'link') { m.value = split.when || 'each'; openLink(); return; } if (m.value === 'stay') { followArp(false); return; } split.when = m.value; if (m.value === 'fit') split.lead = null; save(); showWhen(); if (keyArpHeld.size) chase([...keyArpHeld.values()].pop(), 'arp'); else relink(); api.status?.({ fit: 'The drones share out the chord you play. 🔗 sets which chord.', low: 'The first drone stays. The others go to the chord you play.', all: 'Every drone goes to the note you play.', stay: 'The drones stay where they are.', each: 'Each drone does what you chose for it in Build.' }[split.when]); api.drawLive?.(); }; return dressed(m, 'When I play', whenShort(), 'when-wrap');
  }
  const whenShort = () => droneLed() ? 'Drone ' + (split.lead + 1) + ' leads' : WHEN_SHORT[split.when || 'each'], WHEN_SHORT = { fit: 'Make chord', low: '1 stays', all: 'All follow', stay: 'All stay', each: 'As in Build' }, FOLLOW_SHORT = { '': 'Menu', note: 'My note', chord: 'My chord', key: 'The key', stay: 'Stays', p0: 'Root', p1: '3rd', p2: '5th', p3: '7th', p4: '9th' };
  // A phone cuts long menu text short, so the menu lies unseen over a short label of its own.
  function dressed(m, small, text, cls) { const w = el('label', 'dressed ' + cls); w.append(el('small', '', small), el('b', '', text), m); return w; }
  const showWhen = () => document.querySelectorAll('.when-menu').forEach(x => { x.value = split.when; x.previousElementSibling.textContent = whenShort(); });
  function fillLeads(m, i, now) { for (const [label, list] of leadChoices(i)) { const g = el('optgroup'); g.label = label; for (const [k, t] of list) g.append(new Option(t, k, false, k === now)); m.append(g); } if (m.value !== now) { m.append(new Option(leadName(whoOf(i)) + ' (not there now)', now, true, true)); } }
  function followMenu(i) {
    const m = el('select', 'lv-follow'), now = split.follows?.[i] || ''; m.setAttribute('aria-label', 'Drone ' + (i + 1) + ' follows'); const g = el('optgroup'); g.label = 'Drone ' + (i + 1) + ' follows'; for (const [k, t] of Object.entries(FOLLOWS)) g.append(new Option(t, k, false, k === now)); m.append(g); fillLeads(m, i, now); const wrap = dressed(m, 'Follows', followShort(now), 'lv-fol' + (now ? ' own' : ''));
    m.onchange = () => { wrap.classList.toggle('own', !!m.value); m.previousElementSibling.textContent = followShort(m.value); m.blur(); setFollow(i, m.value); api.drawLive?.(true); }; return wrap;
  }
  const oneOct = (i, n) => { const was = split.act; split.act = SEATS.map(j => j === i); octaves(n); split.act = was; save(); renderRow(); }, homeOct = i => { ui.home ||= {}; return ui.home[i + drones[i].name] ??= drones[i].octave; };
  // Everything the Live screen may ask for.
  const stage = {
    drone: i => drones[i], root: i => live[i]?.root ?? null, floor: () => Math.max(24, lowest()), whenMenu, followMenu, follows: () => split.follows || {},
    octave: i => { const d = drones[i]; homeOct(i); return d.follow ? d.octave : Math.floor(d.note / 12) - 1; }, arpOctave: () => keyArp.octave || 0, arpHeld: arpSounds, hasSecond: () => !!secondOn(), arps: () => [1, ...(secondOn() ? [2] : [])].map(w => ({ w, name: arpTitle(w), on: !arpAt(w).mute })), arpPower: muteArp, anyDrone: () => made().length, followsArp: () => followsArp(), followArp,
    octaveOff: i => drones[i] ? drones[i].octave - homeOct(i) : 0,
    octaveMove(v, n) { if (v === 'arp') { arpOct(n); renderRow(); } else if (v === 'synth') api.padOct.move(n); else oneOct(v, n); },
    octaveHome(v) { if (v === 'arp') { arpOct(-(keyArp.octave || 0)); renderRow(); } else if (v === 'synth') api.padOct.move(-api.padOct.at()); else { const n = homeOct(v) - drones[v].octave; if (n) oneOct(v, n); } },
    ways: () => ways, openHold, latched: () => keyArp.latch, latch() { setLatch(!keyArp.latch); api.drawLive?.(true); },
    async arpDown(id, m, slide) {
      if (takes?.()?.inputLocked?.()) return; const note = m - 12 * (keyArp.octave || 0); if (slide) { if (!keyArpHeld.has(id)) return; keyArpHeld.delete(id); keyArpHeld.set(id, note); chase(note, 'arp'); arpHome = null; api.arpWent?.(note); showLatched(); return; }
      if (keyArp.latch && keyArpHeld.size === 1 && !arpFingers.size && [...keyArpHeld.values()][0] === note) { keepKeys(); for (const k of [...keyArpHeld.keys()]) keyArpUp(k, true); api.arpWent?.(null); showLatched(); save(); return; }
      down.add(id); await sound(); if (!down.has(id) && !keyArp.latch) return; keyArpDown(id, note); if (!down.has(id)) keyArpUp(id); showLatched();
    },
    arpUp(id) { down.delete(id); keyArpUp(id); showLatched(); },
    async dronePad(i, m, n, shown, slide) {
      if (takes?.()?.inputLocked?.()) return; if (droneLed()) { n = 1; if (i === split.lead) { split.hold = true; if (!slide && live[i]?.root === m) answering().forEach(j => droneOff(j)); else sendTo(m); return; } } const all = [i, ...shown.filter(j => j > i), ...shown.filter(j => j < i)].filter(j => drones[j] && (j === i || !whoOf(j) && !whoOf(i))).slice(0, n); split.hold = true; apart.who = ''; tapped[i] = performance.now();
      if (!slide && live[i]?.root === m) { all.forEach(j => droneOff(j)); return; }
      place(i, m); split.sung[i] = all.length > 1; const go = [[i, m]]; if (all.length > 1) { const [, fifth, third] = tonesOf(m, 'triad'); for (const j of all.slice(1)) split.roots[j] = null; go.push(...settle(all.slice(1), all.length === 2 ? [fifth] : [third, fifth], [m], m).map(([j, x]) => [j, inRange(j, x, true)])); }
      for (const [j, x] of go) { place(j, x); void droneOn(j, x, true).catch(e => api.status?.(e.message)); } save();
    },
    only(n) { if (n < 2) return; const on = SEATS.filter(i => live[i]); for (const i of on.slice(n)) droneOff(i); },
    // One tap: every drone you made and the arp, on the key you are in.
    async startAll(shown) { await sound(); split.hold = true; for (const i of made()) if (!live[i] && shown.includes(i)) await droneOn(i, null, true); relinkSoon(); if (shown.includes('arp') && !keyArpHeld.size && (keyArp.voice || secondOn())) { if (!keyArp.on) setKeyArp(true); keyArp.latch = true; holdAgain(); } showLatched(); save(); renderRow(); lightKeys(); },
    // One part on, right now. An arp that has to start brings only itself.
    async soundOn(v) {
      if (typeof v === 'number') { if (!drones[v] || live[v]) return; await sound(); split.hold = true; await droneOn(v, null, true); relinkSoon(); save(); renderRow(); lightKeys(); return; }
      const w = v === 'arp2' ? 2 : 1, going = keyArpHeld.size > 0; if (secondOn() && arpAt(w).mute) muteArp(w, false); if (going) return; if (secondOn() && !arpAt(3 - w).mute) muteArp(3 - w, true); await this.startAll(['arp']);
    },
    hush(v) { if (v === 'arp') arpDrift(); else if (typeof v === 'number') { asked[v] = (asked[v] || 0) + 1; if (live[v]) droneOff(v); } save(); renderRow(); lightKeys(); },
    stopAll() { live.forEach((r, i) => { if (r) droneOff(i); }); arpDrift(); }, find(i) { const n = ['Deep hum', 'Monks', 'Rain on wires', ...Object.keys(DRONE_PRESETS)].find(x => !drones.some(d => d?.name === x)); useSound(i, madeFrom(n), true); save(); renderRow(); api.status?.('Added ' + n + '. Tap its name to pick another.'); },
    pick(i) { return dressed(soundPick(i), '', (i + 1) + ' ' + drones[i].name, 'lv-name'); },
    pickArp() { return dressed(soundMenu(keyArp.voice, false, v => { setArpVoice(v); forget(); api.drawLive?.(true); }), '', 'Plays · ' + (keyArp.voice === 'synth' ? api.getPatch().name : soundName(keyArp.voice)), 'lv-name'); },
    // The pattern maker, for a voice on Live: an arp, the arp in a drone, or the beat of a drone.
    drawPattern(v) { const t = v === 'arp' ? { arp: 1 } : v === 'arp2' ? { arp: 2 } : typeof v === 'number' && drones[v] ? drones[v].arp.on ? { drone: v } : { beat: v } : null; if (t) void openPattern(t).catch(e => api.status?.(e.message)); },
    pickArpSet() { return dressed(arpMenu(false, true), '', (secondOn() ? 'Arp 1 · ' : 'Arp · ') + (keyArp.name || 'pick one'), 'lv-name'); },
    // The second arp: its own sound, voice and octave. Its menu can turn it off.
    pickArp2Set() { const s = secondOn(); return dressed(arpMenu(true, true), '', 'Arp 2 · ' + (s.mute ? 'off' : s.name || 'its own'), 'lv-name'); },
    pickArp2() { return dressed(soundMenu(secondOn().voice, false, v => { arpSet(2, 'voice', v); api.drawLive?.(true); }, null, secondOn()), '', 'Plays · ' + (secondOn().voice === 'synth' ? api.getPatch().name : soundName(secondOn().voice, secondOn())), 'lv-name'); },
    arp2Octave: () => oct2.at(), arp2Can: n => oct2.can(n), arp2Move: n => oct2.move(n), octs: () => octs, setOcts,
    menuSig: () => JSON.stringify([keyArp.second && [keyArp.second.name, keyArp.second.voice, keyArp.second.octave, keyArp.second.mute], keyArp.name, keyArp.voice, keyArp.on, keyArp.div, keyArp.pattern, api.getPatch().name, document.getElementById('voice')?.dataset.signature, savedArps().map(a => [a.name, a.when]), read('phase:drone-presets', []).map(a => [a.name, a.when])]),
    pickSynth() { return dressed(synthMenu(), '', 'Synth · ' + api.getPatch().name, 'lv-name'); },
    enter() { if (!split.when) { split.when = 'fit'; save(); showWhen(); } }
  }, down = new Set();
  // On Play: who follows, and which notes the pads hold.
  const playLine = el('div', 'px-now'); { const shift = n => { if (keyArp.on) { arpOct(n); renderRow(); } else api.padOct.move(n); }, at = button('', () => { if (keyArp.on && keyArp.octave) arpOct(-keyArp.octave); if (api.padOct.at()) api.padOct.move(-api.padOct.at()); renderRow(); }, 'px-range'), lo = button('−8', () => shift(-1)), hi = button('+8', () => shift(1)); lo.setAttribute('aria-label', 'Pads down an octave'); hi.setAttribute('aria-label', 'Pads up an octave'); const say = t => { if (t) at.textContent = t; if (!at.textContent) at.textContent = document.getElementById('range-readout')?.textContent || ''; at.setAttribute('aria-label', 'The pads play ' + at.textContent + '. Tap for the normal octave'); if (api.padOct) { const o = keyArp.octave || 0; lo.disabled = keyArp.on ? o - 1 < arpLeast() : !api.padOct.can(-1); hi.disabled = keyArp.on ? o >= 3 : !api.padOct.can(1); at.classList.toggle('moved', api.padOct.at() !== 0 || keyArp.on && o !== 0); } }; addEventListener('phase-range', e => say(e.detail)); setTimeout(say, 0); linkB.setAttribute('aria-label', 'Link the drones into chords'); playLine.append(whenMenu(), linkB, lo, at, hi, button('Live', () => api.view('live'), 'px-live')); }
  const putLine = () => { if (wide.matches) document.querySelector('.levels')?.prepend(playLine); else { row.after(playLine); if (!split.on) playLine.after(homeLine); } }; wide.addEventListener('change', putLine); setTimeout(putLine, 0);
  function linkMenu(m, now, own = '') { if (own) m.add(new Option(own, 'own', false, now === 'own')); for (const [label, list] of [['Move', ['fit', 'exact', 'same', 'key']], ['Chord', ['chord', 'major', 'minor', 'seventh', 'sus4', 'sus2', 'power']]]) { const g = el('optgroup'); g.label = label; for (const k of list) g.append(new Option(LINKS[k][0], k, false, k === now)); m.append(g); } }
  const keyMidi = pc => 12 * ((cur()?.octave ?? 2) + 1) + pc;
  function drawKeys() {
    if (!split.on || !deck) { panel.remove(); return; } if (!panel.isConnected) document.getElementById('pads').before(panel);
    const k = key(), sc = harmonyOf(k.scale);
    if (!keyBox.children.length) for (let pc = 0; pc < 12; pc++) keyBox.append(droneKey(pc));
    [...keyBox.children].forEach((b, pc) => { const m = keyMidi(pc), rel = ((pc - k.root) % 12 + 12) % 12; b.dataset.midi = m; b.textContent = noteName(m); b.setAttribute('aria-label', 'Drone ' + noteName(m)); b.classList.toggle('root', rel === 0); b.classList.toggle('inkey', sc.includes(rel)); });
    lightKeys();
  }
  function lightKeys() {
    api.liveLights?.();
    if (split.on) { const b = row.querySelector('.dk-all'), on = chosenOn(); if (b) { b.textContent = on ? '■' : '▶'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } row.querySelectorAll('.dk-slot').forEach(c => c.classList.toggle('live', !!live[+c.dataset.i])); } screenLights();
    [...keyBox.children].forEach((b, pc) => {
      { const i = SEATS.find(j => live[j] && ((live[j].root % 12) + 12) % 12 === pc), t = noteName(i != null ? live[i].root : keyMidi(pc)); if (split.on && b.textContent !== t) { b.textContent = t; b.setAttribute('aria-label', 'Drone ' + t); } }
      const who = split.on ? SEATS.filter(i => live[i] && ((live[i].root % 12) + 12) % 12 === pc) : [], numbered = made().length > 1;
      b.classList.toggle('down', who.length > 0); b.setAttribute('aria-pressed', String(who.length > 0));
      if (numbered && who.length) b.dataset.who = who.map(i => i + 1).join(' '); else delete b.dataset.who;
      for (const i of SEATS) b.classList.toggle('w' + (i + 1), numbered && who[0] === i);
    });
  }
  function press(id, pc) {
    const lead = answering()[0], now = live[lead]?.root, same = now != null && ((now % 12) + 12) % 12 === pc;
    // With Hold on, a second tap on the sounding key stops it.
    if (split.hold && same && !fingers.size) { answering().forEach(i => droneOff(i)); return; }
    if (!fingers.size) moveFrom = SEATS.map(i => drones[i] ? seat(i) : 0);
    fingers.delete(id); fingers.set(id, pc); barAt(lead); sendTo(keyMidi(pc));
  }
  function lift(id) {
    if (!fingers.has(id)) return; fingers.delete(id); if (!fingers.size) moveFrom = null; if (split.hold) return;
    const last = [...fingers.values()].pop(); if (last == null) answering().forEach(i => droneOff(i)); else sendTo(keyMidi(last));
  }
  function droneKey(pc) {
    const b = button('', null, 'dkey');
    b.onpointerdown = e => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); try { b.setPointerCapture?.(e.pointerId); } catch { /* the touch has ended */ } press(e.pointerId, pc); };
    b.onpointermove = e => { if (!fingers.has(e.pointerId)) return; const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('.dkey'), to = hit ? [...keyBox.children].indexOf(hit) : -1; if (to >= 0 && fingers.get(e.pointerId) !== to) { fingers.delete(e.pointerId); fingers.set(e.pointerId, to); sendTo(keyMidi(to)); } };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = e => lift(e.pointerId);
    b.onclick = e => { if (e.detail === 0 && !e.pointerType) { if (split.hold) { press('key', pc); fingers.delete('key'); } else { press('key', pc); setTimeout(() => lift('key'), 700); } } };
    return b;
  }
  window.addEventListener('phase-key', drawKeys); window.addEventListener('phase-key', () => showLatched());
  // Leaving the app mustn't leave a finger stuck on a key.
  window.addEventListener('blur', () => { for (const id of [...fingers.keys()]) lift(id); });
  rowHost.after(row);

  /* ---------- the Drones screen: a set of pads for each drone ---------- */
  const screenHost = document.getElementById('drones-content'), touches = new Map();
  const padMidi = (i, pc) => { const d = drones[i], base = d.follow ? d.octave + 1 : Math.floor(d.note / 12); return 12 * base + pc; };
  const brief = () => { const t = takes?.()?.trackInfo?.(); return !split.hold && read('phase:let-go', 'never') !== 'never' && !!(t?.playing || t?.auditioning); };
  function padGo(i, pc) {
    if (!brief()) split.hold = true; { split.sung[i] = false; apart.who = ''; tapped[i] = performance.now(); const m = padMidi(i, pc); place(i, m); droneOn(i, m, true).then(() => { if (droneLed() && i === split.lead) relink(); }).catch(e => api.status?.(e.message)); save(); return; }
  }
  const lit = (i, pc) => live[i] && ((live[i].root % 12) + 12) % 12 === pc;
  // The row on top of the page: the synth and each drone. The dot says it is sounding.
  function soundSwitch(on) {
    if (!on) return api.steps?.('synth') || el('div');
    const r = el('div', 'so-switch'), add = (t, k, f) => { const b = button('', f, 'so-tab' + (k ? ' c' + k : '') + (on === k ? ' on' : '')); b.setAttribute('aria-pressed', String(on === k)); b.append(...t); r.append(b); }; r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Which drone');
    for (const i of seen()) { const d = drones[i]; add([el('b', '', String(i + 1)), el('span', '', d ? d.name : 'Add')], i + 1, () => openSound(i)); r.lastChild.dataset.i = i; r.lastChild.setAttribute('aria-label', 'Drone ' + (i + 1) + (d ? ', ' + d.name : ', empty')); r.lastChild.classList.toggle('live', !!live[i]); r.lastChild.classList.toggle('none', !d); } return r;
  }
  const PAGE_KNOBS = ['level', 'cutoff', 'intensity', 'grit', 'space', 'echo', 'pulse', 'arp', 'arpvoice'], page = Object.assign({ list: PAGE_KNOBS }, read('phase:drone-page', {})); if (!page.v) { page.v = 1; if (page.list.includes('arp') && !page.list.includes('arpvoice')) page.list = [...page.list, 'arpvoice']; } if (page.v < 2) { page.v = 2; for (const k of ['swell', 'release']) if (!page.list.includes(k)) page.list = [...page.list.slice(0, 6), k, ...page.list.slice(6)]; } page.list = page.list.filter(k => QUICK[k]); if (!page.list.length) page.list = PAGE_KNOBS;
  const changed = i => { ui.touched.add(i); save(); renderLab(); renderRow(); };
  // One slider in the same clothes as the synth's.
  function knob(name, lo, hi, step, value, fmt, input, done, cls = '') { const l = el('label', cls), t = el('span'), out = el('output', '', fmt(value)), r = el('input'); r.type = 'range'; r.min = lo; r.max = hi; r.step = step; r.value = value; r.setAttribute('aria-label', name); t.append(el('b', '', name), out); r.oninput = () => { input(+r.value); out.textContent = fmt(+r.value); }; r.onchange = done; l.append(t, r); return l; }
  function knobsTab(i, some = null) {
    const d = drones[i], box = el('div', 'so-pane');
    const DG = [['Tone', ['intensity', 'level', 'cutoff', 'q', 'sub', 'grit', 'air', 'wave', 'voicing']], ['Fades', ['swell', 'release', 'glide']], ['Beat', ['pulse', 'gate', 'duck']], ['Movement', ['osc', 'oscLen', 'oscDepth', 'wander', 'beat', 'unison', 'width']], ['Space', ['space', 'echo', 'echoDiv']]]; if (!page.v44) { page.v44 = true; page.fold = DG.map(g => g[0]); }
    for (const [title, keys] of DG) { if (some && !some.includes(title)) continue; const g = el('details', 'sy-group'), sl = el('div', 'sy-sliders'), pk = el('div', 'sy-picks'); g.open = page.fold.includes(title); g.append(el('summary', '', title + ' · ' + keys.length), sl, pk); g.ontoggle = () => { if (!g.isConnected) return; page.fold = [...page.fold.filter(x => x !== title), ...(g.open ? [title] : [])]; write('phase:drone-page', { list: page.list, v: 2, v44: true, fold: page.fold }); }; box.append(g); if (title === 'Beat') { pk.append(beatPick(i)); g.append(patternButtons({ beat: i }, d.pulse.on ? (beatList().find(x => x[0] === beatOf(d.pulse))?.[1] || d.pulse.hitsName || 'this beat').replace('✎ ', '') : 'this beat')); }
    for (const k of keys) { const [name, c] = QUICK[k], get = c.get || (x => x[k]), set = c.set || ((x, v) => { x[k] = v; });
      if (c.options) { const o = el('select'), list = typeof c.options === 'function' ? c.options() : c.options; o.setAttribute('aria-label', name); for (const [v, t] of list) o.add(new Option(name + ': ' + t, v, false, String(v) === String(get(d)))); if (!list.some(([v]) => String(v) === String(get(d)))) o.prepend(new Option(name + ': its own', 'own', false, true)); o.onchange = () => { set(d, c.num ? +o.value : o.value); droneRefresh(i, .2); changed(i); renderScreen(); }; pk.append(o); }
      else sl.append(knob(name, c.lo, c.hi, c.step || .01, +get(d), c.fmt || pc100, v => { set(d, v); droneRefresh(i); }, () => changed(i))); } }
    return box;
  }
  const UPS = [[0, 'Root'], [12, 'Octave up'], [-12, 'Octave down'], [7, 'Fifth'], [5, 'Fourth'], ['third', 'Third, in key'], [19, 'Fifth, high'], [24, 'Two octaves up']], AGAIN = [[0, 'Holds'], [4, 'Every bar'], [2, 'Every 2 beats'], [1, 'Every beat'], [.5, 'Every ½ beat']];
  // The sound in one place of the stack, as a synth sound. Changing it makes this drone's own copy; the preset it came from stays as it was.
  const layerSound = l => { if (l.patch) return l.patch; const name = String(l.ref).slice(2); return l.ref?.[0] === 'f' ? presets.some(v => v.name === name) ? makeFactoryPatch(name, bpm()) : null : clone(savedVoices().find(v => v.name === name) || lost('synth', name)); };
  function tweakLayer(i, n, p) { const l = drones[i]?.layers?.[n]; if (!l) return; l.patch = p; const x = live[i]?.layers?.[n], h = heldPatch(l); if (x && h) { x.p = h.p; x.synth.use(h.p); } if (arpVoiceOf(drones[i]) === n) tweakArp(i, clone(p)); }
  // The same for the arp inside a drone. The four plain plucks have no knobs.
  const arpSoundOf = a => a.sound?.[1] === ':' || a.sound === 'synth' ? clone(patchOf(a.sound)) : null;
  function tweakArp(i, p) { const a = drones[i].arp, old = a.sound; const link = a.linked === old; Object.assign(a, packSound(p)); if (link) a.linked = a.sound; if (old !== a.sound && old?.[0] === 'o' && !drones.some(d => d?.arp.sound === old)) owned.delete(old.slice(2)); }
  // Arp 1 or 2, put into this drone with its sound, pattern and speed.
  function arpInto(i, w) { const s = arpAt(w), d = drones[i]; if (!s?.voice || !d) return; api.newStep?.(); const p = patchOf(w === 2 && s.voice === 'copy' ? 'copy2' : s.voice, s.voice === 'synth' ? null : s.shape); const only = d.arp.only; wholeInto(d, w); d.arp.only = only; delete d.arp.voice; delete d.arp.linked; droneRefresh(i, .1); changed(i); renderScreen(); api.status?.('“' + (s.name || 'Arp ' + w) + '” plays inside ' + d.name + ' now.'); }
  function arpSection(i) {
    const d = drones[i], a = d.arp, box = el('div', 'so-pane'), again = () => { droneRefresh(i, .1); changed(i); renderScreen(); }, row = el('div', 'clear-row good');
    const main = [1, ...(secondOn() ? [2] : [])].filter(w => w === 2 || keyArp.name || keyArp.on);
    if (!a.on) { row.append(button('＋ Give it an arp', () => { a.on = true; again(); }), button('✎ Draw one for it', () => void openPattern({ drone: i }, true))); for (const w of main) row.append(button('➜ Put arp ' + w + ' in', () => arpInto(i, w))); box.append(el('p', 'px-hint', 'No arp in this drone. It would play the drone’s own notes, one after another.'), row); return box; }
    const pick = (label, list, now, set) => { const w = el('label', 'sy-pick'), s = el('select'); w.append(el('small', '', label), s); s.setAttribute('aria-label', 'Drone arp ' + label.toLowerCase()); for (const [v, t] of list) s.add(new Option(t, v, false, String(v) === String(now))); if (!list.some(([v]) => String(v) === String(now))) s.prepend(new Option('Its own', '', true, true)); s.onchange = () => { if (s.value === '') return; set(s.value); again(); }; return w; }, q = k => QUICK[k][1];
    const pk = el('div', 'sy-picks'), sl = el('div', 'sy-sliders'); pk.append(pick('Preset', q('arpset').options().filter(x => x[0] !== 'off'), a.preset || 'own', v => q('arpset').set(d, v)), pick('Sound', q('arpvoice').options().filter(x => x[0] !== 'off').concat(a.sound?.[0] === 'o' ? [[a.sound, soundName(a.sound)]] : []), a.sound, v => { if (v !== a.sound) arpWears(a, v); }), pick('Speed', DIVS_PICK, a.div, v => { a.div = +v; delete a.preset; }), pick('Pattern', ARP_PATTERNS, a.pattern, v => { a.pattern = v; delete a.preset; }), pick('Climbs', [[1, '1 octave'], [2, '2 octaves'], [3, '3 octaves'], [4, '4 octaves']], a.oct, v => { a.oct = +v; }), pick('You hear', [['false', 'Arp and held note'], ['true', 'Only the arp']], !!a.only, v => { a.only = v === 'true'; }));
    sl.append(knob('Arp volume', 0, 1, .01, a.level, pc100, v => { a.level = v; droneRefresh(i); }, () => changed(i)), knob('Note length', .1, 1, .01, a.gate, pc100, v => { a.gate = v; droneRefresh(i); }, () => changed(i)));
    row.append(button('■ Take the arp out', () => { a.on = false; a.only = false; again(); })); for (const w of main) row.append(button('➜ Put arp ' + w + ' in', () => arpInto(i, w))); box.append(patternButtons({ drone: i }, (ARP_PATTERNS.find(p => p[0] === a.pattern)?.[1] || 'this one').replace('✎ ', '')), pk, sl); if (arpVoiceOf(d) >= 0) { box.append(row); return box; } if (arpSoundOf(a)) box.append(el('h4', 'sk-h', 'The sound of this arp'), synthKnobs({ id: 'arp', get: () => arpSoundOf(a), put: p => tweakArp(i, p), done: () => changed(i) })); else box.append(el('p', 'px-hint', 'This arp uses a plain pluck, which has no knobs. Pick a synth sound above and they show up here.')); box.append(row); return box;
  }
  function beatPick(i) { const d = drones[i], s = el('select'), now = beatOf(d.pulse); s.setAttribute('aria-label', 'Pulse pattern'); for (const [k, t] of beatList()) s.add(new Option('Pulse pattern: ' + t, k, false, k === now)); if (now === 'own') s.prepend(new Option('Pulse pattern: ' + (d.pulse.hitsName || 'its own'), '', true, true)); s.onchange = () => { if (!s.value) return; wearBeat(d, s.value); droneRefresh(i, .1); changed(i); renderScreen(); }; return s; }
  // One drone, all of it, top to bottom: the synth sounds in it, the arp in it, then the drone itself. The tabs only jump.
  ui.dkeys = read('phase:drone-keys', false) === true;
  /* ---------- the station: one drone, built in one place. Tap ＋ and a card comes with all its controls ---------- */
  const OLDTAB = { knobs: 'tone', built: 'v0', all: 'more' };
  // The voice whose sound the arp in this drone uses, or −1 when the arp has a sound of its own.
  const arpVoiceOf = d => d.arp.on && d.layers?.[d.arp.voice] && d.arp.linked === d.arp.sound ? d.arp.voice : -1;
  function arpOnVoice(i, n) { const d = drones[i], p = layerSound(d.layers[n]); if (!p) return; api.newStep?.(); arpWears(d.arp, '', p); Object.assign(d.arp, { on: true, voice: n, linked: d.arp.sound }); droneRefresh(i, .1); changed(i); }
  function openCard(k) { ui.card = k; ui.adding = false; renderScreen(); setTimeout(() => jumpTo(k), 0); }
  function wholeDrone(i) {
    const d = drones[i], box = el('div', 'whole'), L = d.layers || [], withV = arpVoiceOf(d), patText = () => (ARP_PATTERNS.find(p => p[0] === d.arp.pattern)?.[1] || 'its own').replace('✎ ', '') + ', ' + divName(d.arp.div); ui.card ??= L.length ? 'v0' : 'tone';
    const add = el('div', 'station-add'), plus = (t, off, f, on = null) => { const x = button(t, f, on ? 'on' : ''); x.disabled = off; if (on != null) x.setAttribute('aria-expanded', String(on)); add.append(x); }; add.setAttribute('role', 'group'); add.setAttribute('aria-label', 'Add to this drone');
    plus(L.length >= 4 ? '4 synths in' : '＋ Synth', L.length >= 4, () => { ui.adding = !ui.adding; renderScreen(); }, !!ui.adding);
    plus(d.pulse.on ? '✓ Pulse' : '＋ Pulse', false, () => { if (!d.pulse.on) { api.newStep?.(); d.pulse.on = true; droneRefresh(i, .1); changed(i); } openCard('pulse'); });
    plus(d.arp.on ? '✓ Arp' : '＋ Arp', false, () => { if (!d.arp.on) { const n = /^v\d/.test(ui.card) && L[+ui.card[1]] ? +ui.card[1] : 0; if (L[n]) arpOnVoice(i, n); else { api.newStep?.(); d.arp.on = true; droneRefresh(i, .1); changed(i); } } const v = arpVoiceOf(d); ui.vtab = 'arp'; openCard(v < 0 ? 'arp' : 'v' + v); }); box.append(add); if (ui.adding && L.length < 4) box.append(addVoices(i));
    const card = (k, title, say, make) => { const m = el('details', 'whole-part card'), t = el('summary'); m.dataset.part = k; t.append(el('b', '', title), el('small', '', say)); m.append(t); m.open = ui.card === k; if (m.open) m.append(make()); m.ontoggle = () => { if (!m.isConnected || m.open === (ui.card === k)) return; if (m.open) openCard(k); else { ui.card = ''; renderScreen(); } }; box.append(m); };
    L.forEach((l, n) => card('v' + n, 'Synth ' + (n + 1) + ' · ' + String(l.ref).slice(2), (UPS.find(u => String(u[0]) === String(l.up))?.[1] || 'Root') + (withV === n ? ' · 🎵 arp: ' + patText() : ''), () => {
      const w = el('div', 'so-pane'), arp = el('section', 'v-arp-box'), tabs = el('div', 'v-tabs'); for (const [k, t] of [['sound', '🎛 Sound'], ['arp', withV === n ? '🎵 Arp ✓' : '🎵 Arp']]) { const x = button(t, () => { ui.vtab = k; renderScreen(); }, (ui.vtab === 'arp') === (k === 'arp') ? 'on' : ''); x.setAttribute('aria-pressed', String((ui.vtab === 'arp') === (k === 'arp'))); tabs.append(x); } w.append(tabs); if (ui.vtab !== 'arp') { w.append(builtTab(i, n)); return w; } w.append(arp);
      if (withV === n) arp.append(arpSection(i)); else { arp.append(button(d.arp.on ? 'Move the arp to this synth' : '＋ Arp this synth', () => { arpOnVoice(i, n); renderScreen(); }, 'primary')); if (d.arp.on) arp.append(el('p', 'px-hint', 'A drone runs one arp at a time. Its pattern comes along.')); } return w; }));
    if (d.arp.on && withV < 0) card('arp', '🎵 Arp', patText(), () => arpSection(i));
    if (d.pulse.on) card('pulse', '💓 Pulse', divName(d.pulse.div) + ' · ' + (beatList().find(x => x[0] === beatOf(d.pulse))?.[1] || d.pulse.hitsName || 'its own').replace('✎ ', ''), () => { const p = knobsTab(i, ['Beat']); p.append(button('■ Take the pulse out', () => { api.newStep?.(); d.pulse.on = false; ui.card = ''; droneRefresh(i, .1); changed(i); renderScreen(); }, 'take-out')); return p; });
    card('tone', '🎚 Drone sound', 'tone, fades, movement, space', () => { const p = el('div', 'so-pane'); if (L.length) { const sl = el('div', 'sy-sliders one'); sl.append(knob('Mix in the drone’s own wave', 0, 1, .01, d.own ?? 1, q => q ? pc100(q) : 'off', q => { d.own = q; droneRefresh(i); }, () => changed(i))); p.append(sl); } p.append(knobsTab(i, ['Tone', 'Fades', 'Movement', 'Space'])); return p; });
    card('twist', '🎛 Twist', twistName(d), () => twistTab(i)); card('more', '⚙ More', 'notes, tuning, small print', () => allTab(i)); ui.moreOpen = ui.card === 'more'; return box;
  }
  function jumpTo(k) { const l = screenHost?.querySelector('.so-left'), s = l?.querySelector('[data-part="' + k + '"]'); if (s) l.scrollTop += s.getBoundingClientRect().top - l.getBoundingClientRect().top - (l.querySelector('.station-add')?.offsetHeight || 0) - 8; }
  // More synth sounds for this drone. Your own come first, one tap each.
  function addVoice(i, ref) { const d = drones[i], list = d.layers || [], first = !list.length; if (list.length >= 4) { api.status?.('Four synths is the most. Take one out first.'); return; } api.newStep?.(); d.layers = list; list.push(layerFrom(ref, [0, 7, 12, 'third'][list.length])); if (first) { d.own = 0; d.sub = 0; if (d.cutoff < 5000) d.cutoff = 8000; d.grit = Math.min(d.grit, .1); } droneRefresh(i, .1); if (live[i]) setLayers(live[i], d, live[i].root); changed(i); ui.vtab = 'sound'; openCard('v' + (list.length - 1)); api.status?.('Added ' + String(list.at(-1).ref).slice(2) + ' as synth ' + list.length + '.'); }
  function addVoices(i) {
    const d = drones[i], n = d.layers?.length || 0, box = el('section', 'voice-add'), row = el('div', 'voice-chips'), full = n >= 4; box.append(el('h3', '', full ? 'All four synths are in' : 'Which synth? ' + (n + 1) + ' of 4')); if (full) return box;
    const chip = (t, s, ref) => { const b = button('', () => addVoice(i, ref), 'chip'); b.append(el('b', '', '＋ ' + t), el('small', '', s)); row.append(b); }, mine = savedVoices().map((v, k) => [v, k]).sort((a, b) => (b[0].when || 0) - (a[0].when || 0));
    if (!mine.some(([v]) => v.name === api.getPatch().name)) chip(api.getPatch().name, 'your synth now', ''); for (const [v] of mine.slice(0, 12)) chip(v.name, v.name === api.getPatch().name ? 'your synth now' : 'saved', 's:' + v.name);
    const all = soundMenu('', false, ref => { if (ref) addVoice(i, ref === 'synth' ? '' : ref); }, ['', '＋ Pick from every sound…']); all.className = 'voice-all'; all.setAttribute('aria-label', 'Add a voice from every sound'); box.append(row, all); return box;
  }
  // only: just that voice, for its card.
  function builtTab(i, only) {
    const d = drones[i], box = el('div', 'so-pane built'), list = d.layers ||= [], go = () => { if (!list.length) { delete d.layers; delete d.own; } droneRefresh(i, .1); if (live[i]) setLayers(live[i], d, live[i].root); changed(i); renderScreen(); };
    if (!list.length) { delete d.layers; if (only == null) box.append(el('p', 'px-hint', 'This drone runs on its own wave. Tap a sound above to put it under this note.')); }
    list.forEach((l, n) => { if (only != null && only !== n) return;
      const r = el('section', 'ly'), v = soundMenu(l.ref, false, ref => { const had = arpVoiceOf(d) === n; list[n] = layerFrom(ref === 'synth' ? '' : ref, l.up, l); if (had) arpOnVoice(i, n); go(); }), up = el('select'), ag = el('select'); if (l.patch) { const o = [...v.options].find(x => x.value === l.ref); if (o) o.textContent = o.textContent.replace(' (gone)', ''); } v.className = 'ly-voice'; v.setAttribute('aria-label', 'Sound ' + (n + 1)); v.querySelector('option[value=synth]').textContent = 'What my synth is now';
      for (const [k, t] of UPS) up.add(new Option(t, k, false, String(k) === String(l.up))); up.setAttribute('aria-label', 'Note of sound ' + (n + 1)); up.onchange = () => { l.up = up.value === 'third' ? 'third' : +up.value; go(); };
      const every = l.every ?? (heldPatch(l)?.hit ? 4 : 0); for (const [k, t] of AGAIN) ag.add(new Option(t, k, false, k === every)); ag.setAttribute('aria-label', 'When sound ' + (n + 1) + ' plays'); ag.onchange = () => { l.every = +ag.value; if (live[i]?.layers?.[n]) live[i].layers[n].note = null; go(); };
      const x = button('✕', () => { api.newStep?.(); if (d.arp.voice === n) { delete d.arp.voice; delete d.arp.linked; } else if (d.arp.voice > n) d.arp.voice--; list.splice(n, 1); ui.card = list.length ? 'v' + Math.max(0, n - 1) : 'tone'; go(); }, 'ly-x'); x.setAttribute('aria-label', 'Take out sound ' + (n + 1)); const sl = el('div', 'sy-sliders'); sl.append(knob('Volume', 0, 1, .01, l.level ?? .7, pc100, q => { l.level = q; droneRefresh(i); }, () => changed(i)), knob('Side', -1, 1, .05, l.pan || 0, q => Math.abs(q) < .03 ? 'middle' : pc100(Math.abs(q)) + (q < 0 ? ' left' : ' right'), q => { l.pan = Math.abs(q) < .03 ? 0 : q; droneRefresh(i); }, () => changed(i))); r.append(v, x, up, ag, sl); if (layerSound(l)) r.append(synthKnobs({ id: 'l' + n, get: () => layerSound(l), put: p => tweakLayer(i, n, p), done: () => changed(i) })); box.append(r);
    });
    if (false) box.append(button('＋ Add a sound', () => { const first = !list.length; d.layers = list; list.push(layerFrom(picksOf('synth')[list.length] || api.refNow?.() || 'f:Morning Choir', [0, 7, 12, 'third'][list.length])); if (first) { d.own = 0; d.sub = 0; if (d.cutoff < 5000) d.cutoff = 8000; d.grit = Math.min(d.grit, .1); } go(); }, 'primary'));
    if (list.length && only == null) { const sl = el('div', 'sy-sliders one'); sl.append(knob('Mix in the old drone sound', 0, 1, .01, d.own ?? 1, q => q ? pc100(q) : 'off', q => { d.own = q; droneRefresh(i); }, () => changed(i))); box.append(sl); } return box;
  }
  function twistTab(i) {
    const d = drones[i], box = el('div', 'so-pane'), sl = el('div', 'sy-sliders one'), rows = el('div', 'tw-rows'), map = twistMap(d);
    const now = twistName(d), chips = el('div', 'tw-chips'); for (const n of Object.keys(TWISTS)) { const b = button(n, () => { setTwist(d, n); droneRefresh(i, .1); changed(i); renderScreen(); }, n === now ? 'on' : ''); b.setAttribute('aria-pressed', String(n === now)); chips.append(b); }
    sl.append(knob(now, 0, 1, .01, d.twist?.at || 0, pc100, v => { twistTo(d, v); droneRefresh(i); }, () => changed(i), 'tw-big'));
    map.forEach(([k, a], n) => { const r = el('div', 'tw-row'), x = button('✕', () => { rewire(d, t => { t.map.splice(n, 1); t.name = 'My own'; }); droneRefresh(i); changed(i); renderScreen(); }, 'ly-x'); x.setAttribute('aria-label', 'Leave ' + QUICK[k][0] + ' alone'); r.append(knob(QUICK[k][0], -1, 1, .05, a, v => Math.abs(v) < .03 ? 'nothing' : (v > 0 ? 'up ' : 'down ') + pc100(Math.abs(v)), v => { rewire(d, t => { t.map[n][1] = v; t.name = 'My own'; }); droneRefresh(i); }, () => changed(i)), x); rows.append(r); });
    const add = el('select'); add.setAttribute('aria-label', 'Add something Twist changes'); add.add(new Option('＋ Twist this too…', '')); for (const k of twistable) if (!map.some(x => x[0] === k)) add.add(new Option(QUICK[k][0], k)); add.onchange = () => { const k = add.value; if (!k) return; rewire(d, t => { t.map.push([k, .5]); t.name = 'My own'; }); if (k === 'oscDepth' && d.osc.type === 'none') d.osc.type = 'filter'; droneRefresh(i); changed(i); renderScreen(); }; const own = el('details', 'tw-own'), sum = el('summary', '', 'What “' + now + '” changes'); own.open = !!ui.tune; own.ontoggle = () => { ui.tune = own.open; }; rows.append(add); own.append(sum, rows); box.append(sl, chips, own); return box;
  }
  const finder = i => button('✨ Find drones that fit my song', () => api.suggest?.(i), 'so-suggest build-find');
  // Every setting of a drone or the arp. It is the same editor wherever it stands, so nothing is written twice.
  const labAll = () => false;
  /* ---------- clearing: every part has its own button, and every one can be taken back ---------- */
  const redrawAll = () => { save(); showFlip(); renderRow(); drawKeys(); renderLab(); renderScreen(); api.drawArp?.(); api.drawSong?.(); api.redrawSynth?.(); };
  function clearArp(w = 1) { if (w === 2) { const s = clone(keyArp.second); leaveArp(2); delete keyArp.mute; setSecond({ ...clone(ARP_BLANK) }); arpOwn2?.mute(); api.drawArp?.(); nudge('Arp 2 is empty.', [['↶ Undo', () => { setSecond(s); api.drawArp?.(); }]], 12000); return; } leaveArp(1); const old = clone(keyArp), name = keyArp.name || 'your arp', on = keyArp.on && !!secondOn(); arpCut(); keyArp.latch = false; Object.assign(keyArp, clone(ARP_BLANK), { on }); delete keyArp.mute; if (keyArp.second) keyArp.second.mute = false; if (arpOwn) arpOwn.gain.value = 1; if (arpOwn2) arpOwn2.mute(); forget(); showLatched(); redrawAll(); nudge('Cleared “' + name + '”. Saved arps stay saved.', [['↶ Undo', () => { Object.assign(keyArp, old, { latch: false }); if (arpOwn) arpOwn.gain.value = keyArp.level; forget(); redrawAll(); }]], 12000); }
  function clearDrones() { const old = clone(drones), n = made().length; if (!n) return; const was = clone(splitState()); live.forEach((_, i) => droneOff(i, true)); drones = SEATS.map(() => null); if (split.on) setSplit(false); redrawAll(); nudge('Cleared ' + (n > 1 ? 'all ' + n + ' drones' : 'your drone') + '. Saved drones stay saved.', [['↶ Undo', () => { drones = old.map(x => fullDrone(x)); Object.assign(split, was, { hold: false }); redrawAll(); }]], 12000); }
  const EXTRAS = {
    chords: { name: '♯ Chords', say: () => { const n = chords.filter(Boolean).length; return n ? chords.filter(Boolean).map(c => c.name).join(' · ') : 'None. Turns the pads into chords.'; }, any: () => chords.some(Boolean), clear() { const old = clone(chords); chordDeactivate(); chords = [null, null, null, null]; ui.chord = 0; return () => { chords = old; }; } },
    beats: { name: '▦ Beat and metronome', say: () => beats.name + (beatRun.beat ? ' · playing' : ''), any: () => sig(beats) !== sig(plainBeat()) || beatRun.beat || beatRun.click, clear() { const old = clone(beats); beatRun.beat = beatRun.click = false; beats = plainBeat(); fitPattern(); return () => { beats = old; }; } },
    scenes: { name: '🎬 Verse and chorus scenes', say: () => scenes.length ? scenes.map(x => x.name).join(' · ') : 'None. Switches your whole sound on the bar.', any: () => scenes.length > 0, clear() { const old = clone(scenes); scenes = []; sceneNow = -1; waiting = null; saveScenes(); return () => { scenes = cleanScenes(old); saveScenes(); }; } },
    moves: { name: '〜 Moves', say: () => { const n = moves().lanes.filter(l => l.pts.length).length; return n ? n + ' drawn on this song' : 'None. Draws a knob rising or falling through the song.'; }, any: () => moves().lanes.some(l => l.pts.length), clear() { const old = clone(moves()), put = m => { movesNow = mvSong = m; mv.undo = []; mv.sel = -1; takes?.()?.setMoves(m); takes?.()?.saveMoves(); }; put({ off: false, lanes: [] }); return () => put(old); } }
  };
  const plainBeat = () => Object.assign(clone(BEAT_PRESETS.Rock), { name: 'Rock', swing: 0, level: .75, click: .6 }); let songMore = '';
  function clearExtra(keys) { const on = keys.filter(k => EXTRAS[k].any()); if (!on.length) { api.status?.('Nothing to clear.'); return; } const back = on.map(k => EXTRAS[k].clear()); redrawAll(); nudge('Cleared ' + on.map(k => EXTRAS[k].name.replace(/^\S+ /, '').toLowerCase()).join(', ') + '.', [['↶ Undo', () => { back.forEach(f => f()); redrawAll(); }]], 12000); }
  // What used to be in Lab, at the bottom of Build → Song: closed until you want it.
  function songExtras() {
    const box = el('section', 'song-more'); box.append(el('h3', '', 'Extras for this song'));
    for (const [k, x] of Object.entries(EXTRAS)) { const d = el('details', 'arp-more'), sum = el('summary'); sum.append(el('b', '', x.name), el('small', '', x.say())); d.append(sum); d.open = songMore === k; if (d.open) { const c = button('🧹 Clear ' + x.name.replace(/^\S+ /, '').toLowerCase(), () => clearExtra([k]), 'clear-one'); c.disabled = !x.any(); d.append(c, deep(k)); } d.ontoggle = () => { if (!d.isConnected) return; if (d.open && songMore !== k) { songMore = k; api.drawSong?.(); renderLab(); } else if (!d.open && songMore === k) songMore = ''; }; box.append(d); }
    const all = button('🧹 Clear all four', () => clearExtra(Object.keys(EXTRAS)), 'clear-one'); all.disabled = !Object.values(EXTRAS).some(x => x.any()); box.append(all); return box;
  }
  function deep(kind) { const d = el('div', 'deep ' + kind); if (labAll()) d.append(button('Every setting, in Lab ›', () => { if (kind === 'drones') ui.drone = ui.sound; openLab(kind); })); else { if (labStale) labNow(); for (const x of labBox.querySelectorAll('details.px-fold[data-px]')) x.open = x.dataset.px === kind; d.append(labBox); setTimeout(() => { const x = labBox.querySelector('details[data-px="' + kind + '"]'); if (x && d.isConnected) x.open = true; }, 0); } return d; }
  function allTab(i) { const box = el('div', 'so-pane'), line = el('div', 'px-line'); line.append(button('📊 Load and space', () => api.loadPanel?.())); box.append(line, deep('drones')); return box; }
  // The arp's page in Build.
  async function arpHold() { if (keyArpHeld.size) { keepKeys(); keyArp.latch = false; arpFingers.clear(); for (const id of [...keyArpHeld.keys()]) keyArpUp(id, true); showLatched(); save(); } else { if (arpEmpty()) return; await sound(); if (!keyArp.on) setKeyArp(true); keyArp.latch = true; holdAgain(); showLatched(); save(); } renderRow(); api.drawArp?.(); }
  let arpMore = '', arpWho = 1; const arpTarget = () => currentView() === 'arp' && arpWho === 2 && secondOn() ? 2 : 1;
  // Everything on the desk, to put back after a look through 📁 Sounds.
  function deskNow() { const synth = api.getPatch(), arp = clone(arpData()), on = keyArp.on, dr = clone(drones), sp = split.on, w = arpTarget(), i = currentView() === 'drones' ? ui.sound : split.sel; return { names: { synth: synth.name, arp: (w === 2 ? arp.second?.name : arp.name) || '', drone: dr[i]?.name || '' }, back() { const same = (a, b) => JSON.stringify(a) === JSON.stringify(b); if (!same(synth, api.getPatch())) api.setPatch(synth); if (!same(arp, arpData())) wearArpData(arp); if (keyArp.on !== on) setKeyArp(on); if (!same(dr, drones)) wearDrones(dr); if (split.on !== sp) setSplit(sp); api.drawArp?.(); } }; }
  // Every knob of the sound an arp plays. The first turn gives the arp a copy of its own, so your synth and your saved sounds stay as they are.
  function arpVoice(w) {
    const a = () => arpAt(w), id = () => w === 2 && a().voice === 'copy' ? 'copy2' : a().voice, get = () => { const p = clone(patchOf(id()) || api.getPatch()); return p; }, box = el('div', 'arp-voice'); let timer = 0, next = null;
    const put = () => { clearTimeout(timer); timer = 0; if (!next || !a()) return; const x = a(); x.voice = 'copy'; x.copy = next; delete x.copy.lent; next = null; forget(); if (w === 1) ui.touched.add('arp'); void sound(); save(); };
    box.append(el('p', 'px-hint', a().voice === 'copy' ? 'This sound belongs to arp ' + w + '. Your synth doesn’t change.' : 'Turn a knob and arp ' + w + ' gets its own copy of this sound. Your synth doesn’t change.'), synthKnobs({ id: 'arp' + w, tell: 'The sound itself. Brightness, Resonance and the fades above are added on top of these.', names: { cutoff: 'Sound’s brightness', resonance: 'Sound’s resonance', attack: 'Sound’s fade in', release: 'Sound’s fade out' }, get: () => next || get(), put: p => { next = p; if (!timer) timer = setTimeout(put, 45); }, done: () => { put(); renderLab(); renderRow(); api.drawArp?.(); } })); return box;
  }
  // Both arps have the same page. The tabs at the top say which one it is about.
  // Which arps you hear: 1, 2 or 'both'. Until both have a sound, it is simply the one on the page.
  const closeBox = () => { clearTimeout(nudgeTimer); nudgeBox?.remove(); nudgeBox = null; };
  function arpMode() { const s = secondOn(); return !keyArp.voice || !s || keyArp.mute && s.mute ? arpWho : keyArp.mute ? 2 : s.mute ? 1 : 'both'; }
  function pickArps(m) {
    if (m !== 'both') arpWho = m; if (m === 2 && !secondSeat()) setSecond(clone(ARP_BLANK)); const s = secondOn(); if (!s) delete keyArp.mute;
    if (keyArp.voice && s) { if (!!keyArp.mute !== (m === 2)) muteArp(1, m === 2); if (!!s.mute !== (m === 1)) muteArp(2, m === 1); api.status?.(m === 'both' ? 'Both arps play.' : 'Only arp ' + m + ' plays. The other one keeps its settings.'); }
    barAt(arpWho === 2 && s ? 'arp2' : 'arp'); api.drawArp?.();
  }
  // Make it a drone: the arp that is lit, or with both lit, a drone from each.
  function carryPicked(then, at = null) {
    if (at != null || arpMode() !== 'both') { carryDrone(then, at); return; } const free = [0, 1, 2].filter(i => !drones[i]), one = w => () => { arpWho = w; carryDrone(then); };
    if (free.length < 2) { nudge('There isn’t room for two more drones. Which arp?', [['Arp 1', one(1)], ['Arp 2', one(2)]]); return; }
    const was = arpWho, [i, j] = free; arpWho = 1; carryDrone(() => {}, i); arpWho = 2; carryDrone(() => {}, j); arpWho = was; if (!drones[i] || !drones[j]) { then(); return; } ui.sound = i; then();
    setTimeout(() => nudge('Arp 1 is drone ' + (i + 1) + ', arp 2 is drone ' + (j + 1) + '.', [['↶ Undo', () => { clearSlot(j); clearSlot(i); closeBox(); api.palette?.draw?.(); }]], 12000), 20);
  }
  function arpPage(find, next) {
    const two = !!secondSeat(); if (!two && arpWho === 2) arpWho = 1; const full2 = !!secondOn(), mode = arpMode(); if (mode !== 'both') arpWho = mode; const w = arpWho, A = arpAt(w), page = el('div', 'arp-page'), body = el('div', 'arp-body'), who = el('div', 'arp-who'), head = el('div', 'ds-head'), on = button(keyArpHeld.size ? '■' : '▶', () => void arpHold(), 'ds-on' + (keyArpHeld.size ? ' on' : '')), keep = button('💾', () => w === 2 ? saveArpBox(2) : api.quickSaveArp?.(), 'so-save'), sl = el('div', 'sy-sliders'), pk = el('div', 'sy-picks'), end = () => { renderLab(); renderRow(); };
    // One row decides it: arp 1 alone, arp 2 alone, or both. What is lit is what you hear. With both on, a second row says which one the page changes.
    for (const [m, t] of [[1, 'Arp 1'], [2, full2 ? 'Arp 2' : '＋ Arp 2'], ['both', 'Both']]) { const b = button(t, () => pickArps(m), m === mode ? 'on' : ''); b.setAttribute('aria-pressed', String(m === mode)); if (m === 'both') b.disabled = !(keyArp.voice && full2); who.append(b); } who.setAttribute('role', 'group'); who.setAttribute('aria-label', 'Which arps play');
    const which = el('div', 'arp-which'); if (mode === 'both') { which.setAttribute('role', 'group'); which.setAttribute('aria-label', 'Which arp this page changes'); which.append(el('span', '', 'Change')); for (const n of [1, 2]) { const b = button('Arp ' + n, () => { arpWho = n; barAt(n === 2 ? 'arp2' : 'arp'); api.drawArp?.(); }, n === w ? 'on' : ''); b.append(el('small', '', arpTitle(n))); b.setAttribute('aria-pressed', String(n === w)); which.append(b); } }
    on.setAttribute('aria-label', keyArpHeld.size ? 'Stop the arp' : 'Play the arp'); keep.setAttribute('aria-label', 'Save this arp'); const menu = arpMenu(w === 2, w === 1); if (menu.options[0]?.textContent === 'Arp') menu.options[0].textContent = 'Pick an arp'; head.append(on, menu); if (A.voice) { const x = button('✕', () => clearArp(w), 'take-out'); x.setAttribute('aria-label', two ? 'Take arp ' + w + ' out' : 'Take this arp out'); head.append(x); } find.classList.add('arp-find');
    const vol = knob('Volume', 0, 122, .5, 100 * Math.sqrt(A.level ?? 1), v => Math.round(v) + '%', v => arpSet(w, 'level', (v / 100) ** 2), end); vol.querySelector('input').dataset.home = 100; if (secondOn()) { vol.querySelector('b').textContent = 'Arp ' + w + ' volume'; const both = mode === 'both' && knob('Both arps', 0, 122, .5, 100 * Math.sqrt(bothLevel()), v => Math.round(v) + '%', v => setBoth((v / 100) ** 2), () => { end(); api.drawArp?.(); }); if (both) { both.classList.add('both-arps'); sl.append(both); } } sl.append(vol); for (const k of ['heat', 'gate', 'bright', 'res', 'attack', 'fade', 'release', 'swing', 'echo', 'verb']) { const [n, c] = ARPQ[k], get = c.get || (x => x[k]); sl.append(knob(n, c.lo, c.hi, c.step || .01, +get(A), c.fmt || (c.lo < 0 ? v => (v > .005 ? '+' : '') + pc100(v) : pc100), v => arpSet(w, k, v), end)); }
    for (const k of ['div', 'pattern', 'chord', 'oct']) { const [n, c] = ARPQ[k], get = c.get || (x => x[k]), o = el('select'), l = typeof c.options === 'function' ? c.options() : c.options; o.setAttribute('aria-label', n); for (const [v, t] of l) o.add(new Option(n + ': ' + t, v, false, String(v) === String(get(A)))); if (!l.some(([v]) => String(v) === String(get(A)))) o.prepend(new Option(n + ': its own', '', true, true)); o.onchange = () => { arpSet(w, k, o.value); end(); }; pk.append(o); }
    const move = d => { if (w === 1) { arpOct(d); renderRow(); } else oct2.move(d); api.drawArp?.(); }, oct = el('div', 'arp-oct'), at = w === 2 ? oct2.at() : A.octave || 0, step = (d, t) => { const b = button(t, () => move(d)); b.disabled = w === 2 ? !oct2.can(d) : at + d > 3 || at + d < arpLeast(); return b; }; const mid = button(at > 0 ? '+' + at : at < 0 ? '−' + -at : '0', () => w === 2 ? (oct2.move(null), api.drawArp?.()) : move(-at), at ? 'moved' : ''); mid.setAttribute('aria-label', 'Arp octave ' + at + '. Tap for normal'); oct.append(el('span', '', w === 2 && octs.together ? 'Octave from arp 1' : 'Octave'), step(-1, '−8'), mid, step(1, '+8'));
    const part = (k, t, make) => { const d = el('details', 'arp-more'); d.append(el('summary', '', t)); d.open = arpMore === k; if (d.open) d.append(make()); d.ontoggle = () => { if (!d.isConnected) return; if (d.open && arpMore !== k) { arpMore = k; api.drawArp?.(); if (k === 'all') renderLab(); } else if (!d.open && arpMore === k) arpMore = ''; }; return d; };
    const draw = patternButtons({ arp: w }, (ARP_PATTERNS.find(p => p[0] === A.pattern)?.[1] || 'this one').replace('✎ ', '')), plays = w === 1 ? api.arpSound() : soundChoice('Plays', A.voice, false, v => { if (A.voice === 'copy' && A.copy && !A.copy.lent) remember('synth', { ...A.copy, voiceOrigin: 'saved' }); arpSet(2, 'voice', v); end(); api.drawArp?.(); });
    if (A.voice === 'copy') { const m = plays.querySelector('select'), n = A.copy?.name || 'My synth'; m.dataset.from = n; const o = m.querySelector('option[value=copy]'); if (o) o.textContent = n + ' · arp ' + w + '’s own'; }
    const duo = el('div', 'arp-two'); if (w === 2) duo.append(choice('Match arp 1', MATCHES, (A.match || []).join(), setMatch));
    const seek = w === 1 ? find : button('✨ Find an arp that goes with arp 1', () => void findSecond().catch(e => api.status?.(e.message)), 'build-find arp-find');
    if (api.shelf) head.append(api.shelf('arp'));
    if (!A.voice) {   // empty: the ways to put something in it, and nothing else
      on.disabled = true; const mine = button('Use my synth’s sound', () => mySynth(w), 'arp-mine'); mine.append(el('small', '', api.getPatch().name));
      const drawOne = button('＋ Make a pattern', () => { mySynth(w); void openPattern({ arp: w }, true); }, 'arp-mine'); drawOne.append(el('small', '', 'Draw it yourself. It plays ' + api.getPatch().name + '.'));
      body.append(who, el('p', 'arp-blank', (two ? 'Arp ' + w : 'Your arp') + ' is empty. It stays silent until you pick something.'), head, drawOne, mine, seek, plays); page.append(body, next); return page;
    }
    body.append(who, ...(mode === 'both' ? [which] : []), head, draw, plays, pk, oct, sl, part('voice', '🎛 Its sound · every knob', () => arpVoice(w)), part('all', '⚙ Every arp setting', () => deep('arp')), seek, ...(w === 2 ? [duo] : [])); page.append(body, next); return page;
  }
  // Turns arp 1 or 2 off and on while you play. The other one and the keys you hold carry on.
  function muteArp(w, off) {
    if (w === 2) { muteSecond(off); api.drawLive?.(); return; } if (off) keyArp.mute = true; else delete keyArp.mute;
    if (off) { if (blend > 0) lastArp?.ring?.(Math.max(.3, blend)); else { lastArp?.ring?.(.05); arpOwn?.mute?.(); } rolls1.length = 0; } save(); renderRow(); api.drawArp?.(); api.drawLive?.(); api.status?.(off ? 'Arp 1 is off. Its settings stay.' : 'Arp 1 is on.');
  }
  function muteSecond(off) { const s = secondOn(); if (!s) return; s.mute = !!off; if (off) { if (blend > 0 && last2?.end > now()) last2.ring(Math.max(.3, blend)); else if (!(blend > 0)) arpOwn2?.mute(); last2 = null; } next2 = -1; save(); renderRow(); api.drawArp?.(); api.status?.(off ? 'Arp 2 is off. Its settings stay.' : 'Arp 2 is on.'); }
  // The pattern, square by square. Yours changes as you draw; a ready-made one becomes a copy the moment you touch it.
  /* ---------- the pattern maker, for whatever you are working on ---------- */
  let maker = null; const makerStep = (who, i, wait) => { const m = maker; if (m?.who === who) setTimeout(() => { if (maker === m) m.ui.light(i); }, Math.max(0, wait * 1000)); };
  // t: { arp: 1 or 2 }, { drone: 0–3 } for the arp in it, or { beat: 0–3 } for its pulse. fresh: an empty one, or else the one it plays now.
  async function openPattern(t, fresh = false) {
    const i = t.drone ?? t.beat, w = t.arp, d = i != null ? drones[i] : null, isBeat = t.beat != null; if (i != null ? !d : !arpAt(w)) return; if (d) api.newStep?.();
    const A = () => isBeat ? drones[i].pulse : d ? drones[i].arp : arpAt(w), before = clone(A()), lock0 = d?.barLock, names = isBeat ? beatsMine : patterns, playing = () => d ? !!live[i] : keyArpHeld.size > 0, ran = playing(), quiet = w === 2 && secondOn().mute, held0 = keyArp.latch; let started = false;
    const refresh = () => { if (d) { ui.touched.add(i); droneRefresh(i, .05); } save(); }, saved = isBeat && !fresh ? beatsMine.find(b => b.id === beatOf(before)) : null, mine = !fresh && !isBeat ? patterns.find(p => p.id === A().pattern) : null, old = mine && clone(mine), oldList = mine ? patterns.indexOf(mine) : -1;
    const base = fresh ? null : isBeat ? stepsOfBeat(before) : patternOf(A().pattern) || plainPattern(A().pattern), p = mine || (isBeat ? { name: saved?.name || copyName('My beat', names.map(x => x.name)), n: base?.n || 8, s: Array.from({ length: MAX_STEPS }, (_, k) => ({ r: base?.s[k]?.r.length ? [0] : [], o: 0, a: 0, t: 0 })) } : base ? copyPattern(base, copyName('My ' + base.name.toLowerCase().replace(/^my /, ''), names.map(x => x.name))) : { ...newPattern(copyName('My pattern', names.map(x => x.name))), s: Array.from({ length: MAX_STEPS }, () => ({ r: [], o: 0, a: 0, t: 0 })) });
    // It goes on right away, so you hear what you draw. Cancel puts everything back.
    const wear = () => { if (old && patBody(old) !== patBody(p)) shelve(old); if (isBeat) { const q = A(); q.on = true; q.euclid = false; q.trig = 'clock'; q.hits = p.s.slice(0, p.n).map(x => +!!x.r.length); q.hitsName = p.name; } else { if (!patterns.includes(p)) patterns.push(p); savePatterns(); if (d) { A().on = true; A().pattern = p.id; delete A().preset; } else if (arpAt(w).pattern !== p.id) arpSet(w, 'pattern', p.id); } refresh(); };
    if (quiet) muteSecond(false); wear(); const redraw = () => { renderRow(); renderLab(); if (d) changed(i); renderScreen(); api.drawArp?.(); api.drawLive?.(true); };
    const play = async on => { if (on === playing()) return; if (d) { if (on) await droneOn(i, null, true); else droneOff(i); } else await arpHold(); };
    const ui2 = openMaker({ what: isBeat ? 'Beat · drone ' + (i + 1) : d ? 'Arp in drone ' + (i + 1) : 'Arp ' + w, beat: isBeat, p, starts: isBeat ? beatList() : ARP_PATTERNS.filter(x => x[0] !== p.id && x[0] !== 'random'), start: id => isBeat ? stepsOfBeat(beatFrom(id)) : patternOf(id) || plainPattern(id),
      changed: wear, rollNow: !fresh && !isBeat && !base, speeds: DIVS_PICK.map(([v, n]) => [+v, n]), speed: () => A().div, setSpeed: v => { if (d) { A().div = v; if (!isBeat) delete A().preset; refresh(); } else arpSet(w, 'div', v); }, playing, toggle: () => play(!playing()), feel: isBeat ? [] : [['Note length', .1, 1, () => A().gate ?? .55, v => { if (d) { A().gate = v; refresh(); } else arpSet(w, 'gate', v); }], ...(d ? [] : [['Swing', 0, .6, () => A().swing || 0, v => arpSet(w, 'swing', v)]])], stepMs: () => 60000 / bpm() * A().div, barSteps: () => Math.max(1, Math.round(barLen() / (60 / bpm() * A().div))), through: () => (isBeat || d ? drones[i].barLock : arpAt(w).barLock) === false, setThrough: v => { if (d) { drones[i].barLock = !v; refresh(); } else { arpAt(w).barLock = !v; forget(); save(); } },
      remove: saved ? () => { maker = null; beatsMine.splice(beatsMine.indexOf(saved), 1); saveBeats(); wearBeat(drones[i], 'all'); refresh(); if (started && playing()) void play(false); redraw(); nudge('“' + saved.name + '” is deleted.', [['↶ Bring it back', () => { beatsMine.push(saved); saveBeats(); if (drones[i]) { wearBeat(drones[i], saved.id); droneRefresh(i, .05); save(); } redraw(); }]], 9000); } : mine ? () => { maker = null; shelve(mine); patterns.splice(patterns.indexOf(mine), 1); savePatterns(); if (d) { A().pattern = 'up'; refresh(); } else arpSet(w, 'pattern', 'up'); if (started && playing()) void play(false); redraw(); nudge('“' + mine.name + '” is deleted.', [['↶ Bring it back', () => { patterns.push(mine); savePatterns(); if (d && drones[i]) { drones[i].arp.pattern = mine.id; droneRefresh(i, .05); } else if (arpAt(w)) arpSet(w, 'pattern', mine.id); redraw(); }]], 9000); } : null,
      done: kept => {
        maker = null; const blank = !p.s.slice(0, p.n).some(x => x.r.length); if (kept && blank && !mine) { kept = false; api.status?.('That one was empty, so your old pattern is back.'); }
        if (kept) { if (!isBeat) rolled.delete(p.id); if (old && patBody(old) !== patBody(p)) { const was = p.id; p.id = newPattern().id; for (const u of patUsers()) if (u.pattern === was) u.pattern = p.id; savePatterns(); if (d) refresh(); else { forget(); save(); } } if (saved) { const was = saved.hits.join(); drones.forEach((o, k) => { if (o && k !== i && o.pulse.hits?.join() === was) { o.pulse.hits = clone(A().hits); o.pulse.hitsName = p.name; droneRefresh(k, .05); } }); Object.assign(saved, { name: p.name, hits: clone(A().hits) }); saveBeats(); save(); } else if (isBeat) { const b = { id: 'b:' + Math.random().toString(36).slice(2, 9), name: p.name, hits: clone(A().hits) }; if (!beatsMine.some(x => x.hits.join() === b.hits.join())) { beatsMine.push(b); saveBeats(); } } api.status?.('“' + p.name + '” is on. It’s in every pattern menu now.'); }
        else { if (!isBeat) { if (mine) patterns[oldList] = old; else patterns.splice(patterns.indexOf(p), 1); savePatterns(); } if (d) { drones[i][isBeat ? 'pulse' : 'arp'] = before; drones[i].barLock = lock0; refresh(); } else { arpAt(w).barLock = before.barLock; arpSet(w, 'pattern', before.pattern); for (const k of ['div', 'gate', 'swing']) if (arpAt(w)[k] !== before[k] && before[k] != null) arpSet(w, k, before[k]); if (quiet) muteSecond(true); } }
        if (started && !ran) { if (playing()) void play(false); if (w && keyArp.latch !== held0) { keyArp.latch = held0; showLatched(); save(); } } redraw();
      } });
    maker = { who: isBeat ? 'p' + i : d ? 'a' + i : String(w), ui: ui2 }; if (!ran) { started = true; await play(true); }
  }
  // Beats you drew for a drone: a list of hits.
  const beatNamed = id => { const p = patterns.find(x => x.id === id); return beatsMine.find(x => x.id === id) || p && { id, name: p.name, hits: hitsOf(p) }; };
  const beatFrom = id => { const b = BEATS[id], m = beatNamed(id); return m ? { hits: m.hits } : b ? { euclid: !!b[1], k: b[1], n: b[2] || 4, rot: b[3] } : {}; };
  function stepsOfBeat(q) { const n = q.hits?.length || (q.euclid ? q.n : 4), base = { gate: .5, attack: 0, decay: 0, depth: 1, over: 1, mode: 'loop', ramp: 'none', chance: 1, k: 5, n, rot: 0, euclid: q.euclid, hits: q.hits, ...(q.euclid ? { k: q.k, rot: q.rot } : {}) }; return { n, s: Array.from({ length: MAX_STEPS }, (_, k) => ({ r: k < n && pulseAt(base, k, k).plays ? [0] : [], o: 0, a: 0, t: 0 })) }; }
  function wearBeat(d, id) { const m = beatNamed(id), q = d.pulse; q.on = true; delete q.hits; delete q.hitsName; if (m) { q.euclid = false; q.hits = clone(m.hits); q.hitsName = m.name; return; } const b = BEATS[id]; if (!b) return; q.euclid = !!b[1]; if (b[1]) Object.assign(q, { k: b[1], n: b[2], rot: b[3] }); }
  const NEWP = [['+new', '＋ Make a new one'], ['+edit', '✎ Change this one']], beatList = () => [...[...beatsMine].reverse().map(b => [b.id, '✎ ' + b.name]), ...[...patterns].reverse().filter(p => hitsOf(p).some(Boolean)).map(p => [p.id, '✎ ' + p.name]), ...Object.entries(BEATS).map(([k, b]) => [k, b[0]])];
  const patternButtons = (t, name) => { const r = el('div', 'clear-row good'); r.append(button('＋ Make a pattern', () => void openPattern(t, true)), button('✎ Change “' + name + '”', () => void openPattern(t))); return r; };
  // A pattern menu that can also make one.
  const making = (tile, t) => { const menu = tile.menu; return { ...tile, menu: () => { const m = menu(), did = m.onchange, g = el('optgroup'); g.label = 'Make your own'; for (const [v, x] of NEWP) g.append(new Option(x, v)); m.prepend(g); m.onchange = e => { const v = m.value; if (v[0] === '+') { setTimeout(() => void openPattern(t(), v === '+new'), 30); return; } did?.call(m, e); }; return m; } }; };
  // Any octave button for the arp, on any page, comes here: the arp moves, the pads show where it is now, and the drones go along.
  const arpLeast = () => Math.max(-3, Math.min(0, Math.ceil((lowest() - 52) / 12)));
  function arpOct(d) { const was = keyArp.octave || 0, to = clamp(was + d, Math.min(was, arpLeast()), 3); if (to === was) { api.status?.(d < 0 ? 'The arp is as low as you can hear it. 🎚 Mix has a setting for that.' : 'The arp is as high as it goes.'); return; } keyArp.octave = to; ui.touched.add('arp'); if (octs.together) dronesAlong(to - was); else if (keyArp.second) keyArp.second.octave = (keyArp.second.octave || 0) - (to - was); save(); api.regrid?.(); showLatched(); renderLab(); api.status?.('Arp ' + (to ? (to > 0 ? '+' : '−') + Math.abs(to) + ' octave' + (Math.abs(to) > 1 ? 's' : '') : 'at its normal octave') + (octs.together && made().length ? ' · drones go along' : '')); }
  // When the arp changes octave, the drones go along. One set to stay put stays. One at its limit waits there, and counts what it missed so it comes back to where it was.
  // Arp 2: counted from arp 1 when they move together, and by itself when they don't.
  const oct2 = { base: () => octs.together ? 0 : keyArp.octave || 0, at: () => (keyArp.second?.octave || 0) + oct2.base(), can: n => { const t = (keyArp.second?.octave || 0) + (keyArp.octave || 0) + n; return n < 0 ? t >= arpLeast() : t <= 3; }, move(n) { const s = keyArp.second; if (!s) return; if (n == null) s.octave = -oct2.base(); else if (oct2.can(n)) s.octave = (s.octave || 0) + n; else { api.status?.('Arp 2 is as ' + (n < 0 ? 'low' : 'high') + ' as it goes.'); return; } save(); renderRow(); } };
  const missed = {}; function dronesAlong(n) {
    if (!n) return; const step = Math.sign(n), all = made(), first = all.find(i => live[i]) ?? all[0], stays = i => { const own = split.follows?.[i]; return own ? own === 'stay' || !!whoOf(i) && whoOf(i) !== 'arp' : split.when === 'stay' || split.when === 'low' && i === first; }, went = new Set(), stuck = new Set();
    for (const i of all) { if (stays(i)) continue; const d = drones[i], was = seat(i); let by = 0; for (let k = 0; k < Math.abs(n); k++) { const owed = missed[i]?.d === d ? missed[i].n : 0, to = by + step; if (owed * step < 0) { missed[i].n += step; continue; } if (step < 0 && raised(was + 12 * to) === raised(was + 12 * by) ? false : d.follow ? d.octave + to >= 1 && d.octave + to <= 5 : was + 12 * to >= 24 && was + 12 * to <= 76) by = to; else { missed[i] = { d, n: owed + step }; stuck.add(i); } }
      if (!by) continue; went.add(i); if (d.follow) d.octave += by; else place(i, was + 12 * by); if (live[i]) void droneOn(i, was + 12 * by, true); }
    if (went.size || stuck.size) { save(); renderRow(); drawKeys(); api.drawMix?.(); const say = x => [...x].map(i => i + 1).join(' and '); api.status?.((went.size ? 'Drone' + (went.size > 1 ? 's ' : ' ') + say(went) + ' moved with the arp.' : '') + (stuck.size ? ' Drone' + (stuck.size > 1 ? 's ' : ' ') + say(stuck) + (stuck.size > 1 ? ' are' : ' is') + ' already as ' + (step > 0 ? 'high' : 'low') + ' as possible.' : '')); }
  }
  /* ---------- the bar on Play and Live: every control of one voice as a tile ---------- */
  let tileLate = 0; const tilesDone = () => { clearTimeout(tileLate); tileLate = setTimeout(() => { save(); renderRow(); renderLab(); api.drawMix?.(); if (currentView() === 'drones') renderScreen(); }, 200); }, optionsMenu = (list, now, pick) => { const m = el('select'); for (const [v, t] of list) m.add(new Option(t, v, false, String(v) === String(now))); if (!list.some(([v]) => String(v) === String(now))) m.prepend(new Option('Its own', '', true, true)); m.onchange = () => { if (m.value !== '') pick(m.value); }; return m; };
  const shortBeat = v => (DIVS.find(x => Math.abs(x[1] - v) < .01) || ['?'])[0].replace(' note', '').replace(' triplet', 'T').replace('dotted ', '') + (Math.abs(v - .75) < .01 ? '.' : ''), menuTile = (key, name, options, now, pick, short) => { const list = () => typeof options === 'function' ? options() : options; return { key, name, text: () => short ? short(now()) : list().find(([v]) => String(v) === String(now()))?.[1] || 'Its own', sig: () => String(now()), menu: () => optionsMenu(list(), now(), pick) }; };
  // The pulse of a drone as a rhythm you can pick by name: hits, steps, and where it starts.
  const BEATS = { all: ['Every one', 0, 0, 0], off: ['Off-beats', 1, 2, 1], tres: ['Three in 8', 3, 8, 0], five: ['Five in 8', 5, 8, 0], lean: ['Three in 4', 3, 4, 0], sparse: ['One in 4', 1, 4, 0], five16: ['Five in 16', 5, 16, 0], seven16: ['Seven in 16', 7, 16, 0], nine16: ['Nine in 16', 9, 16, 0] };
  const beatOf = q => q.hits?.length ? (l => (l.find(b => b.name === q.hitsName) || l[0])?.id || 'own')([...beatsMine, ...patterns.map(p => beatNamed(p.id))].filter(b => b.hits.join() === q.hits.join())) : !q.euclid ? 'all' : Object.keys(BEATS).find(k => BEATS[k][1] === q.k && BEATS[k][2] === q.n && BEATS[k][3] === (q.rot || 0)) || 'own';
  const pc = p => Math.round(p * 100) + '%';
  function followTile(i, short) { const now = () => split.follows?.[i] || ''; return { key: 'follow', name: 'Follows', text: () => short(now()), sig: () => now() + made().join(), menu() { const m = el('select'), n = now(), g = el('optgroup'); g.label = 'What drone ' + (i + 1) + ' follows'; for (const [k, t] of Object.entries(FOLLOWS)) g.append(new Option(t, k, false, k === n)); m.append(g); fillLeads(m, i, n); m.onchange = () => { setFollow(i, m.value); api.drawLive?.(true); }; return m; } }; }
  function droneTiles(i) {
    const D = () => drones[i]; if (!D()) return []; const go = (fn, glide = .05) => { fn(D()); ui.touched.add(i); droneRefresh(i, glide); }, arps = () => D().arp.on && !D().pulse.on;
    const slide = (k, name) => { const c = QUICK[k][1], get = c.get || (d => d[k]), put = c.set || ((d, x) => { d[k] = x; }), curve = /^(swell|release)$/.test(k) ? 2.5 : 1; return { key: k, name: name || QUICK[k][0], home: k === 'level' ? .4 : k === 'intensity' ? .5 : ['cutoff', 'q', 'swell', 'release'].includes(k) ? null : 0, get: () => D() ? ((+get(D()) - c.lo) / (c.hi - c.lo)) ** (1 / curve) : 0, text: p => c.fmt ? c.fmt(+(c.lo + p ** curve * (c.hi - c.lo)).toFixed(2)) : pc(p), start: () => api.newStep?.(), set: p => { if (D()) go(d => put(d, +(c.lo + p ** curve * (c.hi - c.lo)).toFixed(4))); }, done: tilesDone }; };
    const menu = (k, name) => { const c = QUICK[k][1], get = c.get || (d => d[k]), put = c.set || ((d, x) => { d[k] = x; }); return menuTile(k, name || QUICK[k][0], c.options, () => get(D()), v => { api.newStep?.(); go(d => put(d, c.num ? +v : v), .2); tilesDone(); }); };
    const beat = menuTile('beat', 'Beat', [['0', 'Off'], ...DIVS_PICK], () => arps() ? D().arp.div : D().pulse.on ? D().pulse.div : '0', v => { api.newStep?.(); go(d => { const t = arps() ? d.arp : d.pulse; if (v === '0') t.on = false; else { t.on = true; t.div = +v; delete t.preset; } }, .1); tilesDone(); }, v => v === '0' ? 'Off' : shortBeat(v));
    const pattern = making(menuTile('pattern', 'Pattern', () => arps() ? ARP_PATTERNS : beatList(), () => arps() ? D().arp.pattern : D().pulse.on ? beatOf(D().pulse) : 'none', v => { api.newStep?.(); go(d => { if (arps()) { d.arp.pattern = v; delete d.arp.preset; return; } wearBeat(d, v); }, .1); tilesDone(); }, v => v === 'none' ? 'Off' : arps() ? ARP_PATTERNS.find(x => x[0] === v)?.[1] || 'Its own' : BEATS[v]?.[0] || beatNamed(v)?.name || D().pulse.hitsName || 'Its own'), () => arps() ? { drone: i } : { beat: i });
    return [slide('intensity'), beat, pattern, slide('level'), slide('cutoff', 'Bright'), slide('space'), slide('echo'), slide('sub'), slide('grit'), slide('swell'), slide('release'),
      followTile(i, v => v ? followShort(v) : droneLed() && split.lead === i ? 'Leads' : whenShort()),
      { key: 'twist', name: twistName(D()), home: 0, get: () => D()?.twist?.at || 0, text: pc, start: () => api.newStep?.(), set: p => { if (D()) go(d => twistTo(d, p)); }, done: tilesDone }, menuTile('twistis', 'Twist does', Object.keys(TWISTS).map(n => [n, n]), () => twistName(D()), v => { api.newStep?.(); go(d => setTwist(d, v), .1); tilesDone(); }),
      slide('q'), slide('air'), slide('width'), slide('beat', 'Beating'), slide('wander'), slide('gate'), slide('duck', 'Ducks'), slide('glide'), slide('oscDepth', 'Osc. depth'), menu('osc', 'Oscillation'), menu('oscLen', 'Osc. lasts'), menu('wave'), menu('voicing'), menu('unison'), menu('echoDiv'), menu('arp', 'Its arp'), menu('arpset', 'Arp preset'), menu('arpvoice', 'Arp sound'), ...(D().arp.on ? [making(menuTile('arppat', 'Arp pattern', ARP_PATTERNS, () => D().arp.pattern, v => { api.newStep?.(); go(d => { d.arp.pattern = v; delete d.arp.preset; }, .1); tilesDone(); }), () => ({ drone: i })), menuTile('arponly', 'You hear', [['false', 'Arp + note'], ['true', 'Only arp']], () => String(!!D().arp.only), v => { api.newStep?.(); go(d => { d.arp.only = v === 'true'; }, .1); tilesDone(); }), ...[['level', 'Arp volume', 0], ['gate', 'Arp length', .1]].map(([k, name, lo]) => ({ key: 'arp' + k, name, home: null, get: () => ((D()?.arp[k] ?? .5) - lo) / (1 - lo), text: p => pc(lo + p * (1 - lo)), start: () => api.newStep?.(), set: p => { if (D()) go(d => { d.arp[k] = +(lo + p * (1 - lo)).toFixed(3); }); }, done: tilesDone }))] : []), ...(D().layers || []).flatMap((l, n) => [{ key: 'snd' + n, name: 'Synth ' + (n + 1), text: () => String(D()?.layers?.[n]?.ref || '').slice(2), menu: () => soundMenu(l.ref, false, ref => { api.newStep?.(); go(d => { d.layers[n] = layerFrom(ref === 'synth' ? '' : ref, l.up, l); if (live[i]) setLayers(live[i], d, live[i].root); }); tilesDone(); }) }, { key: 'sndv' + n, name: 'Synth ' + (n + 1) + ' vol', home: .7, get: () => D()?.layers?.[n]?.level ?? .7, text: pc, start: () => api.newStep?.(), set: p => { if (D()?.layers?.[n]) go(d => { d.layers[n].level = p; }); }, done: tilesDone }])].map(t => t.name === 'Beating' ? { ...t, key: 'beating' } : t);
  }
  function arpTiles(w) {
    const A = () => arpAt(w); if (!A()) return []; const own = k => ARPQ[k][1].own && k !== 'level';
    const slide = (k, name) => { const c = ARPQ[k][1], get = c.get || (a => a[k]), lo = c.lo, hi = c.hi, vol = k === 'level'; return { key: k, name: name || ARPQ[k][0], home: vol ? Math.sqrt(1 / hi) : lo < 0 ? .5 : k === 'gate' ? null : 0, get: () => !A() ? 0 : vol ? Math.sqrt((A().level ?? 1) / hi) : (+get(A()) - lo) / (hi - lo), text: p => vol ? Math.round(+(p * Math.sqrt(hi) * 100).toFixed(3)) + '%' : c.fmt ? c.fmt(lo + p * (hi - lo)) : lo < 0 ? (p > .505 ? '+' : '') + Math.round((p - .5) * 200) + '%' : pc(lo + p * (hi - lo)), set: p => arpSet(w, k, vol ? p * p * hi : lo + p * (hi - lo)), done: tilesDone }; };
    const menu = (k, name, short) => { const c = ARPQ[k][1], get = c.get || (a => a[k]); return menuTile(k === 'div' ? 'beat' : k, name || ARPQ[k][0], c.options, () => get(A()), v => { arpSet(w, k, v); if (w === 1 && k === 'octave') arpOct(0); tilesDone(); }, short); };
    return [...(secondOn() && document.body.dataset.view !== 'live' ? [menuTile('power', 'Arp ' + w + ' is', [['on', 'On'], ['off', 'Off']], () => A().mute ? 'off' : 'on', v => muteArp(w, v === 'off'))] : []), slide('heat'), menu('div', 'Beat', shortBeat), making(menu('pattern'), () => ({ arp: w })), ...(w === 2 ? [menuTile('match', 'Match arp 1', MATCHES, () => (A().match || []).join(), setMatch, v => ({ '': 'Off', 'pattern,beat,level': 'All', 'pattern,beat': 'Pat + beat', pattern: 'Pattern', beat: 'Rhythm', level: 'Volume' })[v] || 'Some')] : []), slide('level'), ...(secondOn() ? [{ key: 'both', name: 'Both arps', home: null, get: () => Math.sqrt(bothLevel() / 1.5), text: p => Math.round(+(p * Math.sqrt(1.5) * 100).toFixed(3)) + '%', set: p => setBoth(p * p * 1.5), done: tilesDone }] : []), slide('gate', 'Length'), slide('bright', 'Bright'), slide('echo'), slide('verb'),
      { key: 'voice', name: 'Voice', text: () => A().voice === 'synth' ? api.getPatch().name : soundName(A().voice, A()), menu: () => soundMenu(A().voice, false, v => { arpSet(w, 'voice', v); tilesDone(); }, null, A()) }, { key: 'preset', name: 'Preset', text: () => A().name || 'Plain', menu: () => arpMenu(w === 2) },
      slide('swing'), menu('chord', 'One key'), slide('fade'), menu('oct', 'Climbs'), slide('res'), slide('attack'), slide('release'), ...(w === 2 ? [menu('octave')] : [])];
  }
  const synthMenu = () => { const real = document.getElementById('voice'), m = real.cloneNode(true); m.removeAttribute('id'); m.value = real.value; m.onchange = () => { real.value = m.value; real.dispatchEvent(new Event('change', { bubbles: true })); setTimeout(() => api.drawLive?.(true), 0); }; return m; };
  const barAt = v => api.knobBar?.about(v), knobVoice = () => api.knobBar?.voice(), barVoices = () => [...(keyArp.on ? ['arp', ...(secondOn() ? ['arp2'] : []), 'synth'] : ['synth']), ...(split.on || live.some(Boolean) ? made() : [])];
  // What the Mix tray lists under the synth.
  function mixRows() {
    const out = [], arpsOct = (get, put) => ({ at: get, can: d => get() + d <= 3 && (d > 0 || get() + d >= arpLeast()), move: d => { put(clamp(get() + d, -3, 3)); save(); renderLab(); } }); if (keyArp.on || keyArp.name || keyArpHeld.size) out.push({ name: 'Arp', get: () => keyArp.level ?? 1, set: v => { arpSet(1, 'level', v); }, oct: arpsOct(() => keyArp.octave || 0, v => { arpOct(v - (keyArp.octave || 0)); }) });
    if (secondOn()) out.push({ name: 'Both arps', get: bothLevel, set: v => { setBoth(v); addEventListener('pointerup', mixAgain, { once: true }); } });
    if (secondOn()) out.push({ name: '2nd arp', get: () => keyArp.second.level ?? 1, set: v => arpSet(2, 'level', v), oct: { at: () => oct2.at(), can: d => oct2.can(d), move: d => { oct2.move(d); renderLab(); } } });
    const many = made().length; for (const i of made()) { const c = QUICK.level[1], top = c.hi, shown = v => v; const d = drones[i], one = (n, f) => { const was = split.act; split.act = SEATS.map(j => j === i); const r = f(n); split.act = was; return r; }; ui.home ||= {}; const base = ui.home[i + d.name] ??= d.octave; out.push({ name: (i + 1) + ' ' + d.name, top, flat: .4, get: () => shown(+c.get(d)), set: v => { c.set(d, Math.min(top, v)); droneRefresh(i); ui.touched.add(i); clearTimeout(mixLater); mixLater = setTimeout(() => { save(); renderRow(); renderLab(); }, 250); }, oct: { at: () => d.octave - base, can: n => d.octave + n >= 1 && d.octave + n <= 5, move: n => { one(n, octaves); save(); renderRow(); renderLab(); } } }); }
    if (many > 1) out.push({ name: 'All drones', top: 2, get: () => api.droneVolume(), set: v => api.setDroneVolume(v) }); return out;
  }
  let mixLater = 0;
  function strip3(i) {
    const d = drones[i], box = el('section', 'ds-strip so-page c' + (i + 1)); box.dataset.i = i;
    if (!d) { box.classList.add('empty'); const go = el('div', 'ds-start'); box.append(go); go.append(el('p', '', 'No drone in place ' + (i + 1) + ' yet.'), ...(api.shelf && read('phase:drone-presets', []).length ? [api.shelf('drone')] : []), ...[1, 2].filter(w => arpAt(w)?.voice).map(w => { const b = button('Make it from ' + (secondOn() ? 'arp ' + w : 'my arp'), () => { arpWho = w; carryDrone(() => {}, i); }, 'primary from-arp'); b.append(el('small', '', arpTitle(w) + ' · ' + patName(arpAt(w).pattern))); return b; }), ...(api.palette?.picks(i) || []), button('＋ Start with a plain drone', () => { useSound(i, plainDrone()); if (!split.on) setSplit(true); split.hold = true; openSound(i, 'knobs'); void droneOn(i, null, true); }, 'primary'), finder(i), soundPick(i), button('🧱 Build one from my synths', () => { useSound(i, blankBuilt()); openSound(i, 'built'); })); return box; }
    const head = el('div', 'ds-head'), pads = el('div', 'ds-pads'), k = key(), sc = harmonyOf(k.scale), on = button('', () => { if (live[i]) droneOff(i); else { split.hold = true; void droneOn(i, null, true); } }, 'ds-on');
    const oct = n => { const b = button(n > 0 ? '+8' : '−8', () => { const was = split.act; split.act = SEATS.map(j => j === i); octaves(n); split.act = was; save(); renderRow(); renderScreen(); }, 'ds-oct'); b.setAttribute('aria-label', d.name + ' octave ' + (n > 0 ? 'up' : 'down')); return b; };
    const ref = droneRefOf(d), mine = ref && picksOf('drone').includes(ref), star = button(mine ? '★' : '☆', () => { if (!ref) { api.status?.('Save it first, then star it.'); return; } flipStar('drone', ref); renderScreen(); }, 'sy-star' + (mine ? ' on' : '')), keep = button('💾', () => { split.sel = i; api.library?.('drone'); }, 'so-save' + (needsSave('drone', d) ? ' new' : '')); star.setAttribute('aria-label', mine ? 'In your favorites. Tap to take it out' : 'Make this drone a favorite'); keep.setAttribute('aria-label', 'Save this drone'); const folder = button('📁', () => { hearFor = i; api.sounds?.('drone'); }, 'so-folder'); folder.setAttribute('aria-label', 'All sounds');
    const gone = button('✕', () => clearSlot(i), 'take-out'); gone.setAttribute('aria-label', 'Take drone ' + (i + 1) + ' out'); head.append(on, soundPick(i), gone); if (api.shelf) head.append(api.shelf('drone')); const tools = el('div', 'sy-tools'); tools.append(oct(-1), oct(1), el('span', 'px-hint', 'Tap a note to hold it, again to stop'));
    for (let pc = 0; pc < 12; pc++) { const rel = ((pc - k.root) % 12 + 12) % 12, b = button(noteName(padMidi(i, pc)), null, 'ds-pad' + (rel === 0 ? ' root' : '') + (sc.includes(rel) ? ' inkey' : '')); b.dataset.pc = pc; b.setAttribute('aria-label', d.name + ' ' + noteName(padMidi(i, pc)));
      b.onpointerdown = e => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* the touch has ended */ } if (lit(i, pc)) { droneOff(i); return; } touches.set(e.pointerId, pc); padGo(i, pc); };
      // Slide along the pads to glide. Leaving this drone's pads does nothing.
      b.onpointermove = e => { if (!touches.has(e.pointerId)) return; const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('.ds-pad'); if (!hit || hit.parentNode !== pads) return; const to = +hit.dataset.pc; if (to !== touches.get(e.pointerId)) { touches.set(e.pointerId, to); padGo(i, to); } };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = e => { if (!touches.delete(e.pointerId) || !brief()) return; droneOff(i); };
      b.onclick = e => { if (e.detail === 0 && !e.pointerType) { if (lit(i, pc)) droneOff(i); else padGo(i, pc); } }; pads.append(b); }
    const left = el('div', 'so-left'), right = el('div', 'so-right'); const wipes = el('div', 'clear-row'); if (made().length > 1) wipes.append(button('🧹 Clear all ' + made().length, clearDrones)); { const l = button('🔗 ' + (droneLed() ? split.lead === i ? 'This drone leads the others' : 'Goes with drone ' + (split.lead + 1) : split.when === 'fit' ? 'Makes chords with what you play' : 'Link the drones into chords'), openLink, 'link-open'); { const f = el('label', 'arp-check'), t = el('input'); t.type = 'checkbox'; t.checked = followsArp(); t.onchange = () => followArp(t.checked); f.append(t, el('span', '', 'Drones follow my arp')); const rg = el('label', 'arp-check'), rt = el('input'); rt.type = 'checkbox'; rt.checked = octs.range; rt.onchange = () => setOcts('range', rt.checked); rg.append(rt, el('span', '', 'Stay in range (its own octave)')); left.append(wholeDrone(i), f, rg, l, finder(i), wipes); } } { const kb = button(ui.dkeys ? '🎹 Hide keys' : '🎹 Keys', () => { ui.dkeys = !ui.dkeys; write('phase:drone-keys', ui.dkeys); renderScreen(); }, 'keys-b'); kb.setAttribute('aria-expanded', String(!!ui.dkeys)); kb.textContent = '🎹'; kb.setAttribute('aria-label', ui.dkeys ? 'Hide the keys' : 'Show the keys'); on.after(kb); right.classList.toggle('shut', !ui.dkeys); } right.append(tools, pads); box.append(head, left, right); return box;
  }
  function renderScreen() {
    if (!screenHost || currentView() !== 'drones') return; const list = seen(); if (!list.includes(ui.sound)) ui.sound = made()[0] ?? 0; const was = screenHost.querySelector('.so-left')?.scrollTop || 0, tab = 'whole';
    { const top = el('div', 'build-top'); if (api.steps) top.append(api.steps('drones')); top.append(soundSwitch(ui.sound + 1)); screenHost.replaceChildren(top, strip3(ui.sound), ...(api.nextStep ? [api.nextStep('drones')] : [])); if (ui.moreOpen && drones[ui.sound]) renderLab(); } const l = screenHost.querySelector('.so-left'); if (l && screenHost.dataset.at === tab) l.scrollTop = was; screenHost.dataset.at = tab; screenLights();
  }
  function screenLights() {
    for (const b of document.querySelectorAll('.so-tab[data-i]')) b.classList.toggle('live', !!live[+b.dataset.i]); if (!screenHost || currentView() !== 'drones') return; const all = screenHost.querySelector('.ds-all'); if (all) { all.textContent = allOn() ? '■ All' : '▶ All'; all.disabled = !made().length; }
    for (const s of screenHost.querySelectorAll('.ds-strip')) { const i = +s.dataset.i, on = s.querySelector('.ds-on'); s.classList.toggle('live', !!live[i]); if (on) { on.textContent = live[i] ? '■' : '▶'; on.setAttribute('aria-label', (live[i] ? 'Stop ' : 'Start ') + drones[i]?.name); } for (const b of s.querySelectorAll('.ds-pad')) { const x = !!lit(i, +b.dataset.pc); b.classList.toggle('down', x); b.setAttribute('aria-pressed', String(x)); } }
    const t = takes?.()?.trackInfo?.(), song = screenHost.querySelector('.ds-song'), rec = screenHost.querySelector('.ds-rec'); if (song) { const on = !!t?.playing && !t?.recording; song.textContent = on ? '■ Song' : '▶ Song'; song.classList.toggle('on', on); } if (rec) { rec.textContent = t?.recording ? '■ Rec' : '● Rec'; rec.classList.toggle('on', !!t?.recording); }
  }
  window.addEventListener('phase-picks', () => { renderRow(); renderScreen(); }); window.addEventListener('phase-tab', e => { if (e.detail === 'drones') renderScreen(); }); window.addEventListener('phase-key', () => renderScreen()); setInterval(() => { if (currentView() === 'drones' && !document.hidden) screenLights(); }, 300);

  /* ---------- pedal preset slots beside the keys ---------- */
  const slotBox = el('div', 'px-slots'); slotBox.setAttribute('role', 'group'); slotBox.setAttribute('aria-label', 'Pedal preset slots');
  let slotActive = -1, slotBefore = null;
  const chainsOf = p => ({ a: clone(p.layers[0].pedals || []), b: clone(p.layers[1].pedals || []), mix: clone(p.pedals || []), linkedDelay: !!p.linkedDelay });
  const pedalNames = s => [...(s.a || []), ...(s.b || []), ...(s.mix || [])].map(x => x.type).filter((x, i, a) => a.indexOf(x) === i).join(' + ') || 'no pedals';
  function applyChains(s) {
    const p = api.getPatch(); p.layers[0].pedals = clone(s.a); p.layers[1].pedals = clone(s.b); p.pedals = clone(s.mix); p.linkedDelay = !!s.linkedDelay; api.setPatch(p);
  }
  function starterChains(name) {
    const p = api.getPatch(), mix = PEDAL_STARTERS[name].map(([type, over]) => { const fx = makePedal(type); for (const [k, v] of Object.entries(over)) if (k in fx) fx[k] = v; return fx; });
    return { a: clone(p.layers[0].pedals || []), b: clone(p.layers[1].pedals || []), mix, linkedDelay: !!p.linkedDelay, starter: name };
  }
  function useSlot(i) {
    const s = pedalSlots[i]; if (!s) { slotDialog(i); return; }
    if (slotActive === i && slotBefore) { applyChains(slotBefore); slotActive = -1; slotBefore = null; renderSlots(); api.status?.('Pedals back to how they were'); return; }
    if (slotActive < 0) slotBefore = chainsOf(api.getPatch());
    const chainsNow = s.starter ? Object.assign(chainsOf(api.getPatch()), { mix: clone(s.mix) }) : s;
    applyChains(chainsNow); slotActive = i; renderSlots(); api.status?.('Pedals: ' + s.name + ' · tap again to go back');
  }
  function renderSlots() {
    slotBox.replaceChildren(...pedalSlots.map((s, i) => {
      const b = button('', () => useSlot(i), 'px-slot' + (s ? '' : ' empty') + (slotActive === i ? ' on' : ''));
      if (s) { b.append(el('b', '', s.name)); b.title = s.name + ' · ' + pedalNames(s) + ' · tap to apply, tap again to undo, hold to change'; }
      else { const hint = el('small', '', '');hint.append(el('span', 'mt-long', 'tap to fill'), el('span', 'mt-short', '＋'));b.append(el('b', '', 'FX' + (i + 1)), hint); b.title = 'Empty pedal slot ' + (i + 1) + ': tap to fill it with your pedals or a preset'; }
      b.setAttribute('aria-pressed', String(slotActive === i)); longPress(b, () => slotDialog(i)); return b;
    }));
  }
  const dialog = el('dialog', 'px-dialog'); document.body.append(dialog);
  function slotDialog(i) {
    const s = pedalSlots[i]; dialog.replaceChildren();
    const head = el('div', 'dialog-title'); head.append(el('h2', '', 'Pedal slot ' + (i + 1) + (s ? ' · ' + s.name : ' · empty')), button('×', () => dialog.close()));
    const nameIn = el('input'); nameIn.placeholder = 'Name (optional)'; nameIn.maxLength = 24; nameIn.value = s?.name || '';
    const body = el('div', 'px-dialog-body');
    body.append(el('p', '', 'Save the pedals you have on now (all three chains), or fill the slot with a starter preset. Starter presets replace only the After-mix chain.'), nameIn,
      button('Save my current pedals here', () => { const c = chainsOf(api.getPatch()); pedalSlots[i] = Object.assign(c, { name: (nameIn.value.trim() || pedalNames(c)).slice(0, 24) }); save(); renderSlots(); dialog.close(); api.status?.('Saved your pedals in slot ' + (i + 1)); }, 'primary'));
    const starters = el('div', 'px-starters');
    for (const name of Object.keys(PEDAL_STARTERS)) starters.append(button(name, () => { pedalSlots[i] = Object.assign(starterChains(name), { name: (nameIn.value.trim() || name).slice(0, 24) }); save(); renderSlots(); dialog.close(); api.status?.('Slot ' + (i + 1) + ' holds ' + name); }));
    body.append(el('h3', '', 'Starter presets'), starters);
    if (s) body.append(button('Clear this slot', () => { pedalSlots[i] = null; if (slotActive === i) { slotActive = -1; slotBefore = null; } save(); renderSlots(); dialog.close(); }, 'danger'));
    dialog.append(head, body); dialog.showModal();
  }
  slotsHost.after(slotBox); renderSlots();

  /* ---------- Lab dropdowns ---------- */
  function fold(id, title, sub, builder) {
    const d = el('details', 'px-fold'); d.dataset.px = id;
    const s = el('summary'); s.append(el('b', '', title), el('small', '', sub)); d.append(s, builder());
    d.addEventListener('toggle', () => { if (d.open && d.isConnected) labHost.querySelectorAll('details.px-fold').forEach(o => { if (o !== d) o.open = false; }); });
    return d;
  }
  function slotTabs(list, cur, label, onPick) {
    const r = el('div', 'px-tabs slot-tabs');
    list.forEach((x, i) => { const b = button(label + ' ' + (i + 1) + (x ? ' · ' + x.name : ' · empty'), () => onPick(i), cur === i ? 'on' : ''); b.setAttribute('aria-pressed', String(cur === i)); r.append(b); });
    return r;
  }
  /* ---------- building start to finish ---------- */
  const savedArps = () => read('phase:arp-presets', []);
  // The parts of the arp that make its sound, without whether it is on.
  function savableArp() { const { on, latch, level, second, ...rest } = clone(keyArp), own = ownPat(keyArp.pattern); return { ...rest, level, name: rest.name || 'My arp', ...(own ? { drawn: clone(own) } : {}) }; }
  const themeArp = name => { const { about, ...t } = clone(ARP_THEMES[name]); return { ...clone(ARP_BLANK), ...t, shape: { ...NO_SHAPE, ...t.shape }, name }; };
  const arpSig = a => { const { on, latch, level, drawn, copy, second, octave, match, mute, ...rest } = a; return sig({ ...clone(ARP_BLANK), on: false, latch: false, level: 1, ...rest, copy: a.voice === 'copy' && !a.copy?.lent ? a.copy : null, ...(a.voice === 'copy' && a.copy?.lent ? { voice: 'synth' } : {}), shape: { ...NO_SHAPE, ...rest.shape } }); };
  // Has this been changed since it was picked or saved?
  function needsSave(kind, d) {
    if (kind === 'arp') { const a = d || keyArp, me = arpSig(a), whole = arpSig(wholeArp(a)); return me !== arpSig(ARP_BLANK) && !savedArps().some(a => [me, whole].includes(arpSig(a))) && !Object.keys(ARP_THEMES).some(n => arpSig(themeArp(n)) === me); }
    const me = sig(fullDrone(d)); return !read('phase:drone-presets', []).some(x => sig(fullDrone(x)) === me) && !Object.keys(DRONE_PRESETS).some(n => sig(madeFrom(n)) === me) && !Object.keys(DRONE_SETS).some(n => setFrom(n).some(x => sig(x) === me));
  }
  // A small bar that offers one or two actions and leaves by itself.
  let nudgeBox = null, nudgeTimer = 0;
  function nudge(text, actions = [], ms = 0) {
    clearTimeout(nudgeTimer); nudgeBox?.remove(); const b = nudgeBox = el('div', 'px-nudge'), bye = () => { if (nudgeBox === b) nudgeBox = null; b.remove(); }; b.setAttribute('role', 'status'); const said = el('span', '', text); said.onclick = () => b.classList.toggle('whole');
    b.append(said, ...actions.map(([t, f]) => button(t, () => { bye(); f(); }, 'primary')), button('✕', bye, 'px-bye')); b.lastChild.setAttribute('aria-label', 'Close'); document.body.append(b); nudgeTimer = setTimeout(bye, ms || (actions.length ? 14000 : 5000));
  }
  // Leaving Lab with unsaved work: one tap saves all of it.
  function remind() {
    const list = [...ui.touched].filter(k => k === 'arp' ? needsSave('arp') : drones[k] && needsSave('drone', drones[k])); if (!list.length) return;
    nudge((list.map(k => k === 'arp' ? 'Your arp' : '“' + drones[k].name + '”').join(' and ')) + (list.length > 1 ? ' aren’t' : ' isn’t') + ' saved yet.', [['💾 Save', () => {
      for (const k of list) { if (k === 'arp') storeArp(keyArp.name || 'My arp'); else { const all = read('phase:drone-presets', []), d = drones[k], name = copyName(d.name, all.map(x => x.name)); d.name = name.slice(0, 40); d.saved = name; write('phase:drone-presets', [{ ...clone(d), saved: undefined, name, when: Date.now() }, ...all]); } }
      ui.touched.clear(); save(); renderRow(); renderLab(); api.status?.('Saved. They’re under 💾.'); }]]);
  }
  // The arp as you hear it: when it plays your synth, a copy of the synth goes in with it.
  const wholeArp = a => { const x = clone(a); if (x.voice === 'synth') { x.voice = 'copy'; x.copy = api.getPatch(); } if (x.copy) delete x.copy.lent; return x; };
  function quickSaveArp() { atOnce(saveArpNow); }
  function saveArpNow() {
    if (!keyArp.on && !arpRuns() && !keyArp.name && !needsSave('arp')) { api.status?.('Turn the arp on first, then 💾 keeps it.'); return; }
    if (!needsSave('arp') && savedArps().some(a => a.name === keyArp.name)) { api.status?.('“' + keyArp.name + '” is saved already, with no changes since.'); return; }
    const voice = keyArp.voice === 'synth' ? api.getPatch().name : soundName(keyArp.voice), base = (keyArp.name && !savedArps().some(a => a.name === keyArp.name) ? keyArp.name : ARP_PATTERNS.find(p => p[0] === keyArp.pattern)?.[1] || 'Arp').split(' · ')[0], name = saveArp(1, (base === voice ? base : base + ' · ' + voice).slice(0, 40)); if (!name) return;
    if (secondOn()) saveArp(2, (keyArp.second.name + ' · 2nd').slice(0, 40)); nudge('Saved “' + name + '” with its sound' + (secondOn() ? ', and the second arp too.' : '.'), [['✎ Rename', () => { const to = prompt('Name', name)?.trim().slice(0, 40); if (!to || to === name) return; const all = savedArps(), final = copyName(to, all.filter(x => x.name !== name).map(x => x.name)); write('phase:arp-presets', all.map(x => x.name === name ? { ...x, name: final } : x)); keyArp.name = final; save(); renderRow(); api.redrawSynth?.(); }]]);
  }
  function storeArp(wanted) { return atOnce(() => saveArp(1, wanted)); }
  // Keeps an arp with its sound. to: the name of one of yours to replace.
  function saveArp(w, wanted, { sound = true, to = '' } = {}) {
    const a = arpAt(w); if (!a) return ''; if (!a.voice) { api.status?.('Arp ' + w + ' is empty, so there’s nothing to save yet.'); return ''; }
    const all = savedArps(), own = patterns.find(p => p.id === a.pattern), name = to || copyName(wanted, [...all.map(x => x.name), ...Object.keys(ARP_THEMES)]), { on, latch, second, octave, when, ...rest } = sound ? wholeArp(a) : clone(a); if (rest.voice !== 'copy') rest.copy = null;
    const before = to && all.find(x => x.name === to);
    try { localStorage.setItem('phase:arp-presets', JSON.stringify([{ ...rest, name, ...(octave ? { octave } : {}), ...(own ? { drawn: clone(own) } : {}), when: Date.now() }, ...all.filter(x => x.name !== to)])); } catch { api.status?.('This phone has no room to save it.'); return ''; }
    if (before) remember('arp', { ...before, name: (to + ' · before update').slice(0, 60) }); a.name = name; if (w === 1) ui.touched.delete('arp'); save(); renderRow(); renderLab(); api.redrawSynth?.(); return name;
  }
  function saveArpBox(w = aq.who) {
    if (!arpAt(w)) w = 1; const box = el('dialog', 'approve-dialog arp-save'), close = () => { box.close(); box.remove(); }; box.addEventListener('cancel', e => { e.preventDefault(); close(); }); document.body.append(box);
    const draw = () => {
      const a = arpAt(w), mine = savedArps().find(x => x.name === a.name), h = el('h2', 'free-title', secondOn() ? 'Save an arp' : 'Save this arp'), who = el('div', 'aq-who'), f = el('form', 'px-save'), input = el('input'), keep = el('label', 'approve-extras'), tick = el('input'); h.tabIndex = -1; h.autofocus = true;
      if (secondOn()) for (const n of [1, 2]) { const b = button('Arp ' + n, () => { w = n; draw(); }, n === w ? 'on' : ''); b.setAttribute('aria-pressed', String(n === w)); who.append(b); }
      tick.type = 'checkbox'; tick.checked = true; keep.append(tick, el('span', '', ' Keep the sound I have now with it')); const done = name => { if (!name) return; close(); api.status?.('Saved “' + name + '” · ' + whenText(Date.now()) + '. It’s under Your arps in the arp menu.'); };
      input.value = copyName(a.name || 'My arp', [...savedArps().map(x => x.name), ...Object.keys(ARP_THEMES)]); input.maxLength = 40; input.autocomplete = 'off'; input.enterKeyHint = 'done'; input.setAttribute('aria-label', 'Name');
      const go = el('button', mine ? '' : 'tape-yes', mine ? 'Save as new' : '💾 Save'); go.type = 'submit'; f.append(input, go); f.onsubmit = e => { e.preventDefault(); done(atOnce(() => saveArp(w, (input.value.trim() || 'My arp').slice(0, 40), { sound: tick.checked }))); };
      const up = mine ? button('Update “' + mine.name + '”', () => done(atOnce(() => saveArp(w, '', { sound: tick.checked, to: mine.name }))), 'tape-yes arp-up') : null; if (up) up.append(el('small', '', 'last saved ' + stamp(mine)));
      box.replaceChildren(h, ...(secondOn() ? [who] : []), el('p', '', 'Saves its pattern, feel and sound together.'), ...(a.voice === 'synth' ? [keep] : []), ...(up ? [up] : []), f, button('Cancel', close));
    }; draw(); box.showModal();
  }
  // who: what is about to use them. If you have changed a pattern since, the one that was saved comes along under a tag of its own.
  function mergePatterns(list, who = null) {
    const moved = {}, users = []; (function walk(x) { if (!x || typeof x !== 'object') return; if (typeof x.pattern === 'string') users.push(x); for (const [k, v] of Object.entries(x)) if (v && typeof v === 'object' && k !== 'patterns' && k !== 'scenes') walk(v); })(who); let grew = false;
    for (const raw of list || []) {
      const p = cleanPattern(raw); if (!p || !p.id.startsWith('m:')) continue; const have = patterns.find(x => x.id === p.id), needed = !who || users.some(u => u.pattern === p.id); if (have && patBody(have) === patBody(p)) continue;
      if (!needed) { if (!have && !shelf.some(x => x.id === p.id)) { patterns.push(p); grew = true; } else shelve(p); continue; }
      if (have) { const twin = patterns.find(x => patBody(x) === patBody(p)); if (twin) { moved[p.id] = twin.id; continue; } moved[p.id] = p.id = patTag(p); }
      if (patterns.some(x => x.name === p.name)) p.name = copyName(p.name.slice(0, 20), patterns.map(x => x.name)).slice(0, 24); patterns.push(p); grew = true;
    }
    for (const u of users) if (moved[u.pattern]) u.pattern = moved[u.pattern]; if (grew) savePatterns();
  }
  function loadArp(a) {
    const { drawn, when, second: _other, ...rest } = clone(a), on = keyArp.on; if (drawn) mergePatterns([drawn], rest); Object.assign(keyArp, clone(ARP_BLANK), rest, { on, latch: keyArp.latch }); keyArp.shape = { ...NO_SHAPE, ...rest.shape }; if (!knowsPat(keyArp.pattern)) keyArp.pattern = 'up';
    if (arpOwn) arpOwn.gain.value = keyArp.level; filled(); delete keyArp.mute; ui.touched.delete('arp'); forget(); arpNext = -1; save(); if (keyArp.voice !== 'synth') { void sound(); api.warmExtras?.(); } renderRow(); renderLab(); api.status?.('Arp · ' + (keyArp.name || 'plain'));
  }
  // Every arp in one menu: your picks, the ones you saved, the ready-made ones. second: the menu for the second arp.
  const keepSound = () => read('phase:arp-my-synth', false), arpRef = ref => ref[0] === 's' ? savedArps().find(a => a.name === ref.slice(2)) : ARP_THEMES[ref.slice(2)] ? themeArp(ref.slice(2)) : null;
  // The arp a menu entry stands for, the way it comes on.
  const pickedArp = (ref, second) => { const a = arpRef(ref); return a && keepSound() && ref[0] === 'f' && !a.gift ? { ...a, voice: 'synth', copy: null, shape: { ...NO_SHAPE }, ...(second ? {} : { level: 1 }) } : a; };
  /* How you left an arp. Go to another one and back, and your pattern, speed and knobs are still on it. One list each for arp 1 and arp 2. */
  let leftArps = read('phase:left-arp', {}); const saveLeft = () => write('phase:left-arp', leftArps), arpName = a => a.name || 'Your own arp', arpKey = (w, a) => w + (savedArps().some(x => x.name === a.name) ? 's:' : ARP_THEMES[a.name] ? 'f:' : 'n:') + arpName(a);
  const arpAll = a => { const { on, latch, second, match, mute, drawn, when, name, about, ...x } = a; return JSON.stringify(sortKeys({ ...clone(ARP_BLANK), ...x, on: 0, latch: 0, name: 0, second: 0, octave: x.octave || 0, copy: x.voice === 'copy' ? x.copy : null, shape: { ...NO_SHAPE, ...x.shape } })); };
  function leaveArp(w) {   // keep it, if you changed it. Says whether it did
    const a = arpAt(w); if (!a) return false; const k = arpKey(w, a), ref = k.slice(1), me = arpAll(a), same = me === arpAll(ARP_BLANK) || ref[0] !== 'n' && [pickedArp(ref, w === 2), arpRef(ref)].some(x => x && arpAll(x) === me); delete leftArps[k];
    if (!same) { const { on, latch, second, match, mute, ...x } = clone(a), own = ownPat(a.pattern); leftArps[k] = { ...x, name: arpName(a), ...(own ? { drawn: clone(own) } : {}) }; const all = Object.keys(leftArps); if (all.length > 24) delete leftArps[all[0]]; } saveLeft(); return !same;
  }
  const leftArpsOf = w => { const now = arpAt(w), k = now && arpKey(w, now); return Object.keys(leftArps).filter(x => x[0] === String(w) && x !== k).reverse().slice(0, 6); };
  function swapArp(w, key, x, fresh = false) {
    const put = a => w === 2 ? setSecond(a) : loadArp(a), was = arpAt(w), from = was && arpKey(w, was), mine = !fresh && from !== key && leftArps[key], kept = !fresh && leaveArp(w), back = clone(was || null), redo = () => { renderRow(); renderLab(); api.redrawSynth?.(); api.drawArp?.(); };
    // One you saved comes on exactly as you saved it. Later changes are offered, never put on by themselves.
    if (mine && x && key[1] === 's') { const mod = clone(mine); put(clone(x)); nudge('“' + mine.name + '” is on, as you saved it. You had changed it since.', [['↩ Use my changes', () => { put(mod); redo(); }]], 15000); return; }
    put(clone(mine || x)); if (mine) nudge('“' + mine.name + '” is back the way you left it.' + (kept ? ' “' + arpName(back) + '” is kept too.' : ''), x ? [['↺ Start it fresh', () => { delete leftArps[key]; saveLeft(); put(clone(x)); redo(); }]] : []); else if (kept) nudge('“' + arpName(back) + '” is kept the way you had it, at the top of this menu.', [['↶ Go back', () => { put(back); redo(); }]]);
  }
  function pickArpRef(ref, second = false, sure = false) { const w = second ? 2 : 1;
    if (!sure && inBuild()) { const a = arpAt(w), to = ref.startsWith('left:') ? leftArps[ref.slice(5)]?.name : ref.slice(2); if (a?.name && a.name !== to) { void askSwitch({ what: 'Switch arp ' + w + '?', from: a.name, to, save: needsSave('arp', a) ? () => !!saveArp(w, a.name) : null }).then(ok => { if (ok) { pickArpRef(ref, second, true); if (w === 1 && !keyArp.on) setKeyArp(true); } renderRow(); api.redrawSynth?.(); api.drawArp?.(); }); return; } } if (ref.startsWith('left:')) { const k = ref.slice(5); if (leftArps[k]) swapArp(w, k, null); return; } const a = pickedArp(ref, second); if (a) swapArp(w, w + ref, a); }
  // Picking a synth voice while the arp runs a sound of its own: the arp takes the voice you picked.
  /* a speed and a pattern in one pick, at the top of every arp and drone menu */
  const PAIRS = [[.5, 'r:clockwork'], [.25, 'r:clockwork'], [.5, 'up'], [.25, 'r:alberti'], [.25, 'r:gallop'], [.25, 'r:bounce'], [1 / 3, 'updown'], [.25, 'r:holes'], [1 / 6, 'r:falls'], [.5, 'r:skank'], [1, 'updown'], [.125, 'random']].map(([div, pattern]) => ({ div, pattern }));
  const samePair = (a, b) => Math.abs(a.div - b.div) < .001 && a.pattern === b.pattern, ownPairs = () => read('phase:pairs', []).filter(p => patName(p.pattern)), patName = id => ARP_PATTERNS.find(p => p[0] === id)?.[1] || patterns.find(p => p.id === id)?.name || '', divName = d => (DIVS.find(x => Math.abs(x[1] - d) < .001)?.[0] || '').replace(' note', '');
  const pairName = p => divName(p.div) + ' · ' + patName(p.pattern);
  // now: {div, pattern} of what is playing, or null when it is off. The menu puts the list first and ticks the one in use.
  function pairOptions(menu, now, before = null) {
    const mineP = [...patterns].reverse().concat(beatPats().reverse()); if (mineP.length) { const g = el('optgroup'), at = now?.div || .25; g.label = '✎ Your patterns'; for (const p of mineP) g.append(new Option((now?.pattern === p.id ? '✓ ' : '') + '✎ ' + p.name, 'pair:' + at + '|' + p.id)); menu.insertBefore(g, before); }
    const own = ownPairs(), all = [...own, ...PAIRS.filter(p => !own.some(o => samePair(o, p)))], o = el('optgroup'); o.label = 'Speed + pattern'; for (const p of all) o.append(new Option((now && samePair(p, now) ? '✓ ' : '') + pairName(p), 'pair:' + p.div + '|' + p.pattern));
    if (now && patName(now.pattern)) { const kept = own.some(p => samePair(p, now)); if (kept || !PAIRS.some(p => samePair(p, now))) o.append(new Option((kept ? '✕ Drop ' : '＋ Keep ') + pairName(now) + (kept ? ' from this list' : ' in this list'), 'pairkeep')); } menu.insertBefore(o, before);
  }
  function takePair(v, now, use) {
    if (v === 'pairkeep') { const own = ownPairs(), had = own.some(p => samePair(p, now)); write('phase:pairs', had ? own.filter(p => !samePair(p, now)) : [{ div: now.div, pattern: now.pattern }, ...own]); api.status?.(pairName(now) + (had ? ' is off your list.' : ' is at the top of every arp and drone menu.')); renderRow(); api.redrawSynth?.(); return true; }
    if (!v.startsWith('pair:')) return false; const [d, p] = v.slice(5).split('|'), x = { div: +d, pattern: p }; use(x); api.status?.(pairName(x)); return true;
  }
  const dronePair = (i, x) => { const d = drones[i]; Object.assign(d.arp, x, { on: true }); delete d.arp.preset; ui.touched.add(i); droneRefresh(i, .1); save(); renderRow(); renderLab(); renderScreen(); };
  let keepT = 0, keepBy = 0; const keepLater = f => { const t = performance.now(); keepBy ||= t + 6000; clearTimeout(keepT); keepT = setTimeout(() => { keepBy = 0; f(); }, Math.max(0, Math.min(1500, keepBy - t))); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepAll(); }); addEventListener('phase-vault', () => forget());
  // Whatever you are playing that isn't saved anywhere is kept for you, with its sound.
  function keepArp(a) { const own = ownPat(a.pattern), { on, latch, second, match, mute, ...x } = wholeArp(a); remember('arp', { ...x, name: a.name || 'My arp', ...(own ? { drawn: clone(own) } : {}) }); }
  // Ideas you are only trying are left out, so they can't push your own work off the list.
  function keepAll() { if (api.auditioning?.()) return; if (api.edited?.()) remember('synth', { ...api.getPatch(), voiceOrigin: 'saved' }); for (const a of [keyArp, keyArp.second]) if (a && needsSave('arp', a)) keepArp(a); drones.forEach(d => { if (d && needsSave('drone', d)) remember('drone', d); }); }
  function keepPlayed() { keepLater(keepAll); }
  function wearItem(kind, item) {   // put a kept one back on
    if (kind === 'synth') api.setPatch({ ...clone(item), bpm: bpm() }); else if (kind === 'arp') { if (arpTarget() === 2) setSecond(item); else loadArp(item); if (!keyArp.on) setKeyArp(true); api.drawArp?.(); } else { const i = slotFor(); useSound(i, fullDrone(clone(item))); if (!split.on) setSplit(true); }
  }
  // Browsing goes through one drone's place, the one you came from.
  function slotFor() { if (hearFor == null) hearFor = currentView() === 'drones' && seen().includes(ui.sound) ? ui.sound : seen().find(k => !drones[k] && k < 3) ?? split.sel; return hearFor; }
  // A new synth sound, picked on Play while the pads play the arp: say where it went.
  function voicePicked(name) { if (keyArp.on) setTimeout(() => api.status?.('Your synth is ' + name + ' now. The arp keeps its own sound.'), 0); }
  // What the arp sounds like, in one menu that never hides it.
  function arpSound() { const w = el('label', 'arp-sound'), m = soundMenu(keyArp.voice, false, v => { if (keyArp.voice === 'copy' && keyArp.copy && !keyArp.copy.lent) remember('synth', { ...keyArp.copy, voiceOrigin: 'saved' }); const first = !keyArp.voice; setArpVoice(v); if (first && !keyArp.on) setKeyArp(true); api.redrawSynth?.(); }), t = ARP_THEMES[keyArp.name]; m.setAttribute('aria-label', 'Sound the arp plays'); m.querySelector('option[value=synth]').textContent = 'My synth · ' + api.getPatch().name; w.append(el('span', '', 'Plays'), m); if (t && t.voice !== 'synth' && keyArp.voice !== t.voice) { const b = button('Try ' + t.voice.slice(2), () => { setArpVoice(t.voice); api.redrawSynth?.(); }); b.title = 'The sound this arp was made with'; w.append(b); } return w; }
  function arpMenu(second = false, start = false) {
    const s = el('select', 'px-voice px-theme'), mine = savedArps(), now = second ? keyArp.second?.name : keyArp.name; s.setAttribute('aria-label', second ? 'Second arp' : 'Arp'); let hit = false;
    const add = (label, list) => { if (!list.length) return; const o = el('optgroup'); o.label = label; for (const [ref, n, text = n] of list) { const sel = !hit && n === now; if (sel) hit = true; o.append(new Option(text, ref, false, sel)); } s.append(o); };
    if (second) { const s2 = secondOn(); s.add(new Option(!s2 ? '2nd arp: off' : s2.mute ? '▶ Turn arp 2 on' : '■ Turn arp 2 off', 'off', false, !keyArp.second)); } const pairNow = second ? keyArp.second : keyArp.on ? keyArp : null; add(JUST, newest(mine).map(([a]) => ['s:' + a.name, a.name, dated(a)])); add('The way you left it', leftArpsOf(second ? 2 : 1).map(k => ['left:' + k, '', '↩ ' + leftArps[k].name])); add(SONG, songRefs('arp').filter(([r]) => arpRef(r)).map(([r, t]) => [r, r.slice(2), t])); if (!second || pairNow) pairOptions(s, pairNow); add('⭐ Favorites', picksOf('arp').filter(arpRef).map(r => [r, r.slice(2)])); add(GIFT, Object.keys(GIFT_ARPS).map(n => ['f:' + n, n])); add('Ready-made', Object.keys(ARP_THEMES).filter(n => !GIFT_ARPS[n]).map(n => ['f:' + n, n])); add('Your arps', inOrder(mine, 'arp').map(([a]) => ['s:' + a.name, a.name, dated(a)])); if (!second) { const top = new Option(now || (start ? 'Pick an arp' : 'Arp'), '', true, true); s.prepend(top); s.value = ''; }
    if (second && keyArp.second && !hit) s.prepend(new Option(now || (keyArp.second.voice ? 'Your 2nd arp' : 'Pick an arp'), '', true, true)); const starRef = !now ? '' : mine.some(a => a.name === now) ? 's:' + now : ARP_THEMES[now] ? 'f:' + now : ''; if (starRef) s.add(new Option(starText('arp', starRef), 'star')); const o = el('optgroup'); o.label = 'More'; if (!second) o.append(new Option((keepSound() ? '☑' : '☐') + ' Ready-made arps use my synth sound', 'keep')); o.append(new Option('💾 Save with a name…', 'save'), new Option('📁 Browse and order…', 'browse')); if (!second) o.append(new Option('🎛 Open on its Build page', 'edit')); else if (secondOn()) o.append(new Option('✕ Take arp 2 out', 'gone')); s.append(o);
    s.onchange = () => { const v = s.value; if (takePair(v, pairNow, x => { Object.assign(second ? keyArp.second : keyArp, x); if (!second) arpNext = -1; save(); if (start && !keyArp.on) setKeyArp(true); renderRow(); renderLab(); api.redrawSynth?.(); })) return; if (v === 'star') { flipStar('arp', starRef); renderRow(); api.redrawSynth?.(); } else if (v === 'keep') { write('phase:arp-my-synth', !keepSound()); api.status?.(keepSound() ? 'Ready-made arps play whatever synth voice you have on.' : 'Ready-made arps bring their own sound now.'); renderRow(); api.redrawSynth?.(); } else if (v === 'save') { renderRow(); api.redrawSynth?.(); saveArpBox(second ? 2 : 1); } else if (v === 'browse') { renderRow(); api.redrawSynth?.(); api.sounds?.('arp'); } else if (v === 'edit') { renderRow(); openLab('arp'); } else if (v === 'off') { if (secondOn()) muteArp(2, !keyArp.second.mute); } else if (v === 'gone') clearArp(2); else if (v) { pickArpRef(v, second); if (start && !keyArp.on && !document.querySelector('.switch-ask')) setKeyArp(true); api.redrawSynth?.(); } }; return s;
  }
  /* ---------- hearing a sound without putting it on ---------- */
  let hearing = null; const droneRef = ref => { if (ref[0] === 'f') return DRONE_PRESETS[ref.slice(2)] ? madeFrom(ref.slice(2)) : null; const x = read('phase:drone-presets', []).find(d => d.name === ref.slice(2)); if (!x) return null; const { when, ...rest } = clone(x); return Object.assign(fullDrone(rest), { name: x.name.slice(0, 40), saved: x.name }); };
  function hearStop() { if (!hearing) return; const h = hearing; hearing = null; h.stop(); }
  async function hear(kind, ref) {
    hearStop(); await sound(); if (hush) { hush = false; core?.loud.gain.setTargetAtTime(api.droneVolume?.() ?? 1, now(), .02); } hearStop(); const c = core.ctx, t = now() + .07, b = 60 / bpm(), g = c.createGain(), done = [], root = 36 + key().root, sc = harmonyOf(key().scale); let secs = 3;
    const end = () => { const n = now(); g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, .04); setTimeout(() => { for (const f of done) f(); g.disconnect(); }, 260); }, synth = (p, notes) => { const e = makeEngine(c, g); e.setPatch({ ...p, bpm: bpm() }); notes.forEach(([at, n, len, x], i) => { e.on('h' + i, n, x || {}, t + at); e.off('h' + i, t + at + len); }); done.push(() => e.dispose()); };
    if (kind === 'synth') { g.connect(api.bassOut()); const p = ref[0] === 'f' ? makeFactoryPatch(ref.slice(2), bpm()) : clone(savedVoices().find(v => v.name === ref.slice(2)) || null); if (!p) throw Error('That sound is gone.'); const slow = p.layers[0].attack > .12, u = slow ? 1.5 : 1, line = [[0, 0, .9], [1, sc[4], .4], [1.5, 12, .4], [2, sc[2], .4], [2.5, sc[4], .4], [3, 0, 1.2]]; synth(p, line.map(([at, st, len]) => [at * .5 * u, root + st, len * .5 * u])); secs = 2.2 * u + Math.min(1.2, tailDuration(p)); }
    else if (kind === 'arp') { const a = arpRef(ref); if (!a) throw Error('That arp is gone.'); g.connect(core.out); g.gain.value = a.level ?? 1; if (a.drawn) mergePatterns([a.drawn], a); const T = b * a.div, p = patchOf(a.voice, a.shape ? { ...NO_SHAPE, ...a.shape } : null, true) || api.getPatch(), iv = a.fill ? chordIntervals(root, { type: a.chord }).map(x => root + x) : [root], notes = iv.includes(root + 12) ? iv : [...iv, root + 12], n = Math.min(30, Math.max(4, Math.round(Math.min(5, b * 8) / T))), list = []; for (let i = 0; i < n; i++) for (const x of arpStep(notes, i, a)) list.push([i * T + (i % 2 ? (a.swing || 0) * T * .5 : 0), x.n, Math.max(.03, T * a.gate), { accent: !!x.accent }]); synth(p, list); secs = n * T + .8; }
    else { const d = droneRef(ref); if (!d) throw Error('That drone is gone.'); g.connect(core.out); const e = makeDrone(c, g, A.setWave, bpm), r = homeRoot(d), notes = droneNotes(d, r); const lr = { eng: e }; e.set(voiced(d), ordered(notes, r)); setLayers(lr, d, r, c, t); done.push(() => dropLayers(lr)); e.on(); secs = Math.max(3.6, Math.min(6, d.swell * 1.5 + 2.6)); if (d.pulse.on) for (let k = 0, at = .02; at < secs && k < 60; k++) { const q = pulseAt(d.pulse, k), T = b * d.pulse.div / q.speed; if (q.plays) e.pulse(t + at, T * q.gate, q); at += T; }
      if (d.arp.on) { const T = b * d.arp.div, voice = patchOf(d.arp.sound, null, true), y = voice && makeEngine(c, e.voiceIn); if (y) { y.setPatch(cutTails(voice, T)); done.push(() => y.dispose()); } for (let i = 0; i * T < secs - .3 && i < 40; i++) for (const x of arpStep(notes, i, d.arp)) y ? (y.on('d' + i + x.n, x.n, {}, t + i * T), y.off('d' + i + x.n, t + i * T + T * d.arp.gate)) : e.pluck(x.n, t + i * T, T * d.arp.gate, ARP_SOUNDS[d.arp.sound] ? d.arp.sound : 'pluck', !!x.accent); } done.push(() => e.dispose()); }
    const me = hearing = { stop: end }; setTimeout(() => { if (hearing === me) hearStop(); }, secs * 1000 + 300); return secs;
  }
  const dateChip = (x, f, cls) => { const b = button(x.name, f, cls + ' dated'); b.append(el('small', '', stamp(x))); return b; };
  function savePanel({ what, name, done, save, list }) {
    const f = el('form', 'px-save'), input = el('input'), go = el('button', 'primary', '💾 Save ' + what); go.type = 'submit'; input.value = name; input.maxLength = 40; input.setAttribute('aria-label', 'Name'); input.autocomplete = 'off';
    f.append(el('p', 'px-hint', done ? 'Saved' + (d => d ? ' ' + d : '')(whenText(list().find(x => x.name === name)?.when)) + ', with no changes since. Save it again under another name if you like.' : 'All done? Save it now, so you can bring it back in any song.'), input, go);
    f.onsubmit = e => { e.preventDefault(); const n = copyName((input.value.trim() || name || 'My ' + what).slice(0, 40), list().map(x => x.name)); save(n); api.status?.('Saved “' + n + '”.'); renderLab(); }; return f;
  }
  // Numbered steps with Back and Next, one short page at a time.
  // The presets page is written first but shown last, so a tab opens on the controls.
  function stepper(kind, all) {
    const steps = [...all.slice(1), all[0]]; const at = clamp(ui.step[kind], 0, steps.length - 1), go = n => { ui.step[kind] = n; renderLab(); labBox.querySelector('details[data-px="' + (kind === 'drone' ? 'drones' : kind) + '"] .px-steps')?.scrollIntoView({ block: 'nearest' }); };
    const nav = el('div', 'px-steps'); steps.forEach(([t], n) => { const b = button('', () => go(n), n === at ? 'on' : ''); b.append(el('b', '', n + 1), el('span', '', t)); b.setAttribute('aria-current', n === at ? 'step' : 'false'); nav.append(b); });
    const foot = el('div', 'px-line px-foot'); if (at > 0) foot.append(button('‹ ' + steps[at - 1][0], () => go(at - 1))); if (at < steps.length - 1) foot.append(button('Next: ' + steps[at + 1][0] + ' ›', () => go(at + 1), 'primary'));
    const page = el('div', 'px-editor px-page'); page.append(...steps[at][1]); return [nav, page, foot];
  }
  function loadSet(list, name) {
    SEATS.forEach(stash); const old = clone(drones), was = splitState(); live.forEach((_, i) => droneOff(i, true)); drones = SEATS.map(i => fullDrone(list[i])); Object.assign(split, { act: SEATS.map(i => !!list[i]), sung: [], link: 'exact', hold: true, sel: 0 }); split.roots = SEATS.map(() => null); ui.drone = 0; ui.step.drone = 0; ui.sets = false; save(); renderRow(); renderLab(); drawKeys();
    drones.forEach((d, i) => { if (d) void droneOn(i, null, true).then(() => { if (i === 0) renderLab(); }); });
    if (old.some(d => d && needsSave('drone', d))) nudge('Loaded “' + name + '” over drones you hadn’t saved.', [['↶ Undo', () => { live.forEach((_, i) => droneOff(i, true)); drones = old.map(x => fullDrone(x)); Object.assign(split, was); save(); renderRow(); renderLab(); drawKeys(); }]]); else api.status?.('Drone set · ' + name);
  }
  /* ---------- Smart roll ---------- */
  const openRoll = who => { Object.assign(ui.roll, { who, cards: [], locks: [], trying: -1, before: undefined }); openLab('roll'); renderLab(); };
  let earCache = null; const rolled = new Set();   // patterns made only for trying
  function dropRolled(keep = '') { const used = new Set([keep, keyArp.pattern, keyArp.second?.pattern, ...Object.values(leftArps).map(a => a.pattern), ...Object.values(left).map(d => d.arp?.pattern), ...savedArps().map(a => a.pattern), ...read('phase:drone-presets', []).map(d => d.arp?.pattern), ...drones.map(d => d?.arp?.pattern)]), n = patterns.length; patterns = patterns.filter(p => !rolled.has(p.id) || used.has(p.id)); if (patterns.length !== n) savePatterns(); }
  // Render a second of a sound without playing it, to match loudness.
  async function loudness(build, seconds = 1.3) { const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new Offline(1, Math.round(22050 * seconds), 22050); build(oc); const d = (await oc.startRendering()).getChannelData(0); let s = 0, n = 0; for (let i = Math.round(22050 * .15); i < d.length; i++) { s += d[i] * d[i]; n++; } return Math.sqrt(s / n); }
  async function levelled(kind, x) {
    try {
      if (kind === 'arp') { const p = clone(rollHooks.arpPatch(x)), r = await loudness(oc => { const e = makeEngine(oc, oc.destination); e.setPatch(p, 0); for (let i = 0; i < 4; i++) { e.on('a' + i, 48 + key().root + [0, 7, 12, 7][i], {}, .02 + i * .2); e.off('a' + i, .16 + i * .2); } }, .85); if (r > 1e-4) x.level = clamp(.055 / r, .45, 1.5); }
      if (kind === 'drone' && !(x.arp.on && x.arp.only)) { const r = await loudness(oc => { const e = makeDrone(oc, oc.destination, A.setWave, bpm), d = clone(x); Object.assign(d, { swell: .02, space: 0, echo: 0, size: 1, level: .6 }); d.pulse.on = d.arp.on = false; d.osc.type = 'none'; e.set(d, ordered(droneNotes(d, homeRoot(d)), homeRoot(d))); e.on(); }); if (r > 1e-4) x.level = clamp(.6 * Math.sqrt(.085 / r) * (1 - .3 * x.space), .2, .9); }
      if (kind === 'synth') { const r = await loudness(oc => { const e = makeEngine(oc, oc.destination), p = clone(x); p.pedals = []; p.volume = .85; e.setPatch(p, 0); e.on('a', 36 + key().root, {}, .02); e.off('a', .6); }, .8); if (r > 1e-4) x.volume = clamp(.85 * .13 / r, .35, 1.3); }
    } catch { /* keep the level it came with */ } if (x.level) x.level = +x.level.toFixed(2); return x;
  }
  // A short phrase through the synth, so a rolled sound can be heard right away.
  const phrase = () => api.hear?.play();
  // What fits the open song, worked out once per song and key while nothing is playing.
  songPlace(() => takes?.()?.trackInfo?.().folderId ?? null); let fitting = false;
  async function fitSong() {
    const t = songInfo(); if (fitting || t.demo || t.playing || t.recording || live.some(Boolean) || keyArpHeld.size || document.hidden || api.auditioning?.()) return; const k = key(), sig0 = [t.name, k.root, k.scale].join('|'); if (fitSig() === sig0) return; fitting = true;
    try {
      const place = rollHooks.place(), pause = () => new Promise(r => setTimeout(r, 0)), ctx = makeContext({ key: k.root, scale: harmonyOf(k.scale), bpm: bpm(), song: rollHooks.song(), played: rollHooks.played(), parts: [] }), out = {}; await pause();
      for (const kind of ['synth', 'arp', 'drone']) {
        const list = []; for (const [i, x] of rollHooks.presets(kind).entries()) { const n = kind === 'drone' ? droneNotes(x, homeRoot(x)) : rollHooks.chord(48 + k.root, kind === 'arp' ? x.chord : 'triad'), partials = kind === 'drone' ? dronePartials(x, n, DRONE_WAVES) : patchPartials(kind === 'arp' ? rollHooks.arpPatch(x) : x, n); if (partials.length) list.push({ x, partials, pcs: [...new Set(n.map(m => (m % 12 + 12) % 12))], pace: kind === 'arp' ? arpPace(x) : .5, far: .5, tags: [kind === 'drone' ? 'w:' + x.wave : kind === 'arp' ? 'a:' + x.voice : 'w:' + x.layers[0].waveform] }); if (i % 6 === 5) await pause(); }
        out[kind] = choose(score(list, ctx, { tense: .3, speed: .5, wild: .5 }, rollHooks.taste()), 4).map(c => 'f:' + c.x.name);
      } if (rollHooks.place() === place) { fitsHere(sig0, out); renderRow(); api.drawArp?.(); renderScreen(); }
    } catch (e) { console.warn(e); } finally { fitting = false; }
  }
  { let late = 0; const soon = () => { clearTimeout(late); late = setTimeout(fitSong, 2500); }; for (const n of ['phase-song', 'phase-key', 'phase-tab']) addEventListener(n, soon); soon(); }
  /* old sounds onto the beat, once, and the list of them */
  const snapList = () => snaps;
  async function snapAll() {
    lockAt.bpm = bpm(); window.addEventListener('phase-tempo', () => { lockAt.bpm = bpm(); }); if (!firstSnaps) return; await vaultReady;
    const b = bpm(), move = (kind, list, lock) => { let any = false; const out = list.map(x => { const y = clone(x), hits = []; lock(y, b, (hz, len) => hits.push([hz, len])); if (!hits.length) return x; any = true; noteSnap(kind, x.name, ...hits[0]); return y; }); return any ? out : null; };
    const d = move('drone', read('phase:drone-presets', []), lockDrone), v = move('synth', savedVoices(), lockPatch); if (d) write('phase:drone-presets', d); if (v) replaceVoices(v);
    const p = api.getPatch(), now = move('synth', [p], lockPatch); if (now) api.setPatch(now[0]); write('phase:on-beat', snaps); if (!snaps.length) return;
    const show = () => {
      if (nudgeBox?.isConnected || document.querySelector('dialog[open]')) { setTimeout(show, 700); return; }
      nudge(snaps.length + (snaps.length === 1 ? ' sound' : ' sounds') + ' of yours had a speed of its own. They follow the tempo now.', [['See which', snapSheet]], 30000);
      // Another message may push this one aside before you have read it. Then it comes back after that one.
      const mine = nudgeBox, from = Date.now(), watch = setInterval(() => { if (mine.isConnected && Date.now() - from < 9000) return; clearInterval(watch); if (!mine.isConnected && nudgeBox && nudgeBox !== mine) show(); }, 250);
    }; setTimeout(show, 1500);
  }
  if (songInfo().sourceKey != null && songInfo().ready) void snapAll(); else window.addEventListener('phase-song', () => setTimeout(() => void snapAll(), 1500), { once: true });
  function snapFlip(s) {
    const back = !s.free, same = x => x?.name === s.name || x?.saved === s.name; s.free = back;
    if (s.kind === 'drone') {
      const turn = d => back ? freeDrone(d) : lockDrone(unfree(d), bpm()), all = read('phase:drone-presets', []); if (all.some(same)) write('phase:drone-presets', all.map(x => same(x) ? turn(x) : x));
      drones.forEach((d, i) => { if (!same(d)) return; turn(d); if (live[i]) { live[i].eng.set(voiced(d), ordered(live[i].notes, live[i].root), .05); live[i].mo = ''; } }); save(); renderScreen();
    } else {
      const turn = p => back ? freePatch(p) : lockPatch(unfree(p), bpm()), all = savedVoices(); if (all.some(same)) replaceVoices(all.map(x => same(x) ? turn(clone(x)) : x)); const p = api.getPatch(); if (same(p)) { api.newStep?.(); api.setPatch(turn(p)); } forget();
    }
    write('phase:on-beat', snaps);
  }
  function snapSheet() {
    const d = el('dialog', 'approve-dialog link-box'), h = el('h2', 'free-title', 'Sounds moved onto the beat'), speed = hz => hz >= 1 ? two(hz) + ' a second' : 'every ' + two(1 / hz) + ' s'; h.tabIndex = -1; h.autofocus = true; d.setAttribute('aria-label', 'Sounds moved onto the beat'); d.addEventListener('close', () => d.remove()); d.onclick = e => { if (e.target === d) d.close(); };
    const draw = () => { const at = d.scrollTop, rows = snaps.map(s => { const r = el('div', 'snap-row'), t = el('span'); t.append(el('b', '', (s.kind === 'drone' ? '∿ ' : '♪ ') + s.name), el('small', '', s.free ? 'Its own speed again, ' + speed(s.hz) : speed(s.hz) + ' → ' + lengthName(s.len))); r.append(t, button(s.free ? 'Put on beat' : '↶ Undo', () => { snapFlip(s); draw(); })); return r; }); d.replaceChildren(h, el('p', 'px-hint', 'Each took the closest beat length. The versions you had saved are in the Vault too.'), ...rows, button('Done', () => d.close(), 'tape-yes')); d.scrollTop = at; };
    document.body.append(d); draw(); d.showModal();
  }
  const rollHooks = {
    seats: seen, drones: () => drones, drone: i => drones[i], sounding: i => !!live[i], patch: () => api.getPatch(), arp: () => savableArp(), arpOn: () => keyArp.on || arpRuns() || needsSave('arp') || !!keyArp.name, notes: d => droneNotes(d, homeRoot(d)), waves: DRONE_WAVES,
    key: () => ({ root: key().root, scale: harmonyOf(key().scale) }), bpm, played: () => takes?.()?.playedNotes?.() || null, heard: () => takes?.()?.heardNotes?.() || [],
    song() { const s = takes?.()?.earSong?.(); if (!s) return null; if (earCache?.key !== s.key) earCache = { key: s.key, heard: listen(s.buffers, s.a, s.b) }; return earCache.heard; },
    chord: (root, type) => chordIntervals(root, { type: type === 'none' ? 'triad' : type || 'triad' }).map(x => root + x), arpPatch: a => (a.voice === 'copy' ? a.copy : patchOf(a.voice)) || api.getPatch(),
    rateName: v => (ARP_DIVS.find(x => Math.abs(x[1] - v) < .001) || ['quick'])[0], patternName: id => (ARP_PATTERNS.find(p => p[0] === id)?.[1] || id).toLowerCase(), pedal: makePedal, voices: () => presets.map(v => 'f:' + v.name), ready: () => READY.map(p => p.id),
    draw(r) { const p = newPattern('Rolled ' + (1 + Math.floor(r() * 99))), at = () => Math.floor(r() * 5); p.n = r() < .5 ? 8 : 16; let last = 0; p.s.forEach((s, i) => { s.r = []; s.a = s.t = s.o = 0; if (i % 4 && r() < .3) return; last = clamp(last + at() - 2, 0, 4); s.r = [last]; s.a = +(i % 4 === 0); if (r() < .1) s.o = 1; }); if (p.n === 8) p.s.slice(8).forEach(s => { s.r = []; }); return p; },
    presets: kind => kind === 'drone' ? Object.keys(DRONE_PRESETS).filter(n => n !== 'Synth shadow' && !DRONE_PRESETS[n].layers).map(madeFrom) : kind === 'synth' ? presets.filter(v => !isRetired(v.name) && voiceFamily(v.name) !== 'Drums & effects').map(v => makeFactoryPatch(v.name, bpm())) : Object.keys(ARP_THEMES).filter(n => n !== 'Your own synth').map(themeArp),
    // The ready-made sounds, each also tried on other notes of the key.
    suggestions(kind) { if (kind !== 'drone') return this.presets(kind); const sc = harmonyOf(key().scale), names = ['root', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']; return this.presets('drone').flatMap(d => sc.map((st, j) => ({ ...clone(d), shift: st, voicing: st && ['tanpura', 'cloud', 'seventh', 'triad'].includes(d.voicing) ? 'root' : d.voicing, name: (d.name + (j ? ' ' + names[j] : '')).slice(0, 40) }))); },
    level: levelled, taste: () => read('phase:taste', {}), learn(liked, passed) { const t = read('phase:taste', {}); for (const x of liked) t[x] = clamp((t[x] || 0) + .25, -1, 1); for (const x of passed) if (!liked.includes(x)) t[x] = clamp((t[x] || 0) - .06, -1, 1); write('phase:taste', t); },
    wear(who, x, back = false) {
      if (who === 'synth') { if (x) { api.setPatch({ ...(back ? x : api.withSecond?.(x) || x), bpm: bpm() }); if (back) api.hear?.hush(); else phrase(); } return; }
      if (who === 'arp') { if (x.drawn && !back) rolled.add(x.drawn.id); if (!back && ui.arpName === undefined) { ui.arpName = keyArp.name; leaveArp(1); } loadArp(x); if (back && ui.arpName !== undefined) { keyArp.name = ui.arpName; ui.arpName = undefined; save(); renderRow(); renderLab(); } dropRolled(keyArp.pattern); if (back) { if (demoId != null) arpDemo(false); } else { ui.touched.add('arp'); if (demoId == null) arpDemo(true); } return; }
      if (!back) stash(who); if (live[who]) droneOff(who, true); drones[who] = x ? fullDrone(x) : null; split.roots[who] = null; ui.touched[back ? 'delete' : 'add'](who); save(); if (x) ui.sound = who; renderRow(); drawKeys(); renderScreen(); if (x) { drones[who].name = drones[who].name.slice(0, 40); void droneOn(who, null, true).then(renderLab); }
    },
    save(who, x) {
      if (who === 'arp') { if (x.drawn) rolled.delete(x.drawn.id); const n = storeArp(x.name); renderRow(); return n; }
      if (who === 'synth') { const list = savedVoices('preset'), name = copyName(x.name, [...list.map(v => v.name), ...presets.map(v => v.name)]), p = { ...api.getPatch(), name, voiceOrigin: 'saved' }; if (replaceVoices([{ ...clone(p), when: Date.now() }, ...list]) === false) throw Error('This phone has no room to save it.'); api.setPatch(p); return name; }
      const all = read('phase:drone-presets', []), name = copyName(x.name, all.map(d => d.name)), d = drones[who]; d.name = name.slice(0, 40); d.saved = name; write('phase:drone-presets', [{ ...clone(d), saved: undefined, name, when: Date.now() }, ...all]); ui.touched.delete(who); save(); renderRow(); return name;
    },
    place: () => takes?.()?.trackInfo?.().folderId, secs: kind => kind === 'drone' ? 7 : kind === 'synth' && api.hear ? api.hear.secs() : Math.max(4.6, 60 / bpm() * 4.4 + 1.1), paint: (kind, c) => { const was = paintSeat; if (kind === 'drone' && typeof ui.roll.who === 'number') paintSeat = ui.roll.who; const ok = api.palette?.add(kind, { name: c.name, why: c.why, quiet: c.quiet }); paintSeat = was; return ok; }, now: who => paint.now(typeof who === 'number' ? 'drone' : who, who), kept: (name, back) => nudge('You changed “' + name + '”, so I kept it on.', [['↶ Go back to mine', () => { back?.(); renderRow(); renderLab(); }]], 20000),
    audition: x => { ui.arpName = undefined; api.audition?.(x); }, mark: i => api.auditionMark?.(i), remember: () => write('phase:roll', { tense: ui.roll.tense, speed: ui.roll.speed, wild: ui.roll.wild }), redraw: () => renderLab(), say: x => api.status?.(x)
  };
  /* ---------- the palette's hands: read, wear and measure any of the three kinds ---------- */
  let paintSeat = -1, factsNow = null;
  const songPart = () => { const s = takes?.()?.earSong?.(); if (!s || takes?.()?.trackInfo?.().demo) return null; const buffer = s.buffers.find(Boolean); if (!buffer) return null; if (factsNow?.key !== s.key) factsNow = { key: s.key, heard: hearSong(buffer, s.a, Math.min(s.b, s.a + 90), { bpm: bpm(), root: key().root }) }; return factsNow.heard; };
  const partialsOf = (kind, x) => kind === 'drone' ? dronePartials(x, droneNotes(x, homeRoot(x)), DRONE_WAVES) : kind === 'arp' ? patchPartials(rollHooks.arpPatch(x), rollHooks.chord(48 + key().root + 12 * (x.octave || 0), x.chord)) : patchPartials(x, [36 + key().root, 43 + key().root]);
  // Plays it through the real instrument without a sound, and listens to that.
  async function measure(kind, x) {
    const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new Off(1, 22050 * 1.5, 22050);
    if (kind === 'drone') { const e = makeDrone(oc, oc.destination, A.setWave, bpm), d = clone(x), r = homeRoot(d); d.swell = .02; d.pulse.on = d.arp.on = false; e.set(d, ordered(droneNotes(d, r), r)); e.on(); }
    else { const p = clone(kind === 'arp' ? rollHooks.arpPatch(x) : x), e = makeEngine(oc, oc.destination), base = kind === 'arp' ? 48 + key().root + 12 * (x.octave || 0) : 36 + key().root; if (kind === 'arp' && x.voice !== 'copy' && x.shape) bend(p, x.shape); p.bpm = bpm(); e.setPatch(p, 0); [0, 7, 12].forEach((st, i) => { e.on('m' + i, base + st, {}, .02 + i * .45); e.off('m' + i, .42 + i * .45); }); }
    const heard = listen([await oc.startRendering()], .05, 1.45, 8); return heard ? Array.from(heard.bands) : null;
  }
  const paint = {
    dirty: (kind, seat) => kind === 'synth' ? !!api.soundEdited?.() : kind === 'arp' ? needsSave('arp') : !!drones[seat] && ui.touched.has(seat),
    seat: () => { if (paintSeat >= 0) return paintSeat; if (document.body.dataset.view === 'drones') return ui.sound; const i = [0, 1, 2].find(j => !drones[j]); return i ?? ui.sound; },
    now(kind, seat) { if (kind === 'synth') { const { bpm: _b, ...p } = clone(api.getPatch()); return p; } if (kind === 'arp') return !keyArp.voice ? null : savableArp(); const i = seat ?? this.from(); return drones[i] ? clone(drones[i]) : null; },
    // from: the drone you are on. seats: every place, and what is in it.
    from: () => paintSeat >= 0 ? paintSeat : drones[ui.sound] ? ui.sound : SEATS.find(j => drones[j]) ?? 0, seats: () => seen().map(i => [i, drones[i]?.name || '']), clear(i) { if (drones[i]) { clearSlot(i); if (currentView() === 'drones') { ui.sound = i; renderScreen(); } } }, show(i) { ui.sound = i; renderScreen(); },
    // Red is low and dark, then yellow and green, up to blue and violet for the brightest.
    hue(kind, x) { try { let c = 0, s = 0; for (const p of partialsOf(kind, x)) { c += Math.log(p.f) * p.a * p.a; s += p.a * p.a; } return Math.round(clamp((c / (s || 1) - Math.log(70)) / Math.log(1800 / 70), 0, 1) * 285); } catch { return 40; } },
    play(kind, seat) { if (kind === 'synth') { if (!api.hear?.playing()) phrase(); } else if (kind === 'drone') { if (!live[seat]) void droneOn(seat); } else if (!keyArpHeld.size) { const m = 48 + key().root - (key().root > 6 ? 12 : 0); void sound().then(() => { keyArpDown('paint', m); setTimeout(() => keyArpUp('paint', true), 2600); }); } },
    wear(kind, x, seat, quiet = false) {
      if (kind === 'synth') { api.newStep?.(); const p = api.withSecond?.(x) || x; api.setPatch({ ...p, bpm: bpm() }); if (quiet) api.hear?.hush(); else this.play('synth'); return; }
      if (kind === 'arp') { if (ui.touched.has('arp')) leaveArp(1); loadArp(x); if (!quiet) this.play('arp'); api.drawArp?.(); return; }
      const d = fullDrone(x), run = !!live[seat]; if (drones[seat]?.name === d.name) { drones[seat] = d; if (run) droneRefresh(seat, .2); else if (!quiet) void droneOn(seat); ui.touched.add(seat); save(); renderRow(); renderScreen(); } else { useSound(seat, d, true); ui.sound = seat; if (!split.on) setSplit(true); save(); renderRow(); renderScreen(); if (!live[seat]) void droneOn(seat); }
    },
    async analyze(kind, x, others, any = false) {
      const real = songPart(), s = real || (any ? { ear: { bands: Array(BANDS).fill(1 / BANDS), partials: [] }, perBeat: 1, held: .3, ring: .3, low: .2, busy: [0, 0], gap: [0, 0] } : null); if (!s) return {}; const S = s.ear.bands, max = Math.max(...S), room = b => 1 - b.reduce((n, v, i) => n + v * Math.sqrt(S[i] / max), 0), first = await measure(kind, x); if (!first) throw Error('That sound is too quiet to measure.');
      const rub = p => roughness(p, s.ear.partials), mine = rub(partialsOf(kind, x)), field = rollHooks.presets('synth').map(p => rub(patchPartials(p, [36 + key().root, 43 + key().root]))), smooth = field.filter(v => v > mine).length / field.length;
      let hot = 0; first.forEach((v, i) => { if (v > first[hot]) hot = i; }); const now = room(first), L = f => y => { for (const l of y.layers) if (l.enabled !== false) f(l); return y; }, S1 = f => y => { y.shape = { ...NO_SHAPE, ...y.shape }; f(y.shape); return y; }, beat = 60 / bpm(), Hz = f => f >= 1000 ? +(f / 1000).toFixed(1) + ' kHz' : Math.round(f / 10) * 10 + ' Hz';
      const cut = m => kind === 'synth' ? L(l => { l.cutoff = Math.round(clamp((l.cutoff || 2000) * m, 120, 14000)); }) : kind === 'drone' ? y => { y.cutoff = Math.round(clamp(y.cutoff * m, 90, 8000)); return y; } : S1(h => { h.bright = clamp(h.bright + Math.log2(m) / 3, -1, 1); }), oct = n => kind === 'synth' ? L(l => { l.offset = (l.offset || 0) + 12 * n; }) : y => { y.octave = (y.octave || 0) + n; return y; }, sub = v => kind === 'synth' ? L(l => { l.subMix = v; }) : y => { y.sub = v; return y; };
      const subNow = kind === 'synth' ? Math.max(...x.layers.filter(l => l.enabled !== false).map(l => l.subMix || 0)) : kind === 'drone' ? x.sub || 0 : 0, octNow = kind === 'drone' ? x.octave : 0;
      // Each of these is really tried and measured. Only what makes room gets shown.
      const tries = [['tone', 'Brighter', 1.9], ['tone', 'Darker', .52]].map(([g, n, m]) => ({ g, name: n, make: cut(m) })); if (kind !== 'drone' || octNow < 4) tries.push({ g: 'oct', name: 'An octave up', make: oct(1) }); if (kind !== 'drone' ? kind === 'arp' : octNow > 1) tries.push({ g: 'oct', name: 'An octave down', make: oct(-1) }); if (subNow > .08) tries.push({ g: 'sub', name: 'Less sub', make: sub(+(subNow * .25).toFixed(2)) });
      const best = {}; for (const t of tries) { const b = await measure(kind, t.make(clone(x))); if (!b) continue; t.gain = room(b) - now; let top = 0; b.forEach((v, i) => { if (v > b[top]) top = i; }); t.why = 'Moves it to about ' + Hz(bandAt(top + .5)) + '. Own space ' + Math.round(now * 100) + '% → ' + Math.round(room(b) * 100) + '%.'; if (t.gain > .04 && t.gain > (best[t.g]?.gain || 0)) best[t.g] = t; }
      const ideas = Object.values(best).sort((a, b) => b.gain - a.gain).slice(0, 2); if (kind !== 'arp' && s.low < .05 && subNow < .1 && !best.sub) ideas.push({ name: 'Some sub', why: 'Your song has almost nothing under 110 Hz, so the bottom is free.', make: sub(.3) });
      if (!real) for (const t of tries) if (t.g !== 'sub') ideas.push({ name: t.name, why: t.why.replace(/ Own space.*/, ''), make: t.make });
      // Echo and reverb go by how busy the song is and how long its notes ring.
      const has = t => kind === 'synth' ? [...(x.pedals || []), ...x.layers.flatMap(l => l.enabled === false ? [] : l.pedals || [])].some(p => p.type === t && p.enabled !== false && p.mix > .06) : kind === 'drone' ? x[t === 'delay' ? 'echo' : 'space'] > .1 : (x.shape?.[t === 'delay' ? 'echo' : 'verb'] || 0) > .08;
      const pedal = (t, o) => y => { (y.pedals ||= []).push({ ...makePedal(t), id: 'fit-' + t, ...o }); return y; }, perBeat = s.perBeat, rings = s.held > .75 || s.ring > .5;
      if (!has('delay') && perBeat < 1.6) { const long = perBeat < .9, div = long ? .75 : .5; ideas.push({ name: 'Echo, ' + (long ? '¾' : '½') + ' beat', why: Math.round(div * beat * 1000) + ' ms, on your tempo. ' + (long ? 'Your song leaves gaps the echoes can fall into.' : real ? 'Your song plays about a note a beat, so the echoes land between.' : 'They land between the beats.'), make: kind === 'synth' ? pedal('delay', { sync: div, feedback: .35, mix: long ? .26 : .18 }) : kind === 'drone' ? y => { y.echo = long ? .35 : .22; y.echoDiv = div; return y; } : S1(h => { h.echo = long ? .4 : .28; }) }); }
      if (!has('reverb')) ideas.push(rings ? { name: 'A small room', why: 'Your song already rings a lot, so just enough reverb to sit in the same place.', make: kind === 'synth' ? pedal('reverb', { room: 0, decay: .9, mix: .12 }) : kind === 'drone' ? y => { y.space = .15; return y; } : S1(h => { h.verb = .15; }) } : { name: 'Some reverb', why: real ? 'Your song’s notes end quickly, so a longer tail won’t blur them.' : 'A longer tail behind every note.', make: kind === 'synth' ? pedal('reverb', { room: 1, decay: 2.2, mix: .24 }) : kind === 'drone' ? y => { y.space = .4; return y; } : S1(h => { h.verb = .35; }) });
      if (kind === 'synth' && perBeat > 1.8 && x.layers[0].release > .25) ideas.push({ name: 'Let go sooner', why: 'Your song is busy, and this one hangs over for ' + Math.round(x.layers[0].release * 1000) + ' ms.', make: L(l => { l.release = +Math.max(.08, l.release * .4).toFixed(3); }) });
      if (kind === 'synth' && !has('chorus') && bandAt(hot) > 250) ideas.push({ name: 'Wider, with chorus', why: 'It sits above the bass, so it can spread to the sides.', make: pedal('chorus', { mix: .3 }) });
      // Polishing is about taste as well as room, so it always has a few things to try.
      if (any) {
        const more = kind === 'synth' ? [['A softer start', 'The note swells in instead of hitting.', L(l => { l.attack = +clamp((l.attack || .005) * 4 + .05, 0, .6).toFixed(3); })], ['A longer tail', 'Each note hangs on after you let go.', L(l => { l.release = +clamp((l.release || .1) * 2.2 + .12, 0, 3).toFixed(3); })], ['A little dirt', 'Some grit, so it cuts through more.', L(l => { l.dirt = +clamp((l.dirt || 0) + .22, 0, 1).toFixed(2); })], ['Rounder', 'Takes the edge off the top.', cut(.65)], ['More bite', 'Opens the top a little.', cut(1.45)]]
          : kind === 'drone' ? [['Rounder', 'Takes the edge off the top.', cut(.65)], ['More bite', 'Opens the top a little.', cut(1.45)], ['A little grit', 'Some dirt in the held notes.', y => { y.grit = +clamp((y.grit || 0) + .2, 0, 1).toFixed(2); return y; }], ['A slower swell', 'It takes its time coming in.', y => { y.swell = +clamp((y.swell || .3) * 2 + .5, 0, 6).toFixed(2); return y; }]]
          : [['Shorter notes', 'More air between the notes.', y => { y.gate = +clamp((y.gate ?? .6) * .55, .1, 1).toFixed(2); return y; }], ['Longer notes', 'The notes run into each other more.', y => { y.gate = +clamp((y.gate ?? .6) * 1.5, .1, 1).toFixed(2); return y; }], ['Some swing', 'Every other note comes a touch late.', y => { y.swing = +clamp((y.swing || 0) + .28, 0, .6).toFixed(2); return y; }], ['Rounder', 'Takes the edge off the top.', cut(.65)], ['More bite', 'Opens the top a little.', cut(1.45)]];
        const tone = ideas.some(q => ['Brighter', 'Darker'].includes(q.name)); for (const [name, why, make] of more) if (ideas.length < 7 && !(tone && /Rounder|bite/.test(name))) ideas.push({ name, why, make, taste: true });
      }
      const base = toBands(partialsOf(kind, x)), mates = others.map(p => { try { const q = partialsOf(p.kind, p.x), b = toBands(q), over = base.reduce((n, v, i) => n + Math.min(v, b[i]), 0); return { p, v: over + roughness(partialsOf(kind, x), q) * .5, over }; } catch { return null; } }).filter(Boolean).sort((a, b) => a.v - b.v).slice(0, 2).map(m => ({ p: m.p, why: 'shares ' + Math.round(m.over * 100) + '% of its range' }));
      return { song: Array.from(S), sound: first, room: clamp(now, 0, 1), smooth, busy: s.busy, gap: s.gap, peak: [bandAt(hot), bandAt(hot + 1)], ideas: ideas.slice(0, any ? 7 : 6), mates };
    }
  };
  Object.assign(paint, {
    stage: () => ({ arp: !keyArp.voice ? '' : keyArp.name || 'Your arp', second: secondOn()?.name || '', drones: [0, 1, 2].map(i => drones[i]?.name || '') }), openDrones() { if (!split.on) setSplit(true); },
    // Second voices for this synth: little shared range, no rub, and a place your song leaves free.
    async rank(base) {
      const root = 36 + key().root, a = base.layers[0], alone = { ...clone(base), layers: [clone(a), { ...clone(base.layers[1]), enabled: false }] }, mine = patchPartials(alone, [root]), mb = toBands(mine), S = songPart()?.ear.bands, top = S ? Math.max(...S) : 1, all = [];
      for (const p of rollHooks.presets('synth')) { if (p.name === base.name || p.name === a.name) continue; for (const offset of [0, 12]) { const q = clone(p); q.layers[0].offset = offset; q.layers[1].enabled = false; const part = patchPartials(q, [root]); if (!part.length) continue; const b = toBands(part), over = mb.reduce((n, v, i) => n + Math.min(v, b[i]), 0), rub = roughness(mine, part), song = S ? b.reduce((n, v, i) => n + v * Math.sqrt(S[i] / top), 0) : .4; let hot = 0; b.forEach((v, i) => { if (v > b[hot]) hot = i; }); all.push({ p: q, offset, b, over, hot, v: over + rub * .5 + song * .35 }); } }
      const used = voiceTwo.length > 40 ? (voiceTwo.length = 0, voiceTwo) : voiceTwo, out = []; while (out.length < 8) { let best = null; for (const c of all) { if (out.some(o => o.p.name === c.p.name)) continue; const like = Math.max(0, ...out.map(o => o.b.reduce((n, v, i) => n + Math.min(v, c.b[i]), 0))), v = c.v + like * .5 + (used.includes(c.p.name) ? 1 : 0); if (!best || v < best.score) best = { ...c, score: v }; } if (!best) break; out.push(best); }
      // Both are measured, so the second one comes in under the first and never over it.
      const ref = await levelled('synth', clone(alone)), per = (p, x) => x.volume * (p.layers[0].level ?? .75); for (const c of out) { const x = await levelled('synth', clone(c.p)); c.level = +clamp(.6 * (a.level ?? .75) * per(c.p, x) / per(alone, ref), .06, 1.3).toFixed(3); const f = bandAt(c.hot + .5); c.why = (c.offset ? 'An octave up, ' : '') + 'mostly around ' + (f >= 1000 ? +(f / 1000).toFixed(1) + ' kHz' : Math.round(f / 10) * 10 + ' Hz') + '. Shares ' + Math.round(c.over * 100) + '% of voice 1’s range.'; voiceTwo.push(c.p.name); } return out;
    }
  });
  const voiceTwo = []; let secondSeen = [];
  async function findSecond() {
    if (!keyArp.voice) { api.suggest?.('arp'); return; } api.status?.('Listening for what goes between your arp’s notes…'); await sound(); await new Promise(r => setTimeout(r, 40));
    const first = savableArp(), before = clone(keyArp.second || null), fp = partialsOf('arp', first), fb = toBands(fp), S = songPart()?.ear.bands, top = S ? Math.max(...S) : 1, all = rollHooks.presets('arp').filter(x => x.name !== first.name).map(x => { const ratio = Math.max(first.div / x.div, x.div / first.div), q = partialsOf('arp', x), b = toBands(q), over = fb.reduce((n, v, i) => n + Math.min(v, b[i]), 0); return { x, b, over, ratio, v: over + roughness(fp, q) * .4 + (S ? b.reduce((n, v, i) => n + v * Math.sqrt(S[i] / top), 0) * .3 : 0) + (ratio < 1.2 ? .5 : 0) + (x.pattern === first.pattern ? .25 : 0) + (secondSeen.includes(x.name) ? 1 : 0) }; });
    const list = []; while (list.length < 6) { let best = null; for (const c of all) { if (list.some(o => o.x.name === c.x.name)) continue; const v = c.v + Math.max(0, ...list.map(o => o.b.reduce((n, y, i) => n + Math.min(y, c.b[i]), 0))) * .4; if (!best || v < best.score) best = { ...c, score: v }; } if (!best) break; list.push(best); } secondSeen = [...secondSeen, ...list.map(c => c.x.name)].slice(-18);
    for (const c of list) { await levelled('arp', c.x); c.x.level = +((c.x.level ?? 1) * .7).toFixed(2); const rate = v => rollHooks.rateName(v).replace(/ notes?$/, ''); c.why = 'Plays ' + rate(c.x.div) + ' notes against your ' + rate(first.div) + ' notes. Shares ' + Math.round(c.over * 100) + '% of its range.'; }
    const run = keyArpHeld.size > 0, done = () => { if (!run) keyArpUp('second', true); }, put = x => { setSecond(x); if (!keyArpHeld.size) { const r = key().root; keyArpDown('second', 48 + r - (r > 6 ? 12 : 0)); } api.drawArp?.(); }, saveIt = (i, why, quiet) => api.palette?.add('arp', { x: { ...clone(keyArp.second) }, name: list[i].x.name, why, quiet, fresh: true }), back = () => { done(); setSecond(before); api.drawArp?.(); };
    api.audition?.({ items: list.map(c => ({ name: c.x.name, why: c.why })), auto: true, song: true, secs: 6, more: () => { back(); void findSecond(); }, snap: () => JSON.stringify(keyArp.second), wear: i => put(list[i].x), paint: i => saveIt(i, list[i].why), hold: i => { list[i].x = clone(keyArp.second); return saveIt(i, 'With your changes.', true); }, back, changed: i => { done(); nudge('You changed “' + list[i].x.name + '”, so I kept it on.', [['↶ Go back to mine', back]], 20000); }, keep: i => { done(); arpMore = 'two'; api.drawArp?.(); api.status?.('Second arp: ' + list[i].x.name + '.'); } });
  }
  let setsUsed = [], setsBusy = false;
  // what: 'sets' for an arp and drones, 'arps' for new synths to arp over the drones you have, or a list that came from Claude.
  async function suggestSets(what = 'sets') {
    if (setsBusy) return; setsBusy = true; const given = Array.isArray(what), arps = what === 'arps'; api.status?.(given ? 'Building the sets…' : arps ? 'Making three synths to arp for this song…' : 'Listening to your song and putting three sets together…'); const awake = sound();
    try {
      await new Promise(r => setTimeout(r, 40)); await awake; const low = DRONE_KINDS.slice(2).flatMap(([, n]) => n), h = { ...rollHooks, ready: n => !!ARP_THEMES[n], height: n => low.includes(n) ? low.indexOf(n) / (low.length - 1) : .5, arps: () => [...savedArps().map(a => ({ ...clone(ARP_BLANK), ...clone(a), when: undefined })), ...rollHooks.presets('arp')] };
      const parts = drones.map((d, i) => { if (!d || !(live[i] || split.act[i])) return null; const n = droneNotes(d, seat(i)); return { name: d.name, partials: dronePartials(d, n, DRONE_WAVES), pcs: [...new Set(n.map(x => x % 12))], weight: .8 }; }).filter(Boolean);
      const list = given ? what : arps ? await makeArps(h, setsUsed, parts) : await makeSets(h, setsUsed, lite() ? 2 : 3); setsUsed = [...setsUsed, ...list.flatMap(s => [s.feel, ...(s.drones || []).map(d => d.name)])].slice(arps ? -20 : -60);
      if (!setBefore) { SEATS.forEach(stash); setBefore = { scene: takeScene('Before'), now: sceneNow, on: split.on, group: split.group, hold: split.hold, second: clone(keyArp.second || null) }; }
      api.audition?.({ items: list.map(s => ({ name: s.name, why: s.why })), auto: true, song: true, ...(given ? {} : { more: () => suggestSets(what) }), secs: 8, paint: i => arps ? api.palette?.add('arp', { name: list[i].arp?.name || list[i].name, why: list[i].why }) : (() => { const was = ui.sound, ok = api.palette?.add('arp', { name: list[i].name, why: list[i].why, quiet: true }); SEATS.forEach(j => { if (drones[j]) { ui.sound = j; paintSeat = j; api.palette.add('drone', { why: 'From “' + list[i].name + '”.', quiet: true }); } }); paintSeat = -1; ui.sound = was; api.status?.('“' + list[i].name + '” is in your palette: its arp and its drones.'); return ok; })(), wear: i => wearSet(list[i]), back: setBack, slow: true, snap: () => JSON.stringify([savableArp(), arps ? 0 : drones]), hold: i => { const s = list[i]; s.arp = savableArp(); if (!arps && s.drones) s.drones = s.drones.map((d, j) => drones[j] ? clone(drones[j]) : d); return arps ? api.palette?.add('arp', { why: 'With your changes.', quiet: true }) : (() => { const was = paintSeat; api.palette?.add('arp', { name: s.name, why: 'With your changes.', quiet: true }); SEATS.forEach(j => { if (drones[j]) { paintSeat = j; api.palette.add('drone', { why: 'From “' + s.name + '”, with your changes.', quiet: true }); } }); paintSeat = was; return true; })(); }, changed: i => nudge('You changed “' + list[i].name + '”, so I kept it on.', [['↶ Go back to mine', () => void setBack()]], 20000), keep: i => { setBefore = null; const name = list[i].name; if (arps) { nudge('“' + name + '” is your arp now.', [['💾 Save it', () => { const n = storeArp(list[i].arp.name); renderRow(); api.redrawSynth?.(); api.status?.('Saved “' + n + '” with your arps.'); }]], 20000); return; } nudge('“' + name + '” is on. Tap any key and it all moves together.', [['💾 Save it', () => { const e = api.saveSession?.(name); api.status?.(e ? 'Saved as session “' + e.name + '”. Find it under 🗂.' : 'This phone has no room to save it.'); }]], 20000); } });
    } finally { setsBusy = false; }
  }
  let setBefore = null;
  // What the song is like, in words, for asking Claude.
  function songFacts() {
    const t = songInfo(), src = takes?.()?.earSong?.(), k = key(), sc = harmonyOf(k.scale), heard = rollHooks.song(), pcName = n => NAMES[n], time = v => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0'), low = DRONE_KINDS.slice(2).flatMap(([, n]) => n).filter(n => !DRONE_PRESETS[n].layers && !DRONE_PRESETS[n].arp?.on), stars = [...picksOf('arp'), ...picksOf('drone'), ...picksOf('synth')].map(r => r.slice(2));
    const chroma = heard ? heard.chroma.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]) : [], bands = heard?.bands, hz = i => Math.round(35 * (9000 / 35) ** (i / 26) / 10) * 10; let top = 0, gap = 8, least = 9; if (bands) for (let i = 0; i < 26; i++) { if (bands[i] > bands[top]) top = i; if (i > 6 && i < 19) { const v = bands[i] + bands[i + 1] + bands[i + 2]; if (v < least) { least = v; gap = i; } } }
    return { name: t.name || 'untitled', key: pcName(k.root) + ' ' + k.scale, bpm: +bpm().toFixed(2), signature: t.signature || '4/4', sections: (t.sections || []).map(s => s.name + ' ' + time(s.a) + '–' + time(s.b)), part: time(t.a || 0) + '–' + time(t.b || 0) + (t.sectionName ? ' (' + t.sectionName + ')' : ''), chords: src ? barChords(src.buffers, src.a, src.b, barLen(), { key: k.root, scale: sc }).map(x => x || '?') : [],
      whole: src ? (() => { const B = barLen(), first = src.buffers.filter(Boolean)[0], from = src.a - Math.floor(src.a / B) * B; return first && first.duration > (src.b - src.a) * 1.5 ? barChords(src.buffers, from, first.duration, B, { key: k.root, scale: sc, most: 48 }).map(x => x || '?') : []; })() : [],
      notes: chroma.filter(x => x[0] > .2).slice(0, 7).map(x => pcName(x[1])).join(' ') || 'not clear', unused: heard ? sc.map(s => (k.root + s) % 12).filter(n => heard.chroma[n] < .25).map(pcName).join(' ') : '', busy: bands ? hz(top) + '–' + hz(top + 1) + ' Hz' : 'unknown', gap: bands ? hz(gap) + '–' + hz(gap + 3) + ' Hz' : 'unknown', likes: stars.slice(0, 12).join(', '), feels: Object.keys(ARP_THEMES).filter(n => n !== 'Your own synth' && n !== 'Heartbeat' && n !== '808 crawl'), drones: low, waves: WAVE_LIST.map(w => w[0]) };
  }
  // An answer from Claude, as sets this app can play.
  async function fromClaude(list) {
    const out = []; for (const s of list) {
      const p = makeFactoryPatch('Chainsaw', bpm()), l = p.layers[0]; Object.assign(l, { mono: false, glide: 0, subMix: 0, dirt: 0, unison: 1, detune: 8, spread: .3, sustain: .3, attack: .004, decay: .3, release: .25, cutoff: 2000, resonance: 1, envAmount: .8, fm: 0, slope: 12 }, s.synth); p.layers[1].enabled = false; p.pedals = []; p.name = s.name; await levelled('synth', p); let div = s.div; while (div * 60 / bpm() < .1) div *= 2;
      const arp = await levelled('arp', { ...themeArp(s.feel), name: s.name, div, chord: s.chord, oct: s.oct, voice: 'copy', copy: p }), ds = []; for (const [n, name] of s.drones.slice(0, lite() ? 2 : 3).entries()) { const d = madeFrom(name), [lo, hi, level] = [[1, 2, 1], [2, 3, .78], [3, 4, .6]][n]; d.octave = clamp(d.octave, lo, hi); if (n) { d.voicing = 'root'; d.shift = 7 * (n % 2); } d.arp.on = false; if (n) d.pulse.on = false; await levelled('drone', d); d.level = +(d.level * level).toFixed(2); d.space = Math.min(d.space, .45); d.chase = true; d.follow = true; ds.push(d); }
      out.push({ name: s.name, feel: s.feel, arp, ...(ds.length ? { drones: ds } : {}), ...(s.pair ? { pair: true } : {}), why: s.why || s.feel }); } return out;
  }
  // Your synth sound in writing: its settings, and where it is strong or empty.
  function soundFacts() {
    const p = api.getPatch(), root = 48 + key().root, b = toBands(patchPartials(p, [root, root + 7])), hz = i => Math.round(35 * (9000 / 35) ** (i / 26) / 10) * 10, by = Array.from(b, (v, i) => [v, i]).sort((x, y) => y[0] - x[0]), say = i => hz(i) + '–' + hz(i + 1) + ' Hz', gaps = by.filter(([, i]) => i > 6 && i < 21).slice(-3).map(x => x[1]).sort((x, y) => x - y), num = v => +(+v).toFixed(3);
    const KEYS = ['offset', 'attack', 'decay', 'sustain', 'release', 'cutoff', 'resonance', 'envAmount', 'filterDecay', 'fm', 'fmRatio', 'unison', 'detune', 'subMix', 'noise', 'dirt', 'snarl', 'wobble', 'vibrato', 'morph', 'talk', 'pulse', 'pitchEnv', 'pitchTime'], calm = { offset: 0, fm: 0, unison: 1, subMix: 0, noise: 0, dirt: 0, snarl: 0, wobble: 0, vibrato: 0, morph: 0, talk: 0, pulse: 0, pitchEnv: 0, envAmount: 0 }, off = l => ({ fmRatio: !l.fm, detune: (l.unison || 1) < 2, pitchTime: !l.pitchEnv, filterDecay: !l.envAmount });
    return { name: p.name, voices: p.layers.filter(l => l.enabled !== false).map((l, n) => 'Voice ' + (n + 1) + ': ' + l.waveform + (l.mono === false ? ', many notes at once' : ', one note at a time') + ' · ' + KEYS.filter(k => Number.isFinite(l[k]) && l[k] !== calm[k] && !off(l)[k]).map(k => k + ' ' + num(l[k])).join(', ')), effects: [...(p.pedals || []), ...p.layers.filter(l => l.enabled !== false).flatMap(l => l.pedals || [])].filter(x => x.enabled !== false && (x.mix ?? 1) > .01).map(x => x.type + (x.mix != null ? ' ' + Math.round(x.mix * 100) + '%' : '')).join(', '), peaks: by.slice(0, 3).map(x => say(x[1])).join(', '), gaps: gaps.map(say).join(', ') };
  }
  const ask = setupAsk({ sound: soundFacts, facts: async () => songFacts(), status: x => api.status?.(x), play: async list => { void sound(); try { await suggestSets(await fromClaude(list)); } catch (e) { api.status?.(e.message); } } });
  async function wearSet(s) {
    const b = setBefore; if (!b) return; if (keyArp.second) setSecond(null); const root = 48 + key().root - (key().root > 6 ? 12 : 0);
    if (!s.drones) { const { drawn, when, second, ...arp } = clone(s.arp); await playScene(-1, null, { ...clone(b.scene), name: s.name, keyArp: { ...clone(ARP_BLANK), ...arp, on: !s.pair, latch: true }, latched: b.scene.latched.length ? b.scene.latched : [root], patterns: drawn ? [drawn] : [] }); api.warmExtras?.(); api.redrawSynth?.(); return; }
    if (!split.on) setSplit(true); const ds = SEATS.map(i => s.drones[i] ? fullDrone(clone(s.drones[i])) : null), { drawn, when, second, ...arp } = clone(s.arp), n = s.drones.length;
    split.group = n; split.hold = true; apart.who = '';
    await playScene(-1, null, { ...clone(b.scene), name: s.name, drones: ds, live: ds.map(d => d ? 12 * (d.octave + 1) + key().root + shiftOf(d) : null), roots: SEATS.map(() => null), octs: SEATS.map(() => null), act: SEATS.map(i => i < n), sung: [], link: 'fit', chord: -1, keyArp: { ...clone(ARP_BLANK), ...arp, on: true, latch: true }, latched: [root], patterns: drawn ? [drawn] : [] });
    api.warmExtras?.(); renderScreen();
  }
  async function setBack() {
    const b = setBefore; if (!b) return; setBefore = null; if (!split.on && b.on) setSplit(true); await playScene(b.now, null, b.scene); split.group = b.group; split.hold = b.hold; if (b.second) { keyArp.second = b.second; if (arpOwn2) arpOwn2.gain.value = b.second.level; } if (!b.on) setSplit(false); apart.who = ''; save(); renderRow(); drawKeys(); renderScreen();
  }
  function rollEditor() { if (typeof ui.roll.who === 'number' && !seen().includes(ui.roll.who)) ui.roll.who = 0; return rollPanel(rollHooks, ui.roll); }
  // A folded group of preset cards. It remembers whether you had it open.
  const foldsOpen = {}; function foldUp(host, what, label, here = false) { const k = what + label, box = el('details', 'px-fold'), inside = el('div', 'px-recipes'); box.open = foldsOpen[k] ?? here; box.ontoggle = () => { if (box.isConnected) foldsOpen[k] = box.open; }; box.append(el('summary', '', label), inside); host.append(box); return inside; }
  const plainDrone = () => fullDrone(Object.assign(droneBase('My drone'), { voicing: 'root', wave: 'sawtooth', unison: 1, cutoff: 1200, q: .8, sub: .2, grit: 0, air: 0, beat: 0, swell: .4, space: .15, osc: { type: 'none', rate: .1, depth: 0 } }));
  function setPicker() {
    const box = el('details', 'dk-again px-sets'), mine = read('phase:drone-sets', []); box.open = !!ui.sets; box.ontoggle = () => { if (box.isConnected) ui.sets = box.open; };
    box.append(el('summary', '', 'Sets of three drones'));
    const group = (label, items) => { if (!items.length) return; const w = el('div', 'px-recipes'); for (const [n, about, load] of items) { const b = button('', load); b.append(el('b', '', n), el('small', '', about)); w.append(b); } box.append(el('p', 'px-label', label), w); };
    group('Your sets', mine.map(x => [x.name, x.drones.filter(Boolean).map(d => d.name).join(' · '), () => loadSet(x.drones, x.name)]));
    for (const [kind, label] of [['good', 'Go well together'], ['rub', 'Fight each other, on purpose']]) group(label, Object.entries(DRONE_SETS).filter(([, x]) => x.kind === kind).map(([n, x]) => [n, x.about, () => loadSet(setFrom(n), n)]));
    return box;
  }
  // One spectrum, kept from page to page of the editor so it never blinks.
  const strip = spectrumStrip({ drones: () => live.map((r, i) => r && drones[i] ? { i, name: drones[i].name, notes: r.notes, tap: r.eng.tap } : null).filter(Boolean), editing: () => ui.drone, synth: () => api.synthTap?.(), song: () => api.songTap?.(), guide: () => api.guide?.('look') });
  function droneEditor() {
    if (!seen().includes(ui.drone)) ui.drone = 0; const box = el('div', 'px-editor'), i = ui.drone, d = drones[i];
    if (made().length > 1) { const line = el('div', 'px-line'); line.append(togetherB = button(allOn() ? '■ Stop all' : '▶ Hear all together', togetherNow, 'primary')); box.append(line); }
    box.append(slotTabs(seen().map(k => drones[k]), i, 'Drone', j => { ui.drone = j; if (!drones[j]) ui.step.drone = 0; renderLab(); }));
    const recipes = (label, use) => { const wrap = el('div', 'px-recipes'); for (const [kind, names] of [...(oldLabDrone() ? [['From before', ['My old drone']]] : []), ...DRONE_KINDS]) { const into = foldUp(wrap, 'drone', kind, names.includes(d?.name)); for (const n of names) { const r = DRONE_PRESETS[n] || { about: 'The sound you left in the old drone maker.' }; const b = button('', () => use(n), d?.name === n ? 'on' : ''); b.append(el('b', '', n), el('small', '', r.about)); into.append(b); } } const h = el('div', 'px-line'); h.append(el('span', 'px-label', label)); return [h, wrap]; };
    const start = (made, name) => { stash(i); const old = d && clone(d), root = null; if (live[i]) droneOff(i, true); drones[i] = made; ui.step.drone = 0; save(); renderRow(); drawKeys(); void droneOn(i, root, true).then(renderLab); renderLab();
      if (old && needsSave('drone', old)) nudge('Replaced “' + old.name + '”, which wasn’t saved.', [['↶ Undo', () => { const on = live[i]; if (on) droneOff(i, true); drones[i] = fullDrone(old); save(); renderRow(); renderLab(); drawKeys(); if (on) void droneOn(i, null, true); }]]); };
    const mineList = () => { const list = read('phase:drone-presets', []); if (!list.length) return []; const w = el('div', 'px-chips'); w.append(el('span', 'px-label', 'Drones you saved'), ...list.map(x => dateChip(x, () => { const { when, ...rest } = clone(x); start(Object.assign(fullDrone(rest), { name: x.name.slice(0, 40), saved: x.name })); }, 'chip'))); return [w]; };
    if (!d) { const line = el('div', 'px-line'); line.append(button('＋ Start with a plain drone', () => start(plainDrone()), 'primary'), button('🎲 Roll one that fits', () => openRoll(i))); box.append(line, ...mineList(), ...recipes('Or start from a preset', n => start(madeFrom(n))), setPicker()); return box; }
    const upd = (fn, glide) => { if (drones[i] !== d) { renderLab(); return; } fn(d); ui.touched.add(i); save(); droneRefresh(i, glide); renderRow(); sayBeat(); tell(); }, show = () => setTimeout(renderLab, 0);
    // Touching a pulse, movement or arp control always does something: it switches its section on. The page redraws after the finger lifts.
    let late = false; const lateShow = () => { if (late) return; late = true; addEventListener('pointerup', () => { late = false; show(); }, { once: true }); };
    const pulse = fn => { const was = d.pulse.on; upd(x => { fn(x.pulse); x.pulse.on = true; }); if (!was) lateShow(); }, arp = fn => { const was = d.arp.on; upd(x => { fn(x.arp); x.arp.on = true; delete x.arp.preset; }); if (!was) lateShow(); };
    const move = fn => { const was = d.osc.type; upd(x => { if (x.osc.type === 'none') x.osc.type = 'filter'; if (!x.osc.depth) x.osc.depth = .5; fn(x.osc); }); if (was === 'none') lateShow(); };
    const nameIn = el('input'); nameIn.value = d.name; nameIn.maxLength = 18; nameIn.onchange = () => upd(x => x.name = nameIn.value.trim() || 'Drone');
    const pct = v => Math.round(v * 100) + '%', sl = (label, k, lo, hi, step, fmt) => slider(label, lo, hi, step, d[k], v => upd(x => x[k] = v), fmt);
    const voices = el('div', 'px-chips');
    const drawVoices = () => { voices.replaceChildren(el('span', 'px-label', 'Your own voicing (semitones from the root, up to 5)'), ...d.voices.map((st, j) => button((st > 0 ? '+' : '') + st + ' ✕', () => { if (d.voices.length > 1) { d.voices.splice(j, 1); upd(() => {}); drawVoices(); } }, 'chip')));
      const add = el('select'); add.append(new Option('＋ add voice', ''), ...[[-12, 'octave below'], [-5, '4th below'], [0, 'unison'], [1, 'half step'], [2, '2nd'], [3, 'minor 3rd'], [4, 'major 3rd'], [5, '4th'], [7, '5th'], [9, '6th'], [10, '♭7'], [11, 'major 7th'], [12, 'octave'], [14, '9th'], [19, '5th above octave'], [24, '2 octaves']].map(([v, t]) => new Option(t + ' (' + v + ')', v)));
      add.disabled = d.voices.length >= 5; add.onchange = () => { if (add.value !== '' && d.voices.length < 5) { d.voices.push(+add.value); upd(() => {}); drawVoices(); } }; voices.append(add); };
    drawVoices();
    const only = d.arp.on && d.arp.only, ownWave = d.arp.sound === 'wave', voice = !ARP_SOUNDS[d.arp.sound], heldOff = 'Silent while Arpeggio only is on', useWave = heldOff, many = droneNotes(d, homeRoot(d)).length > 1;
    const onlyNote = () => { const line = el('div', 'px-line px-only'); line.append(el('p', 'px-hint', 'Arpeggio only is on, so you hear just this drone’s arp. The grey controls shape the held note underneath.'), button('Hear the held note too', () => { upd(x => x.arp.only = false); show(); }), ...(ownWave ? [] : [button('Use these on the arp', () => { upd(x => x.arp.sound = 'wave'); show(); })])); return line; };
    // Beating and Pure tuning need two notes, and those are chosen on another step.
    const oneNote = () => { const line = el('div', 'px-line px-only'); line.append(el('p', 'px-hint', 'This drone plays one note, so there is nothing for it to beat against.'), button('Choose a voicing', () => { ui.step.drone = 0; renderLab(); requestAnimationFrame(() => { const x = [...document.querySelectorAll('details[data-px=drones] .px-choice')].find(n => /^Voicing/.test(n.textContent)); x?.scrollIntoView({ block: 'center' }); x?.classList.add('px-here'); setTimeout(() => x?.classList.remove('px-here'), 2600); }); }, 'primary')); return line; };
    // Sliders that wake up others redraw the page when they leave or reach zero.
    const wakes = (label, k, ...rest) => { const was = d[k] > 0, n = sl(label, k, ...rest), input = n.querySelector('input'); input.addEventListener('input', () => { if ((d[k] > 0) !== was) lateShow(); }); return n; };
    const aud = button(live[i] ? '■ Stop drone' : '▶ Hear drone', () => { live[i] ? droneOff(i) : void droneOn(i); setTimeout(renderLab, 120); }, 'primary');
    const sect = (t, hint) => { const h = el('h4', '', t); if (hint) h.append(el('small', '', hint)); return h; };
    const bar = el('div', 'px-line dk-bar'); const told = el('span', 'px-told'), tell = () => { const open = needsSave('drone', d); told.textContent = open ? '● not saved yet' : '✓ saved'; told.classList.toggle('open', open); }; tell(); bar.append(aud, told);
    function morePulse() {
      const q = d.pulse, more = el('details', 'dk-more'), grid = el('div', 'px-editor'), ramp = RAMPS[q.ramp], now = [q.trig !== 'clock' && 'follows the ' + q.trig, q.ramp !== 'none' && 'ramp', q.euclid && q.k + ' in ' + q.n, q.chance < 1 && 'chance'].filter(Boolean).join(' · ');
      more.append(el('summary', '', 'More rhythm: ramps, uneven patterns, drums' + (now ? ' (' + now + ')' : ''))); more.open = ui.morePulse; more.ontoggle = () => { if (more.isConnected) ui.morePulse = more.open; };
      grid.append(choice('What fires the pulse', [['clock', 'Steady clock'], ['kick', 'Kick in your beat'], ['snare', 'Snare in your beat'], ['hat', 'Hi-hat in your beat']], q.trig, v => { pulse(x => x.trig = v); if (v !== 'clock' && !beatRun.beat) void beatsToggle('beat'); show(); }),
        choice('Slowly move', Object.entries(RAMPS).map(([k, [n]]) => [k, n]), q.ramp, v => { pulse(x => { x.ramp = v; if (v !== 'none') x.to = RAMPS[v][4]; }); show(); }));
      if (ramp[1] != null) grid.append(slider('Heads toward', ramp[1], ramp[2], ramp[3], clamp(q.to, ramp[1], ramp[2]), v => pulse(x => x.to = v)), slider('Over how many pulses', 2, 64, 1, q.over, v => pulse(x => x.over = v)), choice('Then', [['bounce', 'Come back again'], ['loop', 'Jump back and repeat'], ['once', 'Stay there']], q.mode, v => pulse(x => x.mode = v)));
      grid.append(toggle('Uneven pattern (spread some hits over some steps)', q.euclid, v => { pulse(x => { x.euclid = v; delete x.hits; delete x.hitsName; }); show(); }));
      if (q.euclid) grid.append(slider('Hits', 1, 16, 1, q.k, v => pulse(x => x.k = v)), slider('Steps', 2, 16, 1, q.n, v => pulse(x => x.n = v)), slider('Start at step', 0, 15, 1, q.rot, v => pulse(x => x.rot = v), v => +v + 1));
      grid.append(slider('Chance each pulse plays', 0, 1, .01, q.chance, v => pulse(x => x.chance = v), pct)); more.append(grid); return more;
    }
    // Why it moves: the nearest harmonics of two voices drift in and out of step.
    const beatText = el('p', 'px-hint dk-beat'), sayBeat = () => {
      const root = live[i]?.root ?? homeRoot(d), notes = ordered(droneNotes(d, root), root), f = notes.map((m, j) => droneFreq(m, root, d.pure) + (j ? d.beat * j : 0)), out = [];
      for (let b = 1; b < f.length; b++) { let best = { d: 1e9 }; for (let m = 1; m <= 6; m++) for (let n = 1; n <= 6; n++) { const x = Math.abs(m * f[0] - n * f[b]); if (x < best.d - 1e-6) best = { d: x }; } out.push(noteName(notes[0]) + '–' + noteName(notes[b]) + (best.d < .01 ? ': locked' : best.d > 12 ? ': rough' : ': ' + best.d.toFixed(2) + ' beats a second')); }
      beatText.textContent = out.length ? 'Beating you can hear: ' + out.join(' · ') + '.' : 'One note has nothing to beat against. Pick a voicing with two or more.'; };
    sayBeat();
    const saver = savePanel({ what: 'drone', name: d.name, done: !needsSave('drone', d), save(name) { d.name = name.slice(0, 40); d.saved = name; const list = read('phase:drone-presets', []); write('phase:drone-presets', [{ ...clone(d), saved: undefined, name, when: Date.now() }, ...list]); ui.touched.delete(i); save(); renderRow(); }, list: () => read('phase:drone-presets', []) });
    const nextEmpty = seen().find(k => !drones[k]), after = el('div', 'px-line');
    if (nextEmpty != null) after.append(button('Next: make drone ' + (nextEmpty + 1), () => { ui.drone = nextEmpty; ui.step.drone = 0; renderLab(); }, 'primary'));
    if (drones.filter(Boolean).length > 1) after.append(button('💾 Save them as a set', () => api.library?.('dset')));
    after.append(button('Play it on the keys', () => { split.sel = i; api.view('play'); setSplit(true); }), button('Go to Play', () => api.view('play')));
    const S = [['Presets', []], ['Notes', []], ['Sound', []], ['Movement', []], ['Pulse', []], ['Space', []], ['Save', []]], add = (n, ...nodes) => S[n][1].push(...nodes);
    add(0, button('🎲 Roll one that fits what’s playing', () => openRoll(i)), ...mineList(), ...recipes('Swap this drone for', n => start(madeFrom(n))), setPicker());
    add(2, 
      sl('Intensity · opens everything at once', 'intensity', 0, 1, .01, pct), slider('Volume', 0, 1, .01, QUICK.level[1].get(d), v => upd(x => QUICK.level[1].set(x, v)), pct)
); add(1, ...(split.roots[i] != null && !d.ride ? [(() => { const l = el('div', 'px-line px-only'); l.append(el('p', 'px-hint', 'It stays on ' + noteName(placedOn(i)) + ', the note you gave it.'), button('Let it follow ' + (d.follow ? 'the key' : 'its own setting') + ' again', () => { split.roots[i] = null; save(); if (live[i]) void droneOn(i, null, true); renderRow(); show(); })); return l; })()] : []), choice('Voicing', Object.entries(DRONE_VOICINGS).map(([k, [n]]) => [k, n]), d.voicing, v => { upd(x => x.voicing = v, .25); show(); }),
      choice('Root note follows', [['key', 'The song’s key'], ['chords', 'Your chords · moves with each one'], ['synth', 'The synth note you play'], ['fixed', 'Nothing · stays on one note']], d.ride ? 'chords' : d.chase ? 'synth' : d.follow ? 'key' : 'fixed', v => { upd(x => { x.chase = v === 'synth'; x.ride = v === 'chords'; x.follow = v !== 'fixed'; }); split.roots[i] = null; save(); if (live[i]) { live[i].root = noteFor(i); droneRefresh(i, .3); } show(); }),
      d.follow ? choice('Octave', [[1, '1 · deep'], [2, '2 · bass'], [3, '3 · middle'], [4, '4 · high'], [5, '5 · very high']], d.octave, v => { if (live[i]) live[i].root += 12 * (+v - d.octave); upd(x => x.octave = +v, .2); drawKeys(); })
        : choice('Fixed root note', Array.from({ length: 37 }, (_, k) => [24 + k, noteName(24 + k)]), d.note, v => { d.note = +v; split.roots[i] = null; if (live[i]) live[i].root = +v; upd(() => {}, .2); }),
      ...(d.ride ? [el('p', 'px-hint', 'It moves when you play a ♯ chord pad on Play, or with a chord preset’s own progression. When you turn the chords off it goes back to the root of your key.')] : []), ...(d.follow ? [choice('Sits on', [[0, 'The root'], [1, 'Half step up (tense)'], [2, '2nd / 9th'], ['third', '3rd that fits the key'], [5, '4th'], [6, 'Tritone (tense)'], [7, '5th'], [10, '♭7th'], [11, 'Major 7th']], d.shift, v => { const m = placedOn(i), was = shiftOf(d); upd(x => { x.shift = v === 'third' ? v : +v; }); if (m != null) place(i, m + shiftOf(drones[i]) - was); if (live[i]) void droneOn(i, null, true); save(); show(); })] : []),
      sl('Glide between keys (s)', 'glide', 0, 3, .01), ...(d.voicing === 'own' ? [voices, toggle('3rd follows the key (minor or major)', d.third, v => upd(x => x.third = v))] : []),
); add(2, ...(only ? [onlyNote()] : []), dim(choice('Wave', Object.entries(DRONE_WAVES).map(([k, [n]]) => [k, n]), d.wave, v => upd(x => x.wave = v)), only && !ownWave, useWave),
      dim(slider('Brightness · cutoff (Hz)', 0, 1, .001, Math.log(d.cutoff / 80) / Math.log(100), v => upd(x => x.cutoff = Math.round(80 * 100 ** v)), v => Math.round(80 * 100 ** v)), only && voice && d.osc.type !== 'filter', 'A synth voice brings its own brightness. Set Oscillation to Filter sweep to use this'), dim(sl('Resonance', 'q', .5, 14, .1), only && !ownWave, useWave),
      dim(sl('Grit · overdrive', 'grit', 0, 1, .01, pct), only, heldOff), dim(slider('Sub · weight underneath', 0, 1, .01, QUICK.sub[1].get(d), v => upd(x => QUICK.sub[1].set(x, v)), pct), only, heldOff), dim(sl('Air · breath and noise', 'air', 0, 1, .01, pct), only, heldOff),
); add(3, ...(only ? [onlyNote()] : []), dim(choice('Thickness (stacked copies)', [[1, '1'], [2, '2'], [3, '3']], d.unison, v => { upd(x => x.unison = +v); show(); }), only && !ownWave, useWave), dim(sl('Width · stereo and detune', 'width', 0, 1, .01, pct), only && !ownWave || d.unison < 2, only && !ownWave ? useWave : 'Set Thickness to 2 or 3 first'),
      ...(many ? [] : [oneNote()]), dim(toggle('Pure tuning (voices lock, no slow beating)', d.pure, v => upd(x => x.pure = v, .2)), !many || only && voice, many ? 'A synth voice keeps its own tuning' : 'Needs two notes'), dim(sl('Beating between voices (Hz)', 'beat', 0, 4, .01), only || !many, many ? heldOff : 'Needs two notes'), ...(many ? [beatText] : []), dim(sl('Wander · slow drift', 'wander', 0, 1, .01, pct), only && voice, 'A synth voice doesn’t drift'),
      choice('Oscillation', [['none', 'Still'], ['filter', 'Filter sweep'], ['vibrato', 'Vibrato (pitch)'], ['tremolo', 'Tremolo (volume)'], ['pan', 'Pan left-right']], d.osc.type, v => { upd(x => setOsc(x, v)); show(); }), ...(only && voice && d.osc.type === 'vibrato' ? [el('p', 'px-hint', 'Vibrato can’t bend a synth voice from here. Use Vibrato depth in that voice, or pick another Oscillation.')] : []),
      choice('Oscillation lasts', [...(d.osc.type === 'vibrato' || d.osc.free ? [['0', d.osc.free ? 'Its own speed, off the beat' : 'Its own speed']] : []), ...MOTIONS], String(d.osc.sync || 0), v => { move(o => { o.sync = v; delete o.snap; if (v !== '0') delete o.free; }); syncMotion(i); show(); }),
      ...((d.osc.sync && d.osc.sync !== '0') || !(d.osc.type === 'vibrato' || d.osc.free) ? [] : [slider('Oscillation rate (Hz)', .02, 12, .01, d.osc.rate, v => move(o => o.rate = v))]), slider('Oscillation depth', 0, 1, .01, d.osc.depth, v => move(o => o.depth = v), pct),
); add(4, toggle('Pulse and arp start again on every bar', d.barLock, v => upd(x => x.barLock = v)), toggle('Pulse in time with the song', d.pulse.on, v => { upd(x => x.pulse.on = v); }), choice('Pulse every', DIVS.map(([t, v]) => [v, t]), d.pulse.div, v => { pulse(q => q.div = +v); show(); }),
      slider('Gate · lower = bigger gap', .05, 1, .01, d.pulse.gate, v => pulse(q => q.gate = v), pct), slider('Pulse attack (s)', .001, .6, .001, d.pulse.attack, v => pulse(q => q.attack = v)), slider('Pulse decay (s)', .005, 1.5, .005, d.pulse.decay, v => pulse(q => q.decay = v)), slider('Pulse depth', 0, 1, .01, d.pulse.depth, v => pulse(q => q.depth = v), pct), morePulse(),
      sect('An arp inside this drone', 'separate from your main arp'), toggle('Arpeggiate the drone’s notes', d.arp.on, v => { upd(x => x.arp.on = v); show(); }), toggle('Arpeggio only (no held drone)', d.arp.only, v => { arp(a => a.only = v); show(); }),
      choice('Arp rate', ARP_DIVS.map(([t, v]) => [v, t]), d.arp.div, v => { arp(a => a.div = +v); show(); }), choice('Arp pattern', ARP_PATTERNS, d.arp.pattern, v => { arp(a => a.pattern = v); show(); }), choice('Arp octaves', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], d.arp.oct, v => { arp(a => a.oct = +v); show(); }), soundChoice('Arp voice', d.arp.sound, true, v => { arp(a => arpWears(a, v)); show(); }),
      slider('Arp note length', .1, 1, .01, d.arp.gate, v => arp(a => a.gate = v), pct), slider('Arp volume', 0, 1, .01, d.arp.level, v => arp(a => a.level = v), pct),
); add(5, wakes('Reverb', 'space', 0, 1, .01, pct), dim(sl('Room size (s)', 'size', 1, 9, .5), !(d.space > 0), 'Turn Reverb up first'), wakes('Echo', 'echo', 0, 1, .01, pct), dim(choice('Echo time', DIVS.map(([t, v]) => [v, t]), d.echoDiv, v => upd(x => x.echoDiv = +v)), !(d.echo > 0), 'Turn Echo up first'),
      sl('Duck · dips under your synth notes', 'duck', 0, 1, .01, pct), ...(only ? [onlyNote()] : []), dim(sl('Swell in (s) · heard when it starts', 'swell', .01, 8, .01), only, heldOff), sl('Fade out (s) · the last note, arp note or pulse dies away when it stops', 'release', .05, 8, .01),
      sect('Room for the synth', tame ? 'all drones' : 'only works with Taming on, in 🎚 Mix'), slider('How far drones step back where your synth note is', 0, 1, .01, fit.room, v => setFit(() => { fit.room = v; }), pct), toggle('Keep the room all the time, not only while the synth plays', fit.always, v => setFit(() => { fit.always = v; })),
); add(6, saver, after, button('Delete drone ' + (i + 1), () => { if (!confirm('Delete "' + d.name + '"?')) return; droneOff(i); drones[i] = null; if (split.sel === i) { split.sel = Math.max(0, drones.findIndex(Boolean)); if (split.on && !cur()) setSplit(false); } save(); renderLab(); renderRow(); drawKeys(); }, 'danger'));
    box.append(strip, bar, ...stepper('drone', S)); strip.wake(); box.addEventListener('pointerdown', e => { if (e.target.closest('input,select') && !strip.contains(e.target)) { strip.touch(true); addEventListener('pointerup', () => strip.touch(false), { once: true }); addEventListener('pointercancel', () => strip.touch(false), { once: true }); } }); return box;
  }
  // Hear the arp without leaving Lab. It holds the key's root until you stop it.
  let demoId = null;
  function arpDemo(on) { if (demoId != null) { keyArpUp('demo', true); demoId = null; } if (on) { demoId = 'demo'; const m = 36 + key().root; void sound().then(() => { if (demoId === 'demo') keyArpDown('demo', m); }).catch(e => api.status?.(e.message)); } }
  window.addEventListener('phase-tab', e => { if (demoId != null) { arpDemo(false); } });
  function arpEditor() {
    const box = el('div', 'px-editor'), pct = v => Math.round(v * 100) + '%', told = el('span', 'px-told'), tell = () => { const open = needsSave('arp'); told.textContent = open ? '● not saved yet' : '✓ ' + (keyArp.name || 'plain arp'); told.classList.toggle('open', open); }, touch = () => { ui.touched.add('arp'); save(); tell(); }, upd = fn => { fn(); arpNext = -1; touch(); renderRow(); }, show = () => setTimeout(renderLab, 0), own = keyArp.voice !== 'synth', drawn = patterns.find(p => p.id === keyArp.pattern);
    const bar = el('div', 'px-line dk-bar'); bar.append(button(demoId != null ? '■ Stop' : '▶ Hear arp', () => { arpDemo(demoId == null); show(); }, 'primary'), told); tell();
    const cards = el('div', 'px-recipes'), kinds = {}; for (const [n, t] of Object.entries(ARP_THEMES)) { const kind = t.div >= .5 ? 'Slow and wide' : n === 'Your own synth' || t.div < .2 || (t.fade ?? 1.5) < 1 ? 'Driving' : 'Rolling'; kinds[kind] ||= foldUp(cards, 'arp', kind, Object.entries(ARP_THEMES).some(([m, x]) => m === keyArp.name && x === t)); const b = button('', () => { swapArp(1, '1f:' + n, themeArp(n)); if (demoId == null) arpDemo(true); show(); }, keyArp.name === n ? 'on' : ''); b.append(el('b', '', n), el('small', '', t.about)); kinds[kind].append(b); if (keyArp.name === n) kinds[kind].parentNode.open = true; }
    const mine = savedArps(), chips = el('div', 'px-chips'); if (mine.length) chips.append(el('span', 'px-label', 'Arps you saved'), ...mine.map(a => dateChip(a, () => { swapArp(1, '1s:' + a.name, a); if (demoId == null) arpDemo(true); show(); }, 'chip' + (a.name === keyArp.name ? ' on' : ''))));
    const sh = (label, k, lo, hint) => slider(label, lo, 1, .01, keyArp.shape[k], v => { keyArp.shape[k] = v; touch(); }, pct);
    const voice = [soundChoice('Voice', keyArp.voice, false, v => { setArpVoice(v); ui.touched.add('arp'); show(); }), ...(own ? [slider('Volume', 0, 1.5, .01, keyArp.level, v => { keyArp.level = v; arpOwn?.gain.setTargetAtTime(v, now(), .02); touch(); }, pct),
      sh('Darker · brighter', 'bright', -1), sh('Resonance', 'res', 0), sh('Fade in', 'attack', 0), sh('Longer tail', 'release', 0), sh('Echo', 'echo', 0), sh('Reverb', 'verb', 0),
      el('p', 'px-hint', 'With a voice of its own, the arp is recorded as sound beside your drones, so its notes can’t be edited later. The Drone slider on Play sets its level too.')]
      : [el('p', 'px-hint', 'This arp started from your synth’s sound. Change the synth and the arp keeps this one. Until then, takes record its notes so you can edit them (with Latch on, it is recorded as sound instead). To shape the arp by itself, give it its own copy.'), button('Give the arp its own copy of my synth', () => { keyArp.copy = api.getPatch(); forget(); setArpVoice('copy'); ui.touched.add('arp'); show(); })])];
    // Pattern page
    const use = id => { upd(() => { keyArp.pattern = id; }); show(); }, picks = el('div', 'px-chips'); picks.append(...ARP_PATTERNS.map(([id, t]) => button(t, () => use(id), 'chip' + (id === keyArp.pattern ? ' on' : ''))));
    const maker = [el('p', 'px-hint', 'The pattern grid is the same one everywhere: here, in Build, and in every pattern menu.')], make = patternButtons({ arp: 1 }, ARP_PATTERNS.find(x => x[0] === keyArp.pattern)?.[1] || 'this one');
    const chords = [['none', 'Just that note'], ['power', 'Root, 5th, octave'], ['triad', 'Triad in key'], ['seventh', '7th in key'], ['ninth', '9th in key'], ['sus2', 'Sus2'], ['sus4', 'Sus4']];
    const feel = [choice('Speed', ARP_DIVS.map(([t, v]) => [v, t]), keyArp.div, v => upd(() => keyArp.div = +v)), choice('Climb through octaves', [[1, '1'], [2, '2'], [3, '3']], keyArp.oct, v => upd(() => keyArp.oct = +v)),
      choice('One key plays', chords, keyArp.fill ? keyArp.chord : 'none', v => upd(() => { keyArp.fill = v !== 'none'; if (keyArp.fill) keyArp.chord = v; })), slider('Note length', .1, 1, .01, keyArp.gate, v => { keyArp.gate = v; touch(); }, pct), slider('Swing', 0, .6, .01, keyArp.swing, v => { keyArp.swing = v; touch(); }, pct),
      slider('Last note fades out (s) · 0 is off', 0, 6, .05, keyArp.fade, v => { keyArp.fade = v; touch(); }), toggle('Keep to the bar lines', keyArp.barLock, v => upd(() => keyArp.barLock = v))];
    const s2 = keyArp.second, two = [el('p', 'px-hint', 'A second arp plays on the same keys, with its own sound and rhythm. Pick one that moves at a different speed, or in another octave.'), arpMenu(true), ...(s2 ? secondControls(s2, show) : [])];
    const after = el('div', 'px-line'); after.append(button('Play it now', () => { if (!keyArp.on) setKeyArp(true); api.view('play'); }, 'primary'), button('Reset to a plain arp', () => { const old = savableArp(); loadArp(ARP_BLANK); nudge('Arp reset.', [['↶ Undo', () => loadArp(old)]]); }));
    box.append(bar, ...stepper('arp', [['Presets', [button('🎲 Roll one that fits what’s playing', () => openRoll('arp')), chips, el('p', 'px-label', 'Ready-made arps'), cards]], ['Voice', voice], ['Pattern', [picks, make, ...maker]], ['Feel', feel], ['2nd arp', two], ['Save', [savePanel({ what: 'arp', name: keyArp.name || 'My arp', done: !needsSave('arp'), save: storeArp, list: () => [...savedArps(), ...Object.keys(ARP_THEMES).map(name => ({ name }))] }), after]]])); return box;
  }
  function chordEditor() {
    const box = el('div', 'px-editor'), i = ui.chord, d = chords[i];
    box.append(slotTabs(chords, i, 'Chords', j => { ui.chord = j; renderLab(); }));
    if (!d) {
      let pick = 'Neo-soul 7ths';
      box.append(el('p', 'px-hint', 'A chord preset turns the pads into chords in your key: each pad plays the chord built on its note. Start from a recipe.'),
        choice('Recipe', Object.keys(CHORD_PRESETS).map(n => [n, n]), pick, v => pick = v),
        button('Create chord preset ' + (i + 1), () => { const r = clone(CHORD_PRESETS[pick]); chords[i] = Object.assign(chordBase(pick), r, { seq: Object.assign(chordBase().seq, r.seq || {}) }); save(); renderLab(); renderRow(); }, 'primary'));
      return box;
    }
    const upd = (fn, rebuild) => { fn(d); save(); if (activeChord === i && rebuild) { chordDeactivate(); chordActivate(i); } renderRow(); };
    const nameIn = el('input'); nameIn.value = d.name; nameIn.maxLength = 18; nameIn.onchange = () => upd(x => x.name = nameIn.value.trim() || 'Chords');
    const degs = el('div', 'px-chips');
    const drawDegs = () => { degs.replaceChildren(el('span', 'px-label', 'Progression (scale degrees)'), ...d.seq.degrees.map((g, j) => button(ROMAN[g - 1] + ' ✕', () => { if (d.seq.degrees.length > 1) { d.seq.degrees.splice(j, 1); upd(() => {}); drawDegs(); } }, 'chip')));
      const add = el('select'); add.append(new Option('＋ add chord', ''), ...ROMAN.map((r, k) => new Option(r, k + 1)));
      add.onchange = () => { if (add.value && d.seq.degrees.length < 16) { d.seq.degrees.push(+add.value); upd(() => {}); drawDegs(); } }; degs.append(add); };
    drawDegs();
    // One page per chord note: its voice, how it plays, and where it sits.
    const eachPage = () => {
      const names = PART_NAMES[d.type] || PART_NAMES.triad, j = Math.min(ui.part, names.length - 1), p = partOf(d, j), set = (k, v) => { d.parts = names.map((_, n) => ({ ...(d.parts?.[n] || {}) })); d.parts[j][k] = v; save(); if (each.made.has(j)) partVoice(j, d); }, again = () => setTimeout(renderLab, 0), tabs = el('div', 'px-tabs');
      names.forEach((n, k) => { const q = partOf(d, k), b = button('', () => { ui.part = k; renderLab(); }, k === j ? 'on' : ''); b.append(el('b', '', n), el('small', '', q.mode === 'off' ? 'off' : (q.sound ? soundName(q.sound) : 'chord sound') + (q.mode === 'pulse' ? ' · ' + divName(q.div) : ''))); b.setAttribute('aria-pressed', String(k === j)); tabs.append(b); }); tabs.classList.add('ch-parts');
      return [tabs, soundChoice(names[j] + ' voice', p.sound, false, v => { set('sound', v); again(); }, ['', 'The chord’s own sound']),
        choice('How it plays', [['hold', 'Holds'], ['pulse', 'Pulses'], ['once', 'Once, short'], ['off', 'Silent']], p.mode, v => { set('mode', v); if (v === 'off' && each.made.has(j)) partStop(each.made.get(j), now()); again(); }),
        ...(p.mode === 'pulse' ? [choice('Pulse every', DIVS.map(([t, v]) => [v, t]), p.div, v => { set('div', +v); const m = each.made.get(j); if (m) m.next = -1; again(); })] : []), ...(['pulse', 'once'].includes(p.mode) ? [slider('Note length', .05, 1, .01, p.gate, v => set('gate', v), v => Math.round(v * 100) + '%')] : []),
        choice('Comes in', [[0, 'With the chord'], [.25, '¼ beat later'], [.5, '½ beat later'], [1, '1 beat later'], [2, '2 beats later']], p.wait, v => set('wait', +v)), choice('Octave', [[-2, '2 down'], [-1, '1 down'], [0, 'As written'], [1, '1 up'], [2, '2 up']], p.octave, v => set('octave', +v)),
        slider('Volume', 0, 1, .01, p.level, v => set('level', v), v => Math.round(v * 100) + '%'), slider('Left · right', -1, 1, .05, p.pan, v => set('pan', v), v => Math.abs(v) < .03 ? 'middle' : Math.round(Math.abs(v) * 100) + '% ' + (v < 0 ? 'left' : 'right'))];
    };
    const lab = (t, n) => { const l = el('label', 'px-choice'); l.append(el('span', 'px-label', t), n); return l; };
    box.append(lab('Button name', nameIn), button(activeChord === i ? '■ Turn off on Play' : '▶ Use on Play', () => { chordActivate(i); renderLab(); }, 'primary'),
      choice('Chord type', [['triad', 'Triads'], ['seventh', '7ths'], ['ninth', '9ths'], ['add9', 'add9'], ['sus2', 'sus2'], ['sus4', 'sus4'], ['power', 'Power (root + 5th)']], d.type, v => { upd(x => x.type = v); if (d.each) renderLab(); }),
      choice('Sound', Object.entries(CHORD_SOUNDS).map(([k, v]) => [k, v[0]]), d.sound, v => upd(x => x.sound = v, true)),
      choice('Octave', [[2, '2 · low'], [3, '3 · middle'], [4, '4 · high'], [5, '5 · bright']], d.octave, v => upd(x => x.octave = +v)),
      toggle('Smooth voice leading (each chord moves as little as possible)', d.smooth, v => upd(x => x.smooth = v)),
      choice('Which pads play chords', [['top', 'Top rows: chords · bottom row: bass'], ['all', 'Every pad']], d.zone, v => upd(x => x.zone = v)),
      toggle('Every chord pad also plays its bass note', d.withBass, v => upd(x => x.withBass = v)),
      el('h4', '', 'The notes'), toggle('Give each note its own voice and rhythm', d.each, v => { upd(x => x.each = v, true); renderLab(); }), ...(d.each ? eachPage() : [
      choice('Style', [['hold', 'Hold'], ['strum', 'Strum'], ['stab', 'Stab'], ['pulse', 'Pulse'], ['arp', 'Arpeggiator']], d.style, v => { upd(x => x.style = v); setTimeout(renderLab, 0); }),
      dim(choice('Pulse / arpeggio rate', DIVS.map(([t, v]) => [v, t]), d.rate, v => upd(x => x.rate = +v)), !['pulse', 'arp'].includes(d.style), 'Set Style to Pulse or Arpeggiator first'),
      dim(choice('Arpeggio pattern', [['up', 'Up'], ['down', 'Down'], ['updown', 'Up-down'], ['random', 'Random']], d.arp, v => upd(x => x.arp = v)), d.style !== 'arp', 'Set Style to Arpeggiator first'),
      dim(choice('Arpeggio octaves', [[1, '1'], [2, '2'], [3, '3']], d.arpOct, v => upd(x => x.arpOct = +v)), d.style !== 'arp', 'Set Style to Arpeggiator first'),
      dim(slider('Gate (note length)', .1, 1, .01, d.gate, v => upd(x => x.gate = v)), !['pulse', 'arp'].includes(d.style), 'Set Style to Pulse or Arpeggiator first'), dim(slider('Strum speed (ms between strings)', 5, 120, 1, d.strumMs, v => upd(x => x.strumMs = v), v => Math.round(v)), d.style !== 'strum', 'Set Style to Strum first')]),
      el('h4', '', 'Sequence'),
      toggle('Play a progression by itself when the button is on', d.seq.on, v => { upd(x => x.seq.on = v, true); setTimeout(renderLab, 0); }), degs,
      dim(choice('Each chord lasts', [[1, '1 beat'], [2, '2 beats'], [4, '1 bar (4 beats)'], [8, '2 bars']], d.seq.beats, v => upd(x => x.seq.beats = +v)), !d.seq.on, 'Turn on the progression first'),
      el('h4', '', 'Level'), slider('Volume', 0, 1, .01, d.level, v => upd(x => x.level = v, true)), slider('Space (reverb)', 0, 1, .01, d.space, v => { d.space = v; save(); if (activeChord === i) core?.chordVerb.set('mix', v); }),
      button('Delete chord preset ' + (i + 1), () => { if (!confirm('Delete "' + d.name + '"?')) return; if (activeChord === i) chordDeactivate(); chords[i] = null; save(); renderLab(); renderRow(); }, 'danger'));
    return box;
  }
  function beatEditor() {
    const box = el('div', 'px-editor');
    const upd = (fn, refit) => { fn(); if (refit) fitPattern(); save(); renderRow(); };
    const grid = el('div', 'px-grid');
    const drawGrid = () => {
      const n = stepsPerBar(), spb = stepsPerBeat(); grid.style.setProperty('--px-steps', n); grid.replaceChildren();
      for (const r of ['hat', 'snare', 'kick']) {
        grid.append(el('span', 'px-label', r === 'hat' ? 'Hat' : r === 'snare' ? 'Snare' : 'Kick'));
        beats[r].slice(0, n).forEach((v, s) => { const c = button('', () => { beats[r][s] = beats[r][s] ? 0 : 1; save(); drawGrid(); }, 'px-cell' + (v ? ' on' : '') + (s % spb === 0 ? ' beat' : '')); c.setAttribute('aria-label', r + ' step ' + (s + 1)); c.setAttribute('aria-pressed', String(!!v)); grid.append(c); });
      }
    };
    fitPattern(); drawGrid();
    box.append(el('p', 'px-hint', 'The metronome and the beat follow the song tempo (BPM in Takes). When a loop or recording is running they restart on every pass, so beat 1 stays on beat 1.'),
      choice('Pattern', Object.keys(BEAT_PRESETS).map(n => [n, n]), beats.name, v => { Object.assign(beats, clone(BEAT_PRESETS[v]), { name: v }); fitPattern(); save(); renderLab(); renderRow(); }),
      grid,
      choice('Steps', [[8, 'Eighth notes'], [16, 'Sixteenth notes']], beats.res, v => upd(() => { const old = clone(beats), spbOld = old.res === 16 ? 4 : 2; beats.res = +v; const spbNew = +v === 16 ? 4 : 2; for (const r of ['kick', 'snare', 'hat']) beats[r] = Array.from({ length: beats.meter * spbNew }, (_, i) => (i * spbOld) % spbNew === 0 ? old[r][(i * spbOld) / spbNew] || 0 : 0); drawGrid(); }, false)),
      (() => { const w = choice('Time signature (for the whole song)', [['', '']], '', () => {}), pick = w.querySelector('select'); pick.innerHTML = signatureOptions(signatureOf(songInfo())); pick.onchange = () => { try { takes?.()?.setSignature(pick.value); } catch (e) { api.status?.(e.message); } renderLab(); }; return w; })(),
      slider('Swing', 0, .6, .01, beats.swing, v => upd(() => beats.swing = v)), slider('Beat volume', 0, 1, .01, beats.level, v => upd(() => beats.level = v)), slider('Click volume', 0, 1, .01, beats.click, v => upd(() => beats.click = v)),
      (() => { const r = el('div', 'px-line'); r.append(button(beatRun.beat ? '■ Stop beat' : '▶ Play beat', () => beatsToggle('beat').then(renderLab), 'primary'), button(beatRun.click ? '■ Stop click' : '♩ Click', () => beatsToggle('click').then(renderLab))); return r; })());
    return box;
  }
  const labBox = el('div', 'px-lab');
  // Hear a take while editing: its notes play through the voice you are changing.
  function livePanel() {
    const bar = el('div', 'px-live'), rec = takes?.(), list = rec?.takeList?.() || [];
    const pick = el('select'); pick.setAttribute('aria-label', 'Take to loop while you edit');
    if (!list.length) pick.append(new Option('No takes yet: record one in Play', ''));
    for (const t of list) pick.append(new Option(t.name, t.id));
    bar.append(el('span', 'px-label', 'Edit while a take plays'), pick,
      button('▶ Loop it', async () => { try { await rec.playLiveTake(pick.value); } catch (e) { api.status?.(e.message); } }, 'primary'),
      button('■ Stop', () => rec?.stopTransport?.()));
    bar.title = 'The take loops with the guitar, and its notes play through the voice you are editing, so every change is heard right away.';
    return bar;
  }
  // Lab → Moves
  const mv = Object.assign({ who: 0, key: 'intensity', snap: '.25', quiet: false }, read('phase:moves-panel', {}), { sel: -1, armed: false, undo: [], brush: {} });
  const freshKey = who => who === 'arp' ? 'note' : who === 'synth' ? 'cutoff' : 'intensity'; if (!['arp', 'synth'].includes(mv.who) && !SEATS.includes(mv.who)) mv.who = 'synth'; if (!Object.hasOwn(controls(mv.who), mv.key)) mv.key = freshKey(mv.who);
  let mvSong = null;
  const inKey = (lo, hi) => { const k = key(), sc = harmonyOf(k.scale); return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter(m => sc.includes(((m - k.root) % 12 + 12) % 12)); };
  function movesEditor() {
    const id = moves(); if (mvSong !== id) { mvSong = id; mv.undo = []; mv.sel = -1; } if (Number.isInteger(mv.who) && !drones[mv.who]) { mv.who = drones.findIndex(Boolean); if (mv.who < 0) { mv.who = 'synth'; mv.key = 'cutoff'; } }
    const rec = () => takes?.(), keep = () => write('phase:moves-panel', { who: mv.who, key: mv.key, snap: mv.snap, quiet: mv.quiet }), hasLane = (who, k) => moves().lanes.some(l => l.who === who && l.key === k && l.pts.length);
    const start = who => { if (who === 'synth') return; if (who === 'arp') { if (!hasLane('arp', 'note') && !keyArpHeld.size) helped.note ||= 36 + key().root; } else if (!live[who] && !hasLane(who, 'on')) { helped.drone = who; return droneOn(who, null, true); } };
    const base = (who, k) => { if (who === 'synth') return controls(who)[k].get(api.getPatch()); if (who === 'arp') return k === 'note' ? helped.note || 0 : getPath(keyArp, controls(who)[k].path); const d = drones[who]; if (k === 'on') return live[who] && !hasLane(who, 'on') ? 1 : 0; if (k === 'root') return live[who]?.mine ?? live[who]?.root ?? homeRoot(d); const c = controls(who)[k], v = getPath(d, c.path); return typeof v === 'boolean' ? +v : c.from ? c.from(v) : v; };
    return movesPanel({
      recorder: rec, info: songInfo, moves, controls, base, saveMoves: () => { rec()?.saveMoves(); keep(); renderMovesChip(); }, setMoves: m => { movesNow = mvSong = m; rec()?.setMoves(m); },
      names: () => [...drones.map((d, i) => d && [i, 'Drone ' + (i + 1) + ' · ' + d.name]).filter(Boolean), ['synth', 'Synth · ' + api.getPatch().name], ['arp', 'Synth arp']],
      notes: who => { const used = moves().lanes.filter(l => l.who === who && (l.key === 'root' || l.key === 'note')).flatMap(l => l.pts.map(p => +p.v)).filter(Boolean), at = who === 'arp' ? [] : [base(who, 'root')], home = who === 'arp' ? 0 : homeRoot(drones[who]), list = who === 'arp' ? inKey(28, 64) : inKey(Math.max(24, home - 12), home + 12); return [...(who === 'arp' ? [[0, 'Off']] : []), ...[...new Set([...list, ...used, ...at])].sort((a, b) => a - b).map(m => [m, noteName(m)])]; },
      guide: () => api.guide?.('moves'),
      setBase(who, k, v) {
        if (who === 'synth') { const p = api.getPatch(); controls(who)[k].put(p, +v); api.setPatch(p); return; }
        if (who === 'arp') { if (k === 'note') helped.note = +v || null; else { setPath(keyArp, controls(who)[k].path, k === 'pattern' ? v : +v); save(); } return; }
        const d = drones[who]; if (k === 'on') { +v ? void droneOn(who) : droneOff(who); return; } if (k === 'root') { place(who, +v); if (live[who]) void droneOn(who, +v, true); else if (d.follow) d.octave = clamp(Math.floor(+v / 12) - 1, 1, 4); else d.note = +v; save(); return; }
        const c = controls(who)[k]; setPath(d, c.path, c.into ? c.into(v) : typeof getPath(d, c.path) === 'number' ? +v : v); save(); droneRefresh(who);
      },
      playing: () => { const i = songInfo(); return !!i.playing && !i.free && !i.practice; }, position: () => songAt(now() - clamp(api.ctx()?.outputLatency || 0, 0, .3)),
      now: (who, k, t) => { if (touchNow?.who === who && touchNow.key === k) return touchNow.v; const l = !moves().off && moves().lanes.find(x => x.who === who && x.key === k && x.pts.length); return (l && laneAt(l, t, stepped(l))) ?? base(who, k); },
      override: x => { touchNow = x; if (x && x.key === 'note' && x.who === 'arp' && !lanesFor('arp').length) helped.note = +x.v || null; },
      async play(who) { rec().muteDrones(mv.quiet); await sound(); await start(who); await rec().quickPlay(); if (!songInfo().playing) throw Error('Finish choosing what to do with your last take on Play, then press Play here again.'); },
      stop: () => rec().stopTransport(), quiet: () => keep(), remember: keep, row: () => renderRow(), say: x => api.status?.(x),
      async print() { const at = moves(); if (at.off) at.off = false; rec().stopTransport(); await sound(); rec().muteDrones(true, true); if (Number.isInteger(mv.who) && !live[mv.who] && !hasLane(mv.who, 'on')) await droneOn(mv.who, null, true); api.view('play'); await rec().quickRecord(); api.status?.('Recording with your moves. Accept the take to put it on the song.'); }
    }, mv);
  }
  function renderMovesChip() { const has = moves().lanes.some(l => l.pts.length), old = row.querySelector('.px-moves'); if (has !== !!old) renderRow(); }
  window.addEventListener('phase-tab', e => { soundBox?.stop(); if (e.detail === 'play') { if (split.on && split.group < 2 && drones[ui.drone] && !answering().includes(ui.drone)) { split.act = SEATS.map(i => i === ui.drone); split.sel = ui.drone; split.picked = [ui.drone]; save(); } renderRow(); drawKeys(); } });
  let soundBox = null;
  // The control you touched stays under your finger, even if the page around it is drawn again.
  let touched = null; const nameOf = e => e.tagName + '|' + (e.getAttribute('aria-label') || (e.tagName === 'BUTTON' || e.tagName === 'SUMMARY' ? e.textContent : e.closest('label')?.querySelector('span,b')?.textContent || e.className)), onPage = () => [...labBox.querySelectorAll('button,input,select,summary')].filter(e => e.offsetParent);
  for (const type of ['pointerdown', 'change']) document.addEventListener(type, e => { const c = e.target.closest?.('button,input,select,summary'); touched = c && labBox.contains(c) ? c : null; }, true);
  function holdPlace() {
    const box = labBox.closest('.so-left,.arp-body,.screen'), top = box?.scrollTop, c = touched?.isConnected && labBox.contains(touched) ? touched : null, y = c?.getBoundingClientRect().y, key = c && nameOf(c), inner = new Set([...labBox.querySelectorAll('details:not(.px-fold)[open]>summary')].map(s => s.textContent)), had = onPage().filter(e => key && nameOf(e) === key).indexOf(c);
    return () => { if (!box?.offsetParent) return; for (const s of labBox.querySelectorAll('details:not(.px-fold)>summary')) if (inner.has(s.textContent)) s.parentNode.open = true; box.scrollTop = top; if (!c) return; const same = onPage().filter(e => nameOf(e) === key), to = same[had] || same[0]; if (to) { touched = to; box.scrollTop += to.getBoundingClientRect().y - y; } };
  }
  // The full settings panel is only built when it is on the screen. Out of sight it waits until something opens it.
  let labStale = false;
  function renderLab() { if (batch) { batch.add(renderLab); return; } if (!labBox.offsetParent) { labStale = true; return; } labNow(); }
  function labNow() {
    labStale = false;
    const hold = holdPlace(), open = [...labBox.querySelectorAll('details.px-fold')].find(x => x.open)?.dataset.px;
    const nd = drones.filter(Boolean).length, nc = chords.filter(Boolean).length;
    labBox.replaceChildren(livePanel(),
      fold('roll', '🎲 Smart roll', 'Suggests or invents a drone, synth or arp that fits your song', rollEditor),
      fold('drones', labAll() ? '1 · Background drones' : 'Every drone setting', nd ? drones.filter(Boolean).map(d => d.name + (needsSave('drone', d) ? ' (not saved)' : '')).join(' · ') : 'Up to three, built from start to finish', droneEditor),
      fold('arp', labAll() ? '2 · Arp' : 'Every arp setting', (keyArp.name || 'Plain arp') + (needsSave('arp') ? ' (not saved)' : '') + ' · switch to it with SYNTH / ARP on Play', arpEditor),
      fold('chords', labAll() ? '3 · Chords' : 'Chords', nc + ' of 4 made · they appear as ♯ buttons on Play', chordEditor),
      fold('beats', labAll() ? '4 · Beats & metronome' : 'Beats & metronome', beats.name + ' · ▦ and ♩ buttons on Play', beatEditor),
      fold('soundlab', '🔬 Sound lab', 'Take a sound apart, hear each stage, and see how it is made', () => { soundBox ||= soundLab(api); soundBox.refresh(); return soundBox; }),
      fold('scenes', labAll() ? '5 · Scenes' : 'Scenes', scenes.length ? scenes.map(s => s.name).join(' · ') : 'Save a verse and a chorus, then switch between them on the bar', scenesEditor),
      fold('moves', labAll() ? '6 · Moves' : 'Moves', 'Draw how the synth, a drone or the arp changes through the song', movesEditor), button(labAll() ? '☰ Hide the older tools' : '☰ Show the older tools here too', () => { write('phase:lab-all', !labAll()); location.reload(); }, 'lab-more'));
    if (open) { const d = labBox.querySelector('details[data-px="' + open + '"]'); if (d) d.open = true; }
    hold();
  }
  labHost.append(labBox); labNow(); renderRow(); drawKeys(); showFlip();
  startClock();

  return {
    chordActive: () => activeChord >= 0 && !chords[activeChord]?.seq?.on,
    chordZone: fromBottom => { const d = chords[activeChord]; return !!d && (d.zone === 'all' || fromBottom > 0); },
    chordWithBass: () => !!chords[activeChord]?.withBass,
    open: openLab, splitOn: () => split.on,
    // For the Save & load sheet.
    currentDrone: () => { const d = drones[drawingMoves() ? ui.drone : currentView() === 'drones' ? ui.sound : split.sel] || drones[split.sel] || drones.find(Boolean); return d ? clone(d) : null; },
    nameDrone(name) { const d = drones[droneSlot()]; if (d) { d.name = name.slice(0, 40); d.saved = name; save(); renderRow(); renderLab(); } },
    loadDrone(d) { let i = droneSlot(); if (i < 0) i = 0; const run = live[i], root = run?.root; if (run) droneOff(i, true); const { when, ...rest } = d; drones[i] = fullDrone(rest); drones[i].name = drones[i].name.slice(0, 40); split.sel = i; ui.drone = i; save(); renderRow(); renderLab(); drawKeys(); if (run) void droneOn(i, root, true); },
    // A whole ready-made desk: lead, three drones and two arps. It plays in the key and tempo of the open song.
    giftDesk(name) { const k = GIFT_DESKS.find(x => x.name === name), tuned = (n, t) => { const x = themeArp(n); return t ? { ...x, ...t, shape: { ...x.shape, ...t.shape } } : x; }, { on, latch, ...a } = tuned(k.a1, k.t1), b = tuned(k.a2, k.t2), lead = makeFactoryPatch(k.lead, bpm()); if (k.vol) lead.volume = k.vol; return { name, ...(k.key ? { settings: { ...api.getSettings(), key: { ...k.key } } } : {}), patch: lead, play: { arpEmpty: true, drones: k.drones.map((n, i) => k.tune?.[i] ? fullDrone(Object.assign(madeFrom(n), clone(k.tune[i]))) : madeFrom(n)), keyArp: { ...a, on: true, latch: false, second: { ...b, on: false, match: [], mute: false } }, split: { when: k.when, follows: Object.fromEntries(k.follows.map((f, i) => [i, f])), on: true, sel: 0, hold: k.when === 'stay', own: true, link: 'exact', group: 3, roots: [], octs: [] } } }; },
    getSetup: () => clone({ arpEmpty: true, drones, chords, beats, pedalSlots, split: splitState(), keyArp, patterns: [...new Set([...patterns, ...patUsers().map(a => ownPat(a.pattern)).filter(Boolean)])], scenes }),
    allPatterns: () => clone([...patterns, ...shelf.filter(x => !patterns.some(p => p.id === x.id))]), addPatterns(l) { for (const raw of Array.isArray(l) ? l : []) { const p = cleanPattern(raw); if (!p?.id.startsWith('m:')) continue; if (patternOf(p.id)) { if (patBody(patternOf(p.id)) !== patBody(p)) shelve(p); } else patterns.push(p); } savePatterns(); },
    applySetup(given) { const s = { ...given, keyArp: clone(given.keyArp), drones: clone(given.drones) }; mergePatterns(s.patterns, s); scenes = cleanScenes(s.scenes); sceneNow = -1; waiting = null; saveScenes(); arpCut(); live.forEach((_, i) => droneOff(i, true)); if (Array.isArray(s.drones)) drones = SEATS.map(i => fullDrone(s.drones[i])); if (Array.isArray(s.chords)) chords = [0, 1, 2, 3].map(i => s.chords[i] || null); if (s.beats?.kick) beats = s.beats; if (Array.isArray(s.pedalSlots)) pedalSlots = s.pedalSlots; fillArp(s.keyArp); if (!s.arpEmpty) settleArp(); keyArp.shape = { ...NO_SHAPE, ...keyArp.shape }; forget(); delete split.act; delete split.sung; Object.assign(split, { link: 'exact' }, clone(s.split || {})); oldSplit(); split.roots = SEATS.map(i => s.split?.octs ? s.split.roots?.[i] ?? null : null); split.octs = SEATS.map(i => s.split?.octs?.[i] ?? null); if (arpOwn) arpOwn.gain.value = keyArp.level; if (split.on && !drones[split.sel]) split.sel = Math.max(0, drones.findIndex(Boolean)); if (!drones.some(Boolean)) split.on = false; ui.drone = split.sel; save(); showWhen(); showFlip(); renderRow(); renderLab(); drawKeys(); },
    setLevel: v => { if (!hush) core?.loud.gain.setTargetAtTime(v, now(), .007); },
    hushed(on) { if (hush === on) return; hush = on; core?.loud.gain.setTargetAtTime(on ? 0 : api.droneVolume?.() ?? 1, now(), .02); },
    dronePlayed: t0 => live.some(Boolean) || chordHeld.size > 0 || droneTouch >= t0,
    chordDown, chordUp, chordHeld: id => chordHeld.has(id),
    padLift: () => keyArp.on ? 12 * (keyArp.octave || 0) : 0, padFloor: () => keyArp.on ? lowest() : 0, padNote: () => keyArp.on && arpRuns() && !arpFingers.size ? arpSounds()[0] : null,
    arpActive: () => keyArp.on, arpDown: (id, m) => { const n = m - 12 * (keyArp.octave || 0); if (keyArp.latch && !arpFingers.size && keyArpHeld.size === 1 && [...keyArpHeld.values()][0] === n) { for (const k of [...keyArpHeld.keys()]) keyArpUp(k, true); api.arpWent?.(null); showLatched(); save(); drawHold(); return; } barAt(keyArp.second && knobVoice() === 'arp2' ? 'arp2' : 'arp'); keyArpDown(id, m - 12 * (keyArp.octave || 0)); }, arpUp: keyArpUp,
    // The drone steps back under each synth note, by its own Duck amount.
    playPhrase: phrase, suggest(who, quiet = false) { if (ui.roll.busy) return; ui.roll.quiet = quiet; ui.roll.who = who; ui.roll.locks = []; ui.roll.cards = []; ui.roll.trying = -1; ui.roll.before = undefined; api.status?.('Listening for what fits…'); rollPanel(rollHooks, ui.roll).suggest().catch(e => api.status?.(e.message)); }, quickSaveArp, clock: () => core?.ctx, nudge, lite, setLight, loads: () => ({ drones: live.map((r, i) => r && { name: drones[i]?.name, layers: (r.layers || []).filter(Boolean).length, arp: !!drones[i]?.arp.on, wet: drones[i]?.space > 0 }).filter(Boolean), fading: fading.flat().length, arp: keyArp.on && arpRuns(), second: !!secondOn() }), voicePicked, arpSound, soundSwitch, droneInUse: () => drones.map(droneRefOf).filter(Boolean), listed: () => Object.values(lists).filter(Array.isArray).flat(), hear, hearStop, arpMenu, arpQuick, saveArpBox, readyDrones: () => DRONE_KINDS.map(([t, names]) => [t, names.map(n => ({ ref: 'f:' + n, name: n, about: DRONE_PRESETS[n].about }))]), readyArps: () => Object.entries(ARP_THEMES).map(([n, a]) => ({ ref: 'f:' + n, name: n, about: a.about })),
    soundsChanged() { forget(); renderRow(); renderLab(); renderScreen(); },
    useSoundRef(kind, ref) { if (kind === 'synth') api.pickVoice(ref); else if (kind === 'arp') { pickArpRef(ref, arpTarget() === 2, true); if (!keyArp.on) setKeyArp(true); api.redrawSynth?.(); } else { const d = droneRef(ref); if (!d) return; const i = slotFor(); useLeft(i, d); if (!split.on) setSplit(true); api.status?.('Drone ' + (i + 1) + ' is now ' + d.name + '.'); } },
    // A drone that is already sounding changes under your ears, so it needs no preview.
    wearItem, keepPlayed, browseDone() { hearFor = null; }, slotLive: () => !!live[slotFor()], slotName: () => 'drone ' + (slotFor() + 1),
    noteStruck, noteEnded, roomClear, arpCut, rollFor: openRoll,
    // Lets go of whatever is still held: drones, a latched arp, and Hold itself. Keys you touch still play.
    // What is sounding by itself, so a retake can bring it back if listening made it let go.
    holding: () => ({ drones: live.map(r => r ? r.root : null), hold: split.hold, notes: arpRuns() ? [...keyArpHeld.values()] : [] }),
    holdAgain(h) {
      if (!h || live.some(Boolean) || arpRuns()) return false; const list = h.drones.map((m, i) => m != null && drones[i] ? i : -1).filter(i => i >= 0); if (!list.length && !h.notes.length) return false;
      split.hold = h.hold; for (const i of list) void droneOn(i, h.drones[i], true); if (h.notes.length) { keyArp.latch = true; h.notes.forEach((m, k) => keyArpDown('again' + k, m)); h.notes.forEach((m, k) => keyArpUp('again' + k)); showLatched(); } save(); renderRow(); lightKeys(); renderScreen(); return true;
    },
    placeKeys(row) { const put = () => { if (wide.matches) document.getElementById('keys').before(row); else playLine.after(row); }; wide.addEventListener('change', put); setTimeout(put, 0); },
    barVoices, songExtras, deepFold: k => { const d = deep(k); setTimeout(renderLab, 0); return d; }, songMoreOpen: () => songMore,
    // Build opens on whatever you had in your hands.
    buildStep() { const v = knobVoice(), l = barVoices(); if (typeof v === 'number' && drones[v] && l.includes(v)) { ui.sound = v; return 'drones'; } if (keyArp.on || document.body.dataset.view === 'live' && (keyArp.name || keyArpHeld.size)) { if (v === 'synth' && document.body.dataset.view === 'live') return 'synth'; arpWho = v === 'arp2' && secondOn() ? 2 : 1; return 'arp'; } return v === 'synth' ? 'synth' : null; },
    arpShown: () => keyArp.on, drawHold, placeKnobs(row) { const put = () => { if (wide.matches) knobHost.after(row); else (homeLine.parentNode === playLine.parentNode ? homeLine : playLine).after(row); }; wide.addEventListener('change', put); setTimeout(put, 0); },
    tilesOf(v) { return v === 'synth' ? [...(api.synthTiles?.() || []), { key: 'voice', name: 'Voice', text: () => api.getPatch().name, menu: synthMenu }] : v === 'arp' || v === 'arp2' ? arpTiles(v === 'arp2' ? 2 : 1) : droneTiles(v);
    }, findSecond: () => findSecond().catch(e => api.status?.(e.message)), rankSecond: p => paint.rank(p), harmonySteps: () => harmonyOf(key().scale), paint, nudge, stage, patchOf: ref => patchOf(ref), lowGuard(on) { if (on == null) return lowOn ? lowTo || 'auto' : 'off'; lowOn = on !== 'off'; lowTo = +on || 0; write('phase:low-to', lowTo); api.regrid?.(); showLatched(); write('phase:low-guard', lowOn); live.forEach((r, i) => { if (r) void droneOn(i, lowOn ? r.root : null, true); }); api.drawLive?.(true); return lowOn; }, arpPage, drawDrones: () => renderScreen(), droneHere: () => !!drones[ui.sound], droneVoices: () => Math.max(0, ...drones.map(d => d?.layers?.length || 0)),
    // What the shelf on each step shows and saves.
    held(kind) { if (kind === 'arp') { const w = arpWho === 2 && secondSeat() ? 2 : 1, a = arpAt(w); return a.voice ? { title: a.name || arpTitle(w), name: a.name, changed: needsSave('arp', a) } : null; } split.sel = drones[ui.sound] ? ui.sound : split.sel; const d = drones[ui.sound]; return d ? { title: d.name, name: d.saved || '', changed: needsSave('drone', d) } : null; },
    keepArp: (name, to) => atOnce(() => saveArp(arpWho === 2 && secondOn() ? 2 : 1, name, { to })),
    wearSaved(kind, name) { if (kind === 'arp') { pickArpRef('s:' + name, arpWho === 2 && !!secondSeat()); if (!keyArp.on && !document.querySelector('.switch-ask')) setKeyArp(true); api.drawArp?.(); return; } const k = read('phase:drone-presets', []).findIndex(x => x.name === name), p = soundPick(ui.sound), o = [...p.options].find(x => x.value === 'm' + k); if (!o) return; o.selected = true; p.onchange(); },
    arpHas: () => !!arpAt(arpWho)?.voice, carryArp, carryDrone: carryPicked, atOnce, batching: f => { if (!batch) return false; batch.add(f); return true; }, mixRows, taming: v => { if (v != null) setTaming(v); return tame; }, wetness: v => { if (v != null) setWetness(v); return wetNow(); }, closeNudge: () => closeBox(), arpChosen: () => !!(keyArp.voice || secondOn()), songFacts, freeSeat: () => { const i = [0, 1, 2].find(k => !drones[k]); return i ?? ui.sound; }, suggestSets, askPair: () => ask.open(true).catch(e => api.status?.(e.message)), askClaude: () => ask.open().catch(e => api.status?.(e.message)), droneArpFrom, seats: () => seen().map(i => drones[i] && [i, drones[i].name]).filter(Boolean), quality: q => { if (q) setQuality(q); return qual; },
    letGo(when) {
      if (when === 'play' && setBefore) return;   // hearing a set over the song
      const mode = read('phase:let-go', 'never'); if (mode === 'never' || (when === 'rec' && mode !== 'both')) return; const had = live.some(Boolean) || arpRuns() || split.hold;
      if (live.some(Boolean)) live.forEach((_, i) => droneOff(i)); if (keyArp.latch) setLatch(false); if (arpRuns()) arpCut(); if (!had) return; split.hold = false; save(); renderRow(); lightKeys(); renderScreen(); api.status?.('Held keys let go and Hold is off. Touch a key to play along.');
    },
    letGoMode: v => { if (v) { write('phase:let-go', v); if (v === 'never') api.status?.('Held drones and arps keep going when the song starts.'); } return read('phase:let-go', 'never'); },
    // Every speed in one place, for the ♩ panel. Drone speeds are those of the drones whose numbers are lit.
    tempoNow: () => bpm(), blend: v => { if (v != null) setBlend(v); return blend; },
    speeds: () => { const list = answering(), d = drones[list[0]], w = api.getPatch().layers[0]; return { drones: list.length, arp: keyArp.div, pulse: d?.pulse.on ? d.pulse.div : null, droneArp: d?.arp.on ? d.arp.div : null, wobble: w.wobble > 0 ? w.wobbleSync > 0 ? w.wobbleSync : 'free' : null, swing: beats.swing || 0, click: beatRun.click }; },
    offBeat, snapped: () => snapList(), openSnapped: () => snapSheet(),
    async setSpeed(what, v) {
      if (what === 'arp') { keyArp.div = v; arpNext = -1; }
      else if (what === 'swing') { beats.swing = v; keyArp.swing = v; }
      else if (what === 'click') { if (beatRun.click !== v) await beatsToggle('click'); return; }
      else if (what === 'wobble') { const p = api.getPatch(); for (const l of p.layers) { if (l.enabled === false) continue; if (v === 'off') l.wobble = 0; else if (v !== 'free') { l.wobbleSync = v; delete l.wobbleFree; delete l.wobbleSnap; if (!(l.wobble > 0)) l.wobble = 2; } } api.newStep?.(); api.setPatch(p); }
      else for (const i of answering()) { const part = drones[i][what === 'pulse' ? 'pulse' : 'arp']; part.on = v !== 'off'; if (part.on) part.div = v; ui.touched.add(i); droneRefresh(i); }
      save(); renderRow(); renderLab(); renderScreen();
    },
    // For the idea catcher: the bar line at or before t if something was keeping time, and when a drone, chord or arp was last heard.
    barLineBefore: t => gridAt >= 0 && gridBar && (songRuns() || rhythmAt >= t) ? gridAt + Math.floor((t - gridAt + .06) / gridBar) * gridBar : null,
    soundedAt: () => live.some(Boolean) || chordHeld.size || seq.on || arpRuns() ? now() : Math.min(now(), Math.max(lastTouch, droneTouch)),
    output: async () => (await sound()).out,
    // Every voice that can be recorded by itself, with what it is called right now.
    parts: async () => { const c = await sound(); return [...SEATS.map(i => ({ key: 'd' + i, name: () => drones[i]?.name || '', node: tap('d' + i, c.droneOut) })), { key: 'arp', name: () => keyArp.name || '', node: tap('arp', c.out) }, { key: 'arp2', name: () => keyArp.second?.name || '', node: tap('arp2', c.out) }, { key: 'chords', name: () => '', node: c.chordFx.output }, { key: 'beat', name: () => '', node: c.beatBus }]; },
    // True when drones, chords or the beat could have been heard since time t0 (AudioContext seconds).
    sounding: t0 => !!core && (live.some(Boolean) || beatRun.beat || activeChord >= 0 || lastTouch >= t0 - .05),
    currentArp: () => savableArp(), loadArp, nameArp(name) { keyArp.name = name; save(); renderRow(); renderLab(); },
    currentSet: () => drones.some(Boolean) ? clone({ drones }) : null, loadSet: s => loadSet(s.drones, s.name), nudge,
    droneNames: () => drones.filter(Boolean).map(d => d.name), leftNow: () => ({ d: left, a: leftArps }), setLeft(x) { leftArps = x.a || {}; saveLeft(); left = x.d || {}; write('phase:left', left); },
    isBlank: () => !drones.some(Boolean) && !chords.some(Boolean) && !pedalSlots.some(Boolean) && !scenes.length && !keyArp.voice && !keyArp.second,
    // An empty instrument: nothing sounding, no drones, no chords, a plain arp switched off. Saved sounds and patterns stay.
    blank() {
      setBefore = null; qual = 'key'; write('phase:quality', 'key'); showQuality(); api.audition?.(null);
      wantBack = null;       scenes = []; sceneNow = -1; waiting = null; saveScenes(); arpCut(); live.forEach((_, i) => droneOff(i, true)); chordDeactivate(); beatRun.click = beatRun.beat = false; drones = SEATS.map(() => null); chords = [null, null, null, null]; pedalSlots = [null, null, null, null]; slotActive = -1; slotBefore = null;
      beats = Object.assign(clone(BEAT_PRESETS.Rock), { name: 'Rock', swing: 0, level: .75, click: .6 }); Object.assign(split, { on: false, sel: 0, hold: false, act: SEATS.map(i => !i), sung: [], link: 'exact', roots: SEATS.map(() => null) }); fillArp(); arpWho = 1; if (arpOwn) arpOwn.gain.value = 1;
      ui.drone = ui.chord = 0; ui.step = { drone: 0, arp: 0 }; ui.touched.clear(); forget(); save(); showFlip(); renderRow(); renderSlots(); renderLab(); drawKeys();
    },
    running, bringBack, holdWays: () => ways, synthPlayed, undoParts, keepAll, keepPlayed, arpTarget, deskNow,
    stopAll() { waiting = null; arpCut(); live.forEach((_, i) => droneOff(i, true)); chordDeactivate(); beatRun.click = beatRun.beat = false; renderRow(); },
    refresh() { renderRow(); renderSlots(); renderLab(); }
  };
}
