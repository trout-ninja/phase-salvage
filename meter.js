// Phase Salvage · time signatures.
// A song counts in its own beats: quarters for /4, eighths for /8. Tempo is always shown in quarter notes.
export const SIGNATURES = ['2/4', '3/4', '4/4', '5/4', '6/4', '7/4', '3/8', '5/8', '6/8', '7/8', '9/8', '10/8', '11/8', '12/8', '13/8', '15/8'];
export const parseSignature = s => { const m = /^(\d{1,2})\/(4|8)$/.exec(String(s)); return m && +m[1] >= 1 && +m[1] <= 16 ? { meter: +m[1], note: +m[2] } : null; };
export const signatureOf = x => (x?.meter || 4) + '/' + (x?.note === 8 ? 8 : 4);
export const quarterTempo = x => (x?.bpm || 96) * 4 / (x?.note === 8 ? 8 : 4);
// How long a bar is, in quarter notes.
export const barQuarters = x => (x?.meter || 4) * 4 / (x?.note === 8 ? 8 : 4);
// The way a bar is usually felt: 6/8 is 3+3, 7/8 is 2+2+3, 5/4 is 3+2.
export function groupsOf({ meter, note }) {
  if (note === 8) { if (meter > 3 && meter % 3 === 0) return Array(meter / 3).fill(3); if (meter <= 3) return [meter]; const g = []; let left = meter; while (left > 3) { g.push(left === 5 && meter === 5 ? 3 : 2); left -= g.at(-1); } g.push(left); return g; }
  return meter === 5 ? [3, 2] : meter === 7 ? [4, 3] : [meter];
}
// 2 = first beat of the bar, 1 = start of a group, 0 = the rest.
export function accentsOf(x) { const out = []; groupsOf(x).forEach((n, i) => { for (let k = 0; k < n; k++) out.push(k ? 0 : i ? 1 : 2); }); return out; }
export const signatureOptions = chosen => SIGNATURES.map(s => '<option' + (s === chosen ? ' selected' : '') + '>' + s + '</option>').join('');
