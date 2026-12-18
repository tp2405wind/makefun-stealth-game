// verify.mjs — headless proof for FLOATWORKS.
// Drives the real game in Chrome with real keyboard input (CDP):
// both water states win independently, spotted -> R retry, the
// switch changes collision and sight in BOTH basins, a straight
// run gets detected, plus unit/property checks on shipped modules.
// Run: node tools/verify.mjs   (exit 1 if any check fails)

import { launchBrowser, serveGame } from './cdp.mjs';
import { makeDriver } from './routes.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const server = await serveGame(join(here, '..', 'game'));
const browser = await launchBrowser();
const d = makeDriver(browser);
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}
function contrast(hexA, hexB) {
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [a, b] = [lum(hexA), lum(hexB)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

try {
  await browser.goto(server.url);
  let s = await d.snap();
  check('boots into play, low water, three lamp-eyes',
    s.state === 'play' && s.water === 'low' && s.eyes.length === 3,
    `state=${s.state} water=${s.water} eyes=${s.eyes.map((e) => e.name).join(',')}`);

  // ---- unit / property checks on the shipped modules -----------------
  const unit = await browser.evaluate(`(async () => {
    const world = await import('./src/world.js');
    const sight = await import('./src/sight.js');
    const inside = (rects, x, y) => rects.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
    const out = {};
    const highSolids = world.solidRects('high', false);
    const lowSolids = world.solidRects('low', false);
    out.baffleSolidHigh = inside(highSolids, 303, 330);
    out.baffleOpenLow = !inside(lowSolids, 303, 330);
    out.bridgeOpenHigh = !inside(highSolids, 870, 416);
    out.bridgeBlockedLow = inside(lowSolids, 870, 416);
    out.islandsOpenLow = !inside(lowSolids, 870, 624);
    out.islandsBlockedHigh = inside(highSolids, 870, 624);
    // Sight: same spot east of baffle 2, eye west of it — high hides, low sees.
    const eye = { x: 386, y: 500 };
    out.seenBehindBaffleHigh = sight.sightStrength(eye, 0, 560, 500, world.sightBlockers('high', false));
    out.seenOpenFloorLow = sight.sightStrength(eye, 0, 560, 500, world.sightBlockers('low', false));
    // Drawn cone is clipped by a raised baffle.
    const cone = sight.conePolygon(eye, 0, world.sightBlockers('high', false));
    out.coneMaxX = Math.max(...cone.filter((p) => Math.abs(p.y - 500) < 20).map((p) => p.x));
    // Dot audit 18/12: drawn cone and detection share one boundary.
    // For every eye/water/phase, points just past a clipped cone vertex
    // along the same ray must not be seen through that blocker.
    out.coneBoundaryViolations = 0; out.coneBoundaryChecked = 0;
    for (const water of ['low', 'high']) {
      const blockers = world.sightBlockers(water, true);
      for (const e of world.EYES) for (const t of [0, 2.7, 5.3, 9.1]) {
        const facing = world.eyeFacing(e, t);
        const cone = sight.conePolygon(e, facing, blockers);
        for (const v of cone.slice(1)) {
          const dx = v.x - e.x, dy = v.y - e.y, r = Math.hypot(dx, dy);
          if (r > 230) continue; // unclipped ray, nothing to prove
          const px = e.x + dx / r * (r + 6), py = e.y + dy / r * (r + 6);
          out.coneBoundaryChecked++;
          if (sight.sightStrength(e, facing, px, py, blockers) > 0
              && sight.inConeIgnoringCover(e, facing, px, py)) {
            // Seen past the drawn edge only counts if the segment really
            // crosses the same shrunk blocker the cone clipped on.
            const crosses = blockers.some((b) => sight.segmentHitsRect(
              e.x, e.y, px, py, sight.sightRect(b)));
            if (crosses) out.coneBoundaryViolations++;
          }
        }
      }
    }
    // Dot audit: standing still while the eye sweeps past is a swept-past
    // near miss, not a behind-cover one.
    const sim = await import('./src/sim.js');
    const g = sim.createGame();
    g.player.x = 461; g.player.y = 432;
    let sweptBanner = '';
    for (let i = 0; i < 60 * 12 && g.state === 'play'; i++) {
      sim.step(g, { move: { x: 0, y: 0, moving: false } }, 1 / 60);
      if (g.banner.startsWith('Near miss')) { sweptBanner = g.banner; break; }
    }
    out.sweptBanner = sweptBanner;
    // Dot audit: seen-tick is gated on play state in the frame loop.
    out.tickGated = (await (await fetch('./src/main.js')).text())
      .includes("game.state === 'play' && game.seen > 0");
    // Determinism: patrol facing is a pure function of sim time.
    out.deterministic = world.eyeFacing(world.EYES[0], 7.3) === world.eyeFacing(world.EYES[0], 7.3);
    return out;
  })()`);
  check('switch changes collision in both basins (baffles/bridge/islands)',
    unit.baffleSolidHigh && unit.baffleOpenLow && unit.bridgeOpenHigh
      && unit.bridgeBlockedLow && unit.islandsOpenLow && unit.islandsBlockedHigh,
    JSON.stringify(unit));
  check('raised baffle blocks sight, sunk baffle does not; cone clipped',
    unit.seenBehindBaffleHigh === 0 && unit.seenOpenFloorLow > 0 && unit.coneMaxX < 500,
    `high=${unit.seenBehindBaffleHigh} low=${unit.seenOpenFloorLow} coneMaxX=${Math.round(unit.coneMaxX)}`);
  check('patrols deterministic in sim time', unit.deterministic);
  check('drawn cone boundary equals detection boundary (Dot audit)',
    unit.coneBoundaryChecked > 20 && unit.coneBoundaryViolations === 0,
    `checked=${unit.coneBoundaryChecked} violations=${unit.coneBoundaryViolations}`);
  check('swept-past near miss named correctly, seen-tick gated on play',
    unit.sweptBanner.includes('swept past') && unit.tickGated,
    `banner="${unit.sweptBanner}" tickGated=${unit.tickGated}`);

  check('contrast ink-on-cream >= 7, white-on-deep-water >= 4.5, ink-on-amber >= 4.5',
    contrast('#173a4d', '#f6ecd7') >= 7 && contrast('#fffdf6', '#0f5e75') >= 4.5
      && contrast('#173a4d', '#ffb020') >= 4.5,
    `${contrast('#173a4d', '#f6ecd7').toFixed(1)} / ${contrast('#fffdf6', '#0f5e75').toFixed(1)} / ${contrast('#173a4d', '#ffb020').toFixed(1)}`);

  // ---- straight run gets detected ------------------------------------
  await browser.key('KeyD', true); await browser.key('KeyW', true);
  let peak = 0;
  for (let i = 0; i < 70; i++) {
    await browser.sleep(140);
    s = await d.snap();
    peak = Math.max(peak, s.meter);
    if (s.state !== 'play' || peak > 0.3) break;
  }
  await browser.key('KeyD', false); await browser.key('KeyW', false);
  check('running straight at the eye gets detected', peak > 0.25 || s.state === 'caught',
    `peak meter=${peak.toFixed(2)} state=${s.state} at ${s.player.x},${s.player.y}`);

  // ---- spotted -> R retry ---------------------------------------------
  s = await d.reset();
  await d.go(470, 430, { timeoutMs: 20000 });
  s = await d.waitFor((v) => v.state === 'caught', 25000, 'spotted standing in the cone');
  check('standing in the cone fills the meter and loses', s.state === 'caught',
    `meter=${s.meter} at ${s.player.x},${s.player.y}`);
  s = await d.reset();
  check('R retries into a fresh run', s.state === 'play' && s.meter === 0 && s.water === 'low',
    `state=${s.state} player=${s.player.x},${s.player.y}`);

  // ---- HIGH route wins -------------------------------------------------
  s = await d.flipAtWheel();
  check('wheel flips to HIGH with preview position held', s.water === 'high' && s.nearSwitch,
    `water=${s.water} level=${s.waterLevel}`);
  s = await d.pumpHouseHigh();
  check('high: S-detour reaches the sluice, choice locks',
    s.sluiceShut && s.water === 'high' && s.state === 'play',
    `player=${s.player.x},${s.player.y} meter=${s.meter}`);
  s = await d.overflowHigh();
  check('high: exposed bridge crossed', s.player.x > 940 && s.state === 'play',
    `player=${s.player.x},${s.player.y} meter=${s.meter}`);
  s = await d.toGarden();
  check('HIGH route wins independently', s.state === 'won' && s.stats.route.includes('high'),
    `route=${s.stats.route} time=${s.time}s nearMisses=${s.stats.nearMisses}`);

  // ---- LOW route wins --------------------------------------------------
  s = await d.reset();
  s = await d.pumpHouseLow();
  check('low: open floor dash reaches the sluice, choice locks',
    s.sluiceShut && s.water === 'low' && s.state === 'play',
    `player=${s.player.x},${s.player.y} meter=${s.meter}`);
  s = await d.overflowLow();
  check('low: island detour crossed', s.player.x > 1040 && s.state === 'play',
    `player=${s.player.x},${s.player.y} meter=${s.meter}`);
  s = await d.toGarden();
  check('LOW route wins independently', s.state === 'won' && s.stats.route.includes('low'),
    `route=${s.stats.route} time=${s.time}s nearMisses=${s.stats.nearMisses}`);

  // ---- thumbnail viewport still boots and plays ------------------------
  await browser.viewport(384, 240);
  await browser.goto(server.url);
  await browser.sleep(400);
  s = await d.snap();
  check('boots at thumbnail viewport 384x240', s.state === 'play');
  await browser.viewport(1280, 800);

  check('no console errors, no network requests', browser.issues.length === 0,
    browser.issues.join('; '));
} catch (err) {
  check('verify run completed', false, err.message);
} finally {
  await browser.close();
  server.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
