// Phase Salvage · keeping your saved sounds tidy: what you play, what is locked, and what can go.
import { savedVoices, replaceVoices } from './voice-storage.js';
import { picksOf } from './picks.js';
import { sigOf, works, holds, remember } from './vault.js';
import { sizes, writeDown } from './work.js';
import { playedHere } from './forsong.js';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const DAY = 86400000, USED = 'phase:used', LOCKED = 'phase:locked', TRASH = 'phase:trash', ASK = 'phase:tidy', day = t => new Date(t).toDateString();
export const KINDS = ['synth', 'drone', 'arp'];
export const mine = { synth: { get: () => savedVoices('preset'), put: v => replaceVoices(v) }, drone: { get: () => read('phase:drone-presets', []), put: v => write('phase:drone-presets', v) }, arp: { get: () => read('phase:arp-presets', []), put: v => write('phase:arp-presets', v) } };

// Playing a sound counts, at most once a minute.
const last = new Map(); let inUse = () => [];
export function used(kind, ref) {
  if (!ref) return; playedHere(kind, ref); const id = kind + ref, t = Date.now(); if (t - (last.get(id) || 0) < 60000) return; last.set(id, t);
  const all = read(USED, {}), k = all[kind] ||= {}, u = k[ref] || { n: 0, days: 0, at: 0 }; k[ref] = { n: u.n + 1, days: u.days + (day(u.at) === day(t) ? 0 : 1), at: t }; all.since ||= t; write(USED, all);
}
export const useOf = (kind, ref) => read(USED, {})[kind]?.[ref] || { n: 0, days: 0, at: 0 };
export const lately = (kind, n = 5) => Object.entries(read(USED, {})[kind] || {}).sort((a, b) => b[1].at - a[1].at).slice(0, n).map(x => x[0]);
export const touched = (kind, v) => Math.max(useOf(kind, 's:' + v.name).at, +v.when || 0);

// What you worked on without saving it is in the vault.
export { recents, dropRecents, remember } from './vault.js';
export const sameSound = (a, b) => sigOf(a) === sigOf(b);

// Why a sound is safe, or '' when it isn't. A lock you set or open yourself always wins.
export function safe(kind, name) {
  const ref = 's:' + name, own = read(LOCKED, {})[kind]?.[ref]; if (own === true) return 'locked'; if (picksOf(kind).includes(ref)) return 'favorite'; if (inUse().includes(kind + ref)) return 'in use'; if (own === false) return ''; return useOf(kind, ref).days >= 3 ? 'you keep playing it' : '';
}
export function setLock(kind, name, on) { const all = read(LOCKED, {}); (all[kind] ||= {})['s:' + name] = on; write(LOCKED, all); }

// Sorted by when you last played or saved it.
export function byTime(kind) {
  const now = Date.now(), start = new Date().setHours(0, 0, 0, 0), g = [['Today', []], ['This week', []], ['This month', []], ['Over a month ago', []]];
  for (const v of mine[kind].get()) { const t = touched(kind, v); g[t >= start ? 0 : now - t < 7 * DAY ? 1 : now - t < 30 * DAY ? 2 : 3][1].push([t, v]); }
  return g.map(([t, l]) => [t, l.sort((a, b) => b[0] - a[0]).map(x => x[1])]).filter(x => x[1].length);
}
export const loose = (age = 0) => KINDS.flatMap(k => mine[k].get().filter(v => !safe(k, v.name) && (!age || Date.now() - touched(k, v) > age * DAY)).map(v => [k, v]));
// Everything cleared goes to the trash in 📁 Sounds, so nothing is lost by one tap.
// With no room left for the trash, a sound can still go once the vault has it, and is then under 🛟 Recover.
export const canGo = list => works() && list.every(([k, v]) => holds(k, v));
export function clear(list) {
  if (!list.length) return null; const was = Object.fromEntries(KINDS.map(k => [k, mine[k].get()])), trash = read(TRASH, []); if (!write(TRASH, [...list.map(([kind, item]) => ({ kind, item, when: Date.now() })), ...trash]) && !canGo(list)) return false;
  for (const k of KINDS) { const go = new Set(list.filter(x => x[0] === k).map(x => x[1].name)); if (go.size && mine[k].put(was[k].filter(v => !go.has(v.name))) === false) { for (const j of KINDS) mine[j].put(was[j]); write(TRASH, trash); return false; } }
  return () => { for (const k of KINDS) mine[k].put(was[k]); write(TRASH, trash); };
}
const NAME = { synth: 'synth sound', drone: 'drone', arp: 'arp' }, count = list => KINDS.map(k => [k, list.filter(x => x[0] === k).length]).filter(x => x[1]).map(([k, n]) => n + ' ' + NAME[k] + (n > 1 ? 's' : '')).join(', ') || 'nothing';

export function setupTidy({ api, extras, status, changed }) {
  inUse = () => { const out = new Set(), x = extras(), p = api.getPatch(); if (p.voiceOrigin === 'saved') out.add('synths:' + p.name); for (const r of [...(x?.droneInUse?.() || []), ...(x?.listed?.() || [])]) out.add('drone' + r); const a = x?.currentArp?.(); if (a?.name) out.add('arps:' + a.name);
    // A synth sound that one of your arps or drones plays by name stays too.
    for (const v of [a, a?.second, ...mine.arp.get()]) if (v?.voice?.[1] === ':') out.add('synth' + v.voice); for (const d of mine.drone.get()) if (d.arp?.sound?.[1] === ':') out.add('synth' + d.arp.sound); return [...out]; };
  const box = el('dialog', 'approve-dialog tidy'); box.setAttribute('aria-label', 'Clean out'); document.body.append(box); box.onclick = e => { if (e.target === box) box.close(); }; let undo = null, note = '';
  const total = () => KINDS.reduce((n, k) => n + mine[k].get().length, 0);
  async function sweep(list) { if (works()) await Promise.all(list.map(([k, v]) => remember(k, v, true))); const back = clear(list); if (back === false) { note = 'There’s no room to keep a safe copy, so nothing was cleared. See what takes the space below.'; return draw(); } if (!back) return; note = 'Cleared ' + count(list) + '. You can get them back in 📁 Sounds, under 🗑 or 🛟 Recover.'; undo = () => { back(); undo = null; note = 'All back.'; changed(); draw(); }; writeDown(); changed(); status(note); draw(); }
  function draw() {
    const h = el('h2', 'free-title', '🧹 Clean out'), old = loose(30), all = loose(), n = total(), kept = n - all.length, big = (t, s, f, off, c = '') => { const b = btn(t, f, c); b.append(el('small', '', s)); b.disabled = off; return b; }; h.tabIndex = -1; h.autofocus = true;
    const every = el('select'), w = el('label', 'tidy-ask'); for (const [v, t] of [['7', 'every week'], ['30', 'every month'], ['0', 'never']]) every.add(new Option(t, v, false, +v === (read(ASK, {}).every ?? 30))); every.onchange = () => write(ASK, { ...read(ASK, {}), every: +every.value, asked: Date.now() }); w.append(el('span', '', 'Offer to clean out'), every);
    const said = el('p', 'tidy-note', note); said.setAttribute('role', 'status'); if (undo) said.append(' ', btn('↶ Undo', () => undo())); said.hidden = !note;
    box.replaceChildren(h, el('p', '', n ? 'You have ' + n + ' saved sounds. ' + kept + (kept === 1 ? ' is' : ' are') + ' safe 🔒: ones you locked, starred, use now, or played on three different days.' : 'You have no saved sounds yet.'), said,
      big('Clear what’s gone quiet', old.length ? count(old) + ' not saved or played in a month' : 'Nothing is over a month old', () => sweep(old), !old.length, 'tape-yes'), big('Clear everything that isn’t 🔒', all.length ? count(all) : 'Everything left is safe', () => sweep(all), !all.length), big('Look through them first', 'Sorted by when you last played them. Tap 🔓 to lock one.', () => { box.close(); api.sounds?.('synth', 'mine'); }, !n), w, space(), el('p', 'tidy-small', 'Ready-made sounds, songs, takes and whole setups are never touched.'), btn('Done', () => box.close()));
  }
  // What fills the app's small storage, in plain words. About 5 million characters is all a phone gives.
  const WHAT = { 'phase-salvage:voices:v1': 'Synth sounds', 'phase:drone-presets': 'Drones', 'phase:arp-presets': 'Arps', 'phase:setups': 'Sessions', 'phase:trash': 'Trash', 'phase:palettes': 'Palettes', 'phase:drone-sets': 'Drone sets', 'phase:arp-patterns': 'Patterns', 'phase:scenes': 'Scenes' };
  function space() {
    const l = sizes(), sum = l.reduce((n, x) => n + x[1], 0), pc = n => n / 5242880 * 100, box2 = el('div', 'tidy-small'), by = {}; for (const [k, n] of l) { const t = WHAT[k] || (k.startsWith('phase') ? k.startsWith('phase:left') ? 'Unsaved changes' : 'Settings and the rest' : 'Your other pages on this site'); by[t] = (by[t] || 0) + n; }
    box2.append(el('b', '', 'Space used: ' + (pc(sum) < 1 ? 'under 1' : Math.min(100, Math.round(pc(sum)))) + '%')); const big = Object.entries(by).sort((a, b) => b[1] - a[1]).filter(x => pc(x[1]) >= 1).slice(0, 5); if (big.length) box2.append(el('div', '', big.map(([t, n]) => t + ' ' + Math.round(pc(n)) + '%').join(' · ')));
    if (read('phase:setups', []).length) box2.append(btn('🗂 Delete old sessions', () => { box.close(); api.library?.('setup'); })); return box2;
  }
  const open = () => { undo = null; note = ''; draw(); if (!box.open) box.showModal(); };
  // Once in a while, a small offer. It never clears anything by itself.
  setTimeout(() => { const ask = read(ASK, {}), every = ask.every ?? 30, old = loose(30); if (!every || !old.length || Date.now() - (ask.asked || 0) < every * DAY || document.querySelector('dialog[open]')) return; write(ASK, { ...ask, asked: Date.now() }); extras()?.nudge?.(old.length + ' saved sound' + (old.length > 1 ? 's haven’t' : ' hasn’t') + ' been saved or played in a month.', [['🧹 Clean out', open]]); }, 4000);
  return { open };
}
