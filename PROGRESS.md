# FLOATLINE — progress (Stealth R2 candidate)

Status: candidate complete, NOT submitted. Gates still open: blind A/B
benchmark (≥3/4 vs RETURN TO SENDER and the R1 51–100 samples) and
Alan + Dot exact-entry review on the same commit. Entry fee already paid
once for the account; no fee, signing or submission in the build session.

## What it is
One-screen top-down stealth in a flooding tide-gate pump station.
Pump on = low channel drains + footsteps masked inside the roar radius,
but the service lamps over that route switch on. Pump off = channel
flooded shut, dry route is the loud steel catwalk with shadow strips.
Take the red rescue tape (broadcast room), reach the cyan boat (EXIT,
locked until the tape). Two keepers: patrol → investigate last
seen/heard → search → return. Three thrown bolts pull a keeper to the
landing point. Light is physical: lamp pools and cones are clipped by
the same blockers that block sight; detection scales with light level.

## Proof (tools/verify.mjs, real input via Chrome DevTools)
24/24 checks pass: module unit checks (light on/off same spot, pillar
shadow vs lit floor, LOS behind/in front of pillar, cone edge in/out,
drawn cone clipped at pillar face, mask/steel/sneak noise radii);
input-driven (flooded channel blocks, pump drains + masks, lamp pool
lights player beyond mask, exit locked without tape, LOW route win
pump-on ~22s, retry clean, bolt investigation at exact landing,
near-miss climbs then drains after cover, standing in cone = caught +
auto-reset, HIGH route win pump-off sneak ~28s, viewports
1280×800/900×600/768×480/384×240 no overflow, fps 60 headless,
zero console/network errors).

## Screenshots (tools/capture.mjs, real runs, 1280×800 JPEG ≤256KiB)
01-cover pump on, player at pillar shadow edge, MASKED, cone cut by
pillar, tape + EXIT in frame · 02-two-routes pump off, channel flooded,
catwalk dry · 03-near-miss NEAR MISS banner + SEARCHING keeper, bolt
ring · 04-escaped card beside the boat, route stats. Thumbnail 384×240
keeps player / cones / tape / EXIT separable.

## Known weaknesses vs the brief
- One map only; replay depth is route choice + bolt timing, no variants.
- Keeper investigation walks straight at the last-seen point (no
  pathfinding); pillars can slow a keeper briefly.
- Audio is synthesized blips + pump noise; untested by ear.
- Cover shot: player sits at the pillar's south edge; cone is cut by
  the pillar but the keeper is mid-scan, not mid-chase.

## Still needed before exact-entry
Blind A/B benchmark; Alan + Dot review on the exact commit; public repo
creation after competition open (name in README badges:
tp2405wind/makefun-stealth-floatline) + About website/topic; transcript
bundle; kit check on the final commit with the bundle; submission
receipt before the R2 cutoff (07:00 VN 18/12/2026, target <06:00).
