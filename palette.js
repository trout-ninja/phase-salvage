// Phase Salvage · Palette: the sounds you liked, as paints. They follow you while you build, belong to the song you are in,
// and keep whatever you change about them. Analyze measures one against your song.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '', a = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; if (a) b.setAttribute('aria-label', a); return b; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, clone = x => JSON.parse(JSON.stringify(x)), flat = x => x && typeof x === 'object' ? Array.isArray(x) ? x.map(flat) : Object.fromEntries(Object.keys(x).filter(k => x[k] !== undefined && k !== 'bpm').sort().map(k => [k, flat(x[k])])) : x, same = (a, b) => JSON.stringify(flat(a)) === JSON.stringify(flat(b));
const SIGN = { synth: '♪', arp: '⁙', drone: '∿' }, KIND = { synth: 'Synth', arp: 'Arp', drone: 'Drone' }, MOST = 24, hz = f => f >= 1000 ? +(f / 1000).toFixed(1) + ' kHz' : Math.round(f / 10) * 10 + ' Hz';
export function setupPalette({ api, extras, recorder, status }) {
  const P = extras.paint, on = {}, slot = p => p.kind === 'drone' ? 'd' + p.seat : p.kind, isOn = p => on[slot(p)] === p.id, view = () => document.body.dataset.view, folder = () => recorder.trackInfo().folderId || 'none', all = () => read('phase:palettes', {});
  const pageKind = () => ({ arp: 'arp', drones: 'drone' }[view()] || 'synth'), list = () => all()[folder()] || [];
  function put(l) { const a = all(), ids = new Set(recorder.songList().map(f => f.id)); for (const k of Object.keys(a)) if (!ids.has(k) && k !== folder()) delete a[k]; if (l.length) a[folder()] = l; else delete a[folder()]; try { localStorage.setItem('phase:palettes', JSON.stringify(a)); return true; } catch { status('This phone has no room for another paint. Take one off first.'); return false; } }
  let clockB = null; const strip = el('div', 'pal-strip'), tray = el('section', 'pal-tray'); tray.hidden = true; tray.setAttribute('aria-label', 'Palette'); strip.setAttribute('role', 'group'); strip.setAttribute('aria-label', 'Palette'); document.querySelector('header.chrome nav').before(strip); document.body.append(tray);
  let looking = null;   // the paint, or the current sound, that Analyze is about

  /* what you change about a paint stays in it */
  // on: which paint is on the synth, on the arp, and in each drone place. Each place has its own, so several drones can be on at once.
  let trial = false;   // a paint added while ideas play may not be what is on once they are over
  function settle() {
    if (trial && !api.auditioning?.()) { trial = false; const l = list(); for (const k of Object.keys(on)) { const p = l.find(x => x.id === on[k]); if (p && !same(P.now(p.kind, p.seat), p.x)) on[k] = null; } }
    const l = list(); let moved = false; for (const k of Object.keys(on)) { if (!on[k]) continue; const p = l.find(x => x.id === on[k]); if (!p || slot(p) !== k) { on[k] = null; continue; } const now = P.now(p.kind, p.seat); if (!now || now.name !== p.x.name) { on[k] = null; moved = true; continue; } if (!same(now, p.x)) { p.x = now; p.touched = !same(now, p.first); p.hue = P.hue(p.kind, now); moved = 'save'; } }
    if (moved === 'save') put(l); if (moved) draw();
  }
  // A sound that came on some other way, and is one of your paints, lights up too.
  function adopt() { if (api.auditioning?.()) return; const l = list(); let moved = false; const places = P.seats(); for (const p of l) { if (isOn(p)) continue; if (p.kind !== 'drone') { if (!on[p.kind] && same(P.now(p.kind), p.x)) on[p.kind] = p.id; continue; } const at = places.find(([i, n]) => n && n === p.x.name && !on['d' + i] && same(P.now('drone', i), p.x)); if (at) { if (p.seat !== at[0]) { p.seat = at[0]; moved = true; } on['d' + at[0]] = p.id; } } if (moved) put(l); }
  setInterval(() => { if (!document.hidden && !api.auditioning?.() && Object.values(on).some(Boolean)) settle(); }, 1200); addEventListener('pagehide', settle);
  function add(kind = pageKind(), { name, why, quiet, x, fresh, seat } = {}) {
    if (api.auditioning?.()) trial = true; const place = kind === 'drone' ? seat ?? P.from() : 0, at = kind === 'drone' ? 'd' + place : kind, was = on[at]; if (fresh) on[at] = null; settle(); const l = list(), now = x || (kind === 'drone' ? P.now(kind, place) : P.now(kind)); if (!now) { status(kind === 'drone' ? 'Pick a drone first, then add it.' : 'There’s nothing to add yet.'); return false; } const twin = l.find(x => x.kind === kind && same(x.x, now)); if (twin) { if (kind === 'drone' && !isOn(twin)) { twin.seat = place; put(l); } if (kind !== 'drone' || twin.seat === place) on[at] = fresh ? was : twin.id; draw(); if (!quiet) status('“' + twin.name + '” is already in your palette.'); return true; }
    if (l.length >= MOST) { status('Your palette is full. Take one off to add another.'); return false; } let label = (name || now.name || 'My sound').slice(0, 24); for (let n = 2; l.some(x => x.name === label); n++) label = (name || now.name || 'My sound').slice(0, 21) + ' ' + n;
    const p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind, name: label, why: why || '', x: now, first: clone(now), hue: P.hue(kind, now), ...(kind === 'drone' ? { seat: place } : {}) }; if (!put([...l, p])) { on[at] = was; return false; } on[at] = fresh ? was : p.id; draw(); if (!quiet) status('🎨 “' + label + '” is in your palette.'); return true;
  }
  // place: where a drone should go. Without one it takes the empty place you are on, or the next empty one. When all are full, you say which.
  function use(p, place = null) {
    settle(); const fresh = list().find(x => x.id === p.id); if (!fresh) return; p = fresh; const drone = p.kind === 'drone', lit = isOn(p);
    if (lit && (place == null || place === p.seat)) { if (drone && view() === 'drones') P.show(p.seat); P.play(p.kind, p.seat); return; }
    let seat = 0; if (drone) { const s = P.seats(), here = P.seat(); seat = place ?? (s.find(([i, n]) => i === here && !n) || s.find(([, n]) => !n))?.[0]; if (seat == null) { asking = p.id; tray.hidden = false; document.body.classList.add('palette-on'); draw(); status('All your places are full. Tap 1, 2 or 3 to say which one “' + p.name + '” takes.'); return; } }
    asking = ''; const at = drone ? 'd' + seat : p.kind, there = P.now(p.kind, seat);
    // A sound you had changed, and that isn’t a paint yet, becomes one first. Nothing you made gets painted over.
    if (!on[at] && there && P.dirty(p.kind, seat)) add(p.kind, { why: 'Yours, with your changes.', quiet: true, ...(drone ? { seat } : {}) });
    if (lit && drone) { const from = p.seat; on['d' + from] = null; P.clear(from); }   // it moves
    if (drone) { const l = list(); l.find(x => x.id === p.id).seat = seat; put(l); } P.wear(p.kind, clone(p.x), seat);
    // The name may be trimmed on the way in, and a second voice may have stayed; what is on now is what this paint is.
    const l = list(), q = l.find(x => x.id === p.id); q.x = P.now(p.kind, seat) || q.x; put(l); on[at] = p.id; draw(); status(SIGN[p.kind] + ' ' + p.name + (drone ? ' is drone ' + (seat + 1) : ''));
  }
  let asking = '';
  // The places of a drone paint. Tap one to put it there, tap a lit one to take it off.
  function places(p) {
    const r = el('div', 'pal-places' + (asking === p.id ? ' ask' : '')); r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Places for ' + p.name);
    for (const [i, n] of P.seats()) { const here = isOn(p) && p.seat === i, b = btn(String(i + 1), () => { settle(); const q = list().find(x => x.id === p.id); if (!q) return; if (isOn(q) && q.seat === i) { on['d' + i] = null; P.clear(i); draw(); return; } use(q, i); }, here ? 'on' : n ? 'full' : '', here ? 'Take ' + p.name + ' off drone ' + (i + 1) : 'Make ' + p.name + ' drone ' + (i + 1) + (n ? ', in place of ' + n : '')); b.setAttribute('aria-pressed', String(here)); r.append(b); } return r;
  }
  // For an empty drone page: your palette drones, right there.
  function picks(i) { const l = list().filter(p => p.kind === 'drone' && !isOn(p)); if (!l.length) return []; const box = el('div', 'pal-picks'); for (const p of l) { const b = btn('', () => use(p, i), 'pal-dab'); b.style.setProperty('--h', p.hue); b.append(el('i', '', SIGN.drone), el('span', '', p.name)); box.append(b); } return [el('p', 'pal-from', '🎨 From your palette'), box]; }
  function drop(p) { const l = list(), i = l.findIndex(x => x.id === p.id); if (i < 0) return; const gone = l.splice(i, 1)[0]; put(l); for (const k of Object.keys(on)) if (on[k] === p.id) on[k] = null; if (looking?.id === p.id) looking = null; draw(); extras.nudge('“' + gone.name + '” is off your palette. The sound itself stays on.', [['↶ Put it back', () => { const b = list(); b.splice(i, 0, gone); put(b); draw(); }]], 8000); }
  function back(p) { const l = list(), q = l.find(x => x.id === p.id); q.x = clone(q.first); delete q.touched; q.hue = P.hue(q.kind, q.x); put(l); if (isOn(q)) { on[slot(q)] = null; use(q, q.kind === 'drone' ? q.seat : null); } draw(); }

  /* the strip on Build and Lab, and the tray with everything */
  function draw() {
    adopt(); const l = list(), k = pageKind(), row = el('div', 'pal-row'); for (const p of [...l].sort((a, b) => (b.kind === k) - (a.kind === k))) { const b = btn('', () => use(p), 'pal-dab' + (isOn(p) ? ' on' : '') + (p.kind === k ? '' : ' other'), KIND[p.kind] + ': ' + p.name); b.style.setProperty('--h', p.hue); b.append(el('i', '', p.kind === 'drone' && isOn(p) ? String(p.seat + 1) : SIGN[p.kind]), el('span', '', p.name)); b.setAttribute('aria-pressed', String(isOn(p))); row.append(b); }
    if (!l.length) row.append(el('small', '', 'Your palette · sounds you like land here')); const was = strip.querySelector('.pal-row')?.scrollLeft || 0; strip.replaceChildren(btn('🎨', () => toggle(), 'pal-open' + (tray.hidden ? '' : ' on'), 'Open the palette'), btn('＋', () => add(), 'pal-add', 'Add the ' + KIND[k].toLowerCase() + ' you have on now'), row, ...(api.beatClock ? [clockB ||= api.beatClock('in-build')] : []), btn('✨', () => api.advise.toggle(), 'pal-look', 'Ideas for whatever you are building')); row.scrollLeft = was;
    if (!tray.hidden) drawTray();
  }
  function toggle(show = tray.hidden) { tray.hidden = !show; if (!show) { looking = null; asking = ''; } document.body.classList.toggle('palette-on', show); draw(); }
  function drawTray() {
    const at = tray.scrollTop, top = el('div', 'pal-top'); top.append(el('h2', '', looking ? 'How it fits your song' : '🎨 Palette')); if (looking) top.append(btn('‹ Palette', () => { looking = null; drawTray(); })); top.append(btn('✕', () => toggle(false), '', 'Close the palette')); if (looking) { tray.replaceChildren(top, looking.page || el('p', 'pal-busy', 'Listening…')); return; }
    const l = list(), body = el('div', 'pal-list'), adds = el('div', 'pal-adds'); for (const k of ['synth', 'arp']) if (!on[k] && P.now(k)) adds.append(btn('＋ ' + KIND[k] + ' now on', () => add(k))); for (const [i, n] of P.seats()) if (n && !on['d' + i]) adds.append(btn('＋ Drone ' + (i + 1), () => add('drone', { seat: i }), '', 'Add drone ' + (i + 1) + ', ' + n));
    for (const p of l) { const r = el('div', 'pal-item' + (isOn(p) ? ' on' : '')), b = btn('', () => use(p), 'pal-use'); r.style.setProperty('--h', p.hue); b.append(el('b', '', SIGN[p.kind] + ' ' + p.name), el('small', '', (isOn(p) ? p.kind === 'drone' ? 'Drone ' + (p.seat + 1) + ' now. ' : 'On now. ' : '') + (p.touched ? 'Holds your changes. ' : '') + (p.why || (isOn(p) ? '' : KIND[p.kind])))); const more = el('div', 'pal-more'); more.append(btn('🔍', () => { use(p); if (!asking) look(p); }, '', 'Analyze ' + p.name)); if (p.touched) more.append(btn('↺', () => back(p), '', 'Put ' + p.name + ' back how you found it')); more.append(btn('✕', () => drop(p), '', 'Take ' + p.name + ' off the palette')); r.append(b, more); if (p.kind === 'drone') r.append(places(p)); body.append(r); }
    if (!l.length) body.append(el('p', 'pal-none', 'Nothing here yet. While ideas play, tap 🎨＋ on the ones you like, or add what you have on now.')); tray.replaceChildren(top, adds, body); tray.scrollTop = at; tray.querySelector('.ask')?.scrollIntoView({ block: 'nearest' });
  }

  /* Analyze */
  let run = 0;
  async function look(p) {
    const mine = ++run; tray.hidden = false; document.body.classList.add('palette-on'); looking = { ...p, page: null }; draw(); await new Promise(r => setTimeout(r, 40));
    try {
      if (!looking) return; const q = list().find(x => x.id === p.id), seat = p.kind === 'drone' ? q?.seat ?? P.from() : 0, now = P.now(p.kind, seat); if (!now) { looking.page = el('p', 'pal-none', p.kind === 'drone' ? 'Pick a drone first.' : 'There’s no sound on yet.'); drawTray(); return; }
      const r = await P.analyze(p.kind, now, list().filter(x => !same(x.x, now))); if (mine !== run || !looking) return; looking.page = report(p, r, now, seat); drawTray();
    } catch (e) { if (mine === run && looking) { looking.page = el('p', 'pal-none', e?.message || 'That didn’t work. Try again.'); drawTray(); } }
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
  addEventListener('phase-tab', () => { settle(); if (!['song', 'synth', 'arp', 'drones', 'lab'].includes(view()) && !tray.hidden) toggle(false); looking = null; draw(); }); addEventListener('phase-song', () => { for (const k of Object.keys(on)) on[k] = null; draw(); }); draw();
  return { add, toggle, draw, picks, look: () => look({ kind: pageKind() }), count: () => list().length };
}
