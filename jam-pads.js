// Pads. Fingers are followed here and not on the pads, so a pad may be drawn again while you hold it.
import { h } from './jam-ui.js';
import { live } from './jam-live.js';
import { store } from './jam-store.js';
import { midiOf, noteName, sizeOf } from './jam-music.js';
const seatOf = p => p.dataset.drone === 'arp' ? 'arp' : +p.dataset.drone;
const fingers = new Map(); let n = 0;
const light = () => { const on = new Set([...fingers.values()].map(f => f.step)); for (const p of document.querySelectorAll('.pad[data-step]')) p.classList.toggle('on', on.has(+p.dataset.step)); };
addEventListener('pointerdown', e => {
  const p = e.target.closest?.('.pad'); if (!p || e.button > 0) return; e.preventDefault(); live.wake();
  if (p.dataset.drone != null) { touchDrone(seatOf(p), +p.dataset.note); return; }
  const id = ++n, step = +p.dataset.step; fingers.set(e.pointerId, { id, step }); live.press(id, step); light();
}, { passive: false });
// Slide across the melody pads to run through the notes.
addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const p = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.pad[data-step]'); if (!p || +p.dataset.step === f.step) return; const id = ++n, step = +p.dataset.step; live.press(id, step); live.lift(f.id); fingers.set(e.pointerId, { id, step }); light(); });
const up = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); live.lift(f.id); light(); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('blur', () => { for (const [k, f] of fingers) { fingers.delete(k); live.lift(f.id); } light(); });
addEventListener('click', e => { const p = e.detail === 0 && e.target.closest?.('.pad'); if (!p) return; live.wake(); if (p.dataset.drone != null) touchDrone(seatOf(p), +p.dataset.note); else { const id = ++n; live.press(id, +p.dataset.step); setTimeout(() => live.lift(id), 350); } });

// The arp's pads work like a drone's. The same pad again turns it off. Another pad moves it, and the others with it when they move together.
export function touchDrone(i, step) {
  store.change(s => {
    const d = i === 'arp' ? s.arp : s.drones[i]; if (d.on && d.step === step) { d.on = false; return; } const size = sizeOf(s.scale), by = step - d.step, was = d.on; d.on = true; d.step = step;
    if (s.together && was) [...s.drones, s.arp].forEach(o => { if (o === d || !o.on) return; let to = o.step + by; while (to < 0 && o.oct > 0) { to += size; o.oct--; } while (to >= size && o.oct < 6) { to -= size; o.oct++; } o.step = Math.min(size - 1, Math.max(0, to)); });
  });
}
export function dronePads(s, i) { const arp = i === 'arp', d = arp ? s.arp : s.drones[i]; return h('div', { class: 'pads v' + (arp ? 'a' : i) }, Array.from({ length: sizeOf(s.scale) }, (_, k) => { const m = midiOf(s, k, d.oct); return h('button', { class: 'pad' + (d.on && d.step === k ? ' on' : '') + (k ? '' : ' root'), text: noteName(m), data: { drone: i, note: k }, label: (arp ? 'Arp' : 'Drone ' + (i + 1)) + ', ' + noteName(m), pressed: d.on && d.step === k ? 'yes' : 'no' }); })); }
// Rows of melody pads, highest on top.
export function tunePads(s, rows) { const size = sizeOf(s.scale), low = rows > 2 ? -1 : 0; return h('div', { class: 'keys vt' }, Array.from({ length: rows }, (_, r) => h('div', { class: 'pads' }, Array.from({ length: size }, (_, k) => { const step = (low + rows - 1 - r) * size + k, m = midiOf(s, step, s.tune.oct); return h('button', { class: 'pad' + (k ? '' : ' root'), text: noteName(m), data: { step }, label: noteName(m) }); })))); }
