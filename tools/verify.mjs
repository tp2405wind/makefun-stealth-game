// verify.mjs — headless proof for FLOATLINE.
// Drives the real game in Chrome with real keyboard/mouse input (CDP),
// plus unit checks against the same modules the game imports.
// Run: node tools/verify.mjs   (exit 1 if any check fails)

import { launchBrowser, steerTo, serveGame } from './cdp.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const server = await serveGame(join(here, '..', 'game'));
const gameUrl = server.url;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

const browser = await launchBrowser();
const snap = () => browser.evaluate('window.__floatline.snapshot()');
async function waitFor(cond, timeoutMs = 12000, what = 'condition') {
  const deadline = Date.now() + timeoutMs;
  let s = await snap();
  while (!cond(s) && Date.now() < deadline) {
    await browser.sleep(120);
    s = await snap();
  }
  if (!cond(s)) throw new Error(`timeout waiting for ${what}: ${JSON.stringify(s)}`);
  return s;
}
async function reset() {
  await browser.tap('KeyR');
  await browser.sleep(250);
  return snap();
}
const go = (x, y, opts = {}) => steerTo(browser, x, y, { snap, ...opts });

try {
  await browser.goto(gameUrl);
  let s = await snap();
  check('boots into play', s.state === 'play' && s.guards.length === 3,
    `state=${s.state} guards=${s.guards.map((g) => g.name).join(',')}`);

  // ---- unit checks on the shipped modules -------------------------------
  const unit = await browser.evaluate(`(async () => {
    const light = await import('./src/light.js');
    const guard = await import('./src/guard.js');
    const noise = await import('./src/noise.js');
    const pumpMod = await import('./src/pump.js');
    const out = {};
    // same spot, pump circuit on vs off (corridor lamp pool)
    out.litOn = light.lightLevelAt(740, 700, true);
    out.litOff = light.lightLevelAt(740, 700, false);
    // shadow of the hall pillar vs an equally distant lit point
    out.shadow = light.lightLevelAt(562, 478, false);
    out.lit = light.lightLevelAt(610, 386, false);
    // cone + blocker: behind the pillar unseen, in front seen
    const g = { x: 470, y: 422, facing: 0 };
    out.behindPillar = guard.sightStrength(g, 620, 422, 0.9, 0);
    out.inFront = guard.sightStrength(g, 525, 422, 0.9, 0);
    // cone edge: just inside vs just outside the half-angle
    const g2 = { x: 400, y: 450, facing: 0 };
    const at = (a) => [400 + Math.cos(a) * 150, 450 + Math.sin(a) * 150];
    out.edgeIn = guard.sightStrength(g2, ...at(0.80), 0.9, 0);
    out.edgeOut = guard.sightStrength(g2, ...at(0.97), 0.9, 0);
    // drawn cone is clipped by the pillar (no vertex past it on that ray)
    const cone = light.conePolygon(470, 422, 0, guard.CONE_HALF, guard.CONE_RANGE);
    out.coneMaxXatPillarY = Math.max(...cone.filter(p => Math.abs(p.y - 422) < 26).map(p => p.x));
    // noise: masked inside pump radius, audible outside; steel louder
    const pump = pumpMod.makePump(); pump.on = true;
    out.maskedRadius = noise.stepRadius({ x: 420, y: 690, moving: true, sneaking: false }, pump);
    out.steelRadius = noise.stepRadius({ x: 600, y: 200, moving: true, sneaking: false }, pump);
    out.steelSneak = noise.stepRadius({ x: 600, y: 200, moving: true, sneaking: true }, pump);
    // proximity: tailgating a keeper in lamplight is sensed from behind
    const g3 = { x: 600, y: 700, facing: 0 };
    out.tailgate = guard.sightStrength(g3, 565, 700, 0.95, 182);
    out.tailgateFar = guard.sightStrength(g3, 520, 700, 0.95, 182);
    // bolt pathfinding: open floor, behind the SE wall, inside a pillar.
    // Each keeper must walk to the (snapped) spot, search, and return to
    // patrol — never wedge. Simulated with the shipped updateGuard.
    const world = await import('./src/world.js');
    out.boltCases = [];
    for (const [gx, gy, tx, ty] of [[420, 470, 620, 540],
                                    [925, 435, 970, 375],
                                    [925, 435, 881, 411]]) {
      const g = guard.makeGuard(world.GUARD_ROUTES[0], 0);
      g.x = gx; g.y = gy;
      guard.hearNoise(g, tx, ty, 'bolt');
      const snapped = { ...g.lastSeen };
      const states = new Set();
      let t = 0, backAt = null;
      while (t < 40) {
        t += 1 / 60;
        guard.updateGuard(g, 1 / 60, 0, 120, 120);
        states.add(g.state);
        if (g.state === 'patrol' && t > 1) { backAt = t; break; }
      }
      out.boltCases.push({
        snappedWalkable: !guard.collides(snapped.x, snapped.y, 13),
        searched: states.has('search'),
        backAt,
      });
    }
    // near-miss recovery: suspicion climbs under sight, drains in shadow
    const nm = guard.makeGuard(world.GUARD_ROUTES[0], 0);
    nm.x = 600; nm.y = 362;
    for (let i = 0; i < 90; i++) guard.updateGuard(nm, 1/60, 0.9, 700, 362);
    out.nmPeak = nm.peak; out.nmClimbed = nm.suspicion;
    for (let i = 0; i < 180; i++) guard.updateGuard(nm, 1/60, 0, 110, 692);
    out.nmDrained = nm.suspicion;
    return out;
  })()`);
  check('same spot: pump lamps raise light', unit.litOn > 0.75 && unit.litOff < 0.2,
    `on=${unit.litOn.toFixed(2)} off=${unit.litOff.toFixed(2)}`);
  check('pillar shadow is darker than lit floor', unit.shadow < unit.lit - 0.25,
    `shadow=${unit.shadow.toFixed(2)} lit=${unit.lit.toFixed(2)}`);
  check('LOS: behind pillar unseen, in front seen',
    unit.behindPillar === 0 && unit.inFront > 0.5,
    `behind=${unit.behindPillar} front=${unit.inFront.toFixed(2)}`);
  check('cone edge inside/outside', unit.edgeIn > 0 && unit.edgeOut === 0,
    `in=${unit.edgeIn.toFixed(2)} out=${unit.edgeOut}`);
  check('drawn cone clipped at pillar face', unit.coneMaxXatPillarY <= 545,
    `maxX=${Math.round(unit.coneMaxXatPillarY)} (pillar face x=540)`);
  check('mask silences steps; steel loud, sneak quiet',
    unit.maskedRadius === 0 && unit.steelRadius > 140 && unit.steelSneak < 60,
    `masked=${unit.maskedRadius} steel=${unit.steelRadius} sneak=${Math.round(unit.steelSneak)}`);
  check('proximity sense catches tailgating in lamplight',
    unit.tailgate > 0.4 && unit.tailgateFar === 0,
    `behind35px=${unit.tailgate.toFixed(2)} behind80px=${unit.tailgateFar}`);
  const boltNames = ['open floor', 'behind SE wall', 'inside pillar'];
  unit.boltCases.forEach((c, i) => {
    check(`bolt ${boltNames[i]}: keeper searches snapped spot, returns to patrol`,
      c.snappedWalkable && c.searched && c.backAt !== null && c.backAt < 25,
      `walkable=${c.snappedWalkable} searched=${c.searched} back=${c.backAt?.toFixed(1)}s`);
  });

  check('near-miss: suspicion climbs then drains after cover',
    unit.nmPeak >= 0.45 && unit.nmClimbed > 0.45 && unit.nmDrained < 0.35,
    `peak=${unit.nmPeak.toFixed(2)} climbed=${unit.nmClimbed.toFixed(2)} drained=${unit.nmDrained.toFixed(2)} (real-input nearMiss also counted in LOW ROUTE win)`);

  // ---- flooded channel cannot be crossed (pump off) ---------------------
  s = await reset();
  await go(250, 596);
  await go(360, 596);
  s = await go(720, 690, { timeoutMs: 6000 });
  check('flooded low channel blocks crossing', s.player.x < 500 && !s.pump.on,
    `stopped at x=${s.player.x}, water=${s.pump.water}`);

  // ---- pump ON: water, lamps, mask change together ----------------------
  // wait for the channel keeper to be heading east, away from the pump,
  // so switching the lamps on does not light the player in his cone
  await go(250, 596);
  await go(360, 596);
  await go(345, 645);
  await waitFor((v) => v.guards[2].x > 600 && Math.cos(v.guards[2].facing) > 0,
    30000, 'channel keeper eastbound');
  await browser.tap('KeyE');
  s = await waitFor((v) => v.pump.on && v.pump.water < 0.3, 9000, 'channel drains');
  check('pump ON drains channel + masks player at pump',
    s.pump.masked && s.pump.water < 0.3, `water=${s.pump.water} masked=${s.pump.masked}`);

  // ---- Dot-style low run: no hiding, no bolt, no sneak -------------------
  // The lit channel is patrolled now: a straight run at natural pace
  // must be caught or drive suspicion high, never slip through unseen.
  let dotMax = 0, dotCaught = false;
  for (const [x, y] of [[470, 626], [700, 626], [740, 672], [800, 626],
                        [960, 626], [1120, 640], [1180, 560], [1112, 478],
                        [1112, 392], [1146, 210]]) {
    s = await go(x, y, { timeoutMs: 7000 });
    dotMax = Math.max(dotMax, ...s.guards.map((g) => Math.max(g.suspicion, g.peak)));
    if (s.state === 'caught' || s.stats.caught > 0) { dotCaught = true; break; }
    if (s.hasTape) break;
  }
  s = await snap();
  dotMax = Math.max(dotMax, ...s.guards.map((g) => Math.max(g.suspicion, g.peak)));
  check('low route straight run (no hide/bolt) is caught or suspicion high',
    dotCaught || dotMax >= 0.5,
    `caught=${dotCaught} maxSuspicion=${dotMax.toFixed(2)} spotted=${s.stats.spotted} player=${s.player.x},${s.player.y}`);

  // ---- timed low route: hide behind the pillar, win ---------------------
  s = await reset();
  await go(250, 596);
  await go(360, 596);
  await go(345, 645);
  await waitFor((v) => v.guards[2].x > 600 && Math.cos(v.guards[2].facing) > 0,
    30000, 'channel keeper eastbound (timed run)');
  await browser.tap('KeyE');
  await waitFor((v) => v.pump.on && v.pump.water < 0.3, 9000, 'channel drains (timed)');
  // Dash the south lane behind the eastbound keeper and hide west of
  // the first pillar. As he returns west along the south strip, a bolt
  // clink between the pillars pulls him off the north lane; dash east
  // behind him through the duct dip to the dock.
  await waitFor((v) => v.guards[2].x > 700 && Math.cos(v.guards[2].facing) > 0,
    30000, 'channel keeper east segment');
  await go(470, 748);
  await go(590, 700, { sneak: true, timeoutMs: 12000 });
  await waitFor((v) => v.guards[2].y > 680 && v.guards[2].x > 760
    && v.guards[2].x < 900 && Math.cos(v.guards[2].facing) < -0.7,
    40000, 'channel keeper westbound south, in bolt earshot');
  await browser.click(900, 748);
  await waitFor((v) => v.guards[2].lastSeen && v.guards[2].lastSeen.x > 850
    && (v.guards[2].state === 'investigate' || v.guards[2].state === 'search'),
    8000, 'channel keeper lured east by bolt');
  await go(675, 632, { sneak: true, timeoutMs: 12000 });
  await go(740, 672, { sneak: true, timeoutMs: 12000 }); // dip south around the duct
  s = await go(800, 626, { sneak: true, timeoutMs: 12000 }); // into the lamp pool, beyond the mask radius
  check('drained channel walkable; lamp pool lights player, mask ended',
    s.player.x > 760 && s.player.light > 0.5 && !s.pump.masked,
    `x=${s.player.x} light=${s.player.light} masked=${s.pump.masked} state=${s.state}`);
  // wait north of the second pillar until he returns west, then dock
  await waitFor((v) => v.guards[2].state === 'patrol' && v.guards[2].y > 680
    && v.guards[2].x < 780 && Math.cos(v.guards[2].facing) < -0.7,
    40000, 'channel keeper westbound again');
  await go(960, 626);
  s = await go(1150, 700);
  await browser.sleep(400);
  s = await snap();
  check('exit locked before tape', s.state === 'play' && !s.hasTape
    && (s.banner || '').includes('LOCKED'),
    `banner=${s.banner} player=${s.player.x},${s.player.y} caught=${s.stats.caught}`);
  await go(1180, 560);
  await go(1112, 478);
  await go(1112, 392);
  await go(1146, 380);
  s = await go(1146, 200);
  check('timed low route reaches tape', s.hasTape, `player=${s.player.x},${s.player.y}`);
  await go(1146, 380);
  await go(1112, 392);
  await go(1112, 478);
  await go(1180, 560);
  s = await go(1150, 700);
  s = await waitFor((v) => v.state === 'escaped', 6000, 'escaped via low route');
  check('LOW ROUTE (pump on, pillar hide + bolt lure) wins',
    s.state === 'escaped' && s.stats.usedLow && s.stats.caught === 0,
    `time=${s.stats.time.toFixed(1)}s nearMiss=${s.stats.nearMisses} spotted=${s.stats.spotted} caught=${s.stats.caught} bolts=${s.stats.boltsThrown}`);

  // ---- retry is clean ----------------------------------------------------
  s = await reset();
  check('retry resets clean', s.state === 'play' && !s.hasTape && !s.pump.on
    && s.pump.water > 0.95 && s.boltsLeft === 3 && s.time < 2,
    `water=${s.pump.water} bolts=${s.boltsLeft} t=${s.time}`);

  // ---- bolt pulls a keeper to the landing spot ---------------------------
  await go(250, 596);
  await go(360, 596);
  await go(420, 470); // hall SW
  await browser.click(620, 540); // throw south-east, clear of the pillar
  s = await waitFor((v) => v.guards.some((g) =>
    g.lastSeen && Math.abs(g.lastSeen.x - 620) < 30 && Math.abs(g.lastSeen.y - 540) < 30
    && (g.state === 'investigate' || g.state === 'search')),
    5000, 'guard investigates bolt landing');
  const inv = s.guards.find((g) => g.state === 'investigate' || g.state === 'search');
  check('bolt: keeper investigates exact landing point', !!inv,
    `${inv?.name} -> ${inv?.lastSeen?.x},${inv?.lastSeen?.y} state=${inv?.state}`);

  // ---- standing in the cone gets you caught ------------------------------
  s = await reset();
  await go(250, 596);
  await go(360, 596);
  await go(640, 392); // stand in the light and wait for the cone
  s = await waitFor((v) => v.state === 'caught' || v.stats.caught > 0,
    30000, 'caught standing in cone');
  check('standing in cone+light = caught, then auto-reset',
    s.stats.caught >= 1, `caught=${s.stats.caught}`);

  // ---- high route to a win (pump off, sneak the catwalk) -----------------
  let highWon = false, highDetail = '';
  for (let attempt = 1; attempt <= 3 && !highWon; attempt++) {
    s = await reset();
    await go(150, 300);
    await go(150, 176);
    await go(250, 190); // wait hidden in the tunnel, west of the door
    // cross behind the catwalk keeper: wait until he is east, heading west
    // along the north leg, then sneak east along the south edge
    try {
      await waitFor((v) => v.guards[1].x > 780 && Math.abs(v.guards[1].y - 128) < 30,
        25000, 'catwalk keeper east end');
    } catch { /* go anyway */ }
    await go(360, 172, { sneak: true });
    await go(380, 252, { sneak: true });
    await go(700, 252, { sneak: true, timeoutMs: 20000 });
    s = await snap();
    console.log(`  high attempt ${attempt}: mid-catwalk player=${s.player.x},${s.player.y} state=${s.state} guardB=${s.guards[1].x},${s.guards[1].y} ${s.guards[1].state} susp=${s.guards[1].suspicion}`);
    await go(896, 230, { sneak: true, timeoutMs: 12000 });
    s = await go(970, 208, { sneak: true, timeoutMs: 8000 });
    console.log(`  high attempt ${attempt}: broadcast door player=${s.player.x},${s.player.y} state=${s.state}`);
    if (s.state !== 'play') { highDetail = `attempt ${attempt}: ${s.state} at catwalk`; continue; }
    s = await go(1146, 200, { timeoutMs: 8000 });
    if (!s.hasTape) { highDetail = `attempt ${attempt}: no tape, state=${s.state}`; continue; }
    await go(1146, 380);
    await go(1112, 392);
    await go(1112, 478);
    await go(1180, 560);
    s = await go(1150, 700);
    try {
      s = await waitFor((v) => v.state === 'escaped', 5000, 'escaped via high route');
      highWon = true;
      highDetail = `attempt ${attempt}, time=${s.stats.time.toFixed(1)}s pumpOn=${s.pump.on}`;
    } catch { highDetail = `attempt ${attempt}: reached dock, state=${s.state}`; }
  }
  check('HIGH ROUTE (pump off, sneak) wins', highWon, highDetail);

  // ---- responsive viewports + fps ----------------------------------------
  await reset();
  for (const [w, h] of [[1280, 800], [900, 600], [768, 480], [384, 240]]) {
    await browser.viewport(w, h);
    const m = await browser.evaluate(`(() => {
      const c = document.getElementById('game').getBoundingClientRect();
      return { cw: Math.round(c.width), ch: Math.round(c.height),
               sw: document.documentElement.scrollWidth,
               sh: document.documentElement.scrollHeight };
    })()`);
    check(`viewport ${w}x${h} no overflow`, m.cw <= w && m.ch <= h && m.sw <= w + 1 && m.sh <= h + 1,
      `canvas=${m.cw}x${m.ch} scroll=${m.sw}x${m.sh}`);
  }
  await browser.viewport(1280, 800);
  await go(300, 596);
  await browser.sleep(1600);
  s = await snap();
  check('fps >= 55 headless', s.fps >= 55, `fps=${s.fps}`);

  check('zero console/network errors', browser.issues.length === 0,
    browser.issues.slice(0, 3).join(' | ') || 'clean');
} catch (err) {
  check('harness completed', false, err.message);
} finally {
  await browser.close();
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
