// capture.mjs — the four dossier screenshots, staged by playing the
// real game with real input (same map, same build, no presets), each
// with a different composition:
//   01-cover        zoomed camera (768x600 small-viewport view):
//                   mid-bridge under the bridge eye, meter rising,
//                   alert badge up — the stealth moment, close
//   02-low-screens  LOW water wide: reed screens standing in the
//                   Overflow, island detour, garden eye raking cover
//   03-high-detour  HIGH water wide: raised baffles, the S-detour,
//                   pump eye cone across the middle column
//   04-delivered    the seed delivered: win card over the garden,
//                   route, time and near misses from the same run
// Also writes a before/after replay pair (same angle at the wheel,
// LOW then HIGH) and a 384x240 thumbnail proof to ../../review-shots.
// Run: node tools/capture.mjs

import { launchBrowser, serveGame } from './cdp.mjs';
import { makeDriver } from './routes.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { writeFileSync, statSync, mkdirSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const shotsDir = join(here, '..', 'screenshots');
const reviewDir = join(here, '..', '..', 'review-shots');
mkdirSync(reviewDir, { recursive: true });
const server = await serveGame(join(here, '..', 'game'));
const browser = await launchBrowser();
const d = makeDriver(browser);

async function shot(dir, name) {
  const buf = await browser.screenshot();
  writeFileSync(join(dir, name), buf);
  const s = await d.snap();
  console.log(`${name}: ${statSync(join(dir, name)).size} bytes, state=${s.state}, `
    + `player=${s.player.x},${s.player.y}, water=${s.water}, meter=${s.meter}, `
    + `banner="${s.banner}", stats=${JSON.stringify(s.stats)}`);
  return s;
}

try {
  await browser.goto(server.url);

  // Replay pair, same angle: at the wheel, LOW preview then HIGH.
  await d.go(248, 606);
  await d.waitEye('pump-eye', (f) => f > 1.9 && f < 2.3, 'pump cone across the baffles');
  await shot(reviewDir, 'replay-before-low.jpg');
  await browser.tap('Space');
  await browser.sleep(1150);
  await shot(reviewDir, 'replay-after-high.jpg');

  // 03 HIGH detour: up the middle column while the pump eye sweeps.
  await d.go(250, 696);
  await d.go(338, 696);
  await d.waitEyeFalling('pump-eye', 1.6, 'pump eye sweeping away');
  await d.go(338, 300);
  await d.waitEye('pump-eye', (f) => f > 1.95 && f < 2.1, 'pump cone across the S');
  await shot(shotsDir, '03-high-detour.jpg');
  await d.go(505, 295);
  await d.go(560, 395);
  await d.go(712, 412);

  // 01 cover: zoomed small-viewport camera on the exposed bridge.
  await d.go(764, 416);
  await d.waitEye('bridge-eye', (f) => f < 1.02 || f > 2.12, 'bridge eye at sweep edge');
  await d.waitFor((s) => s.banner === '', 8000, 'sluice banner expired');
  await browser.viewport(768, 600);
  await d.go(868, 416, { tolerance: 10 });
  await d.waitFor((s) => s.seen > 0.25 && s.meter > 0.18 && s.meter < 0.42,
    12000, 'seen mid-bridge, meter rising');
  await shot(shotsDir, '01-cover.jpg');
  await browser.viewport(1280, 800);

  // 04 delivered: a clean HIGH run on the sweep-edge timing
  // (the cover moment above is the cone-centre staging).
  await d.reset();
  await d.flipAtWheel();
  await d.pumpHouseHigh();
  await d.overflowHigh();
  const won = await d.toGarden();
  if (won.state !== 'won') throw new Error(`expected win, got ${JSON.stringify(won)}`);
  await browser.sleep(350);
  await shot(shotsDir, '04-delivered.jpg');

  // 02 LOW screens: fresh run, island detour under standing screens.
  await d.reset();
  await d.pumpHouseLow();
  await d.go(760, 624);
  await d.go(950, 624);
  await d.waitEye('garden-eye', (f) => f > -2.55 && f < -2.25,
    'garden cone raking the reed screens');
  await shot(shotsDir, '02-low-screens.jpg');

  // Thumbnail proof: 384x240 camera view with the opening banner.
  await browser.viewport(384, 240);
  await browser.goto(server.url);
  await browser.sleep(500);
  await shot(reviewDir, 'thumb-384x240.jpg');
  await browser.viewport(1280, 800);

  if (browser.issues.length) throw new Error(`browser issues: ${browser.issues.join('; ')}`);
  console.log('capture done, no browser issues');
} finally {
  await browser.close();
  server.close();
}
