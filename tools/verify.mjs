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
  check('boots into play', s.state === 'play' && s.guards.length === 2,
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

  // ---- flooded channel cannot be crossed (pump off) ---------------------
  s = await reset();
  await go(360, 596);
  s = await go(720, 690, { timeoutMs: 6000 });
  check('flooded low channel blocks crossing', s.player.x < 500 && !s.pump.on,
    `stopped at x=${s.player.x}, water=${s.pump.water}`);

  // ---- pump ON: water, lamps, mask change together ----------------------
  await go(380, 660);
  await browser.tap('KeyE');
  s = await waitFor((v) => v.pump.on && v.pump.water < 0.3, 9000, 'channel drains');
  check('pump ON drains channel + masks player at pump',
    s.pump.masked && s.pump.water < 0.3, `water=${s.pump.water} masked=${s.pump.masked}`);
  await go(700, 626); // slip north of the channel pillar
  s = await go(800, 700); // into a service-lamp pool, beyond mask radius
  check('drained channel walkable; lamp pool lights player, mask ended',
    s.player.x > 760 && s.player.light > 0.6 && !s.pump.masked,
    `x=${s.player.x} light=${s.player.light} masked=${s.pump.masked}`);

  // ---- exit locked without tape -----------------------------------------
  await go(960, 626);
  s = await go(1150, 700);
  await browser.sleep(400);
  s = await snap();
  check('exit locked before tape', s.state === 'play' && !s.hasTape
    && (s.banner || '').includes('LOCKED'), `banner=${s.banner}`);

  // ---- low route to a win (pump still on) -------------------------------
  await go(1180, 560); // east of the dock crate
  await go(1112, 478);
  await go(1112, 392); // straight through the south door centre
  await go(1146, 380);
  s = await go(1146, 200);
  check('low route reaches tape', s.hasTape, `player=${s.player.x},${s.player.y}`);
  await go(1146, 380);
  await go(1112, 392);
  await go(1112, 478);
  await go(1180, 560);
  s = await go(1150, 700);
  s = await waitFor((v) => v.state === 'escaped', 6000, 'escaped via low route');
  check('LOW ROUTE (pump on) wins', s.state === 'escaped' && s.stats.usedLow,
    `time=${s.stats.time.toFixed(1)}s nearMiss=${s.stats.nearMisses} spotted=${s.stats.spotted}`);

  // ---- retry is clean ----------------------------------------------------
  s = await reset();
  check('retry resets clean', s.state === 'play' && !s.hasTape && !s.pump.on
    && s.pump.water > 0.95 && s.boltsLeft === 3 && s.time < 2,
    `water=${s.pump.water} bolts=${s.boltsLeft} t=${s.time}`);

  // ---- bolt pulls a keeper to the landing spot ---------------------------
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

  // ---- near miss rises, then drains behind cover -------------------------
  s = await reset();
  await go(360, 596);
  await go(640, 392); // pre-position in the lamp light beside his top leg
  // as the hall keeper walks the top leg east, his cone sweeps the player
  s = await waitFor((v) => v.guards[0].suspicion > 0.38 || v.state === 'caught',
    25000, 'suspicion climbs in cone+light');
  const peakSeen = s.guards[0].suspicion;
  await go(640, 525, { timeoutMs: 6000 }); // dive south out of the cone
  await go(460, 560, { timeoutMs: 6000 }); // west along the dark south wall
  s = await waitFor((v) => v.state === 'caught'
    || (v.guards[0].suspicion < 0.3 && !v.guards[0].sees), 12000, 'suspicion drains');
  check('near-miss: suspicion climbs then drains after cover',
    peakSeen > 0.38 && s.state === 'play' && s.guards[0].suspicion < 0.3,
    `peak=${peakSeen.toFixed(2)} now=${s.guards[0].suspicion} nearMisses=${s.stats.nearMisses}`);

  // ---- standing in the cone gets you caught ------------------------------
  s = await reset();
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
