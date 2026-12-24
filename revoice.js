// Translate performance gestures between presets. Full snapshots are convenient to record,
// but assigning a source snapshot directly would silently restore the source instrument.
import {pedalDefs} from './engine.js';

const copy = value => JSON.parse(JSON.stringify(value));
const bounded = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const same = (a, b) => Object.is(a, b);
const routes = ['A', 'B', 'Mix'];
const voiceRanges = {
  level: [0, 1], pan: [-1, 1], altPan: [0, 1], cutoff: [25, 20000, 'ratio'],
  resonance: [.1, 22], attack: [.001, 8, 'ratio'], decay: [.001, 8, 'ratio'],
  release: [.001, 8, 'ratio'], sustain: [0, 1], vibrato: [0, 100],
  vibratoRate: [.1, 20, 'ratio'], glide: [0, 4], envAmount: [0, 4],
  filterDecay: [.001, 8, 'ratio'], fm: [0, 8], noise: [0, 1], detune: [0, 60],
  wobble: [0, 5], wobbleRate: [.02, 30, 'ratio'], pitchEnv: [-48, 60], pitchTime: [.002, 4, 'ratio'], fmRatio: [.1, 16, 'ratio'], fmHold: [0, 1],
  morph: [0, 1], morphTime: [.004, 12, 'ratio'], pwm: [0, 1], pwmRate: [.02, 12, 'ratio'], pw: [.05, .5], dirt: [0, 1], snarl: [0, 1], talk: [0, 1], talkTime: [.01, 8, 'ratio'], pulse: [0, 1], pulseCut: [0, 4], track: [0, 1],
  spread: [0, 1], subMix: [0, 1], offset: [-48, 48], enabled: [], solo: []
};
const patchRanges = {volume: [0, 1.5]};
const proportionalPedalKnobs = new Set(['cutoff', 'tone', 'rate', 'time', 'decay', 'attack', 'release', 'freq']);
const routeObject = (patch, route) => route === 'Mix' ? patch : patch.layers[route === 'A' ? 0 : 1];
const laneKey = lane => JSON.stringify([lane.route, lane.type || '', lane.id || '', lane.ordinal || 0, lane.key]);

function pedalAt(preset, lane) {
  const candidates = (routeObject(preset, lane.route)?.pedals || []).filter(p => p.type === lane.type);
  return (lane.id && candidates.find(p => p.id === lane.id)) || candidates[lane.ordinal];
}

function valuesForPedal(p) {
  const values = {enabled: p.enabled !== false};
  for (const [key, spec] of Object.entries(pedalDefs[p.type]?.params || {})) values[key] = p[key] ?? spec[4];
  return values;
}

function compareValues(old, next, keys, lane, gestures, time, bases) {
  for (const key of keys) {
    if (old[key] === undefined || next[key] === undefined || same(old[key], next[key])) continue;
    const path = {...lane, key};
    const id = laneKey(path);
    if (!bases.has(id)) bases.set(id, old[key]);
    gestures.push({t: time, lane: path, sourceBase: bases.get(id), value: next[key]});
  }
}

function collectChanges(old, next, time, bases, archive) {
  const moves = [];
  compareValues(old, next, Object.keys(patchRanges), {route:'Mix'}, moves, time, bases);
  for (const route of routes) {
    const before = routeObject(old, route);
    const after = routeObject(next, route);
    if (!before || !after) continue;
    // A full instrument recall is a musical choice in the source take. Do not apply
    // dozens of apparent knob movements caused by that recall to a different preset.
    if (route !== 'Mix' && before.name !== after.name) {
      archive.push({t:time, route, reason:'Source voice changed', voice:copy(after)});
      continue;
    }
    if (route !== 'Mix') compareValues(before, after, Object.keys(voiceRanges), {route}, moves, time, bases);
    const occurrences = new Map();
    for (const pedal of after.pedals || []) {
      const ordinal = occurrences.get(pedal.type) || 0;
      occurrences.set(pedal.type, ordinal + 1);
      const lane = {route, type:pedal.type, ordinal};
      if (pedal.id) lane.id = pedal.id;
      const prior = pedalAt(old, lane);
      if (!prior) {
        archive.push({t:time, route, reason:'Source pedal added', pedal:copy(pedal)});
        continue;
      }
      const currentValues = valuesForPedal(pedal);
      compareValues(valuesForPedal(prior), currentValues, Object.keys(currentValues), lane, moves, time, bases);
    }
  }
  return moves;
}

function rangeFor({route, type, key}) {
  if (!type) return (route === 'Mix' ? patchRanges : voiceRanges)[key] || [];
  if (key === 'enabled') return [];
  const spec = pedalDefs[type]?.params[key];
  if (!spec) return null;
  // Switches, sync divisions and waveform selectors have absolute meanings.
  if (['mode','shape','sync','room'].includes(key)) return [];
  return [spec[1], spec[2], proportionalPedalKnobs.has(key) ? 'ratio' : 'offset'];
}

function applyMove(move, destination, evolving) {
  const {lane, sourceBase, value} = move;
  const initial = lane.type ? pedalAt(destination, lane) : routeObject(destination, lane.route);
  const current = lane.type ? pedalAt(evolving, lane) : routeObject(evolving, lane.route);
  if (!initial || !current) return false;
  const range = rangeFor(lane);
  if (!range) return false;
  const start = initial[lane.key] ?? (lane.key === 'enabled' ? true : lane.type ? pedalDefs[lane.type].params[lane.key]?.[4] : undefined);
  if (start === undefined) return false;
  let end = value;
  if (range.length && typeof value === 'number' && typeof sourceBase === 'number') {
    if (start !== sourceBase) end = range[2] === 'ratio' && sourceBase > 0 ? start * value / sourceBase : start + (value - sourceBase);
    end = bounded(end, range[0], range[1]);
  }
  current[lane.key] = end;
  return true;
}

export function revoiceTake(take, destinationPatch) {
  const previousArchive = take.unassignedAutomation || [];
  const result = {...copy(take), patch:copy(destinationPatch), events:[], unassignedAutomation:[]};
  const evolving = copy(destinationPatch), bases = new Map();
  let prior = take.patch;
  const timeline = [
    ...take.events.map(event => ({t:event.t, event})),
    ...previousArchive.map(archived => ({t:archived.t, archived}))
  ].sort((a,b) => a.t-b.t);

  for (const {t, event, archived} of timeline) {
    if (event && event.type !== 'patch') {
      result.events.push(copy(event));
      continue;
    }
    if (archived && !archived.lane) {
      result.unassignedAutomation.push(copy(archived));
      continue;
    }
    const moves = archived ? [archived] : collectChanges(prior, event.patch, t, bases, result.unassignedAutomation);
    if (event) prior = event.patch;
    let changed = false;
    for (const move of moves) {
      if (applyMove(move, destinationPatch, evolving)) changed = true;
      else result.unassignedAutomation.push({...copy(move), reason:'No matching destination control'});
    }
    if (changed) result.events.push({type:'patch', t, patch:copy(evolving)});
  }
  return result;
}
