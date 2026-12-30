import { homeThird } from './scales.js';
import { writeDown } from './work.js';
let noted=false;addEventListener('phase-rec-end',()=>{noted=false;});
import {numberField} from './adjustment.js';
import {setLine} from './onbeat.js';
import {signatureOptions,signatureOf,parseSignature,quarterTempo,accentsOf} from './meter.js';
import {cutStems,trackWav,zip} from './stems.js';
import {silentFile,cutParts,nameParts,tidyRun} from './songmaker.js';
import {hearCut,makeCut,renderCut,levelCut,NO_CUT} from './cut.js';
import {makeEngine, presets, isRetired, voiceFamily} from './engine.js';
import {revoiceTake} from './revoice.js';
import {drawBackingWave} from './play-loop.js';
import {listen,why} from './ear.js';
import {stretch} from './stretch.js';
import {hearSong,tellSong,suggestBass} from './bass-fit.js';
import {clone,clamp,noteName,wav,wavSliced,download,demo,peaks,analyze,BASS_LEGENDS,noteSpans,sliceEvents,sorted,songStructure,estimateRhythm} from './tape-tools.js';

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
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('tape',op==='get'?'readonly':'readwrite'),records=tx.objectStore('tape');
      let result;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=tx.onerror=()=>reject(tx.error||new Error('Device storage unavailable'));
      try{
        if(op==='batch'){for(const [name,data] of key)records.put(data,name);}
        else if(op==='delete')records.delete(key);
        else {
          const request=op==='get'?records.get(key):records.put(value,key);
          request.onsuccess=()=>{result=request.result;};
        }
      }catch(error){tx.abort();reject(error);}
    });
  }finally{db.close();}
}
// Where the first bar line falls, counted from the start of a take. Set once the song is there.
let lineFor=()=>null;
function applyEvent(engine,e,t){
  if(e.type==='on')engine.on(e.id,e.midi,{accent:e.accent,ghost:e.ghost,fresh:e.fresh,...(e.soft!=null?{soft:e.soft}:{}),...(e.late?{late:e.late}:{})},t);
  if(e.type==='off')engine.off(e.id,t,e.fade);
  if(e.type==='slide')engine.slide(e.id,e.midi,t);
  if(e.type==='mute')engine.mute(t);
  if(e.type==='patch')engine.setPatch(e.patch,t);
}
async function render(take,progress){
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
  const tail=clamp(Math.max(patchTail(take.patch),...take.events.map(e=>e.fade>0?patchTail({...take.patch,layers:take.patch.layers.map(l=>({...l,release:e.fade}))}):0),...take.events.filter(e=>e.type==='patch').map(e=>patchTail(e.patch)))+0.25,1,30);
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline)throw Error('Offline audio rendering unavailable in this browser.');
  if(take.duration>900)throw Error('Choose a loop of 15 minutes or less for a phone render.');
  const ctx=new Offline(2,Math.ceil((take.duration+tail)*sr),sr);setLine(ctx,lineFor(take));const e=makeEngine(ctx);
  e.setPatch(take.patch,0);const held=new Set(),list=take.events;let next=0,closed=false;
  // Hand the notes over a few seconds at a time. Given all at once, every note of the take is worked on
  // for the whole take, and a take twice as long needs four times the wait.
  const play=until=>{
    for(;next<list.length&&list[next].t<until;next++){const ev=list[next];applyEvent(e,ev,Math.max(0,ev.t));
      if(ev.type==='on')held.add(ev.id); if(ev.type==='off')held.delete(ev.id); if(ev.type==='mute')held.clear();}
    if(next>=list.length&&!closed){closed=true;for(const id of held)e.off(id,take.duration);}
  };
  const step=2,ahead=.25;
  if(take.duration>step*2&&typeof ctx.suspend==='function'){
    try{for(let t=step;t<take.duration;t+=step)ctx.suspend(t).then(()=>{
      // Finished notes let go here, or they keep costing time until the end.
      try{e.sweep(t-.01);play(t+step+ahead);progress?.(t/take.duration);}finally{ctx.resume();}},()=>play(Infinity));play(step+ahead);}
    catch{play(Infinity);}
  }else play(Infinity);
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
  // How you like to record carries over to every new song.
  const habitKeys=['countIn','countPlayback','breather','countOver','snap','recordMode','rollFrom'];
  const habits=()=>{try{const h=JSON.parse(localStorage.getItem('phase:song-habits'))||{};return Object.fromEntries(habitKeys.filter(k=>['boolean','string'].includes(typeof h[k])&&h[k]!=='mark').map(k=>[k,h[k]]));}catch{return {};}};
  const saveHabits=()=>{try{localStorage.setItem('phase:song-habits',JSON.stringify(Object.fromEntries(habitKeys.map(k=>[k,song[k]]))));}catch{}};
  const blankSong=()=>({name:'Wire & wood · demo',sourceKey:'demo',a:0,b:240/84,bpm:84,meter:4,note:4,downbeat:0,breather:false,countIn:true,snap:'free',regions:[],takes:[],...habits()});
  let song=blankSong();
  // Song folders: each folder is one song project (guitar track, sections, takes). 'song' is the open one.
  let folders={list:[],active:''};
  // The song and the bass stay on separate tracks. inputBuffer is always the original song;
  // bassBuffer holds the bass from every accepted take, or null before the first one.
  let inputBuffer=null,bassBuffer=null,backingBlob=null,overview=[],trackLength=16*60/84,ctx=null,session=null,interval=null,saveTimer;
  let focused='',selectedNote=0,sourceNodes=new Set(),renders=new Map(),fit=null,gen=0,liveCurrent=null;
  let auditionId=0,auditionNodes=[],zoomStart=0,zoomEnd=trackLength,drag=null,matchA=null,matchB=null;
  let recent=[],pendingBackup=Promise.resolve(),storageReady=false,liveEngine,analysisPlaylist=null;
  let playbackRefs=new Set(),punch=null,compareSequence=0,fitBuffers=new Map(),startRequest=0;
  try{const oc=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,24000);
    inputBuffer=demo(oc);trackLength=inputBuffer.duration;overview=peaks(inputBuffer);zoomEnd=trackLength;
  }catch{}
  const originalAudio=new Map(),livePassAudio=new Map(),extrasPassAudio=new Map(),saving=new Map(),storedSources=new Set();
  const audible=buf=>{for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i+=7)if(Math.abs(d[i])>2e-4)return true;}return false;};
  let latestPerformance='',reviewChoice='',reviewing=null,repeatTake=false,reviewWithGuitar=true,reviewList=[];
  let decision=null,decisionChanged=()=>{},fullPlayback=null;
  const fullHead=()=>fullPlayback?clamp(ctx.currentTime-fullPlayback.origin,0,trackLength):null;
  const takeById=new Map();
  const getTake=id=>takeById.get(id)||(id&&decision?.take?.id===id?decision.take:undefined);
  // Recording choices that belong to the player rather than one song: remembered on this device.
  const flowKey='phase:record-flow',modes=['through','free','loop','cycle','review'];
  let flow={mode:'loop',after:'wait',count:'silent',next:'ask',early:'1',overlap:'blend'};
  try{const saved=JSON.parse(localStorage.getItem(flowKey)||'{}');if(saved&&typeof saved==='object')flow={...flow,...saved};}catch{}
  // The count-in used to be silent unless you asked for clicks. Now it clicks unless you ask for silence.
  if(!(flow.v>=2)){flow.v=2;flow.count='clicks';try{localStorage.setItem(flowKey,JSON.stringify(flow));}catch{/* full */}}
  let toldCount='';
  // From v0.26, Rec runs until you stop it unless you choose otherwise.
  if(!flow.v26){flow.v26=true;flow.mode='through';}
  const saveFlow=()=>{try{localStorage.setItem(flowKey,JSON.stringify(flow));}catch{}};
  const recordMode=()=>modes.includes(flow.mode)?flow.mode:'through';
  const silentCount=()=>flow.count!=='clicks';
  function setRecordMode(value){
    if(session?.record||decision)return;
    cycle=null;song.recordMode=flow.mode=modes.includes(value)?value:'through';saveFlow();scheduleSave();decisionChanged();
  }
  // Cycle mode: record a pass (red), hear it with the song (green), repeat until it is accepted.
  let cycle=null;
  /* ---------- where playback starts before a take ---------- */
  const rollMode=()=>song.rollFrom||(song.leadIn?'prev':recordMode()==='cycle'?'prev':'a');
  function rollStart(){
    const mode=rollMode(),bar=60/song.bpm*song.meter,bars=n=>Math.max(0,song.a-n*bar);
    if(mode==='song')return 0;
    if(mode==='mark')return clamp(Number(song.rollMark)||0,0,song.a);
    if(/^bar[124]$/.test(mode))return bars(+mode[3]);
    if(mode==='prev'){const before=orderedSections().filter(r=>r.a<song.a-.02&&(r.bounced||pickOf(r))).pop();return before?before.a:bars(1);}
    return song.a;
  }
  function setRollFrom(mode,mark){
    if(session?.record)throw Error('Stop recording to change where playback starts.');
    if(mode==='mark')song.rollMark=clamp(Number.isFinite(mark)?mark:rollStart(),0,song.a);
    song.rollFrom=mode;song.leadIn=mode==='prev';refreshInputs();scheduleSave();draw();
    const from=rollStart();
    status(from<song.a-.02?'Recording will play from '+clock(from)+', and the take starts at '+clock(song.a)+'.':'Recording starts at B, with no lead-up.');
  }
  // How long before B the pads open. Notes played in that window belong to the take, as its lead-in.
  const earlySeconds=()=>{const beat=60/song.bpm;return flow.early==='bar'?beat*song.meter:flow.early==='free'?beat:Math.max(0,+flow.early||0)*beat;};
  let runOnce=null;
  const inputLocked=()=>!!(session?.lockUntil&&ctx.currentTime<session.lockUntil);
  const canSkip=()=>!!(session?.record&&session.preroll&&!session.fix&&session.passStart===session.origin&&session.passStart-ctx.currentTime>3*60/song.bpm*song.meter);
  // Jump to the last two bars before the take.
  async function skipAhead(){
    if(!canSkip())return;
    const from=Math.max(0,song.a-2*60/song.bpm*song.meter);
    const open=!inputLocked();stop();runOnce={from,open};await start(true);
  }
  const repeatCount=()=>song.breather?'gap':song.countOver?'over':'off';
  function setRepeatCount(mode){
    if(session)stop();
    song.breather=mode==='gap';song.countOver=mode==='over';refreshInputs();scheduleSave();
  }
  const songVolumeKey='phase:song-volume';
  const current=()=>getTake(focused);
  const reviewTarget=()=>decision?.take||getTake(reviewChoice)||getTake(latestPerformance)||recent[0]||getTake(song.lastSaved)||song.takes.at(-1);
  const isAuditioning=()=>!!reviewing||!!analysisPlaylist||auditionNodes.some(s=>sourceNodes.has(s));
  const countMode=()=>song.countIn===false?'off':song.countPlayback?'both':'record';
  function setCountMode(mode){
    song.countIn=mode!=='off';song.countPlayback=mode==='both';
    q('[data-set="countIn"]').checked=song.countIn;scheduleSave();
  }
  // The recording clock: where the song is in your ears. late is how long after the phone that is.
  const inEar=run=>ctx.currentTime-(run?.late||0);
  function countStatus(){
    const run=session||fullPlayback;if(!run)return {count:0,go:false};
    const beat=60/song.bpm,bar=beat*song.meter,over=countsOver(run);
    const first=run.passStart===run.origin,counted=first?run.firstCount:run.gap>0||over;
    const remaining=run.passStart-inEar(run);
    // The count covers only the last bar before the take, however long the lead-up is.
    let left=counted&&remaining>0?remaining:0;
    if(!left&&over){const toB=run.passStart+(song.b-song.a)-inEar(run);if(toB>0&&toB<=bar)left=toB;}
    return {count:left&&left<=bar+.02?clamp(Math.ceil(left/beat-1e-6),1,song.meter):0,
      go:counted&&remaining<=0&&remaining> -Math.min(beat,.45)};
  }
  // "Over the music": the last bar of each recorded loop counts into the next one, without a pause.
  const countsOver=run=>!!(run.record&&!run.onePass&&!run.gap&&song.countOver&&song.b-song.a>60/song.bpm*song.meter*1.5);
  function showCue(cue){api.showCount?.(cue.count?String(cue.count):cue.go?(session?.record?'Rec':'Play'):'',silentCount());}
  // The song position being heard: the lead-up, the pass itself, a take playing back, or whole-song playback.
  function headNow(){
    if(practice){const t=ctx.currentTime-practice.origin;return t<0?song.a:song.a+(t%practice.len)*practice.speed;}
    if(fullPlayback)return fullHead();
    if(session){const t=inEar(session)-session.passStart;return t>=0?song.a+Math.min(t,song.b-song.a):session.passStart===session.origin&&song.a+t>=session.rollFrom-.001?song.a+t:null;}
    if(reviewing&&Number.isFinite(reviewing.start)){const t=ctx.currentTime-reviewing.start,take=getTake(reviewing.id);
      if(take&&t>=-(reviewing.lead||0)&&ofTrack(take.sourceKey))return take.start+(reviewing.repeat?t%reviewing.duration:Math.min(t,reviewing.duration));}
    return null;
  }
  // Red while a take records, green while one plays back, amber on the way in.
  const toneNow=()=>free?(freeClock()>=0?'rec':'ready'):session?.record?(inEar(session)>=session.passStart?'rec':'ready'):reviewing&&Number.isFinite(reviewing.start)?'play':'';
  const state=()=>({name:song.name,folderId:song.folderId,folder:folderName(),takes:song.takes.length+recent.length,auditioning:isAuditioning(),recording:!!free||!!session?.record,playing:!!free||!!session||!!fullPlayback||!!practice,practice:practice?.speed||0,practiceSpeed:practiceSpeed(),free:free?{t:freeClock(),bar:Math.floor(freeClock()/freeBar())+1}:null,playhead:headNow(),tone:toneNow(),rollFrom:session?.record&&session.rollFrom<song.a?session.rollFrom:rollMode()==='a'?null:rollStart(),locked:inputLocked(),opensIn:session?.lockUntil?Math.max(0,session.lockUntil-ctx.currentTime):0,startsIn:session?Math.max(0,session.passStart-ctx.currentTime):0,canSkip:canSkip(),early:flow.early,overlap:flow.overlap,rollMode:rollMode(),recordMode:recordMode(),repeatCount:repeatCount(),
    after:flow.after,next:flow.next,takeNo:takeNo(),sectionName:currentSection()?.name||sectionLabel(song.a,song.b),sections:orderedSections().map(r=>({a:r.a,b:r.b,name:r.name})),countSound:flow.count,oldTakes:flow.old==='play'?'play':'quiet',cycle:cycle?.phase||'',fixing:!!session?.fix,starting:!!starting,rating:ratedTake()?.rating||0,rateable:!!ratedTake()&&!session&&!free,songPlaying:!!fullPlayback,a:song.a,b:song.b,
    bpm:free?free.bpm:song.bpm,meter:free?free.meter:song.meter,note:(free||song).note===8?8:4,tempo:quarterTempo(free||song),signature:signatureOf(free||song),downbeat:song.downbeat,snap:song.snap,sourceKey:song.sourceKey,progress:session?clamp((inEar(session)-session.passStart)/(song.b-song.a),0,1):0,
    ...countStatus(),countMode:countMode(),peaks:overview,armed:!!session?.record,keeping:!!session?.keepNext,passNumber:session?takeNo():0});
  // Takes are counted per part of the song: "Verse 1 · take 3".
  const triesKey=(a,b)=>a.toFixed(2)+'-'+b.toFixed(2);
  const triesAt=(a,b)=>Number(song.tries?.[triesKey(a,b)])||0;
  const takeNo=()=>triesAt(song.a,song.b)+(cycle&&cycle.phase!=='rec'?0:1);

  function queueWrite(operation){
    const job=pendingBackup.then(operation);
    pendingBackup=job.catch(()=>{});
    return job;
  }
  const folderName=()=>song.folderName||song.name||'Song';
  function syncFolderIndex(){
    if(!song.folderId)song.folderId=UID();
    const entry={id:song.folderId,name:folderName(),updated:Date.now()},i=folders.list.findIndex(f=>f.id===song.folderId);
    if(i<0)folders.list.push(entry);else folders.list[i]=entry;folders.active=song.folderId;
  }
  function songWrites(snapshot){syncFolderIndex();return [['song',snapshot],['song:'+snapshot.folderId,snapshot],['folders',clone(folders)]];}
  function scheduleSave(){
    if(!storageReady)return;
    saveHabits();clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>{void queueWrite(()=>store('batch',songWrites(clone(song)))).then(markSaved)
      .catch(()=>status('Project settings could not be written to this device.'));},250);
  }
  async function flushSave(){clearTimeout(saveTimer);if(storageReady)await queueWrite(()=>store('batch',songWrites(clone(song))));}
  function markSaved(){const box=q('[data-saved]');if(box)box.textContent='Saved '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});}
  // Unkept passes are stored with their folder too, so closing the app never loses them.
  // Their notes and sound are saved, which is all the app needs to render them again.
  let recentReady=false,recentSaved='',recentStored=new Set();
  function syncRecent(){
    if(!storageReady||!recentReady||!song.folderId)return;
    const signature=[song.folderId,latestPerformance,...recent.map(t=>t.id+t.name+(t.extras?'+':'')+(t.rating||'')+(t.rejected?'x':''))].join('|');
    if(signature===recentSaved)return;
    recentSaved=signature;
    const key='recent:'+song.folderId,value={latest:latestPerformance,takes:clone(recent)};
    const kept=new Set([...song.takes,...recent].map(t=>t.id)),dropped=[...recentStored].filter(id=>!kept.has(id));
    recentStored=new Set(recent.map(t=>t.id));
    void queueWrite(async()=>{await store('put',key,value);for(const id of dropped){await store('delete','extras:'+id);await dropStems(id);}}).then(markSaved)
      .catch(()=>{recentSaved='';});
  }
  async function loadRecent(){
    const owner=song,saved=song.folderId?await store('get','recent:'+song.folderId).catch(()=>null):null;
    if(owner!==song)return;
    const kept=new Set(song.takes.map(t=>t.id));
    recent=(Array.isArray(saved?.takes)?saved.takes:[]).filter(t=>t&&typeof t.id==='string'&&!kept.has(t.id)&&Array.isArray(t.events)&&Array.isArray(t.patch?.layers)&&t.duration>0).slice(0,12);
    if(recent.some(t=>t.id===saved?.latest)||kept.has(saved?.latest))latestPerformance=saved.latest;
    recentStored=new Set(recent.map(t=>t.id));recentSaved='';recentReady=true;
  }
  let askedPersist=false;
  // soft: reading a song file needs no running sound, and an iPhone often pauses it while you choose the file.
  async function openAudio(soft=false){
    if(!askedPersist){askedPersist=true;try{void navigator.storage?.persist?.().catch(()=>{});}catch{}}
    const activation=api.audio(soft);await restored;liveEngine=await activation;ctx=api.ctx();
    if(!ctx)throw Error('Tap to enable sound first.');
  }
  // A song made here has a silent backing track, so its waveform is your bass.
  const songShape=()=>{if(!song.made||!bassBuffer)return peaks(inputBuffer);const p=peaks(bassBuffer),top=Math.max(...p);return top>.001?p.map(v=>v/top*.85):p;};
  const originalKey=s=>s.origKey||s.lineage?.[0]||s.sourceKey;
  const decodeBlob=async blob=>ctx.decodeAudioData(await blob.arrayBuffer());
  // Audio that is lined up with the song sample by sample has to run at the song's own rate. The demo song
  // isn't always at the phone's rate, so decode at the song's rate instead of the phone's.
  const decodeAt=async(blob,rate)=>{
    if(rate===ctx.sampleRate)return decodeBlob(blob);
    const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;return new Offline(2,1,rate).decodeAudioData(await blob.arrayBuffer());
  };
  // The original import. A folder whose original is missing falls back to its latest mix, as one track.
  async function loadBlob(){
    backingBlob=null;const key=originalKey(song);if(key==='demo')return;
    backingBlob=await store('get','source:'+key).catch(()=>null);
    if(backingBlob){storedSources.add(key);return;}
    if(key===song.sourceKey)return;
    backingBlob=await store('get','source:'+song.sourceKey).catch(()=>null);
    if(backingBlob){song.origKey=song.sourceKey;storedSources.add(song.sourceKey);}
  }
  async function loadTracks(s,blob){
    const origin=originalKey(s),input=blob?await decodeBlob(blob):demo(ctx);
    if(s.sourceKey===origin)return {input,bass:null,origin};
    const saved=await store('get','bass:'+s.sourceKey).catch(()=>null);
    if(saved)return {input,bass:await decodeAt(saved,input.sampleRate),origin};
    // Songs from before v0.7.0 had the bass mixed into the song file. Separate it once, and keep the old file.
    const old=await store('get','source:'+s.sourceKey).catch(()=>null);
    if(!old)throw Error('The accepted bass for this song is missing on this device. Restore a project backup.');
    const mix=await decodeAt(old,input.sampleRate),bass=await separateBass(s,input,mix);
    if(!bass)return {input:mix,bass:null,origin:s.sourceKey};
    await queueWrite(()=>store('put','bass:'+s.sourceKey,wav(bass,0,bass.length))).catch(()=>{});
    return {input,bass,origin};
  }
  // Old mix minus original song = the bass. Each accepted part is then set back to its recorded level,
  // because older versions mixed bass in at different levels. Returns null if the two files don't line up.
  async function separateBass(s,input,mix){
    if(Math.abs(input.length-mix.length)>2||input.sampleRate!==mix.sampleRate)return null;
    const rate=input.sampleRate,len=input.length,bass=ctx.createBuffer(2,len,rate);
    for(let c=0;c<2;c++){
      const o=bass.getChannelData(c),a=mix.getChannelData(Math.min(c,mix.numberOfChannels-1)),b=input.getChannelData(Math.min(c,input.numberOfChannels-1)),n=Math.min(a.length,b.length,len);
      for(let i=0;i<n;i++){const v=a[i]-b[i];o[i]=Math.abs(v)<4e-5?0:v;}
      await slp(0);
    }
    const parts=(s.regions||[]).filter(r=>r.bounced).sort((x,y)=>x.a-y.a).map(r=>({r,take:s.takes.find(t=>t.id===r.pick)}));
    if(!parts.length)return null;
    // Before the first accepted part the two files must match, or the original isn't the one that was mixed.
    const power=(buf,from,to)=>{let sum=0,n=0;const d=buf.getChannelData(0);for(let i=Math.max(0,Math.floor(from*rate));i<Math.min(len,to*rate);i+=3){sum+=d[i]*d[i];n++;}return n?Math.sqrt(sum/n):0;};
    const first=parts[0].r.a-(parts[0].take?.lead||0)-.05,last=Math.max(...parts.map(x=>x.r.b))+31,end=len/rate;
    const spans=[[0,first],[last,end]].filter(([a,b])=>b-a>.3);
    if(spans.some(([a,b])=>power(bass,a,b)>.02*power(input,a,b)+.0005))return null;
    let verified=spans.length>0;
    const d=bass.getChannelData(0),gains=[];
    for(const {r,take} of parts){
      let gain=1;
      if(take){try{
        const audio=await store('get','audio:'+take.id).catch(()=>null),buf=audio?await decodeAt(audio,rate):(await splitRender(take)).main,x=buf.getChannelData(0),off=Math.floor(take.start*rate);
        let dot=0,xx=0,dd=0;for(let i=0,n=Math.min(Math.floor((r.b-r.a)*rate),x.length,len-off);i<n;i++){dot+=x[i]*d[off+i];xx+=x[i]*x[i];dd+=d[off+i]*d[off+i];}
        const g=dot/Math.max(1e-9,xx),match=dot/Math.sqrt(Math.max(1e-12,xx*dd));
        if(match>.6&&g>.08&&g<2.5){gain=g;verified=true;}
      }catch{}}
      gains.push({at:Math.max(0,r.a-(take?.lead||0)),gain});
    }
    if(!verified)return null;
    for(let c=0;c<2;c++){const o=bass.getChannelData(c);let from=gains[0].gain;
      gains.forEach(({at,gain},k)=>{const i0=k?Math.floor(at*rate):0,i1=k+1<gains.length?Math.floor(gains[k+1].at*rate):len,ramp=.01*rate;
        for(let i=i0;i<i1;i++)o[i]/=from+(gain-from)*Math.min(1,(i-i0)/ramp);from=gain;});}
    return bass;
  }
  let decoding=null;
  async function ready(soft=false){await readySong(soft);await loadDrones();}
  async function readySong(soft=false){
    await openAudio(soft);if(inputBuffer)return;
    if(!backingBlob&&originalKey(song)!=='demo')throw Error('The saved backing audio is unavailable here. Import the file or restore a project backup.');
    const key=song.sourceKey;
    if(decoding?.key!==key){
      const promise=loadTracks(song,backingBlob);
      decoding={key,promise};
    }
    const active=decoding;let decoded;
    try{decoded=await active.promise;}finally{if(decoding===active)decoding=null;}
    if(key!==song.sourceKey||inputBuffer)return;
    inputBuffer=decoded.input;bassBuffer=decoded.bass;trackLength=inputBuffer.duration;song.duration=trackLength;
    if(decoded.origin&&song.origKey!==decoded.origin){song.origKey=decoded.origin;scheduleSave();}
    overview=songShape();zoomStart=0;zoomEnd=trackLength;setRegion(song.a,song.b);
  }
  // Undo history for loop edits. A drag or a run of nudges within 0.8 s is one step.
  const regionHistory={undo:[],redo:[],stamp:0,restoring:false};
  function noteRegion(a,b){
    if(regionHistory.restoring||(Math.abs(a-song.a)<1e-6&&Math.abs(b-song.b)<1e-6))return;
    const now=performance.now();
    if(now-regionHistory.stamp>800||!regionHistory.undo.length){
      regionHistory.undo.push({a:song.a,b:song.b,key:song.sourceKey});if(regionHistory.undo.length>60)regionHistory.undo.shift();
    }
    regionHistory.stamp=now;regionHistory.redo.length=0;
  }
  async function stepRegion(direction){
    if(session?.record)throw Error('Stop recording to change the loop.');
    const from=direction<0?regionHistory.undo:regionHistory.redo,to=direction<0?regionHistory.redo:regionHistory.undo;
    while(from.length&&from.at(-1).key!==song.sourceKey)from.pop();
    const step=from.pop();
    if(!step){status(direction<0?'No loop change to undo.':'No loop change to redo.');return false;}
    to.push({a:song.a,b:song.b,key:song.sourceKey});regionHistory.restoring=true;regionHistory.stamp=0;
    try{await setPlayRegion(step.a,step.b);}finally{regionHistory.restoring=false;}
    status((direction<0?'Undo: ':'Redo: ')+'loop is now '+fmt(song.a)+'–'+fmt(song.b)+' s.');
    return true;
  }
  function setRegion(a,b){
    if(!Number.isFinite(a+b))return;
    noteRegion(a,b);
    if(session||fullPlayback||practice)stop();
    if(cycle&&(Math.abs(Math.min(a,b)-song.a)>.001||Math.abs(Math.max(a,b)-song.b)>.001))cycle=null;
    const minimum=Math.min(.025,trackLength);
    song.a=clamp(Math.min(a,b),0,trackLength-minimum);song.b=clamp(Math.max(a,b),song.a+minimum,trackLength);
    refreshInputs();scheduleSave();draw();
  }
  async function setPlayRegion(a,b){
    if(session?.record)throw Error('Stop recording to edit this loop.');
    const resume=!!session||!!fullPlayback;
    stopAudition();setRegion(a,b);if(resume)await start(false,null,true);
  }
  // Every line the A, B and C sliders can lock to when Lock is on Sections.
  function sectionEdges(){
    const all=[0,trackLength,...song.regions.flatMap(r=>[r.a,r.b])].filter(t=>t>=0&&t<=trackLength+.001).sort((x,y)=>x-y);
    return all.filter((t,i)=>!i||t-all[i-1]>.02);
  }
  /* ---------- how many bars or sections you work on, and moving on by that many ---------- */
  const lines=unit=>{if(unit==='section')return sectionEdges();const bar=60/song.bpm*song.meter,out=[];let t=song.downbeat-Math.ceil(song.downbeat/bar)*bar;for(;t<=trackLength+.01;t+=bar)if(t>-.01)out.push(Math.max(0,t));if(out.length<2)return [0,trackLength];if(trackLength-out.at(-1)>.05)out.push(trackLength);return out;};
  const closest=(list,t)=>list.reduce((x,y,i)=>Math.abs(y-t)<Math.abs(list[x]-t)?i:x,0);
  const hasSections=()=>sectionEdges().length>2;
  const spanUnit=()=>hasSections()&&(song.stepBy||(song.snap==='bar'||song.snap==='beat'?'bar':'section'))==='section'?'section':'bar';
  // The parts of the song between two points, by name. A longer stretch is told by its ends.
  function stretchName(a,b){
    const e=sectionEdges(),i=closest(e,a),j=closest(e,b);if(Math.abs(e[i]-a)>.03||Math.abs(e[j]-b)>.03||j-i<2)return sectionAt(a,b)?.name||sectionLabel(a,b);
    const names=[];for(let k=i;k<j;k++)names.push(sectionAt(e[k],e[k+1])?.name||sectionLabel(e[k],e[k+1]));if(names.some(x=>/^\d+:\d|^Bars? \d/.test(x)))return sectionLabel(a,b);return names.length>3?names[0]+' to '+names.at(-1):names.join(' + ');
  }
  function span(){
    const unit=spanUnit(),e=lines(unit),i=closest(e,song.a),j=Math.max(i+1,closest(e,song.b));
    return {unit,n:Math.max(1,j-i),i,j,name:stretchName(song.a,song.b),first:song.a<.05||i<=0,last:j>=e.length-1,sections:hasSections(),max:e.length-1};
  }
  async function goSpan(i,n){const e=lines(spanUnit()),a=e[i],b=e[Math.min(e.length-1,i+n)];if(!(b-a>.05))return;await setPlayRegion(a,b);renderSections();status(stretchName(a,b)+' · B to C is '+fmt(b-a)+' s.');}
  async function setSpan(n){const s=span(),k=clamp(Math.round(n),1,s.max-s.i);song.spanSize=k;await goSpan(s.i,k);}
  // Moves on by as much as you have now. The last stretch can be shorter, and going back gives you the full size again.
  async function stepSpan(dir){
    const s=span(),n=dir<0&&s.last&&song.spanSize>s.n?song.spanSize:s.n;
    if(dir>0&&s.last){status('That is the end of the track.');return;}if(dir<0&&s.i<=0){status('That is the start of the track.');return;}
    if(dir>0)song.spanSize=n;const i=dir>0?s.j:Math.max(0,s.i-n);await goSpan(i,dir<0?Math.min(n,s.i-i||n):n);
  }
  function spanBy(unit){song.stepBy=unit==='bar'?'bar':'section';scheduleSave();const s=span();status(unit==='bar'?'Moving by bars.':'Moving by sections.');return goSpan(s.i,s.n);}
  // The stretch after a point: as many parts as asked for.
  function reach(a,n){const e=lines(spanUnit()),i=closest(e,a);if(Math.abs(e[i]-a)>.05||i>=e.length-1)return null;const b=e[Math.min(e.length-1,i+n)];return {a,b,name:stretchName(a,b),n:Math.min(n,e.length-1-i),max:e.length-1-i};}
  const covered=(a,b)=>{const e=lines(spanUnit()),i=closest(e,a),j=closest(e,b);return Math.abs(e[i]-a)<.05&&Math.abs(e[j]-b)<.05?j-i:0;};
  function setSnap(value){
    if(session?.record)throw Error('Stop recording to change the lock.');
    song.snap=['beat','bar','section'].includes(value)?value:'free';refreshInputs();scheduleSave();
  }
  // Changing the signature keeps the tempo you hear. Only the way it is counted changes.
  function applySignature(text){
    const s=parseSignature(text);if(!s)return;const q4=quarterTempo(song);song.meter=s.meter;song.note=s.note;song.bpm=q4*(s.note===8?2:1);
  }
  function setSignature(text){
    if(session?.record||free)throw Error('Stop recording to change the time signature.');if(!parseSignature(text))return;
    stop();const was=60/song.bpm*song.meter,first=(song.a-song.downbeat)/was,bars=(song.b-song.a)/was,whole=x=>Math.abs(x-Math.round(x))*was<.03;
    applySignature(text);const bar=60/song.bpm*song.meter;
    // A loop of whole bars stays that many bars, unless it holds takes.
    if(bars>.5&&whole(first)&&whole(bars)&&!song.takes.some(t=>Math.abs(t.start-song.a)<.05)){const a=song.downbeat+Math.round(first)*bar,b=a+Math.round(bars)*bar;if(a>=0&&b<=trackLength+.01)setRegion(a,Math.min(b,trackLength));}
    api.setTempo?.(quarterTempo(song));refreshInputs();draw();scheduleSave();decisionChanged();status('Time signature '+signatureOf(song)+'.');
  }
  // An estimate from the sound finds the tempo in quarter notes. A signature you chose in eighths stays.
  function adoptGrid(g){const eighths=song.note===8;song.bpm=g.bpm*(eighths?2:1);if(!eighths)song.meter=g.meter;song.downbeat=g.downbeat;song.gridSource='estimate';}
  function grid(t){if(song.snap==='free')return t;
    if(song.snap==='section')return sectionEdges().reduce((x,y)=>Math.abs(y-t)<Math.abs(x-t)?y:x);
    const step=60/song.bpm*(song.snap==='bar'?song.meter:1);
    return song.downbeat+Math.round((t-song.downbeat)/step)*step;}
  function refreshInputs(){
    for(const k of ['a','b','bpm','meter','downbeat','snap'])if(q('[data-set="'+k+'"]'))q('[data-set="'+k+'"]').value=k==='meter'?signatureOf(song):k==='bpm'?+quarterTempo(song).toFixed(2):['a','b','downbeat'].includes(k)?Number(song[k]).toFixed(3):song[k];
    q('[data-set="breather"]').checked=song.breather;q('[data-set="countIn"]').checked=countMode()!=='off';
    q('[data-name]').textContent=folderName();
    const cur=currentSection(),len=song.b-song.a;
    q('[data-take-len]').innerHTML='Each take is one trip from <b>B '+clock(song.a)+'</b> to <b>C '+clock(song.b)+'</b> ('+fmt(len)+' s'+(cur?' · '+safe(cur.name):'')+')'+(len<trackLength-.05?'. To record longer, widen B–C or tap <b>Whole track</b> in Sections.':', the whole track.');
    q('[data-set="leadIn"]').checked=rollMode()==='prev';
    q('[data-set="keepBounces"]').value=String(song.keepBounces||2);renderSections();
    const barDuration=60/song.bpm*song.meter;
    const available=Math.max(0,Math.ceil((trackLength-song.downbeat)/barDuration-1e-7));
    const from=q('[data-bar-from]'),through=q('[data-bar-through]');
    from.max=through.max=available;
    from.value=clamp(1+Math.floor((song.a-song.downbeat)/barDuration+1e-7),1,Math.max(1,available));
    through.value=clamp(Math.ceil((song.b-song.downbeat)/barDuration-1e-7),+from.value,Math.max(1,available));
    q('[data-r="loop-bars"]').disabled=!available;
    q('[data-view]').textContent='View '+fmt(zoomStart)+'–'+fmt(zoomEnd)+' s';
  }
  function draw(){
    const canvas=q('[data-wave]');if(!canvas)return;
    drawBackingWave(canvas,inputBuffer,{start:zoomStart,end:zoomEnd,a:drag?.selection?.a??song.a,b:drag?.selection?.b??song.b,
      bpm:song.bpm,meter:song.meter,downbeat:song.downbeat,labels:true,
      peaks:overview,playhead:headNow(),tone:toneNow(),rollFrom:rollMode()==='a'?null:rollStart()});
  }
  let backingBus;
  const guitarLevel=()=>Number(q('[data-backing-gain]').value);
  /* ---------- bass level per part ---------- */
  const partSteps=()=>orderedSections().filter(r=>r.bounced||pickOf(r)).map(r=>({at:r.a,level:1}));
  function partLevelAt(t,steps=partSteps()){let level=1;for(const s of steps)if(s.at<=t+.001)level=s.level;return level;}
  function partLevels(when,offset,length,repeat){
    const g=ctx.createGain(),steps=partSteps();g.connect(takeDestination());
    schedulePartLevels(g.gain,steps,when,offset,repeat?0:length);return g;
  }
  function schedulePartLevels(param,steps,when,offset,length){
    let level=partLevelAt(offset,steps);param.setValueAtTime(level,Math.max(ctx.currentTime,when));
    for(const s of steps)if(s.at>offset+.001&&s.at<offset+length&&s.level!==level){
      const t=Math.max(ctx.currentTime,when+s.at-offset);param.setValueAtTime(level,t);param.linearRampToValueAtTime(s.level,t+.02);level=s.level;}
  }
  const takeDestination=()=>api.bassOut?.()||ctx.destination;
  const droneDestination=()=>api.droneOut?.()||ctx.destination;
  /* ---------- the drone track ---------- */
  // Drones, chords and beats you accepted, each kept as its own clip at its place in the song.
  const droneBuffers=new Map();
  // The same recordings with every drone, arp, chord and beat by itself. A take says where its own are, and a copy of a take shares them.
  const stemAudio=new Map();
  async function stemsAt(ref){if(!ref)return null;const p=stemAudio.get(ref);return (p?await p:null)||await store('get','stems:'+ref).catch(()=>null)||null;}
  const stemsUsed=ref=>[...song.takes,...recent,...(takeHistory?.undo||[]).map(x=>x?.take).filter(Boolean)].some(t=>t.stems===ref)||[...song.regions.flatMap(r=>r.layers||[]),...(song.bounceHistory||[]).flatMap(h=>h.was?.layers||[])].some(v=>v.drone?.stems===ref);
  const dropStems=async id=>{if(!stemsUsed(id)){stemAudio.delete(id);await store('delete','stems:'+id).catch(()=>{});}};
  const droneClips=()=>song.regions.filter(r=>r.bounced).flatMap(r=>(r.layers||[]).filter(v=>v.drone).map(v=>({id:v.id,at:v.drone.at,len:v.drone.len,stems:v.drone.stems}))).sort((a,b)=>a.at-b.at);
  // Every clip any undo step could bring back.
  const droneKept=()=>new Set([...song.regions.flatMap(r=>r.layers||[]),...(song.bounceHistory||[]).flatMap(h=>h.was?.layers||[])].filter(v=>v.drone).map(v=>v.id));
  async function loadDrones(){
    window.dispatchEvent(new CustomEvent('phase-song'));
    const clips=droneClips();document.body.classList.toggle('has-drones',clips.length>0);const need=new Set(clips.map(c=>c.id));for(const id of [...droneBuffers.keys()])if(!need.has(id))droneBuffers.delete(id);
    for(const {id} of clips){if(droneBuffers.has(id))continue;
      const p=extrasPassAudio.get(id),blob=(p?await p:null)||await store('get','extras:'+id).catch(()=>null);if(!blob)continue;
      const buf=await decodeAt(blob,inputBuffer?.sampleRate||ctx.sampleRate).catch(()=>null);if(!buf)continue;
      // A hair of fade at each end, so clips never click where they meet.
      const n=Math.min(buf.length>>1,Math.round(buf.sampleRate*.003));for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<n;i++){const k=i/n;d[i]*=k;d[d.length-1-i]*=k;}}
      droneBuffers.set(id,buf);}
  }
  const clipLength=(c,b)=>Math.min(c.len,b.duration);
  // The clips over a stretch of the song, for the speakers. A repeating loop gets one buffer that repeats with it.
  let muteClips=false,muteNext=false;   // Lab can silence recorded drones while you work on live ones
  function droneSources(when,offset,length,gain,repeat){
    if(muteClips)return [];
    const out=[],clips=droneClips().map(c=>({...c,buf:droneBuffers.get(c.id)})).filter(c=>c.buf&&c.at<offset+length&&c.at+clipLength(c,c.buf)>offset);if(!clips.length)return out;
    if(repeat){
      const rate=clips[0].buf.sampleRate,n=Math.max(1,Math.round(length*rate)),mix=ctx.createBuffer(2,n,rate);
      for(const c of clips){const from=Math.round((c.at-offset)*rate),m=Math.round(clipLength(c,c.buf)*rate);for(let ch=0;ch<2;ch++){const d=mix.getChannelData(ch),x=c.buf.getChannelData(Math.min(ch,c.buf.numberOfChannels-1));for(let i=Math.max(0,-from);i<m&&i+from<n;i++)d[i+from]+=x[i];}}
      out.push(source(mix,when,0,length,gain,true,'drone'));return out;
    }
    for(const c of clips){const skip=Math.max(0,offset-c.at),len=Math.min(clipLength(c,c.buf)-skip,offset+length-Math.max(c.at,offset));if(len>.002)out.push(source(c.buf,when+Math.max(0,c.at-offset),skip,len,gain,false,'drone'));}
    return out;
  }
  function backingDestination(){
    if(!backingBus){
      backingBus=ctx.createGain();backingBus.gain.value=guitarLevel();backingBus.connect(api.masterOut?.()||ctx.destination);
    }
    return backingBus;
  }
  // Whenever the song sounds, drones, arps, chords and beats learn where its bar lines are.
  let forPass=false;   // true while a loop or recording pass is being started, not a take being heard back
  function tellGrid(when,offset,loop=0){window.dispatchEvent(new CustomEvent('phase-grid',{detail:{time:when,at:offset,loop,rec:forPass&&!!session?.record,into:offset-song.downbeat,bar:60/song.bpm*song.meter}}));}
  function source(buffer,when,offset,length,gain=1,repeat=false,backing=buffer===inputBuffer){
    if(buffer===inputBuffer&&backing)tellGrid(when,offset,repeat?length:0);
    const s=ctx.createBufferSource(),v=ctx.createGain();s.buffer=buffer;v.gain.value=gain;s.connect(v).connect(backing==='direct'?(api.masterOut?.()||ctx.destination):backing==='drone'?droneDestination():backing==='stem'?partLevels(when,offset,length,repeat):backing?backingDestination():takeDestination());s.level=v.gain;
    if(backing===true&&buffer===inputBuffer&&bassBuffer&&offset<bassBuffer.duration){
      // Accepted bass runs in step with the song, through the Bass slider.
      const mate=source(bassBuffer,when,Math.max(0,offset),Math.min(length,bassBuffer.duration-Math.max(0,offset)),gain,repeat,'stem'),halt=s.stop.bind(s);
      s.bassLevel=mate.level;s.stop=(...at)=>{halt(...at);try{mate.stop(...at);}catch{}};
    }
    if(backing===true&&buffer===inputBuffer){
      const mates=droneSources(when,Math.max(0,offset),length,gain,repeat);
      if(mates.length){const halt=s.stop.bind(s);s.stop=(...at)=>{halt(...at);for(const m of mates){try{m.stop(...at);}catch{}}};}
    }
    if(repeat){s.loop=true;s.loopStart=offset;s.loopEnd=offset+length;s.start(when,offset);}
    else s.start(when,Math.max(0,offset),length);
    sourceNodes.add(s);s.onended=()=>{sourceNodes.delete(s);v.disconnect();s.disconnect();};return s;
  }
  function metronome(start,bpm=song.bpm,meter=song.meter,note=song.note){
    const beat=60/bpm,clicks=[],accents=accentsOf({meter,note});
    for(let n=0;n<meter;n++){const o=ctx.createOscillator(),v=ctx.createGain(),t=start+beat*n;
      const a=accents[n];o.frequency.value=a===2?1320:a?1050:880;v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(a===2?.18:a?.14:note===8?.07:.12,t+.002);v.gain.exponentialRampToValueAtTime(.0001,t+.055);
      o.connect(v).connect(ctx.destination);o.start(t);o.stop(t+.06);sourceNodes.add(o);o.onended=()=>{sourceNodes.delete(o);o.disconnect();v.disconnect();};clicks.push(o);}
    return clicks;
  }
  function nextPassNumber(){
    if(!Number.isSafeInteger(song.passSerial)){
      song.passSerial=song.takes.reduce((top,t)=>Math.max(top,Number(/^Pass (\d+)/.exec(t.name)?.[1]||0)),0);
    }
    return ++song.passSerial;
  }
  /* ---------- a take in progress survives a crash ---------- */
  // While you record, the notes so far and the drones' sound in short pieces are written to storage every second or two.
  // They are cleared once the take is saved or dropped. If the app dies first, the next start turns them into a take.
  // Drones or an arp were playing and none of it was caught: say so right away, and use the other recorder next time.
  function missedVoices(){api.captureFailed?.();api.nudge?.('Your drones and arps did NOT get recorded in that one. I switched to the backup recorder. Try again.',[['● Record again',()=>void tapRecord().catch(e=>status(e.message))],['📋 Report',()=>api.loadPanel?.()]],60000);}
  const soundNow=()=>api.soundPatch?.()??api.getPatch();
  let saver=null,saverChain=Promise.resolve();
  const saverDo=work=>{saverChain=saverChain.then(work).catch(()=>{});return saverChain;};
  function saverWrite(run,t,duration){
    const now=ctx.currentTime,piece=(from,to)=>{const n=run.bits++,got=api.getExtrasCapture(run.start+from,to-from);saverDo(async()=>{const buf=await got.catch(()=>null);if(saver!==run)return;if(buf&&audible(buf)){run.list.push({n,at:from});await store('put','rescue-bit:'+n,wav(buf,0,buf.length));}});};
    const upTo=Math.min(duration,now-run.start-.25);
    if(api.getExtrasCapture&&(upTo-run.from>=2.5||t.done&&duration-run.from>.05)&&api.extrasSounding?.(run.start+run.from)){const to=t.done?duration:upTo;piece(run.from,to);run.from=to;}
    else if(upTo-run.from>=2.5)run.from=upTo;
    const take=clone({id:t.id,name:t.name,patch:t.patch,events:t.events,duration,start:t.start,sourceKey:t.sourceKey,...(t.lead?{lead:t.lead,leadEvents:t.leadEvents}:{})});
    if(!noted){noted=true;setTimeout(writeDown,0);}   // recording is worth one note of the setup, in case the phone closes the app
    saverDo(async()=>{if(saver===run)await store('put','rescue',{folderId:song.folderId,when:Date.now(),take,list:run.list.slice()});});
  }
  function saverTick(now){
    if(!session?.record||!liveCurrent||session.preroll||session.fix||session.automationBase||punch||!storageReady||now<session.passStart+.9)return;
    if(saver?.id!==liveCurrent.id){if(saver)saverClear(saver.id);saver={id:liveCurrent.id,start:session.passStart,from:0,bits:0,list:[],at:-9};}
    if(now-saver.at<1.4)return;saver.at=now;saverWrite(saver,liveCurrent,Math.min(now-session.passStart,liveCurrent.duration));
  }
  function saverClear(id){
    if(!saver||id&&saver.id!==id)return;const bits=saver.bits;saver=null;
    saverDo(async()=>{await store('delete','rescue');for(let n=0;n<bits;n++)await store('delete','rescue-bit:'+n);});
  }
  // Put the pieces back where they were played.
  async function joinPieces(list,duration){
    let out=null,rate=48000,block=4;
    for(const x of list){const blob=await store('get','rescue-bit:'+x.n).catch(()=>null);if(!blob)continue;const b=new Uint8Array(await blob.arrayBuffer()),v=new DataView(b.buffer);
      if(!out){rate=v.getUint32(24,true);block=v.getUint16(32,true);const size=Math.ceil(duration*rate)*block;out=new Uint8Array(44+size);out.set(b.subarray(0,44));const o=new DataView(out.buffer);o.setUint32(4,36+size,true);o.setUint32(40,size,true);}
      const at=44+Math.round(x.at*rate)*block;if(at<out.length)out.set(b.subarray(44,44+Math.min(b.length-44,out.length-at)),at);}
    return out?new Blob([out],{type:'audio/wav'}):null;
  }
  async function bringBackTake(){
    const got=await store('get','rescue').catch(()=>null);
    if(got){
      const t=got.take,ok=t&&typeof t.id==='string'&&Array.isArray(t.events)&&Array.isArray(t.patch?.layers)&&t.duration>0,home=got.folderId===song.folderId,known=[...recent,...song.takes].some(x=>x.id===t?.id);
      const box=home?null:await store('get','recent:'+got.folderId).catch(()=>null);
      if(ok&&!known&&(home||folders.list.some(f=>f.id===got.folderId))){
        const sound=await joinPieces(Array.isArray(got.list)?got.list:[],t.duration).catch(()=>null),notes=t.events.some(e=>e.type==='on');
        if(notes||sound){
          if(!notes){t.events=[];t.droneOnly=true;}if(sound){await store('put','extras:'+t.id,sound);t.extras=true;}
          t.name=(home?sectionAt(t.start,t.start+t.duration)?.name||'Take':'Take')+' · rescued';
          if(home){addRecent(t);await queueWrite(()=>Promise.resolve());api.nudge?.('The app closed while you were recording. Your last '+Math.max(1,Math.round(t.duration))+' seconds are safe.',[['▶ Hear it',()=>{reviewChoice=t.id;hearTake().catch(e=>status(e.message));}],['★ Keep',()=>keep(t)]]);}
          else if(!box?.takes?.some(x=>x.id===t.id))await store('put','recent:'+got.folderId,{latest:t.id,takes:[t,...(box?.takes||[])].slice(0,12)});
        }
      }
      await store('delete','rescue').catch(()=>{});for(const x of got.list||[])await store('delete','rescue-bit:'+x.n).catch(()=>{});
    }
    await store('delete','sketch-deleted').catch(()=>{});   // older versions held on to runs you had deleted
    // Sound that belongs to takes you removed last time. Their undo is gone, so it can go too.
    if(song.trash?.length){const used=droneKept(),gone=song.trash.filter(id=>![...song.takes,...recent].some(t=>t.id===id||t.stems===id)&&!used.has(id));delete song.trash;await deleteAudio(gone).catch(()=>{});scheduleSave();}
    const run=await store('get','sketch').catch(()=>null);
    // A run left in the old single slot joins the list too.
    if(run&&!run.open&&!run.filed&&(run.events?.length||run.chunks?.length))await fileRun(run).catch(()=>{});
    if(run?.open){delete run.open;await store('put','sketch',run).catch(()=>{});if(run.events?.length||run.chunks?.length)await fileRun(run).catch(()=>{});if(run.events?.length||run.chunks?.length)api.nudge?.('The app closed during your song run. '+clock(run.duration)+' of it is safe.',[['Open it',()=>openPlan(run)]]);}
  }
  function freshTake(start,patch,held){
    const events=[...held.values()].map(e=>({...clone(e),t:0}));
    return {id:UID(),name:'Pass '+(++session.number),patch:clone(patch),events,duration:song.b-song.a,start:song.a,sourceKey:song.sourceKey,from:start};
  }
  function endPass(partial=false,end=0){
    const id=liveCurrent?.id,t=finishPass(partial,end);
    // Nothing worth saving came out of it.
    if(id&&saver?.id===id&&!t&&!recent.some(x=>x.id===id)&&!extrasPassAudio.has(id))saverClear(id);
    return t;
  }
  function finishPass(partial=false,end=0){
    if(session?.dropping)return;   // you asked for this one to go
    if(!session||!liveCurrent)return;
    let t=liveCurrent;liveCurrent=null;
    for(const id of playbackRefs)liveEngine?.off(id);playbackRefs.clear();
    if(partial){t.duration=clamp(end,0,t.duration);t.events=t.events.filter(e=>e.t<=t.duration);if(!t.duration)return;t.name+=' · partial';}
    if(session.automationBase){
      const base=session.automationBase,automation=t.events.filter(e=>e.type==='patch'||e.type==='mute');
      if(!automation.length)return;
      t={...t,patch:clone(base.patch),events:sorted([...clone(base.events.filter(e=>e.t<t.duration)),...automation]),name:base.name+' · FX '+session.number};
    }
    if(!t.events.some(e=>e.type==='on')){
      // A drone or chords by themselves are a take too. A beat left running is not.
      if(!session.record||session.automationBase||punch||!Number.isFinite(t.from)||!api.dronePlayed?.(t.from))return;
      t.droneOnly=true;t.events=[];
    }
    if(!session.automationBase&&!punch){
      const a=song.a,b=song.b,no=triesAt(a,b)+1;song.tries={...song.tries,[triesKey(a,b)]:no};scheduleSave();
      t.name=(sectionAt(a,b)?.name||sectionLabel(a,b))+' · take '+no+(t.droneOnly?' · drone':'')+(partial?' · partial':'');
    }
    if(punch){const {base,a,b}=punch,clip={...t,events:t.events.map(e=>({...e,t:e.t+a}))};
      t={...clone(base),id:UID(),name:punch.fix?fixName(base):base.name+' · punch',events:sorted([...sliceEvents(base,0,a,'pre:'),...sliceEvents(clip,a,Math.min(b,a+t.duration),'new:',false),...sliceEvents(base,Math.min(b,a+t.duration),base.duration,'post:')])};
      delete t.rating;delete t.rejected;
      if(partial&&end<.05)return;session.keepNext=true;
    }
    // Played by hand: its sound sits late by as much as you did. A mix of hand and arp can't be slid as one, so it is made from the notes.
    const who=session.who||{},slid=session.late>.002&&who.hand?session.late:0,remake=slid>0&&who.auto;session.who={};
    if(api.getLiveCapture && Number.isFinite(t.from)&&!punch){
      const id=t.id, start=t.from, duration=t.duration;
      if(session.onePass&&!session.automationBase&&!t.droneOnly)holdQuick(t,remake?NaN:start+slid);
      else if(!remake)livePassAudio.set(id,Promise.resolve(api.getLiveCapture(start+slid,duration)).then(buf=>buf?wavSliced(buf,()=>slp(0)):null).catch(()=>null));
      if(api.getExtrasCapture&&api.extrasSounding?.(start))extrasPassAudio.set(id,Promise.resolve(api.getExtrasCapture(start,duration)).then(buf=>buf&&audible(buf)?wavSliced(buf,()=>slp(0)):null).catch(()=>null));
      const heardAny=api.wasSounding?.(start);
      if(api.getStems&&api.extrasSounding?.(start)){t.stems=id;stemAudio.set(id,Promise.resolve(api.getStems(start,duration)).catch(()=>null));}
      if(heardAny&&duration>1)void Promise.all([extrasPassAudio.get(id),stemAudio.get(id)]).then(([a,b])=>{if(!a&&!b)missedVoices();});
    }
    if(saver?.id===t.id&&session.onePass)saverWrite(saver,{...t,done:true},t.duration);
    if(session.onePass){delete t.from;return t;}
    session.lastPlayed=t.id;
    if(session.record)reviewChoice='';
    delete t.from;
    if(t.droneOnly){const keepIt=session.keepNext,run=session;session.keepNext=false;const filed=Promise.resolve(extrasPassAudio.get(t.id)).then(sound=>{if(!sound){saverClear(t.id);return;}addRecent(t);(run.made||=[]).push(t.id);if(keepIt)return keep(t);}).catch(()=>{});filing=Promise.all([filing,filed]);renderTakes();return;}
    (session.made||=[]).push(t.id);
    addRecent(t);
    if(session.keepNext){session.keepNext=false;keep(t);}
    renderTakes();
  }
  /* ---------- ⌫ on Play: step back through what you recorded, newest first ---------- */
  let filing=Promise.resolve();   // takes that are only drones are filed a moment after you stop
  const logStep=s=>{song.steps=[...(Array.isArray(song.steps)?song.steps:[]),s].slice(-30);scheduleSave();decisionChanged();};
  const findTake=id=>recent.find(t=>t.id===id)||song.takes.find(t=>t.id===id);
  const stepWorks=s=>s.k==='bounce'?(song.bounceHistory?.length||0)===s.n&&s.n>0:s.k==='carry'?!!findTake(s.cut)&&!song.regions.find(r=>r.pick===s.cut)?.bounced:!!findTake(s.id);
  const lastStep=()=>(Array.isArray(song.steps)?song.steps:[]).findLast?.(stepWorks)||[...(song.steps||[])].reverse().find(stepWorks)||null;
  const stepName=()=>{if(free||session?.record&&!session.fix)return 'this recording';const s=lastStep();if(!s)return '';return s.k==='bounce'?'the last accepted take':s.k==='carry'?'the cut at '+clock(s.x):findTake(s.id).name;};
  async function undoLast(){
    // While it records, this throws the recording away: nothing of it is saved.
    if(free){freeDrop();return;}
    if(session?.record&&!session.fix){
      const s=session,id=liveCurrent?.id;s.dropping=true;s.keepNext=false;stop();stopAudition();cycle=null;saverClear(id);saverClear();
      // A loop that went round files every trip. Those belong to this recording too, except the ones you kept.
      await Promise.race([filing,slp(4000)]);const made=(s.made||[]).map(x=>recent.find(t=>t.id===x)).filter(t=>t&&!song.takes.some(v=>v.id===t.id));for(const t of made)await removeTake(t);
      song.steps=(song.steps||[]).filter(x=>!made.some(t=>t.id===x.id));scheduleSave();decisionChanged();status('Deleted. Nothing from that recording was saved.');
      if(made.length)api.nudge?.('Deleted that recording'+(made.length>1?', all '+made.length+' trips round the loop':'')+'.',[['↶ Bring it back',()=>void (async()=>{for(const t of made.slice().reverse()){await undoTake();logStep({k:'rec',id:t.id,a:song.a,b:song.b});}})().catch(e=>status(e.message))]],9000);return;
    }
    stop();stopAudition();await Promise.race([filing,slp(4000)]);const s=lastStep();if(!s){status('There is no recording to undo.');return;}
    song.steps=song.steps.slice(0,song.steps.lastIndexOf(s));const again=['● Record it again',()=>void tapRecord().catch(e=>status(e.message))];
    if(s.k==='bounce'){const id=song.regions.find(r=>r.id===song.bounceHistory.at(-1)?.section)?.pick,t=findTake(id);if(t){await removeTake(t);api.nudge?.('Deleted '+t.name+', and took it out of the song.',[again,['↶ Bring it back',()=>void undoTake().catch(e=>status(e.message))]],9000);}else{await undoBounce();api.nudge?.('Took the last accepted take back out of the song.',[again],7000);}}
    else if(s.k==='carry'){
      await removeTake(findTake(s.cut));const here=sectionAt(s.a,s.x);if(here&&(here.pick===s.cut||!here.pick)){if(s.pick)here.pick=s.pick;else delete here.pick;}
      // The empty stretch after the cut goes, and the whole one comes back.
      song.regions=song.regions.filter(r=>!(r.rest&&near(r.a,s.x)&&!r.pick&&!r.bounced)&&!(r===here&&!r.pick&&!r.bounced&&!r.part&&!takesIn(r).length));if(s.b>s.x&&!sectionAt(s.a,s.b))ensureSection(s.a,s.b).rest=true;
      await setPlayRegion(s.a,s.b);renderSections();api.nudge?.('Took out the cut at '+clock(s.x)+'. You’re back to '+clock(s.a)+'–'+clock(s.b)+', and what you first played is still in Takes.',[again],7000);
    }else{const t=findTake(s.id);if(!near(song.a,s.a)||!near(song.b,s.b))await setPlayRegion(s.a,s.b).catch(()=>{});await removeTake(t);api.nudge?.('Took out '+t.name+'.',[again,['↶ Bring it back',()=>void undoTake().then(()=>{logStep(s);}).catch(e=>status(e.message))]],7000);}
    scheduleSave();decisionChanged();
  }
  function addRecent(t){
    if(!recent.some(v=>v.id===t.id))logStep({k:'rec',id:t.id,a:song.a,b:song.b});
    latestPerformance=t.id;recent=[t,...recent.filter(v=>v.id!==t.id)];
    for(const lost of recent.slice(12)){quickAudio.delete(lost.id);originalAudio.delete(lost.id);livePassAudio.delete(lost.id);extrasPassAudio.delete(lost.id);if(!song.takes.some(v=>v.stems===lost.id))stemAudio.delete(lost.id);}
    recent=recent.slice(0,12);focused=t.id;   // the take you just played is always the one selected
    // The drones, chords and beat under an unkept pass are saved with it.
    const extra=extrasPassAudio.get(t.id),owner=song;
    const kept=extra?extra.then(blob=>blob&&owner===song&&recent.includes(t)?queueWrite(async()=>{await store('put','extras:'+t.id,blob);const m=t.stems===t.id&&await stemsAt(t.id);if(m)await store('put','stems:'+t.id,m).catch(()=>{});}).then(()=>{t.extras=true;if(owner===song)syncRecent();}):null).catch(()=>{}):null;
    renderTakes();if(saver?.id===t.id)void Promise.resolve(kept).then(()=>queueWrite(()=>Promise.resolve())).then(()=>saverClear(t.id));
  }
  function cuePass(t){
    const length=song.b-song.a;
    forPass=true;const backing=source(inputBuffer,t,song.a,length,1,false,session?.songOnly||session?.quietTakes?'song':true);forPass=false;const fade=session?.fade;
    if(fade&&t===session.origin){const level=backing.bassLevel;if(level){fade.main.push(level);if(fade.done){level.setValueAtTime(0,t);level.setValueAtTime(0,Math.max(t,fade.endAt-.04));level.linearRampToValueAtTime(1,Math.max(t+.001,fade.endAt));}}}
    // Beats, the metronome and chord sequences line up with each pass.
    window.dispatchEvent(new CustomEvent('phase-pass',{detail:{time:t,bpm:song.bpm,meter:song.meter,length}}));
  }
  function tick(){
    if(!session)return;const real=ctx.currentTime,now=inEar(session),len=song.b-song.a;
    if(session.preroll&&now>=session.passStart){
      liveCurrent.events=[...justEarly(session),...session.held.values()].map(e=>({...e,t:e.t||0}));
      liveCurrent.patch=clone(soundNow());
      const played=leadIn(session);if(played)Object.assign(liveCurrent,played);
      session.preroll=false;
    }
    if(session.through&&now>=session.passStart+len){
      const take=endPass();finishTransport();if(api.endSinglePass)api.endSinglePass();else liveEngine?.mute();if(take)addRecent(take);decisionChanged();status(take?'That’s the end of the song.':'The song ended. Nothing was played, so there is nothing to keep.');if(take)savedIt(take);return;
    }
    if(session.onePass&&now>=session.passStart+len){
      const region={a:song.a,b:song.b,sourceKey:song.sourceKey};
      const take=endPass(),cycling=session.cycle,fixed=session.fix;
      finishTransport();
      if(api.endSinglePass)api.endSinglePass();else liveEngine?.mute();
      if(fixed){void fixDone(take,fixed);return;}
      if(cycling){void cycleTurn(take);return;}
      decision={take,region,phase:take?'hearing':'choose',message:take?'':'No notes in this pass. Try another take?'};
      if(take)void playDecision(decision);else decisionChanged();
      return;
    }
    if(now>=session.passStart+len){
      while(now>=session.passStart+len){endPass();session.passStart+=len+session.gap;
        if(session.gap)session.held.clear();
        liveCurrent=freshTake(session.passStart,soundNow(),session.held);
        session.replayIndex=0;}
      session.next=Math.max(session.next,session.passStart);
    }
    saverTick(now);
    if(session.next<=real+.18){
      cuePass(session.next);if(!silentCount()){if(session.gap)metronome(session.next+len);else if(countsOver(session))metronome(session.next+len-60/song.bpm*song.meter);}
      session.next=session.onePass?Infinity:session.next+len+session.gap;
    }
    if(session.automationBase){
      const events=session.automationBase.events;
      while(session.replayIndex<events.length && session.passStart+events[session.replayIndex].t<=real+.035){
        const ev=events[session.replayIndex++];
        if(ev.type==='patch')continue;
        const id='auto:'+ev.id;
        applyEvent(liveEngine,{...ev,id},Math.max(real,session.passStart+ev.t));
        if(ev.type==='on')playbackRefs.add(id);if(ev.type==='off')playbackRefs.delete(id);
      }
    }
    const head=headNow();if(head!=null)followKey(head);
    const cue=countStatus();showCue(cue);
    q('[data-clock]').textContent=(session.record?'REC ':'PLAY ')+(cue.count?'count '+cue.count:now<session.passStart?(head!=null?'lead-up '+clock(head):'ready'):fmt(song.a+now-session.passStart)+' s');
    draw();
  }
  // One tap, one start. While a start is on its way, and just after a take begins, another tap on Rec is
  // a double tap. It used to cancel the take.
  let starting=0,startedAt=-1e9;
  /* ---------- stopped partway through: that much is a take, and the next one picks up from there ---------- */
  // Looks at this take alone. The best place to go on from is a bar line near the stop with nothing ringing across it.
  function assessEnd(t){
    const beat=60/song.bpm,bar=beat*song.meter,stop=t.start+t.duration,on=new Map(),notes=[];
    for(const e of sorted(t.events)){if(e.type==='on'){if(on.has(e.id))notes.push([on.get(e.id),e.t]);on.set(e.id,e.t);}else if(e.type==='off'||e.type==='mute')for(const id of e.type==='mute'?[...on.keys()]:[e.id])if(on.has(id)){notes.push([on.get(id),e.t]);on.delete(id);}}
    for(const v of on.values())notes.push([v,Infinity]);
    const line=(step,lo,hi)=>{const out=[];for(let i=Math.ceil((lo-song.downbeat)/step-1e-6);song.downbeat+i*step<=hi+1e-6;i++)out.push(song.downbeat+i*step);return out.filter(x=>x<=trackLength-.2);};
    const cost=x=>{const at=x-t.start,cut=notes.some(([a,b])=>a<at-.09&&b>at+.09&&b!==Infinity),held=notes.some(([a,b])=>a<at-.09&&b===Infinity),redo=notes.filter(([a])=>a>=at-.09).length;return (cut?1.2:0)+(held?.3:0)+Math.abs(stop-x)/bar*.8+(x>stop?.2:0)+Math.min(1,redo*.08);};
    let list=line(bar,Math.max(t.start+bar*.9,stop-3*bar),stop+beat*.6);if(!list.length)list=line(beat,t.start+beat*.9,stop+beat*.3);if(!list.length)return {at:stop,clean:false,bar,beat,stop,notes};
    const at=list.reduce((a,b)=>cost(b)<=cost(a)?b:a);return {at,clean:!notes.some(([a,b])=>a<at-t.start-.09&&b>at-t.start+.09),bar,beat,stop,notes};
  }
  const placeName=x=>{const beat=60/song.bpm,n=Math.round((x-song.downbeat)/beat*4)/4,b=Math.floor(n/song.meter+1e-6),k=n-b*song.meter;return 'bar '+(b+1)+(k>.05?', beat '+(+(k+1).toFixed(2)):'');};
  // A copy of the take that ends at x. Notes still down there are let go. The whole thing stays in Takes as it was.
  async function endAt(t,x){
    const d=x-t.start,name=sectionAt(t.start,x)?.name||sectionLabel(t.start,x),cut={...clone(t),id:UID(),duration:d,name:name+' · take '+(triesAt(t.start,x)+1)},on=new Set();delete cut.extras;
    cut.events=sorted(t.events).filter(e=>e.t<d-.004);for(const e of cut.events){if(e.type==='on')on.add(e.id);if(e.type==='off')on.delete(e.id);if(e.type==='mute')on.clear();}for(const id of on)cut.events.push({type:'off',id,t:Math.min(d,t.duration)});
    song.tries={...song.tries,[triesKey(t.start,x)]:triesAt(t.start,x)+1};
    const ex=await getExtras(t).catch(()=>null);if(ex){const n=Math.min(ex.length,Math.ceil(d*ex.sampleRate)),b=ctx.createBuffer(ex.numberOfChannels,n,ex.sampleRate),f=Math.min(n,Math.round(.03*ex.sampleRate));for(let c=0;c<b.numberOfChannels;c++){const o=b.getChannelData(c);o.set(ex.getChannelData(c).subarray(0,n));for(let i=0;i<f;i++)o[n-1-i]*=i/f;}extrasPassAudio.set(cut.id,wavSliced(b,()=>slp(0)));}
    else if(cut.droneOnly)delete cut.droneOnly;
    return cut;
  }
  const carryDialog=document.createElement('dialog');carryDialog.className='approve-dialog carry-dialog';document.body.append(carryDialog);
  // wanted: where the whole stretch was meant to end.
  function carryOn(t,wanted){
    const A=assessEnd(t),opts=[],add=(x,label)=>{if(x>t.start+A.beat*.9&&x<trackLength-.2&&!opts.some(o=>Math.abs(o[0]-x)<.03))opts.push([x,label]);};
    add(A.at,'Best spot · '+placeName(A.at)+(Math.abs(A.at-A.stop)<.05?', where I stopped':''));for(const [n,label] of [[A.beat,'1 beat before that'],[A.bar,'1 bar before that'],[2*A.bar,'2 bars before that'],[4*A.bar,'4 bars before that']])add(A.at-n,label+' · '+placeName(A.at-n));add(A.stop,'Exactly where I stopped · '+clock(A.stop));
    let lead='bar2';try{lead=localStorage.getItem('phase:carry-lead')||'bar2';}catch{/* private */}
    const back=A.stop-A.at,beats=Math.max(1,Math.round(back/A.beat)),why=back>A.beat*.6?'You stopped about '+(back/A.bar>=.95?Math.round(back/A.bar*10)/10+(back/A.bar<1.05?' bar':' bars'):beats+(beats===1?' beat':' beats'))+' after the start of '+placeName(A.at)+'. '+(A.clean?'Nothing is ringing across that spot, so the join will be clean.':'It’s the closest bar line, though a note was still ringing there.'):'You stopped right around '+placeName(A.at)+(A.clean?', and nothing is cut off there.':'.');
    carryDialog.innerHTML='<div class="dialog-title"><h2>Got it: '+clock(t.duration)+' saved as a take</h2></div><p>'+safe(why)+(!song.gridSource&&song.sourceKey!=='demo'&&!song.made?' <b>This song’s bar lines aren’t set yet, so that spot is a guess. Takes → Analyze → Apply estimated grid sets them.</b>':'')+'</p>'+
      '<label class="approve-pick">Next take starts at <select data-c="at">'+opts.map(([x,l],i)=>'<option value="'+i+'">'+safe(l)+'</option>').join('')+'</select></label>'+
      '<label class="approve-pick">Play up to it from <select data-c="lead">'+[['bar1','1 bar before'],['bar2','2 bars before'],['bar4','4 bars before'],['song','the start of the song'],['a','no lead-up']].map(([v,l])=>'<option value="'+v+'"'+(v===lead?' selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
      '<p data-c="note"></p><div class="approve-actions"><button type="button" data-c="go" class="tape-yes">● Carry on</button><button type="button" data-c="hear">▶ Hear it</button><button type="button" data-c="again">Start over</button><button type="button" data-c="later">Not now</button></div>';
    const c=k=>carryDialog.querySelector('[data-c='+k+']'),pick=()=>opts[+c('at').value][0],note=()=>{const x=pick(),lost=A.notes.filter(([a])=>a>=x-t.start-.09).length;c('note').textContent='This take ends there too'+(lost?', so you replay the last '+(lost===1?'note':lost+' notes'):'')+'. You’ll hear it lead into the new one.';};c('at').onchange=note;note();
    c('later').onclick=()=>carryDialog.close();
    c('hear').onclick=()=>{carryDialog.close();reviewChoice=t.id;void hearTake().catch(e=>status(e.message));api.nudge?.('Saved '+clock(t.duration)+' as a take.',[['● Carry on',()=>carryOn(t,wanted)]]);};
    c('again').onclick=()=>{carryDialog.close();void tapRecord().catch(e=>status(e.message));};
    c('go').onclick=async()=>{
      const x=pick(),from=c('lead').value;try{localStorage.setItem('phase:carry-lead',from);}catch{/* private */}carryDialog.close();
      try{
        const cut=await endAt(t,x),r=ensureSection(t.start,x);await keep(cut);if(!song.takes.some(v=>v.id===cut.id))throw Error('There is no room to save that take. Free some space and try again.');
        logStep({k:'carry',cut:cut.id,a:t.start,b:wanted,x,pick:r.pick&&r.pick!==cut.id?r.pick:null});r.pick=cut.id;const end=wanted>x+A.beat*.9?wanted:trackLength,old=sectionAt(t.start,wanted);
        // The stretch this one was cut from is empty now.
        if(old?.rest&&!old.pick&&!old.bounced)song.regions=song.regions.filter(v=>v!==old);if(!sectionAt(x,end))ensureSection(x,end).rest=true;await setPlayRegion(x,end);setRollFrom(from);renderSections();scheduleSave();await start(true);
      }catch(error){status(error.message);}
    };
    carryDialog.showModal();settleTaps(carryDialog);
  }
  // Called when you stop a recording yourself, before anything is cleared.
  function stopEarly(){
    const s=session;if(!s?.record||s.fix||punch||s.automationBase||!liveCurrent||inEar(s)<s.passStart+.6)return ()=>{};
    const whole=song.b-song.a,wanted=song.b,first=s.cycle?!cycle?.take:s.passStart===s.origin,before=latestPerformance;let kept=null;
    // One take and Cycle used to drop an unfinished take. Now it is saved like any other.
    if(s.onePass){kept=endPass(true,Math.min(whole,inEar(s)-s.passStart));if(kept)addRecent(kept);}
    if(s.through)return ()=>{if(kept)savedIt(kept);return !!kept;};
    return ()=>{
      const t=kept||(latestPerformance!==before?recent.find(v=>v.id===latestPerformance):null);if(!t||!/partial/.test(t.name))return false;
      const bar=60/song.bpm*song.meter;if(!first||t.duration<bar*.5)return !!kept;
      // A long stretch asks straight away. A short loop only offers, so it never gets in the way.
      if(whole>=bar*7.5||whole>=20)carryOn(t,wanted);else api.nudge?.('Saved '+clock(t.duration)+' as a take.',[['● Carry on from there',()=>carryOn(t,wanted)]]);return true;
    };
  }
  // After a straight recording: what you have, and the three things you might want next.
  function savedIt(t){
    const more=t.start+t.duration<trackLength-1;
    api.nudge?.('Saved '+clock(t.duration)+' of playing.',[['▶ Hear it',()=>void audition(t).catch(e=>status(e.message))],...(more?[['● Carry on from there',()=>carryOn(t,trackLength)]]:[]),['🗑 Toss it',()=>void undoLast()]]);
  }
  // One tap and you're off: no form. It uses the tempo showing on ♩.
  async function justPlay(){
    if(free){await freeStop();return;}if(session?.record)throw Error('Stop recording first.');stop();stopAudition();
    const set=await store('get','free-settings').catch(()=>null)||{},sig=parseSignature(signatureOf(song))||{meter:4,note:4},tempo=clamp(+(api.jam?.()??quarterTempo(song))||96,40,240);
    await freeStart({...sig,bpm:tempo*(sig.note===8?2:1),click:set.click!==false});
  }
  // Everything here came from one kept free play. Recording again means a new run, not that one playing underneath.
  const keptRun=()=>{const l=song.made?song.regions.filter(r=>r.bounced):[];if(!l.length)return false;const named=r=>song.takes.find(t=>t.id===r.pick)?.name||'';return l.length===1&&/ · first run$/.test(named(l[0]))||l.every(r=>/^Free play.* · (first run|run \d+)$/.test(named(r)));};
  // Earlier takes that sound anywhere in the stretch about to be recorded.
  const takesAhead=()=>song.regions.some(r=>r.bounced&&r.b>song.a+.02&&r.a<song.b-.02);
  let toldQuiet='';
  async function tapRecord(){
    if(free){await freeStop();return;}
    const now=performance.now();if(starting&&now-starting<4000)return;
    if(session?.record&&now-startedAt<900)return;
    // Free play records what you play and nothing else, whatever song is open.
    if(recordMode()==='free'&&!session?.record&&!decision&&!punch){cycle=null;starting=now;decisionChanged();try{await justPlay();}finally{starting=0;decisionChanged();}return;}
    if(recordMode()==='through'&&!session?.record&&!decision&&!cycle&&!punch){
      // No song of your own loaded: just record what you play.
      if(song.sourceKey==='demo'||keptRun()&&flow.old!=='play'){starting=now;decisionChanged();try{await justPlay();}finally{starting=0;decisionChanged();}return;}
      if(session)stop();if(song.b<trackLength-.05||song.a>trackLength-2)setRegion(song.a>trackLength-2?0:song.a,trackLength);
    }
    starting=now;decisionChanged();
    try{await start(true);if(session)startedAt=performance.now();}finally{starting=0;decisionChanged();}
  }
  // The sound clock drives everything. If the phone stops it, say so and let go instead of hanging.
  let clockSeen=0,clockAt=0;
  setInterval(()=>{
    if(!ctx)return;const t=ctx.currentTime,now=performance.now();
    if(t!==clockSeen||document.hidden||!(session||reviewing||fullPlayback||free)){clockSeen=t;clockAt=now;}
    else if(now-clockAt>1100){
      clockAt=now;if(session?.record&&!session.fix&&inEar(session)>session.passStart+.3){const kept=endPass(true,inEar(session)-session.passStart);if(kept)addRecent(kept);}
      stop();stopAudition();if(cycle)cycle.phase=cycle.take?'wait':'rec';if(cycle&&!cycle.take)cycle=null;decisionChanged();
      status('Your phone paused the sound, so I stopped. Tap to carry on.');void api.audio().catch(()=>{});return;
    }
    // A phone sometimes never reports that a take has finished playing.
    const r=reviewing;if(r&&!r.repeat&&Number.isFinite(r.start)&&t>r.start+r.duration+.6){const done=r.finished;r.finished=null;stopAudition();done?.();}
  },300);
  // held0: what was holding by itself when the last recording began. lapsed: playing something back made it let go.
  let held0=null,again=false;
  function letGoToPlay(){const had=api.holding?.(),on=h=>!!h&&(h.drones.some(m=>m!=null)||h.notes.length>0);api.letGo?.('play');if(held0&&on(had)&&!on(api.holding?.()))held0.lapsed=true;}
  async function start(record=false,base=null,resuming=false){
    if(free){await freeStop();return;}
    if(decision){
      stopAudition();decisionChanged();return;
    }
    if(fullPlayback){stop();if(!record)return;}
    if(practice){stopPractice();decisionChanged();if(!record){status('Stopped.');return;}}
    if(!record&&!base&&!punch&&!session&&!cycle&&!resuming&&practiceSpeed()<1)return startPractice();
    if(session?.fix){stop();status('Stopped. The take is as it was.');return;}
    if(session?.onePass){const cycling=session.cycle,after=stopEarly();stop();const saved=after();status(saved?'Stopped. What you played is saved as a take.'+(cycling&&cycle?.take?' Tap Retake, or Accept the last one.':''):'Stopped. Tap Rec to start again.');return;}
    if(session){const armFromPlayback=record&&!session.record,after=stopEarly();stop();after();if(!armFromPlayback)return;}
    if(!cycle){muteClips=muteNext;muteNext=false;}
    const request=++startRequest;await ready();if(request!==startRequest)return;stopAudition();await Promise.race([Promise.resolve(api.startLiveCapture?.()).then(()=>{if(!session&&request!==startRequest)api.stopLiveCapture?.();}),slp(api.captureWarm?.()===false?600:90)]);if(request!==startRequest){if(!session)api.stopLiveCapture?.();return;}
    // Held drones and a latched arp let go when the song starts, if that's how you have it set.
    // Going again at the same spot keeps your drones and latched arp. If listening back let them go, they return.
    const redo=again;again=false;
    if(record&&!base&&!punch&&!resuming){
      const here=held0&&held0.src===song.sourceKey&&near(held0.a,song.a)&&near(held0.b,song.b);
      if(!redo&&!(cycle?.run>0))api.letGo?.('rec');
      if(here&&held0.lapsed&&(redo||api.keepsOnRec?.()!==false))api.holdAgain?.(held0.h);
      held0={src:song.sourceKey,a:song.a,b:song.b,h:api.holding?.(),lapsed:false};
    }else if(!base&&!punch&&!resuming&&!(cycle?.run>0))letGoToPlay();
    const fresh=record&&!base&&!punch,cycling=fresh&&recordMode()==='cycle',fixing=punch?.fix?punch:null,through=fresh&&['through','free'].includes(recordMode()),onePass=cycling||!!fixing||through||fresh&&recordMode()==='review';
    const gap=song.breather&&!onePass?60/song.bpm*song.meter:0;
    // Lead-up: play the song from an earlier point, with the takes already chosen there, and arrive at A.
    const run=fresh?runOnce:null;runOnce=null;
    let from=run?clamp(run.from,0,song.a):(fresh||!record&&!base&&!punch)&&!resuming?rollStart():song.a,parts=[];
    if(fixing){
      // Fixing one spot: hear the bar before it, with the take, then record just that spot.
      from=Math.max(0,song.a-60/song.bpm*song.meter);
      const take=fixing.base,part=await getRendered(take),leadPart=await getLead(take);
      if(request!==startRequest){if(!session)api.stopLiveCapture?.();return;}
      parts=[{buf:part,start:take.start,end:song.a}];if(leadPart)parts.push({buf:leadPart,start:take.start-leadPart.duration,end:take.start});
      if(song.a-from<=.05)from=song.a;
    }
    else if(song.a-from<=.05)from=song.a;
    else{const list=picked().filter(x=>!x.r.bounced&&x.take.start<song.a-.02&&x.take.start+x.take.duration>from);
      const bufs=list.length?await takeBuffers(list).catch(()=>null):null;
      if(request!==startRequest){if(!session)api.stopLiveCapture?.();return;}
      if(bufs)parts=placements(list,bufs);}
    const bar=60/song.bpm*song.meter,span=song.a-from;
    // If later passes are counted in, the first one is too. Otherwise its first beat is gone before you can play it.
    const firstCount=!resuming&&(record?countMode()!=='off'||fresh&&!onePass&&repeatCount()!=='off':countMode()==='both');
    if(record&&!base&&!punch&&!resuming&&countMode()==='off'&&toldCount!==song.folderId){toldCount=song.folderId;api.countOff?.(()=>{setCountMode('record');status('Count-in is on. Tap ● to record.');});}
    const early=fresh?Math.min(earlySeconds(),span):0,under=early>0?await getUnder(song.a).catch(()=>null):null;
    if(request!==startRequest){if(!session)api.stopLiveCapture?.();return;}
    const lead=Math.max(span,firstCount||(record&&punch)?bar:0);
    const origin=ctx.currentTime+.06+lead;
    if(cycling)cycle={...(cycle||{done:0,take:null}),phase:'rec',run:(cycle?.run||0)+1};else cycle=null;
    followed='';session={record,onePass,through,cycle:cycling,preroll:fresh,early,earlyEvents:[],lockUntil:run&&!run.open&&span>.05&&flow.early!=='free'?origin-early:0,origin,firstCount,passStart:origin,rollFrom:from,gap:record?gap:0,next:origin,number:0,held:new Map(),automationBase:base,late:record&&!base?api.syncLate?.()||0:0};
    // Recording straight on: what you kept earlier stays quiet from here, unless you ask for it. The lead-up still plays it.
    if(through&&flow.old!=='play'&&takesAhead()){session.quietTakes=true;if(toldQuiet!==song.folderId){toldQuiet=song.folderId;api.nudge?.('Your earlier takes are quiet while you record.',[['▶ Play them next time',()=>{flow.old='play';saveFlow();decisionChanged();status('Earlier takes will play along while you record. Recording setup has the switch.');}]]);}}
    if(fixing)Object.assign(session,{fix:fixing,preroll:true,songOnly:inSong(fixing.base),lockUntil:span>.05?origin-Math.min(span,30/song.bpm):0});
    if(firstCount&&!silentCount())metronome(origin-bar);
    if(span){
      forPass=true;const before=source(inputBuffer,origin-span,from,span,1,false,session.songOnly?'song':true);forPass=false;
      if(under){const skip=Math.max(0,from-under.start),u=source(under.buf,origin-(song.a-under.start)+skip,skip,under.buf.duration-skip,0,false,false);
        session.fade={under:u.level,main:before.bassLevel?[before.bassLevel]:[],endAt:origin+under.end-song.a,done:false};}
    }
    for(const p of parts){const s0=Math.max(from,p.start),s1=Math.min(song.a,p.end);
      if(s1>s0){const s=source(p.buf,origin-(song.a-s0),s0-p.start,s1-s0);if(fixing&&s1===song.a){s.level.setValueAtTime(1,Math.max(ctx.currentTime,origin-.012));s.level.linearRampToValueAtTime(0,origin);}}}
    if(punch&&lead&&!fixing){const pre=Math.min(lead,song.a);if(pre>.01)source(inputBuffer,origin-pre,song.a-pre,pre);}
    liveCurrent=freshTake(origin,soundNow(),session.held);
    session.replayIndex=0;
    interval=setInterval(tick,24);tick();decisionChanged();
    if(fixing){status('Listen… then play the fix when the loop turns red.');return;}
    if(span){status('Playing from '+clock(from)+(parts.length?' with your takes':'')+'. '+(record?'Recording':'The loop')+' starts at '+(currentSection()?.name||clock(song.a))+', in '+Math.round(span)+' s.'+(session.lockUntil?' Pads are locked until '+(early?'just before then.':'then.'):''));return;}
    if(cycling){status('Take '+takeNo()+'. It plays back when the loop reaches C.');return;}
    status(through?'Recording until you tap ■ Stop, or the song ends.':onePass?'Recording one take. It plays back when the loop reaches C, then you choose Keep or Retake.':record?'Recording. Each trip from B to C is one take. Tap ★ Keep to save the whole one you are playing.':'Playing the guitar loop. Tap ● Rec when you are ready.');
  }
  function stop(){
    if(free)void freeStop().catch(()=>{});
    startRequest++;stopFullPlayback();if(practice){stopPractice();draw();decisionChanged();}if(!session)return;
    if(session.cycle&&cycle){if(cycle.take)cycle.phase='wait';else cycle=null;}
    if(session.onePass){
      finishTransport();
      if(api.endSinglePass)api.endSinglePass();else liveEngine?.mute();
      return;
    }
    if(inEar(session)>=session.passStart+(song.b-song.a))tick();
    if(inEar(session)>=session.passStart)endPass(true,inEar(session)-session.passStart);
    finishTransport();
  }
  function finishTransport(){
    for(const id of playbackRefs)liveEngine?.off(id);playbackRefs.clear();
    const fixed=session?.fix;
    if(liveCurrent)saverClear(liveCurrent.id);
    api.stopLiveCapture?.();session=null;liveCurrent=null;punch=null;if(fixed)fixRestore(fixed);clearInterval(interval);
    for(const s of sourceNodes){try{s.stop();}catch{}}sourceNodes.clear();api.showCount?.('');q('[data-clock]').textContent='STOP';draw();renderTakes();decisionChanged();
  }
  // With no lead-up there is no early window. A short note played a hair before beat 1 was meant for beat 1, so it goes there.
  function justEarly(run){
    if(run.early>0||run.fix)return [];const from=run.passStart-Math.min(.18,24/song.bpm),out=[],open=new Map();
    for(const e of run.earlyEvents){if(e.type==='on'&&e.time>=from)open.set(e.id,e);const on=e.type==='off'&&open.get(e.id);if(!on)continue;open.delete(e.id);const id='just:'+on.id+':'+out.length;out.push({...on,id,t:0},{type:'off',id,t:Math.max(.03,e.time-on.time)});}
    return out.sort((x,y)=>x.t-y.t);
  }
  // Notes from the early window, timed from where that window opens.
  function leadIn(run){
    const from=run.passStart-run.early,open=new Map(),out=[];let begun=false;
    if(!(run.early>0))return null;
    const begin=()=>{if(begun)return;begun=true;for(const v of open.values())out.push({...v,t:0});};
    const tidy=e=>{const v={type:e.type,t:clamp(e.time-from,0,run.early)};for(const k of ['id','midi','accent','ghost','soft','fade','fresh','late'])if(e[k]!=null)v[k]=e[k];return v;};
    for(const e of run.earlyEvents){
      if(e.time>=from){begin();out.push(tidy(e));continue;}
      if(e.type==='on')open.set(e.id,tidy(e));if(e.type==='off')open.delete(e.id);if(e.type==='mute')open.clear();
      if(e.type==='slide'&&open.has(e.id))open.get(e.id).midi=e.midi;
    }
    begin();
    return out.some(e=>e.type==='on')?{lead:run.early,leadEvents:out}:null;
  }
  const leadOnset=t=>t.start-t.lead+t.leadEvents.find(e=>e.type==='on').t;
  // The bass track without the last accepted take, for the few seconds around where that take ends.
  let underBuffer=null;
  async function getUnder(at){
    const u=song.under;if(flow.overlap!=='fade'||!u?.stem||!bassBuffer||u.sourceKey!==song.sourceKey||!near(u.next,at))return null;
    if(underBuffer?.key!==u.sourceKey){
      const blob=await store('get','under:'+song.folderId).catch(()=>null);if(!blob)return null;
      const buf=await decodeAt(blob,inputBuffer?.sampleRate||ctx.sampleRate).catch(()=>null);if(!buf)return null;
      underBuffer={key:u.sourceKey,buf};
    }
    return {buf:underBuffer.buf,start:u.start,end:u.start+underBuffer.buf.duration};
  }
  // Swap the last take out of one channel from the moment the lead-in starts.
  function fadeChannel(data,firstFrame,c,under,onset){
    const rate=under.buf.sampleRate,u=under.buf.getChannelData(Math.min(c,under.buf.numberOfChannels-1)),base=Math.round(under.start*rate),on=Math.round(onset*rate),ramp=.04*rate;
    for(let f=Math.max(on,base,firstFrame),end=Math.min(base+u.length,firstFrame+data.length);f<end;f++){
      const k=Math.min(1,(f-on)/ramp),i=f-firstFrame;data[i]=data[i]*(1-k)+u[f-base]*k;}
  }
  // The same swap while recording, at the first early note.
  function fadeUnderLeadIn(){
    const fade=session?.fade;if(!fade||fade.done)return;fade.done=true;
    const now=ctx.currentTime;
    fade.under.setValueAtTime(0,now);fade.under.linearRampToValueAtTime(1,now+.04);
    for(const level of fade.main){level.setValueAtTime(1,now);level.linearRampToValueAtTime(0,now+.04);level.setValueAtTime(0,Math.max(now+.05,fade.endAt-.04));level.linearRampToValueAtTime(1,Math.max(now+.06,fade.endAt));}
  }
  function event(e){
    if(free){freeEvent(e);return;}
    if(!session)return;tick();if(!session||!liveCurrent)return;
    // A scheduled note that belongs to beat 1 of the next pass can be reported a hair early. Let the pass turn over first.
    // What you play by hand is timed by your ears. An arp is already on the grid, so it waits for the ear clock to catch up.
    const turn=session.passStart+song.b-song.a,ear=inEar(session),mine=e.hand!==false||e.time==null;
    if(mine&&session.late&&!e.eared)e={...e,time:(e.time??ctx.currentTime)-session.late,eared:true,...(e.late!=null?{late:e.late-session.late}:{})};
    if(!mine){const line=ear<session.passStart?session.passStart:turn;if(e.time>=line-.002&&ear<line){const run=session;setTimeout(()=>{if(session===run)event(e);},(line-ear)*1000+4);return;}}
    if(e.type==='on'){const who=session.who||={};who[mine?'hand':'auto']=true;}
    if(ear<session.passStart){
      if(session.preroll){
        if(['on','off','slide','mute'].includes(e.type))session.earlyEvents.push({...e,time:e.time??ctx.currentTime});
        if(e.type==='on'&&ear>=session.passStart-session.early)fadeUnderLeadIn();
        if(e.type==='on')session.held.set(e.id,{...e,t:0});
        if(e.type==='off')session.held.delete(e.id);
        if(e.type==='mute')session.held.clear();
        if(e.type==='slide'&&session.held.has(e.id))session.held.get(e.id).midi=e.midi;
      }
      return;
    }
    if(session.automationBase&&!['mute','patch'].includes(e.type))return;
    const ev={type:e.type,t:clamp((e.time??ctx.currentTime)-session.passStart,0,song.b-song.a)};
    for(const k of ['id','midi','accent','ghost','soft','fade','fresh','late','patch'])if(e[k]!=null)ev[k]=clone(e[k]);
    if(ev.type==='on')session.held.set(ev.id,ev);
    if(ev.type==='off'&&ev.t<.05&&session.held.get(ev.id)?.t===0)ev.t=.05;
    if(ev.type==='slide'&&session.held.has(ev.id))session.held.set(ev.id,{...session.held.get(ev.id),midi:ev.midi});
    if(ev.type==='off')session.held.delete(ev.id);if(ev.type==='mute')session.held.clear();
    liveCurrent.events.push(ev);
  }
  /* ---------- fix one spot ---------- */
  const inSong=t=>song.regions.some(r=>r.bounced&&(r.pick===t.id||r.layers?.some(v=>v.id===t.id)));
  const fixName=t=>{const m=/ · fix(?: (\d+))?$/.exec(t.name);return m?t.name.slice(0,m.index)+' · fix '+((+m[1]||1)+1):t.name+' · fix';};
  // The loop on screen, the cycle and the sound go back to how they were, whatever ends the fix.
  function fixRestore(f){song.a=f.old.a;song.b=f.old.b;cycle=f.old.cycle;if(cycle)cycle.phase='wait';api.setPatch(f.old.patch);refreshInputs();}
  async function fixSpot(base,a,b,back=null){
    stop();stopAudition();await ready();
    const old={a:song.a,b:song.b,cycle,patch:clone(api.getPatch())};
    api.setPatch(clone(base.patch));
    song.a=base.start+a;song.b=base.start+b;punch={fix:true,base,a,b,old,back};
    try{await start(true);}finally{if(!session?.fix){punch=null;fixRestore({old});}}
  }
  async function addFixed(t,base,at,back){
    const extra=await extrasBlobOf(base).catch(()=>null);delete t.extras;if(extra)extrasPassAudio.set(t.id,Promise.resolve(extra));
    addRecent(t);reviewChoice='';focused=t.id;renderTakes();
    const skip=Math.max(0,at-60/song.bpm*song.meter),done=stopped=>{if(!stopped&&back)back(t);};
    if(recordMode()==='cycle'&&near(t.start,song.a)&&near(t.duration,song.b-song.a)){
      // It becomes the take waiting for Retake or Accept.
      cycle={...(cycle||{done:0,run:0}),take:t,phase:'play'};const turn=cycle,run=++turn.run;
      await audition(t,null,true,false,stopped=>{if(cycle===turn&&turn.run===run&&turn.phase==='play'){turn.phase='wait';decisionChanged();status(t.name+': Accept it, fix another spot, or Retake.');}done(stopped);},skip);
    }else await audition(t,null,true,false,done,skip);
  }
  async function fixDone(t,f){
    if(!t){status('No notes in that spot, so the take is as it was.');f.back?.(f.base);return;}
    try{await addFixed(t,f.base,f.a,f.back);}catch(error){status(error.message);}
  }
  // Take the spot out without playing anything in its place.
  function silenced(base,a,b){
    const t={...clone(base),id:UID(),name:fixName(base),events:sorted([...sliceEvents(base,0,a,'pre:'),...sliceEvents(base,b,base.duration,'post:')])};
    delete t.rating;delete t.rejected;return t;
  }
  const fixDialog=document.createElement('dialog');fixDialog.className='approve-dialog fix-dialog';document.body.append(fixDialog);
  function openFix(back=null,t=ratedTake()){
    if(!t)throw Error('Play a take first, then tap Fix this spot when you hear the problem.');
    if(!ofTrack(t.sourceKey))throw Error('That take was recorded over another song.');
    const beat=60/song.bpm,bar=beat*song.meter,playing=reviewing?.id===t.id&&Number.isFinite(reviewing.start);
    // People tap just after they hear the problem.
    const heard=playing?clamp(ctx.currentTime-reviewing.start-.35,0,t.duration-.01):0;
    stopAudition();
    let size=bar,at=0;
    const snapTo=(x,unit)=>{const g=Math.floor((t.start+x-song.downbeat)/unit+1e-4)*unit+song.downbeat-t.start;return clamp(g,0,Math.max(0,t.duration-Math.min(unit,.1)));};
    const end=()=>Math.min(t.duration,at+size);
    at=snapTo(heard,bar);
    fixDialog.innerHTML='<div class="dialog-title"><h2>Fix a spot in '+safe(t.name)+'</h2></div>'+
      '<canvas class="fix-notes" aria-label="Notes in this take. Tap to choose the spot."></canvas>'+
      '<div class="fix-row"><button type="button" data-x="back" aria-label="Move the spot earlier">◂</button><output data-x="where"></output><button type="button" data-x="on" aria-label="Move the spot later">▸</button>'+
      '<label>Length <select data-x="size"><option value="1">1 beat</option><option value="2">2 beats</option><option value="bar" selected>1 bar</option><option value="2bar">2 bars</option></select></label></div>'+
      '<div class="approve-actions"><button type="button" data-x="rec" class="tape-yes">● Re-record it</button><button type="button" data-x="hear">▶ Hear it</button><button type="button" data-x="mute">Just silence it</button><button type="button" data-x="no">Cancel</button></div>';
    const x=k=>fixDialog.querySelector('[data-x='+k+']'),canvas=fixDialog.querySelector('canvas');
    const draw=()=>{
      const w=canvas.width=Math.max(1,Math.round(canvas.clientWidth*2)),h=canvas.height=Math.max(1,Math.round(canvas.clientHeight*2)),g=canvas.getContext('2d'),px=v=>v/t.duration*w;
      g.fillStyle='#0b1a1c';g.fillRect(0,0,w,h);g.fillStyle='#7c211c';g.fillRect(px(at),0,px(end())-px(at),h);
      g.fillStyle='#38564d';for(let k=Math.ceil((t.start-song.downbeat)/bar-1e-4);;k++){const v=song.downbeat+k*bar-t.start;if(v>t.duration)break;g.fillRect(px(v),0,2,h);}
      const notes=noteSpans(t),pitches=notes.map(n=>n.on.midi),low=Math.min(...pitches),high=Math.max(...pitches,low+5);
      for(const n of notes){const hit=n.end>at+.001&&n.on.t<end()-.001;g.fillStyle=hit?'#ffd7c9':'#91dab7';g.fillRect(px(n.on.t),h-14-(n.on.midi-low)/(high-low)*(h-28),Math.max(4,px(Math.min(n.end,t.duration))-px(n.on.t)-2),9);}
      x('where').textContent=clock(t.start+at)+'–'+clock(t.start+end());x('back').disabled=at<=.01;x('on').disabled=end()>=t.duration-.01;
    };
    const unit=()=>size>=bar?bar:beat,move=v=>{at=snapTo(v,unit());draw();};
    x('back').onclick=()=>move(at-unit()+.002);x('on').onclick=()=>move(at+unit()+.002);
    x('size').onchange=()=>{const v=x('size').value;size=v==='bar'?bar:v==='2bar'?2*bar:+v*beat;move(at+.002);};
    canvas.onpointerdown=e=>{const box=canvas.getBoundingClientRect();move((e.clientX-box.left)/box.width*t.duration);};
    const close=()=>{stopAudition();fixDialog.close();};
    x('hear').onclick=()=>{if(reviewing){stopAudition();return;}audition(t,null,true,false,()=>{x('hear').textContent='▶ Hear it';},Math.max(0,at-beat*2),Math.min(t.duration,end()+beat)).catch(e=>status(e.message));x('hear').textContent='■ Stop';};
    x('no').onclick=()=>{close();back?.(t);};fixDialog.oncancel=e=>{e.preventDefault();x('no').click();};
    x('mute').onclick=()=>{close();const s=silenced(t,at,end());if(!s.events.some(e=>e.type==='on')){status('That would leave no notes in the take.');back?.(t);return;}addFixed(s,t,at,back).catch(e=>status(e.message));};
    x('rec').onclick=()=>{close();document.querySelector('[data-tab=play]')?.click();fixSpot(t,at,end(),back).catch(e=>status(e.message));};
    fixDialog.showModal();draw();
  }
  /* ---------- the red/green cycle ---------- */
  async function cycleTurn(take){
    if(!cycle)return;
    if(take?.droneOnly){const turn=cycle;if(!await Promise.resolve(extrasPassAudio.get(take.id)))take=null;if(cycle!==turn)return;}
    if(!take){
      // An empty pass ends the cycle, so it never keeps recording an empty room.
      if(cycle.take)cycle.phase='wait';else cycle=null;
      status('No notes in that pass, so I stopped. Tap '+(cycle?'Retake':'Rec')+' to go again.');decisionChanged();return;
    }
    cycle.done++;cycle.take=take;addRecent(take);reviewChoice='';
    await cycleHear();
  }
  async function cycleHear(){
    const turn=cycle;if(!turn?.take)return;
    const run=++turn.run;turn.phase='play';decisionChanged();
    const finished=stopped=>{
      if(cycle!==turn||turn.run!==run||turn.phase!=='play')return;
      turn.phase='wait';decisionChanged();
      if(!stopped&&flow.after==='go'&&!document.hidden&&recordMode()==='cycle')start(true).catch(error=>status(error.message));
      else status(turn.take.name+': Accept it, or Retake.');
    };
    try{await audition(turn.take,null,true,false,finished);}
    catch(error){if(cycle===turn&&turn.run===run){turn.phase='wait';decisionChanged();status('Playback unavailable. '+(error.message||'Try Hear take.'));}}
  }
  // A take with a lead-in renders as one performance, so a note held across B stays one note.
  // It is then split at B: the take itself still starts exactly on its section line.
  const leads=new Map();
  function rememberLead(id,buf){leads.set(id,buf);if(leads.size>24)leads.delete(leads.keys().next().value);}
  const hasLead=t=>t?.lead>0&&Array.isArray(t.leadEvents)&&t.leadEvents.some(e=>e.type==='on');
  // Long ones say how far along they are.
  const progressOf=t=>{let shown=performance.now();return part=>{const now=performance.now();if(now-shown>400){shown=now;status('Preparing '+t.name+'… '+Math.round(part*100)+'%');}};};
  async function splitRender(t){
    if(!hasLead(t))return {main:await render(t,t.duration>20?progressOf(t):null),lead:null};
    const open=new Set();for(const e of t.leadEvents){if(e.type==='on')open.add(e.id);if(e.type==='off')open.delete(e.id);if(e.type==='mute')open.clear();}
    // An edited take may have prefixed its ids, so match a note held across B by its original one.
    const renamed=new Map();for(const e of t.events)if(e.type==='on'&&e.t<.001){const id=[...open].find(id=>e.id===id||String(e.id).endsWith(':'+id));if(id!=null)renamed.set(id,e.id);}
    const carried=new Set(renamed.values());for(const [id,to] of renamed){open.delete(id);open.add(to);}
    const whole={...t,duration:t.lead+t.duration,events:[...t.leadEvents.map(e=>renamed.has(e.id)?{...e,id:renamed.get(e.id)}:e),...[...open].filter(id=>!carried.has(id)).map(id=>({type:'off',id,t:t.lead})),
      ...t.events.filter(e=>!(e.type==='on'&&e.t<.001&&carried.has(e.id))).map(e=>({...e,t:e.t+t.lead}))]};
    const full=await render(whole,whole.duration>20?progressOf(t):null),n=Math.round(t.lead*full.sampleRate),cut=(a,b)=>{const out=ctx.createBuffer(2,b-a,full.sampleRate);for(let c=0;c<2;c++)out.copyToChannel(full.getChannelData(c).subarray(a,b),c);return out;};
    return {main:cut(n,full.length),lead:cut(0,n)};
  }
  async function getLead(t){
    if(!hasLead(t))return null;if(leads.has(t.id))return leads.get(t.id);
    const blob=await store('get','lead:'+t.id).catch(()=>null);
    const buf=blob?await ctx.decodeAudioData(await blob.arrayBuffer()).catch(()=>null):null;
    const out=buf||(await splitRender(t)).lead;rememberLead(t.id,out);return out;
  }
  /* ---------- quick takes: use what was captured while you played ---------- */
  const quickAudio=new Map(),renderSizes=new Map(),RENDER_ROOM=110e6;
  // Finished sound is big, about 23 MB a minute. Keep what fits; the rest is read back or made again when needed.
  function holdRender(id,promise){
    renders.delete(id);renders.set(id,promise);
    void promise.then(buf=>{if(renders.get(id)!==promise)return;renderSizes.set(id,buf.length*8);
      let sum=0;for(const k of renders.keys())sum+=renderSizes.get(k)||0;
      for(const k of [...renders.keys()]){if(sum<=RENDER_ROOM||k===id)break;if(!renderSizes.has(k))continue;sum-=renderSizes.get(k);renders.delete(k);renderSizes.delete(k);}
    },()=>{});
  }
  function holdQuick(t,from){
    const got=api.getLiveCapture(from,t.duration),lead=hasLead(t)?api.getLiveCapture(from-t.lead,t.lead):null;
    const made=(async()=>{
      const body=await got,before=lead?await lead:null;if(!body||lead&&!before)return (await splitRender(t).then(r=>{if(r.lead)rememberLead(t.id,r.lead);return r;})).main;
      if(before)rememberLead(t.id,before);const out=await withTail(t,body);
      // Save it as a file in the background, in slices, so nothing freezes.
      quickAudio.set(t.id,wavSliced(out,()=>slp(4)).then(blob=>{if(quickAudio.has(t.id))originalAudio.set(t.id,blob);return blob;}).catch(()=>null));
      return out;
    })();
    holdRender(t.id,made);livePassAudio.set(t.id,made.then(()=>quickAudio.get(t.id)||null).catch(()=>null));
  }
  // The capture stops at C. Only the ring-out after it has to be made, from the last few seconds of notes.
  async function withTail(t,body){
    let a=Math.max(0,t.duration-4);const on=new Map(),spans=[];
    for(const e of t.events){if(e.type==='on')on.set(e.id,e.t);if((e.type==='off'||e.type==='mute')){for(const id of e.type==='mute'?[...on.keys()]:[e.id])if(on.has(id)){spans.push([on.get(id),e.t+(e.fade||0)]);on.delete(id);}}}
    for(const s of on.values())spans.push([s,Infinity]);
    // Start before any note that is still sounding, so it rings the way it did.
    for(let n=0;n<4;n++)for(const [s,e] of spans)if(s<a&&e>a)a=Math.max(0,s-.01,t.duration-30);
    const events=sliceEvents(t,a,t.duration,'').map(e=>({...e,t:Math.max(0,e.t-a)})),patch=events[0]?.type==='patch'?events.shift().patch:t.patch;
    const ring=await render({patch,events:sorted(events),duration:t.duration-a}),rate=body.sampleRate,ratio=ring.sampleRate/rate,cut=t.duration-a,extra=Math.max(0,Math.floor((ring.duration-cut)*rate)-2),n=body.length,fade=Math.min(n,Math.round(rate*.03));
    const out=ctx.createBuffer(2,n+extra,rate);
    for(let c=0;c<2;c++){const d=out.getChannelData(c),x=ring.getChannelData(c);d.set(body.getChannelData(Math.min(c,body.numberOfChannels-1)));
      const at=i=>{const p=(cut+(i-n)/rate)*ring.sampleRate,k=Math.floor(p),f=p-k;return k<0?0:(x[k]||0)*(1-f)+(x[k+1]||0)*f;};
      for(let i=n-fade;i<n;i++){const k=(i-(n-fade))/fade;d[i]=d[i]*(1-k)+at(i)*k;}for(let i=n;i<n+extra;i++)d[i]=at(i);}
    return out;
  }
  async function getRendered(t){
    if(renders.has(t.id))return renders.get(t.id);
    const promise=(async()=>{const blob=originalAudio.get(t.id)||await store('get','audio:'+t.id).catch(()=>null);
      if(blob)return ctx.decodeAudioData(await blob.arrayBuffer());const r=await splitRender(t);if(r.lead)rememberLead(t.id,r.lead);return r.main;})();
    holdRender(t.id,promise);try{return await promise;}catch(e){renders.delete(t.id);throw e;}
  }
  function keep(t){
    if(!t){status('Play a pass first.');return;}
    if(t.id===decision?.take?.id&&decision.phase!=='saving'){
      status('Finish listening, then choose Keep to save this pass.');return;
    }
    focused=t.id;selectedNote=0;reviewChoice=t.id;
    if(saving.has(t.id))return saving.get(t.id);
    if(song.takes.some(v=>v.id===t.id)){
      renderTakes();status(t.name+' is already saved on this device. Tap Hear take to replay.');return;
    }
    // Keep unsaved edits addressable for immediate replay and for a retry if storage is full.
    if(!recent.some(v=>v.id===t.id)){recent.unshift(t);if(!takeHistory.restoring)logStep({k:'rec',id:t.id,a:t.start,b:Math.min(trackLength,t.start+t.duration)});}
    renderTakes();
    const owner=song,live=livePassAudio.get(t.id);
    status('Saving '+t.name+'…');
    const job=queueWrite(async()=>{
      const b=await getRendered(t),audio=await quickAudio.get(t.id)||await wavSliced(b,()=>slp(0),audibleFrames(b,t.duration)),leadPart=await getLead(t);
      const original=live?await live:null,extra=extrasPassAudio.get(t.id),extrasBlob=extra?await extra:null;
      if(owner!==song)throw Error('The active project changed.');
      if(extrasBlob)t.extras=true;
      const snapshot=clone(owner);
      snapshot.takes.push(clone(t));
      snapshot.lastSaved=t.id;
      const writes=[...songWrites(snapshot),['audio:'+t.id,audio]];
      if(leadPart)writes.push(['lead:'+t.id,wav(leadPart,0,leadPart.length)]);
      if(original&&original!==audio)writes.push(['live:'+t.id,original]);
      if(extrasBlob)writes.push(['extras:'+t.id,extrasBlob]);
      if(extrasBlob&&t.stems===t.id){const m=await stemAudio.get(t.id);if(m)writes.push(['stems:'+t.id,m]);}
      const key=originalKey(owner),needsSource=key!=='demo'&&!storedSources.has(key);
      if(needsSource){
        if(!backingBlob)throw Error('The backing file is missing.');
        writes.push(['source:'+key,backingBlob]);
      }
      await store('batch',writes);
      if(needsSource)storedSources.add(key);
      if(owner!==song)return;
      owner.takes.push(t);owner.lastSaved=t.id;
      originalAudio.set(t.id,audio);renders.delete(t.id);
      recent=recent.filter(v=>v.id!==t.id);
      if(!takeHistory.restoring)noteTake({kind:'keep',take:t});
      const sec=assignSection(t);
      if(!approving&&!stackBusy)stackUp(t);
      status('Saved '+t.name+(sec?'. It is now the take for '+sec.name+'.':' on this device.')+' Tap Hear take to replay.');
    }).catch(error=>{
      if(owner!==song)return;
      if(!recent.some(v=>v.id===t.id))recent.unshift(t);
      status('Could not save '+t.name+' on this device. It is still in Recent. '+(error?.message||'Try again.'));
    })
      .finally(()=>{saving.delete(t.id);if(owner===song)renderTakes();});
    saving.set(t.id,job);return job;
  }
  const takeHistory={undo:[],restoring:false};
  /* ---------- rating and rejecting takes ---------- */
  const mark=t=>t.rejected?'✗ ':t.rating>0?'🔥 ':t.rating<0?'👎 ':'';
  const worth=t=>t.rejected?-2:t.rating||0;
  // The lists are redrawn a moment later, so a tap during playback stays instant.
  let marksLater=0;const saveMarks=t=>{if(song.takes.some(v=>v.id===t.id))scheduleSave();clearTimeout(marksLater);marksLater=setTimeout(renderTakes,250);};
  // The take on the speakers now, or the one waiting for Retake or Accept.
  const ratedTake=()=>reviewing&&Number.isFinite(reviewing.start)?getTake(reviewing.id):cycle?.phase==='wait'?cycle.take:null;
  function rateTake(value,t=ratedTake()){
    if(!t)return;
    if(t.rating===value)delete t.rating;else t.rating=value;
    saveMarks(t);status(t.name+(t.rating>0?': 🔥 a good one.':t.rating<0?': 👎 not this one.':': rating cleared.'));
  }
  function noteTake(step){if(takeHistory.restoring)return;takeHistory.undo.push(step);if(takeHistory.undo.length>40)takeHistory.undo.shift();}
  async function unkeep(t){
    const i=song.takes.findIndex(v=>v.id===t.id);if(i<0)return false;
    song.takes.splice(i,1);if(song.lastSaved===t.id)song.lastSaved=song.takes.at(-1)?.id;
    originalAudio.delete(t.id);renders.delete(t.id);
    await queueWrite(()=>store('batch',songWrites(clone(song))));
    await queueWrite(()=>store('delete','audio:'+t.id)).catch(()=>{});await queueWrite(()=>store('delete','lead:'+t.id)).catch(()=>{});
    return true;
  }
  async function takeOutOfSong(t){
    await ready();stop();stopAudition();const last=(song.bounceHistory||[]).at(-1),top=last&&song.regions.find(r=>r.id===last.section);
    // The newest one steps back exactly to how the song was.
    if(top?.pick===t.id&&!last.gone){try{await undoBounce(true);if(!inSong(t))return;}catch{/* taken out by sound instead */}}
    const origin=originalKey(song),rate=inputBuffer.sampleRate,rows=song.regions.filter(r=>r.bounced&&layerList(r).some(v=>v.id===t.id)),old=[song.sourceKey,...(song.bounceHistory||[]).map(h=>h.sourceKey)].filter(k=>k&&k!==origin);
    const lists=new Map(rows.map(r=>[r,layerList(r)])),left=song.regions.some(r=>r.bounced&&(lists.get(r)||layerList(r)).some(v=>v.id!==t.id));let key=origin,mixed=null;
    if(left&&bassBuffer){
      const part=await takePart(t,lists.get(rows[0]).find(v=>v.id===t.id)?.extras),n=bassBuffer.numberOfChannels;mixed=ctx.createBuffer(n,bassBuffer.length,bassBuffer.sampleRate);
      for(let c=0;c<n;c++){const d=mixed.getChannelData(c);d.set(bassBuffer.getChannelData(c));addPart(d,c,part,-1,rows[0].cutAt);await slp(0);}
      key=UID();const blob=await wavSliced(mixed,()=>slp(0));await queueWrite(()=>store('put','bass:'+key,blob));
    }
    for(const r of rows){const rest=lists.get(r).filter(v=>v.id!==t.id);if(rest.length){r.layers=rest;r.pick=rest.at(-1).id;}else{r.bounced=false;delete r.pick;delete r.layers;delete r.cutAt;}}
    // Earlier mixes still have it in them, so they go too.
    song.lineage=[...new Set([origin,...(song.lineage||[]),song.sourceKey])].filter(k=>k!==key);song.bounceHistory=[];song.under=null;underBuffer=null;song.origKey=origin;song.sourceKey=key;bassBuffer=mixed;if(!left)song.bounces=0;delete song.bounceLevel;
    if(song.made)overview=songShape();await loadDrones();await flushSave();for(const k of old)await queueWrite(()=>store('delete','bass:'+k)).catch(()=>{});renderSections();renderFolders();draw();
  }
  async function removeTake(t){
    if(!t)throw Error('Choose a take to remove.');
    const wasKept=song.takes.some(v=>v.id===t.id),wasIn=inSong(t);
    const sound=t.extras?await Promise.resolve(extrasBlobOf(t)).catch(()=>null):null,parts=sound?await stemsAt(t.stems):null;   // held in memory, only for ↶ Undo
    // Its sound was mixed into the song when you accepted it, so that comes out first.
    if(wasIn)await takeOutOfSong(t);
    // A free play you kept as a song is also on the 💡 list. That copy goes with it, once no other part of it is in use.
    let idea=null;const other=x=>x.id!==t.id&&x.idea===t.idea;if(t.idea&&!song.takes.some(other)){idea=await store('get','idea:'+t.idea).catch(()=>null);if(idea){idea.filed={id:t.idea,name:idea.filed?.name||'Free play'};await eraseRun(idea);}}
    if(wasKept)await unkeep(t);song.trash=[...new Set([...(song.trash||[]),t.id])];scheduleSave();
    noteTake({kind:'remove',take:t,wasKept,idea,sound,parts,live:livePassAudio.get(t.id)});
    recent=recent.filter(v=>v.id!==t.id);if(focused===t.id)focused='';if(reviewChoice===t.id)reviewChoice='';if(latestPerformance===t.id)latestPerformance='';
    renderTakes();status('Removed '+t.name+'. ↶ Undo brings it back.');
  }
  async function undoTake(){
    const step=takeHistory.undo.pop();
    if(!step){status('No take change to undo.');return false;}
    const t=step.take;takeHistory.restoring=true;
    try{
      if(step.kind==='keep'){await unkeep(t);if(!recent.some(v=>v.id===t.id))recent.unshift(t);status('Undo: '+t.name+' is back in Recent, not kept.');}
      else{
        song.trash=(song.trash||[]).filter(id=>id!==t.id);if(step.idea)await fileRun(step.idea).then(()=>{t.idea=step.idea.filed.id;}).catch(()=>{});
        if(step.live)livePassAudio.set(t.id,step.live);
        if(step.kind==='remove'&&step.wasKept){await keep(t);status('Undo: '+t.name+' is kept again.');}
        else{if(!recent.some(v=>v.id===t.id))recent.unshift(t);status('Undo: '+t.name+' is back in Recent. Tap ★ Keep to save it.');}
      }
      if(step.sound){t.extras=true;await queueWrite(async()=>{await store('put','extras:'+t.id,step.sound);if(step.parts&&t.stems)await store('put','stems:'+t.stems,step.parts);}).catch(()=>{});}
      focused=t.id;reviewChoice=t.id;renderTakes();
    }finally{takeHistory.restoring=false;}
    return true;
  }

  /* ---------- sections: the parts of the song you practise, each with its chosen take ---------- */
  const near=(x,y)=>Math.abs(x-y)<.02;
  // A bounced track keeps working with takes recorded over the versions before it.
  const ofTrack=k=>k===song.sourceKey||(Array.isArray(song.lineage)&&song.lineage.includes(k));
  const clock=t=>{t=Math.max(0,t);const m=Math.floor(t/60),r=t-m*60;return m+':'+(r<10?'0':'')+r.toFixed(1);};
  function ensureSectionIds(){song.regions=Array.isArray(song.regions)?song.regions:[];for(const r of song.regions)if(!r.id)r.id=UID();}
  function sectionLabel(a,b){
    const bar=60/song.bpm*song.meter,f=(a-song.downbeat)/bar,l=(b-song.downbeat)/bar;
    if(f>-.01&&Math.abs(f-Math.round(f))<.03&&Math.abs(l-Math.round(l))<.03&&Math.round(l)>Math.round(f)){
      const x=Math.round(f)+1,y=Math.round(l);return x===y?'Bar '+x:'Bars '+x+'–'+y;}
    return clock(a)+'–'+clock(b);
  }
  const orderedSections=()=>song.regions.slice().sort((x,y)=>x.a-y.a||x.b-y.b);
  const sectionAt=(a,b)=>song.regions.find(r=>near(r.a,a)&&near(r.b,b));
  const currentSection=()=>sectionAt(song.a,song.b);
  function ensureSection(a,b,name){let r=sectionAt(a,b);if(!r){r={id:UID(),a,b,name:(name||sectionLabel(a,b)).slice(0,100)};song.regions.push(r);}return r;}
  const takesIn=r=>song.takes.filter(t=>ofTrack(t.sourceKey)&&near(t.start,r.a)&&near(t.duration,r.b-r.a));
  const pickOf=r=>r.pick?song.takes.find(t=>t.id===r.pick&&ofTrack(t.sourceKey)):undefined;
  const picked=()=>orderedSections().map(r=>({r,take:pickOf(r)})).filter(x=>x.take);
  // A newly kept take files itself under its section; the first one kept there becomes the section's take.
  // Everything you keep plays. A take kept where the song already has one goes on top of it, without asking. If something is playing or recording, it waits its turn.
  const stackWait=[];let stackBusy=false,stackTimer=0;
  function stackUp(t){if(t&&!stackWait.includes(t))stackWait.push(t);clearTimeout(stackTimer);if(!stackWait.length)return;
    stackTimer=setTimeout(()=>{if(stackBusy||approving||session||free){stackUp();return;}void stackNow(stackWait.shift(),song).finally(()=>stackUp());},700);}
  async function stackNow(t,owner){
    const inSong=x=>song.regions.some(r=>r.bounced&&(r.pick===x.id||(r.layers||[]).some(v=>v.id===x.id))),end=t.start+t.duration;
    if(!song.takes.includes(t)||!ofTrack(t.sourceKey)||inSong(t))return;
    const there=picked().filter(({r,take})=>take.id!==t.id&&Math.min(end,r.b)-Math.max(t.start,r.a)>.3);if(!there.length)return;
    const loose=there.filter(x=>!x.r.bounced),first=song.bounceHistory?.length||0;stackBusy=true;
    try{stopAudition();await whileBusy('Adding it to the song…',async()=>{for(const x of loose)if(!inSong(x.take))await bounce(x.take,true,{quiet:true});await bounce(t,true,{quiet:true});});
      const last=song.bounceHistory.length;status('Added. Everything you kept there plays together.');
      api.nudge?.('Added. Everything you kept there plays together.',[['▶ Hear it',()=>void quickPlay()],['↶ Undo',async()=>{try{if(song!==owner||song.bounceHistory?.length!==last){status('The song has changed since then. Use ↶ Undo bounce in Takes.');return;}while(song.bounceHistory.length>first)await undoBounce();status('Taken back out. The take is still in Takes.');}catch(e){status(e.message);}}]],15000);}
    catch(e){status(e.message);}finally{stackBusy=false;}
  }
  function assignSection(t){
    if(!ofTrack(t.sourceKey)||t.name.includes('· FX'))return null;
    const r=ensureSection(t.start,t.start+t.duration);let chosen=null;
    if(!pickOf(r)){r.pick=t.id;chosen=r;}
    scheduleSave();renderSections();return chosen;
  }
  function renderSections(){
    const box=q('[data-sections]'),map=q('[data-map]');if(!box||!map)return;
    const list=orderedSections(),cur=currentSection(),len=Math.max(trackLength,.001);
    map.innerHTML=list.map(r=>'<button type="button" data-r="sec-go" data-sec="'+r.id+'" class="'+(pickOf(r)?'picked':'')+(r.bounced?' bounced':'')+(r===cur?' current':'')+'" style="left:'+(r.a/len*100).toFixed(2)+'%;width:'+Math.max(.8,(r.b-r.a)/len*100).toFixed(2)+'%" title="'+safe(r.name)+'"><span>'+safe(r.name)+'</span></button>').join('')+
      '<i style="left:'+(song.a/len*100).toFixed(2)+'%;width:'+Math.max(.5,(song.b-song.a)/len*100).toFixed(2)+'%"></i>';
    box.innerHTML=list.length?list.map((r,i)=>{const takes=takesIn(r),p=pickOf(r);
      return '<div class="tape-sec'+(r===cur?' current':'')+(r.bounced?' bounced':'')+'"><button type="button" data-r="sec-go" data-sec="'+r.id+'">'+(i+1)+'. '+safe(r.name)+(r.bounced?' ✓':'')+'</button><small>'+clock(r.a)+'–'+clock(r.b)+'</small>'+
        '<select data-sec-pick="'+r.id+'" aria-label="Take for '+safe(r.name)+'"><option value="">'+(takes.length?'No take chosen':'No kept takes yet')+'</option>'+
        takes.map(t=>'<option value="'+safe(t.id)+'"'+(p&&p.id===t.id?' selected':'')+'>★ '+mark(t)+safe(t.name)+'</option>').join('')+'</select>'+
        btn('sec-del','✕','data-sec="'+r.id+'" aria-label="Forget section '+safe(r.name)+'"')+'</div>';}).join(''):
      '<p>No sections yet. Keep a take and its loop becomes a section, or tap <b>Save loop as section</b>.</p>';
    const n=picked().length;q('[data-song-sum]').textContent=list.length?n+' of '+list.length+' sections have a take.':'';
  }
  async function goSection(r){await setPlayRegion(r.a,r.b);status(r.name+' · '+fmt(r.b-r.a)+' s loop.'+(pickOf(r)?' Its take: '+pickOf(r).name+'.':' No take kept here yet.'));}
  async function stepSection(dir){
    const list=orderedSections(),len=song.b-song.a;
    let r=dir>0?list.find(x=>x.a>=song.b-.02):list.filter(x=>x.b<=song.a+.02).pop();
    if(!r){
      const a=dir>0?song.b:Math.max(0,song.a-len),b=dir>0?Math.min(trackLength,song.b+len):song.a;
      if(b-a<.05){status(dir>0?'That is the end of the track.':'That is the start of the track.');return;}
      r=ensureSection(a,b);scheduleSave();
    }
    await goSection(r);renderSections();
  }
  async function takeBuffers(list){status('Preparing your takes…');return Promise.all(list.map(async x=>{const b=await getRendered(x.take);await getLead(x.take);return b;}));}
  // Each section's take plays from its start until the next chosen section begins.
  function placements(list,bufs){
    const parts=[];
    list.forEach((x,i)=>{const start=x.take.start,next=list.slice(i+1).find(y=>y.take.start>start+.02)?.take,lead=hasLead(x.take)?leads.get(x.take.id):null;
      const stopAt=!next?Infinity:hasLead(next)&&flow.overlap==='fade'?Math.max(start+.05,leadOnset(next)):next.start;
      parts.push({x,buf:bufs[i],start,end:Math.min(start+bufs[i].duration,stopAt)});
      // The lead-in is its own piece in front of the take.
      if(lead)parts.push({x:{take:{}},buf:lead,start:Math.max(0,start-lead.duration),end:start});});
    return parts.filter(p=>p.end>p.start);
  }
  async function playAssembled(fromLead){
    stop();stopAudition();letGoToPlay();
    const request=++startRequest;await ready();if(request!==startRequest)return;
    const list=picked().filter(x=>!x.r.bounced);let from=0;
    if(fromLead){const prev=list.filter(x=>x.r.a<song.a-.02).pop();from=prev?prev.r.a:Math.max(0,song.a-60/song.bpm*song.meter);}
    const bufs=await takeBuffers(list);if(request!==startRequest)return;
    const origin=ctx.currentTime+.08-from,nodes=[source(inputBuffer,origin+from,from,trackLength-from)];
    for(const p of placements(list,bufs)){if(p.end<=from)continue;const off=Math.max(0,from-p.start);nodes.push(source(p.buf,origin+p.start+off,off,p.end-p.start-off));
      const ex=true?await getExtras(p.x.take):null;if(ex&&off<ex.duration)nodes.push(source(ex,origin+p.start+off,off,Math.min(ex.duration,p.end-p.start)-off,1,false,'drone'));}
    followed='';const preview={origin,passStart:origin,firstCount:false,gap:0,nodes};
    fullPlayback=preview;
    const update=()=>{if(fullPlayback!==preview)return;api.showCount?.('');q('[data-clock]').textContent='SONG '+fmt(fullHead())+' s';followKey(fullHead());draw();};
    preview.timer=setInterval(update,100);update();
    nodes[0].addEventListener('ended',()=>{if(fullPlayback===preview)stopFullPlayback();},{once:true});
    status(list.length?'Playing the song with your '+list.length+' section take'+(list.length>1?'s':'')+(from?' from '+clock(from):'')+'.':song.regions.some(r=>r.bounced)?'Playing the whole song with everything you have accepted.':'No section has a take yet, so this is the song alone. Keep a take first.');
  }

  /* ---------- folders ---------- */
  const toPlay=()=>{if(document.body.dataset.view!=='live')api.show?.('play');};
  function resetSessionState(){
    api.dropAudition?.();
    clearDecision();stop();stopAudition();cycle=null;syncRecent();recentReady=false;
    recent=[];focused='';latestPerformance='';reviewChoice='';renders.clear();renderSizes.clear();quickAudio.clear();originalAudio.clear();livePassAudio.clear();
    mix.cache=mix.peak=null;mix.run++;mix.at=0;
    matchA=matchB=null;regionHistory.undo.length=regionHistory.redo.length=0;takeHistory.undo.length=0;resetAnalysis();
  }
  // Each song keeps its own sounds: they are put away when you leave it and put back on when you return.
  const putAway=async()=>{if(!song.folderId||!folders.list.some(f=>f.id===song.folderId)||!api.getSounds)return '';const name=folderName();try{await store('put','sounds:'+song.folderId,api.getSounds());return name;}catch{return '';}};
  async function openSong(s,{leave=true}={}){
    const kept=leave&&s.folderId!==song.folderId?await putAway():'',sounds=await store('get','sounds:'+s.folderId).catch(()=>null);
    ++gen;song=s;recentReady=false;ensureSectionIds();await loadRecent();
    trackLength=Math.max(Number.isFinite(song.duration)?song.duration:song.b,.025);inputBuffer=bassBuffer=null;overview=[];backingBlob=null;
    await loadBlob();
    zoomStart=0;zoomEnd=trackLength;focused=song.lastSaved||song.takes.at(-1)?.id||'';
    if(sounds)try{api.wearSounds?.(sounds);}catch{/* an older copy */}
    followed='';syncFolderIndex();refreshInputs();renderTakes();renderFolders();renderKeyMap();renderStructure();draw();api.setTempo?.(quarterTempo(song));usePadKey();
    try{await ready(true);refreshInputs();draw();}catch(error){status(error.message);}
    return {kept,sounds:!!sounds};
  }
  function renderFolders(){
    const sel=q('[data-folders]');if(!sel)return;
    sel.innerHTML=folders.list.slice().sort((x,y)=>x.name.localeCompare(y.name)).map(f=>'<option value="'+safe(f.id)+'"'+(f.id===song.folderId?' selected':'')+'>'+safe(f.name)+'</option>').join('');
    q('[data-name]').textContent=folderName();
    q('[data-folder-sum]').textContent=song.takes.length+' kept take'+(song.takes.length===1?'':'s')+' · '+song.regions.length+' section'+(song.regions.length===1?'':'s')+(song.bounces?' · '+song.bounces+' bounced':'')+' · track: '+song.name;
  }
  async function newFolder(file,{name='',quiet=false}={}){
    const typed=name||q('[data-folder-name]').value.trim();
    await flushSave();resetSessionState();
    const s=blankSong();s.folderId=UID();s.folderName=(typed||(file?file.name.replace(/\.[^.]+$/,''):'Song '+(folders.list.length+1))).slice(0,80);
    const {kept}=await openSong(s);if(file)await loadTrack(file,quiet,kept);await flushSave();renderFolders();q('[data-folder-name]').value='';
    status('Folder "'+folderName()+'" is ready'+(file?' with '+file.name:' with the practice loop. Import your song below')+'.');return kept;
  }
  // Build's first step: open a song file, start clean, listen to it, and set the tempo, bars and key from what it hears.
  let quietIdeas=false;
  // Many exports carry their tempo in the name, like My_Song_100BPM.wav. That is what you made it at, so it wins over a guess.
  const namedTempo=(name=song.name)=>{const m=/(?:^|[^0-9.])(\d{2,3}(?:\.\d+)?)[ _-]*bpm/i.exec(name)||/bpm[ _=-]*(\d{2,3}(?:\.\d+)?)/i.exec(name),v=m?+m[1]:0;return v>=40&&v<=240?v:0;};
  const realSong=()=>song.sourceKey!=='demo'&&!song.made;
  lineFor=t=>song.downbeat-(t?.start||0);
  // The bar lines moved while the song plays: arps, drones and the beat find them again without a stop.
  function regrid(){if(!ctx||practice||session?.record||!(session||fullPlayback))return;const live=session&&ctx.currentTime>=session.passStart,time=live?session.passStart:ctx.currentTime,at=live?song.a:headNow();if(Number.isFinite(at))window.dispatchEvent(new CustomEvent('phase-grid',{detail:{time,into:at-song.downbeat,bar:60/song.bpm*song.meter}}));}
  function gridChanged(){song.gridSource='hand';api.setTempo?.(quarterTempo(song));refreshInputs();draw();scheduleSave();decisionChanged();regrid();}
  const canMove=()=>{if(session?.record||free)throw Error('Stop recording first.');};
  function songTempo(v){canMove();if(!(v>=30&&v<=300))return;song.bpm=v*(song.note===8?2:1);gridChanged();}
  // Beat 1 is wherever you say it is. The nearest one before it in the song becomes the first bar line.
  function beatOne(t){canMove();const bar=60/song.bpm*song.meter;song.downbeat=((t%bar)+bar)%bar;gridChanged();}
  async function learnSong(){
    if(session?.record)throw Error('Stop recording first.');quietIdeas=true;try{await analysis(true);}finally{quietIdeas=false;}
    const r=fit?.analysis.rhythm,k=fit?.analysis.keys[0];
    const said=realSong()&&song.gridSource!=='hand'?namedTempo():0;
    if(r&&song.gridSource!=='hand'){adoptGrid(r);api.setTempo?.(quarterTempo(song));refreshInputs();draw();}
    if(said){const near=r&&[.5,1,2].some(x=>Math.abs(r.bpm*x/said-1)<.03);if(!near)song.downbeat=0;song.bpm=said*(song.note===8?2:1);gridChanged();if(k)api.key?.(k.root,k.scale);status('Song ready at '+said+' BPM, from its name.');return {beat:true,key:!!k,named:said};}
    if(k)api.key?.(k.root,k.scale);scheduleSave();status(r&&k?'Song ready: tempo and key are set.':'Song ready.');return {beat:!!r||song.gridSource==='hand',key:!!k};
  }
  let opened=null;
  async function importSong(file,say=()=>{}){
    if(session?.record)throw Error('Stop recording first.');
    // Read it before anything on the desk changes, so a file that doesn't open costs you nothing.
    let bytes;try{bytes=await file.arrayBuffer();}catch{throw Error('Your phone didn’t hand over “'+file.name+'”. If it is in iCloud, open it once in Files so it downloads, then try again.');}
    if(!bytes.byteLength)throw Error('“'+file.name+'” is empty.');file=new File([bytes],file.name,{type:file.type});say('Reading '+file.name+'…');await openAudio(true);
    let buffer;try{buffer=await ctx.decodeAudioData(bytes);}catch{throw Error('“'+file.name+'” isn’t a sound file this phone can open. Try an MP3, M4A or WAV.');}
    opened={file,buffer};const slate=emptyNow()&&/^Clean slate( \d+)?$/.test(folderName())?song.folderId:'';
    const kept=await newFolder(file,{name:file.name.replace(/\.[^.]+$/,''),quiet:true});api.cleanSlate?.(folderName(),kept);if(song.name!==file.name)throw Error('The song didn’t load. Please try once more.');if(slate)await forgetEmpty(slate);say('Listening for the tempo, key and chords…');
    try{return await learnSong();}catch(e){return {beat:false,key:false,why:e?.message};}
  }
  // A clean slate is a folder of its own, and you are in it right away. The one you leave keeps its song, takes and sounds.
  const emptyNow=()=>song.sourceKey==='demo'&&!song.takes.length&&!recent.length&&!song.made;
  async function cleanFolder(){
    if(session?.record||free)throw Error('Stop recording first.');const from={id:song.folderId,name:folderName()};
    const names=new Set(folders.list.map(f=>f.name));let name='Clean slate';for(let n=2;names.has(name);n++)name='Clean slate '+n;
    await newFolder(null,{name});status('New folder: '+name+'.');return {from,id:song.folderId,name};
  }
  // Only the song goes: the same tempo, bars and key, with nothing playing behind them.
  async function dropSong(){
    const {bpm,meter,note}=song,x=await cleanFolder();song.bpm=bpm;song.meter=meter;if(note)song.note=note;else delete song.note;const bar=60/bpm*meter;
    if(bar*2<=trackLength)setRegion(0,bar*Math.max(2,Math.min(4,Math.floor(trackLength/bar))));api.setTempo?.(quarterTempo(song));refreshInputs();draw();await flushSave();return x;
  }
  // Back to the one you came from. The clean one goes only if nothing was put in it.
  async function leaveClean(x){const gone=song.folderId===x.id&&emptyNow();await switchFolder(x.from.id);if(gone)await forgetEmpty(x.id);}
  async function forgetEmpty(id){if(id===song.folderId)return;folders.list=folders.list.filter(f=>f.id!==id);for(const k of ['song:','sounds:','recent:','under:'])await queueWrite(()=>store('delete',k+id)).catch(()=>{});await flushSave();renderFolders();}
  const songList=()=>folders.list.map(f=>({id:f.id,name:f.name,now:f.id===song.folderId}));
  async function switchFolder(id){
    if(id===song.folderId)return;
    await flushSave();const s=await store('get','song:'+id);if(!s){renderFolders();throw Error('That folder could not be read on this device.');}
    resetSessionState();const {sounds}=await openSong(s);await flushSave();status('Opened "'+folderName()+'"'+(sounds?' with its own sounds':'')+'.');
  }
  async function deleteAudio(ids){for(const id of ids){await queueWrite(()=>store('delete','audio:'+id)).catch(()=>{});await queueWrite(()=>store('delete','lead:'+id)).catch(()=>{});await queueWrite(()=>store('delete','live:'+id)).catch(()=>{});
    // An accepted drone stays in the song even when its take is removed.
    if(!droneKept().has(id))await queueWrite(()=>store('delete','extras:'+id)).catch(()=>{});await queueWrite(()=>dropStems(id)).catch(()=>{});}}
  async function clearFolder(){
    const n=song.takes.length;
    if(!confirm('Remove all '+n+' kept take'+(n===1?'':'s')+(recent.length?' and '+recent.length+' unkept':'')+' from "'+folderName()+'"? Sections and the guitar track stay. This cannot be undone.'))return;
    stop();stopAudition();cycle=null;const ids=[...song.takes,...recent].map(t=>t.id);
    song.takes=[];delete song.lastSaved;for(const r of song.regions)delete r.pick;
    recent=[];focused='';latestPerformance='';reviewChoice='';renders.clear();renderSizes.clear();quickAudio.clear();originalAudio.clear();takeHistory.undo.length=0;
    await flushSave();await deleteAudio(ids);renderTakes();renderFolders();status('Cleared the takes in "'+folderName()+'".');
  }
  async function deleteFolder(){
    if(!confirm('Delete the folder "'+folderName()+'" with its '+song.takes.length+' takes and sections? This cannot be undone.'))return;
    const gone=song,ids=[...gone.takes,...recent].map(t=>t.id);resetSessionState();
    folders.list=folders.list.filter(f=>f.id!==gone.folderId);
    await deleteAudio(ids);await queueWrite(()=>store('delete','song:'+gone.folderId)).catch(()=>{});await queueWrite(()=>store('delete','sounds:'+gone.folderId)).catch(()=>{});await queueWrite(()=>store('delete','recent:'+gone.folderId)).catch(()=>{});await queueWrite(()=>store('delete','under:'+gone.folderId)).catch(()=>{});
    const versions=s=>[s.sourceKey,originalKey(s),...(s.lineage||[]),...(s.bounceHistory||[]).map(x=>x.sourceKey)],inUse=new Set(['demo']);
    for(const f of folders.list){const o=await store('get','song:'+f.id).catch(()=>null);if(o)versions(o).forEach(k=>inUse.add(k));}
    for(const key of new Set(versions(gone)))if(!inUse.has(key))await dropVersion(key);
    const next=folders.list.slice().sort((x,y)=>y.updated-x.updated)[0];
    const s=next?await store('get','song:'+next.id).catch(()=>null):null;
    if(s)await openSong(s);else{const b=blankSong();b.folderId=UID();b.folderName='Song 1';await openSong(b);}
    await flushSave();status('Deleted "'+(gone.folderName||gone.name)+'". Now in "'+folderName()+'".');
  }
  async function eraseEverything(){
    if(!confirm('Erase every folder, take, section and imported track on this device and start a new project? Saved voices and sound settings stay. Download a project backup first if you want to keep anything.'))return;
    stop();stopAudition();clearTimeout(saveTimer);storageReady=false;await pendingBackup;
    await new Promise(resolve=>{const r=indexedDB.deleteDatabase('phase-salvage-tape-v1');r.onsuccess=r.onerror=r.onblocked=()=>resolve();});
    status('Erased. Starting a fresh project…');setTimeout(()=>location.reload(),400);
  }
  // Lab: loop a kept take through the current voice so sound edits are heard while it plays.
  async function playLiveTake(id){
    const t=(id&&getTake(id))||current();
    if(!t||!t.events?.some(e=>e.type==='on'))throw Error('Choose a take with notes first.');
    if(!ofTrack(t.sourceKey))throw Error('That take was recorded over another guitar track.');
    if(session||fullPlayback)stop();
    if(!near(t.start,song.a)||!near(t.duration,song.b-song.a))await setPlayRegion(t.start,t.start+t.duration);
    await start(false,t);
    status('Looping '+t.name+' through your current voice. Change the sound and you hear it straight away.');
  }
  const takeList=()=>[...song.takes.filter(t=>ofTrack(t.sourceKey)).map(t=>({id:t.id,name:'★ '+t.name})),...recent.filter(t=>ofTrack(t.sourceKey)).map(t=>({id:t.id,name:t.name+' (Recent)'}))];


  /* ---------- song structure: cut into parts, or free form ---------- */
  const autoName=n=>!n||/^Bars? \d+(–\d+)?$|^\d+:\d/.test(n);
  function renderStructure(){
    if(!q('[data-structure]')&&song.structureFound)q('[data-results]').insertAdjacentHTML('beforeend','<div data-structure></div>');
    const box=q('[data-structure]');if(!box)return;
    const s=song.structureFound,mode=song.structure||'';
    if(!s){box.innerHTML='';return;}
    if(!s.sections?.length){box.innerHTML='<p><b>Song structure</b> · '+safe(s.reason||'No clear parts found.')+' Free form still works: set B–C anywhere.</p>';return;}
    box.innerHTML='<p><b>Song structure</b> · '+s.sections.length+' parts, guessed from loudness, tone and key changes. Tap one to loop it. Names are guesses: rename any section later.</p>'+
      '<div class="tape-struct">'+s.sections.map((x,i)=>btn('struct-go',safe(x.name)+' <small>'+(x.from===x.to?'bar '+x.from:'bars '+x.from+'–'+x.to)+'</small>','data-i="'+i+'" data-g="'+safe(x.group)+'"')).join('')+'</div>'+
      row(btn('struct-cut','✂ Cut into these sections','aria-pressed="'+(mode==='sections')+'"'),btn('struct-free','〰 Free form','aria-pressed="'+(mode==='free')+'"'),btn('struct-find','↻ Find parts again'))+
      '<p class="tape-explain"><b>Cut:</b> each part becomes a section. Loop it, record, tap ✓ Approve, and the next part starts. <b>Free form:</b> no preset parts. Set B–C anywhere. After each approved take, the next loop starts where that one ended and runs the same length.</p>';
  }
  async function findParts(){
    await ready();if(session?.record)throw Error('Stop recording first.');
    status('Finding the song’s parts with your bar grid…');await slp(20);
    const found=songStructure(inputBuffer,{bpm:song.bpm,meter:song.meter,downbeat:song.downbeat,keyMap:song.keyMap||[],fixed:song.gridSource==='hand'||song.note===8});
    song.structureFound={sections:found.sections,grid:found.grid,reason:found.reason};scheduleSave();renderStructure();
    status(found.sections.length?'Found '+found.sections.length+' parts'+(song.gridSource==='hand'?' on your bar grid.':' (tempo checked: '+(found.grid?.bpm??song.bpm)+' BPM).'):(found.reason||'No clear parts found.'));
  }
  async function cutStructure(){
    if(session?.record)throw Error('Stop recording first.');
    if(!song.structureFound?.sections?.length){await analysis(true);}
    const s=song.structureFound;if(!s?.sections?.length)throw Error(s?.reason||'No clear parts were found. Use Free form.');
    const g=s.grid;let note='';
    if(g?.bpm&&(Math.abs(g.bpm-song.bpm)>.01||g.meter!==song.meter||Math.abs(g.downbeat-song.downbeat)>.01)){
      adoptGrid(song.note===8?{...g,bpm:g.bpm/2}:g);api.setTempo?.(quarterTempo(song));note=' The estimated bar grid ('+g.bpm+' BPM) is on as well.';}
    // Empty sections that were made automatically go; anything with a take, a bounce or your own name stays.
    song.regions=song.regions.filter(r=>r.bounced||takesIn(r).length||!(r.auto||autoName(r.name)));
    for(const x of s.sections){const r=sectionAt(x.a,x.b);if(r){if(autoName(r.name)||r.auto)r.name=x.name;r.part=x.kind;}else song.regions.push({id:UID(),a:x.a,b:x.b,name:x.name,part:x.kind,auto:true});}
    song.structure='sections';
    const first=orderedSections().find(r=>r.part&&!r.bounced)||orderedSections()[0];
    await setPlayRegion(first.a,first.b);refreshInputs();renderSections();renderStructure();scheduleSave();draw();
    status('Cut into '+s.sections.length+' sections. Looping '+first.name+'. Record it, then tap ✓ Approve to bounce it and move to the next part.'+note);
  }
  function freeForm(){
    if(session?.record)throw Error('Stop recording first.');
    const before=song.regions.length;
    song.regions=song.regions.filter(r=>!(r.auto&&!r.bounced&&!takesIn(r).length));
    song.structure='free';renderSections();renderStructure();scheduleSave();draw();
    status('Free form'+(before>song.regions.length?' (empty auto sections removed)':'')+'. Set B–C anywhere. After each ✓ Approve, the next loop starts where the last one ended, at the same length.');
  }
  /* ---------- approve a take: mix it into the song, make that the new guitar track, move on ---------- */
  const trackBase=()=>(song.baseName||song.name||'Song').replace(/\.[a-z0-9]{2,5}$/i,'').replace(/-take-\d+$/,'').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'_')||'Song';
  const bounceName=()=>trackBase()+'-take-'+String((song.bounces||0)+1).padStart(2,'0');
  const approveTarget=()=>getTake(session?.lastPlayed)||getTake(latestPerformance)||current();
  const askDialog=document.createElement('dialog');askDialog.className='approve-dialog';document.body.append(askDialog);
  // Takes that fit the loop being approved: the one just played first, then kept and recent takes of the same B–C.
  function approveCandidates(){
    let first=approveTarget();const list=[];
    if(recordMode()==='cycle'){
      // Accept belongs to the loop on screen: the take last heard, then every other attempt at it.
      const here=t=>t&&ofTrack(t.sourceKey)&&near(t.start,song.a)&&(near(t.duration,song.b-song.a)||/partial/.test(t.name));
      first=[cycle?.take,first,...recent,...song.takes.slice().reverse()].find(here);
      if(!first)return [];
    }
    // Stopping partway leaves a short partial pass. The last complete take of the loop comes first.
    let partial=null;
    if(first&&/· partial/.test(first.name)){const full=[...recent,...song.takes.slice().reverse()].find(t=>ofTrack(t.sourceKey)&&near(t.start,first.start)&&near(t.duration,song.b-song.a)&&t.events?.some(e=>e.type==='on'));if(full){partial=first;first=full;}}
    if(first)list.push(first);
    const a=first?first.start:song.a,d=first?first.duration:song.b-song.a;
    for(const t of [...song.takes.slice().reverse(),...recent])if(!list.includes(t)&&ofTrack(t.sourceKey)&&near(t.start,a)&&near(t.duration,d)&&t.events?.some(e=>e.type==='on')&&!t.name.includes('· FX'))list.push(t);
    // Takes you rated 🔥 come first, then the rest in order; 👎 and rejected ones go last.
    list.sort((x,y)=>worth(y)-worth(x));
    return partial?[...list.filter(t=>t!==partial).slice(0,11),partial]:list.slice(0,12);
  }
  function askApprove(list,name){
    return new Promise(async resolve=>{
      const kept=t=>song.takes.some(x=>x.id===t.id),has=new Map();
      for(const t of list)has.set(t.id,!!(await extrasBlobOf(t).catch(()=>null)));
      const sec=t=>{const r=sectionAt(t.start,t.start+t.duration);return r?r.name:sectionLabel(t.start,t.start+t.duration);};
      askDialog.innerHTML='<div class="dialog-title"><h2>Transpose and create “'+safe(name)+'”?</h2></div>'+
        '<label class="approve-pick">Take <select data-a="take">'+list.map((t,i)=>'<option value="'+i+'">'+(kept(t)?'★ ':'')+mark(t)+safe(t.name)+(t.id===latestPerformance?' (just played)':'')+(has.get(t.id)?' · with drones/chords/beat':'')+'</option>').join('')+'</select></label>'+
        '<p data-a="where"></p>'+
        '<label class="approve-extras"><input type="checkbox" data-a="extras"> Include the drones, chords and beat you played with it</label>'+
        '<fieldset class="approve-swap" data-a="swap"><legend>This part already has bass</legend><label><input type="radio" name="swap" value="replace"> Replace it with this take</label><label><input type="radio" name="swap" value="add" checked> Add this take on top</label></fieldset>'+
        '<p class="tape-explain">Its bass joins your bass track, and the original song stays untouched. Then you choose where to go next. ↶ Undo bounce in Takes → Sections can take it back.</p>'+
        '<div class="approve-actions"><button type="button" data-a="yes" class="tape-yes">Yes, create it</button><button type="button" data-a="no">No</button></div>';
      const pick=askDialog.querySelector('[data-a=take]'),box=askDialog.querySelector('[data-a=extras]'),where=askDialog.querySelector('[data-a=where]');
      const sync=()=>{const t=list[+pick.value];where.innerHTML='<b>'+safe(t.name)+'</b> ('+safe(sec(t))+', '+clock(t.start)+'–'+clock(t.start+t.duration)+') goes into the song as '+safe(name)+'.';
        box.checked=!!has.get(t.id);box.parentElement.hidden=true;
        const r=sectionAt(t.start,t.start+t.duration),swap=askDialog.querySelector('[data-a=swap]');swap.hidden=!r?.bounced;const ok=!!r&&canReplace(r);swap.querySelector('[value=replace]').disabled=!ok;swap.querySelector(ok&&layerList(r).some(v=>v.id===t.id)?'[value=replace]':'[value=add]').checked=true;};
      pick.onchange=sync;sync();
      const done=v=>{askDialog.close();resolve(v);};
      askDialog.querySelector('[data-a=yes]').onclick=()=>done({take:list[+pick.value],extras:box.checked,replace:!askDialog.querySelector('[data-a=swap]').hidden&&askDialog.querySelector('[value=replace]').checked});
      askDialog.querySelector('[data-a=no]').onclick=()=>done(null);
      askDialog.oncancel=e=>{e.preventDefault();done(null);};
      askDialog.showModal();settleTaps(askDialog);
    });
  }
  // Taps that were meant for the box before this one don't count.
  function settleTaps(box){box.classList.add('settling');setTimeout(()=>box.classList.remove('settling'),450);}
  // Shown while a take is being added, so nothing else can be tapped in the middle of it.
  const busyDialog=document.createElement('dialog');busyDialog.className='approve-dialog busy-dialog';document.body.append(busyDialog);
  busyDialog.addEventListener('cancel',e=>e.preventDefault());
  async function whileBusy(text,work){
    busyDialog.innerHTML='<p role="status"><i class="busy-dot"></i> '+safe(text)+'</p>';if(!busyDialog.open)busyDialog.showModal();
    await new Promise(r=>{requestAnimationFrame(()=>setTimeout(r,0));setTimeout(r,120);});
    try{return await work();}finally{busyDialog.close();}
  }
  const busyText=text=>{const p=busyDialog.querySelector('p');if(p)p.lastChild.textContent=' '+text;};
  let approving=false;
  async function approve(){
    if(free){await freeStop('',true);return;}
    if(approving)return;approving=true;try{await approveNow();}finally{approving=false;}
  }
  async function approveNow(){
    if(session)stop();stopAudition();
    const list=approveCandidates();
    if(!list.length)throw Error('Record a take first, then approve the one you are happy with.');
    if(!ofTrack(list[0].sourceKey))throw Error('That take was recorded over another guitar track.');
    const choice=await askApprove(list,bounceName());
    if(!choice){status('Not bounced. Your takes are still in Takes.');decisionChanged();return;}
    const after=await whileBusy('Adding '+choice.take.name+' to the song…',()=>bounce(choice.take,choice.extras,{replace:choice.replace}));
    // The next question can stay open as long as you like, so Accept is ready again from here.
    approving=false;await after?.();
  }
  const softClip=v=>{const a=Math.abs(v);return a<=.9?v:Math.sign(v)*(.9+.1*Math.tanh((a-.9)/.1));};
  /* ---------- putting a take into the bass track, and taking it out again ---------- */
  async function takePart(t,withExtras){
    const bass=await getRendered(t),leadPart=await getLead(t),rate=inputBuffer.sampleRate,len=inputBuffer.length,pre=leadPart?Math.round(leadPart.duration*rate):0;
    const off=Math.max(0,Math.floor(t.start*rate)-pre),frames=Math.max(0,Math.min(Math.ceil(bass.duration*rate)+pre,len-off));if(frames<=pre)throw Error('That take sits past the end of the track.');
    // Nothing to blend: use the take as it is.
    if(!leadPart&&!withExtras&&bass.sampleRate===rate&&bass.numberOfChannels===2)return {buf:bass,off,frames:Math.min(frames,bass.length),lead:false,extras:false,rate};
    const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,oc=new Offline(2,frames,rate),put=(buffer,at)=>{const s=oc.createBufferSource();s.buffer=buffer;s.connect(oc.destination);s.start(at);};
    put(bass,pre/rate);if(leadPart)put(leadPart,0);
    const ex=withExtras?await getExtras(t):null;if(ex)put(ex,pre/rate);
    return {buf:await oc.startRendering(),off,frames,lead:!!leadPart,extras:!!ex,rate};
  }
  // cut: the song time where the next take's lead-in faded this one out.
  function addPart(d,c,part,sign,cut){
    const b=part.buf.getChannelData(Math.min(c,part.buf.numberOfChannels-1)),on=Number.isFinite(cut)?Math.round(cut*part.rate):Infinity,ramp=.04*part.rate;
    for(let i=0,f=part.off;i<part.frames;i++,f++)d[f]+=sign*b[i]*(f<=on?1:Math.max(0,1-(f-on)/ramp));
  }
  // Every take that was accepted into a part, ready to come out. Null if one of them is no longer on the device.
  function layerList(r){
    if(r.layers?.length)return r.layers;
    // Accepted before v0.8.0: work it out from the history.
    const steps=(song.bounceHistory||[]).filter(h=>h.section===r.id),out=[];
    steps.forEach((h,k)=>{const id=k+1<steps.length?steps[k+1].pick:r.pick;if(id)out.push({id,extras:!!h.extras});});
    return out;
  }
  const canReplace=r=>{const list=layerList(r);return !!r.bounced&&list.length>0&&list.every(v=>song.takes.some(t=>t.id===v.id));};
  async function layersOf(r){
    if(!canReplace(r))throw Error('The bass in '+r.name+' can’t be swapped, because its take was removed. Use ↶ Undo bounce instead.');
    const parts=[];for(const v of layerList(r))parts.push(await takePart(song.takes.find(t=>t.id===v.id),v.extras));
    let cut=r.cutAt;
    const next=orderedSections().find(x=>x.bounced&&x!==r&&near(x.a,r.b)),lead=next&&pickOf(next);
    if(cut==null&&lead&&hasLead(lead)&&bassBuffer){
      // Older mixes didn't note a fade. Look for the old take after the next one's first early note.
      const rate=inputBuffer.sampleRate,on=leadOnset(lead),d=bassBuffer.getChannelData(0),x=parts[0].buf.getChannelData(0);let dot=0,xx=0;
      for(let f=Math.round((on+.05)*rate);f<Math.min(d.length,Math.round(r.b*rate));f++){const v=x[f-parts[0].off]||0;dot+=v*d[f];xx+=v*v;}
      if(xx>1e-4&&dot/xx<.5)cut=on;
    }
    // Make sure what comes out is really in there, so a swap can never damage the track.
    const d=bassBuffer?.getChannelData(0);if(!d)throw Error('There is no bass track to change.');
    let left=0,all=0;const to=Math.round((Number.isFinite(cut)?cut:r.b)*inputBuffer.sampleRate),from=Math.round(r.a*inputBuffer.sampleRate);
    for(let f=from;f<Math.min(d.length,to);f+=2){let v=0;for(const p of parts)v+=p.buf.getChannelData(0)[f-p.off]||0;left+=(d[f]-v)**2;all+=d[f]**2;}
    if(all>1e-6&&left>all*.25&&!song.regions.some(x=>x!==r&&x.bounced&&x.a<r.b-.05&&x.b>r.a+.05))throw Error('The bass in '+r.name+' doesn’t match its saved take, so I left it alone. Use ↶ Undo bounce instead.');
    return {parts,cut};
  }
  async function bounce(t,withExtras=false,{replace=false,quiet=false}={}){
    await ready();const name=bounceName();status('Adding '+t.name+' to the song…');
    if(!song.takes.some(x=>x.id===t.id)){await keep(t);if(!song.takes.some(x=>x.id===t.id))throw Error('The take could not be saved, so nothing was bounced. Free some space and try again.');}
    const rate=inputBuffer.sampleRate,len=inputBuffer.length,ch=2,origin=originalKey(song),part=await takePart(t,false),{off,frames}=part,drone=withExtras&&await extrasBlobOf(t)?{at:t.start,len:t.duration,...(t.stems?{stems:t.stems}:{})}:null;
    const under=part.lead?await getUnder(t.start).catch(()=>null):null;
    const here=ensureSection(t.start,t.start+t.duration),before=clone({pick:here.pick,layers:here.layers,cutAt:here.cutAt,bounced:!!here.bounced}),layersBefore=here.bounced?layerList(here):[];
    const prior=orderedSections().filter(r=>r.bounced&&r!==here&&near(r.b,t.start)).pop(),priorCut=prior?.cutAt;
    const swap=replace&&here.bounced?await layersOf(here):null;
    // Keep the bass track without this take for the seconds around its end, in case the next take fades it out.
    const nextAt=t.start+t.duration,u0=Math.max(off,Math.floor((nextAt-60/song.bpm*song.meter-.1)*rate)),u1=off+frames,bare=u1>u0?ctx.createBuffer(ch,u1-u0,rate):null;
    const cut=swap?swap.cut:here.bounced?here.cutAt:undefined;
    // Only the seconds that change are touched, and kept until the save is done. A second copy of a whole song is too much for a phone.
    const fresh=!bassBuffer||bassBuffer.numberOfChannels!==ch||bassBuffer.length!==len,mixed=fresh?ctx.createBuffer(ch,len,rate):bassBuffer;
    const spans=[[off,off+frames],...(swap?.parts||[]).map(x=>[x.off,x.off+x.frames])];
    if(under)spans.push([Math.floor(under.start*rate),Math.ceil(under.end*rate)+1]);
    const s0=Math.max(0,Math.min(...spans.map(x=>x[0]))),s1=Math.min(len,Math.max(...spans.map(x=>x[1]))),old=[];
    for(let c=0;c<ch;c++){const d=mixed.getChannelData(c);await slp(0);
      if(fresh&&bassBuffer)d.set(bassBuffer.getChannelData(Math.min(c,bassBuffer.numberOfChannels-1)).subarray(0,len));
      old.push(d.slice(s0,s1));
      if(swap)for(const out of swap.parts)addPart(d,c,out,-1,swap.cut);
      if(under)fadeChannel(d,0,c,under,leadOnset(t));
      bare?.copyToChannel(d.subarray(u0,u1),c);
      addPart(d,c,part,1,cut);
      for(let f=off;f<off+frames;f++)d[f]=softClip(d[f]);}
    const key=UID();
    // Only the bass track is written. The original song is never touched.
    try{const blob=await wavSliced(mixed,()=>slp(0));await queueWrite(()=>store('put','bass:'+key,blob));}
    catch(error){old.forEach((x,c)=>mixed.getChannelData(c).set(x,s0));throw error;}
    song.origKey=origin;
    const r=here;
    song.bounceHistory=[...(song.bounceHistory||[]),{sourceKey:song.sourceKey,name:song.name,section:r.id,pick:r.pick,extras:false,was:before,prior:prior?{id:prior.id,cutAt:priorCut??null}:null}];
    song.lineage=[...(song.lineage||[]),song.sourceKey];song.baseName=song.baseName||trackBase();
    song.under=bare?{stem:true,sourceKey:key,start:u0/rate,next:nextAt}:null;underBuffer=bare?{key,buf:bare}:null;
    if(bare)await queueWrite(()=>store('put','under:'+song.folderId,wav(bare,0,bare.length))).catch(()=>{});
    song.bounces=(song.bounces||0)+1;song.sourceKey=key;song.name=name+'.wav';
    r.pick=t.id;r.bounced=true;r.layers=[...(swap?[]:layersBefore),{id:t.id,extras:false,...(drone?{drone}:{})}];await loadDrones();
    if(cut!=null)r.cutAt=cut;else delete r.cutAt;
    if(under&&prior)prior.cutAt=leadOnset(t);
    bassBuffer=mixed;delete song.bounceLevel;if(song.made)overview=songShape();
    await flushSave();await pruneBounces();
    renderSections();renderFolders();draw();
    // The next loop starts exactly where this one ended.
    const a=t.start+t.duration,length=t.duration;
    if(!quiet&&a>=trackLength-.05&&flow.next==='go'){status('Created '+name+'. That was the end of the song. Set the levels and save it in Takes → Final mix.');return;}
    if(quiet)return;logStep({k:'bounce',n:song.bounceHistory.length});
    if(flow.next!=='go')return ()=>whatNext(t,name);
    const starting=song.regions.filter(x=>near(x.a,a)&&!x.bounced).sort((x,y)=>(y.part?1:0)-(x.part?1:0));
    // A take over two sections is followed by the next two.
    const many=spanUnit()==='section'?covered(t.start,a):0,far=many>1?reach(a,many):null,next=far?ensureSection(far.a,far.b,far.name):starting[0]||ensureSection(a,Math.min(trackLength,a+length));
    await setPlayRegion(next.a,next.b);renderSections();scheduleSave();
    const rolling=recordMode()==='cycle'&&flow.after==='go';
    return async()=>{await start(rolling);
    if(rolling){status('Created '+name+'. Next: '+next.name+' ('+clock(next.a)+'–'+clock(next.b)+').');return;}
    status('Created '+name+(drone?' with your drones, chords and beat':'')+'. Now looping '+next.name+' ('+clock(next.a)+'–'+clock(next.b)+'). Tap ● Rec when you are ready.');};
  }

  /* ---------- song making: play one long run, then cut it into a song ---------- */
  const FREE_LIMIT=600;   // ten minutes
  let free=null,plan=null;
  const freeDialog=document.createElement('dialog');freeDialog.className='approve-dialog free-dialog';document.body.append(freeDialog);
  const planDialog=document.createElement('dialog');planDialog.className='approve-dialog plan-dialog';document.body.append(planDialog);
  const freeClock=()=>free?ctx.currentTime-free.origin:0,freeBar=()=>60/free.bpm*free.meter;
  async function openFree(){
    if(free){await freeStop();return;}
    if(session?.record)throw Error('Stop recording first.');
    stop();stopAudition();const last=await store('get','sketch').catch(()=>null),gone=await store('get','sketch-deleted').catch(()=>null),set=await store('get','free-settings').catch(()=>null)||{};
    const bpm=+(+(set.tempo||set.bpm||api.songTempo?.()||96)).toFixed(2),taps=[];
    freeDialog.innerHTML='<h2 class="free-title" tabindex="-1" autofocus>Make a song</h2><p>Play one long run with your synth and drones, for up to ten minutes. When you stop, it comes back as one take to hear, keep, or delete and go again.</p>'+
      '<div class="free-tempo"><label>Tempo <input type="number" inputmode="decimal" min="40" max="240" step="any" value="'+bpm+'" data-f="bpm"></label><button type="button" data-f="tap">Tap the beat</button><label>Time signature <select data-f="meter">'+signatureOptions(parseSignature(set.signature)?set.signature:signatureOf(song))+'</select></label></div>'+
      '<label class="approve-extras"><input type="checkbox" data-f="click"'+(set.click===false?'':' checked')+'> Metronome while I play (never recorded)</label>'+
      '<div class="approve-actions"><button type="button" class="tape-yes" data-f="go">● Start after one bar</button>'+(last?.events?.length||last?.chunks?.length?'<button type="button" data-f="last">Open my last take</button>':'')+(gone?.events?'<button type="button" data-f="gone">↶ Bring back the one I deleted</button>':'')+'<button type="button" data-f="no">Cancel</button></div>'+
      '<div class="free-blank"><p>Or start with a <b>blank song</b> and build it up take by take.</p><label>Length <select data-f="bars">'+[4,8,16,24,32,48,64,96].map(n=>'<option value="'+n+'"'+(n===(set.bars||16)?' selected':'')+'>'+n+' bars</option>').join('')+'</select></label><button type="button" data-f="blank">▢ Blank song</button></div>';
    const f=k=>freeDialog.querySelector('[data-f='+k+']');
    f('tap').onclick=()=>{const t=performance.now();if(taps.length&&t-taps.at(-1)>2000)taps.length=0;taps.push(t);if(taps.length>6)taps.shift();if(taps.length>2)f('bpm').value=Math.round(clamp(60000*(taps.length-1)/(taps.at(-1)-taps[0]),40,240));};
    f('no').onclick=()=>freeDialog.close();if(f('gone'))f('gone').onclick=()=>{freeDialog.close();void fileRun(gone).then(()=>store('delete','sketch-deleted')).catch(()=>{});openPlan(gone);};if(f('last'))f('last').onclick=()=>{freeDialog.close();openPlan(last);};
    const chosen=()=>{const tempo=clamp(+(+String(f('bpm').value).replace(',','.')).toFixed(2)||96,40,240),sig=parseSignature(f('meter').value)||{meter:4,note:4};const o={tempo,signature:signatureOf(sig),...sig,bpm:tempo*(sig.note===8?2:1),click:f('click').checked,bars:+f('bars').value};void store('put','free-settings',{tempo,signature:o.signature,click:o.click,bars:o.bars}).catch(()=>{});return o;};
    f('blank').onclick=()=>{const o=chosen();freeDialog.close();blankStart(o).catch(e=>status(e.message));};
    f('go').onclick=()=>{const o=chosen();freeDialog.close();freeStart(o).catch(e=>status(e.message));};
    freeDialog.showModal();settleTaps(freeDialog);
  }
  // An empty song: bar lines and nothing else. Every tool works on it.
  async function blankStart({bpm,meter,note,bars}){
    const bar=60/bpm*meter,name='New song '+(folders.list.length+1);await whileBusy('Making a blank song…',async()=>{
      await openAudio();await newFolder(silentFile(bar*bars,name),{name,quiet:true});Object.assign(song,{bpm,meter,note,downbeat:0,made:true,snap:'bar',gridSource:'hand'});
      setRegion(0,Math.min(trackLength,bar*Math.min(4,bars)));api.setTempo?.(quarterTempo(song));overview=songShape();await flushSave();refreshInputs();renderSections();renderTakes();renderFolders();draw();});
    api.show?.('play');decisionChanged();status('Blank song: '+bars+' bars of '+signatureOf(song)+' at '+ +quarterTempo(song).toFixed(2)+' BPM. Tap ♩ Click for a metronome, then ● Rec.');
  }
  async function freeStart({bpm,meter,note=4,click}){
    const request=++startRequest;await openAudio();cycle=null;clearDecision();toPlay();api.setTempo?.(quarterTempo({bpm,note}));
    await Promise.race([Promise.resolve(api.startLiveCapture?.()),slp(250)]);if(request!==startRequest||session||free)return;
    const bar=60/bpm*meter,origin=ctx.currentTime+.12+bar;
    free={bpm,meter,note,click,origin,events:[],held:new Map(),patch:clone(api.getPatch()),running:api.running?.(),beat:0,nextBar:-1,late:api.syncLate?.()||0,chunks:[],from:0,busy:Promise.resolve(),saved:0};
    window.dispatchEvent(new CustomEvent('phase-grid',{detail:{time:origin,into:0,bar}}));window.dispatchEvent(new CustomEvent('phase-pass',{detail:{time:origin,bpm,meter,length:FREE_LIMIT}}));
    free.timer=setInterval(freeTick,90);freeTick();decisionChanged();status('Get ready. Recording starts after one bar. Tap ● Stop when you are done.');
  }
  function freeTick(){
    if(!free)return;const now=ctx.currentTime,bar=freeBar(),t=now-free.origin;
    // One count-in bar always clicks. After that it is up to the switch.
    while(free.origin+free.nextBar*bar<now+.35){if(free.click||free.nextBar<0)metronome(free.origin+free.nextBar*bar,free.bpm,free.meter,free.note);free.nextBar++;}
    const clockText=q('[data-clock]');clockText.textContent=t<0?'count '+Math.min(free.meter,Math.floor((t+bar)/(60/free.bpm))+1):'SONG '+clock(t);
    api.showCount?.(t<0?String(Math.min(free.meter,Math.floor((t+bar)/(60/free.bpm))+1)):'');
    // Drones, chords and beats are saved in pieces as you go, so a long run never fills the memory.
    const piece=Math.max(1,Math.round(6/bar))*bar;if(t>free.from+piece+.3)freePiece(piece);
    if(t-free.saved>5&&(free.events.length||free.chunks.length)){free.saved=t;free.wrote=true;const s=freeSketch(t);saverDo(()=>store('put','sketch',{...s,open:true,chunks:s.chunks.slice()}));}
    if(t>FREE_LIMIT)void freeStop('That is ten minutes, the longest run.');
  }
  function freePiece(len){
    const run=free,at=run.from;run.from+=len;if(!(len>.05)||!api.getExtrasCapture||!api.extrasSounding?.(run.origin+at))return;
    const got=api.getExtrasCapture(run.origin+at,len);run.busy=run.busy.then(()=>got).then(buf=>{if(buf&&audible(buf))run.chunks.push({at,len,blob:wav(buf)});}).catch(()=>{});
  }
  function freeEvent(e){
    if(e.hand!==false&&e.late!=null&&free.late)e={...e,late:e.late-free.late};
    const t=(e.time??ctx.currentTime)-free.origin-(e.hand===false?0:free.late);
    if(t<0&&t>-.15&&e.type==='on'||t>=0){if(t>=0&&!free.begun){free.begun=true;for(const h of free.held.values())free.events.push({...h,t:0});free.held.clear();}
      const ev={type:e.type,t:Math.max(0,t)};for(const k of ['id','midi','accent','ghost','soft','fade','fresh','late','patch'])if(e[k]!=null)ev[k]=clone(e[k]);free.events.push(ev);return;}
    if(e.type==='on')free.held.set(e.id,{type:'on',id:e.id,midi:e.midi,accent:e.accent,ghost:e.ghost,fresh:e.fresh,late:e.late});if(e.type==='off')free.held.delete(e.id);if(e.type==='mute')free.held.clear();if(e.type==='patch'&&e.patch)free.patch=clone(e.patch);
  }
  function freeSketch(t){const bar=60/free.bpm*free.meter,whole=Math.floor(t/bar),over=t-whole*bar,
    // Tapping Stop a moment after the bar line shouldn't leave an almost empty bar behind.
    bars=Math.max(1,over<bar*.4&&!free.events.some(e=>e.type==='on'&&e.t>=whole*bar-.02)?whole:whole+1);return {bpm:free.bpm,meter:free.meter,note:free.note,events:sorted(clone(free.events)),patch:free.patch,duration:bars*bar,bars,chunks:free.chunks,when:Date.now(),click:free.click,running:free.running};}
  async function freeStop(note='',keepIt=false){
    if(!free)return;const run=free,t=freeClock();clearInterval(run.timer);
    if(t>run.from+.05)freePiece(t-run.from);
    const sketch=freeSketch(Math.max(.2,t)),heardAny=api.wasSounding?.(run.origin);free=null;
    if(api.endSinglePass)api.endSinglePass();else liveEngine?.mute();
    for(const s of sourceNodes){try{s.stop();}catch{}}sourceNodes.clear();api.showCount?.('');q('[data-clock]').textContent='STOP';decisionChanged();
    if(!sketch.events.some(e=>e.type==='on')){await run.busy;if(!run.chunks.length){if(run.wrote)saverDo(()=>store('delete','sketch'));api.stopLiveCapture?.();status('Nothing was played in that run. Try again when you are ready.');return;}}
    await whileBusy('Saving your take…',async()=>{await run.busy;const each=await Promise.resolve(api.getStems?.(run.origin,sketch.duration,true)).catch(()=>null);if(each)sketch.stems=each;api.stopLiveCapture?.();sketch.chunks=run.chunks;await saverDo(()=>store('put','sketch',sketch));});
    // The drone and beat were part of the run. Silence them so you can hear the parts.
    if(heardAny&&t>1&&!sketch.stems&&!sketch.chunks.length){missedVoices();sketch.missed=true;}
    await fileRun(sketch).catch(()=>{});
    api.hush?.();openPlan(sketch);if(note)status(note);
    if(keepIt&&plan)await buildSong();
  }
  // Every finished run goes on the 💡 list right away, so nothing depends on which button you tap next.
  async function fileRun(sketch){
    const list=await store('get','ideas').catch(()=>null)||[],n=list.reduce((m,x)=>Math.max(m,+/^Free play (\d+)$/.exec(x.name)?.[1]||0),0)+1,{id,name}=sketch.filed||{id:UID(),name:'Free play '+n};sketch.filed={id,name};
    await store('put','idea:'+id,sketch);await store('put','ideas',[{id,name,when:Date.now(),length:sketch.duration,notes:sketch.events.filter(e=>e.type==='on').length,sound:!!sketch.chunks?.length,run:true},...list.filter(x=>x.id!==id)]);await store('put','sketch',sketch);
  }
  async function unfileRun(sketch){const id=sketch.filed?.id;if(!id)return;const list=await store('get','ideas').catch(()=>null)||[];await store('put','ideas',list.filter(x=>x.id!==id));await store('delete','idea:'+id);}
  const planBar=()=>60/plan.sketch.bpm*plan.sketch.meter,kept=()=>plan.parts.filter(p=>!p.drop);
  // A run comes back as one take. Cutting it into parts is there if you ask for it.
  function openPlan(sketch){
    const bar=60/sketch.bpm*sketch.meter;
    plan={sketch,parts:cutParts(sketch.events,bar,sketch.meter,sketch.bars,sketch.chunks),name:sketch.filed?.name||'Song '+(folders.list.length+1),sounds:new Map(),playing:null};
    if(!plan.parts.length){status('No notes were found in that run.');plan=null;return;}
    wholeRun();
    drawPlan();if(!planDialog.open)planDialog.showModal();settleTaps(planDialog);
  }
  // What is really in the take, by name.
  const inTake=()=>{const s=plan.sketch,have=Object.keys(PARTS).filter(k=>s.stems?.parts.some(p=>p.key===k)).map(k=>PARTS[k]),v=voicesIn(s);if(v.includes('arp')&&!have.includes('Arp 1'))have.push('Arp 1');if(v.includes('synth'))have.push('Synth');if(!s.stems&&s.chunks.length)have.unshift('Drones and arps, in one piece');
    return '<p class="in-take'+(s.missed?' missed':'')+'">'+(s.missed?'⚠ Your drones and arps did NOT get recorded. Only: ':'✓ Recorded: ')+safe(have.join(' · ')||'nothing')+'</p>';};
  const canStack=()=>!!plan?.whole&&keptRun();
  const readyText=()=>(plan?.sketch.filed?'It’s already saved under 💡 as '+plan.sketch.filed.name+'. ':'')+(canStack()?'Keep adds it to “'+folderName()+'”, playing along with everything already in there.':'Keep makes it a song of its own, in one piece. The next run you keep goes on top of it.')+' Delete erases it.';
  // The bar line after the last thing you were still holding, so a long last note isn't cut.
  function ringsTo(){const s=plan.sketch,bar=planBar(),held=new Set();let end=0;for(const e of s.events){if(e.type==='on')held.add(e.id);if(e.type==='off'&&held.delete(e.id))end=Math.max(end,e.t);if(e.type==='mute'){if(held.size)end=Math.max(end,e.t);held.clear();}}if(held.size)end=s.duration;return Math.ceil((Math.min(end,s.duration)-bar*.06)/bar);}
  function wholeRun(){const p=plan.parts,notes=p.reduce((n,x)=>n+(x.notes||0),0);plan.whole=true;plan.parts=[{from:Math.min(...p.map(x=>x.from)),to:Math.max(ringsTo(),...p.map(x=>x.to)),times:1,drop:false,name:'Free play',notes}];getReady(plan);}
  // Make the sound in the background, so ▶ and Keep don't have to wait.
  function getReady(mine){void (async()=>{for(const p of [...mine.parts]){if(plan!==mine||!mine.parts.includes(p))return;await partSound(p).catch(()=>{});if(plan===mine&&mine.whole){mine.ready=true;const typing=planDialog.contains(document.activeElement)&&document.activeElement.matches('input'),x=planDialog.querySelector('.tape-explain');if(typing&&x)x.textContent=readyText();else drawPlan();}await slp(30);}})();}
  // Throw the run away and start recording again with the same sounds, drones and tempo.
  const freeHow=s=>({bpm:s.bpm,meter:s.meter,note:s.note,click:s.click??true});
  const eraseRun=sketch=>saverDo(async()=>{await unfileRun(sketch);const last=await store('get','sketch').catch(()=>null);if(!last||last.when===sketch.when||last.filed?.id&&last.filed.id===sketch.filed?.id)await store('delete','sketch');});
  async function goAgain(sketch){await openAudio();if(sketch.running)await api.bringBack?.(sketch.running);await freeStart(freeHow(sketch));}
  async function againFresh(){const {sketch}=plan;closePlan();await eraseRun(sketch);await goAgain(sketch);}
  // Delete means delete: it leaves the list, the last-run slot and the phone. Only this message can still bring it back.
  async function binRun(){
    const {sketch}=plan,name=sketch.filed?.name||'that run';closePlan();await eraseRun(sketch);status('Deleted '+name+'.');
    api.nudge?.('Deleted '+(sketch.filed?'“'+name+'”':name)+'.',[['↶ Bring it back',()=>void fileRun(sketch).then(()=>openPlan(sketch)).catch(e=>status(e.message))],['● Go again',()=>void goAgain(sketch).catch(e=>status(e.message))]],15000);
  }
  // Undo while a run is still going: stop, and keep nothing.
  function freeDrop(){
    const run=free;if(!run)return;clearInterval(run.timer);free=null;startRequest++;if(api.endSinglePass)api.endSinglePass();else liveEngine?.mute();
    for(const s of sourceNodes){try{s.stop();}catch{}}sourceNodes.clear();api.showCount?.('');q('[data-clock]').textContent='STOP';api.stopLiveCapture?.();
    if(run.wrote)saverDo(()=>store('delete','sketch'));decisionChanged();status('Deleted. Nothing from that run was saved.');api.nudge?.('Deleted. Nothing from that run was saved.',[['● Go again',()=>void openAudio().then(()=>freeStart({bpm:run.bpm,meter:run.meter,note:run.note,click:run.click})).catch(e=>status(e.message))]],7000);
  }
  function closePlan(){planStop();planDialog.close();plan=null;}
  planDialog.addEventListener('cancel',e=>{e.preventDefault();closePlan();status('Your take is saved. Find it under 💡 Free play and ideas in Takes.');});
  function drawPlan(){
    const bars=kept().reduce((n,p)=>n+(p.to-p.from)*p.times,0),top=planDialog.scrollTop;
    if(plan.whole){
      const p=plan.parts[0],on=plan.playing!=null;
      planDialog.innerHTML='<h2 class="free-title" tabindex="-1" autofocus>Your take <small>'+(p.to-p.from)+' bars · '+clock((p.to-p.from)*planBar())+'</small></h2><label class="plan-name">Name <input maxlength="60" data-p="name" value="'+safe(plan.name)+'"></label>'+
        inTake()+'<div class="one-take"><button type="button" data-p="all">'+(on?'■ Stop':'▶ Hear it')+'</button><button type="button" class="tape-yes" data-p="'+(canStack()?'stack':'build')+'">★ Keep</button><button type="button" class="one-wavs" data-p="wavs">🎚 A WAV for every voice</button><button type="button" class="one-bin" data-p="bin">🗑 Delete</button><button type="button" class="one-bin" data-p="fresh">🗑 ● Delete, go again</button></div>'+
        '<p class="tape-explain">'+(plan.ready?safe(readyText()):'Getting your take ready… <b data-pct>'+(plan.pct||0)+'%</b>. You can already keep it or go again.')+'</p>'+
        '<div class="approve-actions">'+(canStack()?'<button type="button" data-p="build">★ Keep as a new song</button>':'')+'<button type="button" data-p="cut">✂ Cut into parts instead</button><button type="button" data-p="close">Decide later</button></div>';
      return;
    }
    planDialog.innerHTML='<h2>Your song <small>'+bars+' bars · '+clock(bars*planBar())+'</small></h2><label class="plan-name">Name <input maxlength="60" data-p="name" value="'+safe(plan.name)+'"></label>'+
      '<ol class="plan-list">'+plan.parts.map((p,i)=>'<li class="'+(p.drop?'dropped':'')+(plan.playing===i?' playing':'')+'" data-i="'+i+'"><button type="button" data-p="play" aria-label="Play part '+safe(p.name)+'">'+(plan.playing===i?'■':'▶')+'</button><b>'+safe(p.name)+'</b><span>'+(p.to-p.from)+' bar'+(p.to-p.from>1?'s':'')+' · '+p.notes+' ♪</span>'+
        '<span class="plan-times"><button type="button" data-p="less" aria-label="Play it fewer times"'+(p.times<2?' disabled':'')+'>−</button><output>×'+p.times+'</output><button type="button" data-p="more" aria-label="Play it more times"'+(p.times>15?' disabled':'')+'>＋</button></span>'+
        '<button type="button" data-p="drop">'+(p.drop?'Put back':'Drop')+'</button><button type="button" data-p="edit" aria-expanded="'+(plan.open===i)+'" aria-label="More for part '+safe(p.name)+'">⋯</button>'+
        (plan.open===i?'<div class="plan-more"><button type="button" data-p="up"'+(i?'':' disabled')+'>↑ Earlier</button><button type="button" data-p="down"'+(i<plan.parts.length-1?'':' disabled')+'>↓ Later</button><button type="button" data-p="split"'+(p.to-p.from>1?'':' disabled')+'>Split in half</button><button type="button" data-p="join"'+(plan.parts[i+1]?.from===p.to?'':' disabled')+'>Join with next</button><button type="button" data-p="copy">Copy</button></div>':'')+'</li>').join('')+'</ol>'+
      '<p class="tape-explain">Tap ▶ to hear a part. Nothing here changes your run, and it stays saved until you make another.</p>'+
      '<div class="approve-actions"><button type="button" class="tape-yes" data-p="build"'+(bars?'':' disabled')+'>Build the song</button><button type="button" data-p="all">'+(plan.playing==='all'?'■ Stop':'▶ Hear it all')+'</button><button type="button" data-p="one">Back to one take</button><button type="button" class="one-bin" data-p="bin">🗑 Delete</button><button type="button" data-p="close">Close</button></div>';
    planDialog.scrollTop=top;
  }
  planDialog.addEventListener('input',e=>{if(e.target.dataset.p==='name'&&plan)plan.name=e.target.value;});
  planDialog.addEventListener('click',e=>{
    const b=e.target.closest('button[data-p]');if(!b||!plan||b.disabled)return;const i=+b.closest('li')?.dataset.i,p=plan.parts[i],list=plan.parts,rename=()=>nameParts(plan.sketch.events,planBar(),plan.sketch.meter,plan.sketch.bars,list);
    const act={play:()=>plan.playing===i?planStop():void planPlay([p],i),all:()=>plan.playing==='all'?planStop():void planPlay(kept().flatMap(x=>Array(x.times).fill(x)),'all'),less:()=>p.times--,more:()=>p.times++,drop:()=>{p.drop=!p.drop;},edit:()=>{plan.open=plan.open===i?-1:i;},
      up:()=>{list.splice(i-1,0,...list.splice(i,1));plan.open=i-1;},down:()=>{list.splice(i+1,0,...list.splice(i,1));plan.open=i+1;},split:()=>{const mid=p.from+Math.ceil((p.to-p.from)/2);list.splice(i+1,0,{...p,from:mid});p.to=mid;rename();},join:()=>{p.to=list[i+1].to;list.splice(i+1,1);rename();},copy:()=>{list.splice(i+1,0,{...p,times:1});rename();},
      close:()=>{closePlan();status('Your take is saved. It’s in Takes, under 💡 Free play and ideas.');},fresh:()=>{againFresh().catch(x=>status(x.message));},bin:()=>{binRun().catch(x=>status(x.message));},cut:()=>{plan.whole=false;plan.parts=cutParts(plan.sketch.events,planBar(),plan.sketch.meter,plan.sketch.bars,plan.sketch.chunks);getReady(plan);},one:()=>wholeRun(),wavs:()=>void runWavs().catch(x=>status(x.message)),stack:()=>void stackRun().catch(x=>status(x.message)),build:()=>void buildSong().catch(x=>status(x.message))}[b.dataset.p];
    if(!act)return;if(!['play','all','close','fresh','bin','build','stack','edit'].includes(b.dataset.p))planStop();act();if(plan&&!['build','stack','wavs'].includes(b.dataset.p))drawPlan();
  });
  // One part as a take, starting at zero, with the sound that was set when it was played.
  function partTake(p){
    const bar=planBar(),a=p.from*bar,b=p.to*bar,s=plan.sketch,cuts=[...new Set(plan.parts.flatMap(x=>[x.from,x.to]))].map(n=>n*bar),run={patch:s.patch,duration:s.duration,events:tidyRun(s.events,cuts)};
    const events=sliceEvents(run,a,b,'').map(e=>({...e,t:clamp(e.t-a,0,b-a)})),patch=events[0]?.type==='patch'?events.shift().patch:s.patch;
    return {id:UID(),name:p.name,patch:clone(patch),events:sorted(events),duration:b-a,start:0,...(events.some(e=>e.type==='on')?{}:{droneOnly:true})};
  }
  // The rendered bass and the drone under one part. Kept, so repeats cost nothing.
  function partSound(p){
    const key=p.from+'-'+p.to+'|'+plan.parts.map(x=>x.from).join();if(!plan.sounds.has(key))plan.sounds.set(key,(async()=>{
      const take=partTake(p),mine=plan,bass=await render(take,mine.whole?x=>{mine.pct=Math.round(x*100);const s=planDialog.querySelector('[data-pct]');if(s)s.textContent=mine.pct+'%';}:undefined),a=p.from*planBar(),len=take.duration,hits=mine.sketch.chunks.filter(c=>c.at<a+len&&c.at+c.len>a);let drone=null;
      if(hits.length){const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,oc=new Offline(2,Math.ceil(len*ctx.sampleRate),ctx.sampleRate);
        for(const c of hits){const buf=await decodeBlob(c.blob),s=oc.createBufferSource(),skip=Math.max(0,a-c.at);s.buffer=buf;s.connect(oc.destination);s.start(Math.max(0,c.at-a),skip);}
        drone=await oc.startRendering();if(!audible(drone))drone=null;}
      return {take,bass,drone};})());
    return plan.sounds.get(key);
  }
  function planStop(){if(!plan||plan.playing==null)return;plan.playing=null;plan.run=(plan.run||0)+1;clearTimeout(plan.timer);for(const n of plan.nodes||[]){try{n.stop();}catch{}}plan.nodes=[];}
  async function planPlay(list,mark){
    planStop();if(!list.length)return;const mine=plan;mine.playing=mark;const run=mine.run=(mine.run||0)+1;mine.nodes=[];
    try{await openAudio();let at=null;
      for(const p of list){const s=await partSound(p);if(plan!==mine||mine.run!==run)return;at=Math.max(at??0,ctx.currentTime+.08);
        if(s.bass)mine.nodes.push(source(s.bass,at,0,s.bass.duration,1,false,false));if(s.drone)mine.nodes.push(source(s.drone,at,0,s.drone.duration,1,false,'drone'));at+=s.take.duration;}
      mine.timer=setTimeout(()=>{if(plan===mine&&mine.run===run){planStop();drawPlan();}},Math.max(0,(at-ctx.currentTime)*1000)+150);
    }catch(error){if(plan===mine){planStop();drawPlan();}status(error.message);}
  }
  // Every voice of this run, before you decide anything.
  async function runWavs(){const mine=plan,s=mine.sketch,x=await whileBusy('Finding every part…',()=>partSound(mine.parts[0]));if(plan!==mine)return;const p=mine.parts[0],bar=planBar(),run={...s,events:x.take.events,patch:x.take.patch,duration:x.take.duration,stems:cutStems(s.stems,p.from*bar,x.take.duration)};await openParts(await ideaParts(run,(mine.name||'').trim()||'Free play',x.bass,x.drone));}
  // The next run goes on top of the one that is open, so voices recorded one at a time end up in one song. It gets longer if it has to.
  async function stackRun(){
    planStop();const mine=plan,{sketch}=mine,p=mine.parts[0],had=song.bounceHistory?.length||0,owner=song;if(session||free)throw Error('Stop first, then try again.');
    await whileBusy('Adding it to '+folderName()+'…',async()=>{
      await ready();const s=await partSound(p),length=s.take.duration,origin=originalKey(song),n=song.takes.length+1;
      if(length>trackLength+.01){const blob=silentFile(length,folderName()),buf=await decodeBlob(blob);await queueWrite(()=>store('put','source:'+origin,blob));backingBlob=blob;inputBuffer=buf;trackLength=buf.duration;song.duration=trackLength;zoomStart=0;zoomEnd=trackLength;}
      const t={...clone(s.take),id:UID(),name:'Free play · run '+n,start:0,sourceKey:origin,...(sketch.filed?{idea:sketch.filed.id}:{})},writes=[['audio:'+t.id,wav(s.bass,0,audibleFrames(s.bass,length))]];
      if(s.drone){t.extras=true;writes.push(['extras:'+t.id,wav(s.drone)]);const m=cutStems(sketch.stems,p.from*planBar(),length);if(m){t.stems=t.id;writes.push(['stems:'+t.id,m]);}}
      await queueWrite(()=>store('batch',writes));song.takes.push(t);
      try{await bounce(t,true,{quiet:true});}catch(e){song.takes=song.takes.filter(x=>x!==t);throw e;}
      focused=t.id;song.lastSaved=t.id;song.keptAt=Date.now();setRegion(0,trackLength);await flushSave();refreshInputs();renderSections();renderTakes();renderFolders();draw();
    });
    planDialog.close();if(plan===mine)plan=null;toPlay();decisionChanged();const now=song.bounceHistory.length;
    status('Added to “'+folderName()+'”. It all plays together.');
    api.nudge?.('Added to “'+folderName()+'”. It all plays together.',[['▶ Hear it',()=>void quickPlay()],['🎚 WAVs',()=>void openParts().catch(e=>status(e.message))],['↶ Undo',()=>void (async()=>{if(song!==owner||song.bounceHistory?.length!==now){status('The song has changed since then. Use ↶ Undo bounce in Takes.');return;}while(song.bounceHistory.length>had)await undoBounce();status('Taken back out. The run is still under 💡.');})().catch(e=>status(e.message))]],20000);
  }
  async function buildSong(){
    planStop();const mine=plan,{sketch}=mine,bar=planBar(),name=(mine.name||'').trim()||'My song',list=kept().flatMap(p=>Array.from({length:p.times},(_,n)=>({p,n})));if(!list.length)return;
    const total=list.reduce((n,x)=>n+(x.p.to-x.p.from)*bar,0);if(total>FREE_LIMIT*2)throw Error('That is over twenty minutes. Use fewer repeats.');
    await whileBusy('Building '+name+'…',async()=>{
      await openAudio();const sounds=[];for(const {p} of list){busyText('Building '+name+'… part '+(sounds.length+1)+' of '+list.length);sounds.push(await partSound(p));}
      await newFolder(silentFile(total,name),{name,quiet:true});
      song.bpm=sketch.bpm;song.meter=sketch.meter;song.note=sketch.note===8?8:4;song.gridSource='hand';song.downbeat=0;song.made=true;song.snap='bar';
      const rate=inputBuffer.sampleRate,len=inputBuffer.length,mixed=ctx.createBuffer(2,len,rate),origin=song.sourceKey,writes=[],wavs=new Map();let at=0;
      for(let k=0;k<list.length;k++){const {p,n}=list[k],s=sounds[k],length=s.take.duration,label=p.name+(p.times>1?' ('+(n+1)+')':''),r=ensureSection(at,at+length,label);r.part=true;
        {const t={...clone(s.take),id:UID(),name:label+' · first run',start:at,sourceKey:origin,...(sketch.filed?{idea:sketch.filed.id}:{})};song.takes.push(t);r.pick=t.id;r.bounced=true;r.layers=[{id:t.id,extras:false,...(s.drone?{drone:{at,len:length,...(sketch.stems?{stems:t.id}:{})}}:{})}];
          if(!wavs.has(s))wavs.set(s,{bass:wav(s.bass,0,audibleFrames(s.bass,t.duration)),drone:s.drone?wav(s.drone):null});const w=wavs.get(s);writes.push(['audio:'+t.id,w.bass]);if(w.drone){t.extras=true;writes.push(['extras:'+t.id,w.drone]);const m=cutStems(sketch.stems,p.from*bar,length);if(m){t.stems=t.id;writes.push(['stems:'+t.id,m]);}}
          renders.set(t.id,Promise.resolve(s.bass));const part=await takePart(t,false);for(let c=0;c<2;c++)addPart(mixed.getChannelData(c),c,part,1);renders.delete(t.id);}
        at+=length;await slp(0);}
      for(let c=0;c<2;c++){const d=mixed.getChannelData(c);for(let i=0;i<len;i++)if(d[i])d[i]=softClip(d[i]);await slp(0);}
      const key=UID(),blob=await wavSliced(mixed,()=>slp(0));await queueWrite(()=>store('batch',[...writes,['bass:'+key,blob]]));
      focused=song.takes.at(-1).id;song.lastSaved=focused;song.keptAt=Date.now();song.origKey=origin;song.lineage=[origin];song.baseName=name;song.sourceKey=key;song.name=name;bassBuffer=mixed;overview=songShape();await loadDrones();
      const first=orderedSections()[0];setRegion(first.a,first.b);api.setTempo?.(quarterTempo(song));await flushSave();refreshInputs();renderSections();renderTakes();renderFolders();draw();
    });
    planDialog.close();plan=null;toPlay();decisionChanged();
    status('"'+name+'" is ready. Tap Hear all to play it. ● Rec '+(song.regions.length>1?'redoes a part':'starts a new free play')+'.');
  }
  /* ---------- practice speed: the loop, slower, at the same pitch ---------- */
  let practice=null,practiceReady=null;
  const practiceSpeed=()=>[.5,.6,.7,.8,.9].includes(song.practice)?song.practice:1;
  function setPractice(v){if(session?.record||free)throw Error('Stop recording first.');const on=!!practice;if(on||session)stop();song.practice=v<1?v:undefined;scheduleSave();decisionChanged();status(practiceSpeed()<1?'▶ plays the loop at '+Math.round(practiceSpeed()*100)+'%. ● Rec still records at full speed.':'▶ is back at full speed.');}
  function stopPractice(){if(!practice)return;clearInterval(practice.timer);for(const n of practice.nodes){try{n.stop();}catch{}}practice=null;q('[data-clock]').textContent='STOP';}
  // The loop as separate tracks, so the Song, Bass and Drone sliders still work.
  function loopTracks(){
    const rate=inputBuffer.sampleRate,n=Math.max(1,Math.round((song.b-song.a)*rate)),fill=()=>[new Float32Array(n),new Float32Array(n)],out={song:fill()};
    const lay=(to,buf,at,until)=>{const step=buf.sampleRate/rate,from=Math.max(0,Math.round((at-song.a)*rate)),end=Math.min(n,Math.round((until-song.a)*rate));for(let c=0;c<2;c++){const x=buf.getChannelData(Math.min(c,buf.numberOfChannels-1)),y=to[c];for(let i=from;i<end;i++){const j=Math.round((i/rate+song.a-at)*rate*step);if(j>=0&&j<x.length)y[i]+=x[j];}}};
    lay(out.song,inputBuffer,0,trackLength);if(bassBuffer)lay(out.bass=fill(),bassBuffer,0,bassBuffer.duration);
    for(const c of droneClips()){const buf=droneBuffers.get(c.id);if(buf&&c.at<song.b&&c.at+clipLength(c,buf)>song.a)lay(out.drone||=fill(),buf,c.at,c.at+clipLength(c,buf));}
    return {rate,out};
  }
  async function startPractice(){
    letGoToPlay();const speed=practiceSpeed(),request=++startRequest;await ready();if(request!==startRequest)return;stopAudition();if(!inputBuffer)throw Error('Load a song first.');
    if(song.b-song.a>121)throw Error('Practice speed works on loops up to two minutes. Bring B and C closer together.');
    const key=[song.sourceKey,song.a,song.b,speed,droneClips().length].join('|');
    if(practiceReady?.key!==key){const make=async()=>{const {rate,out}=loopTracks(),names=Object.keys(out),done=await stretch(names.map(k=>out[k]),speed,rate,()=>slp(0)),bufs={};names.forEach((k,i)=>{const b=ctx.createBuffer(2,done[i][0].length,rate);for(let c=0;c<2;c++)b.copyToChannel(done[i][c],c);bufs[k]=b;});return {key,bufs,len:done[0][0].length/rate};};
      const made=song.b-song.a>12?await whileBusy('Slowing the loop to '+Math.round(speed*100)+'%…',make):await make();if(request!==startRequest)return;practiceReady=made;}
    const {bufs,len}=practiceReady,at=ctx.currentTime+.09,real=(song.b-song.a)/len,nodes=[source(bufs.song,at,0,len,1,true,'song')];
    if(bufs.bass)nodes.push(source(bufs.bass,at,0,len,1,true,false));if(bufs.drone)nodes.push(source(bufs.drone,at,0,len,1,true,'drone'));
    practice={speed:real,origin:at,len,nodes,passes:0,timer:0};const bar=60/song.bpm*song.meter/real;
    const cue=()=>{const t=at+practice.passes*len;window.dispatchEvent(new CustomEvent('phase-grid',{detail:{time:t,at:song.a,loop:len,rec:false,into:(song.a-song.downbeat)/real,bar}}));window.dispatchEvent(new CustomEvent('phase-pass',{detail:{time:t,bpm:song.bpm*real,meter:song.meter,length:len}}));practice.passes++;};cue();
    practice.timer=setInterval(()=>{if(!practice)return;if(ctx.currentTime>at+practice.passes*len-.15)cue();const head=headNow();followKey(head);q('[data-clock]').textContent='PRACTICE '+Math.round(speed*100)+'% '+fmt(head)+' s';draw();},40);
    decisionChanged();status('Practice at '+Math.round(speed*100)+'%, same pitch. Tap ■ to stop.');
  }
  /* ---------- what the ear needs ---------- */
  function earSong(){return inputBuffer||bassBuffer?{key:[song.sourceKey,song.a,song.b].join('|'),buffers:[song.made?null:inputBuffer,bassBuffer],a:song.a,b:song.b}:null;}
  function heardNotes(){const n=new Map();for(const e of heard.events)if(e.type==='on')n.set(e.midi,(n.get(e.midi)||0)+1);return [...n].sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]);}
  function playedNotes(){const c=new Array(12).fill(0);let any=false;for(const e of heard.events)if(e.type==='on'){c[((e.midi%12)+12)%12]++;any=true;}const top=Math.max(...c);return any?c.map(v=>v/top):null;}
  /* ---------- why does this work? ---------- */
  const whyCache=new Map();
  function whyFacts(t){
    if(whyCache.has(t.id))return whyCache.get(t.id);const k=api.getKey(),bar=60/song.bpm*song.meter,lead=(((t.start-song.downbeat)%bar)+bar)%bar;
    let chroma=null;try{if(!song.made&&inputBuffer)chroma=listen([inputBuffer],t.start,Math.min(trackLength,t.start+t.duration),12)?.chroma||null;}catch{/* go without */}
    const notes=noteSpans(t).map(n=>({midi:n.on.midi,t:n.on.t,len:n.end-n.on.t,ghost:n.on.ghost,accent:n.on.accent})),facts=why(notes,{duration:t.duration,beat:60/song.bpm,meter:song.meter,key:k.root,scale:api.scaleSteps?.()||[0,2,3,5,7,8,10],chroma,offset:lead<.03||bar-lead<.03?0:lead}).slice(0,2);if(whyCache.size>30)whyCache.clear();whyCache.set(t.id,facts);return facts;
  }
  const whyText=t=>{const f=whyFacts(t);return f.length?f.map(x=>'<p><b>'+safe(x.title)+'</b> '+safe(x.text)+'</p>').join('')+'<p><i>Try next:</i> '+safe(f[0].next)+'</p>':'<p>This take has no synth notes to look at. It’s a drone or arp by itself.</p>';};
  function whyBox(t){try{return whyFacts(t).length?'<details class="why"><summary>💡 Why does this work?</summary>'+whyText(t)+'</details>':'';}catch{return '';}}
  function showWhy(t){askDialog.innerHTML='<div class="dialog-title"><h2>Why does this work?</h2></div><p>'+safe(t.name)+'</p><div class="why">'+whyText(t)+'</div><div class="approve-actions"><button type="button" class="tape-yes" data-w="ok">Got it</button></div>';askDialog.oncancel=null;askDialog.querySelector('[data-w=ok]').onclick=()=>askDialog.close();askDialog.showModal();}
  /* ---------- idea catcher: the last 30 seconds you played, even when nothing was recording ---------- */
  const IDEA=30,heard={events:[],held:new Map(),patch:null,caught:-1};
  function settle(e,held){if(e.type==='on')held.set(e.id,e);else if(e.type==='off')held.delete(e.id);else if(e.type==='mute')held.clear();else if(e.type==='slide'&&held.has(e.id))held.set(e.id,{...held.get(e.id),midi:e.midi});}
  function hear(e){
    const log=heard.events,last=log.at(-1);heard.patch||=clone(e.patch||api.getPatch());
    if(e.type==='patch'&&last?.type==='patch'&&e.time-last.time<.05){last.patch=e.patch;return;}log.push(e);
    while(log.length&&(log[0].time<e.time-90||log.length>6000)){const old=log.shift();if(old.type==='patch')heard.patch=old.patch;settle(old,heard.held);}
  }
  const ideasDialog=document.createElement('dialog');ideasDialog.className='approve-dialog ideas-dialog';document.body.append(ideasDialog);
  const ideas={list:[],open:'',playing:'',run:0,nodes:[],timer:0};
  async function catchIdea(){
    if(!api.ctx?.()){await openIdeas();return;}await openAudio();
    const now=ctx.currentTime,log=heard.events.slice().sort((a,b)=>a.time-b.time),played=log.filter(e=>e.type!=='patch'&&e.type!=='mute'),down=new Map(heard.held);for(const e of log)settle(e,down);
    const quiet=api.soundedAt?.()??-1,lastNote=down.size?now:played.at(-1)?.time??-1,active=Math.max(lastNote,quiet);
    if(active<=heard.caught+.5){await openIdeas();status('Nothing new to catch. Play something, then tap 💡.');return;}
    const end=Math.min(now,active+1.5),earliest=Math.max(0,heard.caught,end-IDEA),before=new Map(heard.held);for(const e of log)if(e.time<earliest)settle(e,before);
    const first=before.size?earliest:log.find(e=>e.type==='on'&&e.time>=earliest)?.time??Infinity,bar=60/(song.bpm*(practice?.speed||1))*song.meter;
    // Drones and arps with their own voice are kept as sound.
    const wide=earliest-bar>0?earliest-bar:0;let sound=quiet>earliest?await api.getIdeaSound?.(wide,end-wide).catch(()=>null):null;if(sound&&!audible(sound))sound=null;
    if(!Number.isFinite(first)&&!sound){status('Nothing to catch yet. Play something, then tap 💡.');return;}
    const heardFrom=()=>{const a=sound.getChannelData(0),b=sound.getChannelData(1);for(let i=0;i<a.length;i+=64)if(Math.abs(a[i])>.002||Math.abs(b[i])>.002)return wide+i/sound.sampleRate;return end;};
    const start=Math.max(earliest,Math.min(first,sound?heardFrom():Infinity)),line=api.barLineBefore?.(start),origin=line!=null&&line>=wide&&line<=start+.07?line:Math.max(0,start-.01);
    // Rebuild what was sounding at the first moment, then everything after it.
    const held=new Map(heard.held);let patch=heard.patch||api.getPatch();const events=[];
    for(const e of log){if(e.time<origin-.002){if(e.type==='patch')patch=e.patch;settle(e,held);continue;}if(e.time>end)break;const x={type:e.type,t:Math.max(0,e.time-origin)};for(const k of ['id','midi','accent','ghost','soft','fade','fresh','late','patch'])if(e[k]!=null)x[k]=clone(e[k]);events.push(x);}
    for(const h of held.values())events.unshift({type:'on',id:h.id,midi:h.midi,accent:h.accent,ghost:h.ghost,fresh:h.fresh,late:h.late,t:0});
    const bars=Math.max(1,Math.ceil((end-origin)/bar-.1)),chunks=[];
    if(sound){const from=Math.max(0,Math.round((origin-wide)*sound.sampleRate)),n=sound.length-from;if(n>0)chunks.push({at:0,len:n/sound.sampleRate,blob:wav(sound,from,n)});}
    const list=await store('get','ideas').catch(()=>null)||[],id=UID(),n=list.reduce((m,x)=>Math.max(m,+/^Idea (\d+)$/.exec(x.name)?.[1]||0),0)+1,name='Idea '+n,length=end-origin;
    const sketch={bpm:song.bpm*(practice?.speed||1),meter:song.meter,note:song.note,events:sorted(events),patch:clone(patch),duration:bars*bar,bars,chunks,when:Date.now()};
    if(chunks.length){const each=await Promise.resolve(api.getIdeaStems?.(origin,length)).catch(()=>null);if(each)sketch.stems=each;}
    await store('put','idea:'+id,sketch);await store('put','ideas',[{id,name,when:Date.now(),length,notes:events.filter(e=>e.type==='on').length,sound:!!chunks.length},...list]);heard.caught=active;
    api.nudge?.('Caught the last '+Math.round(length)+' seconds as '+name+'.',[['▶ Hear it',()=>{void openIdeas().then(()=>playIdea(id)).catch(e=>status(e.message));}]]);
  }
  async function ideaSound(id){
    const s=await store('get','idea:'+id);if(!s)throw Error('That idea could not be read on this device.');await openAudio();
    const take={id:'idea:'+id,name:'Idea',patch:s.patch,events:s.events,duration:s.duration,start:0};return {s,take,bass:s.events.some(e=>e.type==='on')?await render(take):null,drone:s.chunks[0]?await decodeBlob(s.chunks[0].blob):null};
  }
  function stopIdea(){ideas.run++;ideas.playing='';clearTimeout(ideas.timer);for(const n of ideas.nodes){try{n.stop();}catch{}}ideas.nodes=[];}
  async function playIdea(id){
    const was=ideas.playing===id;stopIdea();if(was){drawIdeas();return;}const run=ideas.run;ideas.playing=id;drawIdeas();
    try{const {s,bass,drone}=await ideaSound(id);if(ideas.run!==run)return;stop();stopAudition();ideas.playing=id;const at=ctx.currentTime+.06;
      if(bass)ideas.nodes.push(source(bass,at,0,bass.duration,1,false,false));if(drone)ideas.nodes.push(source(drone,at,0,drone.duration,1,false,'drone'));
      const mine=ideas.run;ideas.timer=setTimeout(()=>{if(ideas.run===mine){stopIdea();drawIdeas();}},(s.duration+.4)*1000);
    }catch(error){stopIdea();drawIdeas();throw error;}
  }
  async function openIdeas(){ideas.list=await store('get','ideas').catch(()=>null)||[];drawIdeas();if(!ideasDialog.open)ideasDialog.showModal();settleTaps(ideasDialog);}
  function closeIdeas(){stopIdea();ideasDialog.close();}
  ideasDialog.addEventListener('close',()=>{stopIdea();ideas.open='';});
  function drawIdeas(){
    const day=w=>new Date(w).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}),top=ideasDialog.scrollTop;
    ideasDialog.innerHTML='<h2>Free play and ideas</h2><p>Every free play take lands here by itself. So does the last 30 seconds you played, whenever you tap 💡 on Play.</p>'+
      (ideas.list.length?'<ol class="idea-list">'+ideas.list.map(x=>'<li data-id="'+safe(x.id)+'"><button type="button" data-i="play" aria-label="Play '+safe(x.name)+'">'+(ideas.playing===x.id?'■':'▶')+'</button><div><b>'+safe(x.name)+'</b><small>'+Math.round(x.length)+' s · '+(x.notes?x.notes+' ♪':'')+(x.notes&&x.sound?' + ':'')+(x.sound?'drones/arp':'')+' · '+safe(day(x.when))+'</small></div><button type="button" data-i="more" aria-expanded="'+(ideas.open===x.id)+'" aria-label="More for '+safe(x.name)+'">⋯</button>'+
        (ideas.open===x.id?'<div class="idea-more"><button type="button" data-i="here">Put it in this song</button><button type="button" data-i="song">Make a song from it</button><button type="button" data-i="parts">🎚 A WAV for every voice</button><button type="button" data-i="wav">All in one WAV</button><button type="button" data-i="rename">Rename</button><button type="button" data-i="delete" class="tape-danger">Delete</button></div>':'')+'</li>').join('')+'</ol>':'<p>Nothing here yet.</p>')+
      '<div class="approve-actions"><button type="button" data-i="close">Close</button></div>';ideasDialog.scrollTop=top;
  }
  const saveIdeas=()=>store('put','ideas',ideas.list);
  ideasDialog.addEventListener('click',e=>{
    const b=e.target.closest('button[data-i]');if(!b)return;const id=b.closest('li')?.dataset.id,x=ideas.list.find(v=>v.id===id);
    const act={close:closeIdeas,play:()=>playIdea(id),more:()=>{ideas.open=ideas.open===id?'':id;drawIdeas();},
      rename:async()=>{const n=prompt('New name',x.name)?.trim().slice(0,60);if(!n)return;x.name=n;await saveIdeas();drawIdeas();},
      delete:async()=>{if(!confirm('Delete "'+x.name+'"? This cannot be undone.'))return;stopIdea();ideas.list=ideas.list.filter(v=>v!==x);await saveIdeas();await store('delete','idea:'+id);drawIdeas();},
      song:async()=>{const s=await store('get','idea:'+id);if(!s)throw Error('That idea could not be read on this device.');if(session)stop();closeIdeas();await openAudio();s.filed={id:x.id,name:x.name};openPlan(s);if(plan){plan.name=x.name;drawPlan();}},
      wav:async()=>{const {s,bass,drone}=await whileBusy('Making a WAV…',()=>ideaSound(id)),rate=ctx.sampleRate,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,oc=new Offline(2,Math.ceil((s.duration+1.5)*rate),rate);for(const buf of [bass,drone])if(buf){const n=oc.createBufferSource();n.buffer=buf;n.connect(oc.destination);n.start();}download(wav(await oc.startRendering()),x.name+'.wav');},
      parts:async()=>{const {s,bass,drone}=await whileBusy('Finding every part…',()=>ideaSound(id));await openParts(await ideaParts(s,x.name,bass,drone));},
      here:()=>ideaHere(id,x)}[b.dataset.i];
    Promise.resolve(act?.()).catch(error=>status(error.message));
  });
  // As a take, starting at B. Notes follow this song's tempo; recorded sound can't.
  async function ideaHere(id,x){
    if(session?.record)throw Error('Stop recording first.');
    const {s,drone}=await ideaSound(id),stretch=drone?1:(60/song.bpm*(song.note===8?2:1))/(60/s.bpm*(s.note===8?2:1)),duration=Math.min(s.duration*stretch,trackLength-song.a);if(duration<.2)throw Error('There is no room after B. Move B earlier first.');
    const t={id:UID(),name:x.name,patch:clone(s.patch),events:sorted(s.events.map(e=>({...clone(e),t:e.t*stretch})).filter(e=>e.t<duration)),duration,start:song.a,sourceKey:song.sourceKey};
    if(!t.events.some(e=>e.type==='on')){t.droneOnly=true;t.events=[];}
    if(drone)extrasPassAudio.set(t.id,Promise.resolve(wav(drone,0,Math.min(drone.length,Math.round(duration*drone.sampleRate)))));
    if(drone&&s.stems){t.stems=t.id;stemAudio.set(t.id,Promise.resolve(cutStems(s.stems,0,duration)));}
    closeIdeas();addRecent(t);await keep(t);status(x.name+' is a take at '+clock(song.a)+' now.'+(drone&&Math.abs(s.bpm-song.bpm)>.5?' Its drones were played at '+Math.round(s.bpm)+' BPM, so they may drift from this song.':'')+(duration<s.duration*stretch-.05?' It was cut at the end of the song.':''));
  }

  /* ---------- after a take is accepted: where next? ---------- */
  async function whatNext(t,name){
    const end=t.start+t.duration,bar=60/song.bpm*song.meter,atEnd=end>=trackLength-.05;
    const many=spanUnit()==='section'?covered(t.start,end):0;
    const range=a=>{
      if(many>1){const far=reach(a,many);if(far)return far;}
      // A part that starts here sets the length. Otherwise the next take is as long as the last one.
      const part=orderedSections().filter(r=>near(r.a,a)).sort((x,y)=>(y.part?1:0)-(x.part?1:0)||(x.bounced?1:0)-(y.bounced?1:0))[0];
      return part?{a:part.a,b:part.b,name:part.name}:{a,b:Math.min(trackLength,a+t.duration),name:sectionLabel(a,Math.min(trackLength,a+t.duration))};
    };
    const firstBar=Math.max(0,Math.ceil((0-song.downbeat)/bar-1e-6)),bars=Math.max(1,Math.floor((trackLength-song.downbeat)/bar-firstBar+.01));
    const barStart=n=>clamp(song.downbeat+(firstBar+n-1)*bar,0,Math.max(0,trackLength-.1));
    const parts=orderedSections();let after=atEnd?null:range(end);const option=(v,text)=>'<option value="'+v+'">'+safe(text)+'</option>';
    const nearBar=clamp(Math.round((end-song.downbeat)/bar)-firstBar+1,1,bars);
    const already=r=>song.regions.some(x=>x.bounced&&x.a<r.b-.05&&x.b>r.a+.05);
    if(after){
      const answer=await new Promise(resolve=>{
        const opens={'0':'right at B','0.5':'half a beat before B','1':'one beat before B','2':'two beats before B',bar:'one bar before B',free:''}[flow.early]??'one beat before B';
        const about=()=>safe(name)+' is in the song. Next: <b>'+safe(after.name)+'</b>, '+clock(after.a)+'–'+clock(after.b)+'.'+(already(after)?' <b>That part already has bass. When you accept a new take, you can replace it or add to it.</b>':''),unit=spanUnit(),size=()=>Math.max(1,covered(after.a,after.b)),most=reach(after.a,999)?.max||1;
        askDialog.innerHTML='<div class="dialog-title"><h2>Proceed to next section?</h2></div>'+
          '<p data-p="about">'+about()+'</p>'+(most>1?'<div class="tp-line next-size"><button type="button" data-size="-1" aria-label="One fewer '+unit+'">−</button><b data-p="size"></b><button type="button" data-size="1" aria-label="One more '+unit+'">+</button></div>':'')+
          '<p>Yes plays the song from the beginning with your new take in it, then records. '+(opens?'The pads stay locked and open '+opens+'.':'The pads stay open.')+'</p>'+whyBox(t)+
          '<div class="approve-actions"><button type="button" data-p="yes" class="tape-yes">Yes</button><button type="button" data-p="no">No</button><button type="button" data-p="else">Somewhere else…</button></div>';
        const showSize=()=>{const n=size(),q=k=>askDialog.querySelector(k);if(!q('[data-p=size]'))return;q('[data-p=size]').textContent=n+' '+unit+(n===1?'':'s');q('[data-p=about]').innerHTML=about();q('[data-size="-1"]').disabled=n<=1;q('[data-size="1"]').disabled=n>=most;};showSize();
        for(const b of askDialog.querySelectorAll('[data-size]'))b.onclick=()=>{const far=reach(after.a,clamp(size()+ +b.dataset.size,1,most));if(far)after=far;showSize();};
        for(const b of askDialog.querySelectorAll('button[data-p]'))b.onclick=()=>{askDialog.close();resolve(b.dataset.p);};
        askDialog.oncancel=e=>{e.preventDefault();askDialog.close();resolve('no');};
        askDialog.showModal();settleTaps(askDialog);
      });
      if(answer==='no'){decisionChanged();status(name+' is in the song. ▶ Hear all plays it all.');return;}
      if(answer==='yes'){
        ensureSection(after.a,after.b,after.name);await setPlayRegion(after.a,after.b);
        // The full run happens once. Retakes come in from the last part.
        if(!/^bar/.test(rollMode()))setRollFrom('prev');
        renderSections();scheduleSave();runOnce={from:0};await start(true);return;
      }
    }
    return new Promise(resolve=>{
      askDialog.innerHTML='<div class="dialog-title"><h2>'+safe(name)+' is in the song. What next?</h2></div>'+
        (atEnd?'<p>That was the end of the song. Open Final mix to set the levels and save it, or go back to any part.</p><p><button type="button" data-n="mix" class="tape-yes">Final mix &amp; save</button></p>':'')+whyBox(t)+
        '<label class="approve-pick">Record from (B) <select data-n="to">'+
          (after?option('after','Right after this take: '+after.name+' ('+clock(after.a)+')'):'')+option('start','The very beginning (0:00)')+option('bar','A bar I choose')+
          (parts.length>1?'<optgroup label="Parts of the song">'+parts.map((r,i)=>option(i,(r.bounced?'✓ ':'')+r.name+' ('+clock(r.a)+')')).join('')+'</optgroup>':'')+'</select></label>'+
        '<label class="approve-pick" data-n="barbox">Bar number (1–'+bars+') <input data-n="bar" type="number" inputmode="numeric" min="1" max="'+bars+'" step="1" value="'+nearBar+'"></label>'+
        '<label class="approve-pick">Start playing from (A) <select data-n="from">'+[['prev','The last part, to hear it lead in'],['bar1','1 bar before'],['bar2','2 bars before'],['bar4','4 bars before'],['song','The start of the song'],['a','No lead-up']].map(x=>option(...x)).join('')+'</select></label>'+
        '<p data-n="note"></p>'+
        '<div class="approve-actions"><button type="button" data-n="rec" class="tape-yes">● Record it</button><button type="button" data-n="play">▶ Practise it</button><button type="button" data-n="stop">Stop here</button></div>';
      const n=k=>askDialog.querySelector('[data-n='+k+']'),to=n('to'),from=n('from');
      from.value=['prev','bar1','bar2','bar4','song','a'].includes(rollMode())?rollMode():'prev';
      const target=()=>to.value==='after'?after:to.value==='start'?range(0):to.value==='bar'?range(barStart(clamp(Math.round(+n('bar').value)||1,1,bars))):(({a,b,name})=>({a,b,name}))(parts[+to.value]);
      const sync=()=>{n('barbox').hidden=to.value!=='bar';const r=target(),mixed=already(r);
        n('note').innerHTML='Next take: <b>'+safe(r.name)+'</b>, '+clock(r.a)+'–'+clock(r.b)+'.'+(mixed?' <b>This part already has bass. When you accept a new take, you can replace it or add to it.</b>':'');};
      to.onchange=from.onchange=n('bar').oninput=sync;sync();
      const done=async action=>{
        askDialog.close();
        try{
          const r=target();
          if(action!=='stop'){
            ensureSection(r.a,r.b,r.name);await setPlayRegion(r.a,r.b);setRollFrom(from.value);renderSections();scheduleSave();
            await start(action==='rec');
          }else{decisionChanged();status(name+' is in the song. ▶ Hear all plays it all.');}
        }catch(error){status(error.message);}
        resolve();
      };
      for(const k of ['rec','play','stop'])n(k).onclick=()=>done(k);
      if(atEnd)n('mix').onclick=()=>{askDialog.close();decisionChanged();openMix();resolve();};
      askDialog.oncancel=e=>{e.preventDefault();void done('stop');};
      askDialog.showModal();
    });
  }
  // Keep the original import and the two latest earlier versions; older bounces are deleted to save space.
  async function dropVersion(key){for(const kind of ['source:','bass:'])await queueWrite(()=>store('delete',kind+key)).catch(()=>{});storedSources.delete(key);}
  async function pruneBounces(){
    const h=song.bounceHistory||[],n=song.keepBounces==='all'?h.length:Math.max(1,+song.keepBounces||2),keepKeys=new Set([song.sourceKey,originalKey(song),song.lineage?.[0],...h.slice(-n).map(x=>x.sourceKey)]);
    for(const x of h){if(!keepKeys.has(x.sourceKey)&&!x.gone&&x.sourceKey!=='demo'){x.gone=true;await dropVersion(x.sourceKey);}}
    scheduleSave();
  }
  async function undoBounce(quiet=false){
    const h=song.bounceHistory||[],last=h.at(-1);
    if(!last)throw Error('Nothing has been bounced in this folder.');
    if(last.gone)throw Error('That earlier version was removed to save space, so it cannot come back.');
    stop();stopAudition();
    const origin=originalKey(song);
    if(last.sourceKey!==origin&&!await store('get','bass:'+last.sourceKey).catch(()=>null)&&!await store('get','source:'+last.sourceKey).catch(()=>null))throw Error('The earlier version is missing on this device.');
    // A song kept as one old mix goes back to that earlier mix or to its original.
    const oneTrack=origin===song.sourceKey;
    const gone=song.sourceKey;
    song.bounceHistory=h.slice(0,-1);song.lineage=(song.lineage||[]).slice(0,-1);
    song.sourceKey=last.sourceKey;song.name=last.name;song.bounces=Math.max(0,(song.bounces||1)-1);
    const r=song.regions.find(x=>x.id===last.section);if(r){
      if(last.was){r.bounced=last.was.bounced;for(const k of ['pick','layers','cutAt'])if(last.was[k]!=null)r[k]=last.was[k];else if(k!=='pick'||last.was.bounced)delete r[k];}
      else{r.bounced=false;delete r.layers;delete r.cutAt;if(last.pick)r.pick=last.pick;}
    }
    if(last.prior){const p=song.regions.find(x=>x.id===last.prior.id);if(p){if(last.prior.cutAt!=null)p.cutAt=last.prior.cutAt;else delete p.cutAt;}}
    if(oneTrack)song.origKey=song.lineage[0]||song.sourceKey;
    // The song itself hasn't changed, so only the bass track has to be read back.
    const back=inputBuffer&&!oneTrack&&originalKey(song)===origin?last.sourceKey===origin?{bass:null}:await store('get','bass:'+last.sourceKey).then(async v=>v?{bass:await decodeAt(v,inputBuffer.sampleRate)}:null).catch(()=>null):null;
    if(back)bassBuffer=back.bass;else{inputBuffer=bassBuffer=null;overview=[];await loadBlob();}
    await flushSave();if(gone!==originalKey(song))await dropVersion(gone);
    await ready();refreshInputs();renderSections();renderFolders();draw();
    if(quiet)return;
    if(r)await setPlayRegion(r.a,r.b);
    status('Undid the bounce. The guitar track is '+song.name+' again'+(r?', looping '+r.name:'')+'.');
  }
  /* ---------- replay: go through every take, part by part ---------- */
  const replayDialog=document.createElement('dialog');replayDialog.className='approve-dialog replay-dialog';document.body.append(replayDialog);
  let replay=null;
  const replayTakes=r=>[...recent,...song.takes.slice().reverse()].filter(t=>!t.rejected&&ofTrack(t.sourceKey)&&near(t.start,r.a)&&near(t.duration,r.b-r.a)&&!/· (partial|FX)/.test(t.name)&&t.events?.some(e=>e.type==='on')).sort((x,y)=>worth(y)-worth(x));
  // A part is settled once a take was approved here or accepted, until a newer take turns up.
  const settled=(r,list)=>!!(r.approved||r.bounced)&&!list.some(t=>!song.takes.some(v=>v.id===t.id)&&!(r.seen||[]).includes(t.id));
  function replayParts(all){return orderedSections().map(r=>({r,list:replayTakes(r)})).filter(p=>p.list.length&&(all||!settled(p.r,p.list)));}
  const rejectedTakes=()=>[...recent,...song.takes].filter(t=>t.rejected);
  function openReplay({at=null,all=null}={}){
    if(session)stop();stopAudition();cycle=null;decisionChanged();
    const everything=replayParts(true),open=replayParts(false);
    if(!everything.length)throw Error(rejectedTakes().length?'Every take is rejected. Bring them back in Takes → Takes.':'Record a take first, then replay them all here.');
    const parts=all===true||!open.length?everything:all===false||at?(open.some(p=>p.r.id===at)||!at?open:everything):open;
    replay={ids:parts.map(p=>p.r.id),i:Math.max(0,parts.findIndex(p=>p.r.id===at)),take:null,token:0,rounds:0,undo:replay?.undo||[],done:replay&&at?replay.done:new Map(),more:everything.length-parts.length,busy:false};
    if(!replayDialog.open)replayDialog.showModal();
    replayShow();
  }
  const replayPart=()=>song.regions.find(r=>r.id===replay?.ids[replay.i]);
  function closeReplay(){if(!replay)return;replay.token++;stopAudition();stopFullPlayback();replayDialog.close();replay=null;renderTakes();}
  function replayShow(id=null){
    const r=replayPart();if(!r){replayEnd();return;}
    const list=replayTakes(r);if(!list.length){replayNext();return;}
    const t=list.find(v=>v.id===id)||list[0],n=list.indexOf(t)+1;replay.take=t.id;
    const chosen=r.bounced?song.takes.find(v=>v.id===r.pick):r.approved?getTake(r.approved):null;
    replayDialog.innerHTML='<div class="dialog-title"><h2>Replay · '+safe(r.name)+' <small>part '+(replay.i+1)+' of '+replay.ids.length+'</small></h2><button type="button" data-y="close" aria-label="Close Replay">×</button></div>'+
      '<p class="replay-take"><b>'+mark(t)+safe(t.name)+'</b><span>take '+n+' of '+list.length+(chosen?.id===t.id?r.bounced?' · in the song now':' · your pick':'')+'</span></p>'+
      '<div class="replay-bar" aria-hidden="true"><i></i></div>'+
      '<div class="replay-main"><button type="button" data-y="yes" class="tape-yes">✓ Approve</button><button type="button" data-y="no">✗ Disapprove</button></div>'+
      '<div class="replay-more"><button type="button" data-y="play">■ Pause</button><button type="button" data-y="next" '+(list.length<2?'disabled':'')+'>Next take ›</button><button type="button" data-y="skip">Skip part ⏭</button><button type="button" data-y="hot" aria-pressed="'+(t.rating>0)+'" aria-label="Rate this take good">🔥</button><button type="button" data-y="fix">✂ Fix a spot</button><button type="button" data-y="undo" '+(replay.undo.length?'':'disabled')+'>↶ Undo</button></div>'+
      '<p class="tape-explain">'+(chosen&&chosen.id!==t.id&&r.bounced?'Approving this take swaps it for the one in the song now. ':'')+'Takes keep playing in turn until you choose.'+(replay.more?' '+replay.more+' settled part'+(replay.more>1?'s are':' is')+' left out. <button type="button" class="link" data-y="all">Include '+(replay.more>1?'them':'it')+'</button>':'')+'</p>';
    const y=k=>replayDialog.querySelector('[data-y='+k+']'),act=(k,fn)=>{const b=y(k);if(b)b.onclick=()=>{if(!replay||replay.busy)return;Promise.resolve().then(fn).catch(e=>{if(replay)replay.busy=false;status(e.message);});};};
    act('close',closeReplay);const sure=fn=>()=>{if(performance.now()<(replay.guard||0))return;return fn();};
    act('yes',sure(()=>replayApprove(t,r)));act('no',sure(()=>replayReject(t,r)));act('skip',replayNext);act('undo',replayUndo);act('all',()=>openReplay({all:true}));
    act('next',()=>{replay.guard=0;replayShow(list[n%list.length].id);});act('hot',()=>{rateTake(1,t);y('hot').setAttribute('aria-pressed',String(t.rating>0));replayDialog.querySelector('.replay-take b').textContent=mark(t)+t.name;});
    act('play',()=>{if(reviewing){replay.token++;stopAudition();y('play').textContent='▶ Play';}else replayPlay(t);});
    act('fix',()=>{const back=v=>openReplay({at:r.id});replay.token++;const keepUndo=replay;openFix(v=>{replay=keepUndo;back(v);},t);replayDialog.close();});
    replayPlay(t);
  }
  function replayPlay(t){
    const run=++replay.token,button=replayDialog.querySelector('[data-y=play]'),bar=replayDialog.querySelector('.replay-bar i');if(button)button.textContent='■ Pause';
    const alive=()=>replay&&replay.token===run;
    audition(t,null,true,false,stopped=>{
      if(!alive())return;if(stopped){if(button)button.textContent='▶ Play';return;}
      const list=replayTakes(replayPart()),k=list.findIndex(v=>v.id===t.id);
      if(k===list.length-1&&++replay.rounds>=4){replay.rounds=0;if(button)button.textContent='▶ Play';status('Paused. Tap Play to go on.');return;}
      setTimeout(()=>{if(alive()){replay.guard=performance.now()+600;replayShow(list[(k+1)%list.length]?.id);}},350);
    }).catch(e=>status(e.message));
    const step=()=>{if(!alive()||!bar.isConnected)return;if(reviewing&&Number.isFinite(reviewing.start))bar.style.width=clamp((ctx.currentTime-reviewing.start)/reviewing.duration*100,0,100)+'%';requestAnimationFrame(step);};step();
  }
  function replayNext(){replay.guard=0;replay.i++;replay.rounds=0;replay.token++;stopAudition();replayShow();}
  const seen=r=>{r.seen=replayTakes(r).map(t=>t.id);};
  async function replayApprove(t,r){
    replay.token++;stopAudition();replay.busy=true;
    const step={kind:'yes',part:r.id,take:t.id,pick:r.pick,approved:r.approved,swapped:false};
    try{
      if(r.bounced&&r.pick!==t.id){
        status('Swapping the bass in '+r.name+'…');for(const b of replayDialog.querySelectorAll('button'))b.disabled=true;
        await bounce(t,!!(await extrasBlobOf(t).catch(()=>null)),{replace:true,quiet:true});step.swapped=true;
      }else if(!song.takes.some(v=>v.id===t.id)){await keep(t);if(!song.takes.some(v=>v.id===t.id))throw Error('The take could not be saved. Free some space and try again.');}
    }catch(error){replay.busy=false;replayShow(t.id);throw error;}
    replay.busy=false;r.pick=t.id;r.approved=t.id;seen(r);replay.done.set(r.id,t.name);replay.undo.push(step);
    scheduleSave();renderTakes();status('✓ '+t.name+(step.swapped?' is in the song now.':' is your pick for '+r.name+'.'));replayNext();
  }
  function replayReject(t,r){
    replay.token++;stopAudition();
    replay.undo.push({kind:'no',part:r.id,take:t.id,pick:r.pick,approved:r.approved});
    const list=replayTakes(r),after=list[list.indexOf(t)+1]?.id;
    t.rejected=true;if(r.pick===t.id&&!r.bounced)delete r.pick;if(r.approved===t.id)delete r.approved;
    scheduleSave();renderTakes();
    status('✗ '+t.name+' is set aside. Nothing is deleted.'+(r.bounced&&r.pick===t.id?' It stays in the song until you approve another.':''));
    if(replayTakes(r).length)replayShow(after);else replayNext();
  }
  async function replayUndo(){
    const step=replay.undo.pop();if(!step)return;replay.guard=0;
    replay.token++;stopAudition();replay.busy=true;
    try{if(step.swapped)await undoBounce(true);}finally{if(replay)replay.busy=false;}
    const r=song.regions.find(v=>v.id===step.part),t=getTake(step.take);
    if(r){if(step.pick)r.pick=step.pick;else delete r.pick;if(step.approved)r.approved=step.approved;else{delete r.approved;delete r.seen;}}
    if(step.kind==='no'&&t)delete t.rejected;
    replay.done.delete(step.part);scheduleSave();renderTakes();
    if(!replay.ids.includes(step.part))replay.ids.unshift(step.part);
    replay.i=replay.ids.indexOf(step.part);replayShow(step.take);
  }
  function replayEnd(){
    replay.token++;stopAudition();
    const lost=rejectedTakes().length,chosen=replay.ids.filter(id=>replay.done.has(id)).length,left=replay.ids.length-chosen;
    replayDialog.innerHTML='<div class="dialog-title"><h2>That’s every part</h2><button type="button" data-y="close" aria-label="Close Replay">×</button></div>'+
      '<p>'+chosen+' part'+(chosen===1?'':'s')+' chosen'+(left?', '+left+' skipped':'')+'. Now playing the whole song with your picks.</p>'+
      '<ul class="replay-list">'+replay.ids.map(id=>{const r=song.regions.find(v=>v.id===id);return '<li>'+(replay.done.has(id)?'✓ ':'– ')+safe(r?.name||'')+(replay.done.has(id)?': '+safe(replay.done.get(id)):'')+'</li>';}).join('')+'</ul>'+
      (lost?'<p>'+lost+' take'+(lost>1?'s are':' is')+' set aside. <button type="button" class="link" data-y="bring">Bring '+(lost>1?'them':'it')+' back</button></p>':'')+
      '<div class="approve-actions"><button type="button" data-y="all">■ Stop</button><button type="button" data-y="mix" class="tape-yes">Final mix &amp; save</button><button type="button" data-y="again">Replay again</button><button type="button" data-y="undo" '+(replay.undo.length?'':'disabled')+'>↶ Undo</button></div>';
    const y=k=>replayDialog.querySelector('[data-y='+k+']'),label=()=>{const b=y('all');if(b&&replay)b.textContent=fullPlayback?'■ Stop':'▶ Hear it all';};
    y('close').onclick=closeReplay;y('mix').onclick=()=>{closeReplay();openMix();};
    y('again').onclick=()=>{stopFullPlayback();openReplay({all:true});};y('undo').onclick=()=>{stopFullPlayback();replayUndo().catch(e=>status(e.message));};
    if(lost)y('bring').onclick=()=>{bringBack();replayEnd();};
    y('all').onclick=async()=>{if(fullPlayback)stopFullPlayback();else await playAssembled(false).catch(e=>status(e.message));label();};
    playAssembled(false).then(label).catch(e=>status(e.message));
    const run=replay.token,watch=setInterval(()=>{if(!replay||replay.token!==run){clearInterval(watch);return;}label();},300);
  }
  function bringBack(){for(const t of rejectedTakes())delete t.rejected;for(const r of song.regions)delete r.seen;scheduleSave();renderTakes();status('Every take is back in Replay.');}
  replayDialog.addEventListener('cancel',e=>{e.preventDefault();if(!replay?.busy)closeReplay();});
  /* ---------- final mix ---------- */
  // Everything here is a level on top of the three tracks. Nothing is written until a file is saved.
  const mix={player:null,peak:null,run:0,cache:null,timer:0,at:0};
  const mixTrim=()=>Number.isFinite(song.mixTrim)?song.mixTrim:1;
  const mixLevels=()=>({song:guitarLevel(),bass:api.bassVolume?.()??1,drone:api.droneVolume?.()??1,trim:mixTrim()});
  // Accepted bass plus the chosen takes that were kept but not accepted yet.
  async function mixBass(){
    await ready();
    const list=picked().filter(x=>!x.r.bounced);
    const key=[song.folderId,song.sourceKey,flow.overlap,...list.map(x=>x.take.id)].join('|');
    if(mix.cache?.key===key)return mix.cache;
    let buf=bassBuffer;
    if(list.length){
      const parts=placements(list,await takeBuffers(list)),rate=inputBuffer.sampleRate;
      const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext,oc=new Offline(2,inputBuffer.length,rate);
      const put=(b,at,length)=>{const s=oc.createBufferSource();s.buffer=b;s.connect(oc.destination);s.start(at,0,length);};
      if(bassBuffer)put(bassBuffer,0,bassBuffer.duration);
      for(const p of parts){put(p.buf,p.start,p.end-p.start);}
      buf=await oc.startRendering();
    }
    mix.cache={key,buf,waiting:list.length};return mix.cache;
  }
  // Drone clips for the mix: the accepted ones, plus those under kept takes that are waiting.
  async function mixDrones(){
    await ready();const out=droneClips().map(c=>({at:c.at,buf:droneBuffers.get(c.id),len:c.len,stems:c.stems})).filter(c=>c.buf).map(c=>({...c,len:clipLength(c,c.buf)}));
    {const list=picked().filter(x=>!x.r.bounced);
      for(const p of placements(list,await takeBuffers(list))){const blob=p.x.take.id?await extrasBlobOf(p.x.take).catch(()=>null):null;if(!blob)continue;const buf=await decodeAt(blob,inputBuffer.sampleRate).catch(()=>null);if(buf)out.push({at:p.start,buf,len:Math.min(buf.duration,p.end-p.start),stems:p.x.take.stems});}}
    return out;
  }
  /* ---------- the Final cut ---------- */
  const cutNow=()=>song.cut&&typeof song.cut==='object'?{...NO_CUT,...song.cut}:{...NO_CUT};
  let cutHeard=null,cutFix=null;
  async function cutTracks(){const {buf}=await mixBass(),v=mixLevels();return {song:inputBuffer,bass:buf,clips:await mixDrones(),levels:v};}
  // What the tracks sound like is worked out once, until the takes change.
  async function hearTracks(){const t=await cutTracks(),key=mix.cache.key+(bassBuffer?bassBuffer.length:0)+'|'+(song.bounces||0)+(song.bounceHistory?.length||0);if(cutHeard?.key!==key){await slp(0);cutHeard={key,...hearCut(t.song,t.bass)};cutFix=null;}return {t,heard:cutHeard};}
  async function fixFor(t,heard,s){const key=[heard.key,s.on,s.smooth,s.clear,s.glue,...Object.values(t.levels).map(x=>x.toFixed(2))].join();if(cutFix?.key!==key)cutFix={key,...await levelCut(t,heard,s)};return cutFix;}
  function cutChange(change){song.cut={...cutNow(),...change};scheduleSave();showCut();clearTimeout(mix.cutTimer);const p=mix.player;if(p?.cut&&cutHeard)p.cut.set(cutNow(),cutFix||undefined);
    mix.cutTimer=setTimeout(async()=>{try{const {t,heard}=await hearTracks(),s=cutNow(),fix=await fixFor(t,heard,s);if(mix.player?.cut)mix.player.cut.set(cutNow(),fix);if(mixOpen())await measureMix();}catch(e){status(e.message);}},260);}
  async function cutSuggest(){const b=q('[data-r=cut-hear]');b.disabled=true;const was=b.textContent;b.textContent='Listening…';await slp(30);try{await ready();const {heard}=await hearTracks();if(heard.bass)cutChange(heard.pick);const say=q('[data-cut-say]');say.textContent=heard.say+(heard.bass?' I set Smooth to '+Math.round(heard.pick.smooth*100)+' and Clear to '+Math.round(heard.pick.clear*100)+'. Flip between Before and After while it plays, and trust your ears.':'');}finally{b.disabled=false;b.textContent=was;}}
  function showCut(){const s=cutNow();for(const k of ['smooth','clear','glue']){const e=q('[data-cut='+k+']');if(!e)return;if(document.activeElement!==e||!e.matches(':active'))e.value=Math.round(s[k]*100);e.nextElementSibling.textContent=Math.round(s[k]*100);}
    q('[data-r=cut-off]').setAttribute('aria-pressed',String(!s.on));q('[data-r=cut-on]').setAttribute('aria-pressed',String(s.on));q('.cut-box').classList.toggle('off',!s.on);}
  // With the cut on, the file is made in twenty-second stretches through the very same chain you hear.
  async function walkCut(kind,visit,alive){
    const {t,heard}=await hearTracks(),s=cutNow(),fix=await fixFor(t,heard,s),trim=mixTrim(),len=inputBuffer.length,rate=inputBuffer.sampleRate,step=20;
    for(let at=0;at<len;at+=step*rate){const n=Math.min(step*rate,len-at),r=await renderCut(t,heard,s,fix,at/rate,n/rate,{stem:kind==='mix'?null:kind,levels:(g,from,level)=>{const list=partSteps();let now=1;for(const x of list)if(x.at<=from)now=x.level;g.setValueAtTime(level*now,0);let last=now;for(const x of list)if(x.at>from){g.setValueAtTime(level*last,x.at-from);g.linearRampToValueAtTime(level*x.level,x.at-from+.02);last=x.level;}}});
      if(!alive())return false;const L=r.buf.getChannelData(0).slice(r.at,r.at+n),R=r.buf.getChannelData(1).slice(r.at,r.at+n);for(let i=0;i<n;i++){L[i]*=trim;R[i]*=trim;}visit(L,R,n,at);await slp(0);if(!alive())return false;}
    return true;
  }
  // Walk the finished mix a slice at a time, so a phone stays responsive and never holds a second copy of it.
  async function walkMix(kind,visit,alive=()=>true){
    if(cutNow().on)return walkCut(kind,visit,alive);
    const {buf}=await mixBass(),clips=kind==='mix'||kind==='drone'?await mixDrones():[],{song:S,bass:B,drone:D,trim}=mixLevels(),steps=partSteps(),rate=inputBuffer.sampleRate,len=inputBuffer.length,size=1<<17;
    const chan=(b,c)=>b?b.getChannelData(Math.min(c,b.numberOfChannels-1)):null,l=new Float32Array(size),r=new Float32Array(size);
    const songTracks=[chan(inputBuffer,0),chan(inputBuffer,1)],bassTracks=[chan(buf,0),chan(buf,1)];
    const gainS=kind==='bass'||kind==='drone'?0:S*trim,gainB=kind==='song'||kind==='drone'?0:B*trim,gainD=D*trim,ramp=.02*rate;
    const marks=steps.map(s=>({i:Math.round(s.at*rate),level:s.level}));
    let k=0,level=1,from=1,since=-1e9;while(k<marks.length&&marks[k].i<=0){level=from=marks[k].level;k++;}
    for(let start=0;start<len;start+=size){
      const n=Math.min(size,len-start);
      for(let i=0;i<n;i++){
        const f=start+i;while(k<marks.length&&marks[k].i<=f){from=level;level=marks[k].level;since=f;k++;}
        const part=f-since<ramp?from+(level-from)*(f-since)/ramp:level,g=gainB*part;
        l[i]=songTracks[0][f]*gainS+(bassTracks[0]&&f<bassTracks[0].length?bassTracks[0][f]*g:0);
        r[i]=songTracks[1][f]*gainS+(bassTracks[1]&&f<bassTracks[1].length?bassTracks[1][f]*g:0);
      }
      for(const c of clips){const at=Math.round(c.at*rate),end=at+Math.min(c.buf.length,Math.round(c.len*rate));if(end<=start||at>=start+n)continue;
        const x=chan(c.buf,0),y=chan(c.buf,1);for(let f=Math.max(at,start),stopAt=Math.min(end,start+n);f<stopAt;f++){l[f-start]+=x[f-at]*gainD;r[f-start]+=y[f-at]*gainD;}}
      visit(l,r,n,start);await slp(0);if(!alive())return false;
    }
    return true;
  }
  function mixChanged(){
    const p=mix.player;
    if(p){const v=mixLevels(),t=ctx.currentTime;p.song.gain.setTargetAtTime(v.song,t,.01);p.bass.gain.setTargetAtTime(v.bass,t,.01);p.drone.gain.setTargetAtTime(v.drone,t,.01);p.trim.gain.setTargetAtTime(v.trim,t,.01);if(p.cut&&cutHeard)cutChange({});
      p.parts.gain.cancelScheduledValues(t);const now=t-p.origin;schedulePartLevels(p.parts.gain,partSteps(),t,Math.max(0,now),Infinity);}
    showMix();clearTimeout(mix.timer);if(mixOpen())mix.timer=setTimeout(()=>void measureMix().catch(()=>{}),220);
  }
  const mixOpen=()=>!!q('details[data-cat=mix]')?.open;
  async function measureMix(){
    const run=++mix.run;let peak=0;
    const done=await walkMix('mix',(l,r,n)=>{for(let i=0;i<n;i++){const v=Math.max(Math.abs(l[i]),Math.abs(r[i]));if(v>peak)peak=v;}},()=>run===mix.run);
    if(!done||run!==mix.run)return null;
    mix.peak=peak;showPeak();return peak;
  }
  function showPeak(){
    const out=q('[data-mix-peak]'),fix=q('[data-r=mix-safe]'),p=mix.peak;if(!out||p==null)return;
    const pc=Math.round(p*100),hot=p>.995;out.className=hot?'hot':'';
    out.textContent=p<.001?'Silent: raise Song or Bass.':'Loudest point: '+pc+'%. '+(hot?'Too loud, so it will distort.':p<.6?'Safe, but quiet.':'Safe.');
    fix.hidden=p<.001||(p>.85&&!hot);fix.textContent=hot?'Make it safe':'Make it louder, still safe';
  }
  function showMix(){
    if(!q('[data-mix=song]'))return;showCut();
    const v=mixLevels(),set=(k,x)=>{const e=q('[data-mix='+k+']');e.value=Math.round(x*100);e.nextElementSibling.textContent=Math.round(x*100)+'%';};
    set('song',v.song);set('drone',v.drone);set('trim',v.trim);
    const list=orderedSections().filter(r=>r.bounced||pickOf(r));
    const waiting=list.filter(r=>!r.bounced).length;q('[data-mix-note]').textContent=waiting?waiting+' part'+(waiting>1?'s use a kept take':' uses a kept take')+' you haven’t accepted yet. '+(waiting>1?'They are':'It is')+' included.':'';
  }
  function stopMix(){
    const p=mix.player;if(!p)return;mix.player=null;clearInterval(p.timer);mix.at=clamp(ctx.currentTime-p.origin,0,trackLength);
    for(const s of p.sources){try{s.stop();}catch{}}setTimeout(()=>{p.trim.disconnect();p.cut?.dispose();},60);
    q('[data-r=mix-play]').textContent='▶ Play the mix';q('[data-mix-live]').style.width='0';
  }
  async function playMix(from=0){
    stop();stopAudition();const request=++startRequest;status('Getting the mix ready…');
    const {buf}=await mixBass(),clips=await mixDrones();if(request!==startRequest)return;const ears=song.cut?await hearTracks():null,fixed=ears?await fixFor(ears.t,ears.heard,cutNow()):null;if(request!==startRequest)return;
    if(from>=trackLength-.1)from=0;
    const v=mixLevels(),gain=x=>{const g=ctx.createGain();g.gain.value=x;return g;},p={song:gain(v.song),bass:gain(v.bass),drone:gain(v.drone),parts:gain(1),trim:gain(v.trim),sources:[]};
    const meter=ctx.createAnalyser();meter.fftSize=2048;if(ears){p.cut=makeCut(ctx,ears.heard);p.song.connect(p.cut.song);p.parts.connect(p.bass).connect(p.cut.bass);p.drone.connect(p.cut.drone);p.cut.out.connect(p.trim);p.cut.set(cutNow(),fixed);}else{p.song.connect(p.trim);p.parts.connect(p.bass).connect(p.trim);p.drone.connect(p.trim);}p.trim.connect(meter).connect(ctx.destination);
    const when=ctx.currentTime+.06;p.origin=when-from;tellGrid(when,from);p.cut?.plan(from,when);
    for(const [b,to] of [[inputBuffer,p.song],[buf,p.parts]]){if(!b||from>=b.duration)continue;const s=ctx.createBufferSource();s.buffer=b;s.connect(to);s.start(when,from);p.sources.push(s);}
    for(const c of clips){const skip=Math.max(0,from-c.at);if(skip>=c.len)continue;const s=ctx.createBufferSource();s.buffer=c.buf;s.connect(p.drone);s.start(when+Math.max(0,c.at-from),skip,c.len-skip);p.sources.push(s);}
    schedulePartLevels(p.parts.gain,partSteps(),when,from,Infinity);
    mix.player=p;q('[data-r=mix-play]').textContent='■ Stop';
    p.sources[0].onended=()=>{if(mix.player===p){stopMix();mix.at=0;seekView();}};
    const data=new Float32Array(meter.fftSize),bar=q('[data-mix-live]');
    p.timer=setInterval(()=>{if(mix.player!==p)return;meter.getFloatTimeDomainData(data);let top=0;for(const x of data)top=Math.max(top,Math.abs(x));
      bar.style.width=Math.min(100,top*100).toFixed(0)+'%';bar.className=top>.995?'hot':top>.85?'warm':'';mix.at=clamp(ctx.currentTime-p.origin,0,trackLength);seekView();},80);
    status('Playing the mix. What you hear is what gets saved.');void measureMix().catch(()=>{});
  }
  function seekView(){const e=q('[data-mix-seek]');if(!e||e.dataset.held)return;e.max=trackLength;e.value=mix.at;e.nextElementSibling.textContent=clock(mix.at)+' / '+clock(trackLength);}
  async function mixSafe(){
    const peak=await measureMix();if(!peak)return;
    song.mixTrim=clamp(Math.floor(mixTrim()*.95/peak*100)/100,.05,4);scheduleSave();mixChanged();
    status('The loudest point is now just under full level. The balance between the song and the bass is the same.');
  }
  /* ---------- every part as its own WAV ---------- */
  const PARTS={d0:'Drone 1',d1:'Drone 2',d2:'Drone 3',d3:'Drone 4',arp:'Arp 1',arp2:'Arp 2',chords:'Chords',beat:'Beat'},fileName=s=>String(s).normalize('NFC').replace(/[^\p{L}\p{N}._ -]+/gu,'').replace(/\s+/g,'-').slice(0,60);
  // An arp on the synth's sound plays through the synth, but its notes say which they are. Each one can be made by itself.
  const isArp=e=>/(^|:)arp\d/.test(String(e.id)),voicesIn=t=>{const on=(t.events||[]).filter(e=>e.type==='on');return [...(on.some(e=>!isArp(e))?['synth']:[]),...(on.some(isArp)?['arp']:[])];};
  const onlyVoice=(t,k)=>({...t,events:t.events.filter(e=>!('id' in e)||e.id==null||isArp(e)===(k==='arp'))});
  // Every stretch of synth or arp in the song, by voice. Null if a take that is in the song is gone from the device.
  async function synthClips(){
    const spots=[];
    for(const r of song.regions.filter(r=>r.bounced)){const layers=layerList(r);if(!layers.length)return null;for(const v of layers){const t=song.takes.find(x=>x.id===v.id);if(!t)return null;spots.push({t,to:Number.isFinite(r.cutAt)?r.cutAt:Infinity});}}
    const loose=picked().filter(x=>!x.r.bounced);for(const p of placements(loose,await takeBuffers(loose)))if(p.x.take.id)spots.push({t:p.x.take,to:p.end});
    const out=[];
    for(const {t,to} of spots){if(t.droneOnly)continue;const v=voicesIn(t),keys=v.length?v:['synth'],lead=await getLead(t),name=t.patch?.name||'';
      const main=await getRendered(t);if(!v.length&&!audible(main))continue;
      if(lead)out.push({key:keys[0],name,at:Math.max(0,t.start-lead.duration),len:Math.min(lead.duration,t.start),open:async()=>lead});
      for(const k of keys)out.push({key:k,name,at:t.start,len:Math.max(.05,Math.min(main.duration,to-t.start)),open:keys.length>1?()=>render(onlyVoice(t,k)):()=>getRendered(t)});}
    return out;
  }
  // What there is to save. Takes from before each voice had its own track come out together, in one more file.
  async function partList(){
    await ready();const rate=inputBuffer.sampleRate,frames=inputBuffer.length,base=fileName((folderName()||'song').replace(/\.[^.]+$/,''))||'song',tracks=new Map(),old=[],list=[];
    // The same sound in the same slot shares a file. A different sound, or the same one played over itself, gets its own.
    const add=(key,label,name,clip,more={})=>{const all=tracks.get(key)||tracks.set(key,[]).get(key);let t=all.find(x=>x.name===name&&!x.clips.some(c=>c.at<clip.at+clip.len-.02&&c.at+c.len>clip.at+.02));if(!t)all.push(t={label,name,clips:[],...more});t.clips.push(clip);};
    for(const c of await mixDrones()){const m=await stemsAt(c.stems);if(!m){old.push(c);continue;}for(const p of m.parts)add(p.key,PARTS[p.key]||p.key,p.name||'',{at:c.at,len:Math.min(c.len,m.frames/m.rate),rate:m.rate,bits:p.bits});}
    const notes=await synthClips();if(notes)for(const c of notes)add(c.key,c.key==='synth'?'Synth':'Arp 1',c.name,c);
    const used=new Set();
    for(const k of [...Object.keys(PARTS),'synth']){const all=(tracks.get(k)||[]);all.forEach((t,i)=>{let file=base+'_'+fileName(t.label+(t.name?' '+t.name:'')),n=1;const stem=file;while(used.has(file))file=stem+'-'+(++n);used.add(file);
      list.push({label:t.label+(all.length>1?' · '+(i+1):''),say:t.name,file:file+'.wav',make:async()=>{const clips=[];for(const c of t.clips)clips.push(c.open?{at:c.at,len:c.len,buf:await c.open()}:c);return trackWav(clips,rate,frames,()=>slp(0));}});});}
    if(old.length)list.push({label:'Older drones and arps',say:'recorded together, before v0.63',file:base+'_Older-drones-together.wav',make:()=>trackWav(old,rate,frames,()=>slp(0))});
    const syn=notes?null:(await mixBass()).buf;if(syn&&audible(syn))list.push({label:'Synth',say:'the synth, and any arp using its sound',file:base+'_Synth.wav',make:()=>mixFile('bass')});
    if(!song.made)list.push({label:'Your recording',say:'the song by itself',file:base+'_Recording.wav',make:()=>mixFile('song')});
    return {list,base,old:old.length,title:folderName(),song:true};
  }
  let partsDialog=null;
  async function openParts(given=null){
    const got=given||await whileBusy('Finding every part…',partList),{list,base}=got;if(!list.length){status('There is nothing to save yet. Accept a take first.');return;}
    // The song is open, but the last thing you recorded may not be in it. Offer that one first.
    let newer=null;if(got.song){const r=recent[0]?.id===latestPerformance&&!song.takes.some(t=>t.id===recent[0].id)?recent[0]:null,x=(await store('get','ideas').catch(()=>null)||[]).find(v=>v.run);if(r)newer={name:r.name,go:()=>takeWavs(r)};else if(x&&x.when>(song.keptAt||0))newer={name:x.name+' · '+new Date(x.when).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}),go:async()=>{const {s,bass,drone}=await whileBusy('Finding every part…',()=>ideaSound(x.id));await openParts(await ideaParts(s,x.name,bass,drone));}};}
    partsDialog?.remove();const d=partsDialog=document.createElement('dialog');d.className='parts-dialog';d.setAttribute('aria-label','Every part as its own WAV');
    d.innerHTML='<h2>Every part, its own WAV</h2><p class="parts-of">From: <b>'+safe(got.title||base)+'</b></p>'+(newer?'<button type="button" class="parts-newer" data-newer>Your newest recording is “'+safe(newer.name)+'”. Get that one ›</button>':'')+'<p>Each file starts at 0:00 and is as long as the whole song, so they line up in Ardour.</p><button type="button" class="tape-yes" data-all>⬇ Save all '+list.length+' in one zip</button><ol>'+list.map((x,i)=>'<li><span><b>'+safe(x.label)+'</b><small>'+safe(x.say)+'</small></span><button type="button" data-one="'+i+'" aria-label="Save '+safe(x.label)+'">⬇ WAV</button></li>').join('')+'</ol>'+(got.old?'<p>Some takes were made before each voice had its own track. Those can’t be split, so they are one file.</p>':'')+'<button type="button" data-shut>Close</button>';
    d.onclick=async e=>{const b=e.target.closest('button');if(!b)return;if('shut' in b.dataset){d.close();return;}try{
      if('newer' in b.dataset){d.close();await newer.go();}
      else if(b.dataset.one!=null){const x=list[+b.dataset.one];download(await whileBusy('Making '+x.label+'…',x.make),x.file.replace(/\.wav$/,timeTag()+'.wav'));status('Saved '+x.file+'.');}
      else{const file=await whileBusy('Making '+list.length+' WAVs…',async()=>{const files=[];for(const x of list){busyText('Making '+x.label+' · '+(files.length+1)+' of '+list.length);files.push({name:x.file,blob:await x.make()});}busyText('Putting them in one zip…');return zip(files,()=>slp(0));});download(file,base+'_all-parts'+timeTag()+'.zip');status('Saved '+list.length+' WAVs from “'+(got.title||base)+'” in one zip.');}
    }catch(x){status(x.message);}};
    d.addEventListener('close',()=>{d.remove();if(partsDialog===d)partsDialog=null;});document.body.append(d);d.showModal();
  }
  // A free play or an idea, before it is a song.
  // One take, every voice. Files start where the song starts, so they line up with everything else.
  async function takeWavs(t){
    if(!t)throw Error('There is no take yet. Record something first.');
    await openParts(await whileBusy('Finding every part…',async()=>{await ready();const bass=t.droneOnly?null:await getRendered(t),drone=await getExtras(t).catch(()=>null),got=await ideaParts({...t,stems:await stemsAt(t.stems)},t.name,bass,drone,t.start);return {...got,title:t.name};}));
  }
  // Two files saved at different times never share a name, so the phone can't hand you an old one.
  const timeTag=()=>'_'+new Date().toTimeString().slice(0,8).replace(/:/g,'-');
  async function ideaParts(s,name,bass,drone=null,at=0){const rate=ctx.sampleRate,frames=Math.ceil((at+s.duration+1.5)*rate),base=fileName(name)||'Idea',list=[];for(const [k,label] of Object.entries(PARTS)){const p=s.stems?.parts.find(x=>x.key===k);if(p)list.push({label,say:p.name,file:base+'_'+fileName(label+(p.name?' '+p.name:''))+'.wav',make:()=>trackWav([{at,len:s.stems.frames/s.stems.rate,rate:s.stems.rate,bits:p.bits}],rate,frames,()=>slp(0))});}const old=!s.stems&&!!drone;if(old)list.push({label:'Drones and arps together',say:'recorded before each had its own track',file:base+'_Drones-together.wav',make:()=>trackWav([{at,len:drone.duration,buf:drone}],rate,frames,()=>slp(0))});if(bass&&audible(bass)){const v=voicesIn(s),keys=v.length?v:['synth'];for(const k of keys)list.push({label:k==='arp'?'Arp 1':'Synth',say:s.patch?.name||'',file:base+(k==='arp'?'_Arp-1-synth-sound.wav':'_Synth.wav'),make:async()=>{const buf=keys.length>1?await render(onlyVoice(s,k)):bass;return trackWav([{at,len:buf.duration,buf}],rate,frames,()=>slp(0));}});}return {list,base,old,title:name};}
  async function saveMix(kind){
    status('Making the file…');const peak=kind==='mix'?await measureMix():null;
    if(kind==='drone'&&!(await mixDrones()).length)throw Error('There are no drones in the song yet. Record some and tap ★ Keep.');
    if(kind==='bass'&&!(await mixBass()).buf)throw Error('There is no bass in the song yet. Accept a take first.');
    if(peak>.995&&!confirm('This mix is too loud in places and will distort. Save it anyway? Tap Cancel, then Make it safe, to fix it.')){status('Not saved.');return;}
    const file=await mixFile(kind),base=(folderName()||'song').replace(/\.[^.]+$/,'').replace(/[^\w.\- ]+/g,'-');
    download(file,base+{mix:'_final-mix',bass:'_synth-only',drone:'_drones-only',song:'_song-only'}[kind]+timeTag()+'.wav');
    status({mix:'Saved the final mix.',bass:'Saved the synth by itself, at its level in the mix.',drone:'Saved the drones, chords and beat together, at their level in the mix.',song:'Saved the song without your bass, at its level in the mix.'}[kind]);
  }
  async function mixFile(kind){
    const len=inputBuffer.length,rate=inputBuffer.sampleRate,head=wav(ctx.createBuffer(2,1,rate),0,1),bytes=new ArrayBuffer(44+len*4),d=new DataView(bytes);
    new Uint8Array(bytes).set(new Uint8Array(await head.arrayBuffer()).subarray(0,44));d.setUint32(4,36+len*4,true);d.setUint32(40,len*4,true);
    const out=new Int16Array(bytes,44),to16=v=>{const a=Math.abs(v);if(kind==='mix'&&a>.9)v=Math.sign(v)*(.9+.095*Math.tanh((a-.9)/.095));const x=v<-1?-1:v>1?1:v;return Math.round(x*(x<0?32768:32767));};
    await walkMix(kind,(l,r,n,start)=>{for(let i=0;i<n;i++){out[(start+i)*2]=to16(l[i]);out[(start+i)*2+1]=to16(r[i]);}});
    return new Blob([bytes],{type:'audio/wav'});
  }
  function openMix(){
    document.querySelector('[data-tab=takes]')?.click();
    const d=q('details[data-cat=mix]');d.open=true;requestAnimationFrame(()=>d.scrollIntoView({block:'start'}));
  }
  function quickKeep(){
    if(free)return freeStop('',true);
    if(free)return freeStop();
    if(decision)return passAction('keep');
    if(cycle?.take)return keep(cycle.take);
    if(session?.onePass){status(session.cycle?'Finish this first take, then keep it.':'This pass will play back before you choose Keep or Retake.');return;}
    if(session){
      tick();if(!session)return;
      const len=song.b-song.a,into=ctx.currentTime-session.passStart,playing=liveCurrent?.events.some(e=>e.type==='on');
      // Mid-loop with notes: mark this take and save all of it when the loop reaches C.
      // Just past A (under a second) or nothing played yet: the take you just finished is the one you meant.
      if(playing&&into>=Math.min(1,len*.25)&&into<len){
        session.keepNext=!session.keepNext;
        status(session.keepNext?'★ Keeping this whole take. It saves when the loop reaches C, in '+fmt(len-into)+' s. Keep playing.':'Keep canceled. This take stays in Recent.');
        renderTakes();return;
      }
      const previous=getTake(session.lastPlayed);
      if(previous){status('Keeping '+previous.name+', the take you just finished. Recording continues.');return keep(previous);}
      if(playing){session.keepNext=true;status('★ Keeping this take when the loop reaches C.');return;}
      status('Play a note first. Each trip from B to C is one take.');return;
    }
    return keep(getTake(reviewing?.id)||getTake(latestPerformance)||recent[0]||reviewTarget());
  }
  function markAtEnd(){
    if(session?.onePass){status('One take already stops at the loop end for review.');return;}
    if(!session){status('Start a loop or recording before marking a pass.');return;}
    session.keepNext=true;status('This played pass will save at the loop end or when you stop.');
  }
  function stopAudition(){
    stopPractice();
    const finished=reviewing?.finished;api.hushDrones?.(false);
    stopMix();reviewing=null;compareSequence++;analysisPlaylist=null;auditionId++;for(const n of auditionNodes){try{n.stop();}catch{}}auditionNodes=[];
    finished?.(true);
  }
  async function audition(t,patch=null,withGuitar=true,repeat=false,finished=null,skip=0,until=Infinity){
    if(!t)throw Error('Play a pass first.');
    stop();stopAudition();api.adjustments?.stop();
    const token=auditionId;
    reviewing={id:t.id,finished};
    try{
      const matching=withGuitar&&ofTrack(t.sourceKey);
      if(matching)await ready();else await openAudio();
      if(token!==auditionId)return;
      status('Preparing '+t.name+'…');
      const voiced=patch?await splitRender({...revoiceTake(t,patch),lead:t.lead,leadEvents:t.leadEvents}):null;
      const b=voiced?voiced.main:await getRendered(t),leadPart=repeat||skip>0?null:voiced?voiced.lead:await getLead(t),before=leadPart?leadPart.duration:0;
      const under=leadPart&&matching?await getUnder(t.start).catch(()=>null):null;
      const drone=true?await getExtras(t).catch(()=>null):null;
      if(token!==auditionId)return;
      // skip starts partway through; start stays the moment the take would have begun.
      const start=ctx.currentTime+.045+before-skip,length=Math.min(t.duration,b.duration,until);
      Object.assign(reviewing,{start,duration:length,repeat,lead:before-skip});
      const canMix=matching&&inputBuffer&&t.start+length<=inputBuffer.duration+.001;
      if(canMix){
        const from=t.start-before+skip,span=Math.min(length,inputBuffer.duration-t.start)+before-skip;
        // A take that is already in the song would sound twice, so the bass track sits out while it plays.
        const already=inSong(t);
        if(under&&!already){
          const rate=bassBuffer.sampleRate,first=Math.round(from*rate),n=Math.min(Math.round(span*rate),bassBuffer.length-first),part=ctx.createBuffer(bassBuffer.numberOfChannels,n,rate);
          for(let c=0;c<part.numberOfChannels;c++){const d=part.getChannelData(c);d.set(bassBuffer.getChannelData(c).subarray(first,first+n));fadeChannel(d,first,c,under,leadOnset(t));}
          auditionNodes.push(source(inputBuffer,start-before+skip,from,span,1,false,'song'),source(part,start-before,0,n/rate,partLevelAt(from)));
        }else if(already)auditionNodes.push(source(inputBuffer,start-before+skip,from,span,1,repeat,'song'));
        else auditionNodes.push(source(inputBuffer,start-before+skip,from,span,1,repeat));
      }
      if(leadPart)auditionNodes.push(source(leadPart,start-before,0,before));
      if(drone&&skip<drone.duration-.02){
        auditionNodes.push(source(drone,start+skip,skip,Math.max(.02,Math.min(drone.duration,length)-skip),1,repeat,'drone'));
        // One you are still holding steps aside, or you would hear it twice.
        api.hushDrones?.(true);
      }
      const audibleLength=repeat||t.droneOnly||until<t.duration?length:audibleFrames(b,t.duration)/b.sampleRate;
      const bass=source(b,start+skip,skip,Math.max(.05,audibleLength-skip),1,repeat);
      auditionNodes.push(bass);
      bass.addEventListener('ended',()=>{
        if(token===auditionId){reviewing=null;auditionNodes=[];api.hushDrones?.(false);status('Finished '+t.name+'.');finished?.();}
      },{once:true});
      status((repeat?'Repeating ':'Playing ')+t.name+(canMix?' with guitar.':withGuitar?' · bass solo (different backing).':' · bass solo.'));
    }catch(error){if(token!==auditionId)return;stopAudition();throw error;}
  }
  function decisionState(){
    return {mode:recordMode(),recording:!!session?.record,phase:decision?.phase||'',
      message:decision?.message||'',name:decision?.take?.name||''};
  }
  async function playDecision(choice){
    if(!choice.take||choice!==decision)return;
    const run=(choice.run||0)+1;choice.run=run;choice.phase='hearing';decisionChanged();
    const finished=()=>{
      if(choice!==decision||choice.run!==run||choice.phase!=='hearing')return;
      choice.phase='choose';choice.message='Keep '+choice.take.name+' or record another?';decisionChanged();
    };
    try{await audition(choice.take,null,true,false,finished);}
    catch(error){if(decision===choice&&choice.run===run){choice.phase='choose';choice.message='Playback unavailable. '+(error.message||'Try Hear again.');decisionChanged();}}
  }
  function clearDecision(){
    const old=decision;if(!old)return;
    decision=null;stopAudition();
    const t=old.take;if(t)saverClear(t.id);
    if(t&&!song.takes.some(stored=>stored.id===t.id)){
      noteTake({kind:'discard',take:t,live:livePassAudio.get(t.id)});
      recent=recent.filter(candidate=>candidate.id!==t.id);livePassAudio.delete(t.id);quickAudio.delete(t.id);renders.delete(t.id);
      if(reviewChoice===t.id)reviewChoice='';
      renderTakes();
    }
    decisionChanged();
  }
  async function passAction(action){
    const old=decision;
    if(!old||old.phase==='saving')return;
    if(action==='listen'){if(old.take)await playDecision(old);return;}
    if(action==='keep'){
      if(!old.take||old.phase!=='choose')return;
      old.phase='saving';stopAudition();old.message='Saving '+old.take.name+'…';decisionChanged();
      await keep(old.take);
      if(decision!==old)return;
      if(song.takes.some(t=>t.id===old.take.id)){
        latestPerformance=old.take.id;clearDecision();
      }else{
        old.phase='choose';old.message='Could not save this pass. Try Keep again or exit to discard it.';decisionChanged();
      }
      return;
    }
    clearDecision();
    if(action==='retake'&&ofTrack(old.region.sourceKey)){
      setRegion(old.region.a,old.region.b);again=true;await start(true);
    }
  }
  function stopFullPlayback(){
    const preview=fullPlayback;if(!preview)return;
    fullPlayback=null;clearInterval(preview.timer);
    for(const node of preview.nodes){try{node.stop();}catch{}}
    api.showCount?.('');q('[data-clock]').textContent='STOP';draw();
  }
  async function playFromBeginning(countFirst){
    stop();stopAudition();
    const request=++startRequest;await ready();if(request!==startRequest)return;
    const firstCount=countFirst&&countMode()==='both',firstBeat=ctx.currentTime+.045;
    const origin=firstBeat+(firstCount?song.meter*60/song.bpm:0);
    const backing=source(inputBuffer,origin,0,trackLength);
    followed='';const preview={origin,passStart:origin,firstCount,gap:0,nodes:[backing,...(firstCount&&!silentCount()?metronome(firstBeat):[])]};
    fullPlayback=preview;
    const update=()=>{
      if(fullPlayback!==preview)return;
      const cue=countStatus();showCue(cue);
      q('[data-clock]').textContent=cue.count?'PLAY count '+cue.count:'PLAY '+fmt(fullHead())+' s';followKey(fullHead());draw();
    };
    preview.timer=setInterval(update,100);update();
    backing.addEventListener('ended',()=>{if(fullPlayback===preview)stopFullPlayback();},{once:true});
    status('Playing the song from its beginning.');
  }
  async function restartTrack(fromStart=false){
    if(session&&inEar(session)>=session.passStart+(song.b-song.a))tick();
    if(decision){
      if(decision.phase==='saving')return;
      if(decision.take)await playDecision(decision);else await passAction('retake');
      return;
    }
    if(cycle?.phase==='play'){await cycleHear();return;}
    if(session?.fix){const {base,a,b,back}=session.fix;stop();await fixSpot(base,a,b,back);return;}
    const previous=session,wasPlaying=!!(previous||fullPlayback),previousPunch=punch;
    stopFullPlayback();
    if(previous){
      // Discard only this unfinished attempt. Completed and saved passes keep their identities.
      finishTransport();
      if(previous.record){if(api.endSinglePass)api.endSinglePass();else liveEngine?.mute();}
      punch=previousPunch;
    }
    if(fromStart&&!previous?.record){await playFromBeginning(!wasPlaying);return;}
    await start(!!previous?.record,previous?.automationBase||null,wasPlaying&&!previous?.record);
  }
  function reviewState(){
    const target=reviewTarget();
    return {keeping:!!session?.keepNext,recordingTake:session?.record?session.number:0,canUndoTake:takeHistory.undo.length>0,list:reviewList,choice:reviewChoice,target:target?.name||'',active:!!reviewing,
      available:!!target||!!session?.record||!!liveCurrent?.events.length,saving:saving.size>0,repeat:repeatTake,withGuitar:reviewWithGuitar};
  }
  function getBassLine(){
    const active=reviewing||analysisPlaylist;
    const take=active?getTake(active.id):reviewTarget();
    if(!take)return {message:analysisPlaylist?'The analysis guide is playing. Choose a recorded take to see its notes.':'Record a pass or select a take in Takes to see your bass line.'};
    if(!ofTrack(take.sourceKey))return {message:'This take belongs to another track. Select a take recorded with this guitar.'};
    let playhead=null;
    const anchor=reviewing?.start??analysisPlaylist?.anchor;
    if(Number.isFinite(anchor)&&ctx){
      const span=reviewing?.duration??take.duration;
      const elapsed=ctx.currentTime-anchor;
      if(elapsed>=0&&span>0)playhead=take.start+(reviewing?.repeat||analysisPlaylist?elapsed%span:Math.min(elapsed,span));
    }
    return {take,playhead,auditioning:!!active};
  }
  async function toggleBassLineAudio(){
    if(reviewing||analysisPlaylist){stopAudition();return;}
    if(!getBassLine().take)return;
    await hearTake();
  }
  async function hearTake(){
    if(!isAuditioning())letGoToPlay();
    if(session?.onePass){status('This take will play automatically at the end of the selection.');return;}
    if(decision){
      if(reviewing)stopAudition();else if(decision.take)await passAction('listen');
      return;
    }
    if(reviewing){stopAudition();status('Take playback stopped.');return;}
    // Finalizing the current pass first also skips a silent partial after a loop wrap.
    if(session)stop();
    const target=reviewTarget();
    if(!target)throw Error('No recorded notes yet. Tap Rec and play a phrase.');
    focused=target.id;selectedNote=0;renderTakes();
    await audition(target,null,reviewWithGuitar,repeatTake);
  }
  async function configureReview(choice,repeat,withGuitar){
    const take=choice?getTake(choice):null;
    if(choice&&!take)throw Error('That recent take is no longer available.');
    reviewChoice=choice;repeatTake=repeat;reviewWithGuitar=withGuitar;
    const target=reviewTarget();
    if(target&&focused!==target.id){focused=target.id;selectedNote=0;renderTakes();}
    if(reviewing&&target)await audition(target,null,withGuitar,repeat);
  }
  function version(t,suffix,changes={}){
    const n={...clone(t),...changes,id:UID(),name:(t.name.slice(0,60)+' · '+suffix).slice(0,100)};
    keep(n);reviewChoice=n.id;return n;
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
    takeById.clear();for(const t of all)takeById.set(t.id,t);
    if(reviewChoice&&!getTake(reviewChoice))reviewChoice='';
    const keptNumber=new Map(song.takes.map((t,i)=>[t.id,i+1]));
    reviewList=all.map(t=>({id:t.id,label:(keptNumber.has(t.id)?'★ '+(/ · take \d/.test(t.name)?'':'Take '+keptNumber.get(t.id)+' · '):'↺ ')+mark(t)+t.name}));
    const name=t=>safe(t.name);
    q('[data-takes]').innerHTML=all.length?reviewList.map(t=>'<option value="'+safe(t.id)+'">'+safe(t.label)+'</option>').join(''):'<option value="">No passes yet</option>';
    if(!getTake(focused))focused=all[0]?.id||'';q('[data-takes]').value=focused;
    const previous=q('[data-donor]').value,donors=all.filter(t=>t.id!==focused);
    q('[data-donor]').innerHTML=donors.length?donors.map(t=>'<option value="'+safe(t.id)+'">'+name(t)+'</option>').join(''):'<option value="">Need a second pass</option>';
    if(donors.some(t=>t.id===previous))q('[data-donor]').value=previous;
    renderSections();renderFolders();syncRecent();if(mixOpen())mixChanged();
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
    for(const e of actions){if(e===note.on){e.t=next;delete e.late;e.midi=pitch;e.ghost=q('[data-note-ghost]').checked;e.accent=q('[data-note-accent]').checked;e.id=targetID;}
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
  // The drones, chords and beat heard during a take, as audio aligned with the take's start.
  async function extrasBlobOf(t){const p=extrasPassAudio.get(t.id);const b=p?await p:null;if(b)return b;return t.extras?await store('get','extras:'+t.id).catch(()=>null):null;}
  const extrasBuffers=new Map();
  async function getExtras(t){
    if(extrasBuffers.has(t.id))return extrasBuffers.get(t.id);
    const blob=await extrasBlobOf(t);const buf=blob?await ctx.decodeAudioData(await blob.arrayBuffer()).catch(()=>null):null;
    if(buf){extrasBuffers.set(t.id,buf);if(extrasBuffers.size>16)extrasBuffers.delete(extrasBuffers.keys().next().value);}
    return buf;
  }
  async function getLive(t){
    if(!t)return null;return await livePassAudio.get(t.id)||await store('get','live:'+t.id).catch(()=>null)||await store('get','audio:'+t.id).catch(()=>null);
  }
  async function liveOriginal(){
    const t=current(),blob=await getLive(t);if(!blob)throw Error('No live original for this version. Use the rendered WAV, or select its source pass.');
    await ready();stop();stopAudition();const token=auditionId;
    const b=await ctx.decodeAudioData(await blob.arrayBuffer());if(token!==auditionId)return;
    const t0=ctx.currentTime+.04;if(ofTrack(t.sourceKey))auditionNodes.push(source(inputBuffer,t0,t.start,t.duration));
    const bass=source(b,t0,0,b.duration);auditionNodes.push(bass);
    reviewing={id:t.id,start:t0,duration:t.duration,repeat:false};
    bass.addEventListener('ended',()=>{if(token===auditionId)reviewing=null;},{once:true});
    status('Playing original capture.');
  }
  async function packProject(){
    if(session?.record||free)throw Error('Stop recording first.');
    stop();await ready();await pendingBackup;const json={format:'phase-salvage-project',version:1,song:clone(song),voice:clone(api.getPatch()),settings:api.getSettings?.(),sounds:api.getSounds?.(),audio:{},live:{},extras:{},source:null};
    if(backingBlob)json.source=await readAsDataURL(backingBlob);
    json.tracks=2;json.song.origKey=originalKey(song);if(bassBuffer)json.bass=await readAsDataURL(wav(bassBuffer,0,bassBuffer.length));
    for(const t of song.takes){
      const live=await getLive(t);if(live)json.live[t.id]=await readAsDataURL(live);
      const ex=await extrasBlobOf(t);if(ex)json.extras[t.id]=await readAsDataURL(ex);
      const b=originalAudio.get(t.id)||await store('get','audio:'+t.id).catch(()=>null);
      if(b)json.audio[t.id]=await readAsDataURL(b);else {const buf=await getRendered(t);json.audio[t.id]=await readAsDataURL(wav(buf,0,audibleFrames(buf,t.duration)));}
    }
    for(const id of droneKept())if(!json.extras[id]){const blob=await store('get','extras:'+id).catch(()=>null);if(blob)json.extras[id]=await readAsDataURL(blob);}
    return json;
  }
  async function takeBackup(){
    download(new Blob([JSON.stringify(await packProject())],{type:'application/json'}),'Phase-Salvage.project.json');
    status('Project exported with backing, kept performances and rendered audio.');
  }
  async function restoreProject(file){
    if(session?.record||free)throw Error('Stop recording first.');
    const data=file.project||JSON.parse(await file.text());
    if(data.format!=='phase-salvage-project'||data.version!==1||!Array.isArray(data.song?.takes)||!Array.isArray(data.song.regions)||
      ![data.song.a,data.song.b,data.song.bpm,data.song.meter].every(Number.isFinite)||data.song.b<=data.song.a||
      data.song.takes.some(t=>typeof t.id!=='string'||!Array.isArray(t.events)||!Array.isArray(t.patch?.layers)||!Number.isFinite(t.duration)||t.duration<=0))throw Error('Unsupported project file.');
    const token=++gen;await openAudio();
    // Backups from before v0.7.0 hold one finished mix, which becomes the song track.
    if(data.tracks!==2)data.song.origKey=data.song.sourceKey;
    if(!data.source&&originalKey(data.song)!=='demo')throw Error('This project is missing its backing audio.');
    const blob=data.source?decodeDataURL(data.source):null,buffer=blob?await ctx.decodeAudioData(await blob.arrayBuffer()):demo(ctx);
    if(data.tracks===2&&!data.bass&&data.song.sourceKey!==originalKey(data.song))throw Error('This project is missing its bass track.');
    const bassBlob=data.tracks===2&&data.bass?decodeDataURL(data.bass):null,bassTrack=bassBlob?await decodeAt(bassBlob,buffer.sampleRate):null;
    const lives=Object.entries(data.live||{}).map(([id,raw])=>[id,decodeDataURL(raw)]);
    const extrasList=Object.entries(data.extras||{}).map(([id,raw])=>[id,decodeDataURL(raw)]);
    const audios=Object.entries(data.audio||{}).map(([id,raw])=>[id,decodeDataURL(raw)]);
    if(token!==gen)return;clearDecision();stop();stopAudition();await pendingBackup;if(token!==gen)return;
    await flushSave().catch(()=>{});await putAway();cycle=null;recentReady=false;
    song=data.song;song.folderId=UID();song.folderName=(data.song.folderName||data.song.name||'Restored project').slice(0,80);ensureSectionIds();song.duration=buffer.duration;backingBlob=blob;inputBuffer=buffer;bassBuffer=bassTrack;trackLength=buffer.duration;zoomStart=0;zoomEnd=trackLength;overview=peaks(buffer);resetAnalysis();matchA=matchB=null;
    recent=[];focused='';latestPerformance='';reviewChoice='';renders.clear();renderSizes.clear();quickAudio.clear();originalAudio.clear();
    if(blob){await store('put','source:'+originalKey(song),blob);storedSources.add(originalKey(song));}
    if(bassBlob)await store('put','bass:'+song.sourceKey,bassBlob);
    delete song.under;
    livePassAudio.clear();for(const [id,ba] of lives){livePassAudio.set(id,Promise.resolve(ba));await store('put','live:'+id,ba);}
    for(const [id,ba] of audios){originalAudio.set(id,ba);await store('put','audio:'+id,ba);}
    extrasPassAudio.clear();extrasBuffers.clear();droneBuffers.clear();for(const [id,ba] of extrasList){await store('put','extras:'+id,ba);}
    if(data.sounds)try{api.wearSounds?.(data.sounds);}catch{/* an older copy */}
    if(data.voice)api.setPatch(data.voice);api.restoreSettings?.(data.settings);api.setTempo?.(quarterTempo(song));recentReady=true;renderTakes();refreshInputs();draw();scheduleSave();renderFolders();status('Project restored as the folder "'+folderName()+'".');
  }
  async function loadTrack(file,quiet=false,kept=''){
    const token=++gen;await openAudio(true);status('Decoding '+file.name+'…');
    const b=opened?.file===file?opened.buffer:await ctx.decodeAudioData(await file.arrayBuffer());opened=null;if(token!==gen)return;
    clearDecision();stop();stopAudition();cycle=null;delete song.rollMark;if(song.rollFrom==='mark')delete song.rollFrom;inputBuffer=b;bassBuffer=null;delete song.origKey;delete song.under;delete song.mixTrim;trackLength=b.duration;overview=peaks(b);backingBlob=file;
    song.name=file.name;song.sourceKey=UID();song.duration=trackLength;song.regions=[];song.downbeat=0;delete song.keyMap;delete song.lineage;delete song.bounceHistory;delete song.baseName;delete song.structureFound;delete song.structure;delete song.gridSource;song.bounces=0;zoomStart=0;zoomEnd=trackLength;resetAnalysis();renderKeyMap();
    setRegion(0,trackLength);
    const key=song.sourceKey;
    try{
      await store('put','source:'+key,file);storedSources.add(key);
      if(token===gen)scheduleSave();
    }catch{
      if(token===gen)status('Backing loaded in this session. Keep take can retry device storage.');
    }
    if(token===gen&&!quiet)void showAnalyzer(file.name,kept);
  }
  async function showAnalyzer(name,kept=''){
    const d=q('details[data-cat=analyze]');if(d){d.open=true;requestAnimationFrame(()=>d.scrollIntoView({block:'start',behavior:'smooth'}));}
    const mine=song.sourceKey,fresh=()=>{if(song.sourceKey!==mine||!api.cleanSlate?.(folderName()||name,kept))return;if(fit){fit.original=clone(api.getPatch());if(fit.recipes?.length)fitPanel(false);}};
    try{await analysis(true);const n=song.keyMap?.length||0;fresh();status('Loaded '+name+' and analyzed it'+(n>1?': '+n+' key areas found':'')+'. The loop is the whole track ('+fmt(trackLength)+' s). Tap a key, a key-change part or a bass setting below.');}
    catch(error){fresh();status('Loaded '+name+'. '+(error?.message||'Analysis is unavailable.')+' Tap Analyze track to try again.');}
  }
  function currentDemoTake(){
    const d=song.b-song.a,unit=Math.min(60/song.bpm,d/4),events=[];
    const key=fit?.analysis.keys[0],root=key?36+key.root:40;
    [0,.5,1,1.85,3].forEach((step,i)=>{const t=unit*step,m=root+[0,0,homeThird(key?.scale||'minor'),5,7][i];if(t<d){events.push({type:'on',id:'fit'+i,t,midi:m},{type:'off',id:'fit'+i,t:Math.min(d,t+unit*.38)});}});
    return {id:['guide',song.sourceKey,song.a,song.b,root,unit,key?.scale].join('/'),patch:clone(api.getPatch()),name:'Guide phrase',duration:d,start:song.a,sourceKey:song.sourceKey,events:sorted(events)};
  }
  function applyFit(){
    if(!fit)return;const result=clone(fit.original);
    root.querySelectorAll('[data-tweak]').forEach(c=>{if(c.checked){const v=fit.changes[+c.dataset.tweak];result.layers[v.layer][v.key]=clone(v.value);}});
    result.name=fit.recipe!=null?fit.recipes[fit.recipe].role+' · '+fit.recipes[fit.recipe].voice:
      (fit.original.name||'Custom')+' · '+(fit.explore?'Explore':'Fitted');
    return result;
  }
  function fitPanel(explore=false,recipeIndex=null){
    if(!fit?.analysis)throw Error('Analyze the loop or track first.');
    const original=fit.original,changes=[],tweak=(layer,key,value)=>{const from=original.layers[layer]?.[key];if(from==null||value===from)return;changes.push({layer,key,value,from});};
    const crowded=fit.analysis.low>.35;
    if(recipeIndex!=null){
      const recipe=fit.recipes[recipeIndex],factory=presets.find(v=>v.name===recipe.voice);
      const target={...factory,...recipe.settings};
      if(!q('[data-lock="0"]').checked){
        for(const key of Object.keys(target)){
          if(['name','solo','enabled','pedals','offset','level','pan'].includes(key))continue;
          tweak(0,key,target[key]);
        }
        tweak(0,'enabled',true);
      }
    }else original.layers.forEach((v,i)=>{
      if(q('[data-lock="'+i+'"]').checked||v.enabled===false)return;
      tweak(i,'release',Math.max(.03,+(v.release*(crowded?.55:.8)).toFixed(3)));
      tweak(i,'cutoff',Math.round(clamp(v.cutoff*(fit.analysis.high>.25?.8:1.25),90,14500)));
      if(i===1)tweak(i,'level',+(v.level*.8).toFixed(2));
      if(explore){tweak(i,'offset',clamp(v.offset+(i===0?-12:12),-48,48));
        if(i===1){tweak(i,'waveform',v.waveform==='triangle'?'sawtooth':'triangle');}}});
    fit.changes=changes;fit.explore=explore;fit.recipe=recipeIndex;
    for(const button of root.querySelectorAll('[data-recipe]'))button.setAttribute('aria-pressed',String(+button.dataset.recipe===recipeIndex));
    q('[data-fit-name]').textContent=recipeIndex!=null?fit.recipes[recipeIndex].role+' · '+fit.recipes[recipeIndex].voice:
      (explore?'Explore':'Fitted')+' · '+(original.name||'Custom voice');
    q('[data-tweaks]').innerHTML=changes.map((v,i)=>'<label><input type="checkbox" data-tweak="'+i+'" checked> '+(v.layer?'B':'A')+' '+safe(v.key)+' · '+safe(v.from)+' → '+safe(v.value)+'</label>').join(' ')||'Unlock a layer to try adjustments.';
  }
  async function compareFit(which){
    if(!fit)throw Error('Analyze first.');await ready();stop();
    const selected=current();
    const take=selected&&ofTrack(selected.sourceKey)&&Math.abs(selected.start-song.a)<.02&&Math.abs(selected.duration-(song.b-song.a))<.02?selected:currentDemoTake();
    const patch=which==='original'?fit.original:applyFit();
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
      src.connect(g).connect(buf===inputBuffer?backingDestination():takeDestination());src.start(when,from+offset);src._gain=g;src.onended=()=>{g.disconnect();src.disconnect();};return src;};
    if(!same){stopAudition();analysisPlaylist={id:take.id,anchor};
      if(ofTrack(take.sourceKey)&&take.start+length<=inputBuffer.duration+.01)auditionNodes.push(loopSrc(inputBuffer,take.start,1));}
    if(analysisPlaylist.voice){const old=analysisPlaylist.voice;old._gain.gain.setTargetAtTime(0,when,.004);old.stop(when+.025);auditionNodes=auditionNodes.filter(n=>n!==old);}
    const voice=loopSrc(buffer,0,level);analysisPlaylist.voice=voice;auditionNodes.push(voice);
    status((which==='original'?'Original':'Fitted')+' · same loop, matched audition level.');
  }
  /* ---------- key changes: the key of each part of the track, and pads that follow them ---------- */
  const sameKeySet=(x,y)=>!!x&&!!y&&(x.scale==='major'?x.root:(x.root+3)%12)===(y.scale==='major'?y.root:(y.root+3)%12);
  const keyName=k=>noteName(k.root)+' '+k.scale;
  async function findKeyChanges(buffer,run,bpm){
    const bar=60/(bpm||song.bpm)*song.meter,seg=clamp(bar*8,10,30),segs=[];
    for(let t=0;t<trackLength-.5;t+=seg){
      const e=Math.min(trackLength,t+seg);segs.push({a:t,b:e,k:analyze(buffer,t,e,song.meter,{rhythm:false}).keys[0]||null});
      await slp(0);if(run!==analysisRun||buffer!==inputBuffer)return null;
    }
    // A lone part that disagrees with matching neighbours is noise, not a key change.
    for(let i=1;i<segs.length-1;i++)if(!sameKeySet(segs[i].k,segs[i-1].k)&&sameKeySet(segs[i-1].k,segs[i+1].k))segs[i].k=segs[i-1].k;
    const out=[];
    for(const x of segs){const k=x.k||out.at(-1)?.k||null,last=out.at(-1);
      if(last&&(sameKeySet(last.k,k)||!k))last.b=x.b;else if(last&&!last.k){last.k=k;last.b=x.b;}else out.push({a:x.a,b:x.b,k});}
    return out.filter(r=>r.k).map(r=>({a:r.a,b:r.b,root:r.k.root,scale:r.k.scale}));
  }
  function renderKeyMap(){
    const map=Array.isArray(song.keyMap)?song.keyMap:[];
    if(!q('[data-keymap]')&&map.length)q('[data-results]').insertAdjacentHTML('beforeend','<div data-keymap></div>');
    const box=q('[data-keymap]');if(!box)return;
    if(!map.length){box.innerHTML='';return;}
    box.innerHTML=map.length===1?'<p>One key all the way through: <b>'+safe(keyName(map[0]))+'</b>. '+btn('keyseg','Set pads to '+safe(keyName(map[0])),'data-i="0"')+'</p>':
      '<p><b>Key changes</b> · tap a part to switch the pads to its key.</p><div class="tape-keymap">'+map.map((r,i)=>'<span>'+btn('keyseg',clock(r.a)+'–'+clock(r.b)+' · '+safe(keyName(r)),'data-i="'+i+'"')+btn('keyloop','⟲','data-i="'+i+'" aria-label="Loop '+clock(r.a)+' to '+clock(r.b)+'"')+'</span>').join('')+'</div>'+
      '<label><input type="checkbox" data-set="keyFollow"'+(song.keyFollow?' checked':'')+'> Follow key changes while playing: the pads switch key on their own</label>';
  }
  let followed='';
  function followKey(t){
    if(!song.keyFollow||!Array.isArray(song.keyMap)||song.keyMap.length<2||!Number.isFinite(t))return;
    const r=song.keyMap.find(x=>t>=x.a-.05&&t<x.b);if(!r)return;const id=r.root+r.scale;
    if(id!==followed){followed=id;api.key?.(r.root,r.scale);api.status?.('Key change: pads now in '+keyName(r)+'.');}
  }
  let analysisRun=0;
  function resetAnalysis(){
    ++analysisRun;fit=null;fitBuffers.clear();if(q('[data-keymap]'))q('[data-keymap]').innerHTML='';if(q('[data-structure]'))q('[data-structure]').remove();
    q('[data-results]').textContent='Analyze a recording to estimate its pulse, key and bass settings.';
    q('[data-tweaks]').replaceChildren();q('[data-fit-name]').textContent='';
    q('[data-fit-tools]').hidden=true;
  }
  // The bass voices to choose from: every bass, artist study and pluck in the app.
  const bassVoices=()=>presets.filter(v=>!isRetired(v.name)&&voiceFamily(v.name)!=='Drums & effects');
  const legendOf=c=>Object.entries(BASS_LEGENDS).find(([k])=>k.endsWith('· '+c.voice))?.[1]||{'Worrell · Stacked Moogs':BASS_LEGENDS['Stand out · Rubber Bass'],'Kashif · Round Minimoog':BASS_LEGENDS['Fill · Round Bass'],'Moroder · Offbeat Echo':BASS_LEGENDS['Fill · Wood Pluck'],'TONTO · Bass Under Clav':BASS_LEGENDS['Blend · Round Bass']}[c.voice]||null;
  function bassIdeas(heardIt,fresh=false){
    if(!heardIt)return [];const all=bassVoices();let seen=song.bassSeen||{};if(all.filter(v=>!seen[v.name]).length<4&&fresh)seen={};
    let recent=[];try{recent=JSON.parse(localStorage.getItem('phase:bass-recent'))||[];}catch{}
    const list=suggestBass(heardIt,all,{seen,recent,fresh});for(const c of list){c.legend=legendOf(c);seen[c.voice]=(seen[c.voice]||0)+1;}
    song.bassSeen=seen;scheduleSave();try{localStorage.setItem('phase:bass-recent',JSON.stringify([...list.map(c=>c.voice),...recent].slice(0,8)));}catch{}return list;
  }
  const recipeCards=(recipes,heardIt)=>recipes.length?'<p class="heard-song">'+safe(tellSong(heardIt))+'</p><p>Sound ideas for this song · tap one and your sound switches to it right away. '+btn('more-bass','🎲 Show me others')+' '+btn('my-sound','↺ My original sound')+'</p>'+
      '<div class="tape-recipes">'+recipes.map((c,i)=>'<div>'+btn('rec-preset',safe(c.role+' · '+c.voice),'data-recipe="'+i+'" aria-pressed="false"')+
      '<small>'+safe(c.why)+'</small>'+(c.legend?'<small class="tape-legend"><b>Legend: '+safe(c.legend.who)+'.</b> '+safe(c.legend.text)+' Listen for '+safe(c.legend.listen)+'.</small>':'')+'<small>'+c.settings.cutoff+' Hz cutoff · '+Math.round(c.settings.subMix*100)+'% sub · '+Math.round(c.settings.release*1000)+' ms release</small></div>').join('')+'</div>':'<p>No audible signal to fit in this section.</p>';
  // The sound ideas, one after another on the bar at the bottom.
  function auditionBass(){
    const f=fit;if(!f?.recipes?.length)return;if(api.suggest){api.suggest('synth',true);return;}const tap=op=>root.querySelector('[data-r="'+op+'"]')?.click();
    api.audition?.({items:f.recipes.map(c=>({name:c.voice,why:c.role+' · '+c.why})),wear(i){root.querySelector('[data-recipe="'+i+'"]')?.click();setTimeout(()=>api.playPhrase?.(),60);},back(){tap('my-sound');},keep(i){status(f.recipes[i].voice+' is on. 💾 saves it for good.');}});
  }
  async function analysis(whole){
    await ready(true);const run=++analysisRun,buffer=inputBuffer;
    const a=whole?0:song.a,b=whole?trackLength:song.b,meter=song.note===8?Math.max(2,Math.round(song.meter/2)):song.meter;
    status('Analyzing the rhythm, notes and tone…');await slp(25);
    if(run!==analysisRun||buffer!==inputBuffer)return;
    const result=analyze(buffer,a,b,meter);await slp(0);if(run!==analysisRun||buffer!==inputBuffer)return;
    const heardIt=result.audible?hearSong(buffer,a,b,{bpm:result.rhythm?.bpm||song.bpm,root:result.keys[0]?.root??api.getKey?.().root??4}):null,recipes=bassIdeas(heardIt);
    stopAudition();
    fit={original:clone(api.getPatch()),analysis:result,recipes,heard:heardIt,changes:[],explore:false,whole};
    const r=result.rhythm;
    let rhythm='No steady pulse found here. Set the BPM and first downbeat below by ear.';
    if(r){
      rhythm='Estimated '+r.bpm+' BPM · '+r.meter+' beats/bar assumed · '+(r.accentClear?'likely downbeat':'first aligned beat used as downbeat')+' at '+fmt(r.downbeat)+' s. ';
      if(!whole)rhythm+='Applying makes this downbeat bar 1 of the track. ';
      rhythm+=btn('apply-grid','Apply estimated grid');
    }
    const keys=result.keys.length?'<p>Suggested keys · tap one to set the pads to it.</p>'+
      result.keys.map(k=>btn('key',safe(noteName(k.root)+' '+k.scale),'data-key="'+k.root+'" data-scale="'+k.scale+'"')).join(' '):
      '<p>No clear key here. Try a longer section with more pitched notes.</p>';
    const choices='<div data-choices>'+recipeCards(recipes,heardIt)+'</div>';
    q('[data-results]').innerHTML='<strong>'+(whole?'Track':'Loop')+' · '+fmt(a)+'–'+fmt(b)+' s</strong><p>'+rhythm+'</p>'+keys+'<div data-keymap></div>'+(whole?'<div data-structure></div>':'')+choices;
    if(!whole)renderKeyMap();
    q('[data-fit-tools]').hidden=!recipes.length;
    if(recipes.length){fitPanel(false);if(!quietIdeas)auditionBass();}
    status('Analysis complete. The current grid and sound stay active until you choose a change.');
    if(whole){q('[data-keymap]').innerHTML='<p>Looking for key changes…</p>';const map=await findKeyChanges(buffer,run,r?.bpm);
      if(map&&run===analysisRun){song.keyMap=map;scheduleSave();renderKeyMap();if(map.length>1)status('Analysis complete: '+map.length+' key areas found. Tap one to switch the pads, or turn on Follow key changes.');}
      if(run!==analysisRun||buffer!==inputBuffer)return;
      const box=q('[data-structure]');if(box)box.innerHTML='<p>Finding the song’s parts…</p>';await slp(0);
      const g=song.gridSource==='hand'||!r?{bpm:song.bpm,meter:song.meter,downbeat:song.downbeat}:{bpm:r.bpm,meter:r.meter,downbeat:r.downbeat};
      try{const found=songStructure(buffer,{...g,keyMap:song.keyMap||[],fixed:song.gridSource==='hand'});if(run!==analysisRun)return;
        song.structureFound={sections:found.sections,grid:found.grid,reason:found.reason};scheduleSave();}
      catch(e){song.structureFound={sections:[],reason:'Could not find the song’s parts here.'};}
      renderStructure();}
  }
  const row=(...x)=>'<div class="tape-row">'+x.join(' ')+'</div>';
  const number=(key,label,step,min,max)=>'<label>'+label+' <input type="number" data-set="'+key+'" step="'+step+'" min="'+min+'" max="'+max+'"></label>';
  const section=(name,parts,open=false)=>'<details '+(open?'open':'')+'><summary>'+name+'</summary>'+parts.join('')+'</details>';
  const cat=(id,name,parts,open=false)=>'<details data-cat="'+id+'" '+(open?'open':'')+'><summary>'+name+'</summary>'+parts.join('')+'</details>';
  const audioTypes='audio/*,.wav,.mp3,.m4a,.aiff,.flac';
  root.innerHTML='<div class="tape-panel"><header><h2>Loop deck</h2><strong data-name></strong> <output data-clock>STOP</output> <small data-saved></small></header>'+
    row(btn('play','▶ Loop'),btn('rec','● Rec'),btn('stop','■ Stop'),btn('keep','★ Keep'),btn('approve','✓ Approve'),btn('take-undo','↶ Undo'))+
    '<p class="tape-explain" data-take-len></p>'+
    '<canvas width="960" height="80" data-wave aria-label="Loop start and end handles; use the numeric inputs in Loop & recording setup for keyboard access"></canvas>'+
    '<div class="tape-map" data-map aria-label="Sections along the song. Tap one to loop it."></div>'+
    '<p data-feedback role="status"></p>'+
    cat('folder','Song folder <small data-folder-sum></small>',[
      '<p>A folder holds one song: its guitar track, its sections and every take you keep.</p>',
      row('<label>Open <select data-folders aria-label="Song folders"></select></label>'),
      row('<input data-folder-name placeholder="Folder name" aria-label="Folder name" maxlength="80">',btn('song-new','♫ Make a song from scratch'),btn('ideas','💡 Free play and ideas'),btn('folder-new','＋ New folder'),btn('folder-rename','Rename this folder')),
      '<label>New folder from a song file <input type="file" accept="'+audioTypes+'" data-new-track></label>',
      '<label>Replace this folder’s guitar track <input type="file" accept="'+audioTypes+'" data-track></label>',
      row(btn('folder-clear','Clear this folder’s takes','class="tape-danger"'),btn('folder-delete','Delete this folder','class="tape-danger"')),
      row(btn('backup','Download this folder as a project'),'<label>Restore a project (opens as a new folder) <input type="file" accept=".json" data-backup></label>'),
      row(btn('erase-all','Erase everything and start fresh','class="tape-danger"'))])+
    cat('analyze','Analyze &amp; fit <small>tempo, key and bass settings</small>',[
      '<p>When you load a song file, the whole track is analyzed here automatically. Tap a key or a key-change part and the pads move to it. Tap a bass setting and your sound switches to it.</p>',
      row(btn('analyze-track','Analyze track'),btn('analyze-loop','Analyze loop')),
      '<div data-results>Analyze a recording to estimate its pulse, key and bass settings.</div>',
      '<div data-fit-tools hidden>'+row('<label><input data-lock="0" type="checkbox"> Lock A</label>','<label><input data-lock="1" type="checkbox"> Lock B</label>',btn('fit','Fit'),btn('explore','Explore'))+
      '<p data-fit-name></p><div data-tweaks></div>'+row(btn('original','Hear original'),btn('fitted','Hear fitted'),btn('stop','Stop comparison'),btn('load-fit','Open in Build'))+'</div>'])+
    cat('sections','Sections &amp; whole song <small data-song-sum></small>',[
      '<p>A section is one part of the song you practise. Keep a take and it files itself under its section. The first take you keep there becomes the section’s take. Change it in the list.</p>',
      row(btn('sec-prev','◂ Previous section'),btn('sec-next','Next section ▸'),btn('sec-whole','Whole track')),
      row(btn('struct-cut','✂ Cut song into parts'),btn('struct-free','〰 Free form')),
      row('<label>From bar <input data-bar-from type="number" min="1" step="1" value="1"></label>',
        '<label>Through bar <input data-bar-through type="number" min="1" step="1" value="1"></label>',btn('loop-bars','Loop bars')),
      row('<input data-region-name placeholder="Section name" aria-label="Section name" maxlength="100">',btn('region','Save loop as section'),btn('sec-rename','Rename this section')),
      '<div class="tape-secs" data-sections></div>',
      row('<label><input type="checkbox" data-set="leadIn"> Lead in: before each recording, play from the start of the last part, with its take</label>'),
      row(btn('replay','Replay my takes'),btn('song-play','▶ Hear it all'),btn('song-lead','▶ From the previous section'),btn('stop','■ Stop')),
      row(btn('mix-parts','🎚 Every part, its own WAV'),btn('open-mix','Final mix &amp; save ›'),btn('bounce-undo','↶ Undo bounce')),
      row('<label>Keep earlier versions <select data-set="keepBounces"><option value="2">last 2</option><option value="5">last 5</option><option value="all">all</option></select></label>'),
      '<p class="tape-explain">✓ Approve mixes the take you are happy with into the song as NAME-take-01, -02… and moves the loop on to the next part. Repeat until the end of the song.</p>'],true)+
    cat('mix','Final mix <small>levels and saving</small>',[
      '<p>The song, your synth and your drones are on separate tracks. The synth’s own volume is in 🎚 Mix. What you hear here is what gets saved.</p>',
      '<label class="mix-row"><span>Song</span><input type="range" min="0" max="100" step="1" data-mix="song" aria-label="Song level"><output></output></label>',
      '<label class="mix-row mix-drone"><span>Drones</span><input type="range" min="0" max="200" step="1" data-mix="drone" aria-label="Drone level"><output></output></label>',
      '<div class="mix-player">'+btn('mix-play','▶ Play the mix')+'<input type="range" min="0" max="1" step=".01" value="0" data-mix-seek aria-label="Position in the mix"><output></output></div>',
      '<div class="mix-meter" aria-hidden="true"><i data-mix-live></i></div>',
      '<div class="mix-safe"><output data-mix-peak>Checking the level…</output>'+btn('mix-safe','Make it safe','hidden')+'</div>',
      '<div class="cut-box"><h4>✂ Final cut <small>fits the bass into your recording</small></h4>'+row(btn('cut-hear','🎧 Listen and set it for me','class="tape-yes"'))+'<p data-cut-say>Smooth and Clear are worked out from your song and your bass. Nothing here changes your takes.</p>'+
        '<div class="cut-flip" role="group" aria-label="Compare">'+btn('cut-off','Before','aria-pressed="true"')+btn('cut-on','After','aria-pressed="false"')+'</div>'+
        [['smooth','Smooth','evens it out, takes the edge off, same room'],['clear','Clear','gives the bass and the song their own space'],['glue','Glue','one light touch over everything']].map(([k,n,s])=>'<label class="mix-row cut-row"><span>'+n+'<small>'+s+'</small></span><input type="range" min="0" max="100" step="1" data-cut="'+k+'" aria-label="'+n+'"><output></output></label>').join('')+'</div>',
      '<p data-mix-note></p>',
      '<label class="mix-row"><span>Overall</span><input type="range" min="5" max="400" step="1" data-mix="trim" aria-label="Overall level"><output></output></label>',
      row(btn('mix-save','Save the final mix','class="tape-yes"'),btn('mix-parts','🎚 Every part, its own WAV')),
      row(btn('mix-save-bass','Synth only'),btn('mix-save-drone','Drones together'),btn('mix-save-song','Song only'))])+
    cat('setup','Loop &amp; recording setup',[
      row(number('a','B · seconds','.001',0,86400),number('b','C · seconds','.001',0,86400),
      '<label>Snap <select data-set="snap"><option value="free">Free</option><option value="beat">Beat</option><option value="bar">Bar</option><option value="section">Section</option></select></label>'),
      '<small data-view></small>'+row(btn('zoom','Zoom to loop'),btn('all','Full track'),btn('listen','Show waveform'),btn('set-a','Set B here'),btn('set-b','Set C here')),
      row(number('bpm','BPM','.01',30,300),'<label>Time signature <select data-set="meter">'+signatureOptions('4/4')+'</select></label>',number('downbeat','Bar 1 starts (s)','.001',0,86400)),
      row('<label><input data-set="countIn" type="checkbox" checked> First count-in</label>','<label><input data-set="breather" type="checkbox"> Bar between passes</label>'),
      row(btn('loop-undo','↶ Undo B–C'),btn('loop-redo','↷ Redo B–C')),
      '<label>Song volume <input type="range" min="0" max="1" step=".01" value=".65" data-backing-gain></label>',
      '<p>For the record-then-listen cycle, the silent count-in and where playback starts, open <b>Play → Take mode</b>.</p>'])+
    cat('takes','Takes',[
      '<p class="tape-explain">While recording, ★ Keep saves the whole take you are playing when the loop reaches C. Just after B, it keeps the take you just finished. Takes you don’t keep wait in Recent (the last 12).</p>',
      row('<select aria-label="Takes" data-takes></select>',btn('keep-select','Keep selected'),btn('prev','★ Keep previous take')),
      '<p data-focused></p>',
      row(btn('hear','Hear with guitar'),btn('solo','Hear solo'),btn('stop','Stop'),btn('why','Why does this work?')),
      row('<input data-take-name placeholder="Take name" aria-label="Take name">',btn('rename','Rename'),btn('remove-take','Remove take'),btn('take-undo','↶ Undo')),
      row(btn('recall','Recall sound'),btn('aa','Set compare A'),btn('ab','Set compare B'),btn('hear-a','Hear A'),btn('hear-b','Hear B')),
      row(btn('take-wavs','🎚 A WAV for every voice in this take','class="tape-yes"'),btn('hear-live','Hear live original'))])+
    cat('edit','Edit &amp; fix a take',[
      '<p>Every change makes a new version of the take selected in Takes. Times are seconds from the start of the take.</p>',
      '<select data-notes aria-label="Recorded notes"></select>',
      row('<label>Start <input data-note-start type="number" min="0" step=".01"></label>',
      '<label>Length <input data-note-length type="number" min=".01" step=".01"></label>',
      '<label>MIDI pitch <input data-note-pitch type="number" min="0" max="127"></label>'),
      row('<label><input type="checkbox" data-note-ghost> Ghost</label>','<label><input type="checkbox" data-note-accent> Accent</label>',btn('edit','Save edited version'),btn('remove-note','Remove note in new version')),
      row('<label>Sixteenth timing <input type="range" min="0" max="1" step=".05" value=".5" data-quant></label>',btn('quantize','Keep timing variation')),
      '<p><b>Borrow a phrase</b> from another take into the selected one.</p>',
      row('<select data-donor aria-label="Phrase source"></select>','<label>From (s) <input type="number" step=".01" min="0" value="0" data-ca></label>',
      '<label>Through (s) <input type="number" step=".01" min="0" value="1" data-cb></label>'),
      row('<label><input type="checkbox" data-comp-sound> Use source sound & pedal moves</label>',btn('comp','Keep comp'),btn('fix','✂ Fix a spot'),btn('punch','Punch this range'),btn('bring-back','Bring back rejected takes')),
      row(btn('voice-version','New version with live sound'),btn('automation','Record FX pass'))])+
    '</div>';
  // Only one category open at a time keeps the panel short.
  root.addEventListener('toggle',e=>{const d=e.target;if(d.matches?.('details[data-cat]')&&d.open)root.querySelectorAll('details[data-cat]').forEach(o=>{if(o!==d)o.open=false;});},true);
  // These percentages share their slider's native scale while accepting typed values.
  function percentControl(range,label){
    const field=numberField({label:label+' percent',min:0,max:100,step:+range.step*100,
      value:Math.round(+range.value*100),onCommit:value=>{
        range.value=value/100;range.dispatchEvent(new Event('input'));range.dispatchEvent(new Event('change'));
      }});
    const unit=document.createElement('span');unit.className='tape-percent';unit.append(field,' %');
    range.closest('label').after(unit);
    range.addEventListener('input',()=>{field.value=Math.round(+range.value*100);});
  }
  const guitarSlider=q('[data-backing-gain]');
  try{const saved=JSON.parse(localStorage.getItem(songVolumeKey));if(Number.isFinite(saved))guitarSlider.value=clamp(saved,0,1);}catch{}
  function setSongVolume(value){guitarSlider.value=clamp(value,0,1);guitarSlider.dispatchEvent(new Event('input'));}
  percentControl(guitarSlider,'Song volume');percentControl(q('[data-quant]'),'Sixteenth timing');
  guitarSlider.addEventListener('input',()=>{
    if(backingBus)backingBus.gain.setTargetAtTime(guitarLevel(),ctx.currentTime,.007);
    try{localStorage.setItem(songVolumeKey,JSON.stringify(guitarLevel()));}catch{}
    window.dispatchEvent(new CustomEvent('phase-song-volume',{detail:guitarLevel()}));mixChanged();
  });
  guitarSlider.addEventListener('change',async()=>{
    if(session||sourceNodes.size||analysisPlaylist||!api.adjustments.allowed())return;
    const token=auditionId;
    try{
      await ready();
      if(token!==auditionId||session||sourceNodes.size||!api.adjustments.allowed())return;
      auditionNodes.push(source(inputBuffer,ctx.currentTime+.02,song.a,Math.min(1.2,song.b-song.a)));
    }catch(error){status(error.message);}
  });
  refreshInputs();renderTakes();draw();
  root.addEventListener('change',async ev=>{const el=ev.target;
    try{
      if(el.matches('[data-track]')&&el.files[0]){await loadTrack(el.files[0]);el.value='';renderFolders();}
      if(el.matches('[data-new-track]')&&el.files[0]){const f=el.files[0];el.value='';await newFolder(f);}
      if(el.matches('[data-folders]')&&el.value)await switchFolder(el.value);
      if(el.matches('[data-sec-pick]')){const r=song.regions.find(x=>x.id===el.dataset.secPick);if(r){if(el.value)r.pick=el.value;else delete r.pick;scheduleSave();renderSections();status(el.value?(getTake(el.value)?.name||'Take')+' is now the take for '+r.name+'.':r.name+' has no chosen take.');}}
      if(el.matches('[data-backup]')&&el.files[0]){await restoreProject(el.files[0]);el.value='';}
      if(el.matches('[data-set]')){
        const k=el.dataset.set;
        if(k==='a'||k==='b')await setPlayRegion(k==='a'?grid(+el.value):song.a,k==='b'?grid(+el.value):song.b);
        else if(k==='countIn')setCountMode(el.checked?(song.countPlayback?'both':'record'):'off');
        else if(k==='keyFollow'){song.keyFollow=el.checked;followed='';scheduleSave();status(el.checked?'Follow key changes on: while the song or loop plays, the pads switch to each part’s key.':'Follow key changes off.');}
        else if(k==='keepBounces'){song.keepBounces=el.value;scheduleSave();status(el.value==='all'?'Every bounced version is kept. They use storage on this device.':'Keeping the original and the last '+el.value+' versions.');}
        else if(k==='leadIn')setRollFrom(el.checked?'prev':'a');
        else{if(session)stop();
          if(k==='breather'){song[k]=el.checked;if(el.checked)song.countOver=false;}
          else if(k==='snap')song.snap=el.value;
          else if(k==='meter')applySignature(el.value);
          else if(k==='bpm'){song.bpm=clamp(+el.value||96,30,300)*(song.note===8?2:1);song.gridSource='hand';}
          else{song[k]=clamp(+el.value,+el.min,k==='downbeat'?trackLength:+el.max);song.gridSource='hand';}
          api.setTempo?.(quarterTempo(song));refreshInputs();draw();scheduleSave();}
      }
      if(el.matches('[data-lock]')&&fit)fitPanel(fit.explore,fit.recipe);
      if(el.matches('[data-tweak]')&&fit){const p=applyFit();if(p)api.setPatch(p);}
      if(el.matches('[data-takes]')){await configureReview(el.value,repeatTake,reviewWithGuitar);}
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
          const t=grid(song.a+clamp(ctx.currentTime-session.passStart,0,song.b-song.a));await setPlayRegion(op==='set-a'?t:song.a,op==='set-b'?t:song.b);break;}
        case 'play':await start(false);break;
        case 'rec':await tapRecord();break;
        case 'song-new':await openFree();break;
        case 'stop':stop();stopAudition();status('Stopped.');break;
        case 'keep':await quickKeep();break;
        case 'save-at-end':markAtEnd();break;
        case 'prev':await keep(getTake(session?.lastPlayed)||getTake(latestPerformance)||recent[0]);break;
        case 'take-undo':await undoTake();break;
        case 'remove-take':await removeTake(current());break;
        case 'loop-undo':await stepRegion(-1);break;
        case 'loop-redo':await stepRegion(1);break;
        case 'keep-select':await keep(current());break;
        case 'loop-bars':{
          const first=Number(q('[data-bar-from]').value),last=Number(q('[data-bar-through]').value);
          await ready();const span=60/song.bpm*song.meter;
          const max=Number(q('[data-bar-through]').max);
          if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>max)throw Error('Choose a bar range from 1 to '+max+'.');
          await setPlayRegion(song.downbeat+(first-1)*span,Math.min(trackLength,song.downbeat+last*span));
          status('Selected '+(first===last?'bar '+first:'bars '+first+'–'+last)+'.');break;}
        case 'apply-grid':{
          const r=fit?.analysis.rhythm;if(!r)break;
          if(session?.record)throw Error('Stop recording to change the bar grid.');
          adoptGrid(r);
          api.setTempo?.(quarterTempo(song));refreshInputs();draw();scheduleSave();
          status('Estimated grid applied. Adjust BPM, Time signature or Bar 1 starts by ear.');break;}
        case 'all':zoomStart=0;zoomEnd=trackLength;refreshInputs();draw();break;
        case 'zoom':{const d=song.b-song.a;zoomStart=clamp(song.a-d*.15,0,trackLength);zoomEnd=clamp(song.b+d*.15,0,trackLength);refreshInputs();draw();break;}
        case 'region':{const nm=q('[data-region-name]').value.trim(),r=ensureSection(song.a,song.b,nm);if(nm)r.name=nm.slice(0,100);q('[data-region-name]').value='';refreshInputs();scheduleSave();status('Saved '+r.name+' as a section.');break;}
        case 'sec-rename':{const nm=q('[data-region-name]').value.trim(),r=currentSection();if(!r)throw Error('Loop a section first (tap one in the list or the strip).');if(!nm)throw Error('Type the new name first.');r.name=nm.slice(0,100);q('[data-region-name]').value='';renderSections();refreshInputs();scheduleSave();break;}
        case 'sec-go':{const r=song.regions.find(x=>x.id===el.dataset.sec);if(r)await goSection(r);break;}
        case 'sec-del':{const r=song.regions.find(x=>x.id===el.dataset.sec);if(r&&confirm('Forget the section "'+r.name+'"? Its takes stay in Takes.')){song.regions=song.regions.filter(x=>x!==r);scheduleSave();renderSections();}break;}
        case 'cut-hear':await cutSuggest();break;
        case 'cut-off':cutChange({on:false});break;
        case 'cut-on':if(!song.cut||!(cutNow().smooth+cutNow().clear+cutNow().glue))await cutSuggest();else cutChange({on:true});break;
        case 'sec-prev':case 'sec-next':if(spanUnit()==='section'&&covered(song.a,song.b)>1){await stepSpan(op==='sec-next'?1:-1);break;}await stepSection(op==='sec-next'?1:-1);break;
        case 'sec-whole':await ready();await setPlayRegion(0,trackLength);status('The loop is the whole track: '+fmt(trackLength)+' s.');break;
        case 'song-play':case 'song-lead':await playAssembled(op==='song-lead');break;
        case 'approve':await approve();break;
        case 'struct-cut':await cutStructure();break;
        case 'struct-free':freeForm();break;
        case 'struct-find':await findParts();break;
        case 'struct-go':{const x=song.structureFound?.sections?.[+el.dataset.i];if(x){await setPlayRegion(x.a,x.b);status('Looping '+x.name+' · '+clock(x.a)+'–'+clock(x.b)+'.');}break;}
        case 'bounce-undo':await undoBounce();break;
        case 'open-mix':openMix();break;
        case 'replay':openReplay();break;
        case 'bring-back':bringBack();break;
        case 'fix':openFix(null,current());break;
        case 'mix-play':if(mix.player)stopMix();else await playMix(mix.at);break;
        case 'mix-from':await playMix(+el.dataset.at);break;
        case 'mix-safe':await mixSafe();break;
        case 'mix-save':await saveMix('mix');break;
        case 'mix-parts':await openParts();break;
        case 'mix-save-bass':await saveMix('bass');break;
        case 'mix-save-drone':await saveMix('drone');break;
        case 'mix-save-song':await saveMix('song');break;
        case 'why':{const t=current();if(!t)throw Error('Record or choose a take first.');showWhy(t);break;}
        case 'ideas':await openIdeas();break;
        case 'folder-new':await newFolder(null);break;
        case 'folder-rename':{const nm=q('[data-folder-name]').value.trim();if(!nm)throw Error('Type the new folder name first.');song.folderName=nm.slice(0,80);q('[data-folder-name]').value='';scheduleSave();renderFolders();status('Renamed this folder "'+song.folderName+'".');break;}
        case 'folder-clear':await clearFolder();break;
        case 'folder-delete':await deleteFolder();break;
        case 'erase-all':await eraseEverything();break;
        case 'hear':case 'solo':await audition(current(),null,op==='hear');break;
        case 'rename':{const t=current(),nm=q('[data-take-name]').value.trim();if(t&&nm){t.name=nm.slice(0,100);renderTakes();scheduleSave();}break;}
        case 'recall':if(current())api.setPatch(clone(current().patch));break;
        case 'voice-version':if(current()){const mapped=revoiceTake(current(),api.getPatch());version(current(),'revoiced',{patch:mapped.patch,events:mapped.events,unassignedAutomation:mapped.unassignedAutomation});}break;
        case 'automation':if(current()){const t=current();if(!ofTrack(t.sourceKey))throw Error('Load the matching backing track first.');stop();setRegion(t.start,t.start+t.duration);api.setPatch(clone(t.patch));await start(true,t);}break;
        case 'aa':matchA=current();status('Set reference A.');break;
        case 'ab':matchB=current();status('Set reference B.');break;
        case 'hear-a':await audition(matchA);break;
        case 'hear-b':await audition(matchB);break;
        case 'take-wavs':await takeWavs(current());break;
        case 'edit':editNote();break;
        case 'remove-note':{const t=current(),n=t&&noteSpans(t)[selectedNote];if(n)version(t,'note removed',{events:t.events.filter(e=>!(e.id===n.on.id&&e.t>=n.on.t&&e.t<=n.end))});break;}
        case 'quantize':{const t=current();if(!t)break;const work=clone(t),step=60/quarterTempo(song)/4,k=+q('[data-quant]').value;
          const moved=new Set();for(const n of noteSpans(work)){
            const start=n.on.t,gridStart=song.downbeat-t.start,nearest=gridStart+Math.round((start-gridStart)/step)*step;
            const dt=clamp((nearest-start)*k,-start,work.duration-n.end);
            for(const e of work.events){if(!moved.has(e)&&e.id===n.on.id&&e.t>=start&&e.t<=n.end){e.t+=dt;if(e.type==='on'&&e.late)e.late+=dt;moved.add(e);}}}
          version(t,'timing '+Math.round(k*100)+'%',{events:sorted(work.events)});break;}
        case 'comp':comp();break;
        case 'punch':{const base=current();if(!base||!ofTrack(base.sourceKey))throw Error('Choose a take from the current track.');
          const a=clamp(+q('[data-ca]').value,0,base.duration),b=clamp(+q('[data-cb]').value,0,base.duration);
          if(b<=a+.025)throw Error('Choose a longer punch range.');stop();setRegion(base.start+a,base.start+b);api.setPatch(clone(base.patch));
          punch={base,a,b};await start(true);status('Punch armed. Each played repair is kept as a new comp.');break;}
        case 'analyze-loop':case 'analyze-track':await analysis(op==='analyze-track');break;
        case 'key':api.key?.(+el.dataset.key,el.dataset.scale);root.querySelectorAll('[data-r="key"]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));status('Pads now in '+el.textContent+'.');break;
        case 'keyseg':{const r=song.keyMap?.[+el.dataset.i];if(!r)break;api.key?.(r.root,r.scale);followed=r.root+r.scale;root.querySelectorAll('[data-r="keyseg"]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));status('Pads now in '+keyName(r)+' ('+clock(r.a)+'–'+clock(r.b)+').');break;}
        case 'keyloop':{const r=song.keyMap?.[+el.dataset.i];if(!r)break;api.key?.(r.root,r.scale);followed=r.root+r.scale;await setPlayRegion(r.a,r.b);status('Looping the '+keyName(r)+' part, pads in '+keyName(r)+'.');break;}
        case 'more-bass':{if(!fit?.heard)break;fit.recipes=bassIdeas(fit.heard,true);fit.recipe=null;const box=q('[data-choices]');if(box)box.innerHTML=recipeCards(fit.recipes,fit.heard);auditionBass();break;}
        case 'rec-preset':{fitPanel(false,+el.dataset.recipe);const p=applyFit();stopAudition();api.setPatch(p);status('Your sound is now '+p.name+'. Tap another to switch, ↺ My original sound to go back, or Hear original / Hear fitted to compare over the loop.');break;}
        case 'my-sound':{if(!fit)break;stopAudition();api.setPatch(clone(fit.original));root.querySelectorAll('[data-recipe]').forEach(b=>b.setAttribute('aria-pressed','false'));status('Back to your original sound ('+(fit.original.name||'Custom')+').');break;}
        case 'fit':case 'explore':{fitPanel(op==='explore');const p=applyFit();if(p){api.setPatch(p);status('Your sound is now '+p.name+'. Untick any change you don’t want.');}break;}
        case 'original':case 'fitted':if(!fit)throw Error('Analyze first.');await compareFit(op);break;
        case 'load-fit':{const p=applyFit();if(!p)throw Error('Analyze first.');stopAudition();api.setPatch(p);api.view?.('synth');status('Fitted sound loaded. 💾 keeps it.');break;}
        case 'hear-live':await liveOriginal();break;
        case 'backup':await takeBackup();break;
      }
    }catch(e){status(e.message||'Action unavailable.');}
  });
  const wave=q('[data-wave]'),pointers=new Map();
  const coord=e=>{const box=wave.getBoundingClientRect();return clamp((e.clientX-box.left)/box.width,0,1);};
  if(typeof ResizeObserver==='function'){
    let resizeFrame=0;
    new ResizeObserver(()=>{
      if(resizeFrame)return;
      resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;draw();});
    }).observe(wave);
  }
  function updateHandle(e){
    const t=grid(zoomStart+(zoomEnd-zoomStart)*coord(e)),minimum=Math.min(.025,trackLength);
    drag.selection=drag.which==='a'?{a:clamp(t,0,song.b-minimum),b:song.b}:
      {a:song.a,b:clamp(t,song.a+minimum,trackLength)};
    draw();
  }
  wave.addEventListener('pointerdown',e=>{
    if(session?.record){status('Stop recording to edit this loop.');return;}
    wave.setPointerCapture(e.pointerId);pointers.set(e.pointerId,coord(e));
    const span=zoomEnd-zoomStart,t=zoomStart+span*coord(e);
    if(pointers.size===2){const [x,y]=[...pointers.values()];drag={pinch:true,x0:Math.min(x,y),x1:Math.max(x,y),span,origin:zoomStart};}
    else{drag={which:Math.abs(song.a-t)<Math.abs(song.b-t)?'a':'b'};updateHandle(e);}
  });
  wave.addEventListener('pointermove',e=>{
    if(!drag||!pointers.has(e.pointerId))return;pointers.set(e.pointerId,coord(e));
    if(drag.pinch&&pointers.size===2){const [x,y]=[...pointers.values()],dist=Math.max(.02,Math.abs(x-y));
      const span=clamp(drag.span*(drag.x1-drag.x0)/dist,Math.min(.01,trackLength),trackLength),anchor=drag.origin+drag.span*(drag.x1+drag.x0)/2;
      zoomStart=clamp(anchor-span*(x+y)/2,0,trackLength-span);zoomEnd=zoomStart+span;refreshInputs();draw();return;}
    if(drag.which)updateHandle(e);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])wave.addEventListener(type,e=>{
    if(!pointers.delete(e.pointerId))return;
    const selection=drag?.selection;drag=null;
    if(type==='pointerup'&&selection){
      void setPlayRegion(selection.a,selection.b).catch(error=>status(error.message));
    }else draw();
  });
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)return;
    const armed=session?.record,previous=latestPerformance;
    // Nothing played is lost: an undecided or unfinished take waits in Recent.
    if(decision&&decision.phase!=='saving'){
      const t=decision.take,live=t&&livePassAudio.get(t.id);clearDecision();
      if(t){takeHistory.undo.pop();if(live)livePassAudio.set(t.id,live);addRecent(t);}
    }
    if(session?.onePass&&!session.fix&&inEar(session)>session.passStart+.3){const t=endPass(true,inEar(session)-session.passStart);if(t)addRecent(t);}
    stop();stopAudition();void flushSave().catch(()=>{});
    const justPlayed=recent[0];
    if(armed&&latestPerformance!==previous&&justPlayed?.id===latestPerformance&&justPlayed.name.endsWith('partial'))keep(justPlayed);
  });
  // The pads' key belongs to the song, so it comes back with it.
  function usePadKey(){const k=song.padKey;if(k&&Number.isInteger(k.root)&&k.scale)api.key?.(k.root,k.scale);}
  window.addEventListener('phase-key',e=>{
    const k=e.detail;if(!storageReady||!recentReady||!k||(song.padKey?.root===k.root&&song.padKey?.scale===k.scale))return;
    song.padKey={root:k.root,scale:k.scale};scheduleSave();
  });
  // Final mix controls
  window.addEventListener('phase-bass-volume',mixChanged);window.addEventListener('phase-drone-volume',mixChanged);
  root.addEventListener('input',e=>{
    const el=e.target;
    if(el.dataset.mix==='song')setSongVolume(+el.value/100);
    else if(el.dataset.mix==='drone')api.setDroneVolume?.(+el.value/100);
    else if(el.dataset.mix==='trim'){song.mixTrim=+el.value/100;scheduleSave();mixChanged();}
    else if('mixSeek' in el.dataset){el.dataset.held='1';el.nextElementSibling.textContent=clock(+el.value)+' / '+clock(trackLength);}
  });
  q('[data-mix-seek]').addEventListener('change',e=>{delete e.target.dataset.held;mix.at=+e.target.value;if(mix.player)void playMix(mix.at).catch(error=>status(error.message));else seekView();});
  q('details[data-cat=mix]').addEventListener('toggle',()=>{if(!mixOpen()){stopMix();return;}showMix();seekView();void ready().then(()=>{seekView();return measureMix();}).catch(error=>status(error.message));});
  window.addEventListener('phase-tab',e=>{if(e.detail!=='takes')stopMix();});
  const restored=(async()=>{try{
    folders=await store('get','folders').catch(()=>null)||{list:[],active:''};if(!Array.isArray(folders.list))folders={list:[],active:''};
    const s=await store('get','song');if(s?.takes&&s.regions){song=s;trackLength=Math.max(Number.isFinite(song.duration)?song.duration:song.b,.025);zoomEnd=trackLength;
      if(song.sourceKey!=='demo'){inputBuffer=bassBuffer=null;overview=[];await loadBlob();}else{trackLength=inputBuffer?.duration||trackLength;zoomEnd=trackLength;}
      focused=song.lastSaved||song.takes.at(-1)?.id||'';}
    ensureSectionIds();const isNew=!song.folderId;syncFolderIndex();await loadRecent();usePadKey();refreshInputs();renderTakes();renderKeyMap();renderStructure();draw();
    storageReady=true;if(isNew)await flushSave();
    if(!isNew&&(song.takes.length||recent.length||song.sourceKey!=='demo'))status('Picked up “'+folderName()+'” where you left off.'+(recent.length?' '+recent.length+' unkept take'+(recent.length>1?'s are':' is')+' waiting in Takes.':''));
    await bringBackTake().catch(()=>{});
    }catch{status('Local storage unavailable; use project backups.');}finally{storageReady=recentReady=true;window.dispatchEvent(new CustomEvent('phase-song'));api.setTempo?.(quarterTempo(song));decisionChanged();}})();
  // Stops anything that is sounding: the loop, a take, the whole song or the mix. A recording is stopped the usual way, so it is saved.
  const stopAll=()=>{stopMix();if(session?.record){void tapRecord().catch(e=>status(e.message));return;}stop();stopAudition();};
  // The synth sound every take was played with, newest first, each one once.
  const takeSounds=()=>{const out=[],seen=new Set();for(const t of [...recent,...song.takes.slice().reverse()])if(t?.patch?.layers?.length===2&&(t.events||[]).some(e=>e.type==='on')){const {name,bpm,tuning,voiceOrigin,...x}=t.patch,k=JSON.stringify(x);if(!seen.has(k)){seen.add(k);out.push({take:t.name||'Take',when:t.when||t.created||0,patch:clone(t.patch)});}}return out;};
  return {keyAreas:()=>Array.isArray(song.keyMap)?song.keyMap:[],keyAuto(v){if(v==null)return !!song.keyFollow;song.keyFollow=!!v;followed='';const box=q('[data-set="keyFollow"]');if(box)box.checked=!!v;scheduleSave();status(v?'The key follows the song by itself now.':'The key stays where you put it.');},takeSounds,stopAll,mixing:()=>!!mix.player,undoLast,stepName,wholeSong:()=>setPlayRegion(0,trackLength),span,setSpan,stepSpan,spanBy,earSong,playedNotes,heardNotes,setPractice,event,hear,catchIdea,quickKeep,restartTrack,decisionState,passAction,setRecordMode,onDecision(fn){decisionChanged=fn;fn();},saveReview:()=>keep(reviewTarget()),hearTake,configureReview,reviewState,getBassLine,toggleBassLineAudio,setCountMode,getWaveBuffer:()=>song.made&&bassBuffer?bassBuffer:inputBuffer,setSignature,namedTempo:()=>realSong()?namedTempo():0,realSong,songTempo,beatOne,beatNow:()=>{const t=headNow();if(!(session||fullPlayback)||!Number.isFinite(t))throw Error('Play the song first, then tap right on beat 1.');beatOne(t);},nudgeOne:d=>beatOne(song.downbeat+d),gridKnown:()=>!!song.gridSource,
    // The recording's own tempo, if it is close to this one: tap 100 and it finds 100.4.
    matchTempo(near){const b=realSong()&&inputBuffer;if(!b)return null;const r=estimateRhythm(b,0,b.duration,song.meter);if(!r)return null;for(const k of [1,2,.5])if(Math.abs(r.bpm*k/near-1)<.03)return +(r.bpm*k).toFixed(2);return null;},setTempo:v=>{if(session?.record||free)throw Error('Stop recording to change the tempo.');if(!(v>=30&&v<=300))return;stop();song.bpm=v*(song.note===8?2:1);song.gridSource='hand';api.setTempo?.(v);refreshInputs();draw();scheduleSave();decisionChanged();},freeEvents:()=>free?.events||[],openReplay,rateTake,openFix,hearAll:()=>{if(fullPlayback){stop();return;}return playAssembled(false);},inputLocked,skipAhead,setEarly:v=>{flow.early=['0','0.5','1','2','bar','free'].includes(v)?v:'1';saveFlow();},setOverlap:v=>{flow.overlap=v==='fade'?'fade':'blend';saveFlow();},sectionEdges,setSnap,cutSections:cutStructure,setNext:v=>{flow.next=v==='go'?'go':'ask';saveFlow();},prepareTrack:ready,snapTime:grid,
    getMoves:()=>song.moves||={off:false,lanes:[]},setMoves:m=>{song.moves=m;},saveMoves:()=>scheduleSave(),muteDrones:v=>{muteNext=!!v;},
    songTap:()=>ctx?backingDestination():null,setPlayRegion,quickRecord:tapRecord,makeSong:()=>openFree(),justPlay,quickPlay:async()=>{if(cycle?.phase==='play'){stopAudition();return;}await start(false);},
    setRollFrom,setRepeatCount,setAfter:v=>{flow.after=v==='go'?'go':'wait';saveFlow();},setOldTakes:v=>{flow.old=v==='play'?'play':'quiet';saveFlow();},setCountSound:v=>{flow.count=v==='clicks'?'clicks':'silent';saveFlow();},
    setSongVolume,songVolume:guitarLevel,playLiveTake,approve,takeList,stopTransport:()=>stop(),trackInfo:()=>({...state(),duration:trackLength,demo:song.sourceKey==='demo'}),importSong,packProject,openProject:project=>restoreProject({project}),clearTakes:clearFolder,async letGo(){stop();stopAudition();clearTimeout(saveTimer);storageReady=false;await pendingBackup;},dropSong,takeCount:()=>song.takes.length+recent.length,cleanFolder,leaveClean,emptyNow,learnSong,songList,openSongId:switchFolder,
    undoLoop:()=>stepRegion(-1),redoLoop:()=>stepRegion(1),undoTake,canUndoLoop:()=>regionHistory.undo.some(s=>s.key===song.sourceKey)};
}
