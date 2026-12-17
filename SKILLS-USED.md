# Skills used — FLOATLINE (Stealth R2 + R3 fix)

Read before coding, applied as principles (own code throughout):

- `makefun-game-studio` — simulation split from rendering; explicit input
  action map; playtest with real input before screenshots; adversarial
  self-review on the committed candidate; vanilla canvas chosen over an
  engine because the entry is one offline screen.
- `makefun-design-system` — DESIGN.md mini first; tokens in `:root`;
  palette by role with one accent per meaning; type scale capped at five
  steps; no emoji icons; thumbnail + grayscale readability gate.
- `makefun-game-playtest` — criterion-1-first screenshots (actor, guards
  with cones, cover, objective, exit in every frame); cover is gameplay,
  never a menu; source split one job per file with names that say the job;
  HUD text sized to survive the contact sheet.

Brief: Alan/Astra diagnosis of RETURN TO SENDER (R1 #117/137) — pivot
concept and art, keep the old entry as baseline only. Rules checked against
the live kit (served level 208) and the public requirements endpoint for
best-stealth-game-20261216-1200 on 2026-12-17.

R3 fix session (2026-12-17, Alan + Dot review of 43961f7): re-read the
three skills above plus the official kit RULES/competition.yaml before
coding. Applied: adversarial playtest scenes as real-input verify checks
(unseen bolt ≠ near miss; visual near-miss recovery at four viewports;
straight low run caught across keeper phases; timed low + high routes
still win), criterion-1 screenshot staging (four distinct real-run
scenes, no floor slogans), HUD separation measured in the snapshot.
All code written in-session; no sample code copied.
