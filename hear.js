// Phase Salvage · ▶ Hear it. Loops a short phrase in your key through the synth, so you can move sliders and listen.
export const PHRASES = { line: 'A line', hold: 'One long note', chords: 'Chords', run: 'Up and down' };
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
export function setupHear({ api, extras, recorder }) {
  let on = false, kind = 'line', timer = 0, next = 0, serial = 0, sent = [], token = 0, eng = null; try { kind = PHRASES[localStorage.getItem('phase:hear')] ? localStorage.getItem('phase:hear') : 'line'; } catch { /* private mode */ }
  // [beat, half steps up, length in beats], over four beats.
  function notes() { const s = api.scaleSteps(), third = s.find(x => x === 3 || x === 4) ?? 3, fifth = s.includes(7) ? 7 : s[Math.min(4, s.length - 1)], sixth = s.at(-1); return kind === 'hold' ? [[0, 0, 7.8]] : kind === 'chords' ? [[0, 12, 1.8], [0, 12 + third, 1.8], [0, 12 + fifth, 1.8], [2, 12 + sixth - 12, 1.8], [2, 12 + third - (third > 3 ? 2 : 1), 1.8], [2, 12 + fifth - 2, 1.8]] : kind === 'run' ? [0, third, fifth, 12, 12 + third, 12, fifth, third].map((n, i) => [i / 2, n, .42]) : [[0, 0, .9], [1, fifth, .4], [1.5, 12, .4], [2, sixth, .4], [2.5, fifth, .4], [3, 0, .9]]; }
  const tell = () => dispatchEvent(new Event('phase-hear'));
  function tick() {
    const c = api.ctx(), beat = 60 / extras.tempoNow(); if (recorder.trackInfo().recording || document.hidden) { stop(); return; } if (next < c.currentTime - .5) next = c.currentTime + .05; sent = sent.filter(x => x.end > c.currentTime - .1);
    while (next < c.currentTime + .22) { const list = notes(), long = kind === 'hold' ? 8 : 4, at = next, root = 36 + api.getKey().root; for (const [b, up, len] of list) sent.push({ id: 'hear' + ++serial, at: at + b * beat, end: at + (b + len) * beat, m: root + up }); next += long * beat; }
    // Handed over just before they are due, so stopping is instant.
    for (const x of sent) { if (!x.on && x.at < c.currentTime + .12) { x.on = true; eng.on(x.id, x.m, {}, Math.max(x.at, c.currentTime)); } if (x.on && !x.off && x.end < c.currentTime + .12) { x.off = true; eng.off(x.id, Math.max(x.end, c.currentTime)); } }
  }
  function stop() { token++; if (!on) return; on = false; clearInterval(timer); const t = api.ctx().currentTime; for (const x of sent) if (x.on && !x.off) eng.off(x.id, Math.max(t, x.at) + .005); sent = []; tell(); }
  async function start() { const my = ++token; eng = await api.audio(); if (my !== token) return; if (recorder.trackInfo().recording) { api.status('Stop recording first.'); return; } on = true; next = api.ctx().currentTime + .06; sent = []; clearInterval(timer); timer = setInterval(tick, 40); tick(); tell(); }
  const toggle = () => on ? stop() : start().catch(e => api.status(e.message));
  // A button that knows whether it is playing.
  function button(cls = '') { const b = el('button', 'hear-it ' + cls); b.type = 'button'; b.onclick = () => void toggle(); const show = () => { if (b.isConnected || !b.was) { b.textContent = on ? '■ Stop' : '▶ Hear it'; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); } b.was = true; }; addEventListener('phase-hear', function f() { if (b.was2 && !b.isConnected) { removeEventListener('phase-hear', f); return; } b.was2 = b.isConnected; show(); }); show(); return b; }
  function menu() { const s = el('select', 'hear-kind'); s.setAttribute('aria-label', 'What it plays'); for (const [k, t] of Object.entries(PHRASES)) s.add(new Option('Plays: ' + t.toLowerCase(), k, false, k === kind)); s.onchange = () => { kind = s.value; try { localStorage.setItem('phase:hear', kind); } catch { /* full */ } if (on) { stop(); void start(); } }; return s; }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }); addEventListener('phase-tab', e => { if (!['synth', 'lab'].includes(e.detail)) stop(); });
  function help() {
    const d = el('dialog', 'approve-dialog hear-help'), h = el('h2', 'free-title', 'How a synth sound works'), ol = el('ol'), done = el('button', 'tape-yes', 'Got it'); h.tabIndex = -1; h.autofocus = true; done.type = 'button'; done.onclick = () => { d.close(); d.remove(); }; d.addEventListener('cancel', () => setTimeout(() => d.remove(), 0));
    for (const [b, t] of [['Pick a voice', 'from the menu. They run from deepest to highest. ▲ has teeth, ○ is light, ∿ keeps its own time.'], ['Tap ▶ Hear it', 'and it loops in your key. Leave it going.'], ['Move one slider at a time', 'and listen for what changed. ↶ takes back the last move.'], ['Voice A and voice B', 'are two sounds stacked on the same key. Nearly every preset is only A. Turn on B if you want a second sound on top, then balance the two with their levels.'], ['🧹 Clear', 'puts the voice back, starts from nothing, or tosses it.'], ['💾 Save', 'keeps it as your own. The ready-made one stays as it was.']]) { const li = el('li'); li.append(el('b', '', b), ' ' + t); ol.append(li); }
    d.append(h, ol, done); document.body.append(d); d.showModal();
  }
  return { stop, start, toggle, button, menu, help, playing: () => on };
}
