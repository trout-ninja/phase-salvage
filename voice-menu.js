import { picksOf } from './picks.js';
import { dated } from './dates.js';
import { presets, voiceFamilies, voiceFamily, isRetired } from './engine.js';

// Use native option groups so iPhone pickers can show families while saved
// performances and existing menu shortcuts continue to use the same indices.
export function voiceOptions(factoryPrefix, saved = [], savedPrefix = 's', savedGroup = 'Your saved sounds') {
  const groups = new Map(voiceFamilies.map(family => {
    const group = document.createElement('optgroup');
    group.label = family;
    return [family, group];
  }));
  presets.forEach((voice, index) => {
    if (isRetired(voice.name)) return;
    groups.get(voiceFamily(voice.name)).append(new Option(voice.name, factoryPrefix + index));
  });
  const options = [...groups.values()].filter(group => group.childElementCount);
  if (saved.length) {
    const group = document.createElement('optgroup');
    group.label = savedGroup;
    saved.forEach((voice, index) => {
      const option = new Option(dated(voice), savedPrefix + index);
      option.dataset.savedName = voice.name; group.append(option);
    });
    options.unshift(group);
  }
  // Your picks lead, in your order.
  const picks = picksOf('synth').map(ref => { const name = ref.slice(2), i = ref[0] === 's' ? saved.findIndex(v => v.name === name) : presets.findIndex(v => v.name === name); if (i < 0) return null; const o = new Option(name, (ref[0] === 's' ? savedPrefix : factoryPrefix) + i); if (ref[0] === 's') o.dataset.savedName = name; return o; }).filter(Boolean);
  if (picks.length) { const group = document.createElement('optgroup'); group.label = '⭐ Picks'; group.append(...picks); options.unshift(group); }
  return options;
}
