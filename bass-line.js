// Map the recorded performance onto its backing file's time axis. Frozen takes
// are immutable; edited versions are separate objects and build their own model.
import {clamp, noteName, noteSpans} from './tape-tools.js';

const models = new WeakMap();
const pitchName = midi => noteName(midi) + (Math.floor(midi / 12) - 1);

export function bassLineModel(take) {
  if (!take) return null;
  if (models.has(take)) return models.get(take);
  const segments = [];
  let low = Infinity, high = -Infinity, notes = 0;
  for (const {on, end, slides} of noteSpans(take, true)) {
    const until = clamp(end, 0, take.duration);
    let from = clamp(on.t, 0, until), pitch = on.midi, previousPitch = null;
    function add(to) {
      if (to <= from || !Number.isFinite(pitch)) return;
      segments.push({a:take.start + from, b:take.start + to, pitch, previousPitch, ghost:!!on.ghost, accent:!!on.accent});
      low = Math.min(low, pitch); high = Math.max(high, pitch);
    }
    const before = segments.length;
    for (const slide of slides) {
      if (!Number.isFinite(slide.midi) || slide.midi === pitch) continue;
      const time = clamp(slide.t, from, until);
      add(time);
      previousPitch = pitch; pitch = slide.midi; from = time;
    }
    add(until);
    if (segments.length > before) notes++;
  }
  segments.sort((a, b) => a.a - b.a);
  const model = {segments, low, high, notes, range: notes ? pitchName(low) + '–' + pitchName(high) : ''};
  models.set(take, model);
  return model;
}

export function drawBassLine(ctx, model, {start, end, w, h, ratio}) {
  if (!model?.notes) return;
  const r = ratio, top = 19*r, bottom = Math.max(top + r, h - 21*r), height = bottom - top;
  const center = (model.high + model.low) / 2, range = Math.max(5, model.high - model.low + 1);
  const y = pitch => top + height * (.5 + (center - pitch) / range);
  const x = t => (t - start) * w / (end - start);
  const barHeight = clamp(height / range * .77, 3*r, 11*r);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, top - 3*r, w, height + 6*r); ctx.clip();
  ctx.font = Math.round(10*r) + 'px ui-monospace,monospace';
  const pitchRows = model.low === model.high ? [model.low] : [model.low, model.high];
  for (const pitch of pitchRows) {
    ctx.fillStyle = '#6b779077'; ctx.fillRect(0, y(pitch), w, r);
  }
  for (const seg of model.segments) {
    if (seg.a > end) break;
    if (seg.b <= start) continue;
    const x1 = Math.max(0, x(seg.a)), x2 = Math.min(w, x(seg.b)), row = y(seg.pitch);
    const width = Math.max(r, x2 - x1);
    if (seg.previousPitch !== null && seg.a >= start) {
      ctx.strokeStyle = '#c8b6ff'; ctx.lineWidth = 1.2*r;
      ctx.beginPath(); ctx.moveTo(x1, y(seg.previousPitch)); ctx.lineTo(x1, row); ctx.stroke();
    }
    const topY = row - barHeight/2;
    if (seg.ghost) {
      ctx.fillStyle = '#15313c'; ctx.fillRect(x1, topY, width, barHeight);
      ctx.strokeStyle = '#8eddf6'; ctx.lineWidth = r; ctx.setLineDash([3*r, 2*r]);
      ctx.strokeRect(x1, topY, width, barHeight); ctx.setLineDash([]);
    } else {
      ctx.fillStyle = seg.accent ? '#ffd07d' : '#c2acff';
      ctx.fillRect(x1, topY, width, barHeight);
    }
    if (seg.accent && seg.a >= start) {
      ctx.fillStyle = seg.ghost ? '#ffcf79' : '#80521a';
      ctx.fillRect(x1+r, topY, Math.min(width, 2*r), barHeight);
    }
    if (width > 39*r && barHeight >= 8*r) {
      ctx.font = Math.round(Math.min(10*r,barHeight)) + 'px ui-monospace,monospace';
      ctx.fillStyle = seg.ghost ? '#b7eaff' : '#292034';
      ctx.fillText(pitchName(seg.pitch), x1 + 5*r, row + 3*r);
    }
  }
  ctx.font = Math.round(9*r) + 'px ui-monospace,monospace';
  for (const pitch of pitchRows) {
    const text = pitchName(pitch);
    ctx.fillStyle = '#122129cf'; ctx.fillRect(0, y(pitch)-5*r, ctx.measureText(text).width+5*r, 10*r);
    ctx.fillStyle = '#efddff'; ctx.fillText(text, 2*r, y(pitch)+3*r);
  }
  ctx.restore();
}
