// Local-only audio analysis, WAV encoding, and editable take transformations.
export const clone = value => JSON.parse(JSON.stringify(value));
export const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
export const noteName = n => ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][((Math.round(n)%12)+12)%12];
export const presetNames = ['Round Bass','Rubber Bass','Hollow Reed','Wood Pluck','Glass Bell','Slow Bloom'];
export function download(blob,name) {
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url; a.download=name; document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// The same file as wav(), written a slice at a time so the screen never freezes on a long song.
export async function wavSliced(buffer,pause,frames=buffer.length) {
  const channels=buffer.numberOfChannels,n=Math.min(buffer.length,frames),size=n*channels*2;
  if (size>450e6) throw Error('This song exceeds the phone export limit.');
  const head=await wav({numberOfChannels:channels,sampleRate:buffer.sampleRate,length:0,getChannelData:()=>new Float32Array(0)}).arrayBuffer();
  const bytes=new ArrayBuffer(44+size),out=new Int16Array(bytes,44),d=new DataView(bytes);
  new Uint8Array(bytes).set(new Uint8Array(head));d.setUint32(4,36+size,true);d.setUint32(40,size,true);
  const data=Array.from({length:channels},(_,c)=>buffer.getChannelData(c)),step=1<<17;
  for(let from=0;from<n;from+=step){
    const to=Math.min(n,from+step);
    for(let c=0;c<channels;c++){const x=data[c];for(let i=from,k=from*channels+c;i<to;i++,k+=channels){const v=x[i];if(v!==0){const s=v>1?1:v<-1?-1:v;out[k]=Math.round(s*(s<0?32768:32767));}}}
    await pause();
  }
  return new Blob([bytes],{type:'audio/wav'});
}
export function wav(buffer, offset=0, frames=buffer.length) {
  const channels=buffer.numberOfChannels, sr=buffer.sampleRate;
  const size=(offset+frames)*channels*2;
  if (size>450e6) throw Error('This stem exceeds the phone export limit. Export a shorter region.');
  const bytes=new ArrayBuffer(44+size), d=new DataView(bytes);
  const str=(pos,s)=>[...s].forEach((c,i)=>d.setUint8(pos+i,c.charCodeAt(0)));
  str(0,'RIFF'); d.setUint32(4,36+size,true); str(8,'WAVE'); str(12,'fmt ');
  d.setUint32(16,16,true); d.setUint16(20,1,true); d.setUint16(22,channels,true);
  d.setUint32(24,sr,true); d.setUint32(28,sr*channels*2,true); d.setUint16(32,channels*2,true);
  d.setUint16(34,16,true); str(36,'data'); d.setUint32(40,size,true);
  for(let c=0;c<channels;c++){
    const data=buffer.getChannelData(c), end=Math.min(frames,data.length);
    for(let i=0;i<end;i++) {
      const sample=clamp(data[i],-1,1);
      d.setInt16(44+((offset+i)*channels+c)*2,Math.round(sample*(sample<0?32768:32767)),true);
    }
  }
  return new Blob([bytes],{type:'audio/wav'});
}
export function demo(ctx) {
  const bpm=84, beat=60/bpm, sr=24000, out=ctx.createBuffer(1,Math.ceil(sr*beat*16),sr);
  const samples=out.getChannelData(0), chords=[[52,59,64,67],[48,55,60,64],[43,55,59,62],[50,57,62,66]];
  let seed=7;const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)*2-1;
  function pluck(midi,start,len,volume){
    const f=440*2**((midi-69)/12), begin=Math.floor(start*sr);
    for(let i=0;i<len*sr && begin+i<samples.length;i++){
      const t=i/sr; samples[begin+i]+=volume*Math.min(1,t/.004)*Math.exp(-3*t)*
      (Math.sin(2*Math.PI*f*t)+.48*Math.exp(-2*t)*Math.sin(2*Math.PI*2*f*t)+.29*Math.exp(-4*t)*Math.sin(2*Math.PI*3*f*t)+noise()*.14*Math.exp(-50*t));
    }
  }
  chords.forEach((ch,k)=>{[0,.5,1,1.5,2].forEach((n,i)=>pluck(ch[i%4],(4*k+n)*beat,beat,.18));
    ch.forEach((n,j)=>pluck(n,(4*k+3.25)*beat+j*.012,beat*.7,.12));});
  return out;
}
export function peaks(buffer,n=320){
  const x=buffer.getChannelData(0), out=[];
  for(let i=0;i<n;i++){const a=Math.floor(i*x.length/n),b=Math.floor((i+1)*x.length/n);
    let peak=0;for(let j=a;j<b;j+=Math.max(1,Math.floor((b-a)/100)))peak=Math.max(peak,Math.abs(x[j]));out.push(peak);}
  return out;
}
// Analyze one section at a time. Separate the evidence for a key from the
// evidence for a pulse: a sustained chord and a drum loop need different answers.
export function analyze(buffer,a,b,meter=4,options={}){
  const sr=buffer.sampleRate, startSample=Math.max(0,Math.floor(a*sr)), endSample=Math.min(buffer.length,Math.ceil(b*sr));
  const samples=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const h=new Float64Array(12),n=1536;
  const count=Math.min(96,Math.max(4,Math.ceil((b-a)*4))),hop=Math.max(1,Math.floor(sr/6000)),fs=sr/hop;
  const powers=new Float64Array(60),win=Float64Array.from({length:n},(_,j)=>.5-.5*Math.cos(2*Math.PI*j/(n-1)));
  const coeff=Array.from({length:60},(_,i)=>2*Math.cos(2*Math.PI*(440*2**((i+32-69)/12))/fs));
  const frame=new Float64Array(n);
  const lowAlpha=1-Math.exp(-2*Math.PI*160/sr),highAlpha=1-Math.exp(-2*Math.PI*1400/sr);
  let lo=0,hi=0,total=0,peak=0,activeFrames=0,tonalFrames=0;
  for(let k=0;k<count;k++){
    const start=startSample+Math.floor(k/Math.max(1,count-1)*Math.max(0,endSample-startSample-n*hop));
    // Use the louder channel for this excerpt, including stereo files with a silent left channel.
    let loudest=-1,channel=samples[0];
    for(const ch of samples){
      let energy=0;
      for(let j=start;j<Math.min(endSample,start+n*hop);j+=hop*4)energy+=ch[j]*ch[j];
      if(energy>loudest){loudest=energy;channel=ch;}
    }
    for(let j=0;j<n;j++){
      const idx=start+j*hop,v=idx<endSample?channel[idx]:0;frame[j]=v*win[j];peak=Math.max(peak,Math.abs(v));
    }
    if(loudest<.000001)continue;
    activeFrames++;
    // Estimate low and upper-band energy from the original stereo PCM. These
    // two broad bands are independent of which notes the pitch detector finds.
    const until=Math.min(endSample,start+n*hop);
    for(const ch of samples){
      let bass=0,mid=0,lowPass=0,highPass=0;
      for(let j=start;j<until;j++){
        const sample=ch[j];lowPass+=lowAlpha*(sample-lowPass);bass+=lowAlpha*(lowPass-bass);
        mid+=highAlpha*(sample-mid);const hp=sample-mid;highPass+=highAlpha*(hp-highPass);
        lo+=bass*bass;hi+=(hp-highPass)**2;total+=sample*sample;
      }
    }
    for(let i=0;i<60;i++){
      let p=0,q=0,u=0;const c=coeff[i];
      for(let j=0;j<n;j++){u=frame[j]+c*p-q;q=p;p=u;}
      powers[i]=Math.sqrt(Math.max(0,p*p+q*q-c*p*q));
    }
    const max=Math.max(...powers,.01);
    const tonal=max>.069*powers.reduce((sum,v)=>sum+v,0);
    if(tonal)tonalFrames++;
    for(let i=1;i<59;i++){
      if(powers[i]<powers[i-1]||powers[i]<powers[i+1]||powers[i]<max*.06)continue;
      const weight=(powers[i]/max)**1.65;
      if(tonal)h[(i+32)%12]+=weight;

    }
  }
  const rhythm=options.rhythm===false?null:estimateRhythm(buffer,a,b,meter);
  const result={keys:[],low:total?lo/total:0,high:total?hi/total:0,audible:peak>.0001||!!rhythm,rhythm};
  if(tonalFrames<Math.min(3,count)||tonalFrames<activeFrames*.18||!total||h.filter(v=>v>Math.max(...h)*.12).length<3)return result;
  const profiles={major:[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],minor:[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17]};
  const keys=[],mean=h.reduce((m,v)=>m+v)/12;
  for(const [scale,p] of Object.entries(profiles)){const pm=p.reduce((m,v)=>m+v)/12;
    for(let r=0;r<12;r++){let xy=0,xx=0,yy=0;
      for(let j=0;j<12;j++){const v=h[(j+r)%12]-mean,w=p[j]-pm;xy+=v*w;xx+=v*v;yy+=w*w;}
      keys.push({root:r,scale,score:xy/Math.sqrt(xx*yy||1)});}}
  keys.sort((l,r)=>r.score-l.score);
  if(keys[0].score>.42)result.keys=keys.slice(0,3);
  return result;
}

// The first way listens for single hits. When that isn't sure, as with singing or strumming, the second looks for one pulse that holds through the whole recording.
export function estimateRhythm(buffer,a,b,meter=4){return hitRhythm(buffer,a,b,meter)||steadyRhythm(buffer,a,b,meter);}
function steadyRhythm(buffer,a,b,meter){
  const sr=buffer.sampleRate,dt=.01,start=Math.max(0,Math.round(a*sr)),end=Math.min(buffer.length,Math.round(b*sr)),frames=Math.floor((end-start)/sr/dt);if(frames<1500)return null;
  const ch=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)),hop=Math.max(1,Math.floor(sr/11025)),fs=sr/hop,cuts=[200,500,1200,2800],k=cuts.map(f=>1-Math.exp(-2*Math.PI*f/fs)),lp=new Float64Array(8),bands=5,prev=new Float64Array(bands),nov=new Float64Array(frames),low=new Float64Array(frames);
  // How much louder each of five bands gets, every hundredth of a second.
  for(let n=0;n<frames;n++){const e=new Float64Array(bands);let c=0;for(let i=start+Math.round(n*dt*sr),to=start+Math.round((n+1)*dt*sr);i<to&&i<end;i+=hop){let x=0;for(const d of ch)x+=d[i];let was=0;for(let j=0;j<4;j++){lp[j]+=k[j]*(x-lp[j]);lp[j+4]+=k[j]*(lp[j]-lp[j+4]);const v=lp[j+4]-was;e[j]+=v*v;was=lp[j+4];}e[4]+=(x-was)**2;c++;}
    for(let j=0;j<bands;j++){const v=Math.log1p(300*Math.sqrt(e[j]/(c||1))),up=Math.max(0,v-prev[j]);if(n)nov[n]+=up;if(!j)low[n]=up;prev[j]+=.6*(v-prev[j]);}}
  let run=0;const flat=new Float64Array(frames),W=100;for(let n=0;n<frames;n++){run+=nov[n]-(n>=W?nov[n-W]:0);flat[n]=Math.max(0,nov[n]-run/Math.min(n+1,W));}const mean=flat.reduce((x,y)=>x+y,0)/frames;for(let n=0;n<frames;n++)flat[n]-=mean;
  const at=f=>{const w=2*Math.PI*f*dt,cw=Math.cos(w),sw=Math.sin(w);let c=1,s=0,x=0,y=0;for(let n=0;n<frames;n++){x+=flat[n]*c;y+=flat[n]*s;const q=c*cw-s*sw;s=s*cw+c*sw;c=q;}return [x,y,x*x+y*y];};
  const fine=Math.min(.2,20/(frames*dt)),P=new Map(),get=q=>{const key=Math.round(q/fine);let v=P.get(key);if(v===undefined)P.set(key,v=at(key*fine/60)[2]);return v;},all=[];for(let q=40;q<=360;q+=fine)all.push(get(q));const mid=all.reduce((x,y)=>x+y,0)/all.length;if(!(mid>0))return null;
  let best=null;for(let q=62;q<=180;q+=fine){const one=get(q)/mid,two=get(q*2)/mid,score=(Math.min(one,60)+Math.min(two,60)*.8)*(1-.25*Math.abs(Math.log2(q/108)));if(one>4&&(!best||score>best.score))best={q,score,one,two};}
  if(!best||best.score<26)return null;let top=best.q,most=0;for(let q=best.q-fine;q<=best.q+fine;q+=fine/12){const v=at(q/60)[2]+at(q/30)[2];if(v>most){most=v;top=q;}}
  // Most songs are made to a whole number, and this close it is one.
  const whole=Math.round(top);if(Math.abs(top-whole)<.12)top=whole;const beat=60/top,[x,y]=at(top/60);let phase=Math.atan2(y,x)/(2*Math.PI)*beat;if(phase<0)phase+=beat;
  meter=clamp(Math.round(meter)||4,1,12);const sum=new Float64Array(meter),n0=Math.floor((frames*dt-phase)/beat);for(let i=0;i<n0;i++){const m=Math.round((phase+i*beat)/dt);for(let d=-3;d<=3;d++)sum[i%meter]+=(low[m+d]||0);}const order=Array.from(sum,(v,i)=>({i,v})).sort((l,r)=>r.v-l.v),accentClear=meter===1||order[0].v>order[1].v*1.15;
  return {bpm:+top.toFixed(2),downbeat:+(a+phase+(accentClear?order[0].i:0)*beat).toFixed(3),meter,accentClear,excerpt:frames*dt};
}
function hitRhythm(buffer,a,b,meter=4){
  const sr=buffer.sampleRate,step=Math.max(1,Math.round(sr*.01)),dt=step/sr;
  const start=Math.max(0,Math.round(a*sr)),end=Math.min(buffer.length,Math.round(b*sr));
  const frames=Math.min(Math.floor((end-start)/step),Math.floor(90/dt));
  if(frames*dt<2)return null;
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const stride=Math.max(1,Math.floor(sr/10000)),rise=new Float64Array(frames);
  let prior=0;
  for(let k=0;k<frames;k++){
    let power=0,count=0;
    for(const ch of channels){
      for(let i=start+k*step;i<start+(k+1)*step;i+=stride){power+=ch[i]*ch[i];count++;}
    }
    const level=Math.sqrt(power/count);
    rise[k]=Math.max(0,level-prior*1.16);
    prior=level*.7+prior*.3;
  }
  const attacks=[];let loudest=0;
  for(const x of rise)loudest=Math.max(loudest,x);
  if(loudest<.00015)return null;
  for(let k=0;k<frames;k++){
    if(rise[k]<Math.max(.0001,loudest*.045))continue;
    const local=rise.subarray(Math.max(0,k-4),Math.min(frames,k+5));
    if(rise[k]!==Math.max(...local))continue;
    const t=k*dt,last=attacks.at(-1);
    if(last&&t-last.t<.075){if(rise[k]>last.w){last.w=rise[k];last.t=t;}continue;}
    attacks.push({t,w:rise[k]});
  }
  if(attacks.length<5||attacks.at(-1).t-attacks[0].t<1.7)return null;

  // Fold weighted attacks around each possible beat. Occupancy discourages
  // double tempo on a sparse pulse; offbeats can still contribute to the fit.
  const bins=32,hist=new Float64Array(bins),sum=attacks.reduce((v,onset)=>v+onset.w,0);
  const duration=attacks.at(-1).t-attacks[0].t;
  function grade(bpm){
    const beat=60/bpm;hist.fill(0);
    for(const {t,w} of attacks)hist[Math.round((t/beat%1)*bins)%bins]+=w;
    let matched=0,phaseBin=0;
    for(let i=0;i<bins;i++){
      const subtotal=hist[i]+hist[(i+1)%bins]+hist[(i+bins-1)%bins]+.5*(hist[(i+2)%bins]+hist[(i+bins-2)%bins]);
      if(subtotal>matched){matched=subtotal;phaseBin=i;}
    }
    const phase=phaseBin*beat/bins;
    let hit=0,offbeatWeight=0,last=-Infinity;
    for(const {t,w} of attacks){
      const n=(t-phase)/beat,near=Math.round(n),error=Math.abs(near-n);
      if(error<.08&&near!==last){hit++;last=near;}
      if(error>.42)offbeatWeight+=w;
    }
    const coverage=Math.min(1,hit/(Math.floor(duration/beat)+1)),alignment=matched/sum;
    const pulse=(alignment+.24*offbeatWeight/sum)*Math.sqrt(coverage);
    const score=pulse*(1-.09*Math.abs(Math.log2(bpm/105)));
    return {bpm,beat,phase,score,coverage,alignment};
  }
  // A whole-BPM pass loses alignment over long recordings. The fine pass covers
  // the full range so a fractional tempo (or a long loop) can win directly.
  let best=null;
  for(let i=500;i<=1850;i++){const r=grade(i/10);if(!best||r.score>best.score)best=r;}
  // A fast eighth-note figure with gaps can be heard at half time. Prefer
  // that reading when the slower pulse is well supported and the fast grid
  // is incomplete. Even, fast quarter-note attacks keep their original pace.
  if(best.bpm>150&&best.coverage<.88){
    const slower=grade(best.bpm/2);
    if(slower.score>=best.score*.73&&slower.coverage>=.6)best=slower;
  }
  if(best.score<.36||best.alignment<.3||best.coverage<.44)return null;
  const {beat,phase}=best;
  const aligned=attacks.filter(e=>Math.abs((e.t-phase)/beat-Math.round((e.t-phase)/beat))<.09);
  if(aligned.length<5)return null;
  // Fit a line to inlier attacks for a more accurate period and a sample-relative
  // phase. Group accents by the chosen meter to propose a downbeat.
  let count=0,sx=0,sy=0,sxx=0,sxy=0;
  for(const {t,w} of aligned){const x=Math.round((t-phase)/beat);count+=w;sx+=w*x;sy+=w*t;sxx+=w*x*x;sxy+=w*x*t;}
  const slope=(count*sxy-sx*sy)/(count*sxx-sx*sx),intercept=(sy-slope*sx)/count;
  if(!Number.isFinite(slope)||slope<=0)return null;
  meter=clamp(Math.round(meter)||4,1,12);
  const strength=new Float64Array(meter),occurrences=new Float64Array(meter);
  for(const {t,w} of aligned){
    const beatIndex=Math.round((t-intercept)/slope),barBeat=((beatIndex%meter)+meter)%meter;
    strength[barBeat]+=w;occurrences[barBeat]++;
  }
  const ordered=Array.from(strength,(v,i)=>({i,v:v/Math.max(1,occurrences[i])})).sort((x,y)=>y.v-x.v);
  const accentClear=meter===1||(occurrences[ordered[0].i]>=2&&ordered[0].v>ordered[1].v*1.22);
  const firstIndex=Math.round((aligned[0].t-intercept)/slope);
  const barBeat=accentClear?ordered[0].i:((firstIndex%meter)+meter)%meter;
  const beatsIn= ((barBeat-firstIndex)%meter+meter)%meter;
  const downbeat=Math.max(0,intercept+(firstIndex+beatsIn)*slope);
  return {bpm:+(60/slope).toFixed(2),downbeat:+(a+downbeat).toFixed(3),meter,accentClear,excerpt:frames*dt};
}

// A short story for each slot and sound: who made this kind of bass part famous.
export const BASS_LEGENDS={
  'Blend · Round Bass':{who:'Malcolm Cecil',text:'A BBC Radio Orchestra bassist turned electronics wizard. With Robert Margouleff he built TONTO, a giant Moog-based synth, and programmed Stevie Wonder’s sounds from Music of My Mind to Fulfillingness’ First Finale.',listen:'the round Moog bass under the clavinet in “Superstition”'},
  'Fill · Wood Pluck':{who:'Robby Wedel',text:'He came along with a borrowed Moog modular and worked out how to lock its sequencer to a click track. That gave Giorgio Moroder the nonstop pulse of Donna Summer’s “I Feel Love” (1977).',listen:'short plucks in constant motion, with every gap filled'},
  'Fill · Round Bass':{who:'Kashif',text:'He first played synth bass on a Minimoog in B.T. Express. Later he wrote Evelyn King’s “Love Come Down” (1982) and played its keys and Minimoog bass himself.',listen:'sparse chords, with a low line carrying the weight'},
  'Stand out · Rubber Bass':{who:'Bernie Worrell, “the Wizard of Woo”',text:'Bootsy Collins passed on the bass part for Parliament’s “Flash Light”, so Bernie played it on three or four linked Minimoogs.',listen:'a meaty, swaggering line that you cannot miss'}
};
export function suggestRecipes(result){
  if(!result.audible)return [];
  const low=clamp(result.low,0,1),high=clamp(result.high,0,1),beat=60/(result.rhythm?.bpm||96);
  const ms=(fraction)=>Math.round(clamp(beat*fraction,.035,.32)*1000)/1000;
  const out=[
    {role:'Blend',voice:'Round Bass',why:'A rounded attack leaves space for the guitar.',settings:{cutoff:Math.round(1450-720*high),subMix:+(.14-.11*low).toFixed(2),release:ms(.19-.07*low)}},
    {role:'Fill',voice:low>.35?'Wood Pluck':'Round Bass',why:low>.35?'A short pluck fills the spaces between low notes.':'A deeper layer gives a light low end more weight.',settings:{cutoff:Math.round(920+620*low),subMix:+(.31-.28*low).toFixed(2),release:ms(.42-.3*low)}},
    {role:'Stand out',voice:'Rubber Bass',why:'A resonant attack gives the line an audible edge.',settings:{cutoff:Math.round(950+960*low+350*high),subMix:+(.10-.08*low).toFixed(2),release:ms(.15),resonance:+(3+3*(1-high)).toFixed(1)}}
  ];
  for(const r of out)r.legend=BASS_LEGENDS[r.role+' · '+r.voice]||null;
  return out;
}
export function sorted(events){return events.sort((a,b)=>a.t-b.t);}
export function noteSpans(take,withSlides=false){
  const active=new Map(),notes=[];
  for(const e of take.events){
    if(e.type==='on'){
      if(active.has(e.id))active.get(e.id).end=e.t;
      const n={on:e,end:take.duration};if(withSlides)n.slides=[];active.set(e.id,n);notes.push(n);
    } else if(withSlides&&e.type==='slide'&&active.has(e.id)){
      active.get(e.id).slides.push(e);
    } else if(e.type==='off'&&active.has(e.id)){active.get(e.id).end=e.t;active.delete(e.id);}
    else if(e.type==='mute'){for(const n of active.values())n.end=e.t;active.clear();}
  }
  return notes;
}
// Splice with note identities isolated. Re-open notes held across the crop boundary and close at its edge.
export function sliceEvents(take,a,b,tag,includePatch=true){
  const held=new Map(),out=[];let lastPatch=null;
  for(const e of take.events){if(e.t>=a)break;
    if(e.type==='on')held.set(e.id,{...e});
    if(e.type==='slide'&&held.has(e.id))held.get(e.id).midi=e.midi;
    if(e.type==='off')held.delete(e.id);
    if(e.type==='mute')held.clear();if(e.type==='patch')lastPatch=e.patch;}
  if(includePatch)out.push({type:'patch',patch:clone(lastPatch||take.patch),t:a});
  for(const e of held.values())out.push({...e,t:a,id:tag+e.id});
  for(const e of take.events){if(e.t<a||e.t>=b||(!includePatch&&e.type==='patch'))continue;
    out.push({...clone(e),...(e.id!=null?{id:tag+e.id}:{})});
    if(e.type==='on')held.set(e.id,e);if(e.type==='off')held.delete(e.id);if(e.type==='mute')held.clear();}
  for(const id of held.keys())out.push({type:'off',id:tag+id,t:b});
  return out;
}

/* ---------- Song structure ----------
   Splits a track into parts on its bar grid wherever loudness, tone or harmony
   change (key changes count extra), then names the parts by how they repeat:
   the loudest repeating part is the chorus, the other repeating part the verse,
   a quiet start the intro, a quiet or short finish the ending. The names are
   guesses from the audio alone, so every one can be renamed. */
export function songStructure(buffer,{bpm,meter=4,downbeat=0,keyMap=[],fixed=false}={}){
  const sr=buffer.sampleRate,dur=buffer.length/sr,D=Math.max(1,Math.round(sr/11025)),rate=sr/D;
  const n0=Math.floor(buffer.length/D),mono=new Float32Array(n0),chs=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  for(const ch of chs)for(let i=0,j=0;i<n0;i++,j+=D){let s=0;for(let k=0;k<D;k++)s+=ch[j+k]||0;mono[i]+=s/D/chs.length;}
  // Short frames are measured once; any bar grid is then built from them.
  const L0=bpm>0?60/bpm*meter:2,hopT=Math.min(.25,L0/8),frames=[];
  const hop=2,fs=rate/hop,N=1024,win=Float64Array.from({length:N},(_,j)=>.5-.5*Math.cos(2*Math.PI*j/(N-1)));
  const coeff=Array.from({length:60},(_,i)=>2*Math.cos(2*Math.PI*(440*2**((i+32-69)/12))/fs)),frame=new Float64Array(N),pw=new Float64Array(60);
  for(let t=0;t+hopT<=dur+1e-6;t+=hopT){
    const a=Math.floor(t*rate),b=Math.min(n0,Math.floor((t+hopT)*rate));
    let e=0,d=0,prev=mono[a]||0;for(let i=a;i<b;i++){const v=mono[i];e+=v*v;d+=(v-prev)**2;prev=v;}
    const chroma=new Float64Array(12),s0=a+Math.floor((b-a-N*hop)/2);
    if(s0>=0&&s0+N*hop<=n0){
      for(let j=0;j<N;j++)frame[j]=mono[s0+j*hop]*win[j];
      for(let i=0;i<60;i++){let p=0,q=0,u=0;const c=coeff[i];for(let j=0;j<N;j++){u=frame[j]+c*p-q;q=p;p=u;}pw[i]=Math.sqrt(Math.max(0,p*p+q*q-c*p*q));}
      const max=Math.max(...pw,1e-6);
      for(let i=1;i<59;i++)if(pw[i]>=pw[i-1]&&pw[i]>=pw[i+1]&&pw[i]>max*.08)chroma[(i+32)%12]+=(pw[i]/max)**1.5;
    }
    frames.push({t,e:e/Math.max(1,b-a),d,rms:Math.sqrt(e/Math.max(1,b-a)),chroma});
  }
  const unit=v=>{const m=Math.hypot(...v)||1;return v.map(x=>x/m);};
  const cos=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0);
  function barsFor(L,start){
    const n=Math.floor((dur-start)/L+.15),feats=[];
    for(let k=0;k<n;k++){
      const a=start+k*L,b=a+L,fr=frames.filter(f=>f.t+hopT/2>=a&&f.t+hopT/2<b);
      let e=0,d=0;const chroma=new Array(12).fill(0),env=[];
      for(const f of fr){e+=f.e;d+=f.d;env.push(f.rms);for(let c=0;c<12;c++)chroma[c]+=f.chroma[c];}
      const ms=e/Math.max(1,fr.length),em=env.reduce((s,v)=>s+v,0)/Math.max(1,env.length);
      feats.push({loud:10*Math.log10(ms+1e-9),bright:e?Math.sqrt(d/(e*hopT*rate)):0,busy:em?Math.sqrt(env.reduce((s,v)=>s+(v-em)**2,0)/Math.max(1,env.length))/em:0,chroma});
    }
    for(const key of ['loud','bright','busy']){const v=feats.map(f=>f[key]),m=v.reduce((s,x)=>s+x,0)/Math.max(1,v.length),sd=Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/Math.max(1,v.length))||1;feats.forEach((f,i)=>f['z'+key]=(v[i]-m)/sd);}
    return {n,feats};
  }
  const meanOf=(feats,i,j)=>{const s={loud:0,bright:0,busy:0,chroma:new Array(12).fill(0)},c=Math.max(1,j-i);
    for(let k=i;k<j;k++){const f=feats[k];s.loud+=f.zloud/c;s.bright+=f.zbright/c;s.busy+=f.zbusy/c;for(let t=0;t<12;t++)s.chroma[t]+=f.chroma[t];}
    s.chroma=unit(s.chroma);return s;};
  function noveltyOf(feats,n,start,L){
    const keyBars=(keyMap||[]).slice(1).map(r=>(r.a-start)/L),nov=new Array(n).fill(0);
    for(let j=1;j<n;j++){
      const w=Math.min(4,j,n-j),x=meanOf(feats,j-w,j),y=meanOf(feats,j,j+w);
      let s=Math.abs(x.loud-y.loud)+.6*Math.abs(x.bright-y.bright)+.5*Math.abs(x.busy-y.busy)+2.2*(1-cos(x.chroma,y.chroma));
      if(keyBars.some(kb=>Math.abs(kb-j)<=1))s+=1;
      nov[j]=s*(j%8===0?1.25:j%4===0?1.15:j%2===0?1:.8);
    }
    return nov;
  }
  // A slightly wrong tempo smears every boundary across two bars. Try nearby tempos and keep
  // the grid whose part changes land most sharply on bar lines.
  let best=null;
  const startOf=L=>bpm>0&&downbeat>=0&&downbeat<dur?downbeat:0;
  const tries=bpm>0&&!fixed?[0,-.005,.005,-.01,.01,-.015,.015,-.02,.02,-.025,.025,-.03,.03]:[0];
  for(const dv of tries){
    const L=L0/(1+dv),start=startOf(L),{n,feats}=barsFor(L,start);if(n<8)continue;
    const nov=noveltyOf(feats,n,start,L),v=nov.slice(1).sort((x,y)=>y-x),k=Math.max(2,Math.round(n/8));
    const mean=v.reduce((s,x)=>s+x,0)/v.length||1,score=v.slice(0,k).reduce((s,x)=>s+x,0)/k/mean-(dv?.04:0);
    if(!best||score>best.score)best={score,L,start,n,feats,nov,bpm:bpm>0?Math.round(bpm*(1+dv)*100)/100:undefined};
  }
  if(!best)return {sections:[],bar:L0,bars:0,reason:'The track is too short to split into parts.'};
  const {L,start,n,feats,nov}=best;
  const mean=(i,j)=>meanOf(feats,i,j);
  const vals=nov.slice(1),m=vals.reduce((s,v)=>s+v,0)/vals.length,sd=Math.sqrt(vals.reduce((s,v)=>s+(v-m)**2,0)/vals.length);
  const gap=n>=16?4:2,maxParts=Math.max(2,Math.min(16,Math.round(n/6)));
  const cands=[];for(let j=gap;j<=n-gap;j++)if(nov[j]>=nov[j-1]&&nov[j]>=(nov[j+1]??0)&&nov[j]>m+.35*sd)cands.push(j);
  cands.sort((x,y)=>nov[y]-nov[x]);
  const cuts=[];for(const j of cands){if(cuts.length>=maxParts-1)break;if(cuts.every(c=>Math.abs(c-j)>=gap))cuts.push(j);}
  cuts.sort((x,y)=>x-y);
  const edges=[0,...cuts,n],segs=[];
  for(let i=0;i<edges.length-1;i++){const s=mean(edges[i],edges[i+1]),f0=edges[i],f1=edges[i+1];
    let db=0;for(let k=f0;k<f1;k++)db+=feats[k].loud/(f1-f0);
    segs.push({from:f0+1,to:f1,bars:f1-f0,a:i?start+f0*L:0,b:i===edges.length-2?dur:start+f1*L,db,f:s});}
  // Group parts that sound alike (same chords, similar level and tone).
  const groups=[];
  for(const s of segs){let best=-1,score=.86;
    groups.forEach((g,gi)=>{const t=g[0].f,sim=cos(s.f.chroma,t.chroma)-.18*Math.abs(s.f.loud-t.loud)-.1*Math.abs(s.f.bright-t.bright);if(sim>score){score=sim;best=gi;}});
    if(best<0){groups.push([s]);s.group=groups.length-1;}else{groups[best].push(s);s.group=best;}}
  const letter=i=>String.fromCharCode(65+(i%26));
  const dbs=segs.map(s=>s.db).sort((x,y)=>x-y),med=dbs[Math.floor(dbs.length/2)];
  const count=g=>segs.filter(s=>s.group===g).length;
  const firstS=segs[0],lastS=segs.at(-1);
  if(segs.length>=3&&(firstS.db<med-2||(firstS.bars<=4&&count(firstS.group)===1)))firstS.kind='Intro';
  if(segs.length>=3&&(lastS.db<med-2||(lastS.bars<=4&&count(lastS.group)===1)))lastS.kind='Ending';
  const middle=segs.filter(s=>!s.kind),repeated=[...new Set(middle.map(s=>s.group))].filter(g=>middle.filter(s=>s.group===g).length>=2);
  const loudOf=g=>{const x=middle.filter(s=>s.group===g);return x.reduce((s,v)=>s+v.db,0)/x.length;};
  let chorus=null,verse=null;
  if(repeated.length>=2){chorus=repeated.reduce((x,y)=>loudOf(y)>loudOf(x)?y:x);verse=repeated.filter(g=>g!==chorus).sort((x,y)=>middle.findIndex(s=>s.group===x)-middle.findIndex(s=>s.group===y))[0];}
  else if(repeated.length===1){const g=repeated[0],others=middle.filter(s=>s.group!==g);
    const rest=others.length?others.reduce((s,v)=>s+v.db,0)/others.length:-Infinity;
    if(loudOf(g)>=rest+1)chorus=g;else verse=g;}
  const firstChorus=segs.findIndex(s=>s.group===chorus&&!s.kind);
  segs.forEach((s,i)=>{if(s.kind)return;
    if(s.group===chorus)s.kind='Chorus';
    else if(s.group===verse)s.kind='Verse';
    else if(s.bars<=4&&segs[i+1]?.group===chorus&&chorus!=null)s.kind='Pre-chorus';
    else if(count(s.group)>=2)s.kind='Hook';
    else if(chorus!=null&&firstChorus>=0&&i>firstChorus)s.kind='Bridge';
    else if(verse==null&&s.bars>=6&&(firstChorus<0||i<firstChorus)&&!segs.some(x=>x.kind==='Verse'))s.kind='Verse';
    else s.kind='Part '+letter(s.group);});
  const totals={},seen={};for(const s of segs)totals[s.kind]=(totals[s.kind]||0)+1;
  for(const s of segs){seen[s.kind]=(seen[s.kind]||0)+1;s.name=totals[s.kind]>1&&!s.kind.startsWith('Part')?s.kind+' '+seen[s.kind]:s.kind;}
  return {sections:segs.map(s=>({a:s.a,b:s.b,from:s.from,to:s.to,name:s.name,kind:s.kind,group:letter(s.group)})),bar:L,bars:n,grid:best.bpm?{bpm:best.bpm,meter,downbeat:start}:null};
}
