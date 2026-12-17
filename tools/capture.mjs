// capture.mjs — the four dossier screenshots, staged by playing the
// real game with real input (same map, same build, no presets):
//   01-cover      pump on, player in a pillar's shadow inside the mask,
//                 keeper cone cut by the pillar, tape + EXIT in frame
//   02-two-routes pump off at the fork: channel flooded, catwalk dry
//   03-near-miss  suspicion peaked and broke; keeper searching, bolt ring
//   04-escaped    the win card beside the boat after a real low-route run
// Run: node tools/capture.mjs

import { launchBrowser, steerTo, serveGame } from './cdp.mjs';
import { writeFileSync, statSync } from 'node:fs';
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
  writeFileSync(path, buf);
  const s = await snap();
  console.log(`${name}: ${statSync(path).size} bytes, state=${s.state}, `
    + `player=${s.player.x},${s.player.y}, pump=${s.pump.on ? 'on' : 'off'} `
    + `water=${s.pump.water}, banner=${s.banner}`);
  return s;
}

const ONLY = process.env.ONLY || '';
try {
  await browser.goto(server.url);
  await browser.viewport(1280, 800);

  // ---- 02 two routes first (fresh run, pump off) -------------------------
  if (!ONLY.includes('03')) {
  await go(360, 596);
  await go(392, 612);
  await browser.tap('KeyD', 120); // face east down the flooded channel
  // catwalk keeper heading west, away from the tape door
  await waitFor((v) => Math.abs(v.guards[1].y - 128) < 26 && v.guards[1].x > 520,
    30000, 'catwalk keeper westbound');
  await shot('02-two-routes.jpg');

  // ---- 01 cover: pump on, shadow edge, cone cut by pillar ----------------
  await reset();
  await go(360, 596);
  await go(380, 660);
  await browser.tap('KeyE'); // pump on: drain + mask + lamps
  await waitFor((v) => v.pump.water < 0.45, 9000, 'channel draining');
  await go(470, 540);
  await go(600, 445); // east edge of the hall pillar, in its shadow
  // hall keeper at the NW corner scanning east: cone meets the pillar
  await waitFor((v) => v.guards[0].x < 560 && v.guards[0].y < 395
    && Math.abs(v.guards[0].facing) < 0.55 && !v.guards[0].sees
    && v.pump.masked && v.player.light < 0.3,
    40000, 'cover staging');
  await shot('01-cover.jpg');
  }

  // ---- 03 near miss -------------------------------------------------------
  let staged = false;
  for (let attempt = 1; attempt <= 3 && !staged; attempt++) {
    await reset();
    await go(360, 596);
    await go(640, 392); // stand in the lamp light beside the top leg
    try {
      await waitFor((v) => v.guards[0].suspicion > 0.42 || v.state === 'caught',
        30000, 'suspicion peak');
    } catch { continue; }
    let s = await snap();
    console.log(`near-miss attempt ${attempt}: peak suspicion=${s.guards[0].suspicion} state=${s.state}`);
    if (s.state !== 'play') continue;
    await go(640, 525, { timeoutMs: 6000 }); // dive south out of the cone
    // bolt to the far side of the pillar while the keeper searches
    await browser.click(820, 430);
    await go(460, 560, { timeoutMs: 6000 });
    try {
      s = await waitFor((v) => v.state === 'play'
        && (v.banner || '').includes('NEAR MISS')
        && (v.guards[0].state === 'search' || v.guards[0].state === 'investigate'),
        12000, 'near-miss banner + searching');
      staged = true;
    } catch {
      const s2 = await snap();
      console.log(`near-miss attempt ${attempt} missed: banner=${s2.banner} `
        + `guard=${s2.guards[0].state} susp=${s2.guards[0].suspicion} nearMisses=${s2.stats.nearMisses}`);
    }
  }
  if (!staged) throw new Error('could not stage near-miss scene in 3 attempts');
  await shot('03-near-miss.jpg');

  // ---- 04 escaped: real low-route run -------------------------------------
  await reset();
  await go(360, 596);
  await go(380, 660);
  await browser.tap('KeyE');
  await waitFor((v) => v.pump.water < 0.3, 9000, 'channel drained');
  await go(700, 626);
  await go(960, 626);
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
  await waitFor((v) => v.state === 'escaped', 8000, 'escaped');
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
