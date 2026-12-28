// Phase Salvage · when a preset was last saved or changed, said the same way everywhere.
export function whenText(ms) {
  if (!Number.isFinite(+ms) || !+ms) return ''; const d = new Date(+ms), o = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }; if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
  return d.toLocaleString('en-US', o);
}
export const stamp = v => whenText(v?.when) || 'no date';
// The sounds you saved last lead every menu, so a new one is right there.
export const JUST = '💾 Just saved', newest = (list, n = 5) => list.map((v, i) => [v, i]).filter(([v]) => v.when).sort((a, b) => b[0].when - a[0].when).slice(0, n);
export const dated = v => v.name + (v.when ? ' · ' + whenText(v.when) : '');
