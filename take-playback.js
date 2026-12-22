export function setupTakePlayback(recorder, status) {
  const hear = document.querySelector('#hear-take');
  const save = document.querySelector('#keep');
  const saveSelected = document.querySelector('#review-save');
  const options = document.querySelector('#take-options');
  const dialog = document.querySelector('#review-dialog');
  const selection = document.querySelector('#review-take');
  const repeat = document.querySelector('#review-repeat');
  const mix = document.querySelector('#review-mix');
  const play = document.querySelector('#review-hear');
  const undoTake = document.querySelector('#review-undo');
  let previousList;

  function refresh() {
    const state = recorder.reviewState();
    const saveLabel = state.saving ? 'Saving…' : state.keeping ? '★ At B' : '★ Keep';
    if (save.textContent !== saveLabel) save.textContent = saveLabel;
    save.setAttribute('aria-pressed', String(!!state.keeping));
    if (undoTake) undoTake.disabled = !state.canUndoTake;
    saveSelected.disabled = !state.target;
    const label = state.active ? 'Stop take' : 'Hear take';
    for (const button of [hear, play]) {
      if (button.textContent !== label) button.textContent = label;
      button.setAttribute('aria-pressed', String(state.active));
      button.disabled = !state.available && !state.active;
    }
    hear.title = state.target ? label + ' · ' + state.target : 'Record a phrase to hear it here';
    if (!dialog.open) return;
    if (previousList !== state.list) {
      selection.replaceChildren(new Option('Latest performance', ''),
        ...state.list.map(t => new Option(t.label, t.id)));
      previousList = state.list;
    }
    const latest = !state.choice && state.target ? 'Latest · ' + state.target : 'Latest performance';
    if (selection.options[0].text !== latest) selection.options[0].text = latest;
    selection.value = state.choice;
    repeat.checked = state.repeat;
    mix.value = state.withGuitar ? 'guitar' : 'solo';
  }
  const run = async action => {
    try {
      const pending = action();
      refresh();
      await pending;
    } catch (error) { status(error.message || 'Playback unavailable.'); }
    refresh();
  };
  hear.onclick = play.onclick = () => run(() => recorder.hearTake());
  saveSelected.onclick = () => run(() => recorder.saveReview());
  if (undoTake) undoTake.onclick = () => run(() => recorder.undoTake());
  options.onclick = () => { dialog.showModal(); refresh(); };
  selection.onchange = repeat.onchange = mix.onchange = () =>
    run(() => recorder.configureReview(selection.value, repeat.checked, mix.value === 'guitar'));
  const mode = document.querySelector('#record-mode');
  const verdict = document.querySelector('#pass-review-dialog');
  const message = document.querySelector('#review-status');
  const actions = {
    keep: document.querySelector('#review-keep'),
    retake: document.querySelector('#review-again'),
    listen: document.querySelector('#review-listen'),
    exit: document.querySelector('#review-close')
  };
  mode.onchange = () => { recorder.setRecordMode(mode.value); mode.dispatchEvent(new CustomEvent('phase-mode')); };
  for (const [action, button] of Object.entries(actions)) {
    button.onclick = () => run(() => recorder.passAction(action));
  }
  verdict.addEventListener('cancel', event => {
    event.preventDefault();
    run(() => recorder.passAction('exit'));
  });
  recorder.onDecision(() => {
    const state = recorder.decisionState();
    mode.value = state.mode;
    mode.disabled = state.recording || !!state.phase;
    if (state.phase !== 'choose' && state.phase !== 'saving') {
      if (verdict.open) verdict.close();
      return;
    }
    message.textContent = state.message;
    const saving = state.phase === 'saving';
    actions.keep.disabled = actions.listen.disabled = !state.name || saving;
    actions.retake.disabled = actions.exit.disabled = saving;
    if (!verdict.open) verdict.showModal();
  });
  refresh();
  return {refresh};
}
