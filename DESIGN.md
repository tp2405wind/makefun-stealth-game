# RETURN TO SENDER — design mini

1. Mood: a paper stamp sneaking a postcard through a toy post office at night;
   the one decision that matters is which way the folding paper wall leans.
2. Palette by role: ink-blue floor `--floor`, cream paper `--paper` (player,
   walls, panel), amber `--cone` only for machine vision/danger, teal
   `--exit` only for the way out, red `--stamp` only for postmarks/alerts,
   kraft `--kraft` for parcel cover. One accent per meaning, never decoration.
3. Typography: system stack, 5 steps (12/14/16/20/28), tabular numbers for
   time and meters, uppercase micro-labels for diegetic signs only.
4. Components: HUD meter with 10 segments + % text, fold-state chip naming
   the shielded gap, machine rhythm bars, fold pads labelled Q/E, signs
   SHORT GAP / LONG WAY, win panel with route + stats. States are shown by
   shape and text (? / !, segment count), never by colour alone.
5. Layout: HUD bar over a 1280x720 top-down room; 4px spacing scale;
   whole room always visible so both routes read in one frame. The page
   is a 100dvh flex column and the canvas width is capped by the height
   left after HUD + help, so nothing scrolls or clips at any size.
6. Depth: flat paper craft — offset shadows, perforated stamp edge, airmail
   stripe on walls, dashed ghost of the panel's other posture.
7. Do/don't: cones are clipped by the exact wall/panel that blocks
   detection; no emoji icons; no gradient wash; dashed lines mean "the
   other posture / route", solid means solid.
8. Responsive: HUD wraps and compacts under 980px (subtitle dropped,
   rhythm bars and meter shrink), title drops under 560px; keyboard +
   click-to-move (steers through the nearer gap, around the panel tip);
   prefers-reduced-motion removes bobbing/pulsing. Verified zero scroll
   with the full HUD visible at 1280x800, 900x600, 768x480 and 384x240.
9. Screenshot scene: cover shows player in the panel's shadow pocket, both
   machines + clipped cones, dashed other posture, teal exit slot — player,
   cover and exit identifiable at 768x480 and ~40% scale.

Contrast (measured, see PROGRESS.md): cream on ink HUD, amber on ink,
teal on ink, ink text on cream paper, red postmark on cream — all >=4.5:1
for text; cone amber is a translucent area fill, never text.
