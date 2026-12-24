// Phase Salvage · the raw waves. The first four are the browser's own; the rest are drawn from their overtones.
const sum = f => Array.from({ length: 48 }, (_, i) => f(i + 1)), at = (list, tail = 0) => k => list[k - 1] ?? tail;
// A vowel is a plain buzz with a few loud patches. These sit at fixed overtones, so the vowel shifts a little as you play higher.
const vowel = (...peaks) => sum(k => .5 / k ** 1.4 + peaks.reduce((a, [c, w, g]) => a + g * Math.exp(-(((k - c) / w) ** 2)), 0));
// A saw that restarts early, taken apart into its overtones.
function torn(r) { const n = 1024, x = Array.from({ length: n }, (_, i) => 2 * ((i / n * r) % 1) - 1), out = []; for (let k = 1; k <= 48; k++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += x[i] * Math.cos(2 * Math.PI * k * i / n); b += x[i] * Math.sin(2 * Math.PI * k * i / n); } out.push(Math.hypot(a, b) / n * 2 * (b < 0 ? -1 : 1)); } return out; }
const plain = p => sum(k => 1 / k ** p);
export const WAVES = {
  sine: { name: 'Sine', say: 'One pure tone with no overtones. Smooth and deep, and easy to lose on small speakers.' },
  triangle: { name: 'Triangle', say: 'A soft, slightly hollow tone. It has only odd overtones, and they fade fast.' },
  square: { name: 'Square', say: 'Hollow and buzzy. Strong odd overtones, like a reed.' },
  sawtooth: { name: 'Saw', say: 'The brightest one. It has every overtone, so a filter has plenty to carve.' },
  pulse25: { name: 'Thin pulse', say: 'A square wave squeezed to a quarter of its width. Nasal, like an old game console.', h: sum(k => Math.sin(k * Math.PI * .25) / k) },
  pulse8: { name: 'Needle pulse', say: 'A very narrow pulse. Almost no weight and a lot of edge, like a clavinet.', h: sum(k => Math.sin(k * Math.PI * .08) / k) },
  organ: { name: 'Organ', say: 'Nine sine waves stacked like the drawbars on an organ.', h: sum(at([1, .8, .7, .62, 0, .34, 0, .5, 0, .2, 0, .2, 0, 0, 0, .28], 0)) },
  reed: { name: 'Reed', say: 'Louder in the middle than at the bottom, like a harmonica or a melodica.', h: sum(k => at([.5, .62, 1, .8, .74, .5, .42, .36, .24, .2])(k) || .9 / k ** 1.5) },
  brass: { name: 'Brass', say: 'A bright stack that leans on its lower middle, like a trumpet section.', h: sum(k => (k < 3 ? .75 : k < 8 ? 1.25 : .9) / k ** .95 * (k < 20 ? 1 : .4)) },
  ah: { name: 'Voice · ah', say: 'A buzz with loud patches where a mouth saying “ah” has them.', h: vowel([5, 1.5, .75], [8, 1.6, .45], [17, 3, .16]) },
  oh: { name: 'Voice · oh', say: 'A rounder mouth: more at the bottom, a narrow second bump.', h: vowel([2.6, 1, .8], [5.2, .9, .34], [16, 2.5, .08]) },
  string: { name: 'Struck string', say: 'What a string does when it is hit near one end: some overtones ring, others go missing.', h: sum(k => Math.sin(k * Math.PI / 7.3) * 1.4 / k ** .9 * Math.exp(-k / 26)) },
  glass: { name: 'Glass', say: 'A few overtones with wide gaps between them. Clear, small and bell-like.', h: sum(at([1, 0, .3, 0, .1, .26, 0, 0, 0, .16, 0, 0, .12, 0, 0, 0, 0, .07], 0)) },
  metal: { name: 'Metal', say: 'Mostly high, crowded overtones with little underneath. Clangs like a pipe.', h: sum(k => ({ 1: .55, 5: .7, 7: .9, 9: .5, 11: .8, 13: .55, 16: .6, 19: .4, 23: .35, 29: .25 }[k] || 0)) },
  power: { name: 'Power stack', say: 'Built from overtones 2, 3 and 4, so one key sounds like a root, a fifth and an octave.', h: sum(k => (k === 1 ? .3 : 0) + (k % 2 === 0 ? 1.1 / (k / 2) : 0) * .8 + (k % 3 === 0 ? 1.1 / (k / 3) : 0) * .8) },
  pulse12: { name: 'Narrow pulse', say: 'A pulse an eighth of its width. Reedy and thin, with a gap where every eighth overtone should be.', h: sum(k => Math.sin(k * Math.PI * .125) / k) },
  sync: { name: 'Sync · tearing', say: 'One wave forced to start over before it has finished, two and a half times too fast. The tear makes a hard, vowel-like edge.', h: torn(2.4) },
  sync5: { name: 'Sync · screaming', say: 'The same trick at more than five times the speed. Loud patches very high up.', h: torn(5.3) },
  fifths: { name: 'Hollow fifth', say: 'Every third overtone pushed forward, so a fifth hides inside each note.', h: sum(k => (k % 3 === 0 ? 1.3 : k === 1 ? 1 : .22) / k ** .8) },
  digital: { name: 'Digital', say: 'A wave with stair steps in it, like early samplers and cheap chips.', h: sum(k => k === 1 ? 1 : [15, 17].includes(k) ? .4 : [31, 33].includes(k) ? .24 : k === 3 ? .16 : k === 47 ? .15 : 0) },
  // Worked out ahead in textures.js. h is a rough picture of their overtones, for the parts of the app that compare sounds.
  nylon: { tex: 1, name: 'String · nylon', say: 'A real vibrating string: a burst of noise goes round a loop and loses a little each lap. Nylon loses its highs fast.', h: plain(1.6) },
  steel: { tex: 1, name: 'String · steel', say: 'The same string, but steel keeps its highs, so it rings long and bright.', h: plain(1) },
  twelve: { tex: 1, name: 'String · twelve', say: 'Two steel strings an octave apart and never quite in tune, like a twelve-string.', h: plain(.9) },
  upright: { tex: 1, name: 'String · upright', say: 'A thick string pulled with a finger on a big wooden box.', h: plain(2) },
  bassgtr: { tex: 1, name: 'String · bass guitar', say: 'A long, heavy string over a pickup.', h: plain(1.4) },
  harpsi: { tex: 1, name: 'String · harpsichord', say: 'A quill plucks two thin strings an octave apart, close to the end.', h: plain(.8) },
  banjo: { tex: 1, name: 'String · banjo', say: 'A string over a drum skin. It barks and is gone.', h: plain(1.1) },
  buzz: { tex: 1, name: 'String · buzzing', say: 'A string that keeps slapping a flat bridge, like a sitar.', h: plain(.7) },
  choir: { tex: 1, name: 'Many voices', say: 'Hundreds of tones spread around each overtone, shaped like an open mouth. The mouth stays put as you play higher, the way real ones do.', h: vowel([5, 1.5, .75], [8, 1.6, .45]) },
  hum: { tex: 1, name: 'Many hums', say: 'The same crowd with their mouths closed.', h: plain(2.2) },
  bowed: { tex: 1, name: 'Bowed strings', say: 'A whole section of strings, each a hair apart from the next.', h: plain(1.1) },
  breath: { tex: 1, name: 'Breath', say: 'A soft tone with air blowing around it.', h: plain(2) },
  frost: { tex: 1, name: 'Frost', say: 'A few thin, high tones that shimmer against themselves.', h: sum(at([1, 0, .5, 0, .16, 0, .3, 0, 0, .14, 0, .1], 0)) },
  rust: { tex: 1, name: 'Rust', say: 'Overtones pulled out of line, like a big sheet of metal humming.', h: sum(k => (k % 3 ? .8 : .25) / k ** .55) },
  grains: { tex: 1, name: 'Grain cloud', say: 'Dozens of soft specks of tone, scattered in time and across the speakers.', h: sum(at([1, .7, .3, .2, 0, .15], 0)) },
  sparks: { tex: 1, name: 'Sparks', say: 'The same idea with tiny, sharp specks, high up.', h: sum(at([.2, .6, .5, .5, .4, .4, 0, .4, .3, 0, 0, .3], 0)) }
};
export const WAVE_LIST = Object.entries(WAVES).map(([k, w]) => [k, w.name]);
