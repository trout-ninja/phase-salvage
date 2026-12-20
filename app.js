import { setupExpression } from './expression.js';
import { makeEngine, presets, defaultPatch, makeVoice, pedalDefs } from './engine.js';
import { setupLab } from './lab.js';
import { setupRecorder } from './recorder.js';
import { setupLearn } from './learn.js';

const $ = selector => document.querySelector(selector);
const clone = value => JSON.parse(JSON.stringify(value));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const read = (id, fallback) => {
  try { return JSON.parse(localStorage.getItem(id)) ?? fallback; }
  catch { return fallback; }
};
function store(id, value) {
  try { localStorage.setItem(id, JSON.stringify(value)); }
  catch { status('Storage is full. Export your project before closing.'); }
}
const names = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const scales = {
  minor:[0,2,3,5,7,8,10], major:[0,2,4,5,7,9,11], dorian:[0,2,3,5,7,9,10],
  mixolydian:[0,2,4,5,7,9,10], 'minor pentatonic':[0,3,5,7,10], blues:[0,3,5,6,7,10], chromatic:names.map((_,i)=>i)
};
const noteName = n => names[((n%12)+12)%12] + (Math.floor(n/12)-1);
let songTuning=clamp(Number(read('phase:tuning',0))||0,-100,100);
let selection = read('phase:key',{root:4,scale:'minor'});
if (!scales[selection.scale] || !Number.isInteger(selection.root)) selection={root:4,scale:'minor'};
let keyFavorites = read('phase:favorites',[{root:4,scale:'minor'},{root:9,scale:'minor'}]);
let transpose = false, shift = 0, transposeOrigin = selection.root, octave = 0;
let patch = read('phase:current-patch',null) || defaultPatch();
if(!Array.isArray(patch.layers) || patch.layers.length!==2) patch=defaultPatch();
patch.tuning=songTuning;
let captureService, captureJob;
let ctx, engine, recorder, lab, currentView = 'play', toastTimer, persistTimer;
let held = new Map(), activeNotes = new Map(), modifiers = {ghost:new Set(),accent:new Set()};
const patchSubs = new Set(), bankKey='phase-salvage:voices:v1';
const keyLabel = k => names[k.root]+' '+k.scale;
function status(message) {
  $('#status').textContent=message;
  $('#toast').textContent=message; $('#toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,2300);
}

async function audio(){
  if(!ctx){
    const Context = window.AudioContext || window.webkitAudioContext;
    if(!Context) throw Error('Web Audio is unavailable. Open this page in Safari or Chrome.');
    ctx=new Context({latencyHint:'interactive'});
  }
  // Request resumption inside the initiating gesture on iOS.
  const ready=ctx.state!=='running'?ctx.resume():null;
  if(!engine) {engine=makeEngine(ctx);engine.setPatch(patch);}
  if(ready) await ready;
  return engine;
}
function recordEvent(e){if(ctx) recorder?.event({...e,time:ctx.currentTime});}
function setPatch(next){
  if(!next || !Array.isArray(next.layers) || next.layers.length!==2) return;
  patch=clone(next);patch.tuning=songTuning;
  engine?.setPatch(patch);
  recordEvent({type:'patch',patch:clone(patch)});
  clearTimeout(persistTimer);persistTimer=setTimeout(()=>store('phase:current-patch',patch),250);
  updateVoicePicker();
  for(const fn of patchSubs) fn(clone(patch));
}
const api = {
  audio, ctx:()=>ctx, getPatch:()=>clone(patch), setPatch,status,
  key:(root,scale)=>setKey(typeof root==='object'?root:{root,scale}),
  useKey:(root,scale)=>setKey(typeof root==='object'?root:{root,scale}),
  getKey:()=>({...selection}),
  startLiveCapture:async()=>{
    try {
      const live=await audio();
      if(!captureJob)captureJob=import('./capture.js').then(m=>m.createCapture(ctx,live.analyser)).catch(()=>null);
      captureService=await captureJob;await captureService?.start();
    } catch {captureService=null;}
  },
  stopLiveCapture:()=>captureService?.stop(),
  getLiveCapture:(start,duration)=>captureService?.slice(start,duration)??Promise.resolve(null),
  getSettings:()=>({key:{...selection},transpose,transposeOrigin,shift,octave,tuning:songTuning}),
  restoreSettings:s=>{if(!s?.key)return;songTuning=clamp(Number(s.tuning)||0,-100,100);$('#tuning').value=songTuning;store('phase:tuning',songTuning);patch.tuning=songTuning;engine?.setPatch(patch);transpose=!!s.transpose;transposeOrigin=Number(s.transposeOrigin??s.key.root);shift=transpose?Number(s.shift||0):0;octave=clamp(Number(s.octave)||0,-1,3);$('#transpose').checked=transpose;setKey(s.key);},
  setTempo:bpm=>{if(Number.isFinite(+bpm)&&+bpm>=20&&+bpm<=400&&patch.bpm!==+bpm){patch.bpm=+bpm;engine?.setPatch(patch);}},
  view: name=>show(name),
  subscribePatch:fn=>{patchSubs.add(fn);return ()=>patchSubs.delete(fn)}
};
function updateVoicePicker(){
  const picker=$('#voice'), saved=read(bankKey,[]);
  const voices=[...presets.map((v,i)=>[v.name,'f'+i]),...saved.map((v,i)=>[v.name,'s'+i])];
  const signature=JSON.stringify(voices);
  if(picker.dataset.signature!==signature){
    picker.replaceChildren(...voices.map(([name,v])=>new Option(name,v)));picker.dataset.signature=signature;
  }
  const match=[...voices].reverse().find(v=>v[0]===patch.name);
  if(!match){
    let temp=picker.querySelector('[value="current"]');
    if(!temp){temp=new Option('','current');picker.add(temp);}
    temp.textContent=patch.name||'Custom voice';picker.value='current';
  }else{picker.querySelector('[value="current"]')?.remove();picker.value=match[1];}
}
$('#voice').addEventListener('change', e=>{
  const v=e.target.value,i=Number(v.slice(1));
  if(v[0]==='s'){const voice=read(bankKey,[])[i];if(voice)setPatch(voice);}
  if(v[0]==='f'){const p=defaultPatch();p.layers[0]=makeVoice(presets[i].name);p.name=presets[i].name;p.bpm=patch.bpm;setPatch(p);}
});
window.addEventListener('phase-library',updateVoicePicker);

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
function startNote(id,midi){
  if(held.has(id))stopNote(id);
  const entry={midi,started:false,ghost:modifiers.ghost.size>0,accent:modifiers.accent.size>0};
  held.set(id,entry);light(id,midi);
  const play=e=>{
    if(held.get(id)!==entry)return;
    const event={type:'on',id,midi:entry.midi,ghost:entry.ghost,accent:entry.accent};
    e.on(id,entry.midi,event);entry.started=true;recordEvent(event);
  };
  if(engine && ctx.state==='running'){play(engine);return;}
  audio().then(play).catch(err=>{stopNote(id);status(err.message);});
}
function stopNote(id){
  if(held.get(id)?.started){engine?.off(id);recordEvent({type:'off',id});}
  held.delete(id);clearPad(id);
}
function moveNote(id,midi){
  const entry=held.get(id);if(!entry||entry.midi===midi)return;
  entry.midi=midi;light(id,midi);
  if(entry.started){engine.slide(id,midi);recordEvent({type:'slide',id,midi});}
}
function releaseInputs(){
  for(const id of [...held.keys()])stopNote(id);
  for(const mod of Object.keys(modifiers)){modifiers[mod].clear();$('#'+mod).setAttribute('aria-pressed','false');}
}
function silence(){
  releaseInputs();engine?.mute();recordEvent({type:'mute'});$('#status').textContent='Muted';
}
function setKey(k){
  const root=Number(k.root),scale=String(k.scale||'minor').toLowerCase();
  if(!Number.isInteger(root)||root<0||root>11||!scales[scale])return;
  selection={root,scale};
  if(transpose)shift=((root-transposeOrigin+18)%12)-6;
  updateGrid();$('#key-root').value=root;$('#key-scale').value=scale;
  $('#keys').textContent=keyLabel(selection)+(transpose?' ↗':'');
  $('#favorite-key').textContent=keyFavorites.some(k=>keyLabel(k)===keyLabel(selection))?'★ Remove favorite':'☆ Favorite';
  for(const b of $('#favorites').children)b.setAttribute('aria-pressed',String(b.dataset.key===keyLabel(selection)));
}
function updateGrid(){
  const base=28+octave*12+shift;
  [...$('#pads').children].forEach((pad,i)=>{
    const midi=base+(2-Math.floor(i/12))*12+i%12,pc=(midi-selection.root+120)%12;
    pad.dataset.midi=midi;pad.textContent=noteName(midi);
    pad.setAttribute('aria-label',noteName(midi));pad.classList.toggle('root',pc===0);
    pad.classList.toggle('inkey',scales[selection.scale].includes(pc));
    const on=[...activeNotes.values()].includes(midi);pad.classList.toggle('down',on);pad.setAttribute('aria-pressed',String(on));
  });
  $('#oct-range').textContent=noteName(base)+' – '+noteName(base+35);
}
function favoritesUI(){
  const bar=$('#favorites');bar.replaceChildren();
  for(const k of keyFavorites){
    const b=document.createElement('button');b.type='button';b.textContent=names[k.root]+(k.scale==='minor'?'m':k.scale==='major'?'': '·');b.dataset.key=keyLabel(k);
    b.title=keyLabel(k)+' · tap to switch, hold for a phrase';b.setAttribute('aria-label',b.title);
    let prior,start,down;
    b.onpointerdown=e=>{if(down)return;down=true;prior={...selection};start=performance.now();b.setPointerCapture(e.pointerId);setKey(k)};
    b.onpointerup=()=>{if(down && performance.now()-start>300)setKey(prior);down=false};
    b.onpointercancel=()=>{if(down)setKey(prior);down=false};
    b.onclick=e=>{if(e.detail===0)setKey(k)};
    bar.append(b);
  }
}
for(let i=0;i<36;i++){
  const pad=document.createElement('button');pad.type='button';pad.className='pad';
  pad.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();pad.setPointerCapture(e.pointerId);startNote('pad'+e.pointerId,Number(pad.dataset.midi))};
  pad.onpointermove=e=>{const id='pad'+e.pointerId;if(!held.has(id))return;
    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('.pad');
    if(hit)moveNote(id,Number(hit.dataset.midi));
  };
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>stopNote('pad'+e.pointerId);
  pad.onclick=e=>{if(e.detail===0 && !e.pointerType){const id='access'+i;startNote(id,Number(pad.dataset.midi));setTimeout(()=>stopNote(id),180)}};
  $('#pads').append(pad);
}
for(const mod of ['ghost','accent']){
  const button=$('#'+mod),ids=modifiers[mod];const sync=()=>button.setAttribute('aria-pressed',String(ids.size>0));
  button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture(e.pointerId);ids.add(e.pointerId);sync()};
  button.onlostpointercapture=button.onpointerup=button.onpointercancel=e=>{ids.delete(e.pointerId);sync()};
  button.onclick=e=>{if(e.detail===0&&!e.pointerType){if(ids.has('keyboard'))ids.delete('keyboard');else ids.add('keyboard');sync()}};
}
$('#mute').onclick=silence;
document.addEventListener('contextmenu',e=>{if(e.target.closest('.playdeck,.transport,.favorites'))e.preventDefault()});
const keymap={KeyZ:0,KeyS:1,KeyX:2,KeyD:3,KeyC:4,KeyV:5,KeyG:6,KeyB:7,KeyH:8,KeyN:9,KeyJ:10,KeyM:11,KeyQ:12,Digit2:13,KeyW:14,Digit3:15,KeyE:16,KeyR:17,Digit5:18,KeyT:19,Digit6:20,KeyY:21,Digit7:22,KeyU:23};
document.addEventListener('keydown',e=>{
 if(currentView!=='play'||document.querySelector('dialog[open]')||e.target.closest?.('select,input,textarea')||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.code in keymap){e.preventDefault();startNote(e.code,28+octave*12+shift+keymap[e.code]);}
 if(e.code==='Escape')silence();
});
document.addEventListener('keyup',e=>{if(held.has(e.code))stopNote(e.code)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInputs()});
window.addEventListener('blur',releaseInputs);

function show(name){
  if(!['play','lab','takes','learn','manual'].includes(name))return;
  releaseInputs();if(currentView==='lab')lab?.stopAudition?.();
  currentView=name;document.querySelectorAll('.screen').forEach(p=>p.hidden=p.id!==name);
  document.querySelectorAll('[data-tab]').forEach(b=>{const active=b.dataset.tab===name;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  window.dispatchEvent(new CustomEvent('phase-tab',{detail:name}));
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>show(b.dataset.tab));
$('#track-open').onclick=()=>show('takes');
for(const [btn,method] of [['#rec','quickRecord'],['#back-play','quickPlay'],['#keep','quickKeep']])
  $(btn).onclick=async()=>{try{await recorder[method]();}catch(err){status(err.message)}};
for(const [i,n] of names.entries())$('#key-root').add(new Option(n,i));
for(const s of Object.keys(scales))$('#key-scale').add(new Option(s,s));
$('#key-root').onchange=$('#key-scale').onchange=()=>setKey({root:$('#key-root').value,scale:$('#key-scale').value});
$('#transpose').onchange=e=>{transpose=e.target.checked;transposeOrigin=selection.root;shift=0;setKey(selection)};
$('#favorite-key').onclick=()=>{
  const idx=keyFavorites.findIndex(k=>keyLabel(k)===keyLabel(selection));
  if(idx>=0)keyFavorites.splice(idx,1);else keyFavorites.push({...selection});
  store('phase:favorites',keyFavorites);favoritesUI();setKey(selection);
};
$('#save-key').onclick=()=>{store('phase:key',selection);status(keyLabel(selection)+' saved as default')};
$('#tuning').value=songTuning;
$('#tuning').onchange=e=>{songTuning=clamp(Math.round(Number(e.target.value)||0),-100,100);e.target.value=songTuning;store('phase:tuning',songTuning);setPatch(patch);};
$('#reference').onclick=async()=>{try{await audio();const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
  osc.frequency.value=110*2**(songTuning/1200);gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.12,t+.012);gain.gain.setValueAtTime(.12,t+.6);gain.gain.linearRampToValueAtTime(0,t+.65);
  osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+.66);osc.onended=()=>{osc.disconnect();gain.disconnect();};}catch(e){status(e.message);}};
$('#keys').onclick=()=>$('#key-dialog').showModal();
$('#oct-down').onclick=()=>{octave=clamp(octave-1,-1,3);updateGrid()};
$('#oct-up').onclick=()=>{octave=clamp(octave+1,-1,3);updateGrid()};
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
    const line=document.createElement('label');line.className='pin-control';line.append(pin.label||pin.key);
    const output=document.createElement('output'),slider=document.createElement('input');
    slider.type='range';slider.min=pin.min;slider.max=pin.max;slider.step=pin.step;
    slider.value=patch.layers[pin.layer][pin.key];output.value=slider.value;
    slider.oninput=()=>{const p=clone(patch);output.value=slider.value;p.layers[pin.layer][pin.key]=Number(slider.value);setPatch(p)};
    line.append(output,slider);box.append(line);
  }
}
const expression=setupExpression($('.performance-bar'),$('#pin-fields'),api);
$('#preset-volume').oninput=e=>{const p=clone(patch);p.volume=+e.target.value;$('#level-readout').value=Math.round(p.volume*100)+'%';setPatch(p);};
$('#pins').onclick=()=>{drawPins();expression.configure();$('#preset-volume').value=patch.volume??.85;$('#level-readout').value=Math.round((patch.volume??.85)*100)+'%';$('#pin-dialog').showModal()};
favoritesUI();setKey(selection);updateVoicePicker();
lab=setupLab($('#lab-content'),api);
recorder=setupRecorder($('#takes-content'),api);
setupLearn($('#learn-content'),api);
show('play');
function transportDisplay(){
  const t=recorder?.trackInfo?.();if(currentView!=='play'||!t)return;
  $('#track-name').textContent=t.name||'Practice loop';
  $('#rec').setAttribute('aria-pressed',String(!!t.recording));$('#back-play').setAttribute('aria-pressed',String(!!t.playing));$('#back-play').textContent=t.playing?'■':'▶';
  const canvas=$('#wave'),box=canvas.getBoundingClientRect(),scale=Math.min(2,devicePixelRatio||1);
  if(!box.width || !box.height)return;
  const w=Math.round(box.width*scale),h=Math.round(box.height*scale);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const c=canvas.getContext('2d');c.clearRect(0,0,w,h);
  c.strokeStyle='#315145';c.lineWidth=1;
  for(let x=0;x<w;x+=24*scale){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()}
  for(let y=h/4;y<h;y+=h/4){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke()}
  const peaks=t.peaks||[];c.strokeStyle='#8ae3ab';c.lineWidth=Math.max(1,scale);
  c.beginPath();if(peaks.length){for(let x=0;x<w;x+=2*scale){const i=Math.floor(x/w*peaks.length);const v=Math.abs(peaks[i]||0)*h*.45;c.moveTo(x,h*.49-v);c.lineTo(x,h*.49+v)}}else {c.moveTo(0,h*.47);c.lineTo(w,h*.47)}c.stroke();
  const dur=t.duration||t.b||1;
  for(const time of [t.a??0,t.b??dur]){const x=clamp(time/dur,0,1)*(w-4*scale)+2*scale;c.fillStyle='#eab44f';c.fillRect(x,0,2*scale,h);c.fillRect(x-2*scale,0,6*scale,3*scale);}
  if(t.playing){const x=((t.a||0)+clamp(t.progress||0,0,1)*((t.b||dur)-(t.a||0)))/dur*w;c.fillStyle='#fff3b9';c.fillRect(x,0,2*scale,h)}
  $('#scope-time').textContent=t.count?String(t.count):t.b?('A–B  '+(t.b-t.a).toFixed(1)+' s'):'A–B';
}
transportDisplay();setInterval(transportDisplay,120);
if('serviceWorker' in navigator && window.isSecureContext)window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{});});
