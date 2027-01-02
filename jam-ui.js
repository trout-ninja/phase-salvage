// The few building blocks every screen is made of.
import { store } from './jam-store.js';
import { clamp } from './jam-music.js';
export function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n[k] = v; else if (k === 'label') n.setAttribute('aria-label', v); else if (k === 'pressed') n.setAttribute('aria-pressed', v === 'no' ? 'false' : 'true'); else if (k === 'data') Object.assign(n.dataset, v); else n.setAttribute(k, v); }
  if (tag === 'button' && !props.type) n.type = 'button'; n.append(...kids.flat().filter(x => x != null && x !== false)); return n;
}
export const btn = (text, onclick, props = {}) => h('button', { text, onclick, ...props });
// A sheet that comes up from the bottom.
export function sheet(title, build, { done = 'Close', onclose } = {}) {
  const body = h('div', { class: 'sheet-body' }), head = h('h2', { text: title, tabindex: -1, autofocus: true }), box = h('dialog', { class: 'sheet' }, h('header', {}, head, btn(done, () => box.close(), { class: 'quiet' })), body);
  const api = { box, body, title: t => { head.textContent = t; }, close: () => box.close(), draw() { const y = body.scrollTop; body.replaceChildren(...[build(api)].flat().filter(Boolean)); body.scrollTop = y; } };
  box.onclick = e => { if (e.target === box) box.close(); }; box.onclose = () => { box.remove(); onclose?.(); }; document.body.append(box); api.draw(); box.showModal(); return api;
}
let told = null, tm = 0;
export function say(text, act = '', f = null, ms = act ? 6000 : 2600) {
  told?.remove(); clearTimeout(tm); const host = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body; told = h('div', { class: 'toast', role: 'status' }, h('span', { text }), act && btn(act, () => { told?.remove(); f(); })); host.append(told); tm = setTimeout(() => told?.remove(), ms);
}
export const hush = () => told?.remove();
export function askName(title, name, ok, go) {
  return sheet(title, s => { const i = h('input', { value: name, maxlength: 60, label: 'Name', autocomplete: 'off', enterkeyhint: 'done' }); i.value = name; const f = h('form', { class: 'name', onsubmit: e => { e.preventDefault(); const n = i.value.trim(); if (n && go(n) !== false) s.close(); } }, i, h('button', { type: 'submit', class: 'main', text: ok })); return f; }, { done: 'Cancel' });
}
// Save what is on now. A name that is taken asks whether to replace it.
export function keepIt(kind, title, name, data, after) {
  const put = (n, over) => { const x = store.keep(kind, n, { ...data, ...(data.from ? { name: n } : {}) }, over); if (x) { after?.(x); say('“' + n + '” is saved.'); } return !!x; };
  askName(title, name, 'Save', n => { const old = store.named(kind, n); if (!old) return put(n); sheet('“' + n + '” is already there', s => [btn('Replace it', () => { s.close(); put(n, old.id); }, { class: 'main wide' }), btn('Keep both', () => { s.close(); put(store.free(kind, n)); }, { class: 'wide' })], { done: 'Cancel' }); });
}
// A control you drag sideways. The record changes as you go, and the tile keeps up by itself.
export function tile(name, [to01, from01], write, get, set, home) {
  const out = h('b'), t = h('div', { class: 'tile', role: 'slider', tabindex: 0, label: name, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { text: name }), out);
  t.sync = () => { const v = get(), p = clamp(to01(v), 0, 1); t.style.setProperty('--p', (p * 100).toFixed(1) + '%'); out.textContent = write(v); t.setAttribute('aria-valuenow', Math.round(p * 100)); t.setAttribute('aria-valuetext', write(v)); };
  let d = null, tap = 0; const put = p => { set(from01(clamp(p, 0, 1))); t.sync(); };
  t.onpointerdown = e => { d = { id: e.pointerId, x: e.clientX, y: e.clientY, p: clamp(to01(get()), 0, 1), on: false }; };
  t.onpointermove = e => { if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.on) { if (Math.abs(dx) < 6) return; if (Math.abs(dy) > Math.abs(dx)) { d = null; return; } d.on = true; d.x = e.clientX; t.setPointerCapture(e.pointerId); t.classList.add('moving'); return; } put(d.p + dx / (t.offsetWidth * .95)); };
  const end = e => { if (!d || e.pointerId !== d.id) return; const was = d; d = null; t.classList.remove('moving'); if (was.on || e.type !== 'pointerup') return; const now = performance.now(); if (now - tap < 350 && home != null) { set(home()); t.sync(); tap = 0; } else tap = now; }; t.onpointerup = end; t.onpointercancel = end;
  t.onkeydown = e => { const k = { ArrowRight: .02, ArrowUp: .02, ArrowLeft: -.02, ArrowDown: -.02 }[e.key]; if (k) { e.preventDefault(); put(to01(get()) + k); } }; t.sync(); return t;
}
export const choice = (name, list, value, set) => { const s = h('select', { label: name, onchange: e => set(list[e.target.selectedIndex][0]) }, list.map(([, t]) => h('option', { text: t }))); s.selectedIndex = Math.max(0, list.findIndex(([v]) => v === value || Math.abs(v - value) < .001)); return h('label', { class: 'pick' }, h('span', { text: name }), s); };
