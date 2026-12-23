// Instrument glass and labels are touch controls. Keep native selection and menus
// available inside fields so the player can type, replace and paste a setting.
(() => {
  const nativeField = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
  const interactive = 'button, a, label, summary, [tabindex], [role="button"], [role="slider"]';
  const targetOf = event => event.target instanceof Element ? event.target : event.target?.parentElement;
  for (const type of ['selectstart', 'contextmenu', 'dblclick']) {
    document.addEventListener(type, event => {
      const target = targetOf(event);
      if (!target || target.closest(nativeField)) return;
      if (type === 'contextmenu' && target.closest('a[href]')) return;
      event.preventDefault();
    });
  }

  // On WebKit, suppress a second tap's browser gesture on passive surfaces and
  // pointer-played pads. Ordinary buttons and labels need their original clicks.
  let start = null, previous = null;
  document.addEventListener('touchstart', event => {
    const target = targetOf(event);
    if (event.touches.length !== 1 || !target || target.closest(nativeField) ||
        (target.closest(interactive) && !target.closest('#pads .pad, .dkey'))) {
      start = previous = null;
      return;
    }
    const touch = event.touches[0];
    start = {id:touch.identifier, x:touch.clientX, y:touch.clientY, time:event.timeStamp};
  }, {capture:true, passive:true});
  document.addEventListener('touchcancel', () => { start = previous = null; }, {capture:true, passive:true});
  document.addEventListener('touchend', event => {
    const touch = event.changedTouches[0], origin = start;
    start = null;
    if (!origin || !touch || event.touches.length || touch.identifier !== origin.id ||
        event.timeStamp - origin.time > 350 || Math.hypot(touch.clientX - origin.x, touch.clientY - origin.y) > 18) {
      previous = null;
      return;
    }
    if (previous && event.timeStamp - previous.time < 350 &&
        Math.hypot(touch.clientX - previous.x, touch.clientY - previous.y) < 24) {
      event.preventDefault();
    }
    previous = {x:touch.clientX, y:touch.clientY, time:event.timeStamp};
  }, {capture:true, passive:false});
})();
