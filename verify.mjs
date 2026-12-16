// RETURN TO SENDER playtest + packaging checks (round 3). Steers with
// real keyboard/pointer events and steps the simulation deterministically
// (manual mode): both routes on every shift, the 1-click no-fold exploit,
// detection, escape, replay, pause/fold blocking, wall push-out, the
// frozen opening clock, and responsive layout at four viewport sizes.
// Prints one JSON object; exits 1 on any failure.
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
  // --- Responsive: whole HUD, canvas and help inside the viewport,
  // zero page scroll, at desktop, judge-contact and thumbnail sizes.
  const layout = {};
  for (const [w, h] of [[1280, 800], [900, 600], [768, 480], [384, 240]]) {
    await b.resize(w, h);
    await b.open('');
    layout[`${w}x${h}`] = await b.js(`(() => {
      const de = document.documentElement;
      const rect = (id) => { const r = document.getElementById(id).getBoundingClientRect();
        return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
      const hudKids = [...document.getElementById('hud').children].map((el) => {
        const r = el.getBoundingClientRect();
        return [el.id || el.className, Math.round(r.left), Math.round(r.right), Math.round(r.bottom)];
      });
      return { inner: [innerWidth, innerHeight],
        scroll: [de.scrollWidth, de.scrollHeight],
        hud: rect('hud'), canvas: rect('game'), help: rect('help'), hudKids };
    })()`);
  }
  // Wider/taller font metrics than this machine's (round 2 wrapped the
  // Sound button to a second HUD row on the reviewer's Chromium and
  // pushed the canvas over the help line): layout must survive it.
  await b.resize(1280, 800);
  await b.open('');
  layout['1280x800-wide-font'] = await b.js(`(() => {
    const st = document.createElement('style');
    st.textContent = '#hud .title{font-size:20px;letter-spacing:.12em}'
      + '.stat{font-size:16px;letter-spacing:.14em}.stat b{font-size:20px}'
      + '#foldChip{font-size:18px;padding:9px 18px}.rhythm .r{font-size:16px}'
      + 'button{font-size:18px;padding:10px 22px;min-height:52px}'
      + '#help{font-size:17px;line-height:1.6}';
    document.head.appendChild(st);
    const de = document.documentElement;
    const rect = (id) => { const r = document.getElementById(id).getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
    const hudKids = [...document.getElementById('hud').children].map((el) => {
      const r = el.getBoundingClientRect();
      return [el.id || el.className, Math.round(r.left), Math.round(r.right), Math.round(r.bottom)];
    });
    return { inner: [innerWidth, innerHeight],
      scroll: [de.scrollWidth, de.scrollHeight],
      hud: rect('hud'), canvas: rect('game'), help: rect('help'), hudKids };
  })()`);
  results.layout = layout;
  for (const [size, m] of Object.entries(layout)) {
    const [w, h] = m.inner;
    check('layoutNoScroll:' + size, m.scroll[0] === w && m.scroll[1] === h, m.scroll);
    check('layoutCanvasInside:' + size,
      m.canvas[0] >= 0 && m.canvas[1] >= 0 && m.canvas[2] <= w && m.canvas[3] <= h, m.canvas);
    check('layoutHelpInside:' + size, m.help[3] <= h && m.help[2] <= w, m.help);
    check('layoutHudKidsInside:' + size,
      m.hudKids.every(([, l, r, bot]) => l >= 0 && r <= w && bot <= h), m.hudKids);
    // Canvas never overlaps HUD or help: clear air on both sides.
    check('layoutCanvasClearOfHud:' + size, m.canvas[1] >= m.hud[3], m);
    check('layoutCanvasClearOfHelp:' + size,
      m.help[3] === 0 || m.canvas[3] <= m.help[1] - 4, m);
  }
  // Desktop HUD stays on one row even with wide fonts.
  for (const size of ['1280x800', '1280x800-wide-font']) {
    const m = layout[size];
    check('layoutHudOneRow:' + size, m.hud[3] - m.hud[1] <= 84, m.hud);
  }

  await b.resize(1280, 800);
  await b.open('');
  const out = await b.js(`(() => {
    const R = window.__rts, s = R.state;
    s.manual = true;
    const DT = 1 / 30;
    const held = new Set();
    const setKeys = (want) => {
      for (const k of [...held]) if (!want.includes(k)) {
        held.delete(k); dispatchEvent(new KeyboardEvent('keyup', { key: k }));
      }
      for (const k of want) if (!held.has(k)) {
        held.add(k); dispatchEvent(new KeyboardEvent('keydown', { key: k }));
      }
    };
    const press = (k) => {
      dispatchEvent(new KeyboardEvent('keydown', { key: k }));
      dispatchEvent(new KeyboardEvent('keyup', { key: k }));
    };
    let maxSusp = 0;
    const step = () => { R.update(DT); maxSusp = Math.max(maxSusp, s.suspicion); };
    const goTo = (x, y, maxSteps = 1200, sneak = false) => {
      let n = 0;
      while (n < maxSteps && (s.phase === 'playing' || s.phase === 'ready')) {
        const dx = x - s.player.x, dy = y - s.player.y;
        if (Math.hypot(dx, dy) < 15) break;
        const want = [];
        if (dx > 9) want.push('d'); else if (dx < -9) want.push('a');
        if (dy > 9) want.push('s'); else if (dy < -9) want.push('w');
        if (sneak) want.push('Shift');
        setKeys(want); step(); n++;
      }
      setKeys([]);
    };
    const wait = (sec) => { setKeys([]); for (let i = 0; i < sec / DT; i++) step(); };
    const clickAt = (x, y) => {
      const r = document.getElementById('game').getBoundingClientRect();
      document.getElementById('game').dispatchEvent(new PointerEvent('pointerdown',
        { clientX: r.left + x * r.width / 1280, clientY: r.top + y * r.height / 720, bubbles: true }));
    };
    const runUntilEnd = (maxSec = 40) => {
      let n = 0;
      while ((s.phase === 'playing' || s.phase === 'ready') && n < maxSec / DT) { step(); n++; }
    };
    const stats = () => ({ phase: s.phase, route: s.route, time: +s.time.toFixed(1),
      folds: s.folds, peaks: s.peaks, caught: s.caught, maxSusp: +maxSusp.toFixed(2),
      grade: s.result ? s.result.grade : null,
      player: [Math.round(s.player.x), Math.round(s.player.y)] });
    const M = (shift, x) => shift === 2 ? 1280 - x : x;
    const shortRoute = (shift) => {
      R.startShift(shift); maxSusp = 0;
      for (const [x, y] of [[410,520],[410,330],[312,222],[470,178],[920,178],[1085,190],[1152,238]])
        goTo(M(shift, x), y);
      return stats();
    };
    const longFoldRoute = (shift) => {
      R.startShift(shift); maxSusp = 0;
      goTo(M(shift, 640), 452);
      const nearPad = s.nearPad;
      press('e'); wait(0.8);
      const folded = { nearPad, posture: s.panel.posture, folds: s.folds };
      goTo(M(shift, 1012), 620);
      let waited = 0;
      while (Math.max(...R.seenAt(M(shift, 1012), 470, s.panel.posture)) > 0 && waited < 12) {
        wait(0.25); waited += 0.25;
      }
      goTo(M(shift, 1012), 470, 1200, true);
      goTo(M(shift, 905), 428); goTo(M(shift, 870), 322);
      goTo(M(shift, 1010), 252); goTo(M(shift, 1152), 238);
      return { ...stats(), folded, waitedForTip: waited };
    };

    // --- Sight lines: same spot, both wall postures, at the cover clock.
    R.startShift(1); s.clock = 2.2; R.refreshWorld();
    const sight = {
      shortPocketWallLeft: R.seenAt(430, 318, 'left'),
      shortPocketWallRight: R.seenAt(430, 318, 'right'),
      longPocketWallRight: R.seenAt(820, 418, 'right'),
      longPocketWallLeft: R.seenAt(820, 418, 'left'),
    };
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
      beyondPanelInCone: inPoly(430, 395),
      machine: [Math.round(s.machines[0].x), Math.round(s.machines[0].y)] };

    // --- Opening clock frozen: patrols do not run before the first move.
    R.startShift(1); maxSusp = 0;
    const machineAtStart = [s.machines[0].x, s.machines[1].x];
    wait(2);
    const frozenClock = { clock: s.clock, phase: s.phase,
      machinesMoved: Math.abs(s.machines[0].x - machineAtStart[0]) +
        Math.abs(s.machines[1].x - machineAtStart[1]) };

    // --- Every shift: 1-click no-fold cannot take S; short is the fast
    // risky route; the fold long way is the clean S route.
    const shifts = {};
    for (const shift of [1, 2, 3]) {
      R.startShift(shift); maxSusp = 0;
      clickAt(s.shift.exit.x, s.shift.exit.y); runUntilEnd();
      const oneClick = stats();
      R.startShift(shift); maxSusp = 0;
      goTo(M(shift, 200), 604); wait(6);
      clickAt(s.shift.exit.x, s.shift.exit.y); runUntilEnd();
      const oneClickWait6 = stats();
      shifts['shift' + shift] = { oneClick, oneClickWait6,
        short: shortRoute(shift), longFold: longFoldRoute(shift) };
    }

    // --- Cheese routes (round 2 Dot repro): folding AFTER crossing,
    // or crossing the long way unfolded, must not take S.
    const cheese = {};
    for (const shift of [1, 2, 3]) {
      // Short gap first, then a meaningless fold at the top pad, then OUT.
      R.startShift(shift); maxSusp = 0;
      for (const [x, y] of [[410,520],[410,330],[312,222],[470,178],[640,268]])
        goTo(M(shift, x), y);
      press('e'); wait(0.8);
      for (const [x, y] of [[920,178],[1085,190],[1152,238]]) goTo(M(shift, x), y);
      const shortThenFold = stats();
      // Long way with no fold at all.
      R.startShift(shift); maxSusp = 0;
      for (const [x, y] of [[870,520],[870,400],[905,428],[870,322],[1010,252],[1152,238]])
        goTo(M(shift, x), y);
      const longNoFold = stats();
      cheese['shift' + shift] = { shortThenFold, longNoFold };
    }

    // --- Stand exposed in the unshielded short gap: must be caught.
    R.startShift(1);
    s.player.x = 640; s.player.y = 452; s.phase = 'playing'; R.refreshWorld();
    s.nearPad = true; press('e'); wait(0.8);
    s.player.x = 410; s.player.y = 302; s.suspicion = 0;
    let exposedSteps = 0;
    while (s.phase === 'playing' && exposedSteps < 30 / DT) { R.update(DT); exposedSteps++; }
    const exposed = { phase: s.phase, afterSeconds: +(exposedSteps * DT).toFixed(1),
      suspicion: +s.suspicion.toFixed(2), caught: s.caught };

    // --- Break line-of-sight early: suspicion drains, no catch.
    R.startShift(1);
    s.player.x = 640; s.player.y = 452; s.phase = 'playing'; R.refreshWorld();
    s.nearPad = true; press('e'); wait(0.8);
    s.player.x = 410; s.player.y = 302; s.suspicion = 0;
    let guard = 0;
    while (s.suspicion < 0.35 && s.phase === 'playing' && guard < 30 / DT) { R.update(DT); guard++; }
    const peakBeforeEscape = +s.suspicion.toFixed(2);
    goTo(410, 540);
    wait(2.5);
    const escape = { peakBeforeEscape, phase: s.phase,
      suspicionAfter: +s.suspicion.toFixed(2), caught: s.caught };

    // --- Replay reset.
    R.startShift(1);
    s.phase = 'playing'; s.suspicion = 0.99; s.player.x = 410; s.player.y = 302;
    s.panel = { posture: 'right', foldT: 1, folding: false };
    press('r');
    const replay = { phase: s.phase, clock: +s.clock.toFixed(2),
      suspicion: s.suspicion, posture: s.panel.posture,
      player: [s.player.x, s.player.y],
      machineA: [Math.round(s.machines[0].x), Math.round(s.machines[0].y)] };

    // --- Pause: clock held, fold keys and clicks queue nothing.
    R.startShift(1); maxSusp = 0;
    goTo(640, 452);
    press('p');
    const clockAtPause = s.clock;
    press('e'); press('f'); press('q');
    clickAt(1152, 238);
    wait(1);
    const pauseFold = { held: Math.abs(s.clock - clockAtPause) < 0.001,
      paused: s.paused, posture: s.panel.posture, folds: s.folds,
      targetQueued: s.target !== null };
    press('p'); press('e'); wait(0.8);
    pauseFold.afterResume = { posture: s.panel.posture, folds: s.folds };

    // --- Wall push-out: folding from the pad sweeps the panel through
    // the stamp; it must end clear of the wall and able to move.
    R.startShift(1); maxSusp = 0;
    goTo(640, 452);
    press('e'); wait(1.2);
    const seg = s.panelSeg;
    const ex = seg.x2 - seg.x1, ey = seg.y2 - seg.y1;
    const tt = Math.max(0, Math.min(1,
      ((s.player.x - seg.x1) * ex + (s.player.y - seg.y1) * ey) / (ex * ex + ey * ey)));
    const distToPanel = Math.hypot(s.player.x - (seg.x1 + ex * tt),
      s.player.y - (seg.y1 + ey * tt));
    const beforeMove = [s.player.x, s.player.y];
    goTo(640, 600);
    const pushOut = { distToPanel: +distToPanel.toFixed(1),
      playerAfterFold: beforeMove.map(Math.round),
      movedAway: Math.hypot(s.player.x - beforeMove[0], s.player.y - beforeMove[1]) > 60 };
    // Exact-on-segment probe: one update must step the stamp off the wall.
    R.startShift(1); s.phase = 'playing';
    s.panel = { posture: 'right', foldT: 1, folding: false };
    R.refreshWorld();
    s.player.x = (s.panelSeg.x1 + s.panelSeg.x2) / 2;
    s.player.y = (s.panelSeg.y1 + s.panelSeg.y2) / 2;
    R.update(DT);
    const seg2 = s.panelSeg;
    const ex2 = seg2.x2 - seg2.x1, ey2 = seg2.y2 - seg2.y1;
    const t2 = Math.max(0, Math.min(1,
      ((s.player.x - seg2.x1) * ex2 + (s.player.y - seg2.y1) * ey2) / (ex2 * ex2 + ey2 * ey2)));
    pushOut.exactOnWallDist = +Math.hypot(s.player.x - (seg2.x1 + ex2 * t2),
      s.player.y - (seg2.y1 + ey2 * t2)).toFixed(1);

    // --- Click-to-move slide: from the short pocket, one click to the
    // top-east corner must not grind to a halt on the panel edge.
    R.startShift(1); maxSusp = 0;
    goTo(410, 330);
    clickAt(1085, 190); runUntilEnd(25);
    const clickSlide = stats();

    return { sight, coneClip, frozenClock, shifts, cheese, exposed, escape,
             replay, pauseFold, pushOut, clickSlide };
  })()`);
  Object.assign(results, out);
  const z = (a) => Math.max(...a);
  check('sightShortCovered', z(out.sight.shortPocketWallLeft) === 0 && z(out.sight.shortPocketWallRight) > 0, out.sight);
  check('sightLongCovered', z(out.sight.longPocketWallRight) === 0 && z(out.sight.longPocketWallLeft) > 0, out.sight);
  check('coneClippedByPanel', !out.coneClip.coveredPlayerInCone && !out.coneClip.beyondPanelInCone, out.coneClip);
  check('openingClockFrozen', out.frozenClock.clock === 0 && out.frozenClock.machinesMoved === 0, out.frozenClock);
  for (const shift of [1, 2, 3]) {
    const sh = out.shifts['shift' + shift];
    check(`shift${shift}OneClickNoS`, sh.oneClick.folds === 0 && sh.oneClick.grade !== 'S', sh.oneClick);
    check(`shift${shift}OneClickWaitNoS`, sh.oneClickWait6.folds === 0 && sh.oneClickWait6.grade !== 'S', sh.oneClickWait6);
    check(`shift${shift}ShortRiskyNoS`, sh.short.route === 'SHORT GAP' && sh.short.folds === 0
      && sh.short.grade !== 'S', sh.short);
    check(`shift${shift}LongFoldS`, sh.longFold.route === 'LONG WAY' && sh.longFold.folds === 1
      && sh.longFold.peaks === 0 && sh.longFold.grade === 'S', sh.longFold);
    check(`shift${shift}ShortFasterOrRiskier`,
      sh.short.time < sh.longFold.time || sh.short.maxSusp > sh.longFold.maxSusp,
      { short: sh.short, longFold: sh.longFold });
  }
  for (const shift of [1, 2, 3]) {
    const cz = out.cheese['shift' + shift];
    check(`shift${shift}ShortThenFoldNoS`,
      cz.shortThenFold.route === 'SHORT GAP' && cz.shortThenFold.folds >= 1
        && cz.shortThenFold.grade !== 'S', cz.shortThenFold);
    check(`shift${shift}LongNoFoldNoS`,
      cz.longNoFold.folds === 0 && cz.longNoFold.grade !== 'S', cz.longNoFold);
  }
  check('exposedCaught', out.exposed.phase === 'caught', out.exposed);
  check('escapeDrains', out.escape.phase === 'playing' && out.escape.suspicionAfter < 0.05
    && out.escape.peakBeforeEscape >= 0.35, out.escape);
  check('replayResets', out.replay.phase === 'ready' && out.replay.suspicion === 0
    && out.replay.posture === 'left' && out.replay.clock < 0.1, out.replay);
  check('pauseBlocksFold', out.pauseFold.held && out.pauseFold.posture === 'left'
    && out.pauseFold.folds === 0 && !out.pauseFold.targetQueued
    && out.pauseFold.afterResume.posture === 'right' && out.pauseFold.afterResume.folds === 1,
    out.pauseFold);
  check('wallPushOut', out.pushOut.distToPanel >= 19 && out.pushOut.movedAway
    && out.pushOut.exactOnWallDist >= 19, out.pushOut);
  check('clickSlideReaches',
    Math.hypot(out.clickSlide.player[0] - 1085, out.clickSlide.player[1] - 190) < 30,
    out.clickSlide);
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
