// Saved: everything you kept, in five folders. Nothing of yours is anywhere else.
import { h, btn, sheet, say, askName, keepIt } from './jam-ui.js';
import { store, KINDS, clean } from './jam-store.js';
import { live } from './jam-live.js';
import { restep } from './jam-music.js';
import { wear, wearArp } from './jam-page-sound.js';
import { give } from './jam-files.js';
let open = 'jam';
const day = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const keepJam = () => keepIt('jam', 'Save the whole jam', store.free('jam', 'Jam'), store.now);
function load(x, where) {
  if (x.kind === 'arp') { wearArp(x.data, x.name); live.wake(); store.change(s => { s.arp.on = true; }); }
  else if (x.kind === 'drone' || x.kind === 'voice') { wear(where, { ...x.data, name: x.name }); if (x.kind === 'drone') { live.wake(); store.change(s => { s.drones[where].on = true; }); } }
  else if (x.kind === 'tune') store.change(s => { const d = x.data; Object.assign(s.tune, { bars: d.bars, grid: d.grid, oct: d.oct, notes: d.notes.map(n => ({ ...n, s: restep(n.s, d.scale || s.scale, s.scale) })) }); }, { undo: 'melody “' + x.name + '”' });
  else { live.stop(); const j = clean(x.data); store.change(s => { Object.assign(s, j); s.drones.forEach(d => { d.on = false; }); s.tune.on = s.arp.on = false; }, { undo: 'jam “' + x.name + '”' }); }
  say('“' + x.name + '” is on.', 'Undo', () => store.undo());
}
const use = x => { if (x.kind === 'voice') { const sh = sheet('Use “' + x.name + '” for', () => [btn('The melody', () => { sh.close(); load(x, 'tune'); }, { class: 'wide vt' }), btn('The arp', () => { sh.close(); load(x, 'arp'); }, { class: 'wide va' })], { done: 'Cancel' }); return; } if (x.kind !== 'drone') { load(x); return; } const sh = sheet('Put “' + x.name + '” on which drone?', () => store.now.drones.map((d, i) => btn((i + 1) + ' · now ' + d.voice.name, () => { sh.close(); load(x, i); }, { class: 'wide v' + i })), { done: 'Cancel' }); };
const more = x => { const sh = sheet(x.name, () => [btn('Rename', () => { sh.close(); askName('Rename', x.name, 'Rename', n => { if (n !== x.name && store.named(x.kind, n)) { say('“' + n + '” is already there.'); return false; } store.rename(x.id, n); }); }, { class: 'wide' }), btn('Delete', () => { sh.close(); const back = store.drop(x.id); say('“' + x.name + '” is deleted.', 'Undo', back, 12000); }, { class: 'wide danger' })]); };
export function savedPage(s, go) {
  const list = store.kept(open), file = h('input', { type: 'file', accept: '.json,application/json', hidden: '', onchange: async e => { const f = e.target.files[0]; if (!f) return; try { const n = store.bring(await f.text()); say(n ? n + (n === 1 ? ' thing' : ' things') + ' added.' : 'Everything in that file is here already.'); } catch (x) { say(x.message === 'full' ? 'The phone is out of space for this app.' : 'That file isn’t a backup from this app.'); } } });
  return [h('section', { class: 'voice grow saved' }, h('div', { class: 'tabs', role: 'group', label: 'Folder' }, Object.entries(KINDS).map(([k, name]) => btn(name + ' · ' + store.kept(k).length, () => { open = k; go(); }, { class: k === open ? 'on' : '', pressed: k === open ? 'yes' : 'no' }))),
    h('div', { class: 'list' }, list.length ? list.map(x => h('div', { class: 'item' }, btn('', () => use(x), { class: 'line', label: 'Use ' + x.name }), btn('⋯', () => more(x), { class: 'small', label: x.name + ': rename or delete' }))) : h('p', { class: 'hint', text: { jam: 'A whole jam is everything at once: three drones, the arp, the melody, key and tempo.', drone: 'Drones you save on the Sound page land here.', arp: 'Arps you save on the Sound page land here, sound and pattern together.', voice: 'Synth sounds you save land here. The melody and the arp can both use them.', tune: 'Melodies you save on the Melody page land here.' }[open] })),
    h('div', { class: 'bar' }, btn('Save the whole jam', keepJam, { class: 'main' }), btn('Backup', () => give([new File([store.backup()], 'Jam backup.json', { type: 'application/json' })]), { class: 'small' }), btn('Bring in', () => file.click(), { class: 'small', label: 'Bring in a backup' }), file))].map(n => { n.querySelectorAll('.item .line').forEach((b, i) => b.append(h('b', { text: list[i].name }), h('span', { text: day(list[i].at) }))); return n; });
}
