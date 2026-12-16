# RETURN TO SENDER — build notes

- Design: Astra prompt RETURN TO SENDER (folding paper wall, two routes,
  suspicion meter). One room, three shifts (mirror, then faster + wall
  pre-folded) so the fold decision is the whole game.
- Classic scripts in dependency order (world, audio, render, main) so the
  game opens from file:// as well as over HTTP; ES modules are CORS-blocked
  on file:// in Chrome.
- Cones are ray-clipped against the same segments that block detection
  (world.js `conePolygon` / `seenStrength` share `sightSegments`).
- Contrast measured: cream/ink 15.15, amber/HUD 7.29, teal/ink 10.19,
  ink/paper 13.85, postmark red/paper 5.13, secondary/HUD 9.88,
  cream/floor 10.17 — all text pairs >= 4.5:1.
- Playtest (verify.mjs, real key events, deterministic stepping):
  short gap 9.2s / 0 folds / 0 suspicion peaks; long way 11.5s / 1 fold /
  0 peaks; shift 2 mirrored short route 9.2s; shift 3 long way 9.4s.
  Standing exposed in the unshielded gap: caught in 1.4s. Breaking
  line-of-sight at 36% suspicion: drains to 0, no catch. Same pocket
  seen with the wall folded away (strength 0.60 short / 0.54 long),
  covered (0) with the wall folded over it; cone polygon excludes the
  covered player and the floor beyond the panel. Replay (R) resets clock,
  suspicion, posture and machine pose; pause holds the clock; no network
  requests with offline emulation.
- Screenshots: deterministic ?shot= states, 1280x800 JPEG, cover checked
  at 768x480 and 40% (512px): stamp, panel, both cones, OUT slot and gap
  signs still readable.
- Round 2 (Alan+Dot review fixes): responsive 100dvh layout, zero scroll
  at 1280x800 / 900x600 / 768x480 / 384x240 with the full HUD (both
  rhythm bars, suspicion, wall state, caught, Pause, Sound) inside the
  viewport; intro box lines shortened so nothing overflows its frame.
  Balance: patrol clock frozen until the first move; every shift starts
  wall-over-short-gap; Sorter-1 lane/sweep/cone strengthened and a parcel
  shelf forces the top run east through its sweep; grade S requires a
  fold. Measured (verify.mjs): 1-click no-fold = A/A/A (max suspicion
  0 / 0.35 / 0.37, never S, also after a 6s wait); short route
  9.8/8.4/8.2s with peaks or suspicion 0.52/0.19/0.36, grade A; long
  fold route 10.6/9.9/11.0s, 1 fold, 0 peaks, grade S on all shifts.
  Pause queues no fold/click; a wall folding onto the stamp pushes it
  clear (>=19px from the panel, exact-on-wall probe steps off 20px);
  click-to-move steers through the nearer gap and around the panel tip;
  cone rays 42 -> 120 close the thin cover-edge gap.

- Round 3 (Alan+Dot round-2 review fixes): canvas is sized by the real
  remaining stage height (absolute inset + max-width/height), never by a
  guessed HUD+help constant, so no font metrics can push it over the
  help line; desktop HUD is one nowrap row with a shrinkable meter and
  slack to spare; <=420px hides help + rhythm bars so the playfield
  grows (384x240 canvas 288x163, was ~121x69). verify.mjs now requires
  scroll exactly equal to the viewport, canvas clear of HUD and help,
  one-row desktop HUD, and repeats 1280x800 under injected wide/tall
  font metrics. Grade S now requires folding before the first divider
  crossing and crossing the long way while the wall shields it: Dot's
  short-gap-then-meaningless-fold cheese measures A/A/A (9.8/9.2/9.1s,
  1 fold), long way unfolded A (caught on shift 1 at this timing),
  long fold route still S 10.6/9.9/11.0s on all shifts.
