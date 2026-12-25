// Phase Salvage · what you are working on stays in memory while you play. It is written down once, when you leave the app.
// Saving a sound, a song or a take is separate, and still happens the moment you ask.
const WORK = new Set(['phase:current-patch', 'phase:drones', 'phase:beats', 'phase:drone-split', 'phase:key-arp', 'phase:running', 'phase:view', 'phase:used', 'phase:pedal-slots', 'phase:drone-volume', 'phase:bass-volume', 'phase:left', 'phase:left-synth']);
const pending = new Map(), P = Storage.prototype, set = P.setItem, get = P.getItem, drop = P.removeItem, wipe = P.clear;
let mine = null; try { mine = window.localStorage; } catch { /* private mode */ }
if (mine) {
  P.setItem = function (k, v) { if (this !== mine) return set.call(this, k, v); v = String(v); if (WORK.has(k) && !out) { pending.set(k, v); return; } pending.delete(k); if (get.call(this, k) === v) return; return set.call(this, k, v); };
  P.getItem = function (k) { return this === mine && pending.has(k) ? pending.get(k) : get.call(this, k); };
  P.removeItem = function (k) { if (this === mine) pending.delete(k); return drop.call(this, k); };
  P.clear = function () { if (this === mine) pending.clear(); return wipe.call(this); };
}
export function writeDown() { for (const [k, v] of pending) { try { if (get.call(mine, k) !== v) set.call(mine, k, v); pending.delete(k); } catch { /* full: it stays in memory */ } } }
// On the way out, whatever the app still hands over goes straight through.
let out = false; const leave = () => { out = true; writeDown(); }, back = () => { if (!document.hidden) out = false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else back(); });
for (const t of ['pagehide', 'freeze']) addEventListener(t, leave); addEventListener('pageshow', back);
