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
    out.nmVisualPeak = nm.visualPeak; out.nmSaw = nm.sawPlayer;
    // bolt aimed into a pillar lands on walkable floor, and a bolt-only
    // alert never marks the keeper as having seen the player
    const bolts = noise.makeBolts(3);
    noise.throwBolt(bolts, 420, 470, 562, 422);
    const land = bolts.flying[0];
    out.boltLand = { x: land.tx, y: land.ty, walkable: !guard.collides(land.tx, land.ty, 13) };
    const bg = guard.makeGuard(world.GUARD_ROUTES[0], 0);
    guard.hearNoise(bg, land.tx, land.ty, 'bolt');
    out.boltOnly = { peak: bg.peak, visualPeak: bg.visualPeak, sawPlayer: bg.sawPlayer };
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
    unit.nmPeak >= 0.45 && unit.nmClimbed > 0.45 && unit.nmDrained < 0.35
      && unit.nmVisualPeak >= 0.45 && unit.nmSaw,
    `peak=${unit.nmPeak.toFixed(2)} visualPeak=${unit.nmVisualPeak.toFixed(2)} saw=${unit.nmSaw} drained=${unit.nmDrained.toFixed(2)}`);
  check('bolt into pillar lands on walkable floor; bolt-only alert is not sight',
    unit.boltLand.walkable && unit.boltOnly.peak >= 0.45
      && unit.boltOnly.visualPeak === 0 && !unit.boltOnly.sawPlayer,
    `land=${Math.round(unit.boltLand.x)},${Math.round(unit.boltLand.y)} walkable=${unit.boltLand.walkable} visualPeak=${unit.boltOnly.visualPeak} saw=${unit.boltOnly.sawPlayer}`);

  // ---- bolt-only alert must NOT count as a near miss --------------------
  s = await reset();
  await go(254, 348); // hidden in the service tunnel, never seen
  await waitFor((v) => v.guards[0].x > 500 && v.guards[0].x < 620
    && v.guards[0].y < 395 && Math.cos(v.guards[0].facing) > 0,
    30000, 'hall keeper top leg in bolt earshot');
  await browser.click(560, 362);
  s = await waitFor((v) => v.guards.some((g) => g.peak >= 0.45), 6000, 'bolt peak');
  s = await waitFor((v) => v.guards.every((g) => g.suspicion < 0.35), 20000, 'bolt alert drains');
  await browser.sleep(600);
  s = await snap();
  check('unseen bolt throw: no fake NEAR MISS, spotted stays 0',
    s.stats.nearMisses === 0 && s.stats.spotted === 0 && s.stats.boltsThrown === 1,
    `nearMisses=${s.stats.nearMisses} spotted=${s.stats.spotted} banner=${s.banner}`);

  // ---- visual-only near miss, real input, all four viewports ------------
  // Step into the hall lamp east of the pillar until the keeper sees you,
  // then break south-west behind the pillar and let the meter drain.
  async function visualNearMiss() {
    await reset();
    await go(250, 596);
    await go(360, 596);
    await go(420, 545);
    await go(455, 572);
    await waitFor((v) => v.guards[0].y > 520 && v.guards[0].x < 640
      && Math.cos(v.guards[0].facing) < -0.5, 30000, 'hall keeper bottom westbound');
    await go(562, 478); // pillar shadow
    await waitFor((v) => v.guards[0].y < 400 && v.guards[0].x > 500
      && v.guards[0].x < 600, 30000, 'hall keeper top leg start');
    await go(615, 385); // into the lamp, in his cone
    let v = await waitFor((w) => w.guards[0].suspicion >= 0.48 || w.state === 'caught',
      15000, 'visual suspicion peak');
    const peak = v.guards[0].visualPeak;
    await go(540, 500, { timeoutMs: 6000 }); // break sight behind the pillar
    v = await waitFor((w) => w.stats.nearMisses >= 1 || w.state === 'caught',
      10000, 'near miss counted');
    const dist = Math.round(Math.hypot(v.player.x - v.guards[0].x, v.player.y - v.guards[0].y));
    return { v, peak, dist };
  }
  for (const [w, h] of [[1280, 800], [900, 600], [768, 480], [384, 240]]) {
    await browser.viewport(w, h);
    const { v, peak, dist } = await visualNearMiss();
    check(`visual near-miss recovery at ${w}x${h} (seen, pillar cover, separated)`,
      v.state === 'play' && v.stats.nearMisses >= 1 && v.stats.caught === 0
        && v.stats.spotted >= 1 && dist >= 34 && !v.guards[0].sees,
      `peak=${peak.toFixed(2)} nearMisses=${v.stats.nearMisses} spotted=${v.stats.spotted} dist=${dist} banner=${v.banner}`);
  }
  await browser.viewport(1280, 800);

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

  // ---- Dot-style low run: no hiding, no bolt, no sneak, 4 viewports --
  // The lit channel is patrolled now: a straight run at natural pace
  // must be caught at every viewport, never slip through unseen.
  async function pumpOnFresh() {
    await reset();
    await go(250, 596);
    await go(360, 596);
    await go(345, 645);
    await waitFor((v) => v.guards[2].x > 600 && Math.cos(v.guards[2].facing) > 0,
      30000, 'channel keeper eastbound');
    await browser.tap('KeyE');
    await waitFor((v) => v.pump.on && v.pump.water < 0.3, 9000, 'channel drains');
  }
  for (const [w, h] of [[1280, 800], [900, 600], [768, 480], [384, 240]]) {
    await browser.viewport(w, h);
    await pumpOnFresh();
    let dotMax = 0, dotCaught = false;
    for (const [x, y] of [[470, 748], [700, 748], [960, 748], [1120, 640],
                          [1180, 560], [1112, 478], [1112, 392], [1146, 210]]) {
      s = await go(x, y, { timeoutMs: 7000 });
      dotMax = Math.max(dotMax, ...s.guards.map((g) => Math.max(g.suspicion, g.peak)));
      if (s.state === 'caught' || s.stats.caught > 0) { dotCaught = true; break; }
      if (s.hasTape) break;
    }
    s = await snap();
    check(`low route straight run caught at ${w}x${h} (no timing/hide/bolt)`,
      dotCaught && s.stats.boltsThrown === 0,
      `caught=${dotCaught} maxSuspicion=${dotMax.toFixed(2)} spotted=${s.stats.spotted} player=${s.player.x},${s.player.y}`);
  }
  await browser.viewport(1280, 800);

  // ---- timed low route: hide behind the pillar, win (3 attempts) ------
  let timedOk = false, timedLog = [];
  for (let attempt = 1; attempt <= 3 && !timedOk; attempt++) {
    timedLog = [];
    const assertTimed = (cond, msg) => {
      timedLog.push(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
      if (!cond) throw new Error(msg);
    };
    try {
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
    await go(470, 748);
    await go(570, 730, { sneak: true, timeoutMs: 12000 });
    await waitFor((v) => v.guards[2].x > 740 && Math.cos(v.guards[2].facing) < -0.5,
      40000, 'channel keeper westbound south, in bolt earshot');
    await browser.click(900, 748);
    await waitFor((v) => v.guards[2].lastSeen && v.guards[2].lastSeen.x > 850
      && (v.guards[2].state === 'investigate' || v.guards[2].state === 'search'),
      8000, 'channel keeper lured east by bolt');
    await go(675, 632, { sneak: true, timeoutMs: 12000 });
    await go(740, 672, { sneak: true, timeoutMs: 12000 }); // dip south around the duct
    s = await go(800, 626, { sneak: true, timeoutMs: 12000 }); // into the lamp pool, beyond the mask radius
    assertTimed(    s.player.x > 760 && s.player.light > 0.5 && !s.pump.masked, 'drained channel walkable; lamp pool lights player, mask ended' + ' — ' +     `x=${s.player.x} light=${s.player.light} masked=${s.pump.masked} state=${s.state}`);
    // retreat into the first pillar's south shadow while he searches the
    // bolt, wait for his west-end turn, sneak clear of earshot, then dash
    await go(740, 700, { sneak: true, timeoutMs: 16000 });
    await go(640, 752, { sneak: true, timeoutMs: 16000 });
    await waitFor((v) => v.guards[2].state === 'patrol'
      && v.guards[2].x < 520 && Math.cos(v.guards[2].facing) < -0.5,
      40000, 'channel keeper westbound again');
    await go(780, 752, { sneak: true, timeoutMs: 16000 });
    await go(960, 748, { timeoutMs: 12000 });
    s = await go(1150, 700);
    await browser.sleep(400);
    s = await snap();
    assertTimed(s.state === 'play' && !s.hasTape && (s.banner || '').includes('LOCKED'),
      `exit locked before tape — banner=${s.banner} caught=${s.stats.caught}`);
    await go(1180, 560);
    await go(1112, 478);
    await go(1112, 392);
    await go(1146, 380);
    s = await go(1146, 200);
    assertTimed(s.hasTape, `timed low route reaches tape — player=${s.player.x},${s.player.y}`);
    await go(1146, 380);
    await go(1112, 392);
    await go(1112, 478);
    await go(1180, 560);
    s = await go(1150, 700);
    s = await waitFor((v) => v.state === 'escaped', 6000, 'escaped via low route');
    assertTimed(    s.state === 'escaped' && s.stats.usedLow && s.stats.caught === 0, 'LOW ROUTE (pump on, pillar hide + bolt lure) wins' + ' — ' +     `time=${s.stats.time.toFixed(1)}s nearMiss=${s.stats.nearMisses} spotted=${s.stats.spotted} caught=${s.stats.caught} bolts=${s.stats.boltsThrown}`);
    const frozenAt = s.time;
    await browser.sleep(1300);
    s = await snap();
    assertTimed(    s.state === 'escaped' && s.time === frozenAt
        && s.objective === 'ESCAPED — TAPE RECOVERED'
        && s.hud && s.hud.objective === s.objective, 'ESCAPED: objective flips and HUD clock freezes at card time' + ' — ' +     `time=${s.time} frozenAt=${frozenAt} objective=${s.objective}`);
      timedOk = true;
      console.log(`  timed low attempt ${attempt}: won`);
    } catch (err) {
      console.log(`  timed low attempt ${attempt} missed: ${err.message.slice(0, 160)}`);
    }
  }
  for (const line of timedLog) {
    const [mark, ...rest] = line.split('  ');
    check(rest.join('  '), mark === 'PASS' && timedOk, timedOk ? '' : 'timed route failed 3 attempts');
  }
  if (!timedOk) check('LOW ROUTE (pump on, pillar hide + bolt lure) wins', false, '3 attempts failed');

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

  // bolt aimed into the hall pillar: lands on walkable floor beside it
  await browser.click(562, 422);
  s = await waitFor((v) => v.boltsLanded.some((l) => l.x > 584 && l.y > 400 && l.y < 460),
    5000, 'pillar bolt lands snapped east of the pillar');
  const landed = s.boltsLanded.find((l) => l.x > 584 && l.y > 400 && l.y < 460);
  const insidePillar = landed.x > 540 && landed.x < 584 && landed.y > 400 && landed.y < 444;
  check('bolt into pillar clinks on walkable floor, not inside the solid',
    !insidePillar, `landed=${landed.x},${landed.y}`);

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
    const hud = (await snap()).hud;
    check(`viewport ${w}x${h} HUD pump label clear of BOLTS`,
      hud && hud.pumpRight < hud.boltsX, `pumpRight=${hud?.pumpRight} boltsX=${hud?.boltsX}`);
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
