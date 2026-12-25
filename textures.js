// Phase Salvage · sounds that are worked out ahead instead of coming from an oscillator.
// Strings: a burst of noise going round and round a loop, losing a little each lap, which is what a plucked string does.
// Textures: hundreds of tones spread around each overtone, or a cloud of tiny grains, folded so the end meets the beginning.
const TAU = Math.PI * 2, gauss = (x, w) => Math.exp(-((x / w) ** 2)), mtof = m => 440 * 2 ** ((m - 69) / 12);
function dice(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
// ring: seconds a low A takes to die. dull: how fast the highs go. soft: how blunt the pick is. at: where along the string it is plucked.
const STRINGS = {
  nylon: { ring: 3.2, dull: .42, soft: .55, at: .22, body: [[105, .5], [205, .35], [390, .2]] },
  steel: { ring: 6.5, dull: .16, soft: .12, at: .13, body: [[110, .3], [220, .2]] },
  twelve: { ring: 5.5, dull: .15, soft: .1, at: .11, pair: [7, 12], body: [[115, .3]] },
  upright: { ring: 2.4, dull: .5, soft: .8, at: .3, body: [[62, .8], [98, .7], [180, .35]] },
  bassgtr: { ring: 6, dull: .3, soft: .42, at: .16, body: [[80, .3]] },
  harpsi: { ring: 4.2, dull: .13, soft: .02, at: .08, pair: [2, 12], body: [[240, .3]] },
  banjo: { ring: .85, dull: .22, soft: .05, at: .07, body: [[330, .8], [620, .5]] },
  buzz: { ring: 7, dull: .13, soft: .2, at: .1, buzz: .3, pair: [4, 0], body: [[150, .3]] }
};
function pluck(o, hz, sr, seed) {
  const s = o.dull, N = Math.max(8, Math.floor(sr / hz - s)), base = sr / (N + s), t60 = o.ring * (110 / base) ** .55, len = Math.round(sr * Math.min(4.2, Math.max(.35, t60 * 1.05))), g = 10 ** (-3 * (N + s) / (sr * t60)), rnd = dice(seed), hit = new Float32Array(N), y = new Float32Array(len);
  let low = 0; for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { const x = rnd() * 2 - 1; low += (1 - o.soft * .97) * (x - low); hit[i] = low; }
  const gap = Math.max(1, Math.round(N * o.at)), shot = new Float32Array(N); let mean = 0; for (let i = 0; i < N; i++) { shot[i] = hit[i] - hit[(i - gap + N) % N]; mean += shot[i] / N; } let top = 1e-6; for (let i = 0; i < N; i++) { shot[i] -= mean; top = Math.max(top, Math.abs(shot[i])); }
  for (let i = 0; i < len; i++) {
    if (i < N) { y[i] = shot[i] / top; continue; }
    let v = g * ((1 - s) * y[i - N] + s * (i > N ? y[i - N - 1] : 0)); if (o.buzz && v > o.buzz) v = o.buzz + (v - o.buzz) * .35; y[i] = v;
  }
  return [y, base];
}
function string(kind, midi, sr) {
  const o = STRINGS[kind], hz = mtof(midi), [a, base] = pluck(o, hz, sr, 7001 + midi * 13); let y = a;
  if (o.pair) { const [cents, up] = o.pair, [b, bb] = pluck(o, hz * 2 ** (up / 12), sr, 911 + midi * 7), rate = base * 2 ** (up / 12 + cents / 1200) / bb; y = new Float32Array(a.length); for (let i = 0; i < y.length; i++) { const p = i * rate, k = Math.floor(p), f = p - k; y[i] = a[i] * .72 + (k + 1 < b.length ? (b[k] * (1 - f) + b[k + 1] * f) * .55 : 0); } }
  // The box it is on: a few tones the wood likes, ringing along.
  const out = Float32Array.from(y); for (const [f, amt] of o.body) { const r = Math.exp(-Math.PI * f / 9 / sr), c = 2 * r * Math.cos(TAU * f / sr), q = (1 - r) * 2; let p1 = 0, p2 = 0; for (let i = 0; i < y.length; i++) { const v = y[i] * q + c * p1 - r * r * p2; p2 = p1; p1 = v; out[i] += v * amt * 3; } }
  const fade = Math.round(sr * .05); for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return { data: [out], hz: base, loop: false };
}
// Radix-2, in place. Real part becomes the left side, imaginary part the right.
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]];[im[i], im[j]] = [im[j], im[i]]; } }
  for (let size = 2; size <= n; size <<= 1) { const half = size >> 1, cs = new Float64Array(half), sn = new Float64Array(half); for (let k = 0; k < half; k++) { cs[k] = Math.cos(TAU * k / size); sn[k] = Math.sin(TAU * k / size); } for (let i = 0; i < n; i += size) for (let k = 0; k < half; k++) { const a = i + k, b = a + half, xr = re[b] * cs[k] - im[b] * sn[k], xi = re[b] * sn[k] + im[b] * cs[k]; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
}
const mouth = (...peaks) => f => .02 + peaks.reduce((a, [c, w, g]) => a + g * gauss(f - c, w), 0);
// amp(k, f): how loud overtone k is at f Hz. wide: how far each one is smeared, in cents. bend: how far off the overtones are, for metal.
const SPREAD = {
  choir: { amp: (k, f) => mouth([700, 170, 1], [1120, 170, .55], [2600, 300, .16])(f) / k ** .35, wide: 26 },
  hum: { amp: (k, f) => mouth([310, 130, 1], [820, 160, .2])(f) / k ** .6, wide: 20 },
  bowed: { amp: (k, f) => 1 / k ** 1.05 * (.45 + gauss(f - 480, 260) + .7 * gauss(f - 1150, 500) + .4 * gauss(f - 2900, 900)), wide: 17 },
  breath: { amp: (k) => 1 / k ** 1.9, wide: 24, air: .5 },
  frost: { amp: k => [1, 0, .5, 0, .16, 0, .3, 0, 0, .14, 0, .1][k - 1] || 0, wide: 9, bend: .0009 },
  rust: { amp: k => (k % 3 ? .8 : .25) / k ** .55, wide: 11, bend: .008 }
};
function spread(kind, midi, sr) {
  const o = SPREAD[kind], n = 131072, re = new Float64Array(n), im = new Float64Array(n), hz = mtof(midi), rnd = dice(3301 + midi * 17), step = sr / n;
  for (let k = 1; k < 90; k++) { const f = hz * k * Math.sqrt(1 + (o.bend || 0) * k * k); if (f > Math.min(15000, sr * .46)) break; const a = o.amp(k, f); if (a < .002) continue; const w = Math.max(1.3 * step, f * (2 ** (o.wide / 1200) - 1)) , r = Math.ceil(w * 2.4 / step), mid = Math.round(f / step), norm = a / Math.sqrt(w / step); for (let b = Math.max(1, mid - r); b <= mid + r && b < n / 2; b++) { const m = norm * gauss(b * step - f, w); for (const at of [b, n - b]) { const p = rnd() * TAU; re[at] += m * Math.cos(p); im[at] += m * Math.sin(p); } } }
  if (o.air) for (let b = Math.round(hz * 1.5 / step); b < Math.min(n / 2, 9000 / step); b++) { const f = b * step, m = o.air * .006 * gauss(Math.log2(f / Math.max(900, hz * 3)), 1.5) * (.4 + gauss((f / hz + .5) % 1 - .5, .16)); for (const at of [b, n - b]) { const p = rnd() * TAU; re[at] += m * Math.cos(p); im[at] += m * Math.sin(p); } }
  fft(re, im); return { data: [Float32Array.from(re), Float32Array.from(im)], hz, loop: true };
}
// Grains: short, soft-edged specks of tone scattered over three seconds.
const CLOUDS = { grains: { many: 95, short: .09, long: .34, tones: [1, 1, 2, 2, 3, 4, 6], edge: 3 }, sparks: { many: 150, short: .02, long: .1, tones: [2, 3, 4, 5, 6, 8, 9, 12], edge: 2 } };
function cloud(kind, midi, sr) {
  const o = CLOUDS[kind], n = Math.round(sr * 3), L = new Float32Array(n), R = new Float32Array(n), hz = mtof(midi), rnd = dice(5501 + midi * 23);
  for (let g = 0; g < o.many; g++) { const from = Math.floor((g + rnd()) / o.many * n), len = Math.round(sr * (o.short + rnd() * (o.long - o.short))), h = o.tones[Math.floor(rnd() * o.tones.length)], f = hz * h * 2 ** ((rnd() - .5) * 14 / 1200), pan = rnd(), a = (.4 + .6 * rnd()) / h ** .55, w = TAU * f / sr; if (f > sr * .4) continue; for (let i = 0; i < len; i++) { const e = kind === 'sparks' ? Math.min(1, i / 60) * (1 - i / len) ** 2 : .5 - .5 * Math.cos(TAU * i / len), v = a * e * (Math.sin(w * i) + .28 * Math.sin(w * o.edge * i)), k = (from + i) % n; L[k] += v * Math.cos(pan * Math.PI / 2); R[k] += v * Math.sin(pan * Math.PI / 2); } }
  return { data: [L, R], hz, loop: true };
}
export const isString = k => !!STRINGS[k];
export const isTexture = k => !!(STRINGS[k] || SPREAD[k] || CLOUDS[k]);
const store = new Map(), LIMIT = 30;
const zoneOf = (kind, midi) => { const gap = STRINGS[kind] ? 2 : 8, m = Math.min(100, Math.max(16, midi)); return Math.round(m / gap) * gap; };
// The nearest ready pitch. The player shifts it the last few half steps.
export function textureFor(ctx, kind, midi) {
  const zone = zoneOf(kind, midi), key = kind + '/' + zone + '/' + ctx.sampleRate, have = store.get(key); if (have) { store.delete(key); store.set(key, have); return have; }
  const made = STRINGS[kind] ? string(kind, zone, ctx.sampleRate) : SPREAD[kind] ? spread(kind, zone, ctx.sampleRate) : cloud(kind, zone, ctx.sampleRate); let e = 0, n = 0; const span = Math.min(made.data[0].length, Math.round(ctx.sampleRate * (made.loop ? 3 : .4))); for (const d of made.data) for (let i = 0; i < span; i++) { e += d[i] * d[i]; n++; }
  const k = (made.loop ? .5 : .42) / Math.sqrt(e / n || 1), buffer = ctx.createBuffer(made.data.length, made.data[0].length, ctx.sampleRate); made.data.forEach((d, c) => { const to = buffer.getChannelData(c); for (let i = 0; i < d.length; i++) to[i] = d[i] * k; });
  const out = { buffer, hz: made.hz, loop: made.loop }; store.set(key, out); if (store.size > LIMIT) store.delete(store.keys().next().value); return out;
}
// Gets the pitches around your pads ready, one at a time, so the first note doesn't have to wait.
let queue = [], timer = 0;
export function warmTexture(ctx, kinds, offset = 0) {
  queue = []; for (const kind of kinds) if (isTexture(kind)) { const seen = new Set(); for (const m of [40, 48, 36, 52, 57, 60, 64]) { const z = zoneOf(kind, m + offset); if (!seen.has(z) && (!STRINGS[kind] || seen.size < 4)) { seen.add(z); queue.push([kind, z]); } } }
  if (timer || !queue.length) return; const run = () => { const next = queue.shift(); timer = 0; if (!next) return; try { textureFor(ctx, ...next); } catch { /* made when played */ } if (queue.length) timer = setTimeout(run, 60); }; timer = setTimeout(run, 30);
}
// One lap of a rhythm, 0 to 1, as something that can turn a volume up and down.
const hits = (steps, len = .55, soft = .04) => (s, f) => { const v = steps[s % steps.length]; return v ? v * Math.min(1, f / soft) * (f < len ? 1 : Math.max(0, 1 - (f - len) / .12)) : 0; };
export const PULSES = {
  chop: ['Chop · even', 4, hits([1])], swell: ['Breathe · soft', 4, (s, f) => .5 - .5 * Math.cos(TAU * f)], pluck: ['Tap · quick fade', 4, (s, f) => Math.min(1, f / .02) * (1 - f) ** 2.4], pump: ['Pump · ducks the beat', 4, (s, f) => { const x = (s + f) / 4; return Math.min(1, (x / .72) ** 1.6); }],
  offbeat: ['Off-beat', 4, hits([0, 0, 1, 0], .85)], gallop: ['Gallop', 4, hits([1, 0, .75, .75], .6)], tresillo: ['Tresillo', 8, hits([1, 0, 0, 1, 0, 0, 1, 0], .8)], heart: ['Heartbeat', 8, (s, f) => (s === 0 ? 1 : s === 2 ? .62 : 0) * Math.min(1, f / .06) * (1 - f) ** 1.3], ramp: ['Ramp · pulls back', 4, (s, f) => ((s + f) / 4) ** 2 * Math.min(1, (4 - s - f) / .08)],
  stutter: ['Stutter', 8, (s, f) => s < 4 ? hits([1], .8)(0, f) : ((f * 2) % 1 < .5 ? .85 : 0) * Math.min(1, (f * 2 % 1) / .06)], scatter: ['Scatter', 16, hits([1, 0, .5, 0, 0, .85, 0, .4, 0, 1, 0, 0, .6, 0, .9, .35], .5)], morse: ['Morse', 16, hits([1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0], .97)]
};
export const HOPS = { none: ['No jumps', [0]], octave: ['Octaves', [0, 1200]], fifth: ['Root and fifth', [0, 700, 1200, 700]], rise: ['Climb', [0, 700, 1200, 1900]], drop: ['Fall', [1200, 700, 0, -1200]], jump: ['Wild', [0, 1200, 700, 2400, 0, 1900, 1200, -1200]] };
const laps = new Map(), STEP = 1024;
// One lap as a buffer, and how many steps it takes.
export function lapFor(ctx, what, key) {
  const id = what + '/' + key + '/' + ctx.sampleRate; if (laps.has(id)) return laps.get(id); let steps, at; if (what === 'hop') { const l = (HOPS[key] || HOPS.none)[1]; steps = l.length; at = s => l[s] / 1200; } else { const p = PULSES[key] || PULSES.chop; steps = p[1]; at = p[2]; }
  const buffer = ctx.createBuffer(1, steps * STEP, ctx.sampleRate), d = buffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = at(Math.floor(i / STEP), (i % STEP) / STEP); const out = { buffer, steps }; laps.set(id, out); return out;
}
