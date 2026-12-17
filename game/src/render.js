// render.js — drawing the station. Lamp pools and vision cones are the
// clipped polygons from light.js, so the picture never promises shadow
// the simulation does not honour. State words sit beside their actor.

import { VIEW, BLOCKERS, FLOORS, LAMPS, PUMP, FLOOD, TAPE, EXIT } from './world.js';
import { conePolygon, lampPolygon } from './light.js';
import { CONE_RANGE, CONE_HALF } from './guard.js';

const C = {
  bg: '#06121c', ink: '#e8f2f4', ink2: '#9fb8c0',
  sodium: '#ffb648', cone: 'rgba(255,210,62,', tape: '#ff3b30',
  exit: '#22e6d8', warn: '#ff8a2a', bad: '#ff4545', good: '#37e08b',
  wall: '#2e4554', wallTop: '#45687c', pillar: '#3a5a6c',
  machine: '#27505c', crate: '#57432c', desk: '#3b3833',
};
const FLOOR_FILL = {
  tunnel: '#0c1a24', steel: '#26363f', broadcast: '#1c2632',
  hall: '#15242f', dock: '#12222c', channel: '#0a1a24',
};

function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

function label(ctx, text, x, y, color, size = 14) {
  ctx.font = `800 ${size}px system-ui,"Segoe UI",Roboto,sans-serif`;
  const w = ctx.measureText(text).width + 14;
  const lx = Math.max(VIEW.left + 2, Math.min(x - w / 2, VIEW.right - w - 2));
  ctx.fillStyle = 'rgba(3,10,16,.85)';
  ctx.beginPath(); ctx.roundRect(lx, y - size - 6, w, size + 11, 5); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = color; ctx.textBaseline = 'middle';
  ctx.fillText(text, lx + 7, y - size / 2);
}

function drawFloors(ctx, game) {
  for (const f of FLOORS) {
    ctx.fillStyle = FLOOR_FILL[f.kind];
    ctx.fillRect(f.x, f.y, f.w, f.h);
  }
  // steel catwalk plates + rivet seams
  ctx.strokeStyle = 'rgba(190,220,230,.14)'; ctx.lineWidth = 1;
  for (let x = 314; x <= 936; x += 52) { ctx.beginPath(); ctx.moveTo(x, 52); ctx.lineTo(x, 286); ctx.stroke(); }
  for (let y = 52; y <= 286; y += 52) { ctx.beginPath(); ctx.moveTo(314, y); ctx.lineTo(936, y); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,182,72,.16)';
  ctx.fillRect(314, 272, 622, 5); // catwalk edge stripe
  // dock planks
  ctx.strokeStyle = 'rgba(160,200,210,.10)';
  for (let y = 320; y <= 772; y += 34) { ctx.beginPath(); ctx.moveTo(1028, y); ctx.lineTo(1264, y); ctx.stroke(); }
  // hall floor markings: walkway lines around the machinery
  ctx.strokeStyle = 'rgba(255,182,72,.28)'; ctx.lineWidth = 3; ctx.setLineDash([16, 12]);
  ctx.strokeRect(348, 330, 628, 232);
  ctx.setLineDash([]);
  // broadcast room: half-flooded sheen + cable runs
  ctx.fillStyle = 'rgba(46,130,160,.20)';
  ctx.fillRect(954, 250, 310, 174);
  ctx.strokeStyle = 'rgba(120,190,210,.25)'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(980 + i * 70, 424);
    ctx.bezierCurveTo(1000 + i * 70, 360, 960 + i * 70, 320, 1010 + i * 70, 262); ctx.stroke();
  }
  // channel bed: grating slots, always visible under the water
  ctx.strokeStyle = 'rgba(150,200,215,.20)'; ctx.lineWidth = 2;
  for (let x = FLOOD.x + 14; x < FLOOD.x + FLOOD.w; x += 34) {
    ctx.beginPath(); ctx.moveTo(x, FLOOD.y + 8); ctx.lineTo(x, FLOOD.y + FLOOD.h - 8); ctx.stroke();
  }
  drawWater(ctx, game);
  // flood depth marks on the channel wall
  ctx.font = '700 12px system-ui,sans-serif'; ctx.fillStyle = 'rgba(180,220,230,.75)';
  ctx.fillText('1.2m', 452, 632); ctx.fillText('0.6m', 452, 692); ctx.fillText('0m', 452, 750);
  // The two routes read from the place itself, not painted slogans:
  // worn amber chevrons along the dry catwalk edge, cyan flow chevrons
  // on the channel bed pointing downstream toward the dock.
  const chevrons = (y, xs, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const x of xs) {
      ctx.beginPath();
      ctx.moveTo(x, y - 11); ctx.lineTo(x + 14, y); ctx.lineTo(x, y + 11);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  };
  chevrons(258, [380, 470, 560, 650, 740, 830], 'rgba(255,182,72,.5)');
  chevrons(748, [520, 610, 700, 790, 880], 'rgba(110,220,240,.45)');
}

function drawWater(ctx, game) {
  const level = game.pump.water;
  if (level <= 0.01) { // drained: wet bed + leftover puddles
    ctx.fillStyle = 'rgba(40,110,140,.16)';
    ctx.fillRect(FLOOD.x, FLOOD.y, FLOOD.w, FLOOD.h);
    ctx.fillStyle = 'rgba(70,160,195,.30)';
    for (const [x, y, w] of [[540, 700, 90], [720, 736, 120], [880, 690, 80]]) {
      ctx.beginPath(); ctx.ellipse(x, y, w / 2, 11, 0, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  const h = FLOOD.h * Math.min(1, level * 1.06);
  const y = FLOOD.y + FLOOD.h - h;
  const grad = ctx.createLinearGradient(0, y, 0, FLOOD.y + FLOOD.h);
  grad.addColorStop(0, 'rgba(38,140,180,.72)');
  grad.addColorStop(1, 'rgba(10,60,95,.88)');
  ctx.fillStyle = grad;
  ctx.fillRect(FLOOD.x, y, FLOOD.w, h);
  // moving surface line + sparse reflections
  ctx.strokeStyle = 'rgba(190,240,255,.85)'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = FLOOD.x; x <= FLOOD.x + FLOOD.w; x += 16) {
    const yy = y + Math.sin(x * 0.045 + game.time * 2.6) * 2.4;
    x === FLOOD.x ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,240,255,.28)'; ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const rx = FLOOD.x + 40 + i * 56 + Math.sin(game.time * 1.3 + i * 2.1) * 9;
    const ry = y + 22 + (i % 3) * 34;
    if (ry < FLOOD.y + FLOOD.h - 8) { ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + 26, ry); ctx.stroke(); }
  }
}

function drawLampPools(ctx, game) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const lamp of LAMPS) {
    const on = lamp.circuit === 'always' || game.pump.on;
    if (!on) continue;
    const glow = lamp.circuit === 'pump' ? game.pump.lampGlow() : 1;
    const pts = lampPolygon(lamp);
    const grad = ctx.createRadialGradient(lamp.x, lamp.y, 6, lamp.x, lamp.y, lamp.r);
    grad.addColorStop(0, lamp.color + '55');
    grad.addColorStop(0.55, lamp.color + '26');
    grad.addColorStop(1, lamp.color + '00');
    ctx.globalAlpha = glow;
    poly(ctx, pts);
    ctx.fillStyle = grad;
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // lamp fixtures
  for (const lamp of LAMPS) {
    const on = lamp.circuit === 'always' || game.pump.on;
    ctx.fillStyle = on ? lamp.color : '#33454f';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, on ? 6 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawBlockers(ctx) {
  for (const b of BLOCKERS) {
    if (b.kind === 'pump') continue; // the pump body is drawn by drawPump
    if (b.kind === 'wall') {
      ctx.fillStyle = C.wall; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = C.wallTop; ctx.fillRect(b.x, b.y, b.w, Math.min(6, b.h));
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1.5; ctx.strokeRect(b.x, b.y, b.w, b.h);
    } else if (b.kind === 'pillar') {
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(b.x + 5, b.y + 7, b.w, b.h);
      ctx.fillStyle = C.pillar; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#52788c'; ctx.fillRect(b.x, b.y, b.w, 9);
      ctx.strokeStyle = '#0a141c'; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = 'rgba(255,182,72,.85)';
      ctx.fillRect(b.x, b.y + b.h - 12, b.w, 6); // hazard band
    } else if (b.kind === 'machine') {
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(b.x + 5, b.y + 7, b.w, b.h);
      ctx.fillStyle = C.machine; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = '#0a141c'; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(170,225,235,.35)'; ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(b.x + 10, b.y + (b.h * i) / 4);
        ctx.lineTo(b.x + b.w - 10, b.y + (b.h * i) / 4); ctx.stroke();
      }
      ctx.fillStyle = '#ffb648';
      ctx.beginPath(); ctx.arc(b.x + b.w - 16, b.y + 14, 4, 0, Math.PI * 2); ctx.fill();
    } else if (b.kind === 'crate') {
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(b.x + 4, b.y + 6, b.w, b.h);
      ctx.fillStyle = C.crate; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = '#241a0e'; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.w, b.y + b.h);
      ctx.moveTo(b.x + b.w, b.y); ctx.lineTo(b.x, b.y + b.h);
      ctx.strokeStyle = 'rgba(36,26,14,.65)'; ctx.stroke();
    } else { // desk
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(b.x + 4, b.y + 6, b.w, b.h);
      ctx.fillStyle = C.desk; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = '#141210'; ctx.lineWidth = 2; ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = '#7fd4c9';
      ctx.fillRect(b.x + 12, b.y + 8, 34, 22); // monitor glow
      ctx.fillStyle = '#ffb648';
      ctx.fillRect(b.x + b.w - 30, b.y + 10, 18, 8);
    }
  }
}

function drawPump(ctx, game) {
  const { x, y } = PUMP;
  if (game.pump.on) { // noise-mask radius: the roar's reach, drawn honestly
    ctx.strokeStyle = 'rgba(55,224,139,.55)'; ctx.lineWidth = 2.5; ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.arc(x, y, PUMP.maskRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(55,224,139,.05)';
    ctx.beginPath(); ctx.arc(x, y, PUMP.maskRadius, 0, Math.PI * 2); ctx.fill();
  }
  // pump body: volute casing, motor, pipe into the channel
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath(); ctx.ellipse(x + 4, y + 26, 46, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3f6a7a'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(x + 30, y + 6); ctx.lineTo(x + 96, y + 6); ctx.stroke();
  ctx.fillStyle = game.pump.on ? '#1f7a6d' : '#274b57';
  ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#0a141c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#12333d';
  ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
  // spinning impeller while running
  ctx.strokeStyle = game.pump.on ? '#7fe8d8' : '#46626e'; ctx.lineWidth = 5;
  for (let i = 0; i < 3; i++) {
    const a = game.time * (game.pump.on ? 9 : 0) + (i * Math.PI * 2) / 3;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 16, y + Math.sin(a) * 16); ctx.stroke();
  }
  label(ctx, game.pump.on ? 'PUMP ON' : 'PUMP [E]', x, y - 44,
    game.pump.on ? C.good : C.ink, 15);
  if (!game.pump.on) {
    label(ctx, 'E — DRAIN CHANNEL', x + 30, y - 76, C.sodium, 13);
  }
}

function drawTapeAndExit(ctx, game) {
  if (!game.hasTape) {
    const pulse = 1 + Math.sin(game.time * 4) * 0.12;
    ctx.save();
    ctx.translate(TAPE.x, TAPE.y); ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(255,59,48,.28)';
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.tape;
    ctx.beginPath(); ctx.roundRect(-24, -15, 48, 30, 6); ctx.fill();
    ctx.strokeStyle = '#5c0d08'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#fff';
    for (const dx of [-12, 12]) { ctx.beginPath(); ctx.arc(dx, 0, 7, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#5c0d08';
    for (const dx of [-12, 12]) { ctx.beginPath(); ctx.arc(dx, 0, 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    label(ctx, 'RESCUE TAPE', TAPE.x, TAPE.y - 40, '#ff8a80', 15);
  }
  // boat + EXIT gate
  const e = EXIT;
  ctx.fillStyle = game.hasTape ? 'rgba(34,230,216,.20)' : 'rgba(34,230,216,.08)';
  ctx.fillRect(e.x, e.y, e.w, e.h);
  ctx.strokeStyle = C.exit; ctx.lineWidth = 3; ctx.setLineDash(game.hasTape ? [] : [10, 8]);
  ctx.strokeRect(e.x, e.y, e.w, e.h);
  ctx.setLineDash([]);
  // hull
  ctx.fillStyle = '#0e4a52';
  ctx.beginPath();
  ctx.moveTo(e.x + 22, e.y + 54); ctx.lineTo(e.x + 142, e.y + 54);
  ctx.lineTo(e.x + 124, e.y + 80); ctx.lineTo(e.x + 40, e.y + 80);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = C.exit; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#dffcf8'; ctx.fillRect(e.x + 66, e.y + 32, 34, 22); // cabin
  ctx.fillStyle = C.exit; ctx.fillRect(e.x + 72, e.y + 37, 9, 9); ctx.fillRect(e.x + 86, e.y + 37, 9, 9);
  ctx.font = '900 28px system-ui,sans-serif'; ctx.textBaseline = 'middle';
  ctx.fillStyle = C.exit;
  ctx.fillText('EXIT', e.x + 44, e.y + 16);
  if (!game.hasTape) label(ctx, 'LOCKED — NEED TAPE', e.x + e.w / 2, e.y - 8, C.warn, 13);
}

function drawGuard(ctx, g, game) {
  const searching = g.state === 'search' || g.state === 'investigate';
  const coneColor = g.sees ? 'rgba(255,69,69,' : searching ? 'rgba(255,138,42,' : C.cone;
  const pts = conePolygon(g.x, g.y, g.facing, g.coneHalf ?? CONE_HALF, g.coneRange ?? CONE_RANGE);
  poly(ctx, pts);
  ctx.fillStyle = coneColor + (g.sees ? '0.42)' : '0.30)');
  ctx.fill();
  ctx.strokeStyle = coneColor + '0.95)'; ctx.lineWidth = 2.5; ctx.stroke();
  // body: dark keeper with a lamp; red shoulders separate him from the
  // yellow-coated player even at thumbnail size
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.ellipse(g.x + 3, g.y + 15, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
  if (g.name === 'CHANNEL' && game.pump.water > 0.35) { // wading the flood
    ctx.strokeStyle = 'rgba(190,240,255,.6)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(g.x, g.y + 8, 24, 10, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#1d2f4a';
  ctx.beginPath(); ctx.arc(g.x, g.y, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#05090f'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#c22e2e';
  for (const side of [-1, 1]) {
    const a = g.facing + side * 1.9;
    ctx.beginPath();
    ctx.arc(g.x + Math.cos(a) * 12, g.y + Math.sin(a) * 12, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e8b98a'; // head
  ctx.beginPath(); ctx.arc(g.x, g.y - 2, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#05090f'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#101c2e'; // cap brim toward facing
  ctx.beginPath();
  ctx.arc(g.x + Math.cos(g.facing) * 7, g.y - 2 + Math.sin(g.facing) * 7, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4'; // lamp
  ctx.beginPath();
  ctx.arc(g.x + Math.cos(g.facing) * 17, g.y + Math.sin(g.facing) * 17, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a1c'; ctx.lineWidth = 2; ctx.stroke();
  // state word beside the keeper
  if (g.sees) label(ctx, `SEEN ${Math.round(g.suspicion * 100)}%`, g.x, g.y - 30, C.bad, 15);
  else if (searching) label(ctx, 'SEARCHING', g.x, g.y - 30, C.warn, 14);
  else if (g.suspicion > 0.12) label(ctx, `? ${Math.round(g.suspicion * 100)}%`, g.x, g.y - 30, C.warn, 14);
  else label(ctx, 'KEEPER', g.x, g.y - 30, '#b9d2e8', 12);
  // last-seen marker while investigating
  if (searching && g.lastSeen) {
    ctx.strokeStyle = C.warn; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(g.lastSeen.x, g.lastSeen.y, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(g.lastSeen.x - 8, g.lastSeen.y - 8); ctx.lineTo(g.lastSeen.x + 8, g.lastSeen.y + 8);
    ctx.moveTo(g.lastSeen.x + 8, g.lastSeen.y - 8); ctx.lineTo(g.lastSeen.x - 8, g.lastSeen.y + 8);
    ctx.stroke();
  }
}

function drawPlayer(ctx, game) {
  const p = game.player;
  // audible step ring (what the keepers can hear), or mask confirmation
  if (p.moving && game.stepRadiusNow > 0) {
    ctx.strokeStyle = 'rgba(232,242,244,.4)'; ctx.lineWidth = 2; ctx.setLineDash([6, 7]);
    ctx.beginPath(); ctx.arc(p.x, p.y, game.stepRadiusNow, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 16, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(p.x, p.y, 21, 0, Math.PI * 2); ctx.stroke();
  // bright rain coat, hard outline: readable at thumbnail size
  ctx.fillStyle = '#ffe14d';
  ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#141005'; ctx.lineWidth = 3.5; ctx.stroke();
  ctx.fillStyle = '#f5b921'; // hood
  ctx.beginPath(); ctx.arc(p.x, p.y - 2, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#141005'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(p.x + Math.cos(p.facing) * 3, p.y - 2 + Math.sin(p.facing) * 3, 5.5, 0, Math.PI * 2); ctx.fill();
  // facing tick + tape on the back once taken
  ctx.strokeStyle = '#141005'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.facing) * 20, p.y + Math.sin(p.facing) * 20); ctx.stroke();
  if (game.hasTape) {
    ctx.fillStyle = C.tape;
    ctx.beginPath(); ctx.roundRect(p.x - 11, p.y + 8, 22, 13, 3); ctx.fill();
    ctx.strokeStyle = '#5c0d08'; ctx.lineWidth = 2; ctx.stroke();
  }
  label(ctx, 'YOU', p.x, p.y - 32, '#ffffff', 13);
  const seen = game.guards.some((g) => g.sees);
  const ly = p.y > 716 ? p.y - 62 : p.y + 46; // never clipped by the hint strip
  if (seen) label(ctx, 'SEEN', p.x, ly, C.bad, 15);
  else if (game.pump.masks(p.x, p.y)) label(ctx, 'MASKED', p.x, ly, C.good, 15);
  else if (game.playerLight < 0.24) label(ctx, 'HIDDEN', p.x, ly, '#bfe8ff', 14);
}

function drawBolts(ctx, game) {
  for (const b of game.bolts.flying) {
    const t = b.t / b.dur;
    const x = b.x + (b.tx - b.x) * t, y = b.y + (b.ty - b.y) * t - Math.sin(t * Math.PI) * 26;
    ctx.fillStyle = '#d7e6ec';
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#22303a'; ctx.lineWidth = 2; ctx.stroke();
  }
  for (const l of game.bolts.landed) {
    const r = 14 + l.age * 95;
    ctx.strokeStyle = `rgba(255,214,120,${Math.max(0, 0.9 - l.age * 0.34)})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(l.x, l.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#d7e6ec';
    ctx.beginPath(); ctx.arc(l.x, l.y, 4.5, 0, Math.PI * 2); ctx.fill();
    if (l.age < 1.4) label(ctx, 'CLINK!', l.x, l.y - 22, '#ffd678', 13);
  }
}

function drawHud(ctx, game) {
  ctx.fillStyle = '#08161f'; ctx.fillRect(0, 0, VIEW.w, VIEW.top);
  ctx.fillStyle = 'rgba(255,182,72,.9)'; ctx.fillRect(0, VIEW.top - 3, VIEW.w, 3);
  ctx.textBaseline = 'middle';
  ctx.font = '900 24px system-ui,sans-serif'; ctx.fillStyle = C.ink;
  ctx.fillText('FLOATLINE', 18, 27);
  ctx.font = '700 13px system-ui,sans-serif'; ctx.fillStyle = C.ink2;
  ctx.fillText('CA TRIỀU MẤT ĐIỆN', 168, 28);
  // objective (escaped/caught replace it — never stale after the run ends)
  ctx.font = '800 17px system-ui,sans-serif';
  const objective = game.state === 'escaped' ? 'ESCAPED — TAPE RECOVERED'
    : game.state === 'caught' ? 'CAUGHT — THE KEEPERS GOT YOU'
    : game.hasTape ? 'TAPE TAKEN → REACH THE BOAT'
    : 'TAKE THE RED TAPE → THEN THE BOAT';
  ctx.fillStyle = game.state === 'escaped' || game.hasTape ? C.exit
    : game.state === 'caught' ? C.bad : '#ff8a80';
  ctx.fillText(objective, 330, 27);
  // pump + water gauge, kept clear of the BOLTS block at x=1090
  const px = 776;
  ctx.font = '800 14px system-ui,sans-serif';
  ctx.fillStyle = game.pump.on ? C.good : C.ink2;
  const pumpLabel = game.pump.on ? 'PUMP ON — masked · lit' : 'PUMP OFF — flooded';
  ctx.fillText(pumpLabel, px, 18);
  const pumpRight = px + ctx.measureText(pumpLabel).width;
  ctx.fillStyle = '#12262f'; ctx.fillRect(px, 30, 172, 12);
  ctx.fillStyle = '#2e9ec4'; ctx.fillRect(px, 30, 172 * game.pump.water, 12);
  ctx.strokeStyle = 'rgba(232,242,244,.5)'; ctx.lineWidth = 1; ctx.strokeRect(px, 30, 172, 12);
  // bolts + timer + eye
  ctx.font = '800 15px system-ui,sans-serif'; ctx.fillStyle = C.ink;
  ctx.fillText(`BOLTS ${'●'.repeat(game.bolts.left)}${'○'.repeat(3 - game.bolts.left)}`, 1090, 18);
  game.hudLayout = { objective, pumpRight: Math.round(pumpRight), boltsX: 1090 };
  const t = game.time;
  ctx.font = '800 15px ui-monospace,Menlo,monospace';
  ctx.fillText(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`, 1188, 18);
  const worst = Math.max(...game.guards.map((g) => g.suspicion));
  ctx.fillStyle = '#12262f'; ctx.fillRect(1090, 30, 158, 12);
  ctx.fillStyle = worst > 0.66 ? C.bad : worst > 0.33 ? C.warn : C.good;
  ctx.fillRect(1090, 30, 158 * worst, 12);
  ctx.strokeStyle = 'rgba(232,242,244,.5)'; ctx.strokeRect(1090, 30, 158, 12);
  ctx.fillStyle = C.ink2; ctx.font = '700 11px system-ui,sans-serif';
  ctx.fillText('EYE', 1054, 37);
  // hint strip
  ctx.fillStyle = '#08161f'; ctx.fillRect(0, VIEW.bottom, VIEW.w, VIEW.h - VIEW.bottom);
  ctx.font = '800 16px system-ui,sans-serif'; ctx.fillStyle = C.ink;
  ctx.fillText('WASD move · SHIFT sneak · E at pump: drain low route · CLICK bolt: lure a keeper · R retry', 18, VIEW.bottom + 15);
}

function drawEndCard(ctx, game) {
  const s = game.stats;
  const x = 596, y = 448, w = 378, h = 212; // clear of the boat + YOU label
  ctx.fillStyle = 'rgba(5,18,26,.94)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = C.exit; ctx.lineWidth = 3; ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = '900 40px system-ui,sans-serif'; ctx.fillStyle = C.exit;
  ctx.fillText('ESCAPED', x + 26, y + 42);
  ctx.font = '800 17px system-ui,sans-serif'; ctx.fillStyle = '#ff8a80';
  ctx.fillText('TAPE RECOVERED', x + 26, y + 76);
  ctx.font = '600 16px system-ui,sans-serif'; ctx.fillStyle = C.ink;
  const route = s.usedLow && s.usedHigh ? 'low channel + catwalk' : s.usedLow ? 'low channel (pump)' : 'steel catwalk';
  const lines = [
    `Route: ${route}`,
    `Time ${s.time.toFixed(1)}s · near misses ${s.nearMisses} · spotted ${s.spotted}×`,
    `Bolts thrown ${s.boltsThrown} · caught ${s.caught}×`,
  ];
  lines.forEach((ln, i) => ctx.fillText(ln, x + 26, y + 108 + i * 25));
  ctx.font = '800 15px system-ui,sans-serif'; ctx.fillStyle = C.sodium;
  ctx.fillText('Press R to run it again', x + 26, y + h - 20);
}

export function draw(ctx, game) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawFloors(ctx, game);
  drawLampPools(ctx, game);
  drawTapeAndExit(ctx, game);
  drawPump(ctx, game);
  drawBlockers(ctx);
  for (const g of game.guards) drawGuard(ctx, g, game);
  drawBolts(ctx, game);
  drawPlayer(ctx, game);
  // frame
  ctx.strokeStyle = '#3d5a6c'; ctx.lineWidth = 4;
  ctx.strokeRect(VIEW.left, VIEW.top, VIEW.right - VIEW.left, VIEW.bottom - VIEW.top);
  // zone names, quiet
  ctx.font = '700 12px system-ui,sans-serif'; ctx.fillStyle = 'rgba(180,210,220,.5)';
  ctx.fillText('SERVICE TUNNEL', 30, 84);
  ctx.fillText('STEEL CATWALK', 330, 84);
  ctx.fillText('BROADCAST ROOM', 970, 84);
  ctx.fillText('PUMP HALL', 330, 330);
  // transient banner (near miss, tape taken, locked exit...)
  if (game.banner && game.time < game.banner.until) {
    label(ctx, game.banner.text, game.banner.x, game.banner.y, game.banner.color, 17);
  }
  if (game.state === 'caught') {
    ctx.fillStyle = 'rgba(120,8,8,.34)';
    ctx.fillRect(VIEW.left, VIEW.top, VIEW.right - VIEW.left, VIEW.bottom - VIEW.top);
    label(ctx, 'CAUGHT', game.player.x, game.player.y - 58, C.bad, 26);
  }
  if (game.state === 'escaped') drawEndCard(ctx, game);
  if (game.paused) label(ctx, 'PAUSED — P to resume', 640, 420, C.ink, 20);
  drawHud(ctx, game);
}
