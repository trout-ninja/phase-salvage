// Phase Salvage · For this song: the sounds you have played with the song that is open, newest first, and a few ready-made ones that fit it. They lead every sound menu.
const KEY = 'phase:by-song', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* full */ } };
let place = () => null; export const songPlace = f => { place = f; };
function change(fn) { const id = place(); if (id == null) return false; const all = read(), s = all[id] ||= {}; if (fn(s) === false) return false; s.at = Date.now(); const ids = Object.keys(all); if (ids.length > 40) for (const k of ids.sort((a, b) => (all[b].at || 0) - (all[a].at || 0)).slice(40)) delete all[k]; write(all); dispatchEvent(new Event('phase-for-song')); return true; }
export const forget = id => { const all = read(); delete all[id]; write(all); };
// Trying suggestions doesn't count as playing one.
export function playedHere(kind, ref) { if (!ref || document.body.classList.contains('auditioning')) return; change(s => { const l = s[kind] || []; if (l[0] === ref) return false; s[kind] = [ref, ...l.filter(x => x !== ref)].slice(0, 6); }); }
export const fitsHere = (sig, lists) => change(s => { s.fit = { sig, ...lists }; });
export const fitSig = () => read()[place()]?.fit?.sig || '';
// [ref, what the menu says]
export function songRefs(kind) { const s = read()[place()] || {}, mine = (s[kind] || []).slice(0, 5), fit = (s.fit?.[kind] || []).filter(r => !mine.includes(r)); return [...mine.map(r => [r, r.slice(2)]), ...fit.slice(0, 4).map(r => [r, '✨ ' + r.slice(2)])]; }
export const SONG = '🎵 For this song';
