// Phase Salvage · Key row: the key you are in, one tap to the next one, and whether you see every note or only the ones in key.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], SHORT = { minor: 'm', major: '', dorian: ' Dor', mixolydian: ' Mix', 'minor pentatonic': ' mPent', blues: ' Bl', chromatic: ' Chr' };
export const keyShort = k => NAMES[k.root] + (SHORT[k.scale] ?? ' ' + k.scale);
export function setupKeyRow({ api, recorder }) {
  const rows = new Set(), same = (a, b) => a.root === b.root && a.scale === b.scale, saved = () => { try { const l = JSON.parse(localStorage.getItem('phase:favorites')); if (Array.isArray(l)) return l; } catch { /* the two it starts with */ } return [{ root: 4, scale: 'minor' }, { root: 9, scale: 'minor' }]; };
  const btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
  let been = [];   // keys you picked that are neither the song's nor saved
  function chips() { const map = recorder.keyAreas(), most = map.length > 1 ? 3 : 4, out = [], add = k => { if (Number.isInteger(k?.root) && k.scale && out.length < most && !out.some(x => same(x, k))) out.push({ root: k.root, scale: k.scale }); }; if (map.length > 1) map.forEach(add); saved().forEach(add); been.forEach(add); return out; }
  // all(): every note or not. setAll: change it.
  function row({ all, setAll, cls = '' }) {
    const box = el('div', 'key-row ' + cls); let sig = '';
    box.refresh = () => {
      const now = api.getKey(), list = chips(), map = recorder.keyAreas(), auto = recorder.keyAuto(), s = JSON.stringify([now, list, map.length > 1, auto, all()]); if (s === sig) return; sig = s; box.replaceChildren();
      const pick = el('select', 'kr-pick'); pick.setAttribute('aria-label', 'Key'); for (const [label, scale] of [['Minor', 'minor'], ['Major', 'major']]) { const g = el('optgroup'); g.label = label; for (let r = 0; r < 12; r++) g.append(new Option(NAMES[r] + ' ' + scale, r + '|' + scale, false, same(now, { root: r, scale }))); pick.append(g); }
      if (!['minor', 'major'].includes(now.scale)) pick.prepend(new Option(NAMES[now.root] + ' ' + now.scale, now.root + '|' + now.scale, true, true)); pick.append(new Option('More scales, saved keys…', 'more')); pick.onchange = () => { if (pick.value === 'more') { sig = ''; box.refresh(); document.getElementById('keys').click(); return; } const [r, scale] = pick.value.split('|'); pick.blur(); api.key(+r, scale); }; box.append(pick);
      for (const k of list) { const b = btn(keyShort(k), null, 'kr-key' + (same(k, now) ? ' on' : '')); b.setAttribute('aria-pressed', String(same(k, now))); b.setAttribute('aria-label', 'Switch to ' + NAMES[k.root] + ' ' + k.scale); let hit = 0; b.onpointerdown = e => { if (e.button) return; hit = performance.now(); setTimeout(() => api.key(k.root, k.scale), 0); }; b.onclick = () => { if (performance.now() - hit > 900) api.key(k.root, k.scale); }; box.append(b); }
      if (map.length > 1) { const b = btn('Auto', () => { recorder.keyAuto(!recorder.keyAuto()); draw(); }, 'kr-auto' + (auto ? ' on' : '')); b.setAttribute('aria-pressed', String(auto)); b.setAttribute('aria-label', 'The key follows the song by itself'); box.append(b); }
      const seg = el('div', 'kr-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Which notes you see'); for (const [v, t] of [[false, 'In key'], [true, 'All']]) { const b = btn(t, () => { setAll(v); draw(); }, all() === v ? 'on' : ''); b.setAttribute('aria-pressed', String(all() === v)); seg.append(b); } box.append(seg);
    }; rows.add(box); setTimeout(box.refresh, 0); return box;
  }
  function draw() { for (const r of rows) r.refresh(); }
  addEventListener('phase-key', e => { const k = e.detail, map = recorder.keyAreas(); if (k && !(map.length > 1 && map.some(x => same(x, k))) && !saved().some(x => same(x, k)) && !been.some(x => same(x, k))) been = [{ root: k.root, scale: k.scale }, ...been].slice(0, 3); draw(); });
  setInterval(() => { if (!document.hidden) for (const r of rows) if (r.offsetParent) r.refresh(); }, 1000);
  return { row, draw };
}
