// sim.js — FLOATWORKS simulation, independent of rendering.
// State: the float and its seed, the shared water state, the sluice
// lock, three lamp-eyes (patrol sweeps, hearing, search), the
// detection meter, timer and stats.
// step() advances by dt with an input frame; render.js only reads.

import { TUNING } from './config.js';
import { BOUNDS, START, SWITCH, GARDEN, EYES, solidRects, sightBlockers, eyeFacing } from './world.js';
import { sightStrength, inConeIgnoringCover, hasLineOfSight, angleGap } from './sight.js';

export function createGame() {
  return {
    state: 'play',               // play | won | caught
    time: 0,
    player: { x: START.x, y: START.y, vx: 0, vy: 0, facing: 0, moving: false, creeping: false },
    // Per-eye brain: patrol facing, plus a search target set by
    // noise or an alerted sighting. Deterministic given inputs.
    eyeState: EYES.map((e) => ({
      facing: e.centre, mode: 'patrol', searchUntil: 0, tx: e.x, ty: e.y, heard: false,
    })),
    water: 'low',                // the one shared switch state
    waterLevel: 0,               // 0 low .. 1 high, animated for render
    sluiceShut: false,           // choice locked once through the gate
    meter: 0, seen: 0,
    // Near misses are sight-only: sightExposure/peakSightMeter rise
    // only by meter actually gained while seen. Hearing raises the
    // shared meter (and search) but never either sight peak, so a
    // heard-but-never-seen float cannot earn a near miss.
    sightExposure: 0, peakSightMeter: 0,
    banner: 'Carry the seed to the garden — stay out of the lamp-eyes',
    bannerUntil: 6,
    stats: { flips: 0, nearMisses: 0, route: 'undecided' },
    events: [],
  };
}

export function nearSwitch(game) {
  return Math.hypot(game.player.x - SWITCH.x, game.player.y - SWITCH.y) <= TUNING.switchReach;
}

function collide(game, nx, ny) {
  const r = TUNING.playerRadius;
  const solids = solidRects(game.water, game.sluiceShut);
  const hits = (x, y) => solids.some((s) =>
    x + r > s.x && x - r < s.x + s.w && y + r > s.y && y - r < s.y + s.h);
  // Axis-separated slide so the float glides along walls and baffles.
  let x = game.player.x, y = game.player.y;
  if (!hits(nx, y)) x = nx;
  if (!hits(x, ny)) y = ny;
  x = Math.max(BOUNDS.x + r, Math.min(BOUNDS.x + BOUNDS.w - r, x));
  y = Math.max(BOUNDS.y + r, Math.min(BOUNDS.y + BOUNDS.h - r, y));
  return { x, y };
}

function setBanner(game, text, seconds = 3.2) {
  game.banner = text;
  game.bannerUntil = game.time + seconds;
}

export function flipWater(game) {
  if (game.sluiceShut) {
    setBanner(game, 'The sluice is shut — the water choice is locked in');
    return false;
  }
  game.water = game.water === 'low' ? 'high' : 'low';
  game.stats.flips += 1;
  game.events.push(game.water === 'high' ? 'splash-high' : 'splash-low');
  setBanner(game, game.water === 'high'
    ? 'Water HIGH — baffles rise here; reed screens drown, bridge joins over there'
    : 'Water LOW — open floor here; reed screens stand over the island detour');
  return true;
}

export function step(game, input, dt) {
  game.events = [];
  if (input.retry) {
    Object.assign(game, createGame());
    return game;
  }
  if (game.state !== 'play') return game;
  game.time += dt;

  if (input.flip || (input.click && nearSwitch(game)
      && Math.hypot(input.click.x - SWITCH.x, input.click.y - SWITCH.y) < 64)) {
    if (game.sluiceShut) flipWater(game); // locked message, wherever you stand
    else if (nearSwitch(game)) flipWater(game);
    else setBanner(game, 'The water wheel is back by the start dock');
  }

  const p = game.player;
  p.moving = input.move.moving;
  p.creeping = !!input.move.creep && p.moving;
  if (p.moving) p.facing = Math.atan2(input.move.y, input.move.x);
  const speed = TUNING.playerSpeed * (p.creeping ? TUNING.creepFactor : 1);
  const next = collide(game,
    p.x + input.move.x * speed * dt,
    p.y + input.move.y * speed * dt);
  p.vx = (next.x - p.x) / dt; p.vy = (next.y - p.y) / dt;
  p.x = next.x; p.y = next.y;

  // Crossing the sluice locks the water choice for the Overflow.
  if (!game.sluiceShut && p.x > 690) {
    game.sluiceShut = true;
    game.stats.route = game.water === 'high' ? 'high water / bridge' : 'low water / islands';
    setBanner(game, `Sluice shut — ${game.water.toUpperCase()} water carries into the Overflow Basin`);
    game.events.push('sluice');
  }

  // Animated water level chases the logical state.
  const target = game.water === 'high' ? 1 : 0;
  const rate = dt / TUNING.waterAnimSeconds;
  game.waterLevel += Math.max(-rate, Math.min(rate, target - game.waterLevel));

  // Lamp-eyes: patrol sweeps, but full-speed drift is audible and
  // an alerted eye searches the last noise/sighting instead of
  // sweeping on. Strongest sight drives the meter; hiding recovers.
  const blockers = sightBlockers(game.water, game.sluiceShut);
  game.seen = 0;
  game.heard = false;
  game.eyes = EYES.map((eye, i) => {
    const brain = game.eyeState[i];
    const dist = Math.hypot(p.x - eye.x, p.y - eye.y);
    const los = hasLineOfSight(eye.x, eye.y, p.x, p.y, blockers);
    brain.heard = p.moving && !p.creeping && dist <= TUNING.hearRadius;
    let strength = sightStrength(eye, brain.facing, p.x, p.y, blockers);
    if (dist <= TUNING.pointBlank && los) strength = Math.max(strength, 1);
    if (brain.heard || (strength > 0 && game.meter >= TUNING.alertAt)) {
      brain.tx = p.x; brain.ty = p.y;
      brain.searchUntil = game.time + TUNING.searchSeconds;
    }
    brain.mode = game.time < brain.searchUntil ? 'search' : 'patrol';
    const desired = brain.mode === 'search'
      ? Math.atan2(brain.ty - eye.y, brain.tx - eye.x)
      : eyeFacing(eye, game.time);
    const turn = Math.max(-TUNING.eyeTurnRate * dt,
      Math.min(TUNING.eyeTurnRate * dt, angleGap(desired, brain.facing)));
    brain.facing += turn;
    strength = sightStrength(eye, brain.facing, p.x, p.y, blockers);
    if (dist <= TUNING.pointBlank && los) strength = Math.max(strength, 1);
    game.seen = Math.max(game.seen, strength);
    if (brain.heard) game.heard = true;
    return { name: eye.name, x: eye.x, y: eye.y, facing: brain.facing,
             strength, mode: brain.mode, heard: brain.heard };
  });
  if (game.seen > 0) {
    const rate = TUNING.detectRate * (p.creeping ? 0.55 : 1);
    const before = game.meter;
    game.meter = Math.min(1, game.meter + game.seen * rate * dt);
    // Only the sight-driven gain counts toward the near-miss peak:
    // a hearing pre-charge plus a one-frame glimpse stays a glimpse.
    game.sightExposure += game.meter - before;
    game.peakSightMeter = Math.max(game.peakSightMeter, game.sightExposure);
  } else if (game.heard) {
    // Noise alone never quite catches you, but it keeps the eye
    // hunting your position until you creep or break away. It does
    // not touch the sight peak: heard is not seen.
    game.meter = Math.min(0.6, game.meter + TUNING.hearRate * dt);
  } else {
    if (game.peakSightMeter >= TUNING.nearMissAt && game.meter > 0.05) {
      game.stats.nearMisses += 1;
      game.peakSightMeter = 0;
      game.sightExposure = 0;
      // Name the real cause: slipped out of a point-blank ring,
      // still inside a cone but hidden by cover, or the sweeping
      // eye simply moved on. Ring exit is not a sweep-past.
      const slippedRing = game.eyes.some((e) =>
        Math.hypot(p.x - e.x, p.y - e.y) <= TUNING.pointBlank + 48);
      const behindCover = game.eyes.some((e) =>
        inConeIgnoringCover(e, e.facing, p.x, p.y));
      setBanner(game, slippedRing
        ? 'Near miss — you slipped out of its ring'
        : behindCover
          ? 'Near miss — the eye lost you behind cover'
          : 'Near miss — the eye swept past you');
      game.events.push('near-miss');
    }
    game.meter = Math.max(0, game.meter - TUNING.recoverRate * dt);
    game.sightExposure = Math.max(0, game.sightExposure - TUNING.recoverRate * dt);
    if (game.meter === 0) { game.peakSightMeter = 0; game.sightExposure = 0; }
  }

  if (game.meter >= 1) {
    game.state = 'caught';
    game.events.push('caught');
  } else if (p.x > GARDEN.x + 20 && p.x < GARDEN.x + GARDEN.w - 8
      && p.y > GARDEN.y + 20 && p.y < GARDEN.y + GARDEN.h - 8) {
    game.state = 'won';
    game.events.push('delivered');
  }
  return game;
}

// Plain-data view for tests and the HUD; no renderer objects inside.
export function snapshot(game) {
  return {
    state: game.state, time: +game.time.toFixed(2),
    player: { x: Math.round(game.player.x), y: Math.round(game.player.y) },
    water: game.water, waterLevel: +game.waterLevel.toFixed(2),
    sluiceShut: game.sluiceShut, nearSwitch: nearSwitch(game),
    meter: +game.meter.toFixed(3), seen: +game.seen.toFixed(3),
    banner: game.time < game.bannerUntil ? game.banner : '',
    creeping: !!game.player.creeping, heard: !!game.heard,
    eyes: (game.eyes || []).map((e) => ({
      name: e.name, facing: +e.facing.toFixed(2), strength: +e.strength.toFixed(3),
      mode: e.mode, heard: e.heard,
    })),
    stats: { ...game.stats },
  };
}
