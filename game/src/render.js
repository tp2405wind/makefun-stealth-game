// render.js — draws FLOATWORKS from simulation state only.
// Big toy shapes, one navy outline weight, labels readable when the
// cover shrinks: the float and seed, lamp-eyes with clipped cones,
// cover, the water state in both basins, and the garden exit.

import { TOKENS as T, VIEW, TUNING } from './config.js';
import {
  BOUNDS, SWITCH, GARDEN, SLUICE, CRATES, BAFFLES, CHANNEL, BRIDGE,
  ISLANDS, REEDS, REED_SCREENS, EYES, sightBlockers,
} from './world.js';
import { conePolygon } from './sight.js';
import { nearSwitch } from './sim.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function box(ctx, r, fill, stroke = T.ink, lw = 3, radius = 8) {
  rr(ctx, r.x, r.y, r.w, r.h, radius);
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function label(ctx, text, x, y, size, colour, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour; ctx.fillText(text, x, y);
}
function sprout(ctx, x, y, s) {
  ctx.strokeStyle = T.leafDeep; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x, y - 10 * s, x, y - 16 * s); ctx.stroke();
  ctx.fillStyle = T.leaf;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + dir * 8 * s, y - 18 * s, 9 * s, 5 * s, dir * -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}
function droplet(ctx, x, y, s, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y - 11 * s);
  ctx.quadraticCurveTo(x + 8 * s, y + 2 * s, x + 6 * s, y + 6 * s);
  ctx.quadraticCurveTo(x, y + 12 * s, x - 6 * s, y + 6 * s);
  ctx.quadraticCurveTo(x - 8 * s, y + 2 * s, x, y - 11 * s);
  ctx.fill();
}

function drawFloor(ctx, game) {
  ctx.fillStyle = T.cream; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Basin tints: warm pump house west, cool overflow east.
  ctx.fillStyle = '#e2cb96'; ctx.fillRect(BOUNDS.x, BOUNDS.y, 600, BOUNDS.h);
  ctx.fillStyle = '#9fc9c2'; ctx.fillRect(656, BOUNDS.y, 600, BOUNDS.h);
  // High water washes the pump-house floor; low leaves it dry.
  ctx.fillStyle = `rgba(15,94,117,${0.16 + game.waterLevel * 0.36})`;
  ctx.fillRect(BOUNDS.x, BOUNDS.y, 600, BOUNDS.h);
  ctx.fillStyle = `rgba(15,94,117,${0.22 + game.waterLevel * 0.26})`;
  ctx.fillRect(656, BOUNDS.y, 600, BOUNDS.h);
  // Tile grid, quiet under everything.
  ctx.strokeStyle = 'rgba(23,58,77,0.16)'; ctx.lineWidth = 1;
  for (let x = BOUNDS.x; x <= BOUNDS.x + BOUNDS.w; x += 56) {
    ctx.beginPath(); ctx.moveTo(x, BOUNDS.y); ctx.lineTo(x, BOUNDS.y + BOUNDS.h); ctx.stroke();
  }
  for (let y = BOUNDS.y; y <= BOUNDS.y + BOUNDS.h; y += 56) {
    ctx.beginPath(); ctx.moveTo(BOUNDS.x, y); ctx.lineTo(BOUNDS.x + BOUNDS.w, y); ctx.stroke();
  }
  // Low-water channel along the pump-house floor: the fast open route.
  ctx.fillStyle = 'rgba(15,94,117,0.30)';
  rr(ctx, 40, 612, 560, 104, 18); ctx.fill();
  // Outer wall.
  ctx.strokeStyle = T.ink; ctx.lineWidth = 5;
  ctx.strokeRect(BOUNDS.x, BOUNDS.y, BOUNDS.w, BOUNDS.h);
}

function drawChannel(ctx, game) {
  box(ctx, CHANNEL, T.waterDeep, T.ink, 3, 4);
  ctx.strokeStyle = 'rgba(191,230,234,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let y = 140; y < 720; y += 64) {
    ctx.beginPath(); ctx.moveTo(CHANNEL.x + 16, y);
    ctx.quadraticCurveTo(CHANNEL.x + 50, y - 10, CHANNEL.x + 84, y); ctx.stroke();
  }
  const high = game.water === 'high';
  if (high) {
    // Joined pontoon bridge: planks straight across the deep channel.
    box(ctx, BRIDGE, '#e8b06a', T.ink, 3, 6);
    ctx.strokeStyle = 'rgba(23,58,77,0.45)'; ctx.lineWidth = 3;
    for (let x = BRIDGE.x + 20; x < BRIDGE.x + BRIDGE.w; x += 20) {
      ctx.beginPath(); ctx.moveTo(x, BRIDGE.y + 4); ctx.lineTo(x, BRIDGE.y + BRIDGE.h - 4); ctx.stroke();
    }
    label(ctx, 'PONTOON', BRIDGE.x + 50, BRIDGE.y - 38, 15, T.white, 'center');
    label(ctx, 'BRIDGE', BRIDGE.x + 50, BRIDGE.y - 18, 15, T.white, 'center');
    // Islands drowned: pale outlines under the surface.
    ctx.setLineDash([7, 6]); ctx.strokeStyle = 'rgba(255,253,246,0.8)'; ctx.lineWidth = 3;
    rr(ctx, ISLANDS.x + 6, ISLANDS.y + 6, ISLANDS.w - 12, ISLANDS.h - 12, 14); ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Split bridge: two pontoon halves drifted apart, gap is deep.
    box(ctx, { x: BRIDGE.x - 6, y: BRIDGE.y - 26, w: 58, h: 40 }, '#e8b06a', T.ink, 3, 8);
    box(ctx, { x: BRIDGE.x + 48, y: BRIDGE.y + 50, w: 58, h: 40 }, '#e8b06a', T.ink, 3, 8);
    label(ctx, 'BRIDGE', BRIDGE.x + 50, BRIDGE.y - 62, 15, T.white, 'center');
    label(ctx, 'SPLIT', BRIDGE.x + 50, BRIDGE.y - 42, 15, T.white, 'center');
    // Stepping islands along the bottom, with reed cover.
    for (let i = 0; i < 3; i++) {
      const cx = ISLANDS.x + 20 + i * 32, cy = ISLANDS.y + 32;
      ctx.beginPath(); ctx.ellipse(cx, cy, 24, 30, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#cfe3a8'; ctx.fill();
      ctx.strokeStyle = T.ink; ctx.lineWidth = 3; ctx.stroke();
    }
    label(ctx, 'ISLAND', ISLANDS.x + 50, ISLANDS.y - 36, 15, T.white, 'center');
    label(ctx, 'DETOUR', ISLANDS.x + 50, ISLANDS.y - 16, 15, T.white, 'center');
  }
}

function drawBaffles(ctx, game) {
  const high = game.water === 'high';
  for (const b of BAFFLES) {
    if (high) {
      const lift = game.waterLevel;
      box(ctx, b, T.white, T.ink, 4, 10);
      ctx.save(); rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.clip();
      ctx.fillStyle = T.water;
      for (let y = b.y - 20; y < b.y + b.h; y += 44) ctx.fillRect(b.x, y, b.w, 20);
      ctx.fillStyle = `rgba(15,94,117,${0.35 * (1 - lift)})`;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.restore();
      // Float drums top and bottom say "this wall floats".
      for (const cy of [b.y + 16, b.y + b.h - 16]) {
        ctx.beginPath(); ctx.arc(b.x + b.w / 2, cy, 12, 0, Math.PI * 2);
        ctx.fillStyle = T.coral; ctx.fill();
        ctx.strokeStyle = T.ink; ctx.lineWidth = 3; ctx.stroke();
      }
    } else {
      ctx.setLineDash([8, 6]); ctx.strokeStyle = T.waterDeep; ctx.lineWidth = 3;
      rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(27,138,158,0.18)';
      rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
    }
  }
}

function drawPreviewGhosts(ctx, game) {
  // Standing at the wheel previews the OTHER state in BOTH basins:
  // dashed coral outlines of what would rise, sink, join or split.
  if (!nearSwitch(game) || game.sluiceShut || game.state !== 'play') return;
  ctx.setLineDash([9, 6]); ctx.strokeStyle = T.coralDeep; ctx.lineWidth = 4;
  if (game.water === 'low') {
    for (const b of BAFFLES) { rr(ctx, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 12); ctx.stroke(); }
    for (const r of REED_SCREENS) { rr(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 12); ctx.stroke(); }
    rr(ctx, BRIDGE.x - 5, BRIDGE.y - 5, BRIDGE.w + 10, BRIDGE.h + 10, 10); ctx.stroke();
    label(ctx, 'HIGH: baffles rise', 303, 522, 16, T.coralDeep, 'center');
    label(ctx, 'HIGH: bridge joins, screens drown', BRIDGE.x + 50, BRIDGE.y + BRIDGE.h + 22, 16, T.coralDeep, 'center');
  } else {
    for (const b of BAFFLES) { rr(ctx, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 12); ctx.stroke(); }
    for (const r of REED_SCREENS) { rr(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 12); ctx.stroke(); }
    rr(ctx, ISLANDS.x - 5, ISLANDS.y - 5, ISLANDS.w + 10, ISLANDS.h + 10, 12); ctx.stroke();
    label(ctx, 'LOW: baffles sink', 303, 522, 16, T.coralDeep, 'center');
    label(ctx, 'LOW: islands open, screens stand', ISLANDS.x + 50, ISLANDS.y - 38, 16, T.coralDeep, 'center');
  }
  ctx.setLineDash([]);
}

function drawCover(ctx) {
  for (const c of CRATES) {
    box(ctx, c, '#c9823e', T.ink, 3, 6);
    ctx.strokeStyle = 'rgba(23,58,77,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(c.x + 5, c.y + 5); ctx.lineTo(c.x + c.w - 5, c.y + c.h - 5);
    ctx.moveTo(c.x + c.w - 5, c.y + 5); ctx.lineTo(c.x + 5, c.y + c.h - 5);
    ctx.stroke();
  }
  for (const r of REEDS) {
    ctx.strokeStyle = T.leafDeep; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const x = r.x + 6 + i * (r.w - 12) / 5;
      ctx.beginPath(); ctx.moveTo(x, r.y + r.h);
      ctx.quadraticCurveTo(x + (i % 2 ? 4 : -4), r.y + r.h / 2, x + (i % 2 ? 5 : -5), r.y + 4);
      ctx.stroke();
    }
  }
}

function drawReedScreens(ctx, game) {
  const standing = game.water === 'low';
  for (const r of REED_SCREENS) {
    if (standing) {
      // Rooted reed wall above low water: solid cover, sight-proof.
      box(ctx, r, T.leafDeep, T.ink, 3, 10);
      ctx.lineCap = 'round';
      for (let x = r.x + 7; x < r.x + r.w - 3; x += 9) {
        ctx.strokeStyle = (x / 9) % 2 ? T.leaf : '#8fce6a';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x, r.y + r.h - 6);
        ctx.quadraticCurveTo(x + 5, r.y + r.h / 2, x - 3, r.y + 8); ctx.stroke();
      }
      ctx.save();
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.rotate(-Math.PI / 2);
      label(ctx, 'REED SCREEN', 0, 0, 14, T.white, 'center');
      ctx.restore();
    } else {
      // Drowned at HIGH: dashed outline and reed tips only.
      ctx.setLineDash([8, 6]); ctx.strokeStyle = T.waterDeep; ctx.lineWidth = 3;
      rr(ctx, r.x, r.y, r.w, r.h, 10); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(15,94,117,0.25)';
      rr(ctx, r.x, r.y, r.w, r.h, 10); ctx.fill();
      ctx.strokeStyle = T.leafDeep; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let x = r.x + 8; x < r.x + r.w - 4; x += 12) {
        ctx.beginPath(); ctx.moveTo(x, r.y + 26); ctx.lineTo(x + 4, r.y + 6); ctx.stroke();
      }
    }
  }
}

function drawDividerAndGarden(ctx, game) {
  box(ctx, { x: 624, y: 92, w: 32, h: 280 }, T.inkSoft, T.ink, 3, 4);
  box(ctx, { x: 624, y: 452, w: 32, h: 288 }, T.inkSoft, T.ink, 3, 4);
  if (game.sluiceShut) {
    box(ctx, SLUICE, T.amber, T.ink, 3, 4);
    ctx.strokeStyle = T.ink; ctx.lineWidth = 4;
    for (let y = SLUICE.y + 12; y < SLUICE.y + SLUICE.h; y += 16) {
      ctx.beginPath(); ctx.moveTo(SLUICE.x + 4, y); ctx.lineTo(SLUICE.x + SLUICE.w - 4, y); ctx.stroke();
    }
    label(ctx, 'SLUICE SHUT', 668, SLUICE.y - 18, 14, T.ink, 'left');
  } else {
    ctx.fillStyle = 'rgba(27,138,158,0.35)';
    ctx.fillRect(SLUICE.x, SLUICE.y, SLUICE.w, SLUICE.h);
    label(ctx, '→ SLUICE', 668, SLUICE.y - 18, 15, T.waterDeep, 'left');
    label(ctx, 'locks water', 668, SLUICE.y + SLUICE.h + 16, 13, T.inkSoft, 'left', 700);
  }
  // The seed garden: soil bed, sprouts, sign — the exit.
  box(ctx, GARDEN, '#8a5a33', T.ink, 4, 12);
  box(ctx, { x: GARDEN.x + 8, y: GARDEN.y + 34, w: GARDEN.w - 16, h: GARDEN.h - 42 },
    '#6f4525', null, 0, 8);
  for (let i = 0; i < 4; i++) {
    sprout(ctx, GARDEN.x + 24 + i * 22, GARDEN.y + 78 + (i % 2) * 26, 0.9);
  }
  rr(ctx, GARDEN.x + 6, GARDEN.y + 6, GARDEN.w - 12, 24, 8);
  ctx.fillStyle = T.leafDeep; ctx.fill();
  label(ctx, 'SEED GARDEN', GARDEN.x + GARDEN.w / 2, GARDEN.y + 19, 15, T.white, 'center');
}

function drawSwitch(ctx, game) {
  const { x, y } = SWITCH;
  ctx.beginPath(); ctx.ellipse(x, y + 30, 44, 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = T.shadow; ctx.fill();
  box(ctx, { x: x - 30, y: y - 6, w: 60, h: 40 }, T.inkSoft, T.ink, 3, 8);
  // The great water wheel, turned by the state it holds.
  const turn = game.waterLevel * Math.PI * 0.9;
  ctx.beginPath(); ctx.arc(x, y - 26, 30, 0, Math.PI * 2);
  ctx.fillStyle = game.water === 'high' ? T.water : T.amber; ctx.fill();
  ctx.strokeStyle = T.ink; ctx.lineWidth = 4; ctx.stroke();
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = turn + i * Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(x, y - 26);
    ctx.lineTo(x + Math.cos(a) * 28, y - 26 + Math.sin(a) * 28); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(x, y - 26, 7, 0, Math.PI * 2);
  ctx.fillStyle = T.white; ctx.fill(); ctx.stroke();
  label(ctx, 'WATER WHEEL', x, y + 52, 15, T.ink, 'center');
  if (nearSwitch(game) && !game.sluiceShut && game.state === 'play') {
    const text = game.water === 'low' ? 'SPACE — raise the water' : 'SPACE — drain the water';
    rr(ctx, x - 118, y - 104, 236, 34, 17);
    ctx.fillStyle = T.ink; ctx.fill();
    label(ctx, text, x, y - 86, 17, T.white, 'center');
  }
  // Start dock.
  label(ctx, 'START DOCK', 96, 706, 14, T.inkSoft, 'center', 700);
}

function drawEyes(ctx, game) {
  const blockers = sightBlockers(game.water, game.sluiceShut);
  const byName = Object.fromEntries((game.eyes || []).map((e) => [e.name, e]));
  for (const eye of EYES) {
    const live = byName[eye.name];
    const facing = live ? live.facing : eye.centre;
    const seen = live && live.strength > 0;
    const poly = conePolygon(eye, facing, blockers);
    ctx.beginPath();
    poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    const searching = live && live.mode === 'search';
    ctx.fillStyle = seen ? T.coneSeen : searching ? T.coneSearch : T.coneCalm; ctx.fill();
    ctx.strokeStyle = seen ? 'rgba(214,58,47,0.7)'
      : searching ? 'rgba(214,106,20,0.7)' : 'rgba(196,123,6,0.6)';
    ctx.lineWidth = 2; ctx.stroke();
    // Point-blank ring: this close the eye notices you at any angle
    // (with line of sight) — drawn, so the rule is never invisible.
    ctx.beginPath(); ctx.setLineDash([5, 6]);
    ctx.arc(eye.x, eye.y, TUNING.pointBlank, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(214,106,20,0.45)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const eye of EYES) {
    const live = byName[eye.name];
    const facing = live ? live.facing : eye.centre;
    const seen = live && live.strength > 0;
    ctx.beginPath(); ctx.ellipse(eye.x, eye.y + 24, 26, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = T.shadow; ctx.fill();
    // Post base plate: the lamp is solid, drift around it.
    box(ctx, { x: eye.x - 16, y: eye.y + 8, w: 32, h: 18 }, T.inkSoft, T.ink, 3, 5);
    if (live && live.heard) {
      // Noise rings: it heard your full-speed drift.
      ctx.strokeStyle = 'rgba(214,106,20,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const rad of [36, 48]) {
        ctx.beginPath(); ctx.arc(eye.x, eye.y, rad, -0.7, 0.7); ctx.stroke();
        ctx.beginPath(); ctx.arc(eye.x, eye.y, rad, Math.PI - 0.7, Math.PI + 0.7); ctx.stroke();
      }
    }
    ctx.strokeStyle = T.ink; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(eye.x, eye.y + 22); ctx.lineTo(eye.x, eye.y + 4); ctx.stroke();
    // Lamp head: amber dome, white eye, pupil tracks the sweep.
    ctx.beginPath(); ctx.arc(eye.x, eye.y, 24, 0, Math.PI * 2);
    ctx.fillStyle = seen ? T.danger : T.amber; ctx.fill();
    ctx.strokeStyle = T.ink; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.arc(eye.x, eye.y, 14, 0, Math.PI * 2);
    ctx.fillStyle = T.white; ctx.fill();
    ctx.beginPath();
    ctx.arc(eye.x + Math.cos(facing) * 6, eye.y + Math.sin(facing) * 6, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = T.ink; ctx.fill();
    // Alert badge sits beside the head, never over zone subtitles.
    if (seen || (live && live.mode === 'search')) {
      ctx.beginPath(); ctx.arc(eye.x + 32, eye.y - 30, 15, 0, Math.PI * 2);
      ctx.fillStyle = seen ? T.danger : T.amber; ctx.fill();
      ctx.strokeStyle = T.ink; ctx.lineWidth = 3; ctx.stroke();
      label(ctx, seen ? '!' : '?', eye.x + 32, eye.y - 29, 21,
        seen ? T.white : T.ink, 'center');
    }
  }
}

function drawPlayer(ctx, game) {
  const p = game.player;
  const bob = Math.sin(game.time * 3.2) * 2;
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 18, 30, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = T.shadow; ctx.fill();
  // Wake rings while drifting (creeping is silent and wakeless).
  if (p.moving && !p.creeping) {
    ctx.strokeStyle = 'rgba(15,94,117,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 8, 30, 12, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // The little float: coral ring, cream deck, seed in a leaf cup.
  ctx.beginPath(); ctx.arc(p.x, p.y + bob, p.creeping ? 20 : 24, 0, Math.PI * 2);
  ctx.fillStyle = T.coral; ctx.fill();
  ctx.strokeStyle = T.ink; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.arc(p.x, p.y + bob, 15, 0, Math.PI * 2);
  ctx.fillStyle = T.white; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(p.x, p.y + bob + 3, 9, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8a5a33'; ctx.fill();
  sprout(ctx, p.x, p.y + bob + 2, 1.05);
  // Direction tick on the ring.
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(p.facing) * 24, p.y + bob + Math.sin(p.facing) * 24, 5, 0, Math.PI * 2);
  ctx.fillStyle = T.ink; ctx.fill();
  if (game.meter > 0.02 && game.state === 'play') {
    rr(ctx, p.x - 30, p.y - 52, 60, 10, 5);
    ctx.fillStyle = 'rgba(23,58,77,0.35)'; ctx.fill();
    rr(ctx, p.x - 30, p.y - 52, 60 * game.meter, 10, 5);
    ctx.fillStyle = T.danger; ctx.fill();
  }
}

// Screen-space font sizes (px) for a view, so playtests can measure
// readability at small viewports instead of guessing from world units.
export function hudFonts(view) {
  if (view.small) {
    const f = view.fontScale;
    return { title: 19 * f, subtitle: 11 * f, controls: 11 * f,
             banner: 12 * f, endDetail: 12.5 * f, endSub: 11.5 * f };
  }
  const s = view.scale;
  return { title: 30 * s, subtitle: 15 * s, controls: 16 * s,
           banner: 18 * s, endDetail: 20 * s, endSub: 17 * s };
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line); line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

// Screen-space rect of the small-view switch preview panel (X2):
// standing at the wheel, the camera cannot show the east basin, so
// the panel previews BOTH basins' other state. Null when hidden.
export function previewPanelRect(game, view) {
  if (!view.small || !nearSwitch(game) || game.sluiceShut
      || game.state !== 'play') return null;
  const f = view.fontScale;
  const pw = Math.min(216 * f, view.w * 0.56), ph = 104 * f;
  return { x: view.w - pw - 10 * f, y: view.hudH + 8 * f, w: pw, h: ph };
}

const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x
  && a.y < b.y + b.h && a.y + a.h > b.y;

// Banner placement (X1): pick the top or bottom slot that covers
// neither the float nor the SPACE prompt (zone titles/panel count
// for less). Returns the rect in the caller's drawing units:
// screen px for small views, world units for the full view.
export function bannerRect(game, view, bw, bh) {
  const p = game.player;
  let candidates, avoid;
  if (view.small) {
    const f = view.fontScale, s = view.scale;
    const px = (p.x - view.camX) * s, py = view.hudH + (p.y - view.camY) * s;
    avoid = [{ r: { x: px - 34 * s, y: py - 34 * s, w: 68 * s, h: 68 * s }, w: 10 }];
    if (nearSwitch(game) && !game.sluiceShut) {
      avoid.push({ r: { x: (SWITCH.x - 118 - view.camX) * s,
        y: view.hudH + (SWITCH.y - 104 - view.camY) * s,
        w: 236 * s, h: 34 * s }, w: 10 });
    }
    const panel = previewPanelRect(game, view);
    if (panel) avoid.push({ r: panel, w: 4 });
    candidates = [view.hudH + 6 * f, view.h - view.barH - bh - 6 * f]
      .map((y) => ({ x: (view.w - bw) / 2, y, w: bw, h: bh }));
  } else {
    avoid = [{ r: { x: p.x - 34, y: p.y - 34, w: 68, h: 68 }, w: 10 },
      { r: { x: 40, y: 100, w: 330, h: 52 }, w: 1 },
      { r: { x: 676, y: 100, w: 330, h: 52 }, w: 1 }];
    if (nearSwitch(game) && !game.sluiceShut) {
      avoid.push({ r: { x: SWITCH.x - 118, y: SWITCH.y - 104, w: 236, h: 34 }, w: 10 });
    }
    candidates = [VIEW.hudH + 8, VIEW.height - VIEW.barH - bh - 20]
      .map((y) => ({ x: (VIEW.width - bw) / 2, y, w: bw, h: bh }));
  }
  const score = (c) => avoid.reduce(
    (sum, a) => sum + (rectsOverlap(c, a.r) ? a.w : 0), 0);
  return score(candidates[0]) <= score(candidates[1])
    ? candidates[0] : candidates[1];
}

function drawSwitchPreviewPanel(ctx, game, view) {
  const r = previewPanelRect(game, view);
  if (!r) return;
  const f = view.fontScale, toHigh = game.water === 'low';
  rr(ctx, r.x, r.y, r.w, r.h, 12 * f);
  ctx.fillStyle = 'rgba(23,58,77,0.94)'; ctx.fill();
  ctx.strokeStyle = T.coralDeep; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.stroke(); ctx.setLineDash([]);
  label(ctx, toHigh ? 'IF HIGH — preview' : 'IF LOW — preview',
    r.x + 12 * f, r.y + 16 * f, 13 * f, T.white);
  // West basin: baffle bars tall (HIGH) or sunk (LOW).
  const wy = r.y + 28 * f, wh = 34 * f;
  ctx.strokeStyle = 'rgba(191,230,234,0.6)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(r.x + 12 * f, wy, 62 * f, wh);
  ctx.strokeRect(r.x + r.w - 74 * f, wy, 62 * f, wh);
  ctx.fillStyle = T.white;
  const baffleH = toHigh ? wh - 6 * f : 6 * f;
  ctx.fillRect(r.x + 30 * f, wy + wh - baffleH, 7 * f, baffleH);
  ctx.fillRect(r.x + 52 * f, wy + wh - baffleH, 7 * f, baffleH);
  // East basin: joined bridge (HIGH) or split + standing screens.
  const ex = r.x + r.w - 74 * f;
  if (toHigh) {
    ctx.fillStyle = '#e8b06a';
    ctx.fillRect(ex + 4 * f, wy + 15 * f, 54 * f, 7 * f);
  } else {
    ctx.fillStyle = '#e8b06a';
    ctx.fillRect(ex + 4 * f, wy + 8 * f, 22 * f, 7 * f);
    ctx.fillRect(ex + 36 * f, wy + 20 * f, 22 * f, 7 * f);
    ctx.fillStyle = T.leaf;
    ctx.fillRect(ex + 8 * f, wy + 4 * f, 5 * f, wh - 8 * f);
    ctx.fillRect(ex + 49 * f, wy + 4 * f, 5 * f, wh - 8 * f);
  }
  label(ctx, 'PUMP', r.x + 43 * f, wy + wh + 10 * f, 10 * f, T.waterPale, 'center', 700);
  label(ctx, 'OVERFLOW', ex + 31 * f, wy + wh + 10 * f, 10 * f, T.waterPale, 'center', 700);
  label(ctx, toHigh ? 'baffles rise · bridge joins'
    : 'baffles sink · bridge splits',
  r.x + 12 * f, r.y + r.h - 22 * f, 11 * f, T.white, 'left', 700);
  label(ctx, toHigh ? 'reed screens drown' : 'reed screens stand',
    r.x + 12 * f, r.y + r.h - 8 * f, 11 * f, T.white, 'left', 700);
}

function drawHud(ctx, game, view) {
  const high = game.water === 'high';
  const mins = Math.floor(game.time / 60), secs = Math.floor(game.time % 60);
  const clock = `${mins}:${String(secs).padStart(2, '0')}`;
  if (view.small) {
    // Compact HUD in real screen pixels: readable at 384x240, where
    // the camera (main.js) zooms the world instead of shrinking text.
    const f = view.fontScale, w = view.w, hudH = view.hudH, barH = view.barH;
    ctx.fillStyle = T.ink; ctx.fillRect(0, 0, w, hudH);
    label(ctx, 'FLOATWORKS', 12 * f, hudH * 0.36, 19 * f, T.white);
    label(ctx, 'one switch, two basins', 12 * f, hudH * 0.78, 11 * f, T.waterPale, 'left', 600);
    const pillW = 118 * f, pillX = w / 2 - pillW / 2 + 26 * f;
    rr(ctx, pillX, 6 * f, pillW, hudH - 12 * f, (hudH - 12 * f) / 2);
    ctx.fillStyle = high ? T.water : T.amber; ctx.fill();
    droplet(ctx, pillX + 18 * f, hudH / 2, 0.95 * f, T.white);
    label(ctx, high ? 'WATER HIGH' : 'WATER LOW', pillX + pillW / 2 + 9 * f,
      hudH / 2 + 1, 13 * f, T.white, 'center');
    label(ctx, 'SEEN', w - 96 * f, hudH * 0.3, 10 * f, T.waterPale, 'left', 700);
    rr(ctx, w - 96 * f, hudH * 0.52, 48 * f, 10 * f, 5 * f);
    ctx.fillStyle = 'rgba(255,253,246,0.25)'; ctx.fill();
    if (game.meter > 0) {
      rr(ctx, w - 96 * f, hudH * 0.52, 48 * f * game.meter, 10 * f, 5 * f);
      ctx.fillStyle = game.meter > 0.66 ? T.danger : T.amber; ctx.fill();
    }
    label(ctx, clock, w - 10 * f, hudH / 2, 17 * f, T.white, 'right');
    ctx.fillStyle = T.ink; ctx.fillRect(0, view.h - barH, w, barH);
    label(ctx, game.sluiceShut
      ? 'WASD drift · SHIFT creep · water locked · R retry'
      : 'WASD drift · SHIFT creep · SPACE flip · R retry',
    w / 2, view.h - barH / 2, 11 * f, T.waterPale, 'center', 600);
    drawSwitchPreviewPanel(ctx, game, view);
    // Banner takes whichever slot (under HUD / above control bar)
    // covers neither float nor SPACE prompt nor preview panel.
    if (game.time < game.bannerUntil && game.state === 'play') {
      ctx.font = `700 ${12 * f}px system-ui, sans-serif`;
      const lines = wrapText(ctx, game.banner, w - 56 * f);
      const bw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 32 * f;
      const bh = lines.length * 17 * f + 12 * f;
      const r = bannerRect(game, view, bw, bh);
      rr(ctx, r.x, r.y, bw, bh, 12 * f);
      ctx.fillStyle = 'rgba(23,58,77,0.94)'; ctx.fill();
      lines.forEach((line, i) => label(ctx, line, w / 2,
        r.y + bh / 2 + (i - (lines.length - 1) / 2) * 17 * f,
        12 * f, T.white, 'center', 700));
    }
    return;
  }
  ctx.save();
  ctx.scale(view.scale, view.scale);
  ctx.fillStyle = T.ink; ctx.fillRect(0, 0, VIEW.width, VIEW.hudH);
  label(ctx, 'FLOATWORKS', 24, 30, 30, T.white);
  label(ctx, 'one switch, two basins — carry the seed past the lamp-eyes', 24, 58, 15, T.waterPale, 'left', 600);
  // Water state pill with droplet.
  rr(ctx, 520, 14, 190, 48, 24);
  ctx.fillStyle = high ? T.water : T.amber; ctx.fill();
  droplet(ctx, 552, 38, 1.15, T.white);
  label(ctx, high ? 'WATER HIGH' : 'WATER LOW', 622, 39, 20, T.white, 'center');
  // Preview diagram: both basins, current state, what flips.
  rr(ctx, 726, 10, 252, 56, 12);
  ctx.fillStyle = 'rgba(255,253,246,0.14)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,253,246,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, 'PUMP', 790, 24, 12, T.waterPale, 'center', 700);
  label(ctx, 'OVERFLOW', 918, 24, 12, T.waterPale, 'center', 700);
  ctx.fillStyle = high ? T.white : 'rgba(255,253,246,0.35)';
  ctx.fillRect(764, high ? 32 : 46, 8, high ? 20 : 6);
  ctx.fillRect(796, high ? 38 : 46, 8, high ? 14 : 6);
  label(ctx, high ? 'cover' : 'open', 790, 59, 12, T.white, 'center', 700);
  ctx.fillStyle = T.white;
  if (high) ctx.fillRect(884, 40, 68, 8);
  else { ctx.fillRect(884, 34, 24, 8); ctx.fillRect(928, 46, 24, 8); }
  label(ctx, high ? 'bridge' : 'screens', 918, 59, 12, T.white, 'center', 700);
  // Detection meter + timer.
  label(ctx, 'SEEN', 1006, 24, 13, T.waterPale, 'left', 700);
  rr(ctx, 1006, 36, 130, 16, 8);
  ctx.fillStyle = 'rgba(255,253,246,0.25)'; ctx.fill();
  if (game.meter > 0) {
    rr(ctx, 1006, 36, 130 * game.meter, 16, 8);
    ctx.fillStyle = game.meter > 0.66 ? T.danger : T.amber; ctx.fill();
  }
  label(ctx, clock, 1216, 38, 26, T.white, 'center');
  // Bottom control bar.
  ctx.fillStyle = T.ink; ctx.fillRect(0, VIEW.height - VIEW.barH, VIEW.width, VIEW.barH);
  label(ctx, game.sluiceShut
    ? 'WASD / arrows — drift      SHIFT — creep quiet      water locked by the sluice      R — retry'
    : 'WASD / arrows — drift      SHIFT — creep quiet      SPACE — flip the water      R — retry',
  VIEW.width / 2, VIEW.height - 22, 16, T.waterPale, 'center', 600);
  // Banner toast: top or bottom slot, whichever misses the float
  // and the SPACE prompt (a fixed bottom toast covered the float).
  if (game.time < game.bannerUntil && game.state === 'play') {
    ctx.font = '700 18px system-ui, sans-serif';
    const w = ctx.measureText(game.banner).width + 44;
    const r = bannerRect(game, view, w, 36);
    rr(ctx, r.x, r.y, w, 36, 18);
    ctx.fillStyle = 'rgba(23,58,77,0.92)'; ctx.fill();
    label(ctx, game.banner, VIEW.width / 2, r.y + 19, 18, T.white, 'center', 700);
  }
  ctx.restore();
}

function drawEndCard(ctx, game, view) {
  if (game.state === 'play') return;
  const won = game.state === 'won';
  const mins = Math.floor(game.time / 60), secs = Math.floor(game.time % 60);
  const detail = won
    ? `${game.stats.route} · ${mins}:${String(secs).padStart(2, '0')} · near misses ${game.stats.nearMisses}`
    : 'The lamp-eyes held you in their light.';
  if (view.small) {
    const f = view.fontScale;
    ctx.fillStyle = 'rgba(23,58,77,0.45)';
    ctx.fillRect(0, view.hudH, view.w, view.h - view.hudH - view.barH);
    const cw = Math.min(view.w - 24 * f, 360 * f), ch = 158 * f;
    const cx = view.w / 2, cy = view.hudH + (view.h - view.hudH - view.barH) / 2;
    rr(ctx, cx - cw / 2, cy - ch / 2, cw, ch, 16 * f);
    ctx.fillStyle = T.white; ctx.fill();
    ctx.strokeStyle = T.ink; ctx.lineWidth = 3; ctx.stroke();
    sprout(ctx, cx, cy - 52 * f, 1.5 * f);
    label(ctx, won ? 'SEED DELIVERED' : 'SPOTTED', cx, cy - 16 * f,
      27 * f, won ? T.leafDeep : T.danger, 'center');
    label(ctx, detail, cx, cy + 14 * f, 12.5 * f, T.ink, 'center', 700);
    label(ctx, won ? 'One switch, two basins — try the other water.'
      : 'Break the cone behind cover; creep past ears.',
    cx, cy + 36 * f, 11.5 * f, T.inkSoft, 'center', 600);
    label(ctx, 'R — play again', cx, cy + 60 * f, 13 * f, T.ink, 'center');
    return;
  }
  ctx.save();
  ctx.scale(view.scale, view.scale);
  ctx.fillStyle = 'rgba(23,58,77,0.45)';
  ctx.fillRect(0, VIEW.hudH, VIEW.width, VIEW.height - VIEW.hudH - VIEW.barH);
  rr(ctx, 390, 268, 500, 252, 20);
  ctx.fillStyle = T.white; ctx.fill();
  ctx.strokeStyle = T.ink; ctx.lineWidth = 4; ctx.stroke();
  sprout(ctx, 640, 348, 2.2);
  label(ctx, won ? 'SEED DELIVERED' : 'SPOTTED', 640, 392, 40, won ? T.leafDeep : T.danger, 'center');
  label(ctx, detail, 640, 432, 20, T.ink, 'center', 700);
  label(ctx, won ? 'One switch, two basins — try the other water next run.'
    : 'Break the cone behind cover, creep past their ears, and the meter drains.',
  640, 462, 17, T.inkSoft, 'center', 600);
  label(ctx, 'R — play again', 640, 494, 18, T.ink, 'center');
  ctx.restore();
}

function drawZoneTitles(ctx, game) {
  const pill = (x, title, sub) => {
    rr(ctx, x, 100, 330, 52, 12);
    ctx.fillStyle = 'rgba(255,253,246,0.88)'; ctx.fill();
    ctx.strokeStyle = 'rgba(23,58,77,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    label(ctx, title, x + 16, 118, 26, T.ink);
    label(ctx, sub, x + 16, 141, 15, T.inkSoft, 'left', 700);
  };
  pill(40, 'PUMP HOUSE', game.water === 'high' ? 'baffles up — cover, but walk the S' : 'baffles sunk — fast floor, no cover');
  pill(676, 'OVERFLOW BASIN', game.water === 'high' ? 'bridge joined, screens drowned' : 'reed screens stand — covered');
}

export function draw(ctx, game, view) {
  ctx.fillStyle = T.ink;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.save();
  if (view.small) {
    ctx.beginPath();
    ctx.rect(0, view.hudH, view.w, view.h - view.hudH - view.barH);
    ctx.clip();
    ctx.translate(0, view.hudH);
    ctx.scale(view.scale, view.scale);
    ctx.translate(-view.camX, -view.camY);
  } else {
    ctx.scale(view.scale, view.scale);
  }
  drawFloor(ctx, game);
  drawChannel(ctx, game);
  drawZoneTitles(ctx, game);
  drawBaffles(ctx, game);
  drawCover(ctx);
  drawReedScreens(ctx, game);
  drawDividerAndGarden(ctx, game);
  drawPreviewGhosts(ctx, game);
  drawSwitch(ctx, game);
  drawEyes(ctx, game);
  drawPlayer(ctx, game);
  ctx.restore();
  // Dusk vignette: edges fall off, cones and the float pop.
  ctx.save();
  if (view.small) {
    ctx.beginPath();
    ctx.rect(0, view.hudH, view.w, view.h - view.hudH - view.barH);
    ctx.clip();
  } else ctx.scale(view.scale, view.scale);
  const vw = view.small ? view.w : VIEW.width;
  const vh = view.small ? view.h : VIEW.height;
  const grad = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.42,
    vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
  grad.addColorStop(0, 'rgba(10,30,42,0)');
  grad.addColorStop(1, 'rgba(10,30,42,0.30)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, vw, vh);
  ctx.restore();
  drawHud(ctx, game, view);
  drawEndCard(ctx, game, view);
}
