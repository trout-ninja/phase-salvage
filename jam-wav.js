// WAV files. A file is made by letting a second band play the same thing, faster than real time, one voice at a time.
import { Band } from './jam-band.js';
const Q = 128;
// events: [{ t, s }] the record as it was at that moment, or { t, press, midi } and { t, lift }. lead: seconds played before the file starts, so a drone is already sounding.
async function perform({ events, clock, lead = 0, length, only, rate, progress = () => {} }) {
  if (!window.OfflineAudioContext?.prototype.suspend) throw Error('This browser can’t make WAV files. Safari and Chrome can.');
  const ctx = new OfflineAudioContext(2, Math.ceil((lead + length) * rate), rate), band = new Band(ctx, ctx.destination, { only }), list = [...events].sort((a, b) => a.t - b.t); let k = 0, last = 0;
  band.join({ ...clock, beat: clock.beat - lead * clock.bpm / 60 }, 0);
  const play = t => { for (; k < list.length && list[k].t <= t + .0015; k++) { const e = list[k]; if (e.s) band.apply(e.s); else if (e.press != null) band.press(e.press, e.midi); else band.lift(e.lift); } band.tick(t + .12); };
  const next = t => { const e = list[k]?.t ?? 1e9, n = Math.ceil(Math.min(t + .05, e) * rate / Q); return Math.max(last + 1, n); };
  const arm = t => { last = next(t); const at = last * Q / rate; if (at >= lead + length) return; ctx.suspend(at).then(() => { play(ctx.currentTime); progress(ctx.currentTime / (lead + length)); arm(ctx.currentTime); ctx.resume(); }); };
  play(0); arm(0); const buf = await ctx.startRendering(), cut = Math.round(lead * rate); return [0, 1].map(c => buf.getChannelData(c).subarray(cut));
}
const freeze = s => JSON.parse(JSON.stringify(s));
// Silence at the end is not worth keeping.
function trim(ch, least, rate) { let n = ch[0].length; const end = Math.round(least * rate); while (n > end && Math.abs(ch[0][n - 1]) < .00006 && Math.abs(ch[1][n - 1]) < .00006) n--; const to = Math.min(ch[0].length, n + Math.round(rate * .05)); return ch.map(c => c.slice(0, to)); }
export const tailOf = v => Math.min(24, v.fall * 1.7 + (v.verb > 0 ? 7 : 0) + (v.echo > 0 ? 6 : 0) + 1);

// One drone, or the arp, held for so many seconds. end: 'fade' lets it die away after that, 'loop' joins the end to the start so it repeats without a seam.
export async function droneWav(s, i, seconds, end, rate, progress) {
  const s1 = freeze(s); s1.click = false; s1.tune.on = false; s1.drones.forEach((d, k) => { d.on = k === i; }); const arp = i === 'arp'; s1.arp.on = arp; const v = arp ? s1.arp.voice : s1.drones[i].voice, clock = { on: arp || v.beat > 0, beat: 0, from: 0, bpm: s.bpm };
  if (end === 'loop') {
    const bar = 240 / s.bpm, lead = Math.ceil((arp ? tailOf(v) : v.rise * 1.4 + 2) / bar) * bar, mix = arp ? .02 : Math.min(2, seconds / 2), ch = await perform({ events: [{ t: 0, s: s1 }], clock: { ...clock, beat: lead / bar * 4 }, lead, length: seconds + mix, only: i, rate, progress }), n = Math.round(seconds * rate), x = Math.round(mix * rate);
    return ch.map(c => { const o = c.slice(0, n); for (let k = 0; k < x && n + k < c.length; k++) { const a = k / x * Math.PI / 2; o[k] = arp ? c[k] * k / x + c[n + k] * (1 - k / x) : c[k] * Math.sin(a) + c[n + k] * Math.cos(a); } return o; });
  }
  const off = freeze(s1); (arp ? off.arp : off.drones[i]).on = false; return trim(await perform({ events: [{ t: 0, s: s1 }, { t: seconds, s: off }], clock, length: seconds + tailOf(v), only: i, rate, progress }), seconds, rate);
}
// One voice of a jam you recorded, or all of them when who is null.
export async function jamWav(rec, who, rate, progress) {
  const first = rec.events[0].s, all = who == null ? first.drones : typeof who === 'number' ? [first.drones[who]] : [], up = all.filter(d => d.on).map(d => d.voice.rise * 1.4), lead = up.length ? Math.min(12, Math.max(...up) + 1) : 0;
  const last = rec.events.findLast(e => e.s).s, tail = Math.max(1, ...(who == null ? [...last.drones, last.arp, last.tune] : typeof who === 'string' ? [last[who]] : [last.drones[who]]).map(d => d.voice).map(tailOf)), end = freeze(last); end.drones.forEach(d => { d.on = false; }); end.tune.on = end.arp.on = false; end.click = false;
  const events = rec.events.map((e, k) => ({ ...e, t: k ? e.t + lead : 0 })); for (const id of rec.held) events.push({ t: rec.length + lead, lift: id }); events.push({ t: rec.length + lead, s: end });
  return trim(await perform({ events, clock: rec.clock, lead, length: rec.length + tail, only: who, rate, progress }), rec.length, rate);
}
// 24-bit stereo. If it would clip, the whole file comes down just enough, evenly.
export function encode(ch, rate) {
  let top = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > top) top = a; } const k = top > .999 ? .999 / top : 1, n = ch[0].length, d = new DataView(new ArrayBuffer(44 + n * 6)), str = (p, s) => [...s].forEach((c, i) => d.setUint8(p + i, c.charCodeAt(0)));
  str(0, 'RIFF'); d.setUint32(4, 36 + n * 6, true); str(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 6, true); d.setUint16(32, 6, true); d.setUint16(34, 24, true); str(36, 'data'); d.setUint32(40, n * 6, true);
  for (let i = 0, p = 44; i < n; i++) for (const c of ch) { const v = Math.round(c[i] * k * 8388607); d.setUint8(p++, v & 255); d.setUint8(p++, v >> 8 & 255); d.setUint8(p++, v >> 16 & 255); }
  return { blob: new Blob([d], { type: 'audio/wav' }), seconds: n / rate, peak: top, lowered: k < 1 };
}
