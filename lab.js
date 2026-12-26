import {numberField, onRangeCommit} from './adjustment.js';
import { defaultPatch, makeFactoryPatch, presets, makePedal, pedalDefs } from './engine.js';
import { WAVE_LIST } from './waves.js';
import { PULSES, HOPS, VOWELS } from './engine.js';
import {savedVoices, saveVoiceDialog} from './voice-storage.js';
import { voiceOptions } from './voice-menu.js';

const copy = value => JSON.parse(JSON.stringify(value));
const bound = (value, low, high) => Math.max(low, Math.min(high, value));
const parameters = {
  level: ['Level', 0, 1, .01], offset: ['Transpose', -48, 48, 1, 'st'],
  pan: ['Pan', -1, 1, .01], attack: ['Attack', .001, 5, .001, 's'],
  decay: ['Decay', .005, 5, .005, 's'], sustain: ['Sustain', 0, 1, .01],
  release: ['Release', .005, 8, .005, 's'], cutoff: ['Filter cutoff', 25, 18000, 1, 'Hz'],
  resonance: ['Resonance', .5, 15, .1, 'Q'], envAmount: ['Filter sweep', 0, 4, .01, 'oct'],
  filterDecay: ['Filter decay', .005, 4, .005, 's'],
  subMix: ['Sub mix', 0, 1, .01], fm: ['FM amount', 0, 5, .01], noise: ['Noise mix', 0, 1, .01],
  unison: ['Unison voices', 1, 7, 1], detune: ['Unison detune', 0, 60, 1, '¢'],
  spread: ['Unison width', 0, 1, .01], vibrato: ['Vibrato depth', 0, 100, 1, '¢'],
  vibratoRate: ['Vibrato rate', .2, 14, .1, 'Hz'], glide: ['Glide time', 0, 2, .005, 's'],
  altPan: ['Alternate pan', 0, 1, .01],
  wobble: ['Filter wobble', 0, 4, .01, 'oct'], wobbleRate: ['Wobble rate', .05, 16, .05, 'Hz'], pitchEnv: ['Pitch drop', -24, 48, .1, 'st'], pitchTime: ['Drop time', .005, 1, .005, 's'],
  fmRatio: ['FM pitch (× the note)', .25, 14, .01], fmHold: ['FM that stays', 0, 1, .01],
  morph: ['Morph', 0, 1, .01], morphTime: ['Morph time', .004, 8, .004, 's'], pwm: ['Pulse sway', 0, 1, .01], pwmRate: ['Sway rate', .02, 8, .02, 'Hz'], pw: ['Pulse width', .05, .5, .01],
  dirt: ['Dirt', 0, 1, .01], snarl: ['Snarl', 0, 1, .01], track: ['Brightness follows the key', 0, 1, .01],
  talk: ['Talk', 0, 1, .01], talkTime: ['Talk time', .02, 4, .01, 's'], pulse: ['Rhythm on the volume', 0, 1, .01], pulseCut: ['Rhythm on the filter', 0, 4, .01, 'oct']
};
const waves = WAVE_LIST;
const node = (tag, cls, message) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (message !== undefined) el.textContent = message;
  return el;
};
const button = (label, callback, selected) => {
  const el = node('button', 'vl-btn', label);
  el.type = 'button';
  if (selected !== undefined) el.setAttribute('aria-pressed', String(selected));
  el.addEventListener('click', callback);
  return el;
};
function select(label, choices, value, callback, groups = []) {
  const field = node('label', 'vl-choice');
  field.append(node('span', '', label));
  const input = node('select');
  for (const choice of choices) {
    const [v, text] = Array.isArray(choice) ? choice : [choice, choice];
    const option = node('option', '', text);
    option.value = String(v);
    input.append(option);
  }
  input.append(...groups);
  input.value = String(value);
  input.addEventListener('change', () => callback(input.value));
  field.append(input);
  return field;
}
function row(...children) {
  const element = node('div', 'vl-row');
  element.append(...children);
  return element;
}
function control(def, value, change, commit) {
  const [label, min, max, step, unit = ''] = def;
  const wrap = node('div', 'vl-control');
  const head = node('div','vl-control-head');
  const range = node('input');
  range.type = 'range';
  value = Number.isFinite(Number(value)) ? Number(value) : min;
  const logarithmic = min > 0 && max / min > 90 && step < max / 10;
  const number = numberField({label:label+' numeric value', min, max, step, value,
    onCommit:n=>{display(n); change(n); commit();}});
  range.min = logarithmic ? 0 : min;
  range.max = logarithmic ? 1000 : max;
  range.step = logarithmic ? 1 : step;
  const position = n => logarithmic ? Math.log(bound(n,min,max) / min) / Math.log(max / min) * 1000 : n;
  const quantize = n => +bound(min + Math.round((n - min) / step) * step, min, max).toFixed(5);
  const display = n => {
    value = n; range.value = position(n); number.value = n;
    range.setAttribute('aria-valuetext', n + ' ' + unit);
  };
  display(value);
  range.setAttribute('aria-label', label);
  number.setAttribute('aria-label', label + ' numeric value');
  range.oninput = () => {
    const n = quantize(logarithmic ? min * (max / min) ** (+range.value / 1000) : +range.value);
    display(n); change(n);
  };
  onRangeCommit(range, commit);
  head.append(node('strong','',label),number,node('span','vl-unit',unit));
  wrap.append(head,range);
  return wrap;
}
const noteName = midi => {
  const n = Math.round(midi);
  return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
};
function addStyle() {
  if (document.querySelector('link[data-voice-lab-style]')) return;
  const link = node('link'); link.rel = 'stylesheet'; link.href = new URL('./lab.css', import.meta.url).href;
  link.dataset.voiceLabStyle = ''; document.head.append(link);
}

export function setupLab(root, api) {
  addStyle();
  const store = {tab:'Voices',layer:0, route:0, openPedal:-1, scope:'Waveform', tone:'Current voice', hz:110,
    timeDiv:5, source:'Output', overlay:false, frozen:false, savedName:'', pin:0, pinKey:'cutoff'};
  let editing = false, viewKey = '', bench, stopBench, liveEngine;
  let timer, liftTimer, oscillator, sineEnvelope, toneId, previewContext, audition = null, startToken = 0;
  let comparePatch = null, baseline = copy(api.getPatch());
  const element = node('section','voice-lab');
  root.append(element);
  const announce = s => api.status(s);
  function apply(patch, rerender = true) {
    editing = true;
    try { api.setPatch(patch); } finally { editing = false; }
    if (rerender) render();
  }
  function changeLayer(key,value, rerender = false) {
    const patch = copy(api.getPatch());
    patch.layers[store.layer][key] = value; apply(patch,rerender);
  }
  function preview(key, useTestSignal = false) {
    if (audition) return;
    api.adjustments.preview(undefined, {midi:69+12*Math.log2(store.hz/440),
      glide:['glide','glideMode','glideCurve','legato','priority','mono'].includes(key),
      alternate:key==='altPan', pureSine:useTestSignal && store.tone==='Pure sine'});
  }
  // Some controls only work once another one is up. Those are greyed and say which.
  const waitsFor = {detune:l=>(l.unison??1)>1||'Turn Unison voices up to 2 or more first',spread:l=>(l.unison??1)>1||'Turn Unison voices up to 2 or more first',vibratoRate:l=>l.vibrato>0||'Turn Vibrato depth up first',
    fmRatio:l=>l.fm>0||'Turn FM amount up first',fmHold:l=>l.fm>0||'Turn FM amount up first',pitchTime:l=>!!l.pitchEnv||'Set Pitch drop first',wobbleSync:l=>l.wobble>0||'Turn Filter wobble up first',wobbleRate:l=>!(l.wobble>0)?'Turn Filter wobble up first':!(l.wobbleSync>0)||'Set Wobble speed to Free first',
    morphTime:l=>!(l.morph>0)?'Turn Morph up first':!(l.morphSync>0)||'Set Morph speed to Once a note first',waveB:l=>l.morph>0||'Turn Morph up first',morphSync:l=>l.morph>0||'Turn Morph up first',pwmRate:l=>l.pwm>0||'Turn Pulse sway up first',pw:l=>l.pwm>0||'Turn Pulse sway up first',vowelA:l=>l.talk>0||'Turn Talk up first',vowelB:l=>l.talk>0||'Turn Talk up first',talkSync:l=>l.talk>0||'Turn Talk up first',talkTime:l=>!(l.talk>0)?'Turn Talk up first':!(l.talkSync>0)||'Set Talk speed to Once a note first',pulseShape:l=>l.pulse>0||l.pulseCut>0||'Turn a rhythm up first',pulseStep:l=>l.pulse>0||l.pulseCut>0||(l.hop||'none')!=='none'||'Turn a rhythm up or pick jumps first',
    subWaveform:l=>l.subMix>0||'Turn Sub mix up first',subOctave:l=>l.subMix>0||'Turn Sub mix up first',filterDecay:l=>l.envAmount>0||l.fm>0||'Turn Filter sweep or FM amount up first',
    glide:l=>(l.glideMode??'off')!=='off'||'Set Glide on to Overlap or All notes first',glideCurve:l=>(l.glideMode??'off')!=='off'||'Set Glide on to Overlap or All notes first',legato:l=>(l.mono??true)||'Turn Monophonic on first',priority:l=>(l.mono??true)||'Turn Monophonic on first'};
  const waiting = () => {const l=api.getPatch().layers[store.layer];return Object.keys(waitsFor).filter(k=>waitsFor[k](l)!==true).join();};
  let waitingShown = '';
  function idle(field,key) {
    const why=waitsFor[key]?.(api.getPatch().layers[store.layer]);waitingShown=waiting();
    if(typeof why==='string'){field.classList.add('px-idle');field.append(node('small','px-why',why));}return field;
  }
  const recheck = () => {if(waiting()!==waitingShown)render();};
  function slider(key) {
    return idle(control(parameters[key],api.getPatch().layers[store.layer][key]??{fmRatio:2.01,fmHold:.28,wobbleRate:2,pitchTime:.06,wobble:0,pitchEnv:0,morph:0,morphTime:.8,pwm:0,pwmRate:.6,pw:.5,dirt:0,snarl:0,track:0,talk:0,talkTime:.25,pulse:0,pulseCut:0}[key],v=>changeLayer(key,v),()=>{preview(key);recheck();}),key);
  }
  function enumField(label,key,choices,fallback,asNumber = false) {
    return idle(select(label,choices,api.getPatch().layers[store.layer][key] ?? fallback,v=>{changeLayer(key,asNumber ? +v : v);preview(key);recheck();}),key);
  }
  function flag(label,key,fallback) {
    const l=api.getPatch().layers[store.layer];
    return button(label,()=>{changeLayer(key,!(l[key] ?? fallback),true);preview(key);},l[key] ?? fallback);
  }
  function accordion(title,items, open = false) {
    const box = node('details','vl-fold'), summary = node('summary','',title), group = node('div','vl-grid');
    const id = store.layer + ':' + title;
    box.open = foldStates.has(id) ? foldStates.get(id) : open;
    box.ontoggle = () => foldStates.set(id,box.open);
    group.append(...items); box.append(summary,group); return box;
  }
  const foldStates = new Map();
  function bank() {
    const patch = api.getPatch();
    const strip=node('section','vl-bank');
    const saved=savedVoices();
    const picker=select('Sound', [['','Now: '+patch.name],['init','New voice · sine'],['default','Factory combination']], '',v=>{
      if(!v) return;
      let p=defaultPatch();
      if(v==='init') {
        p.name='New voice'; p.pedals=[]; p.layers=p.layers.map((l,i)=>({...l,name:i?'Voice B':'Sine',waveform:'sine',
          enabled:!i,solo:false,level:.7,offset:0,attack:.007,decay:.1,sustain:1,release:.1,
          resonance:.7,cutoff:16000,envAmount:0,noise:0,detune:0,unison:1,vibrato:0,subMix:0,fm:0,altPan:0,pedals:[]}));
      } else if(v.startsWith('u')) {const name=saved[+v.slice(1)]?.name, live=savedVoices().find(v=>v.name===name);if(!live)return;p={...copy(live),voiceOrigin:'saved'};}
      else if(v.startsWith('v')) {const voice=presets[+v.slice(1)];p=makeFactoryPatch(voice.name,api.songTempo?.() ?? patch.bpm);}
      store.savedName=p.name; comparePatch=null;baseline=copy(p);apply(p);preview();
    },voiceOptions('v',saved,'u'));
    const save=button('💾 Save or load',()=>api.library?.('synth'));
    strip.append(picker,save,button(comparePatch?'Hear edits':'Compare original',()=>{
      if(comparePatch) {const edited=comparePatch;comparePatch=null;apply(edited);}
      else {comparePatch=copy(api.getPatch());apply(copy(baseline));}
      preview();
    },!!comparePatch));
    return strip;
  }
  function auditionBar() {
    return row(button(audition==='Hold'?'Stop tone':'Hold tone',()=>engage('Hold'),audition==='Hold'),
      button(audition==='Pulse'?'Stop pulse':'Pulse',()=>engage('Pulse'),audition==='Pulse'),
      node('span','vl-caption',noteName(69+12*Math.log2(store.hz/440))+' · '+store.hz+' Hz'));
  }
  function addB(){const p=copy(api.getPatch()),a=p.layers[0];p.layers[1]={...copy(a),pedals:[],subMix:0,noise:0,level:(a.level??.75)*.6,enabled:true,solo:false,offset:(a.offset||0)+12};store.layer=1;apply(p);if(!api.hear?.playing())preview();announce('Voice B is on: a copy of A, an octave up. Swap it for anything you like.');}
  function voicePage() {
    if(store.layer&&api.getPatch().layers[1].enabled===false)store.layer=0;
    const page=node('div','vl-page'), heading=node('div','vl-row');
    const layer=api.getPatch().layers[store.layer];
    const AB=store.layer?'B':'A';heading.append(node('span','vl-caption','You are changing'),...[0,1].map(i=>button('Voice '+(i?'B':'A'),()=>{if(i&&api.getPatch().layers[1].enabled===false){addB();return;}store.layer=i;render();},store.layer===i)));heading.classList.add('vl-which');
    const layers=savedVoices('layer');
    const source=select('Swap voice '+AB+' for',[['','Choose one']],'',id=>{
      if(id==='')return;
      const p=copy(api.getPatch());
      if(id.startsWith('l')){
        const entry=savedVoices('layer').find(v=>v.name===layers[+id.slice(1)]?.name);
        if(!entry)return;
        p.layers[store.layer]=copy(entry);
      }else{
        const next=copy(presets[+id]);
        p.layers[store.layer]={...next,level:layer.level??next.level,offset:layer.offset??0,solo:layer.solo??false,enabled:true};
      }
      apply(p);preview();
    },voiceOptions('',layers,'l','Voices you saved on their own'));
    const saveLayer=button('💾 Save only voice '+AB,()=>{
      const selected=store.layer;
      saveVoiceDialog({kind:'layer',voice:copy(api.getPatch().layers[selected]),trigger:saveLayer,status:announce,
        onSave:saved=>{
          const patch=copy(api.getPatch());patch.layers[selected].name=saved.name;apply(patch);
        }});
    });
    // The two voices and the whole, side by side.
    const mixer=node('section','vl-mixer'),fader=(name,value,max,set,label,words)=>{const l=node('label','vl-fader'),r=node('input'),o=node('output'),say=words||(v=>Math.round(v*100)+'%');r.type='range';r.min=0;r.max=max;r.step=.005;r.value=value;o.textContent=say(value);r.setAttribute('aria-label',label);r.oninput=()=>{set(+r.value);o.textContent=say(+r.value);};onRangeCommit(r,()=>{if(!api.hear?.playing())preview('level');});l.append(node('b','',name),r,o);return l;};
    const both=api.getPatch().layers;
    mixer.append(node('h3','','Volume'),fader(both[1].enabled===false?'Synth':'Both voices',Math.sqrt(api.bassVolume?.()??1),1.22,v=>api.setBassVolume(v*v),'Overall level'));
    if(both[1].enabled!==false)mixer.append(fader('Balance',Math.atan2(both[1].level??.75,both[0].level??.75)/(Math.PI/2),1,v=>{const p=copy(api.getPatch()),s=Math.hypot(p.layers[0].level??.75,p.layers[1].level??.75);p.layers[0].level=s*Math.cos(v*Math.PI/2);p.layers[1].level=s*Math.sin(v*Math.PI/2);apply(p,false);},'Balance of the two voices',v=>Math.abs(v-.5)<.015?'even':v<.5?'A louder':'B louder'));
    const ab=node('div','vl-row'),solo=both.findIndex(v=>v.solo);
    if(both[1].enabled===false)ab.append(button('＋ Add a second voice',addB));
    else ab.append(...[[-1,'Hear both'],[0,'Only A'],[1,'Only B']].map(([k,t])=>button(t,()=>{const p=copy(api.getPatch());p.layers.forEach((v,i)=>{v.solo=i===k;v.enabled=true;});apply(p);if(!api.hear?.playing())preview();},solo===k)),button('✕ Remove B',()=>{const p=copy(api.getPatch());p.layers[1].enabled=false;p.layers.forEach(v=>v.solo=false);store.layer=0;apply(p);}));
    mixer.append(ab,node('p','vl-say',both[1].enabled===false?'This sound is one voice. Most are. A second voice is a whole other sound on the same keys.':'Two voices play on every key you press. Balance them here, then change each one below.'));
    const pins=node('div','vl-row');pins.append(source,saveLayer);
    page.append(mixer,heading,pins,node('h3','vl-title','Voice '+AB+' · '+layer.name),node('p','vl-say','In order, top to bottom: this is the path the sound takes.'),
      accordion('1 · The wave',[enumField('Wave','waveform',waves,'sine'),slider('unison'),slider('detune'),slider('spread'),slider('subMix'),enumField('Sub octave','subOctave',[[-1,'−1 octave'],[-2,'−2 octaves']],-1,true),
        enumField('Sub wave','subWaveform',['sine','square'],'sine'),slider('fm'),slider('fmRatio'),slider('fmHold'),slider('noise')],true),
      accordion('2 · Morph & pulse width',[slider('morph'),enumField('Turns into','waveB',waves,'square'),enumField('Morph speed','morphSync',[[0,'Once a note'],[1,'Back and forth · 1 beat'],[2,'Back and forth · 2 beats'],[4,'Back and forth · 4 beats'],[8,'Back and forth · 8 beats']],0,true),...['morphTime','pwm','pwmRate','pw'].map(slider)]),
      accordion('3 · Dirt & bite',[slider('dirt'),enumField('Filter slope','slope',[[12,'Gentle · 12 dB'],[24,'Steep · 24 dB, like old analog']],12,true),slider('snarl'),slider('track')]),
      accordion('4 · Filter',[enumField('Filter type','filterType',[['lowpass','Low-pass · keeps the lows'],['bandpass','Band-pass · keeps the middle'],['highpass','High-pass · keeps the highs']],'lowpass'),...['cutoff','resonance','envAmount','filterDecay'].map(slider)]),
      accordion('5 · Volume shape',['attack','decay','sustain','release'].map(slider)),
      accordion('6 · Movement',[slider('wobble'),enumField('Wobble speed','wobbleSync',[[0,'Free'],[2,'2 beats'],[1,'1 beat'],[.75,'¾ beat'],[.5,'½ beat'],[1/3,'Triplet'],[.25,'¼ beat'],[.125,'⅛ beat']],0,true),...['wobbleRate','pitchEnv','pitchTime','vibrato','vibratoRate'].map(slider)]),
      accordion('7 · Talk',[slider('talk'),enumField('Starts on','vowelA',Object.entries(VOWELS).map(([k,v])=>[k,v[0]]),'ah'),enumField('Goes to','vowelB',Object.entries(VOWELS).map(([k,v])=>[k,v[0]]),'oo'),enumField('Talk speed','talkSync',[[0,'Once a note'],[.25,'¼ beat'],[.5,'½ beat'],[1,'1 beat'],[2,'2 beats'],[4,'4 beats']],0,true),slider('talkTime')]),
      accordion('8 · Keeps its own time',[slider('pulse'),slider('pulseCut'),enumField('Rhythm','pulseShape',Object.entries(PULSES).map(([k,v])=>[k,v[0]]),'chop'),enumField('Step length','pulseStep',[[1,'1 beat'],[.5,'½ beat'],[1/3,'Triplet'],[.25,'¼ beat'],[.125,'⅛ beat']],.25,true),enumField('Pitch jumps','hop',Object.entries(HOPS).map(([k,v])=>[k,v[0]]),'none')]),
      accordion('Pitch & place',[slider('offset'),slider('pan'),slider('altPan')],true),
      accordion('How the keys behave',[flag('Monophonic','mono',true),flag('Legato attack','legato',false),flag('Phase reset','phaseReset',true),
        enumField('Mono priority','priority',['last','low','high'],'last'),
        enumField('Glide on','glideMode',[['off','Off'],['legato','Overlap'],['always','All notes']],'off'),
        slider('glide'),enumField('Glide curve','glideCurve',['linear','exponential'],'linear')]),
      accordion('Pin a control to Play',[select('Control',Object.entries(parameters).map(([k,v])=>[k,v[0]]),store.pinKey,v=>store.pinKey=v),
        select('Play slot',[0,1,2,3].map(v=>[v,'Slot '+(v+1)]),store.pin,v=>store.pin=+v),
        button('Assign to slot',()=>{const p=copy(api.getPatch()),k=store.pinKey,[label,min,max,step]=parameters[k];
          p.pins ??=[
            {layer:0,key:'cutoff',label:'A Brightness',min:25,max:18000,step:1},
            {layer:0,key:'release',label:'A Release',min:.005,max:8,step:.005},
            {layer:0,key:'glide',label:'A Glide',min:0,max:2,step:.005},
            {layer:1,key:'level',label:'B Level',min:0,max:1,step:.01}];p.pins[store.pin]={layer:store.layer,key:k,label:(store.layer?'B ':'A ')+label,min,max,step};
          apply(p);announce('Pinned '+label+' to slot '+(store.pin+1)+'.');})]));
    return page;
  }
  function chain(p,where=store.route) {
    const obj=where===2?p:p.layers[where]; return obj.pedals || (obj.pedals=[]);
  }
  function linkedChanges(p,from,index,key,value) {
    if(!p.linkedDelay||from===2||!['time','feedback','sync','mode','division','seconds','beats'].includes(key))return;
    const a=chain(p,from), target=chain(p,1-from).filter(x=>x.type==='delay');
    if(a[index].type==='delay'){
      const other=target[a.slice(0,index).filter(x=>x.type==='delay').length];
      if(other)other[key]=value;
    }
  }
  function movePedal(from,to) {
    const p=copy(api.getPatch()), list=chain(p);
    if(from===to || from<0 || to<0 || from>=list.length || to>=list.length)return;
    list.splice(to,0,list.splice(from,1)[0]);store.openPedal=to;apply(p);preview();
  }
  function pedalsPage() {
    const p=api.getPatch(), page=node('div','vl-page');
    page.append(row(...['Voice A','Voice B','Both together'].map((s,i)=>button(s,()=>{store.route=i;store.openPedal=-1;render();},store.route===i))));
    const list=chain(copy(p)); let addType='drive';
    page.append(row(select('Add pedal',Object.entries(pedalDefs).map(([id,def])=>[id,def.name]),addType,v=>addType=v),
      button('Add',()=>{const patch=copy(api.getPatch()),fx=makePedal(addType);fx.enabled=true;const a=chain(patch);a.push(fx);store.openPedal=a.length-1;apply(patch);preview();}),
      button('Link A/B delay',()=>{const patch=copy(api.getPatch());
        patch.linkedDelay=!patch.linkedDelay;
        if(patch.linkedDelay)chain(patch,0).forEach((fx,i)=>{if(fx.type==='delay')Object.entries(fx).forEach(([k,v])=>linkedChanges(patch,0,i,k,v));});
        apply(patch);},p.linkedDelay)));
    if(!list.length)page.append(node('p','vl-hint','Signal passes straight through this chain. Add a pedal above.'));
    const board=node('div','vl-board');
    list.forEach((fx,i)=>{
      const def=pedalDefs[fx.type]; if(!def)return;
      const card=node('div','vl-card');card.dataset.index=i;
      const handle=button('⠿',()=>{});handle.classList.add('vl-grip');handle.setAttribute('aria-label','Drag '+def.name+' to reorder');handle.title='Drag to move';
      handle.onpointerdown=e=>{if(e.button!==0)return; e.preventDefault();handle.setPointerCapture(e.pointerId);card.classList.add('vl-moving');};
      handle.onpointercancel=()=>card.classList.remove('vl-moving');
      handle.onpointerup=e=>{card.classList.remove('vl-moving');const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('.vl-card');
        if(el && board.contains(el))movePedal(i,+el.dataset.index);};
      const edit=button(def.name,()=>{store.openPedal=store.openPedal===i?-1:i;render();},store.openPedal===i);
      const toggle=button(fx.enabled===false?'Bypassed':'On',()=>{const patch=copy(api.getPatch());chain(patch)[i].enabled=fx.enabled===false;apply(patch);preview();},fx.enabled!==false);
      const up=button('↑',()=>movePedal(i,i-1)),down=button('↓',()=>movePedal(i,i+1));up.disabled=i===0;down.disabled=i===list.length-1;
      up.setAttribute('aria-label','Move '+def.name+' earlier');down.setAttribute('aria-label','Move '+def.name+' later');
      const remove=button('Remove',()=>{const patch=copy(api.getPatch());chain(patch).splice(i,1);store.openPedal=-1;apply(patch);preview();});
      card.append(row(handle,edit,toggle,up,down,remove));
      if(i===store.openPedal){
        const knobs=node('div','vl-grid');
        for(const [key,param] of Object.entries(def.params)){
          const [label,min,max,step,initial]=param;
          const change=v=>{const patch=copy(api.getPatch());chain(patch)[i][key]=v;linkedChanges(patch,store.route,i,key,v);apply(patch,false);};
          knobs.append(control([label,min,max,step],fx[key]??initial,change,()=>preview()));
        }
        card.append(knobs);
      }
      board.append(card);
    });
    page.append(board,auditionBar());return page;
  }
  function stopSound() {
    clearTimeout(liftTimer);liftTimer=undefined;
    if(toneId!==undefined){liveEngine?.off(toneId);toneId=undefined;}
    if(oscillator){
      const osc=oscillator,gain=sineEnvelope;oscillator=null;sineEnvelope=null;
      const now=previewContext.currentTime;
      gain.gain.cancelScheduledValues(now);gain.gain.setTargetAtTime(0,now,.002);
      osc.onended=()=>{osc.disconnect();gain.disconnect();};osc.stop(now+.02);
    }
  }
  function stopAudition() {
    startToken++;clearInterval(timer);timer=undefined;audition=null;stopSound();
  }
  let referenceScope;
  async function engage(mode) {
    const turningOff=audition===mode;api.adjustments.stop();stopAudition();
    if(turningOff){render();return;}
    const token=startToken;
    try {
      const eng=await api.audio();
      if(startToken!==token)return;
      liveEngine=eng;previewContext=api.ctx();audition=mode;
      if(!referenceScope||referenceScope.context!==previewContext){referenceScope=previewContext.createAnalyser();referenceScope.fftSize=8192;}
      const strike=()=>{
        stopSound();
        const hz=bound(store.hz,16,8000),ctx=previewContext;
        if(store.tone==='Pure sine'){
          oscillator=ctx.createOscillator();sineEnvelope=ctx.createGain();oscillator.frequency.value=hz;
          sineEnvelope.gain.setValueAtTime(0,ctx.currentTime);sineEnvelope.gain.linearRampToValueAtTime(.15,ctx.currentTime+.006);
          oscillator.connect(sineEnvelope);sineEnvelope.connect(ctx.destination);sineEnvelope.connect(referenceScope);oscillator.start();
        }else{
          toneId='voice-lab-test';eng.on(toneId,69+12*Math.log2(hz/440),{ghost:false,accent:false});
        }
      };
      strike();
      if(mode==='Pulse'){liftTimer=setTimeout(stopSound,225);timer=setInterval(()=>{strike();liftTimer=setTimeout(stopSound,225);},700);}
      render();
    } catch(err){stopAudition();announce('Test tone unavailable: '+err.message);}
  }
  function restartTone(){if(audition){const mode=audition;stopAudition();engage(mode);}}
  function benchPage(){
    const page=node('section','vl-page');
    const toneMenu=select('Test signal',['Current voice','Pure sine'],store.tone,v=>{store.tone=v;restartTone();});
    const freq=control(['Test frequency',16,8000,.01,'Hz'],store.hz,v=>{
      store.hz=v;pitchLabel.textContent=noteName(69+12*Math.log2(v/440));if(oscillator)oscillator.frequency.setTargetAtTime(v,previewContext.currentTime,.01);
      else if(toneId!==undefined)liveEngine.slide(toneId,69+12*Math.log2(v/440));
    },()=>preview(null,true));
    const pitchLabel=node('b','vl-readout',noteName(69+12*Math.log2(store.hz/440)));
    page.append(row(toneMenu,pitchLabel,button('Hold tone',()=>engage('Hold'),audition==='Hold'),button('Pulse',()=>engage('Pulse'),audition==='Pulse')),
      freq);
    bench=node('canvas','vl-scope');bench.setAttribute('role','img');bench.setAttribute('aria-label','Live '+store.scope+' of the selected audio signal');
    page.append(bench);
    const patch=api.getPatch();
    page.append(row(select('Display',['Waveform','Spectrum','Spectrogram'],store.scope,v=>{store.scope=v;render();}),
      select('Trace',['Output','Oscillator','Left output','Right output',['Layer A','Voice A'],['Layer B','Voice B']],store.source,v=>{store.source=v;render();}),
      ...(store.scope==='Waveform'?[select('Time / division',[.25,.5,1,2,5,10,25,50,100,250].map(v=>[v,v+' ms']),store.timeDiv,v=>store.timeDiv=+v),
        button('Overlay raw',()=>{store.overlay=!store.overlay;render();},store.overlay)]:[]),
      button('Freeze',()=>{store.frozen=!store.frozen;freezeButtonText();},store.frozen)));
    function freezeButtonText(){const freeze=[...page.querySelectorAll('button')].find(x=>x.textContent==='Freeze');freeze?.setAttribute('aria-pressed',String(store.frozen));}
    page.append(node('p','vl-caption',store.scope==='Waveform'?'Signal amplitude over time · ten divisions · rising-edge trigger':
      store.scope==='Spectrum'?'Harmonic level vs frequency · logarithmic Hz axis':'Frequency vs time · newest sound at right · brighter pixels indicate stronger components'));
    page.append(node('h3','vl-title','Adjust while listening'),row(...patch.layers.map((v,i)=>button((i?'B · ':'A · ')+v.name,()=>{store.layer=i;render();},store.layer===i))),
      accordion('Tone & envelope',['cutoff','resonance','attack','decay','sustain','release','subMix','detune','fm'].map(slider),true));
    return page;
  }
  function drawScope(){
    if(!bench)return;
    const canvas=bench, context=canvas.getContext('2d');if(!context)return;
    let request,seconds=new Float32Array(16384), second=new Float32Array(16384), bins=new Uint8Array(8192);
    let lastFrame=0, captureCount=0, xLabel='';
    const history = new Map();
    function longTrace(source, chunk, required) {
      const now=source.context.currentTime;
      let h=history.get(source);
      if(!h || h.buffer.length!==required) {
        h={buffer:new Float32Array(required),write:0,time:now-source.fftSize/source.context.sampleRate};
        history.set(source,h);
      }
      const advance=Math.max(0,Math.round((now-h.time)*source.context.sampleRate));
      h.time+=advance/source.context.sampleRate;
      const count=Math.min(chunk.length,source.fftSize,advance);
      if(advance>count){
        const skipped=advance-count;
        if(skipped>=required) h.buffer.fill(0);
        else for(let j=0;j<skipped;j++)h.buffer[(h.write+j)%required]=0;
        h.write=(h.write+skipped)%required;
      }
      for(let j=source.fftSize-count;j<source.fftSize;j++){
        h.buffer[h.write]=chunk[j];h.write=(h.write+1)%required;
      }
      return h;
    }
    const colors={bg:'#071818',trace:'#76f9bf',second:'#ffbc68',grid:'#254745',text:'#a6c7bb'};
    function frame(t){
      request=requestAnimationFrame(frame);
      if(t-lastFrame<42||!canvas.isConnected||!canvas.getClientRects().length)return;
      lastFrame=t;
      const w=Math.max(120,Math.round(canvas.clientWidth)),h=Math.max(75,Math.round(canvas.clientHeight));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;captureCount=0;}
      if(store.frozen&&captureCount>0)return;
      const engine=api.adjustments.engine() || liveEngine;
      const reference=audition && store.tone==='Pure sine';
      const analyser=reference?referenceScope:store.source==='Oscillator'?engine?.rawAnalyser:
        store.source==='Left output'?engine?.stereoAnalysers?.[0]:store.source==='Right output'?engine?.stereoAnalysers?.[1]:store.source==='Layer A'?engine?.layerAnalysers?.[0]:store.source==='Layer B'?engine?.layerAnalysers?.[1]:engine?.analyser;
      const rate=analyser?.context.sampleRate || 48000, mainHeight=h-18;
      const needed=store.scope==='Waveform'?Math.min(32768,2**Math.ceil(Math.log2(Math.max(4096,store.timeDiv*.01*rate+rate/16)))):8192;
      if(analyser && analyser.fftSize!==needed)analyser.fftSize=needed;
      if(needed>seconds.length){seconds=new Float32Array(needed);second=new Float32Array(needed);}
      const logMax=Math.min(20000,rate/2);
      const hzAt=f=>20*(logMax/20)**f;
      const yForHz=hz=>Math.round((1-Math.log(hz/20)/Math.log(logMax/20))*(mainHeight-1));
      if(store.scope!=='Spectrogram'||captureCount===0){context.fillStyle=colors.bg;context.fillRect(0,0,w,h);}
      if(store.scope==='Spectrogram'){
        if(analyser)analyser.getByteFrequencyData(bins);else bins.fill(0);
        context.drawImage(canvas,1,0,w-1,mainHeight,0,0,w-1,mainHeight);
        for(let y=0;y<mainHeight;y++){
          const b=Math.round(hzAt(1-y/mainHeight)*needed/rate);
          const l=bins[b]/255;context.fillStyle='rgb('+Math.round(6+125*l*l)+','+Math.round(23+210*l)+','+Math.round(22+145*l)+')';
          context.fillRect(w-1,y,1,1);
        }
        xLabel='← time     ·     now';
      }else{
        context.strokeStyle=colors.grid;context.lineWidth=1;context.beginPath();
        for(let i=0;i<=10;i++){const x=Math.round(i*w/10)+.5;context.moveTo(x,0);context.lineTo(x,mainHeight);}
        for(let i=0;i<=4;i++){const y=Math.round(i*mainHeight/4)+.5;context.moveTo(0,y);context.lineTo(w,y);}context.stroke();
        if(store.scope==='Waveform'){
          const span=Math.max(16,Math.round(store.timeDiv*.01*rate));
          const raw=!reference && store.overlay?engine?.rawAnalyser:null;
          if(analyser)analyser.getFloatTimeDomainData(seconds);else seconds.fill(0);
          if(raw){if(raw.fftSize!==needed)raw.fftSize=needed;raw.getFloatTimeDomainData(second);}
          let cross=0;
          const search=Math.min(needed-span-1,Math.ceil(rate/16));
          for(let i=1;i<=search;i++)if(seconds[i-1]<=0&&seconds[i]>0){cross=i;break;}
          function trace(source,buffer,color){
            const long=span>=needed && source?longTrace(source,buffer,span):null;
            context.strokeStyle=color;context.lineWidth=1.7;context.beginPath();
            for(let x=0;x<w;x++){const index=Math.floor(x*span/w);const sample=long?long.buffer[(long.write+index)%span]:buffer[cross+index];const y=mainHeight*(.5-.47*bound(sample||0,-1,1));if(!x)context.moveTo(x,y);else context.lineTo(x,y);}
            context.stroke();
          }
          if(raw)trace(raw,second,colors.second);
          trace(analyser,seconds,colors.trace);
          xLabel=(span/rate*1000).toFixed(1)+' ms window'+(raw?' · amber raw / green trace':'');
        }else{
          if(analyser)analyser.getByteFrequencyData(bins);else bins.fill(0);
          context.strokeStyle=colors.trace;context.lineWidth=1.8;context.beginPath();
          for(let x=0;x<w;x++){const lo=Math.floor(hzAt(x/w)*needed/rate);
            const hi=Math.max(lo,Math.floor(hzAt((x+1)/w)*needed/rate));let peak=0;
            for(let b=lo;b<=hi;b++)peak=Math.max(peak,bins[b]||0);
            const y=mainHeight*(1-peak/255);if(!x)context.moveTo(x,y);else context.lineTo(x,y);}
          context.stroke();xLabel='';
        }
      }
      context.fillStyle=colors.bg;context.fillRect(0,mainHeight,w,18);
      context.fillStyle=colors.text;context.font='11px ui-monospace,monospace';context.fillText(xLabel,6,h-4);
      if(store.scope==='Spectrum'){
        for(const [hz,caption] of [[20,'20 Hz'],[200,'200 Hz'],[2000,'2 kHz'],[logMax,Math.round(logMax/1000)+' kHz']]){
          const x=bound(Math.log(hz/20)/Math.log(logMax/20)*w,3,w-context.measureText(caption).width-3);context.fillText(caption,x,h-4);
        }
      }
      if(store.scope==='Spectrogram'){context.fillText('2k',4,Math.max(12,yForHz(2000)));context.fillText('200',4,yForHz(200));}
      captureCount++;
    }
    request=requestAnimationFrame(frame);stopBench=()=>cancelAnimationFrame(request);
  }
  function render(){
    stopBench?.();bench=null;
    const tabs=row(...['Voices','Pedals','Bench'].map(s=>button(s,()=>{
      if(s!==store.tab)stopAudition();if(s!=='Bench')store.tone='Current voice';store.tab=s;render();
    },store.tab===s)));
    tabs.classList.add('vl-tabs');tabs.append(api.adjustments.toggle());
    const undo=button('↶ Undo',()=>api.undo?.()),redo=button('↷ Redo',()=>api.redo?.());
    undo.dataset.history='undo';redo.dataset.history='redo';undo.classList.add('vl-history');redo.classList.add('vl-history');
    undo.setAttribute('aria-label','Undo last sound change');redo.setAttribute('aria-label','Redo sound change');
    undo.disabled=!api.canUndo?.();redo.disabled=!api.canRedo?.();tabs.append(undo,redo);
    // Stays in reach while you scroll through the sliders.
    const listen=node('div','vl-listen');if(api.hear)listen.append(api.hear.button(),api.hear.menu(),button('❓',()=>api.hear.help()));listen.lastChild?.setAttribute('aria-label','How a synth sound works');
    const start=node('div','vl-start');start.append(node('h2','','Synth sound'),node('p','vl-say','Pick a sound, tap ▶ Hear it, then move things while it plays.'));
    element.replaceChildren(...(api.labExtras?[api.labExtras]:[]),start,listen,bank(),tabs,store.tab==='Voices'?voicePage():store.tab==='Pedals'?pedalsPage():benchPage());
    if(store.tab==='Bench')drawScope();
    viewKey=JSON.stringify(api.getPatch());
  }
  api.subscribePatch?.(()=>{
    if(editing)return;
    const next=JSON.stringify(api.getPatch());
    if(next===viewKey)return;
    store.savedName=api.getPatch().name;baseline=copy(api.getPatch());comparePatch=null;
    if(root.getClientRects().length)render();
  });
  window.addEventListener('phase-tab',e=>{
    if(e.detail!=='lab') {
      stopAudition();
      if(comparePatch){const edited=comparePatch;comparePatch=null;apply(edited,false);}
    }else {
      if(api.ctx())api.audio().then(engine=>liveEngine=engine).catch(()=>{});
      render();
    }
  });
  window.addEventListener('phase-history',()=>element.querySelectorAll('.vl-history').forEach(b=>{b.disabled=!(b.dataset.history==='undo'?api.canUndo?.():api.canRedo?.());}));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudition();});
  window.addEventListener('pagehide',stopAudition);
  render();return {stopAudition,refresh:render};
}
