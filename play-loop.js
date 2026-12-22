// The same decoded wave is used for the Play overview, loop editor and Takes.
// Index in small batches so loading a long stereo recording doesn't stall the pads.
import {bassLineModel, drawBassLine} from './bass-line.js';
const indexes = new WeakMap();
const plots = new WeakMap();
const blockSize = 256;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const labelTime = seconds => {
  const ms = Math.round(Math.max(0, seconds) * 1000);
  return Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0');
};
function readTime(text) {
  const value = text.trim().replace(',', '.');
  const clock = /^(\d+):(\d{1,2}(?:\.\d{1,3})?)$/.exec(value);
  if (clock) return Number(clock[2]) < 60 ? 60 * Number(clock[1]) + Number(clock[2]) : NaN;
  return /^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(value) ? Number(value) : NaN;
}

function sourceIndex(buffer) {
  let index = indexes.get(buffer);
  if (index) return index;
  const channels = Array.from({length: buffer.numberOfChannels}, (_, i) => buffer.getChannelData(i));
  const count = Math.ceil(buffer.length / blockSize);
  index = {channels, low: new Float32Array(count), high: new Float32Array(count), ready: false};
  indexes.set(buffer, index);
  let block = 0;
  function build() {
    const deadline = performance.now() + 5;
    while (block < count && performance.now() < deadline) {
      const stop = Math.min(count, block + 32);
      for (; block < stop; block++) {
        const from = block * blockSize, to = Math.min(buffer.length, from + blockSize);
        let low = Infinity, high = -Infinity;
        for (const data of channels) {
          for (let i = from; i < to; i++) {
            if (data[i] < low) low = data[i];
            if (data[i] > high) high = data[i];
          }
        }
        index.low[block] = low;
        index.high[block] = high;
      }
    }
    if (block < count) setTimeout(build, 8);
    else index.ready = true;
  }
  setTimeout(build, 0);
  return index;
}

function pixelEnvelope(buffer, index, start, end, width) {
  const low = new Float32Array(width), high = new Float32Array(width);
  const sr = buffer.sampleRate, samplesPerPixel = (end - start) * sr / width;
  let peak = 0;
  for (let x = 0; x < width; x++) {
    const from = clamp(Math.floor(start * sr + samplesPerPixel * x), 0, buffer.length - 1);
    const to = clamp(Math.floor(start * sr + samplesPerPixel * (x + 1)), from + 1, buffer.length);
    let min = Infinity, max = -Infinity;
    const firstBlock = Math.ceil(from / blockSize), lastBlock = Math.floor(to / blockSize);
    if (index.ready && firstBlock < lastBlock) {
      for (let block = firstBlock; block < lastBlock; block++) {
        min = Math.min(min, index.low[block]);
        max = Math.max(max, index.high[block]);
      }
      for (const data of index.channels) {
        for (let i = from; i < firstBlock * blockSize; i++) {
          min = Math.min(min, data[i]); max = Math.max(max, data[i]);
        }
        for (let i = lastBlock * blockSize; i < to; i++) {
          min = Math.min(min, data[i]); max = Math.max(max, data[i]);
        }
      }
    } else {
      // Render an immediate preview while the complete file index is building.
      const stride = index.ready ? 1 : Math.max(1, Math.floor((to - from) / blockSize));
      for (const data of index.channels) {
        for (let i = from; i < to; i += stride) {
          min = Math.min(min, data[i]); max = Math.max(max, data[i]);
        }
      }
    }
    low[x] = min; high[x] = max;
    peak = Math.max(peak, -min, max);
  }
  const gain = peak > 0 ? clamp(2 ** Math.floor(Math.log2(1 / peak)), 1, 16) : 1;
  return {low, high, gain};
}

export function drawBackingWave(canvas, buffer, options) {
  const {start = 0, end, a, b, playhead, bpm, meter, downbeat = 0, labels = false, peaks, tone = '', rollFrom = null} = options;
  if (!canvas.clientWidth || !canvas.clientHeight || !(end > start)) return;
  const ratio = Math.min(3, globalThis.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(canvas.clientWidth * ratio)), h = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const px = t => (t - start) / (end - start) * w;
  ctx.fillStyle = '#0b1a1c'; ctx.fillRect(0, 0, w, h);
  const left = clamp(px(a), 0, w), right = clamp(px(b), 0, w);
  // The lead-up before a take, then the loop: red while recording, green while a take plays back.
  if (Number.isFinite(rollFrom) && rollFrom < a) {
    ctx.fillStyle = '#1c2f3a'; ctx.fillRect(clamp(px(rollFrom), 0, w), 0, left - clamp(px(rollFrom), 0, w), h);
  }
  ctx.fillStyle = tone === 'rec' ? '#7c211c' : tone === 'play' ? '#147a43' : tone === 'ready' ? '#4c3a1a' : '#294338';
  ctx.fillRect(left, 0, right - left, h);
  const bar = 60 * meter / bpm;
  if (bar > 0 && Number.isFinite(bar)) {
    const spacing = (labels ? 54 : 14) * ratio;
    const stride = Math.max(1, Math.ceil(spacing / (w * bar / (end - start))));
    const first = Math.max(0, Math.ceil((start - downbeat) / (bar * stride)));
    ctx.font = Math.round(10 * ratio) + 'px ui-monospace,monospace';
    for (let index = first * stride; downbeat + index * bar <= end; index += stride) {
      const x = px(downbeat + index * bar);
      ctx.fillStyle = '#496556'; ctx.fillRect(Math.round(x), 0, ratio, h);
      if (labels && x < w - 25 * ratio) {
        ctx.fillStyle = '#b5c6b3'; ctx.fillText('Bar ' + (index + 1), x + 4 * ratio, 12 * ratio);
      }
    }
  }
  const top = labels && h > 54 * ratio ? 16 * ratio : 2 * ratio;
  const mid = top + (h - top) / 2, amp = (h - top - 2 * ratio) / 2;
  ctx.fillStyle = '#3c5c53'; ctx.fillRect(0, Math.floor(mid), w, ratio);
  let displayGain = 1;
  if (buffer?.length) {
    const index = sourceIndex(buffer);
    let plot = plots.get(canvas);
    if (!plot || plot.buffer !== buffer || plot.start !== start || plot.end !== end || plot.width !== w || plot.ready !== index.ready) {
      plot = {...pixelEnvelope(buffer, index, start, end, w), buffer, start, end, width:w, ready:index.ready};
      plots.set(canvas, plot);
    }
    if (options.autoGain) displayGain = plot.gain;
    ctx.fillStyle = options.bassLine?.notes ? '#669d87' : '#91dab7';
    // Filled envelope connects adjacent sample points even when zoomed to <1 sample per column.
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const y = mid - clamp(plot.high[x] * displayGain, -1, 1) * amp - .5 * ratio;
      if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = w - 1; x >= 0; x--) ctx.lineTo(x, mid - clamp(plot.low[x] * displayGain, -1, 1) * amp + .5 * ratio);
    ctx.closePath(); ctx.fill();
  } else {
    plots.delete(canvas);
    if (peaks?.length) {
      ctx.fillStyle = '#74988a';
      for (let x = 0; x < w; x++) {
        const v = Math.abs(peaks[Math.floor(x * peaks.length / w)] || 0);
        ctx.fillRect(x, mid - v * amp, 1, Math.max(1, 2 * v * amp));
      }
    }
  }
  drawBassLine(ctx,options.bassLine,{start,end,w,h,ratio});
  if (tone === 'rec' || tone === 'play') {
    ctx.fillStyle = tone === 'rec' ? '#ff6f61' : '#5dff9f';
    ctx.fillRect(left, 0, right - left, 2.5 * ratio); ctx.fillRect(left, h - 2.5 * ratio, right - left, 2.5 * ratio);
  }
  const marks = [[a, 'A'], [b, 'B']];
  if (Number.isFinite(rollFrom) && rollFrom < a - .02) marks.unshift([rollFrom, '▸']);
  for (const [time, title] of marks) {
    if (time < start || time > end) continue;
    const x = clamp(px(time), 0, w - 2 * ratio);
    ctx.fillStyle = title === '▸' ? '#8fd0ff' : '#ffbd61'; ctx.fillRect(x, 0, 2 * ratio, h);
    if (labels) {
      const bw = 16 * ratio, bh = 17 * ratio;
      const tabX = clamp(title !== 'B' ? x : x - bw, 0, Math.max(0, w - bw));
      ctx.fillRect(tabX, h - bh, bw, bh);
      ctx.fillStyle = '#302317'; ctx.font = 'bold ' + Math.round(12 * ratio) + 'px ui-monospace,monospace';
      ctx.fillText(title, tabX + 4 * ratio, h - 4 * ratio);
    }
  }
  if (Number.isFinite(playhead) && playhead >= start && playhead <= end) {
    ctx.fillStyle = '#fff4cf'; ctx.fillRect(clamp(px(playhead), 0, w - 2 * ratio), 0, 2 * ratio, h);
  }
  return displayGain;
}

export function setupPlayLoop({trigger, host, recorder, openTakes}) {
  const panel = document.createElement('dialog');
  panel.id = 'play-loop-editor';
  panel.setAttribute('aria-labelledby', 'play-loop-heading');
  panel.innerHTML = `
    <div class="loop-heading"><div><h2 id="play-loop-heading">Loop editor</h2><span data-loop-name></span></div>
      <button data-loop-op="bass-line" aria-pressed="false">Bass line</button><button data-loop-op="takes">Analyze song ›</button><button data-loop-op="close" aria-label="Close loop editor">Done</button></div>
    <canvas data-loop-detail aria-label="Backing waveform. Use Start, End or Move and the nudge controls to edit the loop."></canvas>
    <div class="loop-readings">
      <label>A <input type="text" data-loop-start inputmode="decimal" enterkeyhint="done" autocomplete="off" spellcheck="false" aria-label="Loop start time" aria-describedby="loop-time-hint"></label>
      <label>B <input type="text" data-loop-end inputmode="decimal" enterkeyhint="done" autocomplete="off" spellcheck="false" aria-label="Loop end time" aria-describedby="loop-time-hint"></label>
      <span data-loop-gain title="Display magnification; the audio level stays the same."></span><span data-loop-view></span></div>
    <div class="loop-tools loop-zoom" role="group" aria-label="Waveform view">
      <button data-loop-op="out" aria-label="Zoom out">Zoom −</button><button data-loop-op="in" aria-label="Zoom in">Zoom +</button>
      <button data-loop-op="fit">Fit loop</button><button data-loop-op="fit-take" hidden>Fit take</button><button data-loop-op="full">Full track</button>
      <label>View <input type="range" min="0" max="10000" step="1" value="0" data-loop-scroll aria-label="Scroll zoomed waveform"></label>
    </div>
    <div class="loop-tools loop-edits">
      <div role="group" aria-label="Edit target"><button data-loop-mode="start" aria-pressed="true">Start</button><button data-loop-mode="end" aria-pressed="false">End</button><button data-loop-mode="move" aria-pressed="false">Move</button><button data-loop-mode="from" aria-pressed="false" title="Where playback starts before a take">Play from</button></div>
      <div role="group" aria-label="Nudge selected target"><button data-loop-op="earlier" aria-label="Nudge earlier">−</button>
      <select data-loop-step aria-label="Nudge step"><option value="0.001">1 ms</option><option value="0.01" selected>10 ms</option><option value="0.1">100 ms</option><option value="beat">1 beat</option><option value="bar">1 bar</option></select>
      <button data-loop-op="later" aria-label="Nudge later">+</button></div>
      <button data-loop-op="undo" aria-label="Undo loop change">↶ Undo</button><button data-loop-op="redo" aria-label="Redo loop change">↷ Redo</button><button data-loop-op="hear-line" hidden>Hear take</button><button data-loop-op="audition">Play loop</button>
    </div>
    <div class="loop-footer"><span data-line-caption hidden></span><p data-loop-hint id="loop-time-hint" role="status"></p></div>`;
  host.append(panel);
  const q = sel => panel.querySelector(sel);
  const detail = q('[data-loop-detail]'), overview = trigger.querySelector('canvas'), scroll = q('[data-loop-scroll]');
  const startField = q('[data-loop-start]'), endField = q('[data-loop-end]');
  trigger.setAttribute('aria-controls', panel.id);
  trigger.setAttribute('aria-expanded', 'false');
  let viewStart = 0, viewEnd = 0, source = null, mode = 'start', drag = null, saving = false, errorMessage = '';
  let editingField = null;
  let showBassLine = false;
  let displayedTake = null;
  const lineCaption=q('[data-line-caption]'),hearLine=q('[data-loop-op="hear-line"]');
  const waveDescription=detail.getAttribute('aria-label');
  const info = () => recorder.trackInfo();
  const head = t => t.playhead ?? (t.playing && !t.count ? t.a + (t.b - t.a) * t.progress : null);
  function setView(from, span, duration) {
    const width = clamp(span, Math.min(.01, duration), duration);
    viewStart = clamp(from, 0, duration - width);
    viewEnd = viewStart + width;
  }
  function resetSource(t) {
    if (source !== t.sourceKey || viewEnd <= 0 || viewEnd > t.duration + .00001) {
      source = t.sourceKey; displayedTake = null; drag = null; setView(0, t.duration, t.duration);
    }
  }
  function frameTake(take, duration) {
    const length = Math.max(.1, take.duration);
    setView(take.start - length * .08, length * 1.16, duration);
  }
  function drawDetail(t = info()) {
    if (!panel.open) return;
    resetSource(t);
    const {a, b} = drag?.candidate || t, rollFrom = drag?.candidate?.from ?? t.rollFrom;
    const line = showBassLine ? recorder.getBassLine() : null;
    const model = bassLineModel(line?.take);
    if (line?.take !== displayedTake && model?.notes) {
      const nearby = model.segments.some(seg => seg.a < viewEnd && seg.b > viewStart);
      if (!nearby || line.take.duration < (viewEnd-viewStart)*.2) frameTake(line.take, t.duration);
    }
    displayedTake = line?.take;
    const gain = drawBackingWave(detail, recorder.getWaveBuffer(), {...t, start:viewStart, end:viewEnd, a, b, rollFrom,
      playhead:line?.playhead ?? head(t), bassLine:model, labels:true, autoGain:true});
    lineCaption.hidden = !showBassLine;
    hearLine.hidden = !showBassLine || !model?.notes;
    q('[data-loop-op="fit-take"]').hidden = hearLine.hidden;
    hearLine.disabled = t.recording;
    const hearLabel = line?.auditioning ? 'Stop take' : 'Hear take';
    if (hearLine.textContent !== hearLabel) hearLine.textContent = hearLabel;
    const caption = line?.message || (model?.notes ? line.take.name + ' · ' + model.notes + (model.notes===1?' note':' notes') + ' · ' + model.range :
      showBassLine ? 'This take has no recorded notes.' : '');
    if (lineCaption.textContent !== caption) lineCaption.textContent = caption;
    const description = showBassLine ? caption.replace(/\.$/,'') + '. ' + waveDescription : waveDescription;
    if (detail.getAttribute('aria-label') !== description) detail.setAttribute('aria-label',description);
    q('[data-loop-gain]').textContent = 'Wave ×' + (gain || 1);
    q('[data-loop-name]').textContent = t.name || 'Backing track';
    if (editingField !== startField) startField.value = labelTime(a);
    if (editingField !== endField) endField.value = labelTime(b);
    startField.disabled = endField.disabled = t.recording;
    q('[data-loop-view]').textContent = labelTime(viewStart) + ' – ' + labelTime(viewEnd);
    const room = t.duration - (viewEnd - viewStart);
    scroll.disabled = room < .00001;
    scroll.value = room > .00001 ? Math.round(viewStart / room * 10000) : 0;
    q('[data-loop-op="in"]').disabled = viewEnd - viewStart <= .01001;
    q('[data-loop-op="out"]').disabled = room < .00001;
    for (const el of panel.querySelectorAll('[data-loop-mode], [data-loop-step], [data-loop-op="earlier"], [data-loop-op="later"]')) el.disabled = t.recording;
    const auditionButton = q('[data-loop-op="audition"]');
    const auditionLabel = t.recording ? 'Stop recording' : t.playing ? 'Stop loop' : 'Play loop';
    if (auditionButton.textContent !== auditionLabel) auditionButton.textContent = auditionLabel;
    const tip = mode === 'from' ? 'Tap or drag left of A: a take plays in from there (▸) and records from A.' : mode === 'move' ? 'Drag to move the whole loop. Tap outside it to move it there.' :
      'Tap or drag anywhere on the wave to set the ' + mode + '.';
    const snap = t.snap && t.snap !== 'free' ? ' Snaps to ' + t.snap + '.' : '';
    const hint = errorMessage || (t.recording ? 'Stop recording to edit the loop.' :
      editingField ? 'Enter seconds or m:ss.mmm. Press Done to set the time.' :
      showBassLine && model?.notes ? 'Ghost = dashed blue · Accent = striped gold' : tip + snap);
    if (q('[data-loop-hint]').textContent !== hint) q('[data-loop-hint]').textContent = hint;
  }
  function close(returnFocus = true) {
    if (!panel.open) return;
    drag = null; panel.close(); host.classList.remove('loop-editing');
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus();
  }
  trigger.onclick = async () => {
    if (panel.open) return;
    errorMessage = ''; source = null;
    host.classList.add('loop-editing'); panel.show();
    trigger.setAttribute('aria-expanded', 'true');
    const initial = info();
    drawDetail(initial); q('[data-loop-mode="' + mode + '"]').focus();
    try {
      await recorder.prepareTrack();
      if (panel.open) {
        const ready = info();
        if (source === initial.sourceKey && ready.duration !== initial.duration &&
            viewStart === 0 && Math.abs(viewEnd - initial.duration) < .00001) {
          setView(0, ready.duration, ready.duration);
        }
        drawDetail(ready);
      }
    }
    catch (error) { errorMessage = error.message; drawDetail(); }
  };
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
  });
  window.addEventListener('phase-tab', e => { if (e.detail !== 'play') close(false); });
  function target(a, b) { return mode === 'from' ? info().rollFrom ?? a : mode === 'start' ? a : mode === 'end' ? b : (a + b) / 2; }
  function selectMode(next) {
    mode = next;
    for (const el of panel.querySelectorAll('[data-loop-mode]')) el.setAttribute('aria-pressed', String(el.dataset.loopMode === mode));
  }
  function candidate(a, b, value, duration) {
    const gap = Math.min(.03, duration);
    if (mode === 'from') return {a, b, from:clamp(value, 0, a)};
    if (mode === 'start') return {a:clamp(value, 0, Math.max(0, b - gap)), b};
    if (mode === 'end') return {a, b:clamp(value, Math.min(duration, a + gap), duration)};
    const length = b - a, next = clamp(value - length / 2, 0, Math.max(0, duration - length));
    return {a:next, b:next + length};
  }
  async function commit(region) {
    const t = info();
    if (region?.from != null) {
      try { recorder.setRollFrom(region.from >= t.a - .02 ? 'a' : 'mark', region.from); } catch (error) { errorMessage = error.message; }
      drawDetail(); return;
    }
    if (t.recording || saving || (Math.abs(t.a - region.a) < 1e-8 && Math.abs(t.b - region.b) < 1e-8)) return;
    saving = true; errorMessage = '';
    try { await recorder.setPlayRegion(region.a, region.b); }
    catch (error) { errorMessage = error.message; }
    finally { saving = false; drawDetail(); }
  }
  for (const field of [startField, endField]) {
    const isStart = field === startField;
    let initial = '';
    field.addEventListener('focus', () => {
      editingField = field; initial = field.value; errorMessage = '';
      selectMode(isStart ? 'start' : 'end'); field.select(); drawDetail();
    });
    field.addEventListener('input', () => {
      field.removeAttribute('aria-invalid'); errorMessage = '';
    });
    function finish(keepFocusOnError) {
      if (editingField !== field) return true;
      const t = info(), value = readTime(field.value);
      const gap = Math.min(.025, t.duration);
      const low = isStart ? 0 : t.a + gap, high = isStart ? t.b - gap : t.duration;
      const changed = field.value !== initial;
      // An edge at the final sample may display rounded up by half a millisecond.
      if (changed && (!Number.isFinite(value) || value < low - .0005 || value > high + .0005)) {
        errorMessage = 'Enter ' + (isStart ? 'A' : 'B') + ' between ' + labelTime(low) + ' and ' +
          labelTime(high) + ', as seconds or m:ss.mmm.';
        if (keepFocusOnError) {field.setAttribute('aria-invalid','true'); drawDetail(); return false;}
      } else if (changed && !t.recording) {
        const next = clamp(value, low, high);
        void commit(isStart ? {a:next, b:t.b} : {a:t.a, b:next});
      }
      editingField = null; field.removeAttribute('aria-invalid'); drawDetail(); return true;
    }
    field.addEventListener('blur', () => finish(false));
    field.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== 'Escape') return;
      event.preventDefault(); event.stopPropagation();
      if (event.key === 'Escape') {
        editingField = null; field.removeAttribute('aria-invalid'); errorMessage = '';
        field.blur(); drawDetail(); return;
      }
      if (finish(true)) field.blur();
    });
  }
  const timeAt = e => {
    const rect = detail.getBoundingClientRect();
    return viewStart + (viewEnd - viewStart) * clamp((e.clientX - rect.left) / rect.width, 0, 1);
  };
  function preview(event) {
    const t = info(), pos = timeAt(event);
    let value = pos + drag.offset;
    if (drag.grabbed && Math.abs(event.clientX - drag.startX) < 1) {
      drag.candidate = {a:drag.a, b:drag.b}; drawDetail(t); return;
    }
    if (mode === 'move') {
      value = drag.anchor + (pos - drag.origin);
      // Snap the loop's leading edge while preserving its length.
      const half = (drag.b - drag.a) / 2;
      value = recorder.snapTime(value - half) + half;
    } else value = recorder.snapTime(value);
    drag.candidate = candidate(drag.a, drag.b, value, t.duration);
    drawDetail(t);
  }
  detail.addEventListener('pointerdown', event => {
    const t = info();
    if (drag || t.recording || saving || event.button !== 0) return;
    event.preventDefault(); detail.setPointerCapture(event.pointerId);
    const origin = timeAt(event);
    const box = detail.getBoundingClientRect();
    const x = event.clientX - box.left;
    let grabbed = false;
    if (box.bottom - event.clientY <= 25) {
      const handles = [['start', t.a], ['end', t.b]].filter(([, time]) => time >= viewStart && time <= viewEnd)
        .map(([which, time]) => {
          const marker = (time - viewStart) / (viewEnd - viewStart) * box.width;
          const center = clamp(marker + (which === 'start' ? 8 : -8), 8, box.width - 8);
          return {which, distance:Math.abs(x - center)};
        }).filter(handle => handle.distance <= 15).sort((a, b) => a.distance - b.distance);
      if (handles.length) {selectMode(handles[0].which); grabbed = true;}
    }
    drag = {id:event.pointerId, a:t.a, b:t.b, origin, grabbed, startX:event.clientX,
      offset:grabbed ? target(t.a, t.b) - origin : 0, anchor:origin >= t.a && origin <= t.b ? (t.a + t.b) / 2 : origin};
    errorMessage = ''; preview(event);
  });
  detail.addEventListener('pointermove', event => { if (drag?.id === event.pointerId) preview(event); });
  detail.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    preview(event);
    const region = drag.candidate; drag = null; commit(region);
  });
  for (const type of ['pointercancel','lostpointercapture']) detail.addEventListener(type, event => {
    if (drag?.id === event.pointerId) {drag = null; drawDetail();}
  });
  scroll.oninput = () => {
    const t = info(), span = viewEnd - viewStart;
    setView((t.duration - span) * Number(scroll.value) / 10000, span, t.duration); drawDetail(t);
  };
  panel.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    errorMessage = '';
    const t = info(), which = button.dataset.loopMode, op = button.dataset.loopOp;
    if (which) {
      selectMode(which);
    } else if (op === 'close') { close(); return; }
    else if (op === 'bass-line') {
      showBassLine = !showBassLine;
      button.setAttribute('aria-pressed',String(showBassLine));
    } else if (op === 'hear-line') {
      try { await recorder.toggleBassLineAudio(); } catch (error) { errorMessage = error.message; }
    }
    else if (op === 'takes') { close(false); openTakes(); return; }
    else if (op === 'undo' || op === 'redo') {
      try { await (op === 'undo' ? recorder.undoLoop() : recorder.redoLoop()); } catch (error) { errorMessage = error.message; }
    }
    else if (op === 'audition') {
      try { await recorder.quickPlay(); } catch (error) { errorMessage = error.message; }
    } else if (op === 'earlier' || op === 'later') {
      const step = q('[data-loop-step]').value, beat = 60 / t.bpm;
      const amount = step === 'beat' ? beat : step === 'bar' ? beat * t.meter : Number(step);
      const region = candidate(t.a, t.b, target(t.a, t.b) + (op === 'earlier' ? -amount : amount), t.duration);
      await commit(region);
      const next = target(region.a, region.b), span = viewEnd - viewStart;
      if (next < viewStart || next > viewEnd) setView(next - span / 2, span, t.duration);
    } else if (op === 'full') setView(0, t.duration, t.duration);
    else if (op === 'fit-take') {
      const take=recorder.getBassLine().take;
      if(take)frameTake(take,t.duration);
    }
    else if (op === 'fit') {
      const length = t.b - t.a;
      setView(t.a - length * .125, length * 1.25, t.duration);
    } else if (op === 'in' || op === 'out') {
      const center = target(t.a, t.b), span = (viewEnd - viewStart) * (op === 'in' ? .5 : 2);
      const focus = center >= viewStart && center <= viewEnd ? center : (viewStart + viewEnd) / 2;
      setView(focus - span / 2, span, t.duration);
    }
    drawDetail();
  });
  return {drawOverview(t) {
    if (!panel.open) drawBackingWave(overview, recorder.getWaveBuffer(), {...t, start:0, end:t.duration, playhead:head(t)});
    else drawDetail(t);
  }};
}
