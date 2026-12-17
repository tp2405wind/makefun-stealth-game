// input.js — one action map for keyboard and mouse.
// move: WASD/arrows · sneak: Shift · use pump: E · throw bolt: click or F
// (toward the mouse) · retry: R · pause: P

export function makeInput(canvas) {
  const keys = new Set();
  const input = {
    mouse: { x: 640, y: 400 },
    pressed: new Set(),   // actions that fired this frame, drained by main
    axis() {
      let x = 0, y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, active: x !== 0 || y !== 0 };
    },
    sneaking() { return keys.has('ShiftLeft') || keys.has('ShiftRight'); },
    drain() { const p = [...input.pressed]; input.pressed.clear(); return p; },
  };

  const ACTION = { KeyE: 'use', KeyF: 'throw', KeyR: 'retry', KeyP: 'pause', Space: 'use' };
  addEventListener('keydown', (e) => {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (!e.repeat && ACTION[e.code]) input.pressed.add(ACTION[e.code]);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  function toLogical(e) {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }
  canvas.addEventListener('mousemove', toLogical);
  canvas.addEventListener('mousedown', (e) => { toLogical(e); input.pressed.add('throw'); });
  return input;
}

// Fit the 1280x800 canvas into the viewport without cropping.
export function fitCanvas(canvas) {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(800 * scale)}px`;
}
