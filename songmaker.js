// Phase Salvage · song making: turns one long run into parts, on the bar lines.
export const NOTE_LEAD = .08;   // a note this close before a cut belongs to the next part

// A silent track of the right length. Low rate and mono, so a long song stays small on a phone.
export function silentFile(seconds, name) {
  const rate = 8000, n = Math.ceil(seconds * rate), b = new ArrayBuffer(44 + n * 2), d = new DataView(b), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 2, true);
  return new File([b], name + '.wav', { type: 'audio/wav' });
}

// What each bar sounds like: which notes, and where they fall.
function barShapes(events, bar, bars, meter) {
  const slots = meter * 4, out = Array.from({ length: bars }, () => ({ n: 0, pitch: new Float32Array(12), beat: new Float32Array(slots) }));
  for (const e of events) { if (e.type !== 'on') continue; const t = e.t + bar / slots / 2, i = Math.floor(t / bar), b = out[i]; if (!b) continue; b.n++; b.pitch[(e.midi % 12 + 12) % 12]++; b.beat[Math.min(slots - 1, Math.floor((t - i * bar) / bar * slots))]++; }
  return out;
}
const cosine = (a, b) => { let x = 0, y = 0, z = 0; for (let i = 0; i < a.length; i++) { x += a[i] * b[i]; y += a[i] ** 2; z += b[i] ** 2; } return !y && !z ? 1 : !y || !z ? 0 : x / Math.sqrt(y * z); };
const alike = (a, b) => !a.n && !b.n ? 1 : !a.n || !b.n ? 0 : cosine(a.pitch, b.pitch) * .6 + cosine(a.beat, b.beat) * .4;
const partAlike = (S, p, q) => { const n = p.to - p.from; if (n !== q.to - q.from) return 0; let s = 0; for (let i = 0; i < n; i++) s += alike(S[p.from + i], S[q.from + i]); return s / n; };

// Cut into phrases: four and eight bars are the natural lengths, and a change in what you play earns a cut.
export function cutParts(events, bar, meter, bars, drones = []) {
  // Bars with only a drone in them count as played.
  const S = barShapes(events, bar, bars, meter), used = i => S[i].n || drones.some(d => d.at < (i + 1) * bar - .05 && d.at + d.len > i * bar + .05);
  let first = 0, last = bars; while (first < bars && !used(first)) first++; while (last > first && !used(last - 1)) last--;
  if (first >= last) return [];
  const change = b => { if (b <= first || b >= last) return 0; let s = 0, n = 0; for (let k = 0; k < 2; k++) if (b - 1 - k >= first && b + k < last) { s += 1 - alike(S[b - 1 - k], S[b + k]); n++; } return n ? s / n : 0; };
  const price = { 1: 1.5, 2: .75, 3: 1.1, 4: 0, 5: 1.1, 6: .8, 7: 1.1, 8: .35 }, best = Array(last + 1).fill(Infinity), from = Array(last + 1).fill(-1); best[first] = 0;
  for (let b = first + 1; b <= last; b++) for (let len = 1; len <= 8 && b - len >= first; len++) { const a = b - len; let inner = 0; for (let k = a + 1; k < b; k++) inner += Math.max(0, change(k) - .45) * 1.6; const c = best[a] + price[len] + .5 + inner - change(a) * .5; if (c < best[b]) { best[b] = c; from[b] = a; } }
  const parts = []; for (let b = last; b > first; b = from[b]) parts.unshift({ from: from[b], to: b, times: 1, drop: false });
  return nameParts(events, bar, meter, bars, parts);
}
// Parts that are nearly the same share a letter: A, B, A 2.
export function nameParts(events, bar, meter, bars, parts) {
  const S = barShapes(events, bar, bars, meter), kinds = [];
  for (const p of parts) { let k = kinds.find(x => partAlike(S, x.p, p) > .82); if (!k) kinds.push(k = { p, letter: String.fromCharCode(65 + kinds.length % 26), n: 0 }); k.n++; p.name = k.letter + (k.n > 1 ? ' ' + k.n : ''); p.notes = 0; for (let i = p.from; i < p.to; i++) p.notes += S[i].n; }
  return parts;
}
// A note played a hair before the bar line is meant for the bar line.
export function tidyRun(events, cuts) {
  const moved = new Map(), out = events.map(e => ({ ...e }));
  for (const e of out) if (e.type === 'on') { const c = cuts.find(c => c > e.t && c - e.t < NOTE_LEAD); if (c != null) { moved.set(e.id, c); e.t = c; } else moved.delete(e.id); } else if (e.type === 'off' && moved.has(e.id)) e.t = Math.max(e.t, moved.get(e.id) + .04);
  return out.sort((a, b) => a.t - b.t);
}
