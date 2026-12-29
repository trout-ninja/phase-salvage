// Phase Salvage · Key row: the key you are in, one tap to the next one, and whether you see every note or only the ones in key.
import { GROUPS, SHORT } from './scales.js';
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const keyShort = k => NAMES[k.root] + (SHORT[k.scale] ?? ' ' + k.scale);
export function setupKeyRow({ api, recorder }) {
  const rows = new Set(), same = (a, b) => a.root === b.root && a.scale === b.scale, saved = () => { try { const l = JSON.parse(localStorage.getItem('phase:favorites')); if (Array.isArray(l)) return l; } catch { /* the two it starts with */ } return [{ root: 4, scale: 'minor' }, { root: 9, scale: 'minor' }]; };
  const btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
  let been = [];   // keys you picked that are neither the song's nor saved
  const OWN = 'phase:key-bar', own = () => { try { const l = JSON.parse(localStorage.getItem(OWN)); return Array.isArray(l) ? l.slice(0, 4) : null; } catch { return null; } };
  function chips() { const set = own(); if (set) return set.filter(k => Number.isInteger(k?.root) && k.scale); const map = recorder.keyAreas(), most = map.length > 1 ? 3 : 4, out = [], add = k => { if (Number.isInteger(k?.root) && k.scale && out.length < most && !out.some(x => same(x, k))) out.push({ root: k.root, scale: k.scale }); }; if (map.length > 1) map.forEach(add); saved().forEach(add); been.forEach(add); return out; }
  // all(): every note or not. setAll: change it.
  function row({ all, setAll, cls = '' }) {
    const box = el('div', 'key-row ' + cls); let sig = '';
    box.refresh = () => {
      const now = api.getKey(), list = chips(), map = recorder.keyAreas(), auto = recorder.keyAuto(), s = JSON.stringify([now, list, !!own(), map.length > 1, auto, all()]); if (s === sig) return; sig = s; box.replaceChildren();
      const pick = el('select', 'kr-pick'); pick.setAttribute('aria-label', 'Key'); const special = !['minor', 'major'].includes(now.scale);
      // Funk and jazz stay on the root you are on. Once you are in one, its own list moves it to another root.
      for (const [label, scales] of GROUPS.slice(1, 3)) { const g = el('optgroup'); g.label = label + ' in ' + NAMES[now.root]; for (const s of scales) g.append(new Option(NAMES[now.root] + ' ' + s, now.root + '|' + s, false, s === now.scale)); pick.append(g); }
      if (special) { const g = el('optgroup'); g.label = 'Move ' + now.scale + ' to'; for (let r = 0; r < 12; r++) if (r !== now.root) g.append(new Option(NAMES[r] + ' ' + now.scale, r + '|' + now.scale)); pick.append(g); }
      for (const [label, scale] of [['Minor', 'minor'], ['Major', 'major']]) { const g = el('optgroup'); g.label = label; for (let r = 0; r < 12; r++) g.append(new Option(NAMES[r] + ' ' + scale, r + '|' + scale, false, same(now, { root: r, scale }))); pick.append(g); }
      if (now.scale === 'chromatic') pick.prepend(new Option(NAMES[now.root] + ' ' + now.scale, now.root + '|' + now.scale, true, true)); pick.append(new Option('All scales, saved keys…', 'more')); pick.onchange = () => { if (pick.value === 'more') { sig = ''; box.refresh(); document.getElementById('keys').click(); return; } const [r, scale] = pick.value.split('|'); pick.blur(); api.key(+r, scale); }; box.append(pick);
      for (const k of list) { const mode = (SHORT[k.scale] || '').trim(), two = mode.length > 1, b = btn(two ? NAMES[k.root] : keyShort(k), null, 'kr-key' + (two ? ' two' : '') + (same(k, now) ? ' on' : '')); if (two) b.append(el('small', '', mode)); b.setAttribute('aria-pressed', String(same(k, now))); b.setAttribute('aria-label', 'Switch to ' + NAMES[k.root] + ' ' + k.scale); let hit = 0; b.onpointerdown = e => { if (e.button) return; hit = performance.now(); setTimeout(() => api.key(k.root, k.scale), 0); }; b.onclick = () => { if (performance.now() - hit > 900) api.key(k.root, k.scale); }; box.append(b); }
      { const b = btn(list.length ? '✎' : '＋ Keys', edit, 'kr-edit' + (list.length ? '' : ' wide')); b.setAttribute('aria-label', 'Choose the keys on this bar'); box.append(b); }
      if (map.length > 1) { const b = btn('Auto', () => { recorder.keyAuto(!recorder.keyAuto()); draw(); }, 'kr-auto' + (auto ? ' on' : '')); b.setAttribute('aria-pressed', String(auto)); b.setAttribute('aria-label', 'The key follows the song by itself'); box.append(b); }
      { const on = !all(), b = btn(on ? 'In key' : 'All notes', () => { setAll(on); draw(); }, 'kr-all' + (on ? ' on' : '')); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Only the notes in key are showing. Tap for all' : 'All notes are showing. Tap for the ones in key'); box.append(b); }
    }; rows.add(box); setTimeout(box.refresh, 0); return box;
  }
  // Four places for keys. Each can be any key, or empty.
  function edit() {
    const box = el('dialog', 'approve-dialog kr-box'), h = el('h2', 'free-title', 'Keys on the bar'), grid = el('div', 'kr-four'), line = el('div', 'px-line'), four = chips().slice(0, 4); h.tabIndex = -1; h.autofocus = true;
    const save = () => { try { localStorage.setItem(OWN, JSON.stringify(four.filter(Boolean))); } catch { /* full */ } draw(); };
    function show() { grid.replaceChildren(...[0, 1, 2, 3].map(i => { const r = el('div', 'kr-slot'), m = el('select'), k = four[i], x = btn('✕', () => { four[i] = null; save(); show(); }); m.setAttribute('aria-label', 'Key ' + (i + 1)); m.append(new Option('Empty', '')); for (const [label, scale] of [['Minor', 'minor'], ['Major', 'major']]) { const g = el('optgroup'); g.label = label; for (let n = 0; n < 12; n++) g.append(new Option(NAMES[n] + ' ' + scale, n + '|' + scale)); m.append(g); } if (k && !['minor', 'major'].includes(k.scale)) m.append(new Option(NAMES[k.root] + ' ' + k.scale, k.root + '|' + k.scale)); m.value = k ? k.root + '|' + k.scale : ''; m.onchange = () => { const [n, scale] = m.value.split('|'); four[i] = m.value ? { root: +n, scale } : null; save(); show(); }; x.disabled = !k; x.setAttribute('aria-label', 'Clear key ' + (i + 1)); r.append(m, x); return r; })); }
    show(); const now = btn('＋ The key I’m in', () => { const k = api.getKey(), i = [0, 1, 2, 3].find(n => !four[n]); if (i == null || four.some(x => x && same(x, k))) return; four[i] = { root: k.root, scale: k.scale }; save(); show(); }), wipe = btn('Clear all', () => { four.length = 0; save(); show(); }), done = btn('Done', () => box.close(), 'tape-yes'); line.append(now, wipe, done); box.append(h, grid, line); box.addEventListener('close', () => box.remove()); document.body.append(box); box.showModal();
  }
  function draw() { for (const r of rows) r.refresh(); }
  addEventListener('phase-key', e => { const k = e.detail, map = recorder.keyAreas(); if (k && !(map.length > 1 && map.some(x => same(x, k))) && !saved().some(x => same(x, k)) && !been.some(x => same(x, k))) been = [{ root: k.root, scale: k.scale }, ...been].slice(0, 3); draw(); });
  setInterval(() => { if (!document.hidden) for (const r of rows) if (r.offsetParent) r.refresh(); }, 1000);
  return { row, draw };
}
