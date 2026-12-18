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

export function hasLineOfSight(x1, y1, x2, y2, blockers) {
  // Shrink each blocker a touch so hugging cover still hides you.
  for (const r of blockers) {
    const s = { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 };
    if (segmentHitsRect(x1, y1, x2, y2, s)) return false;
  }
  return true;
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

// Ray-cast fan for drawing the cone, clipped by blockers.
export function conePolygon(eye, facing, blockers) {
  const points = [{ x: eye.x, y: eye.y }];
  const rays = 28;
  for (let i = 0; i <= rays; i++) {
    const a = facing - TUNING.coneHalf + (2 * TUNING.coneHalf * i) / rays;
    let reach = TUNING.coneRange;
    for (let d = 24; d <= TUNING.coneRange; d += 12) {
      const x = eye.x + Math.cos(a) * d, y = eye.y + Math.sin(a) * d;
      if (blockers.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h)) {
        reach = d - 6; break;
      }
    }
    points.push({ x: eye.x + Math.cos(a) * reach, y: eye.y + Math.sin(a) * reach });
  }
  return points;
}
