// capture.mjs — the four dossier screenshots, staged by playing the
// real game with real input (same map, same build, no presets):
//   01-cover       the moment of raising the water at the wheel:
//                  float + seed, raised baffles, lamp-eye cone, the
//                  joined bridge and the preview of draining again
//   02-low-floor   LOW water: sunk baffles, fast open basin floor,
//                  the pump eye raking the route the float just took
//   03-bridge      HIGH water: mid-crossing on the exposed pontoon
//                  bridge under the bridge eye, garden in sight
//   04-delivered   the seed delivered: win card over the garden,
//                  route, time and near misses from the same run
// Also writes a before/after replay pair (same angle at the wheel,
// LOW then HIGH) to ../../review-shots for the review pack.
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

  // 01 cover: just raised the water, previewing the drain in both basins.
  await d.waitEye('pump-eye', (f) => f > 1.85 && f < 2.35, 'pump cone for cover');
  await shot(shotsDir, '01-cover.jpg');

  // 02 low floor: drain again and take the fast open route east.
  await browser.tap('Space');
  await browser.sleep(1150);
  await d.go(452, 668);
  await d.waitEye('pump-eye', (f) => f > 1.9 && f < 2.4, 'pump cone raking the floor');
  await shot(shotsDir, '02-low-floor.jpg');

  // 03 + 04: fresh run, HIGH, bridge crossing then the delivery.
  await d.reset();
  await d.flipAtWheel();
  await d.pumpHouseHigh();
  await d.go(764, 416);
  await d.waitEye('bridge-eye', (f) => f < 1.02 || f > 2.12, 'bridge eye at sweep edge');
  await d.go(868, 416, { tolerance: 10 });
  await d.waitFor((s) => s.seen > 0.25 && s.meter < 0.55, 12000, 'seen mid-bridge, meter rising');
  await shot(shotsDir, '03-bridge.jpg');
  await d.go(986, 416);
  const won = await d.toGarden();
  if (won.state !== 'won') throw new Error(`expected win, got ${JSON.stringify(won)}`);
  await browser.sleep(350);
  await shot(shotsDir, '04-delivered.jpg');

  if (browser.issues.length) throw new Error(`browser issues: ${browser.issues.join('; ')}`);
  console.log('capture done, no browser issues');
} finally {
  await browser.close();
  server.close();
}
