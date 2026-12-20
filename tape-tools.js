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
// Windowed pitch-class energy. Use several excerpts, with spectral whitening to limit loud chords.
export function analyze(buffer,a,b){
  const sr=buffer.sampleRate,x=buffer.getChannelData(0),h=new Float64Array(12);
  const count=Math.min(120,Math.max(8,Math.floor((b-a)*4))),n=1536;
  const hop=Math.max(1,Math.floor(sr/5500)),fs=sr/hop;
  const powers=new Float64Array(60), win=Float64Array.from({length:n},(_,j)=>.5-.5*Math.cos(2*Math.PI*j/(n-1)));
  const coeff=Array.from({length:60},(_,i)=>2*Math.cos(2*Math.PI*(440*2**((i+32-69)/12))/fs));
  let lo=0,hi=0,total=0;
  for(let k=0;k<count;k++){
    const start=Math.floor((a+(b-a)*k/count)*sr), frame=new Float64Array(n);
    for(let j=0;j<n;j++)frame[j]=(x[Math.min(x.length-1,start+j*hop)]||0)*win[j];
    for(let i=0;i<60;i++){
      let p=0,q=0,u=0;const c=coeff[i];
      for(let j=0;j<n;j++){u=frame[j]+c*p-q;q=p;p=u;}
      powers[i]=Math.sqrt(Math.max(0,p*p+q*q-c*p*q));
    }
    const max=Math.max(...powers,.01);
    for(let i=1;i<59;i++){
      if(powers[i]<powers[i-1]||powers[i]<powers[i+1])continue;
      const weight=(powers[i]/max)**1.65;
      h[(i+32)%12]+=weight; total+=powers[i]; if(i+32<55)lo+=powers[i];if(i+32>=70)hi+=powers[i];
    }
  }
  if(total<.001)return {keys:[],low:0,high:0};
  const profiles={major:[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],minor:[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17]};
  const keys=[],mean=h.reduce((m,v)=>m+v)/12;
  for(const [scale,p] of Object.entries(profiles)){const pm=p.reduce((m,v)=>m+v)/12;
    for(let r=0;r<12;r++){let xy=0,xx=0,yy=0;
      for(let j=0;j<12;j++){const v=h[(j+r)%12]-mean,w=p[j]-pm;xy+=v*w;xx+=v*v;yy+=w*w;}
      keys.push({root:r,scale,score:xy/Math.sqrt(xx*yy||1)});}}
  return {keys:keys.sort((l,r)=>r.score-l.score).slice(0,3),low:lo/total,high:hi/total};
}
export function sorted(events){return events.sort((a,b)=>a.t-b.t);}
export function noteSpans(take){
  const active=new Map(),notes=[];
  for(const e of take.events){
    if(e.type==='on'){
      if(active.has(e.id))active.get(e.id).end=e.t;
      const n={on:e,end:take.duration};active.set(e.id,n);notes.push(n);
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
