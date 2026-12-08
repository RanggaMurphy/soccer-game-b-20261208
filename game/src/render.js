// Meridian Cup — render.js
// Everything on screen: night stadium, striped pitch, goals with nets,
// players, ball with height shadow, crowd, HUD, banners and menu screens.
// The world layer is drawn through the camera transform; the HUD is drawn
// in fixed screen space on top.

import { VIEW_W, VIEW_H, FIELD, FIELD_CX, FIELD_CY, GOAL, PLAYER_R, BALL_R, TEAMS, COLORS, clamp } from './config.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = COLORS.hudBg;
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudLine;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, weight = 800, align = 'center', font = 'Arial') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawPitch(ctx) {
  // Mow stripes.
  const stripes = 10;
  const sw = FIELD.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.pitchA : COLORS.pitchB;
    ctx.fillRect(FIELD.x + i * sw, FIELD.y, sw + 1, FIELD.h);
  }
  ctx.strokeStyle = COLORS.pitchLine;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(FIELD_CX, FIELD.y);
  ctx.lineTo(FIELD_CX, FIELD.y + FIELD.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(FIELD_CX, FIELD_CY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.pitchLine;
  ctx.beginPath();
  ctx.arc(FIELD_CX, FIELD_CY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes on both ends.
  for (const side of [-1, 1]) {
    const gx = side < 0 ? FIELD.x : FIELD.x + FIELD.w;
    const dir = side < 0 ? 1 : -1; // inward
    // Penalty box: 150 deep, 330 wide.
    ctx.strokeRect(Math.min(gx, gx + dir * 150), FIELD_CY - 165, 150, 330);
    // Six-yard box: 55 deep, 200 wide.
    ctx.strokeRect(Math.min(gx, gx + dir * 55), FIELD_CY - 100, 55, 200);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(gx + dir * 108, FIELD_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc (outside the box).
    ctx.beginPath();
    ctx.arc(gx + dir * 108, FIELD_CY, 62, side < 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side < 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [FIELD.y, FIELD.y + FIELD.h]) {
      ctx.beginPath();
      ctx.arc(gx, cy, 16, side < 0 ? (cy === FIELD.y ? 0 : -Math.PI / 2) : (cy === FIELD.y ? Math.PI / 2 : Math.PI), side < 0 ? (cy === FIELD.y ? Math.PI / 2 : 0) : (cy === FIELD.y ? Math.PI : Math.PI * 1.5));
      ctx.stroke();
    }
  }
}

function drawGoal(ctx, side) {
  // side -1 = left goal, +1 = right goal. Net box extends outward.
  const gx = side < 0 ? FIELD.x : FIELD.x + FIELD.w;
  const top = FIELD_CY - GOAL.width / 2;
  const x0 = side < 0 ? gx - GOAL.depth : gx;
  // Net fill.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(x0, top, GOAL.depth, GOAL.width);
  // Mesh.
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const y = top + (GOAL.width / 8) * i;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + GOAL.depth, y);
    ctx.stroke();
  }
  for (let i = 1; i < 4; i++) {
    const x = x0 + (GOAL.depth / 4) * i;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top + GOAL.width);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0, top, GOAL.depth, GOAL.width);
  // Posts.
  for (const py of [top, top + GOAL.width]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx, py, GOAL.postR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c8c8c8';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawPlayer(ctx, p, isSelected, time) {
  const team = TEAMS[p.team];
  const isKeeper = p.role === 'GK';
  const body = isKeeper ? team.keeper : team.primary;
  // Drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER_R * 0.85, PLAYER_R * 0.9, PLAYER_R * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  // Selection ring (pulsing gold) + stamina bar.
  if (isSelected) {
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (PLAYER_R + 6) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    // Stamina bar under the player.
    const bw = 46;
    const bx = p.x - bw / 2;
    const by = p.y + PLAYER_R + 9;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, bx - 1, by - 1, bw + 2, 7, 3);
    ctx.fill();
    ctx.fillStyle = p.stamina > 30 ? '#37d67a' : '#ff5a3c';
    rr(ctx, bx, by, bw * clamp(p.stamina / 100, 0, 1), 5, 2);
    ctx.fill();
  }
  // Running bob.
  const bob = p.speed > 30 ? Math.sin(p.animPhase) * 1.5 : 0;
  // Body.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob * 0.3, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.dir) * (PLAYER_R - 2), p.y + Math.sin(p.dir) * (PLAYER_R - 2));
  ctx.lineTo(p.x + Math.cos(p.dir) * (PLAYER_R + 6), p.y + Math.sin(p.dir) * (PLAYER_R + 6));
  ctx.stroke();
  // Number.
  text(ctx, String(p.num), p.x, p.y + bob * 0.3 + 0.5, 12, '#ffffff', 800);
  // Keeper gloves hint.
  if (isKeeper) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(p.x - 5, p.y + PLAYER_R - 3, 2.5, 0, Math.PI * 2);
    ctx.arc(p.x + 5, p.y + PLAYER_R - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx, ball) {
  const h = ball.z || 0;
  const scale = 1 + h / 260; // lofted ball looks bigger
  const shScale = Math.max(0.45, 1 - h / 220);
  // Shadow stays on the turf and shrinks as the ball rises.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL_R * shScale, BALL_R * 0.45 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - h;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_R * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Pentagon-ish patches rotating with the ball.
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath();
  ctx.arc(ball.x + Math.cos(ball.spin) * 3, by + Math.sin(ball.spin) * 3, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - Math.cos(ball.spin * 0.7) * 3.4, by - Math.sin(ball.spin * 0.7) * 3.4, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawHUD(ctx, m) {
  // Scoreboard, top centre.
  const w = 330;
  const x = VIEW_W / 2 - w / 2;
  panel(ctx, x, 12, w, 58, 12);
  text(ctx, TEAMS[0].short, x + 52, 32, 22, TEAMS[0].primary, 900);
  text(ctx, String(m.score[0]), x + 132, 32, 26, '#ffffff', 900);
  text(ctx, '-', x + 165, 32, 22, 'rgba(255,255,255,0.6)', 800);
  text(ctx, String(m.score[1]), x + 198, 32, 26, '#ffffff', 900);
  text(ctx, TEAMS[1].short, x + 278, 32, 22, TEAMS[1].primary, 900);
  const halfLabel = m.mode === 'title' ? 'KICK-OFF' : `HALF ${m.half}`;
  text(ctx, `${m.clockDisplay()}  ·  ${halfLabel}`, VIEW_W / 2, 56, 12, 'rgba(255,255,255,0.75)', 700);
  // Mute state, top right (on a dark pill so the floodlight glow can't wash it out).
  panel(ctx, VIEW_W - 150, 14, 134, 44, 10);
  text(ctx, m.audio.muted ? 'MUTED (M)' : 'SOUND ON (M)', VIEW_W - 83, 30, 12, 'rgba(255,255,255,0.85)', 700);
  text(ctx, 'P pause', VIEW_W - 83, 50, 12, 'rgba(255,255,255,0.85)', 700);
  // Ticker under the scoreboard.
  panel(ctx, VIEW_W / 2 - 320, 78, 640, 26, 13);
  text(ctx, m.tickerText, VIEW_W / 2, 91, 13, '#ffe9a8', 600);
  // Restart label.
  if (m.freezeT > 0 && m.restartInfo) {
    text(ctx, m.restartInfo.label, VIEW_W / 2, 130, 20, '#ffffff', 800);
  }
  // Shot power meter while charging.
  if (m.charging && m.selectedPlayer && m.ball.owner === m.selectedPlayer) {
    const bw = 180;
    const bx = VIEW_W / 2 - bw / 2;
    const by = VIEW_H - 64;
    panel(ctx, bx - 10, by - 16, bw + 20, 40, 10);
    text(ctx, 'SHOT POWER', VIEW_W / 2, by - 5, 11, 'rgba(255,255,255,0.8)', 700);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    rr(ctx, bx, by + 4, bw, 9, 4);
    ctx.fill();
    const grad = m.shotCharge;
    ctx.fillStyle = grad < 0.5 ? '#37d67a' : grad < 0.8 ? '#ffc53d' : '#ff5a3c';
    rr(ctx, bx, by + 4, bw * grad, 9, 4);
    ctx.fill();
  }
}

function drawAim(ctx, m, input) {
  if (m.mode !== 'play' || !input.mouse.aiming) return;
  const sel = m.selectedPlayer;
  if (!sel || m.ball.owner !== sel) return;
  const from = { x: m.ball.x, y: m.ball.y - (m.ball.z || 0) };
  const to = { x: input.mouse.x, y: input.mouse.y };
  ctx.save();
  ctx.strokeStyle = 'rgba(255,197,61,0.95)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const ang = Math.atan2(to.y - from.y, to.x - from.x);
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - Math.cos(ang - 0.45) * 14, to.y - Math.sin(ang - 0.45) * 14);
  ctx.lineTo(to.x - Math.cos(ang + 0.45) * 14, to.y - Math.sin(ang + 0.45) * 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBanner(ctx, m) {
  if (!m.banner) return;
  const t = m.banner.t;
  const pop = t < 0.25 ? 0.6 + (t / 0.25) * 0.4 : 1;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300);
  ctx.scale(pop, pop);
  ctx.globalAlpha = t > m.banner.dur - 0.4 ? Math.max(0, (m.banner.dur - t) / 0.4) : 1;
  ctx.fillStyle = 'rgba(8,14,30,0.55)';
  rr(ctx, -330, -78, 660, 156, 18);
  ctx.fill();
  text(ctx, m.banner.text, 0, -28, 74, COLORS.gold, 900);
  text(ctx, m.banner.sub, 0, 34, 22, '#ffffff', 700);
  ctx.restore();
}

function drawCountdown(ctx, m) {
  const n = Math.ceil(m.countdownT);
  ctx.fillStyle = 'rgba(8,14,30,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, m.half === 1 ? 'KICK-OFF' : 'SECOND HALF', VIEW_W / 2, 300, 30, 'rgba(255,255,255,0.85)', 800);
  text(ctx, String(Math.max(1, n)), VIEW_W / 2, 400, 110, COLORS.gold, 900);
  text(ctx, `${TEAMS[0].name}  vs  ${TEAMS[1].name}`, VIEW_W / 2, 500, 22, '#ffffff', 700);
}

function drawTitle(ctx, time) {
  ctx.fillStyle = 'rgba(6,10,24,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const pulse = 0.75 + Math.sin(time * 3) * 0.25;
  text(ctx, 'MERIDIAN CUP', VIEW_W / 2, 190, 76, COLORS.gold, 900);
  text(ctx, 'NIGHT FOOTBALL AT THE MERIDIAN BOWL', VIEW_W / 2, 248, 20, '#ffffff', 700);
  // Matchup chips.
  panel(ctx, VIEW_W / 2 - 330, 290, 300, 64, 12);
  text(ctx, TEAMS[0].name, VIEW_W / 2 - 180, 322, 20, TEAMS[0].light, 800);
  text(ctx, 'VS', VIEW_W / 2, 322, 20, '#ffffff', 900);
  panel(ctx, VIEW_W / 2 + 30, 290, 300, 64, 12);
  text(ctx, TEAMS[1].name, VIEW_W / 2 + 180, 322, 20, TEAMS[1].light, 800);
  const lines = [
    'MOVE  —  WASD / Arrow keys      SPRINT  —  Shift',
    'PASS  —  X / J      THROUGH BALL  —  C / L',
    'SHOOT  —  hold Space / K (power) or click the pitch to aim',
    'SWITCH PLAYER  —  Tab / Q      PAUSE  —  P      MUTE  —  M',
    'First to glory over two 90-second halves. No offside — just football.',
  ];
  lines.forEach((l, i) => text(ctx, l, VIEW_W / 2, 400 + i * 30, 16, 'rgba(255,255,255,0.85)', 600));
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS ENTER OR CLICK TO KICK OFF', VIEW_W / 2, 590, 24, COLORS.gold, 900);
  ctx.globalAlpha = 1;
  text(ctx, '5 v 5  ·  You are the Azure Falcons (blue)', VIEW_W / 2, 640, 14, 'rgba(255,255,255,0.6)', 600);
}

function drawHalftime(ctx, m) {
  ctx.fillStyle = 'rgba(6,10,24,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'HALF-TIME', VIEW_W / 2, 220, 56, COLORS.gold, 900);
  text(ctx, `${TEAMS[0].name}  ${m.score[0]}  —  ${m.score[1]}  ${TEAMS[1].name}`, VIEW_W / 2, 300, 28, '#ffffff', 800);
  text(ctx, 'Teams switch ends. Vipers kick off the second half.', VIEW_W / 2, 360, 17, 'rgba(255,255,255,0.8)', 600);
  panel(ctx, 490, 520, 300, 64, 12);
  text(ctx, 'START 2ND HALF  →', VIEW_W / 2, 552, 20, '#ffffff', 800);
}

function drawFulltime(ctx, m) {
  ctx.fillStyle = 'rgba(6,10,24,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const [a, b] = m.score;
  const result = a > b ? `${TEAMS[0].name.toUpperCase()} WIN!` : b > a ? `${TEAMS[1].name.toUpperCase()} WIN!` : 'DRAW UNDER THE LIGHTS';
  text(ctx, 'FULL TIME', VIEW_W / 2, 150, 30, 'rgba(255,255,255,0.8)', 800);
  text(ctx, result, VIEW_W / 2, 210, 52, a >= b ? COLORS.gold : TEAMS[1].light, 900);
  text(ctx, `${TEAMS[0].name}  ${a}  —  ${b}  ${TEAMS[1].name}`, VIEW_W / 2, 280, 30, '#ffffff', 800);
  // Stats table.
  const totalPoss = Math.max(1, m.stats.possession[0] + m.stats.possession[1]);
  const rows = [
    ['Shots', m.stats.shots[0], m.stats.shots[1]],
    ['Passes completed', m.stats.passesMade[0], m.stats.passesMade[1]],
    ['Passes attempted', m.stats.passesAtt[0], m.stats.passesAtt[1]],
    ['Possession %', Math.round((m.stats.possession[0] / totalPoss) * 100), Math.round((m.stats.possession[1] / totalPoss) * 100)],
  ];
  panel(ctx, VIEW_W / 2 - 260, 320, 520, 40 + rows.length * 44, 14);
  text(ctx, 'MATCH STATS', VIEW_W / 2, 346, 16, COLORS.gold, 800);
  rows.forEach((r, i) => {
    const y = 384 + i * 44;
    text(ctx, r[0], VIEW_W / 2, y, 17, 'rgba(255,255,255,0.85)', 600);
    text(ctx, String(r[1]), VIEW_W / 2 - 210, y, 19, TEAMS[0].light, 800);
    text(ctx, String(r[2]), VIEW_W / 2 + 210, y, 19, TEAMS[1].light, 800);
  });
  panel(ctx, 490, 640, 300, 64, 12);
  text(ctx, 'PLAY AGAIN  ↻', VIEW_W / 2, 672, 20, '#ffffff', 800);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6,10,24,0.65)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PAUSED', VIEW_W / 2, 360, 56, '#ffffff', 900);
  text(ctx, 'Press P or Enter to resume', VIEW_W / 2, 430, 18, 'rgba(255,255,255,0.8)', 600);
}

export function render(ctx, m, input, particles, time) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Night backdrop.
  ctx.fillStyle = COLORS.night;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Floodlight glow wash.
  const glow = ctx.createRadialGradient(FIELD_CX, FIELD_CY, 100, FIELD_CX, FIELD_CY, 720);
  glow.addColorStop(0, 'rgba(255,244,200,0.10)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // ---- world layer (camera) ----
  ctx.save();
  const shX = m.cam.shake > 0 ? (Math.random() - 0.5) * m.cam.shake : 0;
  const shY = m.cam.shake > 0 ? (Math.random() - 0.5) * m.cam.shake : 0;
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(m.cam.zoom, m.cam.zoom);
  ctx.translate(-m.cam.x + shX, -m.cam.y + shY);

  // Stands: dark ring around the pitch.
  ctx.fillStyle = COLORS.standA;
  ctx.fillRect(8, 18, VIEW_W - 16, FIELD.y - 40);
  ctx.fillRect(8, FIELD.y + FIELD.h + 22, VIEW_W - 16, VIEW_H - FIELD.y - FIELD.h - 40);
  ctx.fillStyle = COLORS.standB;
  ctx.fillRect(8, FIELD.y - 8, FIELD.x - 30, FIELD.h + 16);
  ctx.fillRect(FIELD.x + FIELD.w + 22, FIELD.y - 8, VIEW_W - FIELD.x - FIELD.w - 30, FIELD.h + 16);
  // Roof line at the top.
  ctx.fillStyle = COLORS.standRoof;
  ctx.fillRect(0, 0, VIEW_W, 16);
  // Floodlight masts (glow dots at the corners).
  for (const [fx, fy] of [[40, 40], [VIEW_W - 40, 40], [40, VIEW_H - 40], [VIEW_W - 40, VIEW_H - 40]]) {
    const g = ctx.createRadialGradient(fx, fy, 2, fx, fy, 60);
    g.addColorStop(0, 'rgba(255,250,210,0.8)');
    g.addColorStop(1, 'rgba(255,250,210,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, 60, 0, Math.PI * 2);
    ctx.fill();
  }
  particles.drawCrowd(ctx);
  drawPitch(ctx);
  drawGoal(ctx, -1);
  drawGoal(ctx, 1);
  particles.drawTrail(ctx, m.ball);
  // Players: keepers first so outfielders draw on top, ball last.
  const sorted = [...m.players].sort((a, b) => (a.role === 'GK' ? -1 : 1) - (b.role === 'GK' ? -1 : 1));
  for (const p of sorted) drawPlayer(ctx, p, p === m.selectedPlayer && (m.mode === 'play' || m.mode === 'pause'), time);
  drawBall(ctx, m.ball);
  particles.draw(ctx);
  drawAim(ctx, m, input);
  ctx.restore();

  // ---- fixed HUD + screens ----
  drawHUD(ctx, m);
  drawBanner(ctx, m);
  if (m.mode === 'title') drawTitle(ctx, time);
  else if (m.mode === 'countdown') drawCountdown(ctx, m);
  else if (m.mode === 'halftime') drawHalftime(ctx, m);
  else if (m.mode === 'fulltime') drawFulltime(ctx, m);
  else if (m.mode === 'pause') drawPause(ctx);
}
