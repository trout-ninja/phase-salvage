// Phase Salvage · a light reverb. Eight short echoes feed each other until they blur into a room.
// It sounds like the old one, at a fraction of the work, because nothing has to be calculated for the whole tail at once.
const LINES = [.0297, .0371, .0411, .0437, .0533, .0617, .0719, .0833], AP = [[.0051, .0077], [.0043, .0083]];
export function makeSpace(ctx, { decay = 2, big = 1, damp = 4200, level = 1 } = {}) {
  const nodes = [], keep = n => { nodes.push(n); return n; }, G = v => { const g = keep(ctx.createGain()); g.gain.value = v; return g; }, D = t => { const d = keep(ctx.createDelay(.25)); d.delayTime.value = t; return d; };
  const input = G(1), split = keep(ctx.createChannelSplitter(2)), merge = keep(ctx.createChannelMerger(2)), output = G(level), sum = G(-2 / LINES.length); input.channelCount = 2; input.channelCountMode = 'explicit'; sum.channelCount = 1; sum.channelCountMode = 'explicit';
  input.connect(split); merge.connect(output);
  // First a little smearing, so single notes don't come back as separate taps.
  const fed = [0, 1].map(c => { let from = split, port = c; for (const t of AP[c]) { const a = G(1), b = D(t), back = G(.6), fore = G(-.6), out = G(1); from.connect(a, port); a.connect(b); b.connect(back).connect(a); a.connect(fore).connect(out); b.connect(out); from = out; port = 0; } return from; });
  const lines = LINES.map((t, i) => { const d = D(t), lp = keep(ctx.createBiquadFilter()), g = G(0), out = G((i >> 1) % 2 ? -.5 : .5); lp.type = 'lowpass'; lp.Q.value = -3; lp.frequency.value = damp; fed[i % 2].connect(d); d.connect(lp).connect(g); g.connect(d); g.connect(sum); d.connect(out).connect(merge, 0, i % 2); return { d, g, lp, t }; }); for (const l of lines) sum.connect(l.d);
  let was = '';
  function set(o, now = false) { const k = JSON.stringify(o); if (k === was) return; was = k; const { decay: s, big: b = 1 } = o, at = ctx.currentTime; for (const l of lines) { const t = l.t * b, v = 10 ** (-3 * t / Math.max(.1, s)); if (now) { l.d.delayTime.value = t; l.g.gain.value = v; } else { l.d.delayTime.setTargetAtTime(t, at, .06); l.g.gain.setTargetAtTime(v, at, .03); } } }
  set({ decay, big }, true);
  return { input, output, set, dispose() { for (const n of nodes) try { n.disconnect(); } catch { /* gone */ } } };
}
