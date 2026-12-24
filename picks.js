// Your picks for each menu, in your order. 'f:' is a ready-made sound, 's:' one you saved.
const KEY = 'phase:picks';
const all = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export const picksOf = kind => { const l = all()[kind]; return Array.isArray(l) ? l.filter(r => typeof r === 'string') : []; };
export function setPicks(kind, list) { try { localStorage.setItem(KEY, JSON.stringify({ ...all(), [kind]: [...new Set(list)] })); } catch { /* no room */ } dispatchEvent(new CustomEvent('phase-picks', { detail: kind })); }
export const refName = ref => ref.slice(2);
