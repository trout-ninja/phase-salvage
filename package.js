// Phase Salvage · one file with your song, takes and sounds in it, and clearing one thing at a time.
import { download } from './tape-tools.js';
import { savedVoices } from './voice-storage.js';
import { wipeAll } from './work.js';
import { closeVault } from './vault.js';
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, clone = x => JSON.parse(JSON.stringify(x));
export const FORMAT = 'phase-salvage-package';
// The saved synth sounds a desk leans on. Without them its drones and arps would lose their voice on another phone.
export function leansOn(desk, voices) { const refs = new Set(); (function walk(v) { if (typeof v === 'string') { if (v.startsWith('s:')) refs.add(v.slice(2)); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); })(desk); return voices.filter(v => refs.has(v.name)); }
export function setupPackages({ api, extras, library, recorder, status, blankPatch }) {
  function sheet(label, title) { const d = el('dialog', 'approve-dialog pack-box'), h = el('h2', 'free-title', title); d.setAttribute('aria-label', label); h.tabIndex = -1; h.autofocus = true; d.append(h); d.addEventListener('close', () => d.remove()); d.onclick = e => { if (e.target === d) d.close(); }; document.body.append(d); return d; }
  const songName = () => { const t = recorder().trackInfo(); return t.demo ? t.folder || 'Practice loop' : t.name.replace(/\.[a-z0-9]{2,4}$/i, ''); };

  function save() {
    const d = sheet('Save a package', '📦 Save a package'), list = el('div', 'pack-list'), name = el('input'), note = el('p', 'px-hint'), line = el('div', 'px-line'), hasSong = !recorder().emptyNow(), takes = recorder().takeCount(), lists = library.lists(), count = Object.values(lists).flat().length;
    const tick = (t, s, on, off = false) => { const l = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = on && !off; i.disabled = off; i.onchange = () => { go.disabled = !song.checked && !desk.checked && !all.checked; }; l.append(i, el('span', '', t), el('small', '', s)); list.append(l); return i; };
    const song = tick('The song and its takes', hasSong ? songName() + (takes ? ' · ' + takes + ' take' + (takes > 1 ? 's' : '') + ', sections and mix' : ' · no takes yet') : 'There is no song or take in this folder yet.', hasSong, !hasSong);
    const desk = tick('The sounds that are on now', [api.getPatch().name, ...extras.droneNames(), extras.currentArp()?.name].filter(Boolean).join(' · '), true), all = tick('Everything in my saved lists', count ? count + ' saved in all: sounds, drones, arps and desks' : 'Nothing is saved yet.', false, !count);
    name.type = 'text'; name.maxLength = 60; name.value = songName(); name.autocomplete = 'off'; name.setAttribute('aria-label', 'Package name'); note.setAttribute('role', 'status'); note.textContent = 'Your phone saves it like any download. Look in Files → Downloads.';
    const go = btn('📦 Save it', async () => {
      go.disabled = true; note.textContent = 'Packing…'; await new Promise(r => setTimeout(r, 30));
      try {
        const title = name.value.trim() || songName(), out = { format: FORMAT, version: 1, name: title, when: Date.now(), project: null, desk: null, sounds: null }, now = clone(library.snapshot());
        if (song.checked) { out.project = await recorder().packProject(); if (!desk.checked) { delete out.project.sounds; delete out.project.voice; } }
        if (desk.checked) out.desk = { ...now, name: title, when: Date.now() };
        out.sounds = { format: 'phase-salvage-sounds', version: 1, ...(all.checked ? { patterns: extras.allPatterns(), ...library.lists() } : { synth: desk.checked ? leansOn(now, savedVoices('preset')) : [] }) };
        const blob = new Blob([JSON.stringify(out)], { type: 'application/json' }); download(blob, (title.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Phase Salvage') + '.package.json');
        d.close(); extras.nudge('“' + title + '” is packed: ' + (blob.size / 1048576 < .1 ? 'under 0.1' : (blob.size / 1048576).toFixed(1)) + ' MB. Bring it back with Build → Song → 📂 Open a file.', []);
      } catch (e) { note.textContent = e?.message || 'That didn’t fit in this phone’s memory. Try it without the song.'; go.disabled = false; }
    }, 'tape-yes');
    line.append(go, btn('Cancel', () => d.close())); d.append(list, name, note, line); d.showModal();
  }

  // Opens a package, a project backup, or a sounds or desk file.
  async function open(file) {
    let data; try { data = JSON.parse(await file.text()); } catch { return { say: 'That is not a Phase Salvage file.' }; }
    try {
      if (data?.format === 'phase-salvage-project') { await recorder().openProject(data); return { say: 'Opened “' + songName() + '” in its own folder.' }; }
      if (data?.format !== FORMAT) return library.openFile({ text: async () => JSON.stringify(data) });
      const got = data.sounds ? library.bring(JSON.stringify(data.sounds)).n : 0, more = got ? ' ' + got + ' saved sound' + (got > 1 ? 's' : '') + ' came with it.' : '';
      if (data.project) { await recorder().openProject(data.project); if (data.desk) library.wear(data.desk); return { say: '“' + (data.name || 'Package') + '” is open in its own folder.' + more }; }
      if (data.desk) return library.openFile({ text: async () => JSON.stringify({ format: 'phase-salvage-sounds', version: 1, setup: [data.desk] }) });
      return { say: got ? 'Added ' + got + ' to your lists.' : 'Everything in that file is already here.' };
    } catch (e) { return { say: e?.message || 'That file didn’t open.' }; }
  }

  function clear(after = () => {}) {
    const d = sheet('Clear', '🧹 What should go?'), list = el('div', 'pack-list'), t = recorder().trackInfo(), takes = recorder().takeCount(), empty = recorder().emptyNow();
    const row = (title, small, f, off) => { const b = btn(title, async () => { d.close(); try { await f(); } catch (e) { status(e.message); } after(); }); b.append(el('small', '', small)); b.disabled = !!off; list.append(b); };
    const back = (say, f) => extras.nudge(say, [['↶ Bring it back', async () => { try { await f(); } catch (e) { status(e.message); } after(); }]], 20000);
    row('🎵 Only the song', empty ? 'There is no song here.' : 'Your sounds, key and tempo stay on. “' + songName() + '”' + (takes ? ' and its takes stay' : ' stays') + ' safe in ' + (takes ? 'their' : 'its') + ' own folder.', async () => { const now = clone(library.snapshot()), slate = await recorder().dropSong(); library.wear(now); back('The song is out. “' + slate.from.name + '” is safe in its own folder.', async () => { const mine = clone(library.snapshot()); await recorder().leaveClean(slate); library.wear(mine); }); }, empty);
    row('🎹 Only the sounds', 'Synth, drones, arps, chords, beat and scenes. The song, your takes and your saved sounds stay.', () => { const had = clone(library.snapshot()); extras.stopAll(); extras.blank(); api.setPatch(blankPatch()); back('The sounds are cleared. The song is still here.', () => library.wear(had)); }, extras.isBlank() && !library.edited() && api.getPatch().name === 'Round Bass');
    row('🎙 Only the takes', takes ? takes + ' in this folder. The song and sections stay. It asks first, because this one can’t be undone.' : 'There are no takes here.', () => recorder().clearTakes(), !takes);
    row('🧹 All of it', 'An empty bench in a new folder. The old folder keeps its song, takes and sounds.', () => api.clearBench(), empty && extras.isBlank());
    list.append(btn('🗑 Delete everything I made', () => { d.close(); wipe(); }, 'pack-wipe')); list.lastChild.append(el('small', '', 'Every song, take, saved sound and set on this phone. The sounds that came with the app stay.'));
    d.append(list, btn('Cancel', () => d.close())); d.showModal();
  }
  // The whole phone, back to new. It hands you a copy of your sounds first, and asks twice.
  function wipe() {
    const d = sheet('Delete everything', '🗑 Delete everything?'), lists = library.lists(), n = Object.values(lists).flat().length, songs = recorder().songList().length, line = el('div', 'pack-list'), note = el('p', 'px-hint'); note.setAttribute('role', 'status');
    d.append(el('p', '', 'This deletes ' + songs + ' song folder' + (songs === 1 ? '' : 's') + ' with their takes, ' + n + ' saved sounds and sets, everything under 🛟 Recover, and your settings.'), el('p', '', 'All the ready-made sounds stay, with the ones Claude made for you. They are part of the app.'));
    const go = btn('🗑 Delete it all', async () => { if (!confirm('Last check: delete every song, take and saved sound for good?')) return; go.disabled = true; note.textContent = 'Deleting…'; await recorder().letGo(); closeVault(); wipeAll(k => /^phase:(steady|light)/.test(k)); await Promise.all(['phase-salvage-tape-v1', 'phase-vault'].map(x => new Promise(r => { const q = indexedDB.deleteDatabase(x); q.onsuccess = q.onerror = q.onblocked = () => r(); setTimeout(r, 3000); }))); location.reload(); }, 'tape-danger'); go.disabled = true;
    const save1 = btn('1. Save a copy of my sounds', () => { library.keepCombo(); download(new Blob([JSON.stringify({ format: 'phase-salvage-sounds', version: 1, patterns: extras.allPatterns(), ...library.lists(), setup: [...lists.setup, ...library.combos().slice(0, 30).map(x => ({ ...x.item, name: ('Combo ' + new Date(x.when).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })).slice(0, 60), when: x.when }))] })], { type: 'application/json' }), 'Phase-Salvage-everything.json'); go.disabled = false; note.textContent = 'Check it’s in Files → Downloads. Songs and takes are not in it: 📦 saves those, one song at a time.'; }, 'tape-yes');
    save1.append(el('small', '', 'Your saved sounds and sets, and your last 30 whole combos.')); go.append(el('small', '', 'This can’t be undone.')); line.append(save1, go); d.append(line, note, btn('Cancel', () => d.close())); d.showModal();
  }
  return { save, open, clear };
}
