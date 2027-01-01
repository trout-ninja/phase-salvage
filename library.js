// Phase Salvage · Save & load: one sheet for synth sounds, drones and whole setups.
import { stamp, inOrder } from './dates.js';
import { remember, clear as toTrash } from './tidy.js';
import { works, recents } from './vault.js';
import { savedVoices, replaceVoices, copyName } from './voice-storage.js';
import { makeFactoryPatch, presets, isRetired } from './engine.js';
import { download } from './tape-tools.js';
const clone = x => JSON.parse(JSON.stringify(x));
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// What makes a sound that sound. Its name, the song's tempo and the tuning don't count as edits.
const bare = p => { const { name, bpm, tuning, voiceOrigin, saved, when, ...rest } = p || {}; const sort = v => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sort(v[k])])) : typeof v === 'number' ? +v.toPrecision(6) : v; return JSON.stringify(sort(rest)); };

export function setupLibrary({ api, extras, status }) {
  const kinds = {
    synth: { tab: 'Synth', noun: 'synth sound', list: () => savedVoices('preset'), put: v => replaceVoices(v), now: () => api.getPatch(), origin: () => { const p = api.getPatch(); return p.voiceOrigin === 'saved' || !presets.some(v => v.name === p.name) ? p.name : ''; }, title: () => api.getPatch().name || 'My sound',
      load: e => { api.setPatch({ ...clone(e), voiceOrigin: 'saved' }); api.adjustments?.preview(); }, saved: e => api.setPatch({ ...api.getPatch(), name: e.name, voiceOrigin: 'saved' }) },
    drone: { tab: 'Drone', noun: 'drone', list: () => read('phase:drone-presets', []), put: v => write('phase:drone-presets', v), now: () => extras()?.currentDrone(), origin: () => extras()?.currentDrone()?.saved || '', title: () => extras()?.currentDrone()?.name || 'My drone', none: 'Make a drone first: tap ∿ Drone + Synth on Play, or open Build → Drones.',
      load: e => extras().loadDrone({ ...clone(e), saved: e.name }), saved: e => extras().nameDrone(e.name) },
    dset: { tab: 'Drone set', noun: 'drone set', about: 'Your drones as a group, each on its own note.', list: () => read('phase:drone-sets', []), put: v => write('phase:drone-sets', v), now: () => extras()?.currentSet(), origin: () => '', title: () => 'My drones', none: 'Make a drone first, in Build → Drones.',
      load: e => extras().loadSet(clone(e)), saved: () => {} },
    arp: { tab: 'Arp', noun: 'arp', list: () => read('phase:arp-presets', []), put: v => write('phase:arp-presets', v), now: () => extras()?.currentArp(), origin: () => extras()?.currentArp()?.name || '', title: () => extras()?.currentArp()?.name || 'My arp',
      load: e => extras().loadArp(clone(e)), saved: e => extras().nameArp(e.name) },
    setup: { tab: 'Session', noun: 'session', about: 'Your synth, drones, arp, chords, beat, key and levels together.', list: () => read('phase:setups', []), put: v => write('phase:setups', v), now: () => snapshot(), origin: () => read('phase:setup-name', ''), title: () => read('phase:setup-name', '') || 'My session',
      load: e => swap(e), saved: e => write('phase:setup-name', e.name) }
  };
  const snapshot = () => ({ patch: api.getPatch(), play: extras().getSetup(), settings: api.getSettings(), levels: { bass: api.bassVolume(), drone: api.droneVolume() } });
  const same = (kind, a, b) => kind === 'setup' ? bare({ ...a, when: 0 }) === bare({ ...b, when: 0 }) : bare(a) === bare(b);
  // Has the synth sound been changed since it was picked?
  function edited(p = api.getPatch()) {
    const mine = p.voiceOrigin === 'saved' && savedVoices('preset').find(v => v.name === p.name);
    if (mine) return !same('synth', mine, p); if (isRetired(p.name) || !presets.some(v => v.name === p.name)) return true;
    return !same('synth', makeFactoryPatch(p.name, p.bpm), p);
  }
  const box = document.createElement('dialog'); box.className = 'approve-dialog library'; box.id = 'library'; document.body.append(box);
  let kind = 'synth', name = '', open = -1, undo = null, note = '';
  const fresh = K => copyName((K.title() || 'My ' + K.noun).slice(0, 60), [...K.list().map(v => v.name), ...(kind === 'synth' ? presets.map(v => v.name) : [])]);
  function draw() {
    const K = kinds[kind], list = K.list(), now = K.now(), from = K.origin(), known = list.find(v => v.name === from), changed = known && now && !same(kind, known, now);
    box.innerHTML = '<div class="lib-top"><h2>Save &amp; load</h2><button type="button" data-l="close" aria-label="Close">✕</button></div>' +
      '<div class="lib-tabs" role="tablist">' + Object.entries(kinds).map(([k, v]) => '<button type="button" role="tab" data-l="tab" data-kind="' + k + '" aria-selected="' + (k === kind) + '">' + v.tab + '</button>').join('') + '</div>' +
      (K.about ? '<p class="tape-explain">' + K.about + '</p>' : '') +
      (!now ? '<p class="tape-explain">' + K.none + '</p>' : (changed ? '<button type="button" class="tape-yes lib-update" data-l="update">Update “' + esc(known.name) + '”</button>' : known ? '<p class="lib-ok">✓ “' + esc(known.name) + '” is saved, with no changes since ' + stamp(known) + '.</p>' : '') +
        '<form class="lib-save"><input data-l="name" maxlength="60" enterkeyhint="done" autocomplete="off" aria-label="Name" value="' + esc(name) + '"><button type="submit"' + (changed ? '' : ' class="tape-yes"') + '>Save' + (known ? ' as new' : '') + '</button></form>') +
      '<p class="lib-note" role="status">' + esc(note) + (undo ? ' <button type="button" data-l="undo">↶ Undo</button>' : '') + '</p>' +
      (list.length ? '<ul class="lib-list">' + inOrder(list, kind).map(([v, i]) => '<li data-i="' + i + '"' + (v.name === from ? ' class="on"' : '') + '><button type="button" data-l="load"><b>' + esc(v.name) + '</b><small>' + (v.name === from ? (changed ? 'in use · changed since' : 'in use') + ' · ' : '') + stamp(v) + '</small></button><button type="button" data-l="more" aria-expanded="' + (open === i) + '" aria-label="More for ' + esc(v.name) + '">⋯</button>' +
        (open === i ? '<div class="plan-more"><button type="button" data-l="rename">Rename</button><button type="button" data-l="delete">Delete</button></div>' : '') + '</li>').join('') + '</ul>' : '<p class="tape-explain">No saved ' + K.noun + 's yet.</p>') +
      '<div class="lib-files"><button type="button" data-l="export">Back up all to a file</button><label>Bring back from a file<input type="file" accept=".json,application/json" data-l="import"></label></div>';
  }
  // Saved: the sheet gets out of the way and says where the sound is.
  const WHERE = { synth: 'It’s at the top of the sound menu.', drone: 'It’s at the top of the drone menu.', arp: 'It’s at the top of the arp menu.', dset: 'Find it under 💾, Drone set.', setup: 'Find it in Build → Song → Open.' };
  const told = n => { dispatchEvent(new Event('phase-library')); box.close(); extras()?.nudge?.('Saved “' + n + '”. ' + WHERE[kind]); };
  // One tap from a step's shelf. Gives back the name it was saved under, or '' when the phone has no room.
  function keep(which, wanted, to = '') {
    const K = kinds[which], list = K.list(), now = K.now(); if (!now) return ''; const name = to || copyName(wanted, [...list.map(v => v.name), ...(which === 'synth' ? presets.map(v => v.name) : [])]), entry = { ...clone(now), name, when: Date.now() }, before = to && list.find(v => v.name === to); delete entry.saved; if (which === 'synth') entry.voiceOrigin = 'saved';
    if (K.put([entry, ...list.filter(v => !to || v.name !== to)]) === false) return ''; if (before) remember(which, { ...clone(before), name: (to + ' · before update').slice(0, 60) }); extras().atOnce(() => K.saved(entry)); return name;
  }
  const mark = (text, back = null) => { note = text; undo = back; status(text); };
  const store = (K, list, text, before) => { if (K.put(list) === false) { mark('This phone has no room to save it. Delete something, or back up to a file.'); return false; } mark(text, before ? () => K.put(before) : null); return true; };
  function show(which = kind) { kind = kinds[which] ? which : 'synth'; open = -1; undo = null; note = ''; name = fresh(kinds[kind]); draw(); if (!box.open) box.showModal(); box.scrollTop = 0; }
  box.addEventListener('input', e => { if (e.target.dataset.l === 'name') name = e.target.value; });
  box.addEventListener('submit', e => {
    e.preventDefault(); const K = kinds[kind], list = K.list(), wanted = (name.trim() || fresh(K)).slice(0, 60), final = copyName(wanted, list.map(v => v.name)), entry = { ...clone(K.now()), name: final, when: Date.now() }; delete entry.saved; if (kind === 'synth') entry.voiceOrigin = 'saved';
    extras().atOnce(() => { if (store(K, [entry, ...list], 'Saved “' + final + '”.' + (final !== wanted ? ' That name was taken, so I added a number.' : ''), list)) { K.saved(entry); name = fresh(K); told(final); } }); document.activeElement?.blur(); if (box.open) draw();
  });
  box.addEventListener('click', e => {
    if (e.target === box) { box.close(); return; } const b = e.target.closest('button[data-l]'); if (!b) return; const K = kinds[kind], list = K.list(), i = +(b.closest('li')?.dataset.i ?? -1), v = list[i];
    const act = { close: () => box.close(), tab: () => show(b.dataset.kind), more: () => { open = open === i ? -1 : i; }, undo: () => { undo?.(); mark('Undone.'); },
      update: () => { const from = K.origin(), at = list.findIndex(x => x.name === from), next = list.slice(), fresh1 = { ...clone(K.now()), name: from, when: Date.now() }; delete fresh1.saved; if (kind === 'synth') fresh1.voiceOrigin = 'saved'; next.splice(at, 1); next.unshift(fresh1); if (store(K, next, 'Updated “' + from + '”.', list)) { if (kind === 'synth' || kind === 'drone' || kind === 'arp') remember(kind, { ...clone(list[at]), name: (from + ' · before update').slice(0, 60) }); told(from); } },
      load: () => { K.load(v); mark('Loaded “' + v.name + '”.'); name = fresh(K); },
      rename: () => { const to = prompt('New name', v.name)?.trim().slice(0, 60); if (!to || to === v.name) return; const was = K.origin() === v.name, final = copyName(to, list.filter(x => x !== v).map(x => x.name)); if (store(K, list.map(x => x === v ? { ...x, name: final } : x), 'Renamed to “' + final + '”.', list) && was) K.saved({ name: final }); open = -1; },
      delete: async () => { open = -1; if (kind === 'synth' || kind === 'drone' || kind === 'arp') { if (works()) await remember(kind, v, true); const back = toTrash([[kind, v]]); if (!back) mark('This phone has no room for the trash, so nothing was deleted.'); else { mark('“' + v.name + '” is in the trash, in 📁 Sounds.', back); dispatchEvent(new Event('phase-library')); } } else store(K, list.filter(x => x !== v), 'Deleted “' + v.name + '”.', list); },
      export: () => { const all = Object.fromEntries(Object.entries(kinds).map(([k, x]) => [k, x.list()])); download(new Blob([JSON.stringify({ format: 'phase-salvage-sounds', version: 1, patterns: extras().allPatterns(), ...all })], { type: 'application/json' }), 'Phase-Salvage-sounds.json'); mark('Backed up ' + Object.values(all).flat().length + ' saved sounds.'); } }[b.dataset.l];
    if (b.dataset.l === 'update') extras().atOnce(act); else act?.(); if (box.open && b.dataset.l !== 'tab') draw();
  });
  box.addEventListener('change', async e => {
    if (e.target.dataset.l !== 'import' || !e.target.files[0]) return;
    try { const n = bring(await e.target.files[0].text()).n;
      mark(n ? 'Brought back ' + n + ' saved sound' + (n > 1 ? 's' : '') + '.' : 'Everything in that file is already here.');
    } catch { mark('That is not a Phase Salvage sounds file.'); } draw();
  });
  // Reads a sounds file and adds what is new to your lists. data: everything in it.
  function bring(text) { const data = JSON.parse(text); if (data.format !== 'phase-salvage-sounds') throw 0; let n = 0; extras().addPatterns(data.patterns);
      const good = { synth: v => Array.isArray(v?.layers) && v.layers.length === 2, drone: v => v && typeof v.wave === 'string' && v.osc && v.pulse, setup: v => v?.patch?.layers?.length === 2 && v.play, dset: v => Array.isArray(v?.drones), arp: v => v && typeof v.voice === 'string' && typeof v.pattern === 'string' };
      for (const [k, K] of Object.entries(kinds)) { const list = K.list(), add = []; for (const v of Array.isArray(data[k]) ? data[k] : []) { if (!good[k](v) || typeof v.name !== 'string') continue; const twin = list.find(x => x.name === v.name); if (twin && same(k, twin, v)) continue; add.push({ ...v, name: copyName(v.name.slice(0, 60), [...list, ...add].map(x => x.name)) }); } if (add.length && K.put([...add, ...list]) !== false) n += add.length; }
      return { n, data }; }
  // Go to another desk and back, and it is still the way you left it. A desk that was never saved is kept in the list.
  function leave(to) { const K = kinds.setup, name = K.origin(), from = K.list().find(v => v.name === name), L = read('phase:left-setup', {}); if (extras().isBlank()) return true; if (!from) return stash('Before ' + to) !== false; delete L[name]; const now = { ...clone(snapshot()), name }; if (!same('setup', from, now)) L[name] = now; const all = Object.keys(L); if (all.length > 5) delete L[all[0]]; return write('phase:left-setup', L); }
  /* every whole combo is kept by itself: synth, drones, arps, patterns, key and levels together */
  let keptSig = '', seenSig = '', keptAt = 0;
  const comboName = x => { const k = x.play.keyArp || {}; return [x.patch.name, ...(x.play.drones || []).filter(Boolean).map(d => d.name), k.name, k.second?.name].filter(Boolean).join(' · ').slice(0, 120) || 'Combo'; };
  const sigNow = x => bare({ patch: bare(x.patch), play: bare({ ...x.play, scenes: 0 }), settings: x.settings, levels: x.levels });
  // now: just before something replaces it. Otherwise a combo is kept once it has stood still for a few seconds.
  function keepCombo(now = true) {
    try { if (extras().isBlank()) return; const x = snapshot(); { const t = JSON.stringify([x.play.keyArp, x.play.drones]); x.play = { ...x.play, scenes: undefined, patterns: x.play.patterns.filter(p => t.includes('"' + p.id + '"')) }; } const s = sigNow(x); if (s === keptSig) return; if (!now && (s !== seenSig || Date.now() - keptAt < 8000)) { seenSig = s; return; } keptSig = seenSig = s; keptAt = Date.now(); void remember('desk', { ...clone(x), name: comboName(x), desk: read('phase:setup-name', '') }); } catch { /* not ready yet */ }
  }
  setInterval(() => { if (!document.hidden && !document.querySelector('.drag')) keepCombo(false); }, 4000); document.addEventListener('visibilitychange', () => { if (document.hidden) keepCombo(); });
  const combos = () => recents('desk');
  // Puts a kept combo on. What you had is kept first.
  function wearCombo(item) { keepCombo(); const back = clone(snapshot()); const parts = back.play.scenes; extras().blank(); wear({ ...item, play: { ...item.play, scenes: parts } }, true); write('phase:setup-name', item.desk || ''); return () => { keepCombo(); extras().blank(); wear(back, true); }; }
  function swap(e, fresh = false) {
    keepCombo();
    // The one you are on already? Then you want it as it was saved, and what you changed must not be lost.
    if (!fresh && kinds.setup.origin() === e.name) { const had = clone(snapshot()), was = kinds.setup.list().find(v => v.name === e.name); if (was && !same('setup', was, had)) { extras().blank(); wear(e, true); status('“' + e.name + '” is back as you saved it.'); extras().nudge?.('“' + e.name + '” is back as you saved it. You had changed it.', [['↶ Bring my changes back', () => { keepCombo(); extras().blank(); wear(had, true); }]], 30000); return; } }
    const mine = !fresh && kinds.setup.origin() !== e.name && read('phase:left-setup', {})[e.name]; if (!fresh && leave(e.name) === false) { status('This phone has no room to keep your desk first, so nothing was changed.'); return; }
    // Always as it was saved. What you changed after that is offered, never put on by itself.
    extras().blank(); wear(e, true); write('phase:setup-name', e.name); status('“' + e.name + '” is on.'); if (mine) extras().nudge?.('“' + e.name + '” is on, as you saved it. You had changed it since.', [['↩ Use my changes', () => { keepCombo(); extras().blank(); wear(mine, true); }]], 20000);
  }
  // A whole desk from a file, in one step. What you had is saved first.
  async function openFile(file) {
    let got; try { got = bring(await file.text()); } catch { return { say: 'That is not a Phase Salvage file.' }; } const s = got.data.setup?.[0]; if (!s?.patch || !s.play) return { say: got.n ? 'Added ' + got.n + ' sound' + (got.n > 1 ? 's' : '') + ' to your lists.' : 'Everything in that file is already here.' };
    const listed = kinds.setup.list().some(v => v.name === kinds.setup.origin()), before = (keepCombo(), extras().isBlank()) ? null : listed ? leave(s.name) && {} : stash('Before ' + s.name); if (before === false) return { say: 'This phone has no room to save your desk first, so nothing was changed.' }; const back = clone(snapshot()); extras().blank(); wear(s); write('phase:setup-name', s.name); return { name: s.name, kept: before?.name, back: () => { extras().blank(); wear(back); } };
  }
  // Keep a copy of everything without opening the sheet. False means the phone is out of room.
  function stash(wanted) { const K = kinds.setup, list = K.list(), entry = { ...clone(K.now()), name: copyName(wanted, list.map(v => v.name)), when: Date.now() }; return K.put([entry, ...list]) === false ? false : entry; }
  // A whole setup, put on without touching the saved list. Songs use it to bring their own sounds back.
  function wear(e, kept = false) { if (!kept) keepCombo(); api.setPatch({ ...clone(e.patch), bpm: api.songTempo?.() || e.patch.bpm }); extras().applySetup(clone(e.play)); if (e.settings) api.restoreSettings?.(clone(e.settings)); const l = e.levels || {}; api.setBassVolume?.(l.bass ?? 1); api.setDroneVolume?.(l.drone ?? 1); }
  return { keep, keepCombo, combos, wearCombo, bring, lists: () => Object.fromEntries(Object.entries(kinds).map(([k, x]) => [k, x.list()])), swap, open: show, openFile, edited, stash, snapshot: () => clone(snapshot()), wear, load: (k, e) => kinds[k].load(e), drones: kinds.drone.list };
}
