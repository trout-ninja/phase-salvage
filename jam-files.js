// The sheets that make WAV files, and getting a file out of the app.
import { h, btn, sheet, say, choice } from './jam-ui.js';
import { store } from './jam-store.js';
import { live } from './jam-live.js';
import { droneWav, jamWav, encode } from './jam-wav.js';
import { midiOf, noteName } from './jam-music.js';
const plain = t => t.replace(/♯/g, ' sharp').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/ +/g, ' ').trim(), size = b => (b / 1048576).toFixed(1) + ' MB', clock = s => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
// On a phone this opens the share sheet, where “Save to Files” is. Elsewhere it downloads.
export async function give(files) {
  const phone = matchMedia('(pointer: coarse)').matches; if (phone && navigator.canShare?.({ files })) { try { await navigator.share({ files }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  for (const f of files) { const a = h('a', { href: URL.createObjectURL(f), download: f.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); await new Promise(r => setTimeout(r, 250)); }
}
const rate = () => live.ctx?.sampleRate || 48000;
// jobs: [{ name, make(progress) → channels }]. Shows how far it is, then a player and a Save button for each.
function make(title, jobs) {
  let stop = false; const urls = [], sh = sheet(title, () => [], { onclose: () => { stop = true; for (const u of urls) URL.revokeObjectURL(u); } }), bar = h('progress', { max: 1, value: 0 }), text = h('p', { class: 'hint', role: 'status' }), done = h('div', { class: 'files' }); sh.body.append(text, bar, done);
  (async () => {
    const files = []; for (const [k, j] of jobs.entries()) {
      if (stop) return; text.textContent = 'Making ' + j.name + (jobs.length > 1 ? ' · ' + (k + 1) + ' of ' + jobs.length : ''); bar.value = k / jobs.length;
      try { const ch = await j.make(p => { bar.value = (k + p) / jobs.length; }); if (stop) return; const w = encode(ch, rate()); if (w.peak < .0002) { done.append(h('p', { class: 'hint', text: j.name + ' didn’t play, so there is no file.' })); continue; }
        const f = new File([w.blob], plain(j.name) + '.wav', { type: 'audio/wav' }), u = URL.createObjectURL(f); urls.push(u); files.push(f); done.append(h('div', { class: 'file' }, h('b', { text: f.name }), h('span', { class: 'hint', text: clock(w.seconds) + ' · ' + size(f.size) + (w.lowered ? ' · turned down a little so it doesn’t clip' : '') }), h('audio', { controls: '', src: u, preload: 'metadata' }), btn('Save', () => give([f]), { class: 'main' }))); }
      catch (e) { done.append(h('p', { class: 'hint', text: j.name + ' failed: ' + (e.message || e) })); }
    }
    bar.remove(); text.textContent = files.length ? 'Ready.' : 'No files were made.'; if (files.length > 1) text.after(btn('Save all ' + files.length, () => give(files), { class: 'main wide' }));
  })();
}
const droneName = (s, i, d = i === 'arp' ? s.arp : s.drones[i]) => (i === 'arp' ? 'Arp' : i + 1) + ' ' + d.voice.name + ' ' + noteName(midiOf(s, d.step, d.oct)) + ' ' + String(s.bpm) + ' bpm';
let bars = 8, end = 'fade';
export function droneFile(i) {
  const sh = sheet(i === 'arp' ? 'WAV of the arp' : 'WAV of drone ' + (i + 1), () => { const s = store.now, sec = bars * 240 / s.bpm, go = l => () => { sh.close(); make('WAV', l.map(k => ({ name: droneName(s, k) + (end === 'loop' ? ' loop' : ''), make: p => droneWav(s, k, sec, end, rate(), p) }))); };
    return [h('p', { class: 'hint', text: droneName(s, i) + '. Alone, as it sounds now.' }), h('div', { class: 'bar' }, choice('Length', [2, 4, 8, 16, 32].map(n => [n, n + ' bars · ' + clock(n * 240 / s.bpm)]), bars, v => { bars = v; sh.draw(); }), choice('Ending', [['fade', 'Fades out'], ['loop', 'Repeats without a seam']], end, v => { end = v; sh.draw(); })), btn('Make the WAV', go([i]), { class: 'main wide' }), btn(i === 'arp' ? 'Make the arp and all three drones' : 'Make all three drones, one file each', go(i === 'arp' ? [0, 1, 2, 'arp'] : [0, 1, 2]), { class: 'wide' })]; });
}
// The melody once through, with its tail.
export function tuneFile() { const s = JSON.parse(JSON.stringify(store.now)); if (!s.tune.notes.length) { say('There’s no melody yet.'); return; } s.drones.forEach(d => { d.on = false; }); s.click = s.arp.on = false; s.tune.on = true; make('WAV', [{ name: 'Melody ' + s.tune.voice.name + ' ' + s.bpm + ' bpm', make: p => jamWav({ events: [{ t: 0, s }], clock: { on: true, beat: 0, from: 0, bpm: s.bpm }, held: [], length: s.tune.bars * 240 / s.bpm }, 'tune', rate(), p) }]); }
// After you record a jam: which files you want.
export function takeFile() {
  const r = live.take; if (!r) return; const voices = r.events.filter(e => e.s).map(e => e.s), used = [0, 1, 2].filter(i => voices.some(s => s.drones[i].on)), notes = r.events.some(e => e.press != null) || voices.some(s => s.tune.on && s.tune.notes.length), nm = i => { const s = voices.find(x => x.drones[i].on); return 'Drone ' + (i + 1) + ' ' + s.drones[i].voice.name; };
  const jobs = [...used.map(i => ({ name: nm(i), make: p => jamWav(r, i, rate(), p) })), ...(voices.some(s => s.arp.on) ? [{ name: 'Arp ' + voices.find(s => s.arp.on).arp.voice.name, make: p => jamWav(r, 'arp', rate(), p) }] : []), ...(notes ? [{ name: 'Melody ' + voices.at(-1).tune.voice.name, make: p => jamWav(r, 'tune', rate(), p) }] : [])], all = { name: 'Jam together', make: p => jamWav(r, null, rate(), p) };
  const sh = sheet('Your jam · ' + clock(r.length), () => jobs.length ? [h('p', { class: 'hint', text: 'Each voice gets its own file, all starting at the same moment, so they line up in a recorder.' }), btn('Each voice by itself · ' + jobs.length, () => { sh.close(); make('Your jam', jobs); }, { class: 'main wide' }), btn('Everything in one file', () => { sh.close(); make('Your jam', [all]); }, { class: 'wide' }), h('p', { class: 'hint', text: 'It stays here until you record another or close the app.' })] : [h('p', { class: 'hint', text: 'Nothing was playing, so there is nothing to make a file of.' })]);
}
