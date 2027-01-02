// Melody: a grid to write on. Tap to add a note, drag right to make it longer, tap a note to take it out.
import { h, btn, choice, say } from './jam-ui.js';
import { store } from './jam-store.js';
import { live } from './jam-live.js';
import { clamp, midiOf, noteName, sizeOf } from './jam-music.js';
let page = 0, low = 0, grid = null, drag = null, serial = 0;
const wide = () => innerWidth > innerHeight, cols = g => (g === 1 / 3 ? 3 : g === .25 ? 4 : 2) * (wide() ? 4 : 2) * (g === .5 ? (wide() ? 1 : 2) : 1);
const near = (a, b) => Math.abs(a - b) < .01;
export function melodyPage(s, go) {
  const t = s.tune, size = sizeOf(s.scale), g = t.grid, n = cols(g), span = n * g, pages = Math.max(1, Math.round(t.bars * 4 / span)), rows = wide() ? size + 1 : size * 2 + 1; page = clamp(page, 0, pages - 1); low = clamp(low, -size * 2, size * 2); const from = page * span, bar = Math.floor(from / 4) + 1;
  const edit = (what, f, key = '') => store.change(x => f(x.tune), { undo: what, key });
  const top = h('div', { class: 'bar' }, btn(t.on ? '■' : '▶', () => { live.wake(); if (!t.on && !t.notes.length) { say('Tap the grid to write a note first.'); return; } store.change(x => { x.tune.on = !x.tune.on; }); }, { class: 'num vt' + (t.on ? ' on' : ''), label: t.on ? 'Stop the melody' : 'Play the melody' }),
    choice('Length', [[1, '1 bar'], [2, '2 bars'], [4, '4 bars'], [8, '8 bars'], [16, '16 bars']], t.bars, v => edit('length', x => { x.bars = v; x.notes = x.notes.filter(q => q.t < v * 4).map(q => ({ ...q, l: Math.min(q.l, v * 4 - q.t) })); })), choice('Grid', [[.5, '1/8'], [.25, '1/16'], [1 / 3, 'Triplets']], g, v => { page = 0; edit('grid', x => { x.grid = v; }); }), btn('⋯', () => more(t, edit, bar), { class: 'small', label: 'More' }));
  const names = h('div', { class: 'names keys vt' }, Array.from({ length: rows }, (_, r) => { const step = low + rows - 1 - r, m = midiOf(s, step, t.oct); return h('button', { class: 'pad' + (((step % size) + size) % size ? '' : ' root'), text: noteName(m), data: { step }, label: 'Hear ' + noteName(m) }); }));
  grid = h('div', { class: 'grid' }); grid.style.setProperty('--n', n); grid.style.setProperty('--r', rows); grid.info = { from, g, n, rows, low };
  for (let r = 0; r < rows; r++) { const root = !((((low + rows - 1 - r) % size) + size) % size); for (let c = 0; c < n; c++) grid.append(h('i', { class: (root ? 'root ' : '') + (near((from + c * g) % 1, 0) ? 'beat' : '') })); }
  for (const q of t.notes) { const r = low + rows - 1 - q.s, c = (q.t - from) / g; if (r < 0 || r >= rows || c + q.l / g <= .01 || c >= n - .01) continue; const a = Math.max(0, c), b = Math.min(n, c + q.l / g), x = h('u', {}); x.style.cssText = `left:${a / n * 100}%;width:${(b - a) / n * 100}%;top:${r / rows * 100}%;height:${100 / rows}%`; grid.append(x); }
  grid.append(h('s')); const out = t.notes.filter(q => q.s < low || q.s >= low + rows).length;
  const foot = h('div', { class: 'bar' }, btn('‹', () => { page--; go(); }, { class: 'small', label: 'Earlier', ...(page ? {} : { disabled: '' }) }), h('span', { class: 'where', text: 'Bar ' + bar + (span < 4 ? (near(from % 4, 0) ? ', first half' : ', second half') : '') + ' of ' + t.bars }), btn('›', () => { page++; go(); }, { class: 'small', label: 'Later', ...(page < pages - 1 ? {} : { disabled: '' }) }), btn('▲', () => { low += size; go(); }, { class: 'small', label: 'Show higher notes' }), btn('▼', () => { low -= size; go(); }, { class: 'small', label: 'Show lower notes' }), h('span', { class: 'hint', text: out ? out + ' out of view' : '' }));
  grid.onpointerdown = e => { if (drag || e.button > 0) return; e.preventDefault(); const k = cell(e); live.wake(); const tune = store.now.tune, hit = tune.notes.find(q => q.s === k.s && k.t >= q.t - .01 && k.t < q.t + q.l - .01), id = 'g' + ++serial;
    if (hit) { edit('note taken out', x => { x.notes = x.notes.filter(q => !(q.s === hit.s && near(q.t, hit.t))); }); return; }
    drag = { pid: e.pointerId, s: k.s, t: k.t, l: g, id }; grid.setPointerCapture(e.pointerId); live.hear(id, k.s); drag.el = h('u', { class: 'new' }); grid.append(drag.el); shape(); };
  grid.onpointermove = e => { if (drag?.pid !== e.pointerId) return; const k = cell(e); drag.l = Math.max(g, k.t - drag.t + g); shape(); };
  const end = e => { if (drag?.pid !== e.pointerId) return; const d = drag; drag = null; live.hush(d.id); edit('note', x => { x.notes = [...x.notes.filter(q => !(q.s === d.s && q.t >= d.t - .01 && q.t < d.t + d.l - .01)), { s: d.s, t: d.t, l: d.l }]; }); }; grid.onpointerup = end; grid.onpointercancel = end;
  return [h('section', { class: 'voice vt grow write' }, top, h('div', { class: 'roll' }, names, grid), foot)];
}
function cell(e) { const i = grid.info, b = grid.getBoundingClientRect(), c = clamp(Math.floor((e.clientX - b.left) / b.width * i.n), 0, i.n - 1), r = clamp(Math.floor((e.clientY - b.top) / b.height * i.rows), 0, i.rows - 1); return { s: i.low + i.rows - 1 - r, t: i.from + c * i.g }; }
function shape() { const i = grid.info, r = i.low + i.rows - 1 - drag.s; drag.el.style.cssText = `left:${(drag.t - i.from) / i.g / i.n * 100}%;width:${drag.l / i.g / i.n * 100}%;top:${r / i.rows * 100}%;height:${100 / i.rows}%`; }
export const dragging = () => !!drag;
// Where the loop is now.
export function playhead(beat) { const p = grid?.lastChild?.tagName === 'S' ? grid.lastChild : grid?.querySelector('s'); if (!p) return; const i = grid.info, x = beat == null ? -1 : (beat - i.from) / (i.n * i.g); p.style.display = x >= 0 && x < 1 ? 'block' : 'none'; p.style.left = x * 100 + '%'; }
async function more(t, edit, bar) {
  const { sheet, keepIt } = await import('./jam-ui.js'), { tuneFile } = await import('./jam-files.js'), size = sizeOf(store.now.scale);
  const all = (text, what, f) => btn(text, () => { sh.close(); edit(what, f); }, { class: 'wide' });
  const sh = sheet('Melody', () => [
    t.bars > 1 && all('Copy bar ' + bar + ' to every bar', 'copied bar', x => { const a = (bar - 1) * 4, one = x.notes.filter(q => q.t >= a - .01 && q.t < a + 4 - .01).map(q => ({ ...q, t: q.t - a, l: Math.min(q.l, 4 - q.t + a) })); x.notes = Array.from({ length: x.bars }, (_, k) => one.map(q => ({ ...q, t: q.t + k * 4 }))).flat(); }),
    all('Up one octave', 'octave', x => { x.notes.forEach(q => { q.s += size; }); }), all('Down one octave', 'octave', x => { x.notes.forEach(q => { q.s -= size; }); }), all('Up one step', 'step', x => { x.notes.forEach(q => { q.s++; }); }), all('Down one step', 'step', x => { x.notes.forEach(q => { q.s--; }); }),
    btn('Save this melody', () => { sh.close(); const s = store.now; keepIt('tune', 'Save this melody', store.free('tune', 'Melody'), { bars: s.tune.bars, grid: s.tune.grid, oct: s.tune.oct, notes: s.tune.notes, scale: s.scale }); }, { class: 'wide', ...(t.notes.length ? {} : { disabled: '' }) }), btn('WAV of the melody', () => { sh.close(); tuneFile(); }, { class: 'wide', ...(t.notes.length ? {} : { disabled: '' }) }), all('Clear every note', 'cleared melody', x => { x.notes = []; })]);
}
