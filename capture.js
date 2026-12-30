// A bounded stereo PCM history of the instrument's own output. Backing audio has a separate route.
const memoryBudget = 64 * 1024 * 1024;
const loaded = new WeakMap();

export async function createCapture(ctx, analyser, budget = memoryBudget) {
  if (!ctx?.audioWorklet || !analyser || typeof AudioWorkletNode !== 'function') return null;
  let captureNode;
  try {
    if (!loaded.has(ctx)) loaded.set(ctx, ctx.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url)));
    await loaded.get(ctx);
    captureNode = new AudioWorkletNode(ctx, 'phase-take-capture', {
      numberOfInputs:1, numberOfOutputs:1, channelCount:2, channelCountMode:'explicit', outputChannelCount:[2]
    });
  } catch {
    loaded.delete(ctx);
    return null;
  }

  let epoch = 0, nextRequest = 0, running = false, wired = false, failed = false, bytes = 0;
  let blocks = [];
  const pending = new Map();
  function send(op, session, extra = {}) {
    if (failed || ctx.state === 'closed') return Promise.resolve(false);
    const request = ++nextRequest;
    return new Promise(resolve => {
      const timer = setTimeout(() => { pending.delete(request); resolve(false); }, 1200);
      pending.set(request, ok => { clearTimeout(timer); resolve(ok); });
      captureNode.port.postMessage({op, session, request, ...extra});
    });
  }
  captureNode.port.onmessage = ({data}) => {
    if (data.op === 'ack') {
      const done = pending.get(data.request);
      if (done) { pending.delete(data.request); done(true); }
      return;
    }
    if (data.op !== 'pcm' || !(data.pcm instanceof Int16Array) || !data.count) return;
    blocks.push(data); bytes += data.pcm.byteLength;
    while (bytes > budget) bytes -= blocks.shift().pcm.byteLength;
  };
  captureNode.onprocessorerror = () => {
    failed = true; running = false;
    for (const done of pending.values()) done(false);
    pending.clear();
    detach();
  };
  function detach() {
    if (!wired) return;
    try { analyser.disconnect(captureNode); } catch {}
    try { captureNode.disconnect(); } catch {}
    wired = false;
  }
  async function start() {
    if (failed || ctx.state !== 'running') return false;
    if (!wired) {
      analyser.connect(captureNode);
      captureNode.connect(ctx.destination);
      wired = true;
    }
    running = true;
    const session = ++epoch;
    // Only the last run is still needed. Older sound would just fill the phone's memory.
    blocks = blocks.filter(b => b.session >= session - 1); bytes = blocks.reduce((n, b) => n + b.pcm.byteLength, 0);
    const ok = await send('start', session);
    // A busy phone answers late. The recorder still got the message, so it stays connected.
    return ok || !failed;
  }
  async function stop() {
    if (!running) return;
    running = false;
    const session = epoch;
    await send('stop', session);
    if (!running && epoch === session) detach();
  }
  // patch: fill missing moments with silence instead of giving up (for sound that can't be rendered again).
  async function slice(startTime, duration, {patch=false,least=.5}={}) {
    if (!epoch || !Number.isFinite(startTime) || !Number.isFinite(duration) || duration <= 0) return null;
    const rate = ctx.sampleRate, first = Math.round(startTime * rate);
    const last = Math.round((startTime + duration) * rate), count = last - first;
    if (count <= 0 || count * 4 > budget || last > Math.ceil((ctx.currentTime + .4) * rate)) return null;
    const session = epoch;
    // Even after stop, the acknowledgement is a barrier for the final partial worklet chunk.
    if ((running || wired) && !(await send('flush', session, {end:last})) && !patch) return null;
    const chunks = [];
    let cursor = first;
    for (const block of blocks) {
      if (block.session !== session || block.frame + block.count <= cursor) continue;
      if (block.frame > cursor && !patch) break; // Missing PCM is rendered from events by the caller.
      chunks.push(block);
      cursor = Math.min(last, block.frame + block.count);
      if (cursor >= last) break;
    }
    if (cursor < last && !patch || !chunks.length) return null;
    if (patch && chunks.reduce((n, b) => n + Math.min(last, b.frame + b.count) - Math.max(first, b.frame), 0) < count * least) return null;
    let audio;
    try { audio = ctx.createBuffer(2, count, rate); } catch { return null; }
    const left = audio.getChannelData(0), right = audio.getChannelData(1);
    let out = 0, rest = 0;
    for (const block of chunks) {
      // A long take is copied in pieces so the screen keeps moving.
      if ((rest += block.count) > rate * 12) { rest = 0; await new Promise(r => setTimeout(r, 0)); }
      if (block.frame > first + out) out = block.frame - first;
      let pos = Math.max(0, first + out - block.frame);
      const stopAt = Math.min(block.count, last - block.frame);
      for (; pos < stopAt; pos++,out++) {
        const a = block.pcm[pos*2], b = block.pcm[pos*2+1];
        left[out] = a / (a < 0 ? 32768 : 32767);
        right[out] = b / (b < 0 ? 32768 : 32767);
      }
    }
    return audio;
  }
  return {start, stop, slice};
}
