// Puts it together: the top bar, the pages, and what is drawn again when something changes.
import { VERSION } from './jam-version.js';
import { h, btn, sheet, say, hush } from './jam-ui.js';
import { store, onTrouble } from './jam-store.js';
import { live } from './jam-live.js';
import { NAMES, SCALES, restep, sizeOf, clamp } from './jam-music.js';
import { jamPage } from './jam-page-jam.js';
import { melodyPage, playhead, dragging } from './jam-page-melody.js';
import { soundPage } from './jam-page-sound.js';
import { savedPage } from './jam-page-saved.js';
import { takeFile } from './jam-files.js';
const $ = id => document.getElementById(id), pages = { jam: ['Jam', jamPage], melody: ['Melody', melodyPage], sound: ['Sound', soundPage], saved: ['Saved', savedPage] }; let page = 'jam', who = 0, shown = '';
live.hear = (id, step) => live.press(id, step, true); live.hush = id => live.lift(id);
export function go(p = page, w = who) { page = p; who = w; draw(); }
function draw() {
  const s = store.now, main = $('page'), old = [...main.querySelectorAll('.list,.shape')].map(n => n.scrollTop), key = page + who; main.dataset.page = page; main.replaceChildren(...pages[page][1](s, go, who)); if (key === shown) [...main.querySelectorAll('.list,.shape')].forEach((n, i) => { n.scrollTop = old[i] || 0; }); shown = key; top();
  $('tabs').replaceChildren(...Object.entries(pages).map(([k, [n]]) => btn(n, () => go(k), { class: k === page ? 'on' : '', ...(k === page ? { 'aria-current': 'page' } : {}) })));
}
function top() {
  const s = store.now, on = live.playing, r = live.rec;
  $('top').replaceChildren(btn(on ? '■' : '▶', () => on ? live.stop() : live.play(), { class: 'go' + (on ? ' on' : ''), label: on ? 'Stop everything' : 'Play' }), h('button', { class: 'tempo', onclick: tempo, label: 'Tempo, ' + s.bpm }, h('b', { text: String(s.bpm) }), h('i', { id: 'beat' })), btn(NAMES[s.root] + ' ' + SCALES[s.scale][0], keySheet, { class: 'key', label: 'Key: ' + NAMES[s.root] + ' ' + SCALES[s.scale][0] }),
    btn('↶', () => { const n = store.undo(); if (n) say('Undone: ' + n + '.', 'Redo', () => store.redo()); }, { label: store.undoName ? 'Undo ' + store.undoName : 'Nothing to undo', ...(store.undoName ? {} : { disabled: '' }) }), btn(r ? '■ 0:00' : '● Rec', () => { if (live.rec) { live.stopRec(); hush(); takeFile(); } else { live.startRec(); say('Recording every voice on its own.'); } }, { class: 'rec' + (r ? ' on' : ''), id: 'rec', label: r ? 'Stop recording' : 'Record the jam' }));
}
let taps = [];
function tempo() {
  const set = v => { const x = Math.round(clamp(v, 20, 300) * 100) / 100; if (Number.isFinite(x)) store.change(s => { s.bpm = x; }, { undo: 'tempo', key: 'bpm' }); sh.draw(); };
  const sh = sheet('Tempo', () => { const i = h('input', { type: 'number', inputmode: 'decimal', step: '.01', min: 20, max: 300, value: store.now.bpm, label: 'Beats per minute', onchange: e => set(+e.target.value) }), c = store.now.click; return [h('div', { class: 'bar nums' }, btn('−1', () => set(store.now.bpm - 1)), btn('−.01', () => set(store.now.bpm - .01)), i, btn('+.01', () => set(store.now.bpm + .01)), btn('+1', () => set(store.now.bpm + 1))), h('div', { class: 'bar' }, btn('Tap the beat', () => { const t = performance.now(); taps = taps.filter(x => t - x < 6000 && taps.length < 12); if (taps.length && t - taps.at(-1) > 2500) taps = []; taps.push(t); if (taps.length > 2) set(60000 * (taps.length - 1) / (t - taps[0])); }, { class: 'wide' }), btn('Click ' + (c ? 'on' : 'off'), () => { live.wake(); store.change(s => { s.click = !s.click; }); sh.draw(); }, { class: 'wide' + (c ? ' on' : ''), pressed: c ? 'yes' : 'no' })), h('p', { class: 'hint', text: 'The click is never in a WAV.' })]; }, { done: 'Done' });
}
function keySheet() {
  const sh = sheet('Key', () => { const s = store.now; return [h('div', { class: 'roots' }, NAMES.map((n, i) => btn(n, () => { store.change(x => { x.root = i; }, { undo: 'key', key: 'key' }); sh.draw(); }, { class: i === s.root ? 'on' : '', pressed: i === s.root ? 'yes' : 'no' }))), h('div', { class: 'scales' }, Object.entries(SCALES).map(([k, [n]]) => btn(n, () => { store.change(x => { const size = sizeOf(k); for (const d of [...x.drones, x.arp]) { let t = restep(d.step, x.scale, k); if (t >= size) { t -= size; d.oct++; } d.step = Math.max(0, t); } for (const q of x.tune.notes) q.s = restep(q.s, x.scale, k); x.scale = k; }, { undo: 'scale', key: 'scale' }); sh.draw(); }, { class: k === s.scale ? 'on' : '', pressed: k === s.scale ? 'yes' : 'no' }))), h('p', { class: 'hint', text: 'Everything moves along with the key.' })]; }, { done: 'Done' });
}
store.listen((s, why) => { if (why === 'drag') { top(); document.querySelector('.shape .dot')?.classList.add('on'); return; } if (dragging()) return; draw(); }); live.listen(draw);
onTrouble(() => say('The phone is out of space, so that isn’t saved. Delete something, or make a backup.', '', null, 12000));
addEventListener('resize', () => { if (!dragging()) draw(); });
let was = -1; (function frame() {
  requestAnimationFrame(frame); const b = live.band, c = b?.clock, t = live.ctx?.currentTime || 0, beat = c?.on ? b.beatAt(t) : -1, one = Math.floor(beat); if (one !== was) { was = one; const d = $('beat'); if (d) { d.className = beat < 0 ? '' : one % 4 ? 'a' : 'a one'; d.style.animation = 'none'; void d.offsetWidth; d.style.animation = ''; } }
  if (page === 'melody') playhead(c?.on && store.now.tune.on && beat >= c.from ? (beat - c.from) % (store.now.tune.bars * 4) : null);
  if (live.rec) { const s = t - live.rec.at, x = '■ ' + Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'), r = $('rec'); if (r && r.textContent !== x) r.textContent = x; }
})();
$('version').textContent = VERSION; draw(); navigator.storage?.persist?.().catch(() => {});
// The app is kept on the phone, so it opens without a connection. A new version waits until you say so.
if ('serviceWorker' in navigator && !/[?&]nosw/.test(location.search)) navigator.serviceWorker.register('./jam-sw.js', { scope: './jam.html' }).then(r => {
  const ready = w => { if (w && navigator.serviceWorker.controller?.scriptURL.endsWith('jam-sw.js')) say('A new version is ready.', 'Use it', () => { navigator.serviceWorker.addEventListener('controllerchange', () => { store.flush(); location.reload(); }, { once: true }); w.postMessage('go'); }, 60000); }; ready(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
}).catch(() => {});
globalThis.jam = { store, live };
