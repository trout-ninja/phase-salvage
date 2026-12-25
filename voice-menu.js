import { picksOf } from './picks.js';
import { lately } from './tidy.js';
import { dated } from './dates.js';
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
    saved.forEach((voice, index) => {
      const option = new Option(dated(voice), savedPrefix + index);
      option.dataset.savedName = voice.name; group.append(option);
    });
    options.unshift(group);
  }
  // Your picks lead, in your order. After them, what you played last.
  const row = refs => refs.map(ref => { const name = ref.slice(2), i = ref[0] === 's' ? saved.findIndex(v => v.name === name) : presets.findIndex(v => v.name === name); if (i < 0) return null; const o = new Option(name, (ref[0] === 's' ? savedPrefix : factoryPrefix) + i); if (ref[0] === 's') o.dataset.savedName = name; return o; }).filter(Boolean);
  const picks = row(picksOf('synth')), recent = row(lately('synth').filter(r => !picksOf('synth').includes(r))); if (recent.length) { const group = document.createElement('optgroup'); group.label = '🕘 Played lately'; group.append(...recent); options.unshift(group); }
  if (picks.length) { const group = document.createElement('optgroup'); group.label = '⭐ Favorites'; group.append(...picks); options.unshift(group); }
  return options;
}
