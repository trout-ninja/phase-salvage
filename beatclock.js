// Phase Salvage · the tempo clock: your tempo, with a light for every beat of the bar. Tap it for everything about speed.
export function setupBeatClock({ open, tempo, at }) {
  const all = new Set(); let last = '';
  function paint(c, p, text) { if (c.text !== text) { c.text = text; c.bpm.textContent = '♩ ' + text; c.b.setAttribute('aria-label', 'Tempo ' + text + '. Open speed and bars'); } const n = Math.min(12, p.of); if (c.lights.childElementCount !== n) c.lights.replaceChildren(...Array.from({ length: n }, () => document.createElement('i'))); if (c.beat !== p.beat || c.n !== n) { c.beat = p.beat; c.n = n; [...c.lights.children].forEach((x, i) => x.classList.toggle('on', i === p.beat)); c.b.classList.toggle('running', p.beat >= 0); } }
  function tick() { if (document.hidden || !all.size) return; const p = at(), text = String(+tempo().toFixed(1)); for (const c of [...all]) { if (c.seen && !c.b.isConnected) { all.delete(c); continue; } c.seen ||= c.b.isConnected; if (c.b.offsetParent) paint(c, p, text); } }
  setInterval(tick, 33);
  return (cls = '') => { const b = document.createElement('button'), bpm = document.createElement('b'), lights = document.createElement('span'); b.type = 'button'; b.className = 'beat-clock ' + cls; b.onclick = open; lights.className = 'bc-lights'; lights.setAttribute('aria-hidden', 'true'); b.append(bpm, lights); const c = { b, bpm, lights, text: '', beat: -2, n: 0 }; all.add(c); paint(c, at(), String(+tempo().toFixed(1))); return b; };
}
