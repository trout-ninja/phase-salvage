// Phase Salvage · Intensity for a synth voice: one knob that opens the filter, bites harder and roughs it up, or calms all three down. h goes from −1 to 1; 0 changes nothing.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function heatUp(l, h) {
  l.cutoff = clamp((l.cutoff || 2000) * 2 ** (h * 1.7), 60, 16000); l.envAmount = clamp((l.envAmount || 0) + h * .9, 0, 5); l.resonance = clamp((l.resonance || .7) + Math.max(0, h) * 1.6, .1, 18); l.dirt = clamp((l.dirt || 0) + h * .35, 0, 1);
}
