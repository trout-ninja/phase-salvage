// Phase Salvage · stereo Web Audio instrument. Times in seconds; tuning in MIDI notes.
import { makeSpace } from './jam-space.js';
import { WAVES } from './jam-waves.js';
import { isTexture, textureFor, warmTexture, lapFor, PULSES, HOPS } from './jam-textures.js';
import {lineOf,setLine,part,turned,lockPatch} from './jam-beat.js';
const baseVoice = {
  name: 'Initial Voice', enabled: true, solo: false, level: .75, offset: 0,
  waveform: 'triangle', attack: .005, decay: .15, sustain: .76, release: .08,
  cutoff: 2100, resonance: .7, envAmount: 0, filterDecay: .15,
  mono: true, legato: true, priority: 'last', glide: .045, glideMode: 'off',
  glideCurve: 'exponential', unison: 1, detune: 8, spread: 0, altPan: 0, pan: 0,
  subMix: 0, subOctave: -1, subWaveform: 'sine', noise: 0, fm: 0,
  vibrato: 0, vibratoRate: 5, phaseReset: true, pedals: []
};

const clone = v => JSON.parse(JSON.stringify(v));
export function defaultPatch() { const v = { ...clone(baseVoice), name: 'Plain' }; return { name: 'Plain', layers: [v, { ...clone(v), enabled: false }], pedals: [], linkedDelay: true, bpm: 100, volume: .85, tuning: 0 }; }
export const pedalDefs = {
  drive:{name:'Drive / Fuzz',params:{amount:['Drive',0,1,.01,.34],mode:['Fuzz (0 off / 1 on)',0,1,1,0],tone:['Tone (Hz)',300,14000,10,4400],mix:['Blend',0,1,.01,.56]}},
  filter:{name:'Filter / Wah',params:{cutoff:['Toe position (Hz)',100,7000,10,1300],resonance:['Resonance',.5,13,.1,4],env:['Envelope follow',0,1,.01,0]}},
  compressor:{name:'Compressor',params:{threshold:['Threshold (dB)',-60,0,1,-23],ratio:['Ratio',1,20,.1,4],attack:['Attack (s)',.001,.3,.001,.012],release:['Release (s)',.01,1,.01,.2],output:['Makeup (dB)',0,18,.5,2]}},
  eq:{name:'Three-band EQ',params:{low:['Low shelf (dB)',-18,18,.5,0],mid:['Mid gain (dB)',-18,18,.5,0],freq:['Mid frequency (Hz) · needs Mid gain',120,6000,10,800],high:['High shelf (dB)',-18,18,.5,0]}},
  chorus:{name:'Chorus',params:{rate:['Rate (Hz)',.08,8,.01,.78],depth:['Depth',0,1,.01,.55],mix:['Blend',0,1,.01,.4]}},
  tremolo:{name:'Tremolo',params:{rate:['Rate (Hz)',.1,18,.1,4],depth:['Depth',0,1,.01,.7],shape:['Square (0 off / 1 on)',0,1,1,0],sync:['Beat length (0 = use Rate)',0,16,.125,0]}},
  delay:{name:'Delay / Reverse',params:{time:['Time (s)',.012,2,.001,.24],feedback:['Feedback',0,.88,.01,.35],mix:['Echo level',0,1,.01,.35],mode:['Reverse (0 off / 1 on)',0,1,1,0],sync:['Beat length (0 = use Time)',0,2,.125,0]}},
  reverb:{name:'Reverb',params:{room:['Hall (0 room / 1 hall)',0,1,1,0],decay:['Decay (s)',.15,5,.05,1.2],predelay:['Pre-delay (s)',0,.24,.001,.019],mix:['Blend',0,1,.01,.25]}}
};
export function makePedal(type) {
  const def=pedalDefs[type];
  if (!def) throw new Error('Unknown pedal type: '+type);
  return {type,id:globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2),enabled:true,...Object.fromEntries(Object.entries(def.params).map(([k,v]) => [k,v[4]]))};
}
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const n=(v,otherwise=0)=>Number.isFinite(Number(v))?Number(v):otherwise;
const freq=midi=>440*Math.pow(2,(midi-69)/12);
// Below about 27 vibrations a second you don't hear a note, only separate thumps. Anything that low goes up by whole octaves.
export const LOWEST_HZ=27.4;
export const audible=hz=>{if(hz>0)while(hz<LOWEST_HZ)hz*=2;return hz;};
// Two things that hold for every synth in the app. tamed: a limiter pulls the volume down when it gets loud. wet: how much of every reverb and echo you hear, 1 is as set.
let tamed=false,wet=1;const rigs=new Set();
export const setTame=v=>{tamed=!!v;rigs.forEach(r=>r.path());},setWet=v=>{wet=Math.min(4,Math.max(0,v));rigs.forEach(r=>r.wet());},wetNow=()=>wet;
// The bar lines are somewhere else now: everything that follows them falls in again.
export function moveLine(ctx,at){setLine(ctx,at);const t=ctx.currentTime+.04;rigs.forEach(r=>{if(r.ctx===ctx)r.beat(t);});}
const soaked=l=>wet===1?l:l.map(x=>x.type==='reverb'?{...x,mix:Math.min(1,x.mix*wet)}:x.type==='delay'?{...x,mix:Math.min(1.5,x.mix*wet)}:x);
const gainAt=(db)=>Math.pow(10,db/20);
const shape=(v,fb='sine')=>Object.hasOwn(WAVES,v)&&!WAVES[v].tex?v:fb;
// Mouth shapes: where the three loudest patches sit, in Hz.
export const VOWELS={ee:['ee',[270,2290,3010]],eh:['eh',[530,1840,2480]],ah:['ah',[730,1090,2440]],aw:['aw',[570,840,2410]],oo:['oo',[300,870,2240]],uh:['uh',[640,1190,2390]],er:['er',[490,1350,1690]]};
const some=v=>n(v)>.004;
// What a note is built from. If this changes under a held note, the note has to start again.
const parts=v=>[isTexture(v.waveform)?v.waveform:'',some(v.morph)?v.waveB+(n(v.morphSync)>0):'',some(v.pwm),some(v.dirt),n(v.slope)===24,some(v.snarl),some(v.talk)?v.vowelA+v.vowelB+(n(v.talkSync)>0):'',some(v.pulse)||some(v.pulseCut)?v.pulseShape:'',v.hop&&v.hop!=='none'?v.hop:'',n(v.unison,1)>3].join();
const PLAIN_PARTS=parts({waveform:'sine'});
const filterKind=v=>['bandpass','highpass'].includes(v)?v:'lowpass';
const dbCache=new WeakMap();
function cache(ctx) {
  if(!dbCache.has(ctx)) dbCache.set(ctx,{drives:new Map(),noise:null,waves:new Map()});
  return dbCache.get(ctx);
}
function noise(ctx) {
  const c=cache(ctx);
  if(c.noise) return c.noise;
  const buffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate), data=buffer.getChannelData(0);
  let seed=83173;
  for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1;}
  return c.noise=buffer;
}
function distortion(ctx,amt,fuzz) {
  const c=cache(ctx).drives, drive=Math.round(amt*100), key=drive+'/'+fuzz;
  if(c.has(key))return c.get(key);
  const curve=new Float32Array(2049), g=1+drive*(fuzz?.72:.20);
  for(let i=0;i<curve.length;i++){
    const x=2*i/(curve.length-1)-1;
    curve[i]=fuzz?clamp(x*g,-1,1):Math.tanh(g*x)/Math.tanh(g);
  }
  c.set(key,curve);return curve;
}
function gain(ctx,value=1){
  const g=ctx.createGain();g.gain.value=value;return g;
}
function put(p,value,t){p.setValueAtTime(value,t);}
// Slow movement only needs working out once per block of sound, not for every sample.
function calm(p){try{p.automationRate='k-rate';}catch{/* an older phone does it the long way */}}
function soft(p,value,t,k=.008){p.setTargetAtTime(value,t,k);}
// Only sends a level that is new, so turning one knob leaves everything else alone.
const sent=new WeakMap();
function settle(p,value,t){if(sent.get(p)===value)return;sent.set(p,value);soft(p,value,t);}
function disconnect(node){try{node.disconnect();}catch{}}
function stop(node,t){try{node.stop(t);}catch{}}
function normPedal(p){
  const defs=pedalDefs[p.type].params, result={...p};
  for(const [key,[,lo,hi,,d]] of Object.entries(defs)) result[key]=clamp(n(p[key],d),lo,hi);
  return result;
}
// Seven copies, spaced unevenly so they never beat in step.
const WIDE=[0,-1,.94,-.57,.53,-.18,.21];
// Tape and tube: one side folds over sooner than the other, which adds even overtones. Room for signals eight times too loud.
function grime(ctx){const c=cache(ctx);if(c.grime)return c.grime;const a=new Float32Array(4097),lean=.22,z=Math.tanh(lean);for(let i=0;i<a.length;i++){const x=(2*i/(a.length-1)-1)*8;a[i]=(Math.tanh(x+lean)-z)*(x<0?.94:1)*.8;}return c.grime=a;}
function getWave(ctx,kind,phase) {
  const c=cache(ctx), key=kind+'/'+phase;
  if(c.waves.has(key))return c.waves.get(key);
  const drawn=WAVES[kind]?.h,real=new Float32Array(65),imag=new Float32Array(65),angle=phase*Math.PI/8;
  for(let k=1;k<real.length;k++){
    let b=k===1?1:0;
    if(kind==='sawtooth') b=(k%2?1:-1)/k;
    else if(kind==='square') b=k%2?1/k:0;
    else if(drawn) b=drawn[k-1]||0;
    else if(kind==='triangle') b=k%2?Math.sin(Math.PI*k/2)/(k*k):0;
    real[k]=b*Math.sin(angle*k);imag[k]=b*Math.cos(angle*k);
  }
  const wave=ctx.createPeriodicWave(real,imag);c.waves.set(key,wave);return wave;
}

function buildPedal(ctx,kind,start,retire){
  const input=gain(ctx),output=gain(ctx),sources=[],owned=[input,output];
  const node=x=>{owned.push(x);return x;};
  const osc=(type,rate)=>{const o=node(ctx.createOscillator());o.type=type;o.frequency.value=rate;o.start(start);sources.push(o);return o;};
  const vol=(v=1)=>node(gain(ctx,v));
  const mix=(wet)=>{
    const dry=vol(),blend=vol();input.connect(dry).connect(output);wet.connect(blend).connect(output);
    return (v,t)=>{soft(dry.gain,1-v,t);soft(blend.gain,v,t);};
  };
  let update,beat=null;
  if(kind==='drive'){
    const tone=node(ctx.createBiquadFilter()),trim=vol(.8);
    tone.type='lowpass';tone.connect(trim);const setMix=mix(trim);
    // Static transfer curves plus scheduled gain automation preserve the timing of recorded sweeps.
    const paths=[false,true].map(fuzz=>{
      const pre=vol(),post=vol(0),shaper=node(ctx.createWaveShaper());
      shaper.oversample='2x';shaper.curve=distortion(ctx,1,fuzz);
      input.connect(pre).connect(shaper).connect(post).connect(tone);return {pre,post,fuzz};
    });
    update=(p,t)=>{
      for(const {pre,post,fuzz} of paths){
        const max=fuzz?73:21,strength=1+p.amount*(max-1);
        soft(pre.gain,strength/max,t);soft(post.gain,(Boolean(p.mode)===fuzz)?(fuzz?1:1/Math.tanh(strength)):0,t);
      }
      soft(tone.frequency,p.tone,t);setMix(p.mix,t);
    };
  }else if(kind==='filter'){
    const filt=node(ctx.createBiquadFilter()),rectify=node(ctx.createWaveShaper()),follow=node(ctx.createBiquadFilter()),amount=vol(0);
    filt.type='lowpass';rectify.curve=new Float32Array([1,0,1]);follow.type='lowpass';follow.frequency.value=12;follow.Q.value=.6;
    input.connect(rectify).connect(follow).connect(amount).connect(filt.detune);
    input.connect(filt).connect(output);
    update=(p,t)=>{soft(filt.frequency,p.cutoff,t);soft(filt.Q,p.resonance,t);soft(amount.gain,p.env*4200,t);};
  }else if(kind==='compressor'){
    const c=node(ctx.createDynamicsCompressor()),makeup=vol();input.connect(c).connect(makeup).connect(output);
    update=(p,t)=>{for(const key of ['threshold','ratio','attack','release'])soft(c[key],p[key],t);soft(makeup.gain,gainAt(p.output),t);};
  }else if(kind==='eq'){
    const bands=['lowshelf','peaking','highshelf'].map(k=>{const b=node(ctx.createBiquadFilter());b.type=k;return b;});
    bands[0].frequency.value=200;bands[1].Q.value=.85;bands[2].frequency.value=3200;
    input.connect(bands[0]).connect(bands[1]).connect(bands[2]).connect(output);
    update=(p,t)=>{['low','mid','high'].forEach((k,i)=>soft(bands[i].gain,p[k],t));soft(bands[1].frequency,p.freq,t);};
  }else if(kind==='chorus'){
    const bus=vol(.72), mods=[];
    for(const side of [-1,1]){
      const delay=node(ctx.createDelay(.1)),depth=vol(.003),pan=node(ctx.createStereoPanner()),o=osc('sine',1);
      delay.delayTime.value=side===1?.018:.014;pan.pan.value=side*.8;
      o.connect(depth).connect(delay.delayTime);input.connect(delay).connect(pan).connect(bus);mods.push({o,depth,side});
    }
    const setMix=mix(bus);
    update=(p,t)=>{for(const {o,depth,side} of mods){soft(o.frequency,p.rate*(side===1?1.037:1),t);soft(depth.gain,.005*p.depth,t);}setMix(p.mix,t);};
  }else if(kind==='tremolo'){
    const vca=vol(),depth=vol(0);input.connect(vca).connect(output);depth.connect(vca.gain);
    let now=null,was='',rate=4,sync=0,square=0;
    // On the beat: the loudest point, or the front edge of the square, lands on it.
    // A phone is always a little ahead of the clock it shows, so a live one gets a moment's notice. Starting late would put it beside the beat.
    function begin(at){
      const t=now&&typeof ctx.startRendering!=='function'?Math.max(at,ctx.currentTime+.04):at;
      const old=now,line=lineOf(ctx)??start,g=vol(old?0:1),o=node(ctx.createOscillator()),x=sync?part((t-line)*rate+(square?0:sync<=1?.25:0)):0;
      o.setPeriodicWave(turned(ctx,x));o.frequency.value=rate;
      if(square){const shaper=node(ctx.createWaveShaper());shaper.curve=new Float32Array([-1,-1,-1,-1,1,1,1,1]);const push=vol(400);o.connect(push).connect(shaper).connect(g);}else o.connect(g);
      g.connect(depth);o.start(t);sources.push(o);now={o,g};if(old){g.gain.setTargetAtTime(1,t,.004);old.g.gain.setTargetAtTime(0,t,.004);stop(old.o,t+.05);}
    }
    beat=t=>{if(now&&sync)begin(t);};
    update=(p,t,bpm)=>{
      rate=p.sync?bpm/60/p.sync:p.rate;sync=p.sync;square=Math.round(p.shape);const id=[p.sync?rate:'',p.sync,square].join();
      if(!now||id!==was){was=id;begin(t);}else soft(now.o.frequency,rate,t);
      soft(depth.gain,p.depth*.5,t);soft(vca.gain,1-p.depth*.5,t);
    };
  }else if(kind==='delay'){
    const send=vol(),normal=node(ctx.createDelay(4.01)),normalGain=vol(0),reverseGain=vol(0),returnBus=vol(),regenerate=vol(0),echoMix=vol(0);
    input.connect(output);input.connect(send);send.connect(normal).connect(normalGain).connect(returnBus);
    reverseGain.connect(returnBus);returnBus.connect(regenerate).connect(send);returnBus.connect(echoMix).connect(output);
    // Two overlapping reverse read heads. A delay-time ramp of 2 s/s reads stored audio backwards.
    let heads=[];
    function initHeads(t){
      for(const phase of [0,.5]){
        const tap=node(ctx.createDelay(8.05)),window=vol(0),sweep=vol(0);
        const ramps=ctx.createBuffer(2,2048,ctx.sampleRate),pos=ramps.getChannelData(0),win=ramps.getChannelData(1);
        for(let i=0;i<pos.length;i++){const x=(i/pos.length+phase)%1;pos[i]=x;win[i]=.5-.5*Math.cos(x*2*Math.PI);}
        const mod=node(ctx.createBufferSource()),split=node(ctx.createChannelSplitter(2));mod.buffer=ramps;mod.loop=true;
        mod.connect(split);split.connect(sweep,0);sweep.connect(tap.delayTime);split.connect(window.gain,1);
        tap.delayTime.value=.001;send.connect(tap).connect(window).connect(reverseGain);
        mod.start(t);sources.push(mod);heads.push({mod,sweep,length:pos.length});
      }
    }
    update=(p,t,bpm)=>{
      const sec=clamp(p.sync?60/bpm*p.sync:p.time,.012,4);
      if(p.mode&&!heads.length)initHeads(t);
      for(const {mod,sweep,length} of heads){soft(mod.playbackRate,length/ctx.sampleRate/sec,t);soft(sweep.gain,2*sec,t);}
      soft(normal.delayTime,sec,t);soft(normalGain.gain,p.mode?0:1,t);soft(reverseGain.gain,p.mode?1:0,t);
      soft(regenerate.gain,p.feedback,t);soft(echoMix.gain,p.mix,t);
    };
  }else if(kind==='reverb'){
    const pred=node(ctx.createDelay(.3)),wet=vol(),space=makeSpace(ctx),out=vol();input.connect(pred);pred.connect(space.input);space.output.connect(out).connect(wet);owned.push({disconnect:()=>space.dispose()});
    const setMix=mix(wet);let fresh=true;
    update=(p,t)=>{
      space.set({decay:p.decay,big:p.room?1:.6},fresh);const loud=p.room?.315:.22*Math.sqrt(p.decay);if(fresh)put(out.gain,loud,t);else soft(out.gain,loud,t,.03);fresh=false;
      soft(pred.delayTime,p.predelay,t);setMix(p.mix,t);
    };
  }
  return {input,output,update,beat,dispose(t){sources.forEach(s=>stop(s,t));owned.forEach(disconnect);}};
}
function normalPatch(input){
  const p=input||defaultPatch();
  return {...p,bpm:clamp(n(p.bpm,100),20,400),tuning:n(p.tuning,0),volume:clamp(n(p.volume,.85),0,1.5),
    layers:[0,1].map((_,i)=>({...baseVoice,...p.layers?.[i],enabled:p.layers?.[i]?.enabled??(i===0),
      pedals:(p.layers?.[i]?.pedals||[]).filter(v=>v&&pedalDefs[v.type]).map(normPedal)})),
    pedals:(p.pedals||[]).filter(v=>v&&pedalDefs[v.type]).map(normPedal)};
}
function makeRack(ctx,input,destination,retire){
  let active=null;
  const close=(chain,t,hard=false)=>{
    if(!chain)return;
    if(hard)put(chain.out.gain,0,t);else soft(chain.out.gain,0,t,.001);
    retire(()=>{try{input.disconnect(chain.inlet);}catch{}chain.pedals.forEach(p=>p.dispose(ctx.currentTime));chain.gates.forEach(pair=>pair.forEach(disconnect));disconnect(chain.inlet);disconnect(chain.out);},t+.015);
  };
  return {set(config,t,bpm,force=false){
    const signature=config.map(p=>p.type+'/'+(p.id||'')).join(',');
    if(!active||force||active.signature!==signature){
      close(active,t);
      const inlet=gain(ctx,0),out=gain(ctx,0),pedals=config.map(p=>buildPedal(ctx,p.type,t,retire)), gates=[];
      put(inlet.gain,1,t);input.connect(inlet);let from=inlet;
      for(const p of pedals){
        const feed=gain(ctx,0),bypass=gain(ctx,0),sum=gain(ctx);
        from.connect(feed).connect(p.input);from.connect(bypass).connect(sum);p.output.connect(sum);
        gates.push([feed,bypass,sum]);from=sum;
      }
      from.connect(out).connect(destination);put(out.gain,1,t);
      active={inlet,out,pedals,gates,signature,settings:[]};
    }
    config.forEach((p,i)=>{
      const id=JSON.stringify([p,bpm]);if(id===active.settings[i])return;active.settings[i]=id;
      const [feed,bypass]=active.gates[i];soft(feed.gain,p.enabled!==false?1:0,t,.001);soft(bypass.gain,p.enabled!==false?0:1,t,.001);
      active.pedals[i].update(p,t,bpm);
    });
  },beat(t){active?.pedals.forEach(p=>p.beat?.(t));},close(t,hard=false){close(active,t,hard);active=null;}};
}

function glideFreq(param,from,to,t,duration,curve){
  param.cancelScheduledValues(t);
  if(duration>.0001&&from>0&&from!==to){
    put(param,from,t);
    if(curve==='linear')param.linearRampToValueAtTime(to,t+duration);
    else param.exponentialRampToValueAtTime(Math.max(.001,to),t+duration);
  }else put(param,to,t);
}

function makePatchEngine(ctx,destination){
  let patch=normalPatch(defaultPatch()),disposed=false,serial=0;
  const offline=typeof ctx.startRendering==='function',garbage=new Set(),timers=new Set(),due=new Map();
  // A render has no clock to clean up by, so it calls this as it goes.
  const sweep=now=>{for(const [fn,t] of due)if(t<=now){due.delete(fn);garbage.delete(fn);fn();}};
  const when=v=>Math.max(ctx.currentTime,n(v,ctx.currentTime));
  const retire=(fn,t)=>{
    if(disposed){fn();return;}
    if(offline){garbage.add(fn);due.set(fn,t);return;}
    const token=setTimeout(()=>{timers.delete(token);if(ctx.currentTime+.002<t&&!disposed){retire(fn,t);return;}garbage.delete(fn);fn();},
      Math.max(20,(t-ctx.currentTime)*1000+10));
    timers.add(token);garbage.add(fn);
  };
  const rawAnalyser=ctx.createAnalyser(),analyser=ctx.createAnalyser();
  const dummy=gain(ctx,0),bus=gain(ctx),main=gain(ctx),limit=ctx.createDynamicsCompressor();
  analyser.fftSize=4096;rawAnalyser.fftSize=4096;rawAnalyser.connect(dummy).connect(destination);
  limit.threshold.value=-3;limit.knee.value=2;limit.ratio.value=15;limit.attack.value=.002;limit.release.value=.075;
  // A limiter also lifts what it lets through, so the way around it is lifted by the same 1.7 dB and both sound equally loud.
  const around=gain(ctx,1.21);analyser.connect(destination);let way=null;const path=()=>{if(way===tamed)return;way=tamed;disconnect(main);if(tamed)main.connect(limit).connect(analyser);else main.connect(around).connect(analyser);};path();
  const splitter=ctx.createChannelSplitter(2), stereoAnalysers=[ctx.createAnalyser(),ctx.createAnalyser()];
  analyser.connect(splitter);
  stereoAnalysers.forEach((a,i)=>{a.fftSize=4096;splitter.connect(a,i);a.connect(dummy);});
  const finalRack=makeRack(ctx,bus,main,retire);
  const held=new Map();
  const layers=[0,1].map(()=>{
    const sum=gain(ctx),level=gain(ctx),pan=ctx.createStereoPanner(),meter=ctx.createAnalyser();
    meter.fftSize=4096;level.connect(pan).connect(meter).connect(bus);
    return {sum,level,pan,meter,rack:makeRack(ctx,sum,level,retire),poly:new Map(),mono:null,last:null,alternate:0};
  });
  let current=patch;
  function route(p,t,reset=false){
    const solo=p.layers.some(v=>v.solo&&v.enabled!==false);
    const linked=p.linkedDelay?p.layers[0].pedals.filter(x=>x.type==='delay'):null;
    layers.forEach((l,i)=>{
      const v=p.layers[i];settle(l.level.gain,v.enabled!==false&&(!solo||v.solo)?clamp(v.level,0,2):0,t);
      settle(l.pan.pan,clamp(v.pan,-1,1),t);let d=0;
      const pedals=v.pedals.map(x=>{
        if(i===1&&x.type==='delay'&&linked&&linked[d]){const {mode,sync,feedback,time}=linked[d++];return {...x,mode,sync,feedback,time};}
        return x;
      });
      l.rack.set(soaked(pedals),t,p.bpm,reset);
    });
    finalRack.set(soaked(p.pedals),t,p.bpm,reset);settle(main.gain,p.volume,t);
  }
  const rig={ctx,path,wet:()=>route(current,ctx.currentTime),beat(t){layers.forEach(l=>{l.rack.beat(t);l.mono?.voice.beat(t);l.poly.forEach(v=>v.beat(t));});finalRack.beat(t);}};if(typeof ctx.startRendering!=='function')rigs.add(rig);
  // Rates that follow the tempo.
  const beats=v=>n(current.bpm,100)/60/v,talkRate=v=>clamp(beats(n(v.talkSync,1)),.02,30),morphRate=v=>clamp(beats(n(v.morphSync,1)),.02,30),lapRate=(v,lap)=>lap.buffer.length/ctx.sampleRate/Math.max(.02,lap.steps*clamp(n(v.pulseStep,.25),.04,4)/beats(1));
  const dirtIn=d=>(1+30*n(d)**2)/8,dirtOut=d=>1.05/(1+2.1*n(d)),sweepOf=v=>clamp(n(v.pw,.5),.05,.5)*.86*clamp(n(v.pwm),0,1)-0;
  function playVoice(l,v,midi,opts,t,previous=null,overlap=false){
    const ghost=!!opts.ghost,accent=opts.accent?1.18:.72,token=++serial;
    // late: how far this note is from the beat it belongs to. What moves in rhythm starts that much further on, so it sits on the beat even if your finger didn't.
    const late=n(opts.late),through=(rate,t)=>started?lineOf(ctx)==null?0:(t-lineOf(ctx))*rate:late*rate;let started=false;
    // A slow swing that starts at its low point on the beat.
    const swing=(o,rate,t)=>{o.setPeriodicWave(turned(ctx,part(through(rate,t))+.75));o.frequency.value=rate;return o;};
    const swap=(o,rate,t,...to)=>{const x=swing(source(),rate,t);to.forEach(d=>x.connect(d));x.start(t);stop(o,t);return x;};
    const owned=[],sources=[],tuned=[],partials=[];
    const node=x=>{owned.push(x);return x;};
    const source=()=>{const o=node(ctx.createOscillator());calm(o.detune);sources.push(o);return o;};
    const vol=(value=1)=>node(gain(ctx,value));
    const mix=vol(.48*clamp(n(v.trim,1),.05,12)), filter=node(ctx.createBiquadFilter()),amp=vol(0),panner=node(ctx.createStereoPanner()),raw=vol(0);
    if(!some(v.snarl))calm(filter.detune);
    let currentMidi=midi,voice=v,actualFreq=0,ended=false;
    const lapFrom=(lap,rate,t)=>part(through(rate/lap.buffer.duration,t))*lap.buffer.duration;
    const relap=(b,lap,rate,t,to)=>{const x=node(ctx.createBufferSource());x.buffer=lap.buffer;x.loop=true;put(x.playbackRate,rate,t);sources.push(x);to.forEach(d=>x.connect(d));x.start(t,lapFrom(lap,rate,t));stop(b,t);return x;};
    const rich=parts(v)!==PLAIN_PARTS,far={},soon=[];
    filter.type=filterKind(v.filterType);
    if(!rich)mix.connect(filter).connect(amp).connect(panner).connect(l.sum);
    else{
      let into=mix,out=filter;
      if(some(v.dirt)){
        // Dirt sits before the filter and works on this note alone, so chords stay clear.
        far.pre=vol(dirtIn(v.dirt));far.post=vol(dirtOut(v.dirt));const bite=node(ctx.createWaveShaper()),block=node(ctx.createBiquadFilter());bite.curve=grime(ctx);bite.oversample='2x';block.type='highpass';block.frequency.value=22;
        mix.connect(far.pre).connect(bite).connect(block).connect(far.post);into=far.post;
      }
      into.connect(filter);
      if(n(v.slope)===24){far.steep=node(ctx.createBiquadFilter());far.steep.type=filter.type;far.steep.Q.value=.55;filter.connect(far.steep);out=far.steep;}
      if(some(v.talk)){
        const [a,b]=[VOWELS[v.vowelA]||VOWELS.ah,VOWELS[v.vowelB]||VOWELS.oo].map(x=>x[1]),sync=n(v.talkSync)>0,say=vol(),wet=vol(1.9*n(v.talk)),dry=vol(1-.92*n(v.talk)),move=node(sync?ctx.createOscillator():ctx.createConstantSource());sources.push(move);
        if(sync){swing(move,talkRate(v),t);far.talkLfo=move;far.talkTo=[];}else{put(move.offset,-1,t);move.offset.setTargetAtTime(1,t+.02,Math.max(.01,n(v.talkTime,.25)/2.2));}
        out.connect(dry).connect(say);[0,1,2].forEach(i=>{const f=node(ctx.createBiquadFilter()),g=vol([1,.62,.34][i]),turn=vol(600*Math.log2(b[i]/a[i]));f.type='bandpass';f.frequency.value=Math.sqrt(a[i]*b[i]);f.Q.value=[5.5,8.5,9][i];move.connect(turn).connect(f.detune);far.talkTo?.push(turn);out.connect(f).connect(g).connect(wet);});wet.connect(say);far.wet=wet;far.dry=dry;out=say;
      }
      if(some(v.pulse)||some(v.pulseCut)){
        const lap=lapFor(ctx,'pulse',v.pulseShape||'chop'),beat=node(ctx.createBufferSource()),gate=vol(1-n(v.pulse)),depth=vol(n(v.pulse));beat.buffer=lap.buffer;beat.loop=true;far.beat=beat;far.lap=lap;put(beat.playbackRate,lapRate(v,lap),t);beat._from=lapFrom(lap,lapRate(v,lap),t);far.beatTo=[depth];sources.push(beat);
        beat.connect(depth).connect(gate.gain);out.connect(gate);out=gate;far.gate=gate;far.depth=depth;
        if(some(v.pulseCut)){const open=vol(1200*n(v.pulseCut)),shut=node(ctx.createConstantSource());shut.offset.value=-1200*n(v.pulseCut);sources.push(shut);beat.connect(open);far.beatTo.push(open);for(const f of [filter,far.steep])if(f){open.connect(f.detune);shut.connect(f.detune);}far.open=open;far.shut=shut;}
      }
      out.connect(amp).connect(panner).connect(l.sum);
    }
    mix.connect(raw).connect(rawAnalyser);
    panner.pan.value=(l.alternate++%2===0?-1:1)*clamp(n(v.altPan),0,1);
    const attack=ghost?.002:Math.max(.001,n(v.attack,.005)),decay=ghost?.05:Math.max(.003,n(v.decay,.15)),
      sustain=ghost?0:clamp(n(v.sustain,.75),0,1),
      loud=accent*(ghost?.63:1)*(opts.soft??1),peak=t+attack;
    const envelope=param=>{
      put(param,0,t);param.linearRampToValueAtTime(loud,peak);
      param.setTargetAtTime(loud*sustain,peak,decay/4.6);
    };
    envelope(amp.gain);envelope(raw.gain);
    function envFilter(v,t,attackPhase=true){
      const base=clamp(n(v.cutoff,2000)*(v.track?2**((currentMidi+n(v.offset)-48)/12*n(v.track)):1),30,Math.min(20000,ctx.sampleRate*.47));
      const sweep=n(v.envAmount)+(opts.accent?.85:0);
      const high=clamp(base*2**sweep,30,ctx.sampleRate*.47);
      const f=filter.frequency;f.cancelScheduledValues(t);
      if(attackPhase&&sweep){
        put(f,attack>.18?base:high,t);
        const peak=attack>.18?t+attack:t;
        if(peak>t)f.exponentialRampToValueAtTime(high,peak);
        f.setTargetAtTime(base,peak,Math.max(.002,(v.envAmount?v.filterDecay:.09)/4.6));
      }else soft(f,base,t);
      soft(filter.Q,clamp(n(v.resonance,.7),.1,22),t);
      if(far.steep&&f===filter.frequency)envSteep(v,t,attackPhase,base,high,sweep);
    }
    // The second half of the steep filter makes the same move.
    function envSteep(v,t,attackPhase,base,high,sweep){
      const f=far.steep.frequency;f.cancelScheduledValues(t);
      if(attackPhase&&sweep){put(f,attack>.18?base:high,t);const peak=attack>.18?t+attack:t;if(peak>t)f.exponentialRampToValueAtTime(high,peak);f.setTargetAtTime(base,peak,Math.max(.002,(v.envAmount?v.filterDecay:.09)/4.6));}
      else soft(f,base,t);
    }
    envFilter(v,t);
    const count=clamp(Math.round(n(v.unison,1)),1,thin&&typeof ctx.startRendering!=='function'?3:7);
    // Vibrato, FM and the sub cost as much as the note itself, so each one only starts once it is turned up.
    const vibRate=v=>n(v.vibratoSync)>0?clamp(beats(n(v.vibratoSync)),.02,30):clamp(n(v.vibratoRate,5),.1,20);
    let vib=null,vibDepth=null;const swayTo=[],sway=p=>{swayTo.push(p);vibDepth?.connect(p);};
    function needVib(v,t){if(vib||!(n(v.vibrato)>0))return;vib=source();vibDepth=vol(clamp(n(v.vibrato),0,200));vib.frequency.value=vibRate(v);if(n(v.vibratoSync)>0)vib.setPeriodicWave(turned(ctx,through(vibRate(v),t)));vib.connect(vibDepth);swayTo.forEach(p=>vibDepth.connect(p));if(started)vib.start(t);}
    // The filter swings up and back in time, starting low on every note.
    let lfo=null,lfoDepth=null;const lfoRate=v=>n(v.wobbleSync)>0?clamp(n(current.bpm,100)/60/n(v.wobbleSync),.02,30):clamp(n(v.wobbleRate,2),.02,30);
    function wobble(v,t){
      const depth=clamp(n(v.wobble),0,5)*600;
      if(!lfo){if(!depth)return;lfo=source();lfoDepth=vol(0);const lift=node(ctx.createConstantSource());sources.push(lift);n(v.wobbleSync)>0?swing(lfo,lfoRate(v),t):lfo.setPeriodicWave(getWave(ctx,'sine',12));lfo.connect(lfoDepth).connect(filter.detune);if(far.steep)lfoDepth.connect(far.steep.detune);lift.connect(lfoDepth);
        lfo.frequency.value=lfoRate(v);put(lfoDepth.gain,depth,t);if(started){lfo.start(t);lift.start(t);}return;}
      soft(lfoDepth.gain,depth,t);soft(lfo.frequency,lfoRate(v),t);
    }
    needVib(v,t);wobble(v,t);
    // The pitch starts off by this many half steps and falls into place.
    const bend=clamp(n(v.pitchEnv),-48,60)?node(ctx.createConstantSource()):null;
    if(bend){sources.push(bend);put(bend.offset,Math.max(clamp(n(v.pitchEnv),-48,60)*100,Math.min(0,1200*Math.log2(LOWEST_HZ/audible(freq(midi+n(v.offset)))))),t);bend.offset.setTargetAtTime(0,t,Math.max(.002,n(v.pitchTime,.06)/2));}
    let fm=null,modDepth=null,fmTarget=null;const ringTo=[],ringing=p=>{ringTo.push(p);modDepth?.connect(p);};
    function needFm(v,t){if(fm||!(n(v.fm)>0))return;fm=source();modDepth=vol(0);fm.connect(modDepth);ringTo.forEach(p=>modDepth.connect(p));fmTarget={param:fm.frequency,ratio:clamp(n(v.fmRatio,2.01),.1,16)};tuned.push(fmTarget);if(started){put(fm.frequency,actualFreq*fmTarget.ratio,t);fm.start(t);}}
    needFm(v,t);
    const phase=v.phaseReset!==false&&count<4?0:(token*7%15+1);
    const setWave=(o,w)=>{if(phase||WAVES[w]?.h)o.setPeriodicWave(getWave(ctx,w,phase));else o.type=w;};
    // Where the waves go in. Two of them can trade places while the note sounds, and a copy that runs late turns a saw into a pulse.
    let entry=mix;const cents=[];if(bend)cents.push(bend);
    if(rich){
      if(some(v.pwm)){
        const both=vol(.8),flip=vol(-1),late=node(ctx.createDelay(.08)),sway=vol(0),lfo=source();lfo.frequency.value=clamp(n(v.pwmRate,.6),.02,12);both.connect(mix);both.connect(late).connect(flip).connect(mix);lfo.connect(sway).connect(late.delayTime);far.late=late;far.sway=sway;far.swayLfo=lfo;entry=both;
      }
      if(some(v.snarl)){const claw=vol(n(v.snarl)*3600);entry.connect(claw);claw.connect(filter.detune);if(far.steep)claw.connect(far.steep.detune);far.claw=claw;}
      if(v.hop&&v.hop!=='none'){const lap=lapFor(ctx,'hop',v.hop),step=node(ctx.createBufferSource()),range=vol(1200);step.buffer=lap.buffer;step.loop=true;put(step.playbackRate,lapRate(v,lap),t);step._from=lapFrom(lap,lapRate(v,lap),t);far.hopTo=[range];sources.push(step);step.connect(range);cents.push(range);far.hop=step;far.hopLap=lap;}
    }
    const top=entry;
    if(rich&&some(v.morph)){
      const a=vol(1),b=vol(0),flip=vol(-1),sync=n(v.morphSync)>0;a.connect(top);b.connect(top);entry=a;far.b=b;
      const go=node(sync?ctx.createOscillator():ctx.createConstantSource()),reach=vol(sync?.5*n(v.morph):n(v.morph));sources.push(go);go.connect(reach);reach.connect(b.gain);reach.connect(flip).connect(a.gain);far.reach=reach;far.go=go;
      if(sync){swing(go,morphRate(v),t);const up=node(ctx.createConstantSource());sources.push(up);up.connect(reach);}
      else{const s=Math.max(.004,n(v.morphTime,.8));put(go.offset,0,t);go.offset.linearRampToValueAtTime(1,t+s);}
    }
    // A string or texture is a recording, so its pitch is a playing speed.
    function textured(kind,side,into){
      const got=textureFor(ctx,kind,midi+n(v.offset)),b=node(ctx.createBufferSource()),scale=vol(audible(freq(midi+n(v.offset)))/got.hz*Math.LN2/1200);b.buffer=got.buffer;b.loop=got.loop;b._from=got.loop?(token*.618+side*.31+1)%1*got.buffer.duration:0;b._skew=2**(side*n(v.detune)/1200);sources.push(b);
      cents.forEach(c=>c.connect(scale));sway(scale);scale.connect(b.playbackRate);const hz=vol(1/got.hz);ringing(hz);hz.connect(b.playbackRate);b.connect(into);tuned.push({param:b.playbackRate,ratio:b._skew/got.hz});return b;
    }
    if(rich&&some(v.morph)){
      const kind=v.waveB||'square',many=Math.min(count,3);for(let i=0;i<many;i++){const side=many===1?0:2*i/(many-1)-1,balance=node(ctx.createStereoPanner()),trim=vol(1/many);balance.pan.value=side*clamp(n(v.spread),0,1);trim.connect(balance).connect(far.b);if(isTexture(kind)){textured(kind,side,trim);continue;}
        const o=source();setWave(o,shape(kind));o.detune.value=side*n(v.detune);o.connect(trim);ringing(o.frequency);sway(o.detune);cents.forEach(c=>c.connect(o.detune));tuned.push({param:o.frequency,ratio:1});}
    }
    if(rich&&isTexture(v.waveform)){
      const many=Math.min(count,3);for(let i=0;i<many;i++){const side=many===1?0:2*i/(many-1)-1,balance=node(ctx.createStereoPanner()),trim=vol(1/many);balance.pan.value=side*clamp(n(v.spread),0,1);trim.connect(balance).connect(entry);textured(v.waveform,side,trim);}
    }else for(let i=0;i<count;i++){
      const o=source(),balance=node(ctx.createStereoPanner()),trim=vol(count>3?1.45/count:1/count);
      const side=count===1?0:count>3?WIDE[i]:2*i/(count-1)-1;
      if(count>3)o.setPeriodicWave(getWave(ctx,shape(v.waveform),(phase+i*5)%16));else setWave(o,shape(v.waveform));o.detune.value=side*n(v.detune);
      balance.pan.value=side*clamp(n(v.spread),0,1);
      o.connect(trim).connect(balance).connect(entry);ringing(o.frequency);sway(o.detune);cents.forEach(c=>c.connect(o.detune));
      const target={param:o.frequency,ratio:1};tuned.push(target);partials.push({o,balance,side,trim,target});
    }
    let sub=null,subGate=null,subGain=null,subTarget=null;
    function needSub(v,t){if(sub||!(n(v.subMix)>0))return;sub=source();subGate=vol();subGain=vol(started?0:clamp(n(v.subMix),0,1));
      setWave(sub,shape(v.subWaveform));sub.connect(subGate).connect(subGain).connect(mix);sway(sub.detune);bend?.connect(sub.detune);
      subTarget={param:sub.frequency,ratio:2**clamp(n(v.subOctave,-1),-2,-1),low:true};tuned.push(subTarget);if(started){put(sub.frequency,audible(actualFreq*subTarget.ratio),t);sub.start(t);}}
    needSub(v,t);const hold=()=>clamp(n(voice.fmHold,.28),0,1);
    function fmEnv(hz,t,initial){
      if(!modDepth)return;modDepth.gain.cancelScheduledValues(t);
      const d=hz*clamp(n(voice.fm),0,8);
      if(initial){put(modDepth.gain,d,t);modDepth.gain.setTargetAtTime(d*hold(),t+.003,Math.max(.01,n(voice.filterDecay,.15)));}
      else soft(modDepth.gain,d*hold(),t);
    }
    function pitch(m,t,duration=0,from=actualFreq){
      const hz=audible(freq(m+n(voice.offset)+current.tuning/100)),at=(f,ratio,low)=>low?audible(f*ratio):f*ratio;
      tuned.forEach(({param,ratio,low})=>glideFreq(param,at(from,ratio,low),at(hz,ratio,low),t,duration,voice.glideCurve));
      if(far.late){const w=clamp(n(voice.pw,.5),.05,.5);glideFreq(far.late.delayTime,from>0?w/from:0,w/hz,t,duration,'exponential');glideFreq(far.sway.gain,from>0?sweepOf(voice)/from:0,sweepOf(voice)/hz,t,duration,'exponential');}
      currentMidi=m;actualFreq=hz;fmEnv(hz,t,from===0||t===startTime);
    }
    const startTime=t, shouldGlide=previous!==null&&(v.glideMode==='always'||(v.glideMode==='legato'&&overlap));
    pitch(midi,t,shouldGlide?clamp(n(v.glide),0,4):0,shouldGlide?audible(freq(previous+n(v.offset)+current.tuning/100)):0);
    if(ghost||v.noise>.0001){
      const hiss=node(ctx.createBufferSource()),noiseGain=vol(0),hp=node(ctx.createBiquadFilter());
      sources.push(hiss);hiss.buffer=noise(ctx);hiss.loop=true;hp.type='highpass';hp.frequency.value=ghost?650:1100;
      put(noiseGain.gain,ghost?.85:n(v.noise)*1.8,t);noiseGain.gain.setTargetAtTime(0,t+.001,ghost?.009:.014);
      hiss.connect(hp).connect(noiseGain).connect(mix);
    }
    if(rich)envFilter(v,t);sources.forEach(s=>s._from?s.start(t,s._from):s.start(t));started=true;
    let releaseAt=Infinity,releaseValue=0,releaseTau=.01;
    function valAt(at){
      if(at>=releaseAt)return releaseValue*Math.exp(-(at-releaseAt)/releaseTau);
      if(at<=peak)return loud*clamp((at-t)/attack,0,1);
      return loud*(sustain+(1-sustain)*Math.exp(-(at-peak)/(decay/4.6)));
    }
    // Turns the new parts while a note sounds.
    function enrich(v,t){
      if(far.pre){soft(far.pre.gain,dirtIn(v.dirt),t);soft(far.post.gain,dirtOut(v.dirt),t);}
      if(far.claw)soft(far.claw.gain,n(v.snarl)*3600,t);
      if(far.wet){soft(far.wet.gain,1.9*n(v.talk),t);soft(far.dry.gain,1-.92*n(v.talk),t);if(far.talkLfo)soft(far.talkLfo.frequency,talkRate(v),t);}
      if(far.beat){soft(far.gate.gain,1-n(v.pulse),t);soft(far.depth.gain,n(v.pulse),t);put(far.beat.playbackRate,lapRate(v,far.lap),t);if(far.open){soft(far.open.gain,1200*n(v.pulseCut),t);soft(far.shut.offset,-1200*n(v.pulseCut),t);}}
      if(far.hop)put(far.hop.playbackRate,lapRate(v,far.hopLap),t);
      if(far.late){const w=clamp(n(v.pw,.5),.05,.5);soft(far.late.delayTime,w/actualFreq,t);soft(far.sway.gain,sweepOf(v)/actualFreq,t);soft(far.swayLfo.frequency,clamp(n(v.pwmRate,.6),.02,12),t);}
      if(far.reach){const sync=n(v.morphSync)>0;soft(far.reach.gain,sync?.5*n(v.morph):n(v.morph),t);if(sync)soft(far.go.frequency,morphRate(v),t);}
      if(far.steep&&filterKind(v.filterType)!==far.steep.type)far.steep.type=filterKind(v.filterType);
    }
    let letGo=0;
    // fade: seconds for this one ending, instead of the patch's own release. It can also stretch or cut an ending already under way.
    function release(at,hard=false,fade=null){
      if(ended&&!hard&&fade==null)return;
      if(ended&&fade!=null)at=Math.max(at,Math.min(releaseAt,at+4));
      const value=valAt(at);
      releaseAt=at;releaseValue=value;releaseTau=hard?.001:Math.max(.001,Math.min(8,fade??n(voice.release,.1))/6.91);
      for(const param of [amp.gain,raw.gain]){
        param.cancelScheduledValues(at);
        if(at<peak && at>t) param.linearRampToValueAtTime(value,at);
        else put(param,value,at);
        param.setTargetAtTime(0,at,releaseTau);
      }
      const end=at+Math.max(.012,releaseTau*8.5);
      sources.forEach(s=>stop(s,end));ended=true;
      const mine=++letGo;retire(()=>{if(mine===letGo)owned.forEach(disconnect);},end+.02);
    }
    if(ghost)release(t+.065);
    return {
      release,
      pitch(m,t,duration){if(!ended)pitch(m,t,duration);},
      change(next,old,t){
        if(ended)return;
        voice=next;needVib(next,t);needFm(next,t);needSub(next,t);
        if(next.cutoff!==old.cutoff||next.envAmount!==old.envAmount||next.resonance!==old.resonance)envFilter(next,t,false);
        // OscillatorNode.type is unschedulable. Replace the source at the event time so
        // editing a take cannot retrospectively change its earlier waveform.
        if(rich)enrich(next,t);
        if(next.waveform!==old.waveform)partials.forEach(partial=>{
          put(partial.trim.gain,0,t);stop(partial.o,t+.002);
          const o=source(),trim=vol(1/count);
          setWave(o,shape(next.waveform));put(o.frequency,actualFreq,t);put(o.detune,partial.side*n(next.detune),t);
          o.connect(trim).connect(partial.balance);ringing(o.frequency);sway(o.detune);cents.forEach(c=>c.connect(o.detune));
          partial.o=o;partial.trim=trim;partial.target.param=o.frequency;o.start(t);
        });
        if(sub&&next.subWaveform!==old.subWaveform){
          put(subGate.gain,0,t);stop(sub,t+.002);sub=source();subGate=vol();
          setWave(sub,shape(next.subWaveform));put(sub.frequency,actualFreq*subTarget.ratio,t);
          sub.connect(subGate).connect(subGain);sway(sub.detune);subTarget.param=sub.frequency;sub.start(t);
        }
        for(const {o,balance,side} of partials){
          if(next.detune!==old.detune)soft(o.detune,side*n(next.detune),t);
          if(next.spread!==old.spread)soft(balance.pan,side*clamp(n(next.spread),0,1),t);
        }
        if(next.trim!==old.trim)soft(mix.gain,.48*clamp(n(next.trim,1),.05,12),t);
        if(next.filterType!==old.filterType)filter.type=filterKind(next.filterType);
        if(lfo||n(next.wobble))wobble(next,t);
        if(fmTarget&&next.fmRatio!==old.fmRatio){fmTarget.ratio=clamp(n(next.fmRatio,2.01),.1,16);soft(fmTarget.param,actualFreq*fmTarget.ratio,t);}
        if(sub)settle(subGain.gain,clamp(n(next.subMix),0,1),t);
        if(vib){settle(vib.frequency,vibRate(next),t);settle(vibDepth.gain,clamp(n(next.vibrato),0,200),t);}
        if(subTarget)subTarget.ratio=2**clamp(n(next.subOctave,-1),-2,-1);
        if(next.offset!==old.offset||next.subOctave!==old.subOctave||current.tuning!==patch.tuning)pitch(currentMidi,t,.005);
        if(next.fm!==old.fm||next.fmHold!==old.fmHold)fmEnv(actualFreq,t,false);
        if(current.bpm!==patch.bpm||['wobbleSync','talkSync','morphSync','pulseStep','vibratoSync'].some(k=>next[k]!==old[k]))this.beat(typeof ctx.startRendering==='function'?t:t+.04);
      },
      // The bar lines or the tempo moved while this note is held.
      beat(t){
        if(ended||lineOf(ctx)==null)return;const v=voice;
        if(lfo&&n(v.wobbleSync)>0)lfo=swap(lfo,lfoRate(v),t,lfoDepth);
        if(far.talkLfo)far.talkLfo=swap(far.talkLfo,talkRate(v),t,...far.talkTo);
        if(far.go&&n(v.morphSync)>0)far.go=swap(far.go,morphRate(v),t,far.reach);
        if(vib&&n(v.vibratoSync)>0){const o=source();o.setPeriodicWave(turned(ctx,through(vibRate(v),t)));o.frequency.value=vibRate(v);o.connect(vibDepth);o.start(t);stop(vib,t);vib=o;}
        if(far.beat)far.beat=relap(far.beat,far.lap,lapRate(v,far.lap),t,far.beatTo);
        if(far.hop)far.hop=relap(far.hop,far.hopLap,lapRate(v,far.hopLap),t,far.hopTo);
      }
    };
  }
  const select=(v)=>{
    const a=[...held.values()];
    if(!a.length)return null;
    if(v.priority==='low')return a.reduce((a,b)=>a.m<b.m?a:b);
    if(v.priority==='high')return a.reduce((a,b)=>a.m>b.m?a:b);
    return a[a.length-1];
  };
  function refreshMono(l,v,t,deliberateSlide=false,fade=null){
    const next=select(v),prior=l.mono;
    if(!next){prior?.voice.release(t,false,fade);if(prior){l.out={id:prior.id,voice:prior.voice};l.ringing=fade!=null?prior.voice:null;}l.mono=null;return;}
    // One note at a time: a new note takes over from one that is still fading.
    if(!prior&&l.ringing){l.ringing.release(t,false,.05);l.ringing=null;}
    if(prior&&next.id===prior.id&&next.m===prior.m)return;
    const overlap=!!prior;
    // A connected pitch can carry its envelope. A ghost or a change of
    // strike strength asks for a fresh attack, including on overlapping pads.
    const carry=prior&&!prior.ghost&&!next.opts.ghost&&prior.accent===!!next.opts.accent;
    // Notes from v0.22 on ask for this. Older takes still sound the way they were kept.
    const age=prior?Math.max(0,t-prior.at-n(v.attack)):0,faded=!!next.opts.fresh&&!!prior&&!deliberateSlide&&n(v.sustain)+(1-n(v.sustain))*Math.exp(-4.6*age/Math.max(.01,n(v.decay)))<.35;
    if(carry&&!faded&&(deliberateSlide||(v.legato&&next.m!==prior.m))){
      const d=deliberateSlide?.015:(v.glideMode==='off'?0:n(v.glide));
      prior.voice.pitch(next.m,t,d);l.mono={...prior,m:next.m,id:next.id};
    }else{
      prior?.voice.release(t,true);
      const voice=playVoice(l,v,next.m,next.opts,t,l.last,overlap);
      l.mono={m:next.m,id:next.id,ghost:!!next.opts.ghost,accent:!!next.opts.accent,voice,at:t};
    }
    l.last=next.m;
  }
  function on(id,midi,opts={},at){
    if(disposed||!Number.isFinite(midi))return;
    const t=when(at);
    if(held.has(id))off(id,t);
    const entry={id,m:midi,opts};held.set(id,entry);
    layers.forEach((l,i)=>{
      const v=current.layers[i];if(v.enabled===false)return;
      if(v.mono)refreshMono(l,v,t);
      else {l.poly.set(id,playVoice(l,v,midi,opts,t,l.last,l.poly.size>0));l.last=midi;}
    });
  }
  function off(id,at,fade=null){
    if(!held.delete(id))return;
    const t=when(at);
    layers.forEach((l,i)=>{
      const v=current.layers[i];if(v.enabled===false)return;
      if(v.mono)refreshMono(l,v,t,false,fade);
      else{const x=l.poly.get(id);x?.release(t,false,fade);if(x)l.out={id,voice:x};l.poly.delete(id);}
    });
  }
  // Let the last note that ended ring for longer.
  function ring(id,fade,at){
    const t=when(at);layers.forEach((l,i)=>{if(l.out?.id!==id||l.mono)return;l.out.voice.release(t,false,fade);if(current.layers[i].mono)l.ringing=l.out.voice;});
  }
  function slide(id,midi,at){
    const entry=held.get(id);if(!entry||!Number.isFinite(midi)||midi===entry.m)return;
    const t=when(at);entry.m=midi;
    layers.forEach((l,i)=>{
      const v=current.layers[i];if(v.enabled===false)return;
      if(v.mono)refreshMono(l,v,t,true);
      else if(entry.opts.ghost){
        l.poly.get(id)?.release(t,true);
        l.poly.set(id,playVoice(l,v,midi,entry.opts,t));
      }else l.poly.get(id)?.pitch(midi,t,.012);
    });
  }
  function clearHeld(t){
    held.clear();layers.forEach(l=>{l.ringing?.release(t,true);l.ringing=l.out=null;l.mono?.voice.release(t,true);l.mono=null;l.poly.forEach(v=>v.release(t,true));l.poly.clear();l.last=null;});
  }
  function mute(at){
    if(disposed)return;
    const t=when(at);clearHeld(t);
    // Old oscillator releases and delay/convolution tails belong to old paths only.
    layers.forEach(l=>{
      const old=l.sum;l.rack.close(t,true);l.sum=gain(ctx);l.rack=makeRack(ctx,l.sum,l.level,retire);
      retire(()=>disconnect(old),t+.02);
    });
    finalRack.close(t,true);route(current,t,true);
  }
  function setPatch(p,at){
    if(disposed)return;
    const t=when(at),next=normalPatch(p);
    patch=current;current=next;
    layers.forEach((l,i)=>{
      const previous=patch.layers[i],v=next.layers[i];
      if(previous.mono!==v.mono||previous.enabled!==v.enabled||parts(previous)!==parts(v)){
        // The held note is rebuilt with the new parts. The old one fades under it, so there is no gap and no click.
        l.mono?.voice.release(t,false,.09);l.mono=null;l.poly.forEach(x=>x.release(t,false,.09));l.poly.clear();
        if(v.enabled!==false){
          const joined={...v,attack:.03,pitchEnv:0};
          if(v.mono)refreshMono(l,joined,t);
          else for(const {id,m,opts} of held.values())l.poly.set(id,playVoice(l,joined,m,opts,t));
        }
      }else{
        l.mono?.voice.change(v,previous,t);l.poly.forEach(x=>x.change(v,previous,t));
      }
    });
    route(next,t);
  }
  function dispose(){
    if(disposed)return;
    disposed=true;const t=ctx.currentTime;clearHeld(t);
    layers.forEach(l=>{l.rack.close(t);[l.sum,l.level,l.pan,l.meter].forEach(disconnect);});
    finalRack.close(t);timers.forEach(clearTimeout);timers.clear();
    garbage.forEach(f=>f());garbage.clear();
    rigs.delete(rig);[main,bus,limit,around,analyser,dummy,rawAnalyser,splitter,...stereoAnalysers].forEach(disconnect);
  }
  route(current,ctx.currentTime);
  return {on,off,ring,slide,mute,setPatch,sweep,analyser,rawAnalyser,stereoAnalysers,layerAnalysers:layers.map(l=>l.meter),dispose};
}

export { PULSES, HOPS };
export function tailDuration(p) {
  function effects(pedals) {
    return (pedals||[]).reduce((sum,pedal)=>{
      if(pedal.enabled===false)return sum;
      if(pedal.type==='reverb')return sum+n(pedal.decay,1.2)+n(pedal.predelay);
      if(pedal.type==='delay'){
        const sec=pedal.sync?clamp(60/n(p.bpm,100)*pedal.sync,.012,4):n(pedal.time,.24);
        return sum+sec*(2+Math.log(.0001)/Math.log(clamp(n(pedal.feedback,.35),.001,.88)));
      }
      return sum;
    },0);
  }
  return 1+effects(p.pedals)+Math.max(0,...p.layers.map(v=>n(v.release,.1)*1.4+effects(v.pedals)));
}

// A recalled instrument gets its own signal path. Held notes, releases and echoes
// stay attached to their original instrument until their natural end or a hard mute.
// Light mode: live notes use at most three oscillators a voice. Anything rendered from notes keeps them all.
let thin=false;
export const setThin=v=>{thin=!!v;};
export function makeEngine(ctx, destination=ctx.destination) {
  const generations=new Set(), owner=new Map(), offline=typeof ctx.startRendering==='function';
  const mixed=ctx.createAnalyser();
  mixed.fftSize=4096;
  mixed.connect(destination);
  function create() {
    const out=gain(ctx);if(offline)out.connect(mixed);
    const generation={engine:makePatchEngine(ctx,out), out, patch:defaultPatch(), held:new Set(),
      used:false, timer:0, awake:offline, quiet:0, dozer:0};
    generations.add(generation);
    return generation;
  }
  let active=create(), disposed=false, warmed='';
  // Reverb and echo keep a phone busy even in silence. So an instrument comes off the line when its last note has rung out, and goes back on with the next.
  function wake(g){if(!g.awake){g.awake=true;g.out.connect(mixed);}}
  function doze(g,t){
    if(offline)return;g.quiet=Math.max(g.quiet,t+tailDuration(g.patch)+(g.fade||0)+.5);if(g.dozer)return;
    const look=()=>{g.dozer=0;if(disposed||!g.awake||g.held.size||!generations.has(g))return;const left=g.quiet-ctx.currentTime;
      if(left>.01){g.dozer=setTimeout(look,Math.max(250,left*1000));return;}g.awake=false;try{g.out.disconnect(mixed);}catch{/* gone */}};
    g.dozer=setTimeout(look,250);
  }
  function discard(g) {
    clearTimeout(g.timer);clearTimeout(g.dozer);g.engine.dispose();disconnect(g.out);generations.delete(g);
  }
  // Only the sound you just left rings out in full. Older ones fade in a moment, so quick changes never pile up.
  const leaving=[];
  function clearOut(newest) {
    const k=leaving.indexOf(newest);if(k>=0)leaving.splice(k,1);leaving.push(newest);
    for(const g of leaving.slice(0,-1)){if(g.held.size)continue;leaving.splice(leaving.indexOf(g),1);if(!generations.has(g))continue;clearTimeout(g.timer);g.out.gain.setTargetAtTime(0,ctx.currentTime,.05);g.timer=setTimeout(()=>discard(g),320);}
  }
  function retire(g,t,hard=false) {
    if(g===active||g.held.size||offline)return;
    if(!hard)clearOut(g);
    clearTimeout(g.timer);
    const end=t+(hard?.03:tailDuration(g.patch)+(g.fade||0));
    function check() {
      if(disposed||g.held.size)return;
      if(ctx.currentTime+.005>=end){discard(g);return;}
      g.timer=setTimeout(check,Math.max(100,(end-ctx.currentTime)*1000));
    }
    check();
  }
  function setPatch(p,t=ctx.currentTime) {
    if(disposed)return;
    const old=active;
    const recall=old.patch.name!==p.name||old.patch.layers.some((v,i)=>v.name!==p.layers[i]?.name);
    if(recall&&old.used){
      active=create();
      retire(old,t);
    }
    active.patch=normalPatch(p);active.engine.setPatch(p,t);
    if(!offline)for(const v of active.patch.layers)if(v.enabled!==false){const kinds=[v.waveform,some(v.morph)?v.waveB:''].filter(isTexture),want=kinds.join()+n(v.offset);if(kinds.length&&want!==warmed){warmed=want;warmTexture(ctx,kinds,n(v.offset));}}
  }
  function off(id,t=ctx.currentTime,fade=null) {
    const g=owner.get(id);if(!g)return;
    if(fade!=null)g.fade=Math.max(g.fade||0,fade);g.engine.off(id,t,fade);g.held.delete(id);owner.delete(id);retire(g,t);if(!g.held.size)doze(g,t);
  }
  function on(id,m,opts,t=ctx.currentTime) {
    if(disposed)return;
    if(owner.has(id))off(id,t);
    wake(active);active.used=true;active.held.add(id);owner.set(id,active);active.engine.on(id,m,opts,t);
  }
  return {
    on,off,setPatch,analyser:mixed,ring(id,fade,t=ctx.currentTime){for(const g of generations){g.fade=Math.max(g.fade||0,fade);g.engine.ring(id,fade,t);if(g.awake&&!g.held.size)doze(g,t);}},sweep(now=ctx.currentTime){for(const g of generations)g.engine.sweep(now);},
    slide(id,m,t){owner.get(id)?.engine.slide(id,m,t);},
    mute(t=ctx.currentTime){
      if(disposed)return;owner.clear();
      for(const g of generations){g.held.clear();g.engine.mute(t);retire(g,t,true);if(g.awake)doze(g,t);}
    },
    get layerAnalysers(){return active.engine.layerAnalysers;},
    get rawAnalyser(){return active.engine.rawAnalyser;},
    get stereoAnalysers(){return active.engine.stereoAnalysers;},
    dispose(){
      if(disposed)return;disposed=true;owner.clear();
      for(const g of generations)discard(g);
      disconnect(mixed);
    }
  };
}
