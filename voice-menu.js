import { picksOf } from './picks.js';
import { songRefs, SONG } from './forsong.js';
import { dated, newest, JUST, inOrder } from './dates.js';
import { presets, voiceFamilies, onShelf, markedName } from './engine.js';

// Use native option groups so iPhone pickers can show families while saved
// performances and existing menu shortcuts continue to use the same indices.
export function voiceOptions(factoryPrefix, saved = [], savedPrefix = 's', savedGroup = 'Your saved sounds') {
  const groups = new Map(voiceFamilies.map(family => {
    const group = document.createElement('optgroup');
    group.label = family;
    return [family, group];
  }));
  for (const [family, group] of groups) for (const voice of onShelf(family)) group.append(new Option(markedName(voice.name), factoryPrefix + presets.indexOf(voice)));
  const options = [...groups.values()].filter(group => group.childElementCount);
  if (saved.length) {
    const group = document.createElement('optgroup');
    group.label = savedGroup;
    inOrder(saved, 'synth').forEach(([voice, index]) => {
      const option = new Option(dated(voice), savedPrefix + index);
      option.dataset.savedName = voice.name; group.append(option);
    });
    options.push(group);
  }
  // Your picks lead, in your order. Ready-made sounds follow, then your own.
  const row = refs => refs.map(r => { const [ref, text = ref.slice(2)] = Array.isArray(r) ? r : [r]; const name = ref.slice(2), i = ref[0] === 's' ? saved.findIndex(v => v.name === name) : presets.findIndex(v => v.name === name); if (i < 0) return null; const o = new Option(text, (ref[0] === 's' ? savedPrefix : factoryPrefix) + i); if (ref[0] === 's') o.dataset.savedName = name; return o; }).filter(Boolean);
  const picks = row(picksOf('synth'));
  if (picks.length) { const group = document.createElement('optgroup'); group.label = '⭐ Favorites'; group.append(...picks); options.unshift(group); }
  const here = row(songRefs('synth')); if (here.length) { const group = document.createElement('optgroup'); group.label = SONG; group.append(...here); options.unshift(group); }
  const fresh = newest(saved); if (fresh.length) { const group = document.createElement('optgroup'); group.label = JUST; for (const [voice, index] of fresh) { const o = new Option(dated(voice), savedPrefix + index); o.dataset.savedName = voice.name; group.append(o); } options.unshift(group); }
  return options;
}
