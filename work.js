// Phase Salvage · what you are working on stays in memory while you play. It is written down in its own place, two seconds after
// you change something and again when you leave, so nothing is lost if the phone closes the app without warning.
// Saving a sound, a song or a take is separate, and still happens the moment you ask.
import { watch, holds, ready } from './vault.js';
const WORK = new Set(['phase:current-patch', 'phase:drones', 'phase:beats', 'phase:drone-split', 'phase:key-arp', 'phase:running', 'phase:view', 'phase:used', 'phase:pedal-slots', 'phase:drone-volume', 'phase:bass-volume', 'phase:left', 'phase:left-synth', 'phase:kept']);
const pending = new Map(), P = Storage.prototype, set = P.setItem, get = P.getItem, drop = P.removeItem, wipe = P.clear;
let ended = false, mine = null; try { mine = window.localStorage; } catch { /* private mode */ }
if (mine) {
  P.setItem = function (k, v) { if (this !== mine) return set.call(this, k, v); if (ended) return; v = String(v); if (WORK.has(k) && !out) { pending.set(k, v); soon(); return; } pending.delete(k); const was = get.call(this, k); if (was === v || was === lean(k, v)) return; watch(k, was, v); put(k, v); };
  P.getItem = function (k) { return this === mine && pending.has(k) ? pending.get(k) : get.call(this, k); };
  P.removeItem = function (k) { if (this === mine) pending.delete(k); return drop.call(this, k); };
  P.clear = function () { if (this === mine) pending.clear(); return wipe.call(this); };
}
// One ♯ or emoji in a list can make a phone store the whole list at double size. Written as \u266f it means the same and stays small.
function lean(k, v) { return k.startsWith('phase') && (v[0] === '[' || v[0] === '{') ? v.replace(/[^\x00-\xff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) : v; }
// Tossed sounds are in the vault too. When room runs out, those second copies are the first to go. One the vault doesn't hold always stays.
const TRASH = 'phase:trash', slim = (v, most) => { try { const l = JSON.parse(v); if (!Array.isArray(l)) return v; let n = 0; return JSON.stringify(l.filter(x => !x?.item || !holds(x.kind, x.item) || n++ < most)); } catch { return v; } };
function put(k, v) {
  v = lean(k, v); try { set.call(mine, k, v); return; } catch { /* full */ }
  if (k === TRASH) { for (const n of [40, 0]) try { set.call(mine, k, lean(k, slim(v, n))); return; } catch { /* less, then */ } }
  else { const t = get.call(mine, TRASH); if (t) try { set.call(mine, TRASH, lean(TRASH, slim(t, 0))); } catch { /* as it was */ } }
  set.call(mine, k, v);
}
// What everything takes, biggest first: [key, characters].
export const sizes = () => { try { return Object.keys(mine).map(k => [k, k.length + (get.call(mine, k) || '').length]).sort((a, b) => b[1] - a[1]); } catch { return []; } };
if (mine) ready.then(() => { try { for (const k of Object.keys(mine)) { const v = get.call(mine, k), l = v && lean(k, v); if (l && l !== v) try { set.call(mine, k, l); } catch { /* next time */ } } if (sizes().reduce((n, x) => n + x[1], 0) > 2e6) { const t = get.call(mine, TRASH); if (t) set.call(mine, TRASH, lean(TRASH, slim(t, 100))); } } catch { /* nothing lost */ } });
// Never in the middle of a touch: a write must not disturb what you hear.
let timer = 0, first = 0, touch = 0, full = false; const count = e => { touch = e.touches.length; }; for (const t of ['touchstart', 'touchend', 'touchcancel']) addEventListener(t, count, { capture: true, passive: true });
function soon() { const t = performance.now(); first ||= t; clearTimeout(timer); timer = setTimeout(() => { if (touch > 0 && performance.now() - first < 9000) { soon(); return; } first = 0; writeDown(); }, t - first > 5000 ? 250 : 2000); }
// Deletes everything this app wrote on the phone, and writes nothing more until it opens again. Other pages on the same site are left alone.
export function wipeAll(keep = () => false) { ended = true; pending.clear(); for (const k of Object.keys(mine || {})) if (k.startsWith('phase') && !keep(k)) drop.call(mine, k); }
export function writeDown() { if (ended) return; for (const [k, v] of pending) { try { if (get.call(mine, k) !== lean(k, v)) put(k, v); pending.delete(k); full = false; } catch { if (!full) { full = true; dispatchEvent(new Event('phase-full')); } } } }
// On the way out, whatever the app still hands over goes straight through.
let out = false; const leave = () => { out = true; writeDown(); }, back = () => { if (!document.hidden) out = false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else back(); });
for (const t of ['pagehide', 'freeze']) addEventListener(t, leave); addEventListener('pageshow', back);
