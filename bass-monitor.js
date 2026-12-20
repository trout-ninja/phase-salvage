// Display the live synth bus after the pedal chain. The backing track has a separate signal path.
export function setupBassMonitor(button, getAnalyser) {
  const canvas = button.querySelector('canvas');
  const context = canvas.getContext('2d');
  const modeLabel = button.querySelector('#bass-mode');
  const scaleLabel = button.querySelector('#bass-scale');
  let mode = 'Waveform';
  let samples = new Float32Array(0);
  let spectrum = new Float32Array(0);
  let request = 0, previousFrame = -Infinity;
  let playVisible = true;

  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || !context) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, w, h);
    const analyser = getAnalyser();
    const rate = analyser?.context.sampleRate || 48000;
    const size = analyser?.fftSize || 4096;
    // Read from an analyser shared with the Lab without changing its FFT size or smoothing.
    if (samples.length !== size) {
      samples = new Float32Array(size);
      spectrum = new Float32Array(size / 2);
      spectrum.fill(-Infinity);
    }
    const isWave = mode === 'Waveform';
    const showTicks = !isWave && w >= 145 && h >= 25;
    const graphHeight = showTicks ? h - 10 : h;
    const upperHz = Math.min(20000, rate / 2);
    const logRange = Math.log(upperHz / 20);
    const verticals = isWave ? [.25, .5, .75] : [100, 1000, 10000].map(hz => Math.log(hz / 20) / logRange);
    context.strokeStyle = '#28453e';
    context.lineWidth = 1;
    context.beginPath();
    for (const at of verticals) {
      const x = Math.round(w * at) + .5;
      context.moveTo(x, 0);
      context.lineTo(x, graphHeight);
    }
    context.moveTo(0, graphHeight / 2);
    context.lineTo(w, graphHeight / 2);
    context.stroke();
    context.strokeStyle = '#ffc97c';
    context.lineWidth = 1.6;
    context.beginPath();
    if (isWave) {
      if (analyser) analyser.getFloatTimeDomainData(samples);
      const span = Math.min(size - 1, Math.round(rate * .06));
      let peak = 0;
      // In the newest complete window, align to a rising zero crossing to steady repeated notes.
      let start = size - span - 1;
      const earliest = Math.max(0, start - Math.ceil(rate / 20));
      while (start > earliest && !(samples[start - 1] <= 0 && samples[start] > 0)) start--;
      for (let i = 0; i < span; i++) peak = Math.max(peak, Math.abs(samples[start + i]));
      const gain = peak > .001 ? Math.max(1, Math.min(8, 2 ** Math.floor(Math.log2(1 / peak)))) : 1;
      const label = Math.round(1000 * span / rate) + ' ms' + (gain > 1 ? ' ×' + gain : '');
      if (scaleLabel.textContent !== label) scaleLabel.textContent = label;
      for (let x = 0; x < w; x++) {
        const amp = samples[start + Math.floor(x * span / w)] * gain;
        const y = h / 2 - Math.max(-1, Math.min(1, amp)) * (h / 2 - 1);
        if (x === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
    } else {
      if (analyser) analyser.getFloatFrequencyData(spectrum);
      const label = '20 Hz–' + Math.round(upperHz / 1000) + 'k';
      if (scaleLabel.textContent !== label) scaleLabel.textContent = label;
      for (let x = 0; x < w; x++) {
        const low = Math.max(1, Math.round(20 * Math.exp(logRange * x / w) * size / rate));
        const high = Math.min(spectrum.length - 1, Math.round(20 * Math.exp(logRange * (x + 1) / w) * size / rate));
        let peak = -90;
        for (let i = low; i <= high; i++) peak = Math.max(peak, spectrum[i]);
        const y = 1 + (graphHeight - 2) * Math.max(0, Math.min(1, -peak / 90));
        if (x === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
    }
    context.stroke();
    if (showTicks) {
      context.font = '9px ui-monospace, monospace';
      context.fillStyle = '#c4bc9e';
      context.textAlign = 'center';
      ['100', '1k', '10k'].forEach((label, i) => context.fillText(label, w * verticals[i], h - 1));
    }
  }

  function frame(time) {
    if (time - previousFrame >= 40) {
      draw();
      previousFrame = time;
    }
    request = requestAnimationFrame(frame);
  }
  function refresh() {
    cancelAnimationFrame(request);
    if (playVisible && !document.hidden) {
      draw();
      request = requestAnimationFrame(frame);
    }
  }
  function describe() {
    const next = mode === 'Waveform' ? 'spectrum' : 'waveform';
    modeLabel.textContent = 'Bass · ' + mode;
    button.setAttribute('aria-label', 'Live bass ' + mode.toLowerCase() + '. Switch to ' + next + '.');
    button.title = 'Live synth output after pedals. Tap to switch to ' + next + '.';
  }
  button.addEventListener('click', () => {
    mode = mode === 'Waveform' ? 'Spectrum' : 'Waveform';
    describe();
    draw();
  });
  window.addEventListener('phase-tab', event => {
    playVisible = event.detail === 'play';
    refresh();
  });
  document.addEventListener('visibilitychange', refresh);
  describe();
  refresh();
}
