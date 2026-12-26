// Phase Salvage · Build: one path from an empty desk to a finished sound. Song, then synth, then arp, then drones.

const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '', a = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; if (a) b.setAttribute('aria-label', a); return b; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
export const STEPS = [['song', 'Song'], ['synth', 'Synth'], ['arp', 'Arp'], ['drones', 'Drones']];
export function setupBuild({ api, extras, recorder, status, sessions }) {
  const host = document.getElementById('song-content'), arpHost = document.getElementById('arp-content'), here = () => document.body.dataset.view; let working = '', trouble = '', heard = null;
  const done = { song: () => !recorder.trackInfo().demo, synth: () => api.edited?.() || api.getPatch().name !== 'Round Bass', arp: () => extras.arpChosen(), drones: () => extras.droneNames().length > 0 };
  // The four steps, the same on every page.
  function bar(on) { const r = el('div', 'steps'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', 'Steps'); STEPS.forEach(([k, n], i) => { const ok = done[k](), b = btn('', () => go(k), k === on ? 'on' : ''); b.dataset.step = k; b.append(el('b', '', ok ? '✓' : String(i + 1)), el('span', '', n)); b.classList.toggle('done', ok); if (k === on) b.setAttribute('aria-current', 'step'); b.setAttribute('aria-label', 'Step ' + (i + 1) + ', ' + n + (ok ? ', done' : '')); r.append(b); }); return r; }
  const last = () => read('phase:build-step', 'song');
  function go(k) { extras.closeNudge(); write('phase:build-step', k); api.view(k); }
  // Next opens the following step. If nothing is there yet, it looks for sounds that fit right away.
  function next(from) {
    const i = STEPS.findIndex(s => s[0] === from), to = STEPS[i + 1]; if (!to) return btn('▶ Play it ›', () => api.view('play'), 'build-next');
    return btn('Next: ' + to[1] + ' ›', () => { api.closeAudition?.(true); const fresh = !done[to[0]](); go(to[0]); if (fresh) setTimeout(() => find(to[0]), 60); }, 'build-next');
  }
  function find(k) { if (k === 'synth') api.suggest('synth'); else if (k === 'arp') void api.suggestSets('arps'); else api.suggest(extras.freeSeat()); }
  const finder = (k, text) => btn('✨ ' + text, () => find(k), 'build-find');
  const chordsNow = () => { const t = recorder.trackInfo(), sig = [t.name, t.duration, t.tempo, JSON.stringify(api.getKey())].join(); if (heard?.sig !== sig) { let list = []; try { const f = extras.songFacts(); list = (f.whole.length ? f.whole : f.chords).filter(x => x !== '?'); } catch { /* nothing to hear yet */ } const n = [1, 2, 3, 4, 5, 6, 7, 8].find(k => list.length >= 2 * k && list.every((c, i) => c === list[i % k])); if (n) list = list.slice(0, n); heard = { sig, list }; } return heard.list; };
  async function load(file) {
    if (!file) return; working = 'Opening ' + file.name + '…'; trouble = ''; draw();
    try { const got = await recorder.importSong(file, x => { working = x; draw(); }); trouble = got.beat && got.key ? '' : 'I couldn’t find a clear ' + (!got.beat && !got.key ? 'beat or key' : got.beat ? 'key' : 'beat') + '. Set it below by ear.'; } catch (e) { trouble = e?.message || 'That file didn’t open.'; } working = ''; heard = null; draw();
  }
  function drawSong() {
    const t = recorder.trackInfo(), k = document.getElementById('keys')?.textContent || '', page = el('div', 'song-page'), pick = el('label', 'song-up' + (t.demo ? ' first' : '')), file = el('input'); file.type = 'file'; file.accept = 'audio/*,.wav,.mp3,.m4a,.aiff,.flac'; file.id = 'song-file'; file.onchange = () => { const f = file.files[0]; file.value = ''; void load(f); };
    pick.append(el('span', '', t.demo ? '📂 Upload my song' : '📂 Upload another song'), file); const wipe = btn('🧹 Clear the desk', () => { api.clearBench(); draw(); }, 'song-wipe'); wipe.disabled = extras.isBlank() && !done.synth(); const top = el('div', 'song-top'); top.append(wipe, pick); page.append(top);
    if (working) { const w = el('p', 'song-busy', working); w.setAttribute('role', 'status'); page.append(w); return page; }
    const card = el('section', 'song-card'), facts = el('div', 'song-facts'), key = btn('', () => document.getElementById('keys').click(), '', 'Key: ' + k + '. Change it'), tempo = btn('', () => api.tempoPanel(), '', 'Tempo: ' + Math.round(t.tempo) + '. Change it'); key.append(el('small', '', 'Key'), el('b', '', k)); tempo.append(el('small', '', 'Tempo'), el('b', '', +t.tempo.toFixed(1) + ' · ' + t.signature)); facts.append(key, tempo);
    card.append(el('h2', '', t.demo ? 'Practice loop' : t.name.replace(/\.[a-z0-9]{2,4}$/i, '')), facts); if (trouble) card.append(el('p', 'song-trouble', trouble)); const list = chordsNow(); if (list.length) { const c = el('p', 'song-chords'); c.append(el('small', '', 'Chords I hear'), document.createTextNode(' ' + list.slice(0, 12).join('  ') + (list.length > 12 ? ' …' : ''))); card.append(c); }
    if (!t.demo) card.append(btn('🔍 Listen again', async () => { working = 'Listening to your song…'; trouble = ''; draw(); try { await recorder.learnSong(); } catch (e) { trouble = e.message; } working = ''; heard = null; draw(); }, 'song-again')); page.append(card, next('song'));
    const all = el('section', 'song-all'); all.append(el('h3', '', 'Or all at once'), btn('✨ Three full sets', () => void api.suggestSets()), btn('🤖 Ask Claude', () => api.askClaude())); page.append(all);
    const keep = el('section', 'song-keep'), save = btn('💾 Save this desk', () => api.library('setup')), open = el('select'), saved = read('phase:setups', []); open.setAttribute('aria-label', 'Open a saved desk or an earlier song'); open.add(new Option('Open…', '')); const group = (n, l) => { if (!l.length) return; const g = el('optgroup'); g.label = n; l.forEach(([v, x]) => g.append(new Option(x, v))); open.append(g); }; group('Saved desks', saved.map((s, i) => ['d' + i, s.name])); group('My songs', recorder.songList().filter(f => !f.now).map(f => ['s' + f.id, f.name])); open.disabled = open.options.length < 2;
    open.onchange = async () => { const v = open.value; open.value = ''; if (v[0] === 'd') sessions.wear(saved[+v.slice(1)]); else if (v) { working = 'Opening…'; draw(); try { await recorder.openSongId(v.slice(1)); } catch (e) { trouble = e.message; } working = ''; heard = null; } draw(); }; keep.append(save, open); page.append(keep); return page;
  }
  function draw() { if (here() === 'song') host.replaceChildren(bar('song'), drawSong()); else if (here() === 'arp') { const was = arpHost.querySelector('.arp-body')?.scrollTop || 0; arpHost.replaceChildren(bar('arp'), extras.arpPage(finder('arp', 'Find arp sounds that fit my song'), next('arp'))); arpHost.querySelector('.arp-body').scrollTop = was; } }
  window.addEventListener('phase-tab', e => { if (STEPS.some(s => s[0] === e.detail)) write('phase:build-step', e.detail); draw(); }); for (const n of ['phase-key', 'phase-tempo', 'phase-song', 'phase-library']) window.addEventListener(n, () => { if (here() === 'song' && !working) draw(); });
  api.steps = bar; api.nextStep = next; api.finder = finder; api.openBuild = () => go(last()); api.drawArp = () => { if (here() === 'arp' && !arpHost.querySelector('.sliding')) draw(); }; draw();
  return { load, draw, go };
}
