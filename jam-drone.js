// Phase Salvage · the drone instrument.
// Each drone is one machine: stacked oscillators left, right and centre, a sub, air, grit, a steep filter that wanders,
// a pulse gate, an arpeggiator, ducking under the synth, and its own echo and reverb.
import { makeSpace } from './jam-space.js';
import { WAVES } from './jam-waves.js';
import { audible, wetNow } from './jam-synth.js';
import { turned } from './jam-beat.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mtof = m => 440 * 2 ** ((m - 69) / 12);
// Pure ratios, counted from the drone's root. A piano is a little off every one of them, which makes slow beating.
const PURE = [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8];
export const droneFreq = (m, root, pure) => pure ? mtof(root) * 2 ** Math.floor((m - root) / 12) * PURE[((m - root) % 12 + 12) % 12] : mtof(m);

export const DRONE_WAVES = {
  sine: ['Sine · pure'], triangle: ['Triangle · soft'], pulse: ['Pulse · nasal'], sawtooth: ['Saw · bright'],
  organ: ['Organ pipes', [1, .75, .5, .6, .08, .35, .04, .42, 0, .12, 0, .2]],
  reed: ['Reed · bagpipe', [.55, .7, 1, .85, .7, .75, .5, .55, .3, .35, .2, .22, .12, .12, .08]],
  choir: ['Choir · vowel', [1, .55, .3, .25, .5, .75, .5, .2, .1, .08, .16, .2, .1]],
  glass: ['Glass · bell-like', [1, 0, .32, 0, .1, 0, .24, 0, 0, .1, 0, 0, .12]],
  oh: ['Voice · oh', WAVES.oh.h], brass: ['Brass', WAVES.brass.h], string: ['Struck string', WAVES.string.h], metal: ['Metal', WAVES.metal.h], power: ['Power stack', WAVES.power.h], pulse8: ['Needle pulse', WAVES.pulse8.h]
};
export const ARP_SOUNDS = { wave: 'The drone’s own wave', pluck: 'Pluck', glass: 'Glass', square: 'Square', bass: 'Deep' };

let noise = null, curve = null;
function noiseBuffer(ctx) {
  if (noise?.sampleRate === ctx.sampleRate) return noise;
  const n = ctx.sampleRate * 4; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0);
  let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = .985 * a + .05 * w; b = .86 * b + .13 * w; d[i] = (a + b + w * .12) * 1.4; }
  for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); }
  return noise;
}
function tanhCurve() {
  if (curve) return curve; curve = new Float32Array(2049);
  // A little lopsided, so it adds even harmonics as well as odd ones.
  for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 5; curve[i] = Math.tanh(x + .12 * x * x / (1 + Math.abs(x))); }
  return curve;
}

// Slow movement only needs working out once per block of sound.
function calm(p) { try { p.automationRate = 'k-rate'; } catch { /* an older phone does it the long way */ } }
// Light mode: one reverb that every drone plays into, as big as the biggest any of them asks for. Reverbs are the heaviest part of a drone.
let hall = null, sharing = false;
export const setShared = v => { sharing = !!v; };
function sharedHall(ctx, dest) {
  if (hall?.ctx === ctx && hall.dest === dest) return hall;
  const verb = makeSpace(ctx, { level: .47, damp: 3600 }), asks = new Map(); let off = 0, on = false, size = 0;
  return hall = { ctx, dest, verb, ask(who, want) {
    if (want) asks.set(who, want); else asks.delete(who); const top = Math.max(0, ...asks.values());
    if (top) { clearTimeout(off); off = 0; if (!on) { on = true; verb.output.connect(dest); } if (top !== size) { verb.set({ decay: top * 1.11, big: Math.min(1.4, .7 + top * .06) }, !size); size = top; } }
    else if (on && !off) off = setTimeout(() => { off = 0; on = false; try { verb.output.disconnect(dest); } catch { /* gone */ } }, (size + .5) * 1000); } };
}
// The reverb and echo of one drone. When its note hands over, the next note moves into the same room, so rooms never pile up.
function makeRoom(ctx, dest) {
  const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; }, F = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; calm(b.detune); return b; };
  const low = F('highpass', 140, .5), big = sharing && typeof ctx.startRendering !== 'function' ? sharedHall(ctx, dest) : null, verb = big ? big.verb : makeSpace(ctx, { level: .47, damp: 3600 }), echo = ctx.createDelay(4), back = G(.48), tone = F('lowpass', 2600, .4), wet = G(0), nodes = [low, echo, back, tone, wet], heading = new Map(); let timer = 0;
  low.connect(verb.input); echo.connect(tone).connect(back).connect(echo); tone.connect(wet).connect(low);
  // A reverb or an echo that is turned all the way down comes off the line, so it costs nothing.
  const plug = (node, tail) => { let on = false, off = 0; return want => { clearTimeout(off); if (want === on) return; if (want) { node.connect(dest); on = true; } else off = setTimeout(() => { on = false; if (!x.dead) node.disconnect(dest); }, tail() * 1000); }; };
  const x = { low, verb, echo, wet, users: 0, size: 0, dead: false, to(p, v, tc = .04) { if (heading.get(p) === v) return; heading.set(p, v); p.setTargetAtTime(v, ctx.currentTime, tc); },
    verbOn: null, echoOn: null, join() { clearTimeout(timer); x.users++; }, leave(wait = 0) { if (--x.users > 0 || x.dead) return; const end = () => { if (x.users > 0) return; x.dead = true; for (const n of nodes) n.disconnect(); if (big) big.ask(x, 0); else verb.dispose(); }; if (wait > 0) timer = setTimeout(end, wait * 1000); else end(); } };
  x.shared = !!big; let wants = false; x.verbOn = big ? on => { wants = on; if (!x.dead) big.ask(x, on ? x.size || 3 : 0); } : plug(verb.output, () => (x.size || 3) + .5); x.setSize = s => { const first = !x.size; x.size = s; if (big) { if (wants) big.ask(x, s); } else verb.set({ decay: s * 1.11, big: Math.min(1.4, .7 + s * .06) }, first); }; x.echoOn = plug(tone, () => 6);
  return x;
}
export function makeDrone(ctx, dest, setWave, tempo, share = null) {
  const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const F = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; calm(b.detune); return b; };
  const O = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; calm(o.detune); return o; };
  const all = [], keep = n => { all.push(n); return n; }, sources = [];
  const left = keep(ctx.createStereoPanner()), right = keep(ctx.createStereoPanner()), centre = keep(G(1)), pre = keep(G(.2));
  const f1 = keep(F('lowpass', 900, .7)), f2 = keep(F('lowpass', 900, .7)), shaper = keep(ctx.createWaveShaper()), post = keep(G(1)), dc = keep(F('highpass', 24, .5));
  shaper.curve = tanhCurve(); 
  left.connect(f1); right.connect(f1); centre.connect(f1); f1.connect(f2).connect(pre).connect(shaper).connect(post).connect(dc);
  const body = keep(G(1)), env = keep(G(0)), gate = keep(G(1)), trem = keep(G(1)), pan = keep(ctx.createStereoPanner()), duck = keep(G(1)), level = keep(G(0));
  dc.connect(body).connect(env).connect(gate).connect(trem).connect(pan).connect(duck).connect(level).connect(dest);
  // The sub skips the grit, so the bottom stays solid.
  const sub = O('sine', 55), subG = keep(G(0)); subG.connect(body); sources.push(sub);
  const air = ctx.createBufferSource(); air.buffer = noiseBuffer(ctx); air.loop = true;
  const airF = keep(F('bandpass', 1500, .6)), airG = keep(G(0)); airF.connect(airG).connect(body); sources.push(air);
  // Echo and reverb of its own.
  const verbSend = keep(G(0)), echoSend = keep(G(0)), fx = share && !share.dead ? share : makeRoom(ctx, dest); fx.join();
  level.connect(verbSend).connect(fx.low); level.connect(echoSend).connect(fx.echo);
  // Movement: one chosen oscillation, plus two slow drifts that never line up.
  let lfo = O('sine', .1); const w1 = O('sine', .071), w2 = O('sine', .113); sources.push(lfo, w1, w2);
  const lCut = keep(G(0)), lPitch = keep(G(0)), lAmp = keep(G(0)), lPan = keep(G(0)), wCut = keep(G(0)), wA = keep(G(0)), wB = keep(G(0));
  const lfoTo = keep(G(1)); let lfoIn = G(1); lfo.connect(lfoIn).connect(lfoTo); lfoTo.connect(lCut); lfoTo.connect(lPitch); lfoTo.connect(lAmp).connect(trem.gain); lfoTo.connect(lPan).connect(pan.pan);
  w1.connect(wCut); w2.connect(wCut); w1.connect(wA); w2.connect(wB);
  for (const f of [f1, f2]) { lCut.connect(f.detune); wCut.connect(f.detune); } lCut.connect(airF.detune);
  // The arp joins before the tremolo and pan, so Oscillation moves it like the held drone. A synth voice passes one more filter for the sweep.
  const plucks = keep(G(.6)), sweep = keep(F('lowpass', 20000, .3)); plucks.connect(trem); sweep.connect(plucks); lCut.connect(sweep.detune);
  // Synth voices a drone is built from join here, so its filter, grit, swell, pulse and movement shape them too.
  const layersIn = keep(G(1)); layersIn.connect(f1);
  let lastPluck = null, gateLen = null;   // the arp note and the pulse heard last, so the ending can let them ring
  let root = 40, spec = null, stack = [], cutoffNow = 900, room0 = 0, dead = false, wave0 = '';
  // A part that is turned all the way down comes off the line a moment later, so it costs nothing.
  const lines = new Map(), still = typeof ctx.startRendering === 'function', feed = (a, b, want) => { let l = lines.get(a); if (!l) lines.set(a, l = { on: false, off: 0 }); if (want) { clearTimeout(l.off); l.off = 0; if (!l.on) { l.on = true; a.connect(b); } } else if (l.on && !l.off && !still) l.off = setTimeout(() => { l.off = 0; l.on = false; if (!dead) try { a.disconnect(b); } catch { /* gone */ } }, 700); };
  const heading = new Map();   // skip what is already on its way there, so moving one control stays light
  const at = () => ctx.currentTime, to = (p, v, tc = .04) => { if (heading.get(p) === v) return; heading.set(p, v); p.setTargetAtTime(v, at(), tc); };
  const waveOf = w => DRONE_WAVES[w]?.[1] ? { wave: 'custom', harmonics: DRONE_WAVES[w][1] } : { wave: w, pw: .3 };
  function addNote(f) {
    const n = { f, o: [], g: [] };
    [left, right, centre].forEach((bus, i) => { const o = O('sine', f), g = G(0); setWave(o, waveOf(spec.wave)); g.connect(bus); lPitch.connect(o.detune); (i ? i === 1 ? wB : null : wA)?.connect(o.detune); o.start(); n.o.push(o); n.g.push(g); });
    stack.push(n); return n;
  }
  function drop(n) { n.g.forEach(g => to(g.gain, 0, .06)); for (const x of [...n.g.map(g => g.gain), ...n.o.flatMap(o => [o.frequency, o.detune])]) heading.delete(x); n.o.forEach(o => o.stop(at() + .5)); if (!still) setTimeout(() => { if (dead) return; n.o.forEach((o, i) => { clearTimeout(lines.get(o)?.off); lines.delete(o); for (const m of [lPitch, i ? i === 1 ? wB : null : wA]) try { m?.disconnect(o.detune); } catch { /* gone */ } o.disconnect(); }); n.g.forEach(g => g.disconnect()); }, 900); }
  // Change the sound and the notes while it plays. Notes that stay slide to their new pitch.
  function set(d, notes, glide = 0) {
    if (dead) return; const x = clamp(d.intensity ?? .5, 0, 1) * 2 - 1, up = Math.max(0, x), first = !spec; spec = d; const over = d.grit > .3 ? '2x' : 'none'; if (shaper.oversample !== over) shaper.oversample = over;
    const now = at(), u = clamp(d.unison | 0, 1, 3), spread = clamp(d.width + x * .25, 0, 1), cents = (3 + 17 * spread) * (u > 1 ? 1 : 0);
    const freq = notes.map((m, j) => audible(droneFreq(m, notes[0], d.pure)) + (j ? d.beat * j : 0)); root = notes[0];
    while (stack.length > freq.length) drop(stack.pop());
    const amp = (d.own ?? 1) * .62 / Math.sqrt(Math.max(1, freq.length)) / Math.sqrt(u);
    freq.forEach((f, j) => { const fresh = !stack[j], n = stack[j] || addNote(f), on = u === 1 ? [0, 0, 1] : u === 2 ? [1, 1, 0] : [1, 1, 1];
      n.o.forEach((o, i) => { if (wave0 && wave0 !== d.wave && !fresh) setWave(o, waveOf(d.wave)); to(o.frequency, f, glide > 0 && !fresh ? glide / 3 : .005);
        to(o.detune, i === 0 ? -cents : i === 1 ? cents : 0); feed(o, n.g[i], on[i] * amp > 0); to(n.g[i].gain, on[i] * amp, fresh && !first ? .12 : .03); }); n.f = f; });
    wave0 = d.wave;
    // Below the lowest note, but never lower than a speaker can move.
    let s = Math.min(...freq); if (s > 62) s /= 2; if (s > 110) s /= 2;
    to(sub.frequency, s, glide > 0 && !first ? glide / 3 : .005);
    feed(sub, subG, d.sub * (1 + .5 * x) > 0); to(subG.gain, clamp(d.sub * (1 + .5 * x), 0, 1.3) * .55); to(left.pan, -spread, .05); to(right.pan, spread, .05);
    cutoffNow = clamp(d.cutoff * 2 ** (x * 2.2), 60, 15000); to(f1.frequency, cutoffNow); to(f2.frequency, cutoffNow * 1.08); to(f1.Q, .4); to(f2.Q, d.q * 1.25);
    const grit = clamp(d.grit + up * .45, 0, 1), drive = .06 + grit * grit * 1.5; to(pre.gain, drive); to(post.gain, 1 / Math.min(5 * drive, .9 + 2.2 * drive) * (1 - .25 * grit));
    to(sweep.frequency, d.osc.type === 'filter' && d.osc.depth > 0 ? clamp(cutoffNow * 3, 300, 12000) : 20000);
    to(airF.frequency, clamp(cutoffNow * 1.8, 300, 9000)); 
    // Air is hiss, and a little goes a long way: half on the slider is a quarter of the hiss, and at zero there is none.
    feed(air, airF, d.air > 0); to(airG.gain, clamp(d.air * d.air * (1 + x), 0, 1.4) * .7);
    const o = d.osc, depth = o.type === 'none' ? 0 : o.depth; to(lfo.frequency, Math.max(.01, o.rate));
    to(lCut.gain, o.type === 'filter' ? depth * 2400 : 0); to(lPitch.gain, o.type === 'vibrato' ? depth * 60 : 0); to(lAmp.gain, o.type === 'tremolo' ? depth / 2 : 0); to(trem.gain, o.type === 'tremolo' ? 1 - depth / 2 : 1); to(lPan.gain, o.type === 'pan' ? depth : 0);
    const wander = clamp(d.wander * (1 + .6 * x), 0, 1.6); to(wCut.gain, wander * 850); to(wA.gain, wander * 9); to(wB.gain, wander * 9); to(w1.frequency, .06 + .16 * wander); to(w2.frequency, .097 + .27 * wander);
    to(level.gain, d.level * d.level * 1.15 * (1 - .12 * x)); to(body.gain, d.arp?.on && d.arp.only ? 0 : 1, .08); to(plucks.gain, d.arp?.level ?? .6);
    const size = Math.round(d.size * 2) / 2; room0 = size; if (size !== fx.size) fx.setSize(size);
    const wetness = d.space * (1 + .3 * x) * .75 * wetNow(); to(verbSend.gain, wetness); fx.to(fx.wet.gain, wetness); fx.verbOn(wetness > 0); fx.echoOn(d.echo > 0); to(echoSend.gain, d.echo * .8 * wetNow()); fx.to(fx.echo.delayTime, clamp(60 / tempo() * d.echoDiv, .02, 3.9), .08);
  }
  const hold = (p, t) => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); } };
  function on(swell = spec.swell) { const t = at(); hold(env.gain, t); env.gain.setTargetAtTime(1, t, Math.max(.003, swell / 3.2)); }
  // Is there still a note to fade, or did the last one already end?
  const speaking = () => { const t = at(); return !!lastPluck && t < lastPluck.t + lastPluck.len + .08; }, open = () => !gateLen || at() < gateLen;
  function ring(s) {
    const p = lastPluck; if (!p || p.rung) return; p.rung = true; const t = Math.max(at(), p.t + .006), x = t - p.t - .004, v = x < p.len ? p.peak * (.35 + .65 * Math.exp(-x / .12)) : p.peak * .35 * Math.exp(-(x - p.len) / .05);
    p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(v, t); p.g.gain.setTargetAtTime(0, t, Math.max(.006, s / 4.5)); for (const o of p.o) { try { o.stop(t + s * 1.7 + .1); } catch { /* over */ } }
  }
  // from: when the ending begins. A pulse that is open stays open, so it is the fade you hear and not the gap.
  function off(from = 0, release = spec.release) { const t = Math.max(at(), from); if (from > at() + .001) { const g = gate.gain; hold(g, at()); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(1, t + .012); } else if (gateLen && open()) { hold(gate.gain, t); gate.gain.setTargetAtTime(1, t, .03); } if (from > at() + .001) { env.gain.setTargetAtTime(0, t, Math.max(.006, release / 4.5)); return; } hold(env.gain, t); env.gain.setTargetAtTime(0, t, Math.max(.006, release / 4.5)); }
  function pulse(t, len, c) {
    gateLen = t + .008 + Math.max(len, c.attack) + c.decay * .3;
    const g = gate.gain, floor = 1 - c.depth, a = Math.min(Math.max(.002, c.attack), len); hold(g, t); g.setTargetAtTime(floor, t, .0015);
    g.setValueAtTime(floor, t + .008); g.linearRampToValueAtTime(1, t + .008 + a); g.setValueAtTime(1, t + .008 + Math.max(len, a)); g.setTargetAtTime(floor, t + .008 + Math.max(len, a), Math.max(.004, c.decay / 4));
  }
  function steady() { const t = at(); gateLen = null; hold(gate.gain, t); gate.gain.setTargetAtTime(1, t, .05); }
  // One arpeggio note. It opens with Brightness and Intensity like the drone does.
  function pluck(m, t, len, kind, accent, fade = 0, soft = 1) {
    const own = kind === 'wave', f = audible(droneFreq(kind === 'bass' ? m - 12 : m, root, spec?.pure)), o = O(kind === 'glass' ? 'sine' : kind === 'square' ? 'square' : kind === 'bass' ? 'triangle' : 'sawtooth', f), lp = F('lowpass', 400, own ? .6 + spec.q * 1.1 : 3), g = G(0), extra = [o], sweeps = spec?.osc.type === 'filter' && spec.osc.depth > 0, peak = soft * (accent ? .62 : .46) * (kind === 'square' ? .6 : kind === 'glass' || kind === 'bass' ? 1.1 : .75);
    const top = clamp(cutoffNow * 3.2, 500, 12000); lp.frequency.setValueAtTime(kind === 'glass' ? sweeps ? clamp(cutoffNow * 4, 500, 9000) : 9000 : top, t); if (kind !== 'glass') lp.frequency.setTargetAtTime(clamp(cutoffNow * .7, f, 6000), t, .09);
    if (kind === 'glass') { const mod = O('sine', f * 3.5), mg = G(0); mg.gain.setValueAtTime(f * 5, t); mg.gain.setTargetAtTime(0, t, .09); mod.connect(mg).connect(o.frequency); extra.push(mod); }
    if (own) { setWave(o, waveOf(spec.wave)); const u = clamp(spec.unison | 0, 1, 3), cents = 3 + 17 * spec.width; if (u > 1) { o.detune.value = -cents; for (let k = 1; k < u; k++) { const x = O('sine', f), xg = G(.6); setWave(x, waveOf(spec.wave)); x.detune.value = k === 1 ? cents : 0; x.connect(xg).connect(lp); extra.push(x); } } }
    // Vibrato and Wander bend the pitch; Filter sweep and Wander move the brightness.
    const links = [...extra.filter(x => x === o || own).flatMap(x => [[lPitch, x.detune], [wA, x.detune]]), [lCut, lp.detune], [wCut, lp.detune]]; for (const [a, b] of links) a.connect(b);
    o.connect(lp).connect(g).connect(plucks); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .004); g.gain.setTargetAtTime(peak * .35, t + .004, .12); g.gain.setTargetAtTime(0, t + Math.max(.03, len), .05);
    lastPluck = { g, t, len, peak, o: extra, rung: false };
    for (const s of extra) { s.start(t); s.stop(t + len + .4); } if (fade) ring(fade); o.onended = () => { for (const [a, b] of links) { try { a.disconnect(b); } catch { /* gone */ } } for (const x of extra) x.disconnect(); lp.disconnect(); g.disconnect(); };
  }
  // Bring the movement onto the beat: from t on, its wave is this far through its cycle. The old one fades under it, so there is no click.
  function align(t, phase = 0) {
    if (dead) return; const T = Math.max(t, at()), next = O('sine', Math.max(.01, spec?.osc.rate || .1)), g = G(0), old = lfo, was = lfoIn; next.setPeriodicWave(turned(ctx, phase)); next.connect(g).connect(lfoTo);
    g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(1, T + .012); was.gain.setValueAtTime(1, T); was.gain.linearRampToValueAtTime(0, T + .012);
    next.start(T); try { old.stop(T + .03); } catch { /* stopped */ } old.onended = () => { old.disconnect(); was.disconnect(); }; sources[sources.indexOf(old)] = next; lfo = next; lfoIn = g;
  }
  function dip(amount) { if (!(amount > 0)) return; const t = at(), g = duck.gain; hold(g, t); g.setTargetAtTime(1 - .92 * amount, t, .008); g.setTargetAtTime(1, t + .09, .16); }
  // linger: how long the room rings on after the drone itself is gone.
  function dispose(linger = 0) { if (dead) return; dead = true; for (const l of lines.values()) clearTimeout(l.off); fx.leave(linger); for (const n of stack) n.o.forEach(o => { try { o.stop(); } catch { /* stopped */ } o.disconnect(); }); for (const s of sources) { try { s.stop(); } catch { /* stopped */ } s.disconnect(); } for (const n of all) n.disconnect(); stack = []; }
  const t0 = at(); lfo.start(t0); w1.start(t0); w2.start(t0); sub.start(t0); air.start(t0, Math.random() * 3);
  // voiceIn: where an arpeggio that plays a synth voice joins, so it shares this drone's arp volume, duck, echo and reverb.
  // tap: this drone by itself, before echo and reverb, for the spectrum.
  return { fx, voiceIn: sweep, layersIn, tap: level, set, on, off, ring, speaking, open, pulse, steady, pluck, dip, align, dispose, tail: () => (spec?.release || 1) * 1.6 + (spec?.space ? room0 * .8 : 0) + (spec?.echo ? 3 : 0) + .4 };
}

