// Performance mappings live with the preset, so gestures can be recorded as patch events.
import {numberField, onRangeCommit} from './adjustment.js';
import {pedalDefs} from './engine.js';

export function setupExpression(host,controls,api) {
  let heldStomp=null, open=true;
  try { open=localStorage.getItem('phase:expression-visible')!=='off'; } catch {}
  const rail=document.createElement('div');rail.className='expression-rail';rail.id='expression-rail';rail.hidden=!open;
  rail.innerHTML='<button class="stomp" type="button">Bypass</button><label><span></span><input type="range" aria-label="Live expression" min="0" max="1000" step="1"></label><span class="expression-value"></span>';
  host.before(rail);
  const el=selector=>rail.querySelector(selector);
  const button=document.createElement('button');button.textContent='FX';button.title='Show or hide the live expression strip';button.setAttribute('aria-controls',rail.id);button.setAttribute('aria-pressed',String(open));host.insertBefore(button,host.querySelector('#pins'));
  const options=document.createElement('details');options.className='expr-settings';
  options.innerHTML='<summary>Expression &amp; stomp assignment</summary><label>Expression target <select class="target"></select></label><div class="endpoints"><label>Heel <input type="number" class="heel"></label><label>Toe <input type="number" class="toe"></label></div><label>Stomp pedal <select class="pedal"></select></label><label>Switch action <select class="action"><option value="toggle">Toggle</option><option value="hold">Hold to enable</option></select></label>';
  controls.after(options);
  const q=s=>options.querySelector(s);
  function targets(p){
    const values=[];
    for(let i=0;i<2;i++) {
      const pre=i?'B':'A';
      for(const [key,label,lo,hi] of [['cutoff','brightness',100,6500],['vibrato','vibrato',0,90],['pan','pan',-1,1],['level','level',0,1]])values.push({id:pre+'.'+key,label:pre+' · '+label,lo,hi,object:p.layers[i],key});
    }
    const boxes=[p.layers[0].pedals,p.layers[1].pedals,p.pedals], pedals=[];
    boxes.forEach((chain,i)=>(chain||[]).forEach((ped,j)=>{
      const spec=pedalDefs[ped.type];if(!spec)return;
      // Prefer a stable pedal id where the saved rack provides one.
      const id=['A','B','Mix'][i]+'/'+(ped.id??(ped.type+'-'+j));
      const label=['A','B','Mix'][i]+' · '+spec.name;
      pedals.push({id,label,object:ped});
      for(const [key,[name,lo,hi,step]] of Object.entries(spec.params)){
        if(hi-lo<=1&&step===1)continue;
        values.push({id:id+'/'+key,label:label+' · '+name,lo,hi,step,object:ped,key});
      }
    }));
    return {values,pedals};
  }
  const active=(p,list)=>list.find(v=>v.id===p.expression?.target)||list[0];
  const stomp=(p,list)=>list.find(v=>v.id===p.expression?.pedal)||list[0];
  const bounds=(p,t)=>p.expression?.target===t.id?[p.expression.heel??t.lo,p.expression.toe??t.hi]:[t.lo,t.hi];
  const round=n=>Number(n.toFixed(3));
  const field=numberField({label:'Expression numeric value',min:0,max:6500,value:0,
    onCommit:value=>{
      const patch=api.getPatch(), target=active(patch,targets(patch).values);
      target.object[target.key]=value;api.setPatch(patch);api.adjustments.preview();
    }});
  const unit=document.createElement('span');
  el('.expression-value').append(field,unit);
  function sync(){
    if(!open)return;
    const p=api.getPatch(),{values,pedals}=targets(p),t=active(p,values),s=stomp(p,pedals),[lo,hi]=bounds(p,t),v=Number(t.object[t.key]);
    el('label span').textContent=t.label;el('input').value=hi===lo?0:1000*(v-lo)/(hi-lo);
    const valueLabel=round(v)+(t.key==='cutoff'?' Hz':'');
    el('input').setAttribute('aria-label','Live expression: '+t.label);el('input').setAttribute('aria-valuetext',valueLabel);
    field.min=Math.min(lo,hi);field.max=Math.max(lo,hi);field.step=t.step||'any';
    field.inputMode=+field.min<0?'text':'decimal';
    field.setAttribute('aria-label',t.label+' numeric value');field.value=round(v);
    unit.textContent=t.key==='cutoff'?'Hz':t.key==='vibrato'?'¢':'';
    el('button').disabled=!s;el('button').hidden=!s;el('button').textContent=s?s.label:'No pedal';el('button').title=s?'Switch '+s.label:'No pedal on this sound';el('button').setAttribute('aria-pressed',String(!!s?.object.enabled));
  }
  function configure(){
    const p=api.getPatch(),{values,pedals}=targets(p),t=active(p,values),s=stomp(p,pedals),[lo,hi]=bounds(p,t);
    const fill=(control,entries)=>q(control).replaceChildren(...entries.map(t=>new Option(t.label,t.id)));
    fill('.target',values);fill('.pedal',pedals.length?pedals:[{id:'',label:'No pedal on this sound'}]);
    q('.target').value=t.id;q('.pedal').value=s?.id||'';q('.action').value=p.expression?.action||'toggle';
    for(const [id,val] of [['.heel',lo],['.toe',hi]]){const field=q(id);field.min=t.lo;field.max=t.hi;field.step=t.step||'any';field.inputMode=t.lo<0?'text':'decimal';field.value=val;}
  }
  function update(changes){const p=api.getPatch();p.expression={...p.expression,...changes};api.setPatch(p);configure();}
  q('.target').onchange=()=>{const p=api.getPatch(),t=targets(p).values.find(x=>x.id===q('.target').value);update({target:t.id,heel:t.lo,toe:t.hi});};
  for(const k of ['heel','toe']) {
    const field=q('.'+k);
    field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();field.blur();}};
    field.onchange=()=>{
      if(!field.checkValidity()||!Number.isFinite(field.valueAsNumber)){configure();return;}
      const value=field.valueAsNumber;
      update({target:q('.target').value,[k]:value});
      const sound=api.getPatch(), target=active(sound,targets(sound).values);
      target.object[target.key]=value;
      api.adjustments.preview(sound);
    };
  }
  q('.action').onchange=()=>update({action:q('.action').value});q('.pedal').onchange=()=>update({pedal:q('.pedal').value});
  el('input').oninput=()=>{const p=api.getPatch(),t=active(p,targets(p).values),[lo,hi]=bounds(p,t);
    let value=lo+(hi-lo)*Number(el('input').value)/1000;
    if(t.step)value=t.lo+Math.round((value-t.lo)/t.step)*t.step;t.object[t.key]=round(value);api.setPatch(p);};
  onRangeCommit(el('input[type=range]'),()=>api.adjustments.preview(),api.adjustments.allowed);
  function switchPedal(hold,restore=false){
    const p=api.getPatch(),list=targets(p).pedals,s=restore?list.find(t=>t.id===heldStomp?.id):stomp(p,list);
    if(!s)return;if(restore){s.object.enabled=heldStomp.before;heldStomp=null;}else if(hold){heldStomp={id:s.id,before:s.object.enabled};s.object.enabled=true;}else{s.object.enabled=!s.object.enabled;}
    api.setPatch(p);
  }
  el('button').onpointerdown=e=>{if(api.getPatch().expression?.action==='hold'){e.currentTarget.setPointerCapture(e.pointerId);switchPedal(true);}};
  el('button').onlostpointercapture=()=>{if(heldStomp)switchPedal(false,true)};
  el('button').onclick=()=>{if(api.getPatch().expression?.action!=='hold')switchPedal(false)};
  button.onclick=()=>{open=!open;rail.hidden=!open;button.setAttribute('aria-pressed',String(open));
    try { localStorage.setItem('phase:expression-visible',open?'on':'off'); } catch {} sync();};
  api.subscribePatch(sync);sync();return {configure};
}
