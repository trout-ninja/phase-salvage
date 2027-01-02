// Phase Salvage · on the beat. One clock for everything that moves in rhythm: how long each movement can last, and where the bar lines are.
// Vibrato, chorus, pulse sway and wander keep their own time. They make a sound feel alive.
export const LENGTHS = [[.125, '1/32 note'], [1 / 6, '1/16 triplet'], [.25, '1/16 note'], [1 / 3, '⅛ triplet'], [.5, '⅛ note'], [.75, 'dotted ⅛'], [1, '1 beat'], [1.5, '1½ beats'], [2, '2 beats'], [4, '4 beats'], [8, '8 beats'], [16, '16 beats']];
// Drones count long movements in bars, so they fit any time signature.
export const MOTIONS = [...LENGTHS.filter(([v]) => v <= 2).map(([v, t]) => [String(v), t]), ['bar', '1 bar'], ['bar2', '2 bars'], ['bar4', '4 bars'], ['bar8', '8 bars']];
const PLAIN = [.125, .25, .5, 1, 2, 4, 8, 16, 32], ODD = [1 / 6, 1 / 3, .75, 1.5], BARS = { 4: 'bar', 8: 'bar2', 16: 'bar4', 32: 'bar8' };
// The beat length closest to this many beats. A triplet or a dotted one only if it was as good as there already.
export function closest(beats, list = PLAIN) {
  const far = v => Math.abs(Math.log2(beats / v)), odd = ODD.find(v => far(v) < .06), best = list.reduce((a, b) => far(b) < far(a) ? b : a); return odd && far(odd) < far(best) ? odd : best;
}
export const nameOf = v => (MOTIONS.find(x => x[0] === String(v)) || LENGTHS.find(x => Math.abs(x[0] - v) < .002) || [0, v + ' beats'])[1];
const unset = v => v == null || v === 0 || v === '0' || v === '';
// free: you asked for this one to keep its own speed.
export function lockDrone(d, bpm = 100, told = null) {
  const o = d?.osc; if (!o || o.type === 'vibrato' || o.free || !unset(o.sync)) return d; const v = closest(bpm / 60 / Math.max(.005, +o.rate || .1)); o.sync = BARS[v] || String(v); o.snap = 1; if (o.type !== 'none' && o.depth > 0) told?.(+o.rate, o.sync); return d;
}
export function lockPatch(p, bpm = 100, told = null) {
  for (const l of p?.layers || []) { if (l && l.wobble > 0 && !(l.wobbleSync > 0) && !l.wobbleFree) { const hz = +l.wobbleRate || 2; l.wobbleSync = closest(bpm / 60 / hz, PLAIN.slice(0, 8)); l.wobbleSnap = 1; if (l.enabled !== false) told?.(hz, l.wobbleSync); } }
  for (const x of [...(p?.pedals || []), ...(p?.layers || []).flatMap(l => l?.pedals || [])]) {
    if (!x || x.sync > 0 || x.free) continue; if (x.type === 'tremolo') { const hz = +x.rate || 4; x.sync = closest(bpm / 60 / hz, PLAIN.slice(0, 8)); x.snap = 1; if (x.enabled !== false) told?.(hz, x.sync); }
    // A very short echo is a colour, not a rhythm, so it stays in seconds.
    else if (x.type === 'delay' && (x.time ?? .24) >= .16) { const s = x.time ?? .24; x.sync = closest(s * bpm / 60, [.25, .5, 1, 2]); x.snap = 1; if (x.enabled !== false && x.mix > .01) told?.(1 / s, x.sync); }
  }
  return p;
}
// Undo for the two above: whatever was put on the beat goes back to its own speed, and stays there.
export function freeDrone(d) { const o = d?.osc; if (o?.snap) { o.sync = 0; o.free = true; delete o.snap; } return d; }
export function freePatch(p) {
  for (const l of p?.layers || []) if (l?.wobbleSnap) { l.wobbleSync = 0; l.wobbleFree = true; delete l.wobbleSnap; }
  for (const x of [...(p?.pedals || []), ...(p?.layers || []).flatMap(l => l?.pedals || [])]) if (x?.snap) { x.sync = 0; x.free = true; delete x.snap; } return p;
}
export function unfree(x) { if (x?.osc) delete x.osc.free; for (const l of x?.layers || []) { delete l?.wobbleFree; for (const q of l?.pedals || []) delete q.free; } for (const q of x?.pedals || []) delete q.free; return x; }
// The time of one bar line, for each place that makes sound.
const lines = new WeakMap();
export const setLine = (ctx, t) => { if (ctx) lines.set(ctx, t); }, lineOf = ctx => lines.get(ctx) ?? null;
export const part = x => x - Math.floor(x);
// A sine that is already some way through its cycle when it starts.
const waves = new WeakMap();
export function turned(ctx, phase) {
  const k = Math.round(part(phase) * 256) % 256; let m = waves.get(ctx); if (!m) waves.set(ctx, m = new Map()); if (m.has(k)) return m.get(k);
  const a = k / 256 * 2 * Math.PI, w = ctx.createPeriodicWave(new Float32Array([0, Math.sin(a)]), new Float32Array([0, Math.cos(a)])); m.set(k, w); return w;
}
