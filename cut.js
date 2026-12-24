// Phase Salvage · Final cut. Fits the bass into the recording. The same chain runs live and when the file is made, so they match.
// Smooth: evens out the bass, softens its edge, and puts it in the same small room. Clear: gives the bass and the song their own space. Glue: one light touch over everything.
import { listen, bandAt, bandOf } from './ear.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), dB = x => 20 * Math.log10(Math.max(1e-6, x)), amp = d => 10 ** (d / 20), hz = f => f >= 1000 ? +(f / 1000).toFixed(1) + ' kHz' : Math.round(f / 5) * 5 + ' Hz';
export const NO_CUT = { on: false, smooth: 0, clear: 0, glue: 0 };

// Where the bass is playing, in tenths of a second, and how loud its notes are against each other.
function outline(buf, step = .1) {
  const n = Math.floor(buf.duration / step), out = new Float32Array(n), size = Math.round(step * buf.sampleRate); for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) { let s = 0; for (let j = i * size, z = j + size; j < z; j += 3) s += d[j] * d[j]; out[i] += s / (size / 3) / buf.numberOfChannels; } }
  for (let i = 0; i < n; i++) out[i] = Math.sqrt(out[i]); return out;
}
const strongest = (bands, lo, hi) => { let at = bandOf(lo); for (let i = bandOf(lo); i <= bandOf(hi); i++) if (bands[i] > bands[at]) at = i; return bandAt(at + .5); };
// Listens to both tracks and says what it would do, and why.
export function hearCut(song, bass) {
  const env = bass ? outline(bass) : new Float32Array(0), top = Math.max(1e-6, ...env), gate = Math.max(top * .06, .0012), runs = []; let open = -1, quiet = 0;
  for (let i = 0; i <= env.length; i++) { if (env[i] > gate) { if (open < 0) open = i; quiet = 0; } else if (open >= 0 && (++quiet > 3 || i === env.length)) { runs.push([open * .1, (i - quiet + 1) * .1]); open = -1; quiet = 0; } }
  let from = 0, span = Math.min(song.duration, 45); if (runs.length) { let best = -1; for (let i = 0; i < env.length; i += 20) { let s = 0; for (let j = i; j < Math.min(env.length, i + 450); j++) s += env[j]; if (s > best) { best = s; from = i * .1; } } }
  from = Math.min(from, Math.max(0, song.duration - span)); const A = listen([song], from, from + span, 24), B = runs.length ? listen([bass], from, from + span, 24) : null;
  const songHome = A ? clamp(strongest(A.bands, 170, 900), 180, 850) : 300, bassHome = B ? clamp(strongest(B.bands, 40, 200), 45, 170) : 85;
  // How much of the bass sits where the song is already strong.
  let both = 0, all = 0; if (A && B) B.bands.forEach((v, i) => { const m = Math.min(v, A.bands[i]); both += m; all += v; }); const overlap = all ? clamp(both / all, 0, 1) : 0;
  const loud = [...env].filter(v => v > gate).map(dB).sort((a, b) => a - b), at = p => loud[Math.floor((loud.length - 1) * p)] ?? -30, uneven = clamp((at(.9) - at(.25)) / 14, 0, 1);
  const edge = B ? B.bands.slice(bandOf(1200)).reduce((a, v) => a + v, 0) / (B.bands.reduce((a, v) => a + v, 0) || 1) : 0, level = at(.6);
  const pick = { on: true, smooth: +clamp(.25 + uneven * .45 + Math.min(.2, edge * 3), .2, .8).toFixed(2), clear: +clamp(.25 + overlap * 1.1, .2, .8).toFixed(2), glue: .35 };
  const say = !B ? 'There is no bass in the song yet. Accept a take first.' : 'I heard ' + (uneven > .6 ? 'some notes a lot louder than others' : uneven > .3 ? 'a few notes that stick out' : 'steady, even notes') + (edge > .06 ? ' with a bright edge' : '') + '. ' + (overlap > .35 ? 'The bass and the song crowd each other, most around ' + hz(songHome) + '.' : overlap > .15 ? 'They share a little space around ' + hz(songHome) + '.' : 'They mostly keep out of each other’s way already.') + ' The bass lives around ' + hz(bassHome) + '.';
  return { runs, songHome, bassHome, overlap, uneven, edge, level, from: Math.min(from, Math.max(0, song.duration - 12)), pick, say, bass: !!B };
}

const rooms = new Map();
function room(ctx) {
  if (rooms.has(ctx.sampleRate)) return rooms.get(ctx.sampleRate); const n = Math.round(ctx.sampleRate * .55), b = ctx.createBuffer(2, n, ctx.sampleRate); let e = 0;
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let seed = 911 + c * 577, y = 0; for (let i = 0; i < n; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; y += .35 * (seed / 2147483648 - 1 - y); d[i] = y * Math.exp(-7 * i / n) * Math.min(1, i / 300); e += d[i] * d[i]; } }
  const g = 1 / Math.sqrt(e / 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] *= g; } rooms.set(ctx.sampleRate, b); return b;
}
// The two compressors in a row each hold the sound back this long. A saved file leaves it out, so it lines up with the song.
const LOOK = .006;
// song, bass and drone go in; out comes the finished mix. stem: no Glue, for saving one track by itself.
export function makeCut(ctx, heard, stem = false) {
  const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; }, F = (type, f, q = .7, gain = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; };
  // A compressor looks a few thousandths of a second ahead, so every track passes one and they stay together.
  const C = () => { const c = ctx.createDynamicsCompressor(); c.threshold.value = 0; c.ratio.value = 1; c.knee.value = 0; return c; };
  const song = G(), bass = G(), drone = G(), sum = G(), out = G(), all = [song, bass, drone, sum, out], keep = n => { all.push(n); return n; };
  const sLow = keep(F('highpass', 1)), sDip = keep(F('peaking', heard.bassHome, .9)), sWait = keep(C()); song.connect(sLow).connect(sDip).connect(sWait).connect(sum);
  const dLow = keep(F('highpass', 1)), dDip = keep(F('peaking', heard.bassHome, .8)), dWait = keep(C()); drone.connect(dLow).connect(dDip).connect(dWait).connect(sum);
  const bLow = keep(F('highpass', 1)), bSqz = keep(C()), bFix = keep(G()), bEdge = keep(F('highshelf', 1500)), bDip = keep(F('peaking', heard.songHome, .85)); bass.connect(bLow).connect(bSqz).connect(bFix).connect(bEdge).connect(bDip);
  // The lowest notes sit in the middle; only what's above them may be wide.
  const split = keep(ctx.createChannelSplitter(2)), mid = keep(G(.5)), neg = keep(G(-.5)), pos = keep(G(.5)), side = keep(F('highpass', 1)), flip = keep(G(-1)), join = keep(ctx.createChannelMerger(2)), two = keep(G()); two.channelCount = 2; two.channelCountMode = 'explicit';
  bDip.connect(two).connect(split); split.connect(mid, 0); split.connect(mid, 1); split.connect(pos, 0); split.connect(neg, 1); pos.connect(side); neg.connect(side); mid.connect(join, 0, 0); mid.connect(join, 0, 1); side.connect(join, 0, 0); side.connect(flip).connect(join, 0, 1); join.connect(sum);
  const send = keep(G(0)), rLow = keep(F('highpass', 220)), verb = keep(ctx.createConvolver()), rTop = keep(F('lowpass', 3800)); verb.normalize = false; verb.buffer = room(ctx); bDip.connect(send).connect(rLow).connect(verb).connect(rTop).connect(sum);
  const gSqz = keep(C()), gFix = keep(G()); sum.connect(gSqz).connect(gFix).connect(out);
  let marks = [], dip = 0;
  // The song makes room only while the bass plays.
  function plan(from, when, length = Infinity) { marks = [from, when, length]; const now = ctx.currentTime; for (const p of [sDip.gain, dDip.gain]) { p.cancelScheduledValues(now); if (!(dip > 0)) { p.setTargetAtTime(0, now, .02); continue; } const inside = t => heard.runs.some(([a, b]) => t >= a - .05 && t < b); p.setTargetAtTime(inside(from + Math.max(0, now - when)) ? -dip : 0, now, .02); for (const [a, b] of heard.runs) for (const [t, v, tc] of [[a - .03, -dip, .015], [b, 0, .09]]) { const at = when + t - from; if (at > now && t < from + length) p.setTargetAtTime(v, at, tc); } } }
  function set(s, fix = { bass: 1, all: 1 }) {
    const on = !!s?.on, S = on ? s.smooth : 0, K = on ? s.clear : 0, U = on && !stem ? s.glue : 0, t = ctx.currentTime, to = (p, v) => p.setTargetAtTime(v, t, .015);
    to(bLow.frequency, on ? 34 : 1); to(sLow.frequency, on ? 28 : 1); to(dLow.frequency, on ? 32 : 1); to(side.frequency, on ? 40 + 110 * K : 1);
    bSqz.threshold.value = S ? clamp(heard.level + 3 - 9 * S, -60, 0) : 0; bSqz.ratio.value = 1 + 3.2 * S; bSqz.knee.value = S ? 9 : 0; bSqz.attack.value = .028; bSqz.release.value = .34; to(bFix.gain, on ? fix.bass : 1);
    to(bEdge.gain, -10 * S); to(send.gain, .065 * S); to(bDip.gain, -6.5 * K); dip = 4 * K; if (marks.length) plan(marks[0] + Math.max(0, t - marks[1]), Math.max(t, marks[1]), marks[2]);
    gSqz.threshold.value = U ? clamp(-14 - 10 * U, -50, 0) : 0; gSqz.ratio.value = 1 + 1.1 * U; gSqz.knee.value = U ? 12 : 0; gSqz.attack.value = .03; gSqz.release.value = .24; to(gFix.gain, on ? fix.all : 1);
  }
  return { song, bass, drone, out, set, plan, dispose() { for (const n of all) { try { n.disconnect(); } catch { /* gone */ } } } };
}
const slice = (oc, b, from, seconds) => { const a = Math.max(0, Math.round(from * b.sampleRate)), n = Math.max(1, Math.min(b.length - a, Math.round(seconds * b.sampleRate))), o = oc.createBuffer(b.numberOfChannels, n, b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) o.copyToChannel(b.getChannelData(c).subarray(a, a + n), c); return o; };
// Renders a stretch of the song. Two seconds are played in first, so the compressors and the room have settled.
export async function renderCut(tracks, heard, s, fix, from, seconds, { stem = null, levels = null } = {}) {
  const rate = tracks.song.sampleRate, pre = Math.min(2, from), lag = Math.ceil(.05 * rate), n = Math.round(seconds * rate), Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, oc = new Off(2, Math.round(pre * rate) + n + lag, rate), cut = makeCut(oc, heard, !!stem); cut.set(s, fix); cut.plan(from - pre, 0, seconds + pre + 1);
  const put = (b, gain, to, at = 0, skip = 0, length = Infinity) => { const x = from - pre - at, offset = Math.max(0, x) + skip, when = Math.max(0, -x), left = Math.min(b.duration - offset, length - Math.max(0, x), seconds + pre + .1 - when); if (!(left > .001) || when > seconds + pre) return; const q = oc.createBufferSource(), g = oc.createGain(); q.buffer = slice(oc, b, offset, left); g.gain.value = gain; q.connect(g).connect(to); q.start(when); return g; };
  if (!stem || stem === 'song') put(tracks.song, tracks.levels.song, cut.song);
  if (tracks.bass && (!stem || stem === 'bass')) { const g = put(tracks.bass, tracks.levels.bass, cut.bass); if (g) levels?.(g.gain, from - pre, tracks.levels.bass); }
  if (!stem || stem === 'drone') for (const c of tracks.clips || []) put(c.buf, tracks.levels.drone, cut.drone, c.at, 0, c.len);
  cut.out.connect(oc.destination); const r = await oc.startRendering(); cut.dispose(); return { buf: r, at: Math.round(pre * rate) + 2 * Math.floor(LOOK * rate), n };
}
const power = ({ buf, at, n }) => { let s = 0; for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = at; i < at + n; i++) s += d[i] * d[i]; } return Math.sqrt(s / (2 * n)); };
// Louder always sounds better, so Before and After are set to the same loudness.
export async function levelCut(tracks, heard, s) {
  const seconds = Math.min(12, tracks.song.duration), at = heard.from, none = { bass: 1, all: 1 }, fix = { bass: 1, all: 1 }; if (!s.on) return fix;
  if (tracks.bass) { const a = power(await renderCut(tracks, heard, NO_CUT, none, at, seconds, { stem: 'bass' })), b = power(await renderCut(tracks, heard, s, none, at, seconds, { stem: 'bass' })); if (a > 1e-5 && b > 1e-5) fix.bass = clamp(a / b, .1, 4); }
  const a = power(await renderCut(tracks, heard, NO_CUT, none, at, seconds)), b = power(await renderCut(tracks, heard, s, fix, at, seconds)); if (a > 1e-5 && b > 1e-5) fix.all = clamp(a / b, .1, 4); return fix;
}
