import { GIFT_PATTERNS, GIFT_ARPS } from './gifts.js';
// Phase Salvage · arp patterns you draw yourself, the ready-made ones, and whole arp themes.
// A pattern is n steps. Each step says which chord notes play (r: 0 is the lowest), an octave shift (o), an accent (a) and whether it holds into the next step (t).
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const ROWS = 5, MAX_STEPS = 64;
const step = (r = [], x = {}) => ({ r, o: 0, a: 0, t: 0, ...x });
// '1' is the lowest note, '.' a rest, '(13)' two notes together. After a note: '^' octave up, 'v' octave down, '!' accent, '-' hold.
function read(text) {
  const s = [], m = text.replace(/\s/g, '').match(/(\([1-5]+\)|[1-5.])[\^v!-]*/g) || [];
  for (const x of m) { const r = [...x.replace(/[^1-5]/g, '')].map(c => +c - 1); s.push(step(r, { o: x.includes('^') ? 1 : x.includes('v') ? -1 : 0, a: +x.includes('!'), t: +x.includes('-') })); } return s;
}
export const READY = [
  ['clockwork', 'Clockwork', '1!3 1^3 2!3 1^3'],   ['alberti', 'Broken chord', '1!323 1!323'], ['gallop', 'Gallop', '1!.11 3!.11 1!.11 4!.33'], ['bounce', 'Octave bounce', '1!1^11^ 3!3^33^'], ['tresillo', 'Tresillo', '1!..3 ..4. 1!..3 ..4.'],
  ['stabs', 'Stab and run', '(123)!-. 1234 (123)!. 4321 ....'], ['holes', 'Holes in it', '1!.34 .3.1 4!.31 ..34'], ['climb', 'Climb and drop', '1!234 1^2^3^4^! 4321 1v...'], ['five', 'Five against', '1!3241'],
  ['falls', 'Falls', '5!.43 2.1. 4!.32 1...'], ['strut', 'Off-beat strut', '.1!.1 ..3. .1!.4 .3.1^'], ['crawl', 'Crawl', '1!-... ..1. ...3 1v!...'], ['roll', 'Three over four', '1!35 2!43'], ['skank', 'Skank', '.(123)!.(123)'], ['heart', 'Heartbeat', '1!.1. .... ....'], ['toy', 'Tumble', '1!43 2!54 3!5 1^4']
].map(([id, name, t]) => { const s = read(t).slice(0, MAX_STEPS); return { id: 'r:' + id, name, n: s.length, s }; });
for (const p of GIFT_PATTERNS) READY.push(p);
export function cleanPattern(p) {
  if (!p || !Array.isArray(p.s) || typeof p.name !== 'string') return null; const n = clamp(Math.round(p.n) || 8, 1, MAX_STEPS);
  return { id: String(p.id), name: p.name.slice(0, 24), n, s: Array.from({ length: MAX_STEPS }, (_, i) => { const x = p.s[i] || {}; return step([...new Set((Array.isArray(x.r) ? x.r : []).filter(v => Number.isInteger(v) && v >= 0 && v < ROWS))].sort((a, b) => a - b), { o: clamp(Math.round(x.o) || 0, -1, 2), a: +!!x.a, t: +!!x.t }); }) };
}
export const newPattern = (name = 'My pattern') => cleanPattern({ id: 'm:' + Math.random().toString(36).slice(2, 9), name, n: 8, s: read('1!234 3.2.') });
// The simple directions, written out as steps, so they can be drawn on too.
const PLAIN = { up: '1234', down: '4321', updown: '123432', pedal: '121314' };
export const plainPattern = id => { if (!PLAIN[id]) return null; const s = read(PLAIN[id]); return cleanPattern({ id, name: { up: 'Up', down: 'Down', updown: 'Up-down', pedal: 'Root between' }[id], n: s.length, s }); };
export const copyPattern = (p, name) => cleanPattern({ ...JSON.parse(JSON.stringify(p)), id: newPattern().id, name });
// The notes of one step. More rows than held notes carry on an octave higher.
export function playStep(p, notes, i) {
  const s = p.s[((i % p.n) + p.n) % p.n], L = notes.length; if (!s || !L) return [];
  return s.r.map(r => ({ n: notes[r % L] + 12 * Math.floor(r / L) + 12 * s.o, tie: !!s.t, accent: !!s.a }));
}

// Whole arps to start from: a voice, a pattern, a feel and a shape.
export const ARP_THEMES = {
  // v0.27
  'Chainsaw gallop': { about: 'Teeth, galloping. One key is enough.', voice: 'f:Chainsaw', div: 0.25, pattern: 'r:gallop', oct: 1, gate: 0.5, chord: 'power' },
  'Monk procession': { about: 'Low voices walking through the chord.', voice: 'f:Low Monks', div: 1, pattern: 'updown', oct: 1, gate: 0.95, chord: 'triad', fade: 2.5, shape: { verb: .35 } },
  'Sitar rain': { about: 'Quick random sitar strings.', voice: 'f:Real Sitar', div: 0.16666666666666666, pattern: 'random', oct: 2, gate: 0.8, chord: 'sus4', shape: { verb: .25, echo: .2 } },
  'Glass stairs': { about: 'Up and up, two octaves of ice.', voice: 'f:Ice Field', div: 0.25, pattern: 'up', oct: 2, gate: 0.6, chord: 'ninth', fade: 2.5, shape: { echo: .35 } },
  'Growl and answer': { about: 'A talking growl with holes in it.', voice: 'f:Talking Growl', div: 0.25, pattern: 'r:holes', oct: 1, gate: 0.7, chord: 'seventh' },
  'Banjo roll': { about: 'Three over four, picked fast.', voice: 'f:Banjo', div: 0.25, pattern: 'r:roll', oct: 1, gate: 0.8, chord: 'triad' },
  'Choir stabs': { about: 'Whole chords, then a run.', voice: 'f:Stutter Choir', div: 0.25, pattern: 'r:stabs', oct: 1, gate: 0.6, chord: 'triad', shape: { verb: .3 } },
  'Rubber crawl': { about: 'Slow, low and up to something.', voice: 'f:Rubber Bass', div: 0.25, pattern: 'r:crawl', oct: 1, gate: 0.75, chord: 'seventh' },
  'Glass rain': { about: 'Bells that climb and fall in an echo.', voice: 'f:Glass Bell', pattern: 'updown', div: .25, oct: 2, gate: .5, chord: 'seventh', fade: 3, shape: { echo: .4, verb: .35 } },
  'Acid crawl': { about: 'A squelchy little line that never sits still.', voice: 'f:Acid Slide', pattern: 'r:holes', div: .25, oct: 1, gate: .45, chord: 'triad', fade: .6, shape: { res: .25, echo: .15 } },
  'Moroder motor': { about: 'Straight octave eighths. Pure drive.', voice: 'f:Moroder · Offbeat Echo', pattern: 'r:bounce', div: .25, oct: 1, gate: .4, chord: 'power', fade: .5 },
  'Folk fingers': { about: 'A nylon broken chord, close to fingerpicking.', voice: 'f:Harp', pattern: 'r:alberti', div: .5, oct: 1, gate: .9, chord: 'triad', fade: 1.5, swing: .12, shape: { verb: .2 } },
  'Haunted mallets': { about: 'Copper mallets with missing steps, in a big room.', voice: 'f:Copper Mallet', pattern: 'r:tresillo', div: .25, oct: 1, gate: .7, chord: 'ninth', fade: 4, shape: { verb: .5 } },
  'Chip runner': { about: 'Tiny, bright and fast.', voice: 'f:Game Hero', pattern: 'up', div: .125, oct: 2, gate: .5, chord: 'triad', fade: 0 },
  'Slow orbit': { about: 'Soft pad notes that overlap into a cloud.', voice: 'f:Orbit Pad', pattern: 'pedal', div: 1, oct: 2, gate: 1, chord: 'ninth', fade: 5, shape: { verb: .4 } },
  'Reese stabs': { about: 'Heavy stabs with a run between them.', voice: 'f:Reese Bass', pattern: 'r:stabs', div: .25, oct: 1, gate: .5, chord: 'triad', fade: .4, shape: { bright: -.1 } },
  'Koto falls': { about: 'Plucked strings tumbling down, with gaps to breathe.', voice: 'f:Koto Snap', pattern: 'r:falls', div: .25, oct: 1, gate: .9, chord: 'sus2', fade: 2.5, shape: { echo: .3, verb: .25 } },
  'Clav strut': { about: 'Choppy and funky, always a little off the beat.', voice: 'f:Clav Funk', pattern: 'r:strut', div: .25, oct: 1, gate: .4, chord: 'seventh', fade: .3, swing: .18 },
  'Church bells': { about: 'Slow bells ringing over each other in a big room.', voice: 'f:Glass Bell', pattern: 'pedal', div: 1, oct: 2, gate: 1, chord: 'triad', fade: 6, shape: { bright: -.1, release: .8, verb: .6 } },
  '808 crawl': { about: 'A few long booms and a lot of space.', voice: 'f:808 Boom', pattern: 'r:crawl', div: .25, oct: 1, gate: 1, chord: 'power', fade: .8 },
  'Choir steps': { about: 'Voices climbing one chord note at a time.', voice: 'f:Choir Ahs', pattern: 'updown', div: 1, oct: 1, gate: 1, chord: 'seventh', fade: 4, shape: { bright: .1 } },
  'Kalimba loop': { about: 'Three against four on a thumb piano. It never lands where you expect.', voice: 'f:Thumb Piano', pattern: 'r:roll', div: .25, oct: 1, gate: .8, chord: 'ninth', fade: 2, barLock: false, shape: { verb: .2 } },
  'Rave ladder': { about: 'Fast stabs climbing two octaves.', voice: 'f:Rave Stab', pattern: 'up', div: .25, oct: 2, gate: .5, chord: 'triad', fade: .8, shape: { echo: .2 } },
  'Wobble walk': { about: 'Slow bass notes, each with its own wobble.', voice: 'f:Wobble Bass', pattern: 'updown', div: 1, oct: 1, gate: .95, chord: 'power', fade: .4 },
  'Dub skank': { about: 'Off-beat melodica chords falling into an echo.', voice: 'f:Melodica', pattern: 'r:skank', div: .5, oct: 1, gate: .35, chord: 'triad', fade: 2, shape: { echo: .3 } },
  'Tin toy': { about: 'A quick, slightly out-of-tune toy piano.', voice: 'f:Tin Piano', pattern: 'r:toy', div: .25, oct: 1, gate: .6, chord: 'ninth', fade: 1 },
  'Rain gutter': { about: 'Harp notes at random. It never repeats itself.', voice: 'f:Harp', pattern: 'random', div: 1 / 3, oct: 2, gate: .8, chord: 'sus2', fade: 3, shape: { echo: .45, verb: .4 } },
  'Heartbeat': { about: 'Two low thumps, then room.', voice: 'f:Deep Kick', pattern: 'r:heart', div: .25, oct: 1, gate: .8, chord: 'power', fade: .3 },
  'Your own synth': { about: 'Plain arp in whatever voice your keys are set to.', voice: 'synth', pattern: 'up', div: .25, oct: 1, gate: .55, chord: 'triad', fade: 1.5 }
};

// The grid. p changes in place; changed() is called after every edit.
export function patternGrid(p, changed) {
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
  const box = el('div', 'ap'), grid = el('div', 'ap-grid'), cells = [], narrow = matchMedia('(max-width:700px)'); let paint = null, from = 0;
  const halves = el('div', 'px-tabs ap-halves');
  const names = ['Lowest', '2nd', '3rd', '4th', '5th'], octs = { '-1': '−8', 0: '·', 1: '+8', 2: '+16' };
  const line = (label, make, cls = '') => { grid.append(el('span', 'ap-name', label)); for (let i = from; i < to(); i++) { const b = make(i); b.type = 'button'; b.dataset.step = i; b.className = ('ap-cell ' + cls + (i % 4 === 0 ? ' beat' : '')).trim(); grid.append(b); } };
  // On a phone held upright, long patterns show eight steps at a time.
  const split = () => narrow.matches && p.n > 8, to = () => split() ? Math.min(p.n, from + 8) : p.n;
  function draw() {
    if (!split() || from >= p.n) from = 0; halves.replaceChildren(); halves.hidden = !split();
    if (split()) for (let f = 0; f < p.n; f += 8) { const b = el('button', f === from ? 'on' : '', 'Steps ' + (f + 1) + '–' + Math.min(p.n, f + 8)); b.type = 'button'; b.setAttribute('aria-pressed', String(f === from)); b.onclick = () => { from = f; draw(); }; halves.append(b); }
    grid.replaceChildren(); cells.length = 0; grid.style.setProperty('--ap-n', to() - from);
    for (let r = ROWS - 1; r >= 0; r--) line(names[r], i => { const b = el('button'); b.dataset.row = r; cells.push(b); return b; });
    line('Accent', i => { const b = el('button'); b.dataset.what = 'a'; return b; }, 'small'); line('Hold', i => { const b = el('button'); b.dataset.what = 't'; return b; }, 'small'); line('Octave', i => { const b = el('button'); b.dataset.what = 'o'; return b; }, 'small'); show();
  }
  function show() {
    for (const b of grid.querySelectorAll('button')) { const i = +b.dataset.step, s = p.s[i], row = b.dataset.row, w = b.dataset.what, on = row != null ? s.r.includes(+row) : !!s[w];
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); if (w) b.textContent = w === 'o' ? octs[s.o] : w === 'a' ? (s.a ? '!' : '·') : (s.t ? '—' : '·');
      b.setAttribute('aria-label', 'Step ' + (i + 1) + ', ' + (row != null ? names[row] + ' note' : w === 'a' ? 'accent' : w === 't' ? 'hold into the next step' : 'octave ' + octs[s.o])); }
  }
  const setCell = (b, on) => { const s = p.s[+b.dataset.step], r = +b.dataset.row; if (s.r.includes(r) === on) return; s.r = on ? [...s.r, r].sort((x, y) => x - y) : s.r.filter(x => x !== r); show(); changed(); };
  // Drag across the grid to paint or erase.
  grid.onpointerdown = e => { const b = e.target.closest('button[data-row]'); if (!b) return; e.preventDefault(); paint = !p.s[+b.dataset.step].r.includes(+b.dataset.row); try { grid.setPointerCapture(e.pointerId); } catch { /* the touch has ended */ } setCell(b, paint); };
  grid.onpointermove = e => { if (paint == null) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.ap-grid button[data-row]'); if (b && grid.contains(b)) setCell(b, paint); };
  grid.onpointerup = grid.onpointercancel = grid.onlostpointercapture = () => { paint = null; };
  grid.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.row != null) { if (e.detail === 0 && !e.pointerType) setCell(b, !p.s[+b.dataset.step].r.includes(+b.dataset.row)); return; } const s = p.s[+b.dataset.step], w = b.dataset.what; s[w] = w === 'o' ? (s.o >= 2 ? -1 : s.o + 1) : +!s[w]; show(); changed(); };
  const tools = el('div', 'px-line ap-tools'), tool = (t, title, f) => { const b = el('button', '', t); b.type = 'button'; b.title = title; b.onclick = () => { f(); draw(); changed(); }; tools.append(b); }, used = () => p.s.slice(0, p.n), put = list => list.forEach((s, i) => { p.s[i] = s; });
  const len = el('select'); len.setAttribute('aria-label', 'Steps in the pattern'); for (let i = 2; i <= MAX_STEPS; i++) len.add(new Option(i + ' steps', i, false, i === p.n)); len.onchange = () => { p.n = +len.value; draw(); changed(); }; tools.append(len);
  tool('🎲 Surprise me', 'A new random pattern', () => { let last = 0; put(used().map((_, i) => { if (Math.random() < (i % 4 ? .24 : .04)) return step(); last = clamp(last + Math.floor(Math.random() * 5) - 2, 0, ROWS - 1); return step(Math.random() < .1 ? [...new Set([0, last])] : [last], { a: +(i % 4 === 0 || Math.random() < .12), o: Math.random() < .1 ? 1 : 0, t: +(Math.random() < .08) }); })); });
  tool('⇆ Backwards', 'Play it in reverse', () => put(used().reverse())); tool('⇅ Upside down', 'Swap high and low', () => put(used().map(s => ({ ...s, r: s.r.map(r => ROWS - 1 - r).sort((a, b) => a - b) }))));
  tool('← Shift', 'Start one step later', () => { const u = used(); put([...u.slice(1), u[0]]); }); tool('×2', 'Double the length and repeat it', () => { if (p.n * 2 > MAX_STEPS) return; const u = used(); u.forEach((s, i) => { p.s[p.n + i] = JSON.parse(JSON.stringify(s)); }); p.n *= 2; len.value = p.n; }); tool('Clear', 'Empty every step', () => put(used().map(() => step())));
  narrow.addEventListener('change', draw); draw(); box.append(halves, grid, tools);
  // Light the step that is sounding.
  box.light = i => { const at = ((i % p.n) + p.n) % p.n; for (const b of grid.querySelectorAll('button')) b.classList.toggle('now', i >= 0 && +b.dataset.step === at); };
  return box;
}

Object.assign(ARP_THEMES, GIFT_ARPS);
