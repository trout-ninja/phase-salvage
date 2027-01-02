// An extra wave for a drone. It joins in front of the drone's own filter, so brightness, grit, fades and beat shape it too.
// It can be a plain wave, or one of the worked-out sounds: a crowd of voices, bowed strings, a cloud of grains.
import { isTexture, textureFor } from './jam-textures.js';
import { droneFreq } from './jam-drone.js';
export function makeLayers(ctx, dest, setWave) {
  let sets = new Map(); const still = typeof ctx.startRendering === 'function';
  const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  function build(kind, notes, zone) {
    const out = G(0), lfo = ctx.createOscillator(), parts = notes.map(() => { let src, base = 0, rate = null; const bend = G(0); if (zone) { const b = textureFor(ctx, kind, zone); src = ctx.createBufferSource(); src.buffer = b.buffer; src.loop = true; base = b.hz; rate = src.playbackRate; } else { src = ctx.createOscillator(); setWave(src, kind); rate = src.frequency; } lfo.connect(bend).connect(rate); src.connect(out); zone ? src.start(0, Math.random() * src.buffer.duration) : src.start(); return { src, base, rate, bend, fresh: true }; }); lfo.start(); out.connect(dest); return { out, lfo, parts };
  }
  function end(x, t = .15) { const at = ctx.currentTime; x.out.gain.cancelScheduledValues(at); x.out.gain.setTargetAtTime(0, at, t / 3); for (const p of x.parts) p.src.stop(at + t * 2); x.lfo.stop(at + t * 2); if (!still) x.lfo.onended = () => x.out.disconnect(); }
  return {
    // list: [{ wave, up, level }]. vib: [speed, cents].
    set(list, notes, glide, [speed, cents]) {
      const next = new Map(), at = ctx.currentTime; list.forEach((l, k) => {
        // A worked-out sound is made for a few notes at a time. Far from there it gets a new one.
        const tex = isTexture(l.wave), zone = tex ? Math.round((notes[0] + l.up) / 8) * 8 : 0, id = [k, l.wave, zone, notes.length].join(), x = sets.get(id) || build(l.wave, notes, zone); sets.delete(id); next.set(id, x);
        x.out.gain.setTargetAtTime(l.level * (tex ? .9 : .62) / Math.sqrt(notes.length), at, .04); x.lfo.frequency.setTargetAtTime(Math.max(.01, speed), at, .04);
        x.parts.forEach((p, i) => { const v = (droneFreq(notes[i] + l.up) + (l.off || 0)) / (p.base || 1); if (p.fresh) p.rate.setValueAtTime(v, at); else p.rate.setTargetAtTime(v, at, Math.max(.005, glide / 3)); p.bend.gain.setTargetAtTime(v * (2 ** (cents / 1200) - 1), at, .04); p.fresh = false; });
      }); for (const x of sets.values()) end(x); sets = next;
    },
    dispose() { for (const x of sets.values()) { for (const p of x.parts) { try { p.src.stop(); } catch { /* over */ } } x.lfo.stop(); x.out.disconnect(); } sets.clear(); }
  };
}
