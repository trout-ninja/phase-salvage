// Phase Salvage · ▶ Hear it. Loops a short phrase in your key through the synth, so you can move sliders and listen.
// Every pattern is [beat, note, length]. d(n) is the nth note of your key, counted on past the octave: d(0) root, d(4) fifth, d(7) octave.
const each = (list, step, len) => list.map((n, i) => n == null ? null : [i * step, n, len]).filter(Boolean), stack = (d, at, from, len) => [0, 2, 4].map(k => [at, d(from + k), len]);
export const PATTERNS = {
  line: { name: 'A line', group: 'Simple', beats: 4, notes: d => [[0, 0, .9], [1, d(4), .4], [1.5, 12, .4], [2, d(5), .4], [2.5, d(4), .4], [3, 0, .9]] },
  hold: { name: 'One long note', group: 'Simple', beats: 8, notes: () => [[0, 0, 7.8]] },
  pulse: { name: 'Same note', group: 'Simple', beats: 4, notes: () => each([0, 0, 0, 0, 0, 0, 0, 0], .5, .4) },
  stabs: { name: 'Short hits', group: 'Simple', beats: 4, notes: d => [[0, 0, .12], [1.5, 0, .12], [2, d(2), .12], [3.5, d(4), .12]] },
  run: { name: 'Up and down', group: 'Simple', beats: 4, notes: d => each([0, 2, 4, 7, 9, 7, 4, 2].map(d), .5, .42) },
  lows: { name: 'Slow and deep', group: 'Bass', beats: 8, notes: d => [[0, 0, 3.7], [4, d(3), 1.8], [6, d(4) - 12, 1.8]] },
  bounce: { name: 'Octave bounce', group: 'Bass', beats: 4, notes: () => each([0, 12, 0, 12, 0, 12, 0, 12], .5, .38) },
  walk: { name: 'Walking', group: 'Bass', beats: 8, notes: d => each([0, 2, 4, 5, 7, 5, 4, 1].map(d), 1, .88) },
  synco: { name: 'Off the beat', group: 'Bass', beats: 4, notes: d => [[0, 0, .6], [.75, 0, .3], [1.5, d(4), .4], [2.25, 0, .3], [2.75, d(6) - 12, .4], [3.5, d(2), .4]] },
  gallop: { name: 'Gallop', group: 'Bass', beats: 4, notes: d => [0, 1, 2, 3].flatMap(b => { const n = b === 3 ? d(2) : 0; return [[b, n, .38], [b + .5, n, .2], [b + .75, n, .2]]; }) },
  tune: { name: 'Slow tune', group: 'Melody', beats: 8, notes: d => [[0, d(11), 1.4], [1.5, d(10), .45], [2, d(9), 1.8], [4, d(8), .9], [5, d(9), .9], [6, d(7), 1.8]] },
  answer: { name: 'Low, then high', group: 'Melody', beats: 8, notes: d => [[0, 0, .9], [1, d(2), .45], [1.5, d(4), 1.2], [4, d(11), .45], [4.5, d(10), .45], [5, d(9), .9], [6, d(7), 1.4]] },
  slides: { name: 'Slides', group: 'Melody', beats: 8, notes: d => [[0, 0, 2.1], [2, d(4), 2.1], [4, 12, 2.1], [6, d(2), 1.8]] },
  arp8: { name: 'Arpeggio', group: 'Arpeggio', beats: 8, notes: d => each([0, 2, 4, 7, 9, 7, 4, 2, 3, 5, 7, 10, 12, 10, 7, 5].map(n => d(n + 7)), .5, .4) },
  arp16: { name: 'Fast arpeggio', group: 'Arpeggio', beats: 4, notes: d => each([0, 2, 4, 7, 9, 7, 4, 2, 0, 2, 4, 7, 11, 9, 7, 4].map(n => d(n + 7)), .25, .2) },
  stairs: { name: 'Rolling threes', group: 'Arpeggio', beats: 4, notes: d => each([0, 2, 4, 2, 4, 7, 4, 7, 9, 7, 4, 2].map(n => d(n + 7)), 1 / 3, .28) },
  chords: { name: 'Two chords', group: 'Chords', beats: 4, notes: d => [...stack(d, 0, 7, 1.8), ...stack(d, 2, 5, 1.8)] },
  pads: { name: 'Slow chords', group: 'Chords', beats: 16, notes: d => [...stack(d, 0, 7, 3.9), ...stack(d, 4, 5, 3.9), ...stack(d, 8, 3, 3.9), ...stack(d, 12, 4, 3.9)] },
  skank: { name: 'Chords off the beat', group: 'Chords', beats: 4, notes: d => [.5, 1.5, 2.5, 3.5].flatMap((b, i) => stack(d, b, i < 2 ? 7 : 5, .2)) },
  song: { name: 'Your song, bass', group: 'Your song', song: 'bass' },
  songUp: { name: 'Your song, arpeggio', group: 'Your song', song: 'arp' },
  songHold: { name: 'Your song, chords', group: 'Your song', song: 'chords' }
};
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
export function setupHear({ api, extras, recorder }) {
  let on = false, kind = 'line', once = false, given = false, timer = 0, next = 0, serial = 0, sent = [], token = 0, eng = null; try { kind = PATTERNS[localStorage.getItem('phase:hear')] ? localStorage.getItem('phase:hear') : 'line'; } catch { /* private mode */ }
  // The chords it hears in your song, a bar each. Without a song it falls back to a plain line.
  let songCache = { at: -1e9, list: [] };
  function songChords() { if (performance.now() - songCache.at > 4000) { let list = []; try { list = recorder.trackInfo().demo ? [] : api.songChords?.() || []; } catch { /* no song yet */ } songCache = { at: performance.now(), list: list.map(c => { const m = /^([A-G])([#♯b♭]?)(m?)/.exec(c); return m && { root: (NOTE[m[1]] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? 11 : 0)) % 12, third: m[3] ? 3 : 4 }; }).filter(Boolean).slice(0, 8) }; } return songCache.list; }
  function pattern(short = false) {
    let p = PATTERNS[kind]; const steps = api.harmonySteps?.() || api.scaleSteps(), d = n => steps[((n % steps.length) + steps.length) % steps.length] + 12 * Math.floor(n / steps.length);
    if (p.song) {
      const list = songChords(), key = api.getKey().root; if (!list.length) p = PATTERNS.line; else { const use = short ? list.slice(0, 2) : list, out = []; use.forEach((c, i) => { let up = (c.root - key + 12) % 12; if (up > 7 && 36 + key + up - 12 >= 31) up -= 12; const b = i * 4, tones = [0, c.third, 7, 12];
        if (p.song === 'bass') out.push([b, up, 1.4], [b + 1.5, up, .4], [b + 2, up + 7, .9], [b + 3, up, .9]); else if (p.song === 'arp') [0, 1, 2, 3, 2, 1, 2, 3].forEach((t, k) => out.push([b + k / 2, up + 12 + tones[t], .4])); else for (const t of [0, c.third, 7]) out.push([b, up + 12 + t, 3.9]); }); return { beats: use.length * 4, notes: out }; }
    }
    const notes = p.notes(d); return short && p.beats > 8 ? { beats: 8, notes: notes.filter(n => n[0] < 8) } : { beats: p.beats, notes };
  }
  const tell = () => dispatchEvent(new Event('phase-hear'));
  function tick() {
    const c = api.ctx(), beat = 60 / extras.tempoNow(); if (recorder.trackInfo().recording || document.hidden) { stop(); return; } if (next < c.currentTime - .5) next = c.currentTime + .05; if (once && given && !sent.some(x => !x.off)) { stop(); return; } sent = sent.filter(x => x.end > c.currentTime - .1);
    while (next < c.currentTime + .22 && !(once && given)) { given = true; const { notes: list, beats: long } = pattern(once), at = next, root = 36 + api.getKey().root; for (const [b, up, len] of list) sent.push({ id: 'hear' + ++serial, at: at + b * beat, end: at + (b + len) * beat, m: root + up }); next += long * beat; }
    // Handed over just before they are due, so stopping is instant.
    for (const x of sent) { if (!x.on && x.at < c.currentTime + .12) { x.on = true; eng.on(x.id, x.m, {}, Math.max(x.at, c.currentTime)); } if (x.on && !x.off && x.end < c.currentTime + .12) { x.off = true; eng.off(x.id, Math.max(x.end, c.currentTime)); } }
  }
  function stop() { token++; if (!on) return; on = false; once = false; clearInterval(timer); const t = api.ctx().currentTime; for (const x of sent) if (x.on && !x.off) eng.off(x.id, Math.max(t, x.at) + .005); sent = []; tell(); }
  async function start(single = false) { if (on) stop(); const my = ++token; eng = await api.audio(); if (my !== token) return; if (recorder.trackInfo().recording) { api.status('Stop recording first.'); return; } on = true; once = single === true; given = false; next = api.ctx().currentTime + .06; sent = []; clearInterval(timer); timer = setInterval(tick, 40); tick(); tell(); }
  // Once through, for ideas and palette sounds. A loop you started yourself just carries on.
  const play = () => { if (on && !once) return; void start(true).catch(e => api.status(e.message)); }, hush = () => { if (once) stop(); }, secs = () => Math.max(4.6, pattern(true).beats * 60 / extras.tempoNow() + .7), looping = () => on && !once;
  const toggle = () => looping() ? stop() : start().catch(e => api.status(e.message));
  // A button that knows whether it is playing.
  function button(cls = '') { const b = el('button', 'hear-it ' + cls); b.type = 'button'; b.onclick = () => void toggle(); const show = () => { if (b.isConnected || !b.was) { b.textContent = looping() ? '■ Stop' : '▶ Hear it'; b.setAttribute('aria-pressed', String(looping())); b.classList.toggle('on', looping()); } b.was = true; }; addEventListener('phase-hear', function f() { if (b.was2 && !b.isConnected) { removeEventListener('phase-hear', f); return; } b.was2 = b.isConnected; show(); }); show(); return b; }
  function choose(k) { kind = k; try { localStorage.setItem('phase:hear', kind); } catch { /* full */ } dispatchEvent(new Event('phase-pattern')); if (PATTERNS[k].song && !songChords().length) api.status('No song chords to follow yet, so it plays a plain line.'); if (looping()) void start().catch(e => api.status(e.message)); else play(); }
  // The same list wherever it stands. A pick plays right away.
  function menu(cls = '') {
    const w = el('label', 'dressed hear-pick ' + cls), t = el('b'), s = el('select', 'hear-kind'); s.setAttribute('aria-label', 'What it plays'); const groups = {}; for (const [k, p] of Object.entries(PATTERNS)) { if (!groups[p.group]) { groups[p.group] = el('optgroup'); groups[p.group].label = p.group; } groups[p.group].append(new Option(p.name, k)); }
    s.append(...Object.values(groups)); const show = () => { s.value = kind; t.textContent = PATTERNS[kind].name; }; s.onchange = () => choose(s.value); addEventListener('phase-pattern', function f() { if (w.was && !w.isConnected) { removeEventListener('phase-pattern', f); return; } w.was = w.isConnected; show(); }); show(); w.append(el('small', '', 'Plays'), t, s); return w;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }); addEventListener('phase-tab', e => { if (!['synth', 'lab'].includes(e.detail) || once) stop(); });
  function help() {
    const d = el('dialog', 'approve-dialog hear-help'), h = el('h2', 'free-title', 'How a synth sound works'), ol = el('ol'), done = el('button', 'tape-yes', 'Got it'); h.tabIndex = -1; h.autofocus = true; done.type = 'button'; done.onclick = () => { d.close(); d.remove(); }; d.addEventListener('cancel', () => setTimeout(() => d.remove(), 0));
    for (const [b, t] of [['Pick a voice', 'from the menu. They run from deepest to highest. ▲ has teeth, ○ is light, ∿ keeps its own time.'], ['Tap ▶ Hear it', 'and it loops in your key. The menu beside it picks what it plays: a bass line, a tune, chords, an arpeggio, or your song’s own chords.'], ['Move one slider at a time', 'and listen for what changed. ↶ takes back the last move.'], ['Voice A and voice B', 'are two sounds stacked on the same key. Nearly every preset is only A. Turn on B if you want a second sound on top, then balance the two with their levels.'], ['🧹 Clear', 'puts the voice back, starts from nothing, or tosses it.'], ['💾 Save', 'keeps it as your own. The ready-made one stays as it was.']]) { const li = el('li'); li.append(el('b', '', b), ' ' + t); ol.append(li); }
    d.append(h, ol, done); document.body.append(d); d.showModal();
  }
  return { stop, start, toggle, button, menu, help, playing: looping, play, hush, secs };
}
