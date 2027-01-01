// Phase Salvage · what you are working on stays in memory while you play. It is written down in its own place, two seconds after
// you change something and again when you leave, so nothing is lost if the phone closes the app without warning.
// Saving a sound, a song or a take is separate, and still happens the moment you ask.
import { watch, holds, ready } from './vault.js';
// The small storage every page on a site shares holds about 5 MB. When it is full, whole lists move to the phone's database, which has far more room, and stay there.
// 'over' is what lives there now. It is read before the rest of the app starts, so everything else reads and writes as if nothing had changed.
const over = new Map(); let odb = null;
const oput = (k, v) => new Promise(done => { if (!odb) { done(false); return; } try { const t = odb.transaction('kv', 'readwrite', { durability: 'strict' }), s = t.objectStore('kv'); if (v == null) s.delete(k); else s.put(v, k); t.oncomplete = () => done(true); t.onerror = t.onabort = () => done(false); t.commit?.(); } catch { done(false); } });
await new Promise(done => {
  const stop = setTimeout(done, 2500), end = () => { clearTimeout(stop); done(); }; let q; try { q = indexedDB.open('phase-overflow', 1); } catch { end(); return; }
  q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onerror = q.onblocked = end;
  q.onsuccess = () => { odb = q.result; odb.onversionchange = () => { odb.close(); odb = null; }; try { const c = odb.transaction('kv').objectStore('kv').openCursor(); c.onerror = end; c.onsuccess = () => { const r = c.result; if (!r) { end(); return; } if (!over.has(r.key)) over.set(r.key, r.value); r.continue(); }; } catch { end(); } };
});
// Moves one key across. The old copy goes only once the new one is safely written.
function move(k, v) { const had = over.get(k); over.set(k, v); return oput(k, v).then(ok => { if (ok) { if (mine) drop.call(mine, k); return true; } if (over.get(k) === v && had == null) over.delete(k); return false; }); }
// Makes room: the biggest lists go first, until what is left is small.
let moving = null;
function evict(goal = 6e5) {
  return moving ||= (async () => { let any = false; try { const l = Object.keys(mine).filter(k => k.startsWith('phase') && !WORK.has(k)).map(k => [k, (get.call(mine, k) || '').length]).sort((a, b) => b[1] - a[1]); let sum = l.reduce((n, x) => n + x[1], 0); for (const [k, n] of l) { if (sum <= goal || n < 4000) break; if (await move(k, get.call(mine, k))) { any = true; sum -= n; } else break; } } catch { /* as it was */ } moving = null; return any; })();
}
const WORK = new Set(['phase:current-patch', 'phase:drones', 'phase:beats', 'phase:drone-split', 'phase:key-arp', 'phase:running', 'phase:view', 'phase:used', 'phase:pedal-slots', 'phase:drone-volume', 'phase:bass-volume', 'phase:left', 'phase:left-synth', 'phase:kept']);
const pending = new Map(), P = Storage.prototype, set = P.setItem, get = P.getItem, drop = P.removeItem, wipe = P.clear;
let ended = false, mine = null; try { mine = window.localStorage; } catch { /* private mode */ }
if (mine) {
  P.setItem = function (k, v) { if (this !== mine) return set.call(this, k, v); if (ended) return; v = String(v); if (WORK.has(k) && !out) { pending.set(k, v); soon(); return; } pending.delete(k); const was = over.has(k) ? over.get(k) : get.call(this, k); if (was === v || was === lean(k, v)) return; watch(k, was, v); put(k, v); };
  P.getItem = function (k) { return this === mine && pending.has(k) ? pending.get(k) : this === mine && over.has(k) ? over.get(k) : get.call(this, k); };
  P.removeItem = function (k) { if (this === mine) { pending.delete(k); if (over.delete(k)) void oput(k, null); } return drop.call(this, k); };
  P.clear = function () { if (this === mine) { pending.clear(); for (const k of [...over.keys()]) void oput(k, null); over.clear(); } return wipe.call(this); };
}
// One ♯ or emoji in a list can make a phone store the whole list at double size. Written as \u266f it means the same and stays small.
function lean(k, v) { return k.startsWith('phase') && (v[0] === '[' || v[0] === '{') ? v.replace(/[^\x00-\xff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) : v; }
// Tossed sounds are in the vault too. When room runs out, those second copies are the first to go. One the vault doesn't hold always stays.
const TRASH = 'phase:trash', slim = (v, most) => { try { const l = JSON.parse(v); if (!Array.isArray(l)) return v; let n = 0; return JSON.stringify(l.filter(x => !x?.item || !holds(x.kind, x.item) || n++ < most)); } catch { return v; } };
function put(k, v) {
  v = lean(k, v); if (over.has(k)) { over.set(k, v); void oput(k, v).then(ok => { if (!ok) dispatchEvent(new Event('phase-full')); }); return; } try { set.call(mine, k, v); return; } catch { /* full */ }
  if (odb && k.startsWith('phase')) { void move(k, v).then(ok => { if (!ok) dispatchEvent(new Event('phase-full')); }); void evict(); return; }
  if (k === TRASH) { for (const n of [40, 0]) try { set.call(mine, k, lean(k, slim(v, n))); return; } catch { /* less, then */ } }
  else { const t = get.call(mine, TRASH); if (t) try { set.call(mine, TRASH, lean(TRASH, slim(t, 0))); } catch { /* as it was */ } }
  set.call(mine, k, v);
}
// What everything takes, biggest first: [key, characters].
// all: with the lists that moved to the database, which take no room here.
export const sizes = (all = false) => { try { return [...Object.keys(mine).filter(k => !over.has(k)).map(k => [k, k.length + (get.call(mine, k) || '').length]), ...(all ? [...over].map(([k, v]) => [k, k.length + v.length]) : [])].sort((a, b) => b[1] - a[1]); } catch { return []; } };
if (mine) ready.then(() => { try { for (const k of Object.keys(mine)) { const v = get.call(mine, k), l = v && lean(k, v); if (l && l !== v) try { set.call(mine, k, l); } catch { /* next time */ } } if (sizes().reduce((n, x) => n + x[1], 0) > 2e6) { const t = get.call(mine, TRASH); if (t) set.call(mine, TRASH, lean(TRASH, slim(t, 100))); } } catch { /* nothing lost */ } });
// Well before it is full, the biggest lists move out. And the phone is asked not to clear this app's storage by itself.
if (mine) ready.then(() => { if (sizes().reduce((n, x) => n + x[1], 0) > 15e5) void evict(); try { void navigator.storage?.persist?.(); } catch { /* it decides */ } });
// Never in the middle of a touch: a write must not disturb what you hear.
let timer = 0, first = 0, touch = 0, full = false; const count = e => { touch = e.touches.length; }; for (const t of ['touchstart', 'touchend', 'touchcancel']) addEventListener(t, count, { capture: true, passive: true });
function soon() { const t = performance.now(); first ||= t; clearTimeout(timer); timer = setTimeout(() => { if (touch > 0 && performance.now() - first < 9000) { soon(); return; } first = 0; writeDown(); }, t - first > 5000 ? 250 : 2000); }
// Deletes everything this app wrote on the phone, and writes nothing more until it opens again. Other pages on the same site are left alone.
export function wipeAll(keep = () => false) { ended = true; pending.clear(); for (const k of [...over.keys()]) if (!keep(k)) { over.delete(k); void oput(k, null); } for (const k of Object.keys(mine || {})) if (k.startsWith('phase') && !keep(k)) drop.call(mine, k); }
export function writeDown() { if (ended) return; for (const [k, v] of pending) { try { if ((over.has(k) ? over.get(k) : get.call(mine, k)) !== lean(k, v)) put(k, v); pending.delete(k); full = false; } catch { if (!full) { full = true; dispatchEvent(new Event('phase-full')); } } } }
// On the way out, whatever the app still hands over goes straight through.
let out = false; const leave = () => { out = true; writeDown(); }, back = () => { if (!document.hidden) out = false; };
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else back(); });
for (const t of ['pagehide', 'freeze']) addEventListener(t, leave); addEventListener('pageshow', back);
