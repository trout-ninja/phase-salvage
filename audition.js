// Phase Salvage · hearing suggestions one after another, from one small bar that stays put on every screen.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '', a = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; if (a) b.setAttribute('aria-label', a); return b; };
export function setupAudition({ status, songOn }) {
  const bar = el('section', 'aud-bar'); bar.hidden = true; bar.setAttribute('aria-label', 'Listen to suggestions'); document.body.append(bar); let set = null, at = -1;
  // set: { items: [{ name, why }], wear(i), back(), keep(i) }. Moving to one puts it on and plays it.
  function open(next) { set = next?.items?.length ? next : null; at = -1; draw(); if (set?.auto) go(0); }
  function go(i) { if (!set) return; at = (i + set.items.length) % set.items.length; draw(); void Promise.resolve(set.wear(at)).catch(e => status(e.message)); }
  function close(back) { const s = set, tried = at >= 0; set = null; at = -1; draw(); if (back && tried) s.back?.(); }
  function draw() {
    bar.hidden = !set; document.body.classList.toggle('auditioning', !!set); if (!set) { bar.replaceChildren(); return; } const n = set.items.length, x = set.items[at], text = el('div', 'aud-text'); text.setAttribute('aria-live', 'polite');
    text.append(el('b', '', x ? x.name : n + ' ideas ready'), el('small', '', x ? (at + 1) + ' of ' + n + (x.why ? ' · ' + x.why : '') : 'Tap ▶ to hear the first one'));
    bar.replaceChildren(btn('◂', () => go(at < 0 ? n - 1 : at - 1), '', 'Hear the one before'), btn(x ? '↻' : '▶', () => go(Math.max(0, at)), 'aud-play', x ? 'Hear it again' : 'Hear the first one'), btn('▸', () => go(at + 1), '', 'Hear the next one'), ...(set.song ? [btn('♫', () => songOn?.(), 'aud-song', 'Play or stop your song with it')] : []), ...(set.more ? [btn('🎲', () => set.more(), '', 'Make three new ones')] : []), text, btn('✓', () => { const i = at, s = set; close(false); s.keep(i); }, 'aud-keep', 'Keep this one'), btn('✕', () => close(true), '', 'Close, and put my own sound back')); bar.querySelector('.aud-keep').disabled = !x;
  }
  return { open, close: () => close(false), settle() { if (!set) return; const i = at, s = set; close(false); if (i >= 0) s.keep(i); }, get at() { return at; }, get on() { return !!set; }, mark(i) { if (set && at !== i) { at = i; draw(); } } };
}
