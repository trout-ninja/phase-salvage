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

const markColors = {A:'#8fd0ff', B:'#ff8f7e', C:'#ffbd61'};
export function drawBackingWave(canvas, buffer, options) {
  const {start = 0, end, a, b, playhead, bpm, meter, downbeat = 0, labels = false, peaks, tone = '', rollFrom = null, tabs = labels, sections = null} = options;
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
  const byPart = labels && sections?.length > 1 && options.snap === 'section';
  const bar = 60 * meter / bpm;
  if (bar > 0 && Number.isFinite(bar)) {
    const spacing = (labels ? 54 : 14) * ratio;
    const stride = Math.max(1, Math.ceil(spacing / (w * bar / (end - start))));
    const first = Math.max(0, Math.ceil((start - downbeat) / (bar * stride)));
    ctx.font = Math.round(10 * ratio) + 'px ui-monospace,monospace';
    for (let index = first * stride; downbeat + index * bar <= end; index += stride) {
      const x = px(downbeat + index * bar);
      ctx.fillStyle = '#496556'; ctx.fillRect(Math.round(x), 0, ratio, h);
      if (labels && !byPart && x < w - 25 * ratio) {
        ctx.fillStyle = '#b5c6b3'; ctx.fillText('Bar ' + (index + 1), x + 4 * ratio, 12 * ratio);
      }
    }
  }
  if (byPart) {
    // Section names along the top, one per part of the song.
    let free = -1;
    ctx.font = 'bold ' + Math.round(10 * ratio) + 'px ui-monospace,monospace';
    for (const part of sections) {
      if (part.b <= start || part.a >= end) continue;
      const x = Math.max(0, px(part.a)), room = Math.min(w, px(part.b)) - x - 5 * ratio;
      ctx.fillStyle = '#d5b8ff'; ctx.fillRect(Math.round(x), 0, 1.5 * ratio, h);
      if (x < free || room < 12 * ratio) continue;
      let name = part.name;
      while (name.length > 1 && ctx.measureText(name).width > room) name = name.slice(0, -1);
      ctx.fillStyle = '#e6d6ff'; ctx.fillText(name, x + 4 * ratio, 12 * ratio);
      free = x + ctx.measureText(name).width + 6 * ratio;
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
  // A: playback starts. B: the take starts. C: the take ends.
  const marks = [[a, 'B'], [b, 'C']];
  if (Number.isFinite(rollFrom) && rollFrom < a - .02) marks.unshift([rollFrom, 'A']);
  for (const [time, title] of marks) {
    if (time < start || time > end) continue;
    const x = clamp(px(time), 0, w - 2 * ratio);
    ctx.fillStyle = markColors[title]; ctx.fillRect(x, 0, 2 * ratio, h);
    if (tabs) {
      const bw = 16 * ratio, bh = 17 * ratio;
      const tabX = clamp(title !== 'C' ? x : x - bw, 0, Math.max(0, w - bw));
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
      <button data-loop-op="audition" class="loop-play">▶ Play</button><button data-loop-op="bass-line" aria-pressed="false">Bass line</button><button data-loop-op="takes">Analyze song ›</button><button data-loop-op="close" aria-label="Close loop editor">Done</button></div>
    <canvas data-loop-detail aria-label="Backing waveform. Drag the A, B and C sliders below it, or pick one and use the nudge controls."></canvas>
    <div class="abc-lane" data-lane><button type="button" class="abc-handle" data-handle="from" data-letter="A" role="slider" aria-label="A: playback starts"><b>A</b><span>play</span></button><button type="button" class="abc-handle" data-handle="start" data-letter="B" role="slider" aria-label="B: the take starts"><b>B</b><span>rec</span></button><button type="button" class="abc-handle" data-handle="end" data-letter="C" role="slider" aria-label="C: the take ends"><b>C</b><span>end</span></button></div>
    <div class="loop-readings">
      <label class="abc-a">A <input type="text" data-loop-from inputmode="decimal" enterkeyhint="done" autocomplete="off" spellcheck="false" aria-label="A, playback start time" aria-describedby="loop-time-hint"></label>
      <label class="abc-b">B <input type="text" data-loop-start inputmode="decimal" enterkeyhint="done" autocomplete="off" spellcheck="false" aria-label="B, take start time" aria-describedby="loop-time-hint"></label>
      <label class="abc-c">C <input type="text" data-loop-end inputmode="decimal" enterkeyhint="done" autocomplete="off" spellcheck="false" aria-label="C, take end time" aria-describedby="loop-time-hint"></label>
      <div role="group" aria-label="How much you work on" class="loop-span"><button data-loop-op="span-back">◂</button><button data-loop-op="span-less">−</button><b data-loop-span></b><button data-loop-op="span-more">+</button><button data-loop-op="span-on">▸</button></div>
      <span data-loop-gain title="Display magnification; the audio level stays the same."></span><span data-loop-view></span></div>
    <div class="loop-tools loop-zoom" role="group" aria-label="Waveform view">
      <button data-loop-op="out" aria-label="Zoom out">Zoom −</button><button data-loop-op="in" aria-label="Zoom in">Zoom +</button>
      <button data-loop-op="fit">Fit loop</button><button data-loop-op="fit-take" hidden>Fit take</button><button data-loop-op="full">Full track</button><button data-loop-op="cut" hidden>✂ Find sections</button>
      <label>View <input type="range" min="0" max="10000" step="1" value="0" data-loop-scroll aria-label="Scroll zoomed waveform"></label>
    </div>
    <div class="loop-tools loop-edits">
      <div role="group" aria-label="Edit target"><button data-loop-mode="from" aria-pressed="false" title="A: where playback starts">A</button><button data-loop-mode="start" aria-pressed="true" title="B: where the take starts">B</button><button data-loop-mode="end" aria-pressed="false" title="C: where the take ends">C</button><button data-loop-mode="move" aria-pressed="false" title="Move B and C together">Move</button></div>
      <label class="loop-lock"><span class="word">Lock</span> <select data-loop-lock aria-label="Lock the sliders to"><option value="free">Off</option><option value="section">Sections</option><option value="bar">Bars</option><option value="beat">Beats</option></select></label>
      <div role="group" aria-label="Nudge selected target"><button data-loop-op="earlier" aria-label="Nudge earlier">−</button>
      <select data-loop-step aria-label="Nudge step"><option value="0.001">1 ms</option><option value="0.01" selected>10 ms</option><option value="0.1">100 ms</option><option value="beat">1 beat</option><option value="bar">1 bar</option></select>
      <button data-loop-op="later" aria-label="Nudge later">+</button></div>
      <button data-loop-op="undo" aria-label="Undo loop change">↶<span class="word"> Undo</span></button><button data-loop-op="redo" aria-label="Redo loop change">↷<span class="word"> Redo</span></button><button data-loop-op="hear-line" hidden>Hear take</button>
    </div>
    <div class="loop-footer"><span data-line-caption hidden></span><p data-loop-hint id="loop-time-hint" role="status"></p></div>`;
  host.append(panel);
  const q = sel => panel.querySelector(sel);
  queueMicrotask(() => { const e = q('[data-loop-step]'); if (!e) return; try { const v = localStorage.getItem('phase:nudge'); if ([...e.options].some(o => o.value === v)) e.value = v; } catch { /* private */ } e.addEventListener('change', () => { try { localStorage.setItem('phase:nudge', e.value); } catch { /* private */ } }); });
  const detail = q('[data-loop-detail]'), overview = trigger.querySelector('canvas'), scroll = q('[data-loop-scroll]');
  const fromField = q('[data-loop-from]'), lock = q('[data-loop-lock]'), lane = q('[data-lane]'), cutButton = q('[data-loop-op="cut"]');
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
      playhead:line?.playhead ?? head(t), bassLine:model, labels:true, tabs:false, autoGain:true});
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
    if (editingField !== fromField) fromField.value = labelTime(Math.min(a, rollFrom ?? a));
    if (editingField !== startField) startField.value = labelTime(a);
    if (editingField !== endField) endField.value = labelTime(b);
    fromField.disabled = startField.disabled = endField.disabled = lock.disabled = cutButton.disabled = t.recording;
    if (document.activeElement !== lock) lock.value = t.snap || 'free';
    cutButton.hidden = t.snap !== 'section' || recorder.sectionEdges().length > 2;
    placeHandles({from:Math.min(a, rollFrom ?? a), start:a, end:b}, t);
    q('[data-loop-view]').textContent = labelTime(viewStart) + ' – ' + labelTime(viewEnd);
    const room = t.duration - (viewEnd - viewStart);
    scroll.disabled = room < .00001;
    scroll.value = room > .00001 ? Math.round(viewStart / room * 10000) : 0;
    q('[data-loop-op="in"]').disabled = viewEnd - viewStart <= .01001;
    q('[data-loop-op="out"]').disabled = room < .00001;
    for (const el of panel.querySelectorAll('[data-loop-mode], [data-loop-step], [data-loop-op="earlier"], [data-loop-op="later"]')) el.disabled = t.recording;
    const sp = recorder.span(), many = sp.n + ' ' + sp.unit + (sp.n === 1 ? '' : 's'); if (q('[data-loop-span]').textContent !== many) q('[data-loop-span]').textContent = many;
    for (const [op, label, no] of [['span-back', 'Back by ' + many, sp.first], ['span-less', 'One fewer ' + sp.unit, sp.n <= 1], ['span-more', 'One more ' + sp.unit, sp.last], ['span-on', 'On by ' + many, sp.last]]) { const e = q('[data-loop-op="' + op + '"]'); e.setAttribute('aria-label', label); e.disabled = t.recording || no; }
    const auditionButton = q('[data-loop-op="audition"]');
    const auditionLabel = t.recording ? '■ Stop recording' : t.playing ? '■ Stop' : '▶ Play';
    if (auditionButton.textContent !== auditionLabel) auditionButton.textContent = auditionLabel;
    const bySection = t.snap === 'section', cut = recorder.sectionEdges().length > 2;
    const tip = bySection && !cut ? 'This song isn’t cut into sections yet. Tap ✂ Find sections, or change Lock.' :
      mode === 'from' ? (t.rollMode === 'mark' ? 'A: playback starts here, then the take starts at B.' : t.rollMode === 'a' ? 'Drag A left of B to hear the song lead into your take.' : 'A is set to “' + rollNames[t.rollMode] + '”. Drag it to choose your own point.') :
      mode === 'move' ? 'Drag to move B and C together.' : mode === 'start' ? 'B: the take starts here.' : 'C: the take ends here.';
    const snap = bySection ? cut ? ' Tap a section, or drag across several.' : '' : t.snap && t.snap !== 'free' ? ' Locked to ' + t.snap + 's.' : '';
    const hint = errorMessage || (t.recording ? 'Stop recording to edit the loop.' :
      editingField ? 'Enter seconds or m:ss.mmm. Press Done to set the time.' :
      showBassLine && model?.notes ? 'Ghost = dashed blue · Accent = striped gold' : tip + snap);
    if (q('[data-loop-hint]').textContent !== hint) q('[data-loop-hint]').textContent = hint;
  }
  const rollNames = {bar1:'1 bar before', bar2:'2 bars before', bar4:'4 bars before', prev:'the last part', song:'song start'};
  // The three sliders sit under the wave. When two points are close together the knobs spread apart, and a stem shows the exact spot.
  function placeHandles(times, t) {
    const width = lane.clientWidth, size = 44; if (!width) return;
    const knobs = [...lane.children], at = knobs.map(k => (times[k.dataset.handle] - viewStart) / (viewEnd - viewStart) * width);
    const place = at.map(x => clamp(x, size / 2, width - size / 2));
    // B holds its place; A gives way to the left and C to the right, unless there is no room.
    place[1] = clamp(place[1], size * 1.5 + 2, width - size * 1.5 - 2);
    place[0] = Math.min(place[0], place[1] - size - 2); place[2] = Math.max(place[2], place[1] + size + 2);
    knobs.forEach((knob, i) => {
      const time = times[knob.dataset.handle], off = at[i] < -1 || at[i] > width + 1;
      knob.style.transform = 'translateX(' + (place[i] - size / 2).toFixed(1) + 'px)';
      knob.style.setProperty('--stem', clamp(at[i] - place[i], -width, width).toFixed(1) + 'px');
      knob.classList.toggle('off', off); knob.classList.toggle('chosen', mode === knob.dataset.handle); knob.disabled = t.recording;
      knob.setAttribute('aria-valuemin', '0'); knob.setAttribute('aria-valuemax', t.duration.toFixed(3));
      knob.setAttribute('aria-valuenow', time.toFixed(3)); knob.setAttribute('aria-valuetext', labelTime(time));
    });
  }
  function close(returnFocus = true) {
    if (!panel.open) return;
    drag = null; panel.close(); host.classList.remove('loop-editing');
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus();
  }
  trigger.onclick = async () => {
    if (info().free) return;   // nothing to edit until the run is cut up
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
  function sectionUnder(time, edges = recorder.sectionEdges()) {
    const after = edges.findIndex(e => e > time), i = after < 0 ? edges.length - 2 : Math.max(0, after - 1);
    return {a:edges[i], b:edges[i + 1]};
  }
  function selectMode(next) {
    mode = next;
    for (const el of panel.querySelectorAll('[data-loop-mode]')) el.setAttribute('aria-pressed', String(el.dataset.loopMode === mode));
  }
  function candidate(a, b, value, duration) {
    const gap = Math.min(.03, duration);
    const edges = info().snap === 'section' ? recorder.sectionEdges() : [];
    if (edges.length > 2 && mode !== 'from') {
      // Locked to sections: an edge that would cross the other one pushes it to the next section line.
      const near = list => list.reduce((x, y) => Math.abs(y - value) < Math.abs(x - value) ? y : x);
      if (mode === 'start') { const v = near(edges.slice(0, -1)); return {a:v, b:b > v + .02 ? b : edges.find(e => e > v + .02)}; }
      if (mode === 'end') { const v = near(edges.slice(1)); return {a:a < v - .02 ? a : edges.filter(e => e < v - .02).pop(), b:v}; }
      return sectionUnder(value, edges);
    }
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
  for (const field of [fromField, startField, endField]) {
    const isStart = field === startField, isFrom = field === fromField;
    let initial = '';
    field.addEventListener('focus', () => {
      editingField = field; initial = field.value; errorMessage = '';
      selectMode(isFrom ? 'from' : isStart ? 'start' : 'end'); field.select(); drawDetail();
    });
    field.addEventListener('input', () => {
      field.removeAttribute('aria-invalid'); errorMessage = '';
    });
    function finish(keepFocusOnError) {
      if (editingField !== field) return true;
      const t = info(), value = readTime(field.value);
      const gap = Math.min(.025, t.duration);
      const low = isStart || isFrom ? 0 : t.a + gap, high = isFrom ? t.a : isStart ? t.b - gap : t.duration;
      const changed = field.value !== initial;
      // An edge at the final sample may display rounded up by half a millisecond.
      if (changed && (!Number.isFinite(value) || value < low - .0005 || value > high + .0005)) {
        errorMessage = 'Enter ' + (isFrom ? 'A' : isStart ? 'B' : 'C') + ' between ' + labelTime(low) + ' and ' +
          labelTime(high) + ', as seconds or m:ss.mmm.';
        if (keepFocusOnError) {field.setAttribute('aria-invalid','true'); drawDetail(); return false;}
      } else if (changed && !t.recording) {
        const next = clamp(value, low, high);
        void commit(isFrom ? {a:t.a, b:t.b, from:next} : isStart ? {a:next, b:t.b} : {a:t.a, b:next});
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
    // A knob can sit beside its exact spot when points are close. It catches up with the finger as it moves,
    // so every slider can still reach both ends of the wave.
    let value = pos + drag.offset * (drag.handle ? Math.max(0, 1 - Math.abs(event.clientX - drag.startX) / 40) : 1);
    if (!drag.moved && Math.abs(event.clientX - drag.startX) > 5) drag.moved = true;
    if (t.snap === 'section' && !drag.handle && mode !== 'from' && mode !== 'move' && recorder.sectionEdges().length > 2) {
      // Tap one section, or drag across several to take them all.
      const from = sectionUnder(drag.origin), to = drag.moved ? sectionUnder(pos) : from; drag.candidate = {a:Math.min(from.a, to.a), b:Math.max(from.b, to.b)}; drawDetail(t); return;
    }
    if (drag.grabbed && Math.abs(event.clientX - drag.startX) < 1) {
      drag.candidate = {a:drag.a, b:drag.b}; drawDetail(t); return;
    }
    if (mode === 'move' && !(t.snap === 'section' && recorder.sectionEdges().length > 2)) {
      value = drag.anchor + (pos - drag.origin);
      // Snap the loop's leading edge while preserving its length.
      const half = (drag.b - drag.a) / 2;
      value = recorder.snapTime(value - half) + half;
    } else value = mode === 'move' ? pos : recorder.snapTime(value);
    drag.candidate = candidate(drag.a, drag.b, value, t.duration);
    drawDetail(t);
  }
  detail.addEventListener('pointerdown', event => {
    const t = info();
    if (drag || t.recording || saving || event.button !== 0) return;
    event.preventDefault(); detail.setPointerCapture(event.pointerId);
    const origin = timeAt(event);
    drag = {id:event.pointerId, a:t.a, b:t.b, origin, grabbed:false, startX:event.clientX, offset:0, anchor:origin >= t.a && origin <= t.b ? (t.a + t.b) / 2 : origin};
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
  for (const knob of lane.children) {
    knob.addEventListener('pointerdown', event => {
      const t = info();
      if (drag || t.recording || saving || event.button !== 0) return;
      event.preventDefault(); knob.setPointerCapture(event.pointerId); selectMode(knob.dataset.handle);
      const origin = timeAt(event), now = target(t.a, t.b);
      drag = {id:event.pointerId, a:t.a, b:t.b, origin, grabbed:true, handle:true, startX:event.clientX, anchor:origin,
        offset:now >= viewStart && now <= viewEnd ? now - origin : 0};
      errorMessage = ''; preview(event);
    });
    knob.addEventListener('pointermove', event => { if (drag?.id === event.pointerId) preview(event); });
    knob.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      preview(event);
      const region = drag.moved || drag.candidate.from != null ? drag.candidate : null; drag = null;
      if (region) commit(region); else drawDetail();
    });
    for (const type of ['pointercancel', 'lostpointercapture']) knob.addEventListener(type, event => { if (drag?.id === event.pointerId) { drag = null; drawDetail(); } });
    knob.addEventListener('keydown', event => {
      const step = {ArrowLeft:'earlier', ArrowRight:'later'}[event.key]; if (!step) return;
      event.preventDefault(); selectMode(knob.dataset.handle); q('[data-loop-op="' + step + '"]').click();
    });
  }
  lock.onchange = () => { errorMessage = ''; try { recorder.setSnap(lock.value); } catch (error) { errorMessage = error.message; } lock.blur(); drawDetail(); };
  scroll.oninput = () => {
    const t = info(), span = viewEnd - viewStart;
    setView((t.duration - span) * Number(scroll.value) / 10000, span, t.duration); drawDetail(t);
  };
  panel.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    errorMessage = '';
    const t = info(), which = button.dataset.loopMode, op = button.dataset.loopOp;
    if (button.dataset.handle) return;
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
    else if (op === 'cut') {
      cutButton.textContent = 'Listening…'; cutButton.disabled = true;
      try { await recorder.cutSections(); setView(0, info().duration, info().duration); } catch (error) { errorMessage = error.message; }
      cutButton.textContent = '✂ Find sections';
    }
    else if (op?.startsWith('span-')) {
      try { const n = recorder.span().n; await (op === 'span-back' ? recorder.stepSpan(-1) : op === 'span-on' ? recorder.stepSpan(1) : recorder.setSpan(n + (op === 'span-more' ? 1 : -1))); } catch (error) { errorMessage = error.message; }
      const now = info(), wide = viewEnd - viewStart; if (now.b - now.a > wide) setView(now.a - (now.b - now.a) * .06, (now.b - now.a) * 1.12, now.duration); else if (now.a < viewStart || now.b > viewEnd) setView((now.a + now.b) / 2 - wide / 2, wide, now.duration);
    }
    else if (op === 'undo' || op === 'redo') {
      try { await (op === 'undo' ? recorder.undoLoop() : recorder.redoLoop()); } catch (error) { errorMessage = error.message; }
    }
    else if (op === 'audition') {
      try { await recorder.quickPlay(); } catch (error) { errorMessage = error.message; }
    } else if (op === 'earlier' || op === 'later') {
      const step = q('[data-loop-step]').value, beat = 60 / t.bpm;
      const amount = step === 'beat' ? beat : step === 'bar' ? beat * t.meter : Number(step);
      const edges = t.snap === 'section' ? recorder.sectionEdges() : [], from = mode === 'move' ? t.a : target(t.a, t.b);
      const jump = edges.length > 2 ? op === 'earlier' ? edges.filter(e => e < from - .02).pop() ?? 0 : edges.find(e => e > from + .02) ?? t.duration : null;
      const region = candidate(t.a, t.b, jump != null ? jump + (mode === 'move' ? .001 : 0) : target(t.a, t.b) + (op === 'earlier' ? -amount : amount), t.duration);
      await commit(region);
      const next = region.from ?? target(region.a, region.b), span = viewEnd - viewStart;
      if (next < viewStart || next > viewEnd) setView(next - span / 2, span, t.duration);
    } else if (op === 'full') setView(0, t.duration, t.duration);
    else if (op === 'fit-take') {
      const take=recorder.getBassLine().take;
      if(take)frameTake(take,t.duration);
    }
    else if (op === 'fit') {
      const from = Math.min(t.a, t.rollFrom ?? t.a), all = t.b - from;
      setView(from - all * .125, all * 1.25, t.duration);
    } else if (op === 'in' || op === 'out') {
      const center = target(t.a, t.b), span = (viewEnd - viewStart) * (op === 'in' ? .5 : 2);
      const focus = center >= viewStart && center <= viewEnd ? center : (viewStart + viewEnd) / 2;
      setView(focus - span / 2, span, t.duration);
    }
    drawDetail();
  });
  // Free play starts on a blank strip: bar lines, and your notes as you play them.
  function drawFree(canvas, t) {
    if (!canvas.clientWidth) return; const ratio = Math.min(3, globalThis.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h; const c = canvas.getContext('2d'); if (!c) return;
    const bar = 60 / t.bpm * t.meter, span = bar * 4, from = Math.max(0, Math.floor(t.free.t / bar) - 3) * bar, x = v => (v - from) / span * w;
    c.fillStyle = '#0b1a1c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i <= 4 * t.meter; i++) { const strong = i % t.meter === 0; c.fillStyle = strong ? '#3d6a64' : '#1b3230'; c.fillRect(Math.round(i / (4 * t.meter) * w), 0, strong ? ratio : ratio * .75, h); }
    const on = new Map(), ev = recorder.freeEvents(); let first = ev.length; while (first > 0 && ev[first - 1].t > from - 8) first--;
    const block = (e, end) => { const y = h * .82 - ((e.midi - 28) / 40) * h * .5; c.fillStyle = '#8df0c0'; c.fillRect(x(e.t), Math.max(ratio * 14, y), Math.max(2 * ratio, x(end) - x(e.t)), 3 * ratio); };
    for (const e of ev.slice(first)) { if (e.type === 'on') { if (on.has(e.id)) block(on.get(e.id), e.t); on.set(e.id, e); } else if (e.type === 'off' && on.has(e.id)) { block(on.get(e.id), e.t); on.delete(e.id); } }
    for (const e of on.values()) block(e, t.free.t); if (t.free.t >= 0) { c.fillStyle = '#ff6b5e'; c.fillRect(x(t.free.t), 0, 2 * ratio, h); }
  }
  return {drawOverview(t) {
    if (t.free) drawFree(overview, t);
    else if (!panel.open) drawBackingWave(overview, recorder.getWaveBuffer(), {...t, start:0, end:t.duration, playhead:head(t)});
    else drawDetail(t);
  }};
}
