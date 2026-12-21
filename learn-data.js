// Each exercise changes a documented engine parameter. Practice phrases are original.
export const tiers = ['Beginner', 'Intermediate', 'Advanced', 'Special'];
const slider = (key, label, lo, hi, step, start, target, unit = '') =>
  ({key, label, lo, hi, step, start, target, unit});
const choices = (key, label, values, start, target, labels = values.map(String)) =>
  ({key, label, values, start, target, labels});

const exercises = [
  ['leave-gap',0,'Leave the gap','release','Round Bass','Hear the bass fade before the returning guitar strum.','Release begins when your thumb lifts. Listen to the pause after the sustained E.',slider('release','Release',0.02,1.4,.01,1.05,.23,'s')],
  ['arrival',0,'Soften the entrance','held','Hollow Reed','Bring the reed in as gently as the target.','Attack sets the time from note-on to peak volume.',slider('attack','Attack',.002,.65,.002,.012,.354,'s')],
  ['wood',0,'Shorten the knock','pulse','Wood Pluck','Match the length of the little wooden knock.','Decay is the fall from the initial peak toward sustain while the note is held.',slider('decay','Decay',.03,.6,.01,.55,.13,'s')],
  ['sustain',0,'Stay in the room','held','Hollow Reed','Match how strong the reed stays after its entrance.','Sustain is a level. Listen after the attack and decay finish.',slider('sustain','Sustain',.05,1,.01,.19,.77)],
  ['wave',0,'Find the hollow voice','held','Round Bass','Match the character of the held tone.','Listen for the hollow sound of a square wave and compare the harmonic peaks.',choices('waveform','Wave',['sine','triangle','sawtooth','square'],'sine','square')],
  ['cutoff',0,'Open the window','riff','Rubber Bass','Find the target’s brightness.','Raising a low-pass cutoff admits more high harmonics.',slider('cutoff','Cutoff',160,4200,20,4000,780,'Hz')],
  ['level',0,'Set the level','pulse','Wood Pluck','Match the target’s loudness with the same notes.','Level scales the signal. Audition loudness matching is off in this exercise.',slider('level','Level',.1,1,.01,.28,.78)],
  ['slide',1,'Catch the slide','overlap','Rubber Bass','Match the time taken to reach the second pitch.','Overlapping notes expose glide time. Watch the pitch travel on the spectrogram.',slider('glide','Glide',.01,.6,.01,.04,.29,'s')],
  ['legato',1,'Strike or connect','overlap','Rubber Bass','Listen for a fresh attack on the overlapping note.','Legato lets one envelope continue across overlapping notes.',choices('legato','Legato',[false,true],false,true,['Retrigger','Connected'])],
  ['glide-mode',1,'Separate the slides','overlap','Rubber Bass','Some notes slide. Some jump immediately. Match which ones do what.','Legato-only glide engages on overlap. Always also affects separated notes.',choices('glideMode','Glide mode',['off','legato','always'],'off','legato')],
  ['glide-curve',1,'Trace the bend','overlap','Rubber Bass','Match how the note travels through a wide interval.','The curve changes the rate of travel between the same two pitches.',choices('glideCurve','Glide curve',['linear','exponential'],'linear','exponential')],
  ['vibrato',1,'Make a held note sing','held','Hollow Reed','Match the width of the pitch wobble.','Vibrato depth sets the pitch excursion in cents. Rate sets how often it repeats.',slider('vibrato','Vibrato',0,90,1,0,44,'¢')],
  ['vibrato-speed',1,'Time the wobble','held','Hollow Reed','Find the target’s vibrato speed.','Listen to the number of pitch cycles per second.',slider('vibratoRate','Vibrato rate',.5,9,.1,1.3,5.6,'Hz')],
  ['resonance',1,'Find the vowel','riff','Rubber Bass','Match the narrow ringing edge of the filter.','Resonance emphasizes frequencies near the cutoff.',slider('resonance','Resonance',.5,14,.1,.8,8.5,'Q')],
  ['filter-env',1,'Shape the vowel','pulse','Rubber Bass','Make the brightness move on every attack.','Envelope amount sets how far cutoff rises on the strike.',slider('envAmount','Filter envelope',0,4,.05,0,2.6,'oct')],
  ['filter-decay',1,'Time the vowel','pulse','Rubber Bass','Match the fall of brightness after a strike.','Filter decay controls the brightness contour independently from loudness.',slider('filterDecay','Filter decay',.025,.675,.005,.6,.14,'s')],
  ['priority',1,'The anchor note','priority','Round Bass','Listen to which note wins when several pads are held.','Low, high, and last priority choose among held pitches in mono mode.',choices('priority','Note priority',['low','high','last'],'high','low')],
  ['phase',1,'Repeat the first cycle','repeat','Round Bass','Compare the starts of repeated notes. Use the trace if the difference is subtle.','Phase reset starts repeated notes at a common oscillator phase. The pitch stays the same.',choices('phaseReset','Phase reset',[false,true],false,true,['Free','Reset'])],
  ['mono',1,'Let two notes ring','chord','Hollow Reed','Find the setting that lets the lower pitch continue.','Polyphony allows the second touch to sound alongside the first.',choices('mono','Voice mode',[false,true],true,false,['Poly','Mono'])],
  ['sub',2,'Find the floor','held','Rubber Bass','Add the same low foundation as the target.','A sub one octave down puts a new peak at half the played frequency.',slider('subMix','Sub mix',0,1,.01,0,.74)],
  ['sub-oct',2,'Move the floor','held','Rubber Bass','Choose the octave of the underlying sub.','One octave halves the frequency. Two octaves divide it by four.',choices('subOctave','Sub octave',[-1,-2],-1,-2)],
  ['sub-wave',2,'Round or hollow sub','held','Round Bass','Match the overtone character of the low voice.','A square sub has higher harmonics. A sine sub concentrates energy at its fundamental.',choices('subWaveform','Sub wave',['sine','square'],'sine','square')],
  ['unison',2,'Stack the voice','chord','Slow Bloom','Find the number of sounding copies per note.','Unison produces several copies of one played pitch.',choices('unison','Unison',[1,2,3],1,3)],
  ['detune',2,'Set the beating','chord','Slow Bloom','Dial in the speed of the shimmer.','Small pitch differences between stacked oscillators produce beats.',slider('detune','Detune',0,50,1,0,23,'¢')],
  ['spread',2,'Open the stereo field','chord','Slow Bloom','Match the width on headphones.','Spread separates simultaneous unison copies between the channels.',slider('spread','Spread',0,1,.01,0,.84)],
  ['pan',2,'Place the layer','pulse','Wood Pluck','Place the pluck at the target’s stereo position.','Pan biases a single layer left or right. Compare on stereo headphones.',slider('pan','Pan',-1,1,.02,0,-.72)],
  ['alternate',2,'Bells across the room','repeat','Glass Bell','Make consecutive hits alternate in the stereo field.','Alternate pan switches sides on successive strikes. Use headphones.',slider('altPan','Alternate pan',0,1,.01,0,.8)],
  ['fm',2,'Ring the glass','pulse','Glass Bell','Raise the metallic overtones to match the target.','Frequency modulation adds sidebands to the spectrum.',slider('fm','FM amount',0,5,.05,.1,3.2)],
  ['noise',2,'Hear the breath','pulse','Wood Pluck','Match the noisy edge of the attack.','Noise spreads energy across a wide frequency range.',slider('noise','Noise',0,1,.01,0,.58)],
  ['layer',2,'The hidden octave','riff','Round Bass','Place the second layer at the target’s interval.','Each layer follows the same pad; semitone offset determines its sounding pitch.',slider('offset','Layer B shift',-12,12,1,0,7,'st')]
];

export const lessons = exercises.map(([id,tier,title,phrase,voice,goal,hint,control])=>({id,tier,title,phrase,voice,goal,hint,control}));

const pedalHints = {
 drive:'Saturation adds harmonics. Compare the spectrum at the same perceived level.',
 filter:'Cutoff sets the edge of the passband. Resonance accents that edge.',
 compressor:'The input must cross the threshold. Listen to the balance of attack and body.',
 eq:'Boost or cut a band and compare the corresponding portion of the spectrum.',
 chorus:'A modulated short delay introduces moving pitch and phase differences.',
 tremolo:'Tremolo changes amplitude. The envelope view shows the pulses.',
 delay:'Listen to the first repeat, then its spacing, level, and decay.',
 reverb:'Listen to the gap after the last note. The reflections reveal room size and decay.'
};

export function courses(pedalDefs) {
 const special=[];
 for(const [type,def] of Object.entries(pedalDefs)) {
   for(const [field,spec] of Object.entries(def.params)) {
     const [label,min,max,step,initial]=spec;
     const discrete=step===1 && max-min <=5;
     const scale = n => Number(Math.max(min, Math.min(max,min+Math.round((n-min)/step)*step)).toFixed(4));
     let start=scale(min+(max-min)*.19),target=scale(min+(max-min)*.66);
     if(discrete && start===target)target=max;
     if(type==='delay' && field==='time'){start=.09;target=.31}
     if(type==='delay' && field==='feedback'){start=.12;target=.57}
     if(field==='threshold'){start=-8;target=-31}
     if(field==='cutoff'){start=2600;target=460}
     if(type==='filter'&&field==='env'){start=0;target=.92}
     if(type==='compressor'&&field==='attack'){start=.002;target=.18}
     if(type==='drive'&&field==='tone'){start=500;target=7500}
     const ctrl = discrete ? choices(field,label,Array.from({length:max-min+1},(_,i)=>i+min),start,target) :
         slider(field,label,min,max,step,start,target);
     special.push({id:'pedal-'+type+'-'+field,tier:3,title:def.name+' · '+label,phrase:['delay','reverb','compressor'].includes(type)?'pulse':'held',voice:'Rubber Bass',goal:'Match the target’s '+label.toLowerCase()+' setting by ear.',hint:pedalFieldHints[type+'.'+field]||pedalHints[type],control:ctrl,pedal:type,initial});
   }
 }
 special.push({id:'pedal-order',tier:3,title:'Chop the room',phrase:'pulse',voice:'Wood Pluck',goal:'Make the reverb tail pulse after the last strike.',hint:'A tremolo after the reverb can cut into its tail. Swap the pedals and hear the difference.',control:choices('order','Chain order',[0,1],0,1,['Tremolo → Reverb','Reverb → Tremolo'])});
 const builds=[
   {id:'build-pluck',tier:2,title:'Build a pluck by ear',phrase:'pulse',voice:'Hollow Reed',goal:'Match the articulation and brightness. Several settings can get close enough.',hint:'First match the ring after lift-off. Then listen for the bright edge of the strike.',controls:[
      slider('cutoff','Cutoff',200,4000,20,3600,1000,'Hz'),slider('release','Release',.02,.8,.01,.78,.13,'s'),slider('attack','Attack',.002,.25,.002,.19,.012,'s')]},
   {id:'build-layers',tier:2,title:'Balance the hidden layer',phrase:'riff',voice:'Round Bass',goal:'Fit a bell above the bass. Match its interval, brightness and level by ear.',hint:'Solo B to identify its pitch. Bring both layers back before checking the overall match.',controls:[
      slider('offset','B · interval',-12,12,1,0,7,'st'),slider('level','B · level',.1,1,.01,.9,.39),slider('cutoff','B · cutoff',400,7000,100,7000,2400,'Hz')]}
 ];
 for(const b of builds) b.control={key:'build',start:Object.fromEntries(b.controls.map(c=>[c.key,c.start])),target:Object.fromEntries(b.controls.map(c=>[c.key,c.target]))};
 return [...lessons,...builds,...special];
}

const beat=60/84;
export const loopSeconds=8*beat;
export function phraseNotes(phrase) {
 // [offset in beats, duration in beats, MIDI note, articulation]
 const phrases={
   release:[[0,.45,40],[.75,.3,47],[1.5,1,43],[4,1.4,40]],
   riff:[[0,.35,40],[.5,.35,40],[1,1.08,43],[2,.8,45],[4,.8,47],[5,.8,52],[6,.3,50],[6.5,.3,50],[7,.48,40]],
   held:[[.2,3.1,45],[4.2,2.8,50]],
   pulse:[[0,.5,45],[1,.5,45],[2,.7,48],[4,.5,45],[5,.5,47],[6,.45,45]],
   overlap:[[0,1.25,40],[1,1,55],[3,.45,40],[4,.45,55],[5,1.2,40],[6,1.3,55]],
   priority:[[0,2.8,40],[.75,1,52],[1.3,.35,47],[4,2.8,52],[4.75,1,40],[5.3,.35,47]],
   repeat:[[0,.4,48],[.75,.4,48],[1.5,.4,48],[2.25,.4,48],[4,.4,48],[4.75,.4,48],[5.5,.4,48],[6.25,.4,48]],
   chord:[[0,2.9,48],[.25,2.4,55],[4,2.9,50],[4.25,2.4,57]],
   pocket:[[0,.5,40,'accent'],[1.75,.18,40,'ghost'],[2.5,.3,43],[3.25,.15,45,'ghost'],[4,.55,40,'accent'],[5.5,.25,47],[6.75,.2,43],[7.5,.2,45]],
   percussive:[[0,.4,40],[.75,.12,40,'ghost'],[1.5,.2,52,'accent'],[2.25,.12,40,'ghost'],[3,.36,43],[4,.4,40],[4.75,.12,40,'ghost'],[5.75,.2,52],[6.5,.12,40,'ghost'],[7.25,.3,45]],
   approach:[[0,.6,40],[1,.6,47],[2,.6,52],[3,.3,43],[3.5,.3,44],[4,1.2,45],[6,.6,52],[7,.6,47]],
   harmonic:[[0,3,40],[.5,.7,64],[1.5,.7,71],[2.5,.7,67],[4,3,45],[4.5,.7,69],[5.5,.7,76],[6.5,.7,71]],
   electronic:[[0,.18,40],[1,.18,52],[2,.18,40],[3,.18,47],[4,.18,40],[5,.18,52],[6,.18,43],[7,.18,47]],
   unison:[[0,.9,40,'accent'],[1,.4,39],[1.5,.4,38],[2,.9,36],[3.5,.4,38],[4,.9,40,'accent'],[5,.4,43],[5.5,.4,44],[6,.9,45],[7.5,.3,43]],
   boogie:[[0,.7,40,'accent'],[1.5,.3,40],[2,.5,47],[3,.25,45],[3.5,.4,43],[4,.7,40,'accent'],[5.5,.3,52],[6,.5,50],[7,.5,47]],
   octave:[[0,.4,40,'accent'],[.5,.25,52],[1,.4,40],[1.5,.25,52],[2,.4,43],[2.5,.25,55],[3,.4,45],[3.5,.25,57],[4,.4,40,'accent'],[4.5,.25,52],[5,.4,40],[5.5,.25,52],[6,.4,38],[6.5,.25,50],[7,.4,43],[7.5,.25,55]],
   underclav:[[0,.35,40,'accent'],[.75,.2,40,'ghost'],[1.5,.35,43],[2.5,.2,45,'ghost'],[3,.45,47],[4,.35,40,'accent'],[4.75,.2,40,'ghost'],[5.5,.35,38],[6.5,.6,43]],
   sequenced:[[0,.2,40],[0.5,.2,52],[1,.2,47],[1.5,.2,52],[2,.2,40],[2.5,.2,52],[3,.2,45],[3.5,.2,52],[4,.2,43],[4.5,.2,55],[5,.2,50],[5.5,.2,55],[6,.2,43],[6.5,.2,55],[7,.2,47],[7.5,.2,55]]
 };
 return (phrases[phrase]??phrases.riff).map(([a,d,m,art])=>({start:a*beat,duration:d*beat,midi:m,ghost:art==='ghost',accent:art==='accent'}));
}

export const studies=[
 {artist:'Bootsy Collins',genre:'Funk',method:'Placement',bio:'Bootsy played in James Brown’s band around 1970, then joined Parliament-Funkadelic. There his bass often ran through a Mu-Tron envelope filter, the wah you hear in this voice.',title:'Find the one',phrase:'pocket',voice:'Bootsy · Pocket Wah',listen:'Lock the first note to beat one, then leave room for syncopation.',try:'Keep the first E. Invent a different ending to each bar. The return to E should still feel inevitable.',url:'https://www.sweetwater.com/insync/5-questions-bootsy-collins/'},
 {artist:'Larry Graham',genre:'Funk',method:'Articulation',bio:'As the bassist in Sly and the Family Stone, Larry Graham made slapping the strings with his thumb famous. He called it thumpin’ and pluckin’. Later he led Graham Central Station.',title:'Ask and answer',phrase:'percussive',voice:'Larry Graham · Thumb & Pop',listen:'A low thump and a bright answer can play different rhythmic roles.',try:'Play two registers. Answer one low hit with a bright octave, then replace an answer with a ghost.',url:'https://www.guitarworld.com/features/when-bootsy-collins-met-larry-graham'},
 {artist:'Jaco Pastorius',genre:'Jazz fusion / Funk',method:'Articulation',bio:'Jaco pulled the frets out of a Fender Jazz Bass and joined Weather Report in 1976. His first album, from the same year, opens with “Come On, Come Over”.',title:'The ghost groove',phrase:'percussive',voice:'Jaco · Ghost Fretless',listen:'Listen to the ghost notes and syncopation in Come On, Come Over.',try:'Keep one pitch. Alternate a ringing note, a muted strike and silence. Compare with the ghosts removed.',url:'https://www.talkingbass.net/the-amazing-funk-bass-of-jaco-pastorius-come-on-come-over/'},
 {artist:'Jaco Pastorius',genre:'Jazz fusion',method:'Harmonics',bio:'On his 1976 debut, Jaco plays “Portrait of Tracy” almost entirely in harmonics, bell-like notes touched above the frets rather than pressed down.',title:'A melody above the bass',phrase:'harmonic',voice:'Jaco · Bass Harmonics',listen:'Use Portrait of Tracy as a reference for the clear, bell-like register of bass harmonics.',try:'Hold a low note beneath a sparse high melody. The synth exercise translates the musical role of harmonics onto pads.',url:'https://www.bigbasstabs.com/jaco_pastorius_bass_tabs/portrait_of_tracy.html'},
 {artist:'James Jamerson',genre:'Soul / Motown',method:'Voice leading',bio:'Motown’s session bassist on hundreds of hits. He played an old Fender Precision with heavy flatwound strings, plucking with one finger he called “the hook”.',title:'Approach the change',phrase:'approach',voice:'Jamerson · Flatwound',listen:'Hear how a passing note pulls the phrase toward the next chord.',try:'Aim for A on beat one. Approach it from G and G♯ or leave a rest. Compare the arrival.',url:'https://www.guitarworld.com/features/the-sound-and-style-of-motown-master-james-jamerson'},
 {artist:'Giorgio Moroder',genre:'Electronic disco',method:'Rhythmic echo',bio:'Moroder produced Donna Summer’s “I Feel Love” (1977). Hidden wizard: Robby Wedel came along with a borrowed Moog modular and worked out how to lock its sequencer to a click track, which made the nonstop pulse possible.',title:'Let the echo answer',phrase:'electronic',voice:'Moroder · Offbeat Echo',listen:'On I Feel Love, delay helps turn the bass pulse into a denser rhythm.',try:'Play one attack per beat. Let a single echo supply the next subdivision. Can you hear which hit you played?',url:'https://www.redbullmusicacademy.com/lectures/giorgio-moroder/'},
 {artist:'DJ Pierre / Phuture',genre:'Acid house',method:'Filter movement',bio:'DJ Pierre, Spanky and Herb J made “Acid Tracks” (1987) on a Roland TB-303, a bass machine that had flopped in shops. Its squelching filter became the sound of a whole genre.',title:'Play the filter',phrase:'electronic',voice:'Phuture · Acid Sweep',listen:'In an acid line, changes in a resonant filter can carry the phrase forward.',try:'Keep the notes fixed. Move cutoff from dark to bright across four passes. Compare with a static pass.',url:'https://5mag.net/features/phuture-acid-house/'},
 {artist:'Bernie Worrell',genre:'Synth funk',method:'Unison weight',title:'Three Moogs, one line',phrase:'unison',voice:'Worrell · Stacked Moogs',wizard:true,
  bio:'Juilliard-trained, nicknamed “the Wizard of Woo”, he played keys for Parliament-Funkadelic. Bootsy Collins passed on the bass part for “Flash Light” (1978), so Bernie played it himself on three or four linked Minimoogs.',
  listen:'In “Flash Light”, several synths play one bass line together, so it sounds huge and a little alive.',try:'Walk down by half steps and back up. Hold the long notes and let the stacked voices spread. Then compare one Moog with three.',url:'https://reverb.com/news/video-the-synth-sounds-of-parliament-funkadelics-bernie-worrell'},
 {artist:'Kashif',genre:'Boogie',method:'Space',title:'Leave the room',phrase:'boogie',voice:'Kashif · Round Minimoog',wizard:true,
  bio:'He first played synth bass on a Minimoog in B.T. Express. Later he wrote Evelyn King’s “Love Come Down” (1982) and played its keys and Minimoog bass himself.',
  listen:'In “Love Come Down”, the chords stay sparse and the low line carries the weight.',try:'Play fewer notes than you want to. Let the low note ring, then answer with one short note higher up.',url:'https://magazine.waxpoetics.com/article/kashif-ushered-in-a-modern-boogie-wonderland'},
 {artist:'Hubert Eaves III',genre:'Boogie',method:'Octave drive',title:'Octave engine',phrase:'octave',voice:'Eaves · Prophet Thunder',wizard:true,
  bio:'The founder, producer, co-writer and only keyboardist of D Train. “You’re the One for Me” (1981) was played mostly on his Prophet-5, and its synth bass thunders.',
  listen:'Boogie bass often jumps between a note and its octave, so a single synth drives the whole groove.',try:'Bounce between a note and its octave on eighth notes. Keep the low note a little longer than the high one.',url:'https://sequential.com/hubert-eaves-iii/'},
 {artist:'Malcolm Cecil & Robert Margouleff',genre:'Soul / Synth',method:'Making room',title:'Under the clav',phrase:'underclav',voice:'TONTO · Bass Under Clav',wizard:true,
  bio:'Cecil, once principal bassist of the BBC Radio Orchestra, and Margouleff built TONTO, a wall of Moog-based synths. They programmed Stevie Wonder’s sounds on four albums from 1972 to 1974. On Talking Book, Stevie plays Minimoog bass under the clavinet in “Superstition”.',
  listen:'When the keys play a busy riff, the synth bass hits the one, answers late and stays out of the riff’s way.',try:'Hit on beat one, rest, then answer softly. Leave the middle of the bar for the guitar or keys.',url:'https://reverb.com/news/stevie-wonder-and-tonto-the-synth-orchestra-and-production-duo-behind-his-pivotal-albums'},
 {artist:'Hideki Matsutake',genre:'Techno-pop',method:'Sequenced lock',title:'Lock to the machine',phrase:'sequenced',voice:'Matsutake · MC-8 Pulse',wizard:true,
  bio:'At 19 he became an apprentice to Isao Tomita. As YMO’s unofficial fourth member he programmed the Roland MC-8 sequencer, and on tour he loaded its data from cassette tapes. Listen to “Rydeen”.',
  listen:'A sequencer plays perfectly even notes. The band plays along with its click instead of the other way round.',try:'Play exact eighth notes against the click, with no swing and no push. The machine is the drummer.',url:'https://reverb.com/news/the-gear-of-yellow-magic-orchestra'}
];

export const genreNotes={
 'Synth funk':'One synth line can do the bass player’s job and add a horn section’s swagger. Listen to how long notes and slides fill the room.',
 'Boogie':'Early-80s New York post-disco R&B: drum machines, handclaps and a synth bass that carries the groove. Listen to how much space is left around each bass note.',
 'Soul / Synth':'A synth bass can play the bassist’s role while the keyboards carry the riff. Listen to how the bass dodges the riff’s rhythm.',
 'Techno-pop':'Late-70s Japanese electronic pop: a computer sequencer plays perfectly even notes and the band plays along with its click. Listen to how steady the pulse stays.',
 'Funk':'In these studies, the bass and drums trade accents across a steady pulse. Listen for the return to beat one, the length of each note, and the quiet muted sounds between full notes.',
 'Jazz fusion':'Melodic independence, harmonic color and rhythmic precision can all coexist in the bass part. These two studies explore different jobs: carrying the groove and carrying a melody.',
 'Jazz fusion / Funk':'A continuous subdivision can stay audible even when only a few notes carry pitch. The contrast among pitched attacks, muted taps and silence is the heart of this study.',
 'Soul / Motown':'A bass line can outline harmony and still be a singable counter-melody. Listen to where the line lands when the chord changes and what leads the ear into that landing.',
 'Electronic disco':'A repeated pulse can sound busier than the performance that produced it. Note length and the timing of echoes determine how much space is left for the kick.',
 'Acid house':'A repeating pitch pattern can evolve through accent, glide and filter motion. Compare the beginning and end of a filter sweep while the notes remain identical.'
};
export const practiceTasks={
 'Find the one':{basis:'Anchor beat one. Keep the rest of the bar free for your own fill.',action:'Remove the fills',change:notes=>notes.filter(n=>n.accent)},
 'Ask and answer':{basis:'Alternate a low attack with a higher answer. Try one muted hit.',action:'Mute the ghosts',change:notes=>notes.filter(n=>!n.ghost)},
 'The ghost groove':{basis:'Try full notes, ghost notes and a rest within the same bar.',action:'Mute the ghosts',change:notes=>notes.filter(n=>!n.ghost)},
 'A melody above the bass':{basis:'Hold a low note with one thumb while the other plays a higher melody.',action:'Solo the upper line',change:notes=>notes.filter(n=>n.midi>=60)},
 'Approach the change':{basis:'Land on A. Try approaching it from G♯, then leave a rest instead.',action:'Remove the approach',change:notes=>notes.filter(n=>n.midi!==44&&n.midi!==43)},
 'Let the echo answer':{basis:'Leave space for one echo between your own strikes.',action:'Bypass the echo'},
 'Play the filter':{basis:'Play a repeating phrase and sweep the cutoff while listening for the bite.',action:'Open the filter'},
 'Three Moogs, one line':{basis:'Walk by half steps. Hold the long notes so the stacked voices can spread.',action:'Hear one Moog'},
 'Leave the room':{basis:'Let the low note ring. Answer it with one short, higher note, then rest.',action:'Remove the answers',change:notes=>notes.filter(n=>n.midi<47)},
 'Octave engine':{basis:'Bounce between a note and its octave on eighth notes. Keep the low note longer.',action:'Drop the octaves',change:notes=>notes.filter(n=>n.midi<50)},
 'Under the clav':{basis:'Hit beat one, rest, then answer softly. Leave the middle of the bar open.',action:'Mute the answers',change:notes=>notes.filter(n=>!n.ghost)},
 'Lock to the machine':{basis:'Exact eighth notes against the click. No swing, no push.',action:'Keep only the downbeats',change:notes=>notes.filter((n,i)=>i%2===0)}
};

export const pedalFieldHints={
 'drive.amount':'Drive pushes the waveform farther into saturation. Listen to the new harmonics above the played note.',
 'drive.mode':'Fuzz clips the peaks more abruptly than soft drive. Listen for the rougher edge.',
 'drive.tone':'Tone rolls off highs after saturation. Keep the drive in place and compare the top octave of the spectrum.',
 'drive.mix':'Blend combines the clean note with the driven signal. Listen to how clearly the clean attack survives.',
 'filter.cutoff':'Lowering cutoff removes upper harmonics. Listen for the highest part of the buzz that remains.',
 'filter.resonance':'Resonance lifts a narrow peak near cutoff. Listen for a pitched vowel in the buzz.',
 'filter.env':'The envelope follower opens the filter as the input rises. Watch for a flash of brightness at each attack.',
 'compressor.threshold':'Lower the threshold until the louder attacks cross it. A threshold above every peak leaves nothing to compress.',
 'compressor.ratio':'Ratio controls the extra gain reduction above threshold. Listen for peak attacks moving closer to the sustained body.',
 'compressor.attack':'Short attack catches the initial transient. A longer attack lets a sharper pluck through.',
 'compressor.release':'Release sets how fast compression lets go between notes. Listen to the recovery after the accent.',
 'compressor.output':'Makeup gain adjusts the level after compression. The monitoring level is fixed for this round.',
 'eq.low':'The low shelf adjusts the bass body. Compare the bottom of the spectrum under the same note.',
 'eq.mid':'Mid gain changes how strongly the central band speaks. Compare presence at equal playback settings.',
 'eq.freq':'Shift the boosted middle band and listen for the vowel to move through the harmonics.',
 'eq.high':'The high shelf changes the upper edge of the sound. Compare with the same attack at a lower setting.',
 'chorus.rate':'Rate controls how quickly the delay modulation repeats. Count the shimmer cycles.',
 'chorus.depth':'Depth controls the size of the pitch movement in the chorus voices.',
 'chorus.mix':'Blend raises the amount of moving sound around the stable original pitch.',
 'tremolo.rate':'Count the volume dips in one held note. Free rate is measured in cycles per second.',
 'tremolo.depth':'Depth sets how far the loudness falls on each pulse. At full depth the gaps nearly disappear into silence.',
 'tremolo.shape':'A square tremolo cuts between two levels. A sine tremolo fades between them.',
 'tremolo.sync':'Synced tremolo follows a beat length. Listen to how many volume cycles fit in one beat.',
 'delay.time':'Listen to the first repeat and measure its distance from the attack. Feedback sets how long repeats continue.',
 'delay.sync':'Beat length controls the echo division at this tempo. Listen for straight or offbeat repeats.',
 'delay.mode':'Reverse echo reverses short pieces of the input. Listen to the attack swelling toward the end of the repeat.',
 'delay.mix':'Echo level changes the loudness of the first repeat relative to the dry note.',
 'delay.feedback':'Count how many repeats survive in the gap. Feedback returns some of the echo to the delay input.',
 'reverb.room':'Room and hall have different reflection colors. Compare the space after the pluck.',
 'reverb.decay':'Count how long the reflections remain audible after the note ends.',
 'reverb.predelay':'Pre-delay moves the first reflection away from the dry attack. Listen to the small gap between them.',
 'reverb.mix':'Mix controls how much reflected sound surrounds the direct note.'
};
