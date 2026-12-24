// Phase Salvage · the ♩ button on Play. Everything about speed in one place, and which bars you're working on.
// Length in beats, and how it's written.
const DIVS = [[2, '½'], [1, '¼'], [.75, '⅛.'], [.5, '⅛'], [1 / 3, '⅛T'], [.25, '1/16'], [1 / 6, '16T'], [.125, '1/32']];
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), tidy = v => +(+v).toFixed(1), SPEEDS = [40, 60, 70, 80, 90, 100, 110, 120, 130, 140, 160, 174];
export const span = (n, unit) => n + ' ' + unit + (n === 1 ? '' : 's');

export function setupTempo({ api, recorder, extras }) {
  const box = el('dialog', 'tempo-panel'); box.setAttribute('aria-label', 'Tempo'); document.body.append(box); let taps = [], tapped = null;
  const say = e => api.status(e?.message || String(e)), go = f => async () => { try { await f(); } catch (e) { say(e); } draw(); };
  const chips = (label, list, now, pick) => { const w = el('div', 'tp-row'), c = el('div', 'tp-chips' + (list.length > 10 ? ' many' : '')); c.setAttribute('role', 'group'); c.setAttribute('aria-label', label); for (const [v, t] of list) { const b = btn(t, go(() => pick(v)), v === now || (typeof v === 'number' && Math.abs(v - now) < .001) ? 'on' : ''); b.setAttribute('aria-pressed', String(b.className === 'on')); c.append(b); } w.append(el('span', 'tp-label', label), c); return w; };
  const set = v => api.setJam(clamp(tidy(v), 30, 300));
  // Tap along. After a pause of two seconds it starts counting afresh.
  function tap(e) { e?.preventDefault?.(); const t = performance.now(); if (taps.length && t - taps.at(-1) > 2000) taps = []; taps.push(t); if (taps.length > 9) taps.shift(); if (taps.length > 2) { const gaps = taps.slice(1).map((x, i) => x - taps[i]).sort((a, b) => a - b), mid = gaps[gaps.length >> 1], good = gaps.filter(g => Math.abs(g - mid) < mid * .25); set(Math.round(60000 / (good.reduce((a, b) => a + b, 0) / good.length))); } readout(); }
  function readout() { const n = box.querySelector('.tp-now input'), t = recorder.trackInfo(), jam = api.jam(); if (n && document.activeElement !== n) n.value = tidy(jam ?? t.tempo); const b = box.querySelector('.tp-tap'); if (b) b.textContent = taps.length && taps.length < 3 ? 'Tap ' + (3 - taps.length) + ' more' : 'Tap the beat'; }
  function draw() {
    const t = recorder.trackInfo(), jam = api.jam(), song = tidy(t.tempo), on = t.playing || t.recording, now = jam ?? song, x = extras.speeds(), at = box.scrollTop, div = DIVS;
    const head = el('div', 'tp-head'); head.append(el('h2', '', '♩ Tempo'), btn('Done', () => box.close(), 'primary'));
    const main = el('div', 'tp-now'), n = el('input'); n.type = 'number'; n.inputMode = 'decimal'; n.min = 30; n.max = 300; n.step = 'any'; n.value = tidy(now); n.setAttribute('aria-label', 'Beats per minute'); n.onchange = go(() => { if (+n.value >= 30 && +n.value <= 300) set(+n.value); }); n.onkeydown = e => { if (e.key === 'Enter') n.blur(); };
    const tp = btn('Tap the beat', null, 'tp-tap'); tp.onpointerdown = tap; tp.onclick = e => { if (e.detail === 0 && !e.pointerType) tap(); }; const m = btn('−', go(() => set(now - 1))), p = btn('+', go(() => set(now + 1))); m.setAttribute('aria-label', 'One slower'); p.setAttribute('aria-label', 'One faster'); main.append(m, n, p, tp);
    const quick = chips('Quick picks', [...SPEEDS.map(v => [v, String(v)])], now, set), feel = el('div', 'tp-line'); feel.append(btn('½ speed', go(() => set(now / 2))), btn('2× speed', go(() => set(now * 2)))); if (jam != null) feel.append(btn('Match the song · ' + song, go(() => api.setJam(null))));
    const note = el('p', 'tp-note', on ? jam != null && Math.abs(jam - song) > .05 ? 'The song is playing at its own ' + song + '. Your ' + tidy(jam) + ' comes back when it stops.' : 'Everything follows the song at ' + song + ' while it plays.' : jam != null ? 'Your drones, arps, beat, click and echoes stay at ' + tidy(jam) + ' until you change it. “' + t.name.replace(/\.\w+$/, '') + '” still plays at ' + song + '.' : 'Set to the song’s own tempo. Pick another and it stays there until you change it.');
    const parts = [head, main, note, quick, feel];
    const off = ['off', 'Off'], speeds = [];
    speeds.push(chips('Synth arp', div, x.arp, v => extras.setSpeed('arp', v)));
    if (x.drones) speeds.push(chips('Drone pulse', [off, ...div], x.pulse ?? 'off', v => extras.setSpeed('pulse', v)), chips('Drone arp', [off, ...div], x.droneArp ?? 'off', v => extras.setSpeed('droneArp', v)));
    speeds.push(chips('Wobble', [off, ...div, ...(x.wobble === 'free' ? [['free', 'Free']] : [])], x.wobble ?? 'off', v => extras.setSpeed('wobble', v)));
    const sw = el('label', 'tp-row tp-swing'), r = el('input'); r.type = 'range'; r.min = 0; r.max = .6; r.step = .02; r.value = x.swing; r.setAttribute('aria-label', 'Swing'); const o = el('output', '', x.swing ? Math.round(x.swing * 100) + '%' : 'Off'); r.oninput = () => { extras.setSpeed('swing', +r.value); o.textContent = +r.value ? Math.round(r.value * 100) + '%' : 'Off'; }; sw.append(el('span', 'tp-label', 'Swing'), r, o); speeds.push(sw);
    parts.push(el('h3', '', 'How fast things move'), ...speeds, chips('Blend', [[0, 'Off'], [.3, 'Quick'], [.8, 'Smooth'], [1.8, 'Slow'], [3.5, 'Melt']], extras.blend(), v => extras.blend(v)), el('p', 'tp-note', 'When you let go or change notes, the old arp trails off and the old drone fades while the new one comes up. Off cuts straight over.'), el('h3', '', 'Keeping time'), chips('Click', [[false, 'Off'], [true, 'On']], x.click, v => extras.setSpeed('click', v)), chips('Count-in', [['off', 'Off'], ['record', 'Record'], ['both', 'Play + Rec']], t.countMode, v => recorder.setCountMode(v)));
    if (api.lineUp) { const w = el('div', 'tp-row'), b = btn('🎯 Line up my playing · ' + api.lineUp.text(), () => { box.close(); api.lineUp.open(); }, 'tp-sync'); w.append(el('span', 'tp-label', 'Sync'), b); parts.push(w); }
    parts.push(chips('Held keys', [['play', 'Let go on ▶'], ['both', 'On ▶ and ●'], ['never', 'Keep going']], extras.letGoMode(), v => extras.letGoMode(v)), el('p', 'tp-note', 'Held drones and a latched arp stop when the song starts and Hold turns off, so you only hear the keys you touch.'));
    parts.push(chips('Practice speed', [[1, 'Full'], [.9, '90%'], [.8, '80%'], [.7, '70%'], [.6, '60%'], [.5, 'Half']], t.practiceSpeed, v => recorder.setPractice(v)), el('p', 'tp-note', 'Practice speed slows the recording itself when you tap ▶, without changing its pitch.'));
    parts.push(el('h3', '', 'Which part you’re on'), where()); box.replaceChildren(...parts); box.scrollTop = at; readout();
  }
  // How much you work on at once, and moving on by that much.
  function where() {
    const s = recorder.span(), w = el('div', 'tp-where'), t = recorder.trackInfo(), a = el('div', 'tp-line'), b = el('div', 'tp-line'), move = (d, label) => { const x = btn(d < 0 ? '◂' : '▸', go(() => recorder.stepSpan(d))); x.setAttribute('aria-label', label); x.disabled = d < 0 ? s.first : s.last; return x; }, size = d => { const x = btn(d < 0 ? '−' : '+', go(() => recorder.setSpan(s.n + d))); x.setAttribute('aria-label', (d < 0 ? 'One fewer ' : 'One more ') + s.unit); x.disabled = d < 0 ? s.n <= 1 : s.last; return x; };
    a.append(move(-1, 'Back by ' + span(s.n, s.unit)), el('b', 'tp-name', s.name), move(1, 'On by ' + span(s.n, s.unit))); b.append(size(-1), el('b', 'tp-size', span(s.n, s.unit)), size(1)); if (s.sections) b.append(btn('By ' + (s.unit === 'bar' ? 'sections' : 'bars'), go(() => recorder.spanBy(s.unit === 'bar' ? 'section' : 'bar'))));
    b.append(btn('Whole song', go(() => recorder.wholeSong())));
    w.append(a, b, btn(t.playing ? '■ Stop' : '▶ Play it', go(() => recorder.quickPlay()), 'tp-play')); if (t.recording) for (const x of w.querySelectorAll('button')) if (!x.classList.contains('tp-play')) x.disabled = true; return w;
  }
  box.addEventListener('click', e => { if (e.target === box) box.close(); }); let was = '';
  setInterval(() => { const t = recorder.trackInfo(), sig = [t.playing, t.recording, t.tempo, t.a, t.b, t.name, api.jam()].join(); if (sig === was) return; was = sig; dispatchEvent(new CustomEvent('phase-tempo')); if (box.open && !box.querySelector('input:focus')) draw(); }, 200);
  return { open() { taps = []; draw(); if (!box.open) box.showModal(); box.scrollTop = 0; } };
}
