// Phase Salvage · is the phone keeping up? What is running, how much room your sounds take, and a lighter mode.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const LEVELS = ['Easy', 'Busy', 'Heavy', 'Too much'], size = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
export function setupLoad({ api, extras }) {
  const chip = btn('', open, 'load-chip'), box = el('dialog', 'approve-dialog load-box'); chip.hidden = true; box.setAttribute('aria-label', 'Load and space'); document.body.append(box); box.onclick = e => { if (e.target === box) box.close(); };
  let was = null, late = [], told = false, space = '';
  // Weights come from measuring each part: a plain drone, its reverb, one built-in synth, an arp.
  function parts() { const r = extras()?.loads?.(); if (!r) return []; const light = extras().lite(), out = r.drones.map(d => [d.name + (d.layers ? ' · ' + d.layers + ' synth' + (d.layers > 1 ? 's' : '') : '') + (d.arp ? ' · arp' : ''), (light ? 4 : 6) + (d.wet ? 4 : 0) + d.layers * (light ? 2.5 : 4) + (d.arp ? 3 : 0)]); if (r.arp) out.push(['Arp', 9]); if (r.second) out.push(['Second arp', 9]); if (r.fading) out.push(['Notes fading out', r.fading * 6]); return out; }
  const behind = () => late.reduce((a, b) => a + b, 0) > .12, level = () => { if (behind()) return 3; const n = parts().reduce((a, x) => a + x[1], 4); return n < 30 ? 0 : n < 55 ? 1 : n < 80 ? 2 : 3; };
  // The audio clock stops when the phone can't make sound fast enough. Comparing it with the real clock shows every stumble.
  setInterval(() => {
    const c = extras()?.clock?.(), t = performance.now() / 1000; if (!c || c.state !== 'running' || document.hidden) { was = null; late = []; chip.hidden = true; return; }
    if (was && t - was.t < 2.5) { const miss = (t - was.t) - (c.currentTime - was.c); late.push(miss > .03 ? miss : 0); if (late.length > 8) late.shift(); } was = { t, c: c.currentTime };
    const l = level(), show = l > 1; if (chip.dataset.l !== String(l)) { chip.dataset.l = l; chip.textContent = '▮'.repeat(l + 1) + '▯'.repeat(3 - l); chip.setAttribute('aria-label', 'Load: ' + LEVELS[l] + '. See what is running'); } if (chip.hidden === show) chip.hidden = !show;
    if (!told && late.filter(Boolean).length >= 3 && !extras().lite()) { told = true; extras().nudge?.('Your phone is falling behind, so the sound may crackle.', [['Go light', () => { extras().setLight(true); api.status?.('Light mode is on. Turn it off in Sounds → More → 📊.'); }], ['See why', open]]); }
    if (box.open && !box.contains(document.activeElement?.closest?.('select'))) draw();
  }, 1000);
  function draw() {
    const l = level(), list = parts(), h = el('h2', 'free-title', '📊 Load and space'), ul = el('ul', 'load-list'), light = extras().lite(), bar = el('p', 'load-bar'); h.tabIndex = -1; bar.dataset.l = l; bar.append(el('b', '', '▮'.repeat(l + 1) + '▯'.repeat(3 - l)), ' ' + LEVELS[l] + (behind() ? ' · the phone is falling behind right now' : ''));
    for (const [n, w] of list.sort((a, b) => b[1] - a[1])) { const li = el('li'), i = el('i'); i.style.width = Math.min(100, w * 3) + '%'; li.append(el('span', '', n), i); ul.append(li); } if (!list.length) ul.append(el('li', '', 'Nothing is running.'));
    const b = btn(light ? '☑ Light mode is on' : '☐ Light mode', () => { extras().setLight(!light); draw(); }, light ? 'on' : ''); b.setAttribute('aria-pressed', String(light)); b.append(el('small', '', 'Drones without reverb and with fewer oscillators'));
    const had = document.activeElement && box.contains(document.activeElement) ? [...box.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    box.replaceChildren(h, bar, ul, b, el('p', 'tidy-small', (space ? 'On this phone: ' + space + ' ' : '') + 'Saved sounds take space, but they don’t slow the sound down. Only what is playing does.'), btn('🧹 Clean out saved sounds', () => { box.close(); api.cleanOut?.(); }), btn('Done', () => box.close())); if (had >= 0) box.querySelectorAll('button')[had]?.focus({ preventScroll: true });
  }
  function open() {
    let own = 0; try { for (const k of Object.keys(localStorage)) own += (k.length + localStorage[k].length) * 2; } catch { /* private mode */ } space = size(own) + ' of sounds and settings.'; draw(); if (!box.open) box.showModal();
    navigator.storage?.estimate?.().then(e => { if (e.usage) { space = size(e.usage) + ' in all, with songs and takes. ' + size(own) + ' of it is sounds and settings.'; if (box.open) draw(); } }).catch(() => {});
  }
  return { open, chip, level };
}
