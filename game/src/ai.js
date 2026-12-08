// Meridian Cup — ai.js
// Team-mate and opponent intelligence: support runs, pressing, marking,
// tackling, attacking passes and shots, and both goalkeepers. The AI only
// sets movement targets and calls the match's action callbacks (pass /
// through / shoot) — it never touches match state directly.

import { FIELD, FIELD_CX, FIELD_CY, GOAL, TUNE, clamp, dist } from './config.js';
import { steerPlayer } from './physics.js';

function goalCenter(m, team) {
  // The goal the given team is ATTACKING.
  const dir = m.attackDir(team);
  return { x: dir > 0 ? FIELD.x + FIELD.w : FIELD.x, y: FIELD_CY };
}
function ownGoalCenter(m, team) {
  const dir = m.attackDir(team);
  return { x: dir > 0 ? FIELD.x : FIELD.x + FIELD.w, y: FIELD_CY };
}
function speedFor(p, want, dt) {
  const tired = p.stamina < 15 ? TUNE.staminaLowSlow : 1;
  const cap = want * tired;
  steerPlayer(p, p._mx || 0, p._my || 0, cap, dt);
}

// Steer `p` toward a point, arriving gently. Returns distance remaining.
export function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p._mx = 0; p._my = 0;
    speedFor(p, 0, dt);
    return d;
  }
  p._mx = dx / d;
  p._my = dy / d;
  // Ease off when close so players do not orbit their spot.
  const s = d < 60 ? speed * (0.35 + 0.65 * (d / 60)) : speed;
  speedFor(p, s, dt);
  return d;
}

// Pick the best team-mate to pass to: prefers players ahead in the facing
// direction, in space, and not too close. `forwardBias` 0..1 weights
// progress up the pitch.
export function pickPassTarget(m, from, forwardBias = 0.6) {
  const mates = m.players.filter((p) => p.team === from.team && p !== from);
  if (!mates.length) return null;
  const dir = m.attackDir(from.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - from.x;
    const dy = mate.y - from.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    // Alignment with the carrier's facing direction.
    const facing = Math.cos(from.dir) * dx + Math.sin(from.dir) * dy;
    const align = d > 0 ? facing / d : 0;
    // How far up the pitch (toward the opponent goal) is this mate?
    const progress = ((mate.x - FIELD_CX) * dir) / (FIELD.w / 2);
    // Space: distance to the nearest opponent.
    let nearestOpp = Infinity;
    for (const o of m.players) {
      if (o.team !== from.team) nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, o.x, o.y));
    }
    const space = clamp(nearestOpp / 160, 0, 1);
    const score = align * 1.4 + progress * forwardBias + space * 1.1 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Through ball: the furthest-forward team-mate, to be played into space
// ahead of them rather than to their feet.
export function pickThroughTarget(m, from) {
  const mates = m.players.filter((p) => p.team === from.team && p !== from && p.role !== 'GK');
  if (!mates.length) return null;
  const dir = m.attackDir(from.team);
  let best = mates[0];
  for (const mate of mates) {
    if ((mate.x - FIELD_CX) * dir > (best.x - FIELD_CX) * dir) best = mate;
  }
  return best;
}

function nearestOpponent(m, p) {
  let best = null;
  let bd = Infinity;
  for (const o of m.players) {
    if (o.team === p.team) continue;
    const d = dist(p.x, p.y, o.x, o.y);
    if (d < bd) { bd = d; best = o; }
  }
  return { opp: best, d: bd };
}

function carrierThink(m, p, dt) {
  // AI with the ball: dribble upfield, shoot in range, pass under pressure.
  p.aiTimer = (p.aiTimer || 0) - dt;
  const gc = goalCenter(m, p.team);
  const dGoal = dist(p.x, p.y, gc.x, gc.y);
  const { opp, d } = nearestOpponent(m, p);
  const dir = m.attackDir(p.team);

  if (p.aiTimer <= 0) {
    if (dGoal < 300 && p.kickCooldown <= 0) {
      // In range: shoot. Better angle = more likely to pull the trigger.
      const angleOk = Math.abs(p.y - FIELD_CY) < 170 || dGoal < 190;
      if (angleOk && Math.random() < 0.75) {
        m.actions.shoot(p, 0.65 + Math.random() * 0.35);
        p.aiTimer = 0.8;
        return;
      }
    }
    if (d < 42 && p.kickCooldown <= 0) {
      // Pressured: slip a pass to the best team-mate.
      const mate = pickPassTarget(m, p, 0.7);
      if (mate && Math.random() < 0.85) {
        m.actions.pass(p, mate);
        p.aiTimer = 0.9;
        return;
      }
    }
    if (dGoal > 340 && Math.random() < 0.12 && p.kickCooldown <= 0) {
      // Occasionally thread a through ball for a runner.
      const runner = pickThroughTarget(m, p);
      if (runner && Math.random() < 0.6) {
        m.actions.through(p, runner);
        p.aiTimer = 1.0;
        return;
      }
    }
    p.aiTimer = 0.25 + Math.random() * 0.3;
  }

  // Dribble: head for the goal, but veer away from the nearest defender.
  let tx = gc.x;
  let ty = gc.y + (p.y - FIELD_CY) * 0.25;
  if (opp && d < 70) {
    const away = Math.atan2(p.y - opp.y, p.x - opp.x);
    tx = p.x + Math.cos(away) * 60 + dir * 50;
    ty = p.y + Math.sin(away) * 60;
  }
  // Stay inside the pitch.
  tx = clamp(tx, FIELD.x + 20, FIELD.x + FIELD.w - 20);
  ty = clamp(ty, FIELD.y + 20, FIELD.y + FIELD.h - 20);
  moveToward(p, tx, ty, TUNE.playerWalk * 0.95, dt);
}

function supportThink(m, p, dt) {
  // Off the ball, same team in possession: hold a useful shape — push up,
  // spread wide, and drift into space ahead of the ball.
  const ball = m.ball;
  const dir = m.attackDir(p.team);
  const carrier = ball.owner;
  // Anchor: formation spot shifted toward the attack as the ball advances.
  const push = clamp(((ball.x - FIELD_CX) * dir) / (FIELD.w / 2), -0.4, 0.8);
  let tx = p.homeX + dir * push * 150;
  let ty = p.homeY + (ball.y - FIELD_CY) * 0.18;
  // Forwards make runs in behind; midfielders offer a short option.
  if (p.role === 'FW') {
    tx = p.homeX + dir * (140 + push * 190);
    ty = clamp(ball.y + (p.idx % 2 === 0 ? -90 : 90), FIELD.y + 40, FIELD.y + FIELD.h - 40);
  } else if (p.role === 'MF') {
    tx = ball.x - dir * 130;
    ty = clamp(ball.y + (p.idx % 2 === 0 ? 110 : -110), FIELD.y + 40, FIELD.y + FIELD.h - 40);
  }
  // Never crowd the carrier.
  if (carrier && dist(tx, ty, carrier.x, carrier.y) < 70) {
    tx += dir * 90;
  }
  tx = clamp(tx, FIELD.x + 24, FIELD.x + FIELD.w - 24);
  ty = clamp(ty, FIELD.y + 24, FIELD.y + FIELD.h - 24);
  moveToward(p, tx, ty, TUNE.playerWalk * 0.82, dt);
}

function defendThink(m, p, dt) {
  const ball = m.ball;
  const carrier = ball.owner;
  const dir = m.attackDir(p.team);
  // Who on our team is closest to the ball? They press; the rest mark.
  let closest = null;
  let bd = Infinity;
  for (const t of m.players) {
    if (t.team !== p.team || t.role === 'GK') continue;
    const d = dist(t.x, t.y, ball.x, ball.y);
    if (d < bd) { bd = d; closest = t; }
  }
  if (closest === p) {
    // Press the carrier, aiming slightly goal-side to cut the shooting lane.
    const gc = ownGoalCenter(m, p.team);
    const mx = ball.x + (gc.x - ball.x) * 0.12;
    const my = ball.y + (gc.y - ball.y) * 0.12;
    moveToward(p, mx, my, TUNE.playerSprint * 0.92, dt);
    return;
  }
  if (!carrier) {
    // Loose ball: second-nearest also hunts it, others hold shape.
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < 220) {
      moveToward(p, ball.x, ball.y, TUNE.playerWalk, dt);
      return;
    }
  }
  // Marking: pick the nearest opponent and stay goal-side of them.
  let mark = null;
  let md = Infinity;
  for (const o of m.players) {
    if (o.team === p.team || o.role === 'GK') continue;
    const d = dist(p.x, p.y, o.x, o.y);
    if (d < md) { md = d; mark = o; }
  }
  if (mark) {
    const gc = ownGoalCenter(m, p.team);
    const tx = mark.x + (gc.x - mark.x) * 0.14;
    const ty = mark.y + (gc.y - mark.y) * 0.14;
    // If our mark is far from the ball, drift back toward our shape.
    const ballD = dist(mark.x, mark.y, ball.x, ball.y);
    const w = ballD > 320 ? 0.55 : 1;
    moveToward(p, p.homeX + (tx - p.homeX) * w, p.homeY + (ty - p.homeY) * w, TUNE.playerWalk * 0.85, dt);
    return;
  }
  moveToward(p, p.homeX, p.homeY, TUNE.playerWalk * 0.8, dt);
}

function keeperThink(m, p, dt) {
  const ball = m.ball;
  const own = ownGoalCenter(m, p.team);
  const dir = m.attackDir(p.team);
  // Keeper in possession: hold briefly, then distribute upfield.
  if (ball.owner === p) {
    p.possessT = (p.possessT || 0) + dt;
    if (p.possessT > 0.8 && p.kickCooldown <= 0) {
      const mate = pickPassTarget(m, p, 0.35);
      if (mate) {
        m.actions.pass(p, mate);
        p.possessT = 0;
        return;
      }
    }
    moveToward(p, own.x + dir * -50, own.y, TUNE.keeperSpeed * 0.6, dt);
    return;
  }
  p.possessT = 0;
  // Base position: on the line between the ball and the centre of our goal,
  // a few steps off the line — further out when the ball is far away.
  const ballD = dist(ball.x, ball.y, own.x, own.y);
  const out = clamp(34 + ballD * 0.055, 34, 96);
  const ang = Math.atan2(ball.y - own.y, ball.x - own.x);
  let tx = own.x + Math.cos(ang) * out;
  let ty = own.y + Math.sin(ang) * out * 0.9;
  // Clamp inside the mouth's shadow so the keeper never abandons the goal.
  ty = clamp(ty, FIELD_CY - GOAL.width / 2 - 14, FIELD_CY + GOAL.width / 2 + 14);
  tx = clamp(tx, Math.min(own.x, own.x + dir * -110), Math.max(own.x, own.x + dir * -110));

  // A loose ball in our box: rush out and smother it.
  if (!ball.owner && ball.z < 12) {
    const inBox = dir > 0 ? ball.x < FIELD.x + 175 : ball.x > FIELD.x + FIELD.w - 175;
    if (inBox && dist(p.x, p.y, ball.x, ball.y) < 200) {
      moveToward(p, ball.x, ball.y, TUNE.keeperSpeed, dt);
      return;
    }
  }
  // A shot is flying at our goal: dive toward where it will cross the line.
  if (!ball.owner && ball.z < 30) {
    const vx = ball.vx;
    const toward = dir > 0 ? vx < -60 : vx > 60;
    if (toward) {
      const tHit = (own.x - ball.x) / (vx || 1);
      if (tHit > 0 && tHit < 1.4) {
        const yHit = ball.y + ball.vy * tHit;
        if (Math.abs(yHit - FIELD_CY) < GOAL.width / 2 + 60) {
          p.dive = Math.max(p.dive, 0.45);
          p.diveTargetX = own.x + dir * -14;
          p.diveTargetY = clamp(yHit, FIELD_CY - GOAL.width / 2 - 10, FIELD_CY + GOAL.width / 2 + 10);
          moveToward(p, p.diveTargetX, p.diveTargetY, TUNE.keeperDiveSpeed, dt);
          return;
        }
      }
    }
  }
  if (p.dive > 0) {
    p.dive -= dt;
    moveToward(p, p.diveTargetX || tx, p.diveTargetY || ty, TUNE.keeperDiveSpeed, dt);
    return;
  }
  moveToward(p, tx, ty, TUNE.keeperSpeed, dt);
}

// Main entry: called every frame by the match for every non-human player.
export function updateAI(m, dt) {
  for (const p of m.players) {
    if (p === m.selectedPlayer && m.humanTeam === p.team && m.mode === 'play') continue;
    // A pass is coming to this player: run to meet the ball, don't hold shape.
    if (m.ball.passTarget === p && !m.ball.owner) {
      moveToward(p, m.ball.x, m.ball.y, TUNE.playerSprint * 0.95, dt);
      continue;
    }
    if (p.role === 'GK') {
      keeperThink(m, p, dt);
      continue;
    }
    const ball = m.ball;
    if (ball.owner === p) carrierThink(m, p, dt);
    else if (ball.owner && ball.owner.team === p.team) supportThink(m, p, dt);
    else if (ball.owner) defendThink(m, p, dt);
    else {
      // Loose ball: nearest outfielders chase, the rest hold shape.
      const d = dist(p.x, p.y, ball.x, ball.y);
      let nearest = true;
      for (const t of m.players) {
        if (t.team === p.team && t.role !== 'GK' && dist(t.x, t.y, ball.x, ball.y) < d - 1) {
          nearest = false;
          break;
        }
      }
      if (nearest) moveToward(p, ball.x, ball.y, TUNE.playerSprint * 0.9, dt);
      else if (ball.lastTouch !== p.team) defendThink(m, p, dt);
      else supportThink(m, p, dt);
    }
  }
}
