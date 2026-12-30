import { VERSION } from './version.js';
// Phase Salvage · is the phone keeping up? What is running, how much room your sounds take, and a lighter mode.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const LEVELS = ['Easy', 'Busy', 'Heavy', 'Too much'], size = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
export function setupLoad({ api, extras }) {
  const chip = btn('', open, 'load-chip'), box = el('dialog', 'approve-dialog load-box'); chip.hidden = true; box.setAttribute('aria-label', 'Load and space'); document.body.append(box); box.onclick = e => { if (e.target === box) box.close(); };
  let offs = [], recent = [], skip = 0, told = false, space = '', due = 0, slow = 0, last = null, dead = 0, tries = 0, asked = false, offered = false; const log = [], stops = [];
  // The phone can stop the sound and still say it is running. Then the audio clock stands still, and only a restart brings it back.
  const kick = () => { const c = api.ctx?.(); if (c) Promise.resolve(c.suspend()).then(() => c.resume()).catch(() => {}); };
  document.addEventListener('pointerdown', () => { if (dead >= 2) kick(); }, true);
  function stopped(c, t) {
    const l = last; last = { t, c: c.currentTime }; if (!l || t - l.t > 3) return dead > 0; const real = t - l.t, ran = c.currentTime - l.c; if (real < .3) return dead > 0;
    if (ran < real * .1) { if (!dead) { tries = 0; stops.push([new Date(), 0, parts().map(x => x[0]).join(' + ')]); if (stops.length > 20) stops.shift(); } dead += real; stops.at(-1)[1] = dead; offs = []; recent = [];
      if (dead >= 2 && tries < 3 && dead > tries * 5) { tries++; kick(); }
      if (dead > 8 && !asked && parts().length) { asked = true; extras().nudge?.('Your phone stopped the sound and it won’t come back.', [['Restart the app', () => location.reload()]]); } return true; }
    if (dead) { dead = 0; offs = []; asked = false; } return false;
  }
  // An earlier version could turn light mode on by mistake, so this one starts with it off, once.
  try { if (!localStorage.getItem('phase:light-65')) { localStorage.setItem('phase:light-65', '1'); setTimeout(() => { if (extras()?.lite?.()) extras().setLight(false); }, 0); } } catch { /* private mode */ }
  // Weights come from measuring each part: a plain drone, its reverb, one built-in synth, an arp.
  function parts() { const r = extras()?.loads?.(); if (!r) return []; const light = extras().lite(), out = []; if (api.heldCount?.()) { const p = api.getPatch(), on = p.layers.filter(l => l.enabled !== false); out.push(['Synth' + (on.length > 1 ? ' · voices A + B' : ''), on.reduce((a, l) => a + 2 + Math.min(light ? 3 : 7, l.unison || 1) * 1.4, 0)]); }
    out.push(...r.drones.map(d => [d.name + (d.layers ? ' · ' + d.layers + ' synth' + (d.layers > 1 ? 's' : '') : '') + (d.arp ? ' · arp' : ''), (light ? 2.2 : 3.5) + (d.wet ? light ? .4 : 1.5 : 0) + d.layers * (light ? 2 : 3) + (d.arp ? 2 : 0)])); if (r.arp) out.push(['Arp', 7]); if (r.second && r.arp) out.push(['Second arp', 7]); if (r.fading) out.push(['Notes fading out', r.fading * 4]); return out; }
  const behind = () => recent.length >= 2, level = () => { if (behind()) return 3; const n = parts().reduce((a, x) => a + x[1], 4); return n < 30 ? 0 : n < 55 ? 1 : n < 80 ? 2 : 3; };
  // The audio clock stops when the phone can't make sound fast enough. Comparing it with the real clock shows every stumble.
  setInterval(() => {
    const c = api.ctx?.(), t = performance.now() / 1000; if (due) slow = Math.max(slow, t - due); due = t + 1; if (!c || c.state !== 'running' || document.hidden) { offs = []; recent = []; due = 0; last = null; chip.hidden = true; return; }
    if (stopped(c, t)) { if (box.open) draw(); return; }
    // Two readings in a row have to agree, so one late reading never counts as a stumble.
    offs.push(t - c.currentTime); if (offs.length > 4) offs.shift(); recent = recent.filter(x => t - x < 8); if (skip) skip--; else if (offs.length === 4) { const lost = Math.min(offs[2], offs[3]) - Math.max(offs[0], offs[1]); if (lost > .012) { skip = 3; recent.push(t); log.push([new Date(), Math.round(lost * 1000), parts().map(x => x[0]).join(' + ') || 'nothing listed']); if (log.length > 40) log.shift(); } }
    const l = level(), lit = extras().lite(), show = l > 0 || lit || parts().length > 0, key = l + (lit ? 'L' : ''); if (chip.dataset.k !== key) { chip.dataset.k = key; chip.dataset.l = l; chip.textContent = (lit ? '🪶' : '') + '▮'.repeat(l + 1) + '▯'.repeat(3 - l); chip.setAttribute('aria-label', 'Load: ' + LEVELS[l] + '. See what is running'); } if (chip.hidden === show) chip.hidden = !show;
    let auto = true; try { auto = localStorage['phase:light-auto'] !== 'no'; } catch { /* private mode */ }
    // It asks. Thinner sound is never switched on behind your back.
    if (!told && auto && recent.length >= 2 && !extras().lite()) { told = true; extras().nudge?.('Your phone is falling behind. Light mode runs much easier.', [['Turn it on', () => setEasy(true)], ['Never ask', () => { try { localStorage['phase:light-auto'] = 'no'; } catch { /* private mode */ } }]], 15000); }
    // The smallest delay leaves no slack. If it stumbles, say so once and offer more.
    if (!offered && log.length >= 3 && recent.length && !steadyOn() && !box.open) { offered = true; extras().nudge?.('The sound is stumbling. Steadier sound gives your phone more room.', [['Turn it on', turnSteady], ['See why', open]], 20000); }
    if (box.open && !box.contains(document.activeElement?.closest?.('select'))) draw();
  }, 1000);
  const steadyOn = () => { try { return localStorage.getItem('phase:steady') !== 'false'; } catch { return false; } };
  function turnSteady() { try { localStorage.setItem('phase:steady', 'true'); } catch { /* private mode */ } const t = api.recordingNow?.(); if (t) { api.status?.('Steadier sound starts the next time you open the app.'); return; } extras().nudge?.('Steadier sound is set. It starts when the app restarts.', [['Restart now', () => location.reload()]], 20000); }
  // Part of Light mode works at once. The rest needs the sound to start again.
  const waiting = () => { const c = api.ctx?.(); return !!c && (c.sampleRate === 32000) !== extras().lite(); };
  function setEasy(v) { extras().setLight(v); if (waiting() && !api.recordingNow?.() && !box.open) extras().nudge?.(v ? 'Light mode is on. Restart the app for the rest of it.' : 'Light mode is off. Restart the app for full sound.', [['Restart now', () => location.reload()]], 20000); }
  function draw() {
    const l = level(), list = parts(), h = el('h2', 'free-title', '📊 Load and space'), ul = el('ul', 'load-list'), light = extras().lite(), bar = el('p', 'load-bar'); h.tabIndex = -1; bar.dataset.l = l; bar.append(el('b', '', '▮'.repeat(l + 1) + '▯'.repeat(3 - l)), ' ' + LEVELS[l] + (behind() ? ' · the phone is falling behind right now' : ''));
    for (const [n, w] of list.sort((a, b) => b[1] - a[1])) { const li = el('li'), i = el('i'); i.style.width = Math.min(100, w * 3) + '%'; li.append(el('span', '', n), i); ul.append(li); } if (!list.length) ul.append(el('li', '', 'Nothing is running.'));
    const b = btn(light ? '☑ Light mode is on' : '☐ Light mode', () => { setEasy(!light); draw(); }, light ? 'on' : ''); b.setAttribute('aria-pressed', String(light)); b.append(el('small', '', 'All drones share one reverb, and the very top of the sound is trimmed. Pads answer a touch later.')); const again = waiting() && !api.recordingNow?.() ? btn('↻ Restart now for the rest of it', () => location.reload(), 'tape-yes') : '';
    const had = document.activeElement && box.contains(document.activeElement) ? [...box.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    const notes = el('p', 'load-log', log.length ? 'Stumbles since opening: ' + log.length + '. Last one: ' + log.at(-1)[2] : 'No stumbles since you opened the app.'); if (stops.length) notes.append(' The phone stopped the sound ' + stops.length + (stops.length > 1 ? ' times.' : ' time.'));
    const steady = (() => { try { return localStorage.getItem('phase:steady') !== 'false'; } catch { return false; } })(), st = btn(steady ? '☑ Steadier sound is on' : '☐ Steadier sound', () => { localStorage.setItem('phase:steady', String(!steady)); draw(); }, steady ? 'on' : ''); st.setAttribute('aria-pressed', String(steady)); st.append(el('small', '', 'More breathing room for the phone, a touch more delay on the pads. Starts the next time you open the app.'));
    box.replaceChildren(h, bar, b, again, ul, notes, st, btn('📋 Copy a report', copy), el('p', 'tidy-small', (space ? 'On this phone: ' + space + ' ' : '') + 'Saved sounds take space, but they don’t slow the sound down. Only what is playing does.'), btn('🧹 Clean out saved sounds', () => { box.close(); api.cleanOut?.(); }), btn('Done', () => box.close())); if (had >= 0) box.querySelectorAll('button')[had]?.focus({ preventScroll: true });
  }
  function report() { const c = api.ctx?.(), ua = navigator.userAgent, os = ua.match(/OS (\d+[_.]\d+(?:[_.]\d+)?)/)?.[1]?.replace(/_/g, '.') || ''; return ['Phase Salvage ' + VERSION + (os ? ' · iOS ' + os : ''), c ? 'Audio ' + c.sampleRate + ' Hz, delay ' + Math.round(((c.baseLatency || 0) + (c.outputLatency || 0)) * 1000) + ' ms' : 'Audio not started', 'Light mode ' + (extras().lite() ? 'on' : 'off') + ' · slowest screen ' + Math.round(slow * 1000) + ' ms late', 'Steadier sound ' + (localStorage.getItem('phase:steady') !== 'false' ? 'on' : 'off'), 'Voice recorder: ' + (api.recorderKind?.() || 'none'), 'Sound stopped by the phone: ' + stops.length, ...stops.slice(-4).map(([d, sec, what]) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' · ' + Math.round(sec) + ' s' + (what ? ' · ' + what : '')), 'Stumbles since opening: ' + log.length, ...log.slice(-8).map(([d, ms, what]) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' · ' + ms + ' ms · ' + what)].join('\n'); }
  async function copy() { const t = report(); try { await navigator.clipboard.writeText(t); api.status?.('Report copied. Paste it to Claude.'); } catch { prompt('Copy this report', t); } }
  function open() {
    let own = 0; try { for (const k of Object.keys(localStorage)) own += (k.length + localStorage[k].length) * 2; } catch { /* private mode */ } space = size(own) + ' of sounds and settings.'; draw(); if (!box.open) box.showModal();
    navigator.storage?.estimate?.().then(e => { if (e.usage) { space = size(e.usage) + ' in all, with songs and takes. ' + size(own) + ' of it is sounds and settings.'; if (box.open) draw(); } }).catch(() => {});
  }
  return { open, chip, level, setEasy };
}
