// guard.js — keeper state machine: patrol -> suspicious -> investigate
// the last seen/heard point -> search -> return to route. Suspicion is
// fed by sight (cone + line of sight + how lit the player is), by a
// close-range peripheral sense, and by noise; it drains when the player
// breaks sight and stays in shadow, so a near miss can be recovered.
// Investigate and return follow a real path around walls (grid BFS over
// the same blockers), and heard points snap to walkable floor, so a
// keeper lured behind a wall or onto a pillar never wedges forever.

import { BLOCKERS, VIEW } from './world.js';
import { lineOfSight, angleGap } from './light.js';

export const CONE_RANGE = 272;
export const CONE_HALF = 0.88; // ~50 degrees each side

export function makeGuard(route, phase = 0) {
  const start = route.points[phase % route.points.length];
  return {
    name: route.name,
    route: route.points,
    x: start.x, y: start.y,
    facing: 0,
    wp: (phase + 1) % route.points.length,
    state: 'patrol',       // patrol | investigate | search | return
    suspicion: 0,          // 0..1, 1 = caught
    peak: 0,               // highest suspicion this encounter (any source)
    visualPeak: 0,         // highest suspicion while actually seeing you
    sawPlayer: false,      // direct sight this encounter (near-miss gate)
    coneHalf: route.name === 'CHANNEL' ? 1.05 : CONE_HALF,
    coneRange: route.name === 'CHANNEL' ? 344 : CONE_RANGE,
    alertRate: route.name === 'CHANNEL' ? 1.9 : 1,
    sees: false,
    lastSeen: null,        // {x,y} most recent sighting or noise (walkable)
    heardAt: null,
    wait: 0,               // scan pause timer
    scanBase: 0,
    speed: route.name === 'CHANNEL' ? 112 : 82,
    r: 15,
    path: [],              // remaining waypoints for investigate/return
    pathTarget: null,      // where the current path leads
    returnWp: null,        // route index chosen for the walk back
    stateT: 0,             // seconds in the current state
    anchor: null,          // stuck watchdog {x,y,t}
    repaths: 0,
    stepClock: Math.random() * 0.4,
  };
}

// How strongly this guard sees the player right now, 0 = not at all.
// Shares geometry with the drawn cone: same range, angle and blockers.
// Inside arm's reach a keeper also senses you at his back in lamplight,
// so tailgating past him in the lit channel is not free.
export function sightStrength(guard, px, py, light, playerSpeed) {
  const dx = px - guard.x, dy = py - guard.y;
  const dist = Math.hypot(dx, dy);
  const range = guard.coneRange ?? CONE_RANGE;
  if (dist > range) return 0;
  if (!lineOfSight(guard.x, guard.y, px, py)) return 0;
  let strength = 0;
  const half = guard.coneHalf ?? CONE_HALF;
  const gap = Math.abs(angleGap(Math.atan2(dy, dx), guard.facing));
  if (gap <= half) {
    const distFactor = 1.25 - dist / range;          // closer = faster
    const edgeFactor = 1 - 0.55 * (gap / half);           // cone edge is softer
    const lightFactor = 0.05 + 1.45 * light;              // shadow really helps
    const moveFactor = playerSpeed > 120 ? 1.15 : playerSpeed > 8 ? 1 : 0.8;
    strength = distFactor * edgeFactor * lightFactor * moveFactor;
  }
  const senseR = guard.name === 'CHANNEL' ? 88 : 52; // splashes carry in the channel
  if (dist < senseR) { // peripheral sense: breathing, coat, splashes
    const near = 1.25 * (1 - dist / senseR) * (0.35 + 0.95 * light);
    strength = Math.max(strength, near);
  }
  return strength;
}

function moveToward(g, tx, ty, dt, speed) {
  const dx = tx - g.x, dy = ty - g.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return true;
  const want = Math.atan2(dy, dx);
  g.facing += angleGap(want, g.facing) * Math.min(1, dt * 6);
  const step = Math.min(dist, speed * dt);
  // steer around corners: try the direct heading, then deflected ones,
  // taking the first step that fits and still closes on the target.
  // Axis-only sliding wedges a round keeper on a wall corner forever.
  let best = null, bestDist = Infinity;
  for (const deflect of [0, 0.6, -0.6, 1.2, -1.2]) {
    const a = want + deflect;
    const nx = g.x + Math.cos(a) * step;
    const ny = g.y + Math.sin(a) * step;
    if (collides(nx, ny, g.r)) continue;
    const d = Math.hypot(tx - nx, ty - ny);
    if (d < bestDist) { bestDist = d; best = { x: nx, y: ny }; }
  }
  if (best) { g.x = best.x; g.y = best.y; }
  return dist < 14;
}

export function collides(x, y, r) {
  if (x < VIEW.left + r || x > VIEW.right - r || y < VIEW.top + r || y > VIEW.bottom - r) return true;
  for (const b of BLOCKERS) {
    const cx = Math.max(b.x, Math.min(x, b.x + b.w));
    const cy = Math.max(b.y, Math.min(y, b.y + b.h));
    if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
  }
  return false;
}

// ---- pathfinding over the blocker grid ----------------------------------
// 16px cells; a cell is walkable when a keeper fits at its centre. BFS
// gives the route, then line-of-sight smoothing cuts the staircase.
const CELL = 16;
const COLS = Math.ceil((VIEW.right - VIEW.left) / CELL);
const ROWS = Math.ceil((VIEW.bottom - VIEW.top) / CELL);
const cellCenter = (c, r) => ({
  x: VIEW.left + c * CELL + CELL / 2,
  y: VIEW.top + r * CELL + CELL / 2,
});
const WALKABLE = new Uint8Array(COLS * ROWS);
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const p = cellCenter(c, r);
    WALKABLE[r * COLS + c] = collides(p.x, p.y, 12) ? 0 : 1;
  }
}

// Nearest point a keeper can actually stand on: the point itself when it
// is clear, else the closest walkable cell centre (a bolt that lands on
// a pillar is searched from the floor beside it, not from inside it).
export function snapToWalkable(x, y) {
  if (!collides(x, y, 13)) return { x, y };
  let best = null, bestD = Infinity;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!WALKABLE[r * COLS + c]) continue;
      const p = cellCenter(c, r);
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) { bestD = d; best = p; }
    }
  }
  return best;
}

function clearSegment(ax, ay, bx, by) {
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(1, Math.ceil(dist / 7));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (collides(ax + (bx - ax) * t, ay + (by - ay) * t, 14)) return false;
  }
  return true;
}

// A walkable route from (sx,sy) to the snapped target, as waypoints the
// keeper can follow in order. Always returns at least the target.
export function findPath(sx, sy, tx, ty) {
  const target = snapToWalkable(tx, ty);
  if (clearSegment(sx, sy, target.x, target.y)) return [target];
  const start = snapToWalkable(sx, sy);
  const toCell = (p) => ({
    c: Math.max(0, Math.min(COLS - 1, Math.floor((p.x - VIEW.left) / CELL))),
    r: Math.max(0, Math.min(ROWS - 1, Math.floor((p.y - VIEW.top) / CELL))),
  });
  const s = toCell(start), t = toCell(target);
  const prev = new Int32Array(COLS * ROWS).fill(-2);
  const queue = [s.r * COLS + s.c];
  prev[queue[0]] = -1;
  const goal = t.r * COLS + t.c;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === goal) break;
    const c = cur % COLS, r = Math.floor(cur / COLS);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const n = nr * COLS + nc;
      if (prev[n] !== -2 || !WALKABLE[n]) continue;
      prev[n] = cur;
      queue.push(n);
    }
  }
  if (prev[goal] === -2) return [target]; // no grid route; watchdog covers us
  const cells = [];
  for (let cur = goal; cur !== -1; cur = prev[cur]) {
    cells.push(cellCenter(cur % COLS, Math.floor(cur / COLS)));
  }
  cells.reverse();
  cells.push(target);
  // smooth: from each kept point, jump to the furthest visible waypoint
  const path = [];
  let from = { x: sx, y: sy };
  let i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !clearSegment(from.x, from.y, cells[j].x, cells[j].y)) j--;
    path.push(cells[j]);
    from = cells[j];
    i = j + 1;
  }
  return path;
}

function pathLength(sx, sy, path) {
  let total = 0, px = sx, py = sy;
  for (const p of path) { total += Math.hypot(p.x - px, p.y - py); px = p.x; py = p.y; }
  return total;
}

// Follow g.path; true when the final waypoint is reached.
function followPath(g, dt, speed) {
  while (g.path.length && Math.hypot(g.path[0].x - g.x, g.path[0].y - g.y) < 11) {
    g.path.shift();
  }
  if (!g.path.length) return true;
  const node = g.path[0];
  const last = g.path.length === 1;
  if (moveToward(g, node.x, node.y, dt, speed) && last) {
    g.path.shift();
    return true;
  }
  return false;
}

function setState(g, state) {
  g.state = state;
  g.stateT = 0;
  g.path = [];
  g.pathTarget = null;
  g.returnWp = null;
  g.anchor = null;
  g.repaths = 0;
}

// Stuck watchdog: a keeper who has barely moved for 2.2s while walking a
// path repaths once; a second stall ends the state instead of wedging.
function watchdog(g, dt) {
  if (!g.anchor) { g.anchor = { x: g.x, y: g.y, t: 0 }; return false; }
  g.anchor.t += dt;
  if (Math.hypot(g.x - g.anchor.x, g.y - g.anchor.y) > 6) {
    g.anchor = { x: g.x, y: g.y, t: 0 };
    return false;
  }
  if (g.anchor.t < 2.2) return false;
  g.anchor = null;
  g.repaths += 1;
  g.path = [];
  g.pathTarget = null;
  g.returnWp = null;
  return g.repaths >= 2; // give up on this state
}

// A noise at (x,y). A thrown bolt is a sharp clink: suspicion jumps and
// the keeper walks to the spot. Footsteps only nudge suspicion up to a
// cap — fleeing loudly keeps him interested, never instantly caught.
export function hearNoise(g, x, y, kind = 'bolt') {
  const spot = snapToWalkable(x, y);
  g.lastSeen = spot;
  g.heardAt = spot;
  if (kind === 'bolt') {
    g.suspicion = Math.max(g.suspicion, 0.5);
  } else {
    // splashing steps in the drained channel carry: the channel keeper
    // locks onto loud running, sneak steps stay a nudge by radius
    const cap = g.name === 'CHANNEL' ? 0.85 : 0.65;
    const bump = g.name === 'CHANNEL' ? 0.16 : 0.1;
    g.suspicion = Math.min(cap, Math.max(g.suspicion, g.suspicion + bump));
  }
  g.peak = Math.max(g.peak, g.suspicion);
  // Deliberately no sawPlayer/visualPeak here: a bolt clink the keeper
  // never saw you throw can never become a NEAR MISS on its own.
  if (g.state === 'patrol' || g.state === 'return') setState(g, 'investigate');
  g.wait = 0;
}

// Advance one guard. `sight` is sightStrength() for this frame.
// Returns 'caught' when the suspicion clock fills or the guard grabs.
export function updateGuard(g, dt, sight, px, py) {
  g.sees = sight > 0;
  g.stateT += dt;
  if (g.sees) {
    g.sawPlayer = true;
    g.suspicion = Math.min(1, g.suspicion + sight * 0.38 * g.alertRate * dt);
    g.visualPeak = Math.max(g.visualPeak, g.suspicion);
    // A partial glimpse sends him to the glimpse point; only a near-full
    // alert (suspicion >= 0.72) tracks you live. Breaking away after a
    // glimpse is a real recovery, not a homing chase.
    if (g.suspicion >= 0.72 || g.state === 'patrol' || !g.lastSeen) {
      g.lastSeen = snapToWalkable(px, py);
    }
    if (g.suspicion >= 0.4 && g.state === 'patrol') setState(g, 'investigate');
  } else {
    // recovery is real: break sight into shadow and the meter drains
    // channel keeper holds an alert: loud steps outpace the drain, so
    // running the lit channel straight cannot outrun his suspicion
    const drain = g.name === 'CHANNEL'
      ? (g.state === 'patrol' ? 0.5 : 0.22)
      : (g.state === 'search' ? 0.8 : 1.3);
    g.suspicion = Math.max(0, g.suspicion - drain * dt);
  }
  g.peak = Math.max(g.peak, g.suspicion);
  if (g.suspicion >= 1) return 'caught';
  if (g.suspicion > 0.75 && Math.hypot(px - g.x, py - g.y) <= 34.5) return 'caught'; // body contact at high alert

  if (g.state === 'patrol') {
    if (g.wait > 0) { // scan pause at a corner: sweep the lamp
      g.wait -= dt;
      const sweep = g.name === 'CHANNEL' ? [2.6, 1.38] : [2.4, 0.85];
      g.facing = g.scanBase + Math.sin(g.wait * sweep[0]) * sweep[1];
    } else {
      const target = g.route[g.wp];
      let arrived;
      if (clearSegment(g.x, g.y, target.x, target.y)) {
        g.path = []; g.pathTarget = null;
        arrived = moveToward(g, target.x, target.y, dt, g.speed);
      } else { // off-route after a fallback: path back, never wedge on a wall
        if (!g.pathTarget || g.pathTarget.x !== target.x || g.pathTarget.y !== target.y) {
          g.path = findPath(g.x, g.y, target.x, target.y);
          g.pathTarget = { ...target };
        }
        arrived = followPath(g, dt, g.speed);
      }
      if (arrived) {
        g.wp = (g.wp + 1) % g.route.length;
        const next = g.route[g.wp];
        g.scanBase = Math.atan2(next.y - g.y, next.x - g.x); // scan the next leg
        g.wait = g.name === 'CHANNEL' ? 0.95 : 1.15; // corner check: looks back down the lit channel
        g.path = []; g.pathTarget = null;
      }
    }
  } else if (g.state === 'investigate') {
    const t = g.lastSeen || g.route[g.wp];
    if (!g.pathTarget || Math.hypot(t.x - g.pathTarget.x, t.y - g.pathTarget.y) > 28) {
      g.path = findPath(g.x, g.y, t.x, t.y);
      g.pathTarget = { ...t };
    }
    const speed = (g.suspicion > 0.7 ? 104 : 82) * (g.name === 'CHANNEL' ? 1.22 : 1);
    const arrived = followPath(g, dt, speed);
    // walk all the way to the point and search it, even while the meter
    // drains — a keeper who gives up halfway never checks the bolt
    if (arrived || g.stateT > 16 || watchdog(g, dt)) {
      setState(g, 'search');
      g.wait = g.name === 'CHANNEL' ? 6 : 2.3; // thorough search: the bolt window
      g.scanBase = g.facing;
    }
  } else if (g.state === 'search') {
    g.wait -= dt;
    g.facing = g.scanBase + Math.sin(((g.name === 'CHANNEL' ? 6 : 2.3) - g.wait) * 2.1) * 1.15;
    if (g.sees && g.suspicion >= 0.4) setState(g, 'investigate');
    else if (g.wait <= 0) setState(g, 'return');
  } else { // return: walk a real path back to the nearest route point
    if (g.sees && g.suspicion >= 0.4) {
      setState(g, 'investigate');
    } else {
      if (g.returnWp === null) {
        // nearest by walkable path length, not straight-line distance —
        // the straight-line nearest can sit behind a wall (the old wedge)
        let bestLen = Infinity;
        g.route.forEach((p, i) => {
          const path = findPath(g.x, g.y, p.x, p.y);
          const len = pathLength(g.x, g.y, path);
          if (len < bestLen) { bestLen = len; g.returnWp = i; g.path = path; }
        });
        g.pathTarget = { ...g.route[g.returnWp] };
      }
      const arrived = followPath(g, dt, g.speed);
      if (arrived || g.stateT > 20 || watchdog(g, dt)) {
        const idx = g.returnWp ?? g.wp;
        setState(g, 'patrol');
        g.wp = (idx + 1) % g.route.length;
        g.peak = 0; g.visualPeak = 0; g.sawPlayer = false;
        g.wait = 0;
      }
    }
  }
  return null;
}
