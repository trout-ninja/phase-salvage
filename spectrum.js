// The live spectrum that stays in view while you shape a drone. It reads each drone before its echo and
// reverb, so two drones never blur into one line. Pictures only: nothing here touches the sound.
const LOW = 30, HIGH = 9000, RANGE = 58, el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
export const COLORS = ['#7fd8ff', '#c9a2ff', '#ff9ec4', '#a6e3a1'];
const show = hz => hz >= 1000 ? +(hz / 1000).toFixed(1) + ' kHz' : Math.round(hz / (hz > 200 ? 10 : 1)) * (hz > 200 ? 10 : 1) + ' Hz';

// Compare two drones in the low end, where crowding turns to mud. a and b are loudness (dB) at the same log-spaced spots.
// ma and mb are the notes each one plays. Returns where they pile up, and one plain sentence about it.
export function crowding(a, b, hz, ma = [], mb = []) {
  let topA = -200, topB = -200; for (let i = 0; i < hz.length; i++) { topA = Math.max(topA, a[i]); topB = Math.max(topB, b[i]); }
  if (topA < -90 || topB < -90) return { spots: [], at: 0, kind: 'quiet' };
  const top = Math.max(topA, topB), spots = []; let best = -200, at = 0;
  for (let i = 0; i < hz.length; i++) { if (hz[i] > 500) break; const m = Math.min(a[i], b[i]); if (m > top - 18 && Math.abs(a[i] - b[i]) < 12) { spots.push(i); if (m > best) { best = m; at = hz[i]; } } }
  if (!spots.length) return { spots, at: 0, kind: topB < topA - 20 || topA < topB - 20 ? 'buried' : 'clear', louder: topA > topB ? 0 : 1 };
  const same = ma.length && mb.length && ma[0] === mb[0], shared = ma.some(x => mb.some(y => x === y)), near = ma.some(x => mb.some(y => x !== y && Math.abs(x - y) < 4 && Math.min(x, y) < 55));
  // Name the note itself where there is one; the picture is too coarse down there to read it off.
  const pitch = m => 440 * 2 ** ((m - 69) / 12), rub = ma.filter(x => mb.some(y => x !== y && Math.abs(x - y) < 4 && Math.min(x, y) < 55)), both = ma.filter(x => mb.includes(x)), said = near ? Math.min(...rub) : both.length ? Math.min(...both) : 0; if (said) at = pitch(said);
  return { spots, at, kind: near ? 'rub' : same ? 'same' : shared ? 'shared' : 'close' };
}
export function advice(c, A, B) {
  const where = c.at ? show(c.at) : '';
  if (c.kind === 'rub') return 'Low notes rubbing near ' + where + '. For a cleaner sound, move ' + B + ' up an octave.';
  if (c.kind === 'same') return 'Same low note as ' + B + ' (' + where + '). To hear two drones, move one up an octave.';
  if (c.kind === 'shared') return 'Shares a note with ' + B + ' (' + where + '). It blends. If it booms, lower Sub.';
  if (c.kind === 'close') return 'Both strong near ' + where + ' with ' + B + '. If it’s muddy, lower Sub or move up.';
  if (c.kind === 'buried') return (c.louder ? A : B) + ' is much quieter, so it may be hard to hear.';
  if (c.kind === 'clear') return A + ' and ' + B + ' each have their own space.';
  return '';
}

// h: drones() → [{i,name,notes,tap}] for the ones sounding · editing() → index · name(i) · synth() and song() → nodes or null · guide()
export function spectrumStrip(h) {
  const box = el('div', 'sp'), head = el('div', 'sp-head'), legend = el('div', 'sp-legend'), canvas = el('canvas', 'sp-line'), note = el('p', 'sp-note'), saved = (() => { try { return JSON.parse(localStorage.getItem('phase:spectrum')) || {}; } catch { return {}; } })();
  const opt = { big: false, synth: false, song: false, hide: false, ...saved }, keep = () => { try { localStorage.setItem('phase:spectrum', JSON.stringify(opt)); } catch { /* full */ } };
  const btn = (t, f, label) => { const b = el('button', '', t); b.type = 'button'; b.onclick = f; if (label) b.setAttribute('aria-label', label); return b; };
  const synthB = btn('Synth', () => { opt.synth = !opt.synth; keep(); looks(); }, 'Show the synth too'), songB = btn('Song', () => { opt.song = !opt.song; keep(); looks(); }, 'Show the song too'), how = btn('?', () => h.guide?.(), 'How to read this'), hide = btn('', () => { opt.hide = !opt.hide; keep(); looks(); });
  head.append(legend, synthB, songB, how, hide); box.append(head, canvas, note); canvas.setAttribute('role', 'img'); canvas.onclick = () => { opt.big = !opt.big; keep(); looks(); };
  function looks() { box.classList.toggle('big', opt.big); box.classList.toggle('shut', opt.hide); hide.textContent = opt.hide ? 'Show' : '✕'; hide.setAttribute('aria-label', opt.hide ? 'Show the spectrum' : 'Hide the spectrum'); for (const [b, on] of [[synthB, opt.synth], [songB, opt.song]]) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } canvas.title = opt.big ? 'Tap to make it smaller' : 'Tap to make it bigger'; dirty = true; }
  // One listener per sound, made when it is first needed and dropped when the sound or the strip goes.
  const ears = new Map(); let dirty = true, raw = null, ghost = null, ghostUntil = 0, holding = false, last = 0, saidAt = 0, saidKind = '', kindSince = 0, top = -40, spots = [];
  const N = 220, hz = Float32Array.from({ length: N }, (_, i) => LOW * (HIGH / LOW) ** (i / (N - 1)));
  function ear(key, node) {
    let e = ears.get(key); if (e && e.node !== node) { drop(key); e = null; } if (e || !node) return e;
    const an = node.context.createAnalyser(); an.fftSize = 16384; an.smoothingTimeConstant = 0; an.minDecibels = -110; node.connect(an); e = { node, an, now: new Float32Array(N).fill(-120), slow: new Float32Array(N).fill(-120) }; ears.set(key, e); return e;
  }
  function drop(key) { const e = ears.get(key); if (!e) return; try { e.node.disconnect(e.an); } catch { /* gone */ } ears.delete(key); }
  function read(e, dt) {
    const an = e.an, bin = an.context.sampleRate / an.fftSize; if (raw?.length !== an.frequencyBinCount) raw = new Float32Array(an.frequencyBinCount); an.getFloatFrequencyData(raw);
    for (let i = 0; i < N; i++) { const lo = hz[Math.max(0, i - 1)], hi = hz[Math.min(N - 1, i + 1)], a = Math.max(1, Math.floor((lo + hz[i]) / 2 / bin)), b = Math.max(a, Math.ceil((hi + hz[i]) / 2 / bin)); let v = -120; if (hi - lo < bin * 2) { const x = hz[i] / bin, k = Math.floor(x); const p = Math.max(-120, raw[k]), q = Math.max(-120, raw[k + 1]); v = p + (q - p) * (x - k); } else for (let k = a; k <= b; k++) if (raw[k] > v) v = raw[k];
      e.now[i] = v > e.now[i] ? e.now[i] + (v - e.now[i]) * Math.min(1, dt * 14) : e.now[i] + (v - e.now[i]) * Math.min(1, dt * 5); e.slow[i] += (Math.max(-120, v) - e.slow[i]) * Math.min(1, dt * 1.6); }
  }
  const wait = () => holding || performance.now() < ghostUntil;
  // Remember how it looked before you touched a control, so you can see what the control did.
  box.touch = on => { if (on) { const e = ears.get('d' + h.editing()); if (e && !wait()) ghost = e.slow.slice(); holding = true; } else if (holding) { holding = false; ghostUntil = performance.now() + 3500; } };
  function draw(t) {
    const w = canvas.clientWidth, hh = canvas.clientHeight; if (!w || !hh) return; const r = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(w * r)) canvas.width = Math.round(w * r); if (canvas.height !== Math.round(hh * r)) canvas.height = Math.round(hh * r);
    const g = canvas.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = '#0b1a1c'; g.fillRect(0, 0, w, hh); const foot = 14, H = hh - foot, X = f => Math.log(f / LOW) / Math.log(HIGH / LOW) * w, Y = v => Math.min(H, Math.max(2, 3 + (top - v) / RANGE * (H - 3)));
    g.font = '600 10px ui-monospace,monospace'; g.textBaseline = 'bottom'; g.textAlign = 'center'; for (const f of [50, 100, 200, 500, 1000, 2000, 5000]) { const x = Math.round(X(f)) + .5; g.fillStyle = '#20403c'; g.fillRect(x, 0, 1, H); g.fillStyle = '#8fb3aa'; g.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x, hh - 1); }
    const list = h.drones(), me = h.editing();
    g.fillStyle = 'rgba(255,176,72,.28)'; for (let i = 0; i < N; i++) if (spots.includes(i)) { let j = i; while (spots.includes(j + 1)) j++; const x = X(hz[i]) - w / N / 2; g.fillRect(x, 0, X(hz[j]) + w / N / 2 - x, H); i = j; }
    const path = v => { g.beginPath(); for (let i = 0; i < N; i++) { const x = i / (N - 1) * w, y = Y(v[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); } };
    const line = (v, c, width, dash = []) => { g.strokeStyle = c; g.lineWidth = width; g.lineJoin = 'round'; g.setLineDash(dash); path(v); g.stroke(); g.setLineDash([]); };
    if (opt.song && ears.get('song')) line(ears.get('song').now, '#5f8f86', 1.3); if (opt.synth && ears.get('synth')) line(ears.get('synth').now, '#8df0c0', 1.4);
    for (const d of list) if (d.i !== me) line(ears.get('d' + d.i).now, COLORS[d.i], 1.8);
    if (ghost && wait()) line(ghost, 'rgba(240,235,215,.75)', 1.3, [4, 4]); else ghost = null;
    const e = ears.get('d' + me); if (e) { path(e.now); g.lineTo(w, H); g.lineTo(0, H); g.closePath(); g.fillStyle = 'rgba(255,191,102,.34)'; g.fill(); line(e.now, '#ffbf66', 2.2); }
    if (!list.length) { g.fillStyle = '#c9ded7'; g.textBaseline = 'middle'; g.font = '600 13px ui-monospace,monospace'; g.fillText('Start the drone to see it here', w / 2, H / 2); }
  }
  let legendWas = '';
  function tick() {
    if (!box.isConnected) { stop(); return; } raf = requestAnimationFrame(tick); const t = performance.now(); if (t - last < 60) return; const dt = Math.min(.3, (t - last) / 1000); last = t; if (!box.offsetParent || box.closest('details.px-fold')?.open === false || opt.hide || document.hidden) { if (ears.size) for (const k of [...ears.keys()]) drop(k); return; }
    const list = h.drones(), me = h.editing(), want = new Map(list.map(d => ['d' + d.i, d.tap])); if (opt.synth) { const n = h.synth?.(); if (n) want.set('synth', n); } if (opt.song) { const n = h.song?.(); if (n) want.set('song', n); }
    for (const k of [...ears.keys()]) if (!want.has(k)) drop(k); let peak = -120; for (const [k, n] of want) { const e = ear(k, n); if (!e) continue; read(e, dt); for (const v of e.now) if (v > peak) peak = v; }
    const goal = Math.max(-62, peak + 4); top += (goal - top) * Math.min(1, dt * (goal > top ? 8 : .7));
    const sig = me + '|' + list.map(d => d.i + d.name).join(); if (sig !== legendWas) { legendWas = sig; legend.replaceChildren(...(list.some(d => d.i === me) ? [me] : []).concat(list.filter(d => d.i !== me).map(d => d.i)).map(i => { const s = el('span', '', list.find(d => d.i === i).name); s.style.setProperty('--c', i === me ? '#ffbf66' : COLORS[i]); return s; })); }
    // The one you are editing against each of the others; the most crowded pair gets the sentence.
    const mine = list.find(d => d.i === me), rank = { rub: 5, close: 4, same: 3, shared: 2, buried: 1, clear: 0, quiet: -1 }; let worst = null; spots = [];
    if (mine) for (const d of list) { if (d === mine) continue; const c = crowding(ears.get('d' + me).slow, ears.get('d' + d.i).slow, hz, mine.notes, d.notes); spots.push(...c.spots); if (!worst || rank[c.kind] > rank[worst.c.kind]) worst = { c, d }; }
    const kind = worst ? worst.c.kind + worst.d.i : list.length ? 'one' : 'none'; if (kind !== saidKind) { saidKind = kind; kindSince = t; saidAt = 0; } if (t - kindSince > 700 && t - saidAt > 2500) { saidAt = t; const x = worst && advice(worst.c, mine.name === worst.d.name ? 'Drone ' + (me + 1) : mine.name, mine.name === worst.d.name ? 'Drone ' + (worst.d.i + 1) : worst.d.name); const say = x || (kind === 'one' ? 'Low notes left, high notes right, taller is louder. Start another drone to compare.' : ''); if (note.textContent !== say) note.textContent = say; }
    draw(t); canvas.setAttribute('aria-label', 'Live spectrum of ' + (list.map(d => d.name).join(', ') || 'no drones') + '. ' + note.textContent);
  }
  let raf = 0; const stop = () => { cancelAnimationFrame(raf); raf = 0; for (const k of [...ears.keys()]) drop(k); }; box.wake = () => { if (!raf) raf = requestAnimationFrame(tick); }; box.state = () => ({ ears: [...ears.keys()], top, spots: spots.length, say: note.textContent, ghost: !!ghost });
  looks(); return box;
}
