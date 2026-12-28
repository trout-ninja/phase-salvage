// Phase Salvage · Palette: the sounds you liked, as paints. They follow you while you build, belong to the song you are in,
// and keep whatever you change about them. Analyze measures one against your song.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '', a = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; if (a) b.setAttribute('aria-label', a); return b; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, clone = x => JSON.parse(JSON.stringify(x)), flat = x => x && typeof x === 'object' ? Array.isArray(x) ? x.map(flat) : Object.fromEntries(Object.keys(x).filter(k => x[k] !== undefined && k !== 'bpm').sort().map(k => [k, flat(x[k])])) : x, same = (a, b) => JSON.stringify(flat(a)) === JSON.stringify(flat(b));
const SIGN = { synth: '♪', arp: '⁙', drone: '∿' }, KIND = { synth: 'Synth', arp: 'Arp', drone: 'Drone' }, MOST = 24, hz = f => f >= 1000 ? +(f / 1000).toFixed(1) + ' kHz' : Math.round(f / 10) * 10 + ' Hz';
export function setupPalette({ api, extras, recorder, status }) {
  const P = extras.paint, on = { synth: null, arp: null, drone: null }, view = () => document.body.dataset.view, folder = () => recorder.trackInfo().folderId || 'none', all = () => read('phase:palettes', {});
  const pageKind = () => ({ arp: 'arp', drones: 'drone' }[view()] || 'synth'), list = () => all()[folder()] || [];
  function put(l) { const a = all(), ids = new Set(recorder.songList().map(f => f.id)); for (const k of Object.keys(a)) if (!ids.has(k) && k !== folder()) delete a[k]; if (l.length) a[folder()] = l; else delete a[folder()]; try { localStorage.setItem('phase:palettes', JSON.stringify(a)); return true; } catch { status('This phone has no room for another paint. Take one off first.'); return false; } }
  let clockB = null; const strip = el('div', 'pal-strip'), tray = el('section', 'pal-tray'); tray.hidden = true; tray.setAttribute('aria-label', 'Palette'); strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Palette'); document.querySelector('header.chrome nav').before(strip); document.body.append(tray);
  let looking = null;   // the paint, or the current sound, that Analyze is about

  /* what you change about a paint stays in it */
  let trial = false;   // a paint added while ideas play may not be what is on once they are over
  function settle() {
    if (trial && !api.auditioning?.()) { trial = false; const l = list(); for (const k of ['synth', 'arp', 'drone']) { const p = l.find(x => x.id === on[k]); if (p && !same(P.now(k, p.seat), p.x)) on[k] = null; } }
    const l = list(); let moved = false; for (const k of ['synth', 'arp', 'drone']) { const p = l.find(x => x.id === on[k]); if (!p) { on[k] = null; continue; } const now = P.now(k, p.seat); if (!now || now.name !== p.x.name) { on[k] = null; moved = true; continue; } if (!same(now, p.x)) { p.x = now; p.touched = !same(now, p.first); p.hue = P.hue(k, now); moved = 'save'; } }
    if (moved === 'save') put(l); if (moved) draw();
  }
  setInterval(() => { if (!document.hidden && !api.auditioning?.() && (on.synth || on.arp || on.drone)) settle(); }, 1200); addEventListener('pagehide', settle);
  function add(kind = pageKind(), { name, why, quiet, x, fresh, seat } = {}) {
    if (api.auditioning?.()) trial = true; const was = on[kind]; if (fresh) on[kind] = null; settle(); const l = list(), now = x || P.now(kind); if (!now) { status(kind === 'drone' ? 'Pick a drone first, then add it.' : 'There’s nothing to add yet.'); return false; } const twin = l.find(x => x.kind === kind && same(x.x, now)); if (twin) { on[kind] = fresh ? was : twin.id; draw(); if (!quiet) status('“' + twin.name + '” is already in your palette.'); return true; }
    if (l.length >= MOST) { status('Your palette is full. Take one off to add another.'); return false; } let label = (name || now.name || 'My sound').slice(0, 24); for (let n = 2; l.some(x => x.name === label); n++) label = (name || now.name || 'My sound').slice(0, 21) + ' ' + n;
    const p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind, name: label, why: why || '', x: now, first: clone(now), hue: P.hue(kind, now), ...(kind === 'drone' ? { seat: seat ?? P.seat() } : {}) }; if (!put([...l, p])) { on[kind] = was; return false; } on[kind] = fresh ? was : p.id; draw(); if (!quiet) status('🎨 “' + label + '” is in your palette.'); return true;
  }
  function use(p) {
    settle(); const fresh = list().find(x => x.id === p.id); if (!fresh) return; p = fresh; const now = P.now(p.kind, p.seat); if (on[p.kind] === p.id && now && same(now, p.x)) { P.play(p.kind, p.seat); return; }
    // A sound you had changed, and that isn’t a paint yet, becomes one first. Nothing you made gets painted over.
    if (!on[p.kind] && now && P.dirty(p.kind, p.kind === 'drone' ? P.seat() : 0)) add(p.kind, { why: 'Yours, with your changes.', quiet: true });
    const seat = p.kind === 'drone' ? P.seat() : 0; if (p.kind === 'drone' && seat !== p.seat) { const l = list(), q = l.find(x => x.id === p.id); q.seat = seat; put(l); } P.wear(p.kind, clone(p.x), seat);
    // The name may be trimmed on the way in, and a second voice may have stayed; what is on now is what this paint is.
    const l = list(), q = l.find(x => x.id === p.id); q.x = P.now(p.kind, seat) || q.x; put(l); on[p.kind] = p.id; draw(); status(SIGN[p.kind] + ' ' + p.name + (p.kind === 'drone' ? ' on drone ' + (seat + 1) : ''));
  }
  function drop(p) { const l = list(), i = l.findIndex(x => x.id === p.id); if (i < 0) return; const gone = l.splice(i, 1)[0]; put(l); if (on[p.kind] === p.id) on[p.kind] = null; if (looking?.id === p.id) looking = null; draw(); extras.nudge('“' + gone.name + '” is off your palette. The sound itself stays on.', [['↶ Put it back', () => { const b = list(); b.splice(i, 0, gone); put(b); draw(); }]], 8000); }
  function back(p) { const l = list(), q = l.find(x => x.id === p.id); q.x = clone(q.first); delete q.touched; q.hue = P.hue(q.kind, q.x); put(l); if (on[q.kind] === q.id) { on[q.kind] = null; use(q); } draw(); }

  /* the strip on Build and Lab, and the tray with everything */
  function draw() {
    const l = list(), k = pageKind(), row = el('div', 'pal-row'); for (const p of [...l].sort((a, b) => (b.kind === k) - (a.kind === k))) { const b = btn('', () => use(p), 'pal-dab' + (on[p.kind] === p.id ? ' on' : '') + (p.kind === k ? '' : ' other'), KIND[p.kind] + ': ' + p.name); b.style.setProperty('--h', p.hue); b.append(el('i', '', SIGN[p.kind]), el('span', '', p.name)); b.setAttribute('aria-pressed', String(on[p.kind] === p.id)); row.append(b); }
    if (!l.length) row.append(el('small', '', 'Your palette · sounds you like land here')); const was = strip.querySelector('.pal-row')?.scrollLeft || 0; strip.replaceChildren(btn('🎨', () => toggle(), 'pal-open' + (tray.hidden ? '' : ' on'), 'Open the palette'), btn('＋', () => add(), 'pal-add', 'Add the ' + KIND[k].toLowerCase() + ' you have on now'), row, ...(api.beatClock ? [clockB ||= api.beatClock('in-build')] : []), btn('✨', () => api.advise.toggle(), 'pal-look', 'Ideas for whatever you are building')); row.scrollLeft = was;
    if (!tray.hidden) drawTray();
  }
  function toggle(show = tray.hidden) { tray.hidden = !show; if (!show) looking = null; document.body.classList.toggle('palette-on', show); draw(); }
  function drawTray() {
    const at = tray.scrollTop, top = el('div', 'pal-top'); top.append(el('h2', '', looking ? 'How it fits your song' : '🎨 Palette')); if (looking) top.append(btn('‹ Palette', () => { looking = null; drawTray(); })); top.append(btn('✕', () => toggle(false), '', 'Close the palette')); if (looking) { tray.replaceChildren(top, looking.page || el('p', 'pal-busy', 'Listening…')); return; }
    const l = list(), body = el('div', 'pal-list'), adds = el('div', 'pal-adds'); for (const k of ['synth', 'arp', 'drone']) if (P.now(k)) adds.append(btn('＋ ' + KIND[k] + ' now on', () => add(k)));
    for (const p of l) { const r = el('div', 'pal-item' + (on[p.kind] === p.id ? ' on' : '')), b = btn('', () => use(p), 'pal-use'); r.style.setProperty('--h', p.hue); b.append(el('b', '', SIGN[p.kind] + ' ' + p.name), el('small', '', (on[p.kind] === p.id ? 'On now. ' : '') + (p.touched ? 'Holds your changes. ' : '') + (p.why || KIND[p.kind]))); const more = el('div', 'pal-more'); more.append(btn('🔍', () => { use(p); look(p); }, '', 'Analyze ' + p.name)); if (p.touched) more.append(btn('↺', () => back(p), '', 'Put ' + p.name + ' back how you found it')); more.append(btn('✕', () => drop(p), '', 'Take ' + p.name + ' off the palette')); r.append(b, more); body.append(r); }
    if (!l.length) body.append(el('p', 'pal-none', 'Nothing here yet. While ideas play, tap 🎨＋ on the ones you like, or add what you have on now.')); tray.replaceChildren(top, adds, body); tray.scrollTop = at;
  }

  /* Analyze */
  let run = 0;
  async function look(p) {
    const mine = ++run; tray.hidden = false; document.body.classList.add('palette-on'); looking = { ...p, page: null }; draw(); await new Promise(r => setTimeout(r, 40));
    try {
      const seat = p.kind === 'drone' ? p.seat ?? P.seat() : 0, now = P.now(p.kind, seat); if (!now) { looking.page = el('p', 'pal-none', p.kind === 'drone' ? 'Pick a drone first.' : 'There’s no sound on yet.'); drawTray(); return; }
      const r = await P.analyze(p.kind, now, list().filter(x => !same(x.x, now))); if (mine !== run) return; looking.page = report(p, r, now, seat); drawTray();
    } catch (e) { if (mine === run) { looking.page = el('p', 'pal-none', e?.message || 'That didn’t work. Try again.'); drawTray(); } }
  }
  function report(p, r, base, seat) {
    const box = el('div', 'pal-report'); if (!r.song) { box.append(el('p', 'pal-none', 'I can’t hear a song in this folder yet, so there’s nothing to compare with. Upload one in Build → Song.')); return box; }
    const max = Math.max(...r.song), top = Math.max(...r.sound), graph = el('div', 'pal-graph'); graph.setAttribute('role', 'img'); r.song.forEach((v, i) => { const c = el('span'), s = el('i'), m = el('b'), a = Math.sqrt(v / max), b = Math.sqrt(r.sound[i] / top); s.style.height = Math.round(a * 100) + '%'; m.style.height = Math.round(b * 100) + '%'; if (Math.min(a, b) > .5) c.className = 'hot'; c.append(s, m); graph.append(c); });
    graph.setAttribute('aria-label', 'Your song is strongest around ' + hz(r.busy[0]) + ' to ' + hz(r.busy[1]) + '. This sound is strongest around ' + hz(r.peak[0]) + ' to ' + hz(r.peak[1]) + '.'); const ends = el('div', 'pal-ends'); for (const t of ['35 Hz', '140', '560', '2.2k', '9k']) ends.append(el('small', '', t)); const key = el('p', 'pal-key'); key.append(el('i', 'k-song'), document.createTextNode('Your song '), el('i', 'k-sound'), document.createTextNode(base.name || KIND[p.kind]), el('i', 'k-hot'), document.createTextNode('both loud'));
    const nums = el('div', 'pal-nums'); for (const [t, v, s] of [['Own space', r.room, v => v > .7 ? 'plenty' : v > .45 ? 'some' : 'crowded'], ['Smooth', r.smooth, v => v > .66 ? 'smoother than most' : v > .33 ? 'in the middle' : 'has some rub']]) { const d = el('div'); d.append(el('small', '', t), el('b', '', Math.round(v * 100) + '%'), el('small', '', s(v))); nums.append(d); }
    box.append(graph, ends, key, nums, el('p', 'pal-say', 'Your song is busiest at ' + hz(r.busy[0]) + '–' + hz(r.busy[1]) + ' and has the most room at ' + hz(r.gap[0]) + '–' + hz(r.gap[1]) + '. This sound lives mostly at ' + hz(r.peak[0]) + '–' + hz(r.peak[1]) + '.'));
    if (r.ideas.length) box.append(el('h3', '', 'What would line it up')); const used = new Set(), rows = el('div', 'pal-ideas');
    // Every switch starts again from the sound as it was, so any of them can be turned off on its own.
    r.ideas.forEach((x, i) => { const b = btn('', () => { used.has(i) ? used.delete(i) : used.add(i); let y = clone(base); r.ideas.forEach((q, j) => { if (used.has(j)) y = q.make(y); }); y.name = base.name; P.wear(p.kind, y, seat); b.classList.toggle('on', used.has(i)); b.setAttribute('aria-pressed', String(used.has(i))); b.querySelector('i').textContent = used.has(i) ? '✓ On' : 'Try it'; status(used.has(i) ? x.name + ' is on. Tap again to take it off.' : x.name + ' is off.'); }, 'pal-idea'), t = el('span'); t.append(el('b', '', x.name), el('small', '', x.why)); b.setAttribute('aria-pressed', 'false'); b.append(t, el('i', '', 'Try it')); rows.append(b); }); box.append(rows);
    if (!r.ideas.length) box.append(el('p', 'pal-say', 'I tried brighter, darker, higher, lower, echo and reverb. Nothing I measured beats what you have.'));
    if (r.mates.length) { box.append(el('h3', '', 'Goes best with, from your palette')); const m = el('div', 'pal-mates'); for (const x of r.mates) { const b = btn(SIGN[x.p.kind] + ' ' + x.p.name, () => use(x.p), 'pal-dab', 'Put on ' + x.p.name); b.style.setProperty('--h', x.p.hue); b.append(el('small', '', x.why)); m.append(b); } box.append(m); } return box;
  }
  addEventListener('phase-tab', () => { settle(); if (!['song', 'synth', 'arp', 'drones', 'lab'].includes(view()) && !tray.hidden) toggle(false); looking = null; draw(); }); addEventListener('phase-song', () => { on.synth = on.arp = on.drone = null; draw(); }); draw();
  return { add, toggle, draw, look: () => look({ kind: pageKind() }), count: () => list().length };
}
