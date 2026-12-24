// Phase Salvage · moves.
// A move changes one synth, drone or arp control at an exact moment of the song. This file holds what can move,
// what a control is worth at a given moment, and the Lab panel where you play, record and draw moves.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pct = v => Math.round(v * 100) + '%', num = v => String(+(+v).toFixed(2)), onOff = [[0, 'Off'], [1, 'On']];
const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], noteName = m => NOTES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
const glide = (group, name, lo, hi, step, fmt = pct, path) => ({ group, name, lo, hi, by: step, fmt, path });
const steps = (group, name, options, path) => ({ group, name, options, step: true, path });

export function makeControls({ rates, arpRates, patterns, voicings }) {
  const rate = list => list.map(([n, v]) => [v, n]);
  const drone = {
    on: steps('Notes', 'Sounding', [[0, 'Silent'], [1, 'Sounding']]),
    root: steps('Notes', 'Root note', null),
    voicing: steps('Notes', 'Voicing', voicings, 'voicing'),
    intensity: glide('Sound', 'Intensity', 0, 1, .01, pct, 'intensity'),
    level: glide('Sound', 'Volume', 0, 1, .01, pct, 'level'),
    cutoff: { ...glide('Sound', 'Brightness', 0, 1, .001, v => Math.round(80 * 100 ** v) + ' Hz', 'cutoff'), into: v => Math.round(80 * 100 ** v), from: v => clamp(Math.log(v / 80) / Math.log(100), 0, 1) },
    q: glide('Sound', 'Resonance', .5, 14, .1, num, 'q'),
    grit: glide('Sound', 'Grit', 0, 1, .01, pct, 'grit'), sub: glide('Sound', 'Sub', 0, 1, .01, pct, 'sub'), air: glide('Sound', 'Air', 0, 1, .01, pct, 'air'),
    width: glide('Movement', 'Width', 0, 1, .01, pct, 'width'), beat: glide('Movement', 'Beating (Hz)', 0, 4, .01, num, 'beat'), wander: glide('Movement', 'Wander', 0, 1, .01, pct, 'wander'),
    oscDepth: glide('Movement', 'Oscillation depth', 0, 1, .01, pct, 'osc.depth'), oscRate: glide('Movement', 'Oscillation rate (Hz)', .02, 12, .01, num, 'osc.rate'),
    pulseOn: steps('Pulse', 'Pulse', onOff, 'pulse.on'), pulseDiv: steps('Pulse', 'Pulse every', rate(rates), 'pulse.div'),
    pulseGate: glide('Pulse', 'Pulse gate', .05, 1, .01, pct, 'pulse.gate'), pulseDepth: glide('Pulse', 'Pulse depth', 0, 1, .01, pct, 'pulse.depth'),
    arpOn: steps('Drone arp', 'Drone arp', onOff, 'arp.on'), arpDiv: steps('Drone arp', 'Arp rate', rate(arpRates), 'arp.div'), arpPattern: steps('Drone arp', 'Arp pattern', patterns, 'arp.pattern'),
    arpOct: steps('Drone arp', 'Arp octaves', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], 'arp.oct'), arpGate: glide('Drone arp', 'Arp note length', .1, 1, .01, pct, 'arp.gate'), arpLevel: glide('Drone arp', 'Arp volume', 0, 1, .01, pct, 'arp.level'),
    space: glide('Space', 'Reverb', 0, 1, .01, pct, 'space'), echo: glide('Space', 'Echo', 0, 1, .01, pct, 'echo')
  };
  const arp = {
    note: steps('Notes', 'Key it plays', null),
    div: steps('Rhythm', 'Rate', rate(arpRates), 'div'), pattern: steps('Rhythm', 'Pattern', patterns, 'pattern'), oct: steps('Rhythm', 'Octaves', [[1, '1'], [2, '2'], [3, '3']], 'oct'),
    gate: glide('Rhythm', 'Note length', .1, 1, .01, pct, 'gate')
  };
  // The synth: layer A carries the move. Brightness and volume take layer B along, keeping the balance between them.
  const both = (key, name, lo, hi, to, from, group = 'Sound', fmt) => ({ ...glide(group, name, lo, hi, .001, fmt || pct), get: p => clamp(from(p.layers[0][key]), lo, hi), put: (p, v) => { const was = p.layers[0][key] || 1e-4, now = to(v); p.layers[1][key] = clamp((p.layers[1][key] ?? was) * now / was, 0, key === 'cutoff' ? 18000 : 1); p.layers[0][key] = now; } });
  const one = (key, name, lo, hi, by, fmt, group = 'Sound') => ({ ...glide(group, name, lo, hi, by, fmt), get: p => +p.layers[0][key] || 0, put: (p, v) => { p.layers[0][key] = v; } });
  const hz = v => 60 * 150 ** v, synth = {
    cutoff: both('cutoff', 'Brightness', 0, 1, hz, v => Math.log(v / 60) / Math.log(150), 'Sound', v => Math.round(hz(v)) + ' Hz'),
    resonance: one('resonance', 'Resonance', .5, 15, .1, num), envAmount: one('envAmount', 'Filter sweep', 0, 4, .01, num), fm: one('fm', 'FM amount', 0, 5, .01, num), subMix: one('subMix', 'Sub mix', 0, 1, .01, pct), noise: one('noise', 'Noise mix', 0, 1, .01, pct),
    level: both('level', 'Volume', 0, 1, v => v, v => v), vibrato: one('vibrato', 'Vibrato depth', 0, 100, 1, v => Math.round(v) + ' ¢', 'Movement'), pan: one('pan', 'Pan', -1, 1, .01, v => Math.abs(v) < .005 ? 'Middle' : pct(Math.abs(v)) + (v < 0 ? ' left' : ' right'), 'Movement')
  };
  return who => who === 'arp' ? arp : who === 'synth' ? synth : drone;
}
export const getPath = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
export function setPath(o, path, v) { const k = path.split('.'), last = k.pop(); let x = o; for (const p of k) x = x[p]; x[last] = typeof x[last] === 'boolean' ? !!+v : v; }

// Keep only what makes sense, so a damaged backup can't break playback.
export function cleanMoves(raw, controls) {
  const lanes = [], seen = new Set();
  for (const l of Array.isArray(raw?.lanes) ? raw.lanes : []) {
    const who = l?.who === 'arp' || l?.who === 'synth' ? l.who : [0, 1, 2, 3].includes(l?.who) ? l.who : null, c = who === null ? null : Object.hasOwn(controls(who), l.key) ? controls(who)[l.key] : null, id = who + ':' + l?.key;
    if (!c || seen.has(id) || !Array.isArray(l.pts)) continue; seen.add(id);
    const good = v => c.step ? c.options ? c.options.some(o => String(o[0]) === String(v)) : Number.isFinite(v) && v >= -24 && v <= 96 : Number.isFinite(v);
    lanes.push({ who, key: l.key, pts: l.pts.filter(p => p && Number.isFinite(p.t) && good(p.v)).slice(0, 4000).map(p => ({ t: p.t, v: c.step ? p.v : clamp(p.v, c.lo, c.hi), ...(p.h ? { h: 1 } : {}) })).sort((a, b) => a.t - b.t) });
  }
  return { off: !!raw?.off, lanes };
}
// The last point at or before t.
export function before(pts, t) { let lo = 0, hi = pts.length; while (lo < hi) { const m = (lo + hi) >> 1; pts[m].t <= t + 1e-6 ? lo = m + 1 : hi = m; } return lo - 1; }
// What a lane says at moment t. A slider glides from point to point. A choice waits for its first point.
export function laneAt(lane, t, isStep) {
  const p = lane.pts, i = before(p, t); if (!p.length) return null;
  if (i < 0) return isStep ? null : p[0].v; const a = p[i], b = p[i + 1];
  return isStep || a.h || !b ? a.v : a.v + (b.v - a.v) * clamp((t - a.t) / Math.max(1e-6, b.t - a.t), 0, 1);
}
// Drop points a straight line already covers.
export function thin(pts, slack) {
  if (pts.length < 3) return pts; const keep = new Set([0, pts.length - 1]), todo = [[0, pts.length - 1]];
  while (todo.length) { const [a, b] = todo.pop(), p = pts[a], q = pts[b]; let worst = slack, at = -1; for (let i = a + 1; i < b; i++) { const y = p.v + (q.v - p.v) * (pts[i].t - p.t) / Math.max(1e-6, q.t - p.t), e = Math.abs(pts[i].v - y); if (e > worst) { worst = e; at = i; } } if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); } }
  return pts.filter((_, i) => keep.has(i));
}

const SNAPS = [['bar', '1 bar'], ['1', '1 beat'], ['.5', '½ beat'], ['.25', '¼ beat'], ['0', 'Off (exact)']], SPANS = [[1, '1 bar'], [2, '2 bars'], [4, '4 bars'], [8, '8 bars'], [16, '16 bars'], [0, 'Whole song']];
// The Lab panel. h gives it the drones, the song and the clock.
export function movesPanel(h, ui) {
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
  const box = el('div', 'px-editor mv'), rec = h.recorder(), info = () => h.info(), data = () => h.moves();
  const control = () => h.controls(ui.who)[ui.key], lane = make => { let l = data().lanes.find(x => x.who === ui.who && x.key === ui.key); if (!l && make) data().lanes.push(l = { who: ui.who, key: ui.key, pts: [] }); return l; };
  const options = () => control().options || h.notes(ui.who), label = v => { const c = control(); if (!c.step) return c.fmt(v); return (options().find(o => String(o[0]) === String(v)) || [0, String(v)])[1]; };
  const beatLen = () => 60 / info().bpm, barLen = () => beatLen() * info().meter, base = () => h.base(ui.who, ui.key), quarter = () => 60 / info().tempo;
  const snapLen = () => ui.snap === 'bar' ? barLen() : +ui.snap * quarter(), snap = t => { const s = snapLen(), d = info().downbeat; return Math.max(0, s ? d + Math.round((t - d) / s) * s : t); };
  const where = t => { const i = info(), n = (t - i.downbeat) / beatLen() + 1e-4, bar = Math.floor(n / i.meter), beat = n - bar * i.meter; return 'bar ' + (bar + 1) + ' beat ' + num(Math.floor((beat + 1) * 100) / 100); };
  const remember = () => { ui.undo.push(JSON.stringify(data())); if (ui.undo.length > 30) ui.undo.shift(); }, changed = () => { h.saveMoves(); refresh(); };
  const guard = f => async () => { try { await f(); } catch (e) { h.say(e.message); } refresh(); };

  // What to move
  const names = h.names(), whoBox = el('label', 'px-choice'), who = el('select'), keyBox = el('label', 'px-choice'), pick = el('select'), chips = el('div', 'mv-lanes');
  whoBox.append(el('span', 'px-label', 'Instrument'), who); keyBox.append(el('span', 'px-label', 'Control to move'), pick);
  who.append(...names.map(([v, n]) => new Option(n, v))); who.value = String(ui.who);
  who.onchange = () => { ui.who = ['arp', 'synth'].includes(who.value) ? who.value : +who.value; ui.key = ui.who === 'arp' ? 'note' : ui.who === 'synth' ? 'cutoff' : 'intensity'; ui.sel = -1; fillPick(); drawMain(); refresh(); };
  pick.onchange = () => { ui.key = pick.value; ui.sel = -1; drawMain(); refresh(); };
  function fillPick() {
    const groups = new Map(); pick.replaceChildren();
    for (const [k, c] of Object.entries(h.controls(ui.who))) { if (!groups.has(c.group)) { const g = el('optgroup'); g.label = c.group; groups.set(c.group, g); pick.append(g); } groups.get(c.group).append(new Option(c.name, k)); }
    pick.value = ui.key;
  }
  function drawChips() {
    if (touch) return;   // nothing above the line may move while a finger is drawing on it
    const l = data().lanes.filter(x => x.pts.length), sig = JSON.stringify([ui.who, ui.key, l.map(x => [x.who, x.key])]); if (chips.dataset.sig === sig) return; chips.dataset.sig = sig;
    chips.replaceChildren(...l.map(x => { const on = x.who === ui.who && x.key === ui.key, b = btn((x.who === 'arp' ? 'Arp' : x.who === 'synth' ? 'Synth' : 'D' + (x.who + 1)) + ' · ' + h.controls(x.who)[x.key].name, () => { ui.who = x.who; ui.key = x.key; ui.sel = -1; who.value = String(ui.who); fillPick(); drawMain(); refresh(); }, on ? 'on' : ''); b.setAttribute('aria-pressed', String(on)); return b; }));
  }

  // Playing and recording
  const play = btn('▶ Play', guard(async () => { if (h.playing()) { h.stop(); return; } ui.armed = false; await h.play(ui.who); }), 'primary');
  const arm = btn('● Record moves', guard(async () => { if (ui.armed && h.playing()) { finger = null; h.stop(); ui.armed = false; return; } ui.armed = true; if (!h.playing()) await h.play(ui.who); h.say('Move the control below. Everything you do is kept at that moment.'); }), 'mv-arm');
  const undo = btn('↶ Undo', () => { const x = ui.undo.pop(); if (!x) return; h.setMoves(JSON.parse(x)); ui.sel = -1; changed(); });
  const line = el('div', 'mv-play'); line.append(play, arm, undo);

  // The control itself: a wide slider, or one button for each choice
  const main = el('div', 'mv-main'), read = el('output', 'mv-read'); let slider = null, finger = null, picks = [];
  const heard = () => h.position(-1);
  function drawMain() {
    main.replaceChildren(); slider = null; picks = []; const c = control(), head = el('div', 'mv-head'); head.append(el('b', '', c.name), read); main.append(head);
    if (!c.step) {
      slider = el('input'); slider.type = 'range'; slider.min = c.lo; slider.max = c.hi; slider.step = c.by; slider.setAttribute('aria-label', c.name); slider.value = base(); main.append(slider);
      slider.oninput = () => slide(+slider.value); slider.onpointerdown = () => { if (h.playing()) { finger = { last: null, v: +slider.value }; } }; slider.onpointerup = slider.onpointercancel = slider.onchange = lift; return;
    }
    const row = el('div', 'mv-picks'); picks = options().map(([v, n]) => { const b = btn(n, () => choose(v)); b.dataset.v = v; row.append(b); return b; }); main.append(row); if (ui.brush[ui.who + ui.key] === undefined) ui.brush[ui.who + ui.key] = base();
  }
  const brush = () => ui.brush[ui.who + ui.key] ?? base();
  function slide(v) {
    const l = lane();
    if (h.playing()) { finger ||= { last: null, v }; finger.v = v; h.override({ who: ui.who, key: ui.key, v }); if (ui.armed) write(true); return; }
    if (l?.pts[ui.sel]) { if (!ui.editing) { remember(); ui.editing = true; } l.pts[ui.sel].v = v; h.saveMoves(); return; }
    if (l?.pts.length) { h.say('Tap a point to change it, or tap an empty spot on the line to add one.'); return; }
    h.setBase(ui.who, ui.key, v);
  }
  // Put down what the finger is doing now, replacing what was there.
  function write(fresh = false) {
    const t = heard(); if (t == null || !finger) return; const l = lane(true);
    if (finger.last == null || t < finger.last - .001) {   // a new stroke, or the loop came round
      if (finger.last == null) { remember(); const was = laneAt(l, t, false) ?? base(); l.pts = l.pts.filter(p => Math.abs(p.t - t) > .004); if (t > .005) l.pts.push({ t: t - .004, v: was }); } else endStroke(l);
      finger.from = t; finger.last = t - .0005; finger.mark = null;
    }
    l.pts = l.pts.filter(p => p.t <= finger.last || p.t > t); finger.last = t; if (!fresh && finger.mark != null) return;
    // Only real movement leaves points. After a rest, one more marks where the rest ended.
    if (finger.mark != null && t - finger.mark > .15) l.pts.push({ t: t - .012, v: finger.old }); l.pts.push({ t, v: finger.v }); l.pts.sort((a, b) => a.t - b.t); finger.mark = t; finger.old = finger.v;
  }
  function endStroke(l) {
    const c = control(), inside = l.pts.filter(p => p.t >= finger.from - .0001 && p.t <= finger.last + .0001), out = thin(inside, (c.hi - c.lo) * .008); if (!out.length) return;
    out[out.length - 1] = { ...out.at(-1), h: 1 }; l.pts = [...l.pts.filter(p => !inside.includes(p)), ...out].sort((a, b) => a.t - b.t);
  }
  function lift() { ui.editing = false; if (!finger) return; if (ui.armed && finger.last != null) { endStroke(lane(true)); h.saveMoves(); } finger = null; h.override(null); refresh(); }
  function put(t, v) { const l = lane(true); l.pts = l.pts.filter(p => Math.abs(p.t - t) > .003); const p = { t, v }; l.pts.push(p); l.pts.sort((a, b) => a.t - b.t); return l.pts.indexOf(p); }
  function choose(v) {
    ui.brush[ui.who + ui.key] = v; const l = lane();
    if (h.playing()) { const t = heard(); if (t == null) return; if (ui.armed) { remember(); const at = snap(t); put(at, v); h.override({ who: ui.who, key: ui.key, v, until: at }); h.say(control().name + ': ' + label(v) + ' at ' + where(at)); } else h.override({ who: ui.who, key: ui.key, v }); changed(); return; }
    if (l?.pts[ui.sel]) { remember(); l.pts[ui.sel].v = v; changed(); return; }
    if (!l?.pts.length) h.setBase(ui.who, ui.key, v); else h.say('Now tap the line where “' + label(v) + '” should start.'); refresh();
  }

  // The line: time across, value up
  const canvas = el('canvas', 'mv-line'); canvas.setAttribute('role', 'img'); let touch = null;
  const view = () => { const i = info(); return { a: i.a, b: i.b }; }, pad = 16;
  const X = t => { const v = view(), w = canvas.clientWidth; return pad + (t - v.a) / (v.b - v.a) * (w - 2 * pad); }, T = x => { const v = view(); return clamp(v.a + (x - pad) / (canvas.clientWidth - 2 * pad) * (v.b - v.a), v.a, v.b); };
  const topPad = 26, Y = v => { const c = control(), hh = canvas.clientHeight; if (c.step) { const o = options(), i = o.findIndex(x => String(x[0]) === String(v)); return hh - 16 - (i + .5) / o.length * (hh - topPad - 16); } return hh - 16 - (v - c.lo) / (c.hi - c.lo) * (hh - topPad - 16); };
  const V = y => { const c = control(), hh = canvas.clientHeight, u = clamp((hh - 16 - y) / (hh - topPad - 16), 0, 1); if (c.step) { const o = options(); return o[clamp(Math.floor(u * o.length), 0, o.length - 1)][0]; } return c.lo + u * (c.hi - c.lo); };
  const nearest = (x, y) => { const l = lane(); let best = -1, d = 26; l?.pts.forEach((p, i) => { const e = Math.hypot(X(p.t) - x, (Y(p.v) - y) * (control().step ? .5 : 1)); if (e < d) { d = e; best = i; } }); return best; };
  const spot = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.onpointerdown = e => { e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); const [x, y] = spot(e), i = nearest(x, y); touch = { x, y, i, moved: false, id: e.pointerId, p: i >= 0 ? lane().pts[i] : null, again: i >= 0 && i === ui.sel }; if (i >= 0) { ui.sel = i; refresh(); } };
  canvas.onpointermove = e => {
    if (!touch || e.pointerId !== touch.id) return; const [x, y] = spot(e); if (!touch.moved && Math.hypot(x - touch.x, y - touch.y) < 7) return; if (!touch.moved) { touch.moved = true; remember(); }
    if (touch.p) { const l = lane(), others = l.pts.filter(p => p !== touch.p); let t = snap(T(x)); if (others.some(p => Math.abs(p.t - t) < .003)) t = touch.p.t; touch.p.t = t; touch.p.v = control().step ? touch.p.v : V(y); l.pts.sort((a, b) => a.t - b.t); ui.sel = l.pts.indexOf(touch.p); }
    else if (!control().step) { // drawing freehand
      const t = T(x), v = V(y), l = lane(true), from = touch.last ?? T(touch.x), lo = Math.min(from, t), hi = Math.max(from, t); l.pts = l.pts.filter(p => p.t < lo || p.t > hi || p === touch.end); if (touch.last == null) l.pts.push({ t: from, v: V(touch.y) }); touch.end = { t, v }; l.pts.push(touch.end); l.pts.sort((a, b) => a.t - b.t); touch.last = t; touch.lo = Math.min(touch.lo ?? lo, lo); touch.hi = Math.max(touch.hi ?? hi, hi); ui.sel = -1; }
    refresh();
  };
  canvas.onpointerup = canvas.onpointercancel = e => {
    if (!touch || e.pointerId !== touch.id) return; const x = touch; touch = null; if (e.type === 'pointercancel' && !x.moved) return;
    if (!x.moved && !x.p) { remember(); ui.sel = put(snap(T(x.x)), control().step ? brush() : V(x.y)); }
    else if (x.moved && !x.p && x.lo != null) { const l = lane(true), c = control(), inside = l.pts.filter(p => p.t >= x.lo - 1e-6 && p.t <= x.hi + 1e-6), out = thin(inside, (c.hi - c.lo) * .01); l.pts = l.pts.filter(p => !inside.includes(p) || out.includes(p)); }
    else if (!x.moved && x.again) ui.sel = -1;
    changed();
  };
  let seen = '';
  function paint() {
    const w = canvas.clientWidth, hh = canvas.clientHeight; if (!w) return; const r = Math.min(3, globalThis.devicePixelRatio || 1), i = info(), l = lane(), c = control(), v = view(), t = h.playing() ? heard() : null;
    const sig = [w, hh, v.a, v.b, i.bpm, i.meter, ui.who, ui.key, ui.sel, t, finger ? 1 : 0, l ? l.pts.length + ':' + l.pts.reduce((s, p) => s + p.t + (c.step ? String(p.v).length + +p.v || 0 : p.v), 0) : base(), data().off].join(); if (sig === seen) return; seen = sig;
    if (canvas.width !== Math.round(w * r)) canvas.width = Math.round(w * r); if (canvas.height !== Math.round(hh * r)) canvas.height = Math.round(hh * r); const g = canvas.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = '#0b1a1c'; g.fillRect(0, 0, w, hh); const beat = beatLen(), n0 = Math.ceil((v.a - i.downbeat) / beat - .001), px = X(v.a + beat) - X(v.a); g.font = '600 11px ui-monospace,monospace'; g.textBaseline = 'top';
    let lastText = -99; for (let n = n0; i.downbeat + n * beat <= v.b + .001; n++) { const x = X(i.downbeat + n * beat), strong = ((n % i.meter) + i.meter) % i.meter === 0; if (!strong && px < 5) continue; if (strong && px * i.meter < 4) continue; g.fillStyle = strong ? '#47776f' : '#1d3634'; g.fillRect(x - .5, topPad - 6, 1, hh - topPad - 6); if (strong && x - lastText > 34 && x < w - 20) { g.fillStyle = '#9fc9bd'; g.fillText(String(Math.round(n / i.meter) + 1), x + 3, 6); lastText = x; } }
    const pts = l?.pts || [], off = data().off; g.strokeStyle = off ? '#6d8a83' : '#8df0c0'; g.fillStyle = g.strokeStyle; g.lineWidth = 2.5; g.lineJoin = 'round';
    if (!pts.length) { const b = base(); g.setLineDash([5, 5]); g.beginPath(); g.moveTo(pad, Y(b)); g.lineTo(w - pad, Y(b)); g.stroke(); g.setLineDash([]); g.fillStyle = '#c9ded7'; g.textBaseline = 'bottom'; const y = Y(b); g.fillText('No moves yet · stays at ' + label(b), pad + 6, y - 5 > topPad + 12 ? y - 5 : y + 18); }
    else {
      g.save(); g.beginPath(); g.rect(pad - 1, 0, w - 2 * pad + 2, hh); g.clip(); g.beginPath(); let y = Y(c.step ? laneAt(l, v.a, true) ?? base() : laneAt(l, v.a, false)); g.moveTo(X(v.a), y);
      let hold = c.step || pts[before(pts, v.a)]?.h; for (const p of pts) { if (p.t <= v.a) continue; if (p.t > v.b + .001 && hold) break; const x = X(p.t), yy = Y(p.v); if (hold) g.lineTo(x, y); g.lineTo(x, yy); y = yy; hold = c.step || p.h; if (p.t > v.b) break; } if (hold || pts.at(-1).t < v.b) g.lineTo(X(v.b), y); g.stroke(); g.restore();
      const dense = pts.filter(p => p.t >= v.a && p.t <= v.b).length > w / 14; pts.forEach((p, k) => { if (p.t < v.a - .001 || p.t > v.b + .001) return; const on = k === ui.sel; g.fillStyle = on ? '#ffbf66' : off ? '#6d8a83' : '#8df0c0'; g.beginPath(); g.arc(X(p.t), Y(p.v), on ? 8 : dense ? 2.5 : 5.5, 0, 7); g.fill(); if (c.step && !dense) { g.fillStyle = '#dff3ec'; g.textBaseline = 'bottom'; g.fillText(label(p.v), Math.min(X(p.t) + 4, w - pad - g.measureText(label(p.v)).width), Y(p.v) - 7); } });
    }
    if (t != null && t >= v.a - .02 && t <= v.b + .05) { g.fillStyle = finger && ui.armed ? '#ff6b5e' : '#ffbf66'; g.fillRect(X(t) - 1, topPad - 8, 2, hh - topPad - 4); }
    canvas.setAttribute('aria-label', c.name + ', ' + pts.length + ' moves');
  }

  // The chosen point
  const point = el('div', 'mv-point'), told = el('span', 'mv-told'), nudge = d => { const l = lane(), p = l?.pts[ui.sel]; if (!p) return; remember(); const s = snapLen() || .01, t = Math.max(0, p.t + d * s); if (!l.pts.some(q => q !== p && Math.abs(q.t - t) < .003)) p.t = t; l.pts.sort((a, b) => a.t - b.t); ui.sel = l.pts.indexOf(p); changed(); };
  const early = btn('◀', () => nudge(-1)), late = btn('▶', () => nudge(1)), shape = btn('', () => { const p = lane()?.pts[ui.sel]; if (!p) return; remember(); if (p.h) delete p.h; else p.h = 1; changed(); }), bin = btn('Delete', () => { const l = lane(); if (!l?.pts[ui.sel]) return; remember(); l.pts.splice(ui.sel, 1); ui.sel = -1; changed(); }, 'danger');
  early.setAttribute('aria-label', 'Move this point earlier'); late.setAttribute('aria-label', 'Move this point later'); point.append(told, early, late, shape, bin);

  // Which bars
  const nav = el('div', 'mv-nav'), bars = el('span', 'mv-told'), span = el('select'), snapBox = el('select'); span.setAttribute('aria-label', 'How much to show and loop'); snapBox.setAttribute('aria-label', 'Lock points to');
  const count = () => (info().b - info().a) / barLen(), firstBar = () => Math.max(0, Math.floor((info().a - info().downbeat) / barLen() + .01));
  const go = async (from, n) => { const i = info(), bar = barLen(), a = n ? i.downbeat + from * bar : 0, b = n ? Math.min(i.duration, a + n * bar) : i.duration; if (a < -.001 || a >= i.duration - .05) return; ui.sel = -1; await rec.setPlayRegion(Math.max(0, a), b); };
  span.onchange = guard(() => go(firstBar(), +span.value)); snapBox.append(...SNAPS.map(([v, n]) => new Option('Lock: ' + n, v))); snapBox.value = ui.snap; snapBox.onchange = () => { ui.snap = snapBox.value; h.remember(); };
  const back = btn('‹', guard(() => { const n = Math.max(1, Math.round(count())); return go(Math.max(0, firstBar() - n), n); })), next = btn('›', guard(() => { const n = Math.max(1, Math.round(count())); return go(firstBar() + n, n); }));
  back.setAttribute('aria-label', 'Earlier bars'); next.setAttribute('aria-label', 'Later bars'); nav.append(back, bars, next, span, snapBox);

  // The rest
  const foot = el('div', 'mv-play'), live = btn('', () => { data().off = !data().off; changed(); h.row(); }), clear = btn('Clear this control', () => { const l = lane(); if (!l?.pts.length) return; remember(); l.pts = []; ui.sel = -1; changed(); }, 'danger'), print = btn('● Record onto the song', guard(() => h.print()));
  foot.append(live, clear, print);
  const quiet = el('label', 'px-toggle'), quietBox = el('input'); quietBox.type = 'checkbox'; quietBox.checked = ui.quiet; quietBox.onchange = () => { ui.quiet = quietBox.checked; h.quiet(ui.quiet); if (h.playing()) h.say('This starts the next time you press Play.'); }; quiet.append(quietBox, ' Mute drones already recorded in the song while I work here');

  function refresh() {
    const c = control(), l = lane(), p = l?.pts[ui.sel], on = h.playing(), i = info(), n = count(), whole = i.a < .01 && i.b > i.duration - .06;
    drawChips(); play.textContent = on ? '■ Stop' : '▶ Play'; arm.classList.toggle('on', on && ui.armed); arm.textContent = on && ui.armed ? '● Recording moves' : '● Record moves'; undo.disabled = !ui.undo.length;
    point.hidden = !p; if (p) { told.textContent = where(p.t) + ' · ' + label(p.v); shape.hidden = !!c.step; shape.textContent = p.h ? 'Then: hold' : 'Then: glide'; }
    live.textContent = data().off ? 'Moves are off' : 'Moves are on'; live.classList.toggle('on', !data().off); live.setAttribute('aria-pressed', String(!data().off)); clear.disabled = !l?.pts.length;
    const f = firstBar() + 1, k = Math.max(1, Math.round(n)); bars.textContent = whole ? 'Whole song' : 'Bar' + (k > 1 ? 's ' + f + '–' + (f + k - 1) : ' ' + f); const known = SPANS.find(([v]) => v && Math.abs(v - n) < .02); const want = whole ? '0' : known ? String(known[0]) : 'x';
    if (span.dataset.k !== want) { span.dataset.k = want; span.replaceChildren(...SPANS.map(([v, x]) => new Option(x, v)), ...(want === 'x' ? [new Option(num(n) + ' bars', 'x')] : [])); span.value = want; }
    quiet.hidden = !document.body.classList.contains('has-drones'); showValue(); paint();
  }
  function showValue() {
    const c = control(), l = lane(), p = l?.pts[ui.sel], t = h.playing() ? heard() : null, now = finger ? finger.v : p && t == null ? p.v : t != null ? h.now(ui.who, ui.key, t) : l?.pts.length ? c.step ? brush() : laneAt(l, info().a, false) : base();
    read.textContent = label(now); if (slider && !finger && document.activeElement !== slider || slider && !finger && t != null) slider.value = now; for (const b of picks) { const on = String(b.dataset.v) === String(now); if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }
  }
  let was = false; const loop = () => { if (!box.isConnected) { if (finger) lift(); return; } requestAnimationFrame(loop); if (!box.offsetParent) return; const on = h.playing(); if (on !== was) { was = on; if (!on) { lift(); h.override(null); } refresh(); } if (finger && ui.armed) write(); const k = info(); if (k.a + ':' + k.b + ':' + k.bpm + ':' + k.meter !== ui.shape) { ui.shape = k.a + ':' + k.b + ':' + k.bpm + ':' + k.meter; refresh(); } showValue(); paint(); };
  fillPick(); drawMain(); const top = el('div', 'mv-top'); top.append(whoBox, keyBox);
  box.append(btn('📖 Show me how, with pictures', () => h.guide?.(), 'mv-guide'), el('p', 'px-hint', 'Pick a control. Press Record moves and work it while the song plays, or tap the line to add a point and then choose its value. Moves play back at the same moments every time.'), top, chips, nav, canvas, line, point, main, foot, quiet);
  setTimeout(() => { refresh(); loop(); }, 0); return box;
}
