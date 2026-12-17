// world.js — the tide-gate station: geometry, floors, lamps, patrols.
// One screen, two routes: the steel catwalk north (dry, loud, shadowed)
// and the floodable channel south (silent under the pump, lit by it).
// Coordinates are logical pixels on the 1280x800 canvas; the playfield
// sits between the HUD strip (y<52) and the hint strip (y>772).

export const VIEW = { w: 1280, h: 800, top: 52, bottom: 772, left: 16, right: 1264 };

// Solid rectangles. The same list blocks movement, guard line of sight,
// vision-cone polygons and lamp light, so shadow is physical.
export const BLOCKERS = [
  // tunnel east wall, doors to catwalk (y132-212) and pump yard (y556-636)
  { x: 296, y: 52, w: 18, h: 80, kind: 'wall' },
  { x: 296, y: 212, w: 18, h: 344, kind: 'wall' },
  { x: 296, y: 636, w: 18, h: 136, kind: 'wall' },
  // catwalk south wall, ladders down to the hall
  { x: 314, y: 286, w: 186, h: 18, kind: 'wall' },
  { x: 580, y: 286, w: 240, h: 18, kind: 'wall' },
  { x: 900, y: 286, w: 36, h: 18, kind: 'wall' },
  // broadcast room west wall, door from the catwalk
  { x: 936, y: 52, w: 18, h: 116, kind: 'wall' },
  { x: 936, y: 248, w: 18, h: 176, kind: 'wall' },
  // broadcast room south wall, door down to the dock
  { x: 954, y: 424, w: 118, h: 18, kind: 'wall' },
  { x: 1152, y: 424, w: 112, h: 18, kind: 'wall' },
  // hall south wall above the low channel (open at both ends)
  { x: 446, y: 584, w: 564, h: 18, kind: 'wall' },
  // hall east wall, door to the dock
  { x: 1010, y: 304, w: 18, h: 138, kind: 'wall' },
  { x: 1010, y: 522, w: 18, h: 80, kind: 'wall' },
  // machinery and cover in the hall
  { x: 380, y: 340, w: 110, h: 60, kind: 'machine' },
  { x: 760, y: 470, w: 120, h: 56, kind: 'machine' },
  { x: 540, y: 400, w: 44, h: 44, kind: 'pillar' },
  { x: 700, y: 470, w: 44, h: 44, kind: 'pillar' },
  { x: 860, y: 380, w: 44, h: 44, kind: 'pillar' },
  // pillars standing in the low channel
  { x: 620, y: 656, w: 40, h: 76, kind: 'pillar' },
  { x: 830, y: 656, w: 40, h: 76, kind: 'pillar' },
  // the pump body itself: solid, casts shadow, drawn by drawPump
  { x: 350, y: 662, w: 60, h: 60, kind: 'pump' },
  // a duct slung under the hall wall over the channel's north strip:
  // hugging the wall east is not a free lane, you dip into the open
  { x: 700, y: 602, w: 70, h: 40, kind: 'machine' },
  // catwalk crates
  { x: 600, y: 64, w: 74, h: 36, kind: 'crate' },
  { x: 806, y: 56, w: 36, h: 48, kind: 'crate' },
  // broadcast desks
  { x: 1006, y: 300, w: 104, h: 42, kind: 'desk' },
  { x: 1160, y: 300, w: 84, h: 42, kind: 'desk' },
  // tunnel and dock clutter
  { x: 56, y: 420, w: 84, h: 42, kind: 'crate' },
  { x: 184, y: 296, w: 62, h: 38, kind: 'crate' },
  { x: 1056, y: 556, w: 72, h: 46, kind: 'crate' },
];

// Floor zones drive step noise and ambient light.
export const FLOORS = [
  { x: 16, y: 52, w: 280, h: 720, kind: 'tunnel', ambient: 0.10 },
  { x: 314, y: 52, w: 622, h: 234, kind: 'steel', ambient: 0.16 },
  { x: 954, y: 52, w: 310, h: 372, kind: 'broadcast', ambient: 0.22 },
  { x: 314, y: 304, w: 696, h: 280, kind: 'hall', ambient: 0.14 },
  { x: 1028, y: 304, w: 236, h: 468, kind: 'dock', ambient: 0.13 },
  { x: 314, y: 602, w: 714, h: 170, kind: 'channel', ambient: 0.08 },
];

// Lamps. `circuit: 'pump'` lamps only burn while the pump runs — the same
// switch that drains the channel and masks footsteps lights the low route.
export const LAMPS = [
  { x: 150, y: 176, r: 150, color: '#ffb648', circuit: 'always', strength: 0.55 },
  { x: 470, y: 118, r: 165, color: '#ffb648', circuit: 'always', strength: 0.85 },
  { x: 762, y: 118, r: 165, color: '#ffb648', circuit: 'always', strength: 0.85 },
  { x: 1110, y: 140, r: 190, color: '#ff7a5c', circuit: 'always', strength: 0.8 },
  { x: 560, y: 356, r: 175, color: '#ffb648', circuit: 'always', strength: 0.7 },
  { x: 880, y: 528, r: 165, color: '#ffb648', circuit: 'always', strength: 0.65 },
  { x: 1156, y: 640, r: 150, color: '#37e0d0', circuit: 'always', strength: 0.6 },
  { x: 380, y: 640, r: 170, color: '#ffc46b', circuit: 'pump', strength: 0.9 },
  { x: 560, y: 640, r: 185, color: '#ffc46b', circuit: 'pump', strength: 0.95 },
  { x: 745, y: 654, r: 185, color: '#ffc46b', circuit: 'pump', strength: 0.95 },
  { x: 920, y: 640, r: 185, color: '#ffc46b', circuit: 'pump', strength: 0.95 },
];

export const PUMP = { x: 380, y: 692, maskRadius: 210, useRadius: 78 };
export const FLOOD = { x: 470, y: 608, w: 520, h: 158 }; // impassable while deep
export const TAPE = { x: 1146, y: 176, takeRadius: 40 };
export const EXIT = { x: 1084, y: 676, w: 164, h: 88 };
export const PLAYER_START = { x: 110, y: 692 };

export const GUARD_ROUTES = [
  { // hall keeper: a rectangle around the machinery
    name: 'HALL',
    points: [
      { x: 520, y: 362 }, { x: 925, y: 362 },
      { x: 925, y: 545 }, { x: 520, y: 545 },
    ],
  },
  { // catwalk keeper: back and forth past the broadcast door
    name: 'CATWALK',
    points: [
      { x: 420, y: 204 }, { x: 872, y: 204 },
      { x: 872, y: 128 }, { x: 420, y: 128 },
    ],
  },
  { // channel keeper: wades the low route itself, east along the south
    // strip weaving north around the pillars, then back west the same
    // way (the return leg pathfinds around the pillars). The drained,
    // lamp-lit channel is watched end to end, not a free corridor; the
    // pillar shadows are the cover, and his turn at each end is the gap.
    name: 'CHANNEL',
    points: [
      { x: 470, y: 706 }, { x: 595, y: 706 },
      { x: 595, y: 632 }, { x: 675, y: 632 },
      { x: 745, y: 706 }, { x: 805, y: 706 },
      { x: 805, y: 632 }, { x: 895, y: 632 },
      { x: 960, y: 706 },
      // return leg weaves back west the same way — never along the
      // south frame edge, and the north lane is watched both ways
      { x: 895, y: 632 }, { x: 805, y: 632 },
      { x: 805, y: 706 }, { x: 745, y: 706 },
      { x: 675, y: 632 }, { x: 595, y: 632 },
      { x: 595, y: 706 }, { x: 470, y: 706 },
    ],
  },
];

export function floorAt(x, y) {
  for (const f of FLOORS) {
    if (x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h) return f;
  }
  return FLOORS[3];
}

export function insideRect(x, y, r, pad = 0) {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}
