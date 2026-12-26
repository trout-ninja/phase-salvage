// Each row is one chromatic octave. MIDI note 0 is C−1, and 127 is G9.
const banks = [
  {id:'low',name:'Low',base:0,rows:3},
  {id:'original',name:'Original',base:28,rows:3},
  {id:'high',name:'High',base:52,rows:3},
  {id:'wide',name:'Wide',base:0,rows:6}
];
const maxBase = rows => 128-12*rows;
const bounded = (v,low,high,fallback) => Number.isInteger(v)?Math.max(low,Math.min(high,v)):fallback;
function clean(range) {
  const rows = bounded(range?.rows,1,6,3);
  return {base:bounded(range?.base,0,maxBase(rows),28),rows};
}
const same = (a,b) => a.base===b.base && a.rows===b.rows;
const validName = value => typeof value==='string' ? value.trim().slice(0,40) : '';

export function setupPadRange({read,store,noteName,onRemap,status}) {
  const $ = id=>document.getElementById(id);
  const picker=$('range-bank'), rowsField=$('range-rows'), baseField=$('range-low'), nameField=$('range-name');
  const initial=read('phase:pad-range',banks[1]);
  let range=clean(initial), preferred=initial?.name?'saved:'+initial.name:'';
  const saved=read('phase:range-banks',[]);
  const custom=Array.isArray(saved)?saved.filter(v=>validName(v?.name)).map(v=>({...clean(v),name:validName(v.name)})):[];
  const extent=(base,rows)=>noteName(base)+'–'+noteName(base+12*rows-1);
  const selectOptions=(el,values)=>el.replaceChildren(...values.map(([label,value])=>new Option(label,String(value))));
  selectOptions(rowsField,Array.from({length:6},(_,i)=>[i+1,i+1]));
  function available(){return [...banks,...custom.map(b=>({...b,id:'saved:'+b.name}))];}
  function refresh(){
    const options=available(), matches=options.filter(b=>same(b,range));
    const choice=(matches.find(b=>b.id===preferred)||matches[0])?.id;
    const all=options.map(b=>[b.name+' · '+extent(b.base,b.rows),b.id]);
    if(!choice)all.push([extent(range.base,range.rows),'custom']);
    all.push(['Edit ranges…','edit']);
    selectOptions(picker,all);picker.value=choice||'custom';
    rowsField.value=String(range.rows);
    const count=maxBase(range.rows)+1;
    if(baseField.options.length!==count)selectOptions(baseField,Array.from({length:count},(_,i)=>[noteName(i),i]));
    baseField.value=String(range.base);
    $('oct-down').disabled=range.base<12;$('oct-up').disabled=range.base+12>maxBase(range.rows);
  }
  function snapshot(){
    const named=custom.find(b=>picker.value==='saved:'+b.name);
    return named?{...range,name:named.name}:{...range};
  }
  function set(next,choice=''){
    range=clean(next);preferred=choice;refresh();
    store('phase:pad-range',snapshot());onRemap();
  }
  function saveBank(name,selection){
    const entry={...clean(selection),name};
    const old=custom.findIndex(b=>b.name.toLowerCase()===name.toLowerCase());
    if(old<0)custom.push(entry);else custom[old]=entry;
    store('phase:range-banks',custom);
  }
  picker.onchange=()=>{
    if(picker.value==='edit'){
      refresh();$('key-dialog').showModal();rowsField.focus();return;
    }
    const b=available().find(b=>b.id===picker.value);
    if(b)set(b,b.id);
  };
  rowsField.onchange=()=>set({...range,rows:Number(rowsField.value)});
  baseField.onchange=()=>set({...range,base:Number(baseField.value)});
  $('oct-down').onclick=()=>set({...range,base:range.base-12});
  $('oct-up').onclick=()=>set({...range,base:range.base+12});
  $('range-save').onclick=()=>{
    const name=validName(nameField.value);
    if(!name){nameField.focus();status('Enter a name for this range.');return;}
    if(banks.some(b=>b.name.toLowerCase()===name.toLowerCase())||name.toLowerCase()==='custom'){
      status('Choose a name different from a built-in range.');return;
    }
    saveBank(name,range);set(range,'saved:'+name);nameField.value='';status('Saved '+name+' · '+extent(range.base,range.rows));
  };
  refresh();
  return {
    oct:{at:()=>Math.round((range.base-28)/12),can:d=>range.base+12*d>=0&&range.base+12*d<=maxBase(range.rows),move:d=>{const b=range.base+12*d;if(b>=0&&b<=maxBase(range.rows))set({...range,base:b});}},
    get rows(){return range.rows;},
    soundingBase(shift){
      let base=range.base+shift;
      // At a MIDI edge, keep the transposed fingering by moving one octave.
      if(base<0)base+=12;if(base>maxBase(range.rows))base-=12;
      return base;
    },
    showExtent(base){
      const label=extent(base,range.rows);
      $('oct-range').textContent=label;
      picker.title=range.rows+' octave '+(range.rows===1?'row':'rows')+' · '+label;
      $('range-readout').textContent=label;dispatchEvent(new CustomEvent('phase-range',{detail:label}));
    },
    snapshot,
    restore(settings){
      const oldOctave=bounded(settings.octave,-1,3,0);
      const next=settings.range?clean(settings.range):{base:28+oldOctave*12,rows:3};
      const name=validName(settings.range?.name);let choice='';
      if(name&&!banks.some(b=>b.name.toLowerCase()===name.toLowerCase())){
        // If this device already uses that name for another layout, retain both.
        let proposal=name,copy=2;
        while(custom.some(b=>b.name.toLowerCase()===proposal.toLowerCase()&&!same(b,next))){
          const suffix=' ('+(copy++)+')';proposal=name.slice(0,40-suffix.length)+suffix;
        }
        saveBank(proposal,next);choice='saved:'+proposal;
      }
      set(next,choice);
    }
  };
}
