// Phase Salvage · every long menu opens as one list with a search bar. Each choice is there once, and it still does what the menu did.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
const LONG = 15, SHORT = 12, plain = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/♯/g, '#').replace(/♭/g, 'b').toLowerCase();
export const matches = (text, q) => { const t = plain(text); return plain(q).split(/\s+/).every(w => t.includes(w)); };
export function searchBox(label, onInput) {
  const w = el('div', 'find-bar'), i = el('input'), x = el('button', '', '✕'); i.type = 'text'; i.inputMode = 'search'; i.enterKeyHint = 'search'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocorrect', 'off'); i.setAttribute('autocapitalize', 'off'); i.placeholder = '🔍 ' + label; i.setAttribute('aria-label', label);
  x.type = 'button'; x.hidden = true; x.setAttribute('aria-label', 'Clear the search'); const say = () => { x.hidden = !i.value; onInput(i.value.trim()); }; i.oninput = say; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }; x.onclick = () => { i.value = ''; say(); }; w.append(i, x);
  return { box: w, input: i, clear() { i.value = ''; x.hidden = true; } };
}
let box = null;
export function openMenu(sel) {
  if (box?.open || sel.disabled) return; box?.remove(); const d = box = el('dialog', 'finder'), label = sel.getAttribute('aria-label') || sel.closest('label')?.querySelector('span')?.textContent || 'Choose', head = el('div', 'find-head'), list = el('div', 'find-list'), jump = el('div', 'find-jump'), none = el('p', 'find-none', ''), seen = new Set(), rows = [], parts = [];
  const done = el('button', '', 'Close'); done.type = 'button'; done.onclick = () => d.close(); const h = el('h2', '', label); h.tabIndex = -1; h.autofocus = true; head.append(h, done); d.setAttribute('aria-label', label);
  const now = sel.selectedOptions[0], part = (title, options) => {
    const sec = el('section'), mine = []; for (const o of options) {
      if (o.disabled || o.hidden || seen.has(o.value) || !o.value && o === now || !o.textContent.trim()) continue; seen.add(o.value); const on = !!o.value && o.value === sel.value, b = el('button', on ? 'on' : ''), [name, ...rest] = o.textContent.split(' · '), dated = rest.length && /\d{1,2}:\d\d|^no date/.test(rest.at(-1)); b.type = 'button';
      b.append(el('b', '', (on ? '✓ ' : '') + (dated ? [name, ...rest.slice(0, -1)].join(' · ') : o.textContent))); if (dated) b.append(el('small', '', rest.at(-1))); if (on) b.setAttribute('aria-current', 'true'); const value = o.value, text = o.textContent;
      b.onclick = () => { d.close(); pick(sel, value, text); }; mine.push([b, o.textContent + ' ' + (title || ''), title || '', on]); }
    if (!mine.length) return; const ours = made(title); if (title) { sec.append(el('h3', '', title)); const j = el('button', '', title); j.type = 'button'; j.onclick = () => show(title); jump.append(j); } sec.append(...mine.map(x => x[0])); rows.push(...mine); parts.push(sec); const next = ours && [...list.children].find(x => !x.ours && x.group && x.group !== 'Make your own'); sec.ours = ours; sec.group = title; if (next) next.before(sec); else list.append(sec); };
  let loose = []; const made = t => /Just saved|you saved|^Your (?!synth$)|^Yours|^✎ |^Saved /.test(t || ''), flush = () => { if (loose.length) part('', loose); loose = []; }; for (const c of sel.children) if (c.tagName === 'OPTGROUP') { flush(); part(c.label, c.children); } else loose.push(c); flush();
  // It opens short: yours first, never more than twelve, and the menu's own actions. A group, All or the search shows the rest.
  let mineCount = 0; const extra = t => /^(More|This drone|Or|Make your own|Your synth)$/.test(t), short = new Set(), room = () => Math.max(SHORT, mineCount + 6) - short.size, take = (test, each) => { const n = {}; for (const x of rows) if (!extra(x[2]) && test(x[2]) && room() > 0 && !short.has(x) && (n[x[2]] = (n[x[2]] || 0) + 1) <= each) short.add(x); };
  // Everything you made yourself is always in it, however much there is.
  for (const x of rows) if (!extra(x[2]) && (x[3] || made(x[2]) || /(^|: )✎ /.test(x[1]))) short.add(x); mineCount = short.size; take(t => /Favorites/.test(t), 6); take(t => /Just saved|For this song|The way you left it/.test(t), 3); take(t => /^Your|saved$/.test(t), 3); take(t => t === 'Made for you', 4); take(t => !/^(Speed|Made for)/.test(t), 2); take(t => !/^(Speed|Made for)/.test(t), 6); take(() => true, SHORT);
  let at = '', find = ''; const chip = (t, k, first) => { const b = el('button', '', t); b.type = 'button'; b.dataset.k = k; b.onclick = () => show(k); first ? jump.prepend(b) : jump.append(b); }; for (const j of jump.children) j.dataset.k = j.textContent; if (jump.childElementCount || rows.length > 21) { chip('Short list', '', true); chip('All ' + rows.length, '*'); }
  const flat = !jump.childElementCount, show = k => { at = k; s.clear(); find = ''; sift(); jump.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); };
  const wider = [...sel.options].find(o => o.value === 'browse'), go = el('button', 'find-go', '📁 Search every sound'); go.type = 'button'; go.onclick = () => { const q = find; d.close(); pick(sel, wider.value, wider.textContent); setTimeout(() => { const i = document.querySelector('.sounds[open] .find-bar input'); if (i) { i.value = q; i.dispatchEvent(new Event('input')); } }, 60); };
  function sift() { const q = find; let n = 0; for (const x of rows) { const [b, t, g] = x; b.hidden = q ? !matches(t, q) : flat || at === '*' ? false : at ? g !== at : !short.has(x) && !extra(g); if (!b.hidden) n++; } for (const p of parts) p.hidden = ![...p.querySelectorAll('button')].some(b => !b.hidden); for (const j of jump.children) { const on = !q && j.dataset.k === at; j.classList.toggle('on', on); j.setAttribute('aria-pressed', String(on)); } none.textContent = n ? '' : 'Nothing here matches “' + q + '”.'; none.hidden = !!n; go.hidden = !q || !wider; list.scrollTop = 0; }
  const s = searchBox('Search all ' + rows.length, q => { find = q; sift(); });
  jump.hidden = flat; sift(); list.append(none, go); d.append(head, s.box, jump, list); d.onclick = e => { if (e.target === d) d.close(); }; d.addEventListener('close', () => { d.remove(); if (box === d) box = null; }); document.body.append(d); d.showModal(); 
}
// The menu may have been filled again meanwhile, so the choice is found by what it said.
function pick(sel, value, text) {
  const l = [...sel.options], o = l.find(x => x.value === value && x.textContent === text) || l.find(x => x.textContent === text); if (!o || o.selected && sel.value === value) return; sel.selectedIndex = l.indexOf(o); sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true }));
}
const long = t => { const s = t instanceof Element && t.closest('select'); return s && !s.multiple && s.size < 2 && s.options.length >= LONG ? s : null; };
let from = null;
addEventListener('touchstart', e => { const t = e.touches[0]; from = e.touches.length === 1 || long(e.target) ? { s: long(e.target), x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY } : null; }, { capture: true, passive: true });
addEventListener('touchend', e => { const f = from; from = null; if (!f?.s) return; const t = e.changedTouches[0]; if (Math.hypot(t.clientX - f.x, t.clientY - f.y) > 10) return; e.preventDefault(); openMenu(f.s); }, { capture: true, passive: false });
addEventListener('mousedown', e => { const s = !e.button && long(e.target); if (!s) return; e.preventDefault(); openMenu(s); }, true);
addEventListener('keydown', e => { const s = [' ', 'Enter', 'ArrowDown', 'ArrowUp'].includes(e.key) && long(e.target); if (!s) return; e.preventDefault(); openMenu(s); }, true);
