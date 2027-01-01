// Phase Salvage · Live: nothing but notes. Each voice you switch on gets at least two rows of buttons, and they fill the screen. Everything else is in the menu that drops down from ☰.
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
const DRONES = [0, 1, 2, 3], VOICES = [...DRONES, 'arp', 'synth'];
export const barName = v => typeof v === 'number' ? 'Drone ' + (v + 1) : { arp: 'Arp', arp2: 'Arp 2' }[v] || 'Synth';
export function setupLive({ host, api, kit, scales, noteName, read, store, recorder, knobs, keys }) {
  const set = { off: [], synth: false, all: false, go: 1, ...read('phase:live', {}) }, quiet = () => set.quiet ||= [...set.off], keep = () => store('phase:live', set), fingers = new Map();
  const btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; }, mark = (b, on) => { b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', String(!!on)); return b; };
  let clockB = null; const bar2 = el('div', 'lv-bar2'), top = el('div', 'lv-top'), line = el('div', 'lv-line'), extra = el('div', 'lv-line lv-extra'), after = el('div', 'lv-line lv-after'), board = el('div', 'lv-board'), page = el('div', 'lv-page'), sheet = el('div', 'lv-sheet'), heads = el('div', 'lv-heads'); sheet.hidden = true; sheet.setAttribute('aria-label', 'Live menu'); sheet.setAttribute('role', 'group'); const snd = el('div', 'lv-sound'), opts = el('div', 'lv-opts'); page.append(top, after);
  // One row of knobs. It is always about the voice you touched last. It sits in the menu, or above the buttons if you pin it.
  const strip = knobs.row({ voices: () => { const l = VOICES.filter(v => has(v) && (v !== 'synth' || set.synth)); return kit.hasSecond() && l.includes('arp') ? l.flatMap(v => v === 'arp' ? ['arp', 'arp2'] : [v]) : l; }, name: v => v === 'arp' && kit.hasSecond() ? 'Arp 1' : barName(v), cls: 'lv-knobs' }), about = v => { if (!(v === 'arp' && knobs.voice() === 'arp2')) knobs.about(v); };
  // ✎ opens the pattern maker for the voice this row is about.
  { const draw1 = btn('✎', () => kit.drawPattern(strip.voice()), 'lv-draw'); draw1.setAttribute('aria-label', 'Pattern maker'); strip.insertBefore(draw1, strip.lastChild); }
  const maker = (v, who) => { const b = btn('✎ Pattern', () => kit.drawPattern(v), 'lv-make'); b.setAttribute('aria-label', 'Pattern maker for ' + who); return b; };
  const keyLine = keys.row({ all: () => !!set.all, setAll: v => { set.all = v; keep(); draw(); }, cls: 'lv-keyline' }); sheet.append(snd, line, keyLine, strip, opts, heads, extra); page.append(board, sheet); host.append(page); after.hidden = true; const pin = () => { if (set.pin && strip.parentNode !== page) page.insertBefore(strip, board); else if (!set.pin && strip.parentNode !== sheet) sheet.insertBefore(strip, heads); }; pin();
  /* recording, without leaving this page */
  const rec = btn('●', () => void tapRec(), 'lv-rec'); rec.setAttribute('aria-label', 'Record'); let was = false, busy = false;
  const oops = e => api.status?.(e?.message || 'That didn’t work. Try again.'), clockAt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  async function tapRec() { if (busy) return; busy = true; setTimeout(() => { busy = false; }, 500); after.hidden = true; try { await recorder.quickRecord(); } catch (e) { oops(e); } showRec(); }
  function takeDone(on) { after.hidden = !on; }
  { const hear = btn('▶ Hear it', async () => { try { await recorder.hearTake(); } catch (e) { oops(e); } }, 'lv-hear'), keepIt = btn('★ Keep', async () => { try { await recorder.quickKeep(); takeDone(false); } catch (e) { oops(e); } }, 'lv-keep'), again = btn('● Again', () => void tapRec()), out = btn('✕', () => takeDone(false)); out.setAttribute('aria-label', 'Leave it in Takes'); const bin = btn('🗑', async () => { takeDone(false); try { await recorder.undoLast(); } catch (e) { oops(e); } }); bin.setAttribute('aria-label', 'Delete that take'); after.append(hear, keepIt, again, bin, out); }
  function showRec() {
    if (!here()) return; const t = recorder.trackInfo(), on = !!(t.recording || t.free), text = document.querySelector('[data-clock]')?.textContent || '', count = on ? +(text.match(/count (\d+)/)?.[1] || 0) : 0, soon = on && !count && !t.free && t.startsIn > 0;
    page.classList.toggle('recording', on); const say = !on ? t.recordMode === 'free' ? '● Free' : '● Rec' : count ? '■ ' + count : soon ? '■ in ' + Math.ceil(t.startsIn) : '■ ' + clockAt(t.free ? Math.max(0, t.free.t) : (t.progress || 0) * (t.b - t.a)); if (rec.textContent !== say) rec.textContent = say; top.classList.toggle('recording', on); top.classList.toggle('counting', !!(count || soon)); rec.setAttribute('aria-label', on ? 'Stop recording' : 'Record');
    const big = count ? String(count) : ''; if ((board.dataset.count || '') !== big) { if (big) board.dataset.count = big; else delete board.dataset.count; }
    if (was && !on) { const d = document.querySelector('dialog[open]'); takeDone(!d && t.takes > 0); } was = on; if (on && !after.hidden) takeDone(false);
    const h = after.querySelector('.lv-hear'), ht = t.auditioning ? '■ Stop' : '▶ Hear it'; if (h.textContent !== ht) h.textContent = ht; const song = extra.querySelector('.lv-song'), st = t.playing && !on ? '■ Song' : '▶ Song'; if (!sheet.hidden && song && song.textContent !== st) song.textContent = st;
  }
  const here = () => document.body.dataset.view === 'live';
  const has = v => typeof v !== 'number' || !!kit.drone(v), shown = v => has(v) && (v === 'synth' ? set.synth : !set.off.includes(v)), name = v => typeof v === 'number' ? 'Drone ' + (v + 1) : v === 'arp' ? 'Arp' : 'Synth';
  const list = () => { const l = VOICES.filter(shown); return l.length ? l : ['arp']; }, seats = () => DRONES.filter(i => i < 3 || kit.drone(i));
  const scale = () => { const k = api.getKey(); return { root: k.root, steps: set.all ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : scales[k.scale] || scales.major }; };

  /* the lowest button of a voice, in the note you hear */
  const lift = m => { while (m < kit.floor()) m += 12; return m; };
  function baseOf(v, octs) {
    const { root } = scale();
    if (typeof v === 'number') { let b = lift(12 * (kit.octave(v) + 1) + root); while (b > 65) b -= 12; return octs >= 3 && b - 12 >= Math.max(24, kit.floor()) ? b - 12 : b; }
    const low = (root > 4 ? 24 : 36) + root; return v === 'arp' ? lift(low + (octs <= 3 ? 12 : 0) + 12 * kit.arpOctave()) : Math.max(0, Math.min(84, low + 12 * api.padOct.at()));
  }
  function notes(v, count, per) { const { steps } = scale(), b = baseOf(v, count / per), out = []; for (let n = 0; n < count; n++) { const m = b + 12 * Math.floor(n / per) + steps[n % per]; out.push(m); } return out; }

  /* room: every voice starts with two rows, then the rest is shared out while the buttons stay big */
  let sig = '', headSig = '';
  // A second arp is an item of its own: what it is, then what it plays and how far it sits from arp 1.
  function arp2Heads() {
    const a = el('div', 'lv-head v-arp lv-arp2'), b = el('div', 'lv-head v-arp'), o = kit.arp2Octave(), go = n => () => { kit.arp2Move(n); draw(true); }, down = btn('−8', go(-1)), at = btn(o ? (o > 0 ? '+' : '−') + Math.abs(o) + ' oct' : kit.octs().together ? 'same' : 'normal', go(null), 'lv-range'), up = btn('+8', go(1));
    a.dataset.v = b.dataset.v = 'arp2'; down.disabled = !kit.arp2Can(-1); up.disabled = !kit.arp2Can(1); down.setAttribute('aria-label', 'Arp 2 down an octave'); up.setAttribute('aria-label', 'Arp 2 up an octave'); at.setAttribute('aria-label', o ? 'Arp 2 is ' + Math.abs(o) + (o > 0 ? ' up' : ' down') + '. Tap for its normal octave' : 'Arp 2 is at its normal octave');
    a.append(kit.pickArp2Set(), maker('arp2', 'arp 2')); b.append(kit.pickArp2(), down, at, up); return [a, b];
  }
  const arpHead = () => { const h = el('div', 'lv-head v-arp'); h.append(kit.pickArpSet(), maker('arp', kit.hasSecond() ? 'arp 1' : 'the arp')); return h; };
  function plan(w, h) {
    const l = list(), wide = w > h, len = scale().steps.length, keysOf = l.filter(v => typeof v !== 'number'), dr = l.filter(v => typeof v === 'number');
    const cols = !wide || l.length < 2 ? [l] : keysOf.length && dr.length ? [dr, keysOf] : [l.slice(0, Math.ceil(l.length / 2)), l.slice(Math.ceil(l.length / 2))];
    return { wide, cols: cols.map(c => {
      const cw = (w - 8 * (cols.length - 1)) / cols.length, base = set.all ? 6 : len, high = v => Math.floor((88 - baseOf(v, 3)) / 12), per = cw >= base * 2 * 46 && c.every(v => high(v) >= 4) ? base * 2 : base, fit = px => Math.floor((h - (c.length - 1) * 5) / (px + 4)), least = wide ? 42 : 50, two = fit(24) >= 2 * c.length ? 2 : 1, room = fit(least), rows = new Map(c.map(v => [v, two])), octs = (v, n) => n * per / len;
      const most = v => typeof v === 'number' ? Math.min(c.length > 1 ? 3 : 4, Math.floor((88 - baseOf(v, 3)) / 12)) : l.length > 1 ? 5 : 6;
      for (let left = room - two * c.length; left > 0; left--) { const v = c.filter(x => octs(x, rows.get(x) + 1) <= most(x)).sort((a, b) => rows.get(a) / (typeof a === 'number' ? 1 : 1.7) - rows.get(b) / (typeof b === 'number' ? 1 : 1.7))[0]; if (v == null) break; rows.set(v, rows.get(v) + 1); }
      return c.map(v => ({ v, per, rows: rows.get(v), notes: notes(v, rows.get(v) * per, len) }));
    }) };
  }
  function draw(force = false) {
    if (!here()) return; controls(); const r = board.getBoundingClientRect(); if (r.width < 40 || r.height < 40) return; const p = plan(r.width, r.height), now = JSON.stringify([p, scale(), DRONES.map(i => kit.drone(i)?.name), DRONES.map(i => kit.octaveOff(i)), kit.follows(), api.padOct.at(), kit.hasSecond()]);
    const menus = kit.menuSig(), fill = () => { headSig = menus; const seen = p.cols.flat(), len = scale().steps.length, rest = VOICES.filter(v => v !== 'synth' && has(v) && !seen.some(x => x.v === v)).map(v => ({ v, notes: notes(v, 2 * len, len) })); heads.replaceChildren(...[...seen, ...rest].flatMap(x => x.v === 'arp' ? [arpHead(), headOf(x), ...(kit.hasSecond() ? arp2Heads() : [])] : [headOf(x)])); }; if (now === sig && !force) { if (menus !== headSig && !heads.contains(document.activeElement)) fill(); lights(); return; } sig = now; board.classList.toggle('wide', p.wide && p.cols.length > 1); board.replaceChildren(...p.cols.map(c => { const col = el('div', 'lv-col'); col.append(...c.map(panel)); return col; })); fill(); lights();
  }
  function panel({ v, per, rows, notes }) {
    const box = el('section', 'lv-panel v-' + v), keys = el('div', 'lv-keys'), { root } = scale(); box.style.flexGrow = rows; box.dataset.v = v; box.setAttribute('aria-label', name(v));
    keys.style.gridTemplateColumns = 'repeat(' + per + ',minmax(0,1fr))'; keys.style.gridTemplateRows = 'repeat(' + rows + ',minmax(0,1fr))';
    for (let r = rows - 1; r >= 0; r--) for (let c = 0; c < per; c++) { const m = notes[r * per + c], b = el('button', 'lv-key' + ((m - root) % 12 === 0 ? ' root' : ''), noteName(m)); b.type = 'button'; b.dataset.m = m; b.setAttribute('aria-label', name(v) + ' ' + noteName(m)); if (set.all && !(scales[api.getKey().scale] || scales.major).includes((((m - root) % 12) + 12) % 12)) b.classList.add('outside'); keys.append(b); }
    box.append(keys); return box;
  }
  /* Sound: what plays, whether or not its buttons are on the screen. Lit: you hear it. Plain: it joins when you press ▶. Struck out: off until you tap it. */
  const parts = () => [...DRONES.filter(has), ...(kit.hasSecond() ? ['arp', 'arp2'] : ['arp']), ...(held.size ? ['synth'] : [])];
  function stateOf(v) { if (v === 'synth') return 'on'; if (typeof v === 'number') return kit.root(v) != null ? 'on' : quiet().includes(v) ? 'off' : 'ready'; const a = kit.arps()[v === 'arp2' ? 1 : 0]; return !a || kit.hasSecond() && !a.on ? 'off' : kit.arpHeld().length ? 'on' : quiet().includes('arp') ? 'off' : 'ready'; }
  const unquiet = v => { if (!quiet().includes(v)) return; set.quiet = quiet().filter(x => x !== v); keep(); };
  async function flipSound(v) {
    const was = stateOf(v), arp = typeof v !== 'number', q = arp ? 'arp' : v; if (v === 'synth') { letGo(); draw(); return; }
    if (was !== 'on') { unquiet(q); await kit.soundOn(v); draw(); return; }
    // The last arp to go stops the arp. Until then the other one keeps its time.
    if (arp && kit.hasSecond() && stateOf(v === 'arp' ? 'arp2' : 'arp') === 'on') kit.arpPower(v === 'arp2' ? 2 : 1, true); else { set.quiet = [...quiet(), q]; keep(); kit.hush(q); } draw();
  }
  let sndSig = ''; const SAY = { on: 'on', ready: 'ready', off: 'off' }, shortName = v => typeof v === 'number' ? String(v + 1) : v === 'arp' ? kit.hasSecond() ? 'Arp 1' : 'Arp' : v === 'arp2' ? 'Arp 2' : 'Synth';
  function drawSound() {
    const l = parts(), now = l.join() + !!kit.anyDrone(); if (now !== sndSig) {
      sndSig = now; snd.setAttribute('role', 'group'); snd.setAttribute('aria-label', 'What you hear'); snd.replaceChildren(el('span', 'lv-cap', 'Sound'), ...l.map(v => { const b = btn('', () => void flipSound(v), 'v-' + (v === 'arp2' ? 'arp' : v)); b.dataset.s = v; b.append(el('b', '', shortName(v)), el('small')); return b; }));
      // Whether the drones go where the arp goes. Off, a drone button still plays the whole chord.
      if (kit.anyDrone()) { const b = btn('', () => { const on = !kit.followsArp(); if (!on && set.go < 2 && kit.anyDrone() > 1) { set.go = Math.min(3, kit.anyDrone()); keep(); } kit.followArp(on); drawSound(); }, 'fol'); b.append(el('b', '', '🔗'), el('small')); snd.append(b); }
    }
    for (const b of snd.querySelectorAll('button')) { const f = b.classList.contains('fol'), v = f ? '' : num2(b.dataset.s), st = f ? kit.followsArp() ? 'on' : 'off' : stateOf(v), t = f ? st === 'on' ? 'follow' : 'stay' : SAY[st]; if (b.dataset.st !== st) { b.dataset.st = st; b.classList.toggle('on', st === 'on'); b.setAttribute('aria-pressed', String(st === 'on')); b.lastChild.textContent = t; b.setAttribute('aria-label', f ? 'Drones follow the arp, ' + st : (typeof v === 'number' ? name(v) + ', ' + kit.drone(v).name : shortName(v)) + ' sound, ' + t); } }
  }
  const num2 = v => /^\d$/.test(v) ? +v : v;
  function drawOpts() { const o = kit.octs(); opts.replaceChildren(...[['range', 'Stay in range', 'Drones keep to their own octave'], ['together', 'Octaves move together', 'The arp takes the others along']].map(([k, t, s]) => { const l = el('label', 'arp-check'), c = el('input'), w = el('span'); c.type = 'checkbox'; c.checked = !!o[k]; c.onchange = () => kit.setOcts(k, c.checked); w.append(el('b', '', t), el('small', '', s)); l.append(c, w); return l; })); }
  // Its sound, what it follows and its octave: one line for each voice, in the menu.
  const moved = v => { const n = typeof v === 'number' ? kit.octaveOff(v) : 0; return n ? ' · ' + (n > 0 ? '+' : '−') + Math.abs(n) : ''; };
  function headOf({ v, notes }) {
    const head = el('div', 'lv-head v-' + v); head.dataset.v = v;
    const move = f => () => { const was = api.padOct.at(); f(); const by = v === 'synth' ? 12 * (api.padOct.at() - was) : 0; if (by) { for (const [id, n] of [...held]) { api.carryNote(id, n + by); held.set(id, n + by); } if (home != null) home += by; } draw(); }, down = btn('−8', move(() => kit.octaveMove(v, -1))), up = btn('+8', move(() => kit.octaveMove(v, 1))), at = btn(noteName(Math.min(...notes)) + '–' + noteName(Math.max(...notes)) + moved(v), move(() => kit.octaveHome(v)), 'lv-range'); down.setAttribute('aria-label', name(v) + ' down an octave'); up.setAttribute('aria-label', name(v) + ' up an octave'); at.setAttribute('aria-label', name(v) + ' plays ' + at.textContent + '. Tap for its normal octave');
    head.append(typeof v === 'number' ? kit.pick(v) : v === 'arp' ? kit.pickArp() : kit.pickSynth());
    if (typeof v === 'number') head.append(kit.followMenu(v));
    head.append(down, at, up);
    return head;
  }
  // A voice that has moved off its buttons takes the buttons along, by whole octaves. Not while a finger is on them.
  function follow(box, v) {
    const m = v === 'synth' ? null : v === 'arp' ? kit.arpHeld()[0] : kit.root(+v), keys = [...box.querySelectorAll('.lv-key')]; if (!keys.length || [...fingers.values()].some(f => String(f.v) === v)) return;
    const home = keys.map(b => +(b.dataset.home ??= b.dataset.m)), low = Math.min(...home), rows = 12 * Math.max(1, Math.ceil((Math.max(...home) - low + 1) / 12)); let by = 0; if (m != null) { while (m < low + by) by -= 12; while (m >= low + by + rows) by += 12; } if (+(box.dataset.by || 0) === by) return; box.dataset.by = by;
    keys.forEach((b, i) => { const n = home[i] + by; b.dataset.m = n; b.textContent = noteName(n); b.setAttribute('aria-label', name(num(v)) + ' ' + noteName(n)); }); const at = heads.querySelector('[data-v="' + v + '"] .lv-range'); if (at) at.textContent = noteName(low + by) + '–' + noteName(Math.max(...home) + by) + moved(num(v)); at?.classList.toggle('moved', by !== 0);
  }
  function lights() {
    if (!here()) return; for (const box of board.querySelectorAll('.lv-panel')) { const v = box.dataset.v; follow(box, v); const on = v === 'synth' ? new Set([...held.values(), ...[...fingers.values()].filter(f => f.v === 'synth').map(f => f.m)]) : v === 'arp' ? new Set(kit.arpHeld()) : new Set([kit.root(+v)]); for (const b of box.querySelectorAll('.lv-key')) { const is = on.has(+b.dataset.m); b.classList.toggle('on', is); b.setAttribute('aria-pressed', String(is)); } }
    drawSound();
  }

  /* fingers */
  const num = v => v === 'arp' || v === 'synth' ? v : +v, keyAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.lv-key');
  /* Hold: what you tap on the arp or the synth goes on after you let go. The next tap takes over, and the same button again stops it. Drones stay on by themselves. */
  const held = new Map(); let noteId = 0; let home = null;
  api.liveFollow = m => { if (!held.size) return; if (m == null) { letGo(); controls(); lights(); return; } const low = Math.min(...held.values()); home ??= low; const by = api.nearHome(home, m) - low; for (const [id, n] of [...held]) { api.carryNote(id, n + by); held.set(id, n + by); } lights(); };
  api.liveHands = () => { const l = [...held.keys()]; held.clear(); home = null; return l; };
  api.liveTake = (l, done) => { for (const [id, m] of l) held.set(id, m); if (l.length) set.synth = true; done(); };
  const letGo = () => { home = null; for (const id of held.keys()) api.endNote(id); held.clear(); };
  function hold() { kit.latch(); if (!kit.latched()) letGo(); api.status?.(kit.latched() ? 'Hold is on. ' + ({ stay: 'Synth stays put', follow: 'Synth follows the arp', turn: 'Synth stays put' })[kit.ways().synth] + ', ' + (kit.ways().arp === 'follow' ? 'arp follows the synth.' : 'arp stays put.') : 'Hold is off.'); draw(); }
  function hit(id, v, m, slide = false) {
    const nid = slide ? fingers.get(id)?.nid : 'live-s' + ++noteId;
    if (v === 'synth' && !slide && held.size && ![...fingers.values()].some(f => f.v === 'synth')) { const same = held.size === 1 && [...held.values()][0] === m; letGo(); if (same) { controls(); lights(); return; } }
    fingers.set(id, { v, m, nid }); about(v); if (v === 'arp') kit.arpDown('live' + id, m, slide); else if (v === 'synth') slide ? api.slideNote(nid, m) : api.playNote(nid, m); else { unquiet(v); const see = list(), all = DRONES.filter(i => has(i) && !quiet().includes(i)); void kit.dronePad(v, m, set.go, [...all.filter(i => see.includes(i)), ...all.filter(i => !see.includes(i))], slide); } if (v === 'arp') unquiet('arp'); lights();
  }
  let drops = false;
  function lose(id) { const f = fingers.get(id); if (!f) return; fingers.delete(id); if (f.v === 'arp') kit.arpUp('live' + id); if (f.v === 'synth') { if (kit.latched() && !drops) { if (!held.size) home = null; held.set(f.nid, f.m); controls(); } else api.endNote(f.nid); } lights(); }
  board.addEventListener('pointerdown', e => { const b = e.target.closest?.('.lv-key'); if (!b || e.pointerType === 'mouse' && e.button) return; e.preventDefault(); try { b.releasePointerCapture?.(e.pointerId); } catch { /* nothing held */ } hit(e.pointerId, num(b.closest('.lv-panel').dataset.v), +b.dataset.m); });
  addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const b = keyAt(e.clientX, e.clientY); if (!b || num(b.closest('.lv-panel').dataset.v) !== f.v || +b.dataset.m === f.m) return; hit(e.pointerId, f.v, +b.dataset.m, true); });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => lose(e.pointerId)); const drop = () => { drops = true; for (const id of [...fingers.keys()]) lose(id); drops = false; letGo(); }; addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
  board.addEventListener('click', e => { const b = e.target.closest?.('.lv-key'); if (!b || e.detail || e.pointerType) return; const v = num(b.closest('.lv-panel').dataset.v); hit('kb', v, +b.dataset.m); setTimeout(() => lose('kb'), 500); }); board.addEventListener('contextmenu', e => e.preventDefault());

  /* the two lines above the buttons */
  function controls() {
    strip.refresh();
    const l = list(), chips = [...seats(), 'arp', 'synth'].map(v => { const b = btn(typeof v === 'number' ? has(v) ? String(v + 1) : '＋' : name(v), () => { if (!has(v)) { set.off = set.off.filter(x => x !== v); keep(); kit.find(v); draw(); return; } if (v === 'synth') set.synth = !set.synth; else if (set.off.includes(v)) set.off = set.off.filter(x => x !== v); else { quiet(); set.off = [...set.off, v]; } if (!VOICES.some(shown)) { if (v === 'synth') set.synth = true; else set.off = set.off.filter(x => x !== v); api.status?.('One set of buttons has to stay.'); } if (list().includes(v)) about(v); keep(); draw(); }, 'v-' + v); b.dataset.v = v; b.setAttribute('aria-label', has(v) ? 'Buttons for ' + name(v) + (typeof v === 'number' ? ', ' + kit.drone(v).name : '') : 'Add drone ' + (v + 1)); return mark(b, l.includes(v) && has(v)); });
    const out = btn('✕', () => api.view('play'), 'lv-x'), more = mark(btn('☰', () => { sheet.hidden = !sheet.hidden; draw(); }, 'lv-more'), !sheet.hidden); out.setAttribute('aria-label', 'Back to Play'); more.setAttribute('aria-label', 'Menu'); more.removeAttribute('aria-pressed'); more.setAttribute('aria-expanded', String(!sheet.hidden)); const running = DRONES.some(i => kit.root(i) != null) || kit.arpHeld().length > 0 || held.size > 0, stop = btn(running ? '■' : '▶', async () => { if (running) { letGo(); kit.stopAll(); } else { if (parts().every(v => stateOf(v) === 'off')) { set.quiet = []; keep(); if (kit.hasSecond() && !kit.arps()[0].on) kit.arpPower(1, false); } await kit.startAll([...DRONES.filter(i => has(i) && !quiet().includes(i)), ...(!quiet().includes('arp') && kit.arps().some(a => a.on || !kit.hasSecond()) ? ['arp'] : [])]); } draw(); }, 'lv-stop' + (running ? ' on' : ' go')); stop.setAttribute('aria-label', running ? 'Stop everything' : 'Start everything that isn’t off');
    const keepOn = mark(btn('Hold', hold, 'lv-hold'), kit.latched()); keepOn.setAttribute('aria-label', 'Hold the arp and synth after you let go'); const oldHold = bar2.querySelector('.lv-hold'); top.replaceChildren(out, el('span', 'lv-cap', 'Pads'), ...chips, keepOn, stop, more); if (opts.dataset.sig !== JSON.stringify(kit.octs())) { opts.dataset.sig = JSON.stringify(kit.octs()); drawOpts(); } { const flat = innerWidth > innerHeight; clockB ||= api.beatClock('in-live'); if (flat) { bar2.remove(); top.prepend(rec); keepOn.after(clockB); } else { if (rec.parentNode !== bar2) bar2.append(rec, keepOn, clockB); else if (oldHold) oldHold.replaceWith(keepOn); else rec.after(keepOn); if (bar2.previousElementSibling !== top) top.after(bar2); } page.classList.toggle('menu-open', !sheet.hidden); }
    const seg = el('div', 'lv-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'A drone button plays'); for (const [n, t] of [[1, 'Lone'], [2, 'Pair'], [3, 'Triad']]) seg.append(mark(btn(t, () => { set.go = n; keep(); kit.only(n); controls(); const have = DRONES.filter(i => kit.drone(i)).length; api.status?.(n > have ? (n === 3 ? 'Triad needs three drones' : 'Pair needs two drones') + '. You have ' + (have || 'none') + '. Tap ＋ at the top to add one.' : ['Each drone button moves its own drone.', 'A drone button moves two drones: the note and its fifth.', 'A drone button moves three drones: the whole chord.'][n - 1]); }), set.go === n));
    if (document.activeElement?.closest?.('.lv-line') !== line || document.activeElement.tagName !== 'SELECT') line.replaceChildren(kit.whenMenu(), seg, api.quality);
    if (!sheet.hidden) extra.replaceChildren(mark(btn('● Free play', () => { const t = recorder.trackInfo(); if (t.recording || t.free) { api.status?.('You’re recording. ■ on the left stops the take.'); return; } const on = t.recordMode !== 'free'; recorder.setRecordMode(on ? 'free' : 'through'); api.status?.(on ? '● Rec records just you now. No song, no old takes.' : '● Rec records over the song again.'); draw(); }, 'lv-free'), recorder.trackInfo().recordMode === 'free'), mark(btn('🪶 Light', () => api.loadPanel?.(), 'lv-light'), !!api.lightOn?.()), btn('▶ Song', () => { const t = recorder.trackInfo(); if (t.recording || t.free) { api.status?.('You’re recording. ■ on the left stops the take.'); return; } document.getElementById('back-play').click(); }, 'lv-song'), btn('↶ Undo', () => api.undo()), btn('🕘 Changes', () => api.undoList()), btn('🎚 Mix', () => api.mixOpen()), btn('♩', () => api.tempoPanel?.(), 'lv-tempo'), mark(btn('📌 Knobs', () => { set.pin = !set.pin; keep(); pin(); draw(); }, 'lv-kn'), !!set.pin), btn('🎨', () => api.palette.toggle(), 'lv-pal'), btn('✨', () => api.advise.toggle(), 'lv-ideas'), btn('Build ›', () => api.openBuild()), btn('✕ Leave', () => api.view('play'), 'lv-leave'));
  }
  // The knobs sit under the clock from the start, so they are at hand while you record. 📌 in the menu takes them off.
  try { if (!localStorage.getItem('phase:live-v59')) { localStorage.setItem('phase:live-v59', '1'); if (!set.pin) { set.pin = true; keep(); pin(); } } } catch { /* private mode */ }
  setInterval(() => { if (!document.hidden) showRec(); }, 100);
  new ResizeObserver(() => draw()).observe(board); addEventListener('phase-key', () => draw()); addEventListener('phase-tab', e => { if (e.detail === 'live') { sig = ''; kit.enter(); draw(); requestAnimationFrame(() => draw()); } else { drop(); api.qualityHome(); } });
  return { draw, lights };
}
