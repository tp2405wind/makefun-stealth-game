// guard.js — keeper state machine: patrol -> suspicious -> investigate
// the last seen/heard point -> search -> return to route. Suspicion is
// fed by sight (cone + line of sight + how lit the player is) and by
// noise; it drains when the player breaks sight and stays in shadow.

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
    peak: 0,               // highest suspicion this encounter
    sees: false,
    lastSeen: null,        // {x,y} most recent sighting or noise
    heardAt: null,
    wait: 0,               // scan pause timer
    scanBase: 0,
    speed: 82,
    r: 15,
  };
}

// How strongly this guard sees the player right now, 0 = not at all.
// Shares geometry with the drawn cone: same range, angle and blockers.
export function sightStrength(guard, px, py, light, playerSpeed) {
  const dx = px - guard.x, dy = py - guard.y;
  const dist = Math.hypot(dx, dy);
  if (dist > CONE_RANGE) return 0;
  const gap = Math.abs(angleGap(Math.atan2(dy, dx), guard.facing));
  if (gap > CONE_HALF) return 0;
  if (!lineOfSight(guard.x, guard.y, px, py)) return 0;
  const distFactor = 1.25 - dist / CONE_RANGE;          // closer = faster
  const edgeFactor = 1 - 0.55 * (gap / CONE_HALF);      // cone edge is softer
  const lightFactor = 0.22 + 1.25 * light;              // shadow really helps
  const moveFactor = playerSpeed > 120 ? 1.15 : playerSpeed > 8 ? 1 : 0.8;
  return distFactor * edgeFactor * lightFactor * moveFactor;
}

function moveToward(g, tx, ty, dt, speed) {
  const dx = tx - g.x, dy = ty - g.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return true;
  const want = Math.atan2(dy, dx);
  g.facing += angleGap(want, g.facing) * Math.min(1, dt * 6);
  const step = Math.min(dist, speed * dt);
  const nx = g.x + Math.cos(want) * step;
  const ny = g.y + Math.sin(want) * step;
  if (!collides(nx, g.y, g.r)) g.x = nx;
  if (!collides(g.x, ny, g.r)) g.y = ny;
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

export function hearNoise(g, x, y) {
  g.lastSeen = { x, y };
  g.heardAt = { x, y };
  g.suspicion = Math.max(g.suspicion, 0.45);
  g.peak = Math.max(g.peak, g.suspicion);
  if (g.state === 'patrol' || g.state === 'return') g.state = 'investigate';
  g.wait = 0;
}

// Advance one guard. `sight` is sightStrength() for this frame.
// Returns 'caught' when the suspicion clock fills or the guard grabs.
export function updateGuard(g, dt, sight, px, py) {
  g.sees = sight > 0;
  if (g.sees) {
    g.suspicion = Math.min(1, g.suspicion + sight * 0.62 * dt);
    g.lastSeen = { x: px, y: py };
    if (g.suspicion >= 0.4 && g.state === 'patrol') g.state = 'investigate';
  } else {
    const drain = g.state === 'search' ? 0.16 : 0.28;
    g.suspicion = Math.max(0, g.suspicion - drain * dt);
  }
  g.peak = Math.max(g.peak, g.suspicion);
  if (g.suspicion >= 1) return 'caught';
  if (g.suspicion > 0.55 && Math.hypot(px - g.x, py - g.y) < 30) return 'caught';

  if (g.state === 'patrol') {
    if (g.wait > 0) { // scan pause at a corner: sweep the lamp
      g.wait -= dt;
      g.facing = g.scanBase + Math.sin(g.wait * 2.4) * 0.85;
    } else {
      const target = g.route[g.wp];
      if (moveToward(g, target.x, target.y, dt, g.speed)) {
        g.wp = (g.wp + 1) % g.route.length;
        const next = g.route[g.wp];
        g.scanBase = Math.atan2(next.y - g.y, next.x - g.x); // scan the next leg
        g.wait = 1.15;
      }
    }
  } else if (g.state === 'investigate') {
    const t = g.lastSeen || g.route[g.wp];
    const speed = g.suspicion > 0.7 ? 112 : 96;
    if (moveToward(g, t.x, t.y, dt, speed) || g.wait > 6) {
      g.state = 'search';
      g.wait = 2.3;
      g.scanBase = g.facing;
    } else g.wait += dt;
    if (g.suspicion <= 0.02 && !g.sees) g.state = 'return';
  } else if (g.state === 'search') {
    g.wait -= dt;
    g.facing = g.scanBase + Math.sin((2.3 - g.wait) * 2.1) * 1.15;
    if (g.wait <= 0) g.state = 'return';
    if (g.sees && g.suspicion >= 0.4) g.state = 'investigate';
  } else { // return: walk back to the nearest route point, then patrol
    let best = g.route[0], bestD = Infinity;
    for (const p of g.route) {
      const d = Math.hypot(p.x - g.x, p.y - g.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (moveToward(g, best.x, best.y, dt, g.speed)) {
      g.wp = (g.route.indexOf(best) + 1) % g.route.length;
      g.state = 'patrol';
      g.peak = 0;
    }
  }
  return null;
}
