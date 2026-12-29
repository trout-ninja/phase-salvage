// Phase Salvage · 🔗 Linked drones. One leads: the notes you play, or a drone. The others each take one note of its chord.
export const PARTS = { p0: 'Root', p1: '3rd', p2: '5th', p3: '7th', p4: '9th' };
export const TYPES = [['', 'Same as the arp'], ['power', 'Root and 5th'], ['triad', 'Plain chord'], ['seventh', '7th'], ['ninth', '9th'], ['add9', 'Add 9'], ['sus2', 'Sus 2'], ['sus4', 'Sus 4']];
// The most telling notes first, so two drones already say which chord it is.
const ORDER = { power: [0, 2], triad: [0, 1, 2], seventh: [0, 3, 1, 2], ninth: [0, 4, 3, 1], add9: [0, 4, 1, 2], sus2: [0, 1, 2], sus4: [0, 1, 2] };
// How far above the root each part sits. iv(type): the notes of that chord in your key.
export function tones(iv, type) {
  const base = iv(type === 'power' ? 'triad' : type), seven = iv('seventh'), nine = iv('ninth')[4] ?? 14;
  return [0, base[1], base[2], seven[3] ?? 10, nine % 12 === 1 ? 12 : nine];   // a 9th only a half step up grinds against the root, so the root is doubled instead
}
// seats: [{ i, reg, part, lead }]. part: one you chose, or null to share out what is left, low drones first. Gives { i: part }.
export function assign(seats, type) {
  const out = {}, order = ORDER[type] || ORDER.triad, taken = new Set(); for (const s of seats) if (s.lead) { out[s.i] = 0; taken.add(0); } else if (s.part != null) { out[s.i] = s.part; taken.add(s.part); }
  const rest = seats.filter(s => out[s.i] == null).sort((a, b) => a.reg - b.reg), free = order.filter(p => !taken.has(p)), got = rest.map((_, k) => free[k] ?? order[(k - free.length) % order.length]).sort((a, b) => a - b); rest.forEach((s, k) => { out[s.i] = got[k]; }); return out;
}
// Puts every part in the octave nearest that drone's own, with no mud low down and nobody on top of another.
export function placeChord(seats, parts, T, root, { low = 24, high = 86, fixed = [] } = {}) {
  const pcs = ((root % 12) + 12) % 12, rub = (a, b) => { const lo = Math.min(a, b), d = Math.abs(a - b); return !d ? 6 : lo < 45 && d < 7 ? 5 : lo < 53 && d < 5 ? 4 : d < 3 ? 3 : 0; };
  const picks = seats.map(s => { if (s.lead) return [[root, 0]]; const pc = (pcs + T[parts[s.i]]) % 12, l = []; for (let m = pc; m <= high; m += 12) if (m >= low) l.push([m, Math.abs(m - s.reg) * .18 + fixed.reduce((n, x) => n + rub(m, x), 0)]); return l.length ? l.sort((a, b) => a[1] - b[1]).slice(0, 4) : [[root, 9]]; });
  let best = null, least = 1e9; const walk = (k, got, c) => { if (c >= least) return; if (k === picks.length) { least = c; best = [...got]; return; } for (const [m, own] of picks[k]) walk(k + 1, [...got, m], c + own + got.reduce((n, x, j) => n + rub(m, x) + ((parts[seats[j].i] === 0 ? m < x : parts[seats[k].i] === 0 && m > x) ? 2.5 : 0), 0)); }; walk(0, [], 0);
  return seats.map((s, k) => [s.i, best[k]]);
}
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, on) => { const b = el('button', on ? 'on' : '', t); b.type = 'button'; b.onclick = f; if (on != null) b.setAttribute('aria-pressed', String(!!on)); return b; };
// h: what the sheet needs from the instrument.
export function linkSheet(h) {
  const box = el('dialog', 'approve-dialog link-box'); box.setAttribute('aria-label', 'Link the drones'); const redo = f => () => { f(); draw(); setTimeout(show, 260); };
  let now = null; const show = () => { if (!now?.isConnected) return; const s = h.state(); now.textContent = s.text; for (const x of box.querySelectorAll('[data-at]')) x.textContent = s.at[x.dataset.at] || ''; go.textContent = h.playing() ? '■ Stop' : '▶ Hear it'; };
  const go = btn('▶ Hear it', async () => { await h.toggle(); setTimeout(show, 200); }); go.className = 'tape-yes'; const watch = setInterval(show, 400);
  function draw() {
    const top = box.scrollTop, d = h.drones(), lead = h.lead(), h2 = el('h2', 'free-title', '🔗 Link the drones'); h2.tabIndex = -1; h2.autofocus = true; const seg = el('div', 'link-row'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Who leads'); seg.append(btn('My arp or synth', redo(() => h.setLead(null)), lead == null), ...d.map(x => btn('Drone ' + (x.i + 1), redo(() => h.setLead(x.i)), lead === x.i)));
    if (d.length < 2) for (const b of [...seg.children].slice(1)) b.disabled = true;
    const chips = el('div', 'link-row wrap'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Chord'); chips.append(...TYPES.map(([k, t]) => btn(t, redo(() => h.setType(k)), h.type() === k)));
    const rows = el('div', 'link-list'); for (const x of d) { const r = el('div', 'link-item c' + (x.i + 1)), s = el('select'), at = el('b'); at.dataset.at = x.i; s.setAttribute('aria-label', 'What drone ' + (x.i + 1) + ' plays'); r.append(el('span', '', (x.i + 1) + ' · ' + x.name), at);
      if (lead === x.i) r.append(el('em', '', 'Leads')); else { const g = el('optgroup'); s.add(new Option('Auto', '')); g.label = 'Its note in the chord'; for (const [k, t] of Object.entries(PARTS)) g.append(new Option(t, k)); const o = el('optgroup'); o.label = 'Or on its own'; for (const [k, t] of [['note', 'Same note as me'], ['key', 'The song’s key'], ['stay', 'Stays put']]) o.append(new Option(t, k)); s.append(g, o); for (const [label, list] of h.more?.(x.i) || []) { const q = el('optgroup'); q.label = label; for (const [k, t] of list) q.append(new Option(t, k)); s.append(q); } s.value = x.own === 'chord' ? '' : x.own; s.onchange = redo(() => h.setPart(x.i, s.value)); r.append(s); } rows.append(r); }
    const too = el('label', 'session-ask'), tick = el('input'); tick.type = 'checkbox'; tick.checked = h.arpToo(); tick.onchange = redo(() => h.setArpToo(tick.checked)); too.append(tick, el('span', '', 'The arp plays this chord too')); too.hidden = !h.type();
    now = el('p', 'link-now'); now.setAttribute('role', 'status'); const line = el('div', 'px-line'); line.append(go, btn('Done', () => box.close()));
    box.replaceChildren(h2, el('h3', '', 'Who leads?'), seg, el('p', 'px-hint', lead == null ? 'The drones move with every note you play.' : 'Tap a key for drone ' + (lead + 1) + ' and the others come along. What you play on the synth and arp doesn’t move them.'), el('h3', '', 'What do they make?'), chips, el('h3', '', 'Who plays what?'), d.length ? rows : el('p', 'px-hint', 'You have no drones yet. Add two or three in Build → Drones.'), too, now, line); box.scrollTop = top; show();
  }
  box.addEventListener('close', () => { clearInterval(watch); box.remove(); h.done?.(); }); document.body.append(box); draw(); box.showModal();
}
