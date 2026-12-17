// light.js — occlusion and physical light.
// One blocker list clips guard sight, vision cones and lamp pools alike,
// so a pillar's shadow is exactly the place a guard cannot see into.

import { BLOCKERS, LAMPS, floorAt } from './world.js';

// Does segment a->b cross rectangle r (shrunk a hair so grazing an edge
// still counts as seeing past it)?
export function segmentHitsRect(ax, ay, bx, by, r) {
  const pad = 0.5;
  const minX = r.x + pad, maxX = r.x + r.w - pad;
  const minY = r.y + pad, maxY = r.y + r.h - pad;
  const dx = bx - ax, dy = by - ay;
  let t0 = 0, t1 = 1;
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-9) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  return clip(-dx, ax - minX) && clip(dx, maxX - ax)
      && clip(-dy, ay - minY) && clip(dy, maxY - ay) && t0 < t1;
}

export function lineOfSight(ax, ay, bx, by) {
  for (const r of BLOCKERS) {
    if (segmentHitsRect(ax, ay, bx, by, r)) return false;
  }
  return true;
}

// Distance from (x,y) along angle until the first blocker, capped.
export function raycast(x, y, angle, maxDist) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let best = maxDist;
  for (const r of BLOCKERS) {
    // slab test for this ray against the rect
    let tmin = 0, tmax = best;
    if (Math.abs(dx) < 1e-9) { if (x < r.x || x > r.x + r.w) continue; }
    else {
      let t1 = (r.x - x) / dx, t2 = (r.x + r.w - x) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dy) < 1e-9) { if (y < r.y || y > r.y + r.h) continue; }
    else {
      let t1 = (r.y - y) / dy, t2 = (r.y + r.h - y) / dy;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin > 0.01 && tmin < best) best = tmin;
  }
  return best;
}

// Vision-cone outline: a fan of rays clipped by blockers. What is drawn
// is what is seen — the polygon and the detection test share geometry.
export function conePolygon(x, y, facing, halfAngle, range, steps = 42) {
  const pts = [{ x, y }];
  for (let i = 0; i <= steps; i++) {
    const a = facing - halfAngle + (2 * halfAngle * i) / steps;
    const d = raycast(x, y, a, range);
    pts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  }
  return pts;
}

// Light pool outline for one lamp, clipped the same way.
export function lampPolygon(lamp, steps = 56) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    const d = raycast(lamp.x, lamp.y, a, lamp.r);
    pts.push({ x: lamp.x + Math.cos(a) * d, y: lamp.y + Math.sin(a) * d });
  }
  return pts;
}

// How lit a point is, 0..1: floor ambient plus every burning lamp whose
// light actually reaches it (blockers cast real shadow).
export function lightLevelAt(x, y, pumpOn) {
  let level = floorAt(x, y).ambient;
  for (const lamp of LAMPS) {
    if (lamp.circuit === 'pump' && !pumpOn) continue;
    const dx = x - lamp.x, dy = y - lamp.y;
    const dist = Math.hypot(dx, dy);
    if (dist > lamp.r) continue;
    if (!lineOfSight(lamp.x, lamp.y, x, y)) continue;
    const fall = 1 - dist / lamp.r;
    level += lamp.strength * Math.pow(fall, 1.3) * 1.65;
  }
  return Math.min(1, level);
}

export function angleGap(a, b) {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
