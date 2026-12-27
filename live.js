// Phase Salvage · Live: nothing but notes. Each voice you switch on gets its own set of buttons, and they fill whatever room there is.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
const DRONES = [0, 1, 2, 3], VOICES = [...DRONES, 'arp', 'synth'];
export const barName = v => typeof v === 'number' ? 'Drone ' + (v + 1) : { arp: 'Arp', arp2: 'Arp 2' }[v] || 'Synth';
export function setupLive({ host, api, kit, scales, noteName, read, store, recorder, knobs, keys }) {
  const set = { off: [], synth: false, all: false, go: 1, ...read('phase:live', {}) }, keep = () => store('phase:live', set), fingers = new Map();
  const btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, mark = (b, on) => { b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', String(!!on)); return b; };
  const top = el('div', 'lv-top'), line = el('div', 'lv-line'), extra = el('div', 'lv-line lv-extra'), after = el('div', 'lv-line lv-after'), board = el('div', 'lv-board'), page = el('div', 'lv-page'); page.append(top, line, after, extra);
  // One row of knobs. It is always about the voice you touched last.
  const strip = knobs.row({ hidden: () => set.knobs === false, voices: () => { const l = list(); return kit.hasSecond() && l.includes('arp') ? l.flatMap(v => v === 'arp' ? ['arp', 'arp2'] : [v]) : l; }, name: barName, cls: 'lv-knobs' }), about = v => { if (!(v === 'arp' && knobs.voice() === 'arp2')) knobs.about(v); };
  const keyLine = keys.row({ all: () => !!set.all, setAll: v => { set.all = v; keep(); draw(); }, cls: 'lv-keyline' }); page.append(keyLine, strip, board); host.append(page); extra.hidden = after.hidden = true;
  /* recording, without leaving this page */
  const rec = btn('●', () => void tapRec(), 'lv-rec'); rec.setAttribute('aria-label', 'Record'); let was = false, busy = false;
  const oops = e => api.status?.(e?.message || 'That didn’t work. Try again.'), clockAt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  async function tapRec() { if (busy) return; busy = true; setTimeout(() => { busy = false; }, 500); after.hidden = true; line.hidden = false; try { await recorder.quickRecord(); } catch (e) { oops(e); } showRec(); }
  function takeDone(on) { after.hidden = !on; line.hidden = on; }
  { const hear = btn('▶ Hear it', async () => { try { await recorder.hearTake(); } catch (e) { oops(e); } }, 'lv-hear'), keepIt = btn('★ Keep', async () => { try { await recorder.quickKeep(); takeDone(false); } catch (e) { oops(e); } }, 'lv-keep'), again = btn('● Again', () => void tapRec()), out = btn('✕', () => takeDone(false)); out.setAttribute('aria-label', 'Leave it in Takes'); after.append(hear, keepIt, again, out); }
  function showRec() {
    if (!here()) return; const t = recorder.trackInfo(), on = !!(t.recording || t.free), text = document.querySelector('[data-clock]')?.textContent || '', count = on ? +(text.match(/count (\d+)/)?.[1] || 0) : 0, soon = on && !count && !t.free && t.startsIn > 0;
    const say = !on ? '●' : count ? '■ ' + count : soon ? '■ in ' + Math.ceil(t.startsIn) : '■ ' + clockAt(t.free ? Math.max(0, t.free.t) : (t.progress || 0) * (t.b - t.a)); if (rec.textContent !== say) rec.textContent = say; top.classList.toggle('recording', on); top.classList.toggle('counting', !!(count || soon)); rec.setAttribute('aria-label', on ? 'Stop recording' : 'Record');
    const big = count ? String(count) : ''; if ((board.dataset.count || '') !== big) { if (big) board.dataset.count = big; else delete board.dataset.count; }
    if (was && !on) { const d = document.querySelector('dialog[open]'); takeDone(!d && t.takes > 0); } was = on; if (on && !after.hidden) takeDone(false);
    const h = after.querySelector('.lv-hear'), ht = t.auditioning ? '■ Stop' : '▶ Hear it'; if (h.textContent !== ht) h.textContent = ht; const song = extra.firstElementChild, st = t.playing && !on ? '■ Song' : '▶ Song'; if (!extra.hidden && song && song.textContent !== st) song.textContent = st;
  }
  const here = () => document.body.dataset.view === 'live';
  const has = v => typeof v !== 'number' || !!kit.drone(v), shown = v => has(v) && (v === 'synth' ? set.synth : !set.off.includes(v)), name = v => typeof v === 'number' ? 'Drone ' + (v + 1) : v === 'arp' ? 'Arp' : 'Synth';
  const list = () => { const l = VOICES.filter(shown); return l.length ? l : ['arp']; }, seats = () => DRONES.filter(i => i < 3 || kit.drone(i));
  const scale = () => { const k = api.getKey(); return { root: k.root, steps: set.all ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : scales[k.scale] || scales.major }; };

  /* the lowest button of a voice, in the note you hear */
  const lift = m => { while (m < kit.floor()) m += 12; return m; };
  function baseOf(v, octs) {
    const { root } = scale();
    if (typeof v === 'number') { const b = lift(12 * (kit.octave(v) + 1) + root); return octs >= 3 && b - 12 >= Math.max(24, kit.floor()) ? b - 12 : b; }
    const low = (root > 4 ? 24 : 36) + root; return v === 'arp' ? lift(low + (octs <= 3 ? 12 : 0) + 12 * kit.arpOctave()) : Math.max(0, Math.min(84, low + 12 * api.padOct.at()));
  }
  function notes(v, count, per) { const { steps } = scale(), b = baseOf(v, count / per), out = []; for (let n = 0; n < count; n++) { const m = b + 12 * Math.floor(n / per) + steps[n % per]; out.push(m); } return out; }

  /* room: every voice starts with one row, then the rest is shared out until the buttons would get too small */
  let sig = '';
  function plan(w, h) {
    const l = list(), wide = w > h, len = scale().steps.length, keysOf = l.filter(v => typeof v !== 'number'), dr = l.filter(v => typeof v === 'number');
    const cols = !wide || l.length < 2 ? [l] : keysOf.length && dr.length ? [dr, keysOf] : [l.slice(0, Math.ceil(l.length / 2)), l.slice(Math.ceil(l.length / 2))];
    return { wide, cols: cols.map(c => {
      const cw = (w - 8 * (cols.length - 1)) / cols.length, base = set.all ? 6 : len, per = cw >= base * 2 * 46 ? base * 2 : base, head = 30, least = wide ? 34 : 38, room = Math.floor((h - c.length * (head + 12)) / (least + 4)), rows = new Map(c.map(v => [v, 1])), octs = (v, n) => n * per / len;
      const most = v => typeof v === 'number' ? Math.min(c.length > 1 ? 3 : 4, Math.floor((88 - baseOf(v, 3)) / 12)) : l.length > 1 ? 5 : 6;
      for (let left = room - c.length; left > 0; left--) { const v = c.filter(x => octs(x, rows.get(x) + 1) <= most(x)).sort((a, b) => rows.get(a) / (typeof a === 'number' ? 1 : 1.7) - rows.get(b) / (typeof b === 'number' ? 1 : 1.7))[0]; if (v == null) break; rows.set(v, rows.get(v) + 1); }
      return c.map(v => ({ v, per, rows: rows.get(v), notes: notes(v, rows.get(v) * per, len) }));
    }) };
  }
  function draw(force = false) {
    if (!here()) return; controls(); const r = board.getBoundingClientRect(); if (r.width < 40 || r.height < 40) return; const p = plan(r.width, r.height), now = JSON.stringify([p, scale(), DRONES.map(i => kit.drone(i)?.name), kit.follows(), api.padOct.at()]);
    if (now === sig && !force) { lights(); return; } sig = now; board.classList.toggle('wide', p.wide && p.cols.length > 1); board.replaceChildren(...p.cols.map(c => { const col = el('div', 'lv-col'); col.append(...c.map(panel)); return col; })); lights();
  }
  function panel({ v, per, rows, notes }) {
    const box = el('section', 'lv-panel v-' + v), head = el('div', 'lv-head'), keys = el('div', 'lv-keys'), { root } = scale(); box.style.flexGrow = rows; box.dataset.v = v; box.setAttribute('aria-label', name(v));
    const down = btn('−8', () => { kit.octaveMove(v, -1); draw(); }), up = btn('+8', () => { kit.octaveMove(v, 1); draw(); }), at = btn(noteName(Math.min(...notes)) + '–' + noteName(Math.max(...notes)), () => { kit.octaveHome(v); draw(); }, 'lv-range'); down.setAttribute('aria-label', name(v) + ' down an octave'); up.setAttribute('aria-label', name(v) + ' up an octave'); at.setAttribute('aria-label', name(v) + ' plays ' + at.textContent + '. Tap for its normal octave');
    head.append(typeof v === 'number' ? kit.pick(v) : v === 'arp' ? kit.pickArp() : kit.pickSynth());
    if (typeof v === 'number') head.append(kit.followMenu(v)); if (v === 'arp') head.append(mark(btn('Hold', () => kit.latch(), 'lv-hold'), kit.latched()));
    head.append(down, at, up); keys.style.gridTemplateColumns = 'repeat(' + per + ',minmax(0,1fr))'; keys.style.gridTemplateRows = 'repeat(' + rows + ',minmax(0,1fr))';
    for (let r = rows - 1; r >= 0; r--) for (let c = 0; c < per; c++) { const m = notes[r * per + c], b = el('button', 'lv-key' + ((m - root) % 12 === 0 ? ' root' : ''), noteName(m)); b.type = 'button'; b.dataset.m = m; b.setAttribute('aria-label', name(v) + ' ' + noteName(m)); if (set.all && !(scales[api.getKey().scale] || scales.major).includes((((m - root) % 12) + 12) % 12)) b.classList.add('outside'); keys.append(b); }
    box.append(head, keys); return box;
  }
  // A voice that has moved off its buttons takes the buttons along, by whole octaves. Not while a finger is on them.
  function follow(box, v) {
    const m = v === 'synth' ? null : v === 'arp' ? kit.arpHeld()[0] : kit.root(+v), keys = [...box.querySelectorAll('.lv-key')]; if (!keys.length || [...fingers.values()].some(f => String(f.v) === v)) return;
    const home = keys.map(b => +(b.dataset.home ??= b.dataset.m)), low = Math.min(...home), rows = 12 * Math.max(1, Math.ceil((Math.max(...home) - low + 1) / 12)); let by = 0; if (m != null) { while (m < low + by) by -= 12; while (m >= low + by + rows) by += 12; } if (+(box.dataset.by || 0) === by) return; box.dataset.by = by;
    keys.forEach((b, i) => { const n = home[i] + by; b.dataset.m = n; b.textContent = noteName(n); b.setAttribute('aria-label', name(num(v)) + ' ' + noteName(n)); }); const at = box.querySelector('.lv-range'); at.textContent = noteName(low + by) + '–' + noteName(Math.max(...home) + by); at.classList.toggle('moved', by !== 0);
  }
  function lights() {
    if (!here()) return; for (const box of board.querySelectorAll('.lv-panel')) { const v = box.dataset.v; follow(box, v); const on = v === 'synth' ? new Set([...fingers.values()].filter(f => f.v === 'synth').map(f => f.m)) : v === 'arp' ? new Set(kit.arpHeld()) : new Set([kit.root(+v)]); for (const b of box.querySelectorAll('.lv-key')) { const is = on.has(+b.dataset.m); b.classList.toggle('on', is); b.setAttribute('aria-pressed', String(is)); } }
    for (const b of top.querySelectorAll('[data-v]')) b.classList.toggle('live', b.dataset.v === 'arp' ? kit.arpHeld().length > 0 : b.dataset.v !== 'synth' && kit.root(+b.dataset.v) != null);
  }

  /* fingers */
  const num = v => v === 'arp' || v === 'synth' ? v : +v, keyAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.lv-key');
  function hit(id, v, m, slide = false) {
    fingers.set(id, { v, m }); about(v); if (v === 'arp') kit.arpDown('live' + id, m, slide); else if (v === 'synth') slide ? api.slideNote('live' + id, m) : api.playNote('live' + id, m); else void kit.dronePad(v, m, set.go, list().filter(x => typeof x === 'number'), slide); lights();
  }
  function lose(id) { const f = fingers.get(id); if (!f) return; fingers.delete(id); if (f.v === 'arp') kit.arpUp('live' + id); if (f.v === 'synth') api.endNote('live' + id); lights(); }
  board.addEventListener('pointerdown', e => { const b = e.target.closest?.('.lv-key'); if (!b || e.pointerType === 'mouse' && e.button) return; e.preventDefault(); try { b.releasePointerCapture?.(e.pointerId); } catch { /* nothing held */ } hit(e.pointerId, num(b.closest('.lv-panel').dataset.v), +b.dataset.m); });
  addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const b = keyAt(e.clientX, e.clientY); if (!b || num(b.closest('.lv-panel').dataset.v) !== f.v || +b.dataset.m === f.m) return; hit(e.pointerId, f.v, +b.dataset.m, true); });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => lose(e.pointerId)); const drop = () => { for (const id of [...fingers.keys()]) lose(id); }; addEventListener('blur', drop);
  board.addEventListener('click', e => { const b = e.target.closest?.('.lv-key'); if (!b || e.detail || e.pointerType) return; const v = num(b.closest('.lv-panel').dataset.v); hit('kb', v, +b.dataset.m); setTimeout(() => lose('kb'), 500); }); board.addEventListener('contextmenu', e => e.preventDefault());

  /* the two lines above the buttons */
  function controls() {
    strip.refresh();
    const l = list(), chips = [...seats(), 'arp', 'synth'].map(v => { const b = btn(typeof v === 'number' ? has(v) ? String(v + 1) : '＋' : name(v), () => { if (!has(v)) { set.off = set.off.filter(x => x !== v); keep(); kit.find(v); draw(); return; } if (v === 'synth') set.synth = !set.synth; else if (set.off.includes(v)) set.off = set.off.filter(x => x !== v); else { set.off = [...set.off, v]; kit.hush(v); } if (!VOICES.some(shown)) { if (v === 'synth') set.synth = true; else set.off = set.off.filter(x => x !== v); api.status?.('One voice has to stay.'); } if (list().includes(v)) about(v); keep(); draw(); }, 'v-' + v); b.dataset.v = v; b.setAttribute('aria-label', has(v) ? 'Show ' + name(v) + (typeof v === 'number' ? ', ' + kit.drone(v).name : '') : 'Add drone ' + (v + 1)); return mark(b, l.includes(v) && has(v)); });
    const out = btn('✕', () => api.view('play'), 'lv-x'), more = mark(btn('⋯', () => { extra.hidden = !extra.hidden; draw(); }, 'lv-more'), !extra.hidden); out.setAttribute('aria-label', 'Back to Play'); more.setAttribute('aria-label', 'More'); const running = DRONES.some(i => kit.root(i) != null) || kit.arpHeld().length > 0, stop = btn(running ? '■' : '▶', async () => { if (running) kit.stopAll(); else await kit.startAll(list()); draw(); }, 'lv-stop' + (running ? ' on' : ' go')); stop.setAttribute('aria-label', running ? 'Stop everything' : 'Start everything that is showing');
    top.replaceChildren(out, ...chips, rec, stop, more);
    const seg = el('div', 'lv-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'A drone button plays'); for (const [n, t] of [[1, 'Lone'], [2, 'Pair'], [3, 'Triad']]) seg.append(mark(btn(t, () => { set.go = n; keep(); kit.only(n); controls(); const have = DRONES.filter(i => kit.drone(i)).length; api.status?.(n > have ? (n === 3 ? 'Triad needs three drones' : 'Pair needs two drones') + '. You have ' + (have || 'none') + '. Tap ＋ at the top to add one.' : ['Each drone button moves its own drone.', 'A drone button moves two drones: the note and its fifth.', 'A drone button moves three drones: the whole chord.'][n - 1]); }), set.go === n));
    if (document.activeElement?.closest?.('.lv-line') !== line || document.activeElement.tagName !== 'SELECT') line.replaceChildren(kit.whenMenu(), seg, api.quality);
    if (!extra.hidden) extra.replaceChildren(btn('▶ Song', () => document.getElementById('back-play').click()), btn('🎚 Mix', () => api.mixOpen()), btn('♩', () => api.tempoPanel?.(), 'lv-tempo'), mark(btn('🎛', () => { set.knobs = set.knobs === false; keep(); draw(); }, 'lv-kn'), set.knobs !== false), btn('🎨', () => api.palette.toggle(), 'lv-pal'), btn('✨', () => api.advise.toggle(), 'lv-ideas'), btn('Build ›', () => api.openBuild()));
  }
  setInterval(() => { if (!document.hidden) showRec(); }, 100);
  new ResizeObserver(() => draw()).observe(board); addEventListener('phase-key', () => draw()); addEventListener('phase-tab', e => { if (e.detail === 'live') { sig = ''; kit.enter(); draw(); requestAnimationFrame(() => draw()); } else { drop(); api.qualityHome(); } });
  return { draw, lights };
}
