// noise.js — footsteps by floor, the pump mask, and thrown bolts.
// A bolt is the one tool: it lands where you aim and every keeper in
// earshot walks to that exact spot. Walls muffle, they do not erase.

import { floorAt } from './world.js';
import { lineOfSight } from './light.js';
import { hearNoise, snapToWalkable } from './guard.js';

const STEP_RADIUS = { steel: 158, hall: 64, tunnel: 64, broadcast: 76, dock: 88, channel: 220 };

// Audible radius of the player's steps right now (0 while masked).
export function stepRadius(player, pump) {
  if (!player.moving) return 0;
  if (pump.masks(player.x, player.y)) return 0;
  const base = STEP_RADIUS[floorAt(player.x, player.y).kind] || 86;
  return player.sneaking ? base * 0.34 : base;
}

// Deliver a noise at (x,y) with the given radius to every guard.
// kind 'steps' only nudges suspicion; kind 'bolt' is the sharp clink.
export function emitNoise(guards, x, y, radius, kind = 'steps') {
  const heard = [];
  for (const g of guards) {
    const dist = Math.hypot(g.x - x, g.y - y);
    const reach = lineOfSight(g.x, g.y, x, y) ? radius : radius * 0.38;
    if (dist <= reach) { hearNoise(g, x, y, kind); heard.push(g.name); }
  }
  return heard;
}

export function makeBolts(count = 3) {
  return { left: count, flying: [], landed: [] };
}

// Throw toward (tx,ty), clamped to a believable arm's range.
export function throwBolt(bolts, fromX, fromY, tx, ty) {
  if (bolts.left <= 0) return false;
  const dx = tx - fromX, dy = ty - fromY;
  const dist = Math.hypot(dx, dy);
  const maxRange = 350;
  const scale = dist > maxRange ? maxRange / dist : 1;
  bolts.left -= 1;
  // A bolt aimed into a pillar/desk clinks on the walkable floor at its
  // foot, never inside the solid: the landing spot, the drawn ring and
  // the heard point are the same snapped point, with full earshot.
  const land = snapToWalkable(fromX + dx * scale, fromY + dy * scale);
  bolts.flying.push({
    x: fromX, y: fromY,
    tx: land.x, ty: land.y,
    t: 0, dur: 0.42,
  });
  return true;
}

// Advance flying bolts; on landing, ring the noise and return landings.
export function updateBolts(bolts, dt, guards) {
  const landings = [];
  for (const b of bolts.flying) {
    b.t += dt;
    if (b.t >= b.dur) {
      b.done = true;
      bolts.landed.push({ x: b.tx, y: b.ty, age: 0 });
      landings.push({ x: b.tx, y: b.ty, heard: emitNoise(guards, b.tx, b.ty, 262, 'bolt') });
    }
  }
  bolts.flying = bolts.flying.filter((b) => !b.done);
  for (const l of bolts.landed) l.age += dt;
  bolts.landed = bolts.landed.filter((l) => l.age < 2.6);
  return landings;
}
