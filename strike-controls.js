// The three pedals have independent hold/latch preferences. Leaving the instrument
// releases fingers; only a deliberate second tap clears a latched control.
export function setupStrikeControls({bank, settings, savedModes, saveModes, onChange}) {
  const pedals = new Map();
  const modes = {};
  for (const name of ['ghost', 'accent', 'mute']) {
    const button = bank.querySelector('#' + name);
    const select = document.createElement('select');
    const label = document.createElement('label');
    const title = button.textContent.trim();
    label.append(title, select);
    settings.append(label);
    select.dataset.strikeMode = name;
    select.append(new Option('Hold', 'hold'), new Option('Latch', 'latch'));
    modes[name] = savedModes?.[name] === 'latch' ? 'latch' : 'hold';
    select.value = modes[name];
    const badge = document.createElement('small');
    badge.setAttribute('aria-hidden', 'true');
    button.append(badge);

    const contacts = new Set();
    let latched = false;
    function active() { return latched || contacts.size > 0; }
    function sync() {
      const behavior = modes[name] === 'hold' ? 'Hold' : 'Latch';
      const wasActive = button.getAttribute('aria-pressed') === 'true';
      badge.textContent = behavior;
      button.setAttribute('aria-label', title + ', ' + behavior);
      button.setAttribute('aria-pressed', String(active()));
      button.title = behavior === 'Hold' ? 'Hold for ' + title.toLowerCase() : 'Tap to toggle ' + title.toLowerCase();
      if (wasActive !== active()) onChange(name, active());
    }
    function press(id) {
      if (modes[name] === 'latch') latched = !latched;
      else contacts.add(id);
      sync();
    }
    function release(id) {
      if (contacts.delete(id)) sync();
    }
    function clearFingers() { contacts.clear(); sync(); }
    pedals.set(name, {active, clearFingers});
    select.onchange = () => {
      modes[name] = select.value;
      latched = false;
      clearFingers();
      saveModes({...modes});
    };

    button.onpointerdown = event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      try { button.setPointerCapture?.(event.pointerId); } catch { /* The touch has already ended. */ }
      press(event.pointerId);
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = event => release(event.pointerId);
    button.onkeydown = event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) press(event.code);
    };
    button.onkeyup = event => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault(); release(event.code);
      }
    };
    button.onblur = () => { release('Space'); release('Enter'); release('NumpadEnter'); };
    // Screen readers can activate a button without a down/up pair. Give those
    // activations a reversible toggle even in hold mode.
    button.onclick = event => {
      if (event.detail !== 0 || event.pointerType) return;
      if (modes[name] === 'hold' && contacts.has('assistive')) release('assistive');
      else press('assistive');
    };
    sync();
  }
  return {
    active: name => pedals.get(name).active(),
    releaseFingers() { for (const pedal of pedals.values()) pedal.clearFingers(); }
  };
}
