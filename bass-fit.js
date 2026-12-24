// Phase Salvage · bass suggestions. Measures the recording, then tries every bass-like voice against it.
// Plain arithmetic only: nothing leaves the phone.
import { listen, patchPartials, toBands, roughness, bandAt, bandOf, BANDS } from './ear.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), geo = (a, b, w) => Math.exp(Math.log(a) * (1 - w) + Math.log(b) * w), mid = list => { const o = [...list].sort((a, b) => a - b); return o.length ? o[Math.floor(o.length / 2)] : 0; };
const hz = f => f >= 1000 ? +(f / 1000).toFixed(1) + ' kHz' : Math.round(f / 10) * 10 + ' Hz';

/* ---------- what the recording is doing ---------- */
export function hearSong(buffer, a, b, { bpm = 0, root = 4 } = {}) {
  const ear = listen([buffer], a, b, 32); if (!ear) return null; const sr = buffer.sampleRate, hop = Math.round(sr * .01), from = Math.floor(a * sr), n = Math.min(9000, Math.floor((Math.min(b, buffer.duration) - a) * 100)), env = new Float32Array(Math.max(0, n)), chs = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), stride = Math.max(1, Math.floor(sr / 11025));
  for (let i = 0; i < n; i++) { let e = 0, k = 0; for (const d of chs) for (let j = from + i * hop, z = Math.min(d.length, j + hop); j < z; j += stride) { e += d[j] * d[j]; k++; } env[i] = 10 * Math.log10(e / Math.max(1, k) + 1e-9); }
  const o = Array.from(env).sort((x, y) => x - y), loud = o[Math.floor(o.length * .95)] ?? -90, quiet = o[Math.floor(o.length * .15)] ?? -90, floor = Math.max(-62, loud - 30), hits = [];
  // A note starts with a burst of brightness, so listen to the change from sample to sample over 30 ms, not to the level.
  // It has to beat everything in the 90 ms before it. Two low strings beating against each other don't.
  const edge = new Float32Array(Math.max(0, n)), raw = new Float32Array(Math.max(0, n)); for (let i = 0; i < n; i++) { let e = 0; for (const d of chs) for (let j = Math.max(1, from + i * hop), z = Math.min(d.length, j + hop); j < z; j++) { const v = d[j] - d[j - 1]; e += v * v; } raw[i] = e; }
  for (let i = 0; i < n; i++) edge[i] = 10 * Math.log10((raw[i] + (raw[i + 1] || 0) + (raw[i + 2] || 0)) / (3 * hop) + 1e-11); const eTop = Array.from(edge).sort((x, y) => x - y)[Math.floor(n * .97)] ?? -90;
  for (let i = 0; i < n - 3; i++) { let was = -110; for (let k = Math.max(0, i - 12); k <= i - 3; k++) was = Math.max(was, edge[k]); if (edge[i] > eTop - 22 && edge[i] - was > 3 && (!hits.length || i - hits.at(-1) > 8)) hits.push(i); }
  const secs = Math.max(.5, n / 100), perSec = hits.length / secs, ring = mid(hits.map((h, k) => { const end = hits[k + 1] ?? n, top = Math.max(env[h], env[h + 1], env[h + 2], env[h + 3] ?? -90); let i = h + 3; while (i < end && env[i] > top - 9) i++; return (i - h) / 100; })), beat = bpm > 0 ? 60 / bpm : .6;
  let held = 0; for (const v of env) if (v > loud - 14) held++; held /= Math.max(1, n);
  const B = ear.bands, share = (lo, hi) => B.slice(bandOf(lo), bandOf(hi)).reduce((s, v) => s + v, 0); let at = 0, sum = 0, acc = 0; B.forEach((v, i) => { if (v > B[at]) at = i; sum += v * Math.log(bandAt(i + .5)); acc += v; });
  // The emptiest stretch a bass can speak in, in loudness terms and three bands wide.
  let gap = 0, least = 1e9; for (let i = bandOf(220); i <= bandOf(2000); i++) { const v = Math.max(B[i], B[i + 1], B[i + 2]) + i * 1e-6; if (v < least) { least = v; gap = i; } }
  let lo = at, hi = at; while (lo > 0 && B[lo - 1] > B[at] * .3) lo--; while (hi < BANDS - 1 && B[hi + 1] > B[at] * .3) hi++;
  return { ear, bpm, root, perSec, perBeat: perSec * beat, ring, held, swing: loud - quiet, low: share(35, 110), body: share(110, 320), bright: Math.exp(sum / (acc || 1)), busy: [bandAt(lo), bandAt(hi + 1)], gap: [bandAt(gap), bandAt(gap + 3)], gapAt: gap, beat };
}
export function tellSong(s) {
  const dense = s.perBeat, notes = s.perSec < .12 ? 'one long, held sound' : dense < .6 ? 'long, spaced-out notes' : dense < 1.3 ? 'about a note a beat' : dense < 1.75 ? 'one or two notes a beat' : 'about ' + Math.round(dense) + ' notes a beat';
  return 'What I heard: ' + notes + (s.perSec < .12 ? '' : ', ' + (s.held > .75 || s.ring > .5 ? 'ringing into each other' : s.ring < .2 ? 'short and tight' : 'with some space between them')) + '. The song is strongest around ' + hz(s.busy[0]) + '–' + hz(s.busy[1]) + ', and has the most room around ' + hz(s.gap[0]) + '–' + hz(s.gap[1]) + '. ' + (s.low < .06 ? 'There’s almost nothing under 110 Hz, so the bass has the bottom to itself.' : s.low > .3 ? 'There’s already a lot under 110 Hz, so a bass has to be careful there.' : 'There’s a little under 110 Hz already.');
}

/* ---------- what each voice is like ---------- */
function profile(v, notes) {
  const parts = patchPartials({ layers: [v] }, notes), bands = toBands(parts), short = clamp(1 - (v.attack * 3 + v.decay * (v.sustain < .5 ? .7 : .2) + v.sustain * .75 + v.release * .4), 0, 1); let c = 0; bands.forEach((x, i) => { c += x * Math.log(bandAt(i + .5)); });
  const drive = (v.pedals || []).some(p => p.type === 'drive'); return { v, parts, bands, short, bright: Math.exp(c), punch: clamp((v.envAmount || 0) / 3 + (v.fm || 0) / 5 + (v.noise || 0) * 2 - v.attack * 8, 0, 1), move: clamp((v.resonance || 1) / 8 + (v.envAmount || 0) / 5 + (v.unison > 1 ? .3 : 0) + (v.vibrato ? .15 : 0) + (drive ? .4 : 0) + ((v.pedals || []).length ? .15 : 0), 0, 1), low: bands.slice(0, bandOf(110)).reduce((s, x) => s + x, 0) };
}
const ranked = (list, f) => { const o = list.map(f), s = [...o].sort((a, b) => a - b); return o.map(x => s.length < 2 ? .5 : (s.indexOf(x) + s.lastIndexOf(x)) / 2 / (s.length - 1)); };
// Shapes the voice a little toward this song, without losing what it is.
function tuned(p, s, role) {
  const v = p.v, room = role === 'Cut through' ? s.gap[1] * 1.3 : role === 'Blend' ? Math.max(260, s.busy[0] * (s.busy[0] > 200 ? 1 : 2.2)) : Math.max(320, s.gap[0] * 1.2), gapSec = 1 / Math.max(.4, s.perSec);
  const cutoff = clamp(geo(v.cutoff || 1000, room, role === 'Left field' ? .15 : .4), 140, 6500), release = clamp(geo(v.release || .1, clamp(Math.min(gapSec * .35, s.beat * .4), .035, .4), .5), .03, .5), sub = clamp((v.subMix || 0) + (s.low < .06 ? .14 : s.low < .16 ? .04 : -.12), 0, .5);
  return { cutoff: Math.round(cutoff), subMix: +sub.toFixed(2), release: +release.toFixed(3), ...(s.perBeat > 1.8 && v.decay > .3 ? { decay: +(v.decay * .75).toFixed(3) } : {}) };
}
function because(role, p, s, m) {
  const v = p.v, speak = p.short > .55 ? 'short' : p.short < .3 ? 'long' : 'medium-length', n = s.perBeat;
  if (role === 'Blend') return (m.over < .5 ? Math.round((1 - m.over) * 100) + '% of its tone sits where your song isn’t. ' : 'Your song is low already, so this one is kept lean to leave it room. ') + (p.bright < 200 ? 'It stays dark and lets the top through.' : 'Its edge stays soft.');
  if (role === 'Pocket') return (s.perSec > 3 ? 'Your song is busy, so ' + speak + ' notes keep out of the way.' : n < .7 ? 'Your song leaves long gaps, and ' + speak + ' notes can carry them.' : 'Its ' + speak + ' notes match the pace of your playing.') + (v.attack < .006 ? ' A quick start helps it lock to the beat.' : ' A soft start keeps it relaxed.');
  if (role === 'Cut through') return (m.fill >= .08 ? 'Puts ' + Math.round(m.fill * 100) + '% of its tone at ' : 'Has an edge that reaches up to ') + hz(s.gap[0]) + '–' + hz(s.gap[1]) + ', where your song has room, so the notes stand out.';
  return 'Not the safe pick. ' + (p.move > .6 ? 'It moves a lot' : p.bright > 400 ? 'It’s brighter than the rest' : 'It has its own character') + ', and it still ' + (m.rough < .5 ? 'sits smoothly against your notes.' : 'holds up, with a bit of rub.');
}
// seen: {name: times shown for this song}. Voices you've been shown step back, so asking again brings new ones.
export function suggestBass(s, voices, { seen = {}, recent = [], fresh = false, rand = Math.random } = {}) {
  if (!s) return []; let base = 24 + s.root; if (base < 28) base += 12; const notes = [base, base + 7], S = s.ear.bands, pool = voices.map(v => profile(v, notes));
  const wantShort = clamp(.06 + s.perSec / 6, 0, .9), above = bandOf(110);
  const over = pool.map(p => { let o = 0, t = 0; p.bands.forEach((v, i) => { t += v; o += i >= above ? Math.min(v, S[i] * 1.5) : v * clamp(s.low * 1.6, 0, 1); }); return clamp(o / (t || 1), 0, 1); }), fill = pool.map(p => p.bands.slice(s.gapAt, s.gapAt + 3).reduce((a, v) => a + v, 0)), rough = pool.map(p => roughness(p.parts, s.ear.partials));
  const most = (list, floor) => { const m = Math.max(floor, ...list); return list.map(v => v / m); }, near = most(over, .25), into = most(fill, .02), rk = f => ranked(pool.map((p, i) => i), f), rRough = rk(i => rough[i]), rBright = rk(i => pool[i].bright), rMove = rk(i => pool[i].move), rTime = pool.map(p => 1 - Math.min(1, Math.abs(p.short - wantShort) * 1.6)), warm = pool.map(p => clamp(1 - Math.abs(Math.log2(p.bright / 170)) / 1.6, 0, 1)), rPunch = rk(i => pool[i].punch * (s.perBeat > 1 ? 1 : -1));
  const tired = p => (seen[p.v.name] || 0) * (fresh ? 9 : .16) + (recent.includes(p.v.name) ? .1 : 0) - rand() * (fresh ? .08 : .02), taken = new Set(), out = [];
  const pick = (role, f) => { let at = -1, best = -1e9; pool.forEach((p, i) => { if (taken.has(i)) return; const v = f(i) - tired(p); if (v > best) { best = v; at = i; } }); if (at < 0) return; taken.add(at); const p = pool[at], m = { over: over[at], fill: fill[at], reach: into[at], rough: rRough[at] }; out.push({ role, voice: p.v.name, why: because(role, p, s, m), settings: tuned(p, s, role) }); };
  pick('Blend', i => .3 * (1 - near[i]) + .25 * (1 - rRough[i]) + .2 * warm[i] + .25 * rTime[i]);
  pick('Pocket', i => .6 * rTime[i] + .2 * rPunch[i] + .2 * (1 - near[i]));
  pick('Cut through', i => .5 * into[i] + .2 * rMove[i] + .2 * rTime[i] + .15 * (1 - rRough[i]));
  const got = [...taken].map(i => pool[i]); pick('Left field', i => .5 * rMove[i] + .2 * (1 - rRough[i]) + .15 * into[i] + .4 * Math.min(...got.map(q => { let d = 0; q.bands.forEach((v, k) => { d += Math.abs(v - pool[i].bands[k]); }); return d / 2; })) + rand() * .15);
  return out;
}
