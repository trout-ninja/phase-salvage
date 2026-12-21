/* Phase Salvage Academy · pictures of sound.
   Canvases are sized by CSS (contain:size) and redrawn at screen resolution,
   so their pixel buffers never push the layout around. */
(function () {
'use strict';
const A = window.PSA = window.PSA || {};
const C = { bg: '#071818', grid: '#21403d', grid2: '#2d5652', mint: '#76f9bf', amber: '#ffbc68', red: '#ff9683', blue: '#8fc7ff', text: '#a6c7bb', dim: '#5f8279' };
const V = A.viz = { C };
const drawers = new Set();
let raf = 0, last = 0;
function loop(t) {
  raf = requestAnimationFrame(loop);
  if (t - last < 33) return; last = t;
  for (const d of drawers) { if (!d.canvas.isConnected) { drawers.delete(d); continue; } if (d.canvas.getClientRects().length) { try { d.draw(); } catch (e) { console.error(e); drawers.delete(d); } } }
  if (!drawers.size) { cancelAnimationFrame(raf); raf = 0; }
}
V.add = d => { drawers.add(d); if (!raf) raf = requestAnimationFrame(loop); return () => drawers.delete(d); };
V.clear = () => drawers.clear();
V.fit = function (canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, r = Math.min(2.5, window.devicePixelRatio || 1);
  if (!w || !h) return null;
  const W = Math.round(w * r), H = Math.round(h * r);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d'); ctx.setTransform(r, 0, 0, r, 0, 0);
  return { ctx, w, h };
};
function grid(ctx, w, h, cols = 10, rows = 4) {
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 1; i < cols; i++) { const x = Math.round(i * w / cols) + .5; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let i = 1; i < rows; i++) { const y = Math.round(i * h / rows) + .5; ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
}
function label(ctx, text, x, y, color = C.text, align = 'left') {
  ctx.font = '10px ui-monospace,Menlo,monospace'; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(text, x, y); ctx.textAlign = 'left';
}
V.label = label;
const fmtHz = f => f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 0 : 1) + 'k' : Math.round(f) + '';
V.fmtHz = fmtHz;

/* ---- oscilloscope with rising-edge trigger ---- */
V.scope = function (canvas, getAnalyser, opts = {}) {
  let buf = new Float32Array(8192), buf2 = new Float32Array(8192), frozen = false;
  const d = {
    canvas, opts,
    freeze(v) { frozen = v; },
    draw() {
      if (frozen) return;
      const f = V.fit(canvas); if (!f) return; const { ctx, w, h } = f;
      grid(ctx, w, h);
      const an = getAnalyser(); if (!an) return;
      const sr = an.context.sampleRate, n = an.fftSize;
      if (buf.length !== n) { buf = new Float32Array(n); buf2 = new Float32Array(n); }
      an.getFloatTimeDomainData(buf);
      const ms = d.opts.ms ?? 20, span = Math.min(n - 2, Math.max(8, Math.round(ms / 1000 * sr)));
      let start = 0;
      const search = Math.min(n - span - 1, Math.round(sr / 25));
      for (let i = 1; i < search; i++) if (buf[i - 1] <= 0 && buf[i] > 0) { start = i; break; }
      const gainK = d.opts.gain ?? 1.6;
      const trace = (data, color, width, dash) => {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []); ctx.beginPath();
        for (let x = 0; x <= w; x++) {
          const v = data[start + Math.floor(x / w * span)] * gainK;
          const y = h / 2 - Math.max(-1, Math.min(1, v)) * (h / 2 - 2);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke(); ctx.setLineDash([]);
      };
      const second = d.opts.overlay && d.opts.overlay();
      if (second) { if (second.fftSize === n) { second.getFloatTimeDomainData(buf2); trace(buf2, C.amber, 1.2, [4, 3]); } }
      trace(buf, d.opts.color || C.mint, 1.8);
      label(ctx, (ms >= 1 ? ms.toFixed(ms < 10 ? 1 : 0) : ms.toFixed(2)) + ' ms across · ' + (ms / 10).toFixed(ms < 20 ? 1 : 0) + ' ms/div', 6, h - 5);
      if (d.opts.note) d.opts.note(ctx, w, h, ms);
    }
  };
  return d;
};

/* ---- spectrum: log frequency axis, optional "recipe" bars at each harmonic ---- */
V.spectrum = function (canvas, getAnalyser, opts = {}) {
  let bins = new Float32Array(4096);
  const lo = opts.min ?? 20, hi = opts.max ?? 16000;
  const d = {
    canvas, opts,
    xFor(f, w) { return Math.log(f / lo) / Math.log(hi / lo) * w; },
    draw() {
      const f = V.fit(canvas); if (!f) return; const { ctx, w, h } = f;
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, w, h);
      const gh = h - 12;
      ctx.strokeStyle = C.grid; ctx.beginPath();
      for (const hz of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { if (hz < lo || hz > hi) continue; const x = Math.round(d.xFor(hz, w)) + .5; ctx.moveTo(x, 0); ctx.lineTo(x, gh); }
      for (let i = 1; i < 4; i++) { const y = Math.round(i * gh / 4) + .5; ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
      for (const hz of [100, 1000, 10000]) if (hz >= lo && hz <= hi) label(ctx, fmtHz(hz), d.xFor(hz, w), h - 2, C.dim, 'center');
      const fund = d.opts.fundamental && d.opts.fundamental();
      if (fund && d.opts.recipe) {        // what theory predicts
        for (let k = 1; k <= 40; k++) {
          const hz = fund * k; if (hz > hi) break;
          const a = Math.abs(d.opts.recipe(k)); if (a < .005) continue;
          const y = gh * (1 - Math.max(0, 1 + 20 * Math.log10(a) / 60));
          const x = d.xFor(hz, w);
          ctx.fillStyle = '#ffbc6833'; ctx.fillRect(x - 2, y, 4, gh - y);
        }
      }
      const an = getAnalyser(); if (!an) return;
      const n = an.frequencyBinCount, sr = an.context.sampleRate;
      if (bins.length !== n) bins = new Float32Array(n);
      an.getFloatFrequencyData(bins);
      ctx.strokeStyle = d.opts.color || C.mint; ctx.lineWidth = 1.6; ctx.beginPath();
      for (let x = 0; x <= w; x++) {
        const f0 = lo * Math.pow(hi / lo, x / w), f1 = lo * Math.pow(hi / lo, (x + 1) / w);
        const b0 = Math.max(1, Math.floor(f0 / sr * 2 * n)), b1 = Math.min(n - 1, Math.max(b0, Math.floor(f1 / sr * 2 * n)));
        let pk = -140; for (let b = b0; b <= b1; b++) pk = Math.max(pk, bins[b]);
        const y = gh * Math.min(1, Math.max(0, -(pk + 10) / 80));
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      if (fund) { const x = d.xFor(fund, w); ctx.strokeStyle = C.amber; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, gh); ctx.stroke(); ctx.setLineDash([]); label(ctx, fmtHz(fund) + ' Hz', Math.min(w - 50, x + 3), 11, C.amber); }
      if (d.opts.note) d.opts.note(ctx, w, h);
    }
  };
  return d;
};

/* ---- amplitude over seconds: envelopes, pulses, tremolo, echoes, gates ---- */
V.history = function (canvas, getAnalyser, opts = {}) {
  const seconds = opts.seconds ?? 3;
  let buf = new Float32Array(2048), ring = new Float32Array(600), write = 0, lastT = 0;
  const d = {
    canvas, opts, threshold: null,
    draw() {
      const f = V.fit(canvas); if (!f) return; const { ctx, w, h } = f;
      const an = getAnalyser(); if (!an) { grid(ctx, w, h, 6, 4); return; }
      const now = an.context.currentTime, n = Math.min(an.fftSize, 2048);
      if (buf.length !== an.fftSize) buf = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(buf);
      let pk = 0; for (let i = buf.length - n; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i]));
      const steps = Math.max(1, Math.round((now - lastT) / (seconds / ring.length)));
      for (let i = 0; i < Math.min(steps, ring.length); i++) { ring[write] = pk; write = (write + 1) % ring.length; }
      lastT = now;
      grid(ctx, w, h, seconds * 2, 4);
      ctx.fillStyle = '#76f9bf2a'; ctx.strokeStyle = d.opts.color || C.mint; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x++) {
        const v = ring[(write + Math.floor(x / w * ring.length)) % ring.length];
        ctx.lineTo(x, h - Math.min(1, v * 1.4) * (h - 4));
      }
      ctx.lineTo(w, h); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (d.threshold != null) { const y = h - Math.min(1, d.threshold * 1.4) * (h - 4); ctx.strokeStyle = C.red; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]); label(ctx, 'gate threshold', 6, y - 3, C.red); }
      label(ctx, 'loudness · last ' + seconds + ' s → now', 6, 12);
    }
  };
  return d;
};

/* ---- spectrogram: frequency (up) against time (→) ---- */
V.spectrogram = function (canvas, getAnalyser, opts = {}) {
  let bins = new Uint8Array(4096);
  const lo = 30, hi = opts.max ?? 12000;
  const d = {
    canvas, opts,
    draw() {
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      if (canvas.width !== Math.round(w) || canvas.height !== Math.round(h)) { canvas.width = Math.round(w); canvas.height = Math.round(h); const c = canvas.getContext('2d'); c.fillStyle = C.bg; c.fillRect(0, 0, w, h); }
      const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
      const an = getAnalyser(); if (!an) return;
      const n = an.frequencyBinCount, sr = an.context.sampleRate;
      if (bins.length !== n) bins = new Uint8Array(n);
      an.getByteFrequencyData(bins);
      ctx.drawImage(canvas, 2, 0, W - 2, H, 0, 0, W - 2, H);
      for (let y = 0; y < H; y++) {
        const hz = lo * Math.pow(hi / lo, 1 - y / H), b = Math.min(n - 1, Math.round(hz / sr * 2 * n)), l = bins[b] / 255;
        ctx.fillStyle = 'rgb(' + Math.round(7 + 240 * l * l) + ',' + Math.round(24 + 200 * l) + ',' + Math.round(24 + 120 * l * (1 - l) * 2) + ')';
        ctx.fillRect(W - 2, y, 2, 1);
      }
    }
  };
  return d;
};

/* ---- static plots (redrawn when settings change) ---- */
V.plot = function (canvas, render) {
  let lw = 0, lh = 0;
  const d = { canvas, render, dirty: true, live: false, mark() { d.dirty = true; },
    draw() { if (canvas.clientWidth !== lw || canvas.clientHeight !== lh) { lw = canvas.clientWidth; lh = canvas.clientHeight; d.dirty = true; } if (!d.dirty && !d.live) return; const f = V.fit(canvas); if (!f) return; d.dirty = false; f.ctx.fillStyle = C.bg; f.ctx.fillRect(0, 0, f.w, f.h); d.render(f.ctx, f.w, f.h); } };
  return d;
};
// x→y curve helper used by many plots
V.curve = function (ctx, w, h, fn, { color = C.mint, width = 2, xmin = 0, xmax = 1, ymin = -1, ymax = 1, dash } = {}) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []); ctx.beginPath();
  for (let i = 0; i <= w; i++) {
    const x = xmin + (xmax - xmin) * i / w, y = fn(x);
    const py = h - (y - ymin) / (ymax - ymin) * h;
    i ? ctx.lineTo(i, py) : ctx.moveTo(i, py);
  }
  ctx.stroke(); ctx.setLineDash([]);
};
V.grid = grid;
// Frequency response of one or more filter nodes, in dB on a log-frequency axis.
V.response = function (ctx, w, h, nodes, { color = C.mint, lo = 20, hi = 20000, dbMin = -36, dbMax = 24, fill = true, phaseNotch = false } = {}) {
  const N = Math.max(64, Math.round(w)), fr = new Float32Array(N), mag = new Float32Array(N), ph = new Float32Array(N);
  for (let i = 0; i < N; i++) fr[i] = lo * Math.pow(hi / lo, i / (N - 1));
  const total = new Float32Array(N).fill(1), phase = new Float32Array(N).fill(0);
  for (const n of nodes) { n.getFrequencyResponse(fr, mag, ph); for (let i = 0; i < N; i++) { total[i] *= mag[i]; phase[i] += ph[i]; } }
  if (phaseNotch) for (let i = 0; i < N; i++) total[i] = Math.abs(Math.cos(phase[i] / 2)); // dry + all-pass, mixed 50/50
  ctx.strokeStyle = C.grid; ctx.beginPath();
  for (const hz of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const x = Math.round(Math.log(hz / lo) / Math.log(hi / lo) * w) + .5; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  const y0 = h - (0 - dbMin) / (dbMax - dbMin) * h; ctx.moveTo(0, y0); ctx.lineTo(w, y0); ctx.stroke();
  label(ctx, '0 dB', 4, y0 - 3, C.dim);
  for (const hz of [100, 1000, 10000]) label(ctx, fmtHz(hz), Math.log(hz / lo) / Math.log(hi / lo) * w, h - 3, C.dim, 'center');
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const db = 20 * Math.log10(Math.max(1e-5, total[i])), y = h - (Math.max(dbMin, Math.min(dbMax, db)) - dbMin) / (dbMax - dbMin) * h, x = i / (N - 1) * w;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
  if (fill) { ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fillStyle = color + '22'; ctx.fill(); }
};
})();
