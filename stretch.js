// Phase Salvage · practice speed: play audio slower at the same pitch.
// It lays short overlapping pieces further apart, and slides each one a few milliseconds so the waves line up (WSOLA).
// tracks: [[left, right], …] of equal length. They all use the same slides, so they stay in step. The loop's end reads on into its start.
export async function stretch(tracks, speed, rate, pause = async () => {}) {
  const n = tracks[0][0].length, wide = Math.round(rate * .046), pieces = Math.max(2, Math.round(n / speed / wide)), hop = Math.round(n / speed / pieces), out = pieces * hop, slow = n / out, reach = Math.round(rate * .013), D = 6;
  const g = new Float32Array(Math.ceil(n / D)); for (const t of tracks) for (const c of t) for (let i = 0; i < g.length; i++) g[i] += c[i * D] || 0; const G = g.length, len = Math.floor(hop / D), R = Math.floor(reach / D), wrap = v => ((v % n) + n) % n, around = v => ((v % G) + G) % G;
  // Piece k is at full strength exactly on its own moment, so the first beat of the loop stays sharp.
  const at = new Int32Array(pieces + 1); at[0] = -hop;
  for (let k = 1; k < pieces; k++) {
    const ideal = Math.round(k * hop * slow) - hop, want = Math.floor((at[k - 1] + hop) / D), base = Math.floor(ideal / D); let best = 0, top = -Infinity;
    for (let s = -R; s <= R; s++) { let dot = 0, e = 1e-9; for (let i = 0; i < len; i += 2) { const x = g[around(base + s + i)]; dot += x * g[around(want + i)]; e += x * x; } const v = dot / Math.sqrt(e); if (v > top) { top = v; best = s; } }
    at[k] = ideal + best * D; if (k % 400 === 399) await pause(k / pieces);
  }
  at[pieces] = at[0]; const result = tracks.map(t => t.map(() => new Float32Array(out))), win = Float32Array.from({ length: hop }, (_, i) => .5 - .5 * Math.cos(Math.PI * i / hop));
  for (let t = 0; t < tracks.length; t++) { for (let c = 0; c < tracks[t].length; c++) { const x = tracks[t][c], y = result[t][c]; for (let k = 0; k < pieces; k++) { const a = wrap(at[k] + hop), b = wrap(at[k + 1]), o = k * hop; for (let i = 0; i < hop; i++) { const f = win[i]; y[o + i] = x[(a + i) % n] * (1 - f) + x[(b + i) % n] * f; } } } await pause(1); }
  return result;
}
