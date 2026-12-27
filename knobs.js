// Phase Salvage · The bar: everything you can change on one voice, in one row you swipe sideways. Tap a tile and it opens up; drag it to change it.
// The same bar stands on Play and on Live, on the same voice, with the tiles in the order you put them in.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
const kindOf = v => typeof v === 'number' ? 'drone' : v === 'synth' ? 'synth' : 'arp', KINDS = { drone: 'the drones', arp: 'the arps', synth: 'the synth' };
export const FIRST = {
  drone: ['intensity', 'beat', 'pattern', 'level', 'cutoff', 'space', 'echo', 'sub', 'grit', 'swell', 'release', 'follow', 'twist'],
  arp: ['power', 'heat', 'beat', 'pattern', 'match', 'level', 'both', 'gate', 'bright', 'echo', 'verb', 'voice', 'preset', 'swing', 'chord', 'fade'],
  synth: ['heat', 'beat', 'pattern', 'vol', 'cutoff', 'dirt', 'delay', 'reverb', 'chorus', 'thick', 'wobble', 'attack', 'release', 'voice']
};
export function setupKnobs({ tilesOf }) {
  const rows = new Set(), state = { order: {}, open: {}, ...read('phase:bar', {}) }, keep = () => write('phase:bar', state); let drag = null, last = { t: 0 }, voice = null;
  const listOf = (v, all) => { const own = state.order[kindOf(v)], by = new Map(all.map(t => [t.key, t])); return (Array.isArray(own) && own.length ? own : [...FIRST[kindOf(v)], ...all.map(t => t.key).filter(k => !FIRST[kindOf(v)].includes(k))]).map(k => by.get(k)).filter(Boolean); };
  function paint(b) { const t = b.tile; if (t.menu) { const x = t.text(); if (b.out.textContent !== x) b.out.textContent = x; return; } const p = clamp(t.get(), 0, 1); b.style.setProperty('--p', (p * 100).toFixed(1) + '%'); const text = t.text(p); if (b.out.textContent !== text) b.out.textContent = text; b.setAttribute('aria-valuenow', Math.round(p * 100)); b.setAttribute('aria-valuetext', text); }
  const busyIn = box => drag?.box === box || box.contains(document.activeElement) && document.activeElement.tagName === 'SELECT';
  // voices(): which voices this page has now. name(v): what to call one.
  function row({ voices, name, cls = '', hidden }) {
    const box = el('div', 'kn-row ' + cls), who = el('button', 'kn-who'), strip = el('div', 'kn-strip'), gear = el('button', 'kn-gear', '☰'); let sig = ''; who.type = gear.type = 'button'; box.append(who, strip, gear);
    const mine = () => { const l = voices(); return l.includes(voice) ? voice : l[0]; }; box.voice = mine;
    who.onclick = () => { const l = voices(); voice = l[(l.indexOf(mine()) + 1) % l.length]; for (const r of rows) r.refresh(); }; gear.setAttribute('aria-label', 'Choose and sort what is on this bar'); gear.onclick = () => arrange(mine());
    box.refresh = () => {
      const v = hidden?.() ? null : mine(); box.hidden = v == null; if (v == null) return; const all = tilesOf(v), list = listOf(v, all), kind = kindOf(v), open = list.some(t => t.key === state.open[kind] && !t.menu) ? state.open[kind] : list.find(t => !t.menu)?.key;
      const now = v + '|' + open + '|' + name(v) + '|' + list.map(t => t.key + (t.menu ? t.sig?.() ?? t.text() : '')).join();
      if (now !== sig && !busyIn(box)) {
        const at = box.dataset.v === String(v) ? strip.scrollLeft : 0; sig = now; box.dataset.v = v; for (const c of [...box.classList]) if (/^v-/.test(c)) box.classList.remove(c); box.classList.add('v-' + (v === 'arp2' ? 'arp' : v)); who.textContent = name(v); who.setAttribute('aria-label', name(v) + ' is on the bar. Tap for the next voice');
        strip.replaceChildren(...list.map(t => {
          const b = el(t.menu ? 'label' : 'div', 'kn' + (t.menu ? ' kn-menu' : t.key === open ? ' open' : '')); b.tile = t; b.box = box; b.out = el('span'); b.dataset.k = t.key; b.append(el('small', '', t.name), b.out);
          if (t.menu) { const m = t.menu(); m.className = 'kn-pick'; m.setAttribute('aria-label', name(v) + ' ' + t.name); const did = m.onchange; m.onchange = e => { did?.call(m, e); m.blur(); setTimeout(() => { sig = ''; box.refresh(); }, 0); }; b.append(m); }
          else { b.tabIndex = 0; b.setAttribute('role', 'slider'); b.setAttribute('aria-label', name(v) + ' ' + t.name); b.setAttribute('aria-valuemin', 0); b.setAttribute('aria-valuemax', 100); }
          return b; })); strip.scrollLeft = at;
      } for (const b of strip.children) if (drag?.b !== b) { b.tile = list.find(t => t.key === b.dataset.k) || b.tile; paint(b); }
    }; rows.add(box); setTimeout(box.refresh, 0); return box;
  }
  // Opens a tile, so it is wide enough to drag. The others only scroll.
  function open(b) { const strip = b.parentElement, box = b.box, k = b.dataset.k; state.open[kindOf(box.voice())] = k; keep(); for (const x of rows) x.refresh(); const t = [...strip.children].find(x => x.dataset.k === k); if (!t) return; const s = strip.getBoundingClientRect(), r = t.getBoundingClientRect(); if (r.left < s.left + 30) strip.scrollLeft -= s.left + 30 - r.left; else if (r.right > s.right - 30) strip.scrollLeft += r.right - s.right + 30; }
  addEventListener('click', e => { const b = e.target.closest?.('.kn:not(.kn-menu):not(.open)'); if (b?.box) open(b); });
  addEventListener('pointerdown', e => { const b = e.target.closest?.('.kn.open'); if (!b?.box || drag) return; const now = performance.now(); if (last.b === b && now - last.t < 320 && b.tile.home != null) { last = { t: 0 }; b.tile.start?.(); b.tile.set(b.tile.home); b.tile.done?.(); paint(b); return; } last = { b, t: now }; drag = { b, box: b.box, id: e.pointerId, x: e.clientX, y: e.clientY, from: b.tile.get(), on: false }; });
  // 170 px is the whole way. Up and down stays free for scrolling.
  addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x; if (!drag.on) { if (Math.abs(dx) < 5) return; if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) { drag = null; return; } drag.on = true; drag.x = e.clientX; last = { t: 0 }; drag.b.classList.add('turning'); drag.b.tile.start?.(); return; } drag.b.tile.set(clamp(drag.from + dx / 170, 0, 1)); paint(drag.b); });
  const end = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; d.b.classList.remove('turning'); if (d.on) d.b.tile.done?.(); }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
  addEventListener('keydown', e => { const b = e.target.closest?.('.kn'), step = { ArrowRight: .05, ArrowUp: .05, ArrowLeft: -.05, ArrowDown: -.05 }[e.key]; if (!b?.box || b.tile.menu) return; if (e.key === 'Enter') { open(b); return; } if (!step) return; e.preventDefault(); b.tile.start?.(); b.tile.set(clamp(b.tile.get() + step, 0, 1)); b.tile.done?.(); paint(b); });
  // What is on the bar, and in which order.
  function arrange(v) {
    const kind = kindOf(v), all = tilesOf(v), box = el('dialog', 'approve-dialog kn-sort'), list = el('div', 'kn-list'), foot = el('div', 'px-line'), h = el('h2', 'free-title', 'The bar for ' + KINDS[kind]), title = k => all.find(t => t.key === k)?.name; h.tabIndex = -1; h.autofocus = true; let on = listOf(v, all).map(t => t.key);
    const b = (t, f, a, c = '') => { const x = el('button', c, t); x.type = 'button'; x.onclick = f; if (a) x.setAttribute('aria-label', a); return x; }, set = l => { on = l; state.order[kind] = l; keep(); draw(); for (const r of rows) r.refresh(); };
    const swap = (i, j) => { const l = [...on]; [l[i], l[j]] = [l[j], l[i]]; set(l); };
    function draw() {
      const top = list.scrollTop, line = (k, i) => { const r = el('div', 'kn-line' + (i < 0 ? ' out' : '')); if (i < 0) { r.append(el('span', '', title(k)), b('＋ Add', () => set([...on, k]), 'Add ' + title(k))); return r; }
        const up = b('▲', () => swap(i, i - 1), 'Move ' + title(k) + ' earlier'), dn = b('▼', () => swap(i, i + 1), 'Move ' + title(k) + ' later'), first = b('⤒', () => set([k, ...on.filter(x => x !== k)]), 'Move ' + title(k) + ' to the front'), x = b('✕', () => set(on.filter(q => q !== k)), 'Take ' + title(k) + ' off the bar'); up.disabled = first.disabled = !i; dn.disabled = i === on.length - 1; x.disabled = on.length < 2; r.append(el('span', '', (i + 1) + ' · ' + title(k)), first, up, dn, x); return r; };
      const rest = all.map(t => t.key).filter(k => !on.includes(k)); list.replaceChildren(...on.map(line), ...(rest.length ? [el('h3', '', 'Not on the bar'), ...rest.map(k => line(k, -1))] : [])); list.scrollTop = top;
    }
    draw(); foot.append(b('↺ Back to normal', () => { delete state.order[kind]; on = listOf(v, all).map(t => t.key); keep(); draw(); for (const r of rows) r.refresh(); }), b('Done', () => box.close(), '', 'tape-yes')); box.append(h, list, foot); box.addEventListener('close', () => box.remove()); document.body.append(box); box.showModal();
  }
  setInterval(() => { if (document.hidden) return; for (const r of rows) if (r.isConnected && (r.offsetParent || r.parentElement?.offsetParent)) r.refresh(); }, 400);
  return { row, busy: () => !!drag, about: v => { if (v === voice) return; voice = v; for (const r of rows) r.refresh(); }, voice: () => voice };
}
