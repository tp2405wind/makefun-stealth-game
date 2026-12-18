// routes.mjs — shared real-input routes for verify and capture.
// Every step is held keyboard input through CDP; waits read the
// public snapshot the way a player reads the sweeps on screen.

import { steerTo } from './cdp.mjs';

export function makeDriver(browser) {
  const snap = () => browser.evaluate('window.__floatworks.snapshot()');
  const go = (x, y, opts = {}) => steerTo(browser, x, y, { snap, ...opts });

  async function waitFor(cond, timeoutMs, what) {
    const deadline = Date.now() + timeoutMs;
    let s = await snap();
    while (!cond(s) && Date.now() < deadline) {
      await browser.sleep(110);
      s = await snap();
    }
    if (!cond(s)) throw new Error(`timeout: ${what} :: ${JSON.stringify(s)}`);
    return s;
  }
  const eye = (s, name) => s.eyes.find((e) => e.name === name);
  // Wait until an eye's sweep is falling through a threshold, so the
  // whole crossing window ahead is eye-turning-away time.
  async function waitEyeFalling(name, threshold, what) {
    const deadline = Date.now() + 30000;
    let prev = eye(await snap(), name).facing;
    while (Date.now() < deadline) {
      await browser.sleep(120);
      const s = await snap();
      const f = eye(s, name).facing;
      if (s.state === 'play' && f < threshold && f < prev) return s;
      prev = f;
    }
    throw new Error(`timeout: ${what}`);
  }
  // Wait until an eye's sweep points away from a crossing.
  const waitEye = (name, pred, what) =>
    waitFor((s) => s.state === 'play' && pred(eye(s, name).facing), 30000, what);

  async function reset() {
    await browser.tap('KeyR');
    await browser.sleep(300);
    return snap();
  }
  async function flipAtWheel() {
    await go(182, 606);
    await browser.tap('Space');
    await browser.sleep(1100);
    return snap();
  }
  // Pump House, HIGH: the S-detour behind the raised baffles.
  async function pumpHouseHigh() {
    await go(250, 696);
    // West gap between baffle 1 and the crate (baffle 2 now seals
    // to the floor, so the bottom edge is no longer a route).
    await go(338, 696);
    // Dash the S while the pump eye sweeps away east: an alerted
    // eye now searches, so waiting exposed on the top row is death.
    await waitEyeFalling('pump-eye', 1.6, 'pump eye sweeping away');
    await go(338, 300);
    await go(505, 295);
    await go(560, 395);
    await go(712, 412);
    return snap();
  }
  // Pump House, LOW: fast open floor, timed dash north to the sluice.
  async function pumpHouseLow() {
    await go(420, 690);
    await go(566, 690);
    await waitEye('pump-eye', (f) => f > 2.35, 'pump eye looking south-west');
    await go(566, 412);
    await go(712, 412);
    return snap();
  }
  // Overflow, HIGH: cross the exposed pontoon bridge on the sweep edge.
  async function overflowHigh() {
    await go(764, 416);
    await waitEye('bridge-eye', (f) => f < 1.02 || f > 2.12, 'bridge eye at sweep edge');
    await go(986, 416);
    return snap();
  }
  // Overflow, LOW: island detour through the reeds, past the garden eye.
  async function overflowLow() {
    await go(760, 624);
    await go(950, 624);
    await waitEye('garden-eye', (f) => f > -1.82, 'garden eye looking north');
    await go(1084, 604);            // into the reed bed: sight cover
    await waitFor((v) => v.meter === 0, 12000, 'meter drains in the reeds');
    await waitEye('garden-eye', (f) => f > -1.82, 'garden eye looking north again');
    await go(1082, 416);
    return snap();
  }
  async function toGarden() {
    await go(1082, 416);
    await go(1082, 186);
    await go(1196, 182, { tolerance: 8 });
    return waitFor((s) => s.state === 'won', 8000, 'seed delivered');
  }
  return { snap, go, waitFor, waitEye, waitEyeFalling, reset, flipAtWheel,
           pumpHouseHigh, pumpHouseLow, overflowHigh, overflowLow, toGarden };
}
