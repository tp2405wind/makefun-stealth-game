// RETURN TO SENDER — a paper stamp carries a postcard through a toy post
// office. Two sorting machines sweep amber vision cones; one folding paper
// wall on a centre hinge can screen the short gap from Sorter-1 or the
// long way from Sorter-2, never both. Wait for a machine's rhythm and dash
// the short gap, or fold the wall and take the long way now: the fold is
// the decision, suspicion is the price of being seen, and there is no
// fighting back. Simulation lives here and in world.js; render.js draws.


const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const meterEl = $('meter');
for (let i = 0; i < 10; i++) meterEl.appendChild(document.createElement('i'));
const meterCells = [...meterEl.children];

const params = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const s = {
  phase: 'ready', // ready | playing | caught | shiftDone | done
  paused: false, manual: false, reduced,
  shift: makeShift(1), clock: 0, time: 0,
  player: { x: 122, y: 604, vx: 0, vy: 0, tilt: 0, moving: false, sneak: false, stepPhase: 0 },
  machines: [], segs: [], panelSeg: null,
  panel: { posture: 'left', foldT: 1, folding: false },
  suspicion: 0, seenBy: -1, lastSeenBy: -1, unseenFor: 0,
  nearPad: false, route: null, folds: 0, peaks: 0, peakArmed: true,
  foldedBeforeCrossing: false, crossingPosture: null,
  caught: 0, result: null, target: null, tickAt: 0, stepAt: 0,
  slideUntil: 0, slideSign: 1,
};
const keys = new Set();

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2400);
}

function startShift(n, keepCaught = false) {
  s.shift = makeShift(n);
  s.phase = 'ready';
  s.paused = false;
  s.clock = 0;
  s.time = 0;
  s.player.x = s.shift.start.x;
  s.player.y = s.shift.start.y;
  s.player.vx = s.player.vy = 0;
  s.panel = { posture: s.shift.panelStart, foldT: 1, folding: false };
  s.suspicion = 0;
  s.seenBy = s.lastSeenBy = -1;
  s.route = null;
  s.foldedBeforeCrossing = false;
  s.crossingPosture = null;
  s.folds = 0;
  s.peaks = 0;
  s.peakArmed = true;
  if (!keepCaught) s.caught = 0;
  s.result = null;
  s.target = null;
  s.slideUntil = 0;
  refreshWorld();
}

function refreshWorld() {
  s.panelSeg = panelSegment(s.panel.posture, s.panel.foldT, s.shift.mirror);
  s.segs = sightSegments(s.shift, s.panelSeg);
  s.machines = s.shift.machines.map((spec) => machinePose(spec, s.clock, s.shift.mirror));
}

function fold(posture) {
  if (s.paused) return false; // no fold queued while paused
  if (s.phase !== 'playing' && s.phase !== 'ready') return false;
  if (!s.nearPad) { toast('Stand on a FOLD pad to fold the paper wall'); return false; }
  if (s.panel.folding || s.panel.posture === posture) return false;
  s.panel.posture = posture;
  s.panel.foldT = 0;
  s.panel.folding = true;
  s.folds++;
  // Only a fold made before the first divider crossing can earn S:
  // folding afterwards, however clean the run, is decoration.
  if (!s.route) s.foldedBeforeCrossing = true;
  sfx.fold();
  toast(posture === 'left' ? 'Wall folded over the SHORT GAP' : 'Wall folded over the LONG WAY');
  return true;
}

function collide(p) {
  const r = 16;
  p.x = Math.max(ROOM.x + r, Math.min(ROOM.x + ROOM.w - r, p.x));
  p.y = Math.max(ROOM.y + r, Math.min(ROOM.y + ROOM.h - r, p.y));
  for (const b of s.shift.cover) {
    const cx = Math.max(b.x, Math.min(b.x + b.w, p.x));
    const cy = Math.max(b.y, Math.min(b.y + b.h, p.y));
    const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
    if (d < r && d > 0.001) { p.x = cx + (dx / d) * r; p.y = cy + (dy / d) * r; }
    else if (d <= 0.001) p.y = b.y - r;
  }
  // Divider and panel are thin walls: push the circle off each segment.
  const walls = s.segs.slice(4, 4 + 3); // divider spans (after room edges)
  walls.push([s.panelSeg.x1, s.panelSeg.y1, s.panelSeg.x2, s.panelSeg.y2]);
  for (const [x1, y1, x2, y2] of walls) {
    const ex = x2 - x1, ey = y2 - y1;
    const len2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((p.x - x1) * ex + (p.y - y1) * ey) / len2));
    const cx = x1 + ex * t, cy = y1 + ey * t;
    const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
    if (d < r + 4 && d > 0.001) {
      p.x = cx + (dx / d) * (r + 4);
      p.y = cy + (dy / d) * (r + 4);
    } else if (d <= 0.001) {
      // Standing exactly where the wall lands: step off its safe edge
      // (the side away from the divider) instead of getting stuck in it.
      const len = Math.hypot(ex, ey) || 1;
      let nx = -ey / len, ny = ex / len;
      if ((p.y - DIVIDER_Y) * ny < 0) { nx = -nx; ny = -ny; }
      p.x = cx + nx * (r + 4);
      p.y = cy + ny * (r + 4);
    }
  }
  for (const m of s.machines) {
    const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy);
    if (d < 52 && d > 0.001) { p.x = m.x + (dx / d) * 52; p.y = m.y + (dy / d) * 52; }
  }
}

function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

function update(dt) {
  if (s.paused) return;
  // The shift clock (and both patrols) starts when the stamp first
  // moves, so the opening phase is the same on every attempt.
  if (s.phase === 'playing') s.clock += dt;
  refreshWorld();
  const p = s.player;
  s.nearPad = FOLD_PADS.some((pad) => dist(p, pad) < 96);

  if (s.panel.folding) {
    s.panel.foldT = Math.min(1, s.panel.foldT + dt / 0.55);
    if (s.panel.foldT >= 1) s.panel.folding = false;
    refreshWorld();
  }
  collide(s.player); // a wall folding onto a standing stamp pushes it clear
  if (s.phase !== 'ready' && s.phase !== 'playing') return;

  // Input action map: keys and click-to-move both resolve to a direction.
  let dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  let dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  if (dx || dy) s.target = null;
  else if (s.target) {
    // Click-to-move steering: cross the divider through the nearer gap
    // and go around the folding panel's tip, instead of grinding the
    // wall edges. Detection still prices the route chosen.
    let gx = s.target.x, gy = s.target.y;
    if ((p.y - DIVIDER_Y) * (s.target.y - DIVIDER_Y) < 0) {
      const gaps = [GAP_SHORT, GAP_LONG].map((g) => s.shift.mirror
        ? 1280 - (g.x1 + g.x2) / 2 : (g.x1 + g.x2) / 2);
      const near = gaps.reduce((a, b) => Math.abs(b - p.x) < Math.abs(a - p.x) ? b : a);
      if (Math.hypot(near - p.x, DIVIDER_Y - p.y) > 26) { gx = near; gy = DIVIDER_Y; }
    } else if (segmentsCross(p.x, p.y, s.target.x, s.target.y,
        s.panelSeg.x1, s.panelSeg.y1, s.panelSeg.x2, s.panelSeg.y2)) {
      const tip = { x: s.panelSeg.x2, y: s.panelSeg.y2 };
      const len = Math.hypot(tip.x - HINGE.x, tip.y - HINGE.y) || 1;
      gx = tip.x + ((tip.x - HINGE.x) / len) * 40;
      gy = tip.y + ((tip.y - HINGE.y) / len) * 40;
      if (Math.hypot(gx - p.x, gy - p.y) < 24) { gx = s.target.x; gy = s.target.y; }
    }
    const tx = gx - p.x, ty = gy - p.y;
    if (Math.hypot(s.target.x - p.x, s.target.y - p.y) < 8) s.target = null;
    else { dx = tx; dy = ty; }
  }
  // Click-to-move wall slide: if the last step was mostly eaten by a
  // wall edge, steer along the wall for a beat instead of grinding it.
  if (s.target && !keys.size && s.clock < s.slideUntil && (dx || dy)) {
    const a = s.slideSign * 1.25, ca = Math.cos(a), sa = Math.sin(a);
    const rx = dx * ca - dy * sa, ry = dx * sa + dy * ca;
    dx = rx; dy = ry;
  }
  p.sneak = keys.has('shift');
  const len = Math.hypot(dx, dy);
  p.moving = len > 0;
  if (p.moving) {
    if (s.phase === 'ready') { s.phase = 'playing'; sfx.start(); }
    const speed = p.sneak ? 112 : 190;
    p.vx = (dx / len) * speed;
    p.vy = (dy / len) * speed;
    const prevY = p.y, prevX = p.x;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    collide(p);
    if (s.target && s.clock >= s.slideUntil) {
      const intended = speed * dt;
      const actual = Math.hypot(p.x - prevX, p.y - prevY);
      if (actual < intended * 0.35) {
        // Slide toward the nearer gap when pressed on the divider,
        // otherwise alternate sides so a panel edge cannot trap us.
        const gaps = [GAP_SHORT, GAP_LONG].map((g) => s.shift.mirror
          ? 1280 - (g.x1 + g.x2) / 2 : (g.x1 + g.x2) / 2);
        const nearGap = gaps.reduce((a, b) =>
          Math.abs(b - p.x) < Math.abs(a - p.x) ? b : a);
        s.slideSign = Math.abs(p.y - DIVIDER_Y) < 60
          ? (Math.sign(nearGap - p.x) * -Math.sign(s.target.y - p.y) || 1)
          : -s.slideSign;
        s.slideUntil = s.clock + 0.4;
      }
    }
    p.stepPhase += dt * (p.sneak ? 7 : 11);
    p.tilt += ((dx / len) * 0.14 - p.tilt) * Math.min(1, dt * 10);
    if (s.clock - s.stepAt > 0.34) { s.stepAt = s.clock; sfx.step(); }
    // First divider crossing names the route for the delivery card.
    if (!s.route && (prevY - DIVIDER_Y) * (p.y - DIVIDER_Y) < 0) {
      s.crossingPosture = s.panel.posture;
      const gx = s.shift.mirror ? 1280 - p.x : p.x;
      if (gx >= GAP_SHORT.x1 && gx <= GAP_SHORT.x2) s.route = 'SHORT GAP';
      else if (gx >= GAP_LONG.x1 && gx <= GAP_LONG.x2) s.route = 'LONG WAY';
    }
  } else {
    p.vx = p.vy = 0;
    p.tilt *= Math.max(0, 1 - dt * 8);
  }
  if (s.phase !== 'playing') return;
  s.time += dt;

  // Detection: strongest machine wins; edges and distance soften the rise,
  // sneaking halves it, and breaking line-of-sight drains it after a beat.
  let best = 0, bestI = -1;
  s.machines.forEach((m, i) => {
    const str = seenStrength(m, p, s.segs);
    if (str > best) { best = str; bestI = i; }
    if (dist(m, p) < 40) { best = Math.max(best, 1.6); bestI = i; }
  });
  s.seenBy = best > 0 ? bestI : -1;
  if (best > 0) {
    s.lastSeenBy = bestI;
    s.unseenFor = 0;
    s.suspicion = Math.min(1, s.suspicion + dt * (0.18 + 0.95 * best) * (p.sneak ? 0.5 : 1));
    if (s.suspicion > 0.3 && s.clock - s.tickAt > 0.42 - s.suspicion * 0.24) {
      s.tickAt = s.clock;
      sfx.tick(s.suspicion);
    }
  } else {
    s.unseenFor += dt;
    if (s.unseenFor > 0.35) s.suspicion = Math.max(0, s.suspicion - dt * 0.38);
  }
  if (s.suspicion >= 0.5 && s.peakArmed) { s.peaks++; s.peakArmed = false; }
  if (s.suspicion < 0.25) s.peakArmed = true;

  if (s.suspicion >= 1) {
    s.phase = 'caught';
    s.caught++;
    sfx.caught();
    return;
  }
  if (dist(p, s.shift.exit) < 54) {
    const mins = Math.floor(s.time / 60);
    const secs = (s.time % 60).toFixed(1).padStart(4, '0');
    // S is the fold rank: fold BEFORE crossing, cross the long way
    // while the wall shields it, clean and quick. A no-fold dash, a
    // short-gap run, or a fold made after crossing can still deliver
    // for an A; none of them can take S.
    const grade = s.caught === 0 && s.peaks === 0 && s.time < 12.5
      && s.route === 'LONG WAY' && s.foldedBeforeCrossing
      && s.crossingPosture === 'right' ? 'S'
      : s.caught === 0 ? 'A' : s.caught <= 2 ? 'B' : 'C';
    s.result = { route: s.route || 'SHORT GAP', time: s.time,
      timeText: `${mins}:${secs}`, folds: s.folds, peaks: s.peaks,
      caught: s.caught, grade,
      foldedBeforeCrossing: s.foldedBeforeCrossing };
    s.phase = s.shift.n >= 3 ? 'done' : 'shiftDone';
    sfx.delivered();
  }
}

function hud() {
  $('hShift').textContent = `${s.shift.n} / 3`;
  const mins = Math.floor(s.time / 60);
  $('hTime').textContent = `${mins}:${(s.time % 60).toFixed(1).padStart(4, '0')}`;
  const pct = Math.round(s.suspicion * 100);
  $('hSuspPct').textContent = `${pct}%`;
  meterEl.setAttribute('aria-valuenow', String(pct));
  meterCells.forEach((cell, i) => {
    cell.className = s.suspicion * 10 > i ? (i >= 7 ? 'hot' : 'on') : '';
  });
  $('hFold').textContent = s.panel.folding ? 'FOLDING…'
    : s.panel.posture === 'left' ? 'SHORT GAP' : 'LONG WAY';
  $('hCaught').textContent = String(s.caught);
  s.machines.forEach((m, i) => {
    const el = i === 0 ? $('rA') : $('rB');
    if (el) el.style.left = `${m.sweepP * 76}%`;
  });
  $('btnPause').textContent = s.paused ? 'Resume' : 'Pause';
  $('btnSound').textContent = isMuted() ? 'Sound off' : 'Sound on';
}

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (s.paused && !['p', 'm', 'r', 'enter'].includes(k)) return;
  keys.add(k);
  if (k === 'q') fold('left');
  else if (k === 'e') fold('right');
  else if (k === 'f') fold(s.panel.posture === 'left' ? 'right' : 'left');
  else if (k === 'p') s.paused = !s.paused;
  else if (k === 'm') setMuted(!isMuted());
  else if (k === 'r') {
    if (s.phase === 'done') startShift(1);
    else startShift(s.shift.n, true);
  } else if (k === 'enter' || k === ' ') {
    if (s.phase === 'shiftDone') startShift(s.shift.n + 1);
    else if (s.phase === 'caught') startShift(s.shift.n, true);
    else if (s.phase === 'done') startShift(1);
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

canvas.addEventListener('pointerdown', (e) => {
  if (s.paused) return; // clicks do not queue a move behind the pause
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (1280 / rect.width);
  const y = (e.clientY - rect.top) * (720 / rect.height);
  if (s.phase === 'caught') { startShift(s.shift.n, true); return; }
  if (s.phase === 'shiftDone') { startShift(s.shift.n + 1); return; }
  if (s.phase === 'done') { startShift(1); return; }
  const pad = FOLD_PADS.find((pd) => Math.hypot(x - pd.x, y - pd.y) < 40);
  if (pad && s.nearPad) { fold(s.panel.posture === 'left' ? 'right' : 'left'); return; }
  s.target = { x, y };
});
$('btnPause').addEventListener('click', () => { s.paused = !s.paused; });
$('btnSound').addEventListener('click', () => setMuted(!isMuted()));

// Deterministic screenshot states: real gameplay moments, frozen. Each is
// reachable in play (verify.mjs proves the routes and detection behind
// them); the preset only places the stamp and the clock.
function applyShot(name) {
  startShift(1);
  s.manual = true;
  const place = (x, y, clock, posture, suspicion) => {
    s.player.x = x; s.player.y = y;
    s.clock = clock; s.time = clock;
    s.panel = { posture, foldT: 1, folding: false };
    s.suspicion = suspicion;
    s.phase = 'playing';
    refreshWorld();
    // Mark which machine currently sees the stamp, for cone colouring.
    s.seenBy = -1;
    s.machines.forEach((m, i) => {
      if (seenStrength(m, s.player, s.segs) > 0) { s.seenBy = i; s.lastSeenBy = i; }
    });
  };
  if (name === 'cover') place(445, 330, 2.2, 'left', 0.18);
  else if (name === 'fold') place(760, 400, 2.2, 'right', 0.12);
  else if (name === 'suspicion') place(485, 275, 3.4, 'left', 0.68);
  else if (name === 'delivered') {
    place(1152, 238, 8.0, 'right', 0.08);
    s.route = 'LONG WAY';
    s.folds = 1;
    s.result = { route: 'LONG WAY', time: 31.4, timeText: '0:31.4',
      folds: 1, peaks: 1, caught: 0, grade: 'A' };
    s.phase = 'done';
    s.shift = makeShift(3);
    s.player.x = s.shift.exit.x - 66;
    s.player.y = s.shift.exit.y;
    refreshWorld();
  }
}

startShift(1);
const shot = params.get('shot');
if (shot) applyShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!s.manual) update(dt);
  draw(ctx, s);
  hud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test interface: lets verify.mjs steer with real key events and step the
// simulation deterministically, and probe sight lines directly.
window.__rts = {
  state: s, keys, startShift, fold, update, refreshWorld, conePolygon,
  seenAt(x, y, posture) {
    const seg = panelSegment(posture, 1, s.shift.mirror);
    const segs = sightSegments(s.shift, seg);
    return s.machines.map((m) => seenStrength(m, { x, y }, segs));
  },
};
