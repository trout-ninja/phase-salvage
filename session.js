// Phase Salvage · the workbench as a session: save it, clear it, or open an earlier one.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
export function setupSession({ api, extras, wear, blank, clear }) {
  const box = el('dialog', 'approve-dialog session-box'); box.setAttribute('aria-label', 'Session'); document.body.append(box); box.addEventListener('cancel', () => box.close());
  const what = () => { const d = extras.droneNames(), a = extras.currentArp(); return [api.getPatch().name, ...d, a?.name && a.name !== 'My arp' ? a.name : ''].filter(Boolean).join(' · '); };
  function draw(start) {
    const all = read('phase:setups', []), list = el('div', 'session-list'), h = el('h2', 'free-title', start ? 'Welcome back' : 'Session'), line = el('div', 'session-main'), done = f => () => { box.close(); f?.(); }; h.tabIndex = -1; h.autofocus = true;
    if (start) { const go = btn('▶ Pick up where I left off', done(), 'tape-yes'); go.append(el('small', '', what())); const fresh = btn('🧹 Start fresh', done(() => api.startFresh())); fresh.append(el('small', '', 'An empty bench. Saved sounds, songs and takes stay.')); line.append(go, fresh); }
    else { const keep = btn('💾 Save this session', done(() => api.library('setup')), 'tape-yes'); keep.append(el('small', '', what())); const wipe = btn('🧹 Clear…', done(clear)); wipe.append(el('small', '', 'Only the song, only the sounds, only the takes, or everything.')); const sets = btn('✨ Three sets for this song', done(() => api.suggestSets())); sets.append(el('small', '', 'An arp and drones that fit your song. Yours come back if you don’t keep one.')); const ai = btn('🤖 Ask Claude for sets', done(() => api.askClaude())); ai.append(el('small', '', 'Uses your own Claude account. It reads a description of your song.')); const pack = btn('📦 Save a package', done(() => api.packages.save())); pack.append(el('small', '', 'Your song, takes and sounds together in one file.')); line.append(keep, pack, wipe, sets, ai); }
    if (all.length) { list.append(el('h3', '', 'Saved sessions')); for (const s of all) list.append(btn(s.name, done(() => wear(s)))); }
    const ask = el('label', 'session-ask'), tick = el('input'); tick.type = 'checkbox'; tick.checked = read('phase:ask', 'yes') !== 'no'; tick.onchange = () => write('phase:ask', tick.checked ? 'yes' : 'no'); ask.append(tick, el('span', '', 'Ask me each time the app opens'));
    box.replaceChildren(h, line, list, ask); if (!start) box.append(btn('Done', done()));
  }
  const open = (start = false) => { draw(start); if (!box.open) box.showModal(); };
  // Once per opening, and only when something is on the bench or saved.
  let asked = false; try { asked = !!sessionStorage.getItem('phase:asked'); sessionStorage.setItem('phase:asked', '1'); } catch { /* private mode */ }
  if (!asked && read('phase:ask', 'yes') !== 'no' && !location.hash && (!blank() || read('phase:setups', []).length)) open(true);
  return { open: () => open(false), wear };
}
