// Phase Salvage · the vault. Every version of a synth, drone or arp you make goes in here by itself, and so does any saved one that is replaced, renamed or tossed.
// It lives in the phone's database, not in the small storage the settings use, so it has room and never slows the sound.
const NAME = 'phase-vault', STORE = 'versions', EACH = 60, MOST = 600, DESKS = 80, KINDS = ['synth', 'drone', 'arp', 'desk'];
const read = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v.filter(x => x?.item && KINDS.includes(x.kind)) : []; } catch { return []; } };
const sorted = v => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
export const sigOf = x => { const { name, when, saved, voiceOrigin, bpm, tuning, on, latch, ...rest } = x || {}; return JSON.stringify(sorted(rest)); };
const mark = s => { let h = 5381, g = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = (h * 33 ^ c) >>> 0; g = (g * 31 + c) >>> 0; } return h.toString(36) + g.toString(36) + s.length; };
let db = null, broken = false, all = new Map(); const onDisk = new Set();
const idOf = (kind, item) => kind + '|' + (item.name || 'No name') + '|' + mark(sigOf(item));
// Is this very sound written down in here? And can the vault take more?
export const holds = (kind, item) => { const id = idOf(kind, item || {}); return onDisk.has(id) && all.has(id); };
export const works = () => !!db && !broken;
const tx = f => { if (!db) return Promise.resolve(false); return new Promise(done => { try { const t = db.transaction(STORE, 'readwrite'); f(t.objectStore(STORE)); t.oncomplete = () => done(true); t.onerror = t.onabort = () => done(false); } catch { done(false); } }); };
// No database on this phone: the newest few still go in the ordinary storage.
const plain = () => { if (!broken) return; try { localStorage.setItem('phase:kept', JSON.stringify(KINDS.flatMap(k => recents(k).slice(0, k === 'desk' ? 3 : 15)))); } catch { /* full */ } };
export const recents = kind => [...all.values()].filter(x => x.kind === kind).sort((a, b) => b.when - a.when);
export const lost = (kind, name) => recents(kind).find(x => x.item.name === name)?.item || null;
export function remember(kind, item, saved = false) {
  if (!item || !KINDS.includes(kind)) return; const name = item.name || 'No name', id = kind + '|' + name + '|' + mark(sigOf(item)), was = all.get(id), x = { id, kind, item: was ? was.item : JSON.parse(JSON.stringify(item)), when: Date.now(), saved: saved || !!was?.saved };
  all.set(id, x); const gone = thin(kind, name); gone.forEach(g => onDisk.delete(g)); const done = tx(s => { s.put(x); gone.forEach(g => s.delete(g)); }).then(ok => { if (ok && all.has(id)) onDisk.add(id); return ok; }); plain(); return done;
}
// Too many of one name: the two closest in time become one. The newest 20 and anything you had saved always stay.
function thin(kind, name) {
  const out = [], cut = x => { all.delete(x.id); out.push(x.id); }; let l = recents(kind).filter(x => (x.item.name || 'No name') === name);
  while (l.length > EACH) { let at = -1, gap = Infinity; for (let i = 20; i < l.length; i++) if (!l[i].saved && l[i - 1].when - l[i].when < gap) { gap = l[i - 1].when - l[i].when; at = i; } if (at < 0) break; cut(l[at]); l.splice(at, 1); }
  l = recents(kind); const most = kind === 'desk' ? DESKS : MOST;
  // Whole combos: the last 20 stay as they are, older ones thin out where they are closest in time, so last week isn't pushed out by the last ten minutes.
  if (kind === 'desk') while (l.length > most) { let at = 20, gap = Infinity; for (let i = 20; i < l.length; i++) if (l[i - 1].when - l[i].when < gap) { gap = l[i - 1].when - l[i].when; at = i; } cut(l[at]); l.splice(at, 1); }
  for (let i = l.length - 1; i >= 0 && l.length > most; i--) if (!l[i].saved) { cut(l[i]); l.splice(i, 1); } return out;
}
// For a full wipe: let go of the database so it can be deleted.
export function closeVault() { try { db?.close(); } catch { /* closed */ } db = null; broken = false; all = new Map(); onDisk.clear(); }
export function dropRecents(kind, test = () => true) { const ids = recents(kind).filter(test).map(x => x.id); ids.forEach(i => { all.delete(i); onDisk.delete(i); }); void tx(s => ids.forEach(i => s.delete(i))); plain(); }
// Called just before a list of saved sounds is written: whatever is missing or different in the new one is kept.
const LISTS = { 'phase-salvage:voices:v1': 'synth', 'phase:drone-presets': 'drone', 'phase:arp-presets': 'arp' };
export function watch(key, was, now) {
  const kind = Object.hasOwn(LISTS, key) && LISTS[key]; if (!kind || !was || was === now) return;
  try { const next = new Set((JSON.parse(now) || []).map(v => v?.name + '|' + sigOf(v))); for (const v of JSON.parse(was) || []) if (v?.name && !next.has(v.name + '|' + sigOf(v))) remember(kind, v, true); } catch { /* not a list */ }
}
export const ready = new Promise(done => {
  const fail = () => { broken = true; for (const x of read('phase:kept')) remember(x.kind, x.item); done(); };
  let q; try { q = indexedDB.open(NAME, 1); } catch { fail(); return; }
  q.onupgradeneeded = () => q.result.createObjectStore(STORE, { keyPath: 'id' }); q.onerror = fail;
  q.onsuccess = () => {
    db = q.result; db.onversionchange = () => { db.close(); db = null; }; const g = db.transaction(STORE).objectStore(STORE).getAll(); g.onerror = fail;
    g.onsuccess = async () => {
      const early = all; all = new Map(g.result.map(x => [x.id, x])); for (const [k, v] of early) all.set(k, v);
      // What earlier versions kept moves in here. The old copies go only once these are written.
      const old = ['phase:kept', 'phase:recent'].flatMap(read), left = ['phase:left', 'phase:left-arp', 'phase:left-synth'];
      for (const x of old) { const id = x.kind + '|' + (x.item.name || 'No name') + '|' + mark(sigOf(x.item)); if (!all.has(id)) all.set(id, { id, kind: x.kind, item: x.item, when: x.when || Date.now(), saved: false }); }
      left.forEach((k, i) => { try { for (const v of Object.values(JSON.parse(localStorage.getItem(k)) || {})) { const kind = ['drone', 'arp', 'synth'][i], id = kind + '|' + (v.name || 'No name') + '|' + mark(sigOf(v)); if (!all.has(id)) all.set(id, { id, kind, item: v, when: Date.now(), saved: false }); } } catch { /* nothing there */ } });
      const ok = await tx(s => { for (const x of all.values()) s.put(x); }); if (ok) for (const k of all.keys()) onDisk.add(k); if (ok && old.length) { localStorage.removeItem('phase:kept'); localStorage.removeItem('phase:recent'); }
      dispatchEvent(new Event('phase-vault')); done();
    };
  };
});
