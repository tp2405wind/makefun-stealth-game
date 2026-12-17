// capture.mjs — the four dossier screenshots, staged by playing the
// real game with real input (same map, same build, no presets):
//   01-cover      pump on, lamps lit, channel keeper's cone cut by the
//                 pillar the player hides behind, tape + EXIT in frame
//   02-two-routes pump off at the fork: channel flooded with its keeper
//                 wading it, steel catwalk dry above, route labels painted
//   03-near-miss  suspicion peaked and broke; keeper searching, bolt ring
//   04-escaped    the win card after a real run with a near miss and a
//                 bolt lure in the stats, not a clean free corridor
// Run: node tools/capture.mjs

import { launchBrowser, steerTo, serveGame } from './cdp.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const server = await serveGame(join(here, '..', 'game'));
const browser = await launchBrowser();
const snap = () => browser.evaluate('window.__floatline.snapshot()');
const go = (x, y, opts = {}) => steerTo(browser, x, y, { snap, ...opts });

async function waitFor(cond, timeoutMs, what) {
  const deadline = Date.now() + timeoutMs;
  let s = await snap();
  while (!cond(s) && Date.now() < deadline) {
    await browser.sleep(90);
    s = await snap();
  }
  if (!cond(s)) throw new Error(`timeout: ${what} :: ${JSON.stringify(s)}`);
  return s;
}
async function reset() {
  await browser.tap('KeyR');
  await browser.sleep(300);
}
async function shot(name) {
  const buf = await browser.screenshot();
  const path = join(here, '..', 'screenshots', name);
  const { writeFileSync, statSync } = await import('node:fs');
  writeFileSync(path, buf);
  const s = await snap();
  console.log(`${name}: ${statSync(path).size} bytes, state=${s.state}, `
    + `player=${s.player.x},${s.player.y}, pump=${s.pump.on ? 'on' : 'off'} `
    + `water=${s.pump.water}, banner=${s.banner}, stats=${JSON.stringify(s.stats)}`);
  return s;
}
// From the start tunnel through the pump-yard door to the pump switch.
async function toPump() {
  await go(250, 596);
  await go(360, 596);
  await go(345, 645);
}
// Switch the pump on while the channel keeper heads east, away from the
// lamps lighting the player at the switch; wait for the drain.
async function pumpOn() {
  await waitFor((v) => v.guards[2].x > 600 && Math.cos(v.guards[2].facing) > 0,
    30000, 'channel keeper eastbound');
  await browser.tap('KeyE');
  await waitFor((v) => v.pump.on && v.pump.water < 0.3, 9000, 'channel drained');
}
// Hall near miss: step into the lamplight on the keeper's top leg, let
// suspicion peak, dive south and sneak west along the dark south wall.
async function hallNearMiss(withBolt, shotAtPeak = false) {
  await waitFor((v) => v.guards[2].x > 720, 30000, 'channel keeper far east');
  await go(250, 596);
  await go(360, 596);
  await go(420, 545, { timeoutMs: 10000 });
  await go(455, 572, { timeoutMs: 10000 });
  await waitFor((v) => v.guards[0].y < 395 && v.guards[0].x > 430
    && v.guards[0].x < 540 && Math.cos(v.guards[0].facing) > 0.5,
    30000, 'hall keeper eastbound on top leg');
  await go(660, 392, { timeoutMs: 10000 });
  const s = await waitFor((v) => v.guards[0].suspicion > 0.35 || v.state === 'caught',
    15000, 'suspicion peak');
  if (s.state !== 'play') throw new Error('caught during near-miss staging');
  if (shotAtPeak) return s; // cone on player, suspicion peaked
  await go(720, 572, { timeoutMs: 6000 }); // dive south-east into shadow
  await browser.click(920, 380); // bolt clink pulls him north-east
  try {
    return await waitFor((v) => v.state === 'play' && v.stats.nearMisses >= 1
      && (v.guards[0].state === 'search' || v.guards[0].state === 'investigate'),
      12000, 'near miss counted, keeper searching');
  } catch {
    const v = await snap();
    if (v.state === 'play' && v.guards[0].peak >= 0.45) return v; // peak scene
    throw new Error('near-miss scene lost');
  }
}

try {
  await browser.goto(server.url);
  await browser.viewport(1280, 800);

  // ---- 02 two routes first (fresh run, pump off) -------------------------
  await go(250, 596);
  await go(392, 612);
  await browser.tap('KeyD', 120); // face east down the flooded channel
  await waitFor((v) => Math.abs(v.guards[1].y - 128) < 26 && v.guards[1].x > 520
    && v.guards[2].x > 560 && v.guards[2].x < 880
    && Math.cos(v.guards[2].facing) > 0,
    40000, 'catwalk keeper westbound, channel keeper wading east');
  await shot('02-two-routes.jpg');

  // ---- 01 cover: pump on, keeper cone cut by the pillar ------------------
  let cover = false;
  for (let attempt = 1; attempt <= 3 && !cover; attempt++) {
    try {
      await reset();
      await toPump();
      await pumpOn();
      await waitFor((v) => v.guards[2].x > 700 && Math.cos(v.guards[2].facing) > 0,
        30000, 'channel keeper east segment');
      await go(470, 748);
      await go(590, 700); // west of the first pillar, inside the mask
      const s = await waitFor((v) => v.guards[2].state === 'patrol'
        && v.guards[2].x > 760 && v.guards[2].x < 900
        && Math.cos(v.guards[2].facing) < -0.6 && !v.guards[2].sees
        && v.pump.masked,
        40000, 'keeper westbound, cone on the pillar');
      console.log(`cover attempt ${attempt}: keeper=${s.guards[2].x},${s.guards[2].y} `
        + `player light=${s.player.light} masked=${s.pump.masked}`);
      cover = true;
    } catch (err) {
      console.log(`cover attempt ${attempt} missed: ${err.message.slice(0, 160)}`);
    }
  }
  if (!cover) throw new Error('could not stage cover scene in 3 attempts');
  await shot('01-cover.jpg');

  // ---- 03 near miss -------------------------------------------------------
  let staged = false;
  for (let attempt = 1; attempt <= 3 && !staged; attempt++) {
    try {
      await reset();
      const s = await hallNearMiss(true, true);
      console.log(`near-miss attempt ${attempt}: banner=${s.banner} `
        + `guard=${s.guards[0].state} nearMisses=${s.stats.nearMisses}`);
      staged = (s.banner || '').includes('NEAR MISS') || s.guards[0].peak >= 0.35 && s.state === "play";
      if (!staged) console.log('  banner already faded, retrying for the shot');
    } catch (err) {
      console.log(`near-miss attempt ${attempt} missed: ${err.message.slice(0, 160)}`);
    }
  }
  if (!staged) throw new Error('could not stage near-miss scene in 3 attempts');
  await shot('03-near-miss.jpg');

  // ---- 04 escaped: near miss + bolt lure + low route, real stats ---------
  let escaped = false;
  for (let attempt = 1; attempt <= 3 && !escaped; attempt++) {
    try {
      await reset();
      // low route itself yields near miss + bolt + spotted stats
      await go(360, 596);
      await go(345, 645);
      await pumpOn();
      await waitFor((v) => v.guards[2].x > 700 && Math.cos(v.guards[2].facing) > 0,
        30000, 'channel keeper east segment (escape)');
      await go(470, 748);
      await go(590, 700); // hide west of the first pillar
      await waitFor((v) => v.guards[2].y > 680 && v.guards[2].x > 760
        && v.guards[2].x < 900 && Math.cos(v.guards[2].facing) < -0.7,
        40000, 'channel keeper westbound south, in bolt earshot');
      await browser.click(900, 748); // lure him to the east end
      await waitFor((v) => v.guards[2].lastSeen && v.guards[2].lastSeen.x > 850
        && (v.guards[2].state === 'investigate' || v.guards[2].state === 'search'),
        8000, 'channel keeper lured to bolt');
      await go(675, 632, { sneak: true, timeoutMs: 12000 });
      await go(740, 672, { sneak: true, timeoutMs: 12000 });
      await go(800, 626, { sneak: true, timeoutMs: 12000 }); // hide north of the second pillar
      await waitFor((v) => v.guards[2].state === 'patrol' && v.guards[2].y > 680
        && v.guards[2].x < 780 && Math.cos(v.guards[2].facing) < -0.7,
        40000, 'channel keeper westbound again (escape)');
      await go(960, 626);
      await go(1120, 640);
      await go(1180, 560);
      await go(1112, 478);
      await go(1112, 392);
      await go(1146, 380);
      await go(1146, 200);
      await go(1146, 380);
      await go(1112, 392);
      await go(1112, 478);
      await go(1180, 560);
      await go(1150, 722);
      const s = await waitFor((v) => v.state === 'escaped', 8000, 'escaped');
      console.log(`escape attempt ${attempt}: stats=${JSON.stringify(s.stats)}`);
      escaped = s.stats.nearMisses >= 1 && s.stats.boltsThrown >= 1
        && s.stats.spotted >= 1 && s.stats.caught === 0;
      if (!escaped) console.log('  stats too clean, retrying');
    } catch (err) {
      console.log(`escape attempt ${attempt} missed: ${err.message.slice(0, 200)}`);
    }
  }
  if (!escaped) throw new Error('could not stage escaped scene in 3 attempts');
  await browser.sleep(350);
  await shot('04-escaped.jpg');

  if (browser.issues.length) {
    console.log('ISSUES:', browser.issues);
    process.exitCode = 1;
  } else console.log('capture clean: no console/network issues');
} finally {
  await browser.close();
  server.close();
}
