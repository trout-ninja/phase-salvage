// Phase Salvage · Mix: the volume and octave of everything on Play, in one tray.
import { fromGain as back, toGain as gain } from './gentle.js';
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
export function setupMix({ api, extras, recorder, range }) {
  const tray = el('section', 'mix-tray'), open = el('button', '', '🎚 Mix'); tray.hidden = true; tray.setAttribute('aria-label', 'Volume and octaves'); open.type = 'button'; open.id = 'mix-open'; document.body.append(tray);
  const b = (t, f, a) => { const x = el('button', '', t); x.type = 'button'; x.onclick = f; x.setAttribute('aria-label', a); return x; };
  function row(name, get, set, top, oct, flat) {
    const toGain = flat ? x => x : gain, fromGain = flat ? x => x : back;
    const r = el('div', 'mx-row'), n = el('b', '', name), l = el('label', 'fine'), s = el('input'), out = el('output'), say = () => { out.textContent = Math.round(+s.value) + '%'; }; s.type = 'range'; s.min = 0; s.max = Math.round(100 * fromGain(top)); s.step = .5; s.value = 100 * fromGain(get()); s.dataset.home = 100 * fromGain(flat || 1); s.setAttribute('aria-label', name + ' volume'); s.oninput = () => { set(toGain(+s.value / 100)); say(); }; say(); l.append(s, out);
    const o = el('span', 'mix-oct'); if (oct) { const at = oct.at(), step = d => () => { oct.move(d); draw(); }; const down = b('−8', step(-1), name + ' down an octave'), up = b('+8', step(1), name + ' up an octave'), now = b(at > 0 ? '+' + at : at < 0 ? '−' + -at : '0', () => { if (at) oct.move(-at); draw(); }, name + ' octave ' + at + '. Tap for normal'); if (oct.raised?.()) now.textContent += '↑'; now.className = 'mix-now' + (at ? ' moved' : ''); down.disabled = !oct.can(-1); up.disabled = !oct.can(1); o.append(down, now, up); } r.append(n, o, l); return r;
  }
  function draw() {
    if (tray.hidden) return; const top = el('div', 'mix-top'), rows = el('div', 'mx-rows'); top.append(el('h2', '', 'Mix'), el('small', '', 'Slide to change · double-tap for normal'), b('✕', () => toggle(false), 'Close the mix'));
    rows.append(row('Song', () => recorder.songVolume(), v => recorder.setSongVolume(v), 1), row('Synth', () => api.bassVolume(), v => api.setBassVolume(v), 1.5, range), ...extras.mixRows().map(x => row(x.name, x.get, x.set, x.top || 1.5, x.oct, x.flat))); const low = el('label', 'mix-low'), pick = el('select'), now = String(extras.lowGuard()); for (const [v, t] of [['auto', api.onSpeaker?.() ? 'Automatic · C2 on 📱' : 'Automatic · E1 on 🎧'], ['28', 'E1'], ['36', 'C2'], ['40', 'E2'], ['48', 'C3'], ['55', 'G3'], ['off', 'As low as you can hear']]) pick.add(new Option(t, v, false, v === now)); pick.onchange = () => { extras.lowGuard(pick.value); draw(); }; const ears = el('div', 'mix-ears'), spk = api.onSpeaker?.(); for (const [on, t] of [[false, '🎧 Headphones · full bass'], [true, '📱 Phone speaker']]) { const x = b(t, () => { api.setSpeaker?.(on); draw(); }, t); x.classList.toggle('on', spk === on); x.setAttribute('aria-pressed', String(spk === on)); ears.append(x); } low.append(el('span', '', 'Lowest note for arp and drones. Anything lower plays an octave up.'), pick); tray.replaceChildren(top, ears, rows, low);
  }
  function toggle(on = tray.hidden) { tray.hidden = !on; open.classList.toggle('on', on); open.setAttribute('aria-expanded', String(on)); document.body.classList.toggle('mixing', on); draw(); }
  open.onclick = () => toggle(); open.setAttribute('aria-expanded', 'false'); addEventListener('phase-tab', () => toggle(false));
  return { button: open, draw, toggle };
}
