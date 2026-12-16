// RETURN TO SENDER — renderer. Draws the paper-craft post office from the
// simulation state: ink-blue floor, cream paper walls, kraft parcel cover,
// amber vision cones clipped by the same segments that block detection,
// and the white stamp carrying its postcard. No game rules live here.


const PALETTE = {
  floor: '#173f66', floorAlt: '#1a456e', ink: '#0b2239', paper: '#fff3d6',
  paperInk: '#17263a', kraft: '#c98d4e', kraftDark: '#a96f35',
  cone: 'rgba(255,190,60,0.62)', coneEdge: '#ffb02e',
  coneHot: 'rgba(255,90,78,0.56)', exit: '#2ee6c8', stamp: '#c22e24',
  slate: '#33506e', slateLight: '#4a6d8f', cream: '#fff7e8',
};

const FONT = 'system-ui,"Segoe UI",Roboto,sans-serif';
const rr = (c, x, y, w, h, r) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};
const label = (c, text, x, y, size, color, align = 'center', weight = 700) => {
  c.fillStyle = color;
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(text, x, y);
};

function drawFloor(c, s) {
  c.fillStyle = PALETTE.floor;
  c.fillRect(0, 0, 1280, 720);
  const cell = 64;
  c.fillStyle = PALETTE.floorAlt;
  for (let y = 0; y < 720 / cell; y++)
    for (let x = 0; x < 1280 / cell; x++)
      if ((x + y) % 2 === 0) c.fillRect(x * cell, y * cell, cell, cell);
  // Faint dotted sorting lanes: the two routes, readable at a glance.
  c.save();
  c.strokeStyle = 'rgba(255,247,232,0.20)';
  c.lineWidth = 3;
  c.setLineDash([2, 12]);
  c.lineCap = 'round';
  const m = s.shift.mirror ? -1 : 1;
  const X = (x) => (s.shift.mirror ? 1280 - x : x);
  c.beginPath(); // short route
  c.moveTo(X(122), 604); c.lineTo(X(410), 604); c.lineTo(X(410), 300);
  c.lineTo(X(300), 210); c.lineTo(X(760), 104); c.lineTo(X(1104), 210);
  c.stroke();
  c.beginPath(); // long way
  c.moveTo(X(122), 604); c.lineTo(X(640), 648); c.lineTo(X(870), 560);
  c.lineTo(X(870), 300); c.lineTo(X(1104), 238);
  c.stroke();
  c.restore();
  void m;
  // Room edge
  c.strokeStyle = PALETTE.paper;
  c.lineWidth = 5;
  c.strokeRect(ROOM.x, ROOM.y, ROOM.w, ROOM.h);
  // Wall bins, purely dressing, kept dim so gameplay shapes win.
  c.fillStyle = 'rgba(255,243,214,0.10)';
  for (let i = 0; i < 7; i++) c.fillRect(90 + i * 160, 38, 104, 26);
  for (let i = 0; i < 7; i++) c.fillRect(90 + i * 160, 656, 104, 26);
}

function drawDivider(c, s) {
  const gaps = [GAP_SHORT, GAP_LONG].map((g) => s.shift.mirror
    ? { x1: 1280 - g.x2, x2: 1280 - g.x1 } : g).sort((a, b) => a.x1 - b.x1);
  let cursor = ROOM.x;
  const spans = [];
  for (const g of gaps) { spans.push([cursor, g.x1]); cursor = g.x2; }
  spans.push([cursor, ROOM.x + ROOM.w]);
  for (const [x1, x2] of spans) {
    if (x2 - x1 < 4) continue;
    c.fillStyle = 'rgba(0,0,0,0.28)';
    c.fillRect(x1, DIVIDER_Y - 7 + 5, x2 - x1, 14);
    c.fillStyle = PALETTE.paper;
    c.fillRect(x1, DIVIDER_Y - 7, x2 - x1, 14);
    // Airmail stripe ticks along the paper wall.
    c.save();
    c.beginPath(); c.rect(x1, DIVIDER_Y - 7, x2 - x1, 14); c.clip();
    for (let x = x1 - 14; x < x2 + 14; x += 28) {
      c.fillStyle = (Math.round(x / 28) % 2 === 0) ? PALETTE.stamp : '#2c5f9e';
      c.beginPath();
      c.moveTo(x, DIVIDER_Y + 7); c.lineTo(x + 10, DIVIDER_Y - 7);
      c.lineTo(x + 18, DIVIDER_Y - 7); c.lineTo(x + 8, DIVIDER_Y + 7);
      c.fill();
    }
    c.restore();
  }
  // Gap signs name the two routes where the choice happens.
  const sign = (gap, text, sub) => {
    const cx = s.shift.mirror ? 1280 - (gap.x1 + gap.x2) / 2 : (gap.x1 + gap.x2) / 2;
    rr(c, cx - 76, DIVIDER_Y + 16, 152, 40, 8);
    c.fillStyle = PALETTE.paper; c.fill();
    c.strokeStyle = PALETTE.paperInk; c.lineWidth = 2; c.stroke();
    label(c, text, cx, DIVIDER_Y + 29, 15, PALETTE.paperInk);
    label(c, sub, cx, DIVIDER_Y + 46, 10.5, PALETTE.paperInk, 'center', 600);
  };
  sign(GAP_SHORT, 'SHORT GAP', 'screened — Sorter-1 east');
  sign(GAP_LONG, 'LONG WAY', 'fold, then slip past 2');
}

function drawCover(c, s) {
  for (const b of s.shift.cover) {
    c.fillStyle = 'rgba(0,0,0,0.30)';
    rr(c, b.x + 4, b.y + 6, b.w, b.h, 6); c.fill();
    c.fillStyle = PALETTE.kraft;
    rr(c, b.x, b.y, b.w, b.h, 6); c.fill();
    c.strokeStyle = PALETTE.kraftDark; c.lineWidth = 3; c.stroke();
    c.strokeStyle = 'rgba(255,243,214,0.75)'; c.lineWidth = 7;
    c.beginPath();
    c.moveTo(b.x + b.w / 2, b.y + 3); c.lineTo(b.x + b.w / 2, b.y + b.h - 3);
    c.moveTo(b.x + 3, b.y + b.h / 2); c.lineTo(b.x + b.w - 3, b.y + b.h / 2);
    c.stroke();
    rr(c, b.x + 10, b.y + 8, 44, 20, 3);
    c.fillStyle = PALETTE.paper; c.fill();
    label(c, 'PARCEL', b.x + 32, b.y + 18, 10, PALETTE.paperInk);
  }
}

function drawExitAndStart(c, s) {
  const e = s.shift.exit;
  const pulse = s.reduced ? 0 : Math.sin(s.clock * 3) * 4;
  c.save();
  c.shadowColor = PALETTE.exit;
  c.shadowBlur = 22 + pulse;
  rr(c, e.x - 46, e.y - 34, 92, 68, 10);
  c.fillStyle = '#0d3f3a'; c.fill();
  c.restore();
  c.strokeStyle = PALETTE.exit; c.lineWidth = 4;
  rr(c, e.x - 46, e.y - 34, 92, 68, 10); c.stroke();
  c.fillStyle = PALETTE.exit;
  rr(c, e.x - 30, e.y - 6, 60, 10, 5); c.fill(); // the slot
  label(c, 'OUT', e.x, e.y - 20, 20, PALETTE.exit);
  label(c, 'post here', e.x, e.y + 20, 12, PALETTE.cream, 'center', 600);
  const st = s.shift.start;
  rr(c, st.x - 52, st.y - 30, 104, 60, 10);
  c.fillStyle = 'rgba(255,243,214,0.14)'; c.fill();
  c.strokeStyle = 'rgba(255,247,232,0.55)'; c.lineWidth = 2;
  c.setLineDash([6, 6]); c.stroke(); c.setLineDash([]);
  label(c, 'IN TRAY', st.x, st.y + 44, 12, PALETTE.cream);
}

function drawPads(c, s) {
  for (const pad of FOLD_PADS) {
    const near = s.nearPad && Math.hypot(s.player.x - pad.x, s.player.y - pad.y) < 96;
    c.beginPath();
    c.arc(pad.x, pad.y, 34, 0, Math.PI * 2);
    c.fillStyle = near ? 'rgba(255,176,46,0.30)' : 'rgba(255,243,214,0.12)';
    c.fill();
    c.strokeStyle = near ? PALETTE.coneEdge : 'rgba(255,247,232,0.7)';
    c.lineWidth = near ? 4 : 2;
    c.setLineDash([7, 6]); c.stroke(); c.setLineDash([]);
    label(c, 'FOLD', pad.x, pad.y - 8, 14, PALETTE.cream);
    label(c, 'Q / E', pad.x, pad.y + 11, 13, PALETTE.coneEdge);
  }
}

function drawPanel(c, s) {
  const seg = s.panelSeg;
  const ghost = panelSegment(s.panel.posture === 'left' ? 'right' : 'left', 1, s.shift.mirror);
  // Dashed ghost: where the wall would lean if you folded it now.
  c.save();
  c.strokeStyle = 'rgba(255,247,232,0.75)';
  c.lineWidth = 5;
  c.setLineDash([12, 10]);
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(ghost.x1, ghost.y1); c.lineTo(ghost.x2, ghost.y2); c.stroke();
  c.restore();
  // The solid paper wall: shadow, body, creases, hinge rivet.
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(0,0,0,0.32)'; c.lineWidth = 17;
  c.beginPath(); c.moveTo(seg.x1, seg.y1 + 6); c.lineTo(seg.x2, seg.y2 + 6); c.stroke();
  c.strokeStyle = PALETTE.paper; c.lineWidth = 15;
  c.beginPath(); c.moveTo(seg.x1, seg.y1); c.lineTo(seg.x2, seg.y2); c.stroke();
  c.strokeStyle = PALETTE.stamp; c.lineWidth = 3;
  c.beginPath(); c.moveTo(seg.x1, seg.y1); c.lineTo(seg.x2, seg.y2); c.stroke();
  for (let i = 1; i <= 3; i++) {
    const px = seg.x1 + (seg.x2 - seg.x1) * (i / 4);
    const py = seg.y1 + (seg.y2 - seg.y1) * (i / 4);
    const dx = seg.x2 - seg.x1, dy = seg.y2 - seg.y1;
    const len = Math.hypot(dx, dy) || 1;
    c.strokeStyle = 'rgba(23,38,58,0.45)'; c.lineWidth = 2;
    c.beginPath();
    c.moveTo(px - (dy / len) * 8, py + (dx / len) * 8);
    c.lineTo(px + (dy / len) * 8, py - (dx / len) * 8);
    c.stroke();
  }
  c.beginPath(); c.arc(HINGE.x, HINGE.y, 13, 0, Math.PI * 2);
  c.fillStyle = PALETTE.slateLight; c.fill();
  c.strokeStyle = PALETTE.paper; c.lineWidth = 3; c.stroke();
  c.beginPath(); c.arc(HINGE.x, HINGE.y, 4, 0, Math.PI * 2);
  c.fillStyle = PALETTE.paper; c.fill();
}

function drawCones(c, s) {
  s.machines.forEach((m, i) => {
    const poly = conePolygon(m, s.segs);
    const hot = s.seenBy === i;
    c.beginPath();
    poly.forEach((p, j) => (j ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.fillStyle = hot ? PALETTE.coneHot : PALETTE.cone;
    c.fill();
    c.strokeStyle = hot ? '#ff5a4e' : 'rgba(255,176,46,0.85)';
    c.lineWidth = hot ? 3 : 2;
    c.stroke();
  });
}

function drawMachine(c, s, m, i) {
  const hot = s.seenBy === i;
  const wary = !hot && s.suspicion > 0.25 && s.lastSeenBy === i;
  c.save();
  c.translate(m.x, m.y);
  c.fillStyle = 'rgba(0,0,0,0.32)';
  rr(c, -42, -24, 88, 58, 14); c.fill();
  c.fillStyle = PALETTE.slate;
  rr(c, -46, -30, 92, 60, 14); c.fill();
  c.strokeStyle = PALETTE.cream; c.lineWidth = 3; c.stroke();
  // Warning stripes on the body, rollers beneath.
  c.save();
  rr(c, -46, 12, 92, 18, 8); c.clip();
  for (let x = -52; x < 52; x += 20) {
    c.fillStyle = (Math.round(x / 20) % 2 === 0) ? PALETTE.coneEdge : PALETTE.ink;
    c.beginPath();
    c.moveTo(x, 30); c.lineTo(x + 10, 12); c.lineTo(x + 20, 12); c.lineTo(x + 10, 30);
    c.fill();
  }
  c.restore();
  c.fillStyle = PALETTE.slateLight;
  for (const rx of [-28, 0, 28]) { c.beginPath(); c.arc(rx, 36, 8, 0, Math.PI * 2); c.fill(); }
  // Eye lens turned toward the cone direction.
  const ex = Math.cos(m.angle) * 20, ey = Math.sin(m.angle) * 14 - 6;
  c.beginPath(); c.arc(ex, ey, 15, 0, Math.PI * 2);
  c.fillStyle = PALETTE.paper; c.fill();
  c.strokeStyle = PALETTE.ink; c.lineWidth = 3; c.stroke();
  c.beginPath(); c.arc(ex + Math.cos(m.angle) * 5, ey + Math.sin(m.angle) * 5, 7, 0, Math.PI * 2);
  c.fillStyle = hot ? PALETTE.stamp : PALETTE.ink; c.fill();
  label(c, m.id, hot || wary ? -12 : 0, -44, 13, PALETTE.cream);
  if (hot || wary) {
    c.beginPath(); c.arc(40, -46, 15, 0, Math.PI * 2);
    c.fillStyle = hot ? PALETTE.stamp : PALETTE.coneEdge; c.fill();
    c.strokeStyle = PALETTE.paper; c.lineWidth = 3; c.stroke();
    label(c, hot ? '!' : '?', 40, -45, 19, hot ? '#ffffff' : PALETTE.paperInk);
  }
  c.restore();
}

function drawPlayer(c, s) {
  const p = s.player;
  const bob = s.reduced || !p.moving ? 0 : Math.sin(p.stepPhase) * 2.5;
  c.save();
  c.translate(p.x, p.y + bob * 0.4);
  c.scale(1.18, 1.18);
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(3, 24, 24, 8, 0, 0, Math.PI * 2); c.fill();
  // Feet
  c.fillStyle = PALETTE.paperInk;
  const stride = p.moving && !s.reduced ? Math.sin(p.stepPhase) * 8 : 0;
  rr(c, -16 + stride, 16, 13, 9, 4); c.fill();
  rr(c, 4 - stride, 16, 13, 9, 4); c.fill();
  c.rotate(p.tilt);
  // Postcard carried on its back, peeking out top-right.
  c.save();
  c.rotate(0.16);
  rr(c, 2, -34, 40, 28, 3);
  c.fillStyle = '#ffe9b8'; c.fill();
  c.strokeStyle = PALETTE.kraftDark; c.lineWidth = 2; c.stroke();
  c.strokeStyle = 'rgba(23,38,58,0.55)'; c.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    c.beginPath(); c.moveTo(8, -26 + i * 7); c.lineTo(30 - i * 5, -26 + i * 7); c.stroke();
  }
  c.restore();
  // Stamp body with perforated edge.
  rr(c, -22, -26, 44, 48, 5);
  c.fillStyle = '#ffffff'; c.fill();
  c.strokeStyle = PALETTE.paperInk; c.lineWidth = 2.5; c.stroke();
  c.fillStyle = PALETTE.floor;
  for (let x = -18; x <= 18; x += 9) {
    c.beginPath(); c.arc(x, -26, 2.6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(x, 22, 2.6, 0, Math.PI * 2); c.fill();
  }
  for (let y = -17; y <= 13; y += 9) {
    c.beginPath(); c.arc(-22, y, 2.6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(22, y, 2.6, 0, Math.PI * 2); c.fill();
  }
  // Printed scene + red postmark + face.
  rr(c, -15, -19, 30, 26, 3);
  c.fillStyle = '#7fc4e8'; c.fill();
  c.beginPath(); c.arc(7, -12, 5, 0, Math.PI * 2);
  c.fillStyle = PALETTE.coneEdge; c.fill();
  c.fillStyle = '#3f8f5f';
  c.beginPath(); c.moveTo(-15, 7); c.lineTo(-4, -6); c.lineTo(4, 7); c.fill();
  c.beginPath(); c.moveTo(-2, 7); c.lineTo(8, -4); c.lineTo(15, 7); c.fill();
  c.strokeStyle = PALETTE.stamp; c.lineWidth = 2.5;
  c.beginPath(); c.arc(13, -14, 10, 0, Math.PI * 2); c.stroke();
  c.fillStyle = PALETTE.paperInk;
  c.beginPath(); c.arc(-6, 13, 2.6, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(6, 13, 2.6, 0, Math.PI * 2); c.fill();
  c.strokeStyle = PALETTE.paperInk; c.lineWidth = 2;
  c.beginPath();
  if (s.suspicion > 0.55) c.arc(0, 21, 4, Math.PI * 1.15, Math.PI * 1.85);
  else c.arc(0, 15, 5, Math.PI * 0.15, Math.PI * 0.85);
  c.stroke();
  label(c, '1st', -11, -14, 10, PALETTE.paperInk);
  c.restore();
  // Suspicion mini-meter over the stamp: segments + eye, not colour alone.
  if (s.suspicion > 0.02 && s.phase === 'playing') {
    const w = 64, x = p.x - w / 2, y = p.y - 58;
    rr(c, x - 3, y - 3, w + 6, 15, 7);
    c.fillStyle = 'rgba(11,34,57,0.88)'; c.fill();
    for (let i = 0; i < 10; i++) {
      c.fillStyle = s.suspicion * 10 > i
        ? (i >= 7 ? '#ff5a4e' : PALETTE.coneEdge) : 'rgba(255,247,232,0.25)';
      c.fillRect(x + i * (w / 10) + 1, y, w / 10 - 2, 9);
    }
  }
}

function panelCard(c, title, lines, accent) {
  const w = 560, h = 92 + lines.length * 30;
  const x = 640 - w / 2, y = 360 - h / 2;
  c.fillStyle = 'rgba(11,34,57,0.45)';
  c.fillRect(0, 0, 1280, 720);
  c.fillStyle = 'rgba(0,0,0,0.35)';
  rr(c, x + 6, y + 8, w, h, 16); c.fill();
  rr(c, x, y, w, h, 16);
  c.fillStyle = PALETTE.paper; c.fill();
  c.strokeStyle = accent; c.lineWidth = 5; c.stroke();
  label(c, title, 640, y + 42, 30, PALETTE.paperInk);
  lines.forEach((ln, i) => label(c, ln, 640, y + 84 + i * 30, 17, PALETTE.paperInk, 'center', 600));
}

function draw(c, s) {
  drawFloor(c, s);
  drawExitAndStart(c, s);
  drawCones(c, s);
  drawDivider(c, s);
  drawCover(c, s);
  drawPads(c, s);
  drawPanel(c, s);
  s.machines.forEach((m, i) => drawMachine(c, s, m, i));
  drawPlayer(c, s);

  if (s.phase === 'ready') {
    const w = 880, x = 640 - w / 2, y = 584;
    rr(c, x, y, w, 116, 14);
    c.fillStyle = 'rgba(11,34,57,0.92)'; c.fill();
    c.strokeStyle = PALETTE.coneEdge; c.lineWidth = 3; c.stroke();
    label(c, 'Carry the postcard to the teal OUT slot, unseen.', 640, y + 26, 20, PALETTE.cream);
    label(c, 'SHORT GAP is screened, but Sorter-1 owns the run east to OUT.',
      640, y + 54, 15, PALETTE.cream, 'center', 600);
    label(c, 'LONG WAY: fold the paper wall at a FOLD pad (Q / E), then slip past Sorter-2.',
      640, y + 78, 15, PALETTE.cream, 'center', 600);
    label(c, 'Move with WASD, arrows or click — clock starts when you move. S needs a fold.',
      640, y + 102, 14, PALETTE.coneEdge, 'center', 600);
  }
  if (s.phase === 'caught') {
    c.save();
    c.translate(640, 330);
    c.rotate(-0.09);
    rr(c, -250, -58, 500, 116, 12);
    c.strokeStyle = PALETTE.stamp; c.lineWidth = 7; c.stroke();
    label(c, 'RETURNED TO SENDER', 0, -14, 40, PALETTE.stamp);
    label(c, 'spotted — back to the IN tray you go', 0, 26, 17, PALETTE.stamp, 'center', 600);
    c.restore();
    label(c, 'Press R or click to try the shift again', 640, 452, 18, PALETTE.cream);
  }
  if (s.phase === 'shiftDone' || s.phase === 'done') {
    const r = s.result;
    const lines = [
      `Route: ${r.route}   ·   Time ${r.timeText}   ·   Folds ${r.folds}`,
      `Suspicion peaks ${r.peaks}   ·   Caught ${r.caught}   ·   Grade ${r.grade}`,
      s.phase === 'done'
        ? 'All three shifts delivered. Press R to play again.'
        : `Shift ${s.shift.n + 1} is faster${s.shift.n === 1 ? ' and mirrored' : ''}. Press Enter or click.`,
    ];
    panelCard(c, s.phase === 'done' ? 'DELIVERED — ALL SHIFTS' : `DELIVERED — SHIFT ${s.shift.n}`, lines, PALETTE.exit);
  }
  if (s.paused && s.phase === 'playing') {
    c.fillStyle = 'rgba(11,34,57,0.55)';
    c.fillRect(0, 0, 1280, 720);
    label(c, 'PAUSED', 640, 340, 44, PALETTE.cream);
    label(c, 'Press P to resume', 640, 386, 18, PALETTE.cream, 'center', 600);
  }
}
