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
      const option = new Option(voice.name, savedPrefix + index);
      option.dataset.savedName = voice.name; group.append(option);
    });
    options.unshift(group);
  }
  return options;
}
