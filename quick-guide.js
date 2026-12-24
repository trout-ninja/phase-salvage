// The quick guide: short how-tos with pictures of the real screens, inside the app so nothing stops playing.
const T = [
  ['play', 'Play your first sound', 'One screen, four things to know.', [
    ['guide-play.webp', 'The Play screen with its pads, voice menu, synth and arp switch, and key button numbered', ['Tap the pads. Amber pads are the root of your key and green ones are in the key, so they fit.', 'Pick a sound under Voice.', 'Flip between SYNTH and ARP. On ARP, one held pad plays a pattern.', 'Change the key here to match your song.']]]],
  ['take', 'Record a take', 'Play along, then decide.', [
    ['guide-take.webp', 'The transport buttons at the top of Play, numbered', ['Tap the waveform to choose which bars loop.', 'Take mode sets what happens after a pass: keep looping, stop and ask, or record and play back in turns.', 'Tap Rec. You get a count, then play.', 'Tap Keep to save the take on this phone. Tap OK when it is the one for the song.']]],
    'Forgot to press Rec? Tap 💡 and the last 30 seconds you played are kept.'],
  ['drone', 'Add a drone', 'A long note underneath everything.', [
    ['guide-drone.webp', 'The drone editor in Lab with its steps numbered', ['Open Lab, then Background drones. Pick Drone 1 and choose a sound to start from.', 'Go through the steps from left to right. Each step holds a few controls.', 'Greyed controls are waiting for another one. The yellow line says which.', 'Save it in the last step when you like it. It also has a button on Play.']]]],
  ['scene', 'Switch between a verse and a chorus', 'Scenes change everything at once, on the bar.', [
    ['guide-scene.webp', 'The row above the pads with two scenes and the plus button numbered', ['Set up your verse, then tap ＋ to save it as a scene.', 'Change the sound for the chorus and tap ＋ again.', 'Tap a scene to switch. It blinks until the next bar line, then everything changes together. Hold it to rename it.']]]],
  ['moves', 'Draw a move on the line', 'Make a control rise, fall or jump at exact moments, the same way every time.', [
    ['guide-move1.webp', 'Step 1: the Instrument and Control menus and the bar buttons numbered', ['Open Lab, then Moves. Under Instrument, choose Synth, a drone or the arp.', 'Choose the control to move. Brightness is the easiest one to hear.', 'Choose how many bars to work on, and step through the song with the arrows.']],
    ['guide-move2.webp', 'Step 2: a rising line drawn from the lower left to the upper right', ['Left to right is time. The bright lines are bars and the faint ones are beats.', 'Bottom is low, top is high. Drag your finger across the box to draw. This one starts dark and opens up.'], 'Prefer exact points? Tap an empty spot to put one down, then tap another.'],
    ['guide-move3.webp', 'Step 3: one point selected in amber, with its buttons underneath', ['Tap a point to pick it up. It turns amber. Drag it, or use the slider below.', 'The arrows move it earlier or later. Glide slides to the next point. Hold stays put, then jumps.', 'Undo takes back your last change.']],
    ['guide-move4.webp', 'Step 4: the play, record moves and record onto the song buttons numbered', ['Tap Play and hold a pad on the Play screen to hear it. The amber line shows where you are.', 'Or tap Record moves and work the slider while the song plays. The app draws the line for you.', 'Happy with it? For the synth, tap Rec on Play and play your part: the moves go into the take. For a drone or the arp, tap Record onto the song.']]],
    'Moves never change your own sound. Stop the song and every control is back where you set it.'],
  ['safe', 'What is saved, and when', '', [], '', ['Your song, takes, sounds, scenes and settings save by themselves.', 'While you record, the app also saves the take every second or two. If it crashes or you force it closed, the take is waiting next time. You lose two or three seconds at most.', 'If drones, the arp, chords or the beat were running, the app offers to bring them back.', 'This all lives on this phone only. For a copy somewhere else, use Backup in Takes.']]
];
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
export function setupGuide(box) {
  const parts = {}; let from = '';
  const back = el('button', 'qg-back', '‹ Back to Lab'); back.type = 'button'; back.hidden = true; back.onclick = () => { back.hidden = true; from?.(); };
  box.append(back, el('h1', '', 'Quick guide'), el('p', 'qg-lead', 'Tap what you want to do.'));
  for (const [id, title, lead, pics, tip = '', list = []] of T) {
    const d = el('details', 'qg'), s = el('summary', '', title), body = el('div', 'qg-body'); d.dataset.id = id; parts[id] = d; if (lead) body.append(el('p', 'qg-lead', lead));
    pics.forEach(([src, alt, steps, note], k) => {
      const f = el('figure'), img = el('img'), ol = el('ol'); img.loading = 'lazy'; img.alt = alt; img.dataset.src = './' + src; if (pics.length > 1) f.append(el('b', 'qg-step', 'Step ' + (k + 1) + ' of ' + pics.length)); f.append(img); steps.forEach(x => ol.append(el('li', '', x))); f.append(ol); if (note) f.append(el('p', 'qg-tip', note)); body.append(f);
    });
    if (list.length) { const ul = el('ul'); list.forEach(x => ul.append(el('li', '', x))); body.append(ul); } if (tip) body.append(el('p', 'qg-tip', tip));
    d.append(s, body); d.addEventListener('toggle', () => { if (d.open) d.querySelectorAll('img[data-src]').forEach(i => { i.src = i.dataset.src; delete i.dataset.src; }); }); box.append(d);
  }
  return (id, home) => { from = home; back.hidden = !home; for (const k in parts) parts[k].open = k === id; requestAnimationFrame(() => (parts[id] || box).scrollIntoView({ block: 'start' })); };
}
