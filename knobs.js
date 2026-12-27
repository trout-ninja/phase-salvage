// Phase Salvage · Knob tiles: volume and four more for one voice, in one thin row. Drag a tile left or right; it moves from where it is.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function setupKnobs({ tilesOf }) {
  const rows = new Set(); let drag = null, last = { t: 0 };
  function paint(b) { const p = clamp(b.tile.get(), 0, 1); b.style.setProperty('--p', (p * 100).toFixed(1) + '%'); const text = b.tile.text(p); if (b.out.textContent !== text) b.out.textContent = text; b.setAttribute('aria-valuenow', Math.round(p * 100)); b.setAttribute('aria-valuetext', text); }
  // who(): the voice this row is for. pick: what the name button does.
  function row({ who, name, pick, cls = '' }) {
    const box = el('div', 'kn-row ' + cls); let sig = '';
    box.refresh = () => {
      const v = who(), list = v == null ? [] : tilesOf(v), now = v + '|' + list.map(t => t.key) + '|' + (name?.(v) || ''); box.hidden = !list.length; if (now !== sig && drag?.box !== box) {
        sig = now; box.replaceChildren(); if (pick && list.length) { const b = el('button', 'kn-who', name(v)); b.type = 'button'; b.onclick = () => { pick(v); box.refresh(); }; b.setAttribute('aria-label', name(v) + '’s knobs. Tap for the next voice'); box.append(b); } box.dataset.v = v;
        for (const t of list) { const b = el('div', 'kn'); b.tile = t; b.box = box; b.out = el('span'); b.tabIndex = 0; b.setAttribute('role', 'slider'); b.setAttribute('aria-label', (name ? name(v) + ' ' : '') + t.name); b.setAttribute('aria-valuemin', 0); b.setAttribute('aria-valuemax', 100); b.append(el('small', '', t.name), b.out); box.append(b); }
      } for (const b of box.querySelectorAll('.kn')) if (drag?.b !== b) paint(b);
    }; rows.add(box); setTimeout(box.refresh, 0); return box;
  }
  addEventListener('pointerdown', e => { const b = e.target.closest?.('.kn'); if (!b || drag) return; const now = performance.now(); if (last.b === b && now - last.t < 320 && b.tile.home != null) { last = { t: 0 }; b.tile.start?.(); b.tile.set(b.tile.home); b.tile.done?.(); paint(b); return; } last = { b, t: now }; drag = { b, box: b.box, id: e.pointerId, x: e.clientX, y: e.clientY, from: b.tile.get(), on: false }; });
  // 170 px is the whole way. Up and down stays free for scrolling.
  addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x; if (!drag.on) { if (Math.abs(dx) < 5) return; if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) { drag = null; return; } drag.on = true; drag.x = e.clientX; last = { t: 0 }; drag.b.classList.add('turning'); drag.b.tile.start?.(); return; } drag.b.tile.set(clamp(drag.from + dx / 170, 0, 1)); paint(drag.b); });
  const end = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; d.b.classList.remove('turning'); if (d.on) d.b.tile.done?.(); }; addEventListener('pointerup', end); addEventListener('pointercancel', end);
  addEventListener('keydown', e => { const b = e.target.closest?.('.kn'), step = { ArrowRight: .05, ArrowUp: .05, ArrowLeft: -.05, ArrowDown: -.05 }[e.key]; if (!b || !step) return; e.preventDefault(); b.tile.start?.(); b.tile.set(clamp(b.tile.get() + step, 0, 1)); b.tile.done?.(); paint(b); });
  setInterval(() => { if (document.hidden) return; for (const r of rows) if (r.isConnected && (r.offsetParent || r.parentElement?.offsetParent)) r.refresh(); }, 400);
  return { row, busy: () => !!drag };
}
