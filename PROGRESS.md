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
