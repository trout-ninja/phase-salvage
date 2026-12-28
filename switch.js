// Phase Salvage · asking before one sound takes another's place, and the song at hand on every Build page.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
export const inBuild = () => ['song', 'synth', 'arp', 'drones'].includes(document.body.dataset.view) && !document.body.classList.contains('auditioning');
// Says yes or no. save: keeps the old one first, when it has changes nobody saved.
export function askSwitch({ what, from, to, save = null, yes = 'Switch', no = 'Stay on “' + from + '”' }) {
  return new Promise(done => {
    const d = el('dialog', 'approve-dialog switch-ask'), h = el('h2', 'free-title', what), end = v => { d.close(); d.remove(); done(v); }; h.tabIndex = -1; h.autofocus = true; d.addEventListener('cancel', e => { e.preventDefault(); end(false); });
    d.append(h, el('p', '', 'From “' + from + '” to “' + to + '”?')); if (save) d.append(el('p', 'px-hint', '“' + from + '” has changes you haven’t saved.')); d.append(btn(yes, () => end(true), 'tape-yes')); if (save) d.append(btn('💾 Save “' + from + '” first, then switch', () => { if (save() !== false) end(true); })); d.append(btn(no, () => end(false))); document.body.append(d); d.showModal();
  });
}
// ■ Held: there while a synth is on Hold, so you can stop it from any Build page.
export function heldChip(api) { const b = btn('■ Held', () => { api.dropKept(); b.hidden = true; }, 'held-chip'); b.setAttribute('aria-label', 'Stop the synth note on Hold'); b.hidden = !api.keptNow?.(); const t = setInterval(() => { if (b.seen && !b.isConnected) { clearInterval(t); return; } b.seen ||= b.isConnected; b.hidden = !api.keptNow?.(); }, 300); return b; }
// ▶ Song: your loop starts and whatever you were holding carries on over it.
export function setupSongButton({ recorder, extras, status, api }) {
  const on = () => { const t = recorder.trackInfo(); return !!(t.playing || t.auditioning || t.recording); }, all = new Set(), show = () => { const now = on(); for (const b of [...all]) { if (b.seen && !b.isConnected) { all.delete(b); continue; } b.seen ||= b.isConnected; b.textContent = now ? '■ Song' : '▶ Song'; b.classList.toggle('on', now); b.setAttribute('aria-label', now ? 'Stop the song' : 'Play the song'); } }; setInterval(() => { if (all.size && !document.hidden) show(); }, 300);
  async function go() { try { if (recorder.trackInfo().recording) { status('Finish the take first.'); return; } const start = !on(), held = start ? extras.holding() : null, synth = start ? api.keptNotes() : []; await recorder.quickPlay(); if (held) extras.holdAgain(held); if (synth.length && !api.keptNow()) { if (!extras.stage.latched()) extras.stage.latch(); synth.forEach(api.keepOn); extras.drawHold(); } } catch (e) { status(e.message); } show(); }
  return () => { const b = btn('▶ Song', () => void go(), 'song-toggle'); all.add(b); show(); return b; };
}
