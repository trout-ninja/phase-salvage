// Phase Salvage · when a preset was last saved or changed, said the same way everywhere.
// Making a date formatter is slow and every menu needs dozens of dates, so there is one of each, made once.
const SHORT = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, thisYear = new Intl.DateTimeFormat('en-US', SHORT), anyYear = new Intl.DateTimeFormat('en-US', { ...SHORT, year: 'numeric' });
export function whenText(ms) {
  if (!Number.isFinite(+ms) || !+ms) return ''; const d = new Date(+ms);
  return (d.getFullYear() === new Date().getFullYear() ? thisYear : anyYear).format(d);
}
export const stamp = v => whenText(v?.when) || 'no date';
// The sounds you saved last lead every menu, so a new one is right there.
export const JUST = '💾 Just saved', newest = (list, n = 5) => list.map((v, i) => [v, i]).filter(([v]) => v.when).sort((a, b) => b[0].when - a[0].when).slice(0, n);
export const dated = v => v.name + (v.when ? ' · ' + whenText(v.when) : '');

// The order your saved sounds come in, the same in every menu and in 📁. Each comes with its place in the saved list, which is what a menu picks by.
export const ORDERS = { new: 'Newest first', old: 'Oldest first', played: 'Last played', name: 'A to Z' }, ORDER = 'phase:sound-order';
const readOf = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const orderNow = () => { const v = readOf(ORDER, 'new'); return ORDERS[v] || v === 'kind' ? v : 'new'; };
export const playedAt = (kind, ref) => +readOf('phase:used', {})[kind]?.[ref]?.at || 0;
export function setOrder(v) { try { localStorage.setItem(ORDER, JSON.stringify(v)); } catch { /* private mode */ } }
const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'en', { numeric: true, sensitivity: 'base' });
export function inOrder(list, kind, how = orderNow()) {
  const l = list.map((v, i) => [v, i]), t = v => +v.when || 0, last = v => playedAt(kind, 's:' + v.name) || t(v);
  // A sound with no date was saved before dates were kept, so it counts as the oldest.
  if (how === 'name') return l.sort((a, b) => byName(a[0], b[0])); if (how === 'old') return l.sort((a, b) => t(a[0]) - t(b[0]) || b[1] - a[1]); if (how === 'played') return l.sort((a, b) => last(b[0]) - last(a[0]) || a[1] - b[1]); return l.sort((a, b) => t(b[0]) - t(a[0]) || a[1] - b[1]);
}
