// Phase Salvage · one undo for the synth, the arps and the drones. It says what it takes back, and 🕘 lists every step.
import { CONTROLS, FX_TOP } from './synth-screen.js';
import { WAVE_LIST } from './waves.js';
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const MOST = 100, JOIN = 700, wave = v => WAVE_LIST.find(w => w[0] === v)?.[1] || v, pc = v => Math.round(v * 100) + '%';
// list: [name, x => what it says]. Names what differs, in the words the knobs use.
export function differ(list, a, b) {
  const out = []; for (const [name, say] of list) { let p, q; try { p = String(say(a)); q = String(say(b)); } catch { continue; } if (p !== q && !out.some(o => o[0] === name)) out.push([name, p, q]); }
  for (const o of out) if (/^o:/.test(o[1] + o[2]) || /^o:/.test(o[2])) { o[1] = /^o:/.test(o[1]) ? 'its own' : o[1]; o[2] = /^o:/.test(o[2]) ? 'its own' : o[2]; }
  if (!out.length) return ''; if (out.length === 1 && out[0][1] === out[0][2]) return out[0][0] + ' changed'; if (out.length === 1) return out[0][0] + ' ' + out[0][1] + ' → ' + out[0][2]; if (out.length === 2) return out[0][0] + ' and ' + out[1][0]; return out[0][0] + ', ' + out[1][0] + ' and ' + (out.length - 2) + ' more';
}
const fx = (p, t) => Math.max(0, ...[...(p.pedals || []), ...p.layers.filter(l => l.enabled !== false).flatMap(l => l.pedals || [])].filter(x => x.type === t && x.enabled !== false).map(x => x.mix || 0));
export function describeSynth(a, b) {
  if (a.name !== b.name) return (a.name || 'Synth') + ' → ' + (b.name || 'another sound'); const on = p => p.layers[1]?.enabled !== false, list = [['Second voice', p => on(p) ? 'on' : 'off'], ['Level', p => pc(p.volume ?? .85)], ['Echo', p => pc(fx(p, 'delay') / FX_TOP)], ['Reverb', p => pc(fx(p, 'reverb') / FX_TOP)], ['Chorus', p => pc(fx(p, 'chorus') / FX_TOP)]];
  for (const i of on(a) && on(b) ? [0, 1] : [0]) { list.push(['Wave', p => wave(p.layers[i].waveform)], ['Balance', p => pc(p.layers[i].level ?? .75)]); for (const [n, c] of Object.values(CONTROLS)) list.push([n, p => c.fmt(p.layers[i])]); }
  return differ(list, a, b) || 'A synth setting';
}
// parts: { synth: { name, get, put, say(a, b), swapped(a, b) } }. get: the state as plain data.
export function setupUndo({ parts, skip, moved, rescue, settled = () => {} }) {
  const last = {}, back = [], ahead = [], lines = new Set(); let stamp = 0, busy = false, soon = 0; const json = k => JSON.stringify(parts[k].get()); for (const k of Object.keys(parts)) last[k] = json(k);
  const say = s => { if (s.said && s.of === s.after) return s.said; let t = ''; try { t = parts[s.part].say(JSON.parse(s.before), JSON.parse(s.after)); } catch { /* an odd one */ } s.of = s.after; s.what = t || 'a change'; s.what = s.what[0].toUpperCase() + s.what.slice(1); return s.said = parts[s.part].name + ' · ' + s.what; };
  function note(k) {
    if (busy || skip()) return; const now = json(k), was = last[k]; if (now === was) return; last[k] = now; parts[k].swapped?.(JSON.parse(was), JSON.parse(now));
    const t = performance.now(), top = back.at(-1); if (top?.part === k && t - stamp < JOIN) { top.after = now; top.when = Date.now(); if (top.before === now) back.pop(); } else { setTimeout(() => { try { parts[k].keep?.(JSON.parse(was)); } catch { /* an odd one */ } }, 300); back.push({ part: k, before: was, after: now, when: Date.now() }); if (back.length > MOST) back.shift(); } stamp = t; ahead.length = 0; later(); settled();
  }
  // A change nobody made by hand: remembered, but not a step to undo.
  const hush = k => { last[k] = json(k); };
  function wear(k, s) { busy = true; try { parts[k].put(JSON.parse(s)); } finally { busy = false; } last[k] = json(k); }
  function step(d) { const from = d < 0 ? back : ahead, to = d < 0 ? ahead : back, s = from.pop(); if (!s) { moved(d < 0 ? 'Nothing to undo' : 'Nothing to redo'); return false; } wear(s.part, d < 0 ? s.before : s.after); to.push(s); stamp = 0; draw(); moved((d < 0 ? 'Undid: ' : 'Put back: ') + say(s)); return true; }
  const later = () => { if (!soon) soon = setTimeout(() => { soon = 0; draw(); }, 120); };
  function show(l) { const s = back.at(-1); l.u.disabled = !s; if (s) { say(s); l.t.replaceChildren(el('small', '', 'Undo · ' + parts[s.part].name), el('b', '', s.what)); } else l.t.textContent = 'Nothing to undo yet'; l.u.setAttribute('aria-label', s ? 'Undo ' + say(s) : 'Nothing to undo yet'); l.r.disabled = !ahead.length; l.r.setAttribute('aria-label', ahead.length ? 'Redo ' + say(ahead.at(-1)) : 'Nothing to redo'); l.r.hidden = !ahead.length; l.box.hidden = l.chip && !s && !ahead.length; }
  function draw() { for (const l of [...lines]) if (l.seen && !l.box.isConnected) lines.delete(l); else { l.seen ||= l.box.isConnected; show(l); } dispatchEvent(new Event('phase-history')); if (sheet.open) list(); }
  // The line for Build. chip: the short one for Play, there only when there is something to take back.
  function line(chip = false) { const box = el('div', 'undo-line' + (chip ? ' chip' : '')), u = btn('', () => step(-1), 'ul-undo'), t = el('span'), r = btn('↷', () => step(1), 'ul-redo'), h = btn('🕘', open, 'ul-list'); u.append(el('i', '', '↶'), t); h.setAttribute('aria-label', 'Every change, and sounds you didn’t save'); box.append(u, r, ...(chip ? [] : [h])); const l = { box, u, t, r, chip }; lines.add(l); show(l); return box; }
  const sheet = el('dialog', 'approve-dialog undo-sheet'); sheet.setAttribute('aria-label', 'Your changes'); document.body.append(sheet); sheet.onclick = e => { if (e.target === sheet) sheet.close(); };
  const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function list() {
    const h = el('h2', 'free-title', '🕘 Your changes'), ul = el('ul'), top = sheet.querySelector('ul')?.scrollTop || 0; h.tabIndex = -1; h.autofocus = true;
    const row = (s, f, c) => { const li = el('li', c), b = btn('', f); b.append(el('span', '', say(s)), el('small', '', c ? 'undone · tap to put it back' : clock(s.when))); li.append(b); ul.append(li); };
    ahead.forEach((s, i) => row(s, () => { for (let n = ahead.length - i; n > 0; n--) step(1); }, 'gone')); [...back].reverse().forEach((s, i) => row(s, () => { for (let n = i; n >= 0; n--) step(-1); }, ''));
    sheet.replaceChildren(h, el('p', 'px-hint', back.length + ahead.length ? 'Newest first. Tap one to go back to just before it.' : 'Nothing has changed since you opened the app.'), ul, btn('🛟 Sounds I didn’t save', () => { sheet.close(); rescue(); }, 'tape-yes'), btn('Done', () => sheet.close())); ul.scrollTop = top;
  }
  function open() { list(); if (!sheet.open) sheet.showModal(); }
  return { note, hush, line, open, undo: () => step(-1), redo: () => step(1), canUndo: () => back.length > 0, canRedo: () => ahead.length > 0, newStep() { stamp = 0; }, all() { for (const k of Object.keys(parts)) note(k); } };
}
