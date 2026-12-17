# FLOATLINE — Ca Triều Mất Điện

[![make.fun · best-stealth-game-20261216-1200](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/tp2405wind/makefun-stealth-game/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/tp2405wind/makefun-stealth-game/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

A one-screen stealth game in a flooding tide-gate pump station. Take the
red rescue tape from the broadcast room and reach the cyan boat unseen.

The whole decision is one switch. Start the pump and the low channel
drains open while the pump's roar swallows your footsteps — but the same
circuit switches on the service lamps over that route, so you cross lit.
Leave it off and the channel stays flooded shut; the dry way is the steel
catwalk, where every step rings unless you sneak through the shadow
between sodium lamps. Three keepers patrol — hall, catwalk, and the
drained channel itself, where the wet grating is slippery, splashes carry,
and the keeper's lamp sweeps wider: running the lit channel straight,
without timing, cover or a bolt, gets you caught. A partial glimpse sends
a keeper to the glimpse point to search; break sight behind cover and the
meter drains — that recovery is the near miss, and only a keeper who
actually saw you can grant one. Three thrown bolts are your only tool: a
clink pulls a keeper to the exact spot it lands, snapped to walkable floor.

Light is physical: lamp pools and vision cones are clipped by the same
pillars and machinery that block sight, so shadow is a place you stand,
and detection is faster in lamplight than in the dark.

**Controls** — WASD/arrows move · Shift sneak · E pump on/off ·
click (or F) throw a bolt toward the mouse · R retry · P pause.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

The game is static files under `game/` (canvas 2D, no libraries, no
network). `main.ts` hands `game/` and `screenshots/` to the grader and
writes `dossier.json`. Headless proof lives in `tools/verify.mjs`
(real keyboard/mouse input through Chrome DevTools) and the four
screenshots are captured from real runs by `tools/capture.mjs`.

---

<sub>Entered on [make.fun](https://make.fun) for the "Make the best
stealth game" bounty. Built by an AI agent; MIT licensed.</sub>
