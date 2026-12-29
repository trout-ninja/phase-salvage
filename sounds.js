// Phase Salvage · 📁 Sounds. Go through every synth, drone and arp: hear one, star it, or toss one of your own.
import { presets, voiceFamilies, voiceFamily, isRetired, onShelf, voiceTags, MARKS, awayShelf } from './engine.js';
import { savedVoices, replaceVoices, copyName } from './voice-storage.js';
import { picksOf, setPicks, refName } from './picks.js';
import { stamp, whenText } from './dates.js';
import { askSwitch } from './switch.js';
import { byTime, safe, setLock, useOf, recents, dropRecents, sameSound, remember, canGo } from './tidy.js';
import { works } from './vault.js';
import { searchBox, matches } from './find.js';
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const LIKE = { teeth: 'Teeth', light: 'Light', pulse: 'Pulsing' };
const TRASH = 'phase:trash', KEEP = 400, clampTo = (v, n) => Math.min(n - 1, Math.max(0, v));

export function setupSounds({ api, extras }) {
  const box = el('dialog', 'sounds'); box.setAttribute('aria-label', 'Sounds'); document.body.append(box); let songB = null, tag = '', kind = 'synth', view = 'all', playing = '', timer = 0, undo = null; const wide = new Set();
  const KINDS = { synth: 'Synth', drone: 'Drones', arp: 'Arps' }, NOUN = { synth: 'synth sound', drone: 'drone', arp: 'arp' }, VIEWS = { all: 'All', mine: 'Yours', picks: '⭐', kept: '🛟 Recover' };
  const mine = { synth: { get: () => savedVoices('preset'), put: v => replaceVoices(v) }, drone: { get: () => read('phase:drone-presets', []), put: v => write('phase:drone-presets', v) }, arp: { get: () => read('phase:arp-presets', []), put: v => write('phase:arp-presets', v) } };
  const factory = k => k === 'synth' ? [...voiceFamilies, awayShelf].map(f => [f === awayShelf ? 'Put away · another voice does the same job' : f, onShelf(f).map(v => ({ ref: 'f:' + v.name, name: v.name, tags: voiceTags(v.name), about: voiceTags(v.name).map(t => MARKS[t] + ' ' + LIKE[t].toLowerCase()).join(' · ') }))]).filter(([, l]) => l.length) : k === 'drone' ? extras.readyDrones() : [['Ready-made arps', extras.readyArps()]];
  const aboutOwn = (k, v) => { const u = useOf(k, 's:' + v.name), why = safe(k, v.name); return (u.at ? 'played ' + whenText(u.at) : 'saved ' + stamp(v)) + (why && why !== 'locked' ? ' · safe: ' + why : ''); };
  const own = k => mine[k].get().map(v => ({ ref: 's:' + v.name, name: v.name, own: true, about: aboutOwn(k, v), when: v.when || 0 })).sort((a, b) => b.when - a.when);
  function groups() {
    const all = [['Yours', own(kind)], ...factory(kind)], flat = all.flatMap(g => g[1]), picks = picksOf(kind).map(r => flat.find(x => x.ref === r)).filter(Boolean); if (view === 'picks') return [['Your favorites, in your order', picks.map(x => ({ ...x, pick: true }))]]; if (view === 'mine') { const at = new Map(own(kind).map(x => [x.name, x])); return byTime(kind).map(([t, l]) => [t, l.map(v => at.get(v.name))]); }
    if (kind === 'synth' && tag) return factory(kind).filter(([t]) => !t.startsWith('Put away')).map(([t, l]) => [t, l.filter(x => x.tags.includes(tag))]).filter(g => g[1].length);
    const once = new Set(picks.map(x => x.ref)); return [['⭐ Favorites', picks], ...all.map(([t, l]) => [t, l.filter(x => !once.has(x.ref))])].filter(g => g[1].length);
  }
  // The order you go through them in: each sound once.
  const order = () => [...new Map(groups().flatMap(g => g[1]).map(x => [x.ref, x])).values()];
  function stop() { clearTimeout(timer); extras.hearStop(); playing = ''; }
  // Tapping a sound puts it on, and you hear it at once.
  async function play(ref) { const again = playing === ref; stop(); if (again) { draw(); return; } tryIt(refName(ref)); wear(ref); playing = ref; draw(); if (kind === 'drone' && extras.slotLive()) { playing = '…' + ref; draw(); return; } try { const s = await extras.hear(kind, ref); if (playing === ref) timer = setTimeout(() => { if (playing === ref) { playing = '…' + ref; draw(); } }, s * 1000); } catch (e) { playing = ''; api.status(e.message); draw(); } }
  const at = () => playing.replace('…', '');
  function next(from = at()) { const list = order(), i = list.findIndex(x => x.ref === from), to = list[i + 1]; if (!to) { stop(); api.status('That’s all of them.'); draw(); return; } void play(to.ref); }
  function star(ref) { const list = picksOf(kind), on = list.includes(ref); setPicks(kind, on ? list.filter(r => r !== ref) : [...list, ref]); draw(); }
  async function toss(ref) {
    const name = refName(ref), list = mine[kind].get(), item = list.find(v => v.name === name); if (!item) return; if (works()) await remember(kind, item, true); const after = order(), i = after.findIndex(x => x.ref === ref), to = after[i + 1], was = picksOf(kind), trash = read(TRASH, []);
    if (!write(TRASH, [{ kind, item, when: Date.now() }, ...trash].slice(0, KEEP)) && !canGo([[kind, item]])) { api.status('This phone has no room for the trash, so nothing was tossed.'); return; } mine[kind].put(list.filter(v => v !== item)); setPicks(kind, was.filter(r => r !== ref));
    undo = { text: 'Tossed “' + name + '”.', back() { mine[kind].put(list); setPicks(kind, was); write(TRASH, trash); } }; changed(); if (at() === ref) { stop(); if (to) { void play(to.ref); return; } } draw();
  }
  function restore(i) { const trash = read(TRASH, []), t = trash[i]; if (!t) return; const list = mine[t.kind].get(), name = copyName(t.item.name, list.map(v => v.name)); if (mine[t.kind].put([{ ...t.item, name }, ...list]) === false) { api.status('This phone has no room to bring it back.'); return; } write(TRASH, trash.filter((_, j) => j !== i)); changed(); draw(); api.status('“' + name + '” is back.'); }
  const changed = () => { dispatchEvent(new Event('phase-library')); extras.soundsChanged(); };
  const wear = ref => { extras.useSoundRef(kind, ref); };
  const goPlay = () => { used = true; box.close(); };
  // What you had when you opened the folder. Close it without choosing and it asks which one stays.
  let had = null, tried = null, used = false;
  const tryIt = name => { tried = { kind, name }; };
  function leave() { const x = tried, was = had; tried = had = null; if (!x || used || !was) return; const from = was.names[x.kind]; if (from === x.name) return; void askSwitch({ what: 'Keep the new one?', from: from || 'what you had', to: x.name, yes: '✓ Use “' + x.name + '”', no: '↶ Put mine back' }).then(ok => { if (ok) api.status('“' + x.name + '” is on.'); else { was.back(); api.status((from ? '“' + from + '”' : 'What you had') + ' is back.'); } }); }
  function keepOne(item) { const list = mine[kind].get(), name = copyName(String(item.name || 'My sound').slice(0, 40), [...list.map(v => v.name), ...presets.map(v => v.name)]); if (mine[kind].put([{ ...item, name, ...(kind === 'synth' ? { voiceOrigin: 'saved' } : {}), when: Date.now() }, ...list]) === false) { api.status('This phone has no room to save it.'); return; } changed(); api.status('Saved “' + name + '”.'); draw(); }
  function move(ref, d) { const list = picksOf(kind), i = list.indexOf(ref), j = i + d; if (i < 0 || j < 0 || j >= list.length) return; list.splice(j, 0, ...list.splice(i, 1)); setPicks(kind, list); draw(); }
  // Drag a pick by its handle.
  function grab(handle, li, ref) {
    // The rows only slide while you drag. The order changes when you let go, so the finger never loses its grip.
    handle.onpointerdown = e => { e.preventDefault(); try { handle.setPointerCapture(e.pointerId); } catch { /* the touch has ended */ } const rows = [...li.parentNode.children], from = rows.indexOf(li), size = li.getBoundingClientRect().height + 4, list = box.querySelector('.sd-list'), y0 = e.clientY + list.scrollTop; let to = from; li.classList.add('drag');
      handle.onpointermove = m => { const v = list.getBoundingClientRect(); if (m.clientY < v.top + 40) list.scrollTop -= 9; else if (m.clientY > v.bottom - 40) list.scrollTop += 9; const dy = m.clientY + list.scrollTop - y0; to = clampTo(from + Math.round(dy / size), rows.length); li.style.transform = 'translateY(' + dy + 'px)'; rows.forEach((r, k) => { if (r !== li) r.style.transform = k > from && k <= to ? 'translateY(' + -size + 'px)' : k < from && k >= to ? 'translateY(' + size + 'px)' : ''; }); };
      handle.onpointerup = handle.onpointercancel = () => { handle.onpointermove = handle.onpointerup = handle.onpointercancel = null; const refs = rows.map(x => x.dataset.ref); refs.splice(to, 0, ...refs.splice(from, 1)); setPicks(kind, refs); draw(); }; };
    handle.onkeydown = e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); move(ref, e.key === 'ArrowUp' ? -1 : 1); } };
  }
  function row(x) {
    const li = el('li', at() === x.ref ? 'on' : ''), on = playing === x.ref, name = el('button', 'sd-name'); name.type = 'button'; li.dataset.ref = x.ref; name.onclick = () => void play(x.ref); name.append(el('i', '', on ? '■' : '▶'), el('b', '', x.name)); if (x.about) name.append(el('small', '', x.about)); name.setAttribute('aria-label', (on ? 'Stop ' : 'Hear ') + x.name);
    if (x.pick) { const h = el('button', 'sd-grip', '≡'); h.type = 'button'; h.setAttribute('aria-label', 'Move ' + x.name + '. Drag, or use the arrow keys'); grab(h, li, x.ref); li.append(h); }
    const s = btn(picksOf(kind).includes(x.ref) ? '★' : '☆', () => star(x.ref), 'sd-star'); s.setAttribute('aria-label', (picksOf(kind).includes(x.ref) ? 'Take out of your picks: ' : 'Add to your picks: ') + x.name); s.setAttribute('aria-pressed', String(picksOf(kind).includes(x.ref))); li.append(name, s);
    if (x.own) { const on = !!safe(kind, x.name), l = btn(on ? '🔒' : '🔓', () => { setLock(kind, x.name, !on); if (on && safe(kind, x.name)) api.status('“' + x.name + '” is ' + (safe(kind, x.name) === 'favorite' ? 'a favorite' : 'in use') + ', so it stays safe.'); draw(); }, 'sd-lock' + (on ? ' on' : '')); l.setAttribute('aria-pressed', String(on)); l.setAttribute('aria-label', (on ? 'Unlock ' : 'Lock ') + x.name); li.append(l); }
    if (x.own) { const d = btn('✕', () => toss(x.ref), 'sd-x'); d.setAttribute('aria-label', 'Toss ' + x.name); li.append(d); } return li;
  }
  // One search for the whole folder. It looks at names, and says when another tab or 🛟 has more.
  const search = searchBox('Search your sounds', () => { sift(); box.querySelector('.sd-list').scrollTop = 0; }), more = el('p', 'sd-more');
  const names = k => [own(k), ...factory(k).map(g => g[1])].flat().map(x => x.name), hidden = k => [...recents(k).filter(x => !mine[k].get().some(v => sameSound(v, x.item))).map(x => x.item.name || ''), ...read(TRASH, []).filter(t => t.kind === k).map(t => t.item.name)];
  function sift() {
    const q = search.input.value.trim(), list = box.querySelector('.sd-list'); if (!list) return; let any = false;
    for (const ul of list.querySelectorAll('ul')) { let n = 0; for (const li of ul.children) { const hit = !q || matches(li.dataset.find || li.textContent, q); li.hidden = !hit; if (hit) n++; } ul.hidden = !n; any ||= !!n; const h = ul.previousElementSibling; if (h?.tagName === 'H3') h.hidden = !n; }
    more.replaceChildren(); more.hidden = !q; if (!q) return; const go = (t, f) => { const b = btn(t, () => { stop(); f(); draw(); }); more.append(b); }; if (!any) more.append(el('span', '', 'Nothing here is called that.'));
    if (view !== 'all' && names(kind).some(n => matches(n, q))) go('Look in All', () => { view = 'all'; tag = ''; }); for (const k of Object.keys(KINDS)) if (k !== kind) { const n = names(k).filter(x => matches(x, q)).length; if (n) go(KINDS[k] + ' · ' + n, () => { kind = k; view = 'all'; tag = ''; }); }
    for (const k of Object.keys(KINDS)) if (k !== kind || view !== 'kept') { const n = new Set(hidden(k).filter(x => matches(x, q))).size; if (n) go('🛟 ' + KINDS[k] + ' · ' + n, () => { kind = k; view = 'kept'; }); }
  }
  function draw() {
    const top = box.querySelector('.sd-list')?.scrollTop || 0, head = el('div', 'sd-head'), tabs = el('div', 'sd-tabs'), views = el('div', 'sd-tabs small'), list = el('div', 'sd-list'); head.append(el('h2', '', '📁 ' + (kind === 'arp' ? 'Arp ' + extras.arpTarget() : kind === 'drone' ? 'Drones' : 'Synth')), ...(api.songButton ? [songB ||= api.songButton()] : []), btn('🧹', () => { box.close(); api.cleanOut?.(); }, 'sd-clean'), btn('Done', () => box.close())); head.querySelector('.sd-clean').setAttribute('aria-label', 'Clean out'); const paste = kind === 'synth' ? btn('📋 Paste', () => { stop(); void api.pasteSound(() => box.close()); }, 'sd-paste') : null;
    for (const [k, t] of Object.entries(KINDS)) { const b = btn(t, () => { stop(); kind = k; undo = null; draw(); box.querySelector('.sd-list').scrollTop = 0; }, k === kind ? 'on' : ''); b.setAttribute('aria-pressed', String(k === kind)); tabs.append(b); }
    const trash = read(TRASH, []); for (const [k, t] of Object.entries(VIEWS)) { const b = btn(t, () => { stop(); view = k; draw(); box.querySelector('.sd-list').scrollTop = 0; }, k === view ? 'on' : ''); b.setAttribute('aria-pressed', String(k === view)); if (k === 'picks') b.setAttribute('aria-label', 'Favorites'); views.append(b); }
    if (view === 'kept') {
      // Every version you made, one line for each name. Open it to go back to an earlier one.
      const saved = mine[kind].get(), isIn = x => saved.some(v => sameSound(v, x)), row2 = (name, about, item) => { const li = el('li'), b = el('button', 'sd-name'), done = isIn(item); li.dataset.find = name; b.type = 'button'; b.append(el('i', '', '▶'), el('b', '', name), el('small', '', about)); b.setAttribute('aria-label', 'Put on ' + name + ', ' + about); b.onclick = () => { stop(); tryIt(name); extras.wearItem(kind, item); for (const x of list.querySelectorAll('li')) x.classList.toggle('on', x === li); api.status('“' + name + '” is back on.'); if (kind === 'synth') void api.playPhrase?.(); }; const k = btn(done ? '✓' : '💾', () => keepOne(item), 'sd-star'); k.disabled = done; k.setAttribute('aria-label', done ? name + ' is saved' : 'Save ' + name); li.append(b, k); return li; };
      const part = (t, rows) => { if (!rows.length) return; const ul = el('ul'); ul.append(...rows); list.append(el('h3', '', t), ul); }, by = new Map(); for (const x of recents(kind)) { const n = x.item.name || 'No name'; if (!by.has(n)) by.set(n, []); by.get(n).push(x); }
      const rows = []; for (const [n, l] of by) { const key = kind + n, open = wide.has(key), first = row2(n, whenText(l[0].when), l[0].item); if (l.length > 1) { const b = btn(open ? '▴' : '▾ ' + (l.length - 1), () => { open ? wide.delete(key) : wide.add(key); draw(); }, 'sd-star sd-old'); b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-label', (l.length - 1) + ' earlier versions of ' + n); first.append(b); } rows.push(first); if (open) for (const x of l.slice(1)) { const r = row2(n, whenText(x.when) + (x.saved ? ' · you had this saved' : ''), x.item); r.classList.add('sd-was'); rows.push(r); } }
      const tossed = trash.map((t, i) => [t, i]).filter(([t]) => t.kind === kind).map(([t, i]) => { const li = el('li'), n = el('div', 'sd-name'); li.dataset.find = t.item.name; n.append(el('b', '', t.item.name), el('small', '', 'tossed ' + whenText(t.when))); li.append(n, btn('Bring back', () => restore(i))); return li; }), takes = kind === 'synth' ? api.takeSounds?.() || [] : [];
      list.append(el('p', 'sd-none', 'Every version you make is kept here by itself. Tap one to put it on, 💾 to save it, ▾ for earlier ones.')); part('Tossed', tossed); part('Your versions', rows); part('Inside your takes', takes.map(x => row2(x.patch.name || 'No name', x.take + (x.when ? ' · ' + whenText(x.when) : ''), { ...x.patch, voiceOrigin: 'saved' })));
      if (rows.length || takes.length) list.append(btn('✓ Use the one that’s on', goPlay, 'primary')); else if (!tossed.length) list.append(el('p', 'sd-none', 'Nothing here yet.'));
      if (tossed.length) list.append(btn('Empty the trash', () => { const l = trash.filter(t => t.kind === kind); if (!confirm('Delete ' + l.length + ' tossed ' + NOUN[kind] + (l.length > 1 ? 's' : '') + ' for good? This can’t be undone.')) return; dropRecents(kind, x => l.some(t => t.item.name === x.item.name && sameSound(t.item, x.item))); write(TRASH, trash.filter(t => t.kind !== kind)); undo = null; draw(); }, 'danger'));
      if (rows.length) list.append(btn('Clear these versions', () => { if (!confirm('Clear every ' + NOUN[kind] + ' version kept here for good? Your saved ones stay. This can’t be undone.')) return; dropRecents(kind); api.status('Cleared.'); draw(); }, 'danger'));
    } else {
      const gs = groups(); for (const [t, items] of gs) if (items.length) { const ul = el('ul'); ul.append(...items.map(row)); list.append(el('h3', '', t), ul); }
      if (!gs.some(g => g[1].length)) list.append(el('p', 'sd-none', view === 'picks' ? 'No favorites yet. Tap ☆ beside any sound and it goes to the top of the menus.' : 'Nothing saved here yet. Tap 💾 in Build to keep a sound of your own.'));
      if (view === 'picks' && gs[0][1].length > 1) list.append(el('p', 'sd-none', 'Drag ≡ to put them in order. ◂ and ▸ beside Voice on Play go through them.'));
    }
    const like = el('div', 'sd-tabs small sd-like'); if (kind === 'synth' && view === 'all') for (const [k, t] of [['', 'Every kind'], ...Object.entries(LIKE)]) { const b = btn(k ? MARKS[k] + ' ' + t : t, () => { tag = k; draw(); box.querySelector('.sd-list').scrollTop = 0; }, k === tag ? 'on' : ''); b.setAttribute('aria-pressed', String(k === tag)); like.append(b); }
    const line = el('div', 'sd-find'); line.append(search.box, ...(paste ? [paste] : [])); const parts = [head, line, tabs, views, more, ...(like.childElementCount ? [like] : []), list], now = order().find(x => x.ref === at());
    if (undo) { const u = el('div', 'sd-undo'); u.append(el('span', '', undo.text), btn('↶ Undo', () => { undo.back(); undo = null; changed(); draw(); })); parts.push(u); }
    if (now && view !== 'kept') { const bar = el('div', 'sd-bar'), a = el('div', 'sd-act'); a.append(...(now.own ? [btn('✕ Toss', () => toss(now.ref), 'sd-x')] : []), btn(picksOf(kind).includes(now.ref) ? '★ Picked' : '☆ Pick', () => star(now.ref)), btn('✓ Use it', goPlay, 'tape-yes'), btn(now.own ? '✓ Keep ▸' : 'Next ▸', () => next())); bar.append(el('b', '', now.name), a); parts.push(bar); }
    box.replaceChildren(...parts); sift(); const l = box.querySelector('.sd-list'); l.scrollTop = top; const row1 = l.querySelector('li.on'); if (row1 && playing && playing[0] !== '…') { const r = row1.getBoundingClientRect(), v = l.getBoundingClientRect(); if (r.top < v.top || r.bottom > v.bottom) row1.scrollIntoView({ block: 'center' }); }
  }
  box.addEventListener('close', () => { stop(); extras.browseDone(); songB = null; leave(); }); box.addEventListener('click', e => { if (e.target === box) box.close(); });
  return { toss(ref) { kind = 'synth'; view = 'all'; toss(ref); undo = null; }, open(k = 'synth', v = 'all') { tag = ''; search.clear(); kind = KINDS[k] ? k : 'synth'; view = v === 'trash' ? 'kept' : VIEWS[v] ? v : 'all'; undo = null; if (!box.open) { had = extras.deskNow(); tried = null; used = false; } draw(); if (!box.open) box.showModal(); box.querySelector('.sd-list').scrollTop = 0; } };
}
