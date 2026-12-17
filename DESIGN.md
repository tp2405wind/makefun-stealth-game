# FLOATLINE — design notes

1. **Mood / differentiator.** A tide-gate pump station at night, seen close
   from above: sodium lamps, blue-black floodwater, one red rescue tape, one
   cyan boat. The twist is one circuit: starting the pump drains the low
   route and its roar swallows your footsteps, but the same circuit switches
   on the service lamps over that route. You buy silence with light.
2. **Palette by role.** `--bg` blue-black water-dark; `--floor` wet concrete;
   `--steel` catwalk plate; `--sodium` warm lamp light; `--cone` guard
   vision (yellow, hard edge); `--tape` rescue red; `--exit` boat cyan;
   `--ink` HUD text; `--warn` near-miss orange; `--bad` searching red.
   One accent per meaning, never decoration.
3. **Typography.** System stack only (offline). HUD title 20px/800, objective
   16px/700, labels 13–15px/700 uppercase, hints 13px. Tabular numbers for
   the timer and percentages. In-world labels (MASKED, SEARCHING, NEAR MISS)
   sit next to the actor they describe, with a dark plate behind the text.
4. **Components.** One slim HUD strip (objective, pump state, water gauge,
   bolts, timer, eye meter), one hint strip, compact end card. No panels
   over the playfield during play; state lives on the floor and the actors.
5. **Layout.** Whole station on one screen so a screenshot tells the route:
   dark service tunnel west, steel catwalk north, machinery hall centre,
   floodable low channel south, broadcast room north-east (tape), boat dock
   south-east (EXIT). Two real routes to the tape, loop back to the boat.
6. **Depth.** Physical light: lamp pools and guard cones are clipped by the
   same blockers that block line of sight, so shadow is a place, not a tint.
   Floodwater has a level; draining is watched, not instant.
7. **Do / don't.** Do: hard-edged cones, outlined player in a bright rain
   coat, guard lamp + facing readable at thumbnail size. Don't: emoji icons,
   purple gradients, menu-first cover, HUD covering the floor, colour-only
   state (every state also has a word).
8. **Responsive.** Canvas 1280×800 logical, CSS-scaled to fit any viewport
   without cropping; keyboard + mouse primary, click-to-throw for bolts.
9. **Screenshot scenes.** 01 cover: pump on, player masked at a channel
   pillar, bolt clink pulling the channel keeper east, tape and EXIT in
   frame. 02: pump off at the fork, low channel flooded with its keeper
   wading, steel catwalk dry above — routes read from water, lamps and
   worn chevrons, never slogans painted on the floor. 03: visual near
   miss, keeper searching the glimpse point, player hidden behind the
   pillar, bodies separated. 04: escaped card clear of the boat, HUD
   objective flipped and clock frozen at the card time.
