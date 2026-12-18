// config.js — design tokens and tuning for FLOATWORKS.
// One source of truth for colour roles, type sizes and game tuning;
// render.js and the HUD read tokens from here, never raw hex inline.

export const TOKENS = {
  cream: '#f6ecd7', creamDeep: '#ecd9ae', ink: '#173a4d', inkSoft: '#3d6076',
  water: '#1b8a9e', waterDeep: '#0f5e75', waterPale: '#bfe6ea',
  coral: '#ff6b4a', coralDeep: '#d64a2c', amber: '#ffb020', amberDeep: '#c47b06',
  leaf: '#3d9b4f', leafDeep: '#2a7038', danger: '#d63a2f', white: '#fffdf6',
  coneCalm: 'rgba(255,176,32,0.38)', coneSeen: 'rgba(255,84,54,0.50)',
  coneSearch: 'rgba(255,122,26,0.46)',
  shadow: 'rgba(23,58,77,0.22)',
};

export const VIEW = { width: 1280, height: 800, hudH: 76, barH: 44 };

export const TUNING = {
  playerSpeed: 218,          // px per second, a brisk toy float
  playerRadius: 17,
  switchReach: 92,           // how close to the wheel to flip the water
  coneHalf: 0.44,            // vision cone half-angle, radians
  coneRange: 348,
  detectRate: 1.0,           // meter per second at full sight strength
  hearRadius: 128,           // full-speed drift is audible this close
  hearRate: 0.14,            // meter per second from noise alone (capped)
  alertAt: 0.45,             // meter where an eye starts searching for you
  searchSeconds: 2.4,        // how long an eye hunts the last noise/sighting
  eyeTurnRate: 2.3,          // radians per second an eye can swing
  pointBlank: 72,            // this close, an eye notices you at any angle
  creepFactor: 0.52,         // SHIFT: slower, silent, half detection
  recoverRate: 0.55,         // meter decay per second while unseen
  nearMissAt: 0.32,          // peak meter that counts as a near miss
  waterAnimSeconds: 0.85,    // visual rise/fall of the water
};
