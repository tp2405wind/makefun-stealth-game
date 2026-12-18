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
    for (let i = 0; i < 60 * 12 && g.state === 'play'; i++) {
      sim.step(g, { move: { x: 0, y: 0, moving: false } }, 1 / 60);
    }
    out.standingInCone = g.state; // alerted eye hunts: caught, not swept past
    // Dot audit: seen-tick is gated on play state in the frame loop.
    out.tickGated = (await (await fetch('./src/main.js')).text())
      .includes("game.state === 'play' && game.seen > 0");
    // Alan/Dot round-2: the wheel redraws Overflow sight lines.
    // Same 4px grid Alan swept: bridge-eye + garden-eye, LOW vs HIGH.
    out.losTotal = 0; out.losChanged = 0; out.losPerEye = {};
    for (const e of world.EYES.slice(1)) {
      let changed = 0;
      for (let x = 656; x <= 1256; x += 4) for (let y = 92; y <= 740; y += 4) {
        out.losTotal++;
        if (sight.hasLineOfSight(e.x, e.y, x, y, world.sightBlockers('low', true))
            !== sight.hasLineOfSight(e.x, e.y, x, y, world.sightBlockers('high', true))) {
          changed++; out.losChanged++;
        }
      }
      out.losPerEye[e.name] = changed;
    }
    // Dot shortcut sealed: baffle 2 reaches the floor at HIGH.
    out.bottomSealedHigh = inside(highSolids, 469, 700);
    out.bottomOpenLow = !inside(lowSolids, 469, 700);
    // Reed screens: solid + sight-blocking at LOW, drowned at HIGH.
    out.screenSolidLow = inside(lowSolids, 728, 280);
    out.screenOpenHigh = !inside(highSolids, 728, 280);
    // Lamp posts are physical.
    out.eyePostSolid = world.EYES.every((e) => inside(highSolids, e.x, e.y + 16));
    // Hearing + creep + search, and Space after the sluice locks.
    const loud = sim.createGame(); loud.player.x = 460; loud.player.y = 164;
    sim.step(loud, { move: { x: 1, y: 0, moving: true, creep: false } }, 1 / 60);
    out.loudHeard = loud.heard && loud.eyes[0].mode === 'search';
    const quiet = sim.createGame(); quiet.player.x = 460; quiet.player.y = 164;
    sim.step(quiet, { move: { x: 1, y: 0, moving: true, creep: true } }, 1 / 60);
    out.creepSilent = !quiet.heard && quiet.eyes[0].mode === 'patrol';
    const locked = sim.createGame();
    locked.sluiceShut = true; locked.player.x = 800; locked.player.y = 416;
    sim.step(locked, { move: { x: 0, y: 0, moving: false }, flip: true }, 1 / 60);
    out.lockedSpaceBanner = locked.banner;
    // Near-miss naming, both causes (alerted eyes now hunt, so a
    // standing glimpse no longer ends as a swept-past near miss).
    const cover = sim.createGame();
    cover.water = 'high'; cover.player.x = 560; cover.player.y = 500;
    cover.meter = 0.4; cover.sightExposure = 0.4; cover.peakSightMeter = 0.4;
    for (let t = 0; t < 30; t += 0.1) {
      if (Math.abs(world.eyeFacing(world.EYES[0], t) - Math.atan2(336, 12)) < 0.05) {
        cover.time = t; break;
      }
    }
    sim.step(cover, { move: { x: 0, y: 0, moving: false } }, 1 / 60);
    out.coverBanner = cover.banner;
    const swept2 = sim.createGame();
    swept2.meter = 0.4; swept2.sightExposure = 0.4; swept2.peakSightMeter = 0.4;
    sim.step(swept2, { move: { x: 0, y: 0, moving: false } }, 1 / 60);
    out.sweptBanner2 = swept2.banner;
    // Dot/Astra audit 12:20 18/12: hearing-only behind the reeds is
    // not a near miss. Exact repro: LOW, centre (1090,607), 180
    // frames dt=1/60, x +/-1 flipping every 3 frames, then stop.
    const heardOnly = sim.createGame();
    heardOnly.water = 'low'; heardOnly.sluiceShut = true;
    heardOnly.player.x = 1090; heardOnly.player.y = 607;
    out.heardOnlyHeard = 0; out.heardOnlyMaxSeen = 0;
    for (let i = 0; i < 180; i++) {
      const dir = Math.floor(i / 3) % 2 === 0 ? 1 : -1;
      sim.step(heardOnly, { move: { x: dir, y: 0, moving: true, creep: false } }, 1 / 60);
      if (heardOnly.heard) out.heardOnlyHeard++;
      out.heardOnlyMaxSeen = Math.max(out.heardOnlyMaxSeen, heardOnly.seen);
    }
    out.heardOnlyMeter = +heardOnly.meter.toFixed(3);
    out.heardOnlySearch = heardOnly.eyes.some((e) => e.mode === 'search');
    sim.step(heardOnly, { move: { x: 0, y: 0, moving: false } }, 1 / 60);
    out.heardOnlyNearMisses = heardOnly.stats.nearMisses;
    out.heardOnlyBanner = heardOnly.banner;
    // Counterpart: really seen past the threshold, then line of
    // sight broken for 3s — exactly one near miss, not one per frame.
    const seenReal = sim.createGame();
    seenReal.player.x = 461; seenReal.player.y = 432;
    out.seenRealMaxSeen = 0;
    for (let i = 0; i < 60 * 20 && seenReal.meter < 0.35 && seenReal.state === 'play'; i++) {
      sim.step(seenReal, { move: { x: 0, y: 0, moving: false } }, 1 / 60);
      out.seenRealMaxSeen = Math.max(out.seenRealMaxSeen, seenReal.seen);
    }
    out.seenRealMeter = +seenReal.meter.toFixed(3);
    seenReal.player.x = 96; seenReal.player.y = 656; // break sight at the start dock
    for (let i = 0; i < 180; i++) {
      sim.step(seenReal, { move: { x: 0, y: 0, moving: false } }, 1 / 60);
    }
    out.seenRealNearMisses = seenReal.stats.nearMisses;
    out.seenRealBanner = seenReal.banner;
    // Alan/Dot boundary slip: sample a 4px grid BETWEEN rays — a
    // detected point must lie inside the drawn cone polygon and a
    // drawn point must be detected (2px boundary band excluded).
    const inPoly = (poly, x, y) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j];
        if ((a.y > y) !== (b.y > y)
            && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
      }
      return inside;
    };
    const edgeDist = (poly, x, y) => {
      let best = 1e9;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[j], b = poly[i];
        const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L));
        best = Math.min(best, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)));
      }
      return best;
    };
    out.gridSeenOutside = 0; out.gridDrawnUnseen = 0; out.gridChecked = 0;
    for (const water of ['low', 'high']) {
      const blockers = world.sightBlockers(water, true);
      for (const e of world.EYES) for (const t of [0, 3.1]) {
        const facing = world.eyeFacing(e, t);
        const cone = sight.conePolygon(e, facing, blockers);
        for (let x = e.x - 352; x <= e.x + 352; x += 4)
          for (let y = e.y - 352; y <= e.y + 352; y += 4) {
            if (Math.hypot(x - e.x, y - e.y) > 350) continue;
            if (edgeDist(cone, x, y) < 2) continue;
            out.gridChecked++;
            const seen = sight.sightStrength(e, facing, x, y, blockers) > 0;
            const drawn = inPoly(cone, x, y);
            if (seen && !drawn) out.gridSeenOutside++;
            if (drawn && !seen) out.gridDrawnUnseen++;
          }
      }
    }
    // No lamp head overlaps a reed bed or reed screen.
    out.lampClearOfReeds = world.EYES.every((e) =>
      [...world.REEDS, ...world.REED_SCREENS].every((r) => {
        const cx = Math.max(r.x, Math.min(e.x, r.x + r.w));
        const cy = Math.max(r.y, Math.min(e.y, r.y + r.h));
        return Math.hypot(e.x - cx, e.y - cy) > 26;
      }));
    // Dot review 1474519 X1/X2: banner must miss float + SPACE
    // prompt at Dot's coords; small views at the wheel get an
    // east-basin preview panel clear of float and prompt.
    const render = await import('./src/render.js');
    const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x
      && a.y < b.y + b.h && a.y + a.h > b.y;
    const big = sim.createGame();
    big.player.x = 550; big.player.y = 723; // Dot X1 at 1280
    const bigBanner = render.bannerRect(big,
      { small: false, scale: 1, w: 1280, h: 800, camX: 0, camY: 0 }, 420, 36);
    out.bigBannerClear = !overlap(bigBanner,
      { x: 550 - 34, y: 723 - 34, w: 68, h: 68 });
    out.bigBannerY = bigBanner.y;
    const atWheel = sim.createGame();
    atWheel.player.x = world.SWITCH.x; atWheel.player.y = world.SWITCH.y;
    const view384 = { small: true, scale: 0.535, w: 384, h: 240,
      camX: 24, camY: 375, hudH: 42, barH: 32, fontScale: 1 };
    const panel384 = render.previewPanelRect(atWheel, view384);
    const prompt384 = { x: (world.SWITCH.x - 118 - 24) * 0.535,
      y: 42 + (world.SWITCH.y - 104 - 375) * 0.535, w: 236 * 0.535, h: 34 * 0.535 };
    const float384 = { x: (182 - 24) * 0.535 - 18, y: 42 + (548 - 375) * 0.535 - 18, w: 36, h: 36 };
    const banner384 = render.bannerRect(atWheel, view384, 300, 46);
    out.panel384 = !!panel384 && panel384.x + panel384.w <= 384
      && !overlap(panel384, prompt384) && !overlap(panel384, float384);
    out.banner384Clear = !overlap(banner384, prompt384)
      && !overlap(banner384, float384) && !overlap(banner384, panel384);
    const view768 = { small: true, scale: 1.097, w: 768, h: 480,
      camX: 24, camY: 348, hudH: 50, barH: 38, fontScale: 1.2 };
    const panel768 = render.previewPanelRect(atWheel, view768);
    const banner768 = render.bannerRect(atWheel, view768, 360, 55);
    out.panel768 = !!panel768 && panel768.x > 384;
    out.banner768Clear = !overlap(banner768, panel768);
    // Ring-exit near miss names the ring, not a sweep-past.
    const ring = sim.createGame();
    ring.player.x = 548; ring.player.y = 264; // 100px below pump-eye
    ring.eyeState[0].facing = -Math.PI / 2;
    ring.meter = 0.4; ring.sightExposure = 0.4; ring.peakSightMeter = 0.4;
    sim.step(ring, { move: { x: 0, y: 0, moving: false } }, 1 / 60);
    out.ringBanner = ring.banner;
    out.ringNearMisses = ring.stats.nearMisses;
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
  check('grid: detected == drawn cone, no boundary slip (Alan/Dot)',
    unit.gridSeenOutside === 0 && unit.gridDrawnUnseen === 0 && unit.lampClearOfReeds,
    `checked=${unit.gridChecked} seenOutside=${unit.gridSeenOutside} drawnUnseen=${unit.gridDrawnUnseen} lampClear=${unit.lampClearOfReeds}`);
  check('drawn cone boundary equals detection boundary (Dot audit)',
    unit.coneBoundaryChecked > 20 && unit.coneBoundaryViolations === 0,
    `checked=${unit.coneBoundaryChecked} violations=${unit.coneBoundaryViolations}`);
  check('near-miss causes named correctly, seen-tick gated on play',
    unit.coverBanner.includes('behind cover')
      && unit.sweptBanner2.includes('swept past') && unit.tickGated,
    `cover="${unit.coverBanner}" swept="${unit.sweptBanner2}" tickGated=${unit.tickGated}`);
  check('hearing-only behind reeds is no near miss; real sight counts once (Dot audit)',
    unit.heardOnlyHeard === 180 && unit.heardOnlyMaxSeen === 0
      && unit.heardOnlyMeter >= 0.4 && unit.heardOnlySearch
      && unit.heardOnlyNearMisses === 0
      && !unit.heardOnlyBanner.includes('Near miss')
      && unit.seenRealMaxSeen > 0 && unit.seenRealMeter >= 0.35
      && unit.seenRealNearMisses === 1
      && unit.seenRealBanner.includes('Near miss'),
    `heard=${unit.heardOnlyHeard}/180 maxSeen=${unit.heardOnlyMaxSeen} meter=${unit.heardOnlyMeter} search=${unit.heardOnlySearch} near=${unit.heardOnlyNearMisses} | seen max=${unit.seenRealMaxSeen.toFixed(2)} meter=${unit.seenRealMeter} near=${unit.seenRealNearMisses}`);
  check('Dot X1/X2: banner misses float/prompt, wheel preview panel east (384+768)',
    unit.bigBannerClear && unit.panel384 && unit.banner384Clear
      && unit.panel768 && unit.banner768Clear
      && unit.ringNearMisses === 1 && unit.ringBanner.includes('ring'),
    `bigBannerY=${unit.bigBannerY} panel384=${unit.panel384} banner384=${unit.banner384Clear} panel768=${unit.panel768} ring="${unit.ringBanner}"`);
  check('wheel redraws Overflow LOS (Alan 4px ray sweep)',
    unit.losChanged > 2000,
    `changed=${unit.losChanged}/${unit.losTotal} perEye=${JSON.stringify(unit.losPerEye)}`);
  check('bottom shortcut sealed at HIGH, reed screens stand at LOW, posts solid',
    unit.bottomSealedHigh && unit.bottomOpenLow && unit.screenSolidLow
      && unit.screenOpenHigh && unit.eyePostSolid,
    `bottomHigh=${unit.bottomSealedHigh} screenLow=${unit.screenSolidLow} post=${unit.eyePostSolid}`);
  check('hearing triggers search, creep is silent, locked Space explains itself',
    unit.loudHeard && unit.creepSilent
      && unit.lockedSpaceBanner.includes('locked'),
    `loud=${unit.loudHeard} creep=${unit.creepSilent} banner="${unit.lockedSpaceBanner}"`);

  check('contrast ink-on-cream >= 7, white-on-deep-water >= 4.5, ink-on-amber >= 4.5',
    contrast('#173a4d', '#f6ecd7') >= 7 && contrast('#fffdf6', '#0f5e75') >= 4.5
      && contrast('#173a4d', '#ffb020') >= 4.5,
    `${contrast('#173a4d', '#f6ecd7').toFixed(1)} / ${contrast('#fffdf6', '#0f5e75').toFixed(1)} / ${contrast('#173a4d', '#ffb020').toFixed(1)}`);

  // ---- Alan repro: hold W+D 8s from three delays, must be caught --
  for (const delay of [0, 2.5, 5]) {
    s = await d.reset();
    await browser.sleep(delay * 1000);
    await browser.key('KeyW', true); await browser.key('KeyD', true);
    let peak = 0, caughtAt = -1;
    for (let i = 0; i < 57; i++) {
      await browser.sleep(140);
      s = await d.snap();
      peak = Math.max(peak, s.meter);
      if (s.state === 'caught') { caughtAt = (i * 0.14).toFixed(1); break; }
    }
    await browser.key('KeyD', false); await browser.key('KeyW', false);
    check(`straight W+D run caught (delay ${delay}s)`,
      s.state === 'caught',
      `peak meter=${peak.toFixed(3)} caughtAt~${caughtAt}s at ${s.player.x},${s.player.y}`);
  }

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
  // Dot repro: hug the Pump House bottom east at HIGH (y~700).
  await d.go(386, 700);
  await browser.key('KeyD', true);
  await browser.sleep(3000);
  await browser.key('KeyD', false);
  s = await d.snap();
  check('high: bottom-edge shortcut blocked by sealed baffle',
    s.player.x < 452 && s.state === 'play',
    `stopped at ${s.player.x},${s.player.y} meter=${s.meter}`);
  s = await d.pumpHouseHigh();
  check('high: S-detour reaches the sluice, choice locks',
    s.sluiceShut && s.water === 'high' && s.state === 'play',
    `player=${s.player.x},${s.player.y} meter=${s.meter}`);
  await browser.tap('Space');
  await browser.sleep(250);
  s = await d.snap();
  check('Space after sluice shut reports the lock, not the wheel',
    s.banner.includes('locked') && s.water === 'high', `banner="${s.banner}"`);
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
  const view384 = await browser.evaluate('window.__floatworks.view()');
  check('384x240: camera view, readable HUD fonts, banner clear of float',
    s.state === 'play' && view384.small
      && view384.fonts.controls >= 10.5 && view384.fonts.subtitle >= 10.5
      && view384.fonts.endDetail >= 12 && view384.fonts.banner >= 11.5
      && view384.playerScreen.y > view384.hudH + 60
      && view384.playerScreen.y < view384.h - view384.barH - 20,
    `fonts=${JSON.stringify(view384.fonts)} playerScreen=${JSON.stringify(view384.playerScreen)} cam=${view384.camX},${view384.camY}`);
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
