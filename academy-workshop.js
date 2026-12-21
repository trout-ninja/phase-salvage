/* Phase Salvage Academy · Workshop: Sound Translator, Hum-to-Notes tuner, AD-01 Bench. */
(function () {
'use strict';
const A = window.PSA, UI = A.ui, V = A.viz, { h, btn, fmt } = UI, { clamp, mtof, ftom, noteName } = A.util;
const app = () => A.app, S = () => A.app.S;

const TOOLS = [
  { id: 'translator', name: 'Sound Translator', ico: '✎', blurb: 'Describe the sound in your head (where it lives, what vibrates, colour, shape, motion, space) and hear it built, with the reason for every choice.' },
  { id: 'tuner', name: 'Hum to Notes', ico: '🎙', blurb: 'Hum or sing into the mic: see your pitch drawn live, turn a hummed melody into notes, then play it on a synth or practise it in Riff Simon.' },
  { id: 'ad01', name: 'AD-01 Bench', ico: '⏚', blurb: 'A virtual copy of an analog drum machine: 555 clock maths, 8 steps, a ping kick, melody voices, filter and echo. Mark what stays and what goes.' }
];
A.workshop = {};
A.workshop.screen = function () {
  const el = h('div', { class: 'screen workshop' });
  el.append(h('section', { class: 'hero' }, h('h1', null, 'Workshop'), h('p', null, 'Tools for getting the sound out of your head and onto a synth or a circuit board.')));
  el.append(h('div', { class: 'cards gamegrid' }, ...TOOLS.map(t => h('a', { class: 'card game', href: '#tool/' + t.id }, h('i', { class: 'gico' }, t.ico), h('b', null, t.name), h('span', null, t.blurb))),
    h('a', { class: 'card game', href: '#chords' }, h('i', { class: 'gico' }, '♯'), h('b', null, 'Chord Grid'), h('span', null, 'Tap chords in any key, from triads to the weird ones; split with single notes; cycle, step or pulse through progressions.')),
    h('a', { class: 'card game', href: '#drone' }, h('i', { class: 'gico' }, '∿'), h('b', null, 'Drone Lab'), h('span', null, 'Drone voices, a pulse shaper and a 64-second drum memory.'))));
  if ((S().myRiffs || []).length) el.append(h('section', { class: 'panel' }, h('h2', null, 'Your saved riffs'), h('ul', { class: 'plain' }, ...S().myRiffs.map((r, i) => h('li', null, r.name + ' · ' + r.notes.length + ' notes ', btn('Practise', () => app().go('game/simon/riffs'), 'mini'), btn('Delete', async () => { if (await UI.sure('Delete "' + r.name + '"?', 'Delete')) { S().myRiffs.splice(i, 1); app().save(); app().go('workshop'); } }, 'mini danger'))))));
  return { el };
};
A.workshop.open = function (id, extra) {
  A.audio();
  if (id === 'translator' && extra === 'mic') id = 'tuner';
  const t = TOOLS.find(x => x.id === id); if (!t) return A.workshop.screen();
  const res = ({ translator, tuner, ad01 })[id](extra);
  res.el.prepend(app().sheetHeader(t.name, t.blurb, 'workshop'));
  return res;
};
const saveRiff = (notes, bpm, name) => { const st = S(); st.myRiffs = st.myRiffs || []; st.myRiffs.push({ id: 'my' + Date.now(), name, bpm, notes, mine: true }); app().save(); };

/* ================= Sound Translator ================= */
function translator() {
  const ctx = A.core.ctx, disposers = [];
  const out = A.nodes.gain(1); out.connect(A.core.bus);
  const an = ctx.createAnalyser(); an.fftSize = 8192; out.connect(an);
  const Q = A.TRANSLATOR;
  let choice = { register: 'bass', source: 'buzzy', colour: 'warm', shape: 'pluck', motion: 'still', space: 'dry' };
  const hist = [];
  const opt = (key, id) => Q.find(q => q.key === key).opts.find(o => o[0] === id);
  const patch = () => { const p = Object.assign({}, A.DEFAULTS, { level: .65 }); for (const q of Q) if (q.key !== 'space') { const v = Object.assign({}, opt(q.key, choice[q.key])[2]); delete v.base; Object.assign(p, v); } return p; };
  let chain = new A.Chain(out, { bpm: 100 }), synth = new A.Synth(chain.input, patch());
  const rebuildSpace = () => { const old = chain, oldSyn = synth; chain = new A.Chain(out, { bpm: 100 }); opt('space', choice.space)[2].forEach(([t, v]) => chain.add(t, v)); synth = new A.Synth(chain.input, patch()); oldSyn.allOff(); setTimeout(() => { oldSyn.dispose(); old.dispose(); }, 2500); };
  rebuildSpace();
  const el = h('div', { class: 'tool translator' });
  const views = h('div', { class: 'views two' });
  const sc = h('canvas', { class: 'cv' }), sp = h('canvas', { class: 'cv' });
  disposers.push(V.add(V.scope(sc, () => an, { ms: 25 })), V.add(V.spectrum(sp, () => an, { fundamental: () => lastF })));
  views.append(h('figure', { class: 'view' }, sc, h('figcaption', null, 'Oscilloscope')), h('figure', { class: 'view' }, sp, h('figcaption', null, 'Spectrum')));
  const recipe = h('ol', { class: 'recipe' });
  const segs = {};
  const apply = (next, label) => {
    hist.push(Object.assign({}, choice)); if (hist.length > 60) hist.shift();
    const spaceChanged = next.space && next.space !== choice.space;
    Object.assign(choice, next);
    for (const k in segs) segs[k].setValue(choice[k]);
    if (spaceChanged) rebuildSpace(); else synth.set(patch());
    if (next.register) buildPads();
    paintRecipe(); if (label) UI.toast(label);
  };
  const paintRecipe = () => recipe.replaceChildren(...Q.map(q => { const o = opt(q.key, choice[q.key]); return h('li', null, h('b', null, q.q.replace(/\?.*$/, '?') + ' '), o[1].split(' · ')[0] + ' — ', h('span', null, o[3])); }));
  const words = h('div', { class: 'row wrap' }, h('span', { class: 'lbl' }, 'Start from a word:'), ...Object.keys(A.WORDS).map(w => btn(w, () => apply(A.WORDS[w], '"' + w + '": ' + Object.values(A.WORDS[w]).join(', ')), 'chip')));
  el.append(h('p', { class: 'hint' }, 'Pick answers top to bottom, or start from a word. Play the pads as you go: every answer changes the patch, and the list at the bottom says why it sounds that way.'), words, views);
  for (const q of Q) { segs[q.key] = UI.segmented({ label: q.q, options: q.opts.map(o => [o[0], o[1]]), value: choice[q.key], onInput: v => apply({ [q.key]: v }) }); el.append(segs[q.key]); }
  el.append(h('h3', null, 'Your recipe'), recipe);
  // capture notepad
  let capturing = false, cap = [], capStart = 0;
  const capInfo = h('span', { class: 'hint' });
  const capBtn = UI.holdButton('● Capture riff', () => { capturing = true; cap = []; capStart = 0; capInfo.textContent = 'Play the pads…'; }, () => { capturing = false; capInfo.textContent = cap.length ? cap.length + ' notes captured' : ''; });
  const playCap = () => { if (!cap.length) return UI.toast('Capture something first'); const t0 = ctx.currentTime + .05; cap.forEach(([n, t, l]) => synth.play(n, l, { time: t0 + t })); };
  const saveCap = async () => { if (!cap.length) return UI.toast('Capture something first'); const name = await UI.ask('Name this riff', 'My riff ' + ((S().myRiffs || []).length + 1)); if (!name) return; const bpm = 100, spb = 60 / bpm; saveRiff(cap.map(([n, t, l]) => [n, +(t / spb).toFixed(3), +(l / spb).toFixed(3)]), bpm, name); UI.toast('Saved. Find it in Riff Simon → Bass riffs.'); };
  el.append(h('section', { class: 'panel' }, h('h3', null, 'Riff notepad'), h('p', { class: 'hint' }, 'Catch an idea before it\'s gone: capture what you play, hear it back, save it to practise in Riff Simon.'), h('div', { class: 'row wrap' }, capBtn, btn('▶ Play back', playCap, 'btn'), btn('Save as riff', saveCap, 'btn'), capInfo)));
  el.append(h('div', { class: 'row wrap' },
    btn('↶ Undo', () => { const prev = hist.pop(); if (!prev) return UI.toast('Nothing to undo'); const keep = hist.slice(); apply(prev); hist.length = 0; hist.push(...keep); }, 'btn'),
    btn('Save sound', async () => { const name = await UI.ask('Name this sound', Object.values(choice).slice(1, 4).join(' ')); if (!name) return; S().patches.push({ name, p: patch(), pedals: opt('space', choice.space)[2], choice: Object.assign({}, choice) }); app().save(); UI.toast('Saved under ☰ → Progress'); }, 'btn'),
    btn('Send to Play ›', () => app().sendToPlay(patch(), chain.pedals, 'Translator · ' + Object.values(choice).slice(1, 4).join(' ')), 'btn primary')));
  // pads
  let lastF = 0; const held = new Map(); const padBox = h('div');
  function buildPads() {
    const base = opt('register', choice.register)[2].base, notes = UI.scaleNotes('minorpent', base, 10);
    padBox.replaceChildren(UI.pads({ notes,
      onDown: (pid, i) => { const n = notes[i]; lastF = mtof(n) * Math.pow(2, synth.p.octave); held.set(pid, { id: synth.noteOn(n, { legato: synth.p.mono && held.size > 0 }), n, t: ctx.currentTime }); app().flag('translatorUsed'); if (capturing) { if (!capStart) capStart = ctx.currentTime; held.get(pid).capT = ctx.currentTime - capStart; } },
      onUp: pid => { const x = held.get(pid); if (!x) return; synth.noteOff(x.id); held.delete(pid); if (capturing && x.capT != null) { cap.push([x.n, x.capT, Math.max(.08, ctx.currentTime - x.t)]); capInfo.textContent = cap.length + ' notes'; } },
      onSlide: (pid, i) => { const x = held.get(pid), n = notes[i]; lastF = mtof(n) * Math.pow(2, synth.p.octave); if (x) synth.noteOff(x.id); held.set(pid, { id: synth.noteOn(n), n, t: ctx.currentTime, capT: capturing ? ctx.currentTime - (capStart || (capStart = ctx.currentTime)) : null }); } }));
  }
  buildPads(); paintRecipe();
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock' }, padBox)));
  return { el, dispose() { disposers.forEach(f => f()); synth.allOff(); setTimeout(() => { synth.dispose(); chain.dispose(); A.nodes.off(out); }, 2500); } };
}

/* ================= Hum to Notes (mic pitch tracker) ================= */
// Autocorrelation pitch detection: compare the wave with delayed copies of itself;
// the delay where it lines up best is one period, and 1 ÷ period is the pitch.
function detectPitch(buf, sr) {
  const n = buf.length; let rms = 0; for (let i = 0; i < n; i++) rms += buf[i] * buf[i]; rms = Math.sqrt(rms / n);
  if (rms < .012) return null;
  const minLag = Math.floor(sr / 1100), maxLag = Math.min(Math.floor(sr / 60), n >> 1);
  const c = new Float32Array(maxLag + 2), len = n - maxLag;
  for (let lag = 0; lag <= maxLag + 1; lag++) { let s = 0; for (let i = 0; i < len; i++) s += buf[i] * buf[i + lag]; c[lag] = s; }
  let d = minLag; while (d < maxLag && c[d] > c[d + 1]) d++;
  let best = -1, pos = -1; for (let i = d; i <= maxLag; i++) if (c[i] > best) { best = c[i]; pos = i; }
  if (pos < 1 || best / c[0] < .82) return null;
  const x1 = c[pos - 1], x2 = c[pos], x3 = c[pos + 1], a = (x1 + x3 - 2 * x2) / 2, b = (x3 - x1) / 2;
  const T = a ? pos - b / (2 * a) : pos;
  return { f: sr / T, clarity: best / c[0], rms };
}
function tuner() {
  const ctx = A.core.ctx, disposers = [];
  let stream = null, src = null, an = null, buf = null, raf = 0, frame = 0;
  const trace = [];           // {t, m} midi (fractional) per frame
  let capturing = false, capStartT = 0, capFrames = [], melody = [], transpose = 0;
  const el = h('div', { class: 'tool tuner' });
  const big = h('div', { class: 'bignote' }, '—'), info = h('p', { class: 'readout' }, 'Tap "Mic on" and hum a steady note.');
  const needle = h('canvas', { class: 'cv short' }), traceCv = h('canvas', { class: 'cv tall' }), scopeCv = h('canvas', { class: 'cv' });
  let cur = null;
  const needlePlot = V.plot(needle, (c, w, hh) => { V.grid(c, w, hh, 10, 1); const ct = cur ? (cur.m - Math.round(cur.m)) * 100 : 0; c.fillStyle = V.C.grid2; c.fillRect(w / 2 - 1, 0, 2, hh); if (cur) { const x = w / 2 + ct / 50 * (w / 2); c.fillStyle = Math.abs(ct) < 5 ? V.C.mint : Math.abs(ct) < 15 ? V.C.amber : V.C.red; c.fillRect(x - 3, 4, 6, hh - 8); V.label(c, (ct > 0 ? '+' : '') + Math.round(ct) + ' ¢', x, hh - 6, V.C.text, 'center'); } V.label(c, '♭ flat', 6, 12, V.C.dim); V.label(c, 'sharp ♯', w - 6, 12, V.C.dim, 'right'); }); needlePlot.live = true;
  const tracePlot = V.plot(traceCv, (c, w, hh) => {
    const span = 8, now = ctx.currentTime, ms = trace.filter(p => p.t > now - span).map(p => p.m);
    const centre = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 57, lo = Math.round(centre) - 12, hi = lo + 24, y = m => hh - (m - lo) / (hi - lo) * hh;
    c.fillStyle = V.C.bg; c.fillRect(0, 0, w, hh);
    for (let m = lo; m <= hi; m++) { const isC = m % 12 === 0, black = [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12); c.fillStyle = black ? '#0b2120' : '#0e2826'; c.fillRect(0, y(m + .5), w, (hh / 24)); if (isC || m % 12 === 9) V.label(c, noteName(m), 3, y(m) + 3, V.C.dim); }
    for (const nt of melody) { const x1 = w - (now - nt.t0) / span * w, x2 = w - (now - nt.t1) / span * w; if (x2 < 0) continue; c.fillStyle = '#ffbc6855'; c.fillRect(x1, y(nt.m + transpose) - hh / 48, x2 - x1, hh / 24); }
    c.strokeStyle = V.C.mint; c.lineWidth = 2; c.beginPath(); let pen = false, lastT = 0;
    for (const p of trace) { if (p.t < now - span) continue; const x = w - (now - p.t) / span * w, yy = y(p.m); if (!pen || p.t - lastT > .08) c.moveTo(x, yy); else c.lineTo(x, yy); pen = true; lastT = p.t; }
    c.stroke(); if (capturing) { c.fillStyle = V.C.red; c.beginPath(); c.arc(w - 10, 10, 5, 0, 7); c.fill(); }
    V.label(c, 'your pitch over the last 8 s · amber bars = notes found', w - 20, hh - 5, V.C.dim, 'right');
  }); tracePlot.live = true;
  disposers.push(V.add(needlePlot), V.add(tracePlot));
  const synth = new A.Synth(A.core.bus, { wave: 'sawtooth', cutoff: 1400, q: 2, envAmt: 1, fd: .2, a: .01, d: .2, s: .6, r: .15, level: .6 });
  async function micOn() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      src = ctx.createMediaStreamSource(stream); an = ctx.createAnalyser(); an.fftSize = 2048; src.connect(an); buf = new Float32Array(an.fftSize);
      disposers.push(V.add(V.scope(scopeCv, () => an, { ms: 25 })));
      loop(); info.textContent = 'Listening. Hum a steady note (headphones not needed: the mic is not played back).';
    } catch (e) { info.textContent = window.PSA_STANDALONE ? 'This preview can\'t use the microphone. Hum to Notes works in the Phase Salvage app: Learn → Academy → Tools.' : 'Microphone not available: ' + e.message + '. On iPhone: Settings → Safari → Microphone → Allow, or allow it for this site.'; micBtn.set(false); }
  }
  function micOff() { cancelAnimationFrame(raf); raf = 0; if (src) src.disconnect(); if (stream) stream.getTracks().forEach(t => t.stop()); stream = src = null; cur = null; big.textContent = '—'; }
  function loop() {
    raf = requestAnimationFrame(loop); if (++frame % 2) return;
    an.getFloatTimeDomainData(buf); const r = detectPitch(buf, ctx.sampleRate), t = ctx.currentTime;
    if (r && r.f > 55 && r.f < 1100) {
      const m = ftom(r.f); cur = { m, f: r.f }; trace.push({ t, m }); while (trace.length && trace[0].t < t - 10) trace.shift();
      big.textContent = noteName(Math.round(m)); info.textContent = fmt(r.f, 'Hz') + ' · period ' + (1000 / r.f).toFixed(2) + ' ms · ' + ((m - Math.round(m)) * 100 > 0 ? '+' : '') + Math.round((m - Math.round(m)) * 100) + ' cents';
      if (Math.abs(m - Math.round(m)) < .25) app().flag('micNote');
      if (capturing) capFrames.push({ t, m });
    } else { cur = null; if (capturing) capFrames.push({ t, m: null }); }
  }
  // turn the pitch trace into notes: a note is a run of frames near one semitone, at least ~120 ms long
  function segment(frames) {
    const notes = []; let run = [];
    const flush = () => { if (run.length && run[run.length - 1].t - run[0].t >= .11) { const ms = run.map(x => x.m).sort((a, b) => a - b), med = ms[ms.length >> 1]; notes.push({ m: Math.round(med), t0: run[0].t, t1: run[run.length - 1].t }); } run = []; };
    for (const fr of frames) {
      if (fr.m == null) { flush(); continue; }
      if (run.length) { const ms = run.map(x => x.m).sort((a, b) => a - b), med = ms[ms.length >> 1]; if (Math.abs(fr.m - med) > .6) flush(); }
      run.push(fr);
    }
    flush();
    // merge repeated notes separated by tiny gaps (a wobble, not a new note)
    return notes.filter((n, i) => !(i && notes[i - 1].m === n.m && n.t0 - notes[i - 1].t1 < .05 && (notes[i - 1].t1 = n.t1)));
  }
  const notesList = h('p', { class: 'readout' });
  const paintNotes = () => { notesList.textContent = melody.length ? melody.map(n => noteName(n.m + transpose)).join('  ') : 'No notes yet: capture a hum.'; };
  const capBtn = UI.holdButton('● Capture hum', () => { capturing = true; capFrames = []; capStartT = ctx.currentTime; melody = []; paintNotes(); }, () => { capturing = false; melody = segment(capFrames); paintNotes(); UI.toast(melody.length ? melody.length + ' notes found' : 'No steady notes found. Hum each note a little longer.'); });
  const playBack = () => { if (!melody.length) return; const t0 = ctx.currentTime + .05, s0 = melody[0].t0; melody.forEach(n => synth.play(n.m + transpose, Math.max(.1, n.t1 - n.t0), { time: t0 + (n.t0 - s0) })); };
  const micBtn = UI.holdButton('🎙 Mic on', micOn, micOff);
  el.append(h('div', { class: 'tunerhead' }, big, micBtn), info, h('figure', { class: 'view' }, needle), h('figure', { class: 'view' }, traceCv), h('figure', { class: 'view' }, scopeCv, h('figcaption', null, 'Your voice on the oscilloscope: a steady hum repeats; the repeat length is the period')),
    h('section', { class: 'panel' }, h('h3', null, 'Hum a melody → notes'), h('p', { class: 'hint' }, 'Tap ● Capture hum, hum a tune (a clear "doo" per note works best), tap again. The app finds the steady pitches and snaps them to the nearest note.'),
      h('div', { class: 'row wrap' }, capBtn, btn('▶ Play on synth', playBack, 'btn'), btn('−1 semitone', () => { transpose--; paintNotes(); }, 'mini'), btn('+1', () => { transpose++; paintNotes(); }, 'mini'), btn('Octave down', () => { transpose -= 12; paintNotes(); }, 'mini')),
      notesList, h('div', { class: 'row wrap' }, btn('Save as riff for Riff Simon', async () => { if (!melody.length) return UI.toast('Capture a hum first'); const name = await UI.ask('Name this melody', 'Hummed ' + new Date().toLocaleDateString()); if (!name) return; const bpm = 100, spb = 60 / bpm, s0 = melody[0].t0; saveRiff(melody.map(n => [n.m + transpose, +((n.t0 - s0) / spb).toFixed(3), +(Math.max(.1, n.t1 - n.t0) / spb).toFixed(3)]), bpm, name); UI.toast('Saved: Games → Riff Simon → Bass riffs'); }, 'btn primary'))),
    h('div', { class: 'why' }, h('h3', null, 'How it works'), h('p', null, 'The app compares the last few hundredths of a second of your voice with delayed copies of itself (autocorrelation). When the delay equals one period, the copies line up. 1 ÷ period = frequency, and the frequency gives the note: every doubling is an octave, and each semitone is 1.0595 times the one below.')));
  paintNotes();
  return { el, dispose() { micOff(); disposers.forEach(f => f()); synth.dispose(); } };
}

/* ================= AD-01 Bench ================= */
function ad01() {
  const ctx = A.core.ctx, disposers = [], st = S(); st.ad01 = st.ad01 || {};
  const mix = A.nodes.gain(.9), filt = A.nodes.biquad('lowpass', 8000, .8), out = A.nodes.gain(1);
  const echo = new A.Chain(out, { bpm: 100 }); const echoP = echo.add('delay', { time: 300, feedback: .35, tone: 2800, mix: 0, tape: 1 });
  mix.connect(filt).connect(echo.input); out.connect(A.core.bus);
  const an = ctx.createAnalyser(); an.fftSize = 4096; out.connect(an);
  const B = Object.assign({ R1: 10, R2: 68, C: 1, kickTune: 55, kickDecay: .35, click: .4, cutoff: 8000, q: .8, echoMs: 300, echoFb: .35, echoMix: 0, melA: 38, melB: 45, melOn: false, melWave: 'square', steps: 16 }, st.ad01bench || {});
  const rows = ['kick', 'snare', 'hat', 'pew', 'accent'];
  const grid = st.ad01grid || { kick: [1, 0, 0, 0, 1, 0, 0, 0], snare: [0, 0, 1, 0, 0, 0, 1, 0], hat: [1, 1, 1, 1, 1, 1, 1, 1], pew: [0, 0, 0, 0, 0, 0, 0, 1], accent: [1, 0, 0, 0, 1, 0, 0, 0] };
  const muted = {};
  const saveB = () => { st.ad01bench = B; st.ad01grid = grid; app().save(); };
  // 555 astable: high time 0.693·(R1+R2)·C, low time 0.693·R2·C → f = 1.44 / ((R1 + 2·R2)·C)
  const f555 = () => 1.44 / ((B.R1 * 1e3 + 2 * B.R2 * 1e3) * B.C * 1e-6);
  const duty = () => (B.R1 + B.R2) / (B.R1 + 2 * B.R2);
  let running = false, step = 0, next = 0;
  const melSyn = new A.Synth(mix, { wave: B.melWave, cutoff: 3000, a: .01, d: .1, s: 1, r: .06, level: .35, keytrack: 0 });
  let melIds = [];
  const setMel = () => { melIds.forEach(id => melSyn.noteOff(id)); melIds = []; melSyn.set('wave', B.melWave); if (B.melOn && !muted.melody) melIds = [melSyn.noteOn(B.melA), melSyn.noteOn(B.melB)]; };
  const leds = [];
  disposers.push(A.clock.add((now, horizon) => {
    if (!running) return; const T = 1 / f555();
    while (next < horizon) {
      const i = step % 8, t = Math.max(next, now), acc = grid.accent[i] && !muted.accent ? 1 : .62;
      if (grid.kick[i] && !muted.kick) A.drum('ping', t, mix, { pitch: B.kickTune, decay: B.kickDecay, click: muted.click ? 0 : B.click, level: acc });
      if (grid.snare[i] && !muted.snare) A.drum('snare', t, mix, { level: acc * .8 });
      if (grid.hat[i] && !muted.hat) A.drum('hat', t, mix, { level: acc * .6 });
      if (grid.pew[i] && !muted.pew) A.drum('pew', t, mix, { level: acc * .8 });
      const li = i; setTimeout(() => leds.forEach((l, j) => l.classList.toggle('lit', j === li)), Math.max(0, (t - now) * 1000));
      step++; next += T;
    }
  }));
  const el = h('div', { class: 'tool ad01' });
  // the 555 picture: capacitor voltage between 1/3 and 2/3 Vcc, output high while charging
  const cv555 = h('canvas', { class: 'cv' });
  const plot555 = V.plot(cv555, (c, w, hh) => {
    V.grid(c, w, hh, 8, 3); const tH = .693 * (B.R1 + B.R2) * B.C * 1e-3, tL = .693 * B.R2 * B.C * 1e-3, T = tH + tL, span = T * 3;
    const tauH = (B.R1 + B.R2) * B.C * 1e-3, tauL = B.R2 * B.C * 1e-3, vc = t => { const ph = t % T; if (ph < tH) return 1 - (2 / 3) * Math.exp(-ph / tauH); return (2 / 3) * Math.exp(-(ph - tH) / tauL); };
    // in volts-as-fraction: charging from 1/3 → 2/3, discharging 2/3 → 1/3
    c.strokeStyle = V.C.amber; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= w; x++) { const t = x / w * span, v = vc(t); const y = hh * .55 - (v - .5) * hh * 1.2; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    c.strokeStyle = V.C.mint; c.beginPath(); for (let x = 0; x <= w; x++) { const t = x / w * span, hi = t % T < tH; const y = hi ? hh * .08 : hh * .3; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
    V.label(c, 'green = 555 output (clock)   amber = capacitor charging/discharging', 6, hh - 6, V.C.text);
  });
  disposers.push(V.add(plot555));
  const clockInfo = h('p', { class: 'readout' });
  const paintClock = () => { const f = f555(); clockInfo.innerHTML = '<b>' + fmt(f, 'Hz') + '</b> step rate · duty ' + Math.round(duty() * 100) + '% · ' + Math.round(f * 15) + ' BPM if each step is a 16th note (' + Math.round(f * 30) + ' if 8ths) · one 8-step loop = ' + (8 / f).toFixed(2) + ' s'; plot555.mark(); saveB(); };
  const ctl = (k, label, min, max, step, unit, log, after) => UI.slider({ label, min, max, step, unit, log, value: B[k], onInput: v => { B[k] = v; after && after(v); saveB(); } });
  el.append(h('section', { class: 'panel' }, h('h3', null, '① Clock: the 555 timer'),
    h('p', { class: 'hint' }, 'A 555 in astable mode charges a capacitor through R1 + R2 and empties it through R2. Each charge is one clock pulse, and each pulse moves the sequencer one step. Bigger R or C = slower.'),
    h('figure', { class: 'view' }, cv555), clockInfo,
    ctl('R1', 'R1', 1, 100, .1, 'kΩ', true, paintClock), ctl('R2', 'R2 (tempo pot + resistor)', 1, 1000, .1, 'kΩ', true, paintClock), ctl('C', 'C', .1, 10, .01, 'µF', true, paintClock),
    h('p', { class: 'hint' }, 'f = 1.44 ÷ ((R1 + 2·R2) × C). Keep R1 small compared with R2 and the duty cycle stays near 50%.')));
  paintClock();
  // step grid
  const gridEl = h('div', { class: 'stepgrid' });
  const renderGrid = () => { gridEl.replaceChildren(h('div', { class: 'srow leds' }, h('span'), ...Array.from({ length: 8 }, (_, i) => { const l = h('i', { class: 'led' }); leds[i] = l; return l; })), ...rows.map(r => h('div', { class: 'srow' }, h('span', null, r === 'accent' ? 'Accent' : A.DRUM_NAMES[r === 'kick' ? 'ping' : r]), ...grid[r].map((v, i) => btn('', () => { grid[r][i] = grid[r][i] ? 0 : 1; renderGrid(); saveB(); }, 'cell' + (v ? ' on' : '') + (r === 'accent' ? ' acc' : ''), { 'aria-label': r + ' step ' + (i + 1), 'aria-pressed': String(!!v) }))))); };
  renderGrid();
  el.append(h('section', { class: 'panel' }, h('h3', null, '② 8 steps'), h('p', { class: 'hint' }, 'The counter chip (a CD4017 in the original schematic) lights one output per clock pulse: step 1, 2 … 8, then back to 1. A switch on each output decides whether that step fires a voice.'), gridEl));
  el.append(h('section', { class: 'panel' }, h('h3', null, '③ Ping kick (bridged-T)'),
    h('p', { class: 'hint' }, 'A short pulse hits a resonant filter, which rings at its own frequency and dies away. Tune sets the ring\'s pitch; decay sets how long the circuit keeps ringing (the filter\'s Q). The click adds a burst of highs that small speakers can play.'),
    ctl('kickTune', 'Tune', 35, 140, 1, 'Hz', true), ctl('kickDecay', 'Decay', .05, 1.5, .01, 's', true), ctl('click', 'Click / punch', 0, 1, .01, '%'),
    h('div', { class: 'row' }, btn('Hit it', () => A.drum('ping', ctx.currentTime, mix, { pitch: B.kickTune, decay: B.kickDecay, click: B.click }), 'btn'))));
  const beatInfo = h('p', { class: 'readout' });
  const paintBeat = () => { const a = mtof(B.melA), b = mtof(B.melB); let bestd = 1e9; for (let m = 1; m <= 6; m++) for (let n = 1; n <= 6; n++) bestd = Math.min(bestd, Math.abs(m * a - n * b)); beatInfo.textContent = noteName(B.melA) + ' ' + fmt(a, 'Hz') + ' + ' + noteName(B.melB) + ' ' + fmt(b, 'Hz') + ' · nearest harmonics beat ' + bestd.toFixed(2) + ' times a second' + (bestd < .5 ? ' (almost locked)' : ''); };
  el.append(h('section', { class: 'panel' }, h('h3', null, '④ Two melody voices (the hurdy-gurdy side)'),
    ctl('melA', 'Voice A note', 26, 62, 1, 'st', false, () => { setMel(); paintBeat(); }), ctl('melB', 'Voice B note', 26, 62, 1, 'st', false, () => { setMel(); paintBeat(); }), beatInfo,
    UI.segmented({ label: 'Wave (a 555 makes a square; an op-amp integrator makes a triangle)', options: [['square', 'Square'], ['triangle', 'Triangle'], ['sawtooth', 'Saw']], value: B.melWave, onInput: v => { B.melWave = v; setMel(); saveB(); } }),
    UI.holdButton('◉ Drone voices on', () => { B.melOn = true; setMel(); }, () => { B.melOn = false; setMel(); })));
  paintBeat();
  el.append(h('section', { class: 'panel' }, h('h3', null, '⑤ Filter & echo'),
    ctl('cutoff', 'Filter cutoff', 80, 12000, 1, 'Hz', true, v => filt.frequency.setTargetAtTime(v, ctx.currentTime, .02)),
    ctl('q', 'Resonance', .5, 18, .1, '', false, v => filt.Q.setTargetAtTime(v, ctx.currentTime, .02)),
    ctl('echoMs', 'Echo time (a PT2399 reaches roughly 600 ms)', 40, 600, 1, 'ms', true, v => echoP.set('time', v)),
    ctl('echoFb', 'Echo repeats', 0, .9, .01, '%', false, v => echoP.set('feedback', v)),
    ctl('echoMix', 'Echo level', 0, 1, .01, '%', false, v => echoP.set('mix', v))));
  filt.frequency.value = B.cutoff; filt.Q.value = B.q; echoP.set('time', B.echoMs); echoP.set('feedback', B.echoFb); echoP.set('mix', B.echoMix);
  const sc = h('canvas', { class: 'cv' }); disposers.push(V.add(V.scope(sc, () => an, { ms: 40 })));
  el.append(h('figure', { class: 'view' }, sc, h('figcaption', null, 'Output on the oscilloscope')));
  // keep / maybe / cut
  const listBox = h('div', { class: 'ad01cards' });
  const MUTE = { kick: 'kick', click: 'click', snare: 'snare', hat: 'hat', pew: 'pew', melody: 'melody', filter: 'filter', echo: 'echo', accent: 'accent' };
  const applyMute = k => { if (k === 'filter') { filt.type = muted.filter ? 'allpass' : 'lowpass'; } if (k === 'echo') echo.toggle(0, !muted.echo); if (k === 'melody') setMel(); };
  const renderCards = () => listBox.replaceChildren(...A.AD01.map(card => {
    const v = st.ad01[card.id] || '';
    const pickBtn = (val, label) => btn(label, () => { st.ad01[card.id] = st.ad01[card.id] === val ? '' : val; app().save(); renderCards(); }, 'mini seg-b', { 'aria-pressed': String(v === val) });
    return h('div', { class: 'adcard ' + v }, h('b', null, card.name), h('p', null, card.adds), h('small', null, 'Parts: ' + card.parts), h('p', { class: 'hint' }, card.note),
      h('div', { class: 'row wrap' }, pickBtn('keep', '✓ Keep'), pickBtn('maybe', '? Maybe'), pickBtn('cut', '✗ Cut'),
        MUTE[card.id] ? btn(muted[card.id] ? 'Hear it back' : 'Hear without it', e => { muted[card.id] = !muted[card.id]; applyMute(card.id); e.target.textContent = muted[card.id] ? 'Hear it back' : 'Hear without it'; }, 'mini') : null));
  }));
  renderCards();
  const copyList = () => { const by = k => A.AD01.filter(c => st.ad01[c.id] === k); const txt = ['AD-01 build list', '', 'KEEP:', ...by('keep').map(c => '- ' + c.name + ': ' + c.parts), '', 'MAYBE:', ...by('maybe').map(c => '- ' + c.name), '', 'CUT:', ...by('cut').map(c => '- ' + c.name)].join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => UI.toast('Build list copied'), () => { UI.ask('Copy your build list:', txt, { text: true, okText: 'Done' }); }); };
  el.append(h('section', { class: 'panel' }, h('h3', null, '⑥ What stays and what goes'), h('p', { class: 'hint' }, 'Run the beat, tap "Hear without it" on each feature, and decide if it earns its parts and its space on the board.'), listBox, btn('Copy my build list', copyList, 'btn primary')));
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock row' }, UI.holdButton('▶ Run clock', () => { running = true; step = 0; next = ctx.currentTime + .05; }, () => { running = false; leds.forEach(l => l.classList.remove('lit')); }))));
  return { el, dispose() { running = false; disposers.forEach(f => f()); melIds.forEach(id => melSyn.noteOff(id)); setTimeout(() => { melSyn.dispose(); echo.dispose(); [mix, filt, out].forEach(A.nodes.off); }, 2500); saveB(); } };
}
A.workshop.tools = TOOLS;
})();
