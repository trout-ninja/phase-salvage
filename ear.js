// Phase Salvage · the ear. It works out what is already sounding, invents sounds that could join it, and scores them.
// Everything here is plain arithmetic on numbers: no sound is made in this file and nothing leaves the phone.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), copy = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v)), mtof = m => 440 * 2 ** ((m - 69) / 12), pc = m => ((Math.round(m) % 12) + 12) % 12;
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], DEG = ['root', '♭9', '9th', '♭3rd', '3rd', '4th', '♭5th', '5th', '♭6th', '6th', '♭7th', 'major 7th'];
export const BANDS = 26, LOW = 35, HIGH = 9000, bandOf = f => clamp(Math.floor(Math.log(f / LOW) / Math.log(HIGH / LOW) * BANDS), 0, BANDS - 1), bandAt = i => LOW * (HIGH / LOW) ** (i / BANDS);
import { WAVES } from './waves.js';
import { PULSES, HOPS } from './textures.js';
const HARM = { sine: k => k === 1 ? 1 : 0, triangle: k => k % 2 ? 1 / (k * k) : 0, square: k => k % 2 ? 1 / k : 0, sawtooth: k => 1 / k, pulse: k => Math.abs(Math.sin(k * Math.PI * .3)) / k / .81 };

/* ---------- what a sound is made of ---------- */
function pack(list, most = 36) { const all = list.filter(p => p.a > .002 && p.f > 25 && p.f < 12000).sort((x, y) => y.a - x.a).slice(0, most), top = all[0]?.a || 1; return all.map(p => ({ f: p.f, a: p.a / top })); }
// waves: the harmonic recipes of the drone engine's own waves.
export function dronePartials(d, notes, waves) {
  const x = clamp(d.intensity ?? .5, 0, 1) * 2 - 1, only = d.arp?.on && d.arp.only, cut = clamp(d.cutoff * 2 ** (x * 2.2), 60, 15000), own = waves[d.wave]?.[1], h = only ? HARM.triangle : own ? k => own[k - 1] || 0 : HARM[d.wave] || HARM.sawtooth, out = [];
  notes.forEach((m, j) => { const f = mtof(m) + (j ? d.beat || 0 : 0); for (let k = 1; k <= 14; k++) out.push({ f: f * k, a: h(k) * (1 + (d.grit || 0) * k * .12) / (1 + (f * k / cut) ** 4) / Math.sqrt(notes.length) }); });
  if (!only) { let s = mtof(Math.min(...notes)); if (s > 62) s /= 2; if (s > 110) s /= 2; out.push({ f: s, a: (d.sub || 0) * .8 }); } return pack(out);
}
export function patchPartials(p, midis) {
  const out = []; for (const l of p.layers || []) { if (l.enabled === false) continue; for (const m of midis) { const f = mtof(m + (l.offset || 0)), cut = clamp((l.cutoff || 2000) * 2 ** ((l.envAmount || 0) * .35), 40, 16000), own = WAVES[l.waveform]?.h, h = own ? k => Math.abs(own[k - 1] || 0) : HARM[l.waveform] || HARM.sine, low = l.filterType === 'bandpass' ? 1 : l.filterType === 'highpass' ? 2 : 0;
    for (let k = 1; k <= 14; k++) out.push({ f: f * k, a: (l.level ?? .75) * h(k) * (low ? Math.min(1, f * k / cut) ** low : 1) / (low === 2 ? 1 : 1 + (f * k / cut) ** 2) }); if (l.subMix) out.push({ f: f / 2, a: l.subMix * (l.level ?? .75) }); if (l.fm) for (const r of l.fmRatio ? [1, l.fmRatio, 1 + l.fmRatio, 1 + 2 * l.fmRatio] : [1.01, 2.01, 3.01, 4.02]) out.push({ f: f * r, a: (l.level ?? .75) * clamp(l.fm * .28 / r, 0, .8) / (1 + (f * r / cut) ** 2) }); } } return pack(out);
}
export function toBands(parts) { const b = new Float64Array(BANDS); let sum = 0; for (const p of parts) { b[bandOf(p.f)] += p.a * p.a; sum += p.a * p.a; } return b.map(v => v / (sum || 1)); }
// Plomp and Levelt measured how rough two pure tones sound together. This is Sethares' curve for it.
const rub = (x, y) => { const lo = Math.min(x.f, y.f), d = Math.abs(x.f - y.f), s = .24 / (.0207 * lo + 18.96); return Math.min(x.a, y.a) * Math.max(0, Math.exp(-3.51 * s * d) - Math.exp(-5.75 * s * d)); };
export function roughness(A, B) { let r = 0; for (const x of A) for (const y of B) r += rub(x, y); const e = p => Math.sqrt(p.reduce((n, v) => n + v.a * v.a, 0)) || 1; return r / (e(A) * e(B)); }

/* ---------- listening to the recording ---------- */
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len, half = len >> 1; for (let k = 0; k < half; k++) { const c = Math.cos(ang * k), s = Math.sin(ang * k); for (let i = k; i < n; i += len) { const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
}
// Averages up to 28 moments between a and b. Gives note strengths, energy by band and the strongest tones.
export function listen(buffers, a, b, frames = 28) {
  const N = 8192, list = buffers.filter(Boolean); if (!list.length) return null; const sr = list[0].sampleRate, dec = Math.max(1, Math.round(sr / 22050)), fs = sr / dec, mag = new Float64Array(N / 2), win = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)), span = N * dec / sr; let used = 0;
  for (let k = 0; k < frames; k++) {
    const at = a + (frames > 1 ? k / (frames - 1) : 0) * Math.max(0, b - a - span), re = new Float64Array(N), im = new Float64Array(N); let e = 0;
    for (const buf of list) { const step = buf.sampleRate / fs, s0 = at * buf.sampleRate; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < N; i++) { const j = Math.floor(s0 + i * step); let v = 0; for (let q = 0; q < dec; q++) v += d[j + q] || 0; re[i] += v / dec; } } }
    for (let i = 0; i < N; i++) { e += re[i] * re[i]; re[i] *= win[i]; } if (e / N < 1e-7) continue; used++; fft(re, im); for (let i = 1; i < N / 2; i++) mag[i] += Math.hypot(re[i], im[i]);
  }
  if (!used) return null; const hz = fs / N, peaks = []; for (let i = Math.ceil(45 / hz); i < 5000 / hz && i < N / 2 - 1; i++) if (mag[i] > mag[i - 1] && mag[i] >= mag[i + 1]) { const l = mag[i - 1], c = mag[i], r = mag[i + 1], off = (l - r) / (2 * (l - 2 * c + r) || 1); peaks.push({ f: (i + clamp(off, -.5, .5)) * hz, a: c }); }
  const near = f => { const i = Math.round(f / hz); return i > 1 && i < N / 2 - 1 ? Math.max(mag[i - 1], mag[i], mag[i + 1]) : 0; }, chroma = new Float64Array(12);
  // A string's own overtones shouldn't count as notes somebody played.
  for (const p of peaks) if (p.f > 60 && p.f < 1800) { const real = p.a - .75 * near(p.f / 3) - .5 * near(p.f / 5) - .3 * near(p.f / 7), m = 69 + 12 * Math.log2(p.f / 440); if (real > 0 && Math.abs(m - Math.round(m)) < .4) chroma[pc(m)] += real; }
  const top = Math.max(...chroma) || 1, bands = new Float64Array(BANDS); let sum = 0; for (let i = Math.ceil(LOW / hz); i < Math.min(N / 2, HIGH / hz); i++) { const v = mag[i] * mag[i]; bands[bandOf(i * hz)] += v; sum += v; }
  return { chroma: Array.from(chroma, v => v / top), bands: bands.map(v => v / (sum || 1)), partials: pack(peaks, 28) };
}

/* ---------- everything a new sound has to live with ---------- */
// parts: [{name, partials, pcs, weight}] for the drones, synth and arp that are staying.
export function makeContext({ key, scale, bpm, song, played, parts }) {
  const chroma = new Float64Array(12), bands = new Float64Array(BANDS); if (song) song.chroma.forEach((v, i) => { chroma[i] = Math.max(chroma[i], v); }); if (played) played.forEach((v, i) => { chroma[i] = Math.max(chroma[i], v * .9); });
  const all = [...(song ? [{ name: 'the song', partials: song.partials, bands: song.bands, weight: .9 }] : []), ...parts.map(p => ({ ...p, bands: toBands(p.partials) }))];
  for (const p of parts) for (const n of p.pcs || []) chroma[n] = Math.max(chroma[n], .85 * (p.weight ?? 1)); for (const p of all) p.bands.forEach((v, i) => { bands[i] += v * (p.weight ?? 1); }); const top = Math.max(...bands) || 1;
  const inKey = scale.map(s => (key + s) % 12), unused = inKey.filter(n => chroma[n] < .3); let at = 0; bands.forEach((v, i) => { if (v > bands[at]) at = i; });
  // The emptiest stretch between 80 Hz and 4 kHz, three bands wide.
  let gap = 0, least = 1e9; for (let i = bandOf(80); i < bandOf(4000) - 2; i++) { const v = bands[i] + bands[i + 1] + bands[i + 2]; if (v < least - 1e-9) { least = v; gap = i; } }
  return { key, inKey, bpm, chroma, bands: bands.map(v => v / top), all, unused, empty: !all.length, busiest: [bandAt(at), bandAt(at + 1)], gap: [bandAt(gap), bandAt(gap + 3)] };
}
const CLASH = [0, 1, .3, .12, .08, .05, .75, 0, .1, .08, .2, .6];
const spread = list => { const o = [...list].sort((a, b) => a - b); return v => { let lo = 0, hi = o.length; while (lo < hi) { const m = (lo + hi) >> 1; o[m] < v ? lo = m + 1 : hi = m; } let up = lo; while (up < o.length && o[up] <= v) up++; return o.length < 2 ? .5 : (lo + up - 1) / 2 / (o.length - 1); }; };
// want: tense, speed and wild, each 0 to 1. Every candidate has {partials, pcs, pace, far, tags}.
export function score(cands, ctx, want, taste = {}) {
  for (const c of cands) {
    c.bands = toBands(c.partials); c.rough = roughness(c.partials, c.partials) * .5; for (const p of ctx.all) c.rough += roughness(c.partials, p.partials) * (p.weight ?? 1);
    let clash = 0, sum = 0; for (const n of c.pcs) for (let i = 0; i < 12; i++) { clash += ctx.chroma[i] * CLASH[(n - i + 12) % 12]; sum += ctx.chroma[i]; } c.clash = sum ? clash / sum : 0;
    c.outside = c.pcs.filter(n => !ctx.inKey.includes(n)); c.fresh = c.pcs.filter(n => ctx.unused.includes(n)); c.room = 1 - c.bands.reduce((s, v, i) => s + v * ctx.bands[i], 0); c.low = c.bands.slice(0, bandOf(110)).reduce((s, v) => s + v, 0); c.known = c.tags.reduce((s, t) => s + (taste[t] || 0), 0) / Math.max(1, c.tags.length);
  }
  const r = spread(cands.map(c => c.rough)), k = spread(cands.map(c => c.clash + c.outside.length * .4)), lowBusy = ctx.bands.slice(0, bandOf(110)).reduce((s, v) => s + v, 0) > 1;
  for (const c of cands) { c.tension = .5 * r(c.rough) + .5 * k(c.clash + c.outside.length * .4);
    c.score = 1.6 * (1 - Math.abs(c.tension - want.tense)) + .7 * Math.min(1, c.fresh.length ? .7 + .15 * c.fresh.length : 0) * (ctx.unused.length ? 1 : 0) + .9 * c.room + 1.1 * (1 - Math.abs(c.pace - want.speed)) + .5 * (1 - Math.abs(c.far - want.wild)) + .5 * clamp(c.known, -1, 1)
      - (want.tense < .65 ? c.outside.length * 1.2 : 0) - (lowBusy ? c.low * .8 : 0); }
  return cands.sort((a, b) => b.score - a.score);
}
// The best few that don't resemble each other.
export function choose(cands, n = 3) {
  const like = (a, b) => { const t = a.tags.filter(x => b.tags.includes(x)).length / Math.max(a.tags.length, 1), s = a.bands.reduce((m, v, i) => m + Math.min(v, b.bands[i]), 0); return .55 * t + .45 * s; }, out = [], pool = cands.slice(0, 80);
  while (out.length < n && pool.length) { let at = 0, best = -1e9; pool.forEach((c, i) => { const v = c.score - 1.5 * Math.max(0, ...out.map(o => like(o, c))); if (v > best) { best = v; at = i; } }); out.push(pool.splice(at, 1)[0]); } return out;
}
const range = ([a, b]) => { const r = v => v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100; return r(a) + '–' + r(b) + ' Hz'; };
export function reasons(c, ctx) {
  const out = [], deg = n => NAMES[n] + ' (the ' + DEG[(n - ctx.key + 12) % 12] + ')'; if (c.fresh.length) out.push('Adds ' + c.fresh.slice(0, 2).map(deg).join(' and ') + ', which nobody is playing');
  if (!ctx.empty) { let hot = 0; c.bands.forEach((v, i) => { if (v > c.bands[hot]) hot = i; }); if (c.room > .72) out.push('sits mostly around ' + range([bandAt(hot), bandAt(hot + 1)]) + ', clear of the busiest part'); else if (c.room < .4) out.push('shares its range with what you have, so keep it quiet'); }
  if (c.outside.length) out.push(deg(c.outside[0]) + ' is outside the key, so it leans on purpose'); else out.push(c.tension < .3 ? 'one of the smoothest I tried' : c.tension > .7 ? 'one of the roughest I tried' : c.tension > .5 ? 'has some rub to it' : 'blends with a little edge'); if (c.moves) out.push(c.moves); const s = out.join('; '); return s[0].toUpperCase() + s.slice(1) + '.';
}
export function hears(ctx) {
  if (ctx.empty) return 'Nothing else is going yet, so I can only go by your key and tempo.'; const names = ctx.all.map(p => p.name); return 'I’m listening to ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]) + '. Busiest around ' + range(ctx.busiest) + ', emptiest around ' + range(ctx.gap) + '. ' + (ctx.unused.length ? 'Notes in the key nobody is playing: ' + ctx.unused.map(n => NAMES[n]).join(', ') + '.' : 'Every note of the key is already in use.');
}

/* ---------- inventing candidates ---------- */
const pick = (r, list) => list[Math.floor(r() * list.length)], bell = r => (r() + r() + r() - 1.5) / 1.5;
const nudge = (r, v, lo, hi, w) => clamp(v + bell(r) * (hi - lo) * (.06 + w * .42), lo, hi), nudgeLog = (r, v, lo, hi, w) => clamp(v * 2 ** (bell(r) * (.3 + w * 2.4)), lo, hi), rnd = (v, n = 2) => +v.toFixed(n);
export const DRONE_LOCKS = { notes: ['voicing', 'voices', 'octave', 'shift', 'third', 'follow', 'note', 'chase', 'ride', 'pure'], sound: ['wave', 'cutoff', 'q', 'sub', 'grit', 'air', 'unison', 'intensity'], movement: ['width', 'beat', 'wander', 'osc'], rhythm: ['pulse', 'arp', 'swell', 'release', 'barLock'], space: ['space', 'size', 'echo', 'echoDiv'] };
export function rollDrone(r, { presets, now, want, locks, scale, unused, key }) {
  const w = want.wild, s = want.speed, from = now && r() > .15 + w * .8 ? now : pick(r, presets), other = pick(r, presets), d = copy(from), take = (g, p) => { if (r() < p) for (const k of DRONE_LOCKS[g]) if (other[k] !== undefined) d[k] = copy(other[k]); };
  take('sound', w * .35); take('movement', w * .6); take('space', w * .5); d.chase = d.ride = false; d.follow = true; if (d.arp.on && d.arp.only && r() < .6) { d.arp.only = false; d.arp.on = false; }
  d.cutoff = Math.round(nudgeLog(r, d.cutoff, 180, 5200, w)); d.q = rnd(nudge(r, d.q, .6, 7, w)); d.grit = rnd(nudge(r, d.grit, 0, .75, w)); d.sub = rnd(nudge(r, d.sub, 0, .9, w)); d.air = rnd(nudge(r, d.air, 0, .4, w)); d.width = rnd(nudge(r, d.width, .1, 1, w)); d.wander = rnd(nudge(r, d.wander, 0, 1, w));
  if (r() < .1 + w * .45) d.wave = pick(r, ['sine', 'triangle', 'pulse', 'sawtooth', 'organ', 'reed', 'choir', 'glass', 'oh', 'brass', 'string', 'metal', 'power']); if (r() < w) d.unison = pick(r, [1, 2, 2, 3]);
  if (r() < .35 + w * .5) { d.voicing = pick(r, ['root', 'root', 'fifth', 'fifth', 'octaves', 'power', 'triad', 'seventh', 'cloud', 'sus2', 'sus4', 'fourths']); d.third = false; } if (d.voicing === 'rub' && want.tense < .6) d.voicing = 'fifth';
  if (r() < .3 + w * .5) d.octave = pick(r, [1, 2, 2, 3, 3, 4]);
  const steps = scale, free = steps.filter(x => unused.includes((key + x) % 12)); d.shift = r() < .4 ? 0 : want.tense > .7 && r() < .45 ? pick(r, [1, 6, 11]) : free.length && r() < .6 ? pick(r, free) : pick(r, steps);
  d.beat = rnd(want.tense > .6 ? r() * 4 : r() * .8);
  const sync = s < .25 ? ['bar4', 'bar8', 'bar2'] : s < .5 ? ['bar2', 'bar', 'bar4'] : s < .75 ? ['bar', '2'] : ['1', '2'], osc = { ...d.osc, type: r() < .15 ? 'none' : pick(r, ['filter', 'filter', 'tremolo', 'pan', 'vibrato']), sync: pick(r, sync), depth: rnd(.2 + r() * .45) }; if (osc.type === 'vibrato') Object.assign(osc, { sync: '0', rate: rnd(3 + r() * 3), depth: rnd(.06 + r() * .16) }); d.osc = osc;
  const go = r() < s * 1.25 - .2; d.pulse = { ...d.pulse, on: go, div: pick(r, s < .4 ? [2, 1] : s < .7 ? [1, .5] : [.5, .25]), gate: rnd(.3 + r() * .5), attack: rnd(r() * (1 - s) * .12 + .003, 3), decay: rnd(.06 + r() * .3), depth: rnd(.6 + r() * .4), trig: 'clock', ramp: 'none', chance: 1, euclid: go && r() < .3, k: pick(r, [3, 5, 7]), n: 8, rot: 0 };
  if (!d.arp.only) d.arp = { ...d.arp, on: r() < (s > .45 ? .3 : .06), only: false, div: pick(r, s < .5 ? [1, .5] : [.5, .25, 1 / 3]), pattern: pick(r, ['up', 'down', 'updown', 'random', 'pedal', 'r:tresillo', 'r:holes']), oct: pick(r, [1, 2]), gate: rnd(.3 + r() * .5), level: .6, sound: pick(r, ['pluck', 'glass', 'square', 'bass']) };
  d.swell = rnd(.03 + r() * (1 - s) * 3); d.release = rnd(.4 + r() * (1 - s) * 2.6); d.space = rnd(nudge(r, d.space, .05, .8, w)); d.echo = rnd(nudge(r, d.echo ?? .1, 0, .5, w)); d.intensity = .5;
  return lock(d, now, locks, DRONE_LOCKS);
}
function lock(d, now, locks, groups) { if (now) for (const g of locks) for (const k of groups[g] || []) if (now[k] !== undefined) d[k] = copy(now[k]); return d; }
export const beatsOf = { '1': 1, '2': 2, bar: 4, bar2: 8, bar4: 16, bar8: 32 };
export function dronePace(d, bpm) { const rate = b => clamp(.62 - .22 * Math.log2(b), 0, 1), list = [.04]; if (d.pulse?.on) list.push(rate(d.pulse.div)); if (d.arp?.on) list.push(rate(d.arp.div)); const o = d.osc || {}; if (o.type !== 'none' && o.type !== 'vibrato') { const beats = beatsOf[o.sync] || (o.rate ? bpm / 60 / o.rate : 16); list.push(clamp(rate(beats) * .75 + .08, .05, .7)); } return Math.max(...list); }
export function droneMoves(d) { const names = { 2: 'every two beats', 1: 'on every beat', .5: 'every half beat', .25: 'four times a beat' }; if (d.pulse?.on) return 'pulses ' + (d.pulse.euclid ? d.pulse.k + ' hits over ' + d.pulse.n + ' steps' : names[d.pulse.div] || 'in time') + ', with your tempo'; if (d.arp?.on) return 'runs a small arp in time'; const o = d.osc || {}, w = { filter: 'opens and closes', tremolo: 'swells', pan: 'drifts side to side', vibrato: 'wavers' }[o.type]; return w ? w + ({ 1: ' every beat', 2: ' every two beats', bar: ' once a bar', bar2: ' over two bars', bar4: ' over four bars', bar8: ' over eight bars' }[o.sync] || ' slowly') : 'holds still'; }

export const SYNTH_LOCKS = { tone: ['waveform', 'cutoff', 'resonance', 'envAmount', 'filterDecay', 'filterType', 'fm', 'fmRatio', 'fmHold', 'noise', 'subMix', 'subWaveform', 'trim', 'waveB', 'morph', 'morphTime', 'morphSync', 'pwm', 'pwmRate', 'pw', 'dirt', 'snarl', 'slope', 'track', 'talk', 'vowelA', 'vowelB', 'talkTime', 'talkSync'], shape: ['attack', 'decay', 'sustain', 'release', 'mono', 'legato', 'glide', 'glideMode'], movement: ['unison', 'detune', 'spread', 'vibrato', 'vibratoRate', 'wobble', 'wobbleRate', 'wobbleSync', 'pitchEnv', 'pitchTime', 'pulse', 'pulseShape', 'pulseStep', 'pulseCut', 'hop'] };
export function rollSynth(r, { presets, now, want, locks, pedal }) {
  const w = want.wild, s = want.speed, from = now && r() > .15 + w * .8 ? now : pick(r, presets), other = pick(r, presets), p = copy(from), l = p.layers[0], o = other.layers[0]; l.enabled = true; l.solo = false; for (const [g, keys] of Object.entries(SYNTH_LOCKS)) if (r() < w * .4) for (const k of keys) l[k] = copy(o[k]);
  l.cutoff = Math.round(nudgeLog(r, l.cutoff, 160, 9000, w)); l.resonance = rnd(clamp(nudge(r, l.resonance, .6, 8, w * .7), .6, 8)); l.envAmount = rnd(nudge(r, l.envAmount || 0, 0, 3.4, w)); l.filterDecay = rnd(clamp(nudgeLog(r, l.filterDecay || .15, .04, .9, w), .04, .9), 3); l.fm = rnd(nudge(r, l.fm || 0, 0, want.tense > .6 ? 4 : 1.8, w * .7)); l.subMix = rnd(nudge(r, l.subMix || 0, 0, .4, w)); l.noise = rnd(nudge(r, l.noise || 0, 0, .25, w * .6));
  if (r() < w * .4) l.waveform = pick(r, Object.keys(WAVES)); if (r() < w * .22) { l.wobble = rnd(1 + r() * 2.2); l.wobbleSync = pick(r, s > .5 ? [.25, .5, 1 / 3] : [1, 2, .5]); l.cutoff = Math.min(l.cutoff, 700); } else if (r() < w * .3) l.wobble = 0; if (r() < .3 + w * .4) { l.unison = pick(r, [1, 1, 2, 3]); l.detune = Math.round(4 + r() * (want.tense > .6 ? 28 : 14)); l.spread = rnd(r() * .6); }
  if (r() < w * .3) { l.waveB = pick(r, Object.keys(WAVES)); l.morph = rnd(.5 + r() * .5); l.morphSync = r() < .3 ? pick(r, [1, 2, 4, 8]) : 0; l.morphTime = rnd(.08 + r() ** 2 * 2.5); } else if (r() < w * .3) l.morph = 0;
  l.dirt = r() < w * .5 ? rnd(r() * (want.tense > .55 ? .85 : .3)) : l.dirt || 0; if (r() < w * .3) l.slope = pick(r, [12, 24]); if (r() < w * .12 && want.tense > .4) l.snarl = rnd(r() * .7); if (r() < w * .14) { l.talk = rnd(.6 + r() * .4); l.vowelA = pick(r, ['oo', 'ee', 'er', 'ah']); l.vowelB = pick(r, ['ah', 'aw', 'eh', 'oo']); l.talkTime = rnd(.1 + r() * .9); }
  if (r() < w * .2) { l.pulse = rnd(.6 + r() * .4); l.pulseShape = pick(r, Object.keys(PULSES)); l.pulseStep = pick(r, s > .5 ? [.25, .25, .125] : [.25, .5, 1]); l.hop = r() < .3 ? pick(r, Object.keys(HOPS)) : 'none'; } else if (r() < w * .4) { l.pulse = 0; l.pulseCut = 0; l.hop = 'none'; }
  const fast = clamp(s + bell(r) * .25, 0, 1); l.attack = rnd(clamp(.002 + (1 - fast) ** 3 * .5 * r(), .001, .6), 3); l.decay = rnd(.08 + (1 - fast) * r() * 1.1); l.sustain = rnd(clamp(.85 - fast * .75 + bell(r) * .2, 0, 1)); l.release = rnd(.04 + (1 - fast) * r() * 1.1);
  const b = p.layers[1]; if (!locks.length && r() < w * .4) Object.assign(b, copy(l), { enabled: true, waveform: pick(r, ['sine', 'triangle', 'square']), offset: pick(r, want.tense > .7 ? [7, 12, 13, 6] : [7, 12, 12, -12]), level: rnd(l.level * .4), subMix: 0, noise: 0 }); else if (r() < w * .6) b.enabled = false;
  if (r() < .5) { p.pedals = []; if (r() < .45) p.pedals.push(Object.assign(pedal('delay'), { sync: pick(r, s > .5 ? [.5, .75, .25] : [.75, 1, 1.5]), feedback: rnd(.2 + r() * .3), mix: rnd(.12 + r() * .22) })); if (r() < .4) p.pedals.push(Object.assign(pedal('reverb'), { room: +(s < .5), decay: rnd(.6 + (1 - s) * 2.5), mix: rnd(.08 + r() * .2) })); if (r() < .25) p.pedals.unshift(Object.assign(pedal('drive'), { amount: rnd(.1 + r() * (want.tense > .6 ? .7 : .35)), mix: rnd(.3 + r() * .3) })); if (r() < .25) p.pedals.push(Object.assign(pedal('chorus'), { mix: rnd(.15 + r() * .25) })); }
  if (now) { lock(l, now.layers[0], locks, SYNTH_LOCKS); if (locks.includes('effects')) { p.pedals = copy(now.pedals || []); l.pedals = copy(now.layers[0].pedals || []); } } return p;
}
export const synthPace = p => { const l = p.layers[0]; return clamp(1 - (l.attack * 2.2 + l.decay * (l.sustain < .5 ? .5 : .25) + l.release * .5 + l.sustain * .35), 0, 1); };
export const ARP_LOCKS = { voice: ['voice', 'shape', 'copy'], pattern: ['pattern', 'drawn', 'oct', 'chord', 'fill'], feel: ['div', 'gate', 'swing', 'fade'] };
export function rollArp(r, { themes, voices, now, want, locks, ready, chords, draw }) {
  const w = want.wild, s = want.speed, from = now?.voice && r() > .15 + w * .8 ? now : pick(r, themes), a = copy(from); delete a.drawn; if (r() < .2 + w * .6) { a.voice = pick(r, voices); a.copy = null; } if (a.voice !== 'synth') { const h = a.shape || {}; a.shape = { bright: rnd(nudge(r, h.bright || 0, -.5, .5, w)), res: rnd(clamp(nudge(r, h.res || 0, 0, .5, w * .6), 0, .5)), attack: rnd(s < .4 ? r() * .25 : 0), release: rnd(r() * (1 - s) * .8), echo: rnd(clamp(nudge(r, h.echo || .15, 0, .55, w), 0, .55)), verb: rnd(clamp(nudge(r, h.verb || .15, 0, .55, w), 0, .55)) }; }
  a.div = pick(r, s < .3 ? [1, .5] : s < .6 ? [.5, 1 / 3, .25] : s < .85 ? [.25, .25, 1 / 6] : [.25, .125]); a.gate = rnd(.3 + r() * .6); a.swing = r() < .3 ? rnd(r() * .35) : 0; a.oct = pick(r, [1, 1, 2, 3]); a.chord = pick(r, chords); a.fill = true; a.fade = rnd((1 - s) * 4 * r() + .3); a.pattern = pick(r, ['up', 'down', 'updown', 'random', 'pedal', ...ready]); if (r() < w * .45) { a.drawn = draw(r); a.pattern = a.drawn.id; a.oct = 1; } return lock(a, now, locks, ARP_LOCKS);
}
export const arpPace = a => clamp(.62 - .22 * Math.log2(a.div), 0, 1);

/* ---------- names ---------- */
export function nameFor(r, c) {
  const mood = c.tension > .65 ? ['Rusted', 'Cracked', 'Sour', 'Broken', 'Bitter', 'Jagged'] : c.tension < .35 ? ['Quiet', 'Velvet', 'Amber', 'Still', 'Kind', 'Mossy'] : ['Copper', 'Dusty', 'Smoky', 'Crooked', 'Salt', 'Lantern'], body = c.pace > .6 ? ['Engine', 'Piston', 'Swarm', 'Runner', 'Sparks', 'Rattle'] : c.pace < .3 ? ['Fog', 'Tide', 'Cellar', 'Harbor', 'Ember', 'Canyon'] : ['Wheel', 'Creek', 'Bellows', 'Ladder', 'Signal', 'Current']; return pick(r, mood) + ' ' + pick(r, body);
}

/* ---------- why does this work? ---------- */
// notes: [{midi, t, len, accent, ghost}] in seconds. Facts are measured from the take, strongest first.
export function why(notes, { duration, beat, meter, key, scale, chroma, offset = 0 }) {
  if (!notes.length) return []; const N = notes.map(n => ({ ...n, len: Math.max(.03, n.len) })).sort((a, b) => a.t - b.t), total = N.reduce((s, n) => s + n.len, 0), pct = v => Math.round(v * 100) + '%', rel = n => (pc(n.midi) - key + 12) % 12, share = f => N.filter(f).reduce((s, n) => s + n.len, 0) / total, out = [], add = (w, title, text, next) => out.push({ w, title, text, next });
  const root = share(n => rel(n) === 0), fifth = share(n => rel(n) === 7), names = NAMES[key];
  if (root + fifth > .45) add(root + fifth, 'It has a floor.', pct(root) + ' of the time you’re on ' + names + ', the root' + (fifth > .08 ? ', and ' + pct(fifth) + ' on the fifth' : '') + '. Those share the most overtones with the key, so everything above them sounds settled.', 'Swap one long root for the 9th or ♭7th and hear it lean.');
  const pos = n => { const b = (n.t + offset) / beat; return b - Math.floor(b); }, off = N.filter(n => { const p = pos(n); return p > .14 && p < .86; }).length / N.length;
  if (N.length > 3) { if (off > .4) add(.35 + off * .6, 'It pushes against the beat.', pct(off) + ' of your notes start between the beats. The ear keeps counting the beat you left empty, and that pull is the groove.', 'Land one note dead on beat 1 now and then, so the push has something to push against.'); else if (off < .12) add(.55, 'It locks to the pulse.', 'Nearly every note starts on a beat, so the bass and the count become one thing and the song feels bigger.', 'Move a single note half a beat early for a lift.'); }
  let end = 0, sound = 0; for (const n of N) { const a = Math.max(end, n.t), b = Math.min(duration, n.t + n.len); if (b > a) sound += b - a; end = Math.max(end, b); } const rest = 1 - sound / duration; if (rest > .35 && N.length > 2) add(.3 + rest * .7, 'It leaves room.', 'You’re silent ' + pct(rest) + ' of the time. The gaps let the song through, and each note after one lands harder.', 'Try muting one more note than feels comfortable.');
  const moves = N.slice(1).map((n, i) => n.midi - N[i].midi).filter(Boolean), small = moves.filter(m => Math.abs(m) <= 2).length / Math.max(1, moves.length), octs = moves.filter(m => Math.abs(m) === 12).length;
  if (moves.length > 2) { if (small > .55) add(.35 + small * .45, 'It walks.', pct(small) + ' of your moves are a step or less, so the ear follows it as one melody instead of separate notes.', 'Follow a run of steps with one big leap.'); if (octs > 1) add(.5 + Math.min(.3, octs * .06), 'It jumps octaves.', 'You leap a full octave ' + octs + ' times. Same note, new color, so it moves without changing the harmony.', 'Make the high one a ghost note.'); }
  const half = N.slice(1).filter((n, i) => { const m = Math.abs(n.midi - N[i].midi); return m === 1 && [0, 7].includes(rel(n)); }).length; if (half) add(.55 + Math.min(.3, half * .1), 'It leans, then resolves.', half + (half > 1 ? ' times you move' : ' time you move') + ' a half step into the root or fifth. That’s the strongest pull there is: the note before sounds unfinished until you land.', 'Hold the leaning note a little longer before you let it go.');
  const outside = [...new Set(N.filter(n => !scale.includes(rel(n))).map(n => pc(n.midi)))]; if (outside.length && share(n => !scale.includes(rel(n))) < .35) add(.6, 'It borrows a note.', outside.map(n => NAMES[n]).join(' and ') + (outside.length > 1 ? ' aren’t' : ' isn’t') + ' in your key. Used briefly, a note from outside sounds like a choice, and the next one back in key sounds like relief.', 'Put it on a weak beat to soften it, or beat 1 to make a point.');
  if (chroma) { const color = [...new Set(N.filter(n => scale.includes(rel(n)) && chroma[pc(n.midi)] < .25 && n.len > beat * .4).map(n => pc(n.midi)))]; if (color.length) add(.62, 'It adds a note the song didn’t have.', 'I barely hear ' + color.slice(0, 2).map(n => NAMES[n] + ' (the ' + DEG[(n - key + 12) % 12] + ')').join(' or ') + ' in the recording here. You’re coloring the chord, not doubling it.', 'Try the same note an octave up.'); }
  const bar = beat * meter, bars = Math.round(duration / bar), shape = b => N.filter(n => Math.floor((n.t + offset + .04) / bar) === b).map(n => Math.round((n.t + offset - b * bar) / beat * 4) + ':' + pc(n.midi)); if (bars >= 2) { let same = 0; for (let b = 1; b < bars; b++) { const x = shape(b), y = shape(b - 1); if (x.length && x.filter(v => y.includes(v)).length >= .6 * Math.max(x.length, y.length)) same++; } if (same / (bars - 1) >= .5) add(.45 + .3 * same / (bars - 1), 'It repeats itself.', 'Most bars echo the one before. By the second time the ear knows it, and after that every small change is noticed.', 'Keep it three times, then change the ending on the fourth.'); }
  const ghosts = N.filter(n => n.ghost).length; if (ghosts > 1) add(.5, 'The ghost notes carry the groove.', ghosts + ' notes are more click than pitch. They keep the rhythm going without crowding the harmony.', 'Put a ghost just before beat 2 or 4.');
  if (!out.length) add(.2, 'It keeps it simple.', N.length + ' notes over ' + Math.max(1, bars) + (bars > 1 ? ' bars' : ' bar') + '. Few notes means each one is heard.', 'Record it again and add just one.'); return out.sort((a, b) => b.w - a.w);
}

// The chord in each bar, from the notes that ring there. '' where it isn't clear.
export function barChords(buffers, a, b, bar, { key = 0, scale = [], most = 16 } = {}) {
  const out = []; if (!(bar > .3)) return out;
  for (let i = 0; i < most && a + i * bar + bar * .6 <= b; i++) {
    const heard = listen(buffers, a + i * bar + bar * .04, Math.min(b, a + (i + 1) * bar), 5); if (!heard) { out.push(''); continue; } const c = heard.chroma, all = c.reduce((s, v) => s + v, 0) || 1; let best = null, next = 0;
    for (let r = 0; r < 12; r++) for (const [third, tail] of [[4, ''], [3, 'm']]) { const tones = [r, (r + third) % 12, (r + 7) % 12], fits = tones.filter(n => scale.includes((n - key + 12) % 12)).length, v = (c[r] * 1.15 + c[tones[1]] * .95 + c[tones[2]] - (c[(r + (third === 4 ? 3 : 4)) % 12]) * .5) / all + fits * .035; if (!best || v > best.v) { next = best?.v ?? 0; best = { v, name: NAMES[r] + tail }; } else if (v > next) next = v; }
    out.push(best.v - next > .015 ? best.name : '');
  }
  return out;
}
