# FLOATWORKS

[![make.fun · best-stealth-game-20261216-1200](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/tp2405wind/makefun-stealth-game/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/tp2405wind/makefun-stealth-game/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

A one-screen stealth game for make.fun's best stealth game bounty.
A tiny float carries a seed through a toy pump station, past three
lamp-eyes whose vision cones sweep on learnable patrols. There is
no combat: break the cone behind cover and the detection meter
drains; let it fill and you are spotted.

The twist is one water wheel. It flips both basins at once:

- **Water HIGH** — floating baffles rise in the Pump House (cover,
  but a long S-detour) and the pontoon bridge joins in the Overflow
  Basin (a short crossing, fully exposed to the bridge eye).
- **Water LOW** — the baffles sink (a fast open basin floor with
  nowhere to hide) and the bridge splits, opening a covered island
  detour along the bottom.

Standing at the wheel previews the other state in both basins
(dashed outlines plus the HUD diagram), and the sluice gate shuts
behind you, locking the choice in for the Overflow. Neither state
is simply better: each is safer in one basin and harder in the
other.

Controls: WASD / arrows to drift, Space (or click the wheel) to
flip the water, R to retry. Deliver the seed to the Seed Garden.

Play locally: `node serve.ts` then open http://localhost:8080
Hand in: `MAKEFUN_OUTPUT_DIR=out node main.ts` writes game/,
screenshots/ and dossier.json. Verify: `node tools/verify.mjs`
drives the real game in headless Chrome with real keyboard input
(both water routes win, spotted -> retry, switch changes collision
and sight in both basins). Screenshots: `node tools/capture.mjs`.

Source layout: `game/src/config.js` tokens/tuning, `world.js` the
two-basin level, `sight.js` cones and line of sight, `sim.js`
simulation, `input.js` action map, `audio.js` cues, `render.js`
drawing, `main.js` boot/loop. `vendor/makefun-game.ts` is the
kit's copy, unchanged. MIT licensed (see LICENSE).
