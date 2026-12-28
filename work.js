// Phase Salvage · what you are working on stays in memory while you play. It is written down in its own place, two seconds after
// you change something and again when you leave, so nothing is lost if the phone closes the app without warning.
// Saving a sound, a song or a take is separate, and still happens the moment you ask.
import { watch } from './vault.js';
const WORK = new Set(['phase:current-patch', 'phase:drones', 'phase:beats', 'phase:drone-split', 'phase:key-arp', 'phase:running', 'phase:view', 'phase:used', 'phase:pedal-slots', 'phase:drone-volume', 'phase:bass-volume', 'phase:left', 'phase:left-synth', 'phase:kept']);
const pending = new Map(), P = Storage.prototype, set = P.setItem, get = P.getItem, drop = P.removeItem, wipe = P.clear;
let mine = null; try { mine = window.localStorage; } catch { /* private mode */ }
if (mine) {
  P.setItem = function (k, v) { if (this !== mine) return set.call(this, k, v); v = String(v); if (WORK.has(k) && !out) { pending.set(k, v); soon(); return; } pending.delete(k); const was = get.call(this, k); if (was === v) return; watch(k, was, v); return set.call(this, k, v); };
  P.getItem = function (k) { return this === mine && pending.has(k) ? pending.get(k) : get.call(this, k); };
  P.removeItem = function (k) { if (this === mine) pending.delete(k); return drop.call(this, k); };
  P.clear = function () { if (this === mine) pending.clear(); return wipe.call(this); };
}
// Never in the middle of a touch: a write must not disturb what you hear.
let timer = 0, first = 0, touch = 0, full = false; const count = e => { touch = e.touches.length; }; for (const t of ['touchstart', 'touchend', 'touchcancel']) addEventListener(t, count, { capture: true, passive: true });
function soon() { const t = performance.now(); first ||= t; clearTimeout(timer); timer = setTimeout(() => { if (touch > 0 && performance.now() - first < 9000) { soon(); return; } first = 0; writeDown(); }, t - first > 5000 ? 250 : 2000); }
export function writeDown() { for (const [k, v] of pending) { try { if (get.call(mine, k) !== v) set.call(mine, k, v); pending.delete(k); } catch { if (!full) { full = true; dispatchEvent(new Event('phase-full')); } } } }
// On the way out, whatever the app still hands over goes straight through.
let out = false; const leave = () => { out = true; writeDown(); }, back = () => { if (!document.hidden) out = false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else back(); });
for (const t of ['pagehide', 'freeze']) addEventListener(t, leave); addEventListener('pageshow', back);
