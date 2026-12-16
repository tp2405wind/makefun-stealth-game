# RETURN TO SENDER

[![Make.fun competition](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![Make.fun rank](https://make.fun/badge/best-stealth-game-20261216-1200/tp2405wind/makefun-stealth-game/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![Make.fun reward](https://make.fun/badge/best-stealth-game-20261216-1200/tp2405wind/makefun-stealth-game/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

A paper stamp carries a postcard through a toy post office, unseen. Two
sorting machines sweep amber vision cones across the room. One folding
paper wall on a centre hinge can screen the **short gap** from Sorter-1 or
the **long way** from Sorter-2 — never both, and the dashed outline always
shows the posture you are not using. Wait for a machine's rhythm and dash
the short gap, or fold the wall at a FOLD pad and take the long way now.
Brushing a cone's edge raises suspicion slowly; standing in it gets you
returned to sender. Three shifts: the second mirrors the room, the third
quickens both machines. Every shift starts with the wall over the short
gap and the patrols frozen until the stamp first moves. Grade S is the
fold rank: fold the wall before you cross, take the shielded long way,
no suspicion peaks, no catches, under 12.5 seconds — a no-fold dash, a
short-gap run, or a fold made after crossing can deliver for an A, it
just cannot take S.

Open `game/index.html` directly, or run `node serve.ts` with Node 22.18+
and visit http://localhost:8080. No installation, build step or network.

## Controls

- WASD / arrows or click to move. Shift sneaks (slower, half suspicion).
- At a round FOLD pad: Q folds the wall over the short gap, E over the
  long way, F toggles. Clicking the pad while standing on it also folds.
- R restarts the shift, P pauses, M mutes. Enter advances after delivery.
- The HUD shows suspicion as segments plus a percentage, which gap the
  wall currently shields, and each machine's sweep rhythm — no state is
  carried by colour or sound alone.

## How it works

Simulation (`game/src/world.js`, `main.js`) is split from rendering
(`render.js`). Vision cones are ray-clipped against the same wall, cover
and folding-panel segments that block detection, so a cone never draws
through a wall that protects you. Machine patrols are triangle waves of
the shift clock, identical on every replay.

## Local checks

`node capture.mjs` refreshes the four screenshots from `shots.json`.
`node verify.mjs` plays both routes on all three shifts with real key
and pointer events (1-click no-fold cannot take S; the fold long way
takes S clean), checks seen/covered sight lines in both wall postures,
caught and escape behaviour, replay reset, pause blocking fold input,
wall push-out, the frozen opening clock, responsive layout with zero
scroll at 1280x800 / 900x600 / 768x480 / 384x240, offline loading and
packaging. Both use the
local Chromium in `browser.mjs`. See [DESIGN.md](DESIGN.md).
