// The one record of what is going on. Every screen reads it, every change goes through change(), and it is saved by itself.
import { fresh, homeOct, wavesFor, MOVES } from './jam-voices.js';
import { SCALES, CHORDS } from './jam-music.js';
import { cleanArp, ARPS } from './jam-arp.js';
const clone = v => JSON.parse(JSON.stringify(v)), NOW = 'jam:now', KEPT = 'jam:kept';
export const KINDS = { drone: 'Drones', arp: 'Arps', voice: 'Synth sounds', tune: 'Melodies', jam: 'Whole jams' };
let trouble = () => {}; export const onTrouble = f => { trouble = f; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { trouble(); return false; } };

const seat = (name, step = 0) => ({ on: false, step, oct: homeOct('drone', name), voice: fresh('drone', name) });
export const arpSeat = (n = ARPS[0]) => ({ on: false, step: 0, oct: n.oct, name: n.name, voice: fresh('voice', n.from), ...cleanArp(n) });
export const blank = () => ({ bpm: 84, root: 2, scale: 'dorian', together: false, click: false, drones: [seat('Barn Cello'), seat('Choir in the Walls'), seat('Glass harp', 4)], arp: arpSeat(), tune: { on: false, bars: 2, grid: .5, oct: 4, voice: fresh('voice', 'Creek Bow'), notes: [] } });
// Only what is whole gets through, so one bad file can't stop the app from opening.
const number = (x, a, b, d) => Number.isFinite(+x) && x !== null && x !== '' ? Math.min(b, Math.max(a, +x)) : d;
export function cleanVoice(kind, v) { const base = fresh(kind, v?.from), out = { ...base, name: String(v?.name || base.name).slice(0, 60) }; for (const k in base) if (typeof base[k] === 'number') out[k] = number(v?.[k], k === 'up2' ? -36 : 0, 20000, base[k]); const w = wavesFor(kind); if (kind === 'drone' && CHORDS[v?.chord]) out.chord = v.chord; if (w.includes(v?.wave)) out.wave = v.wave; if (v?.wave2 === '' || w.includes(v?.wave2)) out.wave2 = v.wave2; if (MOVES.some(m => m[0] === v?.move)) out.move = v.move; if (kind === 'drone') out.stack = Math.min(3, Math.max(1, out.stack | 0)); return out; }
export const cleanNotes = (l, beats = 64) => (Array.isArray(l) ? l : []).filter(n => Number.isFinite(n?.s) && n.t >= 0 && n.t < beats && n.l > 0).map(n => ({ s: Math.round(n.s), t: +n.t, l: Math.min(+n.l, beats - n.t) })).slice(0, 2000);
export function clean(s) {
  const b = blank(), bars = [1, 2, 4, 8, 16].includes(s?.tune?.bars) ? s.tune.bars : 2;
  return { bpm: number(s?.bpm, 20, 300, b.bpm), root: number(s?.root, 0, 11, 2) | 0, scale: SCALES[s?.scale] ? s.scale : b.scale, together: !!s?.together, click: !!s?.click,
    drones: b.drones.map((d, i) => { const x = s?.drones?.[i]; return x ? { on: !!x.on, step: number(x.step, -14, 21, 0) | 0, oct: number(x.oct, 0, 6, d.oct) | 0, voice: cleanVoice('drone', x.voice) } : d; }),
    arp: s?.arp ? { on: !!s.arp.on, step: number(s.arp.step, -14, 21, 0) | 0, oct: number(s.arp.oct, 0, 7, 4) | 0, name: String(s.arp.name || '').slice(0, 60), voice: cleanVoice('voice', s.arp.voice), ...cleanArp(s.arp) } : b.arp,
    tune: { on: !!s?.tune?.on, bars, grid: [.5, .25, 1 / 3].includes(s?.tune?.grid) ? s.tune.grid : .5, oct: number(s?.tune?.oct, 1, 7, 4) | 0, voice: cleanVoice('voice', s?.tune?.voice), notes: cleanNotes(s?.tune?.notes, bars * 4) } };
}

// What is kept of an arp: its sound, its pattern and how high it plays. Not the note it happened to be on.
export const cleanArpSave = a => ({ voice: cleanVoice('voice', a?.voice), oct: number(a?.oct, 0, 7, 4) | 0, ...cleanArp(a) });
let now = clean(read(NOW, null)); for (const d of [...now.drones, now.arp]) d.on = false; now.tune.on = false;
let kept = (l => Array.isArray(l) ? l.filter(x => x?.id && KINDS[x.kind] && x.data) : [])(read(KEPT, []));
const ears = new Set(), undos = [], redos = []; let timer = 0, lastKey = '', lastAt = 0;
const save = () => { clearTimeout(timer); timer = 0; write(NOW, now); }, soon = () => { if (!timer) timer = setTimeout(save, 400); };
addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
const tell = why => { for (const f of ears) f(now, why); };
export const store = {
  get now() { return now; }, listen: f => ears.add(f),
  // fn changes a copy. undo: what to call it in Undo, or nothing when it is just playing. key: moves of one control in a row count as one.
  change(fn, { undo = '', key = '', why = '' } = {}) {
    const next = clone(now); if (fn(next) === false) return; const t = performance.now();
    if (undo) { if (!key || key !== lastKey || t - lastAt > 1500) { undos.push({ name: undo, was: now }); if (undos.length > 60) undos.shift(); } redos.length = 0; lastKey = key; lastAt = t; }
    now = next; soon(); tell(why);
  },
  // Undo puts sounds, melody, key and tempo back. What you are playing keeps playing.
  undo() { const u = undos.pop(); if (!u) return ''; redos.push({ name: u.name, was: now }); lastKey = ''; step(u.was); return u.name; },
  redo() { const u = redos.pop(); if (!u) return ''; undos.push({ name: u.name, was: now }); lastKey = ''; step(u.was); return u.name; },
  get undoName() { return undos.at(-1)?.name || ''; }, get redoName() { return redos.at(-1)?.name || ''; },

  /* ---- what you keep ---- */
  kept: kind => kept.filter(x => !kind || x.kind === kind).sort((a, b) => b.at - a.at),
  named: (kind, name) => kept.find(x => x.kind === kind && x.name === name),
  free(kind, name) { let n = name, k = 2; while (this.named(kind, n)) n = name.replace(/ \d+$/, '') + ' ' + k++; return n; },
  keep(kind, name, data, over = null) { const x = { id: over || crypto.randomUUID?.() || String(Date.now() + Math.random()), kind, name, at: Date.now(), data: clone(data) }, was = kept; kept = [...kept.filter(y => y.id !== x.id), x]; if (!write(KEPT, kept)) { kept = was; return null; } tell('kept'); return x; },
  rename(id, name) { const was = kept; kept = kept.map(x => x.id === id ? { ...x, name } : x); if (!write(KEPT, kept)) kept = was; tell('kept'); },
  drop(id) { const x = kept.find(y => y.id === id); kept = kept.filter(y => y.id !== id); write(KEPT, kept); tell('kept'); return () => { kept = [...kept, x]; write(KEPT, kept); tell('kept'); }; },
  backup: () => JSON.stringify({ app: 'phase-salvage-jam', v: 1, at: new Date().toISOString(), now, kept }),
  // Adds what isn't here yet. Nothing already here is touched.
  bring(text) {
    const f = JSON.parse(text); if (f?.app !== 'phase-salvage-jam' || !Array.isArray(f.kept)) throw Error('not a backup'); const have = new Set(kept.map(x => x.id)), was = kept;
    const add = f.kept.filter(x => x?.id && KINDS[x.kind] && x.data && !have.has(x.id)).map(x => ({ id: String(x.id), kind: x.kind, name: String(x.name || 'No name').slice(0, 60), at: +x.at || Date.now(), data: x.kind === 'jam' ? clean(x.data) : x.kind === 'tune' ? { ...x.data, notes: cleanNotes(x.data.notes) } : x.kind === 'arp' ? cleanArpSave(x.data) : cleanVoice(x.kind, x.data) }));
    kept = [...kept, ...add]; if (add.length && !write(KEPT, kept)) { kept = was; throw Error('full'); } tell('kept'); return add.length;
  },
  flush: save
};
function step(to) { const live = now; now = clone(to); now.drones.forEach((d, i) => { d.on = live.drones[i].on; d.step = live.drones[i].step; }); now.arp.on = live.arp.on; now.arp.step = live.arp.step; now.tune.on = live.tune.on; if (now.scale !== live.scale) for (const [i, d] of now.drones.entries()) d.step = to.drones[i].step; if (now.scale !== live.scale) now.arp.step = to.arp.step; soon(); tell(''); }
