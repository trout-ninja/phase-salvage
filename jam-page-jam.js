// Jam: three drones, the arp, and pads for the melody over them.
import { h, btn, say } from './jam-ui.js';
import { store } from './jam-store.js';
import { live } from './jam-live.js';
import { dronePads, tunePads } from './jam-pads.js';
import { clamp } from './jam-music.js';
import { arpSays } from './jam-arp.js';
import { droneFile, takeFile } from './jam-files.js';
const octave = (i, by) => () => store.change(s => { const d = typeof i === 'string' ? s[i] : s.drones[i]; d.oct = clamp(d.oct + by, i === 'tune' ? 1 : 0, i === 'tune' ? 7 : 6); });
export function jamPage(s, go) {
  const drones = s.drones.map((d, i) => h('section', { class: 'voice v' + i + (d.on ? ' lit' : '') }, h('div', { class: 'bar' },
    btn(String(i + 1), () => { live.wake(); store.change(n => { n.drones[i].on = !n.drones[i].on; }); }, { class: 'num' + (d.on ? ' on' : ''), label: 'Drone ' + (i + 1) + (d.on ? ' off' : ' on'), pressed: d.on ? 'yes' : 'no' }),
    btn(d.voice.name, () => go('sound', i), { class: 'who', label: 'Drone ' + (i + 1) + ', ' + d.voice.name + '. Change its sound' }), btn('−8', octave(i, -1), { class: 'small', label: 'Octave down' }), btn('+8', octave(i, 1), { class: 'small', label: 'Octave up' }), btn('WAV', () => droneFile(i), { class: 'small wav', label: 'WAV of drone ' + (i + 1) })), dronePads(s, i)));
  const a = s.arp, arp = h('section', { class: 'voice va' + (a.on ? ' lit' : '') }, h('div', { class: 'bar' },
    btn('Arp', () => { live.wake(); store.change(n => { n.arp.on = !n.arp.on; }); }, { class: 'num' + (a.on ? ' on' : ''), label: 'Arp ' + (a.on ? 'off' : 'on'), pressed: a.on ? 'yes' : 'no' }),
    h('button', { class: 'who two', onclick: () => go('sound', 'arp'), label: 'Arp, ' + a.voice.name + ', ' + arpSays(a) + '. Change it' }, h('b', { text: a.voice.name }), h('small', { text: arpSays(a) })), btn('−8', octave('arp', -1), { class: 'small', label: 'Octave down' }), btn('+8', octave('arp', 1), { class: 'small', label: 'Octave up' }), btn('WAV', () => droneFile('arp'), { class: 'small wav', label: 'WAV of the arp' })), dronePads(s, 'arp'));
  const t = s.tune, rec = live.loop;
  const melody = h('section', { class: 'voice vt grow' + (t.on ? ' lit' : '') }, h('div', { class: 'bar' },
    btn(t.on ? '■' : '▶', () => { live.wake(); if (!t.on && !t.notes.length) { say('There’s no melody yet. Write one, or tap ● and play.'); return; } live.loop = false; store.change(n => { n.tune.on = !n.tune.on; }); }, { class: 'num' + (t.on ? ' on' : ''), label: t.on ? 'Stop the melody' : 'Play the melody' }),
    btn(t.voice.name, () => go('sound', 'tune'), { class: 'who', label: 'Melody, ' + t.voice.name + '. Change its sound' }), btn('−8', octave('tune', -1), { class: 'small', label: 'Octave down' }), btn('+8', octave('tune', 1), { class: 'small', label: 'Octave up' }),
    btn('● Loop', () => { live.wake(); live.loop = !live.loop; if (live.loop && !t.on && t.notes.length) store.change(n => { n.tune.on = true; }); else go(); if (live.loop) say(t.notes.length ? 'What you play is added to the melody.' : 'Play. The loop starts with your first note.'); }, { class: 'small rec' + (rec ? ' on' : ''), label: 'Play notes into the melody', pressed: rec ? 'yes' : 'no' })), tunePads(s, 3));
  return [h('div', { class: 'drones' }, h('div', { class: 'bar tools' }, btn('Move together', () => store.change(n => { n.together = !n.together; }), { class: 'small' + (s.together ? ' on' : ''), pressed: s.together ? 'yes' : 'no' }), live.take && !live.rec ? btn('Files of your last recording', takeFile, { class: 'small take' }) : h('span', { class: 'hint', text: s.together ? 'Move one and the others follow.' : 'Each one moves by itself.' })), drones, arp), melody];
}
