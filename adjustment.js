import {makeEngine, defaultPatch, tailDuration} from './engine.js';

// Numeric readouts commit on Return or when focus leaves the field. Invalid entries
// restore the last displayed value and never reach the patch or its audition.
export function numberField({label, min, max, step = 'any', value, onCommit}) {
  const field = document.createElement('input');
  field.type = 'number';
  field.inputMode = min < 0 ? 'text' : 'decimal';
  field.className = 'edit-value';
  field.setAttribute('aria-label', label);
  field.min = min; field.max = max; field.step = step; field.value = value;
  let original = String(value);
  field.addEventListener('focus', () => { original = field.value; field.select(); });
  field.addEventListener('change', () => {
    if (!Number.isFinite(field.valueAsNumber) || !field.validity.valid) {
      field.value = original;
      return;
    }
    if (Number(original) !== field.valueAsNumber) onCommit(field.valueAsNumber);
    original = field.value;
  });
  field.addEventListener('keydown', event => {
    if (event.key === 'Escape') { field.value = original; field.blur(); event.preventDefault(); }
    if (event.key === 'Enter') { event.preventDefault(); field.blur(); }
  });
  return field;
}

// Native range 'change' represents a completed touch/mouse drag; 'input' is
// used separately for continuous parameter updates and never creates notes.
export function onRangeCommit(range, callback, mayStart) {
  let blocked = false;
  if (mayStart) {
    range.addEventListener('pointerdown', () => { blocked = !mayStart(); });
    range.addEventListener('pointermove', e => { if (e.buttons && !mayStart()) blocked = true; });
    range.addEventListener('pointercancel', () => { blocked = true; });
    range.addEventListener('keydown', () => { blocked = !mayStart(); });
  }
  range.addEventListener('change', () => { if (!blocked) callback(); blocked = false; });
}

export function editPreviews(api, idle) {
  const storageKey = 'phase:preview-edits';
  let enabled = true, generation = 0, engine = null, cleanup;
  try { enabled = localStorage.getItem(storageKey) !== 'off'; } catch {}
  const allowed = () => enabled && !document.hidden && idle();
  function stop() {
    generation++;
    clearTimeout(cleanup);
    if (engine) { engine.dispose(); engine = null; }
  }
  function setEnabled(on) {
    enabled = on;
    if (!on) stop();
    try { localStorage.setItem(storageKey, on ? 'on' : 'off'); } catch {}
    document.querySelectorAll('[data-preview-edits]').forEach(el => el.checked = on);
  }
  function toggle() {
    const label = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox'; box.checked = enabled; box.dataset.previewEdits = '';
    box.addEventListener('change', () => setEnabled(box.checked));
    label.className = 'edit-preview-setting'; label.append(box, ' Preview edits');
    return label;
  }
  async function preview(patch = api.getPatch(), {midi = 45, seconds, glide = false, alternate = false, pureSine = false} = {}) {
    if (!allowed()) return;
    stop();
    const token = generation;
    try {
      await api.audio();
      if (token !== generation || !allowed()) return;
      const ctx = api.ctx();
      // This separate output lets the patch sound with all its pedals. The
      // recorder taps the performance engine and never receives the test note.
      if (pureSine) {
        patch = defaultPatch();
        Object.assign(patch.layers[0], {waveform:'sine',attack:.006,sustain:1,cutoff:18000,
          subMix:0,fm:0,noise:0,unison:1,vibrato:0,release:.03,pedals:[]});
        patch.layers[1].enabled = false; patch.pedals = [];
      }
      engine = makeEngine(ctx, api.bassOut?.());
      engine.setPatch(patch);
      const layers = patch.layers.filter(layer => layer.enabled !== false);
      const attack = Math.max(0, ...layers.map(v => Number(v.attack) || 0));
      const duration = Number.isFinite(seconds) ? seconds : Math.min(5.5, .34 + attack);
      const start = ctx.currentTime + .008;
      engine.on('edit-preview', midi, {}, start);
      if (alternate) {
        engine.off('edit-preview', start + duration * .35);
        engine.on('edit-preview', midi, {}, start + duration * .56);
      } else if (glide) {
        // A small overlap lets the voice's actual mono priority, legato and glide settings respond.
        engine.on('edit-second', midi + 7, {}, start + duration * .45);
        engine.off('edit-preview', start + duration * .5);
        engine.off('edit-second', start + duration);
      }
      engine.off('edit-preview', start + duration);
      cleanup = setTimeout(stop, (duration + Math.min(30, tailDuration(patch))) * 1000);
    } catch (err) {
      if (token === generation) { stop(); api.status('Preview unavailable: ' + err.message); }
    }
  }
  window.addEventListener('phase-tab', stop);
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return {enabled:() => enabled, allowed, preview, stop, toggle, engine:() => engine};
}
