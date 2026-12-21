/* Phase Salvage Academy · practice games for two thumbs: Simon riffs, rhythm, ear training, flashcards. */
(function () {
'use strict';
const A = window.PSA, UI = A.ui, V = A.viz, { h, btn, fmt } = UI, { clamp, mtof, ftom, noteName } = A.util;
const app = () => A.app, S = () => A.app.S;
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cents = (a, b) => 1200 * Math.log2(a / b);

const GAMES = [
  { id: 'simon', name: 'Riff Simon', ico: '◆', blurb: 'Copy a growing riff on two-thumb pads: random notes, bass riffs, or folk tunes. Ear-only mode hides the lights.', stage: 'Any time' },
  { id: 'rhythm', name: 'Rhythm Simon', ico: '◖◗', blurb: 'Left thumb kick, right thumb snare. Hear a bar, play it back in time. Shows how early or late each hit was.', stage: 'Any time' },
  { id: 'interval', name: 'Interval Ear', ico: '⇵', blurb: 'Two notes: how far apart? Unison to octave. Recognising intervals is how you start hearing music in your head.', stage: 'Stage 0–1' },
  { id: 'waveid', name: 'Wave ID', ico: '∿', blurb: 'Hear a tone, name its waveform. The scope shows the answer afterwards.', stage: 'Stage 1' },
  { id: 'hz', name: 'Hz Hunter', ico: 'Hz', blurb: 'Match a mystery pitch with a slider. Scored in cents (hundredths of a semitone).', stage: 'Stage 0' },
  { id: 'cutoff', name: 'Cutoff Hunter', ico: '⌒', blurb: 'Find where the filter is set just by listening.', stage: 'Stage 2' },
  { id: 'env', name: 'Envelope Match', ico: '⋀', blurb: 'Copy a sound\'s attack, decay, sustain and release by ear.', stage: 'Stage 3' },
  { id: 'pedalid', name: 'Pedal ID', ico: '◧', blurb: 'A riff through a hidden pedal: which one is it?', stage: 'Pedal School' },
  { id: 'match', name: 'Patch Match', ico: '⌘', blurb: 'Rebuild a mystery patch: source, filter, envelope and motion.', stage: 'Stage 7' },
  { id: 'cards', name: 'Flashcards', ico: '▤', blurb: 'The glossary as cards. Missed ones come back until you know them all.', stage: 'Any time' }
];

A.games = {};
A.games.menu = function () {
  const el = h('div', { class: 'screen games' });
  el.append(h('section', { class: 'hero' }, h('h1', null, 'Practice games'),
    h('p', null, 'Short drills that train your ears and thumbs. Scores save on this phone. Most use the same pad layout: low notes under the left thumb, high notes under the right.')));
  el.append(h('div', { class: 'cards gamegrid' }, ...GAMES.map(g => h('a', { class: 'card game', href: '#game/' + g.id },
    h('i', { class: 'gico' }, g.ico), h('b', null, g.name), h('span', null, g.blurb),
    h('small', null, g.stage + (S().best[g.id] != null ? ' · best ' + S().best[g.id] : ''))))));
  return { el };
};
A.games.open = function (id, extra) {
  A.audio();
  const g = GAMES.find(x => x.id === id); if (!g) return A.games.menu();
  const fn = { simon, rhythm, interval, waveid, hz, cutoff, env, pedalid, match, cards }[id];
  const res = fn(extra);
  res.el.prepend(app().sheetHeader(g.name, g.blurb, 'games'));
  return res;
};
function best(id, score, higherIsBetter = true) {
  const b = S().best[id];
  const isNew = b == null || (higherIsBetter ? score > b : score < b);
  if (isNew) { S().best[id] = score; app().save(); }
  return isNew;
}
function scoreBar() {
  const el = h('div', { class: 'scorebar' }), parts = {};
  el.set = (k, v) => { if (!parts[k]) { parts[k] = h('span'); el.append(parts[k]); } parts[k].textContent = v; };
  return el;
}
// a game-owned output with a scope tap
function rig(disposers) {
  const out = A.nodes.gain(1); out.connect(A.core.bus);
  const an = A.core.ctx.createAnalyser(); an.fftSize = 4096; out.connect(an);
  disposers.push(() => setTimeout(() => A.nodes.off(out), 2500));
  return { out, an };
}
function scopeView(an, disposers, caption, ms = 20) { const c = h('canvas', { class: 'cv' }); disposers.push(V.add(V.scope(c, () => an, { ms }))); return h('figure', { class: 'view' }, c, h('figcaption', null, caption)); }
const BASS = { wave: 'sawtooth', cutoff: 900, q: 4, envAmt: 1.6, fd: .2, a: .003, d: .3, s: .5, r: .15, level: .7, keytrack: .6 };
const LEAD = { wave: 'pulse', pw: .3, cutoff: 3200, q: 1, a: .004, d: .25, s: .55, r: .18, level: .55 };
const done = (disposers, extra) => ({ dispose() { disposers.forEach(f => { try { f(); } catch (e) { /* */ } }); extra && extra(); } });

/* ================= Riff Simon ================= */
function simon(extra) {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  let mode = ['classic', 'riffs', 'tunes'].includes(extra) ? extra : 'classic', ear = false, songIdx = 0;
  let synth = new A.Synth(out, BASS), notes = [], seq = [], times = [], pos = 0, phase = 'idle', lives = 3, score = 0, round = 0, timers = [];
  const el = h('div', { class: 'game simon' });
  const sb = scoreBar(), status = h('p', { class: 'status big' }, 'Tap Start. Watch and listen, then copy.');
  const dots = h('div', { class: 'dots' });
  const songSel = h('select', { 'aria-label': 'Which riff or tune', on: { change: e => { songIdx = +e.target.value; reset(); } } });
  const modeSeg = UI.segmented({ label: 'Mode', options: [['classic', 'Random notes'], ['riffs', 'Bass riffs'], ['tunes', 'Folk tunes']], value: mode, onInput: v => { mode = v; songIdx = 0; reset(); } });
  const earSeg = UI.segmented({ label: 'Lights', options: [[0, 'Show me'], [1, 'Ear only ×2']], value: 0, onInput: v => { ear = !!+v; } });
  const startBtn = btn('▶ Start', () => start(), 'btn primary big');
  const againBtn = btn('↻ Hear it again', () => { if (phase === 'input') { pos = 0; show(); } }, 'btn');
  const padHolder = h('div');
  el.append(h('div', { class: 'panel' }, modeSeg, h('label', { class: 'ctl songpick' }, h('span', { class: 'lbl' }, 'Pick'), songSel), earSeg),
    sb, status, dots, scopeView(an, disposers, 'What you\'re hearing'), h('div', { class: 'row' }, startBtn, againBtn));
  let pads = null;
  const held = new Map();
  function buildPads() {
    held.forEach(id => synth.noteOff(id)); held.clear();
    synth.dispose(); synth = new A.Synth(out, mode === 'tunes' ? LEAD : BASS);
    if (mode === 'classic') notes = UI.scaleNotes('minorpent', 40, 8);
    else { const src = song(); notes = [...new Set(src.notes.map(n => Array.isArray(n) ? n[0] : n))].sort((a, b) => a - b); }
    pads = UI.pads({ notes, onDown: (pid, i) => press(pid, i), onUp: pid => { const id = held.get(pid); if (id) { synth.noteOff(id); held.delete(pid); } } });
    padHolder.replaceChildren(pads);
  }
  const riffs = () => A.RIFFS.concat(S().myRiffs || []);
  function song() { return (mode === 'riffs' ? riffs() : A.TUNES)[songIdx] || A.RIFFS[0]; }
  function fillSongs() {
    songSel.parentElement.hidden = mode === 'classic';
    songSel.replaceChildren(...(mode === 'riffs' ? riffs() : mode === 'tunes' ? A.TUNES : []).map((s, i) => h('option', { value: i, selected: i === songIdx }, (s.mine ? '★ ' : '') + s.name)));
  }
  function reset() { clearTimers(); phase = 'idle'; lives = 3; score = 0; round = 0; seq = []; fillSongs(); buildPads(); renderDots(); paint(); status.textContent = 'Tap Start. Watch and listen, then copy.'; startBtn.textContent = '▶ Start'; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function paint() { sb.set('score', 'Score ' + score); sb.set('lives', '♥'.repeat(lives) + '♡'.repeat(Math.max(0, 3 - lives))); sb.set('round', 'Length ' + seq.length); }
  function renderDots() { dots.replaceChildren(...seq.map((_, i) => h('i', { class: i < pos && phase === 'input' ? 'ok' : '' }))); }
  function start() { reset(); phase = 'show'; nextRound(); startBtn.textContent = '↺ Restart'; }
  function nextRound() {
    round++;
    if (mode === 'classic') { seq.push(rnd(notes.length)); times = seq.map((_, i) => i * Math.max(.24, .55 - round * .018)); }
    else {
      const src = song(), all = src.notes.map(n => Array.isArray(n) ? n[0] : n), len = Math.min(all.length, round + 1);
      seq = all.slice(0, len).map(n => notes.indexOf(n));
      if (mode === 'riffs') { const spb = 60 / (src.bpm * .8); times = src.notes.slice(0, len).map(n => n[1] * spb); }
      else times = seq.map((_, i) => i * Math.max(.3, .5 - round * .006));
    }
    pos = 0; paint(); renderDots(); show();
  }
  function show() {
    clearTimers(); phase = 'show'; status.textContent = ear ? 'Listen…' : 'Watch and listen…';
    const t0 = ctx.currentTime + .35, dur = mode === 'riffs' ? null : .3;
    seq.forEach((pi, k) => {
      const t = t0 + times[k], d = dur || (mode === 'riffs' ? song().notes[k][2] * 60 / (song().bpm * .8) * .9 : .3);
      synth.play(notes[pi], Math.max(.12, d), { time: t });
      if (!ear) timers.push(setTimeout(() => pads.flash(pi, 260), (t - ctx.currentTime) * 1000));
    });
    const end = t0 + times[times.length - 1] + .4;
    timers.push(setTimeout(() => { phase = 'input'; pos = 0; status.textContent = 'Your turn: ' + seq.length + ' note' + (seq.length > 1 ? 's' : ''); renderDots(); }, (end - ctx.currentTime) * 1000));
  }
  function press(pid, i) {
    held.set(pid, synth.noteOn(notes[i]));
    if (phase !== 'input') return;
    if (i === seq[pos]) {
      pos++; renderDots();
      if (pos === seq.length) {
        phase = 'show'; const gain = seq.length * (ear ? 2 : 1); score += gain; paint();
        const full = mode !== 'classic' && seq.length === song().notes.length;
        if (full) { status.textContent = '★ Whole ' + (mode === 'riffs' ? 'riff' : 'tune') + ' learned! +' + (gain + 20); score += 20; finishGame(true); return; }
        status.textContent = pick(['Yes!', 'Nice.', 'Locked in.', 'Got it.']) + ' +' + gain;
        timers.push(setTimeout(nextRound, 900));
      }
    } else {
      lives--; paint(); A.drum('rim', ctx.currentTime + .05, out, { level: .7 });
      pads.flash(seq[pos], 700, 'hint');
      if (lives <= 0) { finishGame(false); return; }
      phase = 'show'; status.textContent = 'Not that one: it was ' + noteName(notes[seq[pos]]) + '. Again from the top.';
      timers.push(setTimeout(() => { pos = 0; show(); }, 1300));
    }
  }
  function finishGame(won) {
    phase = 'idle'; const key = 'simon';
    const nb = best(key, score);
    status.textContent = (won ? status.textContent + ' ' : 'Game over. ') + 'Score ' + score + (nb ? ' · new best!' : ' · best ' + S().best[key]);
    if (score > 0) app().xp(Math.min(60, Math.round(score / 2) + 5), 'Riff Simon');
    startBtn.textContent = '▶ Play again';
  }
  reset();
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock' }, padHolder)));
  return Object.assign({ el }, done(disposers, () => { clearTimers(); synth.dispose(); }));
}

/* ================= Rhythm Simon ================= */
function rhythm() {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  let bpm = 84, steps = 8, pattern = [], lives = 3, score = 0, round = 0, phase = 'idle', t2 = 0, taps = [], timers = [];
  const st = S(); if (st.rhythmOffset == null) st.rhythmOffset = 0;
  const el = h('div', { class: 'game rhythm' });
  const sb = scoreBar(), status = h('p', { class: 'status big' }, 'Left thumb = kick, right thumb = snare. One bar to listen, one bar to copy.');
  const cv = h('canvas', { class: 'cv tall' });
  let lastEval = null;
  const plot = V.plot(cv, (c, w, hh) => {
    V.grid(c, w, hh, steps, 2);
    const barT = 60 / bpm * 4, row = d => d === 'kick' ? hh * .72 : hh * .28;
    V.label(c, 'snare', 4, hh * .28 - 16, V.C.dim); V.label(c, 'kick', 4, hh * .72 - 16, V.C.dim);
    for (const p of pattern) { const x = (p.s / steps) * w + w / steps / 2 - 8; c.strokeStyle = V.C.text; c.lineWidth = 2; c.strokeRect(x, row(p.d) - 10, 16, 20); }
    const live = phase === 'input' ? taps : lastEval ? lastEval.taps : [];
    for (const tp of live) { const x = tp.t / barT * w + w / steps / 2; const err = tp.err; c.fillStyle = err == null ? V.C.red : Math.abs(err) < .045 ? V.C.mint : Math.abs(err) < .09 ? V.C.amber : V.C.red; c.beginPath(); c.arc(x, row(tp.d), 7, 0, 7); c.fill(); if (err != null) V.label(c, (err > 0 ? '+' : '') + Math.round(err * 1000), x, row(tp.d) + 22, V.C.text, 'center'); }
    if (phase === 'input' || phase === 'listen') { const now = ctx.currentTime, base = phase === 'input' ? t2 : t2 - barT, x = clamp((now - base) / barT, 0, 1) * w; c.strokeStyle = V.C.amber; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); }
    V.label(c, 'boxes = pattern · dots = you (ms − early / + late)', w - 6, hh - 4, V.C.dim, 'right');
  }); plot.live = true; disposers.push(V.add(plot));
  const startBtn = btn('▶ Start', () => start(), 'btn primary big');
  el.append(sb, status, h('figure', { class: 'view' }, cv),
    UI.slider({ label: 'Tempo', min: 60, max: 130, step: 1, unit: 'BPM', value: bpm, onInput: v => { bpm = v; } }),
    UI.slider({ label: 'Timing offset (if every hit shows late on your phone, raise this)', min: -150, max: 250, step: 5, unit: 'ms', value: st.rhythmOffset, onInput: v => { st.rhythmOffset = v; app().save(); } }),
    h('div', { class: 'row' }, startBtn), scopeView(an, disposers, 'Drum waveforms: the kick is a falling sine, the snare is mostly noise', 60));
  const paint = () => { sb.set('score', 'Score ' + score); sb.set('lives', '♥'.repeat(lives) + '♡'.repeat(Math.max(0, 3 - lives))); sb.set('round', 'Hits ' + pattern.length); };
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function addHit() {
    const free = []; for (let s = 0; s < steps; s++) for (const d of ['kick', 'snare']) if (!pattern.some(p => p.s === s)) free.push({ s, d });
    if (free.length) pattern.push(pick(free)); pattern.sort((a, b) => a.s - b.s);
  }
  function start() { clearTimers(); lives = 3; score = 0; round = 0; steps = 8; pattern = [{ s: 0, d: 'kick' }, { s: 4, d: 'snare' }]; lastEval = null; startBtn.textContent = '↺ Restart'; paint(); playRound(true); }
  function playRound(countIn) {
    clearTimers(); const beat = 60 / bpm, bar = beat * 4, stepT = bar / steps;
    const t0 = ctx.currentTime + .3, tListen = t0 + (countIn ? bar : 0); t2 = tListen + bar;
    for (let b = 0; b < (countIn ? 12 : 8); b++) A.drum('rim', t0 + b * beat, out, { level: b % 4 === 0 ? .55 : .28 });
    phase = countIn ? 'count' : 'listen'; status.textContent = countIn ? 'Count-in: 1, 2, 3, 4…' : 'Listen…';
    if (countIn) timers.push(setTimeout(() => { phase = 'listen'; status.textContent = 'Listen…'; }, (tListen - ctx.currentTime) * 1000));
    for (const p of pattern) { const t = tListen + p.s * stepT; A.drum(p.d, t, out, { level: .9 }); timers.push(setTimeout(() => pads.flash(p.d === 'kick' ? 0 : 1, 180), (t - ctx.currentTime) * 1000)); }
    timers.push(setTimeout(() => { phase = 'input'; taps = []; status.textContent = 'Your turn!'; }, (t2 - ctx.currentTime - .12) * 1000));
    timers.push(setTimeout(evaluate, (t2 + bar + .18 - ctx.currentTime) * 1000));
  }
  function evaluate() {
    phase = 'judge'; const bar = 60 / bpm * 4, stepT = bar / steps, used = new Set(); let pts = 0, miss = 0;
    for (const tp of taps) tp.err = null;
    for (const p of pattern) {
      const want = p.s * stepT; let bi = -1, be = 1;
      taps.forEach((tp, i) => { if (used.has(i) || tp.d !== p.d) return; const e = tp.t - want; if (Math.abs(e) < Math.abs(be) && Math.abs(e) < .14) { be = e; bi = i; } });
      if (bi < 0) { miss++; continue; } used.add(bi); taps[bi].err = be; pts += Math.abs(be) < .045 ? 10 : Math.abs(be) < .09 ? 6 : 3;
    }
    const extra = taps.length - used.size; lastEval = { taps: taps.slice() };
    if (!miss && !extra) {
      score += pts; round++; const errs = taps.map(t => t.err).filter(e => e != null), avg = errs.reduce((a, b) => a + b, 0) / (errs.length || 1);
      status.textContent = 'Clean! +' + pts + ' · on average ' + Math.abs(Math.round(avg * 1000)) + ' ms ' + (avg > 0 ? 'late' : 'early') + '. Adding a hit…';
      if (round === 6) { steps = 16; pattern.forEach(p => { p.s *= 2; }); status.textContent += ' Now in sixteenths.'; }
      addHit(); paint(); timers.push(setTimeout(() => playRound(false), 1600));
    } else {
      lives--; paint();
      status.textContent = (miss ? miss + ' missed' : '') + (miss && extra ? ', ' : '') + (extra ? extra + ' extra' : '') + '. ' + (lives > 0 ? 'Same bar again.' : '');
      if (lives <= 0) { phase = 'idle'; const nb = best('rhythm', score); status.textContent += 'Game over · score ' + score + (nb ? ' · new best!' : ''); if (score) app().xp(Math.min(60, Math.round(score / 4) + 5), 'Rhythm Simon'); startBtn.textContent = '▶ Play again'; return; }
      timers.push(setTimeout(() => playRound(false), 1600));
    }
  }
  const pads = UI.pads({ notes: [0, 1], labels: ['Kick', 'Snare'], cls: 'two', onDown: (pid, i) => {
    const d = i ? 'snare' : 'kick', now = ctx.currentTime; A.drum(d, now, out, { level: .9 });
    if (phase === 'input') taps.push({ d, t: now - t2 - (ctx.outputLatency || 0) - st.rhythmOffset / 1000 });
  } });
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock' }, pads)));
  paint();
  return Object.assign({ el }, done(disposers, clearTimers));
}

/* ================= Interval Ear ================= */
function interval() {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  const IV = [[0, 'Unison', 'the same note'], [3, 'Minor 3rd', 'sad: "Greensleeves" opening'], [4, 'Major 3rd', 'bright: "Kumbaya"'], [5, 'Perfect 4th', '"Here Comes the Bride"'], [7, 'Perfect 5th', 'power chord; "Twinkle Twinkle" (1st→2nd pair)'], [12, 'Octave', '"Somewhere Over the Rainbow"']];
  const synth = new A.Synth(out, { wave: 'triangle', cutoff: 3000, a: .01, d: .3, s: .7, r: .3, level: .7 });
  let rounds = 0, right = 0, cur = null, answered = false, harmonic = false;
  const el = h('div', { class: 'game' }), sb = scoreBar(), status = h('p', { class: 'status big' }, 'Tap ▶ to hear two notes.');
  const ratioCv = h('canvas', { class: 'cv' });
  const plot = V.plot(ratioCv, (c, w, hh) => {
    V.grid(c, w, hh, 8, 2); if (!cur || !answered) { V.label(c, 'answer to see the two waves', 8, 14); return; }
    const r = Math.pow(2, cur.iv / 12);
    V.curve(c, w, hh, x => Math.sin(2 * Math.PI * 4 * x) * .4 + .45, { color: V.C.mint });
    V.curve(c, w, hh, x => Math.sin(2 * Math.PI * 4 * r * x) * .4 - .45, { color: V.C.amber });
    V.label(c, 'ratio ' + r.toFixed(3) + (cur.iv === 7 ? ' ≈ 3:2' : cur.iv === 5 ? ' ≈ 4:3' : cur.iv === 4 ? ' ≈ 5:4' : cur.iv === 3 ? ' ≈ 6:5' : cur.iv === 12 ? ' = 2:1' : ' = 1:1') + ' · simpler ratios sound smoother', 8, 14, V.C.text);
  }); disposers.push(V.add(plot));
  const play = () => { if (!cur) return; const t = ctx.currentTime + .05; if (harmonic) { synth.play(cur.root, 1.2, { time: t }); synth.play(cur.root + cur.iv, 1.2, { time: t }); } else { synth.play(cur.root, .55, { time: t }); synth.play(cur.root + cur.iv, .7, { time: t + .6 }); } };
  const next = () => { cur = { root: 52 + rnd(10), iv: pick(IV)[0] }; answered = false; plot.mark(); opts.forEach(b => { b.className = 'opt'; }); status.textContent = 'Which interval?'; play(); };
  const opts = IV.map(([iv, name, hint]) => btn(name, () => {
    if (!cur || answered) return; answered = true; rounds++; const ok = iv === cur.iv; if (ok) right++;
    opts.forEach((b, j) => b.classList.add(IV[j][0] === cur.iv ? 'right' : IV[j][0] === iv ? 'wrong' : 'dim'));
    const real = IV.find(x => x[0] === cur.iv);
    status.textContent = (ok ? 'Yes: ' : 'It was a ') + real[1] + ' (' + real[2] + ').'; sb.set('s', right + ' / ' + rounds); plot.mark();
    if (rounds === 10) { const pct = right * 10; const nb = best('interval', pct); status.textContent += ' Done: ' + pct + '%' + (nb ? ' · new best!' : ''); app().xp(Math.round(pct / 4), 'Interval Ear'); rounds = 0; right = 0; }
  }, 'opt'));
  el.append(sb, status, h('div', { class: 'row' }, btn('▶ New pair', next, 'btn primary big'), btn('↻ Again', play, 'btn')),
    UI.segmented({ label: 'Play the notes', options: [[0, 'One after the other'], [1, 'Together']], value: 0, onInput: v => { harmonic = !!+v; } }),
    h('div', { class: 'opts grid2' }, opts), h('figure', { class: 'view' }, ratioCv), scopeView(an, disposers, 'Together, the two waves add into one shape'));
  sb.set('s', '0 / 0');
  return Object.assign({ el }, done(disposers, () => synth.dispose()));
}

/* ================= Wave ID ================= */
function waveid() {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  const W = [['sine', 'Sine'], ['triangle', 'Triangle'], ['square', 'Square'], ['sawtooth', 'Sawtooth'], ['narrow', 'Narrow pulse'], ['noise', 'Noise']];
  const synth = new A.Synth(out, { cutoff: 18000, keytrack: 0, a: .01, d: .1, s: 1, r: .1, level: .6 });
  let cur = null, f = 220, answered = false, rounds = 0, right = 0, hard = false;
  const el = h('div', { class: 'game' }), sb = scoreBar(), status = h('p', { class: 'status big' }, 'Tap ▶ to hear a mystery wave.');
  const cover = h('div', { class: 'cover' }, 'The scope stays hidden until you answer');
  const scopeFig = scopeView(an, disposers, 'Oscilloscope'); scopeFig.append(cover);
  const specC = h('canvas', { class: 'cv' }); disposers.push(V.add(V.spectrum(specC, () => an, { fundamental: () => f })));
  const specFig = h('figure', { class: 'view' }, specC, h('figcaption', null, 'Spectrum: the harmonics give each wave away'), h('div', { class: 'cover' }, 'Hidden until you answer'));
  const set = w => { if (w === 'noise') synth.set({ wave: 'sine', osc: 0, noise: .9 }); else synth.set({ wave: w === 'narrow' || w === 'square' ? 'pulse' : w, pw: w === 'narrow' ? .12 : .5, noise: 0, osc: 1 }); };
  const play = () => { if (!cur) return; set(cur); synth.play(0, 1.3, { freq: f }); };
  const next = () => { const pool = hard ? W : W.slice(0, 4); cur = pick(pool)[0]; f = 110 * Math.pow(2, Math.random() * 2); answered = false; el.classList.remove('revealed'); opts.forEach((b, j) => { b.className = 'opt'; b.hidden = !hard && j > 3; }); status.textContent = 'Which wave?'; play(); };
  const WHY = { sine: 'one pure frequency: no harmonics at all', triangle: 'odd harmonics that fade fast (1/n²): soft', square: 'odd harmonics only, fading 1/n: hollow', sawtooth: 'every harmonic, fading 1/n: buzzy and bright', narrow: 'nearly every harmonic with regular gaps: thin and nasal', noise: 'energy everywhere with no pitch: a hiss' };
  const opts = W.map(([w, name], j) => { const b = btn(name, () => {
    if (!cur || answered) return; answered = true; rounds++; const ok = w === cur; if (ok) right++;
    opts.forEach((x, k) => x.classList.add(W[k][0] === cur ? 'right' : k === j ? 'wrong' : 'dim'));
    el.classList.add('revealed'); status.textContent = (ok ? 'Yes! ' : 'It was ' + W.find(x => x[0] === cur)[1] + '. ') + 'A ' + W.find(x => x[0] === cur)[1].toLowerCase() + ' has ' + WHY[cur] + '.';
    sb.set('s', right + ' / ' + rounds); play();
    if (rounds === 10) { const pct = right * 10; if (pct >= 80 && !hard) { hard = true; status.textContent += ' 80%+: narrow pulse and noise added.'; } const nb = best('waveid', pct); status.textContent += ' Round score ' + pct + '%' + (nb ? ' · new best!' : ''); app().xp(Math.round(pct / 4), 'Wave ID'); rounds = 0; right = 0; }
  }, 'opt'); b.hidden = j > 3; return b; });
  el.append(sb, status, h('div', { class: 'row' }, btn('▶ New wave', next, 'btn primary big'), btn('↻ Again', play, 'btn')), h('div', { class: 'opts grid2' }, opts), h('div', { class: 'views two' }, scopeFig, specFig));
  sb.set('s', '0 / 0');
  return Object.assign({ el }, done(disposers, () => synth.dispose()));
}

/* ================= Hz Hunter ================= */
function hz() {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  const synth = new A.Synth(out, { wave: 'sine', cutoff: 18000, keytrack: 0, a: .02, s: 1, r: .08, level: .6 });
  let target = 0, mine = 440, id = null, which = null, round = 0, total = 0, locked = false;
  const el = h('div', { class: 'game' }), sb = scoreBar(), status = h('p', { class: 'status big' }, 'Tap ▶ New target, then slide until your tone matches.');
  const cv = h('canvas', { class: 'cv' });
  const plot = V.plot(cv, (c, w, hh) => {
    V.grid(c, w, hh, 10, 2); const ms = 10;
    if (locked) V.curve(c, w, hh, x => Math.sin(2 * Math.PI * target * x * ms / 1000) * .8, { color: V.C.amber });
    V.curve(c, w, hh, x => Math.sin(2 * Math.PI * mine * x * ms / 1000) * .8, { color: V.C.mint });
    V.label(c, '10 ms · green = yours ' + fmt(mine, 'Hz') + (locked ? ' · amber = target ' + fmt(target, 'Hz') : '') + ' · more cycles = higher pitch', 6, 12);
  }); plot.live = true; disposers.push(V.add(plot));
  const sound = w => { if (which === w) { stop(); return; } stop(); which = w; id = synth.noteOn(0, { freq: w === 't' ? target : mine }); tB.setAttribute('aria-pressed', String(w === 't')); yB.setAttribute('aria-pressed', String(w === 'y')); };
  const stop = () => { if (id) synth.noteOff(id); id = null; which = null; tB.setAttribute('aria-pressed', 'false'); yB.setAttribute('aria-pressed', 'false'); };
  const tB = btn('▶ Target', () => target && sound('t'), 'btn big', { 'aria-pressed': 'false' }), yB = btn('▶ Yours', () => sound('y'), 'btn big', { 'aria-pressed': 'false' });
  const slider = UI.slider({ label: 'Your pitch', min: 50, max: 2000, step: .1, unit: 'Hz', log: true, value: mine, onInput: v => { mine = v; if (which === 'y') synth.retune(id, 0, { freq: v, glide: 0 }); } });
  const newT = () => { stop(); locked = false; target = 80 * Math.pow(15, Math.random()); if (round >= 5) { round = 0; total = 0; } status.textContent = 'Round ' + (round + 1) + ' of 5. Flip between Target and Yours.'; sound('t'); };
  const lock = () => {
    if (!target || locked) return; locked = true; stop(); const c = cents(mine, target), sc = Math.max(0, Math.round(100 - Math.abs(c) / 3)); round++; total += sc;
    const oct = Math.round(c / 1200);
    status.textContent = 'Target ' + fmt(target, 'Hz') + ' (' + noteName(Math.round(ftom(target))) + ') · you ' + fmt(mine, 'Hz') + ' · ' + Math.abs(Math.round(c)) + ' cents ' + (c > 0 ? 'sharp' : 'flat') + (Math.abs(oct) >= 1 ? ' — about ' + Math.abs(oct) + ' octave' + (Math.abs(oct) > 1 ? 's' : '') + ' off: ears often mix up octaves at first' : '') + ' · +' + sc;
    sb.set('s', 'Round ' + round + '/5 · ' + total);
    if (round === 5) { const avg = Math.round(total / 5), nb = best('hz', avg); status.textContent += ' · Final ' + avg + (nb ? ' · new best!' : ''); app().xp(Math.round(avg / 4), 'Hz Hunter'); }
  };
  el.append(sb, status, h('figure', { class: 'view' }, cv), slider, h('div', { class: 'row' }, btn('New target', newT, 'btn primary'), btn('🔒 Lock in', lock, 'btn')), h('p', { class: 'hint' }, '100 cents = one semitone (one piano key). Under 10 cents is hard to hear; trained ears get to about 5.'));
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock row' }, tB, yB)));
  sb.set('s', 'Round 0/5');
  return Object.assign({ el }, done(disposers, () => { stop(); synth.dispose(); }));
}

/* ================= Cutoff Hunter ================= */
function cutoff() {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  const synth = new A.Synth(out, { wave: 'sawtooth', cutoff: 1000, q: 3, keytrack: 0, a: .01, s: 1, r: .1, level: .55 });
  let target = 0, mine = 1000, which = null, id = null, locked = false, round = 0, total = 0;
  const el = h('div', { class: 'game' }), sb = scoreBar(), status = h('p', { class: 'status big' }, 'A sawtooth at 110 Hz through a low-pass filter. Find the cutoff.');
  const cv = h('canvas', { class: 'cv' }), fT = A.nodes.biquad('lowpass', 1000, 3), fM = A.nodes.biquad('lowpass', 1000, 3);
  const plot = V.plot(cv, (c, w, hh) => { fM.frequency.value = mine; V.response(c, w, hh, [fM], { color: V.C.mint }); if (locked) { fT.frequency.value = target; V.response(c, w, hh, [fT], { color: V.C.amber, fill: false }); } V.label(c, 'green = your filter' + (locked ? ' · amber = target' : ''), 6, hh - 6); }); plot.live = true; disposers.push(V.add(plot));
  const specC = h('canvas', { class: 'cv' }); disposers.push(V.add(V.spectrum(specC, () => an, { fundamental: () => 110 })));
  const stop = () => { if (id) synth.noteOff(id); id = null; which = null; tB.setAttribute('aria-pressed', 'false'); yB.setAttribute('aria-pressed', 'false'); };
  const sound = w => { if (which === w) return stop(); stop(); which = w; synth.set('cutoff', w === 't' ? target : mine); id = synth.noteOn(45); tB.setAttribute('aria-pressed', String(w === 't')); yB.setAttribute('aria-pressed', String(w === 'y')); };
  const tB = btn('▶ Target', () => target && sound('t'), 'btn big', { 'aria-pressed': 'false' }), yB = btn('▶ Yours', () => sound('y'), 'btn big', { 'aria-pressed': 'false' });
  el.append(sb, status, h('div', { class: 'views two' }, h('figure', { class: 'view' }, cv, h('figcaption', null, 'Filter curves')), h('figure', { class: 'view' }, specC, h('figcaption', null, 'Spectrum of whatever is playing'))),
    UI.slider({ label: 'Your cutoff', min: 120, max: 9000, step: 1, unit: 'Hz', log: true, value: mine, onInput: v => { mine = v; if (which === 'y') synth.set('cutoff', v); } }),
    h('div', { class: 'row' }, btn('New target', () => { stop(); locked = false; target = 180 * Math.pow(35, Math.random()); if (round >= 5) { round = 0; total = 0; } status.textContent = 'Round ' + (round + 1) + ' of 5'; sound('t'); }, 'btn primary'),
      btn('🔒 Lock in', () => { if (!target || locked) return; locked = true; stop(); const o = Math.abs(Math.log2(mine / target)), sc = Math.max(0, Math.round(100 - o * 100)); round++; total += sc; status.textContent = 'Target ' + fmt(target, 'Hz') + ' · you ' + fmt(mine, 'Hz') + ' · ' + o.toFixed(2) + ' octaves off · +' + sc; sb.set('s', 'Round ' + round + '/5 · ' + total); if (round === 5) { const avg = Math.round(total / 5), nb = best('cutoff', avg); status.textContent += ' · Final ' + avg + (nb ? ' · new best!' : ''); app().xp(Math.round(avg / 4), 'Cutoff Hunter'); } }, 'btn')),
    h('p', { class: 'hint' }, 'Listen for which harmonics are still there: low cutoff = muffled "oo", high = buzzy "ee". The resonance bump makes the cutoff easier to hear.'));
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock row' }, tB, yB)));
  sb.set('s', 'Round 0/5');
  return Object.assign({ el }, done(disposers, () => { stop(); synth.dispose(); }));
}

/* ================= Envelope Match ================= */
function env() {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  const synth = new A.Synth(out, { wave: 'sawtooth', cutoff: 2600, q: 1, level: .6 });
  const SHAPES = [{ a: .003, d: .25, s: 0, r: .2 }, { a: .6, d: .4, s: .8, r: 1.2 }, { a: .005, d: .1, s: 1, r: .05 }, { a: .01, d: .9, s: .3, r: .6 }, { a: .25, d: .2, s: .6, r: .3 }, { a: .002, d: 1.6, s: 0, r: 1.4 }];
  let target = null, mine = { a: .05, d: .3, s: .6, r: .3 }, locked = false, round = 0, total = 0;
  const el = h('div', { class: 'game' }), sb = scoreBar(), status = h('p', { class: 'status big' }, 'Hear the target note (held one second), then copy its envelope.');
  const cv = h('canvas', { class: 'cv tall' });
  const shape = (e, t) => { const hold = 1; if (t < e.a) return t / e.a; if (t < hold) { const td = t - e.a; return e.s + (1 - e.s) * Math.exp(-td / Math.max(.003, e.d / 4)); } const lv = hold < e.a ? hold / e.a : e.s + (1 - e.s) * Math.exp(-(hold - e.a) / Math.max(.003, e.d / 4)); return lv * Math.exp(-(t - hold) / Math.max(.003, e.r / 4)); };
  const plot = V.plot(cv, (c, w, hh) => { V.grid(c, w, hh, 6, 4); const span = 3; V.curve(c, w, hh, x => shape(mine, x * span) * 1.8 - .9, { color: V.C.mint }); if (locked) V.curve(c, w, hh, x => shape(target, x * span) * 1.8 - .9, { color: V.C.amber }); c.strokeStyle = V.C.grid2; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(w / span, 0); c.lineTo(w / span, hh); c.stroke(); c.setLineDash([]); V.label(c, 'key released here', w / span + 4, 12, V.C.dim); V.label(c, 'green = yours' + (locked ? ' · amber = target' : '') + ' · 3 seconds', 6, hh - 6); }); disposers.push(V.add(plot));
  const playE = e => { synth.set(e); synth.play(45, 1); };
  const ctl = (k, label, min, max, log, unit) => UI.slider({ label, min, max, step: .001, log, unit, value: mine[k], onInput: v => { mine[k] = v; plot.mark(); } });
  el.append(sb, status, h('figure', { class: 'view' }, cv), ctl('a', 'Attack', .001, 2, true, 's'), ctl('d', 'Decay', .01, 2, true, 's'), ctl('s', 'Sustain', 0, 1, false, '%'), ctl('r', 'Release', .01, 3, true, 's'),
    h('div', { class: 'row' }, btn('New target', () => { target = Object.assign({}, pick(SHAPES)); Object.keys(target).forEach(k => { if (k !== 's') target[k] *= .7 + Math.random() * .6; }); locked = false; plot.mark(); if (round >= 5) { round = 0; total = 0; } status.textContent = 'Round ' + (round + 1) + ' of 5'; playE(target); }, 'btn primary'),
      btn('🔒 Lock in', () => { if (!target || locked) return; locked = true; plot.mark(); let pen = 0; for (const k of ['a', 'd', 'r']) pen += 25 * Math.min(1, Math.abs(Math.log2(mine[k] / target[k])) / 2.5); pen += 25 * Math.min(1, Math.abs(mine.s - target.s) * 2); const sc = Math.round(100 - pen); round++; total += sc; status.textContent = 'Target A ' + fmt(target.a, 's') + ' D ' + fmt(target.d, 's') + ' S ' + Math.round(target.s * 100) + '% R ' + fmt(target.r, 's') + ' · +' + sc; sb.set('s', 'Round ' + round + '/5 · ' + total); if (round === 5) { const avg = Math.round(total / 5), nb = best('env', avg); status.textContent += ' · Final ' + avg + (nb ? ' · new best!' : ''); app().xp(Math.round(avg / 4), 'Envelope Match'); } }, 'btn')));
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock row' }, btn('▶ Target', () => target && playE(target), 'btn big'), btn('▶ Yours', () => playE(mine), 'btn big'))));
  sb.set('s', 'Round 0/5');
  return Object.assign({ el }, done(disposers, () => synth.dispose()));
}

/* ================= Pedal ID ================= */
function pedalid() {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  const POOL = ['drive', 'fuzz', 'octave', 'crush', 'wah', 'chorus', 'flanger', 'phaser', 'tremolo', 'vibrato', 'ring', 'delay', 'reverb', 'comp'];
  const SET = { wah: { mode: 1, rate: 1.2 }, delay: { mix: .45 }, reverb: { mix: .5, decay: 3 }, tremolo: { depth: .9 }, ring: { mix: .8 }, comp: { threshold: -40, ratio: 12, makeup: 14 } };
  let chain = null, cur = null, answered = false, rounds = 0, right = 0, running = false, next = 0, beat = 0;
  const el = h('div', { class: 'game' }), sb = scoreBar(), status = h('p', { class: 'status big' }, 'Tap ▶ to hear the riff through a mystery pedal.');
  const optsBox = h('div', { class: 'opts grid2' }), why = h('p', { class: 'why-line' });
  const tick = (now, horizon) => { if (!running || !chain) return; const d = A.DEMO.guitar, spb = 60 / d.bpm; while (next < horizon) { d.notes.forEach(([n, b, l]) => { if (b >= beat && b < beat + .25) A.pluck(n, next + (b - beat) * spb, chain.input, { dur: l * spb * 1.6, velocity: .75 }); }); next += spb / 4; beat = (beat + .25) % 4; } };
  disposers.push(A.clock.add(tick));
  const playBtn = UI.holdButton('▶ Play riff', () => { running = true; next = ctx.currentTime + .05; beat = 0; }, () => { running = false; });
  const bypass = UI.holdButton('Bypass (hear it dry)', () => chain && chain.toggle(0, false), () => chain && chain.toggle(0, true));
  const newRound = () => {
    if (chain) { const old = chain; setTimeout(() => old.dispose(), 3000); }
    cur = pick(POOL); chain = new A.Chain(out, { bpm: 100 }); chain.add(cur, SET[cur] || {}); answered = false; why.textContent = '';
    if (bypass.isOn()) bypass.set(false);
    const choices = shuffle([cur, ...shuffle(POOL.filter(x => x !== cur)).slice(0, 3)]);
    optsBox.replaceChildren(...choices.map(t => btn(A.PEDALS[t].name, e => {
      if (answered) return; answered = true; rounds++; const ok = t === cur; if (ok) right++;
      [...optsBox.children].forEach((b, j) => b.classList.add(choices[j] === cur ? 'right' : b === e.target ? 'wrong' : 'dim'));
      const L = A.PEDAL_LESSONS.find(p => p.tier === 1 && p.pedals[0][0] === cur);
      status.textContent = (ok ? 'Yes: ' : 'It was the ') + A.PEDALS[cur].name + '.'; why.textContent = L ? L.what : '';
      sb.set('s', right + ' / ' + rounds);
      if (rounds === 10) { const pct = right * 10, nb = best('pedalid', pct); status.textContent += ' Score ' + pct + '%' + (nb ? ' · new best!' : ''); app().xp(Math.round(pct / 4), 'Pedal ID'); rounds = 0; right = 0; }
    }, 'opt')));
    status.textContent = 'Which pedal is on?'; if (!playBtn.isOn()) playBtn.set(true);
  };
  el.append(sb, status, h('div', { class: 'row' }, btn('New pedal', newRound, 'btn primary big')), optsBox, why, scopeView(an, disposers, 'Oscilloscope · after the pedal', 30),
    h('p', { class: 'hint' }, 'Clues: clipping pedals change the wave\'s shape; modulation pedals make it move in a cycle; time pedals add copies after the note.'));
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock row' }, playBtn, bypass)));
  sb.set('s', '0 / 0');
  return Object.assign({ el }, done(disposers, () => { running = false; chain && setTimeout(() => chain.dispose(), 2500); }));
}

/* ================= Patch Match ================= */
function match() {
  const ctx = A.core.ctx, disposers = [], { out, an } = rig(disposers);
  const Q = A.TRANSLATOR.filter(q => ['source', 'colour', 'shape', 'motion'].includes(q.key)).map(q => ({ key: q.key, q: q.q, opts: q.opts.filter(o => ['pure', 'soft', 'hollow', 'buzzy', 'dark', 'warm', 'bright', 'vowel', 'pluck', 'steady', 'swell', 'ring', 'still', 'vibrato', 'wobble', 'pulse'].includes(o[0])) }));
  const build = choice => { const p = Object.assign({}, A.DEFAULTS, { level: .6, keytrack: .4 }); for (const q of Q) Object.assign(p, q.opts.find(o => o[0] === choice[q.key])[2]); return p; };
  const synth = new A.Synth(out, {});
  let target = null, mine = Object.fromEntries(Q.map(q => [q.key, q.opts[0][0]])), round = 0, total = 0, locked = false;
  const el = h('div', { class: 'game' }), sb = scoreBar(), status = h('p', { class: 'status big' }, 'Tap New mystery, then rebuild the sound.');
  const phrase = p => { synth.allOff(); synth.set(p); const t = ctx.currentTime + .05; [45, 52, 48].forEach((n, i) => synth.play(n, .55, { time: t + i * .7 })); };
  const segs = Q.map(q => UI.segmented({ label: q.q, options: q.opts.map(o => [o[0], o[1]]), value: mine[q.key], onInput: v => { mine[q.key] = v; } }));
  const result = h('ul', { class: 'plain result' });
  el.append(sb, status, h('div', { class: 'row' }, btn('New mystery', () => { target = Object.fromEntries(Q.map(q => [q.key, pick(q.opts)[0]])); locked = false; result.replaceChildren(); if (round >= 4) { round = 0; total = 0; } status.textContent = 'Round ' + (round + 1) + ' of 4'; phrase(build(target)); }, 'btn primary'),
    btn('🔒 Lock in', () => {
      if (!target || locked) return; locked = true; let sc = 0;
      result.replaceChildren(...Q.map(q => { const ok = mine[q.key] === target[q.key], o = q.opts.find(x => x[0] === target[q.key]); if (ok) sc += 25; return h('li', { class: ok ? 'ok' : 'bad' }, (ok ? '✓ ' : '✗ ') + q.q + ': ' + o[1] + ' — ' + o[3]); }));
      round++; total += sc; status.textContent = '+' + sc; sb.set('s', 'Round ' + round + '/4 · ' + total);
      if (round === 4) { const avg = Math.round(total / 4), nb = best('match', avg); status.textContent += ' · Final ' + avg + (nb ? ' · new best!' : ''); app().xp(Math.round(avg / 3), 'Patch Match'); }
    }, 'btn')), ...segs, result, scopeView(an, disposers, 'Oscilloscope'));
  el.append(h('div', { class: 'dock-wrap' }, h('div', { class: 'dock row' }, btn('▶ Mystery', () => target && phrase(build(target)), 'btn big'), btn('▶ Yours', () => phrase(build(mine)), 'btn big'))));
  sb.set('s', 'Round 0/4');
  return Object.assign({ el }, done(disposers, () => synth.dispose()));
}

/* ================= Flashcards (Leitner: missed cards return until cleared) ================= */
function cards() {
  const st = S(); st.cards = st.cards || {};
  const all = A.GLOSSARY.map(([term, def]) => ({ term, def }));
  let mode = 'recall', queue = [], cur = null, cleared = 0, missed = 0, sessionSize = 12;
  const el = h('div', { class: 'game cards' }), sb = scoreBar(), stage = h('div', { class: 'flash' });
  const boxes = () => { const c = [0, 0, 0, 0, 0, 0]; all.forEach(x => { c[Math.min(5, st.cards[x.term] || 0)]++; }); return c; };
  const boxBar = h('p', { class: 'hint' });
  const paintBoxes = () => { const b = boxes(); boxBar.textContent = 'Leitner boxes · new ' + b[0] + ' · 1: ' + b[1] + ' · 2: ' + b[2] + ' · 3: ' + b[3] + ' · 4: ' + b[4] + ' · mastered ' + b[5]; };
  function startSession() {
    const order = shuffle(all).sort((a, b) => (st.cards[a.term] || 0) - (st.cards[b.term] || 0));
    queue = order.slice(0, sessionSize); cleared = 0; missed = 0; next();
  }
  function grade(ok) {
    if (ok) { st.cards[cur.term] = Math.min(5, (st.cards[cur.term] || 0) + 1); cleared++; }
    else { st.cards[cur.term] = 1; missed++; queue.splice(Math.min(queue.length, 3), 0, cur); }   // comes back 3 cards later
    app().save(); paintBoxes(); next();
  }
  function next() {
    sb.set('s', 'Left ' + queue.length + ' · cleared ' + cleared + ' · misses ' + missed);
    cur = queue.shift();
    if (!cur) { stage.replaceChildren(h('h3', null, 'Deck cleared!'), h('p', null, cleared + ' cards, ' + missed + ' misses. Every miss came back until you got it.'), btn('Another 12', startSession, 'btn primary big')); app().xp(20, 'flashcards cleared'); best('cards', boxes()[5]); return; }
    if (mode === 'recall') {
      const back = h('p', { class: 'back', hidden: true }, cur.def), gradeRow = h('div', { class: 'row', hidden: true }, btn('✗ Missed', () => grade(false), 'btn danger big'), btn('✓ Knew it', () => grade(true), 'btn primary big'));
      stage.replaceChildren(h('h3', { class: 'front' }, cur.term), back, btn('Show answer', e => { back.hidden = false; gradeRow.hidden = false; e.target.remove(); }, 'btn big'), gradeRow);
    } else {
      const choices = shuffle([cur, ...shuffle(all.filter(x => x !== cur)).slice(0, 3)]); let answered = false;
      const ob = choices.map(c => btn(c.term, e => { if (answered) return; answered = true; const ok = c === cur; ob.forEach((b, j) => b.classList.add(choices[j] === cur ? 'right' : b === e.target ? 'wrong' : 'dim')); setTimeout(() => grade(ok), ok ? 600 : 1500); }, 'opt'));
      stage.replaceChildren(h('p', { class: 'front def' }, cur.def), h('div', { class: 'opts' }, ob));
    }
  }
  el.append(sb, UI.segmented({ label: 'Card style', options: [['recall', 'Term → say it, then check'], ['pick', 'Definition → pick the term']], value: mode, onInput: v => { mode = v; startSession(); } }), stage, boxBar);
  paintBoxes(); startSession();
  return { el, dispose() { } };
}
A.games.list = GAMES;
})();
