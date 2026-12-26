// Phase Salvage · sliders that don't jump. Touching one changes nothing; it moves as far as your finger slides, from where it was.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Volume follows the ear: the same slide sounds like the same change, low or high. 1 is normal.
export const toGain = p => p * p, fromGain = g => Math.sqrt(Math.max(0, g));
const AREA = '.sy-sliders label,.fine';
export function setupGentle() {
  let on = null, tapped = null, tapAt = 0;
  const fire = (r, t) => r.dispatchEvent(new Event(t, { bubbles: true }));
  addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; const l = e.target.closest?.(AREA), r = l?.querySelector('input[type=range]'); if (!r || r.disabled || on) return; on = { id: e.pointerId, l, r, x: e.clientX, y: e.clientY, from: +r.value, went: false, wide: r.getBoundingClientRect().width || 200 }; }, true);
  addEventListener('pointermove', e => { if (!on || e.pointerId !== on.id) return; const dx = e.clientX - on.x, dy = e.clientY - on.y; if (!on.went) { if (Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(dy)) return; on.went = true; on.x = e.clientX; on.l.classList.add('sliding'); try { on.l.setPointerCapture(e.pointerId); } catch { /* let go already */ } return; }
    e.preventDefault(); const { r } = on, lo = +r.min, hi = +r.max, long = Math.max(on.wide, 230) * 1.15; r.value = clamp(on.from + dx / long * (hi - lo), lo, hi); fire(r, 'input'); }, { capture: true, passive: false });
  const end = e => { if (!on || e.pointerId !== on.id) return; const { r, l, went } = on; on = null; l.classList.remove('sliding'); if (went) { fire(r, 'change'); return; } if (e.type === 'pointercancel') return; const t = performance.now(); if (r.dataset.home != null && tapped === r && t - tapAt < 380) { r.value = r.dataset.home; fire(r, 'input'); fire(r, 'change'); tapped = null; } else { tapped = r; tapAt = t; } };
  addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
}
