// world.js — the FLOATWORKS level: two basins, one water switch.
// Pump House (west) and Overflow Basin (east) share a single water
// state. HIGH water floats baffle walls up in the Pump House (cover,
// but a long S-detour) and joins the pontoon bridge in the Overflow
// (a short crossing, fully exposed). LOW water sinks the baffles
// (a fast open basin floor, nowhere to hide) and splits the bridge,
// opening a covered island detour along the bottom. Neither state
// is simply better: each is safer in one basin and harder in the
// other, and the sluice gate locks the choice in once you cross.

export const BOUNDS = { x: 24, y: 92, w: 1232, h: 648 };

export const START = { x: 96, y: 656 };
export const SWITCH = { x: 182, y: 548 };
export const GARDEN = { x: 1136, y: 116, w: 108, h: 118 };
export const SLUICE = { x: 624, y: 372, w: 32, h: 80 }; // the one-way gate gap

// Fixed cover: crates and tanks that block movement and sight alike.
export const CRATES = [
  { x: 238, y: 262, w: 64, h: 64 },   // pump house, north-west
  { x: 356, y: 604, w: 64, h: 52 },   // pump house, between the baffles
  { x: 536, y: 248, w: 52, h: 80 },   // pump house, before the sluice
  { x: 762, y: 250, w: 52, h: 60 },   // overflow west bank
  { x: 700, y: 560, w: 64, h: 56 },   // overflow west bank, low route
  { x: 972, y: 252, w: 64, h: 64 },   // overflow east bank
  { x: 1152, y: 356, w: 56, h: 92 },  // before the garden
];

// Floating baffles: raised walls only while the water is HIGH.
// Sunk flat (walkable, see-through) while it is LOW.
export const BAFFLES = [
  { x: 286, y: 164, w: 34, h: 330 },
  { x: 452, y: 344, w: 34, h: 396 },  // seals to the floor: no bottom shortcut
];

// The deep channel in the Overflow Basin and its two crossings.
export const CHANNEL = { x: 820, y: 92, w: 100, h: 648 };
export const BRIDGE = { x: 820, y: 384, w: 100, h: 64 };   // joined when HIGH
export const ISLANDS = { x: 820, y: 592, w: 100, h: 64 };  // open when LOW

// Reeds: sight cover you can drift through, along the island detour.
export const REEDS = [
  { x: 846, y: 584, w: 48, h: 80 },
  { x: 968, y: 596, w: 52, h: 72 },
  { x: 1058, y: 540, w: 54, h: 76 },  // reed bed, clear above the garden lamp
];

// Reed screens in the Overflow: rooted walls of reeds that stand
// above LOW water (solid, sight-blocking) and drown flat at HIGH,
// so flipping the wheel redraws the bridge/garden eyes' sight
// lines across the whole east basin.
export const REED_SCREENS = [
  { x: 700, y: 176, w: 56, h: 204 },   // west bank, north of the sluice lane
  { x: 1004, y: 420, w: 64, h: 180 },  // east bank, over the island detour
  { x: 1096, y: 300, w: 40, h: 168 },  // garden approach, east wall
];

// Lamp-eyes on posts: learnable sweeps, no combat, only watching.
// facing(t) = centre + sin(t * speed + phase) * sweep.
export const EYES = [
  { name: 'pump-eye', x: 548, y: 164, centre: 1.95, sweep: 0.75, speed: 0.42, phase: 0 },
  { name: 'bridge-eye', x: 870, y: 192, centre: Math.PI / 2, sweep: 0.78, speed: 0.5, phase: 2.1 },
  { name: 'garden-eye', x: 1112, y: 656, centre: -2.25, sweep: 0.6, speed: 0.46, phase: 4.0 },
];

// Solid rectangles for a water state ('high' | 'low') and sluice flag.
export function solidRects(water, sluiceShut) {
  const rects = [...CRATES, ...EYE_POSTS];
  // Divider wall between the basins, with the sluice gap.
  rects.push({ x: 624, y: 92, w: 32, h: 280 });
  rects.push({ x: 624, y: 452, w: 32, h: 288 });
  if (sluiceShut) rects.push({ ...SLUICE });
  if (water === 'high') {
    rects.push(...BAFFLES);
    // Channel blocked except the joined bridge.
    rects.push({ x: CHANNEL.x, y: 92, w: CHANNEL.w, h: BRIDGE.y - 92 });
    rects.push({ x: CHANNEL.x, y: BRIDGE.y + BRIDGE.h, w: CHANNEL.w, h: 740 - (BRIDGE.y + BRIDGE.h) });
  } else {
    rects.push(...REED_SCREENS);
    // Channel blocked except the island detour along the bottom.
    rects.push({ x: CHANNEL.x, y: 92, w: CHANNEL.w, h: ISLANDS.y - 92 });
    rects.push({ x: CHANNEL.x, y: ISLANDS.y + ISLANDS.h, w: CHANNEL.w, h: 740 - (ISLANDS.y + ISLANDS.h) });
  }
  return rects;
}

// Rectangles that block a lamp-eye's sight in a water state.
// Deep water stops the float, not the light: the channel is solid
// for movement but never blocks sight, so the bridge eye's cone
// rakes the whole crossing.
export function sightBlockers(water, sluiceShut) {
  const rects = [...CRATES, ...REEDS];
  rects.push({ x: 624, y: 92, w: 32, h: 280 });
  rects.push({ x: 624, y: 452, w: 32, h: 288 });
  if (sluiceShut) rects.push({ ...SLUICE });
  if (water === 'high') rects.push(...BAFFLES);
  else rects.push(...REED_SCREENS);
  return rects;
}

// Lamp posts are physical: the float cannot drift through an eye.
export const EYE_POSTS = EYES.map((e) => ({ x: e.x - 16, y: e.y - 16, w: 32, h: 42 }));

export function eyeFacing(eye, t) {
  return eye.centre + Math.sin(t * eye.speed + eye.phase) * eye.sweep;
}
