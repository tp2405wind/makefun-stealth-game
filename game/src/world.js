// RETURN TO SENDER — world model: room geometry, the folding paper wall,
// machine patrols, line-of-sight and vision-cone clipping. Pure simulation
// helpers with no DOM or canvas access, so the same code that decides
// detection also clips the cone the player sees: a wall that hides you
// visibly hides you mechanically, by construction.

const ROOM = { x: 36, y: 28, w: 1208, h: 664 }; // playable floor
const DIVIDER_Y = 360;
const GAP_SHORT = { x1: 360, x2: 460 }; // left gap in the divider
const GAP_LONG = { x1: 820, x2: 920 }; // right gap in the divider
const HINGE = { x: 640, y: DIVIDER_Y };
// The folding wall is one paper panel on a hinge at the divider's centre.
// Folded LEFT it leans over the short gap and screens it from Sorter-1;
// folded RIGHT it leans over the long-way gap and screens it from Sorter-2.
// It can never screen both: that single choice is the game.
const PANEL_TIP = {
  left: { x: 332, y: 232 },
  right: { x: 948, y: 488 },
};
const FOLD_PADS = [
  { x: 640, y: 452, side: 'below' },
  { x: 640, y: 268, side: 'above' },
];
const CONE_RANGE = 340;
const CONE_HALF = 0.62; // radians, ~36 degrees

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

// One room, three shifts. Later shifts mirror the room and quicken the
// machines; the fold decision stays the same shape so skill transfers.
function makeShift(n) {
  const mirror = n === 2;
  const mx = (x) => (mirror ? 1280 - x : x);
  const rect = (x, y, w, h) => ({ x: mirror ? 1280 - x - w : x, y, w, h });
  const speed = [1, 1.22, 1.45][n - 1];
  return {
    n, mirror, speed,
    start: { x: mx(122), y: 604 },
    exit: { x: mx(1152), y: 238 },
    // Every shift starts with the wall over the short gap: the long
    // way is never free, it is the fold you choose to make.
    panelStart: 'left',
    // Parcel stacks: solid cover that blocks sight and movement.
    cover: [
      rect(176, 176, 118, 56), rect(742, 196, 126, 56), rect(982, 392, 118, 56),
      rect(196, 468, 118, 56), rect(486, 548, 126, 56), rect(700, 462, 96, 56),
      rect(150, 292, 84, 44), rect(1064, 96, 110, 52),
      // One tall parcel shelf on the top wall: the run east along the
      // top must dip south of it, through Sorter-1's sweep, instead of
      // cruising the strip behind the machine.
      rect(520, 40, 240, 60),
    ],
    machines: [
      // Sorter-1 owns the whole top traverse east of the short gap, so
      // crossing screened is only half the short route: the run east to
      // OUT is timed against its sweep, or paid for in suspicion.
      { id: 'SORTER-1', lane: 'top', y: 148, x1: mx(290), x2: mx(960),
        phase: 0.0, sweep: 5.2 / speed, travel: 11 / speed },
      { id: 'SORTER-2', lane: 'bottom', y: 578, x1: mx(700), x2: mx(1090),
        phase: 0.37, sweep: 5.8 / speed, travel: 9.5 / speed },
    ],
  };
}

// Solid segments that block sight: room walls, divider pieces between the
// gaps, cover rectangles (as 4 edges) and the folding panel itself.
function sightSegments(shift, panelSeg) {
  const segs = [];
  const { x, y, w, h } = ROOM;
  segs.push([x, y, x + w, y], [x + w, y, x + w, y + h],
            [x + w, y + h, x, y + h], [x, y + h, x, y]);
  const gaps = [GAP_SHORT, GAP_LONG]
    .map((g) => shift.mirror
      ? { x1: 1280 - g.x2, x2: 1280 - g.x1 } : g)
    .sort((a, b) => a.x1 - b.x1);
  let cursor = x;
  for (const g of gaps) {
    if (g.x1 > cursor) segs.push([cursor, DIVIDER_Y, g.x1, DIVIDER_Y]);
    cursor = Math.max(cursor, g.x2);
  }
  if (cursor < x + w) segs.push([cursor, DIVIDER_Y, x + w, DIVIDER_Y]);
  for (const c of shift.cover) {
    segs.push([c.x, c.y, c.x + c.w, c.y], [c.x + c.w, c.y, c.x + c.w, c.y + c.h],
              [c.x + c.w, c.y + c.h, c.x, c.y + c.h], [c.x, c.y + c.h, c.x, c.y]);
  }
  if (panelSeg) segs.push([panelSeg.x1, panelSeg.y1, panelSeg.x2, panelSeg.y2]);
  return segs;
}

function panelSegment(posture, foldT, mirror = false) {
  // foldT 0..1 animates the panel swinging through vertical; the segment
  // returned is the panel's true position this frame, for sight and body.
  // On the mirrored shift the tips mirror with the room, so 'left' still
  // means "screens the short gap", wherever that gap now sits.
  const tip = (p) => mirror ? { x: 1280 - p.x, y: p.y } : p;
  const from = tip(PANEL_TIP[posture === 'left' ? 'right' : 'left']);
  const to = tip(PANEL_TIP[posture]);
  const a0 = Math.atan2(from.y - HINGE.y, from.x - HINGE.x);
  const a1 = Math.atan2(to.y - HINGE.y, to.x - HINGE.x);
  const len = Math.hypot(to.x - HINGE.x, to.y - HINGE.y);
  const a = a0 + angleDiff(a1, a0) * foldT;
  return { x1: HINGE.x, y1: HINGE.y,
           x2: HINGE.x + Math.cos(a) * len, y2: HINGE.y + Math.sin(a) * len };
}

function rayHit(ox, oy, dx, dy, seg) {
  const [x1, y1, x2, y2] = seg;
  const ex = x2 - x1, ey = y2 - y1;
  const den = dx * ey - dy * ex;
  if (Math.abs(den) < 1e-9) return Infinity;
  const t = ((x1 - ox) * ey - (y1 - oy) * ex) / den;
  const u = ((x1 - ox) * dy - (y1 - oy) * dx) / den;
  return t > 0.001 && u >= 0 && u <= 1 ? t : Infinity;
}

// Is the straight line a->b blocked by any sight segment?
function lineBlocked(a, b, segs) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return false;
  for (const s of segs) {
    if (rayHit(a.x, a.y, dx / len, dy / len, s) < len - 2) return true;
  }
  return false;
}

// The visible cone polygon: cast rays across the cone arc, each stopped by
// the first sight segment. Detection uses lineBlocked on the same segments,
// so the drawn cone never crosses a wall that protects the player.
function conePolygon(machine, segs) {
  const pts = [{ x: machine.x, y: machine.y }];
  const steps = 120; // fine rays: no thin gap at a cover edge
  for (let i = 0; i <= steps; i++) {
    const a = machine.angle - CONE_HALF + (2 * CONE_HALF * i) / steps;
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = CONE_RANGE;
    for (const s of segs) best = Math.min(best, rayHit(machine.x, machine.y, dx, dy, s));
    pts.push({ x: machine.x + dx * best, y: machine.y + dy * best });
  }
  return pts;
}

// How strongly a machine sees the player: 0 unseen, up to 1 dead centre
// and close. Cone edges and distance both soften it, so brushing the edge
// raises suspicion slowly and breaking line-of-sight lets it drain.
function seenStrength(machine, player, segs) {
  const d = dist(machine, player);
  if (d > CONE_RANGE) return 0;
  const toPlayer = Math.atan2(player.y - machine.y, player.x - machine.x);
  const off = Math.abs(angleDiff(toPlayer, machine.angle));
  if (off > CONE_HALF) return 0;
  if (lineBlocked(machine, player, segs)) return 0;
  const centre = 1 - off / CONE_HALF; // 1 centre, 0 edge
  const near = 1 - d / CONE_RANGE;
  return clamp(0.25 + 0.75 * centre, 0, 1) * clamp(0.45 + 0.85 * near, 0, 1);
}

// Machine patrol: glide along its lane while its eye sweeps back and forth
// across the room. Both motions are simple triangle waves of the shift
// clock, so the rhythm is readable, shown in the HUD, and identical on
// every replay of a shift.
function machinePose(spec, t, mirror) {
  const tri = (p) => 1 - Math.abs(1 - 2 * (p - Math.floor(p)));
  const travelP = tri(t / spec.travel + spec.phase);
  const sweepP = tri(t / spec.sweep + spec.phase * 1.7);
  const x = spec.x1 + (spec.x2 - spec.x1) * travelP;
  const base = spec.lane === 'top' ? Math.PI / 2 : -Math.PI / 2;
  const swing = (sweepP - 0.5) * 2.2; // +-83 degrees: the cone
  // periodically rakes sideways, so the strip behind a machine is
  // only safe between sweeps, never a free corridor
  return { id: spec.id, lane: spec.lane, x, y: spec.y,
           angle: base + (mirror ? -swing : swing),
           sweepP, travelP };
}
