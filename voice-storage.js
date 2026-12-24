// Keep reading the original full-patch bank so earlier editions retain every saved preset.
const keys = {preset:'phase-salvage:voices:v1', layer:'phase-salvage:layers:v1'};
const cache = new Map();
function rows(kind) {
  const key = keys[kind], raw = localStorage.getItem(key);
  if (cache.get(key)?.raw === raw) return cache.get(key).entries;
  const entries = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(entries)) throw Error('The saved voice bank could not be read.');
  cache.set(key, {raw, entries});
  return entries;
}
function valid(kind, entry) {
  if (!entry || typeof entry.name !== 'string') return false;
  return kind === 'layer' ? typeof entry.waveform === 'string' :
    Array.isArray(entry.layers) && entry.layers.length === 2 && entry.layers.every(layer => layer && typeof layer === 'object');
}
export function savedVoices(kind = 'preset') {
  try { return rows(kind).filter(entry => valid(kind, entry)); }
  catch { return []; }
}
// The whole list at once, for the Save & load sheet. False means the phone is out of room.
export function replaceVoices(list, kind = 'preset') {
  try { localStorage.setItem(keys[kind], JSON.stringify(list)); window.dispatchEvent(new Event('phase-library')); return true; } catch { return false; }
}
export function copyName(name, names) {
  // Round Bass, Round Bass 2, Round Bass 3.
  const base = name.replace(/ \d+$/, '') || name; let candidate = name, index = 2;
  while (names.includes(candidate)) candidate = base + ' ' + index++;
  return candidate;
}

// Serialize writes to the same bank across instrument tabs when Web Locks are available.
// A replacement is authorized against the exact record displayed in the confirmation.
export async function saveVoice(kind, name, voice, expected = null) {
  const clean = name.trim();
  if (!clean || clean.length > 80) throw Error('Enter a name between 1 and 80 characters.');
  function write() {
    const all = rows(kind);
    const index = all.findIndex(v => valid(kind,v) && v.name === clean);
    const existing = all[index];
    if (existing && JSON.stringify(existing) !== expected) return {collision:JSON.stringify(existing)};
    const saved = {...JSON.parse(JSON.stringify(voice)), name:clean, when:Date.now()};
    if (kind === 'preset') saved.voiceOrigin = 'saved';
    const next = all.slice();
    if (index >= 0) next.splice(index, 1);
    next.unshift(saved);
    localStorage.setItem(keys[kind], JSON.stringify(next));
    return {saved};
  }
  try {
    const result = navigator.locks ? await navigator.locks.request(keys[kind], write) : write();
    if (result.saved) window.dispatchEvent(new Event('phase-library'));
    return result;
  } catch {
    throw Error('Could not save to this device. Check available browser storage and try again.');
  }
}

export function saveVoiceDialog({kind, voice, onSave, status, trigger}) {
  if (document.querySelector('#voice-save-dialog[open]')) return;
  const dialog = document.createElement('dialog');
  const layer = kind === 'layer';
  dialog.id='voice-save-dialog'; dialog.setAttribute('aria-labelledby','voice-save-title');
  dialog.innerHTML='<form><div class="dialog-title"><h2 id="voice-save-title"></h2></div>'+
    '<label>Voice name <input type="text" autocomplete="off" maxlength="80" required data-voice-name></label>'+
    '<p data-voice-feedback role="status"></p><div class="dialog-fields">'+
    '<button type="button" data-voice-cancel>Cancel</button><button type="button" data-voice-copy hidden>Save a copy</button>'+
    '<button type="submit" data-voice-submit>Save as new</button></div></form>';
  const q=s=>dialog.querySelector(s), field=q('[data-voice-name]'), submit=q('[data-voice-submit]'), copy=q('[data-voice-copy]'), feedback=q('[data-voice-feedback]');
  const hint=layer?'Recall this voice on either layer in the Lab.':'This saves both layers, their mix, controls and pedal chains.';
  q('h2').textContent=layer?'Save layer voice':'Save voice';
  feedback.textContent=hint; field.value=voice.name||'My voice';
  let expected=null,busy=false;
  function reset() {
    expected=null; copy.hidden=true; submit.textContent='Save as new'; feedback.textContent=hint; field.setCustomValidity('');
  }
  field.addEventListener('input',reset);
  q('[data-voice-cancel]').onclick=()=>dialog.close();
  copy.onclick=()=>{
    const base=field.value.trim().slice(0,70);
    field.value=copyName(base,savedVoices(kind).map(v=>v.name)); reset();
    dialog.querySelector('form').requestSubmit();
  };
  dialog.querySelector('form').onsubmit=async e=>{
    e.preventDefault();if(busy)return;
    if(!field.value.trim()){field.setCustomValidity('Enter a voice name.');field.reportValidity();return;}
    busy=true;submit.disabled=true;field.readOnly=true;copy.disabled=true;q('[data-voice-cancel]').disabled=true;
    try{
      const result=await saveVoice(kind,field.value,voice,expected);
      if(result.collision){
        expected=result.collision;feedback.textContent='A voice with this name is already saved. Replace it, save a copy, or edit the name.';
        submit.textContent='Replace saved version';copy.hidden=false;
      }else{
        onSave(result.saved);dialog.close();status('Saved '+result.saved.name+' on this device.');
      }
    }catch(err){feedback.textContent=err.message;}
    finally{busy=false;submit.disabled=false;field.readOnly=false;copy.disabled=false;q('[data-voice-cancel]').disabled=false;}
  };
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  dialog.addEventListener('close',()=>{dialog.remove();if(trigger?.isConnected)trigger.focus();},{once:true});
  document.body.append(dialog);dialog.showModal();field.focus();field.select();
}
