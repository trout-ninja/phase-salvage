/* Phase Salvage Academy · course content.
   Facts about recordings and gear were checked against published sources (see Syllabus → Sources).
   Riffs and exercises are original; the folk melodies are traditional and in the public domain. */
(function () {
'use strict';
const A = window.PSA;
const near = (a, b, tol) => Math.abs(a - b) <= tol;

/* ============ the formal progression (Syllabus screen) ============ */
A.SYLLABUS = {
  name: `<p><b>What it's called.</b> The subject is <b>sound synthesis</b>, and the practical craft built on it is <b>sound design</b>. Universities usually teach it inside <b>music technology</b>, <b>electronic music</b> or <b>computer music</b> programmes. Berklee runs a sound-design track in its Electronic Production and Design department. Stanford's centre for computer music (CCRMA) calls its intro course <i>Fundamentals of Computer-Generated Sound</i>. The University of Florida files it under <i>electroacoustic music composition</i>. Underneath are three sciences: <b>acoustics</b> (how vibrations travel), <b>psychoacoustics</b> (how ears and brains hear them) and <b>digital signal processing</b> (DSP, the math of changing signals).</p>`,
  stages: [
    ['0', 'Sound itself', 'Acoustics and hearing: frequency, amplitude, harmonics, timbre, envelopes, the hearing range. Most courses open here: Berklee\'s film-scoring synthesis course starts with "What is sound?"; CCRMA starts with perception and reading time and frequency pictures.'],
    ['1–3', 'Subtractive synthesis', 'Oscillator → filter → amplifier, shaped by envelopes. Every curriculum treats this as the core, usually in the order oscillators, filters, envelopes, modulation.'],
    ['4', 'Modulation and motion', 'LFOs, glide, sequencers and clocks: how a sound moves over time.'],
    ['5', 'Other synthesis methods', 'Additive, ring/AM, FM (the DX7 method from John Chowning\'s work at Stanford), wavetable, physical modelling, then sampling and granular. Advanced courses (Berklee EP-322, USC MTEC 474b, Carnegie Mellon 15-322) spend the back half of the term here.'],
    ['6', 'Effects as DSP', 'Filters, delay, convolution (reverb) and non-linear processing (distortion): the "digital effects" units at CCRMA and Florida.'],
    ['7', 'Sound design by ear', 'Reverse-engineering existing sounds and designing new ones. Berklee\'s electronic-styles course has students rebuild genre sounds; Syntorial\'s whole method is hear → identify → recreate.'],
    ['P', 'Pedals and signal chains', 'This app adds a guitar-pedal track: one pedal at a time, then pairs, then whole boards, with the reason each one sounds the way it does.']
  ],
  books: [
    ['Perry R. Cook — Real Sound Synthesis for Interactive Applications', 'the textbook for CCRMA\'s Music 220A'],
    ['Charles Dodge & Thomas Jerse — Computer Music', 'assigned reading in Florida\'s electroacoustic course'],
    ['Curtis Roads — The Computer Music Tutorial', 'the big reference: every method, with history'],
    ['Gordon Reid — Synth Secrets (Sound On Sound series)', 'free online; subtractive synthesis from the ground up'],
    ['Andy Farnell — Designing Sound', 'building sounds from physics, procedurally']
  ],
  sources: [
    ['Berklee — Sound Design (CMSP-680)', 'https://college.berklee.edu/node/2596786'],
    ['Berklee Online — Synthesis, Sampling and Sound Design in Film Scoring (syllabus)', 'https://online.berklee.edu/courses/synthesis-sampling-and-sound-design-in-film-scoring-electronic-and-textural-resources'],
    ['Berklee — Advanced Sound Design Techniques (EP-322)', 'https://college.berklee.edu/node/2270436'],
    ['Berklee — Sound Design for Electronic Music Styles (EP-355)', 'https://college.berklee.edu/node/2505921'],
    ['Stanford CCRMA — Music 220A syllabus', 'https://ccrma.stanford.edu/courses/220a/syllabus'],
    ['Stanford CCRMA — Music 220A lecture outline (1996)', 'https://ccrma.stanford.edu/CCRMA/Courses/220a:1996/Syllabus.html'],
    ['Carnegie Mellon — 15-322 schedule', 'https://www.cs.cmu.edu/~15322-s26/schedule'],
    ['University of Florida — MUC4441 Electroacoustic Music syllabus', 'https://arts.ufl.edu/site/assets/files/249161/muc4441-6445_electroacoustic_music_composition-digital_i_syllabus.pdf'],
    ['USC — MTEC 474b Electronic Synthesizer Techniques', 'https://web-app.usc.edu/soc/syllabus/20253/43465.pdf'],
    ['Syntorial — for schools and educators', 'https://www.syntorial.com/for-schools-and-educators/']
  ]
};

/* ============ lessons ============ */
const STAGES = A.STAGES = [
  { id: 0, name: 'Sound itself', tag: 'acoustics & hearing' },
  { id: 1, name: 'Oscillators', tag: 'where sound starts' },
  { id: 2, name: 'Filters', tag: 'colour' },
  { id: 3, name: 'Envelopes', tag: 'shape in time' },
  { id: 4, name: 'Modulation', tag: 'motion' },
  { id: 5, name: 'Other synthesis', tag: 'ring, FM, strings' },
  { id: 6, name: 'Effects as DSP', tag: 'the maths under pedals' },
  { id: 7, name: 'Sound design', tag: 'from your head to the synth' }
];

A.LESSONS = [
/* ---------------- stage 0 ---------------- */
{ id: 'hz', stage: 0, title: 'A sound is a wiggle', sub: 'Hertz, period and reading an oscilloscope',
  predict: { q: 'If a speaker cone wiggles twice as many times every second, what do you hear?', a: 'The same kind of tone, higher: exactly one octave up. Pitch is how often the wiggle repeats.' },
  body: [
    '<p>A speaker pushes air forward and back. Each push-and-pull is one <b>cycle</b>. <b>Hertz (Hz)</b> counts cycles per second, so 110 Hz is 110 pushes every second. Your ear turns that repetition rate into <b>pitch</b>.</p>',
    '<p>The green trace is an <b>oscilloscope</b>: time runs left to right and the height is how far the cone is out or in. The time for one cycle is the <b>period</b>. <span class="f">period = 1 ÷ frequency</span>, so 100 Hz has a 10 ms period and 200 Hz has a 5 ms period.</p>',
    '<p>The screen shows 20 ms. Count the bumps: the number of whole cycles you see × 50 is the frequency.</p>'],
  lab: { mode: 'tone', patch: { wave: 'sine', cutoff: 18000, a: .01, r: .05, s: 1 }, freq: 110, controls: ['freq', 'level'], views: ['scope', 'readout'], ms: 20 },
  why: 'Your inner ear has a coiled tube (the cochlea) lined with hair cells. High frequencies shake cells near the entrance, low ones shake cells deep inside, so the place that vibrates tells your brain the pitch.',
  tasks: [
    { t: 'Make exactly 2 cycles fill the screen (that\'s 100 Hz)', check: s => near(s.freq, 100, 3) },
    { t: 'Set a 5 ms period', check: s => near(1000 / s.freq, 5, .15) },
    { t: 'Go below 60 Hz and listen on the phone speaker, then on headphones', check: s => s.freq < 60 }],
  listen: [{ who: 'Delia Derbyshire (BBC Radiophonic Workshop)', song: 'Doctor Who theme', year: 1963, what: 'Built note by note from test-lab oscillators and tape before synthesizers were for sale: pure wiggles, cut and spliced.' }],
  analog: 'On your AD-01 the 555 clock is an oscillator too, just slow. A 555 running at 8 Hz is a rhythm; push the same circuit to 110 Hz and it becomes a pitch.',
  quiz: [
    { q: 'A wave has a 4 ms period. Its frequency is…', o: ['40 Hz', '250 Hz', '400 Hz'], a: 1, why: '1 ÷ 0.004 s = 250 cycles per second.' },
    { q: 'Doubling the frequency makes the pitch…', o: ['louder', 'one octave higher', 'a semitone higher'], a: 1, why: 'Every doubling is an octave.' }] },

{ id: 'octave', stage: 0, title: 'Octaves, notes and the bass range', sub: 'Why A2 is 110 Hz and E1 is 41.2 Hz',
  predict: { q: 'Concert A is 440 Hz. What frequency is the A one octave below it?', a: '220 Hz. Each octave down halves the frequency, so A2 = 110 Hz and A1 = 55 Hz.' },
  body: [
    '<p>An <b>octave</b> is a doubling. Western tuning splits each octave into 12 equal <b>semitones</b>, each one a multiply by 2<sup>1/12</sup> ≈ 1.0595. A <b>cent</b> is 1/100 of a semitone, handy for fine tuning.</p>',
    '<p>Bass lives low: a 4-string bass goes down to E1 at 41.2 Hz, and the A string is 55 Hz. Play the pads and watch how the scope squeezes more cycles in as you climb.</p>'],
  lab: { mode: 'pads', patch: { wave: 'triangle', cutoff: 6000, a: .005, d: .4, s: .6, r: .2 }, controls: ['level'], views: ['scope', 'spectrum', 'readout'], ms: 40, pads: 'chromatic', base: 40 },
  why: 'Ears hear ratios, not differences. 55→110 Hz (a gap of 55 Hz) sounds the same size as 440→880 Hz (a gap of 440 Hz), because both are ×2.',
  tasks: [
    { t: 'Play an E, then the E an octave higher', check: s => s.octavePlayed },
    { t: 'Play 8 different notes', check: s => s.distinct >= 8 }],
  listen: [{ who: 'Bernie Worrell (Parliament)', song: 'Flash Light', year: 1978, what: 'The bass line is a chromatic walk up and down, one semitone step at a time, played on several Minimoogs.' }],
  analog: 'For the melody voices on the AD-01, a pitch dial that turns evenly in octaves needs an exponential (log) control: equal turns should multiply frequency, not add to it.',
  quiz: [
    { q: 'E2 is 82.4 Hz. E3 is…', o: ['164.8 Hz', '94.4 Hz', '123.6 Hz'], a: 0, why: 'One octave up doubles it.' },
    { q: 'How many cents in an octave?', o: ['100', '1200', '12'], a: 1, why: '12 semitones × 100 cents.' }] },

{ id: 'loud', stage: 0, title: 'Loudness, decibels and your phone speaker', sub: 'Why a pure 55 Hz disappears on a phone and a buzzy one doesn\'t',
  predict: { q: 'Play a 55 Hz sine on the phone speaker. Will you hear it?', a: 'Barely, if at all. A small speaker can\'t move enough air that low. Switch to sawtooth and the note seems to come back, because your brain rebuilds the low note from its harmonics.' },
  body: [
    '<p><b>Amplitude</b> is how far the wave swings. Loudness is measured in <b>decibels</b> (dB), a ratio scale: +6 dB is about double the amplitude, −6 dB about half.</p>',
    '<p>Ears are much less sensitive to deep bass, and phone speakers can hardly make it. Yet a bass line still "reads" on a phone. When a sound has harmonics at 110, 165, 220 Hz…, your brain hears the spacing between them and fills in the missing 55 Hz fundamental. This is called the <b>missing fundamental</b>, and it is why a buzzy bass cuts through where a sine bass vanishes.</p>'],
  lab: { mode: 'tone', patch: { wave: 'sine', cutoff: 18000, a: .01, s: 1, r: .05 }, freq: 55, controls: ['wave4', 'freq', 'level'], views: ['spectrum', 'scope', 'readout'], ms: 60, recipe: true },
  why: 'The pitch you hear comes from the pattern of harmonics, not only from energy at the fundamental. Telephones cut everything below about 300 Hz, yet a man\'s voice on the phone still sounds low for this reason.',
  tasks: [
    { t: 'Hold 55 Hz with a sine on the speaker', check: s => s.p.wave === 'sine' && s.freq < 70 && s.held },
    { t: 'Switch to sawtooth at the same pitch and hear the bass "return"', check: s => s.p.wave === 'sawtooth' && s.freq < 70 && s.held }],
  listen: [{ who: 'Afrika Bambaataa & the Soulsonic Force', song: 'Planet Rock', year: 1982, what: 'An early hit built on the Roland TR-808, whose deep kick is close to a sine. Compare it on a phone and on big speakers.' }],
  analog: 'The AD-01 build uses 30 W amps and a real speaker because loudness in the low end needs cone movement. A bit of drive on the kick adds harmonics that let it read on small speakers too.',
  quiz: [{ q: 'A sound gets 6 dB louder. Its amplitude roughly…', o: ['doubles', 'triples', 'goes up 6%'], a: 0, why: '20·log10(2) ≈ 6 dB.' }] },

{ id: 'harmonics', stage: 0, title: 'Timbre is a recipe of harmonics', sub: 'Additive synthesis with drawbars',
  predict: { q: 'Mix a 100 Hz sine with a quieter 300 Hz and a quieter-still 500 Hz sine. What shape appears on the scope?', a: 'It starts to look square. A square wave is the odd harmonics 1, 3, 5, 7… at 1, 1/3, 1/5, 1/7 of the volume.' },
  body: [
    '<p>Almost every pitched sound is a stack of sines at whole-number multiples of the lowest one: the <b>fundamental</b> (1×) plus <b>harmonics</b> at 2×, 3×, 4×… <b>Timbre</b>, the "colour" that makes a clarinet differ from a violin on the same note, is mostly the recipe of how loud each harmonic is.</p>',
    '<p>Building sound by adding sines is <b>additive synthesis</b>. The bars below are your drawbars: drag them and watch the spectrum (right) and the wave shape (left) change together. This idea, that any repeating wave can be split into sines, is <b>Fourier analysis</b>.</p>'],
  lab: { mode: 'tone', patch: { wave: 'custom', harmonics: [1, 0, 0, 0, 0, 0, 0, 0], cutoff: 18000, a: .01, s: 1, r: .05 }, freq: 110, controls: ['freq'], views: ['harmonics', 'scope', 'spectrum'], ms: 20, recipe: true },
  why: 'Each harmonic is a sine that fits a whole number of times into one cycle of the fundamental, so together they still repeat at the fundamental\'s rate. You hear one note, coloured by the mix.',
  tasks: [
    { t: 'Build a square: only odd harmonics at 1, 1/3, 1/5, 1/7', check: s => { const h = s.p.harmonics; return h[1] < .08 && h[3] < .08 && h[2] > .2 && h[4] > .1; } },
    { t: 'Build a sawtooth: every harmonic, each a bit quieter', check: s => s.p.harmonics.every((v, i) => v > .05 && (i === 0 || v <= s.p.harmonics[i - 1] + .05)) }],
  listen: [{ who: 'Booker T. & the M.G.\'s', song: 'Green Onions', year: 1962, what: 'Booker T. Jones played a Hammond M3 with the first four drawbars pulled out. A Hammond tone is additive: each drawbar adds one sine.' }],
  analog: 'Analog oscillators give you shapes, not single harmonics. A triangle is nearly a sine (weak odd harmonics) and a square is rich in odd ones, so picking the shape is picking a recipe.',
  quiz: [
    { q: 'The 3rd harmonic of 110 Hz is…', o: ['330 Hz', '113 Hz', '440 Hz'], a: 0, why: '3 × 110.' },
    { q: 'Which harmonics does a square wave lack?', o: ['the odd ones', 'the even ones', 'none'], a: 1, why: 'Square = odd harmonics only.' }] },

{ id: 'beats', stage: 0, title: 'Beats: two notes rubbing', sub: 'Interference, tuning by ear and phase',
  predict: { q: 'Play 110 Hz and 112 Hz together. What do you hear?', a: 'One note that pulses louder and softer twice a second. The beat rate equals the difference: 112 − 110 = 2 Hz.' },
  body: [
    '<p>Two waves add together. When their peaks line up the sound is loud; half a moment later a peak meets a trough and they cancel. If the two frequencies differ slightly, they drift in and out of step, and you hear <b>beats</b> at the <b>difference frequency</b>.</p>',
    '<p>Guitarists tune by making beats slow down until they stop. Slow beating between detuned oscillators is also what makes a synth sound "fat", and it is the engine of every drone (open the Drone tab and listen for it).</p>'],
  lab: { mode: 'beats', patch: { wave: 'sine', cutoff: 18000, a: .02, s: 1, r: .1, level: .55 }, freq: 110, controls: ['freq', 'beatHz', 'wave4'], views: ['history', 'scope', 'readout'], ms: 80, seconds: 4 },
  why: 'Sound is pressure. Two pressures at the same point add. In step they double; half a cycle apart they cancel. The pattern repeats at the rate the two waves slip past each other.',
  tasks: [
    { t: 'Set the beating to exactly 2 per second', check: s => near(s.beatHz, 2, .05) && s.held },
    { t: 'Tune them perfectly: no beating at all', check: s => Math.abs(s.beatHz) < .02 && s.held },
    { t: 'Speed beats past 20 Hz until they stop being a pulse and become a rough tone', check: s => s.beatHz > 20 && s.held }],
  listen: [{ who: 'Reese (Kevin Saunderson)', song: 'Just Want Another Chance', year: 1988, what: 'Two detuned, filtered sawtooth waves beating against each other: the "Reese bass" that jungle and drum & bass borrowed.' }],
  analog: 'Two 555s set a hair apart will beat. That\'s a free "chorus" for the AD-01\'s two melody voices: tune them almost together.',
  quiz: [{ q: '220 Hz and 223 Hz together beat at…', o: ['3 per second', '443 per second', '1.5 per second'], a: 0, why: 'Beat rate = difference.' }] },

/* ---------------- stage 1 ---------------- */
{ id: 'waves', stage: 1, title: 'The four classic waveforms', sub: 'Sine, triangle, square, sawtooth and their recipes',
  predict: { q: 'Which sounds buzziest: sine, triangle, square or sawtooth?', a: 'Sawtooth. It contains every harmonic, falling off only as 1/n, so it has the most energy up high.' },
  body: [
    '<p>Analog synths start with a few simple shapes because each one is a ready-made harmonic recipe:</p><ul><li><b>Sine</b>: the fundamental alone. Pure, flute-like, deep.</li><li><b>Triangle</b>: odd harmonics falling fast (1/n²). Soft, round.</li><li><b>Square</b>: odd harmonics falling as 1/n. Hollow, woody, clarinet-ish.</li><li><b>Sawtooth</b>: all harmonics as 1/n. Bright, brassy, buzzy.</li></ul>',
    '<p>The amber bars on the spectrum show the recipe theory predicts. The green line is what the analyser actually measures. They should agree.</p>'],
  lab: { mode: 'pads', patch: { wave: 'sawtooth', cutoff: 16000, a: .005, d: .5, s: .8, r: .2 }, controls: ['wave4', 'level'], views: ['scope', 'spectrum'], ms: 25, recipe: true, pads: 'minorpent', base: 45 },
  why: 'Sharp corners need high harmonics. A saw\'s instant drop needs every harmonic; a triangle\'s gentle corners need only a few weak ones; a sine has no corners at all.',
  tasks: [{ t: 'Play a note with each of the four waves', check: s => ['sine', 'triangle', 'square', 'sawtooth'].every(w => s.waves.has(w)) }],
  listen: [
    { who: 'Bernie Worrell (Parliament)', song: 'Flash Light', year: 1978, what: 'A huge Minimoog bass built by connecting three or four Minimoogs together.' },
    { who: 'Nintendo NES sound chip', song: 'any 1980s NES soundtrack', year: 1985, what: 'Two pulse channels for melody, a triangle channel usually given the bass line, and a noise channel for drums.' }],
  analog: 'A 555 naturally makes a square-ish pulse. A capacitor charging and discharging gives a triangle-ish ramp at pin 2/6, so one chip can give you two shapes.',
  quiz: [
    { q: 'Which wave has only odd harmonics falling as 1/n²?', o: ['triangle', 'square', 'sawtooth'], a: 0, why: 'Triangle: odd, 1/n².' },
    { q: 'For the brightest raw bass, start with…', o: ['sine', 'sawtooth', 'triangle'], a: 1, why: 'Saw has all harmonics.' }] },

{ id: 'pwm', stage: 1, title: 'Pulse width: hollow to nasal', sub: 'Duty cycle and the harmonics that go missing',
  predict: { q: 'A pulse wave is "on" for exactly a quarter of each cycle. Which harmonics vanish?', a: 'Every 4th one (4, 8, 12…). A pulse of 1/n duty loses every nth harmonic.' },
  body: [
    '<p>A square is a pulse that is high half the time: a 50% <b>duty cycle</b>. Narrow the pulse and the sound goes from hollow to nasal to thin and reedy.</p>',
    '<p>The rule: at duty <i>d</i>, harmonic <i>k</i> has strength proportional to sin(πkd)/k, so wherever <i>k·d</i> is a whole number that harmonic disappears. At 50% the even harmonics vanish, which is why a square has only odd ones.</p>'],
  lab: { mode: 'tone', patch: { wave: 'pulse', pw: .5, cutoff: 16000, a: .01, s: 1, r: .05 }, freq: 110, controls: ['pw', 'freq'], views: ['scope', 'spectrum'], ms: 20, recipe: true },
  why: 'A pulse is the difference between two sawtooth waves offset in time. Where the offset is a whole number of a harmonic\'s cycles, that harmonic cancels.',
  tasks: [
    { t: 'Set 25% and spot the missing 4th harmonic', check: s => near(s.p.pw, .25, .015) },
    { t: 'Set 12.5%, the NES\'s thinnest setting', check: s => near(s.p.pw, .125, .01) }],
  listen: [{ who: 'Nintendo NES sound chip', song: 'any NES soundtrack', year: 1985, what: 'Its pulse channels offered only four duty cycles: 12.5%, 25%, 50% and 75%. Composers switched between them for colour.' }],
  analog: 'On a 555, duty = (R1+R2) ÷ (R1+2R2). Swap R2 for a pot and you have pulse-width control; for a clean 50% many builders add a diode across R2.',
  quiz: [{ q: 'At 20% duty, the first missing harmonic is…', o: ['2nd', '5th', '10th'], a: 1, why: '5 × 0.2 = 1, a whole number.' }] },

{ id: 'noise', stage: 1, title: 'Noise: every frequency at once', sub: 'White, pink and brown; snares, hats, wind and breath',
  predict: { q: 'Noise has no pitch. Can you still give it a "high" or "low" character?', a: 'Yes, by filtering it. High-passed noise sounds like hats and hiss; low-passed noise sounds like wind and surf.' },
  body: [
    '<p><b>Noise</b> is random, so it has energy across the whole spectrum instead of at neat harmonics. <b>White</b> noise has equal energy per Hz, so it sounds bright, because there are more Hz up high. <b>Pink</b> has equal energy per octave and sounds even, like rain. <b>Brown</b> leans low and rumbles like surf.</p>',
    '<p>Filtered noise is the raw material for snares, hats, breath on a flute, and the attack scrape of a pick.</p>'],
  lab: { mode: 'pads', patch: { wave: 'sine', osc: 0, noise: .8, noiseColor: 'white', cutoff: 6000, q: 1.5, filterType: 'bandpass', a: .002, d: .25, s: 0, r: .15, keytrack: 0 }, controls: ['noiseColor', 'filterType', 'cutoff', 'q', 'decay'], views: ['spectrum', 'history'], pads: 'chromatic', base: 48, seconds: 3 },
  why: 'A random signal can\'t repeat, so it has no fundamental and no harmonics. A filter carves a frequency band out of the full spread, and the ear hears that band as brightness.',
  tasks: [
    { t: 'Make a hi-hat: high-pass above 6 kHz, short decay', check: s => s.p.filterType === 'highpass' && s.p.cutoff > 6000 && s.p.d < .15 },
    { t: 'Make wind: low-pass brown or pink noise below 800 Hz', check: s => s.p.filterType === 'lowpass' && s.p.cutoff < 800 && s.p.noiseColor !== 'white' }],
  listen: [
    { who: 'Delia Derbyshire', song: 'Doctor Who theme', year: 1963, what: 'The hissing "clouds" and "bubbles" were cut from tape recordings of filtered white noise.' },
    { who: 'Donna Summer, Giorgio Moroder & Pete Bellotte', song: 'I Feel Love', year: 1977, what: 'The snare was sculpted from white noise on the Moog modular.' }],
  analog: 'The cheapest noise source in a DIY drum machine is a reverse-biased transistor junction, amplified. Your AD-01 snare and hat both start from it.',
  quiz: [{ q: 'Which noise sounds brightest?', o: ['white', 'pink', 'brown'], a: 0, why: 'Equal energy per Hz puts most of it up high.' }] },

{ id: 'thick', stage: 1, title: 'Thickening: sub, unison and detune', sub: 'How one note becomes a wall',
  predict: { q: 'Stack three sawtooths on the same note, each a few cents apart. Louder, or something else?', a: 'Something else: wider and wobblier. They beat against each other, so the tone shimmers. That\'s unison detune.' },
  body: [
    '<p>A <b>sub-oscillator</b> adds a square or sine one octave below: weight you feel more than hear. <b>Unison</b> stacks copies of the main oscillator; <b>detune</b> spreads them a few cents apart so they beat slowly. That\'s the beating lesson again, used on purpose.</p>',
    '<p>A little detune sounds expensive and warm. A lot sounds sour and seasick, which can be exactly right for a menacing bass.</p>'],
  lab: { mode: 'pads', patch: { wave: 'sawtooth', cutoff: 2200, q: 1, a: .01, d: .5, s: .9, r: .25, unison: 1, uniDetune: 12 }, controls: ['unison', 'uniDetune', 'sub', 'subOct', 'cutoff'], views: ['scope', 'spectrum', 'history'], ms: 40, pads: 'minorpent', base: 33, seconds: 3 },
  why: 'Copies a few cents apart drift in and out of phase, so each harmonic swells and fades at its own rate. The ear reads that constant motion as size.',
  tasks: [
    { t: 'Three voices, 10–25 cents apart', check: s => s.p.unison === 3 && s.p.uniDetune >= 10 && s.p.uniDetune <= 25 },
    { t: 'Add a sub one octave down', check: s => s.p.sub > .3 && s.p.subOct === -1 }],
  listen: [{ who: 'Reese (Kevin Saunderson)', song: 'Just Want Another Chance', year: 1988, what: 'Saunderson made this bass on a Casio CZ: detuned and filtered, rumbling and alive.' }],
  analog: 'Two analog oscillators never track perfectly, so they drift and beat on their own. That\'s part of why old synths sound "warm" and one reason two AD-01 melody voices together will sound bigger than one.',
  quiz: [{ q: 'Detuned unison voices sound wide because they…', o: ['are louder', 'beat against each other', 'add new notes'], a: 1, why: 'Slow beating = motion = width.' }] },

/* ---------------- stage 2 ---------------- */
{ id: 'lowpass', stage: 2, title: 'Low-pass: the brightness knob', sub: 'Cutoff, slope and why the scope rounds off',
  predict: { q: 'Lower the cutoff on a sawtooth from 5000 Hz to 300 Hz. Does the pitch change?', a: 'No. The pitch stays put; only the brightness drops. The filter removes upper harmonics, not the fundamental.' },
  body: [
    '<p>A <b>low-pass filter</b> lets lows through and turns highs down above its <b>cutoff</b> frequency. This is the heart of <b>subtractive synthesis</b>: start rich, then carve away.</p>',
    '<p>Watch three pictures move together: the curve (what the filter does at each frequency), the spectrum (harmonics above the cutoff sink) and the scope (the saw\'s sharp edge rounds off, because sharp edges <i>are</i> high harmonics).</p>'],
  lab: { mode: 'tone', patch: { wave: 'sawtooth', cutoff: 3000, q: .7, keytrack: 0, a: .01, s: 1, r: .05 }, freq: 110, controls: ['cutoff', 'freq'], views: ['filter', 'spectrum', 'scope'], ms: 20 },
  why: 'Each filter stage is basically a resistor charging a capacitor. Fast wiggles don\'t have time to charge it, so they get through less. Twelve dB per octave means every doubling above the cutoff is about a quarter of the amplitude.',
  tasks: [
    { t: 'Drop the cutoff below 400 Hz and hear the buzz go', check: s => s.p.cutoff < 400 && s.held },
    { t: 'Find where the saw nearly looks like a sine (cutoff near the note)', check: s => s.p.cutoff < s.freq * 1.6 && s.held }],
  listen: [{ who: 'Herbie Hancock', song: 'Chameleon', year: 1973, what: 'The opening bass, played by Hancock on an ARP Odyssey, is a filtered synth line: listen for how dark it is between notes.' }],
  analog: 'Simplest filter on earth: one resistor and one capacitor. Cutoff = 1 ÷ (2π·R·C). With 10 kΩ and 10 nF that\'s about 1.6 kHz. Put a pot in for R and you have a tone knob.',
  quiz: [{ q: 'Lowering a low-pass cutoff mostly changes…', o: ['pitch', 'brightness', 'tempo'], a: 1, why: 'It removes harmonics.' }] },

{ id: 'resonance', stage: 2, title: 'Resonance: the squelch', sub: 'Q, vowels and acid',
  predict: { q: 'Turn resonance way up and sweep the cutoff. What new sound appears?', a: 'A whistling, vowel-like peak that rides on the cutoff. It\'s the "wow" in wah and the squelch in acid house.' },
  body: [
    '<p><b>Resonance</b> (or <b>Q</b>) feeds some of the filter\'s output back into itself, which boosts a narrow band right at the cutoff. Low Q is smooth; high Q makes a peak that sounds like a vowel ("oo" to "ah" as you sweep up).</p>',
    '<p>Push it far enough on an analog filter and it rings on its own: it <b>self-oscillates</b> and becomes a sine oscillator.</p>'],
  lab: { mode: 'tone', patch: { wave: 'sawtooth', cutoff: 700, q: 8, keytrack: 0, a: .01, s: 1, r: .05 }, freq: 55, controls: ['cutoff', 'q', 'freq'], views: ['filter', 'spectrum', 'scope'], ms: 40 },
  why: 'Feedback around a filter acts like pushing a swing at its natural rate: energy near that one frequency builds up, while everything else is left alone.',
  tasks: [
    { t: 'Set Q above 10 and sweep the cutoff slowly', check: s => s.p.q > 10 && s.cutoffSwept },
    { t: 'Find the "oo" (cutoff near 300 Hz, high Q) and the "ah" (near 900 Hz)', check: s => s.visited300 && s.visited900 }],
  listen: [
    { who: 'Phuture (DJ Pierre)', song: 'Acid Tracks', year: 1987, what: 'Pierre twisted the cutoff and resonance knobs of a second-hand Roland TB-303, and acid house was born from that squelch.' },
    { who: 'Herbie Hancock', song: 'Chameleon', year: 1973, what: 'The bass has a resonant "quack" at the start of each note.' }],
  analog: 'The AD-01 plan includes a resonant filter. Keep the resonance pot short of self-oscillation for drums, or give it the full range and you get a free extra sine voice.',
  quiz: [{ q: 'High resonance adds…', o: ['a peak at the cutoff', 'more bass', 'distortion'], a: 0, why: 'Feedback boosts the cutoff band.' }] },

{ id: 'types', stage: 2, title: 'High-pass, band-pass, notch', sub: 'Thin, telephone, hollow',
  predict: { q: 'A high-pass filter does the opposite of a low-pass. What happens to a bass note?', a: 'It goes thin and small, then nearly silent, as its fundamental and low harmonics are removed.' },
  body: [
    '<p><b>High-pass</b> removes lows. Good for thinning a part so the bass has room, and for dramatic sweeps. <b>Band-pass</b> keeps a slice, giving a telephone voice or a wah. <b>Notch</b> removes a slice and sounds hollow, phasey.</p>',
    '<p>In Jamaican dub, engineers played the mixing desk like an instrument, and a big stepped high-pass knob was one of the main controls.</p>'],
  lab: { mode: 'tone', patch: { wave: 'sawtooth', cutoff: 800, q: 2, keytrack: 0, filterType: 'highpass', a: .01, s: 1, r: .05 }, freq: 110, controls: ['filterType', 'cutoff', 'q'], views: ['filter', 'spectrum'], ms: 20 },
  why: 'All four shapes come from the same two-pole circuit, tapped at different points. That\'s why a "state-variable" filter offers low, band and high at once.',
  tasks: [
    { t: 'Band-pass at 1–2 kHz: the telephone sound', check: s => s.p.filterType === 'bandpass' && s.p.cutoff > 1000 && s.p.cutoff < 2000 },
    { t: 'Try a notch and sweep it', check: s => s.p.filterType === 'notch' && s.cutoffSwept }],
  listen: [{ who: 'King Tubby', song: 'any of his 1970s dub mixes', year: 1974, what: 'He used the high-pass filter on his MCI console (and later an Altec unit nicknamed the "Big Knob") to strip tracks down and sweep them back in.' }],
  analog: 'The Mu-Tron III envelope filter used a state-variable design, so one knob chose low-pass, band-pass or high-pass.',
  quiz: [{ q: 'To make a "telephone" voice, use…', o: ['low-pass', 'band-pass', 'notch'], a: 1, why: 'Keep only the middle.' }] },

/* ---------------- stage 3 ---------------- */
{ id: 'adsr', stage: 3, title: 'ADSR: the shape of a note', sub: 'Attack, decay, sustain, release',
  predict: { q: 'Same oscillator, same filter. Can you turn a pluck into a violin-like swell with one setting?', a: 'Yes: lengthen the attack. How a note starts and stops matters as much to its identity as its harmonics.' },
  body: [
    '<p>An <b>envelope</b> is a shape over time that controls volume (or anything else) each time you press a key:</p><ul><li><b>Attack</b>: time to rise from silence to full.</li><li><b>Decay</b>: time to fall to the sustain level.</li><li><b>Sustain</b>: the level it holds while your thumb stays down. It\'s a level, not a time.</li><li><b>Release</b>: time to fade after you lift.</li></ul>',
    '<p>Drag the dots in the envelope picture, then play. The loudness trace below draws what really happened.</p>'],
  lab: { mode: 'pads', patch: { wave: 'sawtooth', cutoff: 2600, a: .005, d: .3, s: .5, r: .3 }, controls: ['attack', 'decay', 'sustain', 'release'], views: ['adsr', 'history'], pads: 'minorpent', base: 45, seconds: 4 },
  why: 'Your ear identifies instruments largely from the first 50 ms. Cut the attack off a recorded piano and it can sound like an organ.',
  tasks: [
    { t: 'Pluck: attack under 10 ms, sustain 0, decay about 0.3 s', check: s => s.p.a < .01 && s.p.s < .05 && s.p.d > .15 && s.p.d < .6 },
    { t: 'Pad: attack over 0.6 s and long release', check: s => s.p.a > .6 && s.p.r > .8 },
    { t: 'Organ: instant attack, full sustain, short release', check: s => s.p.a < .01 && s.p.s > .95 && s.p.r < .1 }],
  listen: [{ who: 'Donna Summer, Giorgio Moroder & Pete Bellotte', song: 'I Feel Love', year: 1977, what: 'Every bass note in the sequence is a short pluck: fast attack, quick decay, no sustain.' }],
  analog: 'An envelope is a capacitor charging and discharging. Charging through one resistor is the attack, discharging through another is the decay. The time constant is R×C: about 63% of the way there in one RC, essentially done in five.',
  quiz: [
    { q: 'Sustain is a…', o: ['time', 'level', 'frequency'], a: 1, why: 'It\'s how loud the note holds.' },
    { q: 'For a short, plucky bass, sustain should be…', o: ['high', 'near zero', 'it doesn\'t matter'], a: 1, why: 'Zero sustain lets the decay finish the note.' }] },

{ id: 'filterenv', stage: 3, title: 'Filter envelope: the quack and the pluck', sub: 'Brightness that moves on every note',
  predict: { q: 'Instead of volume, an envelope opens the filter for a split second on each note. What does that sound like?', a: 'A "bwow" or "quack": bright at the strike, then darker. This is the classic funk and acid bass.' },
  body: [
    '<p>Point an envelope at the filter cutoff and every note gets its own sweep. <b>Envelope amount</b> sets how far the cutoff jumps (here in octaves); <b>filter decay</b> sets how fast it falls back.</p>',
    '<p>Start with a low cutoff, add amount, then shorten the decay until you hear the quack. Raise resonance to make it vowel-like.</p>'],
  lab: { mode: 'pads', patch: { wave: 'sawtooth', cutoff: 260, q: 4, keytrack: .3, envAmt: 0, fa: .002, fd: .2, fs: 0, a: .003, d: .4, s: .7, r: .12, mono: true }, controls: ['envAmt', 'fdecay', 'cutoff', 'q'], views: ['filter', 'spectrogram', 'history'], pads: 'minorpent', base: 33, seconds: 3 },
  why: 'Real plucked strings are brightest at the moment of the pluck, then lose their highs first. A filter envelope fakes that physics, so the ear believes it.',
  tasks: [{ t: 'Get the quack: amount ≥ 3 octaves, decay 0.08–0.3 s, Q ≥ 4', check: s => s.p.envAmt >= 3 && s.p.fd >= .08 && s.p.fd <= .3 && s.p.q >= 4 && s.played > 2 }],
  listen: [
    { who: 'Herbie Hancock', song: 'Chameleon', year: 1973, what: 'The squelchy ARP Odyssey bass gets its character from a filter envelope that snaps down fast on every note.' },
    { who: 'Phuture', song: 'Acid Tracks', year: 1987, what: 'The TB-303\'s envelope-mod and accent controls make each note bark or purr.' }],
  analog: 'On the AD-01, the same trigger that fires a drum could fire a little envelope into the resonant filter\'s control input. That gives an "auto-quack" on every step.',
  quiz: [{ q: 'A filter envelope changes ___ on each note.', o: ['pitch', 'brightness', 'tempo'], a: 1, why: 'It moves the cutoff.' }] },

{ id: 'pitchenv', stage: 3, title: 'Pitch envelope: kicks and lasers', sub: 'Why a drum is a falling note',
  predict: { q: 'A kick drum is mostly a very low sine. Where does its punch come from?', a: 'From a fast pitch drop in the first few hundredths of a second: a falling "dooo" squeezed so short you hear it as a thump.' },
  body: [
    '<p>A <b>pitch envelope</b> starts the note some semitones away and slides it home. Long and slow sounds like a laser or a siren. Very short and deep sounds like a kick or tom.</p>',
    '<p>Set a sine, add a big pitch envelope (24–36 semitones) with a 30–60 ms fall, short decay and no sustain. That\'s a drum-machine kick.</p>'],
  lab: { mode: 'pads', patch: { wave: 'sine', cutoff: 18000, a: .001, d: .45, s: 0, r: .1, pitchEnv: 0, pitchDecay: .05 }, controls: ['pitchEnv', 'pitchDecay', 'decay', 'wave4'], views: ['scope', 'history'], ms: 120, pads: 'chromatic', base: 28, seconds: 2, drumButtons: ['kick', 'ping', 'tom', 'pew'] },
  why: 'A struck drum skin is stretched tighter the instant it is hit, so it starts higher and settles. Our ears expect that falling shape from anything struck.',
  tasks: [
    { t: 'Build a kick: sine, pitch envelope ≥ 24 st, fall ≤ 0.07 s, decay 0.2–0.6 s', check: s => s.p.wave === 'sine' && s.p.pitchEnv >= 24 && s.p.pitchDecay <= .07 && s.p.d >= .2 && s.p.d <= .6 && s.played },
    { t: 'Build a laser: square, 36+ st, fall ≥ 0.2 s', check: s => s.p.wave === 'square' && s.p.pitchEnv >= 36 && s.p.pitchDecay >= .2 && s.played }],
  listen: [{ who: 'Marvin Gaye', song: 'Sexual Healing', year: 1982, what: 'A hit built on the TR-808. Its kick is a decaying, slightly falling sine.' }],
  analog: 'The TR-808 kick is a <b>bridged-T network</b>: a resonant circuit that rings when a trigger pulse hits it and dies away by itself, with no separate envelope needed. Tap "Ping kick" to hear that idea. A small pitch drop or click is the usual upgrade for punch, and a good next step for the AD-01 kick.',
  quiz: [{ q: 'The kick\'s "punch" is mostly…', o: ['a quick pitch drop', 'reverb', 'a long attack'], a: 0, why: 'Fast downward sweep.' }] },

/* ---------------- stage 4 ---------------- */
{ id: 'lfo', stage: 4, title: 'The LFO: a hand that never gets tired', sub: 'Vibrato, tremolo, wobble',
  predict: { q: 'An oscillator too slow to hear (say 5 Hz) is wired to the pitch knob. What do you hear?', a: 'Vibrato: the pitch wavers five times a second, like a singer.' },
  body: [
    '<p>A <b>low-frequency oscillator</b> (LFO) runs below hearing, roughly 0.1–20 Hz. You don\'t listen to it directly; you use it to move another control:</p><ul><li>LFO → <b>pitch</b> = vibrato</li><li>LFO → <b>volume</b> = tremolo</li><li>LFO → <b>cutoff</b> = wah wobble (the dubstep wobble is this, synced to the tempo)</li></ul>',
    '<p><b>Rate</b> is how fast, <b>depth</b> how far, <b>shape</b> how it moves: sine sways, square jumps, sawtooth ramps and drops.</p>'],
  lab: { mode: 'tone', patch: { wave: 'sawtooth', cutoff: 1400, q: 4, keytrack: 0, a: .01, s: 1, r: .1, lfoRate: 5 }, freq: 82.4, controls: ['lfoRate', 'lfoShape', 'lfoPitch', 'lfoAmp', 'lfoCut'], views: ['lfo', 'history', 'spectrogram'], seconds: 3 },
  why: 'Steady sounds bore the ear fast; it is tuned to notice change. A slow wobble keeps a held note alive the way a player\'s hand would.',
  tasks: [
    { t: 'Singer\'s vibrato: 5–6 Hz, 15–30 cents on pitch', check: s => s.p.lfoRate >= 5 && s.p.lfoRate <= 6.2 && s.p.lfoPitch >= 15 && s.p.lfoPitch <= 30 && s.held },
    { t: 'Wobble: square or sine LFO on cutoff, 1.5+ octaves, 1–4 Hz', check: s => s.p.lfoCut >= 1.5 && s.p.lfoRate >= 1 && s.p.lfoRate <= 4 && s.held },
    { t: 'Tremolo: volume depth above 0.7', check: s => s.p.lfoAmp > .7 && s.held }],
  listen: [{ who: 'The Smiths (Johnny Marr, producer John Porter)', song: 'How Soon Is Now?', year: 1984, what: 'The famous shimmering rhythm guitar is tremolo: volume pulsing, produced by sending the part through four Fender Twin Reverb amps.' }],
  analog: 'An LFO is the same 555 or op-amp oscillator as a pitch oscillator, with a bigger capacitor. Multiply C by 100 and 220 Hz becomes 2.2 Hz.',
  quiz: [{ q: 'LFO on volume is called…', o: ['vibrato', 'tremolo', 'portamento'], a: 1, why: 'Vibrato is pitch; tremolo is volume.' }] },

{ id: 'glide', stage: 4, title: 'Glide, legato and slides', sub: 'Mono synths that sing',
  predict: { q: 'On a mono synth with glide, you hold one note and press another. What happens between them?', a: 'The pitch slides smoothly from the first note to the second instead of jumping.' },
  body: [
    '<p><b>Glide</b> (portamento) is the time it takes the pitch to travel between notes. On a <b>monophonic</b> synth only one note sounds; pressing a new pad while still holding the old one plays <b>legato</b>, with no new attack, just the slide.</p>',
    '<p>Turn on mono and glide, then roll from one thumb to the other without lifting. Tap separately and the notes strike fresh.</p>'],
  lab: { mode: 'pads', patch: { wave: 'square', cutoff: 900, q: 6, envAmt: 2, fd: .2, a: .003, d: .3, s: .6, r: .1, mono: true, glide: .12 }, controls: ['glide', 'cutoff', 'envAmt'], views: ['spectrogram', 'scope'], ms: 30, pads: 'minorpent', base: 36 },
  why: 'Voices and fretless strings can\'t jump; they slide. Glide borrows that human gesture, which is why a slide sounds expressive and a jump sounds mechanical.',
  tasks: [{ t: 'Glide 0.1–0.3 s and roll between two held pads (legato)', check: s => s.p.glide >= .1 && s.p.glide <= .3 && s.legato > 1 }],
  listen: [{ who: 'Phuture', song: 'Acid Tracks', year: 1987, what: 'The TB-303 has a per-step "slide" switch: tied notes glide into each other, which gives acid lines their elastic feel.' }],
  analog: 'Glide in analog is literally a slow capacitor: put an RC low-pass on the pitch control voltage and the pitch can\'t jump, it has to slide.',
  quiz: [{ q: 'Legato means…', o: ['new attack on every note', 'connected notes without a new attack', 'louder'], a: 1, why: 'Smoothly connected.' }] },

{ id: 'seq', stage: 4, title: 'Clocks and sequencers', sub: 'BPM, steps and the 555',
  predict: { q: 'At 120 BPM, how many 16th-note steps go by each second?', a: '8. 120 beats per minute = 2 beats per second, and each beat holds four 16ths.' },
  body: [
    '<p>A <b>step sequencer</b> plays a short loop of notes driven by a <b>clock</b>. Each clock tick moves to the next step. The tempo math: <span class="f">steps per second = BPM ÷ 60 × steps per beat</span>.</p>',
    '<p>Program the 8 steps by tapping a step and choosing its note, then shape the sound while it loops. Turn on the echo to hear the classic Moroder trick.</p>'],
  lab: { mode: 'seq', patch: { wave: 'sawtooth', cutoff: 500, q: 5, envAmt: 2.5, fd: .12, a: .002, d: .14, s: .1, r: .06 }, controls: ['bpm', 'cutoff', 'envAmt', 'q', 'seqEcho'], views: ['scope', 'history'], ms: 30, seconds: 3, steps: [33, 45, 33, 45, 31, 43, 31, 43] },
  why: 'Repetition with tiny changes is hypnotic. A sequencer frees your hands to play the knobs, turning the synth into a performer.',
  tasks: [
    { t: 'Set 120 BPM (8 steps per second at 16ths)', check: s => s.bpm === 120 && s.seqRunning },
    { t: 'Change at least three steps to new notes', check: s => s.stepEdits >= 3 }],
  listen: [
    { who: 'Donna Summer, Giorgio Moroder & Pete Bellotte', song: 'I Feel Love', year: 1977, what: 'A borrowed Moog modular\'s step sequencer, synced to a click track; adding a slight delay to the bass line was the final touch.' },
    { who: 'Pink Floyd', song: 'On the Run', year: 1973, what: 'An eight-note sequence on an EMS Synthi AKS, sped up, with white noise through its ring modulator.' }],
  analog: '555 astable: <span class="f">f = 1.44 ÷ ((R1 + 2·R2)·C)</span>. Each pulse advances the counter one step (a CD4017 decade counter, or a 74HC161 binary counter). For 16ths at 120 BPM you want 8 Hz. Try the AD-01 Bench in the Workshop tab to turn the R and C knobs.',
  quiz: [{ q: 'At 90 BPM, 16th-note steps run at…', o: ['6 per second', '1.5 per second', '24 per second'], a: 0, why: '90 ÷ 60 × 4 = 6.' }] },

/* ---------------- stage 5 ---------------- */
{ id: 'ring', stage: 5, title: 'Ring modulation and AM', sub: 'Multiplying two sounds',
  predict: { q: 'Multiply a 220 Hz tone by a 330 Hz tone. Which frequencies come out?', a: '550 Hz and 110 Hz, the sum and the difference, and neither original. That\'s why ring mod sounds metallic and out of tune.' },
  body: [
    '<p>A <b>ring modulator</b> multiplies two signals. The math (a sine times a sine is half the sum plus half the difference) means you get new tones at <b>f₁ + f₂</b> and <b>f₁ − f₂</b>, called <b>sidebands</b>. They rarely land on the harmonic series, so the result clangs like a bell or speaks like a robot.</p>',
    '<p>Slow the carrier to a few Hz and multiplication becomes tremolo that flips the wave upside down. Speed it up and the pulsing turns into new pitches. It\'s the same process, just faster.</p>'],
  lab: { mode: 'tone', patch: { wave: 'sine', cutoff: 18000, a: .01, s: 1, r: .1, ringMix: 1, ringRatio: 1.5 }, freq: 220, controls: ['ringRatio', 'ringMix', 'freq'], views: ['spectrum', 'scope'], ms: 25 },
  why: 'The ear expects partials stacked at whole-number multiples. Sum-and-difference partials land between those, so the brain can\'t fuse them into one clean note.',
  tasks: [
    { t: 'Ratio 1.5: find 110 Hz and 550 Hz on the spectrum', check: s => near(s.p.ringRatio, 1.5, .02) && s.held && s.p.ringMix > .9 },
    { t: 'Ratio 2.0: the sound becomes pitched again (octave plus fifth)', check: s => near(s.p.ringRatio, 2, .02) && s.held }],
  listen: [
    { who: 'BBC Radiophonic Workshop (Brian Hodgson)', song: 'the Dalek voices, Doctor Who', year: 1963, what: 'An actor\'s voice multiplied by a low tone, around 30 Hz, in a ring modulator. Try the ring modulator pedal with the mic in the Pedal School.' },
    { who: 'Pink Floyd', song: 'On the Run', year: 1973, what: 'White noise fed into the Synthi\'s ring modulator alongside the sequence.' }],
  analog: 'The classic analog ring modulator is four diodes in a ring between two transformers. That\'s where the name comes from.',
  quiz: [{ q: 'Ring-modulating 400 Hz with 100 Hz gives…', o: ['300 and 500 Hz', '400 and 100 Hz', '40000 Hz'], a: 0, why: 'Difference and sum.' }] },

{ id: 'fm', stage: 5, title: 'FM: bells, e-pianos and metal', sub: 'Ratio and index, the DX7 method',
  predict: { q: 'One sine wiggles another sine\'s pitch hundreds of times a second. Vibrato?', a: 'Too fast for vibrato. It sprouts whole families of new partials. Whole-number ratios sound harmonic (brassy, organ-like); odd ratios sound like bells and metal.' },
  body: [
    '<p>In <b>frequency modulation</b> a <b>modulator</b> oscillator moves a <b>carrier</b>\'s pitch at audio speed. Two numbers rule it:</p><ul><li><b>Ratio</b> (modulator ÷ carrier): whole numbers give harmonic tones; ratios like 1.41 or 3.5 give clangorous, bell-like tones.</li><li><b>Index</b> (how hard it modulates): 0 = pure sine; higher = more and brighter sidebands.</li></ul>',
    '<p>The FM envelope makes the index big at the strike and lets it fade. That bright-then-mellow decay is the soul of the FM electric piano.</p>'],
  lab: { mode: 'pads', patch: { wave: 'sine', cutoff: 18000, a: .002, d: 1.2, s: .15, r: .5, fmRatio: 1, fmIndex: 1.5, fmEnv: 3, fd: .4, keytrack: 0 }, controls: ['fmRatio', 'fmIndex', 'fmEnv', 'fdecay', 'decay'], views: ['spectrum', 'scope'], ms: 20, pads: 'major', base: 57 },
  why: 'FM produces sidebands at carrier ± k × modulator. With a whole-number ratio those land on the harmonic series; otherwise they scatter between harmonics, just as a struck metal bar\'s modes do.',
  tasks: [
    { t: 'Bell: ratio 3.5, index 2+, long decay', check: s => near(s.p.fmRatio, 3.5, .05) && s.p.fmIndex >= 2 && s.p.d > 1 && s.played },
    { t: 'Tine e-piano: ratio 1, index 0.5–1.5, FM envelope 3+', check: s => near(s.p.fmRatio, 1, .02) && s.p.fmIndex >= .5 && s.p.fmIndex <= 1.5 && s.p.fmEnv >= 3 && s.played }],
  listen: [
    { who: 'Yamaha DX7, factory preset E.PIANO 1', song: 'heard on Whitney Houston, Chicago and Luther Vandross records', year: 1983, what: 'By one musicologist\'s count it was on about 40% of US number-one singles in 1986.' },
    { who: 'a-ha', song: 'Take On Me', year: 1985, what: 'Used the DX7\'s BASS 1 preset; so did Kenny Loggins\' "Danger Zone".' }],
  analog: 'FM is hard to keep in tune with analog parts, which is why it took a digital synth (the DX7, licensed from John Chowning\'s research at Stanford) to make it famous. For the AD-01, a 555 clock modulating another 555 is wild noise-making FM.',
  quiz: [{ q: 'For bell-like FM, pick a ratio that is…', o: ['a whole number', 'not a whole number', 'zero'], a: 1, why: 'Inharmonic sidebands.' }] },

{ id: 'string', stage: 5, title: 'Physical modelling: a string in a loop', sub: 'Karplus–Strong and the birth of delay effects',
  predict: { q: 'Fill a tiny 2.3 ms delay line with noise and feed it back on itself, a little darker each pass. What do you hear?', a: 'A plucked string at about 440 Hz. The loop time sets the pitch; the darkening sets how the tone dies.' },
  body: [
    '<p><b>Physical modelling</b> imitates how an instrument physically works. The <b>Karplus–Strong</b> algorithm (1983) is the classic: a burst of noise circulates in a delay as long as one period, and a gentle low-pass in the loop makes highs fade first, just like a real string.</p>',
    '<p>This "delay line with feedback" is also the engine of echo, flanger and chorus. Short loops become pitches; long loops become echoes. That\'s the bridge to Stage 6 and the pedals.</p>'],
  lab: { mode: 'pluck', controls: ['bright'], views: ['scope', 'spectrum', 'history'], ms: 25, pads: 'minorpent', base: 52, seconds: 3 },
  why: 'A plucked string reflects waves back and forth along its length. The round-trip time is the period, and every reflection loses a little treble to friction.',
  tasks: [{ t: 'Pluck 6 notes and compare bright vs dark', check: s => s.played >= 6 && s.brightChanged }],
  listen: [{ who: 'Karplus–Strong synthesis', song: 'built into many synths\' "pluck" modes', year: 1983, what: 'Listen for a pluck that starts bright and mellows. The same loop idea runs inside physical-model guitars and harps.' }],
  analog: 'The PT2399 delay chip used in DIY echo pedals is a tiny digital delay line. Push its feedback hard and the echoes stack into pitched ringing: Karplus–Strong by accident.',
  quiz: [{ q: 'In Karplus–Strong the pitch is set by…', o: ['the loop length', 'the noise colour', 'the volume'], a: 0, why: 'Loop time = one period.' }] },

/* ---------------- stage 6 ---------------- */
{ id: 'distortion', stage: 6, title: 'Distortion is reshaping the wave', sub: 'Transfer curves and new harmonics',
  predict: { q: 'Clip the tops off a pure sine. Does it stay one pure frequency?', a: 'No. Flattened tops are corners, and corners need harmonics. Clipping creates new frequencies that weren\'t in the input.' },
  body: [
    '<p>A distortion box is a <b>transfer curve</b>: input level across, output level up. A straight diagonal changes nothing. Bend the ends over and loud parts get squashed (<b>soft clipping</b>, overdrive); chop them flat and you get <b>hard clipping</b> (fuzz).</p>',
    '<p>Symmetric curves (top and bottom squashed equally) add <b>odd</b> harmonics. Asymmetric ones add <b>even</b> harmonics too, which sound warmer and more "tube-like". Watch the dashed dry wave against the clipped one.</p>'],
  lab: { mode: 'pedal', source: 'tone', patch: { wave: 'sine', cutoff: 18000, a: .01, s: 1, r: .05 }, freq: 110, pedals: [['fuzz', { fuzz: .25, bias: 0, tone: 9000 }]], views: ['transfer', 'scope', 'spectrum'], ms: 20 },
  why: 'Any change to the shape of a repeating wave must be made of harmonics, so bending the curve is the same thing as adding harmonics.',
  tasks: [
    { t: 'Bias 0: odd harmonics only (3×, 5×…)', check: s => s.pedal(0).p.bias < .05 && s.pedal(0).p.fuzz > .2 },
    { t: 'Bias above 0.6: even harmonics appear (2×, 4×…)', check: s => s.pedal(0).p.bias > .6 }],
  listen: [{ who: 'The Rolling Stones', song: '(I Can\'t Get No) Satisfaction', year: 1965, what: 'Keith Richards recorded the riff through a Maestro FZ-1 Fuzz-Tone as a guide for a horn part; the fuzz stayed, and fuzz pedals sold out.' }],
  analog: 'Two diodes back to back to ground clip symmetrically (odd harmonics). Use one diode, or two of different types, for asymmetric clipping. That\'s a five-minute AD-01 mod for a dirtier kick.',
  quiz: [{ q: 'Symmetric clipping mainly adds…', o: ['odd harmonics', 'even harmonics', 'sub-bass'], a: 0, why: 'Symmetry cancels the evens.' }] },

{ id: 'delaydsp', stage: 6, title: 'Delay: echoes and combs', sub: 'Time, feedback and the comb filter',
  predict: { q: 'Mix a sound with a copy delayed by just 2 ms. Echo?', a: 'Too short to hear as an echo. Instead certain frequencies cancel and others double, carving notches: a comb filter.' },
  body: [
    '<p>A <b>delay</b> stores the sound and plays it back later. <b>Time</b> sets the gap; <b>feedback</b> sends the echo back in to make more echoes, each quieter; <b>level</b> sets how loud the echoes are.</p>',
    '<p>Under about 30 ms the copy fuses with the original and you hear tone colour instead of echoes: a <b>comb filter</b> with notches at evenly spaced frequencies. Sweep that short delay and you have a flanger. Lock long delays to the tempo (1/4, dotted 1/8) and the echoes become part of the rhythm.</p>'],
  lab: { mode: 'pedal', source: 'guitar', pedals: [['delay', { time: 360, feedback: .4, mix: .5 }]], views: ['echo', 'history', 'spectrum'], seconds: 4 },
  why: 'When a copy arrives exactly half a cycle late it cancels that frequency; a whole cycle late, it doubles it. Different frequencies hit different points, so cancellations repeat across the spectrum like the teeth of a comb.',
  tasks: [
    { t: 'Dotted-eighth echo (lock to tempo, 1/8.)', check: s => s.pedal(0).p.sync === 6 },
    { t: 'Shrink the time under 30 ms and hear echoes become tone', check: s => s.pedal(0).p.sync === 0 && s.pedal(0).p.time < 30 }],
  listen: [
    { who: 'U2 (The Edge)', song: 'Where the Streets Have No Name', year: 1987, what: 'A dotted-eighth delay makes each picked note answer itself, turning a simple arpeggio into a rolling pattern at 126 BPM.' },
    { who: 'Elvis Presley, produced by Sam Phillips', song: 'Blue Moon of Kentucky', year: 1954, what: 'Sun Studio\'s "slapback": one quick tape echo made with two Ampex 350 recorders.' }],
  analog: 'The PT2399 is the go-to DIY echo chip: it has its own converters and memory built in, and DIY designs reach roughly 600 ms. It\'s a good fit for the echo you planned on the AD-01.',
  quiz: [{ q: 'At 120 BPM a quarter note lasts…', o: ['0.5 s', '0.25 s', '2 s'], a: 0, why: '60 ÷ 120.' }] },

{ id: 'reverbdsp', stage: 6, title: 'Reverb: thousands of echoes', sub: 'Early reflections, tails and impulse responses',
  predict: { q: 'Clap once in a big stone room. Why doesn\'t it sound like distinct echoes?', a: 'Thousands of reflections arrive so close together that they blur into one smooth fading tail.' },
  body: [
    '<p><b>Reverb</b> is a space\'s fingerprint: first a few <b>early reflections</b> off near walls, then a dense <b>tail</b> that decays. <b>Decay</b> is how long the tail takes to die (−60 dB). <b>Pre-delay</b> is the gap before the space answers, which keeps the attack clear.</p>',
    '<p>Digital reverbs can use <b>convolution</b>: record how a space answers one click (its <b>impulse response</b>), then smear every sample of your sound by that answer. This pedal convolves with impulse responses it builds from noise; the picture shows the one in use.</p>'],
  lab: { mode: 'pedal', source: 'drums', pedals: [['reverb', { type: 2, decay: 2.5, mix: .4 }]], views: ['ir', 'history', 'spectrogram'], seconds: 4 },
  why: 'High frequencies are absorbed by air, curtains and people faster than lows, so big real spaces get darker as they decay. That\'s why "tone" on a reverb sounds natural turned down.',
  tasks: [
    { t: 'Try every space type', check: s => s.typesTried >= 6 },
    { t: 'Add 60+ ms pre-delay and hear the hit come first', check: s => s.pedal(0).p.predelay >= 60 }],
  listen: [
    { who: 'Dick Dale & His Del-Tones', song: 'Misirlou', year: 1962, what: 'The surf sound: a tube-driven, outboard Fender Reverb Unit with a spring tank, introduced in 1961 and developed with Dale.' },
    { who: 'Pauline Oliveros, Stuart Dempster & Panaiotis', song: 'Deep Listening', year: 1989, what: 'Recorded inside a disused water cistern in Washington State with a 45-second reverb. Try the "cistern" space.' }],
  analog: 'Real spring reverb tanks (the Accutronics/Belton type) are cheap. A small tank plus a driver op-amp is a satisfying AD-01 add-on and sounds more alive than most chips.',
  quiz: [{ q: 'Pre-delay mostly helps…', o: ['the attack stay clear', 'add bass', 'make echoes faster'], a: 0, why: 'The space answers after the hit.' }] },

{ id: 'dynamics', stage: 6, title: 'Dynamics: compressors and gates', sub: 'Automatic hands on the volume knob',
  predict: { q: 'A compressor turns loud moments down. Why would anyone want that?', a: 'To even out a performance so quiet notes read and loud ones don\'t jump out, and (with makeup gain) to make everything feel bigger and denser.' },
  body: [
    '<p>A <b>compressor</b> watches the level. Above the <b>threshold</b> it turns the sound down by the <b>ratio</b> (4:1 means 4 dB over becomes 1 dB over). <b>Attack</b> is how fast it grabs; <b>release</b> how fast it lets go. <b>Makeup</b> gain brings the whole thing back up.</p>',
    '<p>A <b>gate</b> is the reverse: below the threshold it shuts the sound off. Gates silence hiss, and they chop reverb tails, which is the 1980s gated-drum sound in the Pedal School\'s advanced chains.</p>'],
  lab: { mode: 'pedal', source: 'drums', pedals: [['comp', { threshold: -30, ratio: 8, attack: .005, release: .15, makeup: 10 }]], views: ['comp', 'history', 'scope'], ms: 60, seconds: 3 },
  why: 'A slow attack lets the first few milliseconds through before it clamps down. That exaggerates the hit\'s "snap", which is why drummers and bassists love compressors.',
  tasks: [
    { t: 'See 6+ dB of gain reduction on the meter', check: s => s.maxGR >= 6 },
    { t: 'Attack 30 ms or slower: hear the snap come back', check: s => s.pedal(0).p.attack >= .03 }],
  listen: [{ who: 'Peter Gabriel (engineer Hugh Padgham, drums Phil Collins)', song: 'Intruder', year: 1980, what: 'Gated reverb was found by accident: the SSL console\'s talkback-mic compressor, heavy on the room sound, then gated.' }],
  analog: 'Many classic compressors control gain with light: a lamp or LED shining on a light-dependent resistor (an "opto" compressor). Easy to build and naturally smooth.',
  quiz: [{ q: 'At 4:1, a signal 8 dB over the threshold comes out…', o: ['2 dB over', '4 dB over', '8 dB over'], a: 0, why: '8 ÷ 4.' }] },

/* ---------------- stage 7 ---------------- */
{ id: 'five', stage: 7, title: 'The five questions', sub: 'How to imagine a sound and build it',
  predict: { q: 'You hear a sound in your head. What\'s the first thing to decide?', a: 'Where it lives: its register (sub, bass, mid, lead). Then answer the five questions below, one at a time.' },
  body: [
    '<p>Every synth sound answers five questions. Ask them of any sound you imagine or hear on a record:</p><ol><li><b>Source</b>: pure, hollow, buzzy, breathy, metallic? → waveform, noise, FM, ring.</li><li><b>Colour</b>: dark or bright, vowel-y or thin? → filter type, cutoff, resonance.</li><li><b>Shape</b>: pluck, punch, swell, steady? → amp envelope.</li><li><b>Motion</b>: still, wavering, wobbling, evolving? → LFO, filter envelope, glide.</li><li><b>Space</b>: dry, room, hall, echo? → effects.</li></ol>',
    '<p>The <b>Sound Translator</b> in the Workshop tab walks through these as taps, builds the patch live, and tells you <i>why</i> each choice works. Then you can hum into it to find the note you hear in your head.</p>'],
  lab: { mode: 'link', to: 'tool/translator', label: 'Open the Sound Translator' },
  why: 'Breaking a sound into independent questions makes it solvable. Professionals don\'t guess knobs; they diagnose one property at a time.',
  tasks: [{ t: 'Build and play one sound in the Translator', check: s => s.flags.translatorUsed }],
  listen: [],
  analog: 'The same questions decide what the AD-01 needs: a source (oscillator or noise), colour (the resonant filter), shape (envelope), motion (clock and LFO) and space (echo).',
  quiz: [{ q: '"It swells in slowly" is a question of…', o: ['source', 'shape', 'space'], a: 1, why: 'Attack is part of the envelope shape.' }] },

{ id: 'reverse', stage: 7, title: 'Reverse-engineering a sound', sub: 'The pro method, by ear',
  predict: { q: 'Matching a sound from a record: start with the filter or the waveform?', a: 'The waveform (source) first, with the filter wide open. Get the raw character right, then darken, then shape, then move, then place it.' },
  body: [
    '<p>The workflow taught in sound-design courses (and the heart of Syntorial\'s method) is: listen → identify one property → set it → A/B → next property.</p><ol><li>Loop a short phrase of the target.</li><li>Is it pitched? Find the note (hum it into the Translator).</li><li>Answer the five questions in order, changing one control at a time.</li><li>Compare often. If you can\'t hear a difference, put the control back.</li></ol>',
    '<p>The <b>Patch Match</b> game trains exactly this: it plays a hidden sound and you rebuild it.</p>'],
  lab: { mode: 'link', to: 'game/match', label: 'Play Patch Match' },
  why: 'Changing two things at once hides which one mattered. Single-variable changes are how both scientists and engineers find causes.',
  tasks: [{ t: 'Score 70+ in Patch Match', check: s => (s.best.match || 0) >= 70 }],
  listen: [],
  analog: 'Do the same with a hardware circuit: change one part value at a time and listen. You\'ll learn more than from swapping three at once.',
  quiz: [{ q: 'When matching a sound, change…', o: ['one control at a time', 'everything at once', 'only the reverb'], a: 0, why: 'One variable at a time.' }] },

{ id: 'sing', stage: 7, title: 'Sing it, see it', sub: 'Your voice on the scope, and the note in your head',
  predict: { q: 'Is your singing voice a pure sine?', a: 'Not even close. It has a strong fundamental plus many harmonics, shaped by your mouth into vowels called formants. That\'s why "ee" and "oo" on the same note look different.' },
  body: [
    '<p>Turn on the microphone and hum or sing a steady note. You\'ll see your waveform and spectrum, and the app will name the note and frequency. That\'s the bridge from imagining to playing: hum the bass line you hear in your head, read the notes, and play them on the pads.</p>',
    '<p>Try "oo" then "ee" on one pitch. The fundamental stays put while bumps in the spectrum (the <b>formants</b>) move. Your mouth is a band-pass filter, like the resonance lesson.</p>'],
  lab: { mode: 'link', to: 'tool/translator/mic', label: 'Open the microphone tuner' },
  why: 'Vowels are filters. The tongue and lips shape resonances that boost certain harmonic regions, and a synth\'s resonant band-pass can imitate that.',
  tasks: [{ t: 'Detect your own note with the microphone', check: s => s.flags.micNote }],
  listen: [],
  analog: 'A talk box sends the synth into a tube in your mouth, so your mouth becomes the filter. A resonant filter on the AD-01 is a simpler cousin.',
  quiz: [{ q: 'Formants are…', o: ['resonances that shape vowels', 'a kind of drum', 'very low notes'], a: 0, why: 'Mouth and throat resonances.' }] }
];

/* ============ the Pedal School ============ */
// tier 1 = one pedal (what, use, how, WHY) · tier 2 = pairs · tier 3 = three or more
A.PEDAL_LESSONS = [
{ id: 'p-drive', tier: 1, pedals: [['drive']], source: 'chords', title: 'Overdrive',
  what: 'Turns up the signal into a soft clipping stage, so loud parts round off while quiet parts stay clean.',
  use: 'Blues and rock crunch; pushing a tube amp; warming up a synth bass so it reads on small speakers.',
  how: 'A gain stage feeds a gentle (tanh-shaped) clipper, then a tone control (low-pass) and a level.',
  why: 'Rounded clipping adds mostly low-order harmonics, which the ear hears as warmth and thickness. Because the curve bends gradually, playing harder sounds dirtier, so the pedal responds to touch.',
  tryit: ['Drive at 0.2, play softly then hard, and hear the dirt follow your attack.', 'Turn Tone down to 1.5 kHz: the fizz goes, the body stays.'],
  listen: [{ who: 'Stevie Ray Vaughan', song: 'Texas Flood', year: 1983, what: 'Vaughan drove a loud amp with an Ibanez Tube Screamer (accounts differ on TS808 vs TS9): mid-heavy, touch-sensitive overdrive.' }] },
{ id: 'p-fuzz', tier: 1, pedals: [['fuzz']], source: 'guitar', title: 'Fuzz',
  what: 'Amplifies so hard the wave is chopped nearly square.',
  use: '1960s garage and psych riffs, doom and stoner walls, octave-fuzz leads, and synth-like bass.',
  how: 'A huge gain stage into a hard clipper, a DC blocker and a tone filter. Bias tilts the clipping lopsided.',
  why: 'Chopping a wave square adds many strong odd harmonics, so it sounds buzzy and horn-like. Asymmetry (bias) adds even harmonics, which gives the spitty, sputtering germanium character.',
  tryit: ['Watch the transfer curve go from a slope to a cliff as you raise Fuzz.', 'Bias 0.8: the spectrum gains even harmonics (2×, 4×).'],
  listen: [{ who: 'The Rolling Stones', song: '(I Can\'t Get No) Satisfaction', year: 1965, what: 'The Maestro FZ-1 Fuzz-Tone, meant to sketch a horn line, became the hook.' }] },
{ id: 'p-octave', tier: 1, pedals: [['octave']], source: 'guitar', title: 'Octave fuzz',
  what: 'Adds a ringing copy one octave above what you play.',
  use: 'Searing lead lines and synth-like stabs. It works best on single notes high on the neck.',
  how: 'Full-wave rectification: the bottom half of every cycle is flipped up, so two bumps happen where there was one.',
  why: 'Two bumps per cycle means double the repetition rate, an octave up. Chords produce messy sum-and-difference tones, which is why players use it for single notes.',
  tryit: ['Blend at 1.0 with the scope: count twice as many bumps.', 'Play a chord and hear the clang.'],
  listen: [{ who: 'The Jimi Hendrix Experience', song: 'Purple Haze', year: 1967, what: 'The solo is the first recorded use of Roger Mayer\'s Octavia.' }] },
{ id: 'p-crush', tier: 1, pedals: [['crush']], source: 'drums', title: 'Bitcrusher',
  what: 'Rounds every sample to a few allowed levels, so the wave becomes a staircase.',
  use: 'Lo-fi grit, video-game textures, making drums sound like old samplers.',
  how: 'A stepped transfer curve: with 4 bits only 16 levels exist.',
  why: 'Staircase steps are corners, and corners mean added harmonics plus a hissy "quantisation noise" that follows the signal. Fewer bits mean bigger steps and more grit.',
  tryit: ['Drop to 2 bits: drums become crunchy blips.', 'Watch the transfer curve become stairs.'],
  listen: [{ who: 'E-mu SP-1200 sampler (12-bit)', song: 'early-1990s boom-bap hip-hop', year: 1987, what: 'Its 12-bit grit became a sound producers chase on purpose.' }] },
{ id: 'p-comp', tier: 1, pedals: [['comp']], source: 'bass', title: 'Compressor',
  what: 'Turns loud notes down and (with makeup) quiet notes up, evening out the level.',
  use: 'Bass, funk guitar, country chicken-picking, sustaining clean leads.',
  how: 'A level detector drives a volume control: above the threshold, gain drops by the ratio.',
  why: 'Squeezing the loud peaks lets you raise the whole level, so notes sound denser and sustain longer. A slow attack lets the first click through before clamping, which adds snap.',
  tryit: ['Threshold −40, ratio 10: everything flattens, and the meter shows how much.', 'Attack 0.05 s: the pick click returns.'],
  listen: [{ who: 'Peter Gabriel', song: 'Intruder', year: 1980, what: 'Extreme compression on the drum-room microphone (then a gate) created gated reverb.' }] },
{ id: 'p-gate', tier: 1, pedals: [['gate']], source: 'guitar', title: 'Noise gate',
  what: 'Mutes the signal whenever it drops below the threshold.',
  use: 'Killing hum between riffs on high-gain rigs, tight stop-start metal riffs, chopping reverb tails.',
  how: 'An envelope follower compares the level with the threshold and opens or closes a volume control. Release sets how fast it shuts.',
  why: 'Noise is quieter than playing, so a threshold between the two keeps the playing and drops the noise. Set it high and it chops note tails too, which can be a rhythmic effect.',
  tryit: ['Raise the threshold until note tails get cut short (red line on the loudness view).', 'Release 0.4 s: the cut becomes a fade.'],
  listen: [{ who: 'Phil Collins (engineer Hugh Padgham)', song: 'In the Air Tonight', year: 1981, what: 'The famous drum fill is gated reverb: a huge room sound slammed shut after each hit.' }] },
{ id: 'p-eq', tier: 1, pedals: [['eq']], source: 'chords', title: 'EQ',
  what: 'Turns frequency bands up or down: the treble, middle and bass knobs, made precise.',
  use: 'Making a part fit a mix, boosting mids so a solo cuts, cutting mud.',
  how: 'Low shelf, sweepable mid peak and high shelf filters in a row.',
  why: 'Ears pick out the 1–3 kHz range most easily, so a mid boost makes a part leap forward without getting much louder overall.',
  tryit: ['Boost mid +8 dB and sweep it from 300 Hz to 3 kHz: hear the "honk" travel.', 'Cut low −10 dB: the part thins and makes room for bass.'],
  listen: [{ who: 'Brian May (Queen)', song: 'Keep Yourself Alive', year: 1973, what: 'On Queen\'s first album May pushed a Vox AC30 with a Dallas Rangemaster treble booster, a boost that is really an EQ.' }] },
{ id: 'p-wah', tier: 1, pedals: [['wah']], source: 'guitar', title: 'Wah',
  what: 'A resonant band-pass filter you sweep with your foot (here: your thumb, an LFO, or your playing).',
  use: 'Funk scratch rhythms, crying solos, talking basslines.',
  how: 'A high-Q band-pass whose centre moves from about 350 Hz (heel) to 2.5 kHz (toe).',
  why: 'Sweeping a narrow peak across the harmonics imitates a mouth opening from "oo" to "ah". The ear hears vowels, so the pedal seems to talk.',
  tryit: ['Mode "your thumb": slide the position while the riff plays.', 'Mode "an LFO": instant auto-wah at 1–2 Hz.'],
  listen: [{ who: 'The Jimi Hendrix Experience', song: 'Voodoo Child (Slight Return)', year: 1968, what: 'The opening is a textbook rhythmic wah.' }, { who: 'Isaac Hayes', song: 'Theme from Shaft', year: 1971, what: 'Skip Pitts\' wah-guitar sixteenths define the groove.' }] },
{ id: 'p-env', tier: 1, pedals: [['env']], source: 'bass', title: 'Envelope filter (auto-wah)',
  what: 'A wah that sweeps by itself depending on how hard you play.',
  use: 'Funk bass and clavinet, the "space bass", squelchy synth-like guitar.',
  how: 'An envelope follower turns your playing level into a control voltage that moves a resonant low-pass filter.',
  why: 'Each note starts loud and fades, so the filter jumps open and closes: a filter envelope (Stage 3) triggered by your fingers instead of a keyboard.',
  tryit: ['Sensitivity 0.8, Q 10: every note barks.', 'Sweep "down" for a reverse, swallowing effect.'],
  listen: [{ who: 'Stevie Wonder', song: 'Higher Ground', year: 1973, what: 'Clavinet through a Mu-Tron III. Bootsy Collins used one for his "space bass".' }] },
{ id: 'p-chorus', tier: 1, pedals: [['chorus']], source: 'chords', title: 'Chorus',
  what: 'Mixes in copies delayed by about 15–25 ms whose delay slowly wobbles, so it sounds like several players.',
  use: 'Shimmering clean guitar, wide synth pads, fretless-style bass.',
  how: 'Two modulated delay lines panned left and right, blended with the dry sound.',
  why: 'A changing delay time shifts pitch slightly (Doppler). Slightly detuned copies beat against the dry signal: the unison-detune trick, made from one player.',
  tryit: ['Depth 1, rate 0.3 Hz: a slow seasick shimmer.', 'Rate 4 Hz: it turns into vibrato-ish warble.'],
  listen: [{ who: 'Nirvana', song: 'Come As You Are', year: 1991, what: 'Kurt Cobain\'s watery intro tone is an Electro-Harmonix Small Clone chorus.' }] },
{ id: 'p-flanger', tier: 1, pedals: [['flanger']], source: 'chords', title: 'Flanger',
  what: 'A very short delay (a few ms) swept slowly and fed back: the jet-plane whoosh.',
  use: 'Psychedelic sweeps, metallic drum fills, 80s guitar.',
  how: 'One modulated delay line, mixed 50/50 with dry, with feedback (regeneration).',
  why: 'A short delay mixed with the dry signal makes a comb filter (Stage 6). Sweeping the delay slides the comb\'s notches up and down the spectrum; feedback sharpens them into ringing pitches.',
  tryit: ['Feedback 0.85 and watch the comb picture: sharp ringing notches.', 'Negative feedback sounds hollower: the notches move to new places.'],
  listen: [{ who: 'Small Faces', song: 'Itchycoo Park', year: 1967, what: 'One of the first pop singles with flanging, done with tape at Olympic Studios (credited to engineer George Chkiantz).' }] },
{ id: 'p-phaser', tier: 1, pedals: [['phaser']], source: 'chords', title: 'Phaser',
  what: 'A sweeping, swooshing filter that sounds smoother and less metallic than a flanger.',
  use: '70s funk and rock rhythm, electric piano, spacey leads.',
  how: 'A chain of all-pass filters (they shift phase, not level) mixed with the dry signal, swept by an LFO.',
  why: 'Where the shifted copy is half a cycle out, it cancels the dry sound, carving a few notches. Unlike a flanger\'s evenly spaced teeth, these notches are unevenly spaced, so it sounds vocal instead of metallic.',
  tryit: ['Watch the notch picture: just a few dips, moving together.', 'Feedback 0.7 makes the swoosh resonant and whistly.'],
  listen: [{ who: 'Van Halen', song: 'Eruption', year: 1978, what: 'Eddie Van Halen\'s MXR Phase 90 gives the early albums their swirl; also on "Atomic Punk".' }] },
{ id: 'p-vibrato', tier: 1, pedals: [['vibrato']], source: 'guitar', title: 'Vibrato / vibe',
  what: 'Wobbles the pitch itself, with no dry signal mixed in.',
  use: 'Warbly psych leads, seasick textures, imitating a whammy bar.',
  how: 'A short delay line whose delay time is swept by an LFO, output 100% wet.',
  why: 'A delay that keeps getting longer plays the sound back slightly slower (lower pitch); one getting shorter plays it faster (higher). Sweep it and the pitch sways.',
  tryit: ['Blend 1: pure vibrato. Blend 0.5: it becomes chorus.', 'Rate 7 Hz, depth 0.3: a nervous warble.'],
  listen: [{ who: 'Jimi Hendrix (Band of Gypsys)', song: 'Machine Gun', year: 1970, what: 'The opening riff leans on a Uni-Vibe, a throbbing vibrato/phase box.' }] },
{ id: 'p-trem', tier: 1, pedals: [['tremolo']], source: 'guitar', title: 'Tremolo',
  what: 'Pulses the volume up and down, from gentle swell to hard chop.',
  use: 'Surf and rockabilly, ambient pulses, rhythmic chop locked to tempo.',
  how: 'An LFO drives a volume control (a VCA). Shape: smooth sine, triangle or hard square.',
  why: 'It\'s an LFO on loudness (Stage 4). Locked to the tempo, it turns a held chord into a rhythm part.',
  tryit: ['Lock to 1/8 at the lesson tempo: the pulse sits in the groove.', 'Square shape: hard on/off "helicopter" chop.'],
  listen: [{ who: 'The Smiths', song: 'How Soon Is Now?', year: 1984, what: 'The rhythm part was fed to four Fender Twin Reverbs with their tremolo running, as Johnny Marr and producer John Porter told it.' }] },
{ id: 'p-pan', tier: 1, pedals: [['autopan']], source: 'chords', title: 'Auto-pan',
  what: 'Moves the sound left and right. Wear headphones.',
  use: 'Ambient motion, widening pads, psychedelic headphone trips.',
  how: 'An LFO drives a stereo panner.',
  why: 'Your brain locates sound by level and timing differences between your ears. Change them slowly and the sound seems to travel.',
  tryit: ['Headphones on, rate 0.2 Hz: slow orbit.', 'Rate 6 Hz: it becomes a rapid stereo shimmer.'],
  listen: [] },
{ id: 'p-ring', tier: 1, pedals: [['ring']], source: 'mic', title: 'Ring modulator',
  what: 'Multiplies your sound by a tone: robots, bells and sci-fi.',
  use: 'Robot voices, clangorous textures, inharmonic noise solos.',
  how: 'The carrier oscillator wiggles a volume control between −1 and +1, which is multiplication.',
  why: 'Multiplying gives sum and difference frequencies (Stage 5), which don\'t fit the harmonic series, so it sounds metallic. At around 30 Hz on a voice it\'s a Dalek.',
  tryit: ['Headphones on, mic source, carrier 30 Hz: say "exterminate".', 'Carrier 700 Hz on the guitar riff: clangorous bells.'],
  listen: [{ who: 'BBC Radiophonic Workshop', song: 'Dalek voices (Doctor Who)', year: 1963, what: 'Ring modulation at a low frequency (around 30 Hz) on an actor\'s voice.' }] },
{ id: 'p-delay', tier: 1, pedals: [['delay']], source: 'guitar', title: 'Delay',
  what: 'Plays back what you played, later, as repeating echoes.',
  use: 'Slapback rockabilly, rhythmic dotted-eighth patterns, ambient washes, dub.',
  how: 'A delay line with feedback and a tone filter in the loop. "Worn tape" adds wobble and darkening, like a tape echo.',
  why: 'Feedback is a loop: each echo re-enters and comes out quieter. A low-pass in the loop darkens each repeat, the way a real tape echo loses highs.',
  tryit: ['Free time 90 ms, feedback 0: slapback.', 'Feedback 0.85, worn tape: near-runaway dub echoes.'],
  listen: [{ who: 'U2 (The Edge)', song: 'Where the Streets Have No Name', year: 1987, what: 'Dotted-eighth delay doubling every note.' }, { who: 'Elvis Presley (Sun Studio)', song: 'Blue Moon of Kentucky', year: 1954, what: 'Sam Phillips\' slapback tape echo.' }] },
{ id: 'p-reverb', tier: 1, pedals: [['reverb']], source: 'guitar', title: 'Reverb',
  what: 'Puts the sound in a space: spring tank, room, hall, plate, even a giant cistern or backwards.',
  use: 'Surf drip, ambience, shoegaze reverse swells, drone.',
  how: 'Convolution with an impulse response, plus pre-delay, tone and blend.',
  why: 'Thousands of fading reflections blur into a tail. A spring disperses: highs and lows travel at different speeds, so each return is a falling "boing", which is why spring reverb drips.',
  tryit: ['Spring, decay 3 s, blend 0.5: surf drip.', 'Reverse: the reverb swells into each note instead of trailing it.'],
  listen: [{ who: 'Dick Dale & His Del-Tones', song: 'Misirlou', year: 1962, what: 'The Fender Reverb Unit\'s spring tank.' }] },

/* ---- tier 2: pairs ---- */
{ id: 'p2-fuzzwah', tier: 2, pedals: [['wah', { mode: 1, rate: 1.2 }], ['fuzz']], source: 'guitar', title: 'Wah ↔ Fuzz: who goes first?',
  question: 'Swap the order. Which way sounds like the wah is "inside" the fuzz, and which sounds like a filter on top?',
  why: '<b>Wah → fuzz</b>: the wah picks a harmonic band, then the fuzz clips it, so the sweep turns into a dramatic, vocal change of distortion character. <b>Fuzz → wah</b>: the fuzz makes a full buzzy wave first, then the wah filters it, so the sweep is clearer and more filter-like. Most players put wah first.',
  listen: [{ who: 'The Jimi Hendrix Experience', song: 'Voodoo Child (Slight Return)', year: 1968, what: 'Wah and fuzz together.' }] },
{ id: 'p2-compdrive', tier: 2, pedals: [['comp', { threshold: -34, ratio: 8, makeup: 12 }], ['drive', { drive: .55 }]], source: 'guitar', title: 'Compressor → Overdrive',
  question: 'Does compressing before the drive make soft notes dirtier or cleaner?',
  why: 'Compression first evens the level going into the clipper, so every note distorts about the same: more sustain, less dynamic. Drive first, then compressor, keeps your touch on the dirt but evens the final volume.',
  listen: [] },
{ id: 'p2-drivedelay', tier: 2, pedals: [['drive', { drive: .8 }], ['delay', { feedback: .45 }]], source: 'guitar', title: 'Drive ↔ Delay',
  question: 'Swap them. Which order gives clean echoes of a dirty note, and which gives a muddy mess?',
  why: '<b>Drive → delay</b>: the echoes are copies of the distorted note, separate and clear. <b>Delay → drive</b>: the echoes overlap with new notes and get clipped together, which creates intermodulation (sum and difference tones) and mud. That\'s why delay usually lives after the dirt.',
  listen: [] },
{ id: 'p2-tremverb', tier: 2, pedals: [['tremolo', { shape: 2, depth: 1, rate: 4 }], ['reverb', { type: 2, decay: 2.5, mix: .55 }]], source: 'chords', title: 'Tremolo ↔ Reverb: chop the room',
  question: 'Listen after the last chord. Does the reverb tail ring smoothly, or pulse?',
  why: '<b>Tremolo → reverb</b>: the chopped signal goes into the room, so the tail smears smoothly. <b>Reverb → tremolo</b>: the tremolo chops the reverb tail itself, so the space pulses in time.',
  listen: [] },
{ id: 'p2-chorusdelay', tier: 2, pedals: [['chorus', { depth: .6, mix: .5 }], ['delay', { sync: 6, feedback: .35, mix: .35 }]], source: 'chords', title: 'Chorus + delay: the 80s clean sound',
  question: 'Is the shimmer on the echoes too, or just the dry chord?',
  why: 'Chorus first means every echo shimmers: wide and glossy. Swap them and the echoes start clean, with chorus smeared across them all at once. Both are valid; listen for where the movement lives.',
  listen: [] },
{ id: 'p2-octfuzz', tier: 2, pedals: [['fuzz', { fuzz: .6 }], ['octave', { blend: .7 }]], source: 'guitar', title: 'Fuzz ↔ Octave',
  question: 'Which order makes the octave clearer?',
  why: 'An octave-up rectifier tracks best on a simple wave with a strong fundamental. Feed it a buzzy fuzz first and the octave gets lost in harmonics. Put the octave first and the fuzz thickens a clear doubled note.',
  listen: [{ who: 'The Jimi Hendrix Experience', song: 'Purple Haze', year: 1967, what: 'Octavia and fuzz in the solo.' }] },
{ id: 'p2-phasedrive', tier: 2, pedals: [['phaser', { rate: .5, feedback: .5 }], ['drive', { drive: .7 }]], source: 'guitar', title: 'Phaser ↔ Drive',
  question: 'Is the swirl subtle or dramatic in each order?',
  why: '<b>Phaser → drive</b>: the drive squashes the level dips, so the sweep turns into a tone change, subtle and throaty, the Van Halen way. <b>Drive → phaser</b>: notches cut into a dense distorted signal, so the swoosh is deep and obvious.',
  listen: [{ who: 'Van Halen', song: 'Atomic Punk', year: 1978, what: 'Phase 90 into a cranked amp.' }] },
{ id: 'p2-eqdrive', tier: 2, pedals: [['eq', { mid: 9, freq: 800 }], ['drive', { drive: .7 }]], source: 'guitar', title: 'EQ before vs after the drive',
  question: 'Same EQ boost. Before the drive, or after?',
  why: '<b>EQ → drive</b> changes <i>what gets distorted</i>: boosted mids clip first, so the character of the dirt changes. <b>Drive → EQ</b> changes the <i>result</i>, like a tone control on the final sound. Treble boosters exploit the first.',
  listen: [] },
{ id: 'p2-ringdelay', tier: 2, pedals: [['ring', { freq: 420 }], ['delay', { feedback: .6, tape: 1 }]], source: 'guitar', title: 'Ring mod + tape echo: sci-fi',
  question: 'What happens to the clangor as it echoes and darkens?',
  why: 'The ring mod\'s inharmonic tones repeat through the worn-tape loop, losing highs and wobbling each time. The metal slowly melts into murk.',
  listen: [] },
{ id: 'p2-crushfilter', tier: 2, pedals: [['crush', { bits: 3 }], ['wah', { mode: 1, rate: .5, q: 9 }]], source: 'drums', title: 'Bitcrusher → filter: lo-fi sweep',
  question: 'Does the sweep make the crushing more or less obvious?',
  why: 'Crushing adds a lot of high-frequency hash; a resonant filter swept over it picks that hash out band by band, so the grit seems to move.',
  listen: [] },

/* ---- tier 3: chains of three or more ---- */
{ id: 'p3-board', tier: 3, pedals: [['comp'], ['wah', { mode: 2 }], ['drive'], ['chorus', { mix: .35 }], ['delay', { sync: 2, mix: .3 }], ['reverb', { type: 1, mix: .25 }]], source: 'guitar', title: 'The classic board order',
  question: 'Move any pedal and listen. Which moves break it worst?',
  why: 'The usual order is <b>dynamics → filters → gain → modulation → time</b>. Compressor first evens what everything else sees. Wah before dirt for a vocal sweep. Modulation after dirt so the movement isn\'t mangled. Delay and reverb last so echoes and space are of the finished tone. It\'s a starting point, not a law; breaking it on purpose is how new sounds happen.',
  listen: [] },
{ id: 'p3-edge', tier: 3, pedals: [['comp', { threshold: -26, ratio: 4 }], ['drive', { drive: .3 }], ['delay', { sync: 6, feedback: .3, mix: .5 }], ['reverb', { type: 2, mix: .25 }]], source: 'guitar', bpm: 126, title: 'Dotted-eighth cathedral',
  question: 'Play steady eighth notes. Where do the echoes land?',
  why: 'A dotted-eighth echo lands between your eighth notes, so straight playing becomes a sixteenth-note pattern. Compression keeps each note even so the echoes line up; reverb last glues it into one space.',
  listen: [{ who: 'U2 (The Edge)', song: 'Where the Streets Have No Name', year: 1987, what: 'Dotted-eighth delay at 126 BPM.' }] },
{ id: 'p3-dub', tier: 3, pedals: [['eq', { low: -12, freq: 1200, mid: 4 }], ['delay', { sync: 3, feedback: .7, tape: 1, mix: .6 }], ['reverb', { type: 0, decay: 3, mix: .45 }]], source: 'drums', title: 'Dub station',
  question: 'Push the delay feedback to 0.9 for a bar, then pull it back. What happens to the echoes?',
  why: 'Dub engineers played the desk live: thin a part with the high-pass, throw it into a tape echo with heavy feedback, and splash the spring reverb. Tape darkening keeps runaway feedback musical instead of shrill.',
  listen: [{ who: 'King Tubby', song: 'his 1970s dub versions', year: 1975, what: 'High-pass sweeps, delay with feedback and spring reverb, mixed live.' }, { who: 'Lee "Scratch" Perry (Black Ark studio)', song: 'Black Ark productions', year: 1976, what: 'A Grampian spring reverb, an Echoplex and later a Roland Space Echo, plus a Mu-Tron phaser.' }] },
{ id: 'p3-gated', tier: 3, pedals: [['comp', { threshold: -40, ratio: 12, makeup: 14 }], ['reverb', { type: 1, decay: 2.2, mix: .7 }], ['gate', { threshold: -20, release: .03, key: 1 }]], source: 'drums', title: 'Gated reverb (the 80s drum)',
  question: 'Set the gate to listen to the dry source. Does the room stop dead after each hit?',
  why: 'The compressor makes the room huge, the reverb adds more size, and the gate slams it shut once the dry hit fades. You get a giant, explosive drum with no wash afterwards, so the groove stays tight.',
  listen: [{ who: 'Phil Collins', song: 'In the Air Tonight', year: 1981, what: 'Engineered by Hugh Padgham at Townhouse Studios.' }, { who: 'Peter Gabriel', song: 'Intruder', year: 1980, what: 'Where the effect was first found.' }] },
{ id: 'p3-shoegaze', tier: 3, pedals: [['reverb', { type: 5, decay: 2.2, mix: 1 }], ['fuzz', { fuzz: .5, tone: 2200 }], ['vibrato', { rate: 3, depth: .35, mix: .7 }]], source: 'chords', title: 'Glide wall (reverse reverb into dirt)',
  question: 'With the reverb 100% wet and first in line, what does the fuzz do to the swells?',
  why: 'Reverse reverb swells into each chord, and distorting the swell (rather than the dry chord) turns it into a blurred, gauzy wall. A little vibrato imitates bending the whole thing with the tremolo arm.',
  listen: [{ who: 'My Bloody Valentine (Kevin Shields)', song: 'Only Shallow', year: 1991, what: 'Shields used a Yamaha SPX90\'s reverse reverb, often fully wet and before a loud amp, with his "glide guitar" tremolo-arm technique.' }] },
{ id: 'p3-acid', tier: 3, pedals: [['env', { freq: 300, q: 12, sens: .8 }], ['drive', { drive: .75 }], ['delay', { sync: 6, feedback: .45, mix: .35 }]], source: 'bass', title: 'Acid squelch',
  question: 'Why does the squelch get nastier with drive after the filter?',
  why: 'The resonant peak is the loudest part of the filtered sound, so it hits the clipper hardest and gets the most added harmonics: the squelch screams. Echo in time keeps it hypnotic.',
  listen: [{ who: 'Phuture', song: 'Acid Tracks', year: 1987, what: 'The TB-303\'s resonant squelch; distortion after it became a staple of later acid.' }] },
{ id: 'p3-ambient', tier: 3, pedals: [['chorus', { rate: .2, depth: .7, mix: .5 }], ['delay', { time: 900, feedback: .75, tone: 2500, mix: .6, tape: 1 }], ['reverb', { type: 2, decay: 7, mix: .55 }]], source: 'chords', title: 'Ambient wash',
  question: 'Play one chord and wait. How long until it disappears?',
  why: 'Long feedback echoes multiply the chord; the darkening tape loop keeps it soft; a long hall smears the echoes into a single slowly-dying cloud.',
  listen: [{ who: 'Brian Eno', song: 'Discreet Music', year: 1975, what: 'An EMS Synthi with memory, a graphic EQ, an Echoplex and two Revox tape machines in a feedback loop.' }] },
{ id: 'p3-drone', tier: 3, pedals: [['fuzz', { fuzz: .9, tone: 1800 }], ['eq', { low: 10, mid: -6, freq: 700 }], ['reverb', { type: 4, decay: 9, mix: .5 }]], source: 'pad', title: 'Drone cavern',
  question: 'Hold the drone. Where does the rumble come from?',
  why: 'Heavy fuzz on low notes creates dense sum-and-difference tones; a bass shelf boost makes them physical; a cavernous reverb turns the result into a room-shaking cloud.',
  listen: [{ who: 'Éliane Radigue', song: 'Trilogie de la Mort', year: 1993, what: 'Not fuzz at all: slowly evolving drones from an ARP 2500 modular. Compare how motion keeps a drone alive.' }] }
];

/* ============ glossary (flashcards use these) ============ */
A.GLOSSARY = [
  ['Hertz (Hz)', 'Cycles per second; how often a wave repeats.'], ['Period', 'The time one cycle takes; 1 ÷ frequency.'],
  ['Amplitude', 'How far a wave swings; heard as loudness.'], ['Decibel (dB)', 'A ratio scale for level; +6 dB ≈ double amplitude.'],
  ['Octave', 'A doubling of frequency.'], ['Semitone', 'One-twelfth of an octave; ×1.0595.'], ['Cent', 'One-hundredth of a semitone.'],
  ['Fundamental', 'The lowest frequency in a pitched sound; sets the pitch.'], ['Harmonic', 'A partial at a whole-number multiple of the fundamental.'],
  ['Timbre', 'Tone colour; mostly the mix of harmonics and how it changes.'], ['Spectrum', 'A picture of how much energy sits at each frequency.'],
  ['Oscilloscope', 'A picture of the signal\'s level against time.'], ['Fourier analysis', 'Splitting any wave into a sum of sines.'],
  ['Beats', 'Pulsing loudness when two close frequencies interfere; rate = their difference.'], ['Missing fundamental', 'Hearing a low pitch from its harmonics alone.'],
  ['Sawtooth', 'A wave with every harmonic at 1/n; bright and buzzy.'], ['Square', 'A pulse at 50% duty; odd harmonics only.'], ['Triangle', 'Odd harmonics falling as 1/n²; soft.'],
  ['Pulse width', 'The fraction of each cycle a pulse is high (duty cycle).'], ['White noise', 'Random signal with equal energy per Hz; bright hiss.'], ['Pink noise', 'Random signal with equal energy per octave.'],
  ['Sub-oscillator', 'An extra oscillator one or two octaves below the note.'], ['Unison detune', 'Stacked copies slightly out of tune, beating for width.'],
  ['Subtractive synthesis', 'Start with a rich wave, then filter away.'], ['Additive synthesis', 'Build a timbre by adding sines.'],
  ['Cutoff', 'The frequency where a filter starts cutting.'], ['Resonance (Q)', 'A boosted peak at the filter cutoff.'],
  ['Low-pass filter', 'Passes lows, cuts highs; the brightness control.'], ['High-pass filter', 'Passes highs, cuts lows; thins a sound.'], ['Band-pass filter', 'Keeps one band; telephone and wah sounds.'],
  ['Self-oscillation', 'A filter with so much resonance it rings by itself.'], ['Key tracking', 'The filter cutoff following the note played.'],
  ['Envelope', 'A shape over time triggered by each note.'], ['ADSR', 'Attack, decay, sustain (a level), release.'], ['Filter envelope', 'An envelope moving the cutoff on each note.'],
  ['Pitch envelope', 'An envelope bending the pitch on each note; kicks and lasers.'], ['LFO', 'Low-frequency oscillator that moves another control.'],
  ['Vibrato', 'Periodic pitch wobble.'], ['Tremolo', 'Periodic volume wobble.'], ['Glide (portamento)', 'Sliding pitch between notes.'], ['Legato', 'Connected notes without a new attack.'],
  ['Step sequencer', 'Plays a looped list of steps from a clock.'], ['Ring modulation', 'Multiplying two signals; produces sum and difference frequencies.'],
  ['Sidebands', 'New partials created by modulation, above and below the carrier.'], ['FM synthesis', 'One oscillator modulating another\'s frequency at audio rate.'],
  ['Modulation index', 'How strongly FM modulates; higher = brighter.'], ['Karplus–Strong', 'A plucked-string model: noise circulating in a filtered delay loop.'],
  ['Transfer curve', 'A distortion\'s input-to-output graph.'], ['Clipping', 'Flattening wave peaks; adds harmonics.'],
  ['Comb filter', 'Evenly spaced notches from mixing a signal with a short delay of itself.'], ['Feedback (delay)', 'Echo sent back into the delay for more repeats.'],
  ['Impulse response', 'How a space or device answers a single click.'], ['Convolution', 'Applying an impulse response to every moment of a sound.'],
  ['Pre-delay', 'The gap before a reverb starts.'], ['Threshold', 'The level where a compressor or gate starts acting.'], ['Ratio', 'How much a compressor reduces level above threshold.'],
  ['Noise gate', 'Mutes signal below a threshold.'], ['All-pass filter', 'Shifts phase without changing level; the core of a phaser.'],
  ['Formant', 'A resonance band that shapes a vowel.'], ['Bridged-T network', 'A resonant circuit that rings when pinged; the TR-808 kick.'],
  ['555 astable', 'A 555 timer wired to oscillate; f = 1.44 ÷ ((R1 + 2·R2)·C).'], ['RC time constant', 'R × C; about 63% of a charge in one, nearly all in five.']
];

/* ============ game data ============ */
// Traditional / public-domain melodies (MIDI notes). Pads are built from the notes each tune uses.
A.TUNES = [
  { id: 'twinkle', name: 'Twinkle, Twinkle (trad.)', notes: [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60, 67, 67, 65, 65, 64, 64, 62, 67, 67, 65, 65, 64, 64, 62, 60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60] },
  { id: 'row', name: 'Row, Row, Row Your Boat (trad.)', notes: [60, 60, 60, 62, 64, 64, 62, 64, 65, 67, 72, 72, 72, 67, 67, 67, 64, 64, 64, 60, 60, 60, 67, 65, 64, 62, 60] },
  { id: 'jacques', name: 'Frère Jacques (trad.)', notes: [60, 62, 64, 60, 60, 62, 64, 60, 64, 65, 67, 64, 65, 67, 67, 69, 67, 65, 64, 60, 67, 69, 67, 65, 64, 60, 60, 55, 60, 60, 55, 60] },
  { id: 'ode', name: 'Ode to Joy (Beethoven)', notes: [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62, 64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 62, 60, 60] },
  { id: 'grace', name: 'Amazing Grace (trad.)', notes: [62, 67, 71, 67, 71, 69, 67, 64, 62, 62, 67, 71, 67, 71, 69, 74, 71, 74, 71, 74, 71, 67, 62, 64, 67, 64, 62, 62, 67, 71, 67, 71, 69, 67] },
  { id: 'green', name: 'Greensleeves (trad.)', notes: [57, 60, 62, 64, 65, 64, 62, 59, 55, 57, 59, 60, 57, 57, 56, 57, 59, 56, 52] }
];
// Original bass riffs, written for this app. [midi, start beat, length in beats]
A.RIFFS = [
  { id: 'pocket', name: 'Funk pocket (E dorian)', bpm: 96, notes: [[40, 0, .4], [40, .75, .2], [52, 1, .2], [50, 1.5, .25], [43, 2, .4], [45, 2.75, .2], [47, 3, .25], [40, 3.5, .4]] },
  { id: 'motor', name: 'Motorik eighths (A)', bpm: 120, notes: [[45, 0, .4], [45, .5, .4], [57, 1, .4], [45, 1.5, .4], [43, 2, .4], [43, 2.5, .4], [55, 3, .4], [48, 3.5, .4]] },
  { id: 'dub', name: 'Dub root-octave (D minor)', bpm: 76, notes: [[38, 0, .9], [50, 1.5, .4], [41, 2, .9], [45, 3, .4], [43, 3.5, .4]] },
  { id: 'acid', name: 'Acid line (C minor)', bpm: 124, notes: [[36, 0, .2], [48, .25, .2], [36, .5, .2], [51, .75, .2], [36, 1, .2], [46, 1.25, .2], [48, 1.5, .4], [39, 2, .2], [36, 2.25, .2], [51, 2.5, .2], [43, 3, .4], [46, 3.5, .2]] },
  { id: 'doom', name: 'Doom drone (D, slow)', bpm: 60, notes: [[38, 0, 1.8], [41, 2, .9], [36, 3, .9]] },
  { id: 'walk', name: 'Walking blues (C)', bpm: 108, notes: [[36, 0, .9], [40, 1, .9], [43, 2, .9], [45, 3, .9], [46, 4, .9], [45, 5, .9], [43, 6, .9], [40, 7, .9]] }
];
// Guitar-ish demo material for the pedal school (original)
A.DEMO = {
  guitar: { bpm: 100, notes: [[52, 0, .45], [55, .5, .45], [57, 1, .45], [59, 1.5, .3], [62, 2, .9], [59, 3, .45], [57, 3.5, .45]] },
  chords: { bpm: 90, chords: [[[40, 47, 52, 55, 59, 64], 0], [[48, 52, 55, 60, 64], 2], [[43, 47, 50, 55, 59, 67], 4], [[50, 57, 62, 66], 6]] },
  bass: { bpm: 100, notes: [[28, 0, .35], [28, .5, .2], [40, .75, .2], [31, 1, .4], [33, 1.75, .2], [35, 2, .35], [28, 3, .3], [38, 3.5, .4]] },
  drums: { bpm: 96, hits: [['kick', 0], ['hat', 0], ['hat', .5], ['snare', 1], ['hat', 1], ['hat', 1.5], ['kick', 2], ['kick', 2.5], ['hat', 2], ['hat', 2.5], ['snare', 3], ['hat', 3], ['hat', 3.5]] },
  pad: { bpm: 60, chord: [26, 38, 45, 50] }
};

/* ============ Sound Translator: the five questions ============ */
A.TRANSLATOR = [
  { q: 'Where does it live?', key: 'register', opts: [
    ['sub', 'Sub · felt more than heard', { octave: 0, base: 28 }, 'Below about 60 Hz; phone speakers barely play it, so give it harmonics or a driven layer.'],
    ['bass', 'Bass', { octave: 0, base: 36 }, '40–250 Hz: the bass guitar\'s home.'],
    ['mid', 'Middle · chords, keys', { octave: 0, base: 52 }, 'Where most instruments and voices live.'],
    ['lead', 'Lead · above the band', { octave: 0, base: 64 }, 'Bright enough to cut through.']] },
  { q: 'What is vibrating? (source)', key: 'source', opts: [
    ['pure', 'Pure · round', { wave: 'sine', noise: 0, fmIndex: 0, ringMix: 0, unison: 1 }, 'A sine has no harmonics: soft, deep, flute-like.'],
    ['soft', 'Soft · woody', { wave: 'triangle', noise: 0, fmIndex: 0, ringMix: 0, unison: 1 }, 'Triangle: a few weak odd harmonics.'],
    ['hollow', 'Hollow · reedy', { wave: 'pulse', pw: .5, noise: 0, fmIndex: 0, ringMix: 0, unison: 1 }, 'Square: odd harmonics only, like a clarinet\'s closed tube.'],
    ['nasal', 'Nasal · thin', { wave: 'pulse', pw: .15, noise: 0, fmIndex: 0, ringMix: 0, unison: 1 }, 'Narrow pulse: missing-harmonic gaps sound pinched.'],
    ['buzzy', 'Buzzy · brassy', { wave: 'sawtooth', noise: 0, fmIndex: 0, ringMix: 0, unison: 1 }, 'Sawtooth: every harmonic, so lots to carve.'],
    ['huge', 'Huge · wide', { wave: 'sawtooth', unison: 3, uniDetune: 16, sub: .5, noise: 0, fmIndex: 0, ringMix: 0 }, 'Detuned unison beats for width; a sub adds weight.'],
    ['breathy', 'Breathy · airy', { wave: 'triangle', noise: .35, noiseColor: 'pink', fmIndex: 0, ringMix: 0, unison: 1 }, 'Noise layered on a soft tone is breath on a flute.'],
    ['metal', 'Metallic · bell', { wave: 'sine', fmRatio: 3.5, fmIndex: 2.2, fmEnv: 3, ringMix: 0, noise: 0, unison: 1 }, 'Inharmonic FM sidebands, like a struck metal bar.'],
    ['robot', 'Robotic · clangy', { wave: 'sawtooth', ringMix: .8, ringRatio: 1.41, fmIndex: 0, noise: 0, unison: 1 }, 'Ring-mod sum and difference tones don\'t fit the harmonic series.']] },
  { q: 'What colour? (filter)', key: 'colour', opts: [
    ['dark', 'Dark · muffled', { filterType: 'lowpass', cutoff: 380, q: .8 }, 'Low cutoff removes the upper harmonics.'],
    ['warm', 'Warm', { filterType: 'lowpass', cutoff: 1200, q: 1.2 }, 'Some highs, nothing harsh.'],
    ['bright', 'Bright · open', { filterType: 'lowpass', cutoff: 7000, q: .7 }, 'Filter mostly open.'],
    ['vowel', 'Vowel · squelchy', { filterType: 'lowpass', cutoff: 700, q: 9 }, 'Resonance makes a vowel-like peak.'],
    ['thin', 'Thin · telephone', { filterType: 'bandpass', cutoff: 1400, q: 1.5 }, 'Band-pass keeps only the middle.']] },
  { q: 'What shape? (envelope)', key: 'shape', opts: [
    ['pluck', 'Pluck', { a: .002, d: .28, s: 0, r: .15, envAmt: 2.5, fd: .18 }, 'Instant start, quick decay, no sustain; the filter closes as it fades.'],
    ['punch', 'Punchy', { a: .002, d: .18, s: .55, r: .08, envAmt: 1.5, fd: .1 }, 'A quick bright hit settling into a held note.'],
    ['steady', 'Steady · organ', { a: .005, d: .1, s: 1, r: .05, envAmt: 0 }, 'On/off: full sustain.'],
    ['swell', 'Swelling · bowed', { a: .7, d: .5, s: .85, r: 1.1, envAmt: 0 }, 'Slow attack fades in like a bow or a breath.'],
    ['ring', 'Ringing · struck', { a: .002, d: 1.6, s: 0, r: 1.2, envAmt: 0 }, 'Long natural decay, like a bell or piano.']] },
  { q: 'Does it move? (motion)', key: 'motion', opts: [
    ['still', 'Still', { lfoPitch: 0, lfoAmp: 0, lfoCut: 0, glide: 0, mono: false }, 'No modulation.'],
    ['vibrato', 'Singing vibrato', { lfoRate: 5.5, lfoPitch: 20, lfoAmp: 0, lfoCut: 0, lfoShape: 'sine' }, 'About 5–6 Hz, ±20 cents, like a voice.'],
    ['wobble', 'Wobble', { lfoRate: 2, lfoCut: 2, lfoPitch: 0, lfoAmp: 0, lfoShape: 'sine' }, 'LFO on the cutoff: a slow wah.'],
    ['pulse', 'Pulsing', { lfoRate: 4, lfoAmp: .9, lfoPitch: 0, lfoCut: 0, lfoShape: 'square' }, 'LFO on volume: tremolo chop.'],
    ['slide', 'Sliding', { glide: .15, mono: true, lfoPitch: 0, lfoAmp: 0, lfoCut: 0 }, 'Mono with glide, like a fretless or a 303.']] },
  { q: 'Where is it? (space)', key: 'space', opts: [
    ['dry', 'Dry · close', [], 'No effects: right in your ear.'],
    ['room', 'Small room', [['reverb', { type: 1, decay: .9, mix: .25 }]], 'Short early reflections.'],
    ['hall', 'Big hall', [['reverb', { type: 2, decay: 3.5, mix: .4 }]], 'Long dark tail.'],
    ['echo', 'Echoing', [['delay', { sync: 6, feedback: .45, mix: .4 }]], 'Dotted-eighth echoes.'],
    ['cave', 'Cave · forever', [['delay', { time: 700, feedback: .6, tape: 1, mix: .4 }], ['reverb', { type: 4, decay: 9, mix: .5 }]], 'Tape echoes melting into a giant space.']] }
];
A.WORDS = {   // quick adjectives → which answers they imply
  warm: { source: 'soft', colour: 'warm' }, glassy: { source: 'metal', colour: 'bright', shape: 'ring' }, growly: { source: 'buzzy', colour: 'vowel', motion: 'wobble' },
  punchy: { shape: 'punch', colour: 'warm' }, airy: { source: 'breathy', colour: 'bright', shape: 'swell' }, haunting: { source: 'pure', shape: 'swell', motion: 'vibrato', space: 'hall' },
  funky: { source: 'buzzy', colour: 'vowel', shape: 'pluck', motion: 'still' }, dreamy: { source: 'huge', colour: 'warm', shape: 'swell', space: 'cave' },
  menacing: { register: 'sub', source: 'huge', colour: 'dark', motion: 'wobble' }, toy: { source: 'nasal', shape: 'pluck', colour: 'bright' }, robot: { source: 'robot', colour: 'thin' }
};

/* ============ AD-01 bench: what each feature adds ============ */
A.AD01 = [
  { id: 'kick', name: 'Kick (bridged-T ping)', adds: 'The heartbeat. A resonant circuit rings when the step pulse hits it.', parts: 'Op-amp, ~6 R, ~4 C, decay and tune pots', note: 'Phase 1 of the build. Upgrade ideas: a pitch drop or click for punch.' },
  { id: 'click', name: 'Kick click / pitch drop', adds: 'Punch that reads on small speakers.', parts: 'A few parts: a short pulse summed in, or a quick envelope on tune', note: 'Cheap and big payoff. Hear it with "Punch" on.' },
  { id: 'snare', name: 'Snare (tone + noise)', adds: 'Backbeat. Two rings plus filtered noise.', parts: 'Noise transistor + op-amp filter + VCA', note: 'Noise source can be shared with the hat.' },
  { id: 'hat', name: 'Hi-hat (metallic noise)', adds: 'Time feel and drive between kicks.', parts: 'Noise or six square oscillators, high-pass, short VCA', note: 'The six-square method sounds more metallic but costs a hex inverter and pots.' },
  { id: 'pew', name: 'Laser "pew"', adds: 'Character and fun; a falling pitch sweep.', parts: 'A 555 (U11 in the AD-01 build) + an RC sweep on its control voltage', note: 'Goes well on off-beats; easy win.' },
  { id: 'melody', name: 'Two melody voices', adds: 'Bass line and lead over the beat; the hurdy-gurdy side.', parts: 'Two oscillators, pitch pots, click-free envelope each', note: 'Tune them nearly together for free beating "chorus".' },
  { id: 'filter', name: 'Resonant filter', adds: 'Squelch, wah, and darkening drums for breakdowns.', parts: 'Op-amp state-variable or ladder, dual pot', note: 'Biggest sound-shaping payoff per part. Strong keep.' },
  { id: 'echo', name: 'Echo (PT2399)', adds: 'Space and rhythmic repeats; dub throws.', parts: 'PT2399 + ~15 passives, 5 V regulator', note: 'DIY designs reach roughly 600 ms; keep feedback below runaway.' },
  { id: 'accent', name: 'Accent row', adds: 'Groove: some steps hit harder.', parts: 'One switch per step + a summing resistor into the trigger amplitude', note: 'Small cost, big feel; works on the all-analog path.' },
  { id: 'memory', name: 'Pattern memory', adds: 'Store and recall beats and melodies.', parts: 'ESP32 or EEPROM layer (the AD-01\'s Phase 3M)', note: 'Get the analog core sounding good first.' }
];
})();
