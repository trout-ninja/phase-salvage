// Salvage character: a weathered bezel (rust, dried paint, settled dust) and a pane of glass
// over each screen with its own dust, smudges, reflections and the odd crack. Everything
// here is decoration drawn once per size and view. It never takes a touch.

const cap = () => Math.min(2, window.devicePixelRatio || 1);
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function random(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.pick = list => list[Math.floor(next() * list.length)];
  return next;
}

/* ---------- glass looks, one per screen ---------- */
const LOOKS = {
  play:   { seed: 11, label: 'Play glass', tint: null, dust: .8, center: .25, reflect: 1.15, edge: .9,
            cracks: [{ at: 'br', size: .13 }] },
  lab:    { seed: 23, label: 'Lab bench glass', tint: [120, 205, 160, .035], dust: 1, center: .45, reflect: .8, edge: 1,
            rings: 6, tape: ['tl', 'br'], cracks: [{ at: 'tr', size: .12 }] },
  takes:  { seed: 37, label: 'Tape deck window', tint: [255, 170, 70, .04], dust: 1, center: .45, reflect: .9, edge: 1,
            swirls: 3, prints: 2, cracks: [{ at: 'left', size: .2 }] },
  learn:  { seed: 53, label: 'Schoolroom cabinet glass', tint: [255, 236, 200, .04], dust: 1.9, center: .55, reflect: 1.6, edge: 1.5,
            drips: true, chalk: .15, rust: true, cracks: [{ at: 'tr', size: .19, spider: true }, { at: 'bl', size: .09 }] },
  manual: { seed: 71, label: 'Manual glass', tint: [255, 228, 190, .025], dust: .9, center: .5, reflect: .8, edge: 1,
            cracks: [{ at: 'tl', size: .1 }] }
};

function edgeFactor(x, y, w, h) {
  const d = Math.min(x, y, w - x, h - y), band = .22 * Math.min(w, h);
  return Math.max(0, Math.min(1, d / band));
}

function dust(g, w, h, rnd, look, s) {
  const count = Math.round(w * h / (1700 * s * s) * look.dust);
  for (let i = 0; i < count; i++) {
    // More dust settles near the frame than in the middle of the pane.
    let x = rnd() * w, y = rnd() * h;
    if (rnd() < .45) { const side = Math.floor(rnd() * 4), band = rnd() ** 2 * .12; if (side === 0) x = band * w; else if (side === 1) x = w - band * w; else if (side === 2) y = band * h; else y = h - band * h; }
    const f = edgeFactor(x, y, w, h), keep = 1 - (1 - look.center) * f;
    if (rnd() > keep) continue;
    const r = (rnd() < .92 ? rnd.range(.35, 1.1) : rnd.range(1.3, 2.6)) * s, a = rnd.range(.06, .32);
    g.fillStyle = rnd() < .8 ? `rgba(236,230,212,${a})` : `rgba(20,16,10,${a * .8})`;
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
  }
  // Lint and hairs.
  const hairs = Math.round(count / 70);
  g.lineCap = 'round';
  for (let i = 0; i < hairs; i++) {
    let x = rnd() * w, y = rnd() * h;
    if (edgeFactor(x, y, w, h) > .6 && rnd() > look.center) continue;
    g.strokeStyle = `rgba(225,220,205,${rnd.range(.07, .18)})`; g.lineWidth = .6 * s;
    g.beginPath(); g.moveTo(x, y); let a = rnd() * 6.283;
    for (let k = 0; k < 6; k++) { a += rnd.range(-.6, .6); x += Math.cos(a) * 3 * s; y += Math.sin(a) * 3 * s; g.lineTo(x, y); }
    g.stroke();
  }
}

function reflection(g, w, h, look, s) {
  const k = look.reflect;
  let grad = g.createLinearGradient(0, 0, w, h * .9);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(.18, `rgba(215,240,255,${.075 * k})`);
  grad.addColorStop(.24, `rgba(215,240,255,${.012 * k})`);
  grad.addColorStop(.3, 'rgba(255,255,255,0)');
  grad.addColorStop(.7, 'rgba(255,255,255,0)');
  grad.addColorStop(.76, `rgba(225,245,255,${.045 * k})`);
  grad.addColorStop(.8, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  // A soft window reflection in the top right corner.
  const rx = w * .78, ry = h * .1, rr = Math.min(w, h) * .32;
  grad = g.createRadialGradient(rx, ry, 0, rx, ry, rr);
  grad.addColorStop(0, `rgba(230,245,255,${.07 * k})`); grad.addColorStop(1, 'rgba(230,245,255,0)');
  g.fillStyle = grad; g.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
  // Two bevel lines: the front pane and the one behind it.
  g.strokeStyle = `rgba(235,250,245,${.16 * k})`; g.lineWidth = s; g.strokeRect(1.5 * s, 1.5 * s, w - 3 * s, h - 3 * s);
  g.strokeStyle = `rgba(235,250,245,${.06 * k})`; g.strokeRect(5.5 * s, 5.5 * s, w - 11 * s, h - 11 * s);
}

function edgeGrime(g, w, h, look, s) {
  const band = 22 * s * look.edge;
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 0, band, 0, 0, w, band], [0, h, 0, h - band, 0, h - band, w, band], [0, 0, band, 0, 0, 0, band, h], [w, 0, w - band, 0, w - band, 0, band, h]]) {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, `rgba(12,10,6,${.32 * look.edge})`); grad.addColorStop(1, 'rgba(12,10,6,0)');
    g.fillStyle = grad; g.fillRect(rx, ry, rw, rh);
  }
}

function crack(g, w, h, rnd, spec, s) {
  const m = rnd.range(6, 16) * s, size = spec.size * Math.min(w, h) * 1.6;
  let x, y, a0, a1;
  switch (spec.at) {
    case 'tl': x = m; y = m; a0 = .05; a1 = 1.5; break;
    case 'tr': x = w - m; y = m; a0 = 1.64; a1 = 3.1; break;
    case 'bl': x = m; y = h - m; a0 = 4.75; a1 = 6.2; break;
    case 'left': x = 1 * s; y = h * rnd.range(.55, .72); a0 = 5.6; a1 = 6.1; break;
    default: x = w - m; y = h - m; a0 = 3.2; a1 = 4.7;
  }
  const arms = spec.at === 'left' ? 1 : spec.spider ? 7 + Math.floor(rnd() * 3) : 3 + Math.floor(rnd() * 3);
  const paths = [];
  function arm(x, y, a, len, depth) {
    const pts = [[x, y]]; let d = 0;
    while (d < len) {
      const step = rnd.range(5, 13) * s; a += rnd.range(-.28, .28); x += Math.cos(a) * step; y += Math.sin(a) * step; d += step; pts.push([x, y]);
      if (depth < 2 && rnd() < .12) arm(x, y, a + rnd.pick([-1, 1]) * rnd.range(.4, .9), (len - d) * rnd.range(.25, .55), depth + 1);
    }
    paths.push({ pts, depth });
  }
  const spokes = [];
  for (let i = 0; i < arms; i++) {
    const a = a0 + (a1 - a0) * (arms === 1 ? .5 : i / (arms - 1)) + rnd.range(-.12, .12);
    const len = size * rnd.range(.45, 1);
    arm(x, y, a, len, 0); spokes.push(paths[paths.length - 1]);
  }
  if (spec.spider) {
    // Rings between neighbouring spokes make the spider-web look.
    for (const f of [.22, .42, .66]) for (let i = 0; i < spokes.length - 1; i++) {
      const p = spokes[i].pts, q = spokes[i + 1].pts, pa = p[Math.min(p.length - 1, Math.floor(p.length * f))], qa = q[Math.min(q.length - 1, Math.floor(q.length * f))];
      if (rnd() < .25) continue;
      paths.push({ pts: [pa, [(pa[0] + qa[0]) / 2 + rnd.range(-4, 4) * s, (pa[1] + qa[1]) / 2 + rnd.range(-4, 4) * s], qa], depth: 2 });
    }
  }
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const pass of [0, 1]) for (const p of paths) {
    const fade = p.depth ? .7 : 1;
    g.strokeStyle = pass ? `rgba(228,246,255,${.5 * fade})` : `rgba(0,0,0,${.4 * fade})`;
    g.lineWidth = (pass ? .75 : 1.5) * s;
    g.beginPath(); p.pts.forEach(([px, py], i) => { const o = pass ? 0 : .8 * s; i ? g.lineTo(px + o, py + o) : g.moveTo(px + o, py + o); }); g.stroke();
  }
  // Glints where the crack catches the light.
  g.fillStyle = 'rgba(255,255,255,.75)';
  for (const p of paths) if (rnd() < .5) { const [gx, gy] = p.pts[Math.floor(rnd() * p.pts.length)]; g.beginPath(); g.arc(gx, gy, rnd.range(.4, .9) * s, 0, 6.283); g.fill(); }
  // The chip where it was hit.
  if (spec.at !== 'left') {
    const r = (spec.spider ? 7 : 4) * s, grad = g.createRadialGradient(x, y, 0, x, y, r * 2.6);
    grad.addColorStop(0, 'rgba(225,245,255,.3)'); grad.addColorStop(1, 'rgba(225,245,255,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r * 2.6, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(190,220,230,.16)'; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = .7 * s;
    g.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, rr = r * rnd.range(.55, 1.15); i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.stroke();
  }
}

function rings(g, w, h, rnd, n, s) {
  for (let i = 0; i < n; i++) {
    const r = rnd.range(10, 34) * s, side = rnd() < .5;
    const x = side ? rnd.pick([rnd.range(.04, .18), rnd.range(.82, .96)]) * w : rnd() * w, y = side ? rnd() * h : rnd.pick([rnd.range(.05, .2), rnd.range(.8, .95)]) * h;
    g.strokeStyle = `rgba(215,232,220,${rnd.range(.05, .09)})`; g.lineWidth = rnd.range(1, 2.2) * s;
    g.beginPath(); g.ellipse(x, y, r, r * rnd.range(.85, 1), rnd() * 3, rnd() * .8, 6.283 - rnd() * .6); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = .8 * s; g.beginPath(); g.arc(x, y, r - 2 * s, 0, 6.283); g.stroke();
  }
}

function tape(g, w, h, rnd, corners, s) {
  for (const c of corners) {
    const tw = rnd.range(46, 64) * s, th = rnd.range(13, 17) * s;
    const x = c.includes('l') ? rnd.range(-4, 8) * s : w - rnd.range(-4, 8) * s, y = c.includes('t') ? rnd.range(4, 12) * s : h - rnd.range(4, 12) * s;
    const a = (c === 'tl' || c === 'br' ? -1 : 1) * rnd.range(.55, .85);
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.moveTo(-tw / 2, -th / 2);
    for (let k = 0; k <= 8; k++) g.lineTo(-tw / 2 + tw * k / 8, -th / 2 + (k % 2 ? 1.2 : 0) * s);
    for (let k = 0; k <= 6; k++) g.lineTo(tw / 2 + (k % 2 ? 1.6 : -1) * s, -th / 2 + th * k / 6);
    for (let k = 8; k >= 0; k--) g.lineTo(-tw / 2 + tw * k / 8, th / 2 - (k % 2 ? 1.2 : 0) * s);
    g.closePath();
    g.fillStyle = 'rgba(206,188,140,.52)'; g.fill();
    g.strokeStyle = 'rgba(80,64,30,.35)'; g.lineWidth = .7 * s; g.stroke();
    g.fillStyle = 'rgba(60,45,20,.14)'; for (let k = 0; k < 18; k++) g.fillRect(rnd.range(-tw / 2, tw / 2), rnd.range(-th / 2, th / 2), 1.4 * s, 1.4 * s);
    g.restore();
  }
}

function swirls(g, w, h, rnd, n, s) {
  for (let i = 0; i < n; i++) {
    const cx = rnd.range(.2, .8) * w, cy = rnd.range(.2, .8) * h, base = rnd.range(50, 130) * s;
    for (let k = 0; k < 14; k++) {
      const r = base + rnd.range(-18, 18) * s, a = rnd() * 6.283;
      g.strokeStyle = `rgba(225,240,255,${rnd.range(.025, .05)})`; g.lineWidth = .6 * s;
      g.beginPath(); g.arc(cx, cy, r, a, a + rnd.range(.3, 1.1)); g.stroke();
    }
  }
}

function prints(g, w, h, rnd, n, s) {
  for (let i = 0; i < n; i++) {
    const x = rnd.pick([rnd.range(.04, .14), rnd.range(.86, .96)]) * w, y = rnd.range(.25, .85) * h, a = rnd() * 3;
    g.save(); g.translate(x, y); g.rotate(a);
    for (let k = 1; k < 13; k++) { g.strokeStyle = `rgba(230,225,210,${.04 - k * .0018})`; g.lineWidth = .9 * s; g.beginPath(); g.ellipse(0, 0, k * 1.15 * s, k * 1.55 * s, 0, rnd() * .6, 6.283 - rnd() * .8); g.stroke(); }
    g.restore();
  }
}

function drips(g, w, h, rnd, s) {
  // Dried paint run down from the top of the frame, kept to the corners.
  const spots = [rnd.range(.03, .09), rnd.range(.11, .16), rnd.range(.84, .9), rnd.range(.93, .97)];
  for (const f of spots) {
    const x = f * w, wide = rnd.range(3.5, 7.5) * s, len = rnd.range(14, 48) * s;
    const col = rnd() < .6 ? [214, 204, 172] : [110, 150, 128];
    g.fillStyle = `rgba(${col},.62)`;
    g.beginPath(); g.moveTo(x - wide * 1.6, 0); g.quadraticCurveTo(x - wide * .6, len * .2, x - wide / 2, len * .6);
    g.lineTo(x - wide / 2, len); g.arc(x, len, wide * .75, Math.PI, 0, true); g.lineTo(x + wide / 2, len * .55);
    g.quadraticCurveTo(x + wide * .7, len * .15, x + wide * 1.8, 0); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(40,32,18,.35)'; g.lineWidth = .7 * s; g.stroke();
    g.fillStyle = 'rgba(255,255,245,.35)'; g.fillRect(x - wide * .35, len * .3, .9 * s, len * .55);
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(${col},${rnd.range(.3, .6)})`; g.beginPath(); g.arc(x + rnd.range(-22, 22) * s, rnd.range(2, len * 1.3), rnd.range(.6, 1.8) * s, 0, 6.283); g.fill(); }
  }
}

function chalk(g, w, h, rnd, k, s) {
  const grad = g.createLinearGradient(0, h, 0, h * .78);
  grad.addColorStop(0, `rgba(240,238,226,${k})`); grad.addColorStop(1, 'rgba(240,238,226,0)');
  g.fillStyle = grad; g.fillRect(0, h * .78, w, h * .22);
  for (let i = 0; i < 9; i++) {
    const y = h * rnd.range(.84, .98), x = rnd() * w, len = rnd.range(40, 140) * s;
    g.strokeStyle = `rgba(240,238,226,${rnd.range(.03, .07)})`; g.lineWidth = rnd.range(3, 8) * s; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len / 2, y - rnd.range(-6, 6) * s, x + len, y + rnd.range(-4, 4) * s); g.stroke();
  }
}

function rustBleed(g, w, h, rnd, s) {
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {
    const r = rnd.range(26, 44) * s, grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(150,72,22,.3)'); grad.addColorStop(.6, 'rgba(120,58,18,.1)'); grad.addColorStop(1, 'rgba(120,58,18,0)');
    g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
    if (y === 0) for (let k = 0; k < 3; k++) {
      const sx = x + (x ? -1 : 1) * rnd.range(4, 22) * s, sl = rnd.range(18, 46) * s, sg = g.createLinearGradient(sx, 0, sx, sl);
      sg.addColorStop(0, 'rgba(150,72,22,.28)'); sg.addColorStop(1, 'rgba(150,72,22,0)');
      g.fillStyle = sg; g.fillRect(sx, 0, rnd.range(1, 2.4) * s, sl);
    }
  }
}

function paintGlass(canvas, view, w, h) {
  const look = LOOKS[view] || LOOKS.play, s = cap(), g = canvas.getContext('2d');
  canvas.width = Math.max(1, Math.round(w * s)); canvas.height = Math.max(1, Math.round(h * s));
  const W = canvas.width, H = canvas.height, rnd = random(look.seed * 7919 + Math.round(w / 40) * 31 + Math.round(h / 40));
  g.clearRect(0, 0, W, H);
  if (look.tint) { g.fillStyle = `rgba(${look.tint.join(',')})`; g.fillRect(0, 0, W, H); }
  edgeGrime(g, W, H, look, s);
  if (look.chalk) chalk(g, W, H, rnd, look.chalk, s);
  if (look.rings) rings(g, W, H, rnd, look.rings, s);
  if (look.swirls) swirls(g, W, H, rnd, look.swirls, s);
  if (look.prints) prints(g, W, H, rnd, look.prints, s);
  reflection(g, W, H, look, s);
  dust(g, W, H, rnd, look, s);
  if (look.rust) rustBleed(g, W, H, rnd, s);
  if (look.drips) drips(g, W, H, rnd, s);
  for (const c of look.cracks || []) crack(g, W, H, rnd, c, s);
  if (look.tape) tape(g, W, H, rnd, look.tape, s);
  canvas.dataset.view = view; canvas.setAttribute('aria-label', look.label);
}

/* ---------- the bezel: rust, dried paint and dust on the metal ---------- */
function paintFrame(canvas, rect, rim, radius) {
  const s = cap(), g = canvas.getContext('2d');
  const w = rect.width, h = rect.height;
  canvas.width = Math.round(w * s); canvas.height = Math.round(h * s);
  canvas.style.left = rect.left + scrollX + 'px'; canvas.style.top = rect.top + scrollY + 'px';
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  const W = canvas.width, H = canvas.height, R = rim * s, rnd = random(97 + Math.round(w / 50) * 13 + Math.round(h / 50));
  g.clearRect(0, 0, W, H);
  g.save();
  // Only the metal ring: outer rounded rectangle minus the screen opening.
  g.beginPath(); g.roundRect ? g.roundRect(0, 0, W, H, radius * s) : g.rect(0, 0, W, H); g.rect(R, R, W - 2 * R, H - 2 * R); g.clip('evenodd');
  const ring = () => {
    const side = Math.floor(rnd() * 4), t = rnd();
    if (side === 0) return [t * W, rnd() * R]; if (side === 1) return [t * W, H - rnd() * R];
    if (side === 2) return [rnd() * R, t * H]; return [W - rnd() * R, t * H];
  };
  // Dried paint, chipped back to the metal in places.
  const paints = ['rgba(96,140,118,.55)', 'rgba(70,112,98,.5)', 'rgba(196,186,150,.26)'];
  for (let i = 0; i < 34; i++) {
    const [x, y] = ring(), r = rnd.range(2.5, 8) * s;
    g.fillStyle = rnd.pick(paints); g.beginPath();
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, rr = r * rnd.range(.5, 1.2); k ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(230,240,225,.18)'; g.lineWidth = .6 * s; g.stroke();
    if (rnd() < .6) { g.fillStyle = 'rgba(40,38,34,.7)'; g.beginPath(); g.arc(x + rnd.range(-r, r) * .5, y + rnd.range(-r, r) * .5, r * rnd.range(.2, .45), 0, 6.283); g.fill(); }
  }
  // Rust around the screws and in the corners, running down the metal.
  const screws = [[R * .48, R * .48], [W - R * .48, R * .48], [R * .48, H - R * .48], [W - R * .48, H - R * .48]];
  const rustCols = ['rgba(138,63,20,', 'rgba(168,90,34,', 'rgba(94,42,16,', 'rgba(192,112,48,'];
  for (const [sx, sy] of screws) {
    for (let i = 0; i < 70; i++) {
      const a = rnd() * 6.283, d = rnd() ** 1.6 * R * 1.3, x = sx + Math.cos(a) * d, y = sy + Math.sin(a) * d;
      g.fillStyle = rnd.pick(rustCols) + rnd.range(.25, .6) + ')'; g.beginPath(); g.arc(x, y, rnd.range(.6, 3.2) * s, 0, 6.283); g.fill();
    }
    for (let k = 0; k < 3; k++) {
      const x = sx + rnd.range(-R * .3, R * .3), len = rnd.range(1.5, 5) * R, grad = g.createLinearGradient(x, sy, x, sy + len);
      grad.addColorStop(0, 'rgba(150,72,24,.45)'); grad.addColorStop(1, 'rgba(150,72,24,0)');
      g.fillStyle = grad; g.fillRect(x, sy, rnd.range(1, 2.6) * s, len);
    }
  }
  // Rust freckles and streaks along the ring.
  for (let i = 0; i < 140; i++) { const [x, y] = ring(); g.fillStyle = rnd.pick(rustCols) + rnd.range(.15, .45) + ')'; g.beginPath(); g.arc(x, y, rnd.range(.5, 1.8) * s, 0, 6.283); g.fill(); }
  for (let i = 0; i < 10; i++) {
    const x = rnd() < .5 ? rnd() * R : W - rnd() * R, y = rnd() * H, len = rnd.range(20, 90) * s, grad = g.createLinearGradient(x, y, x, y + len);
    grad.addColorStop(0, 'rgba(140,66,22,.35)'); grad.addColorStop(1, 'rgba(140,66,22,0)');
    g.fillStyle = grad; g.fillRect(x, y, rnd.range(.8, 2) * s, len);
  }
  // Dust settles on the lower ledge and the inner lip.
  for (let i = 0; i < 520; i++) {
    const bottom = rnd() < .55, x = rnd() * W, y = bottom ? H - R + rnd() ** 1.5 * R : (rnd() < .5 ? R - rnd() * 3 * s : rnd() * H);
    g.fillStyle = `rgba(222,214,192,${rnd.range(.08, .3)})`; g.beginPath(); g.arc(x, y, rnd.range(.4, 1.3) * s, 0, 6.283); g.fill();
  }
  g.restore();
}

export function setupSalvage() {
  const glass = document.querySelector('.glass'), console_ = document.querySelector('main.console');
  if (!glass || !console_) return { show() {} };
  const panes = [0, 1].map(() => { const c = document.createElement('canvas'); c.className = 'salvage-pane'; c.setAttribute('aria-hidden', 'true'); glass.append(c); return c; });
  const glint = document.createElement('div'); glint.className = 'salvage-glint'; glint.setAttribute('aria-hidden', 'true'); glass.append(glint);
  const frame = document.createElement('canvas'); frame.className = 'salvage-frame'; frame.setAttribute('aria-hidden', 'true'); document.body.append(frame);
  let front = 0, view = document.body.dataset.view || 'play', size = '';
  panes[1].classList.add('hidden');

  function drawFrame() {
    const r = console_.getBoundingClientRect(), cs = getComputedStyle(console_);
    paintFrame(frame, r, parseFloat(cs.borderTopWidth) || 16, parseFloat(cs.borderTopLeftRadius) || 12);
  }
  function redraw() {
    const r = glass.getBoundingClientRect(), key = Math.round(r.width) + 'x' + Math.round(r.height);
    if (!r.width || !r.height) return;
    if (key !== size) { size = key; paintGlass(panes[front], view, r.width, r.height); }
    drawFrame();
  }
  // Switching screens slides in another pane of glass.
  function show(next) {
    if (!LOOKS[next]) next = 'play';
    if (next === view && panes[front].dataset.view === next) return;
    const r = glass.getBoundingClientRect(); view = next;
    if (!r.width) return;
    const back = panes[front ^ 1], old = panes[front];
    paintGlass(back, next, r.width, r.height); size = Math.round(r.width) + 'x' + Math.round(r.height);
    front ^= 1;
    if (reduced()) { old.classList.add('hidden'); back.classList.remove('hidden', 'leave', 'enter'); return; }
    old.classList.remove('enter'); old.classList.add('leave');
    back.classList.remove('hidden', 'leave'); back.classList.add('enter');
    glint.className = 'salvage-glint run' + (next === 'learn' ? ' strong' : '');
    clearTimeout(show.timer);
    show.timer = setTimeout(() => { old.classList.add('hidden'); old.classList.remove('leave'); back.classList.remove('enter'); glint.className = 'salvage-glint'; }, 700);
  }
  let timer = 0;
  const later = () => { clearTimeout(timer); timer = setTimeout(redraw, 180); };
  addEventListener('resize', later); addEventListener('orientationchange', later);
  window.visualViewport?.addEventListener('resize', later);
  new ResizeObserver(later).observe(console_);
  document.body.classList.add('salvage-on');
  addEventListener('phase-tab', e => { try { show(e.detail); } catch {} });
  (window.requestIdleCallback || (f => setTimeout(f, 60)))(() => { try { redraw(); } catch {} });
  return { show, redraw };
}
