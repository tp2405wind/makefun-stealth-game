// input.js — explicit action map: keys and clicks become game actions
// in one place. Actions: up/down/left/right (held), flip (the water
// switch), retry. WASD and arrows both steer; Space or a click near
// the wheel flips the water; R retries.

export const ACTION_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  flip: ['Space', 'KeyE'], retry: ['KeyR'],
  creep: ['ShiftLeft', 'ShiftRight'],
};

export function createInput(canvas, toWorld) {
  const held = new Set();
  const pressed = new Set();
  let click = null;

  const actionFor = (code) => {
    for (const [action, codes] of Object.entries(ACTION_KEYS)) {
      if (codes.includes(code)) return action;
    }
    return null;
  };

  window.addEventListener('keydown', (e) => {
    const action = actionFor(e.code);
    if (!action) return;
    e.preventDefault();
    if (!held.has(action)) pressed.add(action);
    held.add(action);
  });
  window.addEventListener('keyup', (e) => {
    const action = actionFor(e.code);
    if (action) held.delete(action);
  });
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (e) => { click = toWorld(e); });

  return {
    // Movement vector from held actions, normalised.
    moveVector() {
      const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      const y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, moving: x !== 0 || y !== 0,
               creep: held.has('creep') };
    },
    // One-shot actions since the last frame; clears the queue.
    takePressed() {
      const out = { flip: pressed.has('flip'), retry: pressed.has('retry'), click };
      pressed.clear(); click = null;
      return out;
    },
  };
}
