// pump.js — one circuit, three consequences.
// Pump ON: the channel drains (low route opens), the pump's roar masks
// footsteps inside its radius, and the service lamps over that route burn.
// Pump OFF: the channel floods shut, the station goes quiet and dark.

import { PUMP, FLOOD, insideRect } from './world.js';

export function makePump() {
  return {
    on: false,
    water: 1,          // 1 = channel deep, 0 = drained to the grating
    flicker: 0,        // lamp warm-up after switching on
    toggle() {
      this.on = !this.on;
      if (this.on) this.flicker = 0.45;
      return this.on;
    },
    update(dt) {
      const rate = this.on ? -1 / 4.2 : 1 / 5.5;
      this.water = Math.max(0, Math.min(1, this.water + rate * dt));
      if (this.flicker > 0) this.flicker -= dt;
    },
    // Deep enough to stop a person wading through?
    channelBlocked() { return this.water > 0.35; },
    inFlood(x, y) { return insideRect(x, y, FLOOD); },
    // Inside the roar: footsteps drown, whatever the floor.
    masks(x, y) {
      return this.on && Math.hypot(x - PUMP.x, y - PUMP.y) <= PUMP.maskRadius;
    },
    lampGlow() { // 0..1 brightness of the pump circuit, with warm-up flicker
      if (!this.on) return 0;
      if (this.flicker <= 0) return 1;
      return (Math.sin(this.flicker * 55) > -0.2) ? 0.85 : 0.25;
    },
  };
}
