import { orderNow } from './dates.js';
import { setupPackages } from './package.js';
import { SCALES, fillScales } from './scales.js';
import './work.js';
import './find.js';
import { VERSION } from './version.js';
import { setupSongButton, askSwitch, inBuild } from './switch.js';
import { setupUndo, describeSynth } from './undo.js';
import { setupAudition } from './audition.js';
import { setupSession } from './session.js';
import { setupBuild } from './build.js';
import { setupGentle } from './gentle.js';
import { setupMix } from './mix.js';
import { setupLive, barName } from './live.js';
import { setupPalette } from './palette.js';
import { setupAdvise } from './advise.js';
import { setupKnobs } from './knobs.js';
import { setupKeyRow } from './keyrow.js';
import { setupPaste } from './paste.js';
import { setupLoad } from './load.js';
import { setupTidy, used, remember } from './tidy.js';
import { songRefs, songPlace } from './forsong.js';
import {signatureOptions} from './meter.js';
import {setupLibrary} from './library.js';
import {editPreviews, numberField, onRangeCommit} from './adjustment.js';
import { setupSounds } from './sounds.js';
import { setupHear } from './hear.js';
import { picksOf, setPicks } from './picks.js';
import {setupSync} from './sync.js';
import { setupTempo } from './tempo.js';
import { setupSynthScreen } from './synth-screen.js';
import { setupExpression } from './expression.js';
import { setupStrikeControls } from './strike-controls.js';
import { setupPadRange } from './pad-range.js';
import { setupSavedKeys } from './saved-keys.js';
import {savedVoices,replaceVoices,copyName} from './voice-storage.js';
import { voiceOptions } from './voice-menu.js';
import { setupBassMonitor } from './bass-monitor.js';
import { setupTakePlayback } from './take-playback.js';
import { setupPlayLoop } from './play-loop.js';
import { makeEngine, presets, isRetired, defaultPatch, makeFactoryPatch, pedalDefs } from './engine.js';
import { setupRecorder } from './recorder.js';
import { setupLearn } from './learn.js';
import { lockPatch } from './onbeat.js';
import { setupPlayExtras } from './play-extras.js';
import { setupSalvage } from './salvage-fx.js';
import { setupGuide } from './quick-guide.js';

const $ = selector => document.querySelector(selector);
const countDisplay=$('#count-display');
let countCue='';
function showCount(cue,silent=false){
  if(countCue===cue)return;
  countCue=cue;
  countDisplay.textContent=silent?'':cue;countDisplay.hidden=silent||!cue;
  // The count glows around the pads, one pulse a beat, with a faint number behind your fingers.
  const deck=document.querySelector('.playdeck');
  if(cue){deck.dataset.count=cue;deck.dataset.beat=deck.dataset.beat==='a'?'b':'a';}
  else delete deck.dataset.count;
}
const clone = value => JSON.parse(JSON.stringify(value));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const read = (id, fallback) => {
  try { return JSON.parse(localStorage.getItem(id)) ?? fallback; }
  catch { return fallback; }
};
function store(id, value) {
  try { localStorage.setItem(id, JSON.stringify(value)); return true; }
  catch { status('Storage is full. Export your project before closing.'); return false; }
}
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const scales = SCALES;
const noteName = n => names[((n%12)+12)%12] + (Math.floor(n/12)-1);
let songTuning=clamp(Number(read('phase:tuning',0))||0,-100,100);
let selection = read('phase:key',{root:4,scale:'minor'});
if (!Object.hasOwn(scales,selection?.scale) || !Number.isInteger(selection.root) || selection.root<0 || selection.root>11) selection={root:4,scale:'minor'};
const lastTranspose = read('phase:transpose',null);
let transpose = !!lastTranspose?.on, shift = 0, transposeOrigin = transpose&&Number.isInteger(lastTranspose.origin) ? lastTranspose.origin : selection.root;
let previousBase=null,previousRows=0;
const padRange=setupPadRange({read,store,noteName,onRemap:updateGrid,status});
let patch = read('phase:current-patch',null) || defaultPatch();
if(!Array.isArray(patch.layers) || patch.layers.length!==2) patch=defaultPatch();
patch.tuning=songTuning;
let captureService, captureJob, extrasCapture, extrasJob, stemService, stemJob;
let ctx, engine, recorder, lab, extras, currentView = 'play', toastTimer, persistTimer;
const chordPads = new Map();   // pad id → midi while a chord preset plays the pads
const held = new Map(), activeNotes = new Map();
const patchSubs = new Set();
const keyLabel = k => names[k.root]+' '+k.scale;
function status(message) {
  $('#status').textContent=message;$('#status').title=message;
  $('#toast').textContent=message; $('#toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,2300);
}

// Listening level for the bass: the live synth and takes playing back both pass through it.
// Recording, saved takes and exports are taken before this point, so it never changes them.
// Everything meets here on its way to the speaker. Below 85% it passes untouched. Above that it bends instead of being chopped off.
let masterIn=null;
function masterOut(){
  if(!masterIn){const N=16385,R=8,k=.6,curve=new Float32Array(N);for(let i=0;i<N;i++){const x=(i/(N-1)*2-1)*R,a=Math.abs(x);curve[i]=a<=k?x:Math.sign(x)*(k+(.99-k)*Math.tanh((a-k)/(.99-k)));}
    masterIn=ctx.createGain();masterIn.gain.value=1/R;const guard=ctx.createWaveShaper();guard.curve=curve;masterIn.connect(guard).connect(ctx.destination);}
  return masterIn;
}
// A phone speaker can't play the lowest octave: it only flaps. In speaker mode those lows are left out, and overtones of
// the same notes are added, which is how the ear finds a bass note on a small speaker. Recordings always keep the full bass.
let lowIn=null,lowSet=null,onSpeaker=read('phase:speaker',true)!==false;
function lowStage(){
  if(!lowIn){
    const G=v=>{const g=ctx.createGain();g.gain.value=v;return g;},F=(type,f,q)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b;};
    lowIn=G(1);const full=G(0),small=G(0),out=masterOut(),h1=F('highpass',95,-5.3),h2=F('highpass',95,2.3);
    lowIn.connect(full).connect(out);lowIn.connect(h1).connect(h2).connect(small);
    const deep=F('lowpass',78,-5.3),deep2=F('lowpass',78,2.3),bend=ctx.createWaveShaper(),up1=F('highpass',150,.1),up2=F('highpass',150,.1),soft=F('lowpass',900,.1),add=G(.9),N=2049,curve=new Float32Array(N);
    for(let i=0;i<N;i++){const x=i/(N-1)*2-1;curve[i]=.6*Math.tanh(9*x)+.7*Math.abs(Math.tanh(4*x));}bend.curve=curve;
    lowIn.connect(deep).connect(deep2).connect(bend).connect(up1).connect(up2).connect(soft).connect(add).connect(small);small.connect(out);
    lowSet=()=>{const t=ctx.currentTime;full.gain.setTargetAtTime(onSpeaker?0:1,t,.02);small.gain.setTargetAtTime(onSpeaker?1:0,t,.02);};
    full.gain.value=onSpeaker?0:1;small.gain.value=onSpeaker?1:0;
  }
  return lowIn;
}
function setSpeaker(on){onSpeaker=!!on;store('phase:speaker',onSpeaker);api.drawLive?.();lowSet?.();}
let bassBus=null,bassLevel=Math.max(0,Math.min(1.5,Number(read('phase:bass-volume',1))));
if(!Number.isFinite(bassLevel))bassLevel=1;
function bassOut(){
  if(!bassBus){bassBus=ctx.createGain();bassBus.gain.value=bassLevel;bassBus.connect(lowStage());}
  return bassBus;
}
// Drones, chords and the beat have their own level, live and in the finished mix.
let droneBus=null,droneLevel=Math.max(0,Math.min(2,Number(read('phase:drone-volume',1))));
if(!Number.isFinite(droneLevel))droneLevel=1;
function droneOut(){
  if(!droneBus){droneBus=ctx.createGain();droneBus.gain.value=droneLevel;droneBus.connect(lowStage());}
  return droneBus;
}
function setDroneVolume(value){
  droneLevel=Math.max(0,Math.min(2,value));extras?.setLevel?.(droneLevel);
  if(droneBus)droneBus.gain.setTargetAtTime(droneLevel,ctx.currentTime,.007);
  store('phase:drone-volume',droneLevel);
  window.dispatchEvent(new CustomEvent('phase-drone-volume',{detail:droneLevel}));
}
function setBassVolume(value){
  bassLevel=Math.max(0,Math.min(1.5,value));
  if(bassBus)bassBus.gain.setTargetAtTime(bassLevel,ctx.currentTime,.007);
  store('phase:bass-volume',bassLevel);
  window.dispatchEvent(new CustomEvent('phase-bass-volume',{detail:bassLevel}));
}
async function audio(soft=false){
  if(!ctx){
    const Context = window.AudioContext || window.webkitAudioContext;
    if(!Context) throw Error('Web Audio is unavailable. Open this page in Safari or Chrome.');
    // Say this is music, so an iPhone plays it even with the ringer switched to silent (iOS 17 and later).
    try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{/* older browsers */}
    // Light mode works out a third fewer points of sound every second, and keeps a little more in hand. Both are fixed when the sound starts.
    const easy=read('phase:light',false)===true;
    try{ctx=new Context(easy?{latencyHint:.05,sampleRate:32000}:{latencyHint:read('phase:steady',true)?.03:'interactive'});}catch{ctx=new Context();}
  }
  // Request resumption inside the initiating gesture on iOS.
  const ready=ctx.state!=='running'?ctx.resume():null;
  if(!engine) {engine=makeEngine(ctx,bassOut());engine.setPatch(patch);}
  if(ready&&soft)ready.catch(()=>{});
  if(ready&&!soft){
    // A phone can hold the sound back (a call, Siri, another app). Never wait on it forever.
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    await Promise.race([ready.catch(()=>{}),wait(1200)]);
    if(ctx.state!=='running'){await Promise.race([Promise.resolve(ctx.suspend?.()).then(()=>ctx.resume()).catch(()=>{}),wait(900)]);}
    if(ctx.state!=='running')throw Error('Your phone has paused the sound. Tap again to wake it. If it stays quiet, close and reopen the app.');
  }
  warmCapture();warmExtras();
  return engine;
}
// Ready before the first take, so its opening isn't missed.
let captureIsWarm=false;
function warmCapture(){if(ctx&&engine&&!captureJob){captureJob=import('./capture.js').then(m=>m.createCapture(ctx,engine.analyser)).catch(()=>null);void captureJob.finally(()=>{captureIsWarm=true;});}}
function warmExtras(){if(ctx&&extras&&!extrasJob)extrasJob=Promise.resolve().then(()=>Promise.all([import('./capture.js'),extras.output()])).then(([m,node])=>m.createCapture(ctx,node,48*1024*1024)).catch(()=>null).then(c=>{if(!c)extrasJob=null;return c;});warmStems();}
// Which recorder the voices use. If one run comes back empty, the next one uses the backup.
let stemBackup=read('phase:backup-recorder',false)===true;
function warmStems(){if(ctx&&extras&&!stemJob)stemJob=Promise.resolve().then(()=>Promise.all([import('./stems.js'),extras.parts()])).then(([m,parts])=>m.createStems(ctx,parts,0,stemBackup)).catch(()=>null).then(c=>{if(!c)stemJob=null;return c;});}
function recordEvent(e){if(ctx){const x={hand:e.time==null,time:ctx.currentTime,...e};recorder?.hear?.(x);recorder?.event(x);}}
// The idea catcher keeps the last minute of drones, chords and arps in memory. Synth notes are remembered as notes.
let ideaJob,ideaStems;
function warmIdeas(){if(ctx&&extras&&!ideaStems)ideaStems=Promise.all([import('./stems.js'),extras.parts()]).then(([m,parts])=>m.createStems(ctx,parts,42,stemBackup)).then(async c=>{if(c&&!await c.start()){ideaStems=null;return null;}return c;}).catch(()=>{ideaStems=null;return null;});
  if(ctx&&extras&&!ideaJob)ideaJob=Promise.all([import('./capture.js'),extras.output()]).then(([m,node])=>m.createCapture(ctx,node,15*1024*1024)).then(async c=>{if(c&&!await c.start()){ideaJob=null;return null;}return c;}).catch(()=>{ideaJob=null;return null;});}
// One undo for everything you make: synth, arps and drones. It starts once they are all here.
let undoer=null;
// While a knob is moving, the sound gets one update every 25 ms. The last one always lands.
let pushTimer=0,pushedAt=0,pushedAs='';
function sendPatch(){clearTimeout(pushTimer);pushTimer=0;pushedAt=performance.now();if(movingPatch)return;engine?.setPatch(patch);recordEvent({type:'patch',patch:clone(patch)});}
function pushPatch(){const as=patch.name+patch.layers.map(l=>l.name+l.enabled+l.waveform).join(),wait=25-(performance.now()-pushedAt);if(as!==pushedAs||wait<=0){pushedAs=as;sendPatch();}else if(!pushTimer)pushTimer=setTimeout(sendPatch,wait);}
function setPatch(next){
  if(!next || !Array.isArray(next.layers) || next.layers.length!==2) return;
  // One tempo for everything: whatever a sound was saved at, it runs at the tempo you are in.
  patch=lockPatch(clone(next),+next.bpm||100);patch.bpm=masterTempo(+next.bpm||100);patch.tuning=songTuning;undoer?.note('synth');
  // While moves run they add their own values on top a moment later.
  if(!movingPatch)pushPatch();
  clearTimeout(persistTimer);persistTimer=setTimeout(()=>store('phase:current-patch',patch),250);
  updateVoicePicker();
  for(const fn of patchSubs) fn(clone(patch));
  window.dispatchEvent(new CustomEvent('phase-history'));
}
// Moves play the synth's controls without touching the sound you set.
let movingPatch=null;
function movePatch(next){
  if(!next&&!movingPatch)return;movingPatch=next?{...clone(next),tuning:songTuning}:null;
  engine?.setPatch(movingPatch||patch);recordEvent({type:'patch',patch:clone(movingPatch||patch)});
}
let jam=read('phase:jam-tempo',null);if(!(jam>=30&&jam<=300))jam=null;
// Echoes and tempo-locked wobbles in the synth sound follow along.
const followTempo=()=>{const v=api.songTempo();if(v>0&&Math.abs((patch.bpm||0)-v)>.004)api.setTempo(v);};
function masterTempo(or){const v=recorder?api.songTempo():0;return v>=20&&v<=400?v:or;}
const api = {
  synthTap:()=>engine?.analyser||null,songTap:()=>recorder?.songTap?.()||null,
  movePatch,soundPatch:()=>clone(movingPatch||patch),
  isMuted:()=>strikes.active('mute'),
  endSinglePass:()=>{extras?.arpCut('pass');releaseNotes();engine?.mute();},
  audio, captureWarm:()=>captureIsWarm, ctx:()=>ctx, masterOut, heldCount:()=>held.size, bassOut, bassVolume:()=>bassLevel, setBassVolume, droneOut, droneVolume:()=>droneLevel, setDroneVolume, getPatch:()=>clone(patch), setPatch,status,showCount,
  key:(root,scale)=>setKey(typeof root==='object'?root:{root,scale}),
  useKey:(root,scale)=>setKey(typeof root==='object'?root:{root,scale}),
  getKey:()=>({...selection}),
  startLiveCapture:async()=>{
    api.adjustments.stop();
    await Promise.all([(async()=>{try {
      const live=await audio();
      warmCapture();
      captureService=await captureJob;await captureService?.start();
    } catch {captureService=null;}})(),(async()=>{try {
      warmExtras();
      extrasCapture=extrasJob?await extrasJob:null;await extrasCapture?.start();
    } catch {extrasCapture=null;}})(),(async()=>{try {
      await audio();warmStems();stemService=stemJob?await stemJob:null;await stemService?.start();
    } catch {stemService=null;}})()]);
  },
  stopLiveCapture:()=>{captureService?.stop();extrasCapture?.stop();stemService?.stop();},
  // Every drone, arp, the chords and the beat, each by itself.
  getStems:(start,duration,keep)=>stemService?.slice(start,duration,keep)??Promise.resolve(null),
  getLiveCapture:(start,duration)=>captureService?.slice(start,duration)??Promise.resolve(null),
  // Drones, chords and the beat are captured on their own bus so a take can carry them.
  extrasSounding:()=>!!extras,   // always look. What turns out silent is dropped later
  wasSounding:t0=>!!extras?.sounding?.(t0),
  recorderKind:()=>stemService?stemService.kind:'none',
  // Something played and nothing was caught: use the other recorder from now on.
  captureFailed(){stemBackup=!stemBackup;store('phase:backup-recorder',stemBackup);stemJob=null;stemService=null;ideaStems=null;warmStems();},
  async getExtrasCapture(start,duration){
    const stems=stemService,whole=await extrasCapture?.slice(start,duration,{patch:true,least:.9}).catch(()=>null)??null;if(whole)return whole;
    return await stems?.mix(start,duration).catch(()=>null)??await extrasCapture?.slice(start,duration,{patch:true,least:.01}).catch(()=>null)??null;
  },
  getSettings:()=>({key:{...selection},transpose,transposeOrigin,shift,range:padRange.snapshot(),tuning:songTuning}),
  restoreSettings:s=>{
    if(!s?.key)return;
    songTuning=clamp(Number(s.tuning)||0,-100,100);$('#tuning').value=songTuning;
    store('phase:tuning',songTuning);patch.tuning=songTuning;engine?.setPatch(patch);
    transpose=!!s.transpose;transposeOrigin=boundedRoot(s.transposeOrigin,s.key.root);
    shift=0;$('#transpose').checked=transpose;padRange.restore(s);setKey(s.key);
  },
  setTempo:bpm=>{if(jam!=null&&recorder&&api.songTempo()===jam)bpm=jam;if(Number.isFinite(+bpm)&&+bpm>=20&&+bpm<=400&&patch.bpm!==+bpm){patch.bpm=+bpm;engine?.setPatch(patch);}},
  // While practising slowly, arps, drones, beats and the click slow down with the song.
  songTempo:()=>{const t=recorder?.trackInfo();if(jam!=null&&!(t?.playing||t?.recording||t?.auditioning))return jam;return t?t.tempo*(t.practice||1):patch.bpm;},
  // A tempo of your own, for when the song isn't playing. A recording always keeps its own.
  jam:()=>jam,setJam(v){jam=Number.isFinite(v)&&v>=30&&v<=300?v:null;store('phase:jam-tempo',jam);followTempo();window.dispatchEvent(new CustomEvent('phase-tempo'));},
  scaleSteps:()=>[...scales[selection.scale]],
  view: name=>show(name),
  livePlay:e=>{if(!engine)return;if(e.type==='on')engine.on(e.id,e.midi,e);else if(e.type==='off')engine.off(e.id,undefined,e.fade);else if(e.type==='slide')engine.slide(e.id,e.midi);},
  subscribePatch:fn=>{patchSubs.add(fn);return ()=>patchSubs.delete(fn)},
  undo:()=>undoer?.undo(), redo:()=>undoer?.redo(), undoLine:chip=>undoer?.line(chip)||document.createElement('span'), undoNote:k=>undoer?.note(k), undoHush:k=>undoer?.hush(k), undoList:()=>undoer?.open(),
  canUndo:()=>!!undoer?.canUndo(), canRedo:()=>!!undoer?.canRedo()
};
api.adjustments = editPreviews(api, () => {
  const tape=recorder?.trackInfo();
  return !held.size && !tape?.recording && !tape?.auditioning && !api.isMuted?.();
});
addEventListener('phase-for-song',()=>setTimeout(()=>{if(document.activeElement?.tagName==='SELECT')return;updateVoicePicker();window.dispatchEvent(new CustomEvent('phase-history'));},0));
function updateVoicePicker(){
  const picker=$('#voice'), saved=savedVoices();picker.querySelector('[data-now]')?.remove();
  const signature=JSON.stringify([saved.map(v=>[v.name,v.when]),picksOf('synth'),songRefs('synth'),orderNow()]);
  if(picker.dataset.signature!==signature){
    picker.replaceChildren(...voiceOptions('f',saved),new Option('📁 Browse sounds…','browse'),new Option('💾 Save or load…','save'));picker.dataset.signature=signature;
  }
  const userIndex=saved.findIndex(v=>v.name===patch.name);
  const factoryIndex=isRetired(patch.name)?-1:presets.findIndex(v=>v.name===patch.name);
  let isSaved=userIndex>=0 && (patch.voiceOrigin==='saved' || factoryIndex<0);
  if(userIndex>=0 && factoryIndex>=0 && !patch.voiceOrigin){
    // An older patch may share a name with a factory voice. Identify its saved sound
    // by the actual layers; explicit recalls in this version preserve their origin.
    isSaved=JSON.stringify(saved[userIndex].layers)===JSON.stringify(patch.layers);
  }
  if(isSaved || factoryIndex>=0){
    picker.querySelector('[value="current"]')?.remove();picker.value=isSaved?'s'+userIndex:'f'+factoryIndex;
  }else{
    let temp=picker.querySelector('[value="current"]');
    if(!temp){temp=new Option('','current');picker.add(temp);}
    temp.textContent=patch.name||'Custom voice';picker.value='current';
  }
  // The sound you have on also sits first, so the menu opens at the top with your favorites in view.
  const on=picker.selectedOptions[0];if(on&&picker.selectedIndex>0){const top=new Option(on.textContent,on.value);top.dataset.now='1';if(on.dataset.savedName)top.dataset.savedName=on.dataset.savedName;picker.prepend(top);picker.selectedIndex=0;}
}
// A note you are holding finishes in its own sound. The next one uses the new sound.
let nextVoice=null;
function wearVoice(p){if(currentView==='play')extras?.voicePicked?.(p.name);if(kept.size&&[...held.keys()].every(id=>kept.has(id))){const on=[...held.values()].map(x=>x.midi);nextVoice=null;dropKept();setPatch(p);on.forEach(keepOn);}else if(held.size){nextVoice=p;status('Next note: '+p.name);}else{nextVoice=null;setPatch(p);}}
function takeNextVoice(){if(!nextVoice)return;const p=nextVoice;nextVoice=null;for(const id of [...held.keys()])stopNote(id);setPatch(p);}
// Go to another voice and back, and it is still the way you set it.
let leftVoices=read('phase:left-synth',{});
function stashVoice(){const r=refNow();if(!r)return;if(library?.edited()){delete leftVoices[r];leftVoices[r]=clone(patch);const all=Object.keys(leftVoices);if(all.length>24)delete leftVoices[all[0]];}else delete leftVoices[r];store('phase:left-synth',leftVoices);}
// A sound you saved always comes on exactly as you saved it. What you changed after that is offered, never put on by itself.
function backTo(ref,fresh){const mine=ref!==refNow()&&leftVoices[ref];stashVoice();if(!mine){fresh();return;}if(ref[0]==='s'){const mod=clone(mine);fresh();extras?.nudge?.('“'+ref.slice(2)+'” is on, as you saved it. You had changed it since.',[['↩ Use my changes',()=>{api.newStep?.();wearVoice({...mod,bpm:api.songTempo()});}]],15000);return;}wearVoice({...clone(mine),bpm:api.songTempo()});extras?.nudge?.('“'+ref.slice(2)+'” is back the way you left it.',[['↺ Start it fresh',()=>{delete leftVoices[ref];store('phase:left-synth',leftVoices);fresh();}]]);}
const refNow=()=>{const p=nextVoice||patch,s=savedVoices().some(v=>v.name===p.name),f=(!isRetired(p.name)||picksOf('synth').includes('f:'+p.name))&&presets.some(v=>v.name===p.name);return s&&(p.voiceOrigin==='saved'||!f)?'s:'+p.name:f?'f:'+p.name:'';};
// In Build, another sound only comes on once you say so.
function saveNow(){const list=savedVoices(),name=copyName(patch.name||'My sound',[...list.map(v=>v.name),...presets.map(v=>v.name)]);if(replaceVoices([{...clone(patch),name,voiceOrigin:'saved',when:Date.now()},...list])===false){status('This phone has no room to save it.');return false;}status('Saved “'+name+'”.');return true;}
async function sureSynth(to){if(!inBuild()||to===patch.name)return true;return askSwitch({what:'Switch the synth sound?',from:patch.name||'Your sound',to,save:library?.edited()?saveNow:null});}
function pickVoice(ref){const name=ref.slice(2),v=ref[0]==='s'?savedVoices().find(x=>x.name===name):null;if(ref[0]==='s'&&!v){status('That sound is gone.');return;}backTo(ref,()=>wearVoice(v?{...clone(v),voiceOrigin:'saved'}:makeFactoryPatch(name,api.songTempo())));}
// ◂ and ▸ go through your picks. With none yet, they go through the whole menu.
// ☆ beside the voice: the sound you have on goes to the top of the menu.
function starNow(){
  let ref=refNow();if(!ref||library?.edited()){const list=savedVoices(),name=copyName(patch.name||'My sound',[...list.map(v=>v.name),...presets.map(v=>v.name)]);if(replaceVoices([{...clone(patch),name,voiceOrigin:'saved',when:Date.now()},...list])===false){status('This phone has no room to save it.');return;}setPatch({...patch,name,voiceOrigin:'saved'});ref='s:'+name;}
  const list=picksOf('synth'),on=list.includes(ref);setPicks('synth',on?list.filter(r=>r!==ref):[...list,ref]);status(on?'“'+ref.slice(2)+'” is out of your favorites.':'★ “'+ref.slice(2)+'” is at the top of the Voice menu now.');
}
function stepVoice(d){
  const known=r=>r[0]==='s'?savedVoices().some(v=>v.name===r.slice(2)):presets.some(v=>v.name===r.slice(2)),picks=picksOf('synth').filter(known),list=picks.length?picks:[...new Set([...document.querySelectorAll('#voice optgroup option')].map(o=>{const i=+o.value.slice(1);return o.value[0]==='s'?'s:'+savedVoices()[i]?.name:'f:'+presets[i]?.name;}))];
  if(!list.length)return;const i=list.indexOf(refNow()),to=list[i<0?(d>0?0:list.length-1):(i+d+list.length)%list.length];backTo(to,()=>pickVoice(to));if(!nextVoice)status((picks.length?'Pick '+(list.indexOf(to)+1)+' of '+list.length+' · ':'')+to.slice(2));
}
$('#voice').addEventListener('change', e=>{
  const picker=e.target,v=picker.value;
  if(v==='save'){updateVoicePicker();api.library('synth');return;}if(v==='browse'){updateVoicePicker();api.sounds('synth');return;}
  if(v[0]==='s'){
    const voice=savedVoices().find(item=>item.name===picker.selectedOptions[0]?.dataset.savedName);
    if(voice)void sureSynth(voice.name).then(ok=>{if(ok)backTo('s:'+voice.name,()=>wearVoice({...voice,voiceOrigin:'saved'}));else{updateVoicePicker();window.dispatchEvent(new CustomEvent('phase-history'));}});
  }else if(v[0]==='f'){
    const voice=presets[Number(v.slice(1))];if(!voice)return;
    void sureSynth(voice.name).then(ok=>{if(ok)backTo('f:'+voice.name,()=>wearVoice(makeFactoryPatch(voice.name,api.songTempo())));else{updateVoicePicker();window.dispatchEvent(new CustomEvent('phase-history'));}});
  }else return;
  if(!nextVoice)api.adjustments?.preview();
});
window.addEventListener('phase-library',updateVoicePicker);
window.addEventListener('storage',updateVoicePicker);

function clearPad(id){
  const old=activeNotes.get(id);activeNotes.delete(id);
  if(old!=null && ![...activeNotes.values()].includes(old)){
    const pad=$('#pads [data-midi="'+old+'"]');
    pad?.classList.remove('down');pad?.setAttribute('aria-pressed','false');
  }
}
function light(id,midi){
  clearPad(id);activeNotes.set(id,midi);
  const pad=$('#pads [data-midi="'+midi+'"]');pad?.classList.add('down');pad?.setAttribute('aria-pressed','true');
  $('#status').textContent=noteName(midi);
}
function chordPad(midi){
  if(!extras?.chordActive())return false;
  return extras.chordZone(Math.floor((midi-gridBase())/12));
}
function startNote(id,midi,plain=false){
  if(recorder?.inputLocked?.())return;
  if(strikes.active('mute'))return;
  if(pushTimer)sendPatch();takeNextVoice();used('synth',refNow());extras?.keepPlayed();api.adjustments?.stop();
  if(chordPads.has(id)){extras?.chordUp(id);chordPads.delete(id);}
  if(chordPad(midi)){
    const begin=()=>{chordPads.set(id,midi);light(id,midi);extras.chordDown(id,midi);};
    if(engine&&ctx.state==='running')begin();else audio().then(begin).catch(err=>status(err.message));
    if(!extras.chordWithBass())return;
  }
  if(!plain&&extras?.arpActive()&&!['synth','live'].includes(document.body.dataset.view)){
    if(arpPads.has(id)){arpPads.delete(id);clearPad(id);}
    arpPads.add(id);light(id,midi);
    const begin=()=>{if(arpPads.has(id))extras.arpDown(id,midi);};
    if(engine&&ctx.state==='running')begin();else audio().then(begin).catch(err=>{stopNote(id);status(err.message);});
    return;
  }
  if(held.has(id)){const stays=kept.has(id);stopNote(id);if(stays)kept.add(id);}
  const entry={midi,started:false,ghost:strikes.active('ghost'),accent:strikes.active('accent')};
  held.set(id,entry);light(id,midi);
  const play=e=>{
    if(held.get(id)!==entry)return;
    const event={type:'on',id,midi:entry.midi,ghost:entry.ghost,accent:entry.accent,fresh:true,late:extras?.offBeat?.()||0};
    e.on(id,entry.midi,event);entry.started=true;recordEvent(event);extras?.noteStruck(id,entry.midi);if(!/^kept/.test(id))extras?.synthPlayed?.(entry.midi);
  };
  if(engine && ctx.state==='running'){play(engine);return;}
  audio().then(play).catch(err=>{stopNote(id);status(err.message);});
}
// Arpeggio notes are real notes: they play through your voice and go into the take at their exact time.
const arpPads=new Set();let arpSerial=0;
// fade: this note is the last one, and takes that long to die away.
// own: the arp's own voice, when it isn't the synth's. Those notes are captured as sound beside the drones, not as notes in the take.
function playArp(midi,at,length,fade=null,own=null,accent=false,soft=null){
  if(!engine||(!own&&recorder?.inputLocked?.())||strikes.active('mute'))return null;
  const id='arp'+(++arpSerial),on={type:'on',id,midi,ghost:strikes.active('ghost'),accent:accent||strikes.active('accent'),...(soft!=null?{soft}:{})},end=at+length;
  if(own){own.on(id,midi,on,at);own.off(id,end,fade);extras?.noteStruck(id,midi,at,length+(fade||0)*.4);return {end,ring(s){own.ring(id,s);}};}
  engine.on(id,midi,on,at);engine.off(id,end,fade);const off={type:'off',id,...(fade!=null?{fade}:{})};
  const send=(e,time)=>setTimeout(()=>recordEvent({...e,time}),Math.max(0,(time-ctx.currentTime)*1000));
  send(on,at);send(off,end);extras?.noteStruck(id,midi,at,length+(fade||0)*.4);
  return {end,ring(s){engine?.ring(id,s);off.fade=s;}};
}
// Hold: what you tap goes on after you let go. The next tap takes over, and the same pad again stops it.
const kept=new Set(),presses=new Map();let pressCount=0;
function dropKept(){for(const id of [...kept])stopNote(id);}
function keepOn(midi){const id='kept'+(++pressCount);startNote(id,midi,true);if(held.has(id))kept.add(id);}
// A held synth and a held arp, side by side: each one stays where it is, or goes along with what you play on the other.
const synthWay=()=>extras?.holdWays?.().synth||'stay';let synthHome=null;
// The same note name as midi, in the octave nearest home.
const nearHome=(home,midi)=>home+((midi-home)%12+18)%12-6;
function carry(id,to){
  const e=held.get(id);if(!e||e.midi===to)return;const sings=patch.layers.some(l=>l.enabled!==false&&(l.sustain??1)>.06);e.midi=to;light(id,to);if(!e.started)return;
  if(sings){engine.slide(id,to);recordEvent({type:'slide',id,midi:to});return;}
  engine.off(id);recordEvent({type:'off',id});const on={type:'on',id,midi:to,ghost:false,accent:false,late:extras?.offBeat?.()||0};engine.on(id,to,on);recordEvent(on);
}
// The arp went to this note, or stopped (null).
function arpWent(midi){
  if(synthWay()!=='follow')return;if(midi==null){dropKept();extras?.drawHold();api.liveFollow?.(null);return;}
  const ids=[...kept].filter(id=>held.has(id));if(ids.length){const low=Math.min(...ids.map(id=>held.get(id).midi));synthHome??=low;const by=nearHome(synthHome,midi)-low;for(const id of ids)carry(id,held.get(id).midi+by);}
  api.liveFollow?.(midi);
}
function pressPad(pointer,midi){
  liftPad(pointer);
  if(kept.size&&!(extras?.arpActive()&&synthWay()!=='turn')&&![...held.keys(),...chordPads.keys()].some(id=>!kept.has(id))){
    const on=new Set([...kept].map(id=>held.get(id)?.midi??chordPads.get(id))),same=on.size===1&&on.has(midi)&&!extras?.arpActive();dropKept();if(same){extras?.drawHold();return;}
  }
  const id='pad'+pointer+'-'+(++pressCount);presses.set(pointer,id);startNote(id,midi);
}
function liftPad(pointer){
  const id=presses.get(pointer);if(!id)return;presses.delete(pointer);
  if(extras?.stage.latched()&&!arpPads.has(id)&&(held.has(id)||chordPads.has(id))){if(!kept.size)synthHome=null;kept.add(id);extras.drawHold();}else stopNote(id);
}
function stopNote(id){
  kept.delete(id);
  if(arpPads.has(id)){arpPads.delete(id);extras?.arpUp(id);clearPad(id);}
  if(chordPads.has(id)){extras?.chordUp(id);chordPads.delete(id);}
  if(held.get(id)?.started){engine?.off(id);recordEvent({type:'off',id});extras?.noteEnded(id);}
  held.delete(id);clearPad(id);if(nextVoice&&!held.size)takeNextVoice();
}
function moveNote(id,midi){
  if(chordPads.has(id)){if(chordPads.get(id)!==midi)startNote(id,midi);return;}
  if(arpPads.has(id)){if(activeNotes.get(id)!==midi){light(id,midi);extras.arpDown(id,midi);}return;}
  const entry=held.get(id);if(!entry||entry.midi===midi)return;
  if(entry.ghost || entry.accent!==strikes.active('accent') || entry.ghost!==strikes.active('ghost')){
    startNote(id,midi);return;
  }
  entry.midi=midi;light(id,midi);
  if(entry.started){engine.slide(id,midi);recordEvent({type:'slide',id,midi});extras?.noteStruck(id,midi);if(!kept.has(id))extras?.synthPlayed?.(midi);}
}
function releaseNotes(butHeld=false){
  for(const id of [...new Set([...held.keys(),...chordPads.keys(),...arpPads])])if(!butHeld||!kept.has(id))stopNote(id);
}
function releaseInputs(butHeld=false){
  releaseNotes(butHeld);strikes.releaseFingers();
}
function silence(){
  api.adjustments?.stop();
  extras?.arpCut('mute');releaseNotes();extras?.roomClear();engine?.mute();recordEvent({type:'mute'});$('#status').textContent='Muted';
}
function setKey(k){
  const root=Number(k.root),scale=String(k.scale||'minor').toLowerCase();
  if(!Number.isInteger(root)||root<0||root>11||!Object.hasOwn(scales,scale))return;
  selection={root,scale};
  if(transpose)shift=((root-transposeOrigin+18)%12)-6;
  // The last key you used is the one the app opens with.
  store('phase:key',selection);store('phase:transpose',{on:transpose,origin:transposeOrigin});
  updateGrid();$('#key-root').value=root;$('#key-scale').value=scale;
  $('#keys').textContent=keyLabel(selection)+(transpose?' ↗':'');
  savedKeys.reflectSelection();
  window.dispatchEvent(new CustomEvent('phase-key',{detail:{...selection}}));
}
function boundedRoot(value,fallback) {
  return Number.isInteger(value)&&value>=0&&value<12?value:clamp(Number(fallback)||0,0,11);
}
// The lowest pad. While the pads play the arp they show the notes you hear: its octave, nothing too low, and wherever a held arp has gone.
function gridBase(){
  let base=padRange.soundingBase(shift);if(!extras?.padLift)return base;const most=128-12*padRange.rows;while(base<extras.padFloor())base+=12;base+=extras.padLift();while(base<extras.padFloor())base+=12;while(base<0)base+=12;while(base>most)base-=12;
  const at=extras.padNote();if(at!=null&&![...held.keys(),...arpPads].length){while(at<base&&base>=12)base-=12;while(at>=base+12*padRange.rows&&base+12<=most)base+=12;}
  return base;
}
let padsLift=0;
let gridShift=0;
function updateGrid(){
  const grid=$('#pads'),rows=padRange.rows,base=gridBase();
  if(rows===previousRows&&previousBase!=null&&base!==previousBase){
    // Transposed key change while a pad is held: the held note glides to its new pitch instead of cutting out.
    // A note on Hold only moves with the key. Switching to the arp, or another octave of pads, leaves it alone.
    const all=base-previousBase,key=shift-gridShift;
    for(const [id,entry] of held){
      const moved=kept.has(id)?key:all;if(!moved)continue;entry.midi+=moved;activeNotes.set(id,entry.midi);
      if(entry.started){engine?.slide(id,entry.midi);recordEvent({type:'slide',id,midi:entry.midi});}
    }
    previousBase=base;
    grid.setAttribute('aria-label',rows+' octave chromatic note grid, '+noteName(base)+' to '+noteName(base+rows*12-1));
  }
  // An arp under your finger goes along when its octave changes.
  const lift=extras?.padLift?.()||0,by=lift-padsLift;padsLift=lift;
  if(by&&rows===previousRows&&arpPads.size&&![...held.keys()].some(id=>!kept.has(id))&&!chordPads.size){
    for(const id of arpPads)activeNotes.set(id,activeNotes.get(id)+by);previousBase=base;
    grid.setAttribute('aria-label',rows+' octave chromatic note grid, '+noteName(base)+' to '+noteName(base+rows*12-1));
  }
  if(base!==previousBase||rows!==previousRows){
    releaseNotes(true);
    while(grid.children.length>12*rows)grid.lastElementChild.remove();
    while(grid.children.length<12*rows)grid.append(createPad(grid.children.length));
    grid.style.setProperty('--octave-rows',rows);
    grid.style.setProperty('--portrait-rows',rows*2);
    grid.setAttribute('aria-label',rows+' octave chromatic note grid, '+noteName(base)+' to '+noteName(base+rows*12-1));
    previousBase=base;previousRows=rows;
  }
  [...grid.children].forEach((pad,i)=>{
    const midi=base+(rows-1-Math.floor(i/12))*12+i%12,pc=(midi-selection.root+120)%12;
    pad.dataset.midi=midi;pad.textContent=noteName(midi);
    pad.setAttribute('aria-label',noteName(midi));pad.classList.toggle('root',pc===0);
    pad.classList.toggle('inkey',scales[selection.scale].includes(pc));
    const on=[...activeNotes.values()].includes(midi);pad.classList.toggle('down',on);pad.setAttribute('aria-pressed',String(on));
  });
  padRange.showExtent(base);gridShift=shift;
}
function createPad(i){
  const pad=document.createElement('button');pad.type='button';pad.className='pad';
  pad.onpointerdown=e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    e.preventDefault();
    try{pad.setPointerCapture?.(e.pointerId);}catch{/* The touch has already ended. */}
    pressPad(e.pointerId,Number(pad.dataset.midi));
  };
  pad.onpointermove=e=>{const id=presses.get(e.pointerId);if(!held.has(id)&&!chordPads.has(id)&&!arpPads.has(id))return;
    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('.pad');
    if(hit)moveNote(id,Number(hit.dataset.midi));
  };
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>liftPad(e.pointerId);
  pad.onclick=e=>{if(e.detail===0 && !e.pointerType){const id='access'+i;startNote(id,Number(pad.dataset.midi));setTimeout(()=>stopNote(id),180)}};
  return pad;
}
const strikes=setupStrikeControls({
  bank:$('.strike-bank'),settings:$('#strike-settings'),savedModes:read('phase:strike-modes',{}),
  saveModes:modes=>store('phase:strike-modes',modes),
  onChange(name,active){
    if(active&&name==='mute'){silence();return;}
    if(active){
      // A strike on an already held pad plays a fresh attack and remains an
      // ordinary editable note in the take. Lifting the modifier adds no hit.
      for(const [id,entry] of [...held])startNote(id,entry.midi);
    }
    if(!held.size){
      const armed=['ghost','accent'].filter(n=>strikes.active(n));
      $('#status').textContent=strikes.active('mute')?'Muted':armed.length?'Tap a pad · '+armed.join(' + '):'Tap a pad to play';
    }
  }
});
document.addEventListener('contextmenu',e=>{if(e.target.closest('.playdeck,.transport,.favorites'))e.preventDefault()});
const keymap={KeyZ:0,KeyS:1,KeyX:2,KeyD:3,KeyC:4,KeyV:5,KeyG:6,KeyB:7,KeyH:8,KeyN:9,KeyJ:10,KeyM:11,KeyQ:12,Digit2:13,KeyW:14,Digit3:15,KeyE:16,KeyR:17,Digit5:18,KeyT:19,Digit6:20,KeyY:21,Digit7:22,KeyU:23};
document.addEventListener('keydown',e=>{
 if(currentView!=='play'||document.querySelector('dialog[open]')||e.target.closest?.('select,input,textarea')||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code in keymap&&keymap[e.code]<padRange.rows*12){e.preventDefault();startNote(e.code,gridBase()+keymap[e.code]);}
 if(e.code==='Escape')silence();
});
document.addEventListener('keyup',e=>{if(held.has(e.code)||arpPads.has(e.code))stopNote(e.code)});
document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.closest?.('input,textarea,[contenteditable]'))return;
  const key=e.key.toLowerCase();
  if(key==='z'){e.preventDefault();e.shiftKey?api.redo():api.undo();}
  else if(key==='y'){e.preventDefault();api.redo();}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInputs()});
// Nothing waits for a timer when the app is put away.
for(const [target,type] of [[document,'visibilitychange'],[window,'pagehide']])target.addEventListener(type,()=>{clearTimeout(persistTimer);store('phase:current-patch',patch);});
window.addEventListener('blur',releaseInputs);

function show(name){
  if(name==='lab')name='song';
  if(!['play','live','song','synth','arp','drones','takes','learn','manual'].includes(name))return;
  // A synth on Hold keeps going between Play and Build, so you can shape it while it sounds.
  if(document.body.dataset.view==='live'&&name!=='live'&&extras?.stage.latched())for(const id of api.liveHands?.()||[])if(held.has(id)){if(!kept.size)synthHome=null;kept.add(id);}
  releaseInputs(['play','live','song','synth','arp','drones'].includes(name));
  if(name==='live')api.liveTake?.([...kept].filter(id=>held.has(id)).map(id=>[id,held.get(id).midi]),()=>kept.clear());
  currentView=name;document.body.dataset.view=name;document.querySelectorAll('.screen').forEach(p=>p.hidden=p.id!==name);
  document.querySelectorAll('[data-tab]').forEach(b=>{const active=b.dataset.tab===name;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  {const on=['song','synth','arp','drones'].includes(name),b=$('#build-tab');b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
  try{localStorage.setItem('phase:view',JSON.stringify(name));}catch{/* private mode */}
  window.dispatchEvent(new CustomEvent('phase-tab',{detail:name}));
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>show(b.dataset.tab));
Object.assign(api,{refNow,suggest:(who,quiet)=>extras.suggest(who,quiet),droneArpFrom:i=>extras.droneArpFrom(i),droneSeats:()=>extras?.seats?.()||[],takeSounds:()=>recorder?.takeSounds?.()||[],quickSaveArp:()=>extras.quickSaveArp(),playPhrase:()=>extras.playPhrase(),soundSwitch:on=>extras.soundSwitch(on),arpSound:()=>extras.arpSound(),arpMenu:(two,start)=>extras.arpMenu(two,start),arpQuick:place=>extras.arpQuick(place),saveArp:()=>extras.saveArpBox(),starNow,justPlay:()=>recorder?.justPlay().catch(e=>status(e.message)),edited:()=>library.edited(),pickVoice,sureSynth,stepVoice,refNow,tossSound:ref=>soundsBox?.toss(ref),newStep:()=>undoer?.newStep(),playNote:startNote,slideNote:moveNote,endNote:stopNote,trackNow:()=>recorder?.trackInfo(),rollSynth:()=>extras?.suggest('synth'),takeApart:()=>extras?.open('soundlab')});
setupSynthScreen($('#synth-content'),api);
for(const [btn,method] of [['#rec','quickRecord'],['#back-play','quickPlay'],['#keep','quickKeep'],['#approve','approve']])
  $(btn).onclick=async()=>{try{await recorder[method]();}catch(err){status(err.message)}};
for(const [i,n] of names.entries())$('#key-root').add(new Option(n,i));
fillScales($('#key-scale'));
$('#key-root').onchange=$('#key-scale').onchange=()=>setKey({root:$('#key-root').value,scale:$('#key-scale').value});
$('#transpose').onchange=e=>{transpose=e.target.checked;transposeOrigin=selection.root;shift=0;setKey(selection)};
const savedKeys=setupSavedKeys({names,scales,keyLabel,selected:()=>selection,switchKey:setKey});
$('#save-key').onclick=()=>{
  $('#key-feedback').textContent=store('phase:key',selection) ? keyLabel(selection)+' saved as your opening key.' : 'Could not save the opening key on this device.';
};
const tuningField=numberField({label:'Song tuning in cents',min:-100,max:100,step:1,value:songTuning,
  onCommit:cents=>{songTuning=cents;store('phase:tuning',cents);setPatch(patch);api.adjustments.preview();}});
tuningField.id='tuning';$('#tuning').replaceWith(tuningField);
$('#reference').onclick=async()=>{try{api.adjustments.stop();await audio();const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
  osc.frequency.value=110*2**(songTuning/1200);gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.12,t+.012);gain.gain.setValueAtTime(.12,t+.6);gain.gain.linearRampToValueAtTime(0,t+.65);
  osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+.66);osc.onended=()=>{osc.disconnect();gain.disconnect();};}catch(e){status(e.message);}};
$('#keys').onclick=()=>$('#key-dialog').showModal();
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
const mirror=read('phase:mirror',false);$('#mirror').checked=mirror;$('.playdeck').classList.toggle('mirror',mirror);
$('#mirror').onchange=e=>{$('.playdeck').classList.toggle('mirror',e.target.checked);store('phase:mirror',e.target.checked)};
const defaultPins=[
 {layer:0,key:'cutoff',label:'A · Brightness (Hz)',min:60,max:12000,step:10},
 {layer:0,key:'release',label:'A · Release (s)',min:.005,max:3,step:.005},
 {layer:0,key:'glide',label:'A · Glide (s)',min:0,max:.8,step:.005},
 {layer:1,key:'level',label:'B · Layer level',min:0,max:1,step:.01}
];
function drawPins(){
  const box=$('#pin-fields');box.replaceChildren();
  for(const pin of patch.pins?.length?patch.pins:defaultPins){
    if(!pin || !patch.layers[pin.layer] || !(pin.key in patch.layers[pin.layer]))continue;
    const label=pin.label||pin.key, line=document.createElement('div');
    line.className='pin-control';line.append(label);
    const slider=document.createElement('input');
    slider.type='range';slider.min=pin.min;slider.max=pin.max;slider.step=pin.step;
    slider.value=patch.layers[pin.layer][pin.key];slider.setAttribute('aria-label',label);
    const change=value=>{const p=clone(patch);p.layers[pin.layer][pin.key]=value;setPatch(p);};
    const preview=()=>api.adjustments.preview(undefined,{glide:pin.key==='glide',alternate:pin.key==='altPan'});
    const field=numberField({label:label+' numeric value',min:pin.min,max:pin.max,step:pin.step,value:slider.value,
      onCommit:value=>{slider.value=value;change(value);preview();}});
    slider.oninput=()=>{field.value=slider.value;change(+slider.value);};
    onRangeCommit(slider,preview);
    line.append(field,slider);box.append(line);
  }
}
const expression=setupExpression($('.performance-bar'),$('#pin-fields'),api);
setupBassMonitor($('#bass-monitor'),()=>api.adjustments.engine()?.analyser || engine?.analyser);
const outputSlider=$('#preset-volume');
const outputField=numberField({label:'Recorded synth level percent', min:0,max:100,step:1,value:Math.round((patch.volume??.85)*100),
  onCommit:percent=>{outputSlider.value=percent/100;const p=clone(patch);p.volume=percent/100;setPatch(p);api.adjustments.preview();}});
outputField.id='level-readout';$('#level-editor').replaceWith(outputField);
$('#pin-fields').before(api.adjustments.toggle());
outputSlider.oninput=()=>{const p=clone(patch);p.volume=+outputSlider.value;outputField.value=Math.round(p.volume*100);setPatch(p);
  if(recorder.trackInfo().tone==='play')status('That sets the level of your next take. To change this one while it plays, use the Bass slider on Play.');};
onRangeCommit(outputSlider,()=>api.adjustments.preview());
$('#pins').onclick=()=>{drawPins();expression.configure();outputSlider.value=patch.volume??.85;outputField.value=Math.round(+outputSlider.value*100);$('#pin-dialog').showModal();};
document.querySelectorAll('[data-history]').forEach(b=>b.onclick=()=>b.dataset.history==='undo'?api.undo():api.redo());
function reflectHistory(){document.querySelectorAll('[data-history]').forEach(b=>{b.disabled=!(b.dataset.history==='undo'?api.canUndo():api.canRedo());});}
window.addEventListener('phase-history',reflectHistory);reflectHistory();
setKey(selection);updateVoicePicker();
api.labExtras=document.createElement('div');api.labExtras.className='px-labhost';
const library=setupLibrary({api,extras:()=>extras,status});api.library=library.open;api.keepSound=library.keep;api.openFile=library.openFile;api.deepFold=k=>extras.deepFold(k);$('#save-sound').onclick=()=>library.open('synth');
// A dot on the button means the sound has changes you haven't saved.
let editTimer;const markEdited=()=>{clearTimeout(editTimer);editTimer=setTimeout(()=>$('#save-sound').classList.toggle('edited',library.edited()),300);};patchSubs.add(markEdited);window.addEventListener('phase-library',markEdited);markEdited();$('#transpose').checked=transpose;
api.warmExtras=warmExtras;api.show=show;const openGuide=setupGuide($('#quick-guide'));api.running=()=>extras?.running();api.bringBack=r=>extras?.bringBack(r);api.guide=id=>{show('manual');openGuide(id,()=>show('song'));};$('#help').addEventListener('click',()=>openGuide(''));api.hush=()=>extras?.stopAll();api.hushDrones=on=>extras?.hushed?.(on);api.dronePlayed=t0=>!!extras?.dronePlayed?.(t0);api.makeSong=()=>recorder?.makeSong().catch(e=>status(e.message));
// Links such as index.html#lab/drones open that part of Lab.
function openLink(){const id=/^#lab\/(drones|arp|chords|beats)$/.exec(location.hash)?.[1];if(!id)return;window.history.replaceState(null,'',location.pathname+location.search);extras.open(id);}
window.addEventListener('hashchange',openLink);window.addEventListener('load',()=>setTimeout(openLink,0));
api.warmIdeas=warmIdeas;api.getIdeaStems=async(start,duration)=>(await ideaStems)?.slice(start,duration,true)??null;api.getIdeaSound=async(start,duration)=>{const c=await ideaJob;return c?c.slice(start,duration,{patch:true,least:.01}):null;};
api.barLineBefore=t=>extras?.barLineBefore(t)??null;api.soundedAt=()=>extras?.soundedAt()??-1;api.nudge=(...a)=>extras?.nudge(...a);api.recordingNow=()=>{const t=recorder.trackInfo();return !!(t.recording||t.free);};
api.getSounds=()=>library.snapshot();api.wearSounds=e=>library.wear(e);
$('#catch-idea').onclick=()=>recorder.catchIdea().catch(e=>status(e.message));
api.releaseArp=()=>{for(const id of [...arpPads])stopNote(id);};
// Switch between synth and arp with fingers down: whatever is held carries straight on in the new mode.
api.dropKept=dropKept;api.keptNow=()=>kept.size>0;
// A held synth note goes over to the arp, unless an arp is running already.
api.arpWent=arpWent;api.carryNote=carry;api.nearHome=nearHome;api.keptNotes=()=>[...kept].map(id=>held.get(id)?.midi).filter(m=>m!=null);api.keepOn=keepOn;
api.swapHeld=change=>{const turn=synthWay()==='turn',on=turn?api.keptNotes():[];if(turn)dropKept();const down=[...new Set([...held.keys(),...arpPads])].filter(id=>!kept.has(id)).map(id=>[id,activeNotes.get(id)]);down.forEach(([id])=>stopNote(id));change();for(const [id,m] of down)if(m!=null)startNote(id,m);if(on.length&&extras.arpActive()&&!extras.stage.arpHeld().length)for(const m of on){const id='kept'+(++pressCount);startNote(id,m);stopNote(id);}};
// A new song starts clean. What you had is kept as a setup first.
// from: the song that already keeps what you had, so no extra copy is needed.
api.cleanSlate=(name,from)=>{
  library.keepCombo();
  const kept=extras.isBlank()&&!library.edited()&&patch.name==='Round Bass'?null:from?library.snapshot():library.stash('Before '+String(name||'new song').replace(/\.[^.]+$/,'').slice(0,40));
  if(kept===false){status('This phone has no room to save your sounds, so nothing was reset.');return false;}
  releaseNotes();api.setJam(null);extras.blank();setPatch(makeFactoryPatch('Round Bass',api.songTempo()));setBassVolume(1);setDroneVolume(1);api.askVoices?.();
  if(kept)extras.nudge(kept?from?'Clean slate. “'+from+'” keeps the sounds you had.':'Clean slate. What you had is saved as “'+kept.name+'”.':'Clean slate, ready for this song.',kept?[['↶ Bring it back',()=>library.wear(kept)]]:[]);return true;
};
// 🧹 An empty bench, with one tap to get everything back.
api.clearBench=async()=>{
  library.keepCombo();
  // Something here? Then it stays in its folder and you get a new one. An untouched folder is just wiped.
  const mine=library.snapshot();let slate=null;if(recorder&&!(recorder.emptyNow()&&extras.isBlank()&&!library.edited()&&patch.name==='Round Bass')&&!(recorder.emptyNow()&&/^Clean slate/.test(recorder.trackInfo().folder)))try{slate=await recorder.cleanFolder();}catch(e){status(e.message);return false;}
  const had=mine||library.snapshot(),name=read('phase:setup-name',''),left=extras.leftNow(),voices=leftVoices;releaseNotes();api.setJam(null);extras.blank();extras.setLeft({});leftVoices={};store('phase:left-synth',{});setPatch(makeFactoryPatch('Round Bass',api.songTempo()));setBassVolume(1);setDroneVolume(1);store('phase:setup-name','');api.askVoices?.();
  extras.nudge(slate?'You’re in “'+slate.name+'” now, a new folder. “'+slate.from.name+'” is safe in its own.':'Clean slate.',[['↶ Bring it all back',async()=>{if(slate)try{await recorder.leaveClean(slate);}catch(e){status(e.message);return;}library.wear(had);extras.setLeft(left);leftVoices=voices;store('phase:left-synth',voices);store('phase:setup-name',name);}]],20000);return true;
};
extras=setupPlayExtras({api,playArp,rowHost:$('#play .transport'),labHost:api.labExtras,slotsHost:$('#favorites'),takes:()=>recorder});
api.harmonySteps=()=>extras.harmonySteps();api.rankSecond=p=>extras.rankSecond(p);api.hear=setupHear({api,extras,recorder:{trackInfo:()=>recorder?.trackInfo()||{}}});
recorder=setupRecorder($('#takes-content'),api);
const takePlayback=setupTakePlayback(recorder,status);
api.pasteSound=setupPaste({api,extras:()=>extras,status});const soundsBox=setupSounds({api,extras,combos:()=>library.combos(),wearCombo:x=>library.wearCombo(x)});const tidy=setupTidy({api,extras:()=>extras,status,changed(){dispatchEvent(new Event('phase-library'));extras.soundsChanged();updateVoicePicker();}});api.cleanOut=tidy.open;const load=setupLoad({api,extras:()=>extras});api.loadPanel=load.open;api.lightOn=()=>!!extras?.lite?.();const aud=setupAudition({status,ended(){try{localStorage.removeItem('phase:before-try');}catch{/* private mode */}undoer?.all();},songOn:async()=>{try{const t=recorder.trackInfo();if(t.playing||t.songPlaying)recorder.stopAll();else await recorder.quickPlay();}catch(e){status(e.message);}}});api.saveSession=n=>{const e=library.stash(n);if(e)store('phase:setup-name',e.name);return e;};api.closeAudition=()=>aud.settle();api.suggestSets=what=>extras?.suggestSets(what);api.askClaude=()=>extras?.askClaude();api.askPair=()=>extras?.askPair();api.audition=x=>{if(x&&!aud.on){extras.keepAll();beforeAud={at:document.body.dataset.view,desk:library.snapshot()};store('phase:before-try',beforeAud.desk);}aud.open(x);};let beforeAud=null;addEventListener('phase-tab',e=>{if(!aud.on||!beforeAud||e.detail===beforeAud.at)return;const was=beforeAud,name=aud.name;beforeAud=null;aud.settle();if(name)extras.nudge('“'+name+'” came along, with your changes.',[['↶ Go back to mine',()=>library.wear(clone(was.desk))]],15000);});api.auditioning=()=>aud.on;api.soundEdited=()=>library.edited();api.dropAudition=()=>aud.drop();api.auditionMark=aud.mark;api.loadChip=load.chip;
api.packages=setupPackages({api,extras,library,recorder:()=>recorder,status,blankPatch:()=>makeFactoryPatch('Round Bass',api.songTempo())});
{const session=setupSession({api,extras,clear:()=>api.packages.clear(),blank:()=>extras.isBlank()&&!library.edited()&&patch.name==='Round Bass',wear:s=>library.swap(s)});
  const b=document.createElement('button');b.type='button';b.id='session-open';b.textContent='🗂';b.setAttribute('aria-label','Session: save it, clear the bench or open another');b.onclick=session.open;$('#save-sound').after(b);
  api.songButton=setupSongButton({recorder,extras,status,api});const build=setupBuild({api,extras,recorder,status,sessions:session});$('#build-tab').onclick=()=>api.openBuild();
  const knobs=setupKnobs({tilesOf:v=>extras.tilesOf(v)});api.knobBar=knobs;api.regrid=updateGrid;api.arpKnobs=knobs.row({voices:()=>extras.barVoices(),name:barName,cls:'px-kn'});updateGrid();extras.placeKnobs(api.arpKnobs);const keyRow=setupKeyRow({api,recorder});{let all=read('phase:play-all',true);const show=()=>{const n=scales[selection.scale]?.length||12;document.body.classList.toggle('pads-inkey',!all&&n<12);document.body.style.setProperty('--key-notes',n);};const row=keyRow.row({all:()=>all,setAll:v=>{all=v;store('phase:play-all',all);releaseNotes();show();},cls:'px-keys'});addEventListener('phase-key',show);show();extras.placeKeys(row);}const stage=setupLive({knobs,keys:keyRow,recorder,host:$('#live'),api,kit:extras.stage,scales,noteName,read,store});api.drawLive=stage.draw;api.liveLights=stage.lights;api.startFresh=async()=>{await api.clearBench();build.go('song');};api.palette=setupPalette({api,extras,recorder,status});api.advise=setupAdvise({api,extras,recorder,status});addEventListener('phase-full',()=>extras.nudge('This phone has no room left for the app, so your latest changes can’t be kept.',[['🧹 Make room',()=>api.cleanOut()]],30000));api.goSong=()=>build.go('song');api.countOff=on=>extras.nudge('Count-in is off for this song.',[['Turn it on',on]],9000);}
{const bar=document.createElement('div');bar.className='takes-bar';bar.innerHTML='<button type="button" class="tb-play">▶ Play</button><button type="button" class="tb-stop" aria-label="Stop">■ Stop</button><button type="button" class="tb-all" title="The whole song with your takes">▶ All</button><button type="button" class="tb-rec">● Rec</button><output></output>';
 const host=$('#takes'),b=k=>bar.querySelector('.tb-'+k),out=bar.querySelector('output');host.prepend(bar);const run=f=>async()=>{try{await f();}catch(e){status(e.message);}show2();},time=v=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');
 const show2=()=>{const t=recorder.trackInfo(),on=t.playing||t.auditioning||t.recording||recorder.mixing?.();b('stop').disabled=!on;b('play').disabled=t.recording;b('play').classList.toggle('on',t.playing&&!t.songPlaying&&!t.recording);b('all').classList.toggle('on',!!t.songPlaying);b('all').disabled=t.recording;b('rec').classList.toggle('on',!!t.recording);b('rec').textContent=t.recording?'■ Rec':'● Rec';out.textContent=t.playhead!=null?time(Math.max(0,t.playhead))+' / '+time(t.duration):time(t.a)+'–'+time(t.b);};
 b('play').onclick=run(async()=>{recorder.stopAll();await recorder.quickPlay();});b('stop').onclick=run(()=>recorder.stopAll());b('all').onclick=run(async()=>{recorder.stopAll();await recorder.hearAll();});b('rec').onclick=run(()=>recorder.quickRecord());setInterval(()=>{if(currentView==='takes'&&!document.hidden)show2();},150);window.addEventListener('phase-tab',e=>{if(e.detail==='takes')show2();});}api.sounds=(kind,view)=>{extras.keepAll();soundsBox.open(kind,view);};
{
  // The parts undo looks after. Tempo and tuning belong to the song, so they are left out.
  const data=p=>{const {bpm,tuning,...rest}=p;return rest;},w=extras.undoParts;
  undoer=setupUndo({skip:()=>aud.on,settled:()=>extras?.keepPlayed(),moved:t=>{api.adjustments?.preview();status(t);},rescue:()=>api.sounds(currentView==='arp'?'arp':currentView==='drones'?'drone':'synth','kept'),parts:{
    synth:{name:'Synth',get:()=>data(patch),put:p=>setPatch({...p,bpm:patch.bpm}),say:describeSynth,keep:p=>{if(library.edited(p))remember('synth',{...p,voiceOrigin:'saved'});},swapped:(a,b)=>{if(a.name!==b.name&&library.edited(a))remember('synth',{...a,voiceOrigin:'saved'});}},
    arp:w.arp,drones:w.drones}});
  extras.refresh();api.drawArp?.();
  // Ask the phone not to clear this app's storage when it runs low.
  addEventListener('pointerdown',()=>{navigator.storage?.persist?.().catch(()=>{});},{once:true});
  // The app was closed in the middle of trying ideas: your own setup is still here.
  const mine=read('phase:before-try',null);if(mine?.patch){const wait=setInterval(()=>{if(document.querySelector('dialog[open]')||document.hidden)return;clearInterval(wait);const done=()=>localStorage.removeItem('phase:before-try');extras.nudge('The app closed while you were trying ideas. Your own setup is safe.',[['↶ Put mine back',()=>{done();library.wear(clone(mine));}],['Keep this',done]],60000);},600);}
}window.addEventListener('phase-picks',updateVoicePicker);
{const v=$('#voice').closest('label'),mk=(t,d,l)=>{const b=document.createElement('button');b.type='button';b.className='voice-step';b.textContent=t;b.setAttribute('aria-label',l);b.title=l;b.onclick=()=>stepVoice(d);return b;};v.before(mk('◂',-1,'Previous sound'));v.after(mk('▸',1,'Next sound'));const st=document.createElement('button');st.type='button';st.id='star-sound';st.onclick=()=>starNow();const show=()=>{const on=picksOf('synth').includes(refNow())&&!library?.edited();st.textContent=on?'★':'☆';st.classList.toggle('on',on);st.setAttribute('aria-pressed',String(on));st.setAttribute('aria-label',on?'In your favorites. Tap to take it out':'Make this sound a favorite');};$('#save-sound').before(st);for(const e of ['phase-picks','phase-library'])addEventListener(e,show);api.subscribePatch(()=>setTimeout(show,0));setTimeout(show,0);}
const lineUp=setupSync({api,recorder});api.syncLate=()=>lineUp.late();api.lineUp=lineUp;const tempoPanel=setupTempo({api,recorder,extras});api.tempoPanel=()=>tempoPanel.open();api.letGo=when=>{extras?.letGo?.(when);};api.holding=()=>extras?.holding?.();api.keepsOnRec=()=>extras?.letGoMode?.()!=='both';api.holdAgain=h=>extras?.holdAgain?.(h);window.addEventListener('phase-tempo',followTempo);followTempo();
// Tempo and time signature, within reach of Play.
const meterRow=document.createElement('div');meterRow.className='recording-fields meter-row';
meterRow.innerHTML='<label class="count-choice"><span>Tempo (BPM)</span><input id="song-tempo" type="number" inputmode="decimal" min="30" max="300" step="any"></label><label class="count-choice"><span>Time signature</span><select id="song-signature">'+signatureOptions('4/4')+'</select></label>';
$('#transport-setup-dialog .recording-fields').before(meterRow);
const showMeter=()=>{const t=recorder.trackInfo();$('#song-tempo').value=+Number(t.tempo).toFixed(2);const s=$('#song-signature');if(![...s.options].some(o=>o.value===t.signature))s.add(new Option(t.signature));s.value=t.signature;};
$('#transport-settings').addEventListener('click',showMeter);
$('#song-tempo').onchange=e=>{try{recorder.setTempo(+e.target.value);}catch(err){status(err.message);}showMeter();};
$('#song-signature').onchange=e=>{try{recorder.setSignature(e.target.value);}catch(err){status(err.message);}showMeter();};
const countChoice=$('#count-choice'),modeChoice=$('#record-mode'),modeReadout=$('#transport-mode-readout');
$('#transport-settings').onclick=()=>{reflectSetup();$('#transport-setup-dialog').showModal();};
countChoice.onchange=()=>recorder.setCountMode(countChoice.value);
const earlyChoice=$('#early-choice'),overlapChoice=$('#overlap-choice'),afterChoice=$('#after-choice'),nextChoice=$('#next-choice'),countSound=$('#count-sound'),oldTakes=$('#old-takes'),rollChoice=$('#roll-choice'),repeatChoice=$('#repeat-count');
function reflectSetup(){
  const t=recorder.trackInfo();
  practiceChoice.value=String(t.practiceSpeed);afterChoice.value=t.after;nextChoice.value=t.next;earlyChoice.value=t.early;overlapChoice.value=t.overlap;countSound.value=t.countSound;oldTakes.value=t.oldTakes;rollChoice.value=t.rollMode;repeatChoice.value=t.repeatCount;
  for(const el of document.querySelectorAll('#transport-setup-dialog [data-for]'))el.hidden=el.dataset.for!==t.recordMode;
  $('#recording-note').textContent=t.recordMode==='cycle'?'Red: you are recording. Green: that take plays back with the song. '+(t.after==='go'?'It keeps cycling until you tap Accept or stop it.':'Then tap Retake or Accept.')
    :t.recordMode==='free'?'● Rec records whatever you play, for up to ten minutes. No song and no old takes play, whatever is open.':t.recordMode==='through'?'Records from B until you tap Stop or the song ends. With no song of yours loaded, it records whatever you play, for up to ten minutes.':t.recordMode==='review'?'Records B to C once, plays it back, then asks Keep or Retake.':'Records B to C again and again. Each trip is a take.';
}
const setupChange=(select,change)=>select.onchange=()=>{try{change(select.value);}catch(err){status(err.message);}reflectSetup();};
setupChange(earlyChoice,v=>recorder.setEarly(v));setupChange(overlapChoice,v=>recorder.setOverlap(v));$('#rate-hot').onclick=()=>recorder.rateTake(1);$('#rate-not').onclick=()=>recorder.rateTake(-1);
$('#fix-spot').onclick=()=>{try{recorder.openFix();}catch(err){status(err.message);}};
$('#hear-all').onclick=async()=>{try{await recorder.hearAll();}catch(err){status(err.message);}};
$('#open-replay').onclick=()=>{$('#review-dialog').close();try{recorder.openReplay();}catch(err){status(err.message);}};
$('#skip-ahead').onclick=()=>recorder.skipAhead().catch(err=>status(err.message));
const practiceChoice=$('#practice-speed');setupChange(practiceChoice,v=>recorder.setPractice(+v));
setupChange(nextChoice,v=>recorder.setNext(v));setupChange(afterChoice,v=>recorder.setAfter(v));setupChange(countSound,v=>recorder.setCountSound(v));setupChange(oldTakes,v=>recorder.setOldTakes(v));
setupChange(rollChoice,v=>recorder.setRollFrom(v));setupChange(repeatChoice,v=>recorder.setRepeatCount(v));
modeChoice.addEventListener('phase-mode',reflectSetup);
// Song volume, beside the live slider.
const songRail=document.createElement('label');songRail.className='song-rail';
songRail.innerHTML='<span>Song</span><input id="song-volume" type="range" min="0" max="100" step="1" aria-label="Song volume"><output></output>';
const levels=document.createElement('div');levels.className='levels';levels.append(songRail);
api.onSpeaker=()=>onSpeaker;api.setSpeaker=on=>{setSpeaker(on);reflectOut();window.dispatchEvent(new CustomEvent('phase-speaker'));};
// On the Home Screen iOS makes the page shorter than the screen but still asks for room under it. That room is already there.
{const fitScreen=()=>document.documentElement.classList.toggle('short-view',!!navigator.standalone&&innerHeight>innerWidth&&screen.height-innerHeight>20);fitScreen();addEventListener('resize',fitScreen);}
setupGentle();const outBtn=document.createElement('button');outBtn.type='button';outBtn.id='speaker';const reflectOut=()=>{outBtn.textContent=onSpeaker?'📱':'🎧';outBtn.setAttribute('aria-label',onSpeaker?'Bass is shaped for the phone speaker. Tap for headphones':'Full bass for headphones. Tap for the phone speaker');};
outBtn.onclick=()=>{setSpeaker(!onSpeaker);reflectOut();status(onSpeaker?'📱 Phone speaker: lows it can’t play are turned into overtones you can hear.':'🎧 Full bass, for headphones or a big speaker.');};reflectOut();levels.append(outBtn);
// Asked once: what you listen on decides how much bass comes out.
if(read('phase:asked-ears',false)!==true)setTimeout(function ask(){if(document.querySelector('dialog[open],.px-nudge,.song-busy')||recorder?.trackInfo().recording){setTimeout(ask,4000);return;}store('phase:asked-ears',true);extras?.nudge?.('How do you listen? The phone speaker setting moves very low notes up.',[['🎧 Headphones',()=>{api.setSpeaker(false);status('🎧 Full bass is on.');}],['📱 Speaker',()=>api.setSpeaker(true)]],60000);},5000);
const droneRail=document.createElement('label');droneRail.className='song-rail drone-rail';
droneRail.innerHTML='<span>Drone</span><input id="drone-volume" type="range" min="0" max="200" step="1" aria-label="Drone volume"><output></output>';levels.append(droneRail);
const reflectDroneVolume=()=>{const v=Math.round(droneLevel*100),e=droneRail.querySelector('input');if(+e.value!==v)e.value=v;droneRail.querySelector('output').textContent=v+'%';};
droneRail.querySelector('input').oninput=e=>setDroneVolume(+e.target.value/100);window.addEventListener('phase-drone-volume',reflectDroneVolume);reflectDroneVolume();
const rails=document.createElement('div');rails.className='rails';$('#expression-rail').before(rails);rails.append($('#expression-rail'),levels);const mix=setupMix({api,extras,recorder,range:padRange.oct});levels.prepend(mix.button);{const b=document.createElement('button');b.type='button';b.id='pal-btn';b.textContent='🎨';b.setAttribute('aria-label','Open the palette');b.onclick=()=>api.palette.toggle();mix.button.after(b);const w=document.createElement('button');w.type='button';w.id='ideas-btn';w.textContent='✨';w.setAttribute('aria-label','Ideas for whatever you are building');w.onclick=()=>api.advise.toggle();b.after(w);}{const go=document.createElement('button');go.type='button';go.id='to-build';go.textContent='🎛 Build ›';go.onclick=()=>api.openBuild();levels.append(go);}api.drawMix=mix.draw;api.mixOpen=()=>mix.toggle();api.patchOf=ref=>extras.patchOf(ref);api.padOct=padRange.oct;
const songSlider=songRail.querySelector('input'),songReadout=songRail.querySelector('output');
function reflectSongVolume(){const v=Math.round(recorder.songVolume()*100);if(+songSlider.value!==v)songSlider.value=v;songReadout.textContent=v+'%';}
songSlider.oninput=()=>recorder.setSongVolume(+songSlider.value/100);
window.addEventListener('phase-song-volume',reflectSongVolume);reflectSongVolume();
const restartFrom=$('#restart-from'),restartButton=$('#restart-track');
function updateRestartLabel(){
  const target=restartFrom.value==='song'?'song beginning':'loop start';
  const label='Restart track from '+target;
  restartButton.title=label;restartButton.setAttribute('aria-label',label);
}
restartFrom.value=read('phase:restart-from','loop')==='song'?'song':'loop';
updateRestartLabel();
restartFrom.onchange=()=>{store('phase:restart-from',restartFrom.value);updateRestartLabel();};
restartButton.onclick=()=>recorder.restartTrack(restartFrom.value==='song').catch(err=>status(err.message));
const playLoop=setupPlayLoop({trigger:$('#track-open'),host:$('#play'),recorder,openTakes:()=>{
  show('takes');
  const analyze=$('#takes [data-r="analyze-track"]');
  analyze.closest('details').open=true;
  $('#takes').scrollTop=0;
  analyze.focus({preventScroll:true});
}});
setupLearn($('#learn-content'),api);
try{setupSalvage();}catch(error){console.warn('Glass effects are off:',error);}
// Reopen on the screen you left.
const lastView=read('phase:view','play').replace?.(/^lab$/,'song')||'play';show(['play','live','song','synth','arp','drones','takes','learn'].includes(lastView)?lastView:'play');
function transportDisplay(){
  const t=recorder?.trackInfo?.();if(currentView!=='play'||!t)return;
  takePlayback.refresh();
  const modeLabel=t.recordMode==='free'?'Free play ▾':t.recordMode==='through'?'Non-stop ▾':t.recordMode==='cycle'?'Cycle ▾':t.recordMode==='review'?'One take ▾':'Loop ▾';
  if(modeReadout.textContent!==modeLabel)modeReadout.textContent=modeLabel;
  const trackLabel=$('#track-name'),name=t.free?'New song':(t.name||'Practice loop').replace(/\.(wav|mp3|m4a|aac|flac|ogg|aiff?)$/i,'');
  if(trackLabel.textContent!==name)trackLabel.textContent=name;
  // Listening before a take: the pads are locked, and say when they open.
  const deck=document.querySelector('.playdeck'),runUp=$('#run-up');
  if(deck.classList.contains('locked')!==t.locked){deck.classList.toggle('locked',t.locked);if(t.locked)releaseNotes();}
  // A long lead-up with open pads keeps Skip ahead, below the keys instead of over them.
  const lead=t.locked||t.canSkip;if(runUp.hidden===lead)runUp.hidden=!lead;runUp.classList.toggle('free',!t.locked);
  if(lead){const text=t.locked?'🔒 Listening · pads open in '+Math.ceil(t.opensIn)+' s':'Recording in '+Math.ceil(t.startsIn)+' s';if(runUp.firstChild.textContent!==text)runUp.firstChild.textContent=text;$('#skip-ahead').hidden=!t.canSkip;}
  // Rate the take you are hearing, or mark a spot in it to fix.
  const rate=$('#rate-bar');if(rate.hidden===t.rateable){rate.hidden=!t.rateable;document.body.classList.toggle('rating',t.rateable);}
  if(t.rateable)for(const [id,on] of [['#rate-hot',t.rating>0],['#rate-not',t.rating<0]])if($(id).getAttribute('aria-pressed')!==String(on))$(id).setAttribute('aria-pressed',String(on));
  const all=$('#hear-all');if(all.getAttribute('aria-pressed')!==String(t.songPlaying)){all.setAttribute('aria-pressed',String(t.songPlaying));all.textContent=t.songPlaying?'■ Stop':'Hear all';}
  // The take box: which take of which part you are on.
  const box=$('#take-box'),boxTone=t.tone||(t.cycle==='wait'?'wait':'');
  let boxText=(boxTone==='rec'?'● ':boxTone==='play'?'▶ ':boxTone===''?'NEXT ':'')+'TAKE '+t.takeNo+(boxTone==='wait'?' ?':'');
  if(t.free)boxText=t.free.t<0?'● GET READY':'● SONG '+Math.floor(t.free.t/60)+':'+String(Math.floor(t.free.t%60)).padStart(2,'0');
  if(t.fixing)boxText=(boxTone==='rec'?'● ':'')+'✂ FIX';
  if(box.dataset.tone!==boxTone)box.dataset.tone=boxTone;
  if(box.firstChild.textContent!==boxText)box.firstChild.textContent=boxText;
  const boxPlace=t.free?(t.free.t<0?'after one bar':'bar '+t.free.bar):t.sectionName;if(box.lastChild.textContent!==boxPlace)box.lastChild.textContent=boxPlace;
  const playButton=$('#back-play'),glyph=t.playing||t.cycle==='play'?'■':t.practiceSpeed<1?'▶ '+Math.round(t.practiceSpeed*100)+'%':'▶';
  const scope=$('#track-open'),action=scope.querySelector('.track-action');
  if(scope.dataset.tone!==t.tone)scope.dataset.tone=t.tone;
  const banner=t.tone==='rec'?'● REC':t.tone==='play'?'▶ PLAYBACK':t.tone==='ready'?'GET READY':t.cycle==='wait'?'Your call ›':'Edit loop ›';
  if(action.textContent!==banner)action.textContent=banner;
  const again=!t.free&&t.cycle==='wait'||t.cycle==='play',recText=t.free||t.recording&&['through','free'].includes(t.recordMode)?'Stop':t.starting?'Starting':again?'Retake':'Rec';
  if($('#rec-label').textContent!==recText)$('#rec-label').textContent=recText;
  const okText=t.recordMode==='cycle'?'Accept':'Approve';
  if($('#approve-label').textContent!==okText){$('#approve-label').textContent=okText;$('#approve-short').textContent=okText==='Accept'?'Accept':'OK';$('#approve').setAttribute('aria-label',okText+' take');}
  $('.mini-transport').classList.toggle('deciding',t.cycle==='wait');
  $('#rec').setAttribute('aria-pressed',String(!!t.recording));playButton.setAttribute('aria-pressed',String(!!t.playing));
  if(playButton.textContent!==glyph)playButton.textContent=glyph;
  playLoop.drawOverview(t);
  if(countChoice.value!==t.countMode)countChoice.value=t.countMode;
  const loopLength=$('#scope-time'),lengthLabel=t.recording&&['through','free'].includes(t.recordMode)&&!t.free?(s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'))((t.progress||0)*(t.b-t.a)):t.recording&&t.passNumber&&!t.free?((t.keeping?'★ ':'')+Math.round((t.progress||0)*100)+'%'):t.free?t.signature:t.b?('B–C  '+(t.b-t.a).toFixed(1)+' s'):'B–C';
  if(loopLength.textContent!==lengthLabel)loopLength.textContent=lengthLabel;
}
transportDisplay();setInterval(transportDisplay,120);
if('serviceWorker' in navigator && window.isSecureContext)window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{});});
// The version sits on the bottom rim, on every screen. When a newer one is online, it says so, and a tap brings it in.
{
  const tag=$('#version'),place=()=>{const m=document.querySelector('main.console').getBoundingClientRect(),rim=(m.height-document.querySelector('main.console').clientHeight)/2;tag.classList.add('rim');tag.style.left=Math.round(m.left+m.width/2-tag.offsetWidth/2)+'px';tag.style.top=Math.round(m.bottom-Math.max(rim/2+tag.offsetHeight/2,tag.offsetHeight))+'px';};document.body.append(tag);place();addEventListener('resize',place);document.fonts?.ready.then(place);setTimeout(place,600);let next='',busy=false;tag.textContent=VERSION;tag.setAttribute('aria-label','Version '+VERSION);
  const look=async()=>{if(document.hidden||!navigator.onLine)return;try{const t=await(await fetch('./version.js?now='+Date.now(),{cache:'no-store'})).text(),v=t.match(/'(v[\d.]+)'/)?.[1];if(v&&v!==VERSION){next=v;tag.textContent=VERSION+' · '+v+' is ready ↻';tag.classList.add('new');place();tag.setAttribute('aria-label',v+' is ready. Tap to update');}}catch{/* offline */}};
  tag.onclick=async()=>{
    if(!next){status('You are on '+VERSION+', the newest one I can see.');void look();return;}
    if(busy)return;if(recorder?.trackInfo?.()?.recording||recorder?.trackInfo?.()?.starting||recorder?.mixing?.()){status('Finish the take first, then tap again.');return;}
    busy=true;tag.textContent='Getting '+next+'…';place();
    try{const reg=await navigator.serviceWorker.getRegistration();await reg.update();const w=reg.installing||reg.waiting;
      if(w){if(w.state!=='installed'&&w.state!=='activated')await new Promise((ok,no)=>{w.addEventListener('statechange',()=>{if(w.state==='installed'||w.state==='activated')ok();if(w.state==='redundant')no();});setTimeout(no,45000);});
        await new Promise(r=>{navigator.serviceWorker.addEventListener('controllerchange',r,{once:true});w.postMessage('go');setTimeout(r,4000);});}
      location.reload();
    }catch{busy=false;tag.textContent=VERSION+' · '+next+' is ready ↻';status('That didn’t come through. Close the app and open it twice instead.');}
  };
  setTimeout(look,2500);document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(look,1500);});
}
