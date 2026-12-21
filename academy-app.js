/* Phase Salvage Academy · screens: path, lessons, pedal school, progress, syllabus, listening, glossary. */
(function () {
'use strict';
const A = window.PSA, UI = A.ui, { h, btn } = UI, { clamp } = A.util;
const app = A.app = {};

/* ---------- progress ---------- */
const KEY = 'psa:progress:v1';
const blank = { xp: 0, done: {}, tasks: {}, quiz: {}, best: {}, flags: {}, streak: { day: '', n: 0 }, cards: {}, ad01: {}, patches: [], drumSlots: [], seen: {} };
let S; try { S = Object.assign({}, blank, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = Object.assign({}, blank); }
app.S = S;
let saveT = 0;
app.save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { UI.toast('Could not save progress on this device.'); } }, 200); };
const LEVELS = [[0, 'Bench Hand'], [150, 'Signal Tracer'], [400, 'Patch Apprentice'], [800, 'Filter Whisperer'], [1300, 'Modulation Mechanic'], [2000, 'Radiophonic'], [3000, 'Sound Designer'], [4500, 'Wizard of the Wiggle']];
app.level = () => { let l = LEVELS[0], next = null; for (let i = 0; i < LEVELS.length; i++) if (S.xp >= LEVELS[i][0]) { l = LEVELS[i]; next = LEVELS[i + 1]; } return { name: l[1], next }; };
app.xp = (n, why) => {
  S.xp += n; app.save(); UI.toast('+' + n + ' XP · ' + why);
  const today = new Date().toISOString().slice(0, 10);
  if (S.streak.day !== today) { const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10); S.streak.n = S.streak.day === y ? S.streak.n + 1 : 1; S.streak.day = today; }
  app.renderTop();
};
app.flag = k => { if (!S.flags[k]) { S.flags[k] = true; app.save(); } };

/* ---------- shell ---------- */
const TABS = [['path', 'Path', 'Ⅰ'], ['chords', 'Chords', '♯'], ['drone', 'Drone', '∿'], ['pedals', 'Pedals', '◧'], ['games', 'Games', '◆'], ['workshop', 'Tools', '⚒']];
let main, sheet, topXp, current = null;
app.start = function () {
  document.body.append(
    h('header', { class: 'top' },
      h('a', { class: 'back', href: './index.html', title: 'Back to the instrument' }, '‹ Play'),
      h('div', { class: 'brand' }, h('span', null, 'PHASE SALVAGE'), h('small', null, 'ACADEMY')),
      topXp = h('button', { class: 'xp', type: 'button', on: { click: () => go('more/progress') } }),
      btn('☰', () => go('more'), 'menu', { 'aria-label': 'More: syllabus, listening list, glossary, progress' })),
    main = h('main', { id: 'view' }),
    h('nav', { class: 'tabs', 'aria-label': 'Academy sections' }, ...TABS.map(([id, label, ico]) => h('a', { href: '#' + id, 'data-tab': id }, h('i', null, ico), h('span', null, label)))),
    sheet = h('div', { class: 'sheet', hidden: true }));
  app.renderTop();
  window.addEventListener('hashchange', route);
  // Unlock audio on the first touch anywhere (iOS needs a gesture).
  const unlock = () => { try { A.audio(); } catch (e) { UI.toast(e.message); } window.removeEventListener('pointerdown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);
  route();
};
app.renderTop = () => { const l = app.level(); topXp.innerHTML = '<b>' + S.xp + ' XP</b><span>' + l.name + (S.streak.n > 1 ? ' · ' + S.streak.n + '-day streak' : '') + '</span>'; };
const go = app.go = path => { if (location.hash === '#' + path) route(); else location.hash = path; };
function closeCurrent() { if (current && current.dispose) { try { current.dispose(); } catch (e) { console.error(e); } } current = null; A.viz.clear(); }
function route() {
  const hash = decodeURIComponent(location.hash.slice(1)) || 'path';
  const [section, id, extra] = hash.split('/');
  closeCurrent();
  document.querySelectorAll('nav.tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.tab === section || (section === 'lesson' && a.dataset.tab === 'path') || (section === 'pedal' && a.dataset.tab === 'pedals') || (section === 'game' && a.dataset.tab === 'games') ? 'page' : 'false'));
  const sheetView = ['lesson', 'pedal', 'game', 'tool'].includes(section);
  sheet.hidden = !sheetView; document.body.classList.toggle('sheet-open', sheetView);
  const target = sheetView ? sheet : main;
  main.replaceChildren(); sheet.replaceChildren(); target.scrollTop = 0; window.scrollTo(0, 0);
  const screens = { path: pathScreen, pedals: pedalsScreen, drone: () => A.drone.screen(), chords: () => A.chords.screen(), games: () => A.games.menu(), workshop: () => A.workshop.screen(), more: moreScreen, lesson: lessonSheet, pedal: pedalSheet, game: () => A.games.open(id, extra), tool: () => A.workshop.open(id, extra) };
  const make = screens[section] || pathScreen;
  try { current = make(id, extra) || null; } catch (e) { console.error(e); current = { el: h('p', { class: 'err' }, 'Something went wrong: ' + e.message) }; }
  if (current && current.el) target.append(current.el);
}
app.sheetHeader = (title, sub, back) => h('div', { class: 'sheet-head' }, btn('‹', () => (back ? go(back) : history.length > 1 ? history.back() : go('path')), 'close', { 'aria-label': 'Back' }), h('div', null, h('h2', null, title), sub ? h('p', null, sub) : null));

/* ---------- path ---------- */
function pathScreen() {
  const el = h('div', { class: 'screen path' });
  const total = A.LESSONS.length, done = A.LESSONS.filter(l => S.done[l.id]).length;
  el.append(h('section', { class: 'hero' },
    h('h1', null, 'Learn synthesis by ear, eye and thumb'),
    h('p', null, 'Eight stages in the order university sound-synthesis courses teach them, from "what is a Hz?" to designing sounds from your head. Every lesson has a live scope and spectrum, something to play, a reason it sounds that way, and records to look up.'),
    h('div', { class: 'meter' }, h('i', { style: 'width:' + (done / total * 100) + '%' })), h('small', null, done + ' of ' + total + ' lessons · go in any order'),
    h('div', { class: 'row' }, btn('What is this field called? →', () => go('more/syllabus'), 'chip'), btn('Listening list →', () => go('more/listen'), 'chip'))));
  for (const st of A.STAGES) {
    const lessons = A.LESSONS.filter(l => l.stage === st.id), sdone = lessons.filter(l => S.done[l.id]).length;
    el.append(h('section', { class: 'stage' },
      h('div', { class: 'stage-head' }, h('b', null, 'Stage ' + st.id), h('h2', null, st.name), h('span', null, st.tag + ' · ' + sdone + '/' + lessons.length)),
      h('div', { class: 'cards' }, ...lessons.map(l => h('a', { class: 'card' + (S.done[l.id] ? ' done' : ''), href: '#lesson/' + l.id },
        h('b', null, l.title), h('span', null, l.sub), S.done[l.id] ? h('i', { class: 'tick' }, '✓') : null)))));
  }
  el.append(h('section', { class: 'stage' }, h('div', { class: 'stage-head' }, h('b', null, 'Then'), h('h2', null, 'Pedal School'), h('span', null, 'one pedal · pairs · whole boards')), h('div', { class: 'cards' }, h('a', { class: 'card', href: '#pedals' }, h('b', null, 'Open the Pedal School'), h('span', null, '18 pedals with the WHY, 10 pairs, 8 classic chains')))));
  return { el };
}

/* ---------- a lesson ---------- */
function listenList(items) {
  if (!items || !items.length) return null;
  return h('div', { class: 'listen' }, h('h3', null, '🎧 Listen for it'), ...items.map(r => h('div', { class: 'ref' },
    h('b', null, r.who), h('span', null, '“' + r.song + '”' + (r.year ? ' · ' + r.year : '')), h('p', null, r.what),
    h('a', { href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(r.who.replace(/\(.*?\)/g, '') + ' ' + r.song), target: '_blank', rel: 'noopener' }, 'Search for it ↗'))));
}
app.listenList = listenList;
function quizBlock(lesson, onAllRight) {
  const box = h('div', { class: 'quiz' }, h('h3', null, '✎ Quick check'));
  let right = 0;
  lesson.quiz.forEach((q, qi) => {
    const fb = h('p', { class: 'fb' });
    const opts = q.o.map((o, oi) => btn(o, () => {
      if (box.dataset['q' + qi]) return;
      const ok = oi === q.a; box.dataset['q' + qi] = '1';
      opts.forEach((b, j) => b.classList.add(j === q.a ? 'right' : j === oi ? 'wrong' : 'dim'));
      fb.textContent = (ok ? 'Yes. ' : 'Not quite. ') + q.why;
      const key = lesson.id + ':' + qi;
      if (ok && !S.quiz[key]) { S.quiz[key] = true; app.xp(10, 'quiz'); }
      if (ok) right++;
      if (right === lesson.quiz.length) onAllRight();
    }, 'opt'));
    box.append(h('div', { class: 'q' }, h('p', null, q.q), h('div', { class: 'opts' }, opts), fb));
  });
  return box;
}
function lessonSheet(id) {
  const lesson = A.LESSONS.find(l => l.id === id); if (!lesson) return pathScreen();
  const st = A.STAGES[lesson.stage];
  const el = h('div', { class: 'lesson' });
  el.append(app.sheetHeader(lesson.title, 'Stage ' + st.id + ' · ' + st.name + ' — ' + lesson.sub, 'path'));
  // predict first (Socratic)
  const reveal = h('p', { class: 'answer', hidden: true }, lesson.predict.a);
  el.append(h('div', { class: 'predict' }, h('b', null, 'Predict first'), h('p', null, lesson.predict.q), btn('Show the answer', e => { reveal.hidden = false; e.target.remove(); }, 'chip'), reveal));
  el.append(h('div', { class: 'body', html: lesson.body.join('') }));
  // the lab
  let bench = null, history = [], tasksEl = null;
  if (lesson.lab) {
    bench = UI.bench(lesson.lab, { flags: S.flags, best: S.best, go, onChange: s => { checkTasks(s); } });
    const undo = btn('↶ Undo', () => { const snap = history.pop(); if (snap) { bench.restore(snap); UI.toast('Undid last change'); } else UI.toast('Nothing to undo'); }, 'mini');
    const reset = btn('Reset', () => { history.push(bench.patchSnapshot()); bench.restore({ p: Object.assign({}, A.DEFAULTS, lesson.lab.patch || {}), pedals: (lesson.lab.pedals || []).map(([t, v]) => [t, Object.assign({}, Object.fromEntries(Object.entries(A.PEDALS[t].params).map(([k, s]) => [k, s[4]])), v || {})]) }); }, 'mini');
    const send = bench.synth ? btn('Send sound to Play ›', () => app.sendToPlay(bench.synth.p, bench.chain ? bench.chain.pedals : [], 'Academy · ' + lesson.title), 'mini') : null;
    el.append(h('div', { class: 'lab' }, h('div', { class: 'lab-head' }, h('h3', null, '⚗ Lab'), undo, reset, send), bench));
    // snapshot for undo whenever the student lifts off a control
    let last = JSON.stringify(bench.patchSnapshot());
    bench.addEventListener('change', () => { const now = JSON.stringify(bench.patchSnapshot()); if (now !== last) { history.push(JSON.parse(last)); if (history.length > 50) history.shift(); last = now; } });
    bench.addEventListener('pointerup', () => setTimeout(() => { const now = JSON.stringify(bench.patchSnapshot()); if (now !== last) { history.push(JSON.parse(last)); last = now; } }, 30));
  }
  el.append(h('div', { class: 'why' }, h('h3', null, 'Why it sounds that way'), h('p', { html: lesson.why })));
  if (lesson.tasks.length) {
    tasksEl = h('ul', { class: 'tasks' }, ...lesson.tasks.map((t, i) => h('li', { class: S.tasks[lesson.id + ':' + i] ? 'ok' : '' }, h('i'), h('span', null, t.t))));
    el.append(h('div', { class: 'taskbox' }, h('h3', null, '☐ Try it'), tasksEl));
  }
  el.append(listenList(lesson.listen));
  el.append(h('div', { class: 'analog' }, h('h3', null, '⏚ On the bench (analog circuits)'), h('p', { html: lesson.analog })));
  const finish = () => { if (!S.done[lesson.id]) { S.done[lesson.id] = true; app.xp(50, 'lesson complete'); doneBtn.textContent = '✓ Lesson complete'; } };
  el.append(quizBlock(lesson, () => { }));
  const next = A.LESSONS[A.LESSONS.indexOf(lesson) + 1];
  const doneBtn = btn(S.done[lesson.id] ? '✓ Lesson complete' : 'Mark complete', finish, 'btn');
  el.append(h('div', { class: 'row end' }, doneBtn, next ? btn('Next: ' + next.title + ' ›', () => { finish(); go('lesson/' + next.id); }, 'btn primary') : btn('On to the Pedal School ›', () => { finish(); go('pedals'); }, 'btn primary')));
  if (bench && bench.dock.childNodes.length) el.append(h('div', { class: 'dock-wrap' }, bench.dock));
  function checkTasks(s) {
    if (!tasksEl) return;
    lesson.tasks.forEach((t, i) => {
      const key = lesson.id + ':' + i; let ok = false;
      try { ok = !!t.check(s); } catch (e) { ok = false; }
      if (ok && !S.tasks[key]) { S.tasks[key] = true; tasksEl.children[i].classList.add('ok'); app.xp(10, 'task done'); if (lesson.tasks.every((_, j) => S.tasks[lesson.id + ':' + j])) UI.toast('All tasks done. Take the quick check below.'); }
    });
  }
  const poll = setInterval(() => bench && checkTasks(bench.state), 400);
  return { el, dispose() { clearInterval(poll); bench && bench.dispose(); } };
}

/* ---------- pedal school ---------- */
function pedalsScreen() {
  const el = h('div', { class: 'screen' });
  el.append(h('section', { class: 'hero' }, h('h1', null, 'Pedal School'),
    h('p', null, 'Beginner: one pedal at a time: what it does, where it\'s used, how it works, and WHY it sounds like that, with a picture of the reason. Intermediate: pairs, and why order matters. Advanced: three or more pedals, the way records were made.'),
    h('p', { class: 'hint' }, 'Every pedal here also works on the riff, the drums, a held drone or your own microphone (headphones on).')));
  for (const [tier, name, tag] of [[1, 'Beginner', 'one pedal'], [2, 'Intermediate', 'pairs: does order matter?'], [3, 'Advanced', 'three or more']]) {
    const list = A.PEDAL_LESSONS.filter(p => p.tier === tier);
    el.append(h('section', { class: 'stage' }, h('div', { class: 'stage-head' }, h('b', null, name), h('h2', null, tag), h('span', null, list.filter(p => S.done[p.id]).length + '/' + list.length)),
      h('div', { class: 'cards pedals' }, ...list.map(p => {
        const cols = p.pedals.map(([t]) => A.PEDALS[t].color);
        return h('a', { class: 'card stompcard' + (S.done[p.id] ? ' done' : ''), href: '#pedal/' + p.id, style: '--c:' + cols[0] },
          h('div', { class: 'leds' }, ...cols.map(c => h('i', { style: 'background:' + c }))), h('b', null, p.title), h('span', null, p.pedals.map(([t]) => A.PEDALS[t].name).join(' → ')), S.done[p.id] ? h('i', { class: 'tick' }, '✓') : null);
      }))));
  }
  return { el };
}
function pedalSheet(id) {
  const L = A.PEDAL_LESSONS.find(p => p.id === id); if (!L) return pedalsScreen();
  const el = h('div', { class: 'lesson' });
  el.append(app.sheetHeader(L.title, ['', 'Beginner · one pedal', 'Intermediate · a pair', 'Advanced · a chain'][L.tier], 'pedals'));
  const views = [...new Set(L.pedals.flatMap(([t]) => A.PEDALS[t].views))].slice(0, L.tier === 1 ? 3 : 2);
  if (L.tier > 1 && !views.includes('history')) views.push('history');
  const bench = UI.bench({ mode: 'pedal', source: L.source, pedals: L.pedals, views, ms: 25, seconds: 4, bpm: L.bpm, patch: { wave: 'sawtooth', cutoff: 6000, a: .01, s: 1, r: .1 }, freq: 110 }, { onChange: s => { if (L.tier === 2 && s.swapped >= 2 && !S.tasks[L.id]) { S.tasks[L.id] = true; app.xp(15, 'heard both orders'); } } });
  if (L.tier === 1) {
    const d = A.PEDALS[L.pedals[0][0]];
    el.append(h('div', { class: 'facts' },
      h('div', null, h('b', null, 'What it does'), h('p', null, L.what)),
      h('div', null, h('b', null, 'Where it\'s used'), h('p', null, L.use)),
      h('div', null, h('b', null, 'How it works'), h('p', null, L.how))));
    el.append(h('div', { class: 'lab' }, h('div', { class: 'lab-head' }, h('h3', { style: 'color:' + d.color }, '◧ ' + d.name)), bench));
    el.append(h('div', { class: 'why big' }, h('h3', null, 'WHY it sounds like that'), h('p', null, L.why)));
    el.append(h('div', { class: 'taskbox' }, h('h3', null, '☐ Try it'), h('ul', { class: 'tasks plain' }, ...L.tryit.map(t => h('li', null, t)))));
  } else {
    el.append(h('div', { class: 'predict' }, h('b', null, 'Listen for'), h('p', null, L.question)));
    el.append(h('div', { class: 'lab' }, h('div', { class: 'lab-head' }, h('h3', null, '◧ The chain')), bench));
    const why = h('div', { class: 'why big', hidden: true }, h('h3', null, 'WHY'), h('p', { html: L.why }));
    el.append(btn('I listened: explain it', e => { why.hidden = false; e.target.remove(); }, 'btn'), why);
  }
  el.append(listenList(L.listen));
  const doneBtn = btn(S.done[L.id] ? '✓ Done' : 'Mark done', () => { if (!S.done[L.id]) { S.done[L.id] = true; app.xp(40, 'pedal lesson'); doneBtn.textContent = '✓ Done'; } }, 'btn');
  const list = A.PEDAL_LESSONS, next = list[list.indexOf(L) + 1];
  el.append(h('div', { class: 'row end' }, doneBtn, bench.synth || bench.chain ? btn('Send pedals to Play ›', () => app.sendToPlay(null, bench.chain.pedals, 'Academy · ' + L.title), 'btn') : null, next ? btn('Next: ' + next.title + ' ›', () => go('pedal/' + next.id), 'btn primary') : null));
  el.append(h('div', { class: 'dock-wrap' }, bench.dock));
  return { el, dispose() { bench.dispose(); } };
}

/* ---------- more: syllabus, listening, glossary, progress ---------- */
function moreScreen(id) {
  const el = h('div', { class: 'screen more' });
  const tabs = [['syllabus', 'Syllabus'], ['listen', 'Listening list'], ['glossary', 'Glossary'], ['progress', 'Progress']];
  const page = id || 'syllabus';
  el.append(h('div', { class: 'seg wide' }, ...tabs.map(([k, t]) => h('a', { class: 'seg-b', href: '#more/' + k, 'aria-pressed': String(k === page) }, t))));
  if (page === 'syllabus') {
    const Y = A.SYLLABUS;
    el.append(h('section', { class: 'card-flat', html: Y.name }));
    el.append(h('h2', null, 'How formal study progresses'), h('ol', { class: 'timeline' }, ...Y.stages.map(([n, t, d]) => h('li', null, h('b', null, (n === 'P' ? 'Pedals' : 'Stage ' + n) + ' · ' + t), h('p', null, d)))));
    el.append(h('h2', null, 'Books worth owning'), h('ul', { class: 'plain' }, ...Y.books.map(([b, w]) => h('li', null, h('b', null, b), ' — ' + w))));
    el.append(h('h2', null, 'Sources for this syllabus'), h('ul', { class: 'plain' }, ...Y.sources.map(([t, u]) => h('li', null, h('a', { href: u, target: '_blank', rel: 'noopener' }, t)))));
  } else if (page === 'listen') {
    const all = [];
    A.LESSONS.forEach(l => (l.listen || []).forEach(r => all.push(Object.assign({ from: '#lesson/' + l.id, fromName: l.title }, r))));
    A.PEDAL_LESSONS.forEach(l => (l.listen || []).forEach(r => all.push(Object.assign({ from: '#pedal/' + l.id, fromName: l.title }, r))));
    const seen = new Set(), uniq = all.filter(r => { const k = r.who + r.song; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => (a.year || 0) - (b.year || 0));
    el.append(h('p', { class: 'hint' }, uniq.length + ' recordings, oldest first. Each links back to the lesson that explains the sound.'));
    el.append(h('div', { class: 'listen' }, ...uniq.map(r => h('div', { class: 'ref' }, h('b', null, (r.year || '') + ' · ' + r.who), h('span', null, '“' + r.song + '”'), h('p', null, r.what), h('div', { class: 'row' }, h('a', { href: r.from }, '→ ' + r.fromName), h('a', { href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(r.who.replace(/\(.*?\)/g, '') + ' ' + r.song), target: '_blank', rel: 'noopener' }, 'Search ↗'))))));
  } else if (page === 'glossary') {
    el.append(h('div', { class: 'row' }, btn('Drill these as flashcards ›', () => go('game/cards'), 'btn primary')));
    el.append(h('dl', { class: 'gloss' }, ...A.GLOSSARY.flatMap(([t, d]) => [h('dt', null, t), h('dd', null, d)])));
  } else {
    const l = app.level(), lessons = A.LESSONS.filter(x => S.done[x.id]).length, peds = A.PEDAL_LESSONS.filter(x => S.done[x.id]).length;
    el.append(h('section', { class: 'card-flat' }, h('h2', null, S.xp + ' XP · ' + l.name), l.next ? h('p', null, (l.next[0] - S.xp) + ' XP to ' + l.next[1]) : h('p', null, 'Top rank.'),
      h('p', null, lessons + '/' + A.LESSONS.length + ' lessons · ' + peds + '/' + A.PEDAL_LESSONS.length + ' pedal lessons · streak ' + S.streak.n + ' day' + (S.streak.n === 1 ? '' : 's')),
      h('h3', null, 'Best scores'), h('ul', { class: 'plain' }, ...Object.entries(S.best).map(([k, v]) => h('li', null, k + ': ' + v))),
      h('h3', null, 'Saved sounds'), h('ul', { class: 'plain' }, ...(S.patches.length ? S.patches.map(pp => h('li', null, pp.name, ' ', btn('Send to Play', () => app.sendToPlay(pp.p, [], pp.name), 'mini'))) : [h('li', null, 'Save sounds from the Sound Translator.')])),
      h('div', { class: 'row' }, btn('Reset all progress', async () => { if (await UI.sure('Erase XP, lesson ticks and scores on this device? Saved sounds and drum patterns stay.', 'Erase')) { const keep = { patches: S.patches, drumSlots: S.drumSlots, ad01: S.ad01 }; Object.keys(S).forEach(k => delete S[k]); Object.assign(S, JSON.parse(JSON.stringify(blank)), keep); app.save(); app.renderTop(); route(); } }, 'btn danger'))));
  }
  return { el };
}

/* ---------- send a sound to Phase Salvage's Play screen ---------- */
app.sendToPlay = function (p, pedals, name) {
  let base = null; try { base = JSON.parse(localStorage.getItem('phase:current-patch') || 'null'); } catch (e) { base = null; }
  const inApp = !window.PSA_STANDALONE;   // the Academy ships inside Phase Salvage, next to index.html
  const old = base && Array.isArray(base.layers) ? base.layers[0] : {};
  const voice = Object.assign({}, old, { name, enabled: true, solo: false });
  if (p) Object.assign(voice, {
    level: clamp(p.level ?? .7, 0, 1), offset: Math.round((p.octave || 0) * 12),
    waveform: { sine: 'sine', triangle: 'triangle', square: 'square', sawtooth: 'sawtooth', pulse: 'square', custom: 'triangle' }[p.wave] || 'sawtooth',
    attack: clamp(p.a, .001, 5), decay: clamp(p.d, .005, 5), sustain: clamp(p.s, 0, 1), release: clamp(p.r, .005, 8),
    cutoff: clamp(p.cutoff, 25, 18000), resonance: clamp(p.q, .5, 15), envAmount: clamp(p.envAmt || 0, 0, 4), filterDecay: clamp(p.fd || .15, .005, 4),
    mono: !!p.mono, legato: true, priority: 'last', glide: clamp(p.glide || 0, 0, 2), glideMode: p.glide > 0 ? 'legato' : 'off', glideCurve: 'exponential',
    unison: clamp(p.unison | 0 || 1, 1, 3), detune: clamp(p.uniDetune || 8, 0, 60), spread: (p.unison || 1) > 1 ? .4 : 0, altPan: 0, pan: clamp(p.pan || 0, -1, 1),
    subMix: clamp(p.sub || 0, 0, 1), subOctave: p.subOct === -2 ? -2 : -1, subWaveform: p.subWave === 'square' ? 'square' : 'sine',
    noise: clamp(p.noise || 0, 0, 1), fm: clamp(p.fmIndex || 0, 0, 5), vibrato: clamp(p.lfoPitch || 0, 0, 100), vibratoRate: clamp(p.lfoRate || 5, .2, 14), phaseReset: true });
  const map = { drive: q => ({ type: 'drive', amount: q.drive, mode: 0, tone: q.tone, mix: q.mix }), fuzz: q => ({ type: 'drive', amount: q.fuzz, mode: 1, tone: q.tone, mix: 1 }),
    comp: q => ({ type: 'compressor', threshold: q.threshold, ratio: q.ratio, attack: q.attack, release: q.release, output: Math.min(18, q.makeup) }),
    eq: q => ({ type: 'eq', low: q.low, mid: q.mid, freq: q.freq, high: q.high }), wah: q => ({ type: 'filter', cutoff: Math.min(7000, 350 * Math.pow(7, q.pos)), resonance: Math.min(13, q.q), env: q.mode === 2 ? q.sens : 0 }),
    env: q => ({ type: 'filter', cutoff: q.freq, resonance: Math.min(13, q.q), env: q.sens }), chorus: q => ({ type: 'chorus', rate: q.rate, depth: q.depth, mix: q.mix }),
    tremolo: q => ({ type: 'tremolo', rate: q.rate, depth: q.depth, shape: q.shape === 2 ? 1 : 0, sync: [0, 2, 1, 1.5, .625, .5, .75, .375, .25][q.sync] || 0 }),
    delay: q => ({ type: 'delay', time: q.time / 1000, feedback: Math.min(.88, q.feedback), mix: q.mix, mode: 0, sync: [0, 2, 1, 1.5, .625, .5, .75, .375, .25][q.sync] || 0 }),
    reverb: q => ({ type: 'reverb', room: q.type >= 2 && q.type !== 5 ? 1 : 0, decay: Math.min(5, q.decay), predelay: Math.min(.24, q.predelay / 1000), mix: q.mix }) };
  const skipped = [];
  const peds = (pedals || []).filter(x => x.on !== false).map(x => { const f = map[x.type]; if (!f) { skipped.push(x.def.name); return null; } return Object.assign({ id: 'academy-' + x.type + '-' + Math.random().toString(36).slice(2, 7), enabled: true }, f(x.p)); }).filter(Boolean);
  if (pedals) voice.pedals = peds;
  const patch = { name, layers: [voice, Object.assign({}, base && base.layers ? base.layers[1] : voice, { enabled: false })], pedals: base && Array.isArray(base.pedals) ? base.pedals : [], linkedDelay: true, bpm: base?.bpm || 100, volume: base?.volume ?? .85, tuning: base?.tuning || 0 };
  try { localStorage.setItem('phase:current-patch', JSON.stringify(patch)); } catch (e) { UI.toast('Could not write to this device\'s storage.'); return; }
  if (!inApp) { UI.toast('Send to Play works inside the Phase Salvage app: open Learn → Academy there.', 3800); return; }
  UI.toast(skipped.length ? 'Sending to Play (Play has no ' + skipped.join(', ') + ' pedal yet)…' : 'Sending to Play…', 1800);
  setTimeout(() => { location.href = './index.html'; }, skipped.length ? 1600 : 500);
};
})();
