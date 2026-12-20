import {makeEngine, presets} from './engine.js';
import {revoiceTake} from './revoice.js';
import {clone,clamp,noteName,wav,download,demo,peaks,analyze,noteSpans,sliceEvents,sorted} from './tape-tools.js';

const UID=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const fmt=n=>Number(n||0).toFixed(2);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const asInt=(n,d)=>Math.max(0,Math.round(n!==''&&Number.isFinite(Number(n))?Number(n):d||0));
const $=(root,s)=>root.querySelector(s);
const slp=ms=>new Promise(r=>setTimeout(r,ms));
function dbOpen(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('phase-salvage-tape-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('tape');
    req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
  });
}
async function store(op,key,value){
  const db=await dbOpen();
  return new Promise((resolve,reject)=>{const tx=db.transaction('tape',op==='get'?'readonly':'readwrite'),s=tx.objectStore('tape');
    const r=op==='get'?s.get(key):s.put(value,key);let result;
    r.onsuccess=()=>result=r.result;tx.oncomplete=()=>{db.close();resolve(result);};tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||new Error('Storage unavailable'));};});
}
function applyEvent(engine,e,t){
  if(e.type==='on')engine.on(e.id,e.midi,{accent:e.accent,ghost:e.ghost},t);
  if(e.type==='off')engine.off(e.id,t);
  if(e.type==='slide')engine.slide(e.id,e.midi,t);
  if(e.type==='mute')engine.mute(t);
  if(e.type==='patch')engine.setPatch(e.patch,t);
}
async function render(take){
  const sr=44100;
  const patchTail=p=>{
    const release=Math.max(0,...p.layers.filter(l=>l.enabled!==false).map(l=>Number(l.release)||0));
    let chainTail=0;
    for(const rack of [p.pedals||[],...p.layers.map(l=>l.pedals||[])]){let sec=0;
      for(const ped of rack){if(ped.enabled===false)continue;if(ped.type==='reverb')sec+=(ped.decay||1.2)+(ped.predelay||0);
        if(ped.type==='delay'){const wait=ped.sync?60/(p.bpm||84)*ped.sync:ped.time||.24;
          sec+=wait*(1+Math.log(.0001)/Math.log(clamp(ped.feedback||0,.001,.9)));}}
      chainTail+=sec;
    }return release+chainTail;
  };
  const tail=clamp(Math.max(patchTail(take.patch),...take.events.filter(e=>e.type==='patch').map(e=>patchTail(e.patch)))+0.25,1,30);
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline)throw Error('Offline audio rendering unavailable in this browser.');
  if(take.duration>900)throw Error('Choose a loop of 15 minutes or less for a phone render.');
  const ctx=new Offline(2,Math.ceil((take.duration+tail)*sr),sr),e=makeEngine(ctx);
  e.setPatch(take.patch,0);const held=new Set();
  for(const ev of take.events){
    applyEvent(e,ev,Math.max(0,ev.t));
    if(ev.type==='on')held.add(ev.id); if(ev.type==='off')held.delete(ev.id); if(ev.type==='mute')held.clear();
  }
  for(const id of held)e.off(id,take.duration);
  try{const b=await ctx.startRendering();for(let c=0;c<2;c++){const x=b.getChannelData(c),n=Math.round(sr*.02);for(let j=0;j<n;j++)x[x.length-n+j]*=(n-j)/n;}return b;}finally{e.dispose();}
}
function audibleFrames(b,minimum){
  let last=Math.floor(minimum*b.sampleRate), end=b.length-1;
  const l=b.getChannelData(0),r=b.getChannelData(1);
  for(let i=end;i>=last;i--){if(Math.max(Math.abs(l[i]),Math.abs(r[i]))>.0001)return Math.min(b.length,i+Math.ceil(.03*b.sampleRate));}
  return Math.min(b.length,last);
}
function readAsDataURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});}
function decodeDataURL(url){
  if(typeof url!=='string'||!url.startsWith('data:')||!url.includes(';base64,'))throw Error('Invalid project audio');
  const comma=url.indexOf(','),s=atob(url.slice(comma+1)),bytes=new Uint8Array(s.length);
  for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);return new Blob([bytes],{type:url.slice(5,url.indexOf(';'))});
}
export function setupRecorder(root,api){
  const status=s=>{if(q('[data-feedback]'))q('[data-feedback]').textContent=s;api.status?.(s);};
  const q=sel=>$(root,sel);
  const btn=(id,label,extras='')=>'<button type="button" data-r="'+id+'" '+extras+'>'+label+'</button>';
  let song={name:'Wire & wood · demo',sourceKey:'demo',a:0,b:240/84,bpm:84,meter:4,downbeat:0,breather:false,countIn:true,snap:'free',regions:[],takes:[]};
  let inputBuffer=null,backingBlob=null,overview=[],trackLength=16*60/84,ctx=null,session=null,interval=null,saveTimer;
  let focused='',selectedNote=0,sourceNodes=new Set(),renders=new Map(),fit=null,gen=0,liveCurrent=null;
  let auditionId=0,auditionNodes=[],zoomStart=0,zoomEnd=trackLength,drag=null,matchA=null,matchB=null;
  let recent=[],pendingBackup=Promise.resolve(),storageReady=false,liveEngine,analysisPlaylist=null;
  let playbackRefs=new Set(),punch=null,compareSequence=0,fitBuffers=new Map(),startRequest=0;
  try{const oc=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,24000);
    inputBuffer=demo(oc);trackLength=inputBuffer.duration;overview=peaks(inputBuffer);zoomEnd=trackLength;
  }catch{}
  const originalAudio=new Map(),livePassAudio=new Map();
  const getTake=id=>[...song.takes,...recent].find(t=>t.id===id);
  const current=()=>getTake(focused);
  const state=()=>({name:song.name,recording:!!session?.record,playing:!!session,a:song.a,b:song.b,
    bpm:song.bpm,progress:session?clamp((ctx.currentTime-session.passStart)/(song.b-song.a),0,1):0,
    count:session?Math.max(0,Math.ceil((session.passStart-ctx.currentTime)*song.bpm/60)):0,peaks:overview,armed:!!session?.record});
  function scheduleSave(){
    if(!storageReady)return;
    clearTimeout(saveTimer);saveTimer=setTimeout(()=>{pendingBackup=pendingBackup.then(()=>store('put','song',clone(song))).catch(()=>status('Local save unavailable. Export a project backup.'));},250);
  }
  async function ready(){
    const activation=api.audio();await restored;liveEngine=await activation;ctx=api.ctx();
    if(!ctx)throw Error('Tap to enable sound first.');
    if(!inputBuffer){
      inputBuffer=backingBlob?await ctx.decodeAudioData(await backingBlob.arrayBuffer()):demo(ctx);
      trackLength=inputBuffer.duration;overview=peaks(inputBuffer);
      song.a=clamp(song.a,0,Math.max(0,trackLength-.03));song.b=clamp(song.b,song.a+.02,trackLength);
      zoomEnd=trackLength;refreshInputs();draw();
    }
  }
  function setRegion(a,b){
    if(session)stop();
    if(!Number.isFinite(a+b))return;
    song.a=clamp(Math.min(a,b),0,Math.max(0,trackLength-.03));song.b=clamp(Math.max(a,b),song.a+.025,trackLength);
    refreshInputs();scheduleSave();draw();
  }
  function grid(t){if(song.snap==='free')return t;const step=60/song.bpm*(song.snap==='bar'?song.meter:1);
    return song.downbeat+Math.round((t-song.downbeat)/step)*step;}
  function refreshInputs(){
    for(const k of ['a','b','bpm','meter','downbeat','snap'])if(q('[data-set="'+k+'"]'))q('[data-set="'+k+'"]').value=['a','b','downbeat'].includes(k)?fmt(song[k]):song[k];
    q('[data-set="breather"]').checked=song.breather;q('[data-set="countIn"]').checked=song.countIn;
    q('[data-name]').textContent=song.name;
    q('[data-regions]').innerHTML='<option value="">Saved loops</option>'+song.regions.map((r,i)=>'<option value="'+i+'">'+safe(r.name)+'</option>').join('');
    q('[data-view]').textContent='View '+fmt(zoomStart)+'–'+fmt(zoomEnd)+' s';
  }
  function draw(){
    const c=q('canvas');if(!c)return;const w=c.width,h=c.height,g=c.getContext('2d'),span=Math.max(.01,zoomEnd-zoomStart);
    const px=t=>(t-zoomStart)/span*w;
    g.fillStyle='#101c20';g.fillRect(0,0,w,h);g.fillStyle='#284938';g.fillRect(px(song.a),0,px(song.b)-px(song.a),h);
    g.strokeStyle='#315051';g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke();
    if(overview.length){g.fillStyle='#74d5ae';
      for(let i=0;i<w;i++){let val=overview[clamp(Math.floor((zoomStart+span*i/w)/trackLength*overview.length),0,overview.length-1)];
        if(inputBuffer&&span<trackLength*.3){const data=inputBuffer.getChannelData(0),a=Math.floor((zoomStart+span*i/w)*inputBuffer.sampleRate),step=Math.max(1,Math.floor(span*inputBuffer.sampleRate/w/15));
          val=0;for(let j=0;j<15;j++)val=Math.max(val,Math.abs(data[a+j*step]||0));}
        g.fillRect(i,h/2-Math.min(.95,val*1.8)*h/2,1,Math.max(1,Math.min(.95,val*1.8)*h));}}
    g.fillStyle='#ffc176';for(const [label,t] of [['A',song.a],['B',song.b]]){const x=clamp(px(t),0,w-2);g.fillRect(x,0,2,h);g.font='bold 16px monospace';g.fillText(label,clamp(x+3,0,w-13),18);}
    if(session){const t=ctx.currentTime-session.passStart;if(t>=0){g.fillStyle='white';g.fillRect(px(song.a+t),0,2,h);}}
  }
  function source(buffer,when,offset,length,gain=1){
    const s=ctx.createBufferSource(),v=ctx.createGain();s.buffer=buffer;v.gain.value=gain;s.connect(v).connect(ctx.destination);
    s.start(when,Math.max(0,offset),length);sourceNodes.add(s);s.onended=()=>{sourceNodes.delete(s);v.disconnect();s.disconnect();};return s;
  }
  function metronome(start){
    const beat=60/song.bpm;
    for(let n=0;n<song.meter;n++){const o=ctx.createOscillator(),v=ctx.createGain(),t=start+beat*n;
      o.frequency.value=n?660:940;v.gain.setValueAtTime(.055,t);v.gain.exponentialRampToValueAtTime(.0001,t+.055);
      o.connect(v).connect(ctx.destination);o.start(t);o.stop(t+.06);sourceNodes.add(o);o.onended=()=>{sourceNodes.delete(o);o.disconnect();v.disconnect();};}
  }
  const guitarLevel=()=>Number(q('[data-backing-gain]').value);
  function freshTake(start,patch,held){
    const events=[...held.values()].map(e=>({...clone(e),t:0}));
    return {id:UID(),name:'Pass '+(++session.number),patch:clone(patch),events,duration:song.b-song.a,start:song.a,sourceKey:song.sourceKey,from:start};
  }
  function endPass(partial=false,end=0){
    if(!session||!liveCurrent)return;
    let t=liveCurrent;liveCurrent=null;
    for(const id of playbackRefs)liveEngine?.off(id);playbackRefs.clear();
    if(partial){t.duration=clamp(end,0,t.duration);t.events=t.events.filter(e=>e.t<=t.duration);if(!t.duration)return;t.name+=' · partial';}
    if(session.automationBase){
      const base=session.automationBase,automation=t.events.filter(e=>e.type==='patch'||e.type==='mute');
      if(!automation.length)return;
      t={...t,patch:clone(base.patch),events:sorted([...clone(base.events.filter(e=>e.t<t.duration)),...automation]),name:base.name+' · FX '+session.number};
    }
    if(!t.events.some(e=>e.type==='on'))return;
    if(punch){const {base,a,b}=punch,clip={...t,events:t.events.map(e=>({...e,t:e.t+a}))};
      t={...clone(base),id:UID(),name:base.name+' · punch',events:sorted([...sliceEvents(base,0,a,'pre:'),...sliceEvents(clip,a,Math.min(b,a+t.duration),'new:',false),...sliceEvents(base,Math.min(b,a+t.duration),base.duration,'post:')])};
      if(partial&&end<.05)return;session.keepNext=true;
    }
    if(api.getLiveCapture && Number.isFinite(t.from)&&!punch){
      const id=t.id, start=t.from, duration=t.duration;
      livePassAudio.set(id,Promise.resolve(api.getLiveCapture(start,duration)).then(buf=>buf?wav(buf):null).catch(()=>null));
    }
    delete t.from;recent.unshift(t);for(const lost of recent.slice(12))livePassAudio.delete(lost.id);recent=recent.slice(0,12);if(!focused)focused=t.id;
    if(session.keepNext){session.keepNext=false;keep(t);}
    renderTakes();
  }
  function cuePass(t){
    const length=song.b-song.a;
    source(inputBuffer,t,song.a,length,guitarLevel());
    
  }
  function tick(){
    if(!session)return;const now=ctx.currentTime,len=song.b-song.a;
    if(now>=session.passStart+len){
      while(now>=session.passStart+len){endPass();session.passStart+=len+session.gap;
        if(session.gap)session.held.clear();
        liveCurrent=freshTake(session.passStart,api.getPatch(),session.held);
        session.replayIndex=0;}
      session.next=Math.max(session.next,session.passStart);
    }
    if(session.next<=now+.18){
      cuePass(session.next);if(session.gap)metronome(session.next+len);
      session.next+=len+session.gap;
    }
    if(session.automationBase){
      const events=session.automationBase.events;
      while(session.replayIndex<events.length && session.passStart+events[session.replayIndex].t<=now+.035){
        const ev=events[session.replayIndex++];
        if(ev.type==='patch')continue;
        const id='auto:'+ev.id;
        applyEvent(liveEngine,{...ev,id},Math.max(now,session.passStart+ev.t));
        if(ev.type==='on')playbackRefs.add(id);if(ev.type==='off')playbackRefs.delete(id);
      }
    }
    q('[data-clock]').textContent=(session.record?'REC ':'PLAY ')+(now<session.passStart?'count '+state().count:fmt(song.a+now-session.passStart)+' s');
    draw();
  }
  async function start(record=false,base=null){
    if(session){stop();return;}const request=++startRequest;await ready();if(request!==startRequest)return;stopAudition();await api.startLiveCapture?.();if(request!==startRequest){if(!session)api.stopLiveCapture?.();return;}
    const gap=song.breather?60/song.bpm*song.meter:0;
    const lead=record&&(song.countIn||punch)?60/song.bpm*song.meter:0;
    const origin=ctx.currentTime+.06+lead;
    session={record,passStart:origin,gap:record?gap:0,next:origin,number:0,held:new Map(),automationBase:base};
    if(record&&song.countIn)metronome(ctx.currentTime+.06);
    if(punch&&lead){const pre=Math.min(lead,song.a);if(pre>.01)source(inputBuffer,origin-pre,song.a-pre,pre,guitarLevel());}
    liveCurrent=freshTake(origin,api.getPatch(),session.held);
    session.replayIndex=0;
    interval=setInterval(tick,24);tick();status(record?'Loop capture armed. Each pass appears in Recent.':'Playing guitar loop. Keep can capture the phrase you just played.');
  }
  function stop(){
    startRequest++;if(!session)return;
    if(ctx.currentTime>=session.passStart)endPass(true,ctx.currentTime-session.passStart);
    for(const id of playbackRefs)liveEngine?.off(id);playbackRefs.clear();
    api.stopLiveCapture?.();session=null;liveCurrent=null;punch=null;clearInterval(interval);
    for(const s of sourceNodes){try{s.stop();}catch{}}sourceNodes.clear();q('[data-clock]').textContent='STOP';draw();renderTakes();
  }
  function event(e){
    if(!session)return;tick();if(!session||!liveCurrent||ctx.currentTime<session.passStart)return;
    if(session.automationBase&&!['mute','patch'].includes(e.type))return;
    const ev={type:e.type,t:clamp((e.time??ctx.currentTime)-session.passStart,0,song.b-song.a)};
    for(const k of ['id','midi','accent','ghost','patch'])if(e[k]!=null)ev[k]=clone(e[k]);
    if(ev.type==='on')session.held.set(ev.id,ev);
    if(ev.type==='slide'&&session.held.has(ev.id))session.held.set(ev.id,{...session.held.get(ev.id),midi:ev.midi});
    if(ev.type==='off')session.held.delete(ev.id);if(ev.type==='mute')session.held.clear();
    liveCurrent.events.push(ev);
  }
  async function getRendered(t){
    if(renders.has(t.id))return renders.get(t.id);
    const promise=(async()=>{const blob=originalAudio.get(t.id)||await store('get','audio:'+t.id).catch(()=>null);
      if(blob)return ctx.decodeAudioData(await blob.arrayBuffer());return render(t);})();
    renders.set(t.id,promise);try{return await promise;}catch(e){renders.delete(t.id);throw e;}
  }
  async function freeze(t){
    if(livePassAudio.has(t.id)){const id=t.id;void livePassAudio.get(id).then(async audio=>{if(audio){await store('put','live:'+id,audio);}}).catch(()=>status('Live take is available in this session. Export a backup.'));}
    try{const b=await getRendered(t),blob=wav(b,0,audibleFrames(b,t.duration));
      originalAudio.set(t.id,blob);await store('put','audio:'+t.id,blob);renders.delete(t.id);
    }catch(e){status('Performance saved; original audio render pending: '+e.message);}
  }
  function keep(t){
    if(!t)return status('Play a pass first.');
    if(!song.takes.some(v=>v.id===t.id)){song.takes.push(t);recent=recent.filter(v=>v.id!==t.id);void freeze(t);}
    focused=t.id;selectedNote=0;renderTakes();scheduleSave();status('Kept '+t.name+'.');
  }
  function quickKeep(){
    if(session&&liveCurrent?.events.some(e=>e.type==='on')){
      session.keepNext=true;status('Current pass marked to keep when it ends.');return;
    }
    keep(recent[0]||current());
  }
  function stopAudition(){
    compareSequence++;analysisPlaylist=null;auditionId++;for(const n of auditionNodes){try{n.stop();}catch{}}auditionNodes=[];
  }
  async function audition(t,patch=null,withGuitar=true){
    if(!t)throw Error('Select a pass first.');await ready();stop();stopAudition();const token=auditionId;
    const edited=patch?revoiceTake(t,patch):t;
    status('Preparing '+t.name+'…');const b=patch?await render(edited):await getRendered(t);
    if(token!==auditionId)return;
    const start=ctx.currentTime+.05;
    if(withGuitar&&t.sourceKey===song.sourceKey&&t.start<inputBuffer.duration)auditionNodes.push(source(inputBuffer,start,t.start,Math.min(t.duration,inputBuffer.duration-t.start),guitarLevel()));
    auditionNodes.push(source(b,start,0,b.duration));status('Auditioning '+t.name);
  }
  function version(t,suffix,changes={}){
    const n={...clone(t),...changes,id:UID(),name:(t.name.slice(0,60)+' · '+suffix).slice(0,100)};
    keep(n);return n;
  }
  function renderNotes(){
    const t=current(),list=q('[data-notes]'),items=t?noteSpans(t):[];
    if(!items.length){list.innerHTML='<option>Play a note first</option>';return;}
    selectedNote=clamp(selectedNote,0,items.length-1);
    list.innerHTML=items.map((n,i)=>'<option value="'+i+'">'+fmt(n.on.t)+' s · '+noteName(n.on.midi)+(Math.floor(n.on.midi/12)-1)+(n.on.ghost?' · ghost':'')+'</option>').join('');
    list.value=selectedNote;const n=items[selectedNote];
    q('[data-note-start]').value=fmt(n.on.t);q('[data-note-length]').value=fmt(Math.max(.01,n.end-n.on.t));
    q('[data-note-pitch]').value=n.on.midi;q('[data-note-ghost]').checked=!!n.on.ghost;q('[data-note-accent]').checked=!!n.on.accent;
  }
  function renderTakes(){
    const all=[...recent,...song.takes.slice().reverse()];
    const name=t=>safe(t.name);
    q('[data-takes]').innerHTML=all.length?all.map(t=>'<option value="'+safe(t.id)+'">'+(song.takes.includes(t)?'★ ':'↺ ')+name(t)+'</option>').join(''):'<option value="">No passes yet</option>';
    if(!getTake(focused))focused=all[0]?.id||'';q('[data-takes]').value=focused;
    const previous=q('[data-donor]').value,donors=all.filter(t=>t.id!==focused);
    q('[data-donor]').innerHTML=donors.length?donors.map(t=>'<option value="'+safe(t.id)+'">'+name(t)+'</option>').join(''):'<option value="">Need a second pass</option>';
    if(donors.some(t=>t.id===previous))q('[data-donor]').value=previous;
    q('[data-focused]').textContent=current()?current().name+' · '+fmt(current().duration)+' s · '+(current().patch.name||'Custom voice')+(current().unassignedAutomation?.length?' · '+current().unassignedAutomation.length+' unassigned motion events':''):'Recent holds the last 12 passes. Keep saves the performance and its synth audio.';
    renderNotes();
  }
  function editNote(){
    const old=current();if(!old)return;
    const work=clone(old),note=noteSpans(work)[selectedNote];if(!note)return;
    const next=clamp(+q('[data-note-start]').value,0,Math.max(0,work.duration-.01)),length=clamp(+q('[data-note-length]').value,.01,work.duration-next);
    const pitch=clamp(asInt(q('[data-note-pitch]').value,36),0,127),dp=pitch-note.on.midi,dt=next-note.on.t,ot=note.on.t;
    const targetID='edited-'+UID(),prevID=note.on.id,actions=work.events.filter(e=>e.id===prevID&&e.t>=ot&&e.t<=note.end);
    let offFound=false;
    for(const e of actions){if(e===note.on){e.t=next;e.midi=pitch;e.ghost=q('[data-note-ghost]').checked;e.accent=q('[data-note-accent]').checked;e.id=targetID;}
      else if(e.type==='off'){e.t=next+length;e.id=targetID;offFound=true;break;}
      else if(e.type==='slide'){e.t=clamp(e.t+dt,next,next+length-.001);e.midi+=dp;e.id=targetID;}}
    if(!offFound)work.events.push({type:'off',id:targetID,t:next+length});
    version(old,'note edit',{events:sorted(work.events)});
  }
  function comp(){
    const dest=current(),src=getTake(q('[data-donor]').value);if(!dest||!src)throw Error('Select two takes.');
    const a=clamp(+q('[data-ca]').value,0,dest.duration),b=clamp(+q('[data-cb]').value,a,Math.min(src.duration,dest.duration));
    if(b<=a+.005)throw Error('Set a valid phrase range in seconds from the start of the take.');
    const bring=q('[data-comp-sound]').checked;
    const parts=[...sliceEvents(dest,0,a,'before:'),...sliceEvents(src,a,b,'borrow:',bring),...sliceEvents(dest,b,dest.duration,'after:')];
    if(!bring)parts.push(...dest.events.filter(e=>e.type==='patch'&&e.t>=a&&e.t<b).map(clone));
    version(dest,'comp',{events:sorted(parts)});
  }
  async function exportWave(mode){
    const t=current();if(!t)throw Error('Select a take to export.');await ready();
    const b=await getRendered(t),frames=mode==='loop'?Math.round(t.duration*b.sampleRate):audibleFrames(b,t.duration);
    const file=wav(b,mode==='stem'?Math.round(t.start*b.sampleRate):0,frames);
    download(file,'Phase-Salvage_'+t.name.replace(/[^a-zA-Z0-9_-]/g,'-')+'_'+mode+'.wav');
    status('Exported stereo 44.1 kHz PCM WAV · synth only.');
  }
  async function getLive(t){
    if(!t)return null;return await livePassAudio.get(t.id)||await store('get','live:'+t.id).catch(()=>null);
  }
  async function liveOriginal(exp){
    const t=current(),blob=await getLive(t);if(!blob)throw Error('No live original for this version. Use the rendered WAV, or select its source pass.');
    if(exp){download(blob,'Phase-Salvage_live_'+t.id+'.wav');status('Exported the as-played pass.');return;}
    await ready();stop();stopAudition();const token=auditionId;
    const b=await ctx.decodeAudioData(await blob.arrayBuffer());if(token!==auditionId)return;
    const t0=ctx.currentTime+.04;if(t.sourceKey===song.sourceKey)auditionNodes.push(source(inputBuffer,t0,t.start,t.duration,guitarLevel()));
    auditionNodes.push(source(b,t0,0,b.duration));status('Playing original capture.');
  }
  async function takeBackup(){
    stop();await ready();const json={format:'phase-salvage-project',version:1,song:clone(song),voice:clone(api.getPatch()),settings:api.getSettings?.(),audio:{},live:{},source:null};
    if(backingBlob)json.source=await readAsDataURL(backingBlob);
    for(const t of song.takes){
      const live=await getLive(t);if(live)json.live[t.id]=await readAsDataURL(live);
      const b=originalAudio.get(t.id)||await store('get','audio:'+t.id).catch(()=>null);
      if(b)json.audio[t.id]=await readAsDataURL(b);else {const buf=await getRendered(t);json.audio[t.id]=await readAsDataURL(wav(buf,0,audibleFrames(buf,t.duration)));}
    }
    download(new Blob([JSON.stringify(json)],{type:'application/json'}),'Phase-Salvage.project.json');
    status('Project exported with backing, kept performances and rendered audio.');
  }
  async function restoreProject(file){
    const data=JSON.parse(await file.text());
    if(data.format!=='phase-salvage-project'||data.version!==1||!Array.isArray(data.song?.takes)||!Array.isArray(data.song.regions)||
      ![data.song.a,data.song.b,data.song.bpm,data.song.meter].every(Number.isFinite)||data.song.b<=data.song.a||
      data.song.takes.some(t=>typeof t.id!=='string'||!Array.isArray(t.events)||!Array.isArray(t.patch?.layers)||!Number.isFinite(t.duration)||t.duration<=0))throw Error('Unsupported project file.');
    await ready();stop();stopAudition();
    const blob=data.source?decodeDataURL(data.source):null,buffer=blob?await ctx.decodeAudioData(await blob.arrayBuffer()):demo(ctx);
    const lives=Object.entries(data.live||{}).map(([id,raw])=>[id,decodeDataURL(raw)]);
    const audios=Object.entries(data.audio||{}).map(([id,raw])=>[id,decodeDataURL(raw)]);
    song=data.song;backingBlob=blob;inputBuffer=buffer;trackLength=buffer.duration;zoomStart=0;zoomEnd=trackLength;overview=peaks(buffer);fit=null;matchA=matchB=null;
    recent=[];focused='';renders.clear();originalAudio.clear();
    if(blob)await store('put','source:'+song.sourceKey,blob);
    livePassAudio.clear();for(const [id,ba] of lives){livePassAudio.set(id,Promise.resolve(ba));await store('put','live:'+id,ba);}
    for(const [id,ba] of audios){originalAudio.set(id,ba);await store('put','audio:'+id,ba);}
    if(data.voice)api.setPatch(data.voice);api.restoreSettings?.(data.settings);api.setTempo?.(song.bpm);renderTakes();refreshInputs();draw();scheduleSave();status('Project restored.');
  }
  async function loadTrack(file){
    await ready();const token=++gen;status('Decoding '+file.name+'…');
    const b=await ctx.decodeAudioData(await file.arrayBuffer());if(token!==gen)return;
    stop();stopAudition();inputBuffer=b;trackLength=b.duration;overview=peaks(b);backingBlob=file;
    song.name=file.name;song.sourceKey=UID();song.regions=[];song.downbeat=0;zoomStart=0;zoomEnd=trackLength;fit=null;
    q('[data-results]').textContent='Choose whole track or selected loop for analysis.';
    setRegion(0,Math.min(trackLength,240/song.bpm));
    await store('put','source:'+song.sourceKey,file).catch(()=>status('Import works for this session. Export a backup to keep the source.'));
    scheduleSave();status('Imported '+file.name+' on this device.');
  }
  function currentDemoTake(){
    const d=song.b-song.a,unit=Math.min(60/song.bpm,d/4),events=[];
    [0,.5,1,1.85,3].forEach((step,i)=>{const t=unit*step,m=[40,40,43,45,47][i];if(t<d){events.push({type:'on',id:'fit'+i,t,midi:m},{type:'off',id:'fit'+i,t:Math.min(d,t+unit*.38)});}});
    return {id:'guide',patch:clone(api.getPatch()),name:'Guide phrase',duration:d,start:song.a,sourceKey:song.sourceKey,events:sorted(events)};
  }
  function applyFit(){
    if(!fit)return;const result=clone(fit.original);
    root.querySelectorAll('[data-tweak]').forEach(c=>{if(c.checked){const v=fit.changes[+c.dataset.tweak];result.layers[v.layer][v.key]=clone(v.value);}});
    result.name=(fit.original.name||'Custom')+' · '+(fit.explore?'Explore':'Fitted');return result;
  }
  function fitPanel(explore=false){
    if(!fit?.analysis)throw Error('Analyze the loop or track first.');
    const original=fit.original,changes=[],tweak=(layer,key,value)=>{const from=original.layers[layer]?.[key];if(from==null||value===from)return;changes.push({layer,key,value,from});};
    const crowded=fit.analysis.low>.35;
    original.layers.forEach((v,i)=>{
      if(q('[data-lock="'+i+'"]').checked||v.enabled===false)return;
      tweak(i,'release',Math.max(.03,+(v.release*(crowded?.55:.8)).toFixed(3)));
      tweak(i,'cutoff',Math.round(clamp(v.cutoff*(fit.analysis.high>.25?.8:1.25),90,14500)));
      if(i===1)tweak(i,'level',+(v.level*.8).toFixed(2));
      if(explore){tweak(i,'offset',clamp(v.offset+(i===0?-12:12),-48,48));
        if(i===1){tweak(i,'waveform',v.waveform==='triangle'?'sawtooth':'triangle');}}});
    fit.changes=changes;fit.explore=explore;
    q('[data-tweaks]').innerHTML=changes.map((v,i)=>'<label><input type="checkbox" data-tweak="'+i+'" checked> '+(v.layer?'B':'A')+' '+safe(v.key)+' · '+safe(v.from)+' → '+safe(v.value)+'</label>').join(' ')||'Unlock a layer to try adjustments.';
  }
  async function compareFit(which){
    if(!fit)throw Error('Analyze first.');await ready();stop();
    const take=current()||currentDemoTake(),patch=which==='original'?fit.original:applyFit();
    const cacheKey=take.id+JSON.stringify(patch),token=++compareSequence;
    let p=fitBuffers.get(cacheKey);
    if(!p){const input=revoiceTake(take,patch);p=render(input).then(buffer=>{
      let rms=0,count=0;for(let c=0;c<2;c++){const x=buffer.getChannelData(c),end=Math.min(x.length,Math.ceil(take.duration*buffer.sampleRate));
        for(let i=0;i<end;i+=16){rms+=x[i]*x[i];count++;}}
      return {buffer,level:clamp(.13/Math.max(.001,Math.sqrt(rms/Math.max(1,count))),.2,3)};
    });if(fitBuffers.size>5)fitBuffers.clear();fitBuffers.set(cacheKey,p);}
    status('Preparing comparison…');const {buffer,level}=await p;if(token!==compareSequence)return;
    const when=ctx.currentTime+.045, length=take.duration, same=analysisPlaylist?.id===take.id;
    const anchor=same?analysisPlaylist.anchor:when,offset=((when-anchor)%length+length)%length;
    const loopSrc=(buf,from,amp)=>{const src=ctx.createBufferSource(),g=ctx.createGain();
      src.buffer=buf;src.loop=true;src.loopStart=from;src.loopEnd=from+length;
      g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(amp,when+.012);
      src.connect(g).connect(ctx.destination);src.start(when,from+offset);src._gain=g;src.onended=()=>{g.disconnect();src.disconnect();};return src;};
    if(!same){stopAudition();analysisPlaylist={id:take.id,anchor};
      if(take.sourceKey===song.sourceKey&&take.start+length<=inputBuffer.duration+.01)auditionNodes.push(loopSrc(inputBuffer,take.start,guitarLevel()));}
    if(analysisPlaylist.voice){const old=analysisPlaylist.voice;old._gain.gain.setTargetAtTime(0,when,.004);old.stop(when+.025);auditionNodes=auditionNodes.filter(n=>n!==old);}
    const voice=loopSrc(buffer,0,level);analysisPlaylist.voice=voice;auditionNodes.push(voice);
    status((which==='original'?'Original':'Fitted')+' · same loop, matched audition level.');
  }
  async function analysis(whole){
    await ready();status('Listening for pitch classes and spectral balance…');await slp(25);
    const result=analyze(inputBuffer,whole?0:song.a,whole?trackLength:song.b);
    if(!result.keys.length)throw Error('No clear pitch energy in this section.');
    fit={original:clone(api.getPatch()),analysis:result,changes:[],explore:false};
    q('[data-results]').innerHTML='<p>Key candidates · tap to highlight the pads</p>'+result.keys.map(k=>btn('key',safe(noteName(k.root)+' '+k.scale),'data-key="'+k.root+'" data-scale="'+k.scale+'"')).join(' ')+
      '<p>Audition ideas · blend, fill, or stand out</p>'+[result.high>.25?'Hollow Reed':'Slow Bloom',result.low>.35?'Wood Pluck':'Round Bass','Glass Bell'].map((n,i)=>btn('rec-preset',safe(['Blend','Fill','Stand out'][i]+' · '+n),'data-preset="'+n+'"')).join(' ');
    fitPanel(false);status('Suggestions ready. Compare using your selected take or the guide phrase.');
  }
  const row=(...x)=>'<div class="tape-row">'+x.join(' ')+'</div>';
  const number=(key,label,step,min,max)=>'<label>'+label+' <input type="number" data-set="'+key+'" step="'+step+'" min="'+min+'" max="'+max+'"></label>';
  const section=(name,parts,open=false)=>'<details '+(open?'open':'')+'><summary>'+name+'</summary>'+parts.join('')+'</details>';
  root.innerHTML='<div class="tape-panel"><header><h2>Loop deck</h2><strong data-name></strong> <output data-clock>STOP</output></header>'+
    row(btn('play','▶ Loop'),btn('rec','● Record passes'),btn('stop','■ Stop'),btn('keep','★ Keep pass'),btn('prev','Keep previous'))+
    '<canvas width="960" height="80" data-wave aria-label="Loop start and end handles; use the numeric inputs below for keyboard access"></canvas>'+
    '<small data-view></small>'+row(btn('zoom','Zoom to loop'),btn('all','Full track'),btn('listen','Show waveform'),btn('set-a','Set A here'),btn('set-b','Set B here'))+
    section('Guitar track & loop',[
      '<label>Import audio <input type="file" accept="audio/*,.wav,.mp3,.m4a,.aiff,.flac" data-track></label>',
      row(number('a','A · seconds','.01',0,86400),number('b','B · seconds','.01',0,86400),
      '<label>Snap <select data-set="snap"><option value="free">Free</option><option value="beat">Beat</option><option value="bar">Bar</option></select></label>'),
      row(number('bpm','BPM',1,30,300),number('meter','Beats/bar',1,1,12),number('downbeat','Bar 1 starts (s)','.01',0,86400)),
      row('<label><input data-set="countIn" type="checkbox" checked> First count-in</label>','<label><input data-set="breather" type="checkbox"> Bar between passes</label>'),
      '<label>Guitar monitor <input type="range" min="0" max="1" step=".01" value=".65" data-backing-gain></label>',
      row('<input data-region-name placeholder="Loop name" aria-label="Loop name">',btn('region','Save region'),'<select data-regions aria-label="Saved loops"></select>')],true)+
    section('Passes & versions',[
      row('<select aria-label="Takes" data-takes></select>',btn('keep-select','★ Keep selected'),btn('hear','Hear with guitar'),btn('solo','Hear solo'),btn('stop','Stop')),
      '<p data-focused></p>',
      row('<input data-take-name placeholder="Take name" aria-label="Take name">',btn('rename','Rename')),
      row(btn('recall','Recall sound'),btn('voice-version','New version with live sound'),btn('automation','Record FX pass')),
      row(btn('aa','Set compare A'),btn('ab','Set compare B'),btn('hear-a','Hear A'),btn('hear-b','Hear B')),
      row(btn('wav-loop','Export exact loop WAV'),btn('wav-stem','Export Ardour stem WAV')),row(btn('hear-live','Hear live original'),btn('wav-live','Export live original WAV'))],true)+
    section('Edit a note',[
      '<p>Times are seconds from the start of the take. Every edit makes a new version.</p>',
      '<select data-notes aria-label="Recorded notes"></select>',
      row('<label>Start <input data-note-start type="number" min="0" step=".01"></label>',
      '<label>Length <input data-note-length type="number" min=".01" step=".01"></label>',
      '<label>MIDI pitch <input data-note-pitch type="number" min="0" max="127"></label>'),
      row('<label><input type="checkbox" data-note-ghost> Ghost</label>','<label><input type="checkbox" data-note-accent> Accent</label>',btn('edit','Save edited version'),btn('remove-note','Remove note in new version')),
      row('<label>Sixteenth timing <input type="range" min="0" max="1" step=".05" value=".5" data-quant></label>',btn('quantize','Keep timing variation'))])+
    section('Borrow a phrase',[
      '<p>Choose the source take. The selected take above receives the phrase as a new version.</p>',
      row('<select data-donor aria-label="Phrase source"></select>','<label>From (s) <input type="number" step=".01" min="0" value="0" data-ca></label>',
      '<label>Through (s) <input type="number" step=".01" min="0" value="1" data-cb></label>'),
      row('<label><input type="checkbox" data-comp-sound> Use source sound & pedal moves</label>',btn('comp','Keep comp'),btn('punch','Punch this range'))])+
    section('Analyze & fit',[
      row(btn('analyze-loop','Analyze loop'),btn('analyze-track','Analyze track')),
      '<div data-results>Choose your track or loop for an on-device estimate.</div>',
      row('<label><input data-lock="0" type="checkbox"> Lock A</label>','<label><input data-lock="1" type="checkbox"> Lock B</label>',btn('fit','Fit'),btn('explore','Explore')),
      '<div data-tweaks></div>',row(btn('original','Hear original'),btn('fitted','Hear fitted'),btn('load-fit','Load fitted in Lab'))])+
    section('Portable project',[
      '<p>Downloads contain your guitar track, kept takes, sound settings and rendered bass. Recent passes must be kept first.</p>',
      row(btn('backup','Download project'),'<label>Restore project <input type="file" accept=".json" data-backup></label>')])+
    '<p data-feedback role="status"></p></div>';
  refreshInputs();renderTakes();draw();
  root.addEventListener('change',async ev=>{const el=ev.target;
    try{
      if(el.matches('[data-track]')&&el.files[0]){await loadTrack(el.files[0]);el.value='';}
      if(el.matches('[data-backup]')&&el.files[0]){await restoreProject(el.files[0]);el.value='';}
      if(el.matches('[data-set]')){
        const k=el.dataset.set;
        if(k==='a'||k==='b')setRegion(k==='a'?grid(+el.value):song.a,k==='b'?grid(+el.value):song.b);
        else{if(session)stop();
          if(k==='breather'||k==='countIn')song[k]=el.checked;
          else if(k==='snap')song.snap=el.value;
          else song[k]=clamp(+el.value,+el.min,+el.max);
          api.setTempo?.(song.bpm);refreshInputs();scheduleSave();}
      }
      if(el.matches('[data-regions]')&&el.value!==''){const r=song.regions[+el.value];setRegion(r.a,r.b);}
      if(el.matches('[data-takes]')){focused=el.value;selectedNote=0;renderTakes();}
      if(el.matches('[data-notes]')){selectedNote=+el.value;renderNotes();}
    }catch(e){status(e.message);}
  });
  root.addEventListener('click',async ev=>{
    const el=ev.target.closest('[data-r]');if(!el)return;
    const op=el.dataset.r;
    try{
      switch(op){
        case 'listen':await ready();status('Waveform loaded. Drag either edge or enter exact times.');break;
        case 'set-a':case 'set-b':{if(!session)throw Error('Play the loop, then mark the point as it passes.');
          const t=grid(song.a+clamp(ctx.currentTime-session.passStart,0,song.b-song.a));setRegion(op==='set-a'?t:song.a,op==='set-b'?t:song.b);await start(false);break;}
        case 'play':await start(false);break;
        case 'rec':await start(true);break;
        case 'stop':stop();stopAudition();status('Stopped.');break;
        case 'keep':quickKeep();break;
        case 'prev':keep(recent[0]);break;
        case 'keep-select':keep(current());break;
        case 'all':zoomStart=0;zoomEnd=trackLength;refreshInputs();draw();break;
        case 'zoom':{const d=song.b-song.a;zoomStart=clamp(song.a-d*.15,0,trackLength);zoomEnd=clamp(song.b+d*.15,0,trackLength);refreshInputs();draw();break;}
        case 'region':song.regions.push({a:song.a,b:song.b,name:(q('[data-region-name]').value.trim()||'Loop '+(song.regions.length+1)).slice(0,100)});refreshInputs();scheduleSave();break;
        case 'hear':case 'solo':await audition(current(),null,op==='hear');break;
        case 'rename':{const t=current(),nm=q('[data-take-name]').value.trim();if(t&&nm){t.name=nm.slice(0,100);renderTakes();scheduleSave();}break;}
        case 'recall':if(current())api.setPatch(clone(current().patch));break;
        case 'voice-version':if(current()){const mapped=revoiceTake(current(),api.getPatch());version(current(),'revoiced',{patch:mapped.patch,events:mapped.events,unassignedAutomation:mapped.unassignedAutomation});}break;
        case 'automation':if(current()){const t=current();if(t.sourceKey!==song.sourceKey)throw Error('Load the matching backing track first.');stop();setRegion(t.start,t.start+t.duration);api.setPatch(clone(t.patch));await start(true,t);}break;
        case 'aa':matchA=current();status('Set reference A.');break;
        case 'ab':matchB=current();status('Set reference B.');break;
        case 'hear-a':await audition(matchA);break;
        case 'hear-b':await audition(matchB);break;
        case 'wav-loop':case 'wav-stem':await exportWave(op.slice(4));break;
        case 'edit':editNote();break;
        case 'remove-note':{const t=current(),n=t&&noteSpans(t)[selectedNote];if(n)version(t,'note removed',{events:t.events.filter(e=>!(e.id===n.on.id&&e.t>=n.on.t&&e.t<=n.end))});break;}
        case 'quantize':{const t=current();if(!t)break;const work=clone(t),step=60/song.bpm/4,k=+q('[data-quant]').value;
          const moved=new Set();for(const n of noteSpans(work)){
            const start=n.on.t,gridStart=song.downbeat-t.start,nearest=gridStart+Math.round((start-gridStart)/step)*step;
            const dt=clamp((nearest-start)*k,-start,work.duration-n.end);
            for(const e of work.events){if(!moved.has(e)&&e.id===n.on.id&&e.t>=start&&e.t<=n.end){e.t+=dt;moved.add(e);}}}
          version(t,'timing '+Math.round(k*100)+'%',{events:sorted(work.events)});break;}
        case 'comp':comp();break;
        case 'punch':{const base=current();if(!base||base.sourceKey!==song.sourceKey)throw Error('Choose a take from the current track.');
          const a=clamp(+q('[data-ca]').value,0,base.duration),b=clamp(+q('[data-cb]').value,0,base.duration);
          if(b<=a+.025)throw Error('Choose a longer punch range.');stop();setRegion(base.start+a,base.start+b);api.setPatch(clone(base.patch));
          punch={base,a,b};await start(true);status('Punch armed. Each played repair is kept as a new comp.');break;}
        case 'analyze-loop':case 'analyze-track':await analysis(op==='analyze-track');break;
        case 'key':api.key?.(+el.dataset.key,el.dataset.scale);break;
        case 'rec-preset':{const v=presets.find(v=>v.name===el.dataset.preset);if(v){const p=clone(api.getPatch());p.layers[0]=clone(v);p.name=v.name;p.layers[1].enabled=false;api.setPatch(p);fit.original=clone(p);fitPanel(false);}break;}
        case 'fit':case 'explore':fitPanel(op==='explore');break;
        case 'original':case 'fitted':if(!fit)throw Error('Analyze first.');await compareFit(op);break;
        case 'load-fit':{const p=applyFit();if(!p)throw Error('Analyze first.');stopAudition();api.setPatch(p);api.view?.('lab');status('Fitted sound loaded. Use Save As in Voice Lab.');break;}
        case 'hear-live':case 'wav-live':await liveOriginal(op==='wav-live');break;
        case 'backup':await takeBackup();break;
      }
    }catch(e){status(e.message||'Action unavailable.');}
  });
  const wave=q('[data-wave]'),pointers=new Map();
  const coord=e=>{const box=wave.getBoundingClientRect();return clamp((e.clientX-box.left)/box.width,0,1);};
  wave.addEventListener('pointerdown',e=>{if(session)stop();wave.setPointerCapture(e.pointerId);pointers.set(e.pointerId,coord(e));
    const span=zoomEnd-zoomStart,t=zoomStart+span*coord(e);
    if(pointers.size===2){const [x,y]=[...pointers.values()];drag={pinch:true,x0:Math.min(x,y),x1:Math.max(x,y),span,origin:zoomStart};}
    else drag={which:Math.abs(song.a-t)<Math.abs(song.b-t)?'a':'b'};});
  wave.addEventListener('pointermove',e=>{
    if(!drag||!pointers.has(e.pointerId))return;pointers.set(e.pointerId,coord(e));
    if(drag.pinch&&pointers.size===2){const [x,y]=[...pointers.values()],dist=Math.max(.02,Math.abs(x-y));
      const span=clamp(drag.span*(drag.x1-drag.x0)/dist,.1,trackLength),anchor=drag.origin+drag.span*(drag.x1+drag.x0)/2;
      zoomStart=clamp(anchor-span*(x+y)/2,0,trackLength-span);zoomEnd=zoomStart+span;refreshInputs();draw();return;}
    if(drag.which){const t=grid(zoomStart+(zoomEnd-zoomStart)*coord(e));if(drag.which==='a')setRegion(Math.min(t,song.b-.03),song.b);else setRegion(song.a,Math.max(t,song.a+.03));}});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])wave.addEventListener(type,e=>{pointers.delete(e.pointerId);drag=null;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){const armed=session?.record;stop();stopAudition();if(armed&&recent[0]&&recent[0].name.endsWith('partial'))keep(recent[0]);}});
  const restored=(async()=>{try{
    const s=await store('get','song');if(s?.takes&&s.regions){song=s;trackLength=Math.max(song.b,1);zoomEnd=trackLength;
      if(song.sourceKey!=='demo'){inputBuffer=null;overview=[];backingBlob=await store('get','source:'+song.sourceKey);}else{trackLength=inputBuffer?.duration||trackLength;zoomEnd=trackLength;}
      focused=song.takes.at(-1)?.id||'';refreshInputs();renderTakes();draw();}
    }catch{status('Local storage unavailable; use project backups.');}finally{storageReady=true;api.setTempo?.(song.bpm);}})();
  return {event,quickKeep,quickRecord:()=>start(true),quickPlay:()=>start(false),trackInfo:()=>({...state(),duration:trackLength})};
}
