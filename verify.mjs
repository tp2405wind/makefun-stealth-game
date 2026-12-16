// RETURN TO SENDER playtest + packaging checks. Steers with real keyboard
// events and steps the simulation deterministically (manual mode), so both
// routes, detection, escape and replay are exercised through the same
// input path a player uses. Prints one JSON object; exits 1 on any failure.
import { browser } from './browser.mjs';
import { readFileSync, statSync, existsSync } from 'node:fs';

const results = {};
const failures = [];
const check = (name, ok, detail) => {
  results[name] = detail;
  if (!ok) failures.push(name + ': ' + JSON.stringify(detail));
};

const b = await browser();
try {
  await b.resize(1280, 800);
  await b.open('');
  const out = await b.js(`(() => {
    const R = window.__rts, s = R.state;
    s.manual = true;
    const DT = 1 / 30;
    const held = new Set();
    const setKeys = (want) => {
      for (const k of [...held]) if (!want.includes(k)) {
        held.delete(k);
        dispatchEvent(new KeyboardEvent('keyup', { key: k }));
      }
      for (const k of want) if (!held.has(k)) {
        held.add(k);
        dispatchEvent(new KeyboardEvent('keydown', { key: k }));
      }
    };
    const press = (k) => {
      dispatchEvent(new KeyboardEvent('keydown', { key: k }));
      dispatchEvent(new KeyboardEvent('keyup', { key: k }));
    };
    // Steer toward a waypoint with WASD until close, phase changes, or timeout.
    const goTo = (x, y, maxSteps = 900, sneak = false) => {
      let steps = 0;
      while (steps < maxSteps && (s.phase === 'playing' || s.phase === 'ready')) {
        const dx = x - s.player.x, dy = y - s.player.y;
        if (Math.hypot(dx, dy) < 15) break;
        const want = [];
        if (dx > 9) want.push('d'); else if (dx < -9) want.push('a');
        if (dy > 9) want.push('s'); else if (dy < -9) want.push('w');
        if (sneak) want.push('Shift');
        setKeys(want);
        R.update(DT);
        steps++;
      }
      setKeys([]);
      return steps;
    };
    const wait = (seconds) => {
      setKeys([]);
      for (let i = 0; i < seconds / DT; i++) R.update(DT);
    };
    const stats = () => ({ phase: s.phase, route: s.route,
      time: +s.time.toFixed(1), folds: s.folds, peaks: s.peaks,
      caught: s.caught, suspicion: +s.suspicion.toFixed(2),
      player: [Math.round(s.player.x), Math.round(s.player.y)],
      result: s.result });

    // --- Sight lines: same spot, both wall postures, at the cover clock.
    R.startShift(1); s.clock = 2.2; R.refreshWorld();
    const sight = {
      shortPocketWallLeft: R.seenAt(430, 318, 'left'),
      shortPocketWallRight: R.seenAt(430, 318, 'right'),
      longPocketWallRight: R.seenAt(820, 418, 'right'),
      longPocketWallLeft: R.seenAt(820, 418, 'left'),
    };
    // Cone polygon must not cross the panel that blocks detection.
    s.panel = { posture: 'left', foldT: 1, folding: false };
    R.refreshWorld();
    const poly = R.conePolygon(s.machines[0], s.segs);
    const inPoly = (px, py) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
      return inside;
    };
    const coneClip = { coveredPlayerInCone: inPoly(430, 318),
      beyondPanelInCone: inPoly(430, 395), machine: [Math.round(s.machines[0].x), Math.round(s.machines[0].y)] };

    // --- Route 1: SHORT GAP, wall already folded left, no fold needed.
    R.startShift(1);
    for (const [x, y] of [[410, 520], [410, 330], [312, 222], [560, 105],
                          [920, 105], [1085, 158], [1152, 238]]) goTo(x, y);
    const shortRoute = stats();

    // --- Route 2: LONG WAY, fold at the pad, slip around the panel tip.
    R.startShift(1);
    const legs = [];
    const leg = (x, y, sneak = false) => { const t0 = s.time; goTo(x, y, 900, sneak); legs.push([x, y, +(s.time - t0).toFixed(1), Math.round(s.player.x), Math.round(s.player.y)]); };
    leg(420, 632); leg(640, 632); leg(640, 452);
    const nearPad = s.nearPad;
    press('e');
    wait(0.8);
    const folded = { nearPad, posture: s.panel.posture, folds: s.folds };
    leg(760, 606); leg(1012, 636);
    // Wait for Sorter-2's rhythm to clear the panel tip, then sneak round it.
    let waited = 0;
    while (Math.max(...R.seenAt(1012, 470, 'right')) > 0 && waited < 12) {
      wait(0.25); waited += 0.25;
    }
    leg(1012, 470, true);
    leg(905, 428); leg(870, 322); leg(1010, 252); leg(1152, 238);
    const longRoute = { ...stats(), folded, waitedForTip: waited, legs };

    // --- Stand exposed in the unshielded short gap: must be caught.
    R.startShift(1);
    s.player.x = 640; s.player.y = 452; s.phase = 'playing'; R.refreshWorld();
    s.nearPad = true; press('e'); wait(0.8); // wall now screens long way only
    s.player.x = 410; s.player.y = 302; s.suspicion = 0;
    let exposedSteps = 0;
    while (s.phase === 'playing' && exposedSteps < 30 / DT) { R.update(DT); exposedSteps++; }
    const exposed = { phase: s.phase, afterSeconds: +(exposedSteps * DT).toFixed(1),
      suspicion: +s.suspicion.toFixed(2), caught: s.caught };

    // --- Break line-of-sight early: suspicion must drain, no catch.
    R.startShift(1);
    s.player.x = 640; s.player.y = 452; s.phase = 'playing'; R.refreshWorld();
    s.nearPad = true; press('e'); wait(0.8);
    s.player.x = 410; s.player.y = 302; s.suspicion = 0;
    let guard = 0;
    while (s.suspicion < 0.35 && s.phase === 'playing' && guard < 30 / DT) { R.update(DT); guard++; }
    const peakBeforeEscape = +s.suspicion.toFixed(2);
    goTo(410, 540); // duck back below the divider, out of Sorter-1's sight
    wait(2.5);
    const escape = { peakBeforeEscape, phase: s.phase,
      suspicionAfter: +s.suspicion.toFixed(2), caught: s.caught };

    // --- Replay reset: R after a catch restores clock, suspicion, posture.
    R.startShift(1);
    s.phase = 'playing'; s.suspicion = 0.99; s.player.x = 410; s.player.y = 302;
    s.panel = { posture: 'right', foldT: 1, folding: false };
    press('r');
    const replay = { phase: s.phase, clock: +s.clock.toFixed(2),
      suspicion: s.suspicion, posture: s.panel.posture,
      player: [s.player.x, s.player.y],
      machineA: [Math.round(s.machines[0].x), Math.round(s.machines[0].y)] };

    // --- Pause holds the clock; shift 2 mirrors, shift 3 starts folded right.
    R.startShift(1); goTo(300, 604);
    press('p'); const clockAtPause = s.clock; wait(1);
    const pause = { held: Math.abs(s.clock - clockAtPause) < 0.001, paused: s.paused };
    press('p');
    R.startShift(2);
    const shift2info = { mirror: s.shift.mirror, start: s.shift.start, exit: s.shift.exit };
    // Mirrored short route (x -> 1280-x) must also deliver.
    for (const [x, y] of [[870, 520], [870, 330], [968, 222], [720, 105],
                          [360, 105], [195, 158], [128, 238]]) goTo(x, y);
    const shift2 = { ...shift2info, ...stats() };
    R.startShift(3);
    const shift3info = { posture: s.panel.posture, speed: s.shift.speed };
    // Wall starts folded over the long way: take it without touching a pad.
    for (const [x, y] of [[420, 632], [760, 606], [1012, 636], [1012, 470],
                          [905, 428], [870, 322], [1010, 252], [1152, 238]]) goTo(x, y);
    const shift3 = { ...shift3info, ...stats() };

    return { sight, coneClip, shortRoute, longRoute, exposed, escape,
             replay, pause, shift2, shift3 };
  })()`);
  Object.assign(results, out);
  const z = (a) => Math.max(...a);
  check('sightShortCovered', z(out.sight.shortPocketWallLeft) === 0 && z(out.sight.shortPocketWallRight) > 0, out.sight);
  check('sightLongCovered', z(out.sight.longPocketWallRight) === 0 && z(out.sight.longPocketWallLeft) > 0, out.sight);
  check('coneClippedByPanel', !out.coneClip.coveredPlayerInCone && !out.coneClip.beyondPanelInCone, out.coneClip);
  check('shortRouteWins', out.shortRoute.phase === 'shiftDone' && out.shortRoute.route === 'SHORT GAP', out.shortRoute);
  check('longRouteWins', out.longRoute.phase === 'shiftDone' && out.longRoute.route === 'LONG WAY'
    && out.longRoute.folded.posture === 'right', out.longRoute);
  check('exposedCaught', out.exposed.phase === 'caught', out.exposed);
  check('escapeDrains', out.escape.phase === 'playing' && out.escape.suspicionAfter < 0.05
    && out.escape.peakBeforeEscape >= 0.35, out.escape);
  check('replayResets', out.replay.phase === 'ready' && out.replay.suspicion === 0
    && out.replay.posture === 'left' && out.replay.clock < 0.1, out.replay);
  check('pauseHolds', out.pause.held, out.pause);
  check('shift2MirroredWins', out.shift2.phase === 'shiftDone' && out.shift2.mirror, out.shift2);
  check('shift3Wins', out.shift3.phase === 'done' && out.shift3.posture === 'right', out.shift3);
  check('offlineNoIssues', b.issues.length === 0, b.issues.length);
} finally {
  await b.close();
}

// Packaging: screenshots within caps, game references nothing remote.
const shots = JSON.parse(readFileSync('shots.json'));
for (const { name } of shots) {
  const p = 'screenshots/' + name;
  check('shot:' + name, existsSync(p) && statSync(p).size <= 262144,
    existsSync(p) ? statSync(p).size : 'missing');
}
const html = readFileSync('game/index.html', 'utf8');
check('noRemoteRefs', !/https?:\/\//.test(html), 'index.html');
check('vendorPresent', existsSync('vendor/makefun-game.ts'), 'vendor/makefun-game.ts');
check('mainPresent', existsSync('main.ts'), 'main.ts');

console.log(JSON.stringify({ results, failures }, null, 2));
if (failures.length) process.exit(1);
