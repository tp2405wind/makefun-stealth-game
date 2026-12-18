// sight.js — lamp-eye vision: cone tests, line of sight, cone shape.
// The drawn cone is clipped by the same blockers the detection test
// uses, so what the player sees is exactly what can see them.

import { TUNING } from './config.js';

export function angleGap(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Does segment (x1,y1)-(x2,y2) cross rectangle r? Slab test.
export function segmentHitsRect(x1, y1, x2, y2, r) {
  const dx = x2 - x1, dy = y2 - y1;
  let t0 = 0, t1 = 1;
  const slabs = [
    [-dx, x1 - r.x], [dx, r.x + r.w - x1],
    [-dy, y1 - r.y], [dy, r.y + r.h - y1],
  ];
  for (const [p, q] of slabs) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; }
    else {
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return t0 <= t1;
}

// One shared sight boundary: detection and the drawn cone both use
// the blockers' exact rectangles — no shrink, no margin — so the
// safe area in the picture is exactly the safe area in play.
export function sightRect(r) {
  return r;
}

export function hasLineOfSight(x1, y1, x2, y2, blockers) {
  for (const r of blockers) {
    if (segmentHitsRect(x1, y1, x2, y2, sightRect(r))) return false;
  }
  return true;
}

// Would the eye see this point if cover did not block the view?
// Used to tell a cover near-miss from the eye simply sweeping past.
export function inConeIgnoringCover(eye, facing, px, py) {
  const dx = px - eye.x, dy = py - eye.y;
  if (Math.hypot(dx, dy) > TUNING.coneRange) return false;
  return Math.abs(angleGap(Math.atan2(dy, dx), facing)) <= TUNING.coneHalf;
}

// Exact distance along a ray to a rectangle's near edge, or Infinity.
function rayRectDistance(ox, oy, dx, dy, r) {
  let t0 = 0, t1 = Infinity;
  const slabs = [[dx, r.x - ox, r.x + r.w - ox], [dy, r.y - oy, r.y + r.h - oy]];
  for (const [d, lo, hi] of slabs) {
    if (Math.abs(d) < 1e-9) { if (lo > 0 || hi < 0) return Infinity; }
    else {
      let a = lo / d, b = hi / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) return Infinity;
    }
  }
  return t0;
}

// 0 = unseen, 1 = stared at point-blank in the cone centre.
export function sightStrength(eye, facing, px, py, blockers) {
  const dx = px - eye.x, dy = py - eye.y;
  const dist = Math.hypot(dx, dy);
  if (dist > TUNING.coneRange) return 0;
  const gap = Math.abs(angleGap(Math.atan2(dy, dx), facing));
  if (gap > TUNING.coneHalf) return 0;
  if (!hasLineOfSight(eye.x, eye.y, px, py, blockers)) return 0;
  const byAngle = 1 - gap / TUNING.coneHalf;
  const byDist = 1 - dist / TUNING.coneRange;
  return Math.min(1, 0.25 + 0.75 * Math.max(byAngle, byDist));
}

// Ray-cast fan for drawing the cone, clipped by blockers. Dense
// base rays keep the range arc honest, and a ray pair hugging every
// blocker corner (corner angle +/- epsilon) makes the polygon edge
// follow the blocker's own edge, so no detected point falls outside
// the drawn cone and no drawn point is undetected (Alan/Dot audit).
export function conePolygon(eye, facing, blockers) {
  const lo = facing - TUNING.coneHalf, hi = facing + TUNING.coneHalf;
  const angles = [];
  const step = 0.002; // ~0.11 degrees: arc chord error < 0.001px
  for (let a = lo; a < hi; a += step) angles.push(a);
  angles.push(hi);
  for (const r of blockers) {
    const b = sightRect(r);
    for (const [cx, cy] of [[b.x, b.y], [b.x + b.w, b.y],
                            [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]]) {
      let a = Math.atan2(cy - eye.y, cx - eye.x);
      while (a < lo - Math.PI) a += Math.PI * 2;
      while (a > lo + Math.PI) a -= Math.PI * 2;
      if (a > lo && a < hi) angles.push(a - 1e-4, a, a + 1e-4);
    }
  }
  angles.sort((a, b) => a - b);
  const points = [{ x: eye.x, y: eye.y }];
  for (const a of angles) {
    let reach = TUNING.coneRange;
    for (const r of blockers) {
      const hit = rayRectDistance(eye.x, eye.y, Math.cos(a), Math.sin(a), sightRect(r));
      if (hit < reach) reach = hit;
    }
    points.push({ x: eye.x + Math.cos(a) * reach, y: eye.y + Math.sin(a) * reach });
  }
  return points;
}
