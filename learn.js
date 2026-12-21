import {makeEngine, defaultPatch, makeFactoryPatch, makePedal, makeVoice, pedalDefs} from './engine.js';
import {tiers, courses, phraseNotes, loopSeconds, studies, genreNotes, practiceTasks} from './learn-data.js';
import {numberField, onRangeCommit} from './adjustment.js';

const css = document.createElement('link');
css.rel='stylesheet'; css.href=new URL('learn.css',import.meta.url).href;
document.head.append(css);
const clone = value => JSON.parse(JSON.stringify(value));
const $ = (el,s) => el.querySelector(s);
function element(tag, text, className) {
  const el=document.createElement(tag);
  if(text!==undefined) el.textContent=text;
  if(className) el.className=className;
  return el;
}
function button(text,action){
  const el=element('button',text);
  el.type='button'; el.addEventListener('click',action); return el;
}
function select(options,callback){
  const el=element('select');
  options.forEach(([value,label])=>el.append(new Option(label,value)));
  el.addEventListener('change',()=>callback(el.value)); return el;
}

function buildPatch(lesson,value) {
  const p=defaultPatch(), v=makeVoice(lesson.voice);
  p.bpm=84; p.layers=[v,{...makeVoice('Glass Bell'),enabled:false}];
  p.pedals=[]; v.pedals=[]; v.enabled=true; v.level=.65;
  if(lesson.phrase==='release') Object.assign(v,{attack:.008,sustain:.82,release:.23});
  if(lesson.phrase==='overlap') Object.assign(v,{mono:true,glide:.32,glideMode:'legato',legato:true});
  if(lesson.phrase==='priority') Object.assign(v,{mono:true,legato:true,glideMode:'off'});
  if(lesson.id==='mono'||lesson.phrase==='chord') v.mono=false;
  if(lesson.id==='wave'||lesson.id==='unison'||lesson.id==='detune'||lesson.id==='spread') Object.assign(v,{cutoff:4000,unison:3,detune:20});
  if(lesson.id==='vibrato-speed') v.vibrato=50;
  if(lesson.id==='filter-decay') Object.assign(v,{envAmount:3,cutoff:350});
  if(lesson.id?.startsWith('sub')) Object.assign(v,{subMix:.85,subOctave:-1});
  if(lesson.controls){
    const target=lesson.id==='build-layers'?p.layers[1]:v;
    target.enabled=true;
    for(const c of lesson.controls)target[c.key]=value[c.key];
  } else if(lesson.id==='pedal-order'){
    const trem={...makePedal('tremolo'),rate:4,depth:.98,sync:0,enabled:true};
    const verb={...makePedal('reverb'),mix:.6,decay:2.2,enabled:true};
    p.pedals=value?[verb,trem]:[trem,verb];
  } else if(lesson.pedal){
    const fx=makePedal(lesson.pedal);
    Object.assign(fx,{enabled:true});
    if('mix' in fx) fx.mix=.65;
    if(lesson.pedal==='delay'){fx.sync=0;fx.feedback=.33;fx.time=.28}
    if(lesson.pedal==='tremolo'){fx.sync=0;fx.depth=.85}
    if(lesson.pedal==='compressor'){fx.threshold=-30;fx.ratio=8}
    if(lesson.pedal==='eq') Object.assign(fx,{mid:8,freq:650});
    if(lesson.pedal==='chorus') fx.mix=.7;
    if(['eq','drive','filter'].includes(lesson.pedal))Object.assign(v,{waveform:'sawtooth',cutoff:11500,resonance:.7,envAmount:0,subMix:0});
    if(lesson.pedal==='filter')Object.assign(fx,{cutoff:320,resonance:7});
    if(lesson.pedal==='compressor')Object.assign(v,{attack:.001,decay:.16,sustain:.3,level:1});
    fx[lesson.control.key]=value; p.pedals=[fx];
  } else if(lesson.id==='layer') {
    p.layers[1].enabled=true;p.layers[1].offset=value;p.layers[1].level=.5;
  } else v[lesson.control.key]=value;
  return p;
}

// Original guide made of damped harmonic oscillators; exported songs are never used.
function addGuide(ctx,dest,base=0){
  const b=60/84;
  const pattern=[[0,52],[.5,59],[1,64],[1.5,67],[2,64],[2.5,59],[3,52],[3.5,59],[4,55],[4.5,62],[5,67],[6.5,55],[6.53,59],[6.57,62],[6.6,67]];
  for(const [beat,n] of pattern){
    const osc=ctx.createOscillator(),g=ctx.createGain(),t=base+b*beat;
    osc.type='triangle'; osc.frequency.value=440*2**((n-69)/12);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.048,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+.55);
    osc.connect(g).connect(dest); osc.start(t);osc.stop(t+.57);
  }
}
const rate=32000;
async function renderClip(p,notes,guide=false){
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const ctx=new Offline(2,Math.ceil(loopSeconds*rate),rate);
  let eng;
  if(guide) addGuide(ctx,ctx.destination);
  else {
    eng=makeEngine(ctx);
    eng.setPatch(p);
    const events=[];
    notes.forEach((n,i)=>{
      events.push([n.start+.012,true,i,n],[n.start+n.duration+.012,false,i,n]);
    });
    events.sort((a,b)=>a[0]-b[0]||Number(a[1])-Number(b[1]));
    for(const [t,on,i,n] of events) {
      if(on) eng.on('tutorial-'+i,n.midi,{ghost:n.ghost,accent:n.accent},t);
      else eng.off('tutorial-'+i,t);
    }
  }
  try {return await ctx.startRendering()} finally {if(eng)eng.dispose()}
}
function rms(buffer){
  let sum=0,count=0;
  for(let ch=0;ch<buffer.numberOfChannels;ch++){
    const d=buffer.getChannelData(ch);
    for(let i=0;i<d.length;i+=4){sum+=d[i]*d[i];count++}
  }
  return Math.sqrt(sum/count);
}

// Amplitude-normalized envelope, brightness and harmonic-band fingerprints are
// compared over the same performance. Students can reach a match by different settings.
const analysisCache=new WeakMap();
function signature(buffer){
  if(analysisCache.has(buffer))return analysisCache.get(buffer);
  const d=buffer.getChannelData(0),sampleRate=buffer.sampleRate,count=128;
  const norm=Math.max(.0001,rms(buffer)),vector=[];
  for(let k=0;k<count;k++){
    const start=Math.floor(k*d.length/count),end=Math.floor((k+1)*d.length/count);
    let e=0,edge=0,n=0;
    for(let i=Math.max(1,start);i<end;i+=3){e+=d[i]*d[i];edge+=(d[i]-d[i-1])**2;n++}
    vector.push(Math.log1p(2*Math.sqrt(e/n)/norm),Math.log1p(12*Math.sqrt(edge/n)/norm));
  }
  for(const f of [82.4,98,110,123.5,146.8,164.8,196,220,246.9,293.7,329.6,392,440,494,587,659,784,988,1318,1975,2636]){
    const coeff=2*Math.cos(2*Math.PI*f/sampleRate),win=1024;
    let accumulated=0,windows=0;
    for(let start=0;start+win<d.length;start+=win*2){
      let p=0,q=0;
      for(let i=start;i<start+win;i++){const y=d[i]+coeff*p-q;q=p;p=y}
      accumulated+=Math.max(0,p*p+q*q-coeff*p*q);windows++;
    }
    vector.push(4*Math.log1p(12*Math.sqrt(accumulated/windows)/win/norm));
  }
  analysisCache.set(buffer,vector);return vector;
}

export function setupLearn(root, api){
  root.classList.add('ps-learn');
  const catalog=courses(pedalDefs), byId=new Map(catalog.map(c=>[c.id,c]));
  let progress=[];
  try {const raw=JSON.parse(localStorage.getItem('phase-salvage:lessons:v1')||'[]');if(Array.isArray(raw))progress=raw.filter(x=>byId.has(x))} catch{}
  const solved=new Set(progress);
  let lesson=catalog[0],study=null,tier=0,val=lesson.control.start;
  let page='challenges',mode='target',playing=false,drawId=0,run=0,revision=0;
  let src=null,guideSrc=null,guideGain=null,guideBuffer=null,analyser=null,level=null,liveCtx=null;
  let origin=0,rendered=new Map(),hint=false,showGuide=true,view='envelope',noGhosts=false;
  let freelive=null,freeGen=0,soloMode='all',referenceClip=null,firstCount=true;
  const clicks=new Set();
  let practiceEngine=null, practiceBeat=null, beatBuffer=null, jamStart=0, practiceToken=0;
  let studyOpen='legend',studyVariant=false,practiceGhost=false,practiceAccent=false;
  let attempts=[],holds=new Map(),practiceFilter=650;
  function stopPractice(){
    practiceToken++;holds.clear();
    if(practiceEngine){practiceEngine.dispose();practiceEngine=null}
    if(practiceBeat){try{practiceBeat.stop()}catch{};practiceBeat.disconnect();practiceBeat=null}
    for(const el of root.querySelectorAll('.study-pad.held'))el.classList.remove('held');
  }
  let browseBy='genre',selectedFilter='All';
  root.innerHTML='<div class="learn-shell"><div class="learn-toolbar"><div class="learn-pages"></div><span class="learn-progress"></span></div><div class="learn-content"></div></div>';
  const shell=$ (root,'.learn-content');
  function progressText(){ $(root,'.learn-progress').textContent=solved.size+' / '+catalog.length+' matched';}
  function notify(s){const target=$(root,'.learn-feedback'); if(target)target.textContent=s;else api.status(s)}
  function stopAudio(){
    api.adjustments?.stop();
    stopPractice();for(const osc of clicks){try{osc.stop()}catch{}}clicks.clear();playing=false;run++;freeGen++;cancelAnimationFrame(drawId);
    for(const node of [src,guideSrc]) if(node){try{node.stop()}catch{};node.disconnect()}
    src=guideSrc=null;
    if(guideGain)guideGain.disconnect();if(level)level.disconnect();if(analyser)analyser.disconnect();guideGain=level=analyser=null;
    if(freelive){freelive.dispose();freelive=null}
    markButtons();
  }
  function markButtons(){
    for(const b of root.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',String(playing&&b.dataset.mode===mode));
    const stop=$(root,'.learn-stop');if(stop)stop.disabled=!playing;
  }
  function resetSelection(){
    stopAudio();revision++;rendered.clear();referenceClip=null;firstCount=true;hint=false;view='envelope';mode='target';noGhosts=false;soloMode='all';studyVariant=false;attempts=[];
  }
  function activeNotes(){
    if(study) {
      let n=phraseNotes(study.phrase);
      const experiment=practiceTasks[study.title];if(studyVariant&&experiment.change)n=experiment.change(n);
      if(noGhosts)n=n.filter(e=>!e.ghost);
      return n;
    }
    return phraseNotes(lesson.phrase);
  }
  function currentPatch(which){
    const p=study?makeFactoryPatch(study.voice,84):buildPatch(lesson,which==='target'?lesson.control.target:which==='initial'?lesson.control.start:val);
    if(study&&studyVariant){
      if(study.method==='Rhythmic echo')p.layers[0].pedals=p.layers[0].pedals.filter(fx=>fx.type!=='delay');
      if(study.method==='Filter movement')p.layers[0].cutoff=3200;
      if(study.method==='Unison weight'){p.layers[0].unison=1;p.layers[0].subMix=0;}
    }
    if(lesson.id==='build-layers'&&!study&&soloMode!=='all')p.layers[soloMode==='a'?1:0].enabled=false;
    return p;
  }
  async function clip(which){
    const key=study?'study'+noGhosts+studyVariant:lesson.id+':'+soloMode+':'+JSON.stringify(which==='target'?lesson.control.target:which==='initial'?lesson.control.start:val);
    if(!rendered.has(key)){
      if(rendered.size>12)rendered.clear();
      const pending=renderClip(currentPatch(which),activeNotes());rendered.set(key,pending);
      pending.catch(()=>rendered.delete(key));
    }
    return await rendered.get(key);
  }
  async function play(which,reset=false){
    api.adjustments?.stop();
    stopPractice();const token=++run;mode=which;
    try{
      await api.audio();const ctx=api.ctx();
      if(token!==run)return;
      const buf=await clip(which);
      if(which==='target')referenceClip=buf;
      const needsGuide=showGuide&&!study&&lesson.phrase==='release';
      if(needsGuide&&!guideBuffer)guideBuffer=await renderClip(null,[],true);
      if(token!==run)return;
      let startTime=ctx.currentTime+.025;
      if(!study&&lesson.id==='leave-gap'&&firstCount&&!playing){
        firstCount=false;
        for(let i=0;i<4;i++){
          const t=startTime+i*60/84,o=ctx.createOscillator(),g=ctx.createGain();
          o.frequency.value=i===0?900:650;g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.0001,t+.045);
          o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+.048);
          clicks.add(o);o.onended=()=>{clicks.delete(o);o.disconnect();g.disconnect()};
        }
        startTime+=4*60/84;
      }
      if(playing&&!reset&&startTime<origin)startTime=origin;
      const offset=playing&&!reset?((startTime-origin)%loopSeconds+loopSeconds)%loopSeconds:0;
      const sameGuide=playing&&!reset&&Boolean(guideSrc)===needsGuide;
      if(!playing||reset)origin=startTime;
      if(src){try{src.stop(startTime)}catch{};const old=src;old.onended=()=>old.disconnect()}
      if(!sameGuide&&guideSrc){guideSrc.stop();guideSrc.disconnect();guideSrc=null}
      liveCtx=ctx;
      if(!analyser){analyser=ctx.createAnalyser();analyser.fftSize=1024;analyser.connect(ctx.destination)}
      if(!level){level=ctx.createGain();level.connect(analyser)}
      const norm=(!study && (lesson.control.key==='level'||(lesson.pedal&&['output','mix','low','mid','high'].includes(lesson.control.key))))? .9 : Math.min(3,.105/Math.max(.01,rms(buf)));
      level.gain.value=norm;src=ctx.createBufferSource();src.buffer=buf;src.loop=true;src.connect(level);
      src.start(startTime,offset);
      if(needsGuide&&!sameGuide){
        guideSrc=ctx.createBufferSource();guideSrc.buffer=guideBuffer;guideSrc.loop=true;
        if(!guideGain){guideGain=ctx.createGain();guideGain.gain.value=1;guideGain.connect(ctx.destination)}
        guideSrc.connect(guideGain);guideSrc.start(startTime,offset);
      }
      playing=true;markButtons();draw();
    }catch(error){if(token===run){stopAudio();notify('Audio could not start. Tap Hear target to retry. '+error.message)}}
  }
  function draw(){
    cancelAnimationFrame(drawId);
    const canvas=$(root,'canvas');if(!canvas||!playing||!analyser)return;
    const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    if(view==='spectrogram'){
      g.drawImage(canvas,0,0,w-2,h,2,0,w-2,h);
      const bins=new Uint8Array(analyser.frequencyBinCount);analyser.getByteFrequencyData(bins);
      for(let y=0;y<h;y+=2){const hz=35*(10000/35)**(1-y/h);
        const bin=Math.min(bins.length-1,Math.round(hz/(liveCtx.sampleRate/analyser.fftSize)));
        const t=bins[bin]/255;g.fillStyle='rgb('+Math.round(241*t*t)+','+Math.round(190*t)+','+Math.round(122*t)+')';g.fillRect(0,y,2,2)}
    }else{
      g.fillStyle='#071a1c';g.fillRect(0,0,w,h);g.strokeStyle='#1c3738';g.lineWidth=1;g.beginPath();
      for(let i=1;i<16;i++){g.moveTo(w*i/16,0);g.lineTo(w*i/16,h)}g.stroke();
      if(view==='spectrum'){
        const bins=new Uint8Array(analyser.frequencyBinCount);analyser.getByteFrequencyData(bins);
        for(let x=0;x<w;x+=4){const hz=35*(10000/35)**(x/w),i=Math.min(bins.length-1,Math.floor(hz/(liveCtx.sampleRate/analyser.fftSize)));
          const v=h*bins[i]/255;g.fillStyle='#6fe6bb';g.fillRect(x,h-v,3,v)}
      }else if(view==='scope'){
        const data=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(data);g.strokeStyle='#89eed0';g.lineWidth=2;g.beginPath();
        for(let x=0;x<w;x++){const y=h*(.5-(data[Math.floor(x/w*data.length)]-128)/160);if(x)g.lineTo(x,y);else g.moveTo(x,y)}g.stroke();
      }else if(src?.buffer){
        if(hint&&referenceClip&&mode==='yours'){
          const ref=referenceClip.getChannelData(0);g.strokeStyle='#dea752';g.lineWidth=1;g.beginPath();
          for(let x=0;x<w;x++){const i=Math.floor(x/w*ref.length);let pk=0;for(let j=0;j<ref.length/w&&i+j<ref.length;j+=8)pk=Math.max(pk,Math.abs(ref[i+j]));const a=Math.min(h*.47,pk*h*1.65);g.moveTo(x,h/2-a);g.lineTo(x,h/2+a)}g.stroke();
        }
        const data=src.buffer.getChannelData(0);g.strokeStyle='#78e4c1';g.beginPath();
        for(let x=0;x<w;x++){const i=Math.floor(x/w*data.length);let peak=0;for(let j=0;j<data.length/w && i+j<data.length;j+=8)peak=Math.max(peak,Math.abs(data[i+j]));const a=Math.min(h*.47,peak*h*1.65);g.moveTo(x,h/2-a);g.lineTo(x,h/2+a)}g.stroke();
        if(!study&&lesson.id==='leave-gap'){for(const [beat,label] of [[5.4,'LIFT'],[6.5,'STRUM']]){const x=beat*w/8;g.fillStyle='#f1ac4a';g.fillRect(x,0,1,h);g.font='11px monospace';g.fillText(label,x+4,12)}}
        const x=((liveCtx.currentTime-origin+loopSeconds)%loopSeconds)/loopSeconds*w;g.fillStyle='#e3c775';g.fillRect(x,0,2,h);
      }
    }
    drawId=requestAnimationFrame(draw);
  }
  function pad(parent){
    const btn=element('button','Hold note · A2','learn-hold');btn.type='button';
    btn.setAttribute('aria-label','Hold to audition this note with your sound');
    let finger=null;
    async function press(e){
      if(finger!==null)return;
      finger=e.pointerId;btn.setPointerCapture(e.pointerId);stopAudio();const version=freeGen;
      try{
        await api.audio();if(version!==freeGen||finger!==e.pointerId)return;
        freelive=makeEngine(api.ctx());freelive.setPatch(currentPatch('yours'));freelive.on('preview',45,{});btn.classList.add('held');
      }catch(error){notify(error.message)}
    }
    function lift(){finger=null;btn.classList.remove('held');if(freelive){const eng=freelive;freelive=null;eng.off('preview');setTimeout(()=>eng.dispose(),2500)}}
    btn.addEventListener('pointerdown',press);btn.addEventListener('pointerup',lift);btn.addEventListener('pointercancel',lift);
    btn.addEventListener('keydown',async e=>{if(['Enter',' '].includes(e.key)&&!e.repeat){e.preventDefault();stopAudio();const v=freeGen;await api.audio();if(v!==freeGen)return;freelive=makeEngine(api.ctx());freelive.setPatch(currentPatch('yours'));freelive.on('preview',45,{});btn.classList.add('held')}});
    btn.addEventListener('keyup',e=>{if(['Enter',' '].includes(e.key))lift()});parent.append(btn);
  }
  function addVisual(parent){
    const row=element('div',undefined,'learn-row');
    const chooser=select([['envelope','Note envelope'],['scope','Oscilloscope'],['spectrum','Spectrum · 35 Hz–10 kHz'],['spectrogram','Spectrogram · 35 Hz–10 kHz']],v=>{view=v;draw()});
    chooser.setAttribute('aria-label','Listening visual');chooser.value=view;row.append(chooser);
    const canvas=element('canvas');canvas.width=720;canvas.height=80;canvas.setAttribute('aria-label','Selected sound visualizer');parent.append(row,canvas);
  }
  function transport(parent){
    const bar=element('div',undefined,'learn-row');
    for(const [key,label] of [['target','▶ Hear target'],['yours','▶ Hear yours']]){
      const b=button(label,()=>play(key));b.dataset.mode=key;bar.append(b);
    }
    const stop=button('Stop',stopAudio);stop.className='learn-stop';bar.append(stop);parent.append(bar);
  }
  function numericControl(box,c,value,update,audition){
    const row=element('div',undefined,'learn-knob');
    const title=c.unit ? c.label+' · '+c.unit : c.label;
    const slider=element('input');
    Object.assign(slider,{type:'range',min:c.lo,max:c.hi,step:c.step,value});
    slider.setAttribute('aria-label',title);
    const entry=numberField({
      label:title+' value',min:c.lo,max:c.hi,step:c.step,value,
      onCommit(next){slider.value=next;update(next);audition()}
    });
    slider.addEventListener('input',()=>{entry.value=slider.value;update(slider.valueAsNumber)});
    onRangeCommit(slider,audition);
    row.append(element('span',title),slider,entry);box.append(row);
  }
  function previewChallenge(c){
    if(freelive||practiceEngine)return;
    // Replace the running comparison on the same beat. A stopped transport gets a single preview.
    if(playing){
      if(mode==='yours'||api.adjustments?.allowed())play('yours');
    } else {
      api.adjustments?.preview(currentPatch('yours'),{
        seconds:lesson.phrase==='held'?.7:.32,
        glide:lesson.phrase==='overlap'||c.key==='priority'||c.key==='mono',
        alternate:c.key==='altPan'
      });
    }
  }
  function controlUi(box,c=lesson.control){
    const value=lesson.controls?val[c.key]:val;
    function update(v){
      val=lesson.controls?{...val,[c.key]:v}:v;
      revision++;
      if(freelive)freelive.setPatch(currentPatch('yours'));
    }
    if(!c.values){numericControl(box,c,value,update,()=>previewChallenge(c));return}
    const label=element('label',undefined,'learn-knob');
    const input=select(c.values.map((v,i)=>[i,c.labels[i]]),i=>{
      update(c.values[Number(i)]);previewChallenge(c);
    });
    input.value=String(c.values.indexOf(value));
    label.append(element('span',c.label),input);box.append(label);
  }
  async function check(){
    const activeLesson=lesson.id, snapshot=revision;
    if(lesson.controls){
      if(soloMode!=='all'){notify('Switch to Both to check the complete sound.');return}
      notify('Comparing the recorded sound…');
      try {
        const [target,mine,initial]=await Promise.all(['target','yours','initial'].map(clip));
        if(revision!==snapshot||activeLesson!==lesson.id)return;
        const targetSignature=signature(target);
        const distance = b=>signature(b).reduce((sum,n,i)=>sum+Math.abs(n-targetSignature[i]),0);
        const relative=distance(mine)/Math.max(.001,distance(initial));
        if(relative>.29){notify((relative<.67?'Closer. ':'Listen once more. ')+lesson.hint);return}
        solved.add(lesson.id);try{localStorage.setItem('phase-salvage:lessons:v1',JSON.stringify([...solved]))}catch{}
        progressText();notify('Sound matched. Play the riff yourself or save this version in Lab.');return;
      }catch(error){notify('Unable to compare audio: '+error.message);return}
    }
    const c=lesson.control;
    const distance=c.values?Number(c.target!==val):Math.abs(val-c.target)/Math.max(Math.abs(c.target-c.start),c.step*3);
    if(distance<=.17){
      solved.add(lesson.id);try{localStorage.setItem('phase-salvage:lessons:v1',JSON.stringify([...solved]))}catch{}
      progressText();notify('Matched. '+lesson.hint);
    } else notify((c.values?'Try the other positions. ':val<c.target?'Listen with a higher setting. ':'Try a lower setting. ')+lesson.hint);
  }
  function renderChallenges(){
    shell.replaceChildren();
    const nav=element('div',undefined,'learn-nav');
    const tierSel=select(tiers.map((t,i)=>[i,t]),v=>{tier=Number(v);lesson=catalog.find(l=>l.tier===tier);val=lesson.control.start;resetSelection();renderChallenges()});
    tierSel.setAttribute('aria-label','Challenge tier');tierSel.value=tier;
    const list=select(catalog.filter(c=>c.tier===tier).map(c=>[c.id,(solved.has(c.id)?'✓ ':'')+c.title]),id=>{lesson=byId.get(id);val=lesson.control.start;resetSelection();renderChallenges()});
    list.setAttribute('aria-label','Lesson');list.value=lesson.id;nav.append(tierSel,list);shell.append(nav);
    const body=element('section',undefined,'learn-card');body.append(element('h2',lesson.title),element('p',lesson.goal));
    transport(body);
    if(lesson.controls)for(const c of lesson.controls)controlUi(body,c);else controlUi(body);
    if(lesson.id==='build-layers'){
      const solo=select([['all','Both layers'],['a','Solo A'],['b','Solo B']],x=>{soloMode=x;if(playing)play(mode)});
      solo.setAttribute('aria-label','Layer audition');body.append(solo)
    }
    const aux=element('div',undefined,'learn-row');pad(aux);
    const hintButton=button('Show hint',()=>{hint=!hint;note.hidden=!hint;hintButton.textContent=hint?'Hide hint':'Show hint'});aux.append(hintButton);
    aux.append(button('Check match',check));
    if(lesson.id==='leave-gap') {const guide=button('Guitar guide '+(showGuide?'on':'off'),()=>{showGuide=!showGuide;guide.textContent='Guitar guide '+(showGuide?'on':'off');if(playing)play(mode)});aux.append(guide)}
    const note=element('p',lesson.hint+(lesson.id==='leave-gap'?' In Note envelope, hear Target then Yours to see the target tail in amber.':''),'learn-hint');note.hidden=!hint;
    body.append(aux,note);addVisual(body);
    const feed=element('p','','learn-feedback');feed.setAttribute('aria-live','polite');body.append(feed);
    const foot=element('div',undefined,'learn-row');
    foot.append(button('Use my sound in Lab',()=>{api.setPatch({...currentPatch('yours'),name:lesson.title+' study'});notify('Your practice sound is loaded. Open Lab to save a preset.')}));
    foot.append(button('Next lesson →',()=>{const i=catalog.indexOf(lesson);lesson=catalog[(i+1)%catalog.length];tier=lesson.tier;val=lesson.control.start;resetSelection();renderChallenges()}));
    body.append(foot);shell.append(body);markButtons();
  }
  function addPractice(parent){
    const controls=element('div',undefined,'learn-row');
    const start=button('Start drum loop',async ()=>{
      stopAudio();attempts=[];const token=practiceToken;
      try {
        await api.audio();const ctx=api.ctx();
        if(!beatBuffer){
          const o=new OfflineAudioContext(1,Math.ceil(loopSeconds*rate),rate);
          for(let j=0;j<16;j++){
            const beat=j*.5, t=beat*60/84+.003;
            const osc=o.createOscillator(), g=o.createGain();osc.type=j%2?'triangle':'sine';
            osc.frequency.setValueAtTime(j%2?1500:j%4===2?260:105,t);
            osc.frequency.exponentialRampToValueAtTime(j%2?910:j%4===2?112:43,t+.09);
            g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(j%2?.045:j%4===2?.16:.31,t+.002);
            g.gain.exponentialRampToValueAtTime(.0001,t+(j%2?.042:.15));osc.connect(g).connect(o.destination);osc.start(t);osc.stop(t+.17);
          }
          beatBuffer=await o.startRendering();
        }
        if(token!==practiceToken)return;
        practiceEngine=makeEngine(ctx);practiceEngine.setPatch(practicePatch());
        practiceBeat=ctx.createBufferSource();practiceBeat.buffer=beatBuffer;practiceBeat.loop=true;practiceBeat.connect(ctx.destination);
        jamStart=ctx.currentTime+.02;practiceBeat.start(jamStart);notify(practiceTasks[study.title].basis);
      }catch(err){notify('Unable to start the beat. '+err.message)}
    });
    const ghost=button('Ghost',()=>{practiceGhost=!practiceGhost;ghost.setAttribute('aria-pressed',String(practiceGhost))});ghost.setAttribute('aria-pressed',String(practiceGhost));
    const accent=button('Accent',()=>{practiceAccent=!practiceAccent;accent.setAttribute('aria-pressed',String(practiceAccent))});accent.setAttribute('aria-pressed',String(practiceAccent));
    const review=button('Review my phrase',()=>{
      stopAudio();
      if(!attempts.length){notify('Start the drum loop, then play a phrase on the pads.');return}
      const ghosts=attempts.filter(x=>x.ghost).length;
      let message;
      if(study.method==='Placement'){
        const near=attempts.map(n=>Math.abs(n.beat-4*Math.round(n.beat/4))).sort((a,b)=>a-b)[0];
        message='Closest attack to beat one: '+Math.round(near*60/84*1000)+' ms. Try another fill with the same anchor.';
      } else if(study.method==='Articulation')message=ghosts+' ghost '+(ghosts===1?'strike':'strikes')+' and '+(attempts.length-ghosts)+' pitched attacks. Replay the example with the ghosts muted to hear what they add.';
      else if(study.method==='Voice leading'){
        const arrival=attempts.findIndex((n,i)=>i>0&&n.midi===45&&attempts[i-1].midi===44);
        message=arrival>=0?'You approached A by a semitone. Try a rest in the same spot.':'Try G♯ just before A. Compare that arrival with the phrase you just played.';
      }else if(study.method==='Harmonics')message=attempts.some(n=>n.overlap&&n.midi>=60)?'You placed a high attack over a held note. Listen for each register as its own phrase.':'Hold low E with one thumb while playing high E or B with the other.';
      else if(study.method==='Filter movement')message='Compare this cutoff position with the darker example. Repeat the same notes and change only the brightness.';
      else message='You played '+attempts.length+' attacks. Each leaves room for an echo. Try half as many notes on the next pass.';
      notify(message);
    });
    controls.append(start,ghost,accent,review);parent.append(controls);
    const row=element('div',undefined,'study-pads');
    const notes=study.method==='Harmonics'?[[40,'E2'],[45,'A2'],[64,'E4'],[67,'G4'],[69,'A4'],[71,'B4']]:[[40,'E'],[43,'G'],[44,'G♯'],[45,'A'],[47,'B'],[52,'E↑']];
    for(const [midi,name] of notes){
      const key=element('button',name,'study-pad');
      const strike=id=>{
        if(!practiceEngine){notify('Tap Start drum loop first.');return}
        if(holds.has(id))return;
        const beat=Math.max(0,(api.ctx().currentTime-jamStart)*84/60);
        attempts.push({midi,beat,ghost:practiceGhost,overlap:holds.size>0});holds.set(id,key);
        practiceEngine.on(id,midi,{ghost:practiceGhost,accent:practiceAccent});key.classList.add('held');
      };
      const lift=id=>{holds.delete(id);practiceEngine?.off(id);if(![...holds.values()].includes(key))key.classList.remove('held')};
      key.type='button';key.addEventListener('pointerdown',e=>{key.setPointerCapture(e.pointerId);strike(e.pointerId)});
      key.addEventListener('pointerup',e=>lift(e.pointerId));key.addEventListener('pointercancel',e=>lift(e.pointerId));
      key.addEventListener('keydown',e=>{if([' ','Enter'].includes(e.key)&&!e.repeat){e.preventDefault();strike(key)}});
      key.addEventListener('keyup',e=>{if([' ','Enter'].includes(e.key))lift(key)});
      row.append(key);
    }
    parent.append(row);
    if(study.method==='Filter movement'){
      numericControl(parent,{label:'Live cutoff',unit:'Hz',lo:100,hi:4000,step:10},practiceFilter,
        value=>{practiceFilter=value;practiceEngine?.setPatch(practicePatch())},
        ()=>{if(!practiceEngine&&!playing)api.adjustments?.preview(practicePatch())});
    }
  }
  function practicePatch(){
    const patch=currentPatch('target');
    if(study?.method==='Filter movement')patch.layers[0].cutoff=practiceFilter;
    return patch;
  }
  function renderStudies(){
    shell.replaceChildren();const nav=element('div',undefined,'learn-nav');
    const by=select([['genre','Browse by genre'],['method','Browse by method']],choice=>{browseBy=choice;selectedFilter='All';resetSelection();renderStudies()});by.value=browseBy;by.setAttribute('aria-label','Browse studies by');
    const labels=[...new Set(studies.flatMap(s=>browseBy==='genre'?s.genre.split(' / '):[s.method]))];
    const filters=select(['All',...labels].map(x=>[x,x]),x=>{selectedFilter=x;study=null;resetSelection();renderStudies()});filters.value=selectedFilter;filters.setAttribute('aria-label','Filter studies');
    const found=studies.filter(s=>selectedFilter==='All'||(browseBy==='genre'?s.genre.split(' / '):[s.method]).includes(selectedFilter));if(!found.includes(study))study=found[0];
    const picker=select(found.map((s,i)=>[i,s.artist+' · '+s.title]),i=>{resetSelection();study=found[Number(i)];renderStudies()});picker.value=found.indexOf(study);picker.setAttribute('aria-label','Artist and method');
    nav.append(by,filters,picker);shell.append(nav);
    const card=element('section',undefined,'learn-card');card.append(element('h2',study.title),element('p',study.artist+' · '+study.genre+' · '+study.method));
    if(study.bio){const bio=element('p',undefined,'study-bio');bio.append(element('strong',(study.wizard?'Synth wizard':'Legend')+' · '+study.artist+'. '),document.createTextNode(study.bio));card.append(bio);}
    const voiceGroup=element('div',undefined,'study-voice');
    const voiceLabel=element('p','Factory voice · ');
    voiceLabel.append(element('strong',study.voice));
    const voiceButtons=element('div',undefined,'learn-row');
    const hear=button('Hear preset phrase',()=>{studyVariant=false;play('target')});
    hear.dataset.mode='target';
    const stop=button('Stop',stopAudio);stop.className='learn-stop';
    const load=button('Use voice on Play',()=>{
      stopAudio();
      api.setPatch(makeFactoryPatch(study.voice,api.songTempo?.() ?? api.getPatch().bpm));
      api.view('play');
      api.status(study.voice+' loaded');
    });
    voiceButtons.append(hear,stop,load);voiceGroup.append(voiceLabel,voiceButtons);card.append(voiceGroup);
    const sections=element('div',undefined,'learn-row');
    for(const [key,name] of [['genre','Defining characteristics'],['legend','Methods of the legends'],['play','Try it']]){
      const t=button(name,()=>{stopAudio();studyOpen=key;renderStudies()});t.setAttribute('aria-pressed',String(studyOpen===key));sections.append(t);
    }
    card.append(sections);
    if(studyOpen==='genre')card.append(element('p',genreNotes[study.genre]));
    else if(studyOpen==='legend')card.append(element('p',study.listen),element('p',study.try));
    else card.append(element('p',practiceTasks[study.title].basis));
    const variant=button(practiceTasks[study.title].action,()=>{
      studyVariant=!(playing&&mode==='variation');play(studyVariant?'variation':'target');
    });
    variant.dataset.mode='variation';card.append(variant);
    if(studyOpen==='play')addPractice(card);
    addVisual(card);
    const link=element('a','Listening reference ↗');link.href=study.url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);
    const info=element('p','The exercise is an original phrase.','learn-feedback');info.setAttribute('aria-live','polite');card.append(info);shell.append(card);markButtons();
  }
  function switchPage(p){
    resetSelection();page=p;study=null;
    for(const b of root.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===p));
    if(p==='challenges')renderChallenges();else renderStudies();
  }
  for(const [id,label] of [['challenges','Sound challenges'],['studies','Bass methods']]){
    const b=button(label,()=>switchPage(id));b.dataset.page=id;$(root,'.learn-pages').append(b);
  }
  window.addEventListener('phase-tab',e=>{if(e.detail!=='learn')stopAudio()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudio()});
  switchPage('challenges');progressText();
  return {stop:stopAudio};
}
