// main.js — FLOATWORKS boot and frame loop.
// Wires input actions to the simulation, simulation events to audio,
// and draws each frame. Exposes a read-only snapshot for playtests.

import { VIEW } from './config.js';
import { createGame, step, snapshot } from './sim.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { draw } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const toWorld = (e) => {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * VIEW.width / rect.width,
    y: (e.clientY - rect.top) * VIEW.height / rect.height,
  };
};

const game = createGame();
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
  draw(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Read-only hook for headless playtests; not used by the game itself.
window.__floatworks = { snapshot: () => snapshot(game) };
