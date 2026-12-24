// Phase Salvage · the raw waves. The first four are the browser's own; the rest are drawn from their overtones.
const sum = f => Array.from({ length: 48 }, (_, i) => f(i + 1)), at = (list, tail = 0) => k => list[k - 1] ?? tail;
// A vowel is a plain buzz with a few loud patches. These sit at fixed overtones, so the vowel shifts a little as you play higher.
const vowel = (...peaks) => sum(k => .5 / k ** 1.4 + peaks.reduce((a, [c, w, g]) => a + g * Math.exp(-(((k - c) / w) ** 2)), 0));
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
  digital: { name: 'Digital', say: 'A wave with stair steps in it, like early samplers and cheap chips.', h: sum(k => k === 1 ? 1 : [15, 17].includes(k) ? .4 : [31, 33].includes(k) ? .24 : k === 3 ? .16 : k === 47 ? .15 : 0) }
};
export const WAVE_LIST = Object.entries(WAVES).map(([k, w]) => [k, w.name]);
