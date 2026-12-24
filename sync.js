// Phase Salvage · line up my playing. You play to what you hear, and that reaches you a moment after the phone sends it.
// This measures your delay with a tap-along and slides what you play by hand earlier by that much.
const KEY = 'phase:sync', WAYS = { near: 'Speaker or wire', air: 'Bluetooth' };
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }, btn = (t, f, c = '') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mid = l => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
export const BEAT = .6, LEAD = 4, CLICKS = 16;
// How late the taps are, in seconds: the middle one, and how much they wander.
export function measure(taps, first, beat = BEAT, lead = LEAD, clicks = CLICKS) {
  const off = taps.map(t => { const k = Math.floor((t - first + beat * .25) / beat); return k >= lead && k < clicks ? t - first - k * beat : null; }).filter(v => v != null); if (off.length < 7) return { few: true };
  const m = mid(off), near = off.filter(v => Math.abs(v - m) < .09), wander = mid(near.map(v => Math.abs(v - m))); return near.length < 7 || near.length < off.length * .7 || wander > .035 ? { uneven: true } : { late: clamp(m, 0, .45), wander };
}
export function setupSync({ api, recorder }) {
  const read = () => { try { return { way: 'near', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { way: 'near' }; } }; let s = read(); const save = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full */ } dispatchEvent(new Event('phase-sync')); };
  const own = () => Number.isFinite(s[s.way]) ? s[s.way] : null, guess = () => { const v = api.ctx?.()?.outputLatency; return Number.isFinite(v) ? clamp(v, 0, .4) : 0; }, late = () => own() ?? guess(), ms = v => Math.round(v * 1000) + ' ms';
  const text = () => own() != null ? ms(own()) + ' earlier' : guess() > .004 ? 'Automatic · ' + ms(guess()) : 'Not set';
  const box = el('dialog', 'approve-dialog sync-panel'); box.setAttribute('aria-label', 'Line up my playing'); document.body.append(box); let run = null, note = '', ended = -1e4;
  function halt() { if (!run) return; clearInterval(run.timer); for (const o of run.osc) try { o.stop(); } catch { /* already over */ } run = null; }
  async function begin() {
    halt(); note = ''; recorder.stopAll?.(); await api.audio(); const c = api.ctx(), first = c.currentTime + .35; run = { first, taps: [], osc: [] };
    for (let k = 0; k < CLICKS; k++) { const o = c.createOscillator(), g = c.createGain(), t = first + k * BEAT; o.frequency.value = k % 4 ? 880 : 1320; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + .06); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .07); run.osc.push(o); }
    run.timer = setInterval(() => { const pad = box.querySelector('.sync-pad'), k = Math.floor((c.currentTime - first) / BEAT); if (pad) pad.querySelector('b').textContent = k < 0 ? 'Get ready' : k < LEAD ? 'Listen… ' + (LEAD - k) : 'Tap along · ' + Math.max(0, CLICKS - k); if (c.currentTime > first + CLICKS * BEAT) finish(); }, 60); draw();
  }
  function finish() { const r = measure(run.taps, run.first); halt(); ended = performance.now(); if (r.late != null) { s[s.way] = r.late; save(); note = 'Set. You play ' + ms(r.late) + ' after the phone, so new recordings slide that much earlier.'; } else note = r.few ? 'I need more taps than that. Tap once on every click.' : 'Those taps wandered too much to be sure. Try again, once on every click.'; draw(); }
  function nudge(d) { s[s.way] = clamp(Math.round((late() + d) * 1000) / 1000, 0, .45); save(); note = ''; draw(); }
  function draw() {
    const h = el('h2', 'free-title', 'Line up my playing'), ways = el('div', 'tp-chips'), pad = el('button', 'sync-pad'), line = el('div', 'tp-line'), end = el('div', 'approve-actions'); h.tabIndex = -1; h.autofocus = true; pad.type = 'button';
    for (const [k, t] of Object.entries(WAYS)) { const b = btn(t, () => { halt(); s.way = k; save(); note = ''; draw(); }, k === s.way ? 'on' : ''); b.setAttribute('aria-pressed', String(k === s.way)); ways.append(b); }
    pad.append(el('b', '', run ? 'Get ready' : own() != null ? '▶ Measure again' : '▶ Start'), el('small', '', run ? 'once on every click' : 'then tap here with the clicks')); pad.onpointerdown = e => { if (!run) return; e.preventDefault(); const t = api.ctx().currentTime; if (t > run.first) run.taps.push(t); pad.classList.add('hit'); setTimeout(() => pad.classList.remove('hit'), 90); }; pad.onclick = () => { if (!run && performance.now() - ended > 900) void begin().catch(e => api.status(e.message)); };
    const a = btn('−10', () => nudge(-.01)), b = btn('+10', () => nudge(.01)); a.setAttribute('aria-label', '10 milliseconds less'); b.setAttribute('aria-label', '10 milliseconds more'); line.append(a, el('b', 'sync-now', text()), b, ...(own() != null ? [btn('Automatic', () => { delete s[s.way]; save(); note = ''; draw(); })] : []));
    end.append(btn('Done', () => box.close(), 'tape-yes')); box.replaceChildren(h, el('p', '', 'What are you listening on? Bluetooth is much later than the speaker, so each has its own setting.'), ways, pad, ...(note ? [el('p', 'sync-note', note)] : []), line, el('p', 'tp-note', 'If your recordings still land late, tap +10. If they land early, tap −10. This changes new recordings, not ones you already have.'), end);
  }
  box.addEventListener('close', halt); box.addEventListener('click', e => { if (e.target === box) box.close(); });
  // Mention it once, after the first recording made without it.
  let was = false; setInterval(() => { const on = recorder.trackInfo().recording; if (was && !on && !s.told && s.near == null && s.air == null) { s.told = true; save(); api.nudge?.('Recordings landing late or early?', [['Line them up', open]]); } was = on; }, 500);
  function open() { note = ''; draw(); if (!box.open) box.showModal(); }
  return { open, late, text, set: v => { s[s.way] = v; save(); } };
}
