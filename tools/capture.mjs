// capture.mjs — the four dossier screenshots, staged by playing the
// real game with real input (same map, same build, no presets):
//   01-cover      pump on, lamps lit, bolt clink east, channel keeper's
//                 cone cut by the pillar the player hides behind
//   02-two-routes pump off at the fork: channel flooded with its keeper
//                 wading it, steel catwalk dry above — the choice itself
//   03-near-miss  seen in the hall lamp, broke behind the pillar:
//                 NEAR MISS banner, keeper searching, bodies separated
//   04-escaped    clean win card clear of the boat after a real run with
//                 a visual near miss and a bolt lure in the stats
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
// Visual near miss: hide in the hall pillar's shadow, step into the lamp
// east of it until the keeper sees you, break back behind the pillar and
// let the meter drain. No bolt — the NEAR MISS is earned by sight alone.
async function hallNearMiss() {
  await go(250, 596);
  await go(360, 596);
  await go(420, 545, { timeoutMs: 10000 });
  await go(455, 572, { timeoutMs: 10000 });
  await waitFor((v) => v.guards[0].y > 520 && v.guards[0].x < 640
    && Math.cos(v.guards[0].facing) < -0.5, 30000, 'hall keeper bottom westbound');
  await go(562, 478); // pillar shadow
  await waitFor((v) => v.guards[0].y < 400 && v.guards[0].x > 500
    && v.guards[0].x < 600, 30000, 'hall keeper top leg start');
  await go(615, 385); // into the lamp, in his cone
  const peak = await waitFor((v) => v.guards[0].suspicion >= 0.48 || v.state === 'caught',
    15000, 'visual suspicion peak');
  if (peak.state !== 'play') throw new Error('caught during near-miss staging');
  await go(540, 500, { timeoutMs: 6000 }); // break sight behind the pillar
  return waitFor((v) => v.state === 'play' && v.stats.nearMisses >= 1
    && (v.banner || '').includes('NEAR MISS') && !v.guards[0].sees
    && Math.hypot(v.player.x - v.guards[0].x, v.player.y - v.guards[0].y) >= 40,
    10000, 'near miss counted, keeper searching, bodies separated');
}

try {
  await browser.goto(server.url);
  await browser.viewport(1280, 800);

  // ---- 02 two routes first (fresh run, pump off) -------------------------
  await go(250, 596);
  await go(400, 548);
  await browser.tap('KeyD', 120); // face east down the flooded channel
  await waitFor((v) => v.guards[1].x > 500 && v.guards[1].x < 860
    && v.guards[2].x > 560 && v.guards[2].x < 920
    && v.guards[2].state === 'patrol',
    40000, 'catwalk keeper on route, channel keeper wading');
  await shot('02-two-routes.jpg');

  // ---- 01 cover: pump on, keeper cone cut by the pillar ------------------
  let cover = false;
  for (let attempt = 1; attempt <= 3 && !cover; attempt++) {
    try {
      await reset();
      await toPump();
      await pumpOn();
      await go(470, 748);
      await go(570, 730); // south-west of the first pillar, inside the mask
      const s = await waitFor((v) => v.guards[2].state === 'patrol'
        && v.guards[2].x > 740
        && Math.cos(v.guards[2].facing) < -0.5 && !v.guards[2].sees
        && v.pump.masked,
        40000, 'keeper westbound, player masked behind pillar');
      console.log(`cover attempt ${attempt}: keeper=${s.guards[2].x},${s.guards[2].y} `
        + `player light=${s.player.light} masked=${s.pump.masked}`);
      cover = true;
    } catch (err) {
      console.log(`cover attempt ${attempt} missed: ${err.message.slice(0, 160)}`);
    }
  }
  if (!cover) throw new Error('could not stage cover scene in 3 attempts');
  await browser.click(900, 748); // bolt clink behind the keeper: the lure
  await browser.sleep(800);
  await shot('01-cover.jpg');

  // ---- 03 near miss -------------------------------------------------------
  let staged = false;
  for (let attempt = 1; attempt <= 3 && !staged; attempt++) {
    try {
      await reset();
      const s = await hallNearMiss();
      console.log(`near-miss attempt ${attempt}: banner=${s.banner} `
        + `guard=${s.guards[0].state} nearMisses=${s.stats.nearMisses} `
        + `player=${s.player.x},${s.player.y} keeper=${s.guards[0].x},${s.guards[0].y}`);
      staged = (s.banner || '').includes('NEAR MISS') && s.state === 'play' && !s.guards[0].sees;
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
      await hallNearMiss(); // visual near miss + spotted in the stats
      await go(420, 545, { timeoutMs: 10000 });
      await go(360, 596);
      await go(345, 645);
      await pumpOn();
      await go(470, 748);
      await go(570, 730); // hide south-west of the first pillar
      await waitFor((v) => v.guards[2].x > 740 && Math.cos(v.guards[2].facing) < -0.5,
        40000, 'channel keeper westbound south, in bolt earshot');
      await browser.click(900, 748); // lure him to the east end
      await waitFor((v) => v.guards[2].lastSeen && v.guards[2].lastSeen.x > 850
        && (v.guards[2].state === 'investigate' || v.guards[2].state === 'search'),
        8000, 'channel keeper lured to bolt');
      await go(675, 632, { sneak: true, timeoutMs: 12000 });
      await go(740, 672, { sneak: true, timeoutMs: 12000 });
      await go(800, 626, { sneak: true, timeoutMs: 12000 }); // hide north of the second pillar
      await go(740, 700, { sneak: true, timeoutMs: 16000 });
      await go(640, 752, { sneak: true, timeoutMs: 16000 }); // pillar south shadow
      await waitFor((v) => v.guards[2].state === 'patrol'
        && v.guards[2].x < 520 && Math.cos(v.guards[2].facing) < -0.5,
        40000, 'channel keeper westbound again (escape)');
      await go(780, 752, { sneak: true, timeoutMs: 16000 });
      await go(960, 748, { timeoutMs: 12000 });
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
      await go(1040, 700); // approach the boat from the west, low
      await go(1150, 730);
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
