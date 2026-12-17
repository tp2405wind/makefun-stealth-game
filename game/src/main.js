// main.js — FLOATLINE game state and loop.
// Take the red rescue tape from the broadcast room and reach the boat.
// The pump is the whole decision: run it and the low channel drains while
// its roar masks your steps — but its lamps light that same route.
// Simulation lives here and in guard/noise/pump; render.js only draws.

import { VIEW, PUMP, TAPE, EXIT, PLAYER_START, GUARD_ROUTES, floorAt, insideRect } from './world.js';
import { lightLevelAt } from './light.js';
import { makeGuard, sightStrength, updateGuard, collides } from './guard.js';
import { stepRadius, emitNoise, makeBolts, throwBolt, updateBolts } from './noise.js';
import { makePump } from './pump.js';
import { makeInput, fitCanvas } from './input.js';
import { makeAudio } from './audio.js';
import { draw } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = makeInput(canvas);
const audio = makeAudio();
fitCanvas(canvas);
addEventListener('resize', () => fitCanvas(canvas));

function freshStats() {
  return { nearMisses: 0, spotted: 0, boltsThrown: 0, caught: 0,
           usedLow: false, usedHigh: false, time: 0 };
}

const game = {
  state: 'play',          // play | caught | escaped
  paused: false,
  time: 0,
  stateTimer: 0,
  player: null,
  guards: [],
  pump: makePump(),
  bolts: makeBolts(3),
  hasTape: false,
  playerLight: 0,
  stepRadiusNow: 0,
  banner: null,
  stats: freshStats(),
  wasSeen: false,
  stepClock: 0,
};

function reset(keepCaught = false) {
  const caught = keepCaught ? game.stats.caught : 0;
  game.state = 'play';
  game.paused = false;
  game.time = 0;
  game.player = { x: PLAYER_START.x, y: PLAYER_START.y, r: 15, facing: 0,
                  moving: false, sneaking: false, speed: 0 };
  game.guards = GUARD_ROUTES.map((route, i) => makeGuard(route, i * 2));
  game.pump = makePump();
  game.bolts = makeBolts(3);
  game.hasTape = false;
  game.banner = null;
  game.stats = freshStats();
  game.stats.caught = caught;
  game.wasSeen = false;
  audio.setPump(false);
}

function banner(text, x, y, color, secs = 2.2) {
  game.banner = { text, x, y, color, until: game.time + secs };
}

const BODY_MIN = 34; // player r15 + keeper r16 + a breath: bodies never overlap
function tryMove(p, dx, dy) {
  const nx = p.x + dx, ny = p.y + dy;
  const blocked = (x, y) => collides(x, y, p.r)
    || (game.pump.channelBlocked() && game.pump.inFlood(x, y))
    || game.guards.some((g) => Math.hypot(x - g.x, y - g.y) < BODY_MIN);
  if (!blocked(nx, p.y)) p.x = nx;
  if (!blocked(p.x, ny)) p.y = ny;
}

function update(dt) {
  const p = game.player;

  for (const action of input.drain()) {
    audio.unlock();
    if (action === 'retry') { reset(); return; }
    if (action === 'pause') game.paused = !game.paused;
    if (game.state !== 'play' || game.paused) continue;
    if (action === 'use') {
      if (Math.hypot(p.x - PUMP.x, p.y - PUMP.y) <= PUMP.useRadius) {
        const on = game.pump.toggle();
        audio.setPump(on);
        banner(on ? 'PUMP ON — DRAINING + LAMPS LIT' : 'PUMP OFF — FLOODING',
               PUMP.x + 60, PUMP.y - 84, on ? '#37e08b' : '#9fb8c0');
      } else {
        banner('PUMP SWITCH IS AT THE PUMP', p.x, p.y - 52, '#9fb8c0', 1.4);
      }
    }
    if (action === 'throw') {
      if (throwBolt(game.bolts, p.x, p.y, input.mouse.x, input.mouse.y)) {
        game.stats.boltsThrown += 1;
        p.facing = Math.atan2(input.mouse.y - p.y, input.mouse.x - p.x);
      } else banner('NO BOLTS LEFT', p.x, p.y - 52, '#ff8a2a', 1.4);
    }
  }
  if (game.paused) return;

  if (game.state === 'caught') {
    game.stateTimer -= dt;
    if (game.stateTimer <= 0) reset(true);
    return;
  }
  if (game.state === 'escaped') return; // clock frozen: HUD time == card time
  game.time += dt;

  // --- player movement
  const axis = input.axis();
  p.sneaking = input.sneaking();
  p.moving = axis.active;
  // wet grating in the drained channel is slippery: running there is
  // barely faster than the keeper, so overtaking him lit is not free
  p.speed = axis.active
    ? (p.sneaking ? 92 : floorAt(p.x, p.y).kind === 'channel' ? 134 : 182) : 0;
  if (axis.active) {
    p.facing = Math.atan2(axis.y, axis.x);
    tryMove(p, axis.x * p.speed * dt, axis.y * p.speed * dt);
    const kind = floorAt(p.x, p.y).kind;
    if (kind === 'channel') game.stats.usedLow = true;
    if (kind === 'steel') game.stats.usedHigh = true;
  }

  // --- pump, water, light at the player
  game.pump.update(dt);
  game.playerLight = lightLevelAt(p.x, p.y, game.pump.on);

  // --- footsteps: radius by floor, zero inside the pump's roar
  game.stepRadiusNow = stepRadius(p, game.pump);
  game.stepClock -= dt;
  if (p.moving && game.stepClock <= 0) {
    game.stepClock = p.sneaking ? 0.52 : 0.34;
    if (game.stepRadiusNow > 0) {
      emitNoise(game.guards, p.x, p.y, game.stepRadiusNow);
      audio.step(false, floorAt(p.x, p.y).kind === 'steel');
    }
  }

  // --- bolts
  for (const landing of updateBolts(game.bolts, dt, game.guards)) {
    audio.bolt();
    if (landing.heard.length) {
      banner('KEEPER HEARD IT', landing.x, landing.y - 48, '#ffd678', 1.6);
    }
  }

  // --- guards: sight, suspicion, near-miss bookkeeping
  let anySeen = false;
  for (const g of game.guards) {
    const sight = sightStrength(g, p.x, p.y, game.playerLight, p.speed);
    const before = g.suspicion;
    const result = updateGuard(g, dt, sight, p.x, p.y);
    if (g.sees) anySeen = true;
    // near miss: the keeper SAW you, suspicion peaked, then you broke
    // sight and it drained away. A bolt he only heard never counts.
    if (g.sawPlayer && g.visualPeak >= 0.42 && before > g.suspicion
        && g.suspicion < 0.35 && !g.sees) {
      game.stats.nearMisses += 1;
      banner(`NEAR MISS ${Math.round(g.visualPeak * 100)}%`, g.x, g.y - 62, '#ff8a2a', 2.4);
      g.peak = 0; g.visualPeak = 0; g.sawPlayer = false;
    }
    if (g.suspicion <= 0 && !g.sees) { // stale encounter never counts later
      g.peak = 0; g.visualPeak = 0; g.sawPlayer = false;
    }
    // body separation: a keeper walking into you shoves you clear (or is
    // pushed back himself against a wall) — sprites never stack.
    {
      const dx = p.x - g.x, dy = p.y - g.y;
      const d = Math.hypot(dx, dy);
      if (d < BODY_MIN) {
        const ux = d > 0.01 ? dx / d : 1, uy = d > 0.01 ? dy / d : 0;
        const nx = g.x + ux * BODY_MIN, ny = g.y + uy * BODY_MIN;
        if (!collides(nx, ny, p.r)
            && !(game.pump.channelBlocked() && game.pump.inFlood(nx, ny))) {
          p.x = nx; p.y = ny;
        } else {
          g.x = p.x - ux * BODY_MIN; g.y = p.y - uy * BODY_MIN;
        }
      }
    }
    // keeper footsteps are audible unless the pump roar drowns them:
    // sound tells you where a keeper is before his cone does
    g.stepClock -= dt;
    if (g.stepClock <= 0 && g.state !== 'search') {
      g.stepClock = g.state === 'investigate' ? 0.36 : 0.46;
      const dist = Math.hypot(g.x - p.x, g.y - p.y);
      if (dist < 300 && !game.pump.masks(p.x, p.y)) {
        audio.guardStep(1 - dist / 300);
      }
    }
    if (result === 'caught') {
      game.state = 'caught';
      game.stateTimer = 1.15;
      game.stats.caught += 1;
      audio.alarm();
      return;
    }
  }
  if (anySeen && !game.wasSeen) game.stats.spotted += 1;
  game.wasSeen = anySeen;

  // --- objective
  if (!game.hasTape && Math.hypot(p.x - TAPE.x, p.y - TAPE.y) <= TAPE.takeRadius) {
    game.hasTape = true;
    audio.tape();
    banner('TAPE TAKEN — TO THE BOAT', p.x, p.y - 56, '#ff8a80', 2.4);
  }
  if (insideRect(p.x, p.y, EXIT)) {
    if (game.hasTape) {
      game.state = 'escaped';
      game.stats.time = game.time;
      audio.escaped();
    } else if (!game.banner || game.time > game.banner.until) {
      banner('EXIT LOCKED — TAKE THE TAPE FIRST', p.x, p.y - 56, '#ff8a2a', 1.8);
    }
  }
}

reset();

// Fixed-step simulation (120 Hz) so patrols and detection are stable
// regardless of display refresh; rendering follows requestAnimationFrame.
let last = performance.now(), acc = 0, frames = 0, fpsClock = 0;
game.fps = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  const step = 1 / 120;
  while (acc >= step) { update(step); acc -= step; }
  draw(ctx, game);
  frames += 1; fpsClock += dt;
  if (fpsClock >= 0.5) { game.fps = Math.round(frames / fpsClock); frames = 0; fpsClock = 0; }
}
requestAnimationFrame(frame);

// Read-only snapshot for the headless playtest harness (tools/verify.mjs).
// It exposes state; it cannot move the player — tests use real input.
window.__floatline = {
  version: 'floatline-r3',
  snapshot() {
    const p = game.player;
    return {
      state: game.state, time: +game.time.toFixed(2), fps: game.fps,
      player: { x: Math.round(p.x), y: Math.round(p.y), moving: p.moving,
                sneaking: p.sneaking, light: +game.playerLight.toFixed(3) },
      pump: { on: game.pump.on, water: +game.pump.water.toFixed(3),
              masked: game.pump.masks(p.x, p.y) },
      stepRadius: Math.round(game.stepRadiusNow),
      hasTape: game.hasTape,
      objective: game.state === 'escaped' ? 'ESCAPED — TAPE RECOVERED'
        : game.state === 'caught' ? 'CAUGHT'
        : game.hasTape ? 'TAPE TAKEN → REACH THE BOAT'
        : 'TAKE THE RED TAPE → THEN THE BOAT',
      hud: game.hudLayout || null,
      boltsLeft: game.bolts.left,
      boltsLanded: game.bolts.landed.map((l) => ({ x: Math.round(l.x), y: Math.round(l.y) })),
      guards: game.guards.map((g) => ({
        name: g.name, x: Math.round(g.x), y: Math.round(g.y),
        facing: +g.facing.toFixed(3), state: g.state,
        suspicion: +g.suspicion.toFixed(3), peak: +g.peak.toFixed(3),
        visualPeak: +g.visualPeak.toFixed(3), sawPlayer: g.sawPlayer, sees: g.sees,
        lastSeen: g.lastSeen && { x: Math.round(g.lastSeen.x), y: Math.round(g.lastSeen.y) },
      })),
      stats: { ...game.stats },
      banner: game.banner && game.time < game.banner.until ? game.banner.text : null,
    };
  },
};
