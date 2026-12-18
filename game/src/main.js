// main.js — FLOATWORKS boot and frame loop.
// Wires input actions to the simulation, simulation events to audio,
// and draws each frame. Exposes a read-only snapshot for playtests.
// Small viewports get a following camera + screen-space HUD so text
// stays readable instead of shrinking the whole map.

import { VIEW } from './config.js';
import { createGame, step, snapshot } from './sim.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { draw, hudFonts } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const game = createGame();

// Full view at desktop sizes; below that, a zoomed camera centred
// on the float with HUD text in real screen pixels (384x240 incl.).
function computeView() {
  const w = window.innerWidth, h = window.innerHeight;
  const fit = Math.min(w / VIEW.width, h / VIEW.height);
  if (fit >= 0.62) {
    return { small: false, scale: fit, w: Math.floor(VIEW.width * fit),
             h: Math.floor(VIEW.height * fit), camX: 0, camY: 0,
             hudH: VIEW.hudH, barH: VIEW.barH, fontScale: 1 };
  }
  const fontScale = Math.max(1, Math.min(1.6, w / 640));
  const hudH = Math.round(42 * fontScale), barH = Math.round(32 * fontScale);
  const scale = Math.min(w / 700, (h - hudH - barH) / 310);
  const viewW = w / scale, viewH = (h - hudH - barH) / scale;
  const camX = Math.max(24, Math.min(1256 - viewW, game.player.x - viewW / 2));
  const camY = Math.max(92, Math.min(740 - viewH, game.player.y - viewH * 0.56));
  return { small: true, scale, w, h, camX, camY, hudH, barH, fontScale };
}

let view = computeView();
function fitCanvas() {
  view = computeView();
  canvas.width = view.w;
  canvas.height = view.h;
  canvas.style.width = `${view.w}px`;
  canvas.style.height = `${view.h}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const toWorld = (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * view.w / rect.width;
  const sy = (e.clientY - rect.top) * view.h / rect.height;
  if (view.small) {
    return { x: view.camX + sx / view.scale,
             y: view.camY + (sy - view.hudH) / view.scale };
  }
  return { x: sx / view.scale, y: sy / view.scale };
};

const input = createInput(canvas, toWorld);
const audio = createAudio();
window.addEventListener('pointerdown', audio.unlock);
window.addEventListener('keydown', audio.unlock);

let last = performance.now();
let seenTickAt = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const pressed = input.takePressed();
  step(game, { move: input.moveVector(), ...pressed }, dt);
  for (const event of game.events) {
    if (event === 'splash-high') audio.splash(true);
    else if (event === 'splash-low') audio.splash(false);
    else if (event === 'near-miss') audio.nearMiss();
    else if (event === 'caught') audio.caught();
    else if (event === 'delivered') audio.delivered();
  }
  if (game.state === 'play' && game.seen > 0 && now - seenTickAt > 260 - game.meter * 160) {
    seenTickAt = now;
    audio.seenTick(game.meter);
  }
  view = computeView();
  if (canvas.width !== view.w || canvas.height !== view.h) fitCanvas();
  draw(ctx, game, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Read-only hook for headless playtests; not used by the game itself.
window.__floatworks = {
  snapshot: () => snapshot(game),
  view: () => ({
    small: view.small, scale: +view.scale.toFixed(3),
    w: view.w, h: view.h, hudH: view.hudH, barH: view.barH,
    camX: Math.round(view.camX), camY: Math.round(view.camY),
    fonts: hudFonts(view),
    playerScreen: view.small
      ? { x: Math.round((game.player.x - view.camX) * view.scale),
          y: Math.round(view.hudH + (game.player.y - view.camY) * view.scale) }
      : { x: Math.round(game.player.x * view.scale),
          y: Math.round(game.player.y * view.scale) },
  }),
};
