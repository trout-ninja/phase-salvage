// Phase Salvage · every voice by itself. Each drone, each arp, the chords and the beat are recorded on their own track while a take runs, so each can be saved as its own WAV.
const loaded = new WeakMap(), BYTES = 4;
// parts: [{ key, name(), node }]. roll: only the last so many seconds are held, for a recorder that never stops.
// backup: skip the worklet and use the older recorder that every browser has. It takes over by itself when the worklet doesn't load or never answers.
export async function createStems(ctx, parts, roll = 0, backup = false) {
  if (!ctx) return null; let node = null;
  if (!backup && ctx.audioWorklet && typeof AudioWorkletNode === 'function') try {
    if (!loaded.has(ctx)) loaded.set(ctx, ctx.audioWorklet.addModule(new URL('./stem-worklet.js', import.meta.url))); await loaded.get(ctx); node = new AudioWorkletNode(ctx, 'phase-stems', { numberOfInputs: parts.length, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] });
    const alive = await new Promise(done => { const t = setTimeout(() => done(false), 6000); node.port.onmessage = () => { clearTimeout(t); done(true); }; node.port.postMessage({ op: 'stop', session: 0, request: 0 }); }); if (!alive) node = null;
  } catch { loaded.delete(ctx); node = null; }
  if (!node && typeof ctx.createScriptProcessor !== 'function') return null;
  let session = 0, request = 0, running = false, dead = false; const tracks = parts.map(() => []), asked = new Map();
  // Finished stretches are handed to the phone as files, so a long take doesn't fill the memory.
  const pack = l => { let i = l.length, n = 0; while (i > 0 && l[i - 1].pcm) { i--; n += l[i].count; if (i && l[i - 1].frame + l[i - 1].count !== l[i].frame) break; } if (n < ctx.sampleRate * 2) return; const run = l.splice(i); l.push({ frame: run[0].frame, count: n, data: new Blob(run.map(x => x.pcm)) }); };
  const got = ({ data }) => { if (data.op === 'ack') { asked.get(data.request)?.(true); asked.delete(data.request); return; } if (data.session !== session) return; const l = tracks[data.part], last = l.at(-1); if (last?.pcm && last.frame + last.count !== data.frame) { const run = []; while (l.length && l.at(-1).pcm) run.unshift(l.pop()); for (const x of run) { const y = l.at(-1); if (y?.bits && y.frame + y.count === x.frame) { y.bits.push(x.pcm); y.count += x.count; } else l.push({ frame: x.frame, count: x.count, bits: [x.pcm] }); } for (const x of l) if (x.bits) { x.data = new Blob(x.bits); delete x.bits; } } l.push({ frame: data.frame, count: data.count, pcm: data.pcm }); pack(l); if (roll) for (const x of tracks) while (x.length && x[0].frame + x[0].count < data.frame - roll * ctx.sampleRate) x.shift(); };
  // The older recorder: one small listener for each voice.
  const N = 4096, soft = v => { const a = v < 0 ? -v : v; if (!(a > .7)) return v || 0; const y = .7 + .295 * Math.tanh((a - .7) / .295); return v < 0 ? -y : y; };
  const ears = node ? [] : parts.map((p, i) => { const e = ctx.createScriptProcessor(N, 2, 1); let next = -1; e.reset = () => { next = -1; };
    e.onaudioprocess = ({ inputBuffer: b }) => { if (!session) return; const at = Math.round(ctx.currentTime * ctx.sampleRate) - N, frame = next < 0 || at > next + N * 3 ? at : next; next = frame + N; const L = b.getChannelData(0), R = b.getChannelData(1), pcm = new Int16Array(N * 2); let loud = false; for (let k = 0; k < N; k++) { const l = pcm[k * 2] = Math.round(soft(L[k]) * 32767), r = pcm[k * 2 + 1] = Math.round(soft(R[k]) * 32767); if (l || r) loud = true; } if (loud) got({ data: { op: 'pcm', session, part: i, frame, count: N, pcm } }); }; return e; });
  if (node) node.port.onmessage = got;
  if (node) node.onprocessorerror = () => { dead = true; for (const f of asked.values()) f(false); asked.clear(); };
  const send = (op, more = {}) => dead ? Promise.resolve(false) : !node ? new Promise(done => setTimeout(() => done(true), op === 'start' ? 0 : N / ctx.sampleRate * 2500)) : new Promise(done => { const id = ++request, t = setTimeout(() => { asked.delete(id); done(false); }, 1500); asked.set(id, v => { clearTimeout(t); done(v); }); node.port.postMessage({ op, session, request: id, ...more }); });
  let wired = false; const wire = on => { if (wired === on) return; wired = on; if (!node) { parts.forEach((p, i) => { try { if (on) { ears[i].reset(); p.node.connect(ears[i]); ears[i].connect(ctx.destination); } else { p.node.disconnect(ears[i]); ears[i].disconnect(); } } catch { /* already */ } }); return; } try { if (on) { parts.forEach((p, i) => p.node.connect(node, 0, i)); node.connect(ctx.destination); } else { parts.forEach(p => p.node.disconnect(node)); node.disconnect(); } } catch { /* already */ } };
  return {
    kind: node ? 'main' : 'backup',
    async start() { if (dead) return false; session++; tracks.forEach(l => { l.length = 0; }); wire(true); running = true; return send('start'); },
    async stop() { if (!running) return; running = false; const mine = session; await send('stop'); if (!running && mine === session) wire(false); },
    // Everything together, for when the recorder that takes it all in one piece came back empty.
    async mix(start, seconds) {
      const m = await this.slice(start, seconds, true); if (!m) return null; const buf = ctx.createBuffer(2, m.frames, m.rate), L = buf.getChannelData(0), R = buf.getChannelData(1);
      for (const p of m.parts) { const g = /^d\d/.test(p.key) ? 1.3 : 1; for (const b of p.bits) { const d = new Int16Array(await b.data.arrayBuffer()), at = Math.max(0, b.at); for (let i = 0, n = Math.min(b.n, m.frames - at); i < n; i++) { L[at + i] += d[i * 2] / 32767 * g; R[at + i] += d[i * 2 + 1] / 32767 * g; } } }
      return buf;
    },
    // keep: this run goes on and earlier parts of it may still be asked for.
    async slice(start, seconds, keep = false) {
      if (dead || !(seconds > 0)) return null; const rate = ctx.sampleRate, first = Math.round(start * rate), frames = Math.round(seconds * rate), end = Math.min(first + frames, Math.ceil(ctx.currentTime * rate)), names = parts.map(p => p.name()); await send('flush', { end });
      const out = []; parts.forEach((p, i) => { const bits = []; let at = 0; for (const b of tracks[i]) { const a = Math.max(0, first - b.frame), z = Math.min(b.count, first + frames - b.frame); if (z <= a) continue; bits.push({ at: b.frame + a - first, n: z - a, data: b.data ? b.data.slice(a * BYTES, z * BYTES) : new Blob([b.pcm.subarray(a * 2, z * 2)]) }); at += z - a; } if (at > rate * .02) out.push({ key: p.key, name: names[i], bits }); });
      if (!keep) for (const l of tracks) while (l.length && l[0].frame + l[0].count < first) l.shift(); return out.length ? { rate, frames, parts: out } : null;
    }
  };
}
// A stretch of a recording, with every voice still by itself.
export function cutStems(m, from, seconds) {
  if (!m?.parts) return null; const a = Math.round(from * m.rate), n = Math.round(seconds * m.rate), parts = m.parts.map(p => ({ ...p, bits: p.bits.filter(b => b.at < a + n && b.at + b.n > a).map(b => { const s = Math.max(0, a - b.at), z = Math.min(b.n, a + n - b.at); return { at: b.at + s - a, n: z - s, data: b.data.slice(s * BYTES, z * BYTES) }; }) })).filter(p => p.bits.length); return parts.length ? { rate: m.rate, frames: n, parts } : null;
}
// One track as a WAV as long as the song. clips: [{ at, len, rate, bits }] in seconds, or { at, len, buf } for a sound that is already open.
export async function trackWav(clips, rate, frames, pause = () => {}) {
  const STEP = 1 << 17, out = [], h = new DataView(new ArrayBuffer(44)), word = (o, s) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0))); word(0, 'RIFF'); h.setUint32(4, 36 + frames * 4, true); word(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 2, true); h.setUint32(24, rate, true); h.setUint32(28, rate * 4, true); h.setUint16(32, 4, true); h.setUint16(34, 16, true); word(36, 'data'); h.setUint32(40, frames * 4, true); out.push(h.buffer);
  const list = clips.map(c => ({ ...c, a: Math.round(c.at * rate), z: Math.round((c.at + c.len) * rate) })), edge = Math.round(rate * .003); let quiet = null;
  for (let s = 0; s < frames; s += STEP) {
    const n = Math.min(STEP, frames - s), here = list.filter(c => c.a < s + n && c.z > s); if (!here.length) { if (n === STEP) quiet ||= new Blob([new Uint8Array(STEP * 4)]); out.push(n === STEP ? quiet : new Uint8Array(n * 4)); continue; }
    const mix = new Float32Array(n * 2), put = (c, f, l, r) => { const g = Math.min(1, (f - c.a + 1) / edge, (c.z - f) / edge); mix[(f - s) * 2] += l * g; mix[(f - s) * 2 + 1] += r * g; };
    for (const c of here) { const lo = Math.max(c.a, s), hi = Math.min(c.z, s + n);
      if (c.buf) { const L = c.buf.getChannelData(0), R = c.buf.getChannelData(Math.min(1, c.buf.numberOfChannels - 1)); for (let f = lo; f < hi && f - c.a < L.length; f++) put(c, f, L[f - c.a], R[f - c.a]); continue; }
      const k = c.rate / rate; for (const b of c.bits) { const from = Math.max(lo, c.a + Math.ceil(b.at / k)), to = Math.min(hi, c.a + Math.ceil((b.at + b.n) / k)); if (to <= from) continue; const x0 = Math.max(0, Math.floor((from - c.a) * k) - b.at), x1 = Math.min(b.n, Math.ceil((to - c.a) * k) - b.at + 2), d = new Int16Array(await b.data.slice(x0 * BYTES, x1 * BYTES).arrayBuffer()), most = d.length / 2 - 1;
        for (let f = from; f < to; f++) { const x = (f - c.a) * k - b.at - x0, i = Math.min(most, Math.max(0, Math.floor(x))), j = Math.min(most, i + 1), t = k === 1 ? 0 : x - i; put(c, f, (d[i * 2] * (1 - t) + d[j * 2] * t) / 32767, (d[i * 2 + 1] * (1 - t) + d[j * 2 + 1] * t) / 32767); } } }
    const pcm = new Int16Array(n * 2); for (let i = 0; i < pcm.length; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, mix[i])) * 32767); out.push(new Blob([pcm])); await pause();
  }
  return new Blob(out, { type: 'audio/wav' });
}
let table = null;
// Files side by side in one zip, not squeezed.
export async function zip(files, pause = () => {}) {
  table ||= Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; return c >>> 0; }); const out = [], list = []; let at = 0, all = 0; const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, day = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
  for (const { name, blob } of files) { let crc = 0xFFFFFFFF; for (let i = 0; i < blob.size; i += 1 << 20) { const d = new Uint8Array(await blob.slice(i, i + (1 << 20)).arrayBuffer()); for (let k = 0; k < d.length; k++) crc = table[(crc ^ d[k]) & 255] ^ crc >>> 8; await pause(); } crc = (crc ^ 0xFFFFFFFF) >>> 0;
    const text = new TextEncoder().encode(name), head = (sig, more) => { const v = new DataView(new ArrayBuffer(more ? 46 : 30)); v.setUint32(0, sig, true); let o = 4; if (more) { v.setUint16(o, 20, true); o += 2; } for (const x of [20, 0x800, 0, time, day]) { v.setUint16(o, x, true); o += 2; } for (const x of [crc, blob.size, blob.size]) { v.setUint32(o, x, true); o += 4; } v.setUint16(o, text.length, true); if (more) v.setUint32(42, at, true); return v.buffer; };
    list.push(head(0x02014b50, true), text); all += 46 + text.length; out.push(head(0x04034b50, false), text, blob); at += 30 + text.length + blob.size; }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, all, true); e.setUint32(16, at, true); return new Blob([...out, ...list, e.buffer], { type: 'application/zip' });
}
