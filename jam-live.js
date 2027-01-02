// Live sound: the phone's audio, play and stop, notes under your fingers, and recording what you do.
import { Band } from './jam-band.js';
import { store } from './jam-store.js';
import { midiOf } from './jam-music.js';
let ctx = null, band = null, timer = 0, last = null; const ears = new Set(), held = new Map(), MAX = 600;
export const live = {
  loop: false, rec: null, take: null, listen: f => ears.add(f), get ctx() { return ctx; }, get band() { return band; },
  get playing() { const s = store.now; return s.tune.on || s.arp.on || s.drones.some(d => d.on); },
  // Has to run inside a tap the first time, or the phone keeps it quiet.
  wake() {
    if (!ctx) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phone */ } ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); band = new Band(ctx, ctx.destination); band.apply(store.now); timer = setInterval(() => { if (ctx.state === 'running') band.tick(ctx.currentTime + (document.hidden ? 1.2 : .12)); if (live.rec && ctx.currentTime - live.rec.at > MAX) live.stopRec(); }, 25); void timer; }
    if (ctx.state !== 'running') ctx.resume().catch(() => {}); return band;
  },
  stop() { const s = store.now; if (this.playing) last = { d: s.drones.map(d => d.on), t: s.tune.on, a: s.arp.on }; this.loop = false; store.change(n => { n.drones.forEach(d => { d.on = false; }); n.tune.on = n.arp.on = false; }); tell(); },
  // Bring back what was on before you stopped, or all three drones.
  play() { this.wake(); const w = last || { d: [true, true, true], t: store.now.tune.notes.length > 0, a: false }; store.change(n => { n.drones.forEach((d, i) => { d.on = w.d[i]; }); n.tune.on = w.t; n.arp.on = w.a; }); tell(); },
  press(id, step, quiet = false) {
    this.wake(); const s = store.now, midi = midiOf(s, step, s.tune.oct); band.press(id, midi); note({ press: id, midi });
    if (this.loop && !quiet && !s.tune.on) store.change(n => { n.tune.on = true; }); held.set(id, { quiet, step, b: band.beatAt(ctx.currentTime), from: band.clock.from });
  },
  lift(id) {
    const h = held.get(id); if (!h) return; held.delete(id); band.lift(id); note({ lift: id }); if (h.quiet || !this.loop || !store.now.tune.on) return;
    const t = store.now.tune, L = t.bars * 4, g = t.grid, end = band.beatAt(ctx.currentTime), at = ((Math.round((Math.max(h.from, h.b) - h.from) / g) * g) % L + L) % L, l = Math.min(L - at, Math.max(g, Math.round((end - h.b) / g) * g));
    // Wait until the loop is past it, or the note would sound twice.
    setTimeout(() => store.change(n => { n.tune.notes = [...n.tune.notes.filter(x => !(x.s === h.step && Math.abs(x.t - at) < .01)), { s: h.step, t: at, l }]; }, { undo: 'notes played into the loop', key: 'loop' }), 30 + g * 60000 / store.now.bpm);
  },
  startRec() { this.wake(); const c = band.clock, t = ctx.currentTime; this.take = null; this.rec = { at: t, clock: { on: c.on, beat: band.beatAt(t), from: c.from, bpm: band.bpm }, events: [{ t: 0, s: store.now }], held: [], length: 0 }; tell(); },
  stopRec() { const r = this.rec; if (!r) return null; r.length = ctx.currentTime - r.at; r.held = [...held.keys()]; this.rec = null; this.take = r.length > .3 ? r : null; tell(); return this.take; }
};
const tell = () => { for (const f of ears) f(); };
// While you record, everything that happens is written down. A slider on the move is written down 30 times a second.
function note(x) { const r = live.rec; if (!r) return; const t = ctx.currentTime - r.at, e = r.events.at(-1); if (x.s && e.s && e.drag && x.drag && t - e.t < .033) { e.s = x.s; return; } r.events.push({ t, ...x }); }
let wasOn = false;
store.listen((s, why) => { if (why === 'kept') return; band?.apply(s); note({ s, drag: why === 'drag' }); const p = live.playing; if (p !== wasOn) { wasOn = p; tell(); } });
const again = () => { if (ctx && ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); };
document.addEventListener('visibilitychange', again); for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, again, { capture: true, passive: true });
