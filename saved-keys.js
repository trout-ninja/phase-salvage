// Continue using the original favorites bank so existing shortcuts keep their positions.
const storageKey = 'phase:favorites';
const starters = [{root:4, scale:'minor'}, {root:9, scale:'minor'}];
const suffix = {minor:'m', major:'', dorian:' Dor', mixolydian:' Mix', 'minor pentatonic':' mPent', blues:' Bl', chromatic:' Chr'};
const sameKey = (a, b) => a.root === b.root && a.scale === b.scale;

export function setupSavedKeys({names, scales, keyLabel, selected, switchKey}) {
  const byId = id => document.getElementById(id);
  const bar = byId('favorites'), list = byId('saved-keys'), dialog = byId('key-dialog');
  const save = byId('favorite-key'), notice = byId('key-feedback'), editor = byId('key-edit');
  const editRoot = byId('edit-key-root'), editScale = byId('edit-key-scale');
  const editNotice = byId('edit-key-feedback'), apply = byId('edit-key-apply');
  for (const [root, name] of names.entries()) editRoot.add(new Option(name, root));
  for (const scale of Object.keys(scales)) editScale.add(new Option(scale, scale));

  function load() {
    const raw = localStorage.getItem(storageKey);
    if (raw === null) return starters.slice();
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) throw Error('Could not read saved keys.');
    const keys = [];
    for (const entry of entries) {
      if (Number.isInteger(entry?.root) && entry.root >= 0 && entry.root < 12 &&
          Object.hasOwn(scales, entry.scale) && !keys.some(key => sameKey(key, entry))) {
        keys.push({root:entry.root, scale:entry.scale});
      }
    }
    return keys;
  }

  let keys = [], page = 0, editing = null, pressed = null;
  const tight = matchMedia('(max-width:610px) and (orientation:landscape)');
  const phone = matchMedia('(max-width:850px)');
  function pageSize() { return tight.matches ? 2 : phone.matches ? 3 : 5; }

  function reflectSelection() {
    const current = selected(), label = keyLabel(current);
    save.disabled = keys.some(key => sameKey(key, current));
    save.textContent = save.disabled ? '✓ Key saved' : 'Save key';
    for (const container of [bar, list]) {
      for (const button of container.querySelectorAll('[data-key]')) {
        button.setAttribute('aria-pressed', String(button.dataset.key === label));
      }
    }
  }

  function button(text, handler) {
    const el = document.createElement('button');
    el.type = 'button'; el.textContent = text;
    if (handler) el.onclick = handler;
    return el;
  }

  function releaseShortcut(id, canceled) {
    if (!pressed || pressed.id !== id) return;
    const {prior, time} = pressed; pressed = null;
    if (canceled || performance.now() - time > 300) switchKey(prior);
  }

  function drawBar() {
    if (pressed) releaseShortcut(pressed.id, true);
    const size = pageSize(), pages = Math.max(1, Math.ceil(keys.length / size));
    page = Math.min(page, pages - 1);
    bar.replaceChildren();
    for (const key of keys.slice(page * size, (page + 1) * size)) {
      const label = keyLabel(key), el = button(names[key.root] + suffix[key.scale]);
      el.dataset.key = label; el.title = label + ' · tap to switch, hold for a phrase';
      el.setAttribute('aria-label', el.title);
      el.onpointerdown = e => {
        if (pressed || (e.pointerType === 'mouse' && e.button !== 0)) return;
        pressed = {id:e.pointerId, prior:selected(), time:performance.now()};
        try { el.setPointerCapture(e.pointerId); } catch { /* Pointer may already be released. */ }
        switchKey(key);
      };
      el.onpointerup = e => releaseShortcut(e.pointerId, false);
      el.onpointercancel = el.onlostpointercapture = e => releaseShortcut(e.pointerId, true);
      el.onclick = e => { if (e.detail === 0 && !e.pointerType) switchKey(key); };
      bar.append(el);
    }
    if (pages > 1) {
      const next = button('›', () => {
        page = (page + 1) % pages; drawBar();
        bar.lastElementChild?.focus({preventScroll:true});
      });
      next.title = 'Next saved keys · page ' + (page + 1) + ' of ' + pages;
      next.setAttribute('aria-label', next.title);
      bar.append(next);
    }
    reflectSelection();
  }

  function showPage(key) {
    const index = keys.findIndex(item => sameKey(key, item));
    if (index >= 0) page = Math.floor(index / pageSize());
  }

  function drawList() {
    list.replaceChildren();
    byId('saved-keys-empty').hidden = !!keys.length;
    for (const key of keys) {
      const label = keyLabel(key), row = document.createElement('li');
      const recall = button(label, () => {
        showPage(key); drawBar(); switchKey(key); dialog.close();
      });
      recall.dataset.key = label;
      const edit = button('Edit', () => {
        editing = key;
        byId('edit-key-title').textContent = 'Edit ' + label;
        editRoot.value = String(key.root); editScale.value = key.scale;
        editNotice.textContent = ''; editor.showModal(); editRoot.focus();
      });
      edit.dataset.editKey = label; edit.setAttribute('aria-label', 'Edit ' + label);
      const remove = button('Remove', () => change('remove', key));
      remove.dataset.removeKey = label; remove.setAttribute('aria-label', 'Remove ' + label);
      row.append(recall, edit, remove); list.append(row);
    }
    drawBar();
  }

  async function change(action, original, replacement) {
    function write() {
      const bank = load();
      const index = bank.findIndex(key => sameKey(key, original));
      if (action === 'add') {
        if (index < 0) bank.push(original);
      } else {
        if (index < 0) throw Error('This shortcut was removed. Choose another saved key.');
        if (action === 'edit') {
          if (bank.some((key, i) => i !== index && sameKey(key, replacement))) {
            throw Error(keyLabel(replacement) + ' already has a shortcut. Choose a different key.');
          }
          bank[index] = replacement;
        } else bank.splice(index, 1);
      }
      localStorage.setItem(storageKey, JSON.stringify(bank));
      return bank;
    }
    const message = action === 'edit' ? editNotice : notice;
    try {
      keys = navigator.locks ? await navigator.locks.request(storageKey, write) : write();
    } catch (err) {
      message.textContent = err.name === 'Error' ? err.message : 'Could not save that change on this device.';
      return;
    }
    if (action === 'edit') {
      if (sameKey(selected(), original)) switchKey(replacement);
      showPage(replacement); editor.close();
    } else if (action === 'add') showPage(original);
    drawList();
    if (action === 'edit') {
      [...list.querySelectorAll('[data-edit-key]')].find(b => b.dataset.editKey === keyLabel(replacement))?.focus();
    }
    notice.textContent = action === 'edit' ? 'Changed ' + keyLabel(original) + ' to ' + keyLabel(replacement) + '.' :
      action === 'add' ? 'Saved ' + keyLabel(original) + '.' : 'Removed ' + keyLabel(original) + ' from saved keys.';
  }

  let editingBusy = false;
  byId('edit-key-form').onsubmit = async e => {
    e.preventDefault();
    if (!editing || editingBusy) return;
    editingBusy = true; apply.disabled = true; byId('edit-key-cancel').disabled = true;
    try { await change('edit', editing, {root:Number(editRoot.value), scale:editScale.value}); }
    finally { editingBusy = false; apply.disabled = false; byId('edit-key-cancel').disabled = false; }
  };
  byId('edit-key-cancel').onclick = () => editor.close();
  editor.addEventListener('cancel', e => { if (editingBusy) e.preventDefault(); });
  editor.addEventListener('close', () => { editing = null; editNotice.textContent = ''; });
  editRoot.onchange = editScale.onchange = () => { editNotice.textContent = ''; };
  dialog.addEventListener('close', () => { notice.textContent = ''; });
  save.onclick = () => change('add', selected());
  function refresh() {
    try { keys = load(); }
    catch { notice.textContent = 'Saved keys could not be read on this device.'; }
    drawList();
  }
  window.addEventListener('storage', e => { if (e.key === storageKey || e.key === null) refresh(); });
  const cancelPress = () => { if (pressed) releaseShortcut(pressed.id, true); };
  window.addEventListener('blur', cancelPress);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelPress(); });
  tight.addEventListener('change', drawBar); phone.addEventListener('change', drawBar);
  refresh();
  return {reflectSelection};
}
